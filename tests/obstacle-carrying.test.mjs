// SPDX-License-Identifier: GPL-3.0-only
// Classic p. 23 obstacle pick-up, carrying and put-down on terrain Regions.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {carryingObstacle,obstacleInReach,sameSettings,CARRYING_WEAPON_REFUSAL,NO_CARRIED_RECORD} from "../module/rules/obstacle-carrying.mjs";
import {weaponUseRefusal,WEAPON_ACTIONS} from "../module/rules/weapon-use.mjs";
import {pedestrianSpeed} from "../module/rules/pedestrians.mjs";
import {personalFireBlocker} from "../module/rules/personal-readiness.mjs";
import {meleeBlocker} from "../module/rules/melee-aid-readiness.mjs";
import {obstacleCarryContext,withPendingObstacle,NO_OBSTACLE_TOKEN,RESUME_UNAVAILABLE} from "../module/sheets/obstacle-availability.mjs";
import {obstacleChoices,execute,registerGameplay,encounter,phaseKey} from "../module/services/gameplay.mjs";
import {NO_OBSTACLE_IN_REACH,RESUME_ON_OTHER_SCENE,placedObstacleData,carriedEntry,carriedStatus,obstacleOperation,obstacleCorrections,recordRemedy} from "../module/services/obstacle-carrying.mjs";
import {phaseStamp} from "../module/rules/hazards.mjs";
import {resetGameplay,documents,hooks,Collection,driver,vehicle,gun,token,command,owner,scene,saved,phases,RegionDocument,mergePath,gmNotices} from "./support/gameplay-fixture.mjs";
// Distinct ids, as Foundry gives: record ids and saved put-down destinations.
beforeEach(()=>{resetGameplay();let next=0;foundry.utils.randomID=()=>`id${++next}`;});

const rect=(x,y,width,height)=>({type:"rectangle",x,y,width,height,anchorX:0,anchorY:0,rotation:0,gridBased:false,hole:false});
function region(name,terrain,shape=rect(125,100,50,50)) {
  const document=new RegionDocument();
  document.name=name;document.documentName="Region";
  Object.assign(document.source,{name,shapes:[shape],flags:{"ballistic-asphalt":{terrain}}});
  document.update=async update=>{for(const [path,value]of Object.entries(update))mergePath(document.source,path,value);return document;};
  scene.regions.push(document);return document;
}
// Scene scale is 100 px per inch; this counter's square is centred at (1.125", 1.125").
function walker(name="Carrier") {
  const p=driver(name);p.system.pedestrian={pace:"stationary"};game.actors.push(p);
  const foot=Object.assign(token(p,100,100,0),{width:0.25,height:0.25});canvas.scene=scene;
  return {p,foot};
}
const crate=()=>region("Crate",{kind:"obstacle"});
// A recreated carrier: a stationary copy that `replaces` the given character.
function carrierCopy(system={},p=null){const copy=driver("Carrier copy");Object.assign(copy.system,{pedestrian:{pace:"stationary"},...system});if(p)replaces(copy,p);return copy;}
const replaces=(copy,p)=>{game.actors.push(copy);scene.tokens[0].actor=copy;documents.delete(p.uuid);};
// The recreated carrier's copied, committed put-down of entry `id`.
async function pendingPutDown(id,copy){const owner=carriedStore()[id].carrier,pending={kind:"obstacleCarry",action:"putDown",owner,entry:id,attempt:"a",committed:true,encounter:"x",at:0};await saveStore({...carriedStore(),[`operation:${owner}`]:pending});copy.system.personalOperation={...pending};return pending;}
// Store writes that give entry `id` to `p` fail; `set` is the real one.
const refuseCarrier=(id,p,set)=>{game.settings.set=async(scope,key,value)=>{if(key==="carriedObstacles"&&value[id]?.carrier===p.uuid)throw new Error("disconnected");return set(scope,key,value);};};
// Runs `fn` after each store write through the real `set` (or actor `update`), which `fn` may restore.
const afterStore=(set,fn)=>{game.settings.set=async(...args)=>{const result=await set(...args);await fn(...args);return result;};};
// A command's message, or its error as "Error: …".
const outcome=promise=>promise.then(String,String);
const afterUpdate=(actor,update,fn)=>{actor.update=async changes=>{const result=await update(changes);await fn(changes);return result;};};
// `p`'s committed pick-up of `region`, and the GM adopting, reconciling or cancelling entry `id` for `p`.
const pickUpOp=(p,region)=>({kind:"obstacleCarry",action:"pickUp",owner:p.uuid,scene:scene.id,region:region.id,attempt:"a",committed:true,encounter:"x",at:0});
const removeRegion=region=>scene.deleteEmbeddedDocuments("Region",[region.id]);
// Assertions on the scene's Regions, the GM's store and a character's carrying record; a refused write.
const regionCount=(n,...m)=>assert.equal(scene.regions.length,n,...m),storeIs=(value,...m)=>assert.deepEqual(carriedStore(),value,...m),carryingIs=(p,value,...m)=>assert.equal(carryingObstacle(p.system),value,...m),refusing=async()=>{throw new Error("refused");};
// The corrections offered to `p`, a refused adoption, a lost connection, and orphan x.orphan of a Region.
const correctionsAre=(p,value,...m)=>assert.deepEqual(obstacleCorrections(p,scene),value,...m),adoptRefused=(p,id,...m)=>assert.rejects(adopting(p,id),...m),cut=()=>{throw new Error("disconnected");},xOrphan=region=>goneCopy("x.orphan","Crate",region.id);
const adopting=(p,id)=>command("adoptCarriedObstacle",p,{entryId:id});
const pickingUp=(p,region)=>command("pickUpObstacle",p,{regionId:region.id}),puttingDown=p=>command("putDownObstacle",p);
// A store write through the real `set`, past any test hook; no correction offered to `p`.
const setStore=(set,value)=>set("ballistic-asphalt","carriedObstacles",value),noCorrections=p=>assert.deepEqual(obstacleCorrections(p,scene),[]);
const reconciling=(p,id)=>command("reconcileObstaclePutDown",p,{entryId:id}),cancelling=(p,id)=>command("cancelObstaclePickUp",p,{entryId:id});
async function removedCrate(){const walking=walker(),obstacle=crate();await scene.deleteEmbeddedDocuments("Region",[obstacle.id]);return {...walking,obstacle};}
// A walker already carrying a crate it picked up.
async function carrying(){const walking=walker(),obstacle=crate();await command("pickUpObstacle",walking.p,{regionId:obstacle.id});return {...walking,obstacle};}
// The GM's stored copies and pending operations, read and saved whole.
const carriedStore=()=>game.settings.get("ballistic-asphalt","carriedObstacles");
const saveStore=value=>game.settings.set("ballistic-asphalt","carriedObstacles",value);
// Edits the GM's stored copy, as only a GM could.
async function setCarried(actor,change) {
  const store=game.settings.get("ballistic-asphalt","carriedObstacles");change(Object.values(store).find(entry=>entry.carrier===actor.uuid));
  await game.settings.set("ballistic-asphalt","carriedObstacles",store);
}

test("between encounters a pick-up and put-down move the Region onto and off the carrier at once",async()=>{
  const {p}=walker(),obstacle=crate();
  assert.deepEqual(obstacleChoices(scene.tokens[0]),[{id:obstacle.id,name:"Crate"}]);
  assert.match(await command("pickUpObstacle",p,{regionId:obstacle.id}),/picked up Crate/);
  assert.equal(scene.regions.length,0);
  assert.equal(carryingObstacle(p.system),true);
  assert.deepEqual(p.system.carriedObstacle,{id:`scene.${obstacle.id}.id1`,name:"Crate"});
  assert.deepEqual(carriedEntry(p).region.flags,{"ballistic-asphalt":{terrain:{kind:"obstacle"}}});
  await assert.rejects(command("pickUpObstacle",p,{regionId:obstacle.id}),/already carrying/);
  assert.match(await command("putDownObstacle",p),/put down Crate/);
  assert.equal(carryingObstacle(p.system),false);
  assert.equal(scene.regions.length,1);
  const placed=scene.regions[0].toObject();
  assert.deepEqual(placed.shapes,[rect(88,88,50,50)]);
  assert.deepEqual(placed.flags,{"ballistic-asphalt":{terrain:{kind:"obstacle"},placedFrom:`scene.${obstacle.id}.id1`}});
  assert.equal(carriedEntry(p),null);
  await assert.rejects(command("putDownObstacle",p),/not carrying an obstacle/);
});

