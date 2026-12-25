// SPDX-License-Identifier: GPL-3.0-only
// Issue #197: terrain tags from the GM terrain form and the API are written on the active GM's client, on the one
// queue that resolves commands, collisions and grenade blasts, so a second GM's edit waits its turn there.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,scene,gm,owner,documents,RegionDocument,mergePath} from "./support/gameplay-fixture.mjs";
import {requestTerrainWrite,resolveTerrainQuery,serialGM,registerGameplay,configureTerrainFromApi,requestGmQuery,TERRAIN_QUERY,GM_QUERY,resolveGmQuery} from "../module/services/gameplay.mjs";
import {TERRAIN_GM_ONLY,TERRAIN_NOT_REGION,TERRAIN_CHANGED,terrainTagRecord} from "../module/services/terrain-regions.mjs";

const deferred=()=>{let resolve;const promise=new Promise(done=>{resolve=done;});return {promise,resolve};};
const rect={type:"rectangle",x:0,y:0,width:100,height:100,anchorX:0,anchorY:0,rotation:0,gridBased:false,hole:false};
let writes;
function region(name) {
  const document=new RegionDocument();
  Object.assign(document,{name,documentName:"Region",uuid:`Scene.scene.Region.${document.id}`});
  Object.assign(document.source,{name,shapes:[rect],flags:{}});
  document.update=async(update,options)=>{writes.push({update,options});for(const [path,value] of Object.entries(update))mergePath(document.source,path,value);return document;};
  document.unsetFlag=async(scope,key)=>{delete document.source.flags?.[scope]?.[key];return document;};
  scene.regions.push(document);documents.set(document.uuid,document);
  return document;
}
const tag=document=>document.source.flags?.["ballistic-asphalt"]?.terrain;
// A second GM, who is not the active one; its queries reach the active GM's handler as the authenticated user.
const second={id:"gm2",isGM:true,documentName:"User"};
let queries;
beforeEach(()=>{
  resetGameplay();writes=[];queries=[];
  const users=game.users.get;game.users.get=id=>id==="gm2"?second:users(id);
  gm.query=async(name,data,options)=>{queries.push({name,options});const sender=game.user;game.user=gm;try{return await resolveTerrainQuery(data,{user:second});}finally{game.user=sender;}};
});

test("a second GM's terrain save goes to the active GM by query and is written on the one queue",async()=>{
  const creek=region("Creek");
  game.user=second;
  const held=deferred(),running=serialGM(()=>held.promise);
  const saving=requestTerrainWrite(creek,{kind:"water",depthFeet:1},{snapshot:terrainTagRecord(creek),operation:{"ballistic-asphalt":{terrainWrite:"w1"}}});
  await new Promise(resolve=>setTimeout(resolve,10));
  assert.equal(tag(creek),undefined,"it waits behind the work already on the queue");
  held.resolve();await running;
  assert.equal(await saving,creek);
  assert.deepEqual(tag(creek),{kind:"water",depthFeet:1});
  assert.deepEqual(queries.map(query=>query.name),[TERRAIN_QUERY]);
  // The form recognises its own write in the updateRegion hook by this option.
  assert.deepEqual(writes[0].options,{"ballistic-asphalt":{terrainWrite:"w1"}});
});

test("the active GM's own save runs locally, on the same queue, with no query",async()=>{
  const ditch=region("Ditch");
  const held=deferred(),running=serialGM(()=>held.promise);
  const saving=requestTerrainWrite(ditch,{kind:"ditch",widthFeet:3});
  await new Promise(resolve=>setTimeout(resolve,10));
  assert.equal(tag(ditch),undefined);
  held.resolve();await running;await saving;
  assert.deepEqual(tag(ditch),{kind:"ditch",widthFeet:3,hasRamp:false});
  assert.deepEqual(queries,[]);
});