test("immovable, fixed, unreachable and missing obstacles are refused",async()=>{
  const {p}=walker();
  const pothole=region("Pothole",{kind:"obstacle",immovable:true}),wall=region("Wall",{kind:"fixedObstacle",dp:10}),far=region("Far crate",{kind:"obstacle"},rect(400,400,50,50));
  await assert.rejects(command("pickUpObstacle",p,{regionId:pothole.id}),/This obstacle can't be moved\./);
  await assert.rejects(command("pickUpObstacle",p,{regionId:wall.id}),/Only obstacle Regions can be picked up\./);
  await assert.rejects(command("pickUpObstacle",p,{regionId:far.id}),/Stand in or beside the obstacle to pick it up\./);
  await assert.rejects(command("pickUpObstacle",p,{regionId:""}),/No movable obstacle is within reach of this character\./);
  assert.deepEqual(obstacleChoices(scene.tokens[0]),[]);
  const near=region("Crate",{kind:"obstacle"});
  await assert.rejects(command("pickUpObstacle",p,{regionId:""}),/Choose an obstacle Region on this character's scene\./);
  await scene.deleteEmbeddedDocuments("Region",[near.id]);
  assert.equal(scene.regions.length,3);assert.equal(carryingObstacle(p.system),false);
});

test("in an encounter, handling takes one turn and a carrier can't use weapons",async()=>{
  const {p}=walker(),q=driver("Target");q.system.pedestrian={pace:"stationary"};game.actors.push(q);token(q,600,600,0);
  const obstacle=crate();
  await command("setupPersonal",p,{preset:"heavyPistol"});const pistol=p.items.at(-1);
  await command("start");
  Object.assign(scene.tokens[0],{x:100,y:100,width:0.25,height:0.25});
  assert.match(await command("pickUpObstacle",p,{regionId:obstacle.id}),/completes in 5 phases/);
  assert.equal(p.system.personalOperation.kind,"obstacleCarry");
  await phases(4);
  assert.equal(scene.regions.length,1);
  assert.equal(carryingObstacle(p.system),false);
  const report=await command("next");
  assert.match(report,/picked up Crate/);
  assert.equal(scene.regions.length,0);assert.equal(carryingObstacle(p.system),true);assert.deepEqual(p.system.personalOperation,{});

  await command("pedestrianPace",p,{pace:"run",speed:12.5});
  assert.equal(pedestrianSpeed(p.system),2.5);
  await assert.rejects(command("pedestrianPace",p,{pace:"sprint"}),/can't sprint or crawl/);

  const fire=personalFireBlocker({person:p,weapon:pistol,items:p.items,state:saved,actors:game.actors});
  assert.equal(fire.reason,CARRYING_WEAPON_REFUSAL);
  await assert.rejects(command("personalAttack",p,{itemId:pistol.id,targetUuid:scene.tokens[1].uuid}),error=>error.message===CARRYING_WEAPON_REFUSAL);
  const melee=meleeBlocker({person:p,state:saved});
  assert.equal(melee.reason,CARRYING_WEAPON_REFUSAL);
  await assert.rejects(command("meleeAttack",p,{targetUuid:scene.tokens[1].uuid}),error=>error.message===CARRYING_WEAPON_REFUSAL);
  await command("pedestrianPace",p,{pace:"stationary"});
  await assert.rejects(command("throwGrenade",p,{itemId:"none",x:1,y:1}),error=>error.message===CARRYING_WEAPON_REFUSAL);
  assert.match(await command("putDownObstacle",p),/putting the obstacle down; completes in 5 phases/);
  await phases(4);assert.equal(carryingObstacle(p.system),true);
  assert.match(await command("next"),/put down Crate/);
  assert.equal(carryingObstacle(p.system),false);assert.equal(scene.regions.length,1);
  assert.equal(personalFireBlocker({person:p,weapon:pistol,items:p.items,state:saved,actors:game.actors})?.reason===CARRYING_WEAPON_REFUSAL,false);
});

test("a pick-up is cancelled when the obstacle is gone before the turn ends",async()=>{
  const {p}=walker(),obstacle=crate();
  await command("start");Object.assign(scene.tokens[0],{x:100,y:100,width:0.25,height:0.25});
  await command("pickUpObstacle",p,{regionId:obstacle.id});
  scene.regions.splice(0,1);
  await phases(4);
  assert.match(await command("next"),/obstacle pick-up cancelled; Choose an obstacle Region/);
  assert.equal(carryingObstacle(p.system),false);assert.deepEqual(p.system.personalOperation,{});
});

test("a failed second write rolls the first one back",async()=>{
  const {p}=walker(),obstacle=crate(),remove=scene.deleteEmbeddedDocuments;
  scene.deleteEmbeddedDocuments=async()=>{};
  await assert.rejects(command("pickUpObstacle",p,{regionId:obstacle.id}),/The obstacle Region was not removed/);
  assert.equal(carryingObstacle(p.system),false);
  assert.equal(scene.regions.length,1);
  scene.deleteEmbeddedDocuments=remove;
  await command("pickUpObstacle",p,{regionId:obstacle.id});
  const update=p.update.bind(p);
  p.update=async changes=>"system.carriedObstacle" in changes?p:update(changes);
  assert.match(await command("putDownObstacle",p),/put down Crate.*put it down again to clear/);
  p.update=update;
  assert.equal(scene.regions.length,1);assert.equal(carriedEntry(p),null);
  assert.equal(carryingObstacle(p.system),true);
  assert.equal(obstacleCarryContext({sheetId:"s",person:p,state:{active:false},choices:[],...carriedStatus(p)}).obstacleCarry.putDownUnavailable,"");
  assert.match(await command("putDownObstacle",p),/already put down/);
  assert.equal(carryingObstacle(p.system),false);assert.equal(scene.regions.length,1,"no second Region");
  await command("pickUpObstacle",p,{regionId:scene.regions[0].id});
  const set=game.settings.set;game.settings.set=async()=>{};
  await assert.rejects(command("putDownObstacle",p),/record was not saved/);
  game.settings.set=set;
  assert.equal(scene.regions.length,0);assert.ok(carriedEntry(p));assert.equal(carryingObstacle(p.system),true);
});

test("the GM sets an obstacle down for a carrier who can't act",async()=>{
  const {p}=walker(),obstacle=crate();
  await command("pickUpObstacle",p,{regionId:obstacle.id});
  await assert.rejects(command("putDownObstacle",p,{release:true}),/Only a carrier who can't act or is prone/);
  p.system.health.value=1;
  await assert.rejects(command("putDownObstacle",p),/This character cannot act\./);
  // An owner asking for a release is refused, with nothing changed.
  const before=[JSON.stringify(game.settings.get("ballistic-asphalt","carriedObstacles")),JSON.stringify(p.system.carriedObstacle),JSON.stringify(p.system.personalOperation)];
  await assert.rejects(execute({action:"putDownObstacle",actorUuid:p.uuid,payload:{release:true}},owner),/^Error: Only the GM sets down an obstacle for a carrier who can't act\.$/);
  assert.deepEqual([JSON.stringify(game.settings.get("ballistic-asphalt","carriedObstacles")),JSON.stringify(p.system.carriedObstacle),JSON.stringify(p.system.personalOperation)],before);assert.equal(scene.regions.length,0);
  assert.match(await command("putDownObstacle",p,{release:true}),/put down Crate/);
  assert.equal(carryingObstacle(p.system),false);assert.equal(scene.regions.length,1);assert.deepEqual(game.settings.get("ballistic-asphalt","carriedObstacles"),{});assert.deepEqual(p.system.carriedObstacle,{});
});

test("the sheet explains the same refusals the service gives",async()=>{
  const {p}=walker();
  const view=choices=>obstacleCarryContext({sheetId:"s",person:p,state:{active:false},choices,...carriedStatus(p)}).obstacleCarry;
  assert.equal(view(null).pickUpUnavailable,NO_OBSTACLE_TOKEN);
  // Nothing in reach: the sheet and the service give the same explanation.
  assert.equal(view([]).pickUpUnavailable,NO_OBSTACLE_IN_REACH);
  await assert.rejects(command("pickUpObstacle",p,{regionId:""}),error=>error.message===NO_OBSTACLE_IN_REACH);
  const obstacle=crate();
  assert.equal(view(obstacleChoices(scene.tokens[0])).pickUpUnavailable,"");
  await command("pickUpObstacle",p,{regionId:obstacle.id});
  assert.equal(view([]).carrying,"Crate");assert.equal(view([]).putDownUnavailable,"");
  p.system.pedestrian.prone=true;
  assert.equal(view([]).putDownUnavailable,"Stand up before handling an obstacle.");
  await assert.rejects(command("putDownObstacle",p),error=>error.message===view([]).putDownUnavailable);
  p.system.onFoot=false;p.system.pedestrian.prone=false;
  assert.equal(view([]).putDownUnavailable,"Leave the vehicle before handling an obstacle.");
  await assert.rejects(command("putDownObstacle",p),error=>error.message===view([]).putDownUnavailable);
  p.system.carriedObstacle={};
  assert.equal(obstacleCarryContext({sheetId:"s",person:p,state:{active:false},choices:[]}).obstacleCarry,null);
  const template=readFileSync(new URL("../templates/record-sheet.hbs",import.meta.url),"utf8");
  for(const action of ["pickUpObstacle","putDownObstacle","releaseObstacle"])assert.match(template,new RegExp(`data-action="${action}"`));
  assert.match(template,/data-input="obstacleRegion"/);
  assert.equal(phaseStamp({turn:1,phase:1})>=0,true);
});

test("a put-down follows the carrier's floor and level, and the obstacle must land in reach",async()=>{
  const snapshot={region:{name:"Crate",shapes:[rect(0,0,50,50)],elevation:{bottom:0,top:10,topInclusive:false},levels:["L1"],flags:{"ballistic-asphalt":{terrain:{kind:"obstacle"}}}},from:{elevation:0,level:"L1",scale:100}};
  const upstairs={toObject:()=>({elevation:12,level:"L2"})};
  const data=placedObstacleData(snapshot,upstairs,{x:100,y:100},100);
  assert.deepEqual(data.elevation,{bottom:12,top:22,topInclusive:false});
  assert.deepEqual(data.levels,["L2"]);
  assert.deepEqual(data.shapes,[rect(75,75,50,50)]);
  const open=placedObstacleData({...snapshot,region:{...snapshot.region,elevation:{bottom:null,top:null}}},upstairs,{x:100,y:100},100);
  assert.deepEqual(open.elevation,{bottom:null,top:null,topInclusive:false});
  const {p}=walker(),obstacle=crate();
  await command("pickUpObstacle",p,{regionId:obstacle.id});
  await setCarried(p,entry=>{entry.region.elevation={bottom:50,top:60};});
  await assert.rejects(command("putDownObstacle",p),/was not placed on the carrier's square/);
  assert.equal(scene.regions.length,0);
  assert.equal(carryingObstacle(p.system),true);
  await setCarried(p,entry=>{entry.region.elevation={bottom:0,top:10};});
  assert.match(await command("putDownObstacle",p),/put down Crate/);
  assert.deepEqual(scene.regions[0].toObject().elevation,{bottom:0,top:10,topInclusive:false});
});

test("pending handling is cancelled by a new encounter or by going prone, and crawling is refused while carrying",async()=>{
  const {p}=walker(),obstacle=crate();
  await command("start");Object.assign(scene.tokens[0],{x:100,y:100,width:0.25,height:0.25});
  await command("pickUpObstacle",p,{regionId:obstacle.id});
  await command("end");await command("start");
  assert.deepEqual(p.system.personalOperation,{});assert.equal(carryingObstacle(p.system),false);assert.equal(scene.regions.length,1);
  Object.assign(scene.tokens[0],{x:100,y:100,width:0.25,height:0.25});
  await command("pickUpObstacle",p,{regionId:obstacle.id});
  p.system.pedestrian.prone=true;
  await phases(4);
  assert.match(await command("next"),/pick-up cancelled; the character is prone/);
  assert.equal(carryingObstacle(p.system),false);
  p.system.pedestrian.prone=false;
  await command("pickUpObstacle",p,{regionId:obstacle.id});await phases(5);
  assert.equal(carryingObstacle(p.system),true);
  await assert.rejects(command("dropProne",p).then(()=>command("pedestrianPace",p,{pace:"crawl"})),/can't sprint or crawl/);
});

test("a GM release during a pending put-down also clears the pending action",async()=>{
  const {p}=walker(),obstacle=crate();
  await command("pickUpObstacle",p,{regionId:obstacle.id});
  await command("start");Object.assign(scene.tokens[0],{x:100,y:100,width:0.25,height:0.25});
  await command("putDownObstacle",p);
  assert.equal(p.system.personalOperation.kind,"obstacleCarry");
  p.system.health.value=1;
  assert.match(await command("putDownObstacle",p,{release:true}),/put down Crate/);
  assert.deepEqual(p.system.personalOperation,{});assert.equal(carryingObstacle(p.system),false);assert.equal(scene.regions.length,1);
  p.system.health.value=3;
  await phases(5);
  assert.equal(scene.regions.length,1);
});

test("an encounter left unfinished doesn't block handling between encounters",async()=>{
  const {p}=walker(),obstacle=crate();
  await command("start");Object.assign(scene.tokens[0],{x:100,y:100,width:0.25,height:0.25});
  await command("pickUpObstacle",p,{regionId:obstacle.id});
  await command("end");
  assert.equal(p.system.personalOperation.kind,"obstacleCarry");
  const view=obstacleCarryContext({sheetId:"s",person:p,state:{active:false},choices:obstacleChoices(scene.tokens[0])}).obstacleCarry;
  assert.equal(view.pickUpUnavailable,"");
  assert.match(await command("pickUpObstacle",p,{regionId:obstacle.id}),/picked up Crate/);
  assert.deepEqual(p.system.personalOperation,{});assert.equal(obstacleOperation(p),null);
  assert.equal(carryingObstacle(p.system),true);
  assert.doesNotMatch(String(await command("start")),/obstacle/);Object.assign(scene.tokens[0],{x:100,y:100,width:0.25,height:0.25});
  await command("putDownObstacle",p);
  game.scenes={get:id=>id===scene.id?scene:undefined};const active=p.getActiveTokens;p.getActiveTokens=()=>[];
  await phases(5);p.getActiveTokens=active;
  assert.equal(carryingObstacle(p.system),false);assert.equal(scene.regions.length,1);
});

for(const config of [0,1,2,3,4].map(visibility=>visibility===3?{hidden:true,visibility,ownership:{default:2,abcDEF1234567890:0,DEFabc1234567890:3}}:{hidden:false,visibility,ownership:{default:0}}))
  test(`a plain 50 px v14 obstacle keeps visibility ${config.visibility}, hidden and ownership when carried and put down`,async()=>{
    const {p}=walker(),obstacle=crate();
    Object.assign(obstacle.source,structuredClone(config));
    const settings=({hidden,visibility,ownership})=>({hidden,visibility,ownership});
    await pickingUp(p,obstacle);
    assert.deepEqual(settings(carriedEntry(p).region),config);
    regionCount(0);
    await puttingDown(p);
    regionCount(1);carryingIs(p,false);
    assert.deepEqual(settings(scene.regions[0].toObject()),config);
  });

test("a player may pick up a default Region but cannot target hidden or restricted obstacles by id",async()=>{
  const {p,foot}=walker(),obstacle=crate();
  const pick=()=>execute({action:"pickUpObstacle",actorUuid:p.uuid,payload:{regionId:obstacle.id}},owner);
  const defaults={hidden:false,visibility:4,ownership:{default:0}};
  const choices=()=>{const gm=game.user;try{game.user=owner;return obstacleChoices(foot);}finally{game.user=gm;}};
  for(const patch of [{hidden:true},{visibility:1},{visibility:3}]) {
    Object.assign(obstacle.source,defaults,patch);
    assert.deepEqual(choices(),[]);
    assert.equal(obstacleChoices(foot,{gm:true}).length,1);
    await assert.rejects(pick(),/Choose an obstacle Region/);
    regionCount(1);storeIs({});carryingIs(p,false);
  }
  obstacle.testUserPermission=(user,level)=>user===owner&&level==="OBSERVER";
  assert.equal(choices().length,1);
  Object.assign(obstacle.source,defaults);
  assert.equal(choices().length,1);
  assert.match(await pick(),/picked up Crate/);
});

test("an explicit denial overrides wider access for the requesting player",async()=>{
  const {p,foot}=walker(),obstacle=crate(),user={id:"abcDEF1234567890",isGM:false};
  obstacle.source.ownership={default:2,[user.id]:0};
  const gm=game.user;
  try{game.user=user;assert.deepEqual(obstacleChoices(foot),[]);}finally{game.user=gm;}
  p.testUserPermission=requester=>requester===user||requester.isGM;
  await assert.rejects(execute({action:"pickUpObstacle",actorUuid:p.uuid,payload:{regionId:obstacle.id}},user),/Choose an obstacle Region/);
  regionCount(1);storeIs({});carryingIs(p,false);
});

test("a player's timed pick-up cannot take a Region hidden before completion",async()=>{
  const {p,foot}=walker(),obstacle=crate();
  await command("start");Object.assign(foot,{x:100,y:100,width:0.25,height:0.25});
  await execute({action:"pickUpObstacle",actorUuid:p.uuid,payload:{regionId:obstacle.id,tokenUuid:foot.uuid,phase:phaseKey(encounter())}},owner);
  obstacle.source.hidden=true;
  assert.match(String(await phases(5)),/pick-up cancelled/);
  regionCount(1);carryingIs(p,false);assert.equal(carriedEntry(p),null);
});

test("a tampered carried record can't create a Region, and nothing on a Region is silently lost",async()=>{
  const {p}=walker(),obstacle=crate(),original=structuredClone(obstacle.source);
  obstacle.source.behaviors=[{type:"executeScript",system:{source:"evil()"}}];
  await assert.rejects(command("pickUpObstacle",p,{regionId:obstacle.id}),/can't be carried: it has Region behaviors, which would be lost\./);
  obstacle.source.behaviors=[];obstacle.source.flags.core={note:1};
  await assert.rejects(command("pickUpObstacle",p,{regionId:obstacle.id}),/it has other flags, which would be lost/);
  assert.equal(scene.regions.length,1);
  obstacle.source.flags=original.flags;Object.assign(obstacle.source,{color:"#336699",visibility:2,highlightMode:"shapes",locked:true});
  await command("pickUpObstacle",p,{regionId:obstacle.id});
  const entry=carriedEntry(p);
  assert.deepEqual(Object.keys(entry.region).sort(),["color","flags","highlightMode","locked","name","restriction","shapes","visibility"]);
  assert.equal(entry.carrier,p.uuid);
  p.system.carriedObstacle={id:"forged",name:"Crate",region:{name:"Trap",behaviors:[{type:"executeScript"}],shapes:[rect(0,0,50,50)],flags:{"ballistic-asphalt":{terrain:{kind:"obstacle"}}}}};
  assert.match(await command("putDownObstacle",p),/put down Crate on the carrier's square\.$/);
  assert.equal(carryingObstacle(p.system),false);assert.deepEqual(p.system.carriedObstacle,{});
  const placed=scene.regions[0].toObject();
  assert.equal(placed.behaviors,undefined);assert.equal(placed.name,"Crate");
  assert.deepEqual([placed.color,placed.visibility,placed.highlightMode,placed.locked],["#336699",2,"shapes",true]);
  p.system.carriedObstacle={id:"forged",name:"Crate"};
  await assert.rejects(execute({action:"putDownObstacle",actorUuid:p.uuid,payload:{}},owner),error=>error.message===NO_CARRIED_RECORD);
  assert.equal(scene.regions.length,1);
  assert.equal(obstacleCarryContext({sheetId:"s",person:p,state:{active:false},choices:[],...carriedStatus(p)}).obstacleCarry.putDownUnavailable,NO_CARRIED_RECORD);
  assert.equal(obstacleCarryContext({sheetId:"s",person:p,state:{active:false},choices:[],...carriedStatus(p,{gm:true})}).obstacleCarry.putDownUnavailable,"");
  assert.match(await command("putDownObstacle",p),/no stored obstacle matches this character's record, so the record was cleared/);
  assert.equal(carryingObstacle(p.system),false);assert.equal(scene.regions.length,1);
  await command("pickUpObstacle",p,{regionId:scene.regions[0].id});
  p.system.carriedObstacle={};
  const second=region("Second crate",{kind:"obstacle"});
  await assert.rejects(command("pickUpObstacle",p,{regionId:second.id}),/already carrying an obstacle/);
  assert.equal(Object.keys(game.settings.get("ballistic-asphalt","carriedObstacles")).length,1);
  assert.equal(obstacleCarryContext({sheetId:"s",person:p,state:{active:false},choices:obstacleChoices(scene.tokens[0]),...carriedStatus(p)}).obstacleCarry.pickUpUnavailable,"");
  assert.match(await command("putDownObstacle",p),/put down Crate/);
  await command("pickUpObstacle",p,{regionId:second.id});
  await setCarried(p,stored=>{stored.region.behaviors=[{type:"executeScript"}];stored.region.flags.core={x:1};});
  await command("putDownObstacle",p);
  const last=scene.regions.at(-1).toObject();
  assert.equal(last.behaviors,undefined);assert.equal(last.flags.core,undefined);
  await command("pickUpObstacle",p,{regionId:scene.regions.at(-1).id});
  await setCarried(p,stored=>{stored.region.flags["ballistic-asphalt"].terrain={kind:"fixedObstacle",dp:10};});
  await assert.rejects(command("putDownObstacle",p),/Only movable obstacle Regions can be carried/);
});

test("the GM can set down an obstacle whose unlinked carrier's counter was recreated",async()=>{
  const {p}=walker(),obstacle=crate();
  await command("pickUpObstacle",p,{regionId:obstacle.id});
  const copy=driver("Carrier copy");copy.system.pedestrian={pace:"stationary"};copy.system.carriedObstacle=structuredClone(p.system.carriedObstacle);
  game.actors.push(copy);scene.tokens[0].actor=copy;
  await assert.rejects(execute({action:"putDownObstacle",actorUuid:copy.uuid,payload:{}},owner),/record of this carried obstacle is missing/);
  assert.equal(carriedEntry(copy,{gm:true}),null);
  documents.delete(p.uuid);
  // Once the carrier is gone, its owner still can't; only the GM can.
  const before=structuredClone(game.settings.get("ballistic-asphalt","carriedObstacles"));
  await assert.rejects(execute({action:"putDownObstacle",actorUuid:copy.uuid,payload:{}},owner),/carrier no longer exists; the GM must finish or correct it/);
  assert.deepEqual(game.settings.get("ballistic-asphalt","carriedObstacles"),before);assert.equal(scene.regions.length,0);
  await command("start");Object.assign(scene.tokens[0],{x:100,y:100,width:0.25,height:0.25});
  assert.match(await command("putDownObstacle",copy),/put down Crate/);
  assert.equal(scene.regions.length,1);assert.deepEqual(game.settings.get("ballistic-asphalt","carriedObstacles"),{});
});

test("rollbacks check what persisted, including writes that throw after saving",async()=>{
  const {p}=walker(),obstacle=crate(),update=p.update.bind(p);
  await command("pickUpObstacle",p,{regionId:obstacle.id});
  p.update=async changes=>{await update(changes);throw new Error("hook failed after saving");};
  assert.match(await command("putDownObstacle",p),/put down Crate/);
  assert.equal(scene.regions.length,1);assert.equal(carryingObstacle(p.system),false);
  assert.deepEqual(game.settings.get("ballistic-asphalt","carriedObstacles"),{});
  p.update=update;
  await command("pickUpObstacle",p,{regionId:scene.regions[0].id});
  await command("start");Object.assign(scene.tokens[0],{x:100,y:100,width:0.25,height:0.25});
  await command("putDownObstacle",p);
  let dropped=false;
  p.update=async changes=>{
    if(!dropped&&"system.carriedObstacle" in changes){dropped=true;return update(Object.fromEntries(Object.entries(changes).filter(([path])=>path!=="system.personalOperation")));}
    return update(changes);
  };
  await phases(4);
  assert.match(await command("next"),/put down Crate/);
  p.update=update;
  assert.equal(dropped,true);
  assert.equal(scene.regions.length,1);
  assert.equal(carryingObstacle(p.system),false);assert.deepEqual(p.system.personalOperation,{});
  assert.deepEqual(game.settings.get("ballistic-asphalt","carriedObstacles"),{});
  await command("end");
  p.update=async changes=>{await update(changes);throw new Error("hook failed after saving");};
  assert.match(await command("pickUpObstacle",p,{regionId:scene.regions[0].id}),/picked up Crate/);
  p.update=update;
  assert.equal(scene.regions.length,0);assert.ok(carriedEntry(p));
  const create=scene.createEmbeddedDocuments;
  scene.createEmbeddedDocuments=async(...args)=>{await create(...args);throw new Error("create hook failed after saving");};
  assert.match(await command("putDownObstacle",p),/put down Crate/);
  scene.createEmbeddedDocuments=create;
  assert.equal(scene.regions.length,1);assert.equal(carriedEntry(p),null);assert.equal(carryingObstacle(p.system),false);
});

test("an obstacle keeps its size on a scene with a different scale",async()=>{
  const {p}=walker(),obstacle=crate();
  await command("pickUpObstacle",p,{regionId:obstacle.id});
  assert.equal(carriedEntry(p).from.scale,100);
  scene.grid.size=200;Object.assign(scene.tokens[0],{x:200,y:200});
  await command("putDownObstacle",p);
  const [shape]=scene.regions[0].toObject().shapes;
  assert.equal(shape.width,100);assert.equal(shape.height,100);
  const snapshot={region:{name:"Bend",shapes:[{type:"polygon",points:[0,0,40,0,40,40],gridBased:false,hole:false}],flags:{"ballistic-asphalt":{terrain:{kind:"obstacle"}}}},from:{elevation:0,scale:100}};
  const points=placedObstacleData(snapshot,scene.tokens[0],{x:500,y:500},50).shapes[0].points;
  assert.equal(Math.max(points[0],points[2],points[4])-Math.min(points[0],points[2],points[4]),20);
});

test("a concave obstacle is put down with part of it under the carrier",async()=>{
  const {p}=walker();
  const u=region("Barrier",{kind:"obstacle"},{type:"polygon",points:[100,100,300,100,300,300,260,300,260,140,140,140,140,300,100,300],gridBased:false,hole:false});
  assert.deepEqual(obstacleChoices(scene.tokens[0]).map(choice=>choice.id),[u.id]);
  await command("pickUpObstacle",p,{regionId:u.id});
  assert.match(await command("putDownObstacle",p),/put down Barrier/);
  const placed=scene.regions[0].toObject().shapes[0].points,outline=[];
  for(let index=0;index<placed.length;index+=2)outline.push({x:placed[index]/100,y:placed[index+1]/100});
  assert.equal(obstacleInReach({x:1.125,y:1.125},outline),true);
  assert.deepEqual(obstacleChoices(scene.tokens[0]).map(choice=>choice.id),[scene.regions[0].id]);
});

test("a carrier aboard a vehicle can't fire its weapons",async()=>{
  const p=driver("Gunner"),q=driver("Target pilot"),a=vehicle("Car",p),b=vehicle("Target car",q);
  p.system.onFoot=false;p.system.seatedVehicle=a.uuid;game.actors.push(p,q,a,b);token(a,0,400,0);const target=token(b,0,0,180);canvas.scene=scene;
  const weapon=await gun(a);await command("start");
  p.system.carriedObstacle={id:"scene.crate",name:"Crate"};
  await assert.rejects(command("attack",a,{itemId:weapon.id,person:p.id,targetUuid:target.uuid,side:"front"}),error=>error.message===CARRYING_WEAPON_REFUSAL);
  await assert.rejects(command("automatic",a,{itemId:weapon.id,person:p.id}),error=>error.message===CARRYING_WEAPON_REFUSAL);
  assert.equal(weapon.system.ammunition.value,20);assert.equal(weapon.system.automatic,false);
  p.system.carriedObstacle={};
  await command("attack",a,{itemId:weapon.id,person:p.id,targetUuid:target.uuid,side:"front",modifier:20});
  assert.equal(weapon.system.ammunition.value,19);
});

test("an unlinked pedestrian's pending obstacle handling completes",async()=>{
  const p=driver("Extra");p.system.pedestrian={pace:"stationary"};
  Object.assign(token(p,100,100,0),{width:0.25,height:0.25,actorLink:false});canvas.scene=scene;
  assert.equal(game.actors.includes(p),false);
  const obstacle=crate();
  await command("start");Object.assign(scene.tokens[0],{x:100,y:100,width:0.25,height:0.25});
  assert.ok(saved.participants.includes(p.uuid));
  await command("pickUpObstacle",p,{regionId:obstacle.id});
  await phases(5);
  assert.equal(carryingObstacle(p.system),true);assert.deepEqual(p.system.personalOperation,{});
  await command("putDownObstacle",p);await command("end");await command("start");
  assert.deepEqual(p.system.personalOperation,{});
});

test("a Region changed during the pick-up is left in place",async()=>{
  const {p}=walker(),obstacle=crate(),update=p.update.bind(p);
  p.update=async changes=>{await update(changes);obstacle.source.name="Renamed crate";};
  await assert.rejects(command("pickUpObstacle",p,{regionId:obstacle.id}),/changed during the pick-up/);
  p.update=update;
  assert.equal(scene.regions.length,1);assert.equal(carryingObstacle(p.system),false);
  assert.deepEqual(game.settings.get("ballistic-asphalt","carriedObstacles"),{});
});

test("an interrupted put-down is finished, not repeated",async()=>{
  const {p}=walker(),obstacle=crate();
  await command("pickUpObstacle",p,{regionId:obstacle.id});
  const set=game.settings.set;let saves=0;game.settings.set=async(...args)=>{if(++saves>1)throw new Error("disconnected");return set(...args);};
  const remove=scene.deleteEmbeddedDocuments;scene.deleteEmbeddedDocuments=async()=>{};
  await assert.rejects(command("putDownObstacle",p),/must remove one copy/);
  game.settings.set=set;scene.deleteEmbeddedDocuments=remove;
  assert.equal(scene.regions.length,1);assert.ok(carriedEntry(p));
  assert.match(await command("putDownObstacle",p),/already put down/);
  assert.equal(scene.regions.length,1,"no second Region");
  assert.equal(carriedEntry(p),null);assert.equal(carryingObstacle(p.system),false);
});

test("the sheet doesn't offer Regions a pick-up would refuse for losing data",()=>{
  walker();const plain=crate(),scripted=region("Scripted",{kind:"obstacle"});
  scripted.source.behaviors=[{type:"executeScript"}];
  assert.deepEqual(obstacleChoices(scene.tokens[0]).map(choice=>choice.id),[plain.id]);
});

test("interrupted transfers can't be used to copy an obstacle",async()=>{
  const {p}=walker(),obstacle=crate(),other=driver("Helper");other.system.pedestrian={pace:"stationary"};game.actors.push(other);
  Object.assign(token(other,100,100,0),{width:0.25,height:0.25});
  const remove=scene.deleteEmbeddedDocuments;
  await command("pickUpObstacle",p,{regionId:obstacle.id});
  scene.regions.push(obstacle);
  await assert.rejects(command("putDownObstacle",p),/original obstacle Region is still on its scene/);
  assert.equal(scene.regions.length,1);
  scene.regions.splice(0,1);
  const set=game.settings.set;let saves=0;game.settings.set=async(...args)=>{if(++saves>1)throw new Error("disconnected");return set(...args);};
  scene.deleteEmbeddedDocuments=async()=>{};
  await assert.rejects(command("putDownObstacle",p),/must remove one copy/);
  game.settings.set=set;scene.deleteEmbeddedDocuments=remove;
  const placed=scene.regions[0];
  await assert.rejects(command("pickUpObstacle",other,{regionId:placed.id,tokenUuid:scene.tokens[1].uuid}),/last put-down isn't finished/);
  placed.source.shapes=[rect(700,700,50,50)];
  await assert.rejects(command("putDownObstacle",p),/left a misplaced copy/);
  assert.ok(carriedEntry(p));
  placed.source.shapes=[rect(88,88,50,50)];
  assert.match(await command("putDownObstacle",p),/already put down/);
  assert.equal(scene.regions.length,1);assert.equal(carriedEntry(p),null);
});

test("every weapon command refuses a carrier through the shared guard",async()=>{
  const p=driver("Carrier"),car=vehicle("Car",p);p.system.pedestrian={pace:"stationary"};game.actors.push(p,car);
  token(p,100,100,0);token(car,0,400,0);canvas.scene=scene;
  await command("start");
  p.system.carriedObstacle={id:"scene.crate",name:"Crate"};
  for(const action of WEAPON_ACTIONS)for(const actor of [p,car])
    await assert.rejects(command(action,actor,{person:p.id,itemId:"none"}),error=>error.message===CARRYING_WEAPON_REFUSAL,`${action} by ${actor.name}`);
  const weapon=await gun(car);weapon.system.automatic=true;
  await assert.rejects(command("automatic",car,{person:p.id,itemId:weapon.id}),error=>error.message!==CARRYING_WEAPON_REFUSAL);
  assert.equal(weaponUseRefusal(p.system),CARRYING_WEAPON_REFUSAL);
  p.system.carriedObstacle={};assert.equal(weaponUseRefusal(p.system),null);
});

test("a retried pick-up finishes an interrupted one instead of copying the Region",async()=>{
  const {p}=walker(),obstacle=crate(),other=driver("Helper");other.system.pedestrian={pace:"stationary"};game.actors.push(other);
  const helperFoot=Object.assign(token(other,100,100,0),{width:0.25,height:0.25});
  const set=game.settings.set,remove=scene.deleteEmbeddedDocuments;let writes=0;
  game.settings.set=async(...args)=>{if(++writes>1)throw new Error("disconnected");return set(...args);};
  scene.deleteEmbeddedDocuments=async()=>{throw new Error("disconnected");};
  // The failed writes' own text reaches only the GM's notice (issue #190).
  const gm=gmNotices();
  await assert.rejects(command("pickUpObstacle",p,{regionId:obstacle.id}),error=>!/disconnected/.test(error.message)&&/The obstacle Region was not removed \(the GM has the reason\); the GM's carried-obstacle record was not cleared, so pick the obstacle up again to finish the pick-up\./.test(error.message));
  assert.ok(gm.includes("The obstacle Region was not removed: disconnected.")&&gm.every(text=>text.endsWith(": disconnected.")),gm.join("\n"));
  game.settings.set=set;scene.deleteEmbeddedDocuments=remove;
  assert.equal(scene.regions.length,1);assert.ok(carriedEntry(p));
  await assert.rejects(command("pickUpObstacle",other,{regionId:obstacle.id,tokenUuid:helperFoot.uuid}),/Another character's pick-up of this obstacle isn't finished/);
  assert.deepEqual(obstacleChoices(helperFoot),[]);
  assert.deepEqual(obstacleChoices(scene.tokens[0]).map(choice=>choice.id),[obstacle.id]);
  await assert.rejects(command("putDownObstacle",p),/original obstacle Region is still on its scene; pick it up again/);
  const view=obstacleCarryContext({sheetId:"s",person:p,state:{active:false},choices:obstacleChoices(scene.tokens[0]),...carriedStatus(p)}).obstacleCarry;
  assert.deepEqual([view.resuming,view.resumeName,view.carrying,view.pickUpUnavailable,view.choices.map(choice=>choice.id)],[true,"Crate","",'',[obstacle.id]]);
  assert.match(readFileSync(new URL("../templates/record-sheet.hbs",import.meta.url),"utf8"),/data-obstacle-resume>An earlier pick-up of \{\{obstacleCarry\.resumeName\}\}/);
  await command("start");Object.assign(scene.tokens[0],{x:100,y:100,width:0.25,height:0.25,elevation:12});
  scene.grid.size=200;Object.assign(scene.tokens[0],{x:200,y:200});obstacle.source.shapes=[rect(250,200,100,100)];
  assert.match(await command("pickUpObstacle",p,{regionId:obstacle.id}),/picked up Crate/);
  assert.equal(scene.regions.length,0);assert.equal(Object.keys(game.settings.get("ballistic-asphalt","carriedObstacles")).length,1);
  assert.equal(carryingObstacle(p.system),true);
  assert.deepEqual([carriedEntry(p).from.elevation,carriedEntry(p).from.scale],[12,200]);
});

// Issue #190: a failed read-back of the GM's store after a write keeps its own text for the GM.
test("a failed store read after a pick-up write reaches only the GM's notice",async()=>{
  const {p}=walker(),obstacle=crate(),set=game.settings.set,get=game.settings.get;let armed=false;
  game.settings.set=async(...args)=>{const result=await set(...args);if(args[1]==="carriedObstacles")armed=true;return result;};
  game.settings.get=function(...args){if(armed&&args[1]==="carriedObstacles"){armed=false;throw new Error("disk read fault");}return get.apply(this,args);};
  const gm=gmNotices();
  try{await assert.rejects(command("pickUpObstacle",p,{regionId:obstacle.id}),error=>!/disk read fault/.test(error.message)&&/the GM has the reason/.test(error.message));}
  finally{game.settings.set=set;game.settings.get=get;}
  assert.ok(gm.includes("The GM's carried-obstacle records could not be read: disk read fault."),gm.join("\n"));
});

test("a pick-up rollback says which records the GM must clear",async()=>{
  const {p}=walker(),obstacle=crate(),update=p.update.bind(p),remove=scene.deleteEmbeddedDocuments;
  scene.deleteEmbeddedDocuments=async()=>{};
  let writes=0;p.update=async changes=>++writes===1?update(changes):p;
  await assert.rejects(command("pickUpObstacle",p,{regionId:obstacle.id}),/The obstacle Region was not removed; the character's carried-obstacle record was not cleared, so the GM must clear it with Put down\./);
  p.update=update;scene.deleteEmbeddedDocuments=remove;
  assert.equal(carryingObstacle(p.system),true);assert.equal(carriedEntry(p),null);assert.equal(scene.regions.length,1);
  assert.match(await command("putDownObstacle",p),/record was cleared/);
  assert.equal(carryingObstacle(p.system),false);
});

test("the GM finishes an interrupted pick-up for a recreated unlinked carrier",async()=>{
  const {p}=walker(),obstacle=crate();
  const set=game.settings.set,remove=scene.deleteEmbeddedDocuments;let writes=0;
  game.settings.set=async(...args)=>{if(++writes>1)throw new Error("disconnected");return set(...args);};
  scene.deleteEmbeddedDocuments=async()=>{throw new Error("disconnected");};
  await assert.rejects(command("pickUpObstacle",p,{regionId:obstacle.id}),/the GM has the reason/);
  game.settings.set=set;scene.deleteEmbeddedDocuments=remove;
  const id=carriedEntry(p).id;
  const copy=carrierCopy({carriedObstacle:{id,name:"Crate"}});
  replaces(copy,p);
  await assert.rejects(execute({action:"pickUpObstacle",actorUuid:copy.uuid,payload:{regionId:obstacle.id}},owner),/already carrying|isn't finished/);
  const view=obstacleCarryContext({sheetId:"s",person:copy,state:{active:false},choices:[],...carriedStatus(copy,{gm:true})}).obstacleCarry;
  assert.equal(view.resuming,true);assert.deepEqual(view.choices.map(choice=>choice.id),[obstacle.id]);
  assert.match(await command("pickUpObstacle",copy,{regionId:obstacle.id}),/picked up Crate/);
  assert.equal(scene.regions.length,0);assert.equal(carriedEntry(copy).carrier,copy.uuid);
  assert.match(await command("putDownObstacle",copy),/put down Crate/);
  assert.equal(scene.regions.length,1);assert.deepEqual(carriedStore(),{});
});

test("the GM takes over an orphaned reservation even when the new counter has no record",async()=>{
  const {p}=walker(),obstacle=crate();
  const set=game.settings.set,remove=scene.deleteEmbeddedDocuments;let writes=0;
  game.settings.set=async(...args)=>{if(++writes>1)throw new Error("disconnected");return set(...args);};
  scene.deleteEmbeddedDocuments=async()=>{throw new Error("disconnected");};
  await assert.rejects(command("pickUpObstacle",p,{regionId:obstacle.id}),/the GM has the reason/);
  game.settings.set=set;scene.deleteEmbeddedDocuments=remove;
  assert.equal(carryingObstacle(p.system),false);
  const copy=carrierCopy();
  replaces(copy,p);
  await assert.rejects(execute({action:"pickUpObstacle",actorUuid:copy.uuid,payload:{regionId:obstacle.id}},owner),/^Error: Another character's pick-up of this obstacle isn't finished and that character no longer exists; the GM can take it over by picking it up through a character, or cancel it with cancelObstaclePickUp\.$/);
  const real=scene.tokens[0],other={id:"other",regions:new Collection()};game.scenes={contents:[scene,other],get:id=>[scene,other].find(s=>s.id===id)};
  copy.getActiveTokens=()=>[{documentName:"Token",actor:copy,parent:other},real];canvas.scene=other;
  assert.match(await command("pickUpObstacle",copy,{regionId:obstacle.id,tokenUuid:real.uuid}),/picked up Crate/);
  regionCount(0);assert.equal(Object.values(carriedStore()).length,1);
  assert.equal(carriedEntry(copy).carrier,copy.uuid);
});

test("an interrupted put-down is only reconciled with a placement on the carrier's own scene",async()=>{
  const {p}=walker(),obstacle=crate();
  await command("pickUpObstacle",p,{regionId:obstacle.id});
  const id=carriedEntry(p).id;
  const elsewhere=new RegionDocument();elsewhere.id="shared";Object.assign(elsewhere.source,{name:"Crate",shapes:[rect(0,0,50,50)],flags:{"ballistic-asphalt":{terrain:{kind:"obstacle"},placedFrom:id}}});
  const other={id:"other",regions:new Collection(elsewhere)};elsewhere.parent=other;
  const local=region("Local crate",{kind:"obstacle"});local.id="shared";
  game.scenes={contents:[scene,other],get:sceneId=>[scene,other].find(candidate=>candidate.id===sceneId)};
  await assert.rejects(command("putDownObstacle",p),/left a copy of this obstacle without saving its destination/);
  assert.ok(carriedEntry(p));
});

test("only the GM's record authorises an obstacle operation; the mirror is display only",async()=>{
  const {p}=walker(),obstacle=crate();
  await command("start");Object.assign(scene.tokens[0],{x:100,y:100,width:0.25,height:0.25});
  p.system.personalOperation={kind:"obstacleCarry",action:"pickUp",owner:p.uuid,encounter:saved.id,scene:scene.id,token:scene.tokens[0].id,region:obstacle.id,at:0};
  assert.match(await command("next"),/obstacle handling cancelled; the GM has no record of it/);
  assert.equal(scene.regions.length,1);assert.equal(carryingObstacle(p.system),false);assert.deepEqual(p.system.personalOperation,{});
  await command("pickUpObstacle",p,{regionId:obstacle.id});
  assert.equal(obstacleOperation(p).at-obstacleOperation(p).start,5);
  p.system.personalOperation.at=0;
  await command("next");
  assert.equal(scene.regions.length,1,"not completed early");
  p.system.personalOperation={};
  await assert.rejects(command("pickUpObstacle",p,{regionId:obstacle.id}),/Finish the pending action before handling an obstacle/);
  const view=obstacleCarryContext({sheetId:"s",person:p,state:saved,choices:obstacleChoices(scene.tokens[0]),...carriedStatus(p)}).obstacleCarry;
  assert.equal(view.pickUpUnavailable,"Finish the pending action before handling an obstacle.","the sheet reads the GM's record too");
  await phases(4);
  assert.equal(carryingObstacle(p.system),true);
  assert.equal(obstacleOperation(p),null);
});

test("the GM sees and can take over orphaned reservations from the sheet, or cancel them",async()=>{
  const {p}=walker(),obstacle=crate();
  const set=game.settings.set,remove=scene.deleteEmbeddedDocuments;let writes=0;
  game.settings.set=async(...args)=>{if(++writes>1)throw new Error("disconnected");return set(...args);};
  scene.deleteEmbeddedDocuments=async()=>{throw new Error("disconnected");};
  await assert.rejects(command("pickUpObstacle",p,{regionId:obstacle.id}),/the GM has the reason/);
  game.settings.set=set;scene.deleteEmbeddedDocuments=remove;
  const copy=carrierCopy();
  replaces(copy,p);
  const foot=scene.tokens[0];
  assert.deepEqual(obstacleChoices(foot),[],"hidden from players");
  assert.deepEqual(obstacleChoices(foot,{gm:true}).map(choice=>choice.id),[obstacle.id],"offered to the GM");
  const status=carriedStatus(copy,{gm:true});
  const entryId=Object.keys(game.settings.get("ballistic-asphalt","carriedObstacles"))[0];
  const view=gm=>obstacleCarryContext({sheetId:"s",person:copy,state:{active:false},choices:obstacleChoices(foot,{gm}),...status,corrections:obstacleCorrections(copy,scene),gm}).obstacleCarry;
  assert.deepEqual(view(true).cancellable,[{entryId,name:"Crate",mode:"cancel",label:"Crate"}]);assert.deepEqual(view(false).cancellable,[]);
  assert.match(readFileSync(new URL("../templates/record-sheet.hbs",import.meta.url),"utf8"),/data-action="cancelObstaclePickUp"/);
  // The Region gains behaviors and becomes immovable: it can't be picked up,
  // but the GM can still cancel the reservation, leaving it as it is.
  Object.assign(obstacle.source,{behaviors:[{type:"executeScript"}]});obstacle.source.flags["ballistic-asphalt"].terrain.immovable=true;
  await assert.rejects(pickingUp(copy,obstacle),/can't be moved/);
  await assert.rejects(execute({action:"cancelObstaclePickUp",actorUuid:copy.uuid,payload:{entryId}},owner),/Only the GM/);
  assert.match(await command("cancelObstaclePickUp",copy,{entryId}),/interrupted pick-up of Crate cancelled; the obstacle stays where it is/);
  storeIs({});
  regionCount(1);assert.deepEqual(obstacle.source.behaviors,[{type:"executeScript"}]);
  await assert.rejects(command("cancelObstaclePickUp",copy,{entryId}),/No interrupted pick-up/);
});

test("cancelling a carrier's own interrupted pick-up clears its mirrored record and pending operation",async()=>{
  const {p}=walker(),obstacle=crate();
  await command("start");Object.assign(scene.tokens[0],{x:100,y:100,width:0.25,height:0.25});
  await command("pickUpObstacle",p,{regionId:obstacle.id});
  // At the deadline the Region delete is lost and the rollback can't finish.
  const set=game.settings.set,remove=scene.deleteEmbeddedDocuments,update=p.update.bind(p);let writes=0;
  // The first write consumes the operation; the copy is the second.
  game.settings.set=async(...args)=>{if(args[1]==="carriedObstacles"&&++writes>2)cut();return set(...args);};
  scene.deleteEmbeddedDocuments=async()=>{throw new Error("disconnected");};
  p.update=async changes=>"system.carriedObstacle" in changes&&!Object.keys(changes["system.carriedObstacle"].value??{}).length?p:update(changes);
  await phases(5).catch(()=>{});
  game.settings.set=set;scene.deleteEmbeddedDocuments=remove;p.update=update;
  assert.ok(carriedEntry(p));carryingIs(p,true);
  const entryId=carriedEntry(p).id;
  correctionsAre(p,[{entryId,name:"Crate",mode:"cancel"}]);
  await command("cancelObstaclePickUp",p,{entryId});
  carryingIs(p,false);assert.equal(carriedEntry(p),null);assert.equal(obstacleOperation(p),null);
  assert.equal(scene.regions.length,1);
});

test("cancelling by entry id leaves other obstacles and unrelated pending actions alone",async()=>{
  const {p}=walker(),first=crate();
  // p carries a crate picked up on this scene, whose Region is gone.
  await pickingUp(p,first);
  const carried=carriedEntry(p);
  // An orphaned interrupted pick-up elsewhere reuses the same embedded id.
  const other={id:"other",regions:new Collection()};const ghost=new RegionDocument();ghost.id=first.id;ghost.parent=other;Object.assign(ghost.source,{name:"Ghost",shapes:[rect(0,0,50,50)],flags:{"ballistic-asphalt":{terrain:{kind:"obstacle"}}}});other.regions.push(ghost);
  game.scenes={contents:[scene,other],get:id=>[scene,other].find(candidate=>candidate.id===id)};
  const store=carriedStore();
  store["other.ghost"]={id:"other.ghost",name:"Ghost",carrier:"Actor.gone",region:carried.region,from:{scene:"other",region:first.id,elevation:0,level:null,scale:100}};
  await saveStore(store);
  // Only entries reachable from this character's scene are offered, by id.
  noCorrections(p);
  await assert.rejects(cancelling(p,"other.ghost"),/No interrupted pick-up/);
  await assert.rejects(cancelling(p,carried.id),/No interrupted pick-up/);
  assert.deepEqual(carriedEntry(p),carried,"the carried obstacle's copy is untouched");
  // Cancelling an orphan on this scene keeps an unrelated pending put-down.
  await command("start");Object.assign(scene.tokens[0],{x:100,y:100,width:0.25,height:0.25});
  await command("putDownObstacle",p);
  const pending=obstacleOperation(p);
  scene.regions.push(ghost);ghost.parent=scene;
  await saveStore({...carriedStore(),"other.ghost":{...store["other.ghost"],from:{...store["other.ghost"].from,scene:scene.id}}});
  assert.match(await cancelling(p,"other.ghost"),/interrupted pick-up of Ghost cancelled/);
  assert.deepEqual(obstacleOperation(p),pending);assert.equal(p.system.personalOperation.action,"putDown");
  assert.deepEqual(carriedEntry(p),carried);
});

test("a handling command that failed before committing never runs later",async()=>{
  const {p}=walker(),obstacle=crate();
  await command("start");Object.assign(scene.tokens[0],{x:100,y:100,width:0.25,height:0.25});
  const set=game.settings.set,update=p.update.bind(p);let writes=0;
  game.settings.set=async(...args)=>{if(args[1]==="carriedObstacles"&&++writes>1)throw new Error("disconnected");return set(...args);};
  p.update=async changes=>"system.personalOperation" in changes?p:update(changes);
  await assert.rejects(command("pickUpObstacle",p,{regionId:obstacle.id}),/The obstacle action was not saved/);
  game.settings.set=set;p.update=update;
  assert.equal(obstacleOperation(p).committed,false);
  assert.match(await command("next"),/obstacle handling cancelled; its command didn't finish/);
  assert.equal(obstacleOperation(p),null);
  await phases(5);
  assert.equal(scene.regions.length,1);assert.equal(carryingObstacle(p.system),false);
});

test("the GM gives an orphaned carried obstacle to a recreated carrier with no record",async()=>{
  const {p,obstacle}=await carrying();
  const id=carriedEntry(p).id;
  const copy=carrierCopy();
  game.actors.push(copy);scene.tokens[0].actor=copy;
  correctionsAre(copy,[],"not while the original carrier exists");
  documents.delete(p.uuid);
  assert.deepEqual(obstacleCorrections(copy,scene),[{entryId:id,name:"Crate",mode:"adopt"}]);
  const view=obstacleCarryContext({sheetId:"s",person:copy,state:{active:false},choices:[],...carriedStatus(copy,{gm:true}),corrections:obstacleCorrections(copy,scene),gm:true}).obstacleCarry;
  assert.deepEqual(view.adoptable.map(fix=>fix.entryId),[id]);
  assert.match(readFileSync(new URL("../templates/record-sheet.hbs",import.meta.url),"utf8"),/data-action="adoptCarriedObstacle"/);
  await assert.rejects(execute({action:"adoptCarriedObstacle",actorUuid:copy.uuid,payload:{entryId:id}},owner),/Only the GM/);
  assert.match(await adopting(copy,id),/now carries Crate/);
  assert.equal(carriedEntry(copy).carrier,copy.uuid);carryingIs(copy,true);
  noCorrections(copy);
  assert.match(await puttingDown(copy),/put down Crate/);
  assert.equal(scene.regions.length,1);
});

test("pre-review follow-ups: failed commits restore the character, forged mirrors reach nothing, placed put-downs reconcile at once",async()=>{
  const {p}=walker(),obstacle=crate();
  await command("start");Object.assign(scene.tokens[0],{x:100,y:100,width:0.25,height:0.25});
  const set=game.settings.set;let writes=0;
  game.settings.set=async(...args)=>{if(args[1]==="carriedObstacles"&&++writes===2)throw new Error("disconnected");return set(...args);};
  await assert.rejects(command("pickUpObstacle",p,{regionId:obstacle.id}),/the GM has the reason/);
  game.settings.set=set;
  assert.deepEqual(p.system.personalOperation,{});assert.equal(obstacleOperation(p),null);
  await command("end");await command("pickUpObstacle",p,{regionId:obstacle.id});
  const twin=driver("Twin");twin.system.pedestrian={pace:"stationary"};twin.system.carriedObstacle={...p.system.carriedObstacle};game.actors.push(twin);
  Object.assign(token(twin,100,100,0),{width:0.25,height:0.25});
  noCorrections(twin);
  await assert.rejects(command("cancelObstaclePickUp",twin,{entryId:carriedEntry(p).id}),/No interrupted pick-up/);
  assert.ok(carriedEntry(p));
  let saves=0;game.settings.set=async(...args)=>{if(args[1]==="carriedObstacles"&&++saves>1)throw new Error("disconnected");return set(...args);};
  const remove=scene.deleteEmbeddedDocuments;scene.deleteEmbeddedDocuments=async()=>{};
  await assert.rejects(command("putDownObstacle",p),/must remove one copy/);
  game.settings.set=set;scene.deleteEmbeddedDocuments=remove;
  await command("start");Object.assign(scene.tokens[0],{x:100,y:100,width:0.25,height:0.25});
  assert.match(await command("putDownObstacle",p),/already put down/);
  assert.equal(carryingObstacle(p.system),false);assert.equal(scene.regions.length,1);
});

test("the GM finishes an orphaned put-down, and cancelling removes the reservation and its operation together",async()=>{
  const {p,obstacle}=await carrying();
  const id=carriedEntry(p).id,set=game.settings.set,remove=scene.deleteEmbeddedDocuments;
  // The put-down saves its destination first; later store writes fail.
  let saves=0;game.settings.set=async(...args)=>{if(args[1]==="carriedObstacles"&&++saves>1)throw new Error("disconnected");return set(...args);};
  scene.deleteEmbeddedDocuments=async()=>{};
  await assert.rejects(command("putDownObstacle",p),/must remove one copy/);
  game.settings.set=set;scene.deleteEmbeddedDocuments=remove;
  // The unlinked carrier is recreated with no record of the obstacle.
  const copy=carrierCopy({},p);
  assert.deepEqual(obstacleCorrections(copy,scene),[{entryId:id,name:"Crate",mode:"reconcile"}]);
  const view=obstacleCarryContext({sheetId:"s",person:copy,state:{active:false},choices:[],...carriedStatus(copy,{gm:true}),corrections:obstacleCorrections(copy,scene),gm:true}).obstacleCarry;
  assert.deepEqual(view.reconcilable.map(fix=>fix.entryId),[id]);
  assert.match(readFileSync(new URL("../templates/record-sheet.hbs",import.meta.url),"utf8"),/data-action="reconcileObstaclePutDown"/);
  await assert.rejects(execute({action:"reconcileObstaclePutDown",actorUuid:copy.uuid,payload:{entryId:id}},owner),/Only the GM/);
  await assert.rejects(command("pickUpObstacle",copy,{regionId:scene.regions[0].id}),/its carrier no longer exists; the GM must finish the orphaned put-down/);
  // Another GM removes the placed Region while the copy is being consumed: the copy is put back.
  const placed=scene.regions[0];let once=true;
  afterStore(set,async(...args)=>{if(once){once=false;await remove.call(scene,"Region",[placed.id]);}});
  await assert.rejects(reconciling(copy,id),/^Error: The correction stopped: the placed Region changed or was removed; the GM's records were put back\.$/);
  game.settings.set=set;assert.ok(carriedStore()[id]);
  scene.regions.push(placed);
  assert.match(await reconciling(copy,id),/interrupted put-down was finished/);
  storeIs({});regionCount(1);
  assert.deepEqual(obstacleChoices(scene.tokens[0]).map(choice=>choice.id),[scene.regions[0].id],"the placed obstacle can be picked up again");
  // A cancellation that can't save leaves both the reservation and its operation.
  const store={"r":{id:"r",name:"Crate",carrier:copy.uuid,region:{},from:{scene:scene.id,region:scene.regions[0].id}},[`operation:${copy.uuid}`]:{kind:"obstacleCarry",action:"pickUp",owner:copy.uuid,scene:scene.id,region:scene.regions[0].id,committed:true,encounter:"x",at:0}};
  await setStore(set,store);
  game.settings.set=async(...args)=>{if(args[1]==="carriedObstacles")cut();return set(...args);};
  await assert.rejects(cancelling(copy,"r"),/the GM has the reason/);
  game.settings.set=set;
  assert.deepEqual(Object.keys(carriedStore()).sort(),["operation:"+copy.uuid,"r"].sort());
  await cancelling(copy,"r");
  storeIs({},"removed together");
});

test("only Region configuration the carried copy keeps may be picked up",async()=>{
  const {p}=walker(),obstacle=crate();
  const refuse=async(change,pattern)=>{
    const before=structuredClone(obstacle.source);Object.assign(obstacle.source,change);
    await assert.rejects(command("pickUpObstacle",p,{regionId:obstacle.id}),pattern);
    assert.equal(scene.regions.length,1);assert.equal(carryingObstacle(p.system),false);
    obstacle.source=before;
  };
  await refuse({attachment:{token:"tokenId"}},/can't be carried: it has a token attachment, which would be lost/);
  await refuse({restriction:{enabled:true,rules:{move:true}}},/movement restriction settings can't be kept/);
  await refuse({_shapeConstraints:{}},/shape constraints/);
  await refuse({somethingNew:1},/Region settings \("somethingNew"\) that carrying can't keep/);
  await refuse({visibility:7},/"visibility" setting can't be kept/);
  for(const customProperty of [42,false,0,"",[]])await refuse({flags:{"ballistic-asphalt":{terrain:{kind:"obstacle",customProperty}}}},/its terrain settings can't be kept/);
  Object.assign(obstacle.source,{attachment:{token:null},restriction:{enabled:true,type:"move",priority:7},_shapeConstraints:null,behaviors:[],sort:3,_stats:{}});
  assert.match(await command("pickUpObstacle",p,{regionId:obstacle.id}),/picked up Crate/);
  assert.match(await command("putDownObstacle",p),/put down Crate/);
  assert.deepEqual(scene.regions[0].toObject(true).restriction,{enabled:true,type:"move",priority:7});
});

test("the sheet explains when an interrupted pick-up can't be resumed from here",async()=>{
  const {p}=walker(),obstacle=crate();
  const set=game.settings.set,remove=scene.deleteEmbeddedDocuments;let writes=0;
  game.settings.set=async(...args)=>{if(args[1]==="carriedObstacles"&&++writes>1)throw new Error("disconnected");return set(...args);};
  scene.deleteEmbeddedDocuments=async()=>{throw new Error("disconnected");};
  await assert.rejects(command("pickUpObstacle",p,{regionId:obstacle.id}),/the GM has the reason/);
  game.settings.set=set;scene.deleteEmbeddedDocuments=remove;
  obstacle.source.flags["ballistic-asphalt"].terrain.immovable=true;
  const view=gm=>obstacleCarryContext({sheetId:"s",person:p,state:{active:false},choices:obstacleChoices(scene.tokens[0],{gm}),...carriedStatus(p,{gm}),corrections:obstacleCorrections(p,scene),gm}).obstacleCarry;
  assert.equal(view(false).pickUpUnavailable,RESUME_UNAVAILABLE);
  await assert.rejects(command("pickUpObstacle",p,{regionId:obstacle.id}),/can't be moved/);
  assert.equal(view(true).cancellable.length,1,"the GM can still cancel it");
});

test("put-down checks the persisted Region, reconciliation clears a mirrored carrier, and cleanup failures don't stop the phase",async()=>{
  const {p}=walker(),obstacle=crate();
  await command("pickUpObstacle",p,{regionId:obstacle.id});
  const create=scene.createEmbeddedDocuments;
  scene.createEmbeddedDocuments=async(type,records,options)=>{const made=await create(type,records,options);made[0].source.shapes=[rect(88,88,30,30)];return made;};
  await assert.rejects(command("putDownObstacle",p),/was not placed on the carrier's square/);
  scene.createEmbeddedDocuments=create;
  assert.equal(scene.regions.length,0);assert.ok(carriedEntry(p));
  const id=carriedEntry(p).id,set=game.settings.set,remove=scene.deleteEmbeddedDocuments;
  let saves=0;game.settings.set=async(...args)=>{if(args[1]==="carriedObstacles"&&++saves>1)throw new Error("disconnected");return set(...args);};
  scene.deleteEmbeddedDocuments=async()=>{};
  await assert.rejects(command("putDownObstacle",p),/must remove one copy/);
  game.settings.set=set;scene.deleteEmbeddedDocuments=remove;
  const copy=carrierCopy({carriedObstacle:{id,name:"Crate"}});
  replaces(copy,p);
  await reconciling(copy,id);
  carryingIs(copy,false,"the mirrored record is cleared too");
  await command("start");Object.assign(scene.tokens[0],{x:100,y:100,width:0.25,height:0.25});
  await command("pickUpObstacle",copy,{regionId:scene.regions[0].id});
  let failing=true;
  game.settings.set=async(...args)=>{if(args[1]==="carriedObstacles"&&failing){failing=false;throw new Error("disconnected");}return set(...args);};
  await phases(4);
  const report=await command("next");
  assert.match(report,/pick-up waits; The GM's obstacle-operation record was not saved \(the GM has the reason\), so it is tried again when next checked/);
  assert.doesNotMatch(report,/picked up/);
  assert.equal(saved.phase,1);assert.equal(saved.turn,2);
  carryingIs(copy,false);regionCount(1);
  game.settings.set=set;
  assert.match(await command("next"),/picked up Crate/);
  assert.equal(obstacleOperation(copy),null);carryingIs(copy,true);
  assert.equal(Object.keys(game.settings.get("ballistic-asphalt","carriedObstacles")).length,1);
  assert.equal(scene.regions.length,0);
});

test("a cancelled obstacle operation never runs later, even when its mirror cleanup fails",async()=>{
  const {p}=walker(),obstacle=crate();
  await command("start");Object.assign(scene.tokens[0],{x:100,y:100,width:0.25,height:0.25});
  await command("pickUpObstacle",p,{regionId:obstacle.id});
  p.system.pedestrian.prone=true;
  const update=p.update.bind(p);
  p.update=async changes=>"system.personalOperation" in changes?p:update(changes);
  await phases(4);
  const report=await command("next");
  p.update=update;
  assert.match(report,/pick-up cancelled; the character is prone\..*it is cleared at the next phase/);
  assert.equal(obstacleOperation(p),null);
  p.system.pedestrian.prone=false;
  await phases(6);
  assert.equal(carryingObstacle(p.system),false);assert.equal(carriedEntry(p),null);
  assert.equal(scene.regions.length,1);assert.equal(p.system.personalOperation?.kind,undefined);
});

test("a put-down accepts a reordered shape, and recovery accepts only the stored shape",async()=>{
  const {p}=walker(),obstacle=crate();
  await command("pickUpObstacle",p,{regionId:obstacle.id});
  const create=scene.createEmbeddedDocuments;
  scene.createEmbeddedDocuments=async(type,records,options)=>{const made=await create(type,records,options);const [shape]=made[0].source.shapes;made[0].source.shapes=[Object.fromEntries(Object.entries(shape).reverse())];return made;};
  assert.match(await command("putDownObstacle",p),/put down Crate/);
  scene.createEmbeddedDocuments=create;
  await command("pickUpObstacle",p,{regionId:scene.regions[0].id});
  const id=carriedEntry(p).id,remove=scene.deleteEmbeddedDocuments;
  scene.createEmbeddedDocuments=async(type,records,options)=>{const made=await create(type,records,options);made[0].source.shapes=[rect(88,88,30,30)];return made;};
  scene.deleteEmbeddedDocuments=async()=>{};
  await assert.rejects(command("putDownObstacle",p),/must remove it/);
  scene.createEmbeddedDocuments=create;scene.deleteEmbeddedDocuments=remove;
  await assert.rejects(command("putDownObstacle",p),/misplaced copy of this obstacle/);
  assert.ok(carriedEntry(p),"the stored copy is kept");
  const copy=carrierCopy();
  replaces(copy,p);
  correctionsAre(copy,[],"no reconcile for a reshaped placement");
  await assert.rejects(reconciling(copy,id),/No orphaned put-down/);
  // Once the GM removes the misplaced Region, the copy can be given to a character.
  await scene.deleteEmbeddedDocuments("Region",[scene.regions[0].id]);
  correctionsAre(copy,[{entryId:id,name:"Crate",mode:"adopt"}]);
});

test("token prompts name the kind of record",()=>{
  assert.equal(NO_OBSTACLE_TOKEN,"Select this character's owned scene token first.");
});

test("a put-down keeps the copy when the placed Region loses configuration",async()=>{
  const {p}=walker(),obstacle=crate();
  obstacle.source.restriction={enabled:true,type:"move",priority:7};
  await command("pickUpObstacle",p,{regionId:obstacle.id});
  const create=scene.createEmbeddedDocuments;
  scene.createEmbeddedDocuments=async(type,records,options)=>{const made=await create(type,records,options);made[0].source.restriction={enabled:false};return made;};
  await assert.rejects(command("putDownObstacle",p),/was not placed on the carrier's square/);
  scene.createEmbeddedDocuments=create;
  assert.equal(scene.regions.length,0);assert.ok(carriedEntry(p));
  assert.equal(sameSettings({priority:7,type:"move",enabled:true,extra:null},{enabled:true,type:"move",priority:7}),true);
  assert.equal(sameSettings({enabled:false},{enabled:true,type:"move",priority:7}),false);
});

test("a pending put-down only places the obstacle it named",async()=>{
  const {p}=walker(),obstacle=crate();
  await command("pickUpObstacle",p,{regionId:obstacle.id});
  await command("start");
  assert.match(await command("putDownObstacle",p),/putting the obstacle down/);
  const store=structuredClone(game.settings.get("ballistic-asphalt","carriedObstacles")),old=carriedEntry(p);
  delete store[old.id];store["other"]={...old,id:"other",name:"Barrel"};
  await game.settings.set("ballistic-asphalt","carriedObstacles",store);p.system.carriedObstacle={id:"other",name:"Barrel"};
  await phases(4);
  assert.match(await command("next"),/put-down cancelled; the character now carries a different obstacle/);
  assert.equal(scene.regions.length,0);assert.equal(carriedEntry(p).id,"other");
});

test("a put-down saved without the obstacle it names is cancelled with its own explanation",async()=>{
  const {p}=walker(),obstacle=crate();
  await command("pickUpObstacle",p,{regionId:obstacle.id});
  await command("start");
  await command("putDownObstacle",p);
  const store=structuredClone(game.settings.get("ballistic-asphalt","carriedObstacles")),key=`operation:${p.uuid}`;
  delete store[key].entry;await game.settings.set("ballistic-asphalt","carriedObstacles",store);
  await phases(4);
  assert.match(await command("next"),/put-down cancelled; the command was saved by an earlier version/);
  assert.ok(carriedEntry(p));assert.equal(scene.regions.length,0);
});

test("recovery accepts only the saved destination, found by id even without its marker",async()=>{
  const {p}=walker(),obstacle=crate();
  await command("pickUpObstacle",p,{regionId:obstacle.id});
  const id=carriedEntry(p).id,create=scene.createEmbeddedDocuments,remove=scene.deleteEmbeddedDocuments;
  scene.createEmbeddedDocuments=async(type,records,options)=>{const made=await create(type,records,options);made[0].source.shapes=[rect(113,88,50,50)];return made;};
  scene.deleteEmbeddedDocuments=async()=>{};
  await assert.rejects(command("putDownObstacle",p),/must remove it/);
  scene.createEmbeddedDocuments=create;scene.deleteEmbeddedDocuments=remove;
  await assert.rejects(command("putDownObstacle",p),/misplaced copy of this obstacle/);
  const copy=carrierCopy();
  replaces(copy,p);
  correctionsAre(copy,[],"nor does the GM's reconciliation");
  await scene.deleteEmbeddedDocuments("Region",[scene.regions[0].id]);
  scene.tokens[0].actor=p;documents.set(p.uuid,p);
  scene.createEmbeddedDocuments=async(type,records,options)=>{const made=await create(type,records,options);delete made[0].source.flags["ballistic-asphalt"].placedFrom;throw new Error("hook failed after saving");};
  await assert.rejects(command("putDownObstacle",p),/The obstacle Region was not placed \(the GM has the reason\)/);
  scene.createEmbeddedDocuments=create;
  assert.equal(scene.regions.length,0);assert.equal(carriedEntry(p).id,id);
  assert.match(await command("putDownObstacle",p),/put down Crate/);
  assert.equal(scene.regions.length,1);
});

test("a forged carried mirror can't cancel a pick-up, and a failed pick-up restores the pace",async()=>{
  const {p}=walker(),obstacle=crate();
  await command("start");Object.assign(scene.tokens[0],{x:100,y:100,width:0.25,height:0.25});
  await command("pickUpObstacle",p,{regionId:obstacle.id});
  p.system.carriedObstacle={id:"forged",name:"Fake"};
  await phases(4);
  assert.match(await command("next"),/picked up Crate/);
  assert.equal(carriedEntry(p).name,"Crate");
  await command("end").catch(()=>{});
  const {p:runner}=walker("Runner"),other=region("Barrel",{kind:"obstacle"});
  runner.system.pedestrian.pace="sprint";
  const remove=scene.deleteEmbeddedDocuments;scene.deleteEmbeddedDocuments=async()=>{throw new Error("disconnected");};
  await assert.rejects(command("pickUpObstacle",runner,{regionId:other.id,tokenUuid:scene.tokens.at(-1).uuid}),/the GM has the reason/);
  scene.deleteEmbeddedDocuments=remove;
  assert.equal(runner.system.pedestrian.pace,"sprint");assert.equal(carriedEntry(runner),null);
});

test("a hook editing the creation request in place can't pass a moved Region, and an unmarked survivor stays reserved",async()=>{
  const {p}=walker(),obstacle=crate(),other=driver("Helper");other.system.pedestrian={pace:"stationary"};game.actors.push(other);
  const helperFoot=Object.assign(token(other,100,100,0),{width:0.25,height:0.25});
  await command("pickUpObstacle",p,{regionId:obstacle.id});
  const create=scene.createEmbeddedDocuments,remove=scene.deleteEmbeddedDocuments;
  scene.createEmbeddedDocuments=async(type,records,options)=>{records[0].shapes[0].x+=25;return create(type,records,options);};
  await assert.rejects(command("putDownObstacle",p),/was not placed on the carrier's square/);
  assert.equal(scene.regions.length,0);assert.ok(carriedEntry(p));
  scene.createEmbeddedDocuments=async(type,records,options)=>{const made=await create(type,records,options);delete made[0].source.flags["ballistic-asphalt"].placedFrom;throw new Error("hook failed after saving");};
  scene.deleteEmbeddedDocuments=async()=>{};
  await assert.rejects(command("putDownObstacle",p),/must remove it/);
  scene.createEmbeddedDocuments=create;scene.deleteEmbeddedDocuments=remove;
  assert.equal(scene.regions.length,1);
  await assert.rejects(command("pickUpObstacle",other,{regionId:scene.regions[0].id,tokenUuid:helperFoot.uuid}),/last put-down isn't finished/);
  await assert.rejects(command("putDownObstacle",p),/misplaced copy of this obstacle/);
  const id=carriedEntry(p).id,copy=carrierCopy();
  replaces(copy,p);
  noCorrections(copy);
  await assert.rejects(reconciling(copy,id),/No orphaned put-down/);
});

test("a pick-up rollback reports a pace that didn't come back",async()=>{
  const {p}=walker(),obstacle=crate();p.system.pedestrian.pace="sprint";
  const remove=scene.deleteEmbeddedDocuments,update=p.update.bind(p);
  scene.deleteEmbeddedDocuments=async()=>{throw new Error("disconnected");};
  p.update=async changes=>{if(changes["system.pedestrian.pace"]==="sprint")delete changes["system.pedestrian.pace"];return update(changes);};
  await assert.rejects(command("pickUpObstacle",p,{regionId:obstacle.id}),error=>/^The obstacle Region was not removed \(the GM has the reason\); the character's previous pace \(sprint\) was not restored\.$/.test(error.message));
  scene.deleteEmbeddedDocuments=remove;p.update=update;
});

test("a pick-up is refused where the same obstacle couldn't be put down again",async()=>{
  const {p}=walker();scene.grid.size=200;Object.assign(scene.tokens[0],{x:200,y:200});
  const thin=region("Post",{kind:"obstacle"},rect(250,240,1,20));
  await assert.rejects(command("pickUpObstacle",p,{regionId:thin.id}),/can't be carried: The obstacle can't be placed over the carrier's square/);
  assert.equal(scene.regions.length,1);assert.equal(carriedEntry(p),null);
  const post=region("Wide post",{kind:"obstacle"},rect(250,240,10,20));
  assert.match(await command("pickUpObstacle",p,{regionId:post.id}),/picked up Wide post/);
  assert.match(await command("putDownObstacle",p),/put down Wide post/);
});

test("the template uses no numeric path segments, and a seated character's sheet keeps the GM's corrections",async()=>{
  // Handlebars paths are safest without numeric segments such as `.0.`; the
  // sheet precomputes what it shows instead.
  const template=readFileSync(new URL("../templates/record-sheet.hbs",import.meta.url),"utf8");
  assert.deepEqual([...template.matchAll(/\{\{[^}]*\.\d+(\.|\}|\s)[^}]*\}\}/g)].map(match=>match[0]),[]);
  const {p}=walker();p.system.onFoot=false;
  const fix={entryId:"x",name:"Crate",mode:"cancel"};
  const view=(gm,corrections)=>obstacleCarryContext({sheetId:"s",person:p,state:{active:false},choices:[],corrections,gm}).obstacleCarry;
  assert.equal(view(false,[]),null,"nothing to show a seated player");
  assert.deepEqual(view(true,[fix]).cancellable,[{...fix,label:fix.name}],"the GM still sees the correction");
  assert.equal(view(true,[fix]).pickUpUnavailable,"Leave the vehicle before handling an obstacle.");
});

test("a GM release ends the pending operation in the write that consumes the copy",async()=>{
  const {p}=walker(),obstacle=crate();
  await command("pickUpObstacle",p,{regionId:obstacle.id});
  await command("start");Object.assign(scene.tokens[0],{x:100,y:100,width:0.25,height:0.25});
  await command("putDownObstacle",p);
  p.system.health.value=1;
  const key=`operation:${p.uuid}`,id=carriedEntry(p,{gm:true}).id,set=game.settings.set,written=[];
  game.settings.set=async(...args)=>{if(args[1]==="carriedObstacles"&&!(key in args[2]))throw new Error("disconnected");return set(...args);};
  await assert.rejects(command("putDownObstacle",p,{release:true}),/the GM has the reason/);
  game.settings.set=set;
  assert.equal(scene.regions.length,0);assert.equal(carriedEntry(p,{gm:true}).id,id);assert.ok(obstacleOperation(p));
  game.settings.set=async(...args)=>{if(args[1]==="carriedObstacles")written.push(structuredClone(args[2]));return set(...args);};
  assert.match(await command("putDownObstacle",p,{release:true}),/put down Crate/);
  game.settings.set=set;
  assert.ok(written.every(store=>id in store||!(key in store)));
  assert.equal(obstacleOperation(p),null);assert.equal(carriedEntry(p,{gm:true}),null);assert.equal(scene.regions.length,1);
});

test("scheduling needs both the mirror and the stationary pace, and puts back whichever saved",async()=>{
  const {p}=walker(),obstacle=crate();p.system.pedestrian.pace="rest";
  await command("start");Object.assign(scene.tokens[0],{x:100,y:100,width:0.25,height:0.25});
  const update=p.update.bind(p),drop=path=>async changes=>{const kept={...changes};if(kept["system.pedestrian.pace"]==="stationary")delete kept[path];return update(kept);};
  p.update=drop("system.personalOperation");
  await assert.rejects(command("pickUpObstacle",p,{regionId:obstacle.id}),/The obstacle action was not saved/);
  p.update=update;
  assert.equal(p.system.pedestrian.pace,"rest");assert.equal(p.system.personalOperation?.kind,undefined);assert.equal(obstacleOperation(p),null);
  p.update=drop("system.pedestrian.pace");
  await assert.rejects(command("pickUpObstacle",p,{regionId:obstacle.id}),/The obstacle action was not saved/);
  p.update=update;
  assert.equal(p.system.pedestrian.pace,"rest");assert.equal(p.system.personalOperation?.kind,undefined);assert.equal(obstacleOperation(p),null);
  await phases(5);
  assert.equal(scene.regions.length,1);assert.equal(carryingObstacle(p.system),false);
});

test("the sheet's choices leave out an obstacle that couldn't be put down again",()=>{
  const {p}=walker();scene.grid.size=200;Object.assign(scene.tokens[0],{x:200,y:200});
  region("Post",{kind:"obstacle"},rect(250,240,1,20));const wide=region("Wide post",{kind:"obstacle"},rect(250,240,10,20));
  assert.deepEqual(obstacleChoices(scene.tokens[0]).map(choice=>choice.id),[wide.id]);
});

test("a GM release that reconciles an earlier placement ends the pending operation too",async()=>{
  const {p}=walker(),obstacle=crate();
  await command("pickUpObstacle",p,{regionId:obstacle.id});
  await command("start");Object.assign(scene.tokens[0],{x:100,y:100,width:0.25,height:0.25});
  await command("putDownObstacle",p);
  p.system.health.value=1;
  const set=game.settings.set;let saves=0;game.settings.set=async(...args)=>{if(args[1]==="carriedObstacles"&&++saves>1)throw new Error("disconnected");return set(...args);};
  const remove=scene.deleteEmbeddedDocuments;scene.deleteEmbeddedDocuments=async()=>{};
  await assert.rejects(command("putDownObstacle",p,{release:true}),/must remove one copy/);
  game.settings.set=set;scene.deleteEmbeddedDocuments=remove;
  assert.equal(scene.regions.length,1);assert.ok(obstacleOperation(p));
  // The carrier recovers during the consuming write: the stored copy and the
  // pending operation go back, and the existing Region is left untouched.
  const id=carriedEntry(p,{gm:true}).id,entry=structuredClone(carriedEntry(p,{gm:true})),operation=structuredClone(obstacleOperation(p)),placed=scene.regions[0],shape=JSON.stringify(placed.toObject(true));
  game.settings.set=async(scope,key,value)=>{const result=await set(scope,key,value);if(key==="carriedObstacles"&&!value[id]){game.settings.set=set;p.system.health.value=3;}return result;};
  try{await assert.rejects(command("putDownObstacle",p,{release:true}),/^Error: The release stopped: the carrier can act again, so it puts the obstacle down itself/);}finally{game.settings.set=set;}
  assert.deepEqual(carriedEntry(p,{gm:true}),entry);assert.deepEqual(obstacleOperation(p),operation);
  assert.equal(scene.regions.length,1);assert.equal(scene.regions[0],placed);assert.equal(JSON.stringify(placed.toObject(true)),shape);
  p.system.health.value=1;
  assert.match(await command("putDownObstacle",p,{release:true}),/already put down/);
  assert.equal(scene.regions.length,1,"no second Region");
  assert.equal(obstacleOperation(p),null);assert.equal(carriedEntry(p,{gm:true}),null);
});

test("a pace that a failed scheduling couldn't put back is reported",async()=>{
  const {p}=walker(),obstacle=crate();p.system.pedestrian.pace="rest";
  await command("start");Object.assign(scene.tokens[0],{x:100,y:100,width:0.25,height:0.25});
  const update=p.update.bind(p);
  p.update=async changes=>{if(changes["system.pedestrian.pace"]==="rest")throw new Error("refused");const kept={...changes};delete kept["system.personalOperation"];return update(kept);};
  await assert.rejects(command("pickUpObstacle",p,{regionId:obstacle.id}),/The obstacle action was not saved; the character's previous pace \(rest\) was not restored\./);
  p.update=update;
  assert.equal(p.system.pedestrian.pace,"stationary");assert.equal(obstacleOperation(p),null);
  await phases(5);
  assert.equal(scene.regions.length,1);assert.equal(carryingObstacle(p.system),false);
});

test("a pick-up stops when the primary GM changes or the stored copy is changed meanwhile",async()=>{
  const {p}=walker(),obstacle=crate(),update=p.update.bind(p),gm=game.users.activeGM;
  p.update=async changes=>{const result=await update(changes);if("system.carriedObstacle" in changes&&game.users.activeGM===gm){game.users.activeGM={id:"new-gm"};await game.settings.set("ballistic-asphalt","carriedObstacles",{});}return result;};
  await assert.rejects(command("pickUpObstacle",p,{regionId:obstacle.id}).catch(error=>{throw error;}),/The pick-up stopped: the active GM changed during the pick-up; nothing more was changed/);
  p.update=update;game.users.activeGM=gm;
  assert.equal(scene.regions.length,1);
  assert.deepEqual(game.settings.get("ballistic-asphalt","carriedObstacles"),{});
  assert.equal(p.system.carriedObstacle.name,"Crate");
  p.system.carriedObstacle={};
  p.update=async changes=>{const result=await update(changes);if(changes["system.carriedObstacle"]?.value?.id)await setCarried(p,entry=>{entry.name="Edited";});return result;};
  await assert.rejects(command("pickUpObstacle",p,{regionId:obstacle.id}),/the GM's record of this obstacle changed during the pick-up.*stored copy was left as it is/);
  p.update=update;
  assert.equal(scene.regions.length,1);assert.equal(carryingObstacle(p.system),false);
  assert.equal(Object.values(game.settings.get("ballistic-asphalt","carriedObstacles"))[0].name,"Edited");
});

test("a put-down stops without removing anything when the primary GM changes during creation",async()=>{
  const {p}=walker(),obstacle=crate(),gm=game.users.activeGM;
  await command("pickUpObstacle",p,{regionId:obstacle.id});
  const create=scene.createEmbeddedDocuments.bind(scene);
  scene.createEmbeddedDocuments=async(...args)=>{const result=await create(...args);game.users.activeGM={id:"new-gm"};return result;};
  await assert.rejects(command("putDownObstacle",p),/The put-down stopped: the active GM changed during the put-down; the placed obstacle Region was left/);
  scene.createEmbeddedDocuments=create;game.users.activeGM=gm;
  assert.equal(scene.regions.length,1);
  assert.ok(carriedEntry(p).placing);
  assert.match(await command("putDownObstacle",p),/already put down/);
  assert.equal(scene.regions.length,1);assert.equal(carriedEntry(p),null);
});

test("an update hook editing the request in place can't pass verification",async()=>{
  const {p}=walker(),obstacle=crate(),update=p.update.bind(p);p.system.pedestrian.pace="rest";
  await command("start");Object.assign(scene.tokens[0],{x:100,y:100,width:0.25,height:0.25});
  p.update=async changes=>{const operation=changes["system.personalOperation"]?.value;if(operation?.kind)operation.at+=100;return update(changes);};
  await assert.rejects(command("pickUpObstacle",p,{regionId:obstacle.id}),/The obstacle action was not saved/);
  p.update=update;
  assert.equal(obstacleOperation(p),null);
  await command("next");
  assert.deepEqual(p.system.personalOperation,{});
  await command("end").catch(()=>{});
  p.update=async changes=>{const record=changes["system.carriedObstacle"]?.value;if(record?.id)record.name="Forged";return update(changes);};
  await assert.rejects(command("pickUpObstacle",p,{regionId:obstacle.id}),/The carried obstacle was not saved/);
  p.update=update;
  assert.equal(scene.regions.length,1);assert.equal(carriedEntry(p),null);assert.equal(carryingObstacle(p.system),false);
});

test("clearing a carrier reports a pending action that wasn't cleared",async()=>{
  const {p}=walker(),obstacle=crate(),update=p.update.bind(p);
  await command("pickUpObstacle",p,{regionId:obstacle.id});
  await command("start");Object.assign(scene.tokens[0],{x:100,y:100,width:0.25,height:0.25});
  await command("putDownObstacle",p);
  p.system.health.value=1;
  p.update=async changes=>{const kept={...changes};delete kept["system.personalOperation"];return update(kept);};
  assert.match(await command("putDownObstacle",p,{release:true}),/put down Crate.*pending obstacle action was not cleared; it is cancelled when next checked\./);
  p.update=update;
  assert.equal(carryingObstacle(p.system),false);assert.equal(obstacleOperation(p),null);
});

test("a former primary GM leaves scheduling and due operations to the active GM",async()=>{
  const {p}=walker(),{p:q}=walker("Helper"),first=crate(),second=region("Barrel",{kind:"obstacle"}),gm=game.users.activeGM,update=p.update.bind(p);
  await command("start");for(const counter of scene.tokens)Object.assign(counter,{x:100,y:100,width:0.25,height:0.25});
  p.update=async changes=>{const result=await update(changes);game.users.activeGM={id:"new-gm"};return result;};
  await assert.rejects(command("pickUpObstacle",p,{regionId:first.id}),/The obstacle command stopped: the active GM changed/);
  p.update=update;game.users.activeGM=gm;
  assert.equal(obstacleOperation(p).committed,false);
  assert.match(await command("next"),/obstacle handling cancelled; its command didn't finish/);
  await command("pickUpObstacle",p,{regionId:first.id,tokenUuid:scene.tokens[0].uuid});
  await command("pickUpObstacle",q,{regionId:second.id,tokenUuid:scene.tokens[1].uuid});
  await phases(4);
  const remove=scene.deleteEmbeddedDocuments.bind(scene);
  scene.deleteEmbeddedDocuments=async(...args)=>{const result=await remove(...args);game.users.activeGM={id:"new-gm"};return result;};
  await assert.rejects(command("next"),/Only the active GM saves encounter changes/);
  scene.deleteEmbeddedDocuments=remove;game.users.activeGM=gm;
  assert.equal(carriedEntry(p).name,"Crate");
  assert.equal(obstacleOperation(q).committed,true);
  assert.match(await command("next"),/Helper: picked up Barrel/);
});

test("a pick-up doesn't remove the obstacle once the carrier has moved out of reach",async()=>{
  const {p}=walker(),obstacle=crate(),update=p.update.bind(p);
  p.update=async changes=>{const result=await update(changes);if(changes["system.carriedObstacle"]?.value?.id)Object.assign(scene.tokens[0],{x:900,y:900});return result;};
  await assert.rejects(command("pickUpObstacle",p,{regionId:obstacle.id}),/The character moved out of reach during the pick-up/);
  p.update=update;
  assert.equal(scene.regions.length,1);assert.equal(carriedEntry(p),null);assert.equal(carryingObstacle(p.system),false);
});

test("a settings hook that changes the first or the committed operation write leaves nothing to run",async()=>{
  for(const edit of [record=>record.committed===false&&(record.committed=true),record=>record.committed===true&&(record.at+=100),record=>record.committed===true&&(record.attempt="altered")]) {
    resetGameplay();const {p}=walker(),obstacle=crate(),set=game.settings.set;
    await command("start");Object.assign(scene.tokens[0],{x:100,y:100,width:0.25,height:0.25});
    game.settings.set=async(scope,key,value)=>{const record=value?.[`operation:${p.uuid}`];if(record)edit(record);return set(scope,key,value);};
    await assert.rejects(command("pickUpObstacle",p,{regionId:obstacle.id}),/The GM's obstacle-operation record was not saved/);
    game.settings.set=set;
    assert.equal(obstacleOperation(p),null);
    await phases(5);
    assert.equal(scene.regions.length,1);assert.equal(carryingObstacle(p.system),false);
  }
});

test("a put-down is undone when the carrier moves while it is placed",async()=>{
  const {p}=walker(),obstacle=crate();
  await command("pickUpObstacle",p,{regionId:obstacle.id});
  const create=scene.createEmbeddedDocuments.bind(scene);
  scene.createEmbeddedDocuments=async(...args)=>{const result=await create(...args);scene.tokens[0].x+=25;return result;};
  await assert.rejects(command("putDownObstacle",p),/The character moved during the put-down/);
  scene.createEmbeddedDocuments=create;
  assert.equal(scene.regions.length,0);
  assert.equal(carriedEntry(p).name,"Crate");
  assert.match(await command("putDownObstacle",p),/put down Crate/);
});

test("an adoption rollback leaves a stored copy another GM changed meanwhile",async()=>{
  const {p,obstacle}=await carrying();
  const id=carriedEntry(p).id,copy=carrierCopy();
  replaces(copy,p);
  const update=copy.update.bind(copy);
  copy.update=async()=>{await setCarried(copy,entry=>{entry.name="Corrected";});cut();};
  await adoptRefused(copy,id,/The carried obstacle was not saved \(the GM has the reason\); the stored copy was left as it is, because the GM's record of this obstacle changed during the adoption/);
  copy.update=update;
  const stored=carriedStore()[id];
  assert.equal(stored.name,"Corrected");assert.equal(stored.carrier,copy.uuid);
});

test("a handoff during the pick-up's first store write changes nothing more",async()=>{
  const {p}=walker(),obstacle=crate(),gm=game.users.activeGM,set=game.settings.set;
  game.settings.set=async(...args)=>{const result=await set(...args);if(args[1]==="carriedObstacles")game.users.activeGM={id:"new-gm"};return result;};
  await assert.rejects(command("pickUpObstacle",p,{regionId:obstacle.id}),/The pick-up stopped: the active GM changed during the pick-up; nothing more was changed/);
  game.settings.set=set;game.users.activeGM=gm;
  assert.equal(scene.regions.length,1);
  assert.equal(carryingObstacle(p.system),false);
  assert.equal(p.system.pedestrian.pace,"stationary");
});

test("phase cleanup never erases a newer operation saved meanwhile",async()=>{
  const {p}=walker(),set=game.settings.set,get=game.settings.get;
  await command("start");
  const stale={kind:"obstacleCarry",action:"pickUp",owner:p.uuid,attempt:"stale",committed:false};
  await set("ballistic-asphalt","carriedObstacles",{[`operation:${p.uuid}`]:stale});p.system.personalOperation={...stale};
  const newer={...stale,attempt:"newer",committed:true};let removed=false,reads=0;
  game.settings.set=async(scope,key,value)=>{await set(scope,key,value);if(key==="carriedObstacles"&&!value[`operation:${p.uuid}`])removed=true;};
  game.settings.get=(scope,key)=>{if(removed&&key==="carriedObstacles"&&++reads===2){game.settings.get=get;game.settings.set=set;set(scope,key,{[`operation:${p.uuid}`]:newer});p.system.personalOperation={...newer};}return get(scope,key);};
  const report=await command("next");
  game.settings.get=get;game.settings.set=set;
  assert.match(report,/obstacle handling cancelled; its command didn't finish\. The phase stopped: the GM's record of this obstacle changed during the phase; the character's pending action was left as it is\./);
  assert.equal(p.system.personalOperation.attempt,"newer");
  assert.equal(obstacleOperation(p).attempt,"newer");
});

test("a put-down's mirror cleanup is skipped after a handoff",async()=>{
  const {p}=walker(),obstacle=crate(),gm=game.users.activeGM,set=game.settings.set;
  await command("pickUpObstacle",p,{regionId:obstacle.id});
  game.settings.set=async(scope,key,value)=>{await set(scope,key,value);if(key==="carriedObstacles"&&!Object.keys(value).length)game.users.activeGM={id:"new-gm"};};
  assert.match(await command("putDownObstacle",p),/put down Crate.*The put-down stopped: the active GM changed during the put-down; the character's record was left for the active GM to clear\./);
  game.settings.set=set;game.users.activeGM=gm;
  assert.equal(scene.regions.length,1);assert.equal(carriedEntry(p),null);
  assert.equal(p.system.carriedObstacle.name,"Crate");
});

test("a pick-up needs the stationary pace to persist with the carried record",async()=>{
  const {p}=walker(),obstacle=crate(),update=p.update.bind(p);p.system.pedestrian.pace="sprint";
  p.update=async changes=>{const kept={...changes};if(kept["system.pedestrian.pace"]==="stationary")delete kept["system.pedestrian.pace"];return update(kept);};
  await assert.rejects(command("pickUpObstacle",p,{regionId:obstacle.id}),/The carried obstacle was not saved/);
  p.update=update;
  assert.equal(scene.regions.length,1);assert.equal(carriedEntry(p),null);assert.equal(carryingObstacle(p.system),false);
  assert.equal(p.system.pedestrian.pace,"sprint");
});

test("a placement without a saved destination is never recovered automatically",async()=>{
  const {p}=walker(),obstacle=crate();
  await command("pickUpObstacle",p,{regionId:obstacle.id});
  const id=carriedEntry(p).id;
  region("Crate",{kind:"obstacle"},rect(150,125,50,50)).source.flags["ballistic-asphalt"].placedFrom=id;
  assert.equal(carriedEntry(p).placing,undefined);
  await assert.rejects(command("putDownObstacle",p),/without saving its destination, so the GM must check it and remove one copy/);
  assert.ok(carriedEntry(p),"the stored copy is kept");regionCount(1);
  // An orphaned copy with such a placement isn't offered for reconciliation, nor accepted.
  const copy=carrierCopy({},p);
  noCorrections(copy);
  await assert.rejects(reconciling(copy,id),/No orphaned put-down with that record can be finished/);
  assert.ok(carriedStore()[id],"the stored copy is still there for the GM to correct");
});

test("the GM clears a duplicate's copied record without touching the live carrier's copy",async()=>{
  const {p}=walker(),obstacle=crate();
  await command("pickUpObstacle",p,{regionId:obstacle.id});
  const {p:twin}=walker("Twin");twin.system.carriedObstacle={...p.system.carriedObstacle};
  assert.equal(carriedEntry(twin,{gm:true}),null);
  assert.match(await command("putDownObstacle",twin,{tokenUuid:scene.tokens.at(-1).uuid}),/no stored obstacle matches this character's record, so the record was cleared/);
  assert.equal(carryingObstacle(twin.system),false);
  assert.equal(carriedEntry(p).name,"Crate");assert.equal(carryingObstacle(p.system),true);
});

test("obstacles are handled through the counter on the encounter's recorded scene, and finish at phase end whatever scene the GM views",async()=>{
  const {p}=walker(),obstacle=crate(),here=scene.tokens[0];
  const there=token(p,100,100,0);scene.tokens.splice(scene.tokens.indexOf(there),1);
  const other={id:"other",name:"Elsewhere",grid:scene.grid,tokens:new Collection(there),drawings:new Collection(),regions:new Collection(),levels:scene.levels};
  there.parent=other;there.uuid=`Scene.other.Token.${there.id}`;documents.set(there.uuid,there);
  game.scenes={contents:[scene,other],get:id=>[scene,other].find(candidate=>candidate.id===id)};
  await command("start");assert.equal(saved.scene,scene.id);Object.assign(here,{x:100,y:100,width:0.25,height:0.25});
  await assert.rejects(command("pickUpObstacle",p,{regionId:obstacle.id,tokenUuid:there.uuid}),/^Error: The encounter is running on another scene, and this counter isn't on it\. Act through this record's counter on the encounter's scene, or end the encounter first\.$/);
  // While the GM views another scene, the command waits for the GM's view, where walls and counters are checked.
  canvas.scene=other;
  await assert.rejects(command("pickUpObstacle",p,{regionId:obstacle.id,tokenUuid:here.uuid}),/^Error: The GM isn't viewing the encounter's scene, and walls, counters and movement there are checked on the GM's view\. Once the GM views the encounter's scene, send the command again\.$/);
  assert.equal(obstacleOperation(p),null);
  canvas.scene=scene;
  await command("pickUpObstacle",p,{regionId:obstacle.id,tokenUuid:here.uuid});
  // The phase ends while the GM views the other scene; the encounter stays on the one it started on.
  canvas.scene=other;
  await phases(4);
  assert.match(await command("next"),/picked up Crate/);
  canvas.scene=scene;
  assert.equal(scene.regions.length,0);assert.equal(carryingObstacle(p.system),true);
});

test("in an encounter saved without a scene, obstacles are handled only through the counter on the GM's viewed scene",async()=>{
  const {p}=walker(),obstacle=crate(),here=scene.tokens[0];
  const there=token(p,100,100,0);scene.tokens.splice(scene.tokens.indexOf(there),1);
  const other={id:"other",grid:scene.grid,tokens:new Collection(there),drawings:new Collection(),regions:new Collection(),levels:scene.levels};
  there.parent=other;there.uuid=`Scene.other.Token.${there.id}`;documents.set(there.uuid,there);
  game.scenes={contents:[scene,other],get:id=>[scene,other].find(candidate=>candidate.id===id)};
  // Saved before scenes were recorded (#158): the GM's viewed scene is the encounter's.
  await command("start");delete saved.scene;Object.assign(here,{x:100,y:100,width:0.25,height:0.25});
  await assert.rejects(command("pickUpObstacle",p,{regionId:obstacle.id,tokenUuid:there.uuid}),/^Error: This counter isn't on the scene the encounter is running on\. Use the character's counter on that scene to handle an obstacle\.$/);
  assert.equal(obstacleOperation(p),null);
  await command("pickUpObstacle",p,{regionId:obstacle.id,tokenUuid:here.uuid});
  await phases(4);
  canvas.scene=other;
  assert.match(await command("next"),/obstacle pick-up cancelled; the character's counter isn't on the scene the encounter is running on/);
  canvas.scene=scene;
  assert.equal(scene.regions.length,1);assert.equal(carriedEntry(p),null);
});

// A record a hook changed can't be told from a concurrent GM edit once saved,
// so neither the adoption nor settling overwrites it: both report it.
test("a failed adoption reports a record a hook renamed rather than overwrite it",async()=>{
  const {p,obstacle}=await carrying();
  const id=carriedEntry(p).id,copy=carrierCopy();
  replaces(copy,p);
  const update=copy.update.bind(copy);
  copy.update=async changes=>{const record=changes["system.carriedObstacle"]?.value;if(record?.id)record.name="Renamed";return update(changes);};
  await adoptRefused(copy,id,/^Error: The carried obstacle was not saved; the character's record changed during the adoption and was not put back, so the GM must check it\. The GM's record of Crate names another character; this character's record names it but wasn't written by this adoption, so it was kept; the GM must check it\.$/);
  copy.update=update;
  assert.equal(copy.system.carriedObstacle?.name,"Renamed","the renamed record was kept");
  assert.equal(carriedStore()[id].carrier,p.uuid,"the stored copy is as it was");
  // Once the GM clears the kept record, the adoption can be given again.
  copy.system.carriedObstacle={};
  // The adoption can still be given again, and completes without placing anything.
  assert.match(await adopting(copy,id),/Carrier copy: now carries Crate/);
  regionCount(0,"no Region was placed");
  assert.equal(carriedStore()[id].carrier,copy.uuid);
});

test("cancelling an orphaned pick-up keeps another character's pick-up of the same Region",async()=>{
  const {p}=walker(),obstacle=crate();
  const store=carriedStore();
  store["x.orphan"]=xOrphan(obstacle);
  const pending={kind:"obstacleCarry",action:"pickUp",owner:p.uuid,scene:scene.id,region:obstacle.id,attempt:"own",entry:""};
  store[`operation:${p.uuid}`]=pending;store["operation:Actor.gone"]={...pending,owner:"Actor.gone",attempt:"orphan"};
  await saveStore(store);
  // A stale mirror naming the orphaned entry doesn't tie p's own pick-up to it.
  p.system.personalOperation={...pending};p.system.carriedObstacle={id:"x.orphan",name:"Crate"};
  correctionsAre(p,[{entryId:"x.orphan",name:"Crate",mode:"cancel"}]);
  assert.match(await cancelling(p,"x.orphan"),/interrupted pick-up of Crate cancelled/);
  const after=carriedStore();
  assert.equal(after["x.orphan"],undefined);assert.equal(after["operation:Actor.gone"],undefined,"the orphan's own operation goes");
  assert.equal(obstacleOperation(p).attempt,"own","this character's pick-up stays");assert.equal(p.system.personalOperation.attempt,"own");
  carryingIs(p,false,"the stale mirror of the cancelled entry is cleared");
  // An entry past its pick-up (a saved destination) is never offered for cancelling.
  after["x.placed"]={...store["x.orphan"],id:"x.placed",placing:{id:"dest",scene:scene.id,data:{}}};
  await saveStore(after);
  assert.deepEqual(obstacleCorrections(p,scene).filter(candidate=>candidate.mode==="cancel"),[]);
});

test("an obstacle mirror without an encounter field is still cleaned up",async()=>{
  const {p}=walker();
  await command("start");
  p.system.personalOperation={kind:"obstacleCarry",action:"pickUp"};
  assert.match(await command("next"),/Carrier: obstacle handling cancelled; the GM has no record of it\./);
  assert.deepEqual(p.system.personalOperation,{});
});

test("a post-write check that throws is rolled back like one that fails",async()=>{
  const {p}=walker(),obstacle=crate(),update=p.update.bind(p),distance=scene.grid.distance;
  p.update=async changes=>{const result=await update(changes);if(changes["system.carriedObstacle"]?.value?.id)scene.grid.distance=0;return result;};
  await assert.rejects(command("pickUpObstacle",p,{regionId:obstacle.id}),/Use a scene grid with a positive distance/);
  p.update=update;scene.grid.distance=distance;
  assert.equal(scene.regions.length,1);assert.equal(carriedEntry(p),null);assert.equal(carryingObstacle(p.system),false);
  await command("pickUpObstacle",p,{regionId:obstacle.id});
  const create=scene.createEmbeddedDocuments;
  scene.createEmbeddedDocuments=async(...args)=>{const made=await create(...args);scene.grid.distance=0;return made;};
  await assert.rejects(command("putDownObstacle",p),/Use a scene grid with a positive distance/);
  scene.createEmbeddedDocuments=create;scene.grid.distance=distance;
  assert.equal(scene.regions.length,0);assert.equal(carriedEntry(p).name,"Crate");
  assert.match(await command("putDownObstacle",p),/put down Crate/);
});

test("a put-down rollback keeps a placed Region another GM edited meanwhile",async()=>{
  const {p,obstacle}=await carrying();
  const id=carriedEntry(p).id,set=game.settings.set;
  // While the copy is being consumed, the GM renames the placed Region, and the consuming write fails.
  game.settings.set=async(scope,key,value)=>{if(key==="carriedObstacles"&&!(id in value)){scene.regions[0].source.name="Renamed by the GM";cut();}return set(scope,key,value);};
  await assert.rejects(puttingDown(p),/^Error: The GM's carried-obstacle record was not saved \(the GM has the reason\); the put-down stopped: the placed copy changed during the put-down, so the placed copy was left for the active GM to check against this character's carried obstacle$/);
  game.settings.set=set;
  regionCount(1);assert.equal(scene.regions[0].source.name,"Renamed by the GM");
  assert.ok(carriedEntry(p),"the stored copy is kept for the GM to reconcile");
});

test("a GM release keeps an obstacle action saved while its Region is created",async()=>{
  const {p}=walker(),obstacle=crate();
  await command("pickUpObstacle",p,{regionId:obstacle.id});
  await command("start");Object.assign(scene.tokens[0],{x:100,y:100,width:0.25,height:0.25});
  await command("putDownObstacle",p);
  p.system.health.value=1;
  const key=`operation:${p.uuid}`,newer={...obstacleOperation(p),attempt:"newer"},create=scene.createEmbeddedDocuments;
  scene.createEmbeddedDocuments=async(...args)=>{const made=await create(...args);await game.settings.set("ballistic-asphalt","carriedObstacles",{...game.settings.get("ballistic-asphalt","carriedObstacles"),[key]:newer});p.system.personalOperation={...newer};return made;};
  assert.match(await command("putDownObstacle",p,{release:true}),/put down Crate/);
  scene.createEmbeddedDocuments=create;
  assert.equal(scene.regions.length,1);assert.equal(carriedEntry(p),null);
  assert.equal(obstacleOperation(p).attempt,"newer");
  assert.equal(p.system.personalOperation.attempt,"newer","and its mirror");
});

test("recovery refuses a placement made before the GM changed the stored obstacle",async()=>{
  const {p}=walker(),obstacle=crate();
  await command("pickUpObstacle",p,{regionId:obstacle.id});
  const set=game.settings.set,remove=scene.deleteEmbeddedDocuments;
  let saves=0;game.settings.set=async(...args)=>{if(args[1]==="carriedObstacles"&&++saves>1)throw new Error("disconnected");return set(...args);};
  scene.deleteEmbeddedDocuments=async()=>{};
  await assert.rejects(command("putDownObstacle",p),/the GM has the reason/);
  game.settings.set=set;scene.deleteEmbeddedDocuments=remove;
  assert.equal(scene.regions.length,1);assert.equal(carriedStatus(p,{gm:true}).placed,true);
  const store=structuredClone(game.settings.get("ballistic-asphalt","carriedObstacles")),id=carriedEntry(p).id;
  store[id]={...store[id],name:"Corrected crate"};await game.settings.set("ballistic-asphalt","carriedObstacles",store);
  assert.equal(carriedStatus(p,{gm:true}).placed,false);
  await assert.rejects(puttingDown(p),/^Error: The stored obstacle was changed after an earlier put-down placed it, so the placed Region no longer matches it; both are kept, and once the GM removes the placed Region the obstacle can be put down again$/);
  regionCount(1,"the placed Region stays");assert.equal(carriedEntry(p).name,"Corrected crate","the corrected copy stays");
  // With the carrier gone, a replacement character can't reconcile the stale
  // placement; once the GM removes it, the copy is adopted and put down.
  const copy=carrierCopy();
  replaces(copy,p);
  correctionsAre(copy,[],"no reconcile for a stale placement");
  await assert.rejects(reconciling(copy,id),/No orphaned put-down/);
  await scene.deleteEmbeddedDocuments("Region",[scene.regions[0].id]);
  correctionsAre(copy,[{entryId:id,name:"Corrected crate",mode:"adopt"}]);
  await adopting(copy,id);
  assert.match(await puttingDown(copy),/put down Corrected crate/);
  regionCount(1);assert.equal(carriedEntry(copy),null);
});

test("a player can't handle an obstacle through an owned counter on a scene they can't view",async()=>{
  const {p,foot}=walker(),obstacle=crate(),view=scene.testUserPermission;
  scene.testUserPermission=(user)=>Boolean(user?.isGM);// GM-only
  try{
    const pickUp=()=>execute({action:"pickUpObstacle",actorUuid:p.uuid,payload:{regionId:obstacle.id,tokenUuid:foot.uuid}},owner);
    await assert.rejects(pickUp(),/^Error: This counter is on a scene you can't view/);
    assert.equal(scene.regions.length,1);assert.equal(carriedEntry(p),null);
    scene.active=true;// the active scene is viewable
    assert.match(await pickUp(),/picked up Crate/);
  }finally{scene.testUserPermission=view;delete scene.active;}
});

test("a pick-up keeps the mirror of an obstacle action saved while its copy is stored",async()=>{
  const {p}=walker(),obstacle=crate(),set=game.settings.set,key=`operation:${p.uuid}`;
  const newer={kind:"obstacleCarry",action:"putDown",owner:p.uuid,encounter:"next",attempt:"newer",committed:true};
  game.settings.set=async(scope,k,value)=>{const result=await set(scope,k,value);if(k==="carriedObstacles"&&Object.values(value).some(entry=>entry?.carrier===p.uuid)){game.settings.set=set;await set(scope,k,{...game.settings.get(scope,k),[key]:newer});p.system.personalOperation={...newer};}return result;};
  try{assert.match(await command("pickUpObstacle",p,{regionId:obstacle.id}),/picked up Crate/);}finally{game.settings.set=set;}
  assert.equal(obstacleOperation(p).attempt,"newer");assert.equal(p.system.personalOperation.attempt,"newer");
});

test("an adoption whose store rollback fails stands whole: its record and cleared pending action are left as adopted",async()=>{
  const {p}=await carrying();
  const id=carriedEntry(p).id,copy=carrierCopy(),key=`operation:${p.uuid}`;
  // The departed carrier's pending put-down, copied onto the recreated carrier.
  const pending={kind:"obstacleCarry",action:"putDown",owner:p.uuid,entry:id,attempt:"a",committed:true,encounter:"x",at:0};
  await saveStore({...carriedStore(),[key]:pending});replaces(copy,p);copy.system.personalOperation={...pending};
  const update=copy.update.bind(copy),set=game.settings.set;let restores=0;
  // The adoption saves a renamed record (so it fails), and restoring the stored copy is refused.
  copy.update=async changes=>{const record=changes["system.carriedObstacle"]?.value;if(record?.id){record.name="Renamed";return update(changes);}restores++;return update(changes);};
  refuseCarrier(id,p,set);
  try{await adoptRefused(copy,id,/; the stored copy could not be put back \(The GM's records were not put back \(the GM has the reason\)\), so the adoption stands: this character now carries Crate\.$/);}
  finally{copy.update=update;game.settings.set=set;}
  assert.equal(restores,0,"the character is not touched once the store rollback fails");
  assert.equal(carriedEntry(copy).carrier,copy.uuid);assert.equal(copy.system.carriedObstacle.id,id);
  assert.deepEqual(copy.system.personalOperation,{},"no stale pending action is written back");assert.equal(carriedStore()[key],undefined);
  assert.doesNotMatch(String(obstacleCorrections(copy,scene).map(candidate=>candidate.mode)),/adopt/,"no retry is offered");
});

test("cancelling a pick-up keeps the mirror of a newer attempt saved during the cancellation",async()=>{
  const {p}=walker(),obstacle=crate(),set=game.settings.set;
  const store=carriedStore();
  store["x.own"]={id:"x.own",name:"Crate",carrier:p.uuid,region:{},from:{scene:scene.id,region:obstacle.id,elevation:0,level:null,scale:100}};
  const pending={kind:"obstacleCarry",action:"pickUp",owner:p.uuid,scene:scene.id,region:obstacle.id,attempt:"old",entry:""};
  store[`operation:${p.uuid}`]=pending;await setStore(set,store);
  p.system.personalOperation={...pending};p.system.carriedObstacle={id:"x.own",name:"Crate"};
  afterStore(set,async(...args)=>{p.system.personalOperation={...pending,attempt:"newer"};});
  try{assert.match(await cancelling(p,"x.own"),/interrupted pick-up of Crate cancelled/);}finally{game.settings.set=set;}
  assert.equal(p.system.personalOperation.attempt,"newer");carryingIs(p,false);
  // Without a newer attempt, the cancelled attempt's mirror is cleared.
  store[`operation:${p.uuid}`]=pending;await setStore(set,store);p.system.personalOperation={...pending};
  await cancelling(p,"x.own");
  assert.deepEqual(p.system.personalOperation,{});assert.equal(obstacleOperation(p),null);
});

test("GM corrections work on the named counter's scene, not the GM's view or a first listed counter",async()=>{
  const {p,foot}=walker(),obstacle=crate(),stranger=walker("Stranger").foot;
  const store=carriedStore();
  store["x.orphan"]=xOrphan(obstacle);
  await saveStore(store);
  const other={id:"other",regions:new Collection()};game.scenes={contents:[scene,other],get:id=>[scene,other].find(s=>s.id===id)};
  p.getActiveTokens=()=>[{documentName:"Token",actor:p,parent:other},foot];canvas.scene=other;
  await assert.rejects(cancelling(p,"x.orphan"),/No interrupted pick-up/);
  for(const action of ["cancelObstaclePickUp","reconcileObstaclePutDown","adoptCarriedObstacle"])await assert.rejects(command(action,p,{entryId:"x.orphan",tokenUuid:stranger.uuid}),/Select this character's owned scene token first/);
  assert.match(await command("cancelObstaclePickUp",p,{entryId:"x.orphan",tokenUuid:foot.uuid}),/interrupted pick-up of Crate cancelled/);
  storeIs({});
});

test("a player's scheduled handling is cancelled once they lose the character or its scene",async()=>{
  for(const revoke of [p=>{p.testUserPermission=user=>Boolean(user?.isGM);},()=>{scene.testUserPermission=user=>Boolean(user?.isGM);}]) {
    resetGameplay();const {p,foot}=walker(),obstacle=crate();
    await command("start");Object.assign(foot,{x:100,y:100,width:0.25,height:0.25});
    await execute({action:"pickUpObstacle",actorUuid:p.uuid,payload:{regionId:obstacle.id,tokenUuid:foot.uuid,phase:phaseKey(encounter())}},owner);
    assert.equal(obstacleOperation(p).user,owner.id);revoke(p);
    assert.match(String(await phases(5)),/cancelled; the user who asked for it (no longer owns the character|can no longer view that scene)/);
    assert.equal(scene.regions.length,1);assert.equal(carriedEntry(p),null);assert.equal(obstacleOperation(p),null);
  }
});

test("a GM release ends only the operation it checked, and a put-down between encounters ends an earlier one",async()=>{
  const {p}=walker(),obstacle=crate();
  await command("pickUpObstacle",p,{regionId:obstacle.id});
  await command("start");Object.assign(scene.tokens[0],{x:100,y:100,width:0.25,height:0.25});
  await command("putDownObstacle",p);p.system.health.value=1;
  const key=`operation:${p.uuid}`,newer={...obstacleOperation(p),attempt:"newer"},get=fromUuid;
  globalThis.fromUuid=async uuid=>{if(uuid!==scene.tokens[0].uuid)return get(uuid);const store=game.settings.get("ballistic-asphalt","carriedObstacles");store[key]=newer;await game.settings.set("ballistic-asphalt","carriedObstacles",store);return get(uuid);};
  try{assert.match(await command("putDownObstacle",p,{release:true,tokenUuid:scene.tokens[0].uuid}),/put down Crate/);}finally{globalThis.fromUuid=get;}
  assert.equal(obstacleOperation(p).attempt,"newer");
  const store=game.settings.get("ballistic-asphalt","carriedObstacles");delete store[key];await game.settings.set("ballistic-asphalt","carriedObstacles",store);
  p.system.health.value=3;p.system.personalOperation={};await command("end");await command("pickUpObstacle",p,{regionId:scene.regions[0].id});
  await command("start");await command("putDownObstacle",p);await command("end");
  assert.match(await command("putDownObstacle",p),/put down Crate/);
  assert.equal(obstacleOperation(p),null);assert.deepEqual(p.system.personalOperation,{});
  assert.doesNotMatch(String(await command("start")),/obstacle/);
});

test("every transfer rolls back a first store write that a hook altered",async()=>{
  const tamper=async run=>{const set=game.settings.set,before=game.settings.get("ballistic-asphalt","carriedObstacles");let first=true;
    game.settings.set=async(scope,key,value)=>{if(first&&key==="carriedObstacles"){first=false;for(const id of Object.keys(value))if(value[id]&&JSON.stringify(value[id])!==JSON.stringify(before[id]))value[id].from={...value[id].from,region:"elsewhere"};}return set(scope,key,value);};
    try{await assert.rejects(run(),/was not saved/);}finally{game.settings.set=set;}
    assert.deepEqual(game.settings.get("ballistic-asphalt","carriedObstacles"),before);};
  const {p}=walker(),obstacle=crate();
  await tamper(()=>command("pickUpObstacle",p,{regionId:obstacle.id}));
  assert.equal(scene.regions.length,1);assert.equal(carryingObstacle(p.system),false);
  await command("pickUpObstacle",p,{regionId:obstacle.id});
  await tamper(()=>command("putDownObstacle",p));
  assert.equal(scene.regions.length,0);assert.equal(carriedEntry(p).from.region,obstacle.id);
  await command("start");Object.assign(scene.tokens[0],{x:100,y:100,width:0.25,height:0.25});
  await tamper(()=>command("putDownObstacle",p));
  assert.equal(obstacleOperation(p),null);
});

test("each GM correction puts back a first store write that a hook altered",async()=>{
  // `drop`: the hook deletes the changed entries from the request instead.
  const tamper=async(run,drop)=>{const set=game.settings.set,before=carriedStore();let first=true;
    game.settings.set=async(scope,key,value)=>{if(first&&key==="carriedObstacles"){first=false;for(const id of new Set([...Object.keys(value),...Object.keys(before)]))if(JSON.stringify(value[id])!==JSON.stringify(before[id]))if(drop)delete value[id];else value[id]={...(value[id]??before[id]),tampered:true};}return set(scope,key,value);};
    try{await assert.rejects(run(),/was not saved/);}finally{game.settings.set=set;}
    storeIs(before);};
  const {p}=walker(),obstacle=crate();
  const store=carriedStore();
  store["x.orphan"]=xOrphan(obstacle);
  await saveStore(store);
  await tamper(()=>cancelling(p,"x.orphan"));
  await removeRegion(obstacle);
  await tamper(()=>adopting(p,"x.orphan"));
  await tamper(()=>adopting(p,"x.orphan"),true);
  assert.equal(carryingObstacle(p.system),false);
  resetGameplay();const carrier=walker().p,box=crate();
  await pickingUp(carrier,box);
  const id=carriedEntry(carrier).id,set=game.settings.set,remove=scene.deleteEmbeddedDocuments;
  let saves=0;game.settings.set=async(...args)=>{if(args[1]==="carriedObstacles"&&++saves>1)throw new Error("disconnected");return set(...args);};
  scene.deleteEmbeddedDocuments=async()=>{};
  try{await assert.rejects(puttingDown(carrier),/must remove one copy/);}finally{game.settings.set=set;scene.deleteEmbeddedDocuments=remove;}
  const copy=carrierCopy({},carrier);
  await tamper(()=>reconciling(copy,id));
  assert.equal(scene.regions.length,1);
});

test("a correction is undone when what it relied on changes during its write, keeping the other change",async()=>{
  const {p}=walker(),obstacle=crate(),set=game.settings.set,remove=scene.deleteEmbeddedDocuments;
  const store=carriedStore(),orphan=xOrphan(obstacle);
  const op={kind:"obstacleCarry",action:"pickUp",owner:"Actor.gone",scene:scene.id,region:obstacle.id,attempt:"orphan",entry:""};
  store["x.orphan"]=orphan;store["operation:Actor.gone"]=op;await setStore(set,store);
  let once=true;afterStore(set,async(...args)=>{if(once){once=false;await remove.call(scene,"Region",[obstacle.id]);}});
  try{await assert.rejects(cancelling(p,"x.orphan"),/^Error: The cancellation stopped: the obstacle Region is no longer on its scene; the GM's records were put back\.$/);}finally{game.settings.set=set;}
  storeIs(store);
  const other={...orphan,id:"x.other",name:"Barrel",carrier:p.uuid,from:{...orphan.from,region:"barrel"}};once=true;
  afterStore(set,async(...args)=>{if(once){once=false;const now=carriedStore();now["x.other"]=other;await setStore(set,now);p.system.carriedObstacle={id:"x.other",name:"Barrel"};}});
  try{await adoptRefused(p,"x.orphan",/^Error: The adoption stopped: another obstacle was given to this character meanwhile; the character's record changed during the adoption and was not put back, so the GM must check it\.$/);}finally{game.settings.set=set;}
  const after=carriedStore();
  assert.deepEqual(after["x.orphan"],orphan);assert.deepEqual(after["x.other"],other);assert.equal(p.system.carriedObstacle.id,"x.other");
});

test("a rollback keeps a GM correction saved between the write and its read-back",async()=>{
  const race=async run=>{const set=game.settings.set;let first=true,fix;
    game.settings.set=async(scope,key,value)=>{
      if(!first||key!=="carriedObstacles")return set(scope,key,value);
      first=false;const before=game.settings.get(scope,key),id=Object.keys(value).find(k=>JSON.stringify(value[k])!==JSON.stringify(before[k]));
      value[id].tampered=true;await set(scope,key,value);
      const now=game.settings.get(scope,key);fix=now[id]={...value[id],name:"Corrected"};return set(scope,key,now);};
    try{await assert.rejects(run(),/left as it is, because the GM's record of this obstacle changed/);}finally{game.settings.set=set;}
    assert.deepEqual(game.settings.get("ballistic-asphalt","carriedObstacles")[fix.id],fix);};
  const {p}=walker(),obstacle=crate();
  await race(()=>command("pickUpObstacle",p,{regionId:obstacle.id}));
  assert.equal(scene.regions.length,1);assert.equal(carryingObstacle(p.system),false);
  await game.settings.set("ballistic-asphalt","carriedObstacles",{});
  await command("pickUpObstacle",p,{regionId:obstacle.id});
  await race(()=>command("putDownObstacle",p));
  assert.equal(scene.regions.length,0);
});

test("a pick-up reports a stale pending action it couldn't clear",async()=>{
  const {p}=walker(),obstacle=crate();
  await command("start");Object.assign(scene.tokens[0],{x:100,y:100,width:0.25,height:0.25});
  await command("pickUpObstacle",p,{regionId:obstacle.id});await command("end");
  const update=p.update.bind(p);p.update=changes=>{delete changes["system.personalOperation"];return update(changes);};
  try{assert.match(await command("pickUpObstacle",p,{regionId:obstacle.id}),/picked up Crate.*earlier pending action still shows/);}finally{p.update=update;}
});

test("a correction's put-back keeps a GM correction saved before its read-back",async()=>{
  const {p}=walker(),obstacle=crate(),set=game.settings.set;
  const orphan=xOrphan(obstacle);
  await setStore(set,{"x.orphan":orphan});await removeRegion(obstacle);
  const fix={...orphan,name:"Corrected"};let first=true;
  game.settings.set=async(scope,key,value)=>{if(!first)return set(scope,key,value);first=false;value["x.orphan"].tampered=true;await set(scope,key,value);return set(scope,key,{...game.settings.get(scope,key),"x.orphan":fix});};
  try{await adoptRefused(p,"x.orphan",/^Error: The GM's carried-obstacle record was not saved; the stored copy was left as it is, because the GM's record of this obstacle changed during the adoption, so the GM must check it\.$/);}finally{game.settings.set=set;}
  assert.deepEqual(carriedStore()["x.orphan"],fix);
});

test("a correction puts back only what it still holds, and adoption needs the copy still orphaned",async()=>{
  const {p}=walker(),obstacle=crate(),set=game.settings.set;
  const orphan=xOrphan(obstacle);
  const op={kind:"obstacleCarry",action:"pickUp",owner:"Actor.gone",scene:scene.id,region:obstacle.id,attempt:"orphan",entry:""},newer={...op,attempt:"newer"};
  await setStore(set,{"x.orphan":orphan,"operation:Actor.gone":op});
  // A newer operation is saved (and the Region goes) before the cancellation verifies.
  let once=true;afterStore(set,async(...args)=>{if(once){once=false;await setStore(set,{...carriedStore(),"operation:Actor.gone":newer});scene.regions.splice(0,1);}});
  try{await assert.rejects(cancelling(p,"x.orphan"),/^Error: The GM's carried-obstacle record was not saved; the GM's records it still held were put back and the others left as they are, because/);}finally{game.settings.set=set;}
  storeIs({"x.orphan":orphan,"operation:Actor.gone":newer});
  // The source Region is restored during an adoption: the copy goes back to its orphaned state.
  once=true;afterStore(set,async(...args)=>{if(once){once=false;scene.regions.push(obstacle);}});
  try{await adoptRefused(p,"x.orphan",/^Error: The adoption stopped: its source Region is back; the adoption was undone\.$/);}finally{game.settings.set=set;}
  assert.deepEqual(carriedStore()["x.orphan"],orphan);carryingIs(p,false);
  // A put-back that fails says only that.
  scene.regions.splice(0,1);let saves=0;
  game.settings.set=async(...args)=>{if(++saves>1)cut();const result=await set(...args);scene.regions.push(obstacle);return result;};
  try{await adoptRefused(p,"x.orphan",/^Error: The adoption stopped: its source Region is back; the stored copy could not be put back \(The GM's records were not put back \(the GM has the reason\)\); this character still holds Crate in the GM's records, but its source Region is back, so the GM must check it\. The character holds Crate \(x\.orphan\) but its record doesn't name it; the GM must check it, as no repair is offered because its source Region is back\.$/);}finally{game.settings.set=set;}
});

test("a failed pick-up retry keeps the carried record, a first write that saved nothing needs no rollback, and a replacement saved meanwhile is kept",async()=>{
  const {p}=walker(),obstacle=crate(),set=game.settings.set,remove=scene.deleteEmbeddedDocuments;
  let saves=0;game.settings.set=async(...args)=>{if(++saves>1)throw new Error("disconnected");return set(...args);};
  scene.deleteEmbeddedDocuments=async()=>{throw new Error("disconnected");};
  await assert.rejects(command("pickUpObstacle",p,{regionId:obstacle.id}),/the GM has the reason/);
  game.settings.set=set;const record={id:carriedEntry(p).id,name:"Crate"};p.system.carriedObstacle={...record};
  await assert.rejects(command("pickUpObstacle",p,{regionId:obstacle.id}),/\(the GM has the reason\)/);
  scene.deleteEmbeddedDocuments=remove;
  assert.deepEqual(p.system.carriedObstacle,record);assert.ok(carriedEntry(p));
  await game.settings.set("ballistic-asphalt","carriedObstacles",{});p.system.carriedObstacle={};
  game.settings.set=async()=>{throw new Error("disconnected");};
  try{await assert.rejects(command("pickUpObstacle",p,{regionId:obstacle.id}),/^Error: The GM's carried-obstacle record was not saved \(the GM has the reason\)\.$/);}finally{game.settings.set=set;}
  await command("start");Object.assign(scene.tokens[0],{x:100,y:100,width:0.25,height:0.25});
  await command("pickUpObstacle",p,{regionId:obstacle.id});await command("end");
  const key=`operation:${p.uuid}`,newer={...obstacleOperation(p),attempt:"newer"},get=fromUuid;
  globalThis.fromUuid=async uuid=>{if(uuid===scene.tokens[0].uuid){await set("ballistic-asphalt","carriedObstacles",{...game.settings.get("ballistic-asphalt","carriedObstacles"),[key]:newer});p.system.personalOperation={...newer};}return get(uuid);};
  try{assert.match(await command("pickUpObstacle",p,{regionId:obstacle.id,tokenUuid:scene.tokens[0].uuid}),/picked up Crate/);}finally{globalThis.fromUuid=get;}
  assert.equal(obstacleOperation(p).attempt,"newer");assert.equal(p.system.personalOperation.attempt,"newer");
});

test("a put-down leaves a record another GM gave the carrier while it was finishing",async()=>{
  const {p}=walker(),obstacle=crate(),set=game.settings.set,other={id:"other",name:"Barrel",carrier:p.uuid};
  await command("pickUpObstacle",p,{regionId:obstacle.id});
  game.settings.set=async(scope,key,value)=>{await set(scope,key,value);if(key==="carriedObstacles"&&!Object.keys(value).length){game.settings.set=set;await set(scope,key,{other});p.system.carriedObstacle={id:"other",name:"Barrel"};}};
  try{assert.match(await command("putDownObstacle",p),/put down Crate.*another obstacle was given to this character during the put-down\.$/);}finally{game.settings.set=set;}
  assert.deepEqual(p.system.carriedObstacle,{id:"other",name:"Barrel"});assert.equal(carriedEntry(p).id,"other");
  // With the record still naming Crate, the GM is told to repair it, never to put down again (which would move Barrel).
  resetGameplay();{
    const {p}=walker(),obstacle=crate(),set=game.settings.set;await command("pickUpObstacle",p,{regionId:obstacle.id});
    afterStore(set,async(scope,key,value)=>{if(key==="carriedObstacles"&&!Object.keys(value).length){game.settings.set=set;await saveStore({other:{...goneCopy("other","Barrel",obstacle.id+"b"),carrier:p.uuid}});}});
    try{assert.match(await command("putDownObstacle",p),/put down Crate.*another obstacle was given to this character during the put-down\. The character holds Barrel \(other\) but its record doesn't name it; repair the record with adoptCarriedObstacle for other\.$/);}finally{game.settings.set=set;}
    assert.equal(p.system.carriedObstacle.name,"Crate");assert.equal(carriedEntry(p).id,"other");
  }
});

test("a restored source Region can't replace a put-down that is still being placed",async()=>{
  const {p}=walker(),obstacle=crate();
  await command("pickUpObstacle",p,{regionId:obstacle.id});
  await setCarried(p,entry=>{entry.placing={id:"placed",scene:scene.id,data:{},source:{}};});
  const before=carriedEntry(p);scene.regions.push(obstacle);
  await assert.rejects(command("pickUpObstacle",p,{regionId:obstacle.id}),/last put-down isn't finished/);
  assert.deepEqual(carriedEntry(p),before);assert.equal(scene.regions.length,1);
});

test("an adoption is undone when its source Region returns during the character update",async()=>{
  const {p}=walker(),obstacle=crate();
  const orphan=xOrphan(obstacle);
  await saveStore({"x.orphan":orphan});await removeRegion(obstacle);
  const update=p.update.bind(p);afterUpdate(p,update,async changes=>{if(changes["system.carriedObstacle"]?.value?.id)scene.regions.push(obstacle);});
  try{await adoptRefused(p,"x.orphan",/^Error: The adoption stopped: its source Region is back; the adoption was undone\.$/);}finally{p.update=update;}
  storeIs({"x.orphan":orphan});carryingIs(p,false);
});

test("a failed adoption's advice follows what persisted when the recipient already named the copy",async()=>{
  const {p,obstacle}=await carrying();
  const id=carriedEntry(p).id,copy=carrierCopy(),set=game.settings.set;copy.system.carriedObstacle={id,name:"Old crate"};
  replaces(copy,p);
  const update=copy.update.bind(copy);copy.update=refusing;
  try{await adoptRefused(copy,id,/^Error: The carried obstacle was not saved \(the GM has the reason\); the adoption was undone; the character's record still names the obstacle, so give the obstacle to this character again to finish the adoption\.$/);
    assert.equal(carriedStore()[id].carrier,p.uuid);
    refuseCarrier(id,p,set);
    await adoptRefused(copy,id,/^Error: The carried obstacle was not saved \(the GM has the reason\); the stored copy could not be put back \(.*\), so the adoption stands: this character now carries Crate\.$/);}
  finally{copy.update=update;game.settings.set=set;}
  assert.equal(carriedEntry(copy).carrier,copy.uuid);assert.equal(copy.system.carriedObstacle.id,id);
});

test("an interrupted pick-up's put-down is refused before scheduling",async()=>{
  const {p}=walker(),obstacle=crate(),set=game.settings.set,remove=scene.deleteEmbeddedDocuments;
  let saves=0;game.settings.set=async(...args)=>{if(++saves>1)throw new Error("disconnected");return set(...args);};
  scene.deleteEmbeddedDocuments=async()=>{throw new Error("disconnected");};
  try{await assert.rejects(command("pickUpObstacle",p,{regionId:obstacle.id}),/the GM has the reason/);}finally{game.settings.set=set;scene.deleteEmbeddedDocuments=remove;}
  p.system.carriedObstacle={id:carriedEntry(p).id,name:"Crate"};
  await command("start");Object.assign(scene.tokens[0],{x:100,y:100,width:0.25,height:0.25});
  const pace=p.system.pedestrian.pace;
  await assert.rejects(command("putDownObstacle",p),/original obstacle Region is still on its scene; pick it up again/);
  assert.equal(obstacleOperation(p),null);assert.equal(p.system.pedestrian.pace,pace);assert.equal(scene.regions.length,1);
});

test("a failed scheduling's rollback keeps an operation the GM deleted meanwhile",async()=>{
  const {p}=walker(),obstacle=crate(),set=game.settings.set,key=`operation:${p.uuid}`;
  await command("start");Object.assign(scene.tokens[0],{x:100,y:100,width:0.25,height:0.25});
  await set("ballistic-asphalt","carriedObstacles",{[key]:{kind:"obstacleCarry",action:"pickUp",owner:p.uuid,attempt:"old",encounter:"old",committed:true,at:0}});
  const update=p.update.bind(p);let once=true;
  p.update=async changes=>{if(!once)return update(changes);once=false;await set("ballistic-asphalt","carriedObstacles",{});throw new Error("refused");};
  try{await assert.rejects(command("pickUpObstacle",p,{regionId:obstacle.id}),/the GM has the reason/);}finally{p.update=update;}
  assert.equal(obstacleOperation(p),null);
});

test("a put-down whose source Region is restored during creation removes only its placement",async()=>{
  const {p}=walker(),obstacle=crate(),create=scene.createEmbeddedDocuments;
  await command("pickUpObstacle",p,{regionId:obstacle.id});
  scene.createEmbeddedDocuments=async(...args)=>{const result=await create.apply(scene,args);scene.regions.push(obstacle);return result;};
  try{await assert.rejects(command("putDownObstacle",p),/^Error: The original obstacle Region is still on its scene/);}finally{scene.createEmbeddedDocuments=create;}
  assert.deepEqual([...scene.regions].map(region=>region.id),[obstacle.id]);assert.equal(carriedEntry(p).placing,undefined);
});

test("a hook that edits a cloned committed operation still leaves nothing to run",async()=>{
  const {p}=walker(),obstacle=crate(),set=game.settings.set,key=`operation:${p.uuid}`;
  await command("start");Object.assign(scene.tokens[0],{x:100,y:100,width:0.25,height:0.25});
  game.settings.set=async(scope,name,value)=>{if(value?.[key]?.committed===true){value=structuredClone(value);value[key].at+=100;}return set(scope,name,value);};
  try{await assert.rejects(command("pickUpObstacle",p,{regionId:obstacle.id}),/was not saved/);}finally{game.settings.set=set;}
  assert.equal(obstacleOperation(p),null);
  await phases(5);
  assert.equal(scene.regions.length,1);assert.equal(carryingObstacle(p.system),false);
});

test("an adoption is undone when its stored copy is reassigned during a successful character update",async()=>{
  const {p}=walker(),obstacle=crate(),set=game.settings.set;
  const orphan=xOrphan(obstacle),other={...orphan,carrier:"Actor.elsewhere"};
  await setStore(set,{"x.orphan":orphan});await removeRegion(obstacle);
  const update=p.update.bind(p);afterUpdate(p,update,async changes=>{if(changes["system.carriedObstacle"]?.value?.id)await setStore(set,{"x.orphan":other});});
  try{await adoptRefused(p,"x.orphan",/^Error: The adoption stopped: the GM's record of this obstacle changed during the adoption; the stored copy was left as it is/);}finally{p.update=update;}
  storeIs({"x.orphan":other});carryingIs(p,false);
});

test("an adoption that stands without its character record is repaired by giving it again, placing nothing",async()=>{
  const {p,obstacle}=await carrying();
  const id=carriedEntry(p).id,copy=carrierCopy(),set=game.settings.set;
  replaces(copy,p);
  const update=copy.update.bind(copy);copy.update=refusing;
  refuseCarrier(id,p,set);
  try{await adoptRefused(copy,id,/^Error: The carried obstacle was not saved \(the GM has the reason\); the stored copy could not be put back \(.*\), so the adoption stands and only the character's record is missing; repair the record with adoptCarriedObstacle for [^ ]+\.$/);}
  finally{copy.update=update;game.settings.set=set;}
  assert.equal(carriedEntry(copy).carrier,copy.uuid);carryingIs(copy,false);
  correctionsAre(copy,[{entryId:id,name:"Crate",mode:"adopt"}]);
  assert.match(await adopting(copy,id),/Carrier copy: the record of carrying Crate was restored/);
  assert.equal(copy.system.carriedObstacle.id,id);regionCount(0);noCorrections(copy);
});

test("a failed adoption advises a retry only while the adoption is still offered",async()=>{
  const {p}=walker(),obstacle=crate();
  const orphan=xOrphan(obstacle);
  await saveStore({"x.orphan":orphan});await removeRegion(obstacle);
  const update=p.update.bind(p);let first=true;
  p.update=async changes=>{if(!first)throw new Error("refused");first=false;const result=await update(changes);scene.regions.push(obstacle);return result;};
  try{await adoptRefused(p,"x.orphan",/^Error: The adoption stopped: its source Region is back; the character's record still names the obstacle \(The character's previous record was not saved \(the GM has the reason\)\); it can't be given again because its source Region is back, so the GM must check this character's record\. The GM's record of Crate names another character; this character no longer carries it, but its record was not cleared, so the GM must cancel the interrupted pick-up of it with cancelObstaclePickUp for x\.orphan\.$/);}finally{p.update=update;}
  storeIs({"x.orphan":orphan});
  assert.doesNotMatch(String(obstacleCorrections(p,scene).map(candidate=>candidate.mode)),/adopt/);
  // The advice names a command that runs: Put down as GM would reach the
  // orphaned copy and be refused, while the cancellation clears the record.
  await assert.rejects(command("putDownObstacle",p),/original obstacle Region is still on its scene/);
  assert.match(await cancelling(p,"x.orphan"),/interrupted pick-up of Crate cancelled/);
  assert.deepEqual(p.system.carriedObstacle,{});storeIs({});
});

test("a put-down that fails after placing drops its destination, so a restored source can be picked up",async()=>{
  const {p}=walker(),obstacle=crate(),create=scene.createEmbeddedDocuments;
  await command("pickUpObstacle",p,{regionId:obstacle.id});
  scene.createEmbeddedDocuments=async(...args)=>{const made=await create.apply(scene,args);made[0].source.shapes=[rect(88,88,30,30)];return made;};
  try{await assert.rejects(command("putDownObstacle",p),/was not placed on the carrier's square/);}finally{scene.createEmbeddedDocuments=create;}
  assert.equal(scene.regions.length,0);assert.equal(carriedEntry(p).placing,undefined);
  scene.regions.push(obstacle);
  assert.match(await command("pickUpObstacle",p,{regionId:obstacle.id}),/picked up Crate/);
  assert.equal(scene.regions.length,0);assert.equal(carryingObstacle(p.system),true);
});

test("after a GM handoff at any write, a pick-up or put-down writes nothing more",async()=>{
  for(const action of ["pickUpObstacle","putDownObstacle"])for(let n=1;;n++){
    resetGameplay();const {p}=walker(),obstacle=crate();
    if(action==="putDownObstacle")await command("pickUpObstacle",p,{regionId:obstacle.id});
    const gm=game.users.activeGM,set=game.settings.set,create=scene.createEmbeddedDocuments,remove=scene.deleteEmbeddedDocuments,update=p.update;let writes=0,after=0;
    const count=write=>async(...args)=>{if(writes>=n)after++;const result=await write(...args);if(++writes===n)game.users.activeGM={id:"new-gm"};return result;};
    game.settings.set=count(set);scene.createEmbeddedDocuments=count(create.bind(scene));scene.deleteEmbeddedDocuments=count(remove.bind(scene));p.update=count(update.bind(p));
    try{await command(action,p,{regionId:obstacle.id});}catch{}
    finally{game.settings.set=set;scene.createEmbeddedDocuments=create;scene.deleteEmbeddedDocuments=remove;p.update=update;game.users.activeGM=gm;}
    assert.equal(after,0,action+" wrote after a handoff at write "+n);
    if(writes<n)break;
  }
});

// Registers the gameplay hooks with every handler kept, and an open sheet per character.
function sheetRefresh(...people) {
  const registered={},refreshed=[];let registration;
  globalThis.Hooks={on:(name,callback)=>{(registered[name]??=[]).push(callback);}};
  game.items=new Collection();game.settings.register=(scope,key,options)=>{if(key==="carriedObstacles")registration=options;};
  for(const person of people)person.apps.sheet={rendered:true,render:()=>refreshed.push(person.name)};
  registerGameplay();
  const fire=(name,...args)=>{refreshed.length=0;for(const callback of registered[name]??[])callback(...args);return [...refreshed].sort();};
  return {fire,store:value=>{refreshed.length=0;registration.onChange(value);return [...refreshed].sort();}};
}

test("an unlinked carrier's open sheet on a scene nobody views is refreshed by store and Region changes",()=>{
  const {p}=walker(),u=driver("Unlinked");canvas.scene=scene;
  const other={id:"other",regions:new Collection(),tokens:{contents:[{actor:u}]}};game.scenes={contents:[scene,other],get:id=>[scene,other].find(s=>s.id===id)};
  u.system.carriedObstacle={id:"x",name:"Crate"};
  const {store,fire}=sheetRefresh(p,u),user=game.user;
  store({});
  // A player's client: the record it names changes, then is orphaned.
  game.user=owner;
  try{
    assert.deepEqual(store({x:{id:"x",carrier:u.uuid,from:{scene:"other",region:"r"}}}),["Unlinked"]);
    assert.deepEqual(store({x:{id:"x",carrier:"Actor.gone",from:{scene:"other",region:"r"}}}),["Unlinked"]);
  }finally{game.user=user;}
  // The GM's client: an orphan's change refreshes everyone, on every scene.
  assert.equal(game.user.isGM,true);
  assert.deepEqual(store({x:{id:"x",carrier:"Actor.gone",from:{scene:"other",region:"r2"}}}),["Carrier","Unlinked"]);
  // A placed Region of its copy, edited on the viewed scene, refreshes it too.
  const placed={id:"placed",parent:scene,toObject:()=>({flags:{"ballistic-asphalt":{placedFrom:"x"}}})};
  assert.ok(fire("updateRegion",placed,{name:"Box"},{}).includes("Unlinked"));
});

test("an obstacle store change refreshes only the sheets of the characters it concerns",()=>{
  const {p}=walker(),q=driver("Bystander");game.actors.push(q);
  const {store}=sheetRefresh(p,q);
  assert.deepEqual(store({}),["Bystander","Carrier"],"the first change, with nothing to compare, refreshes every sheet");
  assert.deepEqual(store({x:{id:"x",carrier:p.uuid}}),["Carrier"]);
  assert.deepEqual(store({x:{id:"x",carrier:p.uuid},[`operation:${q.uuid}`]:{owner:q.uuid}}),["Bystander"]);
  // A recreated carrier still naming the record is refreshed with it; on the GM's
  // client an orphan's change refreshes everyone, who may be offered a correction.
  q.system.carriedObstacle={id:"x",name:"Crate"};const user=game.user;game.user=owner;
  assert.deepEqual(store({x:{id:"x",carrier:"Actor.gone"}}),["Bystander","Carrier"]);
  assert.deepEqual(store({}),["Bystander"]);
  game.user=user;
  assert.deepEqual(store({x:{id:"x",carrier:"Actor.gone"}}),["Bystander","Carrier"]);
  // A copy put back with its carrier cleared is an orphan too, so an unrelated
  // character's sheet is refreshed; a departed owner's operation record isn't.
  q.system.carriedObstacle={};store({});
  assert.deepEqual(store({x:{id:"x",carrier:p.uuid}}),["Carrier"]);
  assert.deepEqual(store({x:{id:"x",carrier:""}}),["Bystander","Carrier"]);
  assert.deepEqual(store({x:{id:"x",carrier:""},"operation:Actor.gone":{owner:"Actor.gone",attempt:"a"}}),[]);
});

test("a Region change refreshes the sheets of characters on its scene and of its carrier",async()=>{
  const {p}=walker(),q=driver("Elsewhere");game.actors.push(q);
  const {fire}=sheetRefresh(p,q),obstacle=crate();
  for(const action of ["create","update","delete"])assert.deepEqual(fire(`${action}Region`,obstacle,{},{}),["Carrier"]);
  const marked=region("Placed",{kind:"obstacle"});marked.source.flags["ballistic-asphalt"].placedFrom="x";marked.parent={tokens:new Collection()};
  await game.settings.set("ballistic-asphalt","carriedObstacles",{x:{id:"x",carrier:q.uuid}});
  assert.deepEqual(fire("deleteRegion",marked,{},{}),["Elsewhere"]);
  // A copy stored without a carrier is an orphan: on the GM's client everyone may be offered it.
  await game.settings.set("ballistic-asphalt","carriedObstacles",{x:{id:"x",carrier:""}});
  assert.deepEqual(fire("deleteRegion",marked,{},{}),["Carrier","Elsewhere"]);
  // With the copy consumed, a character whose record still names it is refreshed when its placed Region goes.
  await game.settings.set("ballistic-asphalt","carriedObstacles",{});q.system.carriedObstacle={id:"x",name:"Crate"};
  assert.deepEqual(fire("deleteRegion",marked,{},{}),["Elsewhere"]);
  // And when an edit removes its marker, whose earlier value the hook no longer has.
  delete marked.source.flags["ballistic-asphalt"].placedFrom;
  assert.deepEqual(fire("updateRegion",marked,{flags:{"ballistic-asphalt":{"-=placedFrom":null}}},{}),["Elsewhere"]);
  // With the copy still stored (an interrupted put-down not yet recording this
  // Region), removing or replacing the marker refreshes its carrier's sheet on
  // another scene, though the earlier marker is no longer known.
  await game.settings.set("ballistic-asphalt","carriedObstacles",{x:{id:"x",carrier:q.uuid}});
  assert.deepEqual(fire("updateRegion",marked,{flags:{"ballistic-asphalt":{"-=placedFrom":null}}},{}),["Elsewhere"]);
  assert.deepEqual(fire("updateRegion",marked,{flags:{"-=ballistic-asphalt":null}},{}),["Elsewhere"]);
  marked.source.flags["ballistic-asphalt"].placedFrom="y";
  assert.deepEqual(fire("updateRegion",marked,{flags:{"ballistic-asphalt":{placedFrom:"y"}}},{}),["Elsewhere"]);
  // An unrelated flag edit doesn't touch the marker, so it refreshes no carrier elsewhere.
  marked.source.flags["ballistic-asphalt"].placedFrom="x";q.system.carriedObstacle={};
  await game.settings.set("ballistic-asphalt","carriedObstacles",{z:{id:"z",carrier:q.uuid}});
  assert.deepEqual(fire("updateRegion",marked,{flags:{"ballistic-asphalt":{terrain:{dm:2}}}},{}),[]);
});

test("a counter's movement or selection refreshes only its character's sheet, so another sheet keeps its selection and drafts",()=>{
  const {p}=walker(),q=driver("Bystander");game.actors.push(q);
  const {fire}=sheetRefresh(p,q);
  for(const action of ["create","update","delete"])assert.deepEqual(fire(`${action}Token`,{actor:q}),["Bystander"]);
  assert.deepEqual(fire("controlToken",{document:{actor:p}}),["Carrier"]);
  assert.deepEqual(fire("updateToken",{actor:{type:"vehicle",apps:{}}}),[]);
});

test("a scene switch refreshes every open character sheet without a counter being selected",()=>{
  const {p}=walker(),q=driver("Bystander");game.actors.push(q);
  const {fire}=sheetRefresh(p,q);
  assert.deepEqual(fire("canvasReady",{}),["Bystander","Carrier"]);
});

test("every client judges the encounter's scene by the primary GM's view, as the command does",async()=>{
  const {offEncounterScene,encounterSceneId,OFF_ENCOUNTER_SCENE}=await import("../module/services/obstacle-carrying.mjs");
  const {p}=walker(),token=scene.tokens[0],state={active:true},user=game.user;
  // The primary GM's own client reads its canvas, as the command does.
  canvas.scene=scene;game.users.activeGM={...game.users.activeGM,viewedScene:"elsewhere"};
  assert.equal(encounterSceneId(),scene.id);assert.equal(offEncounterScene(token,state),false);
  // A player viewing another scene, while the GM views the counter's scene: available.
  game.user=owner;canvas.scene={id:"elsewhere"};game.users.activeGM.viewedScene=scene.id;
  try{
    assert.equal(offEncounterScene(token,state),false);
    // A player viewing the counter's scene, while the GM views another: unavailable.
    canvas.scene=scene;game.users.activeGM.viewedScene="elsewhere";
    assert.equal(offEncounterScene(token,state),true);
    assert.equal(obstacleCarryContext({sheetId:"s",person:p,state:{active:true,id:"x",turn:1,phase:1,participants:[p.uuid]},choices:[],offScene:offEncounterScene(token,state)}).obstacleCarry.pickUpUnavailable,OFF_ENCOUNTER_SCENE);
  }finally{game.user=user;}
});

test("the primary GM viewing another scene refreshes sheets, the characters on both scenes included",()=>{
  const {p}=walker(),q=driver("Bystander");game.actors.push(q);
  // An unlinked counter's character on the GM's scene, which this player isn't viewing.
  const unlinked=driver("Unlinked");scene.tokens.push({actor:unlinked,parent:scene});
  const {fire}=sheetRefresh(p,q,unlinked),user=game.user,other={id:"other",tokens:new Collection()};
  game.scenes={get:id=>[scene,other].find(found=>found.id===id),contents:[scene,other]};
  game.user=owner;canvas.scene=other;game.users.activeGM={...game.users.activeGM,viewedScene:scene.id};
  try{
    assert.deepEqual(fire("renderSceneNavigation",{}),["Bystander","Carrier","Unlinked"]);
    assert.deepEqual(fire("renderSceneNavigation",{}),[],"no refresh while the GM's scene stays");
    game.users.activeGM.viewedScene="other";
    assert.deepEqual(fire("renderSceneNavigation",{}),["Bystander","Carrier","Unlinked"],"the departed scene's characters too");
    // Another GM becoming primary moves it as well.
    game.users.activeGM={id:"gm2",isGM:true,viewedScene:scene.id};
    assert.deepEqual(fire("userConnected",game.users.activeGM,true),["Bystander","Carrier","Unlinked"]);
  }finally{game.user=user;}
});

test("a scene switch refreshes the departing scene's unlinked characters' sheets too",()=>{
  const {p}=walker(),unlinked=driver("Unlinked");scene.tokens.push({actor:unlinked,parent:scene});
  const {fire}=sheetRefresh(p,unlinked);canvas.scene=scene;
  fire("canvasTearDown",{});canvas.scene={id:"other",tokens:new Collection()};
  assert.deepEqual(fire("canvasReady",{}),["Carrier","Unlinked"]);
  assert.deepEqual(fire("canvasReady",{}),["Carrier"],"only once");
});

test("every GM correction rechecks the orphan's state after each write",async()=>{
  const store=()=>carriedStore(),set=game.settings.set;
  const orphanOf=(obstacle,extra={})=>({id:"x.orphan",name:"Crate",carrier:"Actor.gone",region:{},from:{scene:scene.id,region:obstacle.id,elevation:0,level:null,scale:100},...extra});
  // A stale destination is dropped by the adoption, so the record repair stays open when both of its writes fail.
  let {p}=walker(),obstacle=crate();const stale=orphanOf(obstacle,{placing:{id:"gone",scene:scene.id,data:{},source:{}}});
  await setStore(set,{"x.orphan":stale});await removeRegion(obstacle);
  let update=p.update;p.update=refusing;
  game.settings.set=async(scope,key,value)=>{if(key==="carriedObstacles"&&value["x.orphan"]?.carrier==="Actor.gone")cut();return set(scope,key,value);};
  try{await adoptRefused(p,"x.orphan",/only the character's record is missing; repair the record with adoptCarriedObstacle for x\.orphan\.$/);}finally{p.update=update;game.settings.set=set;}
  assert.equal(store()["x.orphan"].placing,undefined);
  assert.match(await adopting(p,"x.orphan"),/the record of carrying Crate was restored/);
  // The record repair takes the record back when the copy is reassigned while it is written.
  resetGameplay();({p}=walker());obstacle=crate();await removeRegion(obstacle);
  await setStore(set,{"x.orphan":orphanOf(obstacle,{carrier:p.uuid})});
  update=p.update.bind(p);afterUpdate(p,update,async changes=>{if(changes["system.carriedObstacle"]?.value?.id)await setStore(set,{"x.orphan":orphanOf(obstacle,{carrier:"Actor.elsewhere"})});});
  try{await adoptRefused(p,"x.orphan",/^Error: The record repair stopped: the GM's record of this obstacle changed\. The GM's record of Crate was given to another character meanwhile; this character no longer carries it, so its record was cleared\.$/);}finally{p.update=update;}
  assert.deepEqual(p.system.carriedObstacle,{});
  // A reconciliation is put back when the source Region returns during its write.
  resetGameplay();({p}=walker());obstacle=crate();
  await command("pickUpObstacle",p,{regionId:obstacle.id});
  const id=carriedEntry(p).id,remove=scene.deleteEmbeddedDocuments;let saves=0;
  game.settings.set=async(...args)=>{if(args[1]==="carriedObstacles"&&++saves>1)cut();return set(...args);};scene.deleteEmbeddedDocuments=async()=>{};
  try{await assert.rejects(puttingDown(p),/must remove one copy/);}finally{game.settings.set=set;scene.deleteEmbeddedDocuments=remove;}
  const copy=carrierCopy({},p);
  const entry=store()[id];let once=true;
  afterStore(set,async(...args)=>{if(once){once=false;scene.regions.push(obstacle);}});
  try{await assert.rejects(reconciling(copy,id),/^Error: The correction stopped: its source Region is back; the GM's records were put back\.$/);}finally{game.settings.set=set;}
  assert.deepEqual(store()[id],entry);
  // A cancellation is put back when its source Region goes while the character's record is cleared.
  resetGameplay();({p}=walker());obstacle=crate();saves=0;
  game.settings.set=async(...args)=>{if(++saves>1)throw new Error("disconnected");return set(...args);};scene.deleteEmbeddedDocuments=async()=>{throw new Error("disconnected");};
  try{await assert.rejects(command("pickUpObstacle",p,{regionId:obstacle.id}),/the GM has the reason/);}finally{game.settings.set=set;scene.deleteEmbeddedDocuments=remove;}
  const reserved=carriedEntry(p);p.system.carriedObstacle={id:reserved.id,name:"Crate"};
  update=p.update.bind(p);afterUpdate(p,update,async changes=>{scene.regions.splice(0,1);});
  try{await assert.rejects(cancelling(p,reserved.id),/^Error: The cancellation stopped: the obstacle Region is no longer on its scene; the GM's records were put back; the character's record was put back too\.$/);}finally{p.update=update;}
  assert.deepEqual(store()[reserved.id],reserved);assert.deepEqual(p.system.carriedObstacle,{id:reserved.id,name:"Crate"});
});

test("a pick-up leaves a record another GM gave the carrier during its first write",async()=>{
  const {p}=walker(),obstacle=crate(),set=game.settings.set,other={id:"other",name:"Barrel",carrier:p.uuid};
  game.settings.set=async(scope,key,value)=>{await set(scope,key,value);if(key==="carriedObstacles"){game.settings.set=set;await set(scope,key,{...game.settings.get(scope,key),other});p.system.carriedObstacle={id:"other",name:"Barrel"};}};
  try{await assert.rejects(command("pickUpObstacle",p,{regionId:obstacle.id}),/another obstacle was given to this character during the pick-up/);}finally{game.settings.set=set;}
  assert.deepEqual(game.settings.get("ballistic-asphalt","carriedObstacles"),{other});
  assert.deepEqual(p.system.carriedObstacle,{id:"other",name:"Barrel"});assert.equal(scene.regions.length,1);
});

test("an adoption needs a recipient that may carry it, and a repair accepts a renamed record",async()=>{
  const {p}=walker(),obstacle=crate(),set=game.settings.set;await removeRegion(obstacle);
  const orphan=id=>({id,name:id,carrier:"Actor.gone",region:{},from:{scene:scene.id,region:obstacle.id,elevation:0,level:null,scale:100}});
  // A recreated carrier still naming orphan A can't take B, but can retry A.
  await setStore(set,{"x.a":orphan("x.a"),"x.b":orphan("x.b")});p.system.carriedObstacle={id:"x.a",name:"x.a"};
  assert.deepEqual(obstacleCorrections(p,scene).map(candidate=>candidate.entryId),["x.a"]);
  await adoptRefused(p,"x.b",/No orphaned obstacle with that record/);
  // A failed adoption puts A back, though B was picked up from the same Region.
  const update=p.update.bind(p);p.update=refusing;p.system.carriedObstacle={};
  try{await adoptRefused(p,"x.a",/the GM has the reason/);}finally{p.update=update;p.system.carriedObstacle={id:"x.a",name:"x.a"};}
  assert.deepEqual(carriedStore()["x.a"],orphan("x.a"));
  // Nor is A lost when a hook drops it from the adoption's write: B already came from that Region.
  const set2=game.settings.set;game.settings.set=async(scope,key,value)=>{game.settings.set=set2;delete value["x.a"];return set2(scope,key,value);};p.system.carriedObstacle={};
  try{await assert.rejects(adopting(p,"x.a"),/was not saved/);}finally{game.settings.set=set2;p.system.carriedObstacle={id:"x.a",name:"x.a"};}
  assert.deepEqual(carriedStore(),{"x.a":orphan("x.a"),"x.b":orphan("x.b")});
  // Nor when B's source metadata (scale, key order) changes in that write: it came from there already.
  const moved={...orphan("x.b"),from:{scale:50,level:null,elevation:0,region:obstacle.id,scene:scene.id}};
  game.settings.set=async(scope,key,value)=>{game.settings.set=set2;delete value["x.a"];value["x.b"]=moved;return set2(scope,key,value);};p.system.carriedObstacle={};
  try{await assert.rejects(adopting(p,"x.a"),/was not saved/);}finally{game.settings.set=set2;p.system.carriedObstacle={id:"x.a",name:"x.a"};}
  assert.deepEqual(carriedStore(),{"x.a":orphan("x.a"),"x.b":moved});
  await setStore(set,{"x.a":orphan("x.a"),"x.b":orphan("x.b")});
  assert.match(await adopting(p,"x.a"),/now carries x\.a/);
  // A sprinting or crawling recipient is refused until it slows.
  for(const pace of ["sprint","crawl"]){
    await setStore(set,{"x.b":orphan("x.b")});p.system.carriedObstacle={};p.system.pedestrian.pace=pace;
    await adoptRefused(p,"x.b",/No orphaned obstacle with that record/);
    p.system.pedestrian.pace="walk";
    assert.match(await adopting(p,"x.b"),/now carries x\.b/);
  }
  // A hook that renames the repaired record still restores it.
  p.system.carriedObstacle={};
  p.update=async changes=>{const record=changes["system.carriedObstacle"]?.value;if(record?.id)record.name="Renamed";return update(changes);};
  try{assert.match(await adopting(p,"x.b"),/the record of carrying x\.b was restored/);}finally{p.update=update;}
  assert.equal(p.system.carriedObstacle.id,"x.b");
});

test("a put-down consumes neither copy when another obstacle is given to the carrier during its destination save",async()=>{
  const {p}=walker(),obstacle=crate(),set=game.settings.set,other={id:"other",name:"Barrel",carrier:p.uuid};
  await command("pickUpObstacle",p,{regionId:obstacle.id});const id=carriedEntry(p).id;
  game.settings.set=async(scope,key,value)=>{await set(scope,key,value);if(key==="carriedObstacles"&&value[id]?.placing){game.settings.set=set;await set(scope,key,{...game.settings.get(scope,key),other});}};
  try{await assert.rejects(command("putDownObstacle",p),/another obstacle was given to this character during the put-down/);}finally{game.settings.set=set;}
  const store=game.settings.get("ballistic-asphalt","carriedObstacles");
  assert.ok(store[id]&&!store[id].placing);assert.deepEqual(store.other,other);assert.equal(scene.regions.length,0);
});

test("a put-down's rollback leaves a copy the GM restored during creation",async()=>{
  const {p}=walker(),obstacle=crate(),create=scene.createEmbeddedDocuments;
  await command("pickUpObstacle",p,{regionId:obstacle.id});const id=carriedEntry(p).id;let restored;
  scene.createEmbeddedDocuments=async(...args)=>{restored=region("Crate",{kind:"obstacle"});restored.source.flags["ballistic-asphalt"].placedFrom=id;return create.apply(scene,args);};
  try{await assert.rejects(command("putDownObstacle",p),/Another copy of this obstacle was placed meanwhile/);}finally{scene.createEmbeddedDocuments=create;}
  assert.deepEqual([...scene.regions],[restored]);assert.ok(carriedEntry(p));
  // A copy restored on another scene meanwhile is found too.
  await scene.deleteEmbeddedDocuments("Region",[restored.id]);
  const elsewhere=new RegionDocument();elsewhere.id="elsewhere";Object.assign(elsewhere.source,{name:"Crate",shapes:[rect(0,0,50,50)],flags:{"ballistic-asphalt":{terrain:{kind:"obstacle"},placedFrom:id}}});
  const other={id:"other",regions:new Collection()};elsewhere.parent=other;
  game.scenes={contents:[scene,other],get:sceneId=>[scene,other].find(candidate=>candidate.id===sceneId)};
  scene.createEmbeddedDocuments=async(...args)=>{other.regions.push(elsewhere);return create.apply(scene,args);};
  try{await assert.rejects(command("putDownObstacle",p),/Another copy of this obstacle was placed meanwhile/);}finally{scene.createEmbeddedDocuments=create;}
  assert.equal(scene.regions.length,0);assert.deepEqual([...other.regions],[elsewhere]);assert.ok(carriedEntry(p));
});

test("a put-down whose consumption fails keeps a placed copy the GM edited meanwhile",async()=>{
  const {p}=walker(),obstacle=crate(),set=game.settings.set;
  await command("pickUpObstacle",p,{regionId:obstacle.id});const id=carriedEntry(p).id;
  game.settings.set=async(scope,key,value)=>{if(key==="carriedObstacles"&&!value[id]){scene.regions[0].source.name="Edited";throw new Error("disconnected");}return set(scope,key,value);};
  try{await assert.rejects(command("putDownObstacle",p),/the placed copy changed during the put-down, so the placed copy was left for the active GM/);}finally{game.settings.set=set;}
  assert.equal(scene.regions.length,1);assert.equal(scene.regions[0].source.name,"Edited");assert.ok(carriedEntry(p));
});

test("an interrupted put-down out of the carrier's reach asks them to move back, not for the GM",async()=>{
  const {p}=walker(),obstacle=crate();
  await command("pickUpObstacle",p,{regionId:obstacle.id});
  const set=game.settings.set;let saves=0;game.settings.set=async(...args)=>{if(++saves>1)throw new Error("disconnected");return set(...args);};
  const remove=scene.deleteEmbeddedDocuments;scene.deleteEmbeddedDocuments=async()=>{};
  await assert.rejects(command("putDownObstacle",p));
  game.settings.set=set;scene.deleteEmbeddedDocuments=remove;
  Object.assign(scene.tokens[0],{x:900,y:900});
  await assert.rejects(command("putDownObstacle",p),/move back into reach and put it down again/);
  assert.equal(scene.regions.length,1);assert.ok(carriedEntry(p));
});

test("an orphaned put-down's reconciliation ends its pending operation and, if it rolls back, restores the recreated carrier's record",async()=>{
  const {p,obstacle}=await carrying();
  const id=carriedEntry(p).id,set=game.settings.set,remove=scene.deleteEmbeddedDocuments;
  let saves=0;game.settings.set=async(...args)=>{if(args[1]==="carriedObstacles"&&++saves>1)throw new Error("disconnected");return set(...args);};
  scene.deleteEmbeddedDocuments=async()=>{};
  await assert.rejects(command("putDownObstacle",p),/must remove one copy/);
  game.settings.set=set;scene.deleteEmbeddedDocuments=remove;
  const pending={kind:"obstacleCarry",action:"putDown",owner:p.uuid,entry:id,attempt:"old",committed:true,encounter:"x",at:0},unrelated={...pending,owner:"Actor.other",entry:"other"};
  await setStore(set,{...carriedStore(),[`operation:${p.uuid}`]:pending,"operation:Actor.other":unrelated});
  const copy=carrierCopy({carriedObstacle:{id,name:"Crate"}},p);
  // Another GM removes the placed Region while the mirror is cleared: both records go back.
  const placed=scene.regions[0],update=copy.update.bind(copy);
  afterUpdate(copy,update,async changes=>{if(!changes["system.carriedObstacle"]?.value?.id)await remove.call(scene,"Region",[placed.id]);});
  try{await assert.rejects(reconciling(copy,id),/the placed Region changed or was removed; the GM's records were put back; the character's record was put back too\.$/);}finally{copy.update=update;}
  const store=carriedStore();
  assert.ok(store[id]);assert.deepEqual(store[`operation:${p.uuid}`],pending);assert.equal(copy.system.carriedObstacle.id,id);
  scene.regions.push(placed);
  assert.match(await reconciling(copy,id),/interrupted put-down was finished/);
  storeIs({"operation:Actor.other":unrelated});
});

test("an adoption refuses a recipient inside a vehicle",async()=>{
  const {p,obstacle}=await removedCrate();
  await saveStore({"x.b":goneCopy("x.b","x.b",obstacle.id)});
  p.system.onFoot=false;
  noCorrections(p);
  await adoptRefused(p,"x.b",/No orphaned obstacle with that record/);
  p.system.onFoot=true;
  assert.match(await adopting(p,"x.b"),/now carries x\.b/);
});

test("recovering an orphan ends its departed carrier's pending operation and keeps others",async()=>{
  const unrelated={kind:"obstacleCarry",action:"putDown",owner:"Actor.other",entry:"other",attempt:"u",committed:true,encounter:"x",at:0};
  // Adoption.
  {const {p}=walker(),obstacle=crate();await scene.deleteEmbeddedDocuments("Region",[obstacle.id]);
  const pending={...unrelated,owner:"Actor.gone",entry:"x.b"};
  await game.settings.set("ballistic-asphalt","carriedObstacles",{"x.b":{id:"x.b",name:"x.b",carrier:"Actor.gone",region:{},from:{scene:scene.id,region:obstacle.id,elevation:0,level:null,scale:100}},"operation:Actor.gone":pending,"operation:Actor.other":unrelated});
  assert.match(await command("adoptCarriedObstacle",p,{entryId:"x.b"}),/now carries x\.b/);
  const store=game.settings.get("ballistic-asphalt","carriedObstacles");
  assert.deepEqual(Object.keys(store).sort(),["operation:Actor.other","x.b"]);assert.equal(store["x.b"].carrier,p.uuid);}
  // A put-down through the recreated carrier.
  {const {p}=walker(),obstacle=crate();
  await command("pickUpObstacle",p,{regionId:obstacle.id});const id=carriedEntry(p).id;
  await game.settings.set("ballistic-asphalt","carriedObstacles",{[id]:carriedEntry(p),[`operation:${p.uuid}`]:{...unrelated,owner:p.uuid,entry:id},"operation:Actor.other":unrelated});
  const copy=driver("Carrier copy");copy.system.pedestrian={pace:"stationary"};copy.system.carriedObstacle={id,name:"Crate"};game.actors.push(copy);scene.tokens[0].actor=copy;documents.delete(p.uuid);
  assert.match(await command("putDownObstacle",copy),/put down Crate/);
  assert.deepEqual(game.settings.get("ballistic-asphalt","carriedObstacles"),{"operation:Actor.other":unrelated});}
});

test("a cancellation that leaves only a pending action doesn't suggest Put down",async()=>{
  const {p}=walker(),obstacle=crate(),update=p.update.bind(p);
  await saveStore({r:{id:"r",name:"Crate",carrier:p.uuid,region:{},from:{scene:scene.id,region:obstacle.id}},[`operation:${p.uuid}`]:pickUpOp(p,obstacle)});
  p.system.carriedObstacle={id:"r",name:"Crate"};p.system.personalOperation={kind:"obstacleCarry",action:"pickUp",owner:p.uuid,scene:scene.id,region:obstacle.id,attempt:"a"};
  p.update=async changes=>{delete changes["system.personalOperation"];return update(changes);};
  try{assert.match(await cancelling(p,"r"),/its pending action still shows and is cleared at the next phase\.$/);}finally{p.update=update;}
  assert.deepEqual(p.system.carriedObstacle,{});
});

test("cancelling an interrupted pick-up refreshes another character on the source Region's scene",async()=>{
  const {p}=walker(),obstacle=crate(),q=driver("Bystander");game.actors.push(q);Object.assign(token(q,100,150,0),{width:0.25,height:0.25});
  const set=game.settings.set,remove=scene.deleteEmbeddedDocuments;let saves=0;
  game.settings.set=async(...args)=>{if(++saves>1)throw new Error("disconnected");return set(...args);};scene.deleteEmbeddedDocuments=async()=>{throw new Error("disconnected");};
  try{await assert.rejects(command("pickUpObstacle",p,{regionId:obstacle.id}),/the GM has the reason/);}finally{game.settings.set=set;scene.deleteEmbeddedDocuments=remove;}
  const id=carriedEntry(p).id,{store}=sheetRefresh(p,q),current=()=>game.settings.get("ballistic-asphalt","carriedObstacles");
  store(current());
  assert.match(await command("cancelObstaclePickUp",p,{entryId:id}),/cancelled/);
  assert.deepEqual(store(current()),["Bystander","Carrier"]);
});

test("deleting a carrier's actor or unlinked counter refreshes the GM's sheets that may offer a correction",async()=>{
  const {p}=walker(),q=driver("Bystander");game.actors.push(q);
  const gone=driver("Departed"),unlinked="Scene.scene.Token.t9.Actor.d99";
  await game.settings.set("ballistic-asphalt","carriedObstacles",{x:{id:"x",name:"Crate",carrier:gone.uuid},y:{id:"y",name:"Drum",carrier:p.uuid}});
  const {fire}=sheetRefresh(p,q);
  assert.deepEqual(fire("deleteActor",q),[],"no stored carrier left");
  documents.delete(gone.uuid);
  assert.deepEqual(fire("deleteActor",gone),["Bystander","Carrier"]);
  await game.settings.set("ballistic-asphalt","carriedObstacles",{x:{id:"x",name:"Crate",carrier:unlinked}});
  assert.deepEqual(fire("deleteToken",{actor:{type:"driver",uuid:unlinked,apps:{}}}),["Bystander","Carrier"]);
  const user=game.user;game.user=owner;
  try{assert.deepEqual(fire("deleteActor",gone),[],"a player's client has no corrections to offer");}finally{game.user=user;}
});

test("a deleted scene's unlinked carrier, and only a Region on the stored scene, refresh sheets",async()=>{
  const {p}=walker(),q=driver("Bystander");game.actors.push(q);
  await game.settings.set("ballistic-asphalt","carriedObstacles",{x:{id:"x",name:"Crate",carrier:"Scene.old.Token.t9.Actor.d99",from:{scene:"old",region:"r1"}}});
  const {fire}=sheetRefresh(p,q);
  assert.deepEqual(fire("deleteScene",{id:"old"}),["Bystander","Carrier"]);
  // A Region with the same id on another scene is not the stored copy's source.
  await game.settings.set("ballistic-asphalt","carriedObstacles",{x:{id:"x",name:"Crate",carrier:q.uuid,from:{scene:"old",region:"r1"}}});
  const twin=region("Twin",{kind:"obstacle"});twin.id="r1";twin.parent={id:"copy",tokens:new Collection()};
  assert.deepEqual(fire("updateRegion",twin,{},{}),[]);
  twin.parent={id:"old",tokens:new Collection()};
  assert.deepEqual(fire("updateRegion",twin,{},{}),["Bystander"]);
});

// An interrupted pick-up of a new crate leaves a reservation; its unlinked carrier is then recreated.
// A stored copy whose carrier no longer exists, picked up from Region `region`.
// That carrier's committed put-down of copy x.b.
const goneOp=()=>({kind:"obstacleCarry",action:"putDown",owner:"Actor.gone",entry:"x.b",attempt:"a",committed:true,encounter:"x",at:0});
const goneCopy=(id,name,region)=>({id,name,carrier:"Actor.gone",region:{},from:{scene:scene.id,region,elevation:0,level:null,scale:100}});
async function orphanedReservation() {
  const {p}=walker(),obstacle=crate(),set=game.settings.set,remove=scene.deleteEmbeddedDocuments;let writes=0;
  game.settings.set=async(...args)=>{if(++writes>1)throw new Error("disconnected");return set(...args);};
  scene.deleteEmbeddedDocuments=async()=>{throw new Error("disconnected");};
  try{await assert.rejects(command("pickUpObstacle",p,{regionId:obstacle.id}),/the GM has the reason/);}finally{game.settings.set=set;scene.deleteEmbeddedDocuments=remove;}
  const copy=carrierCopy({},p);
  return {p,obstacle,copy};
}

test("a reservation takeover is undone when the departed carrier returns during it",async()=>{
  const {p,obstacle,copy}=await orphanedReservation(),reserved=structuredClone(carriedStore());
  const update=copy.update.bind(copy);afterUpdate(copy,update,async changes=>{documents.set(p.uuid,p);});
  try{await assert.rejects(pickingUp(copy,obstacle),/its carrier exists again/);}finally{copy.update=update;}
  regionCount(1);storeIs(reserved);assert.deepEqual(copy.system.carriedObstacle,{});
});

test("a reservation whose put-down has begun is neither taken over nor cancelled",async()=>{
  const {copy,obstacle}=await orphanedReservation(),store=carriedStore(),[id]=Object.keys(store);
  assert.deepEqual(obstacleChoices(scene.tokens[0],{gm:true}).map(choice=>choice.id),[obstacle.id]);
  await saveStore({[id]:{...store[id],placing:{id:"elsewhere",scene:scene.id,data:{},source:""}}});
  assert.deepEqual(obstacleChoices(scene.tokens[0],{gm:true}),[]);
  noCorrections(copy);
  await assert.rejects(pickingUp(copy,obstacle),/Another character's pick-up of this obstacle isn't finished/);
  assert.equal(scene.regions.length,1);
  // Nor is one with a placed copy but no saved destination.
  await saveStore(store);const placed=region("Placed",{kind:"obstacle"});placed.source.flags["ballistic-asphalt"].placedFrom=id;scene.regions.push(placed);
  assert.deepEqual(obstacleChoices(scene.tokens[0],{gm:true}),[]);
});

test("a failed adoption puts back the departed carrier's pending operation with the stored copy",async()=>{
  const {p,obstacle}=await removedCrate();
  const before={"x.b":goneCopy("x.b","x.b",obstacle.id),"operation:Actor.gone":goneOp()};
  await saveStore(before);
  const update=p.update;p.update=refusing;
  try{await adoptRefused(p,"x.b",/the GM has the reason/);}finally{p.update=update;}
  storeIs(before);assert.equal(p.system.carriedObstacle?.id,undefined);
});

test("a GM release through a recreated carrier stops when the departed carrier's operation changes during token resolution",async()=>{
  const {p}=walker(),obstacle=crate();
  await command("pickUpObstacle",p,{regionId:obstacle.id});const id=carriedEntry(p).id;
  await command("start");Object.assign(scene.tokens[0],{x:100,y:100,width:0.25,height:0.25});
  await command("putDownObstacle",p);
  const key=`operation:${p.uuid}`,newer={...obstacleOperation(p),attempt:"newer"};
  const copy=driver("Carrier copy");copy.system.pedestrian={pace:"stationary"};copy.system.carriedObstacle={id,name:"Crate"};copy.system.health.value=1;
  game.actors.push(copy);scene.tokens[0].actor=copy;documents.delete(p.uuid);
  const get=fromUuid;globalThis.fromUuid=async uuid=>{if(uuid===scene.tokens[0].uuid){const store=game.settings.get("ballistic-asphalt","carriedObstacles");store[key]=newer;await game.settings.set("ballistic-asphalt","carriedObstacles",store);}return get(uuid);};
  try{await assert.rejects(command("putDownObstacle",copy,{release:true,tokenUuid:scene.tokens[0].uuid}),/the former carrier's pending action changed during the put-down/);}finally{globalThis.fromUuid=get;}
  const store=game.settings.get("ballistic-asphalt","carriedObstacles");
  assert.ok(store[id]&&!store[id].placing);assert.deepEqual(store[key],newer);assert.equal(scene.regions.length,0);
});

test("a put-down through a recreated carrier refuses a record replaced during token resolution, keeping it",async()=>{
  for(const release of [false,true]){
    const {p}=walker(),obstacle=crate();
    await command("pickUpObstacle",p,{regionId:obstacle.id});const id=carriedEntry(p).id,stored=structuredClone(carriedEntry(p));
    const copy=driver("Carrier copy");copy.system.pedestrian={pace:"stationary"};copy.system.carriedObstacle={id,name:"Crate"};if(release)copy.system.health.value=1;
    game.actors.push(copy);scene.tokens[0].actor=copy;documents.delete(p.uuid);
    // Another GM replaces the record (an unbacked one) while the counter is found.
    const other={id:"x.other",name:"Other"},get=fromUuid;globalThis.fromUuid=async uuid=>{if(uuid===scene.tokens[0].uuid)copy.system.carriedObstacle={...other};return get(uuid);};
    try{await assert.rejects(command("putDownObstacle",copy,{release,tokenUuid:scene.tokens[0].uuid}),/^Error: This character's obstacle records changed while its counter was found; try again\.$/,String(release));}finally{globalThis.fromUuid=get;}
    assert.deepEqual(copy.system.carriedObstacle,other);assert.deepEqual(carriedStore()[id],stored);assert.equal(scene.regions.length,0);
    resetGameplay();
  }
});

test("a put-down stops when its carrier leaves foot during its writes, keeping the stored copy and placing nothing",async()=>{
  for(const through of ["recreated carrier","carrier"])for(const when of ["placing","creation"]){
    const {p}=walker(),obstacle=crate(),label=`${through} / ${when}`;
    await command("pickUpObstacle",p,{regionId:obstacle.id});const id=carriedEntry(p).id,stored=structuredClone(carriedEntry(p));
    let carrier=p;
    if(through==="recreated carrier"){carrier=driver("Carrier copy");carrier.system.pedestrian={pace:"stationary"};carrier.system.carriedObstacle={id,name:"Crate"};game.actors.push(carrier);scene.tokens[0].actor=carrier;documents.delete(p.uuid);}
    const set=game.settings.set,create=scene.createEmbeddedDocuments,board=()=>{carrier.system.onFoot=false;};
    if(when==="placing")afterStore(set,async(scope,key,value)=>{if(key==="carriedObstacles"&&value[id]?.placing){game.settings.set=set;board();}});
    else scene.createEmbeddedDocuments=async(...args)=>{const result=await create.apply(scene,args);scene.createEmbeddedDocuments=create;board();return result;};
    let message;try{message=await outcome(command("putDownObstacle",carrier));}finally{game.settings.set=set;scene.createEmbeddedDocuments=create;}
    assert.match(message,/^Error: .*the carrier is no longer on foot/,label);
    assert.equal(scene.regions.length,0,label);assert.equal(carriedStore()[id]?.carrier,stored.carrier,label);assert.equal(carriedStore()[id]?.placing,undefined,label);
    resetGameplay();
  }
});

test("a put-down stops before consuming when the carrier's record is replaced during its writes",async()=>{
  const {p}=walker(),obstacle=crate();
  await command("pickUpObstacle",p,{regionId:obstacle.id});const id=carriedEntry(p).id;
  // The record is replaced right after the destination is saved, before the copy is consumed.
  const other={id:"x.other",name:"Other"},set=game.settings.set;
  afterStore(set,async(scope,key,value)=>{if(key==="carriedObstacles"&&value[id]?.placing){game.settings.set=set;p.system.carriedObstacle={...other};}});
  try{await assert.rejects(command("putDownObstacle",p),/the character's record changed during the put-down/);}finally{game.settings.set=set;}
  assert.deepEqual(p.system.carriedObstacle,other);assert.ok(carriedStore()[id]);assert.equal(scene.regions.length,0);
});

test("a put-down through a recreated carrier is undone when the departed carrier returns during it",async()=>{
  const {p}=walker(),obstacle=crate();
  await command("pickUpObstacle",p,{regionId:obstacle.id});const id=carriedEntry(p).id,stored=carriedEntry(p);
  const copy=driver("Carrier copy");copy.system.pedestrian={pace:"stationary"};copy.system.carriedObstacle={id,name:"Crate"};game.actors.push(copy);scene.tokens[0].actor=copy;documents.delete(p.uuid);
  const create=scene.createEmbeddedDocuments;scene.createEmbeddedDocuments=async(...args)=>{const made=await create.apply(scene,args);documents.set(p.uuid,p);return made;};
  try{await assert.rejects(command("putDownObstacle",copy),/its carrier exists again/);}finally{scene.createEmbeddedDocuments=create;}
  assert.deepEqual(game.settings.get("ballistic-asphalt","carriedObstacles")[id],stored);assert.equal(scene.regions.length,0);
});

// An interrupted put-down leaves a placed copy and its stored copy; the unlinked carrier is then recreated, still naming it.
async function orphanedPlacement() {
  const {p,obstacle}=await carrying();
  const id=carriedEntry(p).id,set=game.settings.set,remove=scene.deleteEmbeddedDocuments;let saves=0;
  game.settings.set=async(...args)=>{if(args[1]==="carriedObstacles"&&++saves>1)cut();return set(...args);};scene.deleteEmbeddedDocuments=async()=>{};
  try{await assert.rejects(puttingDown(p),/must remove one copy/);}finally{game.settings.set=set;scene.deleteEmbeddedDocuments=remove;}
  const copy=carrierCopy({carriedObstacle:{id,name:"Crate"}},p);
  return {copy,id,placed:scene.regions[0],remove};
}

test("a recovery through a recreated carrier puts the stored copy back when the placed Region goes during the consuming write",async()=>{
  const {copy,id,placed,remove}=await orphanedPlacement(),set=game.settings.set,entry=game.settings.get("ballistic-asphalt","carriedObstacles")[id];
  game.settings.set=async(...args)=>{const result=await set(...args);if(args[1]==="carriedObstacles"&&!args[2][id]){game.settings.set=set;await remove.call(scene,"Region",[placed.id]);}return result;};
  try{await assert.rejects(command("putDownObstacle",copy),/placed obstacle Region changed or was removed meanwhile; the GM's stored copy was put back$/);}finally{game.settings.set=set;}
  assert.deepEqual(game.settings.get("ballistic-asphalt","carriedObstacles")[id],entry);assert.equal(copy.system.carriedObstacle.id,id);
});

test("a release whose consuming write fails its read-back puts the stored copy back, keeps a newer operation and the placed copy",async()=>{
  const {p}=walker(),obstacle=crate();
  await command("pickUpObstacle",p,{regionId:obstacle.id});const id=carriedEntry(p).id;
  await command("start");Object.assign(scene.tokens[0],{x:100,y:100,width:0.25,height:0.25});
  await command("putDownObstacle",p);p.system.health.value=1;
  const key=`operation:${p.uuid}`,newer={...obstacleOperation(p),attempt:"newer"},set=game.settings.set;
  game.settings.set=async(scope,name,value)=>{const result=await set(scope,name,value);if(name==="carriedObstacles"&&!value[id]){game.settings.set=set;await set(scope,name,{...game.settings.get(scope,name),[key]:newer});}return result;};
  try{await assert.rejects(command("putDownObstacle",p,{release:true}),/records it still held were put back and the others left as they are.*; the placed copy was left for the active GM/);}finally{game.settings.set=set;}
  const store=game.settings.get("ballistic-asphalt","carriedObstacles");
  assert.ok(store[id]?.placing,"the stored copy is back, with the destination its placed copy matches");assert.deepEqual(store[key],newer);assert.equal(scene.regions.length,1);
});

test("an owner can't clear a record a departed carrier's stored copy still backs",async()=>{
  for(const altered of [false,true]){
    const {copy,id,placed}=await orphanedPlacement(),before=structuredClone(carriedStore());
    if(altered)placed.source.name="Moved";
    await assert.rejects(execute({action:"putDownObstacle",actorUuid:copy.uuid,payload:{}},owner),/the GM must finish or correct it/);
    storeIs(before);assert.equal(copy.system.carriedObstacle.id,id);
    resetGameplay();
  }
});

test("a retry is only of a reservation on the counter's own scene, even with a twin Region id",async()=>{
  const {copy,obstacle}=await orphanedReservation(),store=carriedStore(),[id]=Object.keys(store);
  const twin=new RegionDocument();twin.id=obstacle.id;Object.assign(twin.source,structuredClone(obstacle.source));
  const other={id:"elsewhere",regions:new Collection(twin)};twin.parent=other;
  game.scenes={contents:[scene,other],get:sceneId=>[scene,other].find(candidate=>candidate.id===sceneId)};
  await saveStore({[id]:{...store[id],from:{...store[id].from,scene:"elsewhere"}}});copy.system.carriedObstacle={id,name:"Crate"};
  const before=structuredClone(carriedStore());
  await assert.rejects(pickingUp(copy,obstacle),/interrupted pick-up is of an obstacle on another scene/);
  // Named before a sheet choice from another scene, which choosing again can't fix.
  await assert.rejects(command("pickUpObstacle",copy,{regionId:obstacle.id,sceneId:"elsewhere"}),/interrupted pick-up is of an obstacle on another scene/);
  storeIs(before);regionCount(1);assert.equal(other.regions.length,1);
});

test("a consuming write that saves only part of a release is put back key by key",async()=>{
  for(const earlier of [false,true]){
    const {p}=walker(),obstacle=crate();
    await command("pickUpObstacle",p,{regionId:obstacle.id});const id=carriedEntry(p).id,set=game.settings.set,remove=scene.deleteEmbeddedDocuments;
    if(earlier){let saves=0;game.settings.set=async(...args)=>{if(args[1]==="carriedObstacles"&&++saves>1)throw new Error("disconnected");return set(...args);};scene.deleteEmbeddedDocuments=async()=>{};
      try{await assert.rejects(command("putDownObstacle",p),/must remove one copy/);}finally{game.settings.set=set;scene.deleteEmbeddedDocuments=remove;}}
    await set("ballistic-asphalt","carriedObstacles",{...game.settings.get("ballistic-asphalt","carriedObstacles"),[`operation:${p.uuid}`]:{kind:"obstacleCarry",action:"putDown",owner:p.uuid,entry:id,attempt:"a",committed:true,encounter:"x",at:0}});
    p.system.health.value=1;const before=structuredClone(game.settings.get("ballistic-asphalt","carriedObstacles")),regions=scene.regions.length;
    // A hook keeps the stored copy but lets the operation's removal save.
    game.settings.set=async(scope,name,value)=>name==="carriedObstacles"&&!value[id]?set(scope,name,{...value,[id]:game.settings.get(scope,name)[id]}):set(scope,name,value);
    try{await assert.rejects(command("putDownObstacle",p,{release:true}),/not saved/);}finally{game.settings.set=set;}
    assert.deepEqual(game.settings.get("ballistic-asphalt","carriedObstacles"),before,earlier?"an earlier placement":"a fresh placement");assert.equal(scene.regions.length,regions);
    resetGameplay();
  }
});

test("a direct put-down through a recreated carrier is refused, changing nothing, for an interrupted pick-up or a mismatched earlier placement",async()=>{
  const unchanged=async(copy,pattern)=>{
    const store=structuredClone(carriedStore()),regions=JSON.stringify([...scene.regions].map(region=>region.toObject?.()??region)),record=structuredClone(copy.system.carriedObstacle);
    await assert.rejects(puttingDown(copy),pattern);
    assert.deepEqual(carriedStore(),store);assert.equal(JSON.stringify([...scene.regions].map(region=>region.toObject?.()??region)),regions);assert.deepEqual(copy.system.carriedObstacle,record);
  };
  // An orphaned interrupted pick-up: the source Region and the reservation stay.
  const {obstacle,copy}=await orphanedReservation(),entryId=Object.keys(carriedStore())[0];
  copy.system.carriedObstacle={id:entryId,name:"Crate"};
  await unchanged(copy,/^Error: The original obstacle Region is still on its scene; pick it up again to finish the pick-up$/);
  assert.equal(scene.regions.includes(obstacle),true);
  // An earlier placement that no longer matches the stored copy.
  resetGameplay();{
    const {copy,id}=await orphanedPlacement();
    await saveStore({...carriedStore(),[id]:{...carriedStore()[id],name:"Corrected crate"}});
    await unchanged(copy,/^Error: The stored obstacle was changed after an earlier put-down placed it, so the placed Region no longer matches it; both are kept/);
    regionCount(1);
  }
});

test("a departed carrier's pending action saved during a put-down through a recreated carrier is kept",async()=>{
  for(const when of ["placing","consuming"]){
    const {p}=await carrying(),id=carriedEntry(p).id,stored=carriedEntry(p),set=game.settings.set,key=`operation:${p.uuid}`;
    const late={kind:"obstacleCarry",action:"putDown",owner:p.uuid,entry:id,attempt:"late",committed:true,encounter:"x",at:0},copy=carrierCopy({carriedObstacle:{id,name:"Crate"}},p);
    // Saved once the destination (placing) or the consuming write is saved.
    afterStore(set,async(scope,name,value)=>{if(name==="carriedObstacles"&&(when==="placing"?value[id]?.placing:!value[id])){game.settings.set=set;await set(scope,name,{...carriedStore(),[key]:late});}});
    try{
      // Found before the consuming write, it stops the put-down; once that write is saved the transfer is complete.
      if(when==="placing"){await assert.rejects(command("putDownObstacle",copy),/the former carrier's pending action changed during the put-down/);assert.deepEqual(carriedStore(),{[id]:stored,[key]:late});assert.equal(scene.regions.length,0);}
      else{assert.match(await command("putDownObstacle",copy),/put down Crate/);assert.deepEqual(carriedStore(),{[key]:late});assert.equal(scene.regions.length,1);}
    }finally{game.settings.set=set;}
    resetGameplay();
  }
});

test("a direct put-down through a recreated carrier clears the departed carrier's pending action and its matching mirror, keeping a newer mirror",async()=>{
  for(const mirror of ["matching","newer","newer mirror only","newer mirror before consuming","matching mirror after the start"]){
    const {p}=await carrying(),id=carriedEntry(p).id,copy=carrierCopy({carriedObstacle:{id,name:"Crate"}},p),set=game.settings.set;
    await pendingPutDown(id,copy);
    // A newer action of the recreated carrier, saved with its mirror during the consuming write.
    const newer={kind:"obstacleCarry",action:"pickUp",owner:copy.uuid,attempt:"newer",committed:true,encounter:"y",at:9},key=`operation:${copy.uuid}`;
    if(mirror==="newer")afterStore(set,async(scope,name,value)=>{if(name==="carriedObstacles"&&!value[id]){game.settings.set=set;await set(scope,name,{...carriedStore(),[key]:newer});copy.system.personalOperation={...newer};}});
    // A different attempt's mirror already there when the put-down starts (as
    // one saved while its token is found), with no GM record: kept. The
    // consumed operation's own mirror arriving only during consumption: cleared.
    const pending=copy.system.personalOperation;
    if(mirror==="newer mirror before consuming")copy.system.personalOperation={...newer};
    if(mirror==="matching mirror after the start"){copy.system.personalOperation={};afterStore(set,async(scope,name,value)=>{if(name==="carriedObstacles"&&!value[id]){game.settings.set=set;copy.system.personalOperation={...pending};}});}
    // Only the mirror changes to a different attempt, with no GM record of it: still kept.
    if(mirror==="newer mirror only")afterStore(set,async(scope,name,value)=>{if(name==="carriedObstacles"&&!value[id]){game.settings.set=set;copy.system.personalOperation={...newer};}});
    try{assert.match(await command("putDownObstacle",copy),/put down Crate/,mirror);}finally{game.settings.set=set;}
    storeIs(mirror==="newer"?{[key]:newer}:{});assert.equal(scene.regions.length,1,mirror);carryingIs(copy,false);
    assert.deepEqual(copy.system.personalOperation,mirror.startsWith("newer")?newer:{},mirror);
    resetGameplay();
  }
});

test("a put-down through a recreated carrier is undone when the departed carrier returns during the consuming write",async()=>{
  const {p}=walker(),obstacle=crate();
  await command("pickUpObstacle",p,{regionId:obstacle.id});const id=carriedEntry(p).id,stored=carriedEntry(p),set=game.settings.set;
  const copy=driver("Carrier copy");copy.system.pedestrian={pace:"stationary"};copy.system.carriedObstacle={id,name:"Crate"};game.actors.push(copy);scene.tokens[0].actor=copy;documents.delete(p.uuid);
  game.settings.set=async(...args)=>{const result=await set(...args);if(args[1]==="carriedObstacles"&&!args[2][id]){game.settings.set=set;documents.set(p.uuid,p);}return result;};
  try{await assert.rejects(command("putDownObstacle",copy),/its carrier exists again/);}finally{game.settings.set=set;}
  assert.deepEqual(game.settings.get("ballistic-asphalt","carriedObstacles"),{[id]:stored});assert.equal(scene.regions.length,0);
});

test("cancelling an orphan clears a recreated carrier's copied pending action of the same attempt",async()=>{
  const {p}=walker(),obstacle=crate(),operation={kind:"obstacleCarry",action:"pickUp",owner:"Actor.gone",scene:scene.id,region:obstacle.id,attempt:"a",committed:true,encounter:"x",at:0};
  await saveStore({r:{id:"r",name:"Crate",carrier:"Actor.gone",region:{},from:{scene:scene.id,region:obstacle.id}},"operation:Actor.gone":operation});
  p.system.carriedObstacle={id:"r",name:"Crate"};p.system.personalOperation={...operation};
  assert.match(await cancelling(p,"r"),/cancelled/);
  storeIs({});assert.deepEqual(p.system.carriedObstacle,{});assert.deepEqual(p.system.personalOperation,{});
  // A copied mirror of another attempt is kept.
  await saveStore({r:{id:"r",name:"Crate",carrier:"Actor.gone",region:{},from:{scene:scene.id,region:obstacle.id}},"operation:Actor.gone":operation});
  p.system.carriedObstacle={id:"r",name:"Crate"};p.system.personalOperation={...operation,attempt:"other"};
  await cancelling(p,"r");assert.equal(p.system.personalOperation.attempt,"other");
});

test("a put-down whose source Region returns during the consuming write is reversed, for fresh and earlier placements",async()=>{
  for(const earlier of [false,true]){
    const {p}=walker(),obstacle=crate();
    await pickingUp(p,obstacle);const id=carriedEntry(p).id,set=game.settings.set,remove=scene.deleteEmbeddedDocuments;
    if(earlier){let saves=0;game.settings.set=async(...args)=>{if(args[1]==="carriedObstacles"&&++saves>1)cut();return set(...args);};scene.deleteEmbeddedDocuments=async()=>{};
      try{await assert.rejects(puttingDown(p),/must remove one copy/);}finally{game.settings.set=set;scene.deleteEmbeddedDocuments=remove;}}
    const before=structuredClone(carriedStore()[id]);
    afterStore(set,async(...args)=>{if(args[1]==="carriedObstacles"&&!args[2][id]){game.settings.set=set;scene.regions.push(obstacle);}});
    try{await assert.rejects(puttingDown(p),/original obstacle Region is back on its scene/);}finally{game.settings.set=set;}
    const after=carriedStore()[id];
    if(earlier){assert.deepEqual(after,before);regionCount(2,"the earlier copy and the source stay for the GM");}
    else{assert.deepEqual(after,before);assert.deepEqual([...scene.regions],[obstacle],"this put-down's copy is removed");}
    resetGameplay();
  }
});

test("a takeover keeps the pending action of a carrier who returns while its Region is removed",async()=>{
  const {p,obstacle,copy}=await orphanedReservation(),key=`operation:${p.uuid}`;
  const pending=pickUpOp(p,obstacle);
  await saveStore({...carriedStore(),[key]:pending});
  const remove=scene.deleteEmbeddedDocuments;scene.deleteEmbeddedDocuments=async(...args)=>{const result=await remove.apply(scene,args);documents.set(p.uuid,p);return result;};
  try{assert.match(await pickingUp(copy,obstacle),/picked up Crate.*exists again, so that character's pending action was kept; the GM must check which character carries Crate\./);}finally{scene.deleteEmbeddedDocuments=remove;}
  assert.deepEqual(carriedStore()[key],pending);
});

test("recovering an orphan clears a recreated carrier's copied pending action, and puts it back on rollback",async()=>{
  // Reconciliation.
  for(const fail of [false,true]){
    const {copy,id,placed,remove}=await orphanedPlacement();
    const pending=await pendingPutDown(id,copy);
    const update=copy.update.bind(copy);if(fail)afterUpdate(copy,update,async changes=>{await remove.call(scene,"Region",[placed.id]);});
    try{
      if(fail){await assert.rejects(reconciling(copy,id),/the character's record was put back too/);assert.deepEqual(copy.system.personalOperation,pending);assert.deepEqual(carriedStore()[`operation:${pending.owner}`],pending);}
      else{assert.match(await reconciling(copy,id),/finished/);assert.deepEqual(copy.system.personalOperation,{});}
    }finally{copy.update=update;}
    resetGameplay();
  }
  // Adoption: the cleared action comes back only once the stored copy and its
  // operation read back as before; never while the copy was reassigned or lost.
  for(const fail of [null,"reassigned","lost"]){
    const {p,obstacle}=await removedCrate();
    const pending=goneOp(),orphan=goneCopy("x.b","x.b",obstacle.id);
    await saveStore({"x.b":orphan,"operation:Actor.gone":pending});p.system.personalOperation={...pending};
    const update=p.update.bind(p);
    if(fail)afterUpdate(p,update,async changes=>{const store=carriedStore();if(fail==="lost")delete store["x.b"];else store["x.b"]={...orphan,carrier:"Actor.elsewhere"};await saveStore(store);});
    try{
      if(fail){await adoptRefused(p,"x.b",/adoption stopped.*the character's pending action wasn't restored because the stored copy wasn't put back/);assert.deepEqual(p.system.personalOperation,{},fail);}
      else{assert.match(await adopting(p,"x.b"),/now carries x\.b/);assert.deepEqual(p.system.personalOperation,{});}
    }finally{p.update=update;}
    resetGameplay();
  }
});

test("same-named obstacles carry their scene, grid square and short record id for the sheet",async()=>{
  const {locatedChoices,locatedCorrections}=await import("../module/services/obstacle-carrying.mjs");
  const {labelled}=await import("../module/sheets/obstacle-availability.mjs");
  scene.name="Yard";canvas.scene=scene;
  const first=crate(),second=region("Crate",{kind:"obstacle"},rect(230,310,50,50)),drum=region("Drum",{kind:"obstacle"});
  const choices=labelled(locatedChoices([first,second,drum].map(({id,name})=>({id,name})),scene));
  assert.deepEqual(choices.map(choice=>choice.label),["Crate (Yard, square 1, 1)","Crate (Yard, square 2, 3)","Drum"]);
  await game.settings.set("ballistic-asphalt","carriedObstacles",{
    "scene.r1.abcdef12":{id:"scene.r1.abcdef12",name:"Crate",carrier:"Actor.gone",region:first.toObject(true),from:{scene:"scene",region:"r1",scale:100}},
    "scene.r1.123456zz":{id:"scene.r1.123456zz",name:"Crate",carrier:"Actor.gone",region:first.toObject(true),from:{scene:"lost",region:"r1"}}});
  const fixes=labelled(locatedCorrections([{entryId:"scene.r1.abcdef12",name:"Crate",mode:"cancel"},{entryId:"scene.r1.123456zz",name:"Crate",mode:"adopt"}]));
  // A copy whose scene is gone keeps only its record id.
  assert.deepEqual(fixes.map(fix=>fix.label),["Crate (Yard, inch 1, 1, record abcdef)","Crate (record 123456)"]);
  // The stored copy is placed by its recorded pick-up scale, not the grid as resized since.
  scene.grid.size=50;
  assert.deepEqual(labelled(locatedCorrections([{entryId:"scene.r1.abcdef12",name:"Crate",mode:"cancel"},{entryId:"scene.r1.123456zz",name:"Crate",mode:"adopt"}])).map(fix=>fix.label),["Crate (Yard, inch 1, 1, record abcdef)","Crate (record 123456)"]);
});

test("an edit to a Region that isn't an obstacle and isn't stored refreshes no sheet",()=>{
  const {p}=walker();
  const {fire}=sheetRefresh(p);
  const road=region("Road",{kind:"debris"});road.parent=scene;
  assert.deepEqual(fire("updateRegion",road,{name:"Lane"},{}),[]);
  assert.deepEqual(fire("createRegion",road,{}),[]);
  // Changing this system's flags may turn it into, or out of, an obstacle.
  assert.deepEqual(fire("updateRegion",road,{flags:{"ballistic-asphalt":{terrain:{kind:"debris"}}}},{}),["Carrier"]);
  const obstacle=crate();obstacle.parent=scene;
  assert.deepEqual(fire("updateRegion",obstacle,{name:"Box"},{}),["Carrier"]);
  assert.deepEqual(fire("deleteRegion",obstacle,{}),["Carrier"]);
});

test("same-named obstacles in one grid square add their Region id",async()=>{
  const {locatedChoices}=await import("../module/services/obstacle-carrying.mjs");
  const {labelled}=await import("../module/sheets/obstacle-availability.mjs");
  scene.name="Yard";
  const first=region("Crate",{kind:"obstacle"},rect(100,100,40,40)),second=region("Crate",{kind:"obstacle"},rect(150,100,40,40));
  assert.deepEqual(labelled(locatedChoices([first,second].map(({id,name})=>({id,name})),scene)).map(choice=>choice.label),[`Crate (Yard, square 1, 1, id ${first.id})`,`Crate (Yard, square 1, 1, id ${second.id})`]);
  // A player sees the scene's navigation name, never a name the GM hides behind it.
  scene.navName="Somewhere";const user=game.user;game.user=owner;
  try{assert.match(labelled(locatedChoices([first,second].map(({id,name})=>({id,name})),scene))[0].label,/^Crate \(Somewhere, square/);}finally{game.user=user;delete scene.navName;}
});

test("deleting a stored copy's scene refreshes its surviving carrier on every client, and so do namespace and counter changes",async()=>{
  const {p}=walker(),q=driver("Bystander");game.actors.push(q);
  await game.settings.set("ballistic-asphalt","carriedObstacles",{x:{id:"x",name:"Crate",carrier:p.uuid,from:{scene:"old",region:"r1"}}});
  const {fire}=sheetRefresh(p,q),user=game.user;
  game.user={...user,isGM:false};
  try{
    assert.deepEqual(fire("deleteScene",{id:"old"}),["Carrier"]);
    assert.deepEqual(fire("deleteScene",{id:"other"}),[]);
  }finally{game.user=user;}
  // Removing this system's whole flag namespace may remove an obstacle.
  const road=region("Road",{kind:"debris"});road.parent=scene;
  assert.deepEqual(fire("updateRegion",road,{flags:{"-=ballistic-asphalt":null}},{}),["Carrier"]);
  assert.deepEqual(fire("updateRegion",road,{flags:{other:{}}},{}),[]);
  // A counter moving refreshes its character; one given another actor or unlinked refreshes everyone.
  const counter=scene.tokens.find(token=>token.actor===p);
  assert.deepEqual(fire("updateToken",counter,{x:200}),["Carrier"]);
  assert.deepEqual(fire("updateToken",counter,{actorLink:false}),["Bystander","Carrier"]);
  assert.deepEqual(fire("updateToken",counter,{actorId:q.id}),["Bystander","Carrier"]);
});

test("a carrier restored after deletion refreshes the GM's sheets, and a resume needs the source Region's own scene",async()=>{
  const {p}=walker(),q=driver("Bystander");game.actors.push(q);
  await game.settings.set("ballistic-asphalt","carriedObstacles",{x:{id:"x",name:"Crate",carrier:"Actor.d99",from:{scene:"old",region:"r1"}}});
  const {fire}=sheetRefresh(p,q);
  assert.deepEqual(fire("createActor",{uuid:"Actor.d99"}),["Bystander","Carrier"]);
  assert.deepEqual(fire("createActor",{uuid:"Actor.other"}),[]);
  assert.deepEqual(fire("createToken",{actor:{uuid:"Actor.d99"}}),["Bystander","Carrier"]);
  const user=game.user;game.user={...user,isGM:false};
  try{assert.deepEqual(fire("createActor",{uuid:"Actor.d99"}),[]);}finally{game.user=user;}
  // A Region with the source's id on another scene doesn't resume the pick-up;
  // the sheet gives the command's refusal, naming where to finish it.
  const view=sceneId=>obstacleCarryContext({sheetId:"s",person:p,state:{active:false},choices:[{id:"r1",name:"Crate"}],entry:{id:"x",name:"Crate"},resume:{id:"r1",name:"Crate",scene:"old"},sceneId}).obstacleCarry.pickUpUnavailable;
  assert.equal(view("copy"),RESUME_ON_OTHER_SCENE);
  assert.equal(view("old"),"");
});

test("a Region behavior change refreshes only for an obstacle or a stored copy's Region, and an unrelated deletion leaves an earlier orphan's sheets alone",async()=>{
  const {p}=walker(),q=driver("Bystander");game.actors.push(q);
  const {fire}=sheetRefresh(p,q);
  const road=region("Road",{kind:"debris"}),box=region("Box",{kind:"obstacle"});road.parent=scene;box.parent=scene;
  for(const hook of ["createRegionBehavior","updateRegionBehavior","deleteRegionBehavior"]){
    assert.deepEqual(fire(hook,{parent:box}),["Carrier"],hook);
    assert.deepEqual(fire(hook,{parent:road}),[],`${hook}: other terrain refreshes nothing`);
  }
  assert.deepEqual(fire("createRegionBehavior",{parent:null}),[]);
  // Terrain a stored copy was picked up from still refreshes its carrier's sheet.
  await game.settings.set("ballistic-asphalt","carriedObstacles",{r:{id:"r",name:"Crate",carrier:q.uuid,from:{scene:scene.id,region:road.id}}});
  assert.deepEqual(fire("updateRegionBehavior",{parent:road}),["Bystander","Carrier"]);
  await game.settings.set("ballistic-asphalt","carriedObstacles",{});
  // An orphan already exists; deleting someone else neither carrier nor counter of it refreshes nothing.
  await game.settings.set("ballistic-asphalt","carriedObstacles",{x:{id:"x",name:"Crate",carrier:"Actor.d99"}});
  const other=driver("Other");documents.delete(other.uuid);
  assert.deepEqual(fire("deleteActor",other),[]);
  assert.deepEqual(fire("deleteToken",{uuid:"Scene.scene.Token.t5",actor:{uuid:"Actor.unrelated"}}),[]);
  assert.deepEqual(fire("deleteScene",{id:"elsewhere"}),[]);
  assert.deepEqual(fire("deleteActor",{uuid:"Actor.d99"}),["Bystander","Carrier"]);
});

test("deleting a scene refreshes a character whose record names a copy placed there, and an unrelated Region edit scans no character",async()=>{
  const {p}=walker(),q=driver("Bystander");game.actors.push(q);
  const {fire}=sheetRefresh(p,q);
  // No stored copy is left; the record names the copy its placed Region recovers.
  await game.settings.set("ballistic-asphalt","carriedObstacles",{});q.system.carriedObstacle={id:"z",name:"Crate"};
  const placed={toObject:()=>({flags:{"ballistic-asphalt":{placedFrom:"z",terrain:{kind:"obstacle"}}}})};
  assert.deepEqual(fire("deleteScene",{id:"gone",regions:[placed]}),["Bystander"]);
  assert.deepEqual(fire("deleteScene",{id:"gone",regions:[]}),[]);
  // Other terrain edited outside this system's flags reads no character.
  const road=region("Road",{kind:"debris"});road.parent=scene;let scans=0;
  const iterate=game.actors[Symbol.iterator];game.actors[Symbol.iterator]=function(){scans++;return iterate.call(this);};
  try{assert.deepEqual(fire("updateRegion",road,{name:"Lane"}),[]);}finally{delete game.actors[Symbol.iterator];}
  assert.equal(scans,0);
  // A deletion that concerns no stored record reads no character either.
  scans=0;game.actors[Symbol.iterator]=function(){scans++;return iterate.call(this);};
  try{assert.deepEqual(fire("deleteToken",{uuid:"Scene.scene.Token.t9",actor:{uuid:"Actor.unrelated"}}),[]);}finally{delete game.actors[Symbol.iterator];}
  assert.equal(scans,0);
});

test("a failed adoption says it was undone only when every field its rollback restores reads back as before",async()=>{
  // Each row spoils one restore: [the store key or record field, how, the outcome it must report].
  const rows=[
    ["none",null,/; the adoption was undone\.$/],
    // Its source Region is back, so the copy is not lost: never "recreate".
    ["stored copy","x.b",/; the stored copy is gone[^;]*, but its source Region is back, so the GM must check it; the character's pending action wasn't restored because the stored copy wasn't put back, so the GM must check them\.$/],
    ["former pending action","operation:Actor.gone",/; the former carrier's pending action could not be put back[^;]*; the character's pending action wasn't restored because the former carrier's pending action wasn't put back, so the GM must check them\.$/],
    ["record dropped","system.carriedObstacle",/; the character's record still names the obstacle \(.+\)/],
    ["record replaced","other id",/; the character's record changed during the adoption and was not put back \(.+\)/],
    ["mirror dropped","system.personalOperation",/; the character's pending action could not be put back \(.+\)/],
    // Its attempt kept, its owner lost: not restored.
    ["mirror stripped","owner",/; the character's pending action could not be put back \(.+\)/]];
  for(const [name,field,outcome] of rows){
    const {p,obstacle}=await removedCrate(),pending=goneOp(),orphan=goneCopy("x.b","x.b",obstacle.id);
    await saveStore({"x.b":orphan,"operation:Actor.gone":pending});p.system.personalOperation={...pending};
    // The source Region returns during the adoption's record write, failing it late.
    const update=p.update.bind(p),set=game.settings.set;let calls=0,writes=0;
    p.update=async changes=>{if(++calls===1){const result=await update(changes);scene.regions.push(obstacle);return result;}
      if(field==="other id")changes["system.carriedObstacle"]={id:"other",name:"Other"};else if(field==="owner")delete changes["system.personalOperation"]?.value?.owner;else if(field?.startsWith("system."))delete changes[field];return update(changes);};
    game.settings.set=async(scope,key,value)=>{if(key==="carriedObstacles"&&++writes===2&&field?.includes(".")&&!field.startsWith("system."))delete value[field];return set(scope,key,value);};
    try{const error=await command("adoptCarriedObstacle",p,{entryId:"x.b"}).then(()=>null,error=>error);
      assert.ok(error,name);assert.match(String(error),/^Error: The adoption stopped: its source Region is back; /,name);assert.match(String(error),outcome,name);
      if(field)assert.doesNotMatch(String(error),/undone/,name);}
    finally{p.update=update;game.settings.set=set;}
    resetGameplay();
  }
});

test("a failed adoption never erases a record another GM saved during its store rollback",async()=>{
  const {p,obstacle}=await removedCrate(),orphan=goneCopy("x.b","x.b",obstacle.id),theirs={id:"x.b",name:"Crate (GM)"};
  await saveStore({"x.b":orphan});
  // The record write is refused unsaved (later writes pass); while the store
  // is rolled back, another GM saves a record naming the copy.
  const update=p.update.bind(p),set=game.settings.set;let writes=0,first=true;
  p.update=async changes=>{if(first){first=false;throw new Error("refused");}return update(changes);};
  afterStore(set,async(scope,key,value)=>{if(key==="carriedObstacles"&&++writes===2){game.settings.set=set;p.system.carriedObstacle={...theirs};}});
  // Neither the adoption nor settling overwrites it; both say so.
  try{await adoptRefused(p,"x.b",/^Error: The carried obstacle was not saved \(the GM has the reason\); the character's record changed during the adoption and was not put back, so the GM must check it\. The GM's record of x\.b names another character; this character's record names it but wasn't written by this adoption, so it was kept; the GM must check it\.$/);}finally{p.update=update;game.settings.set=set;}
  assert.deepEqual(p.system.carriedObstacle,theirs);
});

test("an adoption whose stored copy a GM edits for this character reports the restored former action and never a skipped restore",async()=>{
  const {p,obstacle}=await removedCrate(),pending=goneOp(),orphan=goneCopy("x.b","x.b",obstacle.id);
  await saveStore({"x.b":orphan,"operation:Actor.gone":pending});p.system.personalOperation={...pending};
  // Right after the adoption's record write, a GM renames the stored copy (still
  // this character's) and clears the character's pending action.
  const update=p.update.bind(p);let calls=0;
  p.update=async changes=>{const result=await update(changes);if(++calls===1){await saveStore({...carriedStore(),"x.b":{...carriedStore()["x.b"],name:"Crate (GM)"}});p.system.personalOperation={};}return result;};
  // Judged against the adopted state: the former action back in the store is
  // reported; nothing on the character was to be restored.
  try{await adoptRefused(p,"x.b",/^Error: The adoption stopped: the GM's record of this obstacle changed during the adoption; the stored copy was left as it is, because [^;]*; the former carrier's pending action was put back without the stored copy, so the GM must check it\.$/);}finally{p.update=update;}
  assert.equal(carriedStore()["x.b"]?.carrier,p.uuid);assert.deepEqual(carriedStore()["operation:Actor.gone"],pending);assert.deepEqual(p.system.personalOperation,{});
});

test("a failed adoption never overwrites a GM's rename of the same record saved before its write returns",async()=>{
  const {p,obstacle}=await removedCrate(),orphan=goneCopy("x.b","x.b",obstacle.id);
  await saveStore({"x.b":orphan});
  // A GM renames the record (same id) before the adoption's write returns; the source Region returns too.
  const update=p.update.bind(p);let calls=0;
  p.update=async changes=>{const result=await update(changes);if(++calls===1){p.system.carriedObstacle={id:"x.b",name:"Crate (GM)"};scene.regions.push(obstacle);}return result;};
  try{await adoptRefused(p,"x.b",/^Error: (?!.*undone).*the character's record changed during the adoption and was not put back/);}finally{p.update=update;}
});

test("a standing adoption is never declared while another copy was picked up meanwhile",async()=>{
  const {p,obstacle}=await removedCrate(),orphan=goneCopy("x.b","x.b",obstacle.id),twin={...goneCopy("x.t","Crate",obstacle.id),carrier:"Actor.other"};
  await saveStore({"x.b":orphan});
  // Another character picks the obstacle up again from its source during the
  // record write, which fails unsaved; the store rollback fails too.
  const update=p.update.bind(p),set=game.settings.set;let calls=0,writes=0;
  p.update=async changes=>{if(++calls===1){await saveStore({...carriedStore(),"x.t":twin});throw new Error("refused");}return update(changes);};
  game.settings.set=async(...args)=>{if(args[1]==="carriedObstacles"&&++writes===3)throw new Error("disconnected");return set(...args);};
  try{await adoptRefused(p,"x.b",/^Error: The carried obstacle was not saved \(the GM has the reason\); the stored copy could not be put back \(The GM's records were not put back \(the GM has the reason\)\); another copy of it was picked up meanwhile \(x\.t\), so the GM must check it\. The character holds x\.b \(x\.b\) but its record doesn't name it; repair the record with adoptCarriedObstacle for x\.b\.$/);}finally{p.update=update;game.settings.set=set;}
  assert.equal(carriedStore()["x.b"].carrier,p.uuid);
});

test("an adoption whose first store write fails reports each field its partial rollback left",async()=>{
  const {p,obstacle}=await removedCrate(),pending=goneOp(),orphan=goneCopy("x.b","x.b",obstacle.id);
  await saveStore({"x.b":orphan,"operation:Actor.gone":pending});p.system.personalOperation={...pending};
  // The store write saves only its end of the former carrier's pending
  // action, not the adopted copy; its rollback then loses that action again.
  const set=game.settings.set;let writes=0;
  game.settings.set=async(scope,key,value)=>{if(key!=="carriedObstacles")return set(scope,key,value);++writes;if(writes===1)value["x.b"]=orphan;if(writes===2)delete value["operation:Actor.gone"];return set(scope,key,value);};
  try{await adoptRefused(p,"x.b",/^Error: The GM's carried-obstacle record was not saved; the former carrier's pending action could not be put back \(The GM's records were not put back\), so the GM must check it\.$/);}finally{game.settings.set=set;}
  assert.deepEqual(carriedStore()["x.b"],orphan);assert.equal(carriedStore()["operation:Actor.gone"],undefined);
  // Nothing on the character was written, so nothing there is reported.
  assert.deepEqual(p.system.personalOperation,pending);carryingIs(p,false);
});

test("an adoption reports a stored copy given back to the recipient during its character rollback",async()=>{
  const {p,obstacle}=await removedCrate(),pending=goneOp(),orphan=goneCopy("x.b","x.b",obstacle.id);
  await saveStore({"x.b":orphan,"operation:Actor.gone":pending});p.system.personalOperation={...pending};
  // The source Region returns during the record write; during the character
  // rollback, another GM gives the stored copy to this character.
  const update=p.update.bind(p);let calls=0;
  p.update=async changes=>{const result=await update(changes);if(++calls===1)scene.regions.push(obstacle);else if(calls===2)await saveStore({...carriedStore(),"x.b":{...carriedStore()["x.b"],carrier:p.uuid}});return result;};
  // Judged from the final state: the copy names this character again, while
  // its source Region and the former carrier's pending action are back.
  try{await adoptRefused(p,"x.b",/^Error: The adoption stopped: its source Region is back; the GM's record of this obstacle names this character again; this character still holds x\.b in the GM's records, but its source Region is back; the former carrier's pending action was put back without the stored copy; the character's pending action still shows and is cleared at the next phase, so the GM must check them\./);}finally{p.update=update;}
  assert.equal(carriedStore()["x.b"].carrier,p.uuid);assert.deepEqual(carriedStore()["operation:Actor.gone"],pending);
});

test("a record repair never claims a record another GM renamed while it reassigned the copy",async()=>{
  const {p,obstacle}=await removedCrate(),held={...goneCopy("x.b","x.b",obstacle.id),carrier:p.uuid},theirs={id:"x.b",name:"Crate (GM)"};
  await saveStore({"x.b":held});
  // During the repair's record write, another GM renames the record and gives the copy to someone else.
  const update=p.update.bind(p);let calls=0;
  p.update=async changes=>{const result=await update(changes);if(++calls===1){p.system.carriedObstacle={...theirs};await saveStore({"x.b":{...held,carrier:"Actor.other"}});}return result;};
  try{await adoptRefused(p,"x.b",/^Error: The record repair stopped: the GM's record of this obstacle changed\. The GM's record of x\.b was given to another character meanwhile; this character's record names it but wasn't written by this adoption, so it was kept; the GM must check it\.$/);}finally{p.update=update;}
  assert.deepEqual(p.system.carriedObstacle,theirs);
});

test("a failed adoption reports a copy picked up during its store rollback, never advising a retry",async()=>{
  const {p,obstacle}=await removedCrate(),orphan=goneCopy("x.b","x.b",obstacle.id),twin={...goneCopy("x.t","Crate",obstacle.id),carrier:"Actor.other"};
  await saveStore({"x.b":orphan});p.system.carriedObstacle={id:"x.b",name:"Old"};
  // The record write is refused; while the store is rolled back, another character picks the obstacle up again.
  const update=p.update.bind(p),set=game.settings.set;let writes=0;
  p.update=async()=>{throw new Error("refused");};
  afterStore(set,async(scope,key,value)=>{if(key==="carriedObstacles"&&++writes===2){game.settings.set=set;await set(scope,key,{...carriedStore(),"x.t":twin});}});
  try{await adoptRefused(p,"x.b",/^Error: The carried obstacle was not saved \(the GM has the reason\); another copy of it was picked up meanwhile \(x\.t\), so the GM must check it\.$/);}finally{p.update=update;game.settings.set=set;}
  assert.deepEqual(carriedStore()["x.b"],orphan);
});

test("a standing adoption is never declared for a recipient who left foot or whose former carrier is back",async()=>{
  for(const change of ["boards","sprints","carrier back"]){
    const {p,obstacle}=await removedCrate(),orphan=goneCopy("x.b","x.b",obstacle.id);
    await saveStore({"x.b":orphan});
    const update=p.update.bind(p),set=game.settings.set;let calls=0,writes=0;
    p.update=async changes=>{const result=await update(changes);if(++calls===1){if(change==="boards")p.system.onFoot=false;else if(change==="sprints")p.system.pedestrian.pace="sprint";else documents.set("Actor.gone",{uuid:"Actor.gone"});}return result;};
    game.settings.set=async(...args)=>{if(args[1]==="carriedObstacles"&&++writes===2)throw new Error("disconnected");return set(...args);};
    const why={boards:"the character is not on foot",sprints:"the character is sprinting or crawling","carrier back":"its former carrier exists again"}[change];
    try{await adoptRefused(p,"x.b",new RegExp(`; the stored copy could not be put back \\(The GM's records were not put back \\(the GM has the reason\\)\\); this character still holds x\\.b in the GM's records, but ${why}, so the GM must check it\\.$`),change);}finally{p.update=update;game.settings.set=set;documents.delete("Actor.gone");}
    resetGameplay();
  }
});

test("a standing adoption is never declared while its source Region is back",async()=>{
  const {p,obstacle}=await removedCrate(),orphan=goneCopy("x.b","x.b",obstacle.id);
  await saveStore({"x.b":orphan});
  // The source Region returns during the record write, and the store rollback fails.
  const update=p.update.bind(p),set=game.settings.set;let calls=0,writes=0;
  p.update=async changes=>{const result=await update(changes);if(++calls===1)scene.regions.push(obstacle);return result;};
  game.settings.set=async(...args)=>{if(args[1]==="carriedObstacles"&&++writes===2)throw new Error("disconnected");return set(...args);};
  try{await adoptRefused(p,"x.b",/^Error: The adoption stopped: its source Region is back; the stored copy could not be put back \(The GM's records were not put back \(the GM has the reason\)\); this character still holds x\.b in the GM's records, but its source Region is back, so the GM must check it\.$/);}finally{p.update=update;game.settings.set=set;}
});

test("a failed adoption never overwrites a record another GM saved for a different obstacle during its write",async()=>{
  const {p,obstacle}=await removedCrate(),orphan=goneCopy("x.b","x.b",obstacle.id),theirs={id:"x.c",name:"Barrel"};
  await saveStore({"x.b":orphan});
  // Right after the adoption's record write, another GM gives the character
  // another obstacle, record and stored copy; the adoption then stops.
  const update=p.update.bind(p);let calls=0;
  p.update=async changes=>{const result=await update(changes);if(++calls===1){await saveStore({...carriedStore(),"x.c":{...goneCopy("x.c","Barrel",obstacle.id),carrier:p.uuid}});p.system.carriedObstacle={...theirs};}return result;};
  try{await adoptRefused(p,"x.b",/^Error: (?!.*undone).*the character's record changed during the adoption and was not put back/);}finally{p.update=update;}
  assert.deepEqual(p.system.carriedObstacle,theirs);
});

test("a failed adoption of a copy the record already named verifies that record too",async()=>{
  const {p,obstacle}=await removedCrate(),orphan=goneCopy("x.b","x.b",obstacle.id),named={id:"x.b",name:"Old crate"};
  await saveStore({"x.b":orphan});p.system.carriedObstacle={...named};
  // The adoption renames the record; the source Region returns during that
  // write, failing it late, and the record's restore is refused.
  const update=p.update.bind(p);let calls=0;
  p.update=async changes=>{if(++calls===1){const result=await update(changes);scene.regions.push(obstacle);return result;}throw new Error("refused");};
  try{await adoptRefused(p,"x.b",/^Error: The adoption stopped: its source Region is back; (?!.*undone).*the character's record still names the obstacle \(The character's previous record was not saved \(the GM has the reason\)\)/);}finally{p.update=update;}
  assert.equal(p.system.carriedObstacle?.name,"x.b");
});

test("a failed adoption reports a record a hook stripped of its id, never calling itself undone",async()=>{
  const {p,obstacle}=await removedCrate(),orphan=goneCopy("x.b","x.b",obstacle.id);
  await saveStore({"x.b":orphan});
  // A hook strips the id from the record the adoption writes; the source Region returns, failing it late.
  const update=p.update.bind(p);let calls=0;
  p.update=async changes=>{if(++calls===1){changes["system.carriedObstacle"]={name:"x.b"};const result=await update(changes);scene.regions.push(obstacle);return result;}return update(changes);};
  try{await adoptRefused(p,"x.b",/^Error: The carried obstacle was not saved; the character's record changed during the adoption and was not put back, so the GM must check it\.$/);}finally{p.update=update;}
  assert.deepEqual(p.system.carriedObstacle,{name:"x.b"});
});

test("a failed adoption reports a pending action its rollback could not put back, never calling itself undone",async()=>{
  const {p,obstacle}=await removedCrate();
  const pending=goneOp(),orphan=goneCopy("x.b","x.b",obstacle.id);
  await saveStore({"x.b":orphan,"operation:Actor.gone":pending});p.system.personalOperation={...pending};
  // The source Region returns during the adoption's record write, and a hook
  // drops the pending action from the rollback's restore.
  const update=p.update.bind(p);let calls=0;
  p.update=async changes=>{if(++calls===1){const result=await update(changes);scene.regions.push(obstacle);return result;}delete changes["system.personalOperation"];return update(changes);};
  try{await adoptRefused(p,"x.b",/^Error: The adoption stopped: its source Region is back; the character's pending action could not be put back \(.+\), so the GM must check it\.$/);}finally{p.update=update;}
  assert.deepEqual(carriedStore()["x.b"],orphan);assert.deepEqual(carriedStore()["operation:Actor.gone"],pending);
  carryingIs(p,false);assert.deepEqual(p.system.personalOperation,{});
  // With every restore read back, the adoption says it was undone.
  resetGameplay();
  const again=await removedCrate();
  await saveStore({"x.b":goneCopy("x.b","x.b",again.obstacle.id),"operation:Actor.gone":pending});again.p.system.personalOperation={...pending};
  afterUpdate(again.p,again.p.update.bind(again.p),async()=>{if(!scene.regions.includes(again.obstacle))scene.regions.push(again.obstacle);});
  await adoptRefused(again.p,"x.b",/^Error: The adoption stopped: its source Region is back; the adoption was undone\.$/);
  assert.deepEqual(again.p.system.personalOperation,pending);
});

test("a takeover of a departed carrier's reservation ends that carrier's pending operation once the Region is removed",async()=>{
  const {p,obstacle,copy}=await orphanedReservation(),key=`operation:${p.uuid}`;
  const pending=pickUpOp(p,obstacle);
  await saveStore({...carriedStore(),[key]:pending});
  assert.equal(await pickingUp(copy,obstacle),"Carrier copy: picked up Crate. While carrying it, the character moves one square per turn and can't use weapons.");
  const store=carriedStore(),[id]=Object.keys(store);
  assert.deepEqual(Object.keys(store),[id],"only the taken-over copy is left");
  assert.equal(store[id].carrier,copy.uuid);assert.equal(copy.system.carriedObstacle.id,id);regionCount(0);
  noCorrections(copy);
  // A hook that drops the copy from the write clearing that operation: it is saved again as it was.
  resetGameplay();{
    const {p,obstacle,copy}=await orphanedReservation(),key=`operation:${p.uuid}`,set=game.settings.set;await saveStore({...carriedStore(),[key]:pickUpOp(p,obstacle)});
    game.settings.set=async(scope,name,value)=>{if(name==="carriedObstacles"&&carriedStore()[key]&&!value[key]){game.settings.set=set;for(const id of Object.keys(value))delete value[id];}return set(scope,name,value);};
    try{assert.match(await pickingUp(copy,obstacle),/Crate was removed while the former carrier's pending action was cleared, so it was saved again from this pick-up; the GM must check which character carries it\.$/);}finally{game.settings.set=set;}
    const [saved]=Object.values(carriedStore());assert.equal(saved.carrier,copy.uuid);assert.equal(saved.region.name,"Crate");assert.equal(copy.system.carriedObstacle.id,saved.id);
  }
  // The same hook also giving the character another obstacle: saved again, then
  // stored without a carrier, and the pick-up reports that instead of succeeding.
  // One reassigning the copy instead: the character's record is cleared.
  for(const change of ["another given","reassigned"]){
    resetGameplay();
    const {p,obstacle,copy}=await orphanedReservation(),key=`operation:${p.uuid}`,set=game.settings.set;await saveStore({...carriedStore(),[key]:pickUpOp(p,obstacle)});
    game.settings.set=async(scope,name,value)=>{if(name==="carriedObstacles"&&carriedStore()[key]&&!value[key]){game.settings.set=set;const [id]=Object.keys(value).filter(id=>id!==key);if(change==="reassigned")value[id]={...value[id],carrier:"Actor.elsewhere"};else{delete value[id];value.barrel={...goneCopy("barrel","Barrel",obstacle.id+"b"),carrier:copy.uuid};}}return set(scope,name,value);};
    let message;try{message=await outcome(pickingUp(copy,obstacle));}finally{game.settings.set=set;}
    const store=carriedStore(),id=Object.keys(store).find(id=>id!=="barrel");
    if(change==="reassigned"){
      assert.match(message,/^Error: The pick-up did not finish as intended: its stored copy names another character, .* The GM's record of Crate was given to another character meanwhile; this character no longer carries it, so its record was cleared\.$/);
      assert.equal(store[id].carrier,"Actor.elsewhere");assert.deepEqual(copy.system.carriedObstacle,{});
    }else{
      assert.match(message,/^Error: .* The GM's record of Crate was removed while the former carrier's pending action was cleared, so it was saved again from this pick-up; the GM must check which character carries it\. This character now holds another obstacle, so Crate was stored without a carrier; the GM can give it to a character with adoptCarriedObstacle\. The character's record still names it; repair the record with adoptCarriedObstacle for barrel\.$/);
      assert.equal(store[id].carrier,"");assert.equal(store[id].region.name,"Crate");assert.equal(store.barrel.carrier,copy.uuid);
    }
  }
});

test("a failed adoption puts back its stored copy, so the recipient keeps only an obstacle given meanwhile",async()=>{
  const {p,obstacle}=await removedCrate(),orphan=goneCopy("x.b","x.b",obstacle.id),other={...goneCopy("other","Barrel",obstacle.id+"b"),carrier:p.uuid};
  await saveStore({"x.b":orphan});
  const update=p.update.bind(p);afterUpdate(p,update,async()=>{await saveStore({...carriedStore(),other});});
  try{await adoptRefused(p,"x.b",/^Error: The adoption stopped: another obstacle was given to this character meanwhile; the adoption was undone\. The character holds Barrel \(other\) but its record doesn't name it; repair the record with adoptCarriedObstacle for other\.$/);}finally{p.update=update;}
  assert.deepEqual(carriedStore(),{"x.b":orphan,other});assert.deepEqual(p.system.carriedObstacle,{});
});

test("a correction's put-back of a pending action is confirmed whole, not by its attempt alone",async()=>{
  const {copy,id,placed,remove}=await orphanedPlacement();
  const pending=await pendingPutDown(id,copy),update=copy.update.bind(copy);let calls=0;
  // The placed Region goes during the clearing write; the put-back keeps the attempt but loses its owner.
  copy.update=async changes=>{if(++calls===1){const result=await update(changes);await remove.call(scene,"Region",[placed.id]);return result;}
    const operation=changes["system.personalOperation"]?.value;if(operation)delete operation.owner;return update(changes);};
  try{await assert.rejects(reconciling(copy,id),/; the character's record was not put back \(.+\), so the GM must check it\.$/);}finally{copy.update=update;}
  assert.equal(copy.system.personalOperation.attempt,pending.attempt);assert.equal(copy.system.personalOperation.owner,undefined);
});

test("reconcile and adopt keep a pending action saved while their store write runs",async()=>{
  const newer={kind:"obstacleCarry",action:"pickUp",owner:"Actor.someone",attempt:"newer",committed:true,encounter:"y",at:9};
  // Reconciliation.
  {
    const {copy,id}=await orphanedPlacement();
    const pending=await pendingPutDown(id,copy);
    const set=game.settings.set;afterStore(set,async(...args)=>{game.settings.set=set;copy.system.personalOperation={...newer};});
    try{assert.match(await reconciling(copy,id),/finished; the obstacle stays where it was placed\.$/);}finally{game.settings.set=set;}
    assert.deepEqual(copy.system.personalOperation,newer);assert.deepEqual(copy.system.carriedObstacle,{});
    resetGameplay();
  }
  // Adoption.
  {
    const {p,obstacle}=await removedCrate();
    const pending=goneOp(),orphan=goneCopy("x.b","x.b",obstacle.id);
    await saveStore({"x.b":orphan,"operation:Actor.gone":pending});p.system.personalOperation={...pending};
    const set=game.settings.set;afterStore(set,async(...args)=>{game.settings.set=set;p.system.personalOperation={...newer};});
    try{assert.match(await adopting(p,"x.b"),/now carries x\.b/);}finally{game.settings.set=set;}
    assert.deepEqual(p.system.personalOperation,newer);assert.equal(p.system.carriedObstacle.id,"x.b");
  }
});

test("a reconciliation that can't clear the character's fields names each one left and its remedy",async()=>{
  for(const [drop,message] of [[["system.personalOperation"],/; its pending action still shows and is cleared at the next phase\.$/],[["system.carriedObstacle","system.personalOperation"],/; the character's record still names it and its pending action still shows; the pending action is cleared at the next phase, then use Put down as GM to clear the record\.$/],[["system.carriedObstacle"],/; the character's record still names it; use Put down as GM to clear it\.$/]]){
    const {copy,id}=await orphanedPlacement();
    const pending=await pendingPutDown(id,copy);
    const update=copy.update.bind(copy);copy.update=async changes=>{for(const path of drop)delete changes[path];return update(changes);};
    try{assert.match(await reconciling(copy,id),message);}finally{copy.update=update;}
    assert.deepEqual(carriedStore()[id],undefined,"the stored copy stays consumed");
    resetGameplay();
  }
});

test("a GM release stops if the carrier can act again before the stored copy is consumed",async()=>{
  // Recovering, or boarding a vehicle, while the destination is saved or the Region created.
  for(const change of ["recovers","boards"])for(const when of ["placing","creation"]){
    const {p}=walker(),obstacle=crate(),label=`${change} during ${when}`;
    await command("pickUpObstacle",p,{regionId:obstacle.id});
    p.system.health.value=1;const stored=structuredClone(carriedEntry(p));
    const set=game.settings.set,create=scene.createEmbeddedDocuments,act=()=>{if(change==="recovers")p.system.health.value=3;else p.system.onFoot=false;};
    if(when==="placing")game.settings.set=async(...args)=>{const result=await set(...args);game.settings.set=set;act();return result;};
    else scene.createEmbeddedDocuments=async(...args)=>{const result=await create.apply(scene,args);act();return result;};
    try{await assert.rejects(command("putDownObstacle",p,{release:true}),change==="recovers"?/the carrier can act again, so it puts the obstacle down itself/:/the carrier is no longer on foot/,label);}finally{game.settings.set=set;scene.createEmbeddedDocuments=create;}
    assert.equal(scene.regions.length,0,label);assert.deepEqual(carriedEntry(p),stored,label);assert.equal(carryingObstacle(p.system),true,label);
    resetGameplay();
  }
  // Recovering, or leaving foot, while the consuming write runs reverses it.
  for(const change of ["recovers","boards"]){
    const {p}=walker(),obstacle=crate();
    await command("pickUpObstacle",p,{regionId:obstacle.id});
    p.system.health.value=1;const id=carriedEntry(p).id,set=game.settings.set;
    game.settings.set=async(scope,key,value)=>{const result=await set(scope,key,value);if(key==="carriedObstacles"&&!value[id]){game.settings.set=set;if(change==="recovers")p.system.health.value=3;else p.system.onFoot=false;}return result;};
    try{await assert.rejects(command("putDownObstacle",p,{release:true}),change==="recovers"?/^Error: The release stopped: the carrier can act again, so it puts the obstacle down itself/:/^Error: The release stopped: the carrier is no longer on foot/);}finally{game.settings.set=set;}
    assert.equal(scene.regions.length,0,change);assert.equal(carriedEntry(p)?.id,id,change);assert.equal(carryingObstacle(p.system),true,change);
    resetGameplay();
  }
});

test("only the GM may ask for a release; a capable owner's release request is refused, with nothing changed",async()=>{
  const {p}=walker(),obstacle=crate();
  await command("pickUpObstacle",p,{regionId:obstacle.id});
  const before=game.settings.get("ballistic-asphalt","carriedObstacles");
  for(const health of [3,1])p.system.health.value=health,await assert.rejects(execute({action:"putDownObstacle",actorUuid:p.uuid,payload:{release:true}},owner),/^Error: Only the GM sets down an obstacle for a carrier who can't act\.$/);
  assert.deepEqual(game.settings.get("ballistic-asphalt","carriedObstacles"),before);assert.equal(scene.regions.length,0);assert.equal(carryingObstacle(p.system),true);
});

test("a correction undone while the character was given another obstacle doesn't put back a record naming the orphan",async()=>{
  const {copy,id,placed,remove}=await orphanedPlacement(),was=carriedStore()[id].carrier;
  const update=copy.update.bind(copy);afterUpdate(copy,update,async()=>{await remove.call(scene,"Region",[placed.id]);await saveStore({...carriedStore(),barrel:{...goneCopy("barrel","Barrel",placed.id+"b"),carrier:copy.uuid}});});
  try{await assert.rejects(reconciling(copy,id),/the GM's records were put back\. The character holds Barrel \(barrel\) but its record doesn't name it; repair the record with adoptCarriedObstacle for barrel\.$/);}finally{copy.update=update;}
  assert.deepEqual(copy.system.carriedObstacle,{});assert.equal(carriedStore()[id].carrier,was);
});

test("a reconciliation that can't clear the record of a character now holding another obstacle advises repairing it",async()=>{
  const {copy,id}=await orphanedPlacement(),update=copy.update.bind(copy),barrel={id:"barrel",name:"Barrel",carrier:copy.uuid,region:{},from:{}};
  // The record isn't cleared, and another obstacle is given to the character meanwhile.
  copy.update=async changes=>{delete changes["system.carriedObstacle"];await saveStore({...carriedStore(),barrel});return update(changes);};
  try{assert.match(await reconciling(copy,id),/; the character's record still names it while the character holds Barrel \(barrel\); repair the record with adoptCarriedObstacle for barrel\.$/);}finally{copy.update=update;}
  assert.equal(copy.system.carriedObstacle.id,id);assert.deepEqual(carriedStore().barrel,barrel);
});

test("a takeover reports a reserved-for carrier who returns even with no pending operation",async()=>{
  const {p,obstacle,copy}=await orphanedReservation();
  const remove=scene.deleteEmbeddedDocuments;scene.deleteEmbeddedDocuments=async(...args)=>{const result=await remove.apply(scene,args);documents.set(p.uuid,p);return result;};
  try{assert.match(await pickingUp(copy,obstacle),/picked up Crate.* The character it was reserved for exists again; the GM must check which character carries Crate\.$/);}finally{scene.deleteEmbeddedDocuments=remove;}
});

test("a cancellation put back does not restore a mirror over a newer GM operation",async()=>{
  const {p}=walker(),obstacle=crate(),update=p.update.bind(p),key=`operation:${p.uuid}`;
  const operation=pickUpOp(p,obstacle);
  await saveStore({r:{id:"r",name:"Crate",carrier:p.uuid,region:{},from:{scene:scene.id,region:obstacle.id}},[key]:operation});
  p.system.carriedObstacle={id:"r",name:"Crate"};p.system.personalOperation={kind:"obstacleCarry",action:"pickUp",owner:p.uuid,scene:scene.id,region:obstacle.id,attempt:"a"};
  // While the character's fields are cleared, a newer operation is saved and the Region goes.
  p.update=async changes=>{const result=await update(changes);p.update=update;
    await saveStore({...carriedStore(),[key]:{...operation,attempt:"b"}});
    scene.regions.splice(scene.regions.indexOf(obstacle),1);return result;};
  try{await assert.rejects(cancelling(p,"r"),/cancellation stopped/);}finally{p.update=update;}
  assert.equal(carriedStore()[key].attempt,"b","the newer operation is kept");
  assert.deepEqual(p.system.personalOperation,{},"the old mirror is not restored over it");
  assert.equal(p.system.carriedObstacle.id,"r","the record goes back with the stored copy");
});

test("a pick-up chosen on another scene is refused rather than taking a same-id Region",async()=>{
  const {p}=walker(),obstacle=crate();
  await assert.rejects(command("pickUpObstacle",p,{regionId:obstacle.id,sceneId:"elsewhere"}),/This obstacle was chosen on another scene; choose it again from this character's sheet\./);
  assert.equal(scene.regions.length,1);assert.deepEqual(game.settings.get("ballistic-asphalt","carriedObstacles"),{});
  assert.match(await command("pickUpObstacle",p,{regionId:obstacle.id,sceneId:scene.id}),/picked up Crate/);
});

test("a takeover reports a stored record changed while its Region was removed",async()=>{
  for(const change of ["removed","reassigned","removed and another given","another given","another given, orphaning fails","another given, orphaning drops it","another given, orphaning drops it twice","removed and placed","removed and picked up"]){
    const {obstacle,copy}=await orphanedReservation(),set=game.settings.set,remove=scene.deleteEmbeddedDocuments,id=Object.keys(carriedStore())[0];
    scene.deleteEmbeddedDocuments=async(...args)=>{const result=await remove.apply(scene,args);scene.deleteEmbeddedDocuments=remove;const store=structuredClone(carriedStore());if(change==="reassigned")store[id].carrier="Actor.elsewhere";else if(!change.startsWith("another given"))delete store[id];if(change==="removed and placed"){const placed=region("Placed",{kind:"obstacle"});placed.source.flags["ballistic-asphalt"].placedFrom=id;scene.regions.push(placed);}if(change==="removed and picked up")store.twin={id:"twin",name:"Crate",carrier:"Actor.someone",region:{},from:{scene:scene.id,region:obstacle.id}};if(change.includes("another given"))store.barrel={id:"barrel",name:"Barrel",carrier:copy.uuid,region:{},from:{}};await set.call(game.settings,"ballistic-asphalt","carriedObstacles",store);if(change.endsWith("fails"))game.settings.set=async()=>{game.settings.set=set;cut();};
      // A hook deleting the copy from that write (once, or from its retry too).
      let drops=change.endsWith("twice")?2:change.endsWith("drops it")?1:0;if(drops)game.settings.set=async(scope,key,value)=>{if(!--drops)game.settings.set=set;delete value[id];return set(scope,key,value);};return result;};
    let message;try{message=await outcome(pickingUp(copy,obstacle));}finally{scene.deleteEmbeddedDocuments=remove;}
    if(change==="removed"){
      // The last copy is saved again from the pick-up, as this character's.
      assert.match(message,/was removed while its Region was removed, so it was saved again from this pick-up; the GM must check which character carries it\.$/);
      const saved=carriedStore()[id];assert.equal(saved?.carrier,copy.uuid);assert.equal(saved.region.name,"Crate");
    }else if(change==="another given, orphaning fails"){
      // Both stay stored for the character, and the GM is told exactly that, instead of success.
      assert.match(message,new RegExp(`^Error: .*This character holds another obstacle, storing Crate without a carrier failed \\(The GM's carried-obstacle record was not saved \\(the GM has the reason\\)\\); ${id.replace(/\./g,"\\.")} and barrel are both stored for this character, so the GM must edit the stored record to remove one carrier\\.$`));
    }else if(change.endsWith("twice")){
      // Lost to the hook twice: reported, not hidden behind the conflict.
      assert.match(message,/^Error: .*This character holds another obstacle, storing Crate without a carrier failed \(.*\), and saving Crate \([^)]+\) again failed \(.*\); the GM must recreate it if it should still exist\.$/);
    }else if(change.endsWith("another given")||change.endsWith("drops it")){
      // Kept (or saved again) without a carrier, so the character holds one stored obstacle; reported instead of success.
      assert.match(message,/^Error: .*This character now holds another obstacle, so Crate was stored without a carrier; the GM can give it to a character with adoptCarriedObstacle\. The character's record still names it; repair the record with adoptCarriedObstacle for barrel\.$/,change);assert.equal(copy.system.carriedObstacle.id,id);
      const store=carriedStore();assert.equal(store[id].carrier,"");assert.equal(store[id].region.name,"Crate");assert.equal(store.barrel.carrier,copy.uuid);
    }else if(change==="removed and picked up"){
      // Picked up from this Region under another id meanwhile: nothing is saved
      // again, and this character, no longer carrying it, has its record cleared.
      assert.match(message,/ Another character picked up Crate from its Region meanwhile; this character no longer carries it, so its record was cleared\.$/);
      assert.equal(carriedStore()[id],undefined);assert.deepEqual(copy.system.carriedObstacle,{});
    }else{
      // A reassignment is kept. A copy placed meanwhile is the obstacle now; nothing is saved again.
      // Either way this character no longer carries it, so its record is cleared.
      assert.match(message,change==="reassigned"?/ The GM's record of Crate was given to another character meanwhile; this character no longer carries it, so its record was cleared\.$/:/ Crate was placed meanwhile; this character no longer carries it, so its record was cleared\.$/);
      assert.equal(carriedStore()[id]?.carrier,change==="reassigned"?"Actor.elsewhere":undefined);assert.deepEqual(copy.system.carriedObstacle,{});
    }
    resetGameplay();
  }
});

test("an adoption rollback does not restore a copied mirror over a newer GM operation",async()=>{
  const {p,obstacle}=await removedCrate();
  const key="operation:Actor.gone",operation=goneOp();
  await saveStore({"x.b":goneCopy("x.b","x.b",obstacle.id),[key]:operation});
  p.system.personalOperation={kind:"obstacleCarry",action:"putDown",owner:"Actor.gone",entry:"x.b",attempt:"a"};
  // While the recipient is updated, a newer operation of the departed carrier is saved.
  const update=p.update.bind(p);
  p.update=async changes=>{const result=await update(changes);p.update=update;
    await saveStore({...carriedStore(),[key]:{...operation,attempt:"b"}});return result;};
  // Not restored, so never "undone": the message says the newer action kept it.
  try{await adoptRefused(p,"x.b",/^Error: The adoption stopped: (?!.*undone).*the character's pending action wasn't restored because a newer one is there(?!.*undone)/);}finally{p.update=update;}
  assert.equal(carriedStore()[key].attempt,"b","the newer operation is kept");
  assert.deepEqual(p.system.personalOperation,{},"the old mirror is not restored over it");
});

test("a consumed put-down whose placed Region is removed or edited meanwhile puts the stored copy back and keeps the edit",async()=>{
  for(const change of ["removed","edited"]){
    const {p}=walker(),obstacle=crate();
    await pickingUp(p,obstacle);
    const id=carriedEntry(p).id,set=game.settings.set;
    afterStore(set,async(scope,key,value)=>{if(key==="carriedObstacles"&&!value[id]){game.settings.set=set;const placed=scene.regions[0];if(change==="removed")await removeRegion(placed);else placed.source.name="Edited";}});
    try{await assert.rejects(puttingDown(p),/^Error: The put-down stopped: the placed obstacle Region changed or was removed meanwhile/);}finally{game.settings.set=set;}
    assert.equal(carriedEntry(p)?.id,id,change);carryingIs(p,true,change);
    if(change==="edited"){regionCount(1);assert.equal(scene.regions[0].source.name,"Edited");}else regionCount(0);
    resetGameplay();
  }
});

test("a failed adoption puts back the copied mirror it cleared, even one saved during its store write",async()=>{
  const {p,obstacle}=await removedCrate();
  const key="operation:Actor.gone",operation=goneOp();
  await saveStore({"x.b":goneCopy("x.b","x.b",obstacle.id),[key]:operation});
  const mirror={kind:"obstacleCarry",action:"putDown",owner:"Actor.gone",entry:"x.b",attempt:"a"},set=game.settings.set,update=p.update.bind(p);
  // The copied mirror appears while the store is written; the source Region returns during the character update.
  afterStore(set,async(...args)=>{game.settings.set=set;p.system.personalOperation=structuredClone(mirror);});
  afterUpdate(p,update,async changes=>{p.update=update;scene.regions.push(obstacle);});
  try{await adoptRefused(p,"x.b",/^Error: The adoption stopped: its source Region is back; the adoption was undone\.$/);}finally{game.settings.set=set;p.update=update;}
  assert.deepEqual(p.system.personalOperation,mirror);assert.deepEqual(carriedStore()[key],operation);
});

test("the GM releases a conscious carrier lying prone, and stops if the carrier stands up first",async()=>{
  const {p}=walker(),obstacle=crate();
  await command("pickUpObstacle",p,{regionId:obstacle.id});
  p.system.pedestrian.prone=true;
  await assert.rejects(execute({action:"putDownObstacle",actorUuid:p.uuid,payload:{}},owner),/^Error: Stand up before handling an obstacle\.$/);
  // Standing up while the destination is saved stops the release.
  const set=game.settings.set,stored=structuredClone(carriedEntry(p));
  game.settings.set=async(...args)=>{const result=await set(...args);game.settings.set=set;p.system.pedestrian.prone=false;return result;};
  try{await assert.rejects(command("putDownObstacle",p,{release:true}),/the carrier can act again, so it puts the obstacle down itself/);}finally{game.settings.set=set;}
  assert.equal(scene.regions.length,0);assert.deepEqual(carriedEntry(p),stored);
  p.system.pedestrian.prone=true;
  assert.match(await command("putDownObstacle",p,{release:true}),/put down Crate/);
  assert.equal(scene.regions.length,1);assert.deepEqual(game.settings.get("ballistic-asphalt","carriedObstacles"),{});assert.equal(carryingObstacle(p.system),false);
});

test("an adoption rollback does not restore a copied mirror over the recipient's own newer operation",async()=>{
  const {p,obstacle}=await removedCrate();
  const key="operation:Actor.gone",operation=goneOp();
  await saveStore({"x.b":goneCopy("x.b","x.b",obstacle.id),[key]:operation});
  p.system.personalOperation={kind:"obstacleCarry",action:"putDown",owner:"Actor.gone",entry:"x.b",attempt:"a"};
  // While the recipient is updated, an operation of its own is saved and the source Region returns.
  const update=p.update.bind(p),own={...operation,owner:p.uuid,attempt:"mine"};
  p.update=async changes=>{const result=await update(changes);p.update=update;
    await saveStore({...carriedStore(),[`operation:${p.uuid}`]:own});scene.regions.push(obstacle);return result;};
  try{await adoptRefused(p,"x.b",/^Error: The adoption stopped: (?!.*undone).*the character's pending action wasn't restored because a newer one is there(?!.*undone)/);}finally{p.update=update;}
  assert.deepEqual(carriedStore()[`operation:${p.uuid}`],own);
  assert.deepEqual(p.system.personalOperation,{},"the copied mirror is not restored over the recipient's own operation");
});

test("a correction reports another obstacle the character holds that its record doesn't name",async()=>{
  // With its source Region back, no repair is offered, so none is advised.
  for(const when of ["before","during","source back"]){
    const {copy,id}=await orphanedPlacement(),barrel={id:"barrel",name:"Barrel",carrier:copy.uuid,region:{},from:when==="source back"?{scene:scene.id,region:crate().id}:{}},update=copy.update.bind(copy);
    if(when!=="during")await saveStore({...carriedStore(),barrel});
    else afterUpdate(copy,update,async changes=>{copy.update=update;await saveStore({...carriedStore(),barrel});});
    try{assert.match(await reconciling(copy,id),new RegExp(`finished.* The character holds Barrel \\(barrel\\) but its record doesn't name it; ${when==="source back"?"the GM must check it, as no repair is offered because its source Region is back":"repair the record with adoptCarriedObstacle for barrel"}\\.$`),when);}finally{copy.update=update;}
    assert.deepEqual(carriedStore().barrel,barrel);resetGameplay();
  }
});

test("a cancellation clears a copy of the cancelled attempt that appears during its write, and keeps another attempt's",async()=>{
  for(const late of ["a","other"]){
    const {p,obstacle,copy}=await orphanedReservation(),key=`operation:${p.uuid}`,id=Object.keys(carriedStore())[0];
    const operation={kind:"obstacleCarry",action:"pickUp",owner:p.uuid,scene:scene.id,region:obstacle.id,attempt:"a",entry:"",committed:true,encounter:"x",at:0};
    await saveStore({...carriedStore(),[key]:operation});const set=game.settings.set;
    afterStore(set,async(...args)=>{game.settings.set=set;copy.system.personalOperation={...operation,attempt:late};});
    try{assert.match(await cancelling(copy,id),/cancelled; the obstacle stays where it is\.$/);}finally{game.settings.set=set;}
    assert.equal(copy.system.personalOperation?.attempt,late==="a"?undefined:"other",late);resetGameplay();
  }
});

test("a refused put-down by a character the GM's records already show holding two obstacles changes neither",async()=>{
  const {p,obstacle}=await carrying(),id=carriedEntry(p).id;
  await saveStore({...carriedStore(),barrel:{...goneCopy("barrel","Barrel",obstacle.id+"b"),carrier:p.uuid}});
  const before=carriedStore();
  await assert.rejects(execute({action:"putDownObstacle",actorUuid:p.uuid,payload:{}},owner),/already held [^ ]+ and barrel in the GM's records, so nothing was changed; the GM must edit the stored records so only one names it\.$/);
  storeIs(before);regionCount(0);assert.equal(p.system.carriedObstacle.id,id);
});

test("every consuming command settles who holds the obstacle from the final store, whatever changed during it",async()=>{
  // Each change is made by another GM right after the command's consuming store
  // write: the pick-up's cleanup of the departed carrier's action, or the
  // correction's own write.
  const commands={
    "pick-up":async()=>{const {p,obstacle,copy}=await orphanedReservation(),key=`operation:${p.uuid}`;await saveStore({...carriedStore(),[key]:pickUpOp(p,obstacle)});return {actor:copy,source:obstacle,run:()=>pickingUp(copy,obstacle),when:value=>!scene.regions.includes(obstacle)&&!value[key]};},
    "cancel":async()=>{const {obstacle,copy}=await orphanedReservation(),id=Object.keys(carriedStore())[0];copy.system.carriedObstacle={id,name:"Crate"};return {actor:copy,source:obstacle,run:()=>cancelling(copy,id),when:value=>!value[id]};},
    "reconcile":async()=>{const {copy,id,placed}=await orphanedPlacement();return {actor:copy,source:placed,run:()=>reconciling(copy,id),when:value=>!value[id]};},
  };
  const changes={
    "two entries kept":(store,id,{actor,initial,source})=>({...store,[id]:{...(store[id]??initial),carrier:actor.uuid},barrel:{...goneCopy("barrel","Barrel",source.id+"b"),carrier:actor.uuid}}),
    "removed then picked up":(store,id,{source})=>{delete store[id];removeRegion(source);return {...store,twin:{id:"twin",name:"Crate",carrier:"Actor.someone",region:{},from:{scene:scene.id,region:source.id}}};},
    "removed then placed":(store,id)=>{delete store[id];const placed=region("Placed",{kind:"obstacle"});placed.source.flags["ballistic-asphalt"].placedFrom=id;scene.regions.push(placed);return store;},
    "same-key reassignment":(store,id,{initial,other})=>({...store,[id]:{...(store[id]??initial),carrier:other.uuid}}),
  };
  // The outcome: [message, whether the record still names the copy, the copy's carrier
  // ("actor", "other", "" or null when gone), and the copies stored for the character].
  const twoKept=[/ This character now holds another obstacle, so Crate was stored without a carrier; the GM can give it to a character with adoptCarriedObstacle\. The character's record still names it; repair the record with adoptCarriedObstacle for barrel\.$/,true,"",["barrel"]];
  const cleared=lost=>[new RegExp(` ${lost}; this character no longer carries it, so its record was cleared\\.$`),false];
  const row=placed=>({"two entries kept":twoKept,"removed then picked up":[...cleared("Another character picked up Crate from its Region meanwhile"),null,[]],"removed then placed":placed,"same-key reassignment":[...cleared("The GM's record of Crate was given to another character meanwhile"),"other",[]]});
  // A correction the placed copy stops is put back, and the record kept with it.
  const back=head=>[new RegExp(`^Error: The ${head}; the GM's records were put back\\.$`),true,"departed",[]];
  const expected={"pick-up":row([...cleared("Crate was placed meanwhile"),null,[]]),"cancel":row(back("cancellation stopped: a put-down of it has begun")),"reconcile":row(back("correction stopped: the placed Region changed or was removed"))};
  for(const [command,setup] of Object.entries(commands))for(const [change,apply] of Object.entries(changes)){
    resetGameplay();
    const context=await setup(),id=Object.keys(carriedStore()).find(key=>!key.startsWith("operation:")),other=driver("Other");game.actors.push(other);
    const initial=structuredClone(carriedStore()[id]),set=game.settings.set;let once=true;
    afterStore(set,async(scope,key,value)=>{if(once&&key==="carriedObstacles"&&context.when(value)){once=false;game.settings.set=set;await saveStore(apply(structuredClone(carriedStore()),id,{...context,initial,other}));}});
    let message;try{message=await outcome(context.run());}finally{game.settings.set=set;}
    const store=carriedStore();
    const [pattern,named,carrier,mine]=expected[command][change],label=`${command} / ${change}`;
    assert.match(message,pattern,label);
    // None of these ends as the command intended, so none reports success.
    assert.ok(message.startsWith("Error: "),label);
    assert.equal(context.actor.system.carriedObstacle?.id===id,named,label);
    assert.equal(store[id]?.carrier??null,{actor:context.actor.uuid,other:other.uuid,departed:initial.carrier}[carrier]??carrier,label);
    assert.deepEqual(Object.values(store).filter(copy=>copy?.carrier===context.actor.uuid).map(copy=>copy.id),mine,label);
  }
  // Changes made outside the store, and controls: each command, with what
  // happens and when, against its intended end state read after its last write.
  const placedOf=id=>scene.regions.find(region=>region.toObject(true).flags?.["ballistic-asphalt"]?.placedFrom===id);
  const runs={
    "pick-up":async()=>{const {p,obstacle,copy}=await orphanedReservation(),id=Object.keys(carriedStore())[0],key=`operation:${p.uuid}`;await saveStore({...carriedStore(),[key]:pickUpOp(p,obstacle)});return {actor:copy,id,run:()=>pickingUp(copy,obstacle),source:obstacle,cleanup:value=>!scene.regions.includes(obstacle)&&!value[key]};},
    "put-down":async()=>{const {p}=await carrying(),id=carriedEntry(p).id;return {actor:p,id,run:()=>puttingDown(p),region:()=>placedOf(id)};},
    "cancel":async()=>{const {obstacle,copy}=await orphanedReservation(),id=Object.keys(carriedStore())[0];copy.system.carriedObstacle={id,name:"Crate"};return {actor:copy,id,run:()=>cancelling(copy,id),region:()=>obstacle};},
    "reconcile":async()=>{const {copy,id,placed}=await orphanedPlacement();return {actor:copy,id,run:()=>reconciling(copy,id),region:()=>placed};},
  };
  const missed=(what,state,tail="")=>new RegExp(`^Error: The ${what} did not finish as intended: ${state}, and this character's record doesn't name it; the GM must check Crate${tail}\\.`);
  const putBack=(head,why)=>[new RegExp(`^Error: The ${head} stopped: ${why}; the GM's records were put back; the character's record was put back too\\.$`),true,"departed"];
  const placedChanged=[missed("put-down","no stored copy, \\d placed Regions?, no source Region"),false,null];
  // The final actor update's change to the Region a command relies on.
  const onUpdate={"Region removed":target=>remove.call(scene,"Region",[target.id]),"placed Region changed into other terrain":target=>{target.source.flags["ballistic-asphalt"].terrain={kind:"debris"};},
    "placed Region's marker removed":target=>{delete target.source.flags["ballistic-asphalt"].placedFrom;},"placed Region copied once more":target=>{const twin=region("Copy",{kind:"obstacle"});twin.source.flags["ballistic-asphalt"].placedFrom=target.source.flags["ballistic-asphalt"].placedFrom;},
    // Another character picks the placed Region up: one copy, held elsewhere.
    "placed Region picked up by another character":async target=>{await saveStore({...carriedStore(),"x.twin":{id:"x.twin",name:"Crate",carrier:"Actor.other",from:{scene:scene.id,region:target.id}}});await remove.call(scene,"Region",[target.id]);}};
  // [message, whether the record names the copy, its carrier].
  const cases={
    "nothing changes":{"pick-up":[/^Carrier copy: picked up Crate\./,true,"actor"],"put-down":[/^Carrier: put down Crate/,false,null],"cancel":[/^Carrier copy: interrupted pick-up of Crate cancelled/,false,null],"reconcile":[/^Crate: the interrupted put-down was finished/,false,null]},
    "Region removed":{"put-down":[missed("put-down","no stored copy, no placed Region, no source Region"," and recreate it if it should still exist"),false,null],"cancel":putBack("cancellation","the obstacle Region is no longer on its scene"),"reconcile":putBack("correction","the placed Region changed or was removed")},
    "placed Region changed into other terrain":{"put-down":placedChanged},"placed Region's marker removed":{"put-down":placedChanged},
    "placed Region copied once more":{"put-down":[missed("put-down","no stored copy, 2 placed Regions, no source Region"," and keep only one of its 2 copies, as none was removed"),false,null]},
    // Named where it went, never called lost.
    "placed Region picked up by another character":{"put-down":[/^Error: The put-down did not finish as intended: no stored copy, a copy picked up meanwhile \(x\.twin\) names another character, no placed Region, no source Region, and this character's record doesn't name it; the GM must check Crate\.$/,false,null]},
    "a placement of it appearing during the source's deletion":{"pick-up":[/^Error: The pick-up did not finish as intended: its stored copy names this character, 1 placed Region, no source Region, and this character's record names it; the GM must check Crate and keep only one of its 2 copies, as none was removed\.$/,true,"actor"]},
    "source restored and its copy removed during the takeover's cleanup":{"pick-up":[missed("pick-up","no stored copy, no placed Region, its source Region","\\. The GM's record of Crate was removed meanwhile, and its Region is still on its scene; this character no longer carries it, so its record was cleared"),false,null]},
    "reservation restored during the takeover's deletion":{"pick-up":[missed("pick-up","its stored copy names another character, no placed Region, no source Region","\\. The GM's record of Crate names another character; this character no longer carries it, so its record was cleared"),false,"departed"]},
  };
  const remove=scene.deleteEmbeddedDocuments,set=game.settings.set;
  for(const [change,byCommand] of Object.entries(cases))for(const [command,[pattern,named,carrier]] of Object.entries(byCommand)){
    resetGameplay();
    const context=await runs[command](),initial=structuredClone(carriedStore()[context.id]),label=`${command} / ${change}`,update=context.actor.update.bind(context.actor);let made=change==="nothing changes";
    if(onUpdate[change])context.actor.update=async changes=>{const result=await update(changes);const target=context.region();if(!made&&target&&!carriedStore()[context.id]){made=true;await onUpdate[change](target);}return result;};
    else if(change.startsWith("source restored"))afterStore(set,async(scope,key,value)=>{if(!made&&key==="carriedObstacles"&&context.cleanup(value)){made=true;game.settings.set=set;scene.regions.push(context.source);const store=carriedStore();delete store[context.id];await saveStore(store);}});
    else if(change.startsWith("a placement"))scene.deleteEmbeddedDocuments=async(...args)=>{const result=await remove.apply(scene,args);if(!made){made=true;const copy=region("Placed",{kind:"obstacle"});copy.source.flags["ballistic-asphalt"].placedFrom=context.id;}return result;};
    else if(change.startsWith("reservation"))scene.deleteEmbeddedDocuments=async(...args)=>{const result=await remove.apply(scene,args);if(!made){made=true;await saveStore({...carriedStore(),[context.id]:initial});}return result;};
    let message;try{message=await outcome(context.run());}finally{context.actor.update=update;scene.deleteEmbeddedDocuments=remove;game.settings.set=set;}
    assert.ok(made,`${label}: the change was made`);
    assert.match(message,pattern,label);assert.equal(message.startsWith("Error: "),change!=="nothing changes",label);
    assert.equal(context.actor.system.carriedObstacle?.id===context.id,named,label);
    assert.equal(carriedStore()[context.id]?.carrier??null,{actor:context.actor.uuid,departed:initial.carrier}[carrier]??carrier,label);
  }
});

test("a pick-up saves a copy lost in its cleanup again as the GM last corrected it",async()=>{
  resetGameplay();
  const {p,obstacle,copy}=await orphanedReservation(),id=Object.keys(carriedStore())[0],key=`operation:${p.uuid}`;
  await saveStore({...carriedStore(),[key]:pickUpOp(p,obstacle)});
  const remove=scene.deleteEmbeddedDocuments,get=game.settings.get;let corrected,reads=0,lost=false;
  // During the Region's removal the GM corrects the stored copy, keeping its
  // carrier; after the pick-up has read it, the copy is lost.
  scene.deleteEmbeddedDocuments=async(...args)=>{const result=await remove.apply(scene,args);scene.deleteEmbeddedDocuments=remove;corrected={...carriedStore()[id],name:"Crate (checked)"};await saveStore({...carriedStore(),[id]:corrected});
    game.settings.get=(scope,name)=>{if(name==="carriedObstacles"&&++reads===2){game.settings.get=get;lost=true;const store=carriedStore();delete store[id];saveStore(store);}return get(scope,name);};return result;};
  let message;try{message=await outcome(pickingUp(copy,obstacle));}finally{scene.deleteEmbeddedDocuments=remove;game.settings.get=get;}
  assert.ok(lost);assert.match(message,/changed while its Region was removed.*was saved again from this pick-up/);
  assert.deepEqual(carriedStore()[id],corrected);
});

test("a rollback never puts back an obstacle another character picked up meanwhile",async()=>{
  for(const kind of ["cancel","reconcile","put-down","put-down, record kept"]){
    let id,run,regionOf,carrier;
    // The acting character no longer holds it, so its record is cleared.
    if(kind==="cancel"){const {p,obstacle,copy}=await orphanedReservation();id=Object.keys(carriedStore())[0];regionOf=()=>obstacle;run=()=>cancelling(copy,id);carrier=copy;copy.system.carriedObstacle={id,name:"Crate"};
      // Its committed operation goes with it and stays gone.
      await saveStore({...carriedStore(),[`operation:${p.uuid}`]:pickUpOp(p,obstacle)});}
    else if(kind==="reconcile"){const {copy,id:entryId,placed}=await orphanedPlacement();id=entryId;regionOf=()=>placed;run=()=>reconciling(copy,id);carrier=copy;copy.system.carriedObstacle={id,name:"Crate"};}
    else{({p:carrier}=await carrying());if(kind.endsWith("kept"))carrier.update=refusing;id=carriedEntry(carrier).id;regionOf=()=>scene.regions[0];run=()=>puttingDown(carrier);}
    // Once the copy is consumed, another character picks up its Region.
    const set=game.settings.set,twin={id:"twin",name:"Crate",carrier:"Actor.someone",region:{},from:{scene:scene.id,region:""}};
    afterStore(set,async(scope,key,value)=>{if(key==="carriedObstacles"&&!value[id]){game.settings.set=set;const region=regionOf();twin.from.region=region.id;await saveStore({...carriedStore(),twin});await removeRegion(region);}});
    try{await assert.rejects(run(),new RegExp(`another character picked up this obstacle's Region during the [a-z-]+\\. Another character picked up Crate from its Region meanwhile; this character no longer carries it, ${kind.endsWith("kept")?"but its record was not cleared, so the GM must clear it with Put down as GM":"so its record was cleared"}\\.$`),kind);}finally{game.settings.set=set;}
    assert.equal(carrier.system.carriedObstacle?.id===id,kind.endsWith("kept"),kind);
    assert.equal(carriedStore()[id],undefined,kind);assert.deepEqual(carriedStore().twin,twin,kind);assert.ok(!Object.keys(carriedStore()).some(key=>key.startsWith("operation:")),kind);
    resetGameplay();
  }
});

test("a failed adoption whose stored copy is lost, in its rollback or meanwhile, says so",async()=>{
  for(const when of ["rollback","update"]){
    const {p,obstacle}=await removedCrate(),update=p.update.bind(p),set=game.settings.set;let saves=0;
    await saveStore({"x.b":goneCopy("x.b","Crate",obstacle.id)});
    p.update=async()=>{if(when==="update"){const store=carriedStore();delete store["x.b"];await saveStore(store);}throw new Error("refused");};
    if(when==="rollback")game.settings.set=async(scope,key,value)=>{if(key==="carriedObstacles"&&++saves===2)delete value["x.b"];return set(scope,key,value);};
    try{await adoptRefused(p,"x.b",/; the stored copy is gone \(.+\), so the GM must check it and recreate Crate if it should still exist\.$/,when);}finally{p.update=update;game.settings.set=set;}
    assert.equal(carriedStore()["x.b"],undefined);resetGameplay();
  }
});

test("a put-down keeps a record saved for another obstacle during its consuming write",async()=>{
  const {p}=await carrying(),id=carriedEntry(p).id,set=game.settings.set;
  afterStore(set,async(scope,key,value)=>{if(key==="carriedObstacles"&&!value[id]){game.settings.set=set;p.system.carriedObstacle={id:"other",name:"Other"};}});
  try{assert.match(await puttingDown(p),/put down Crate.*the character's record changed; the character's record was left for the active GM to clear\.$/);}finally{game.settings.set=set;}
  assert.deepEqual(p.system.carriedObstacle,{id:"other",name:"Other"});storeIs({});
});

test("a rollback puts an obstacle back without a carrier who now holds another",async()=>{
  const {p,obstacle}=await carrying(),id=carriedEntry(p).id,set=game.settings.set;
  // Once the put-down is consumed, the carrier is given another obstacle and the placed Region goes.
  afterStore(set,async(scope,key,value)=>{if(key==="carriedObstacles"&&!value[id]){game.settings.set=set;await saveStore({...carriedStore(),barrel:{...goneCopy("barrel","Barrel",obstacle.id+"b"),carrier:p.uuid}});await scene.deleteEmbeddedDocuments("Region",[scene.regions[0].id]);}});
  try{await assert.rejects(puttingDown(p),/the GM's records were put back, but its carrier now holds another obstacle, so Crate \([^)]+\) went back without a carrier; the GM can give it to a character with adoptCarriedObstacle\..* this character no longer carries it, and its record was kept\. The character holds Barrel \(barrel\) but its record doesn't name it; repair the record with adoptCarriedObstacle for barrel\.$/);}finally{game.settings.set=set;}
  // Its record is repaired to name Barrel, never cleared through a put-down that would move Barrel.
  const store=carriedStore();assert.equal(store[id].carrier,"");assert.equal(store[id].name,"Crate");assert.equal(store.barrel.carrier,p.uuid);assert.equal(p.system.carriedObstacle.id,id);
});

test("a counter off the encounter's scene shows obstacle handling unavailable, as the command refuses it",async()=>{
  const {OFF_ENCOUNTER_SCENE,offEncounterScene}=await import("../module/services/obstacle-carrying.mjs");
  const {p}=await carrying(),state={active:true,id:"x",turn:1,phase:1,participants:[p.uuid]},view=offScene=>obstacleCarryContext({sheetId:"s",person:p,state,choices:[],...carriedStatus(p),offScene}).obstacleCarry;
  assert.equal(view(true).putDownUnavailable,OFF_ENCOUNTER_SCENE);assert.notEqual(view(false).putDownUnavailable,OFF_ENCOUNTER_SCENE);
  assert.equal(offEncounterScene(scene.tokens[0],state),false);assert.equal(offEncounterScene(scene.tokens[0],{active:false}),false);
  const viewed=canvas.scene;canvas.scene={id:"elsewhere"};
  try{assert.equal(offEncounterScene(scene.tokens[0],state),true);}finally{canvas.scene=viewed;}
  // Pick-up too, for a character carrying nothing.
  resetGameplay();const {p:q}=walker();
  assert.equal(obstacleCarryContext({sheetId:"s",person:q,state:{...state,participants:[q.uuid]},choices:[],offScene:true}).obstacleCarry.pickUpUnavailable,OFF_ENCOUNTER_SCENE);
});

test("the sheet projects the GM's pending obstacle operation over a mirror missing it, from another encounter, or without its kind",()=>{
  const state={active:true,id:"e"},person=personalOperation=>({uuid:"Actor.p",system:{onFoot:true,personalOperation}});
  for(const mirror of [{},{encounter:"old",kind:"obstacleCarry"},{encounter:"e"},{encounter:"e",kind:""},{encounter:"e",kind:"equipment"}])
    assert.deepEqual(withPendingObstacle(person(mirror),{pending:"e",state}).system.personalOperation,{kind:"obstacleCarry",encounter:"e"},JSON.stringify(mirror));
  // A matching mirror, no GM record, or no running encounter leaves the character as it is.
  const kept=person({kind:"obstacleCarry",encounter:"e",at:4});
  assert.equal(withPendingObstacle(kept,{pending:"e",state}),kept);
  assert.equal(withPendingObstacle(person({}),{pending:"",state}).system.personalOperation.kind,undefined);
  assert.equal(withPendingObstacle(person({}),{pending:"e",state:{active:false,id:"e"}}).system.personalOperation.kind,undefined);
});

test("a record left naming a stored copy is cleared by the correction offered for that copy, a check when none is, or Put down as GM when no orphan is reached",async()=>{
  const named=(p,id)=>{p.system.carriedObstacle={id,name:"Crate"};return p;};
  // Its source Region still there: the interrupted pick-up is cancelled.
  {const {p}=walker(),obstacle=crate();await saveStore({"x.orphan":xOrphan(obstacle)});
    assert.equal(recordRemedy(named(p,"x.orphan"),"x.orphan",scene),"cancel the interrupted pick-up of it with cancelObstaclePickUp for x.orphan");resetGameplay();}
  // Its source gone and nothing placed: it is given to this character.
  {const {p,obstacle}=await removedCrate();await saveStore({"x.orphan":xOrphan(obstacle)});named(p,"x.orphan");
    assert.equal(recordRemedy(p,"x.orphan",scene),"give it to this character with adoptCarriedObstacle for x.orphan");
    // A character who can't carry it is offered nothing, so the GM checks it.
    p.system.onFoot=false;
    assert.equal(recordRemedy(p,"x.orphan",scene),"check it, as no correction of x.orphan is offered");resetGameplay();}
  // Placed once, as stored: the orphaned put-down is finished.
  {const {copy,id}=await orphanedPlacement();
    assert.equal(recordRemedy(copy,id,scene),`finish the orphaned put-down of it with reconcileObstaclePutDown for ${id}`);resetGameplay();}
  // A copy with a live carrier, the character's own, or none: Put down as GM clears the record.
  {const {p}=walker(),q=driver("Other");game.actors.push(q);const obstacle=crate();
    assert.equal(recordRemedy(named(p,"x.orphan"),"x.orphan",scene),null);
    await saveStore({"x.orphan":{...xOrphan(obstacle),carrier:q.uuid}});assert.equal(recordRemedy(p,"x.orphan",scene),null);
    await saveStore({"x.orphan":{...xOrphan(obstacle),carrier:p.uuid}});assert.equal(recordRemedy(p,"x.orphan",scene),null);}
});