test("a save decided against an older view is still refused on the active GM, and null clears the tag",async()=>{
  const creek=region("Creek");
  game.user=second;
  const stale=terrainTagRecord(creek);
  await requestTerrainWrite(creek,{kind:"water",depthFeet:1});
  await assert.rejects(requestTerrainWrite(creek,{kind:"water",depthFeet:2},{snapshot:stale}),error=>error.message===TERRAIN_CHANGED);
  assert.deepEqual(tag(creek),{kind:"water",depthFeet:1});
  await requestTerrainWrite(creek,null);
  assert.equal(tag(creek),undefined);
});

test("only GMs write terrain, a connected GM is needed, and a revision can't be sent to another client",async()=>{
  const creek=region("Creek");
  game.user=owner;
  await assert.rejects(requestTerrainWrite(creek,{kind:"debris"}),error=>error.message===TERRAIN_GM_ONLY);
  // A query from a player is refused by the active GM whatever its client sent (the handler runs on that GM).
  game.user=gm;
  await assert.rejects(resolveTerrainQuery({regionUuid:creek.uuid,terrain:{kind:"debris"}},{user:owner}),error=>error.message===TERRAIN_GM_ONLY);
  await assert.rejects(resolveTerrainQuery({regionUuid:"Scene.scene.Region.missing",terrain:{kind:"debris"}},{user:second}),error=>error.message===TERRAIN_NOT_REGION);
  game.user=second;
  await assert.rejects(requestTerrainWrite({documentName:"Drawing"},{kind:"debris"}),error=>error.message===TERRAIN_NOT_REGION);
  await assert.rejects(requestTerrainWrite(creek,()=>({kind:"debris"})),/runs only on the GM's own queue/);
  game.users.activeGM=null;
  await assert.rejects(requestTerrainWrite(creek,{kind:"debris"}),/connected GM is required/);
  assert.deepEqual([tag(creek),writes.length],[undefined,0]);
});

test("the query is registered, needs a requester and a tag, and is resolved only by the active GM",async()=>{
  const creek=region("Creek");
  CONFIG.queries={};try{registerGameplay();}catch{/* the rest of registration needs more of Foundry than this fixture has */}
  assert.equal(CONFIG.queries[TERRAIN_QUERY],resolveTerrainQuery);
  await assert.rejects(resolveTerrainQuery({regionUuid:creek.uuid,terrain:{kind:"debris"}},{user:null}),/authenticated requesting user is unavailable/);
  await assert.rejects(resolveTerrainQuery({regionUuid:creek.uuid},{user:second}),/Send the terrain tag, or null to remove it/);
  game.user=second;
  await assert.rejects(requestTerrainWrite(creek),/Send the terrain tag, or null to remove it/);
  // A client that is no longer the active GM refuses rather than writing on its own queue.
  await assert.rejects(resolveTerrainQuery({regionUuid:creek.uuid,terrain:{kind:"debris"}},{user:second}),/Only the active GM saves terrain/);
  assert.equal(tag(creek),undefined);
});

test("the API forwards a snapshot and the form's marker, accepts the former user argument and refuses what it can't honour",async()=>{
  const creek=region("Creek");
  game.user=second;gm.documentName="User";
  const stale=terrainTagRecord(creek);
  await configureTerrainFromApi(creek,{kind:"water",depthFeet:1});
  // The stale-view check still protects a macro that passes its snapshot.
  await assert.rejects(configureTerrainFromApi(creek,{kind:"water",depthFeet:2},{snapshot:stale}),error=>error.message===TERRAIN_CHANGED);
  // The former (region, data, user, options) form, with the calling user.
  await configureTerrainFromApi(creek,{kind:"water",depthFeet:2},second,{snapshot:terrainTagRecord(creek),confirm:true});
  assert.deepEqual(tag(creek),{kind:"water",depthFeet:2});
  // The form's marker crosses the query into the update options; confirm left undefined by a wrapper is accepted.
  await configureTerrainFromApi(creek,{kind:"water",depthFeet:3},{operation:{"ballistic-asphalt":{terrainWrite:"w3"}},confirm:undefined});
  assert.deepEqual(writes.at(-1).options,{"ballistic-asphalt":{terrainWrite:"w3"}});
  await configureTerrainFromApi(creek,null,second);
  assert.equal(tag(creek),undefined);
  // Refusals come back as a rejected promise, never a synchronous throw.
  const refused=configureTerrainFromApi(creek,{kind:"debris"},{confirm:false});
  assert.ok(refused instanceof Promise);
  await assert.rejects(refused,/no longer takes confirm/);
  await assert.rejects(configureTerrainFromApi(creek,{kind:"debris"},gm),/can't save for another user/);
  await assert.rejects(configureTerrainFromApi(creek,{kind:"debris"},{also:{name:"x"}}),/no longer takes also/);
  await assert.rejects(configureTerrainFromApi(creek,{kind:"debris"},{confirm:false}),/no longer takes confirm/);
  await assert.rejects(configureTerrainFromApi(creek,{kind:"debris"},{snapshot:stale,colour:"red"}),/no longer takes colour/);
  await assert.rejects(configureTerrainFromApi(creek,{kind:"debris"},second,{},{}),/takes the Region, the terrain tag and an options object/);
  assert.equal(tag(creek),undefined);
});

test("a terrain request carries only the form's save marker as an update option",async()=>{
  const creek=region("Creek");
  game.user=gm;
  for(const operation of [{diff:false},{"ballistic-asphalt":{terrainWrite:"w1"},render:false},{"ballistic-asphalt":{terrainWrite:"w1",other:1}},{"ballistic-asphalt":{terrainWrite:""}},["x"]])
    await assert.rejects(resolveTerrainQuery({regionUuid:creek.uuid,terrain:{kind:"debris"},operation},{user:second}),/carries only the terrain form's own save marker/);
  await assert.rejects(requestTerrainWrite(creek,{kind:"debris"},{operation:{noHook:true}}),/carries only the terrain form's own save marker/);
  // A snapshot that isn't terrainTagRecord's text is refused on both paths, never read as "no check".
  await assert.rejects(resolveTerrainQuery({regionUuid:creek.uuid,terrain:{kind:"debris"},snapshot:{kind:"water"}},{user:second}),/A terrain snapshot is the text terrainTagRecord returns/);
  await assert.rejects(requestTerrainWrite(creek,{kind:"debris"},{snapshot:{kind:"water"}}),/A terrain snapshot is the text terrainTagRecord returns/);
  assert.equal(writes.length,0);
  await resolveTerrainQuery({regionUuid:creek.uuid,terrain:{kind:"debris"},operation:{"ballistic-asphalt":{terrainWrite:"w2"}}},{user:second});
  assert.deepEqual(writes[0].options,{"ballistic-asphalt":{terrainWrite:"w2"}});
});

test("an unanswered query says the work may still apply; a refusal from the GM is passed on as it is",async()=>{
  const creek=region("Creek");
  game.user=second;
  gm.query=async()=>{throw new Error("operation has timed out");};
  await assert.rejects(requestTerrainWrite(creek,{kind:"debris"}),/didn't answer in time, so the terrain save may still apply\. Check the Region before trying again\./);
  await assert.rejects(requestGmQuery("purchaseArmor","Actor.x",{}),/didn't answer in time, so this work may still be done\. Check the vehicle's record and the chat log before asking again\./);
  gm.query=async()=>{throw new Error("User [gm] has disconnected");};
  await assert.rejects(requestTerrainWrite(creek,{kind:"debris"}),/may still apply/);
  gm.query=async()=>{throw new Error(TERRAIN_CHANGED);};
  await assert.rejects(requestTerrainWrite(creek,{kind:"debris"}),error=>error.message===TERRAIN_CHANGED);
});

test("the terrain form and the API save through the queued request",async()=>{
  const {readFileSync}=await import("node:fs");
  const form=readFileSync(new URL("../module/sheets/terrain-region-config.mjs",import.meta.url),"utf8");
  assert.match(form,/await requestTerrainWrite\(this\.region,value,\{snapshot,operation:/);
  assert.doesNotMatch(form,/configureTerrainRegion\(/);
  const main=readFileSync(new URL("../ballistic-asphalt.mjs",import.meta.url),"utf8");
  assert.match(main,/configureTerrainRegion:configureTerrainFromApi,terrainTagRecord,/);
});
