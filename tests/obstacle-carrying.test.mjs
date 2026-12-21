// SPDX-License-Identifier: GPL-3.0-only
// Classic p. 23 obstacle pick-up, carrying and put-down on terrain Regions.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {readFileSync,readdirSync} from "node:fs";
import {carryingObstacle,obstacleCarryable,obstacleInReach,obstacleHandlingRefusal,shapesCenteredAt,shapesEquivalent,sameSettings,placedConfigMatches,weaponUseRefusal,WEAPON_ACTIONS,CARRYING_WEAPON_REFUSAL,NO_CARRIED_RECORD,OBSTACLE_CARRY_SPEED} from "../module/rules/obstacle-carrying.mjs";
import {terrainRegionData} from "../module/rules/terrain-scene.mjs";
import {pedestrianSpeed,pedestrianAllowance} from "../module/rules/pedestrians.mjs";
import {stairSquaresPerTurn} from "../module/rules/pedestrian-stairs.mjs";
import {personalFireBlocker} from "../module/rules/personal-readiness.mjs";
import {meleeBlocker} from "../module/rules/melee-aid-readiness.mjs";
import {obstacleCarryContext,NO_OBSTACLE_CHOSEN,NO_OBSTACLE_TOKEN,RESUME_UNAVAILABLE} from "../module/sheets/obstacle-availability.mjs";
import {obstacleChoices,execute,registerGameplay} from "../module/services/gameplay.mjs";
import {placedObstacleData,carriedEntry,carriedStatus,obstacleOperation,obstacleCorrections} from "../module/services/obstacle-carrying.mjs";
import {phaseStamp} from "../module/rules/hazards.mjs";
import {resetGameplay,documents,hooks,Collection,driver,vehicle,gun,token,command,owner,scene,saved,phases,RegionDocument,mergePath} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);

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
// Edits the GM's stored copy, as only a GM could.
async function setCarried(actor,change) {
  const store=game.settings.get("ballistic-asphalt","carriedObstacles");change(Object.values(store).find(entry=>entry.carrier===actor.uuid));
  await game.settings.set("ballistic-asphalt","carriedObstacles",store);
}

test("Classic p. 23 movable obstacles, reach and the carrying refusals",()=>{
  assert.equal(obstacleCarryable({kind:"obstacle"}),true);
  assert.equal(obstacleCarryable({kind:"obstacle",immovable:true}),false);
  for(const kind of ["debris","rubble","fixedObstacle","water"])assert.equal(obstacleCarryable({kind}),false,kind);
  assert.deepEqual(terrainRegionData({kind:"obstacle",immovable:true}),{kind:"obstacle",immovable:true});
  assert.deepEqual(terrainRegionData({kind:"obstacle",immovable:false}),{kind:"obstacle"});
  assert.throws(()=>terrainRegionData({kind:"obstacle",immovable:"yes"}),/true or false/);
  const square=(x,y,size=0.5)=>[{x,y},{x:x+size,y},{x:x+size,y:y+size},{x,y:y+size}];
  assert.equal(obstacleInReach({x:1.125,y:1.125},square(1.25,1)),true,"overlapping the adjacent square");
  assert.equal(obstacleInReach({x:1.125,y:1.125},square(1.5,1)),false,"touching only the far edge of the adjacent square");
  assert.equal(obstacleInReach({x:1.125,y:1.125},square(1,1,0.25)),true,"under the carrier");
  assert.deepEqual(shapesCenteredAt([rect(0,0,50,30)],{x:112.5,y:112.5}),[rect(88,98,50,30)]);
  assert.deepEqual(shapesCenteredAt([{type:"polygon",points:[0,0,40,0,20,20]}],{x:100,y:100}),[{type:"polygon",points:[80,90,120,90,100,110],gridBased:false,hole:false}]);
  assert.throws(()=>shapesCenteredAt([{type:"ellipse"}],{x:0,y:0}),/cannot be carried/);
  const system={onFoot:true,health:{value:3,max:3},pedestrian:{},carriedObstacle:{id:"scene.crate",name:"Crate"}};
  assert.equal(obstacleHandlingRefusal({system,state:{active:false},action:"pickUp"}),"This character is already carrying an obstacle.");
  assert.equal(obstacleHandlingRefusal({system:{...system,carriedObstacle:{}},state:{active:false},action:"putDown"}),"This character is not carrying an obstacle.");
  assert.equal(obstacleHandlingRefusal({system:{...system,pedestrian:{prone:true}},state:{active:false},action:"putDown"}),"Stand up before handling an obstacle.");
  assert.equal(obstacleHandlingRefusal({system:{...system,onFoot:false},state:{active:false},action:"putDown"}),"Leave the vehicle before handling an obstacle.");
});

test("a carrier moves one square per turn and can't sprint, crawl or climb stairs faster",()=>{
  const p=driver("Runner");p.system.pedestrian={pace:"run",speed:12.5};
  assert.equal(pedestrianSpeed(p.system),12.5);
  p.system.carriedObstacle={id:"scene.crate",name:"Crate"};
  assert.equal(pedestrianSpeed(p.system),OBSTACLE_CARRY_SPEED);
  const state={id:"e",turn:1,phase:1};
  assert.equal([1,2,3,4,5].reduce((sum,phase)=>sum+pedestrianAllowance(p.system,{...state,phase}),0),0.25,"one quarter-inch square per turn");
  p.system.campaign={skills:[{key:"running",level:3}],log:[]};
  assert.equal(stairSquaresPerTurn(p.system),1);
  p.system.carriedObstacle={};
  assert.equal(stairSquaresPerTurn(p.system),4);
});

test("between encounters a pick-up and put-down move the Region onto and off the carrier at once",async()=>{
  const {p}=walker(),obstacle=crate();
  assert.deepEqual(obstacleChoices(scene.tokens[0]),[{id:obstacle.id,name:"Crate"}]);
  assert.match(await command("pickUpObstacle",p,{regionId:obstacle.id}),/picked up Crate/);
  assert.equal(scene.regions.length,0);
  assert.equal(carryingObstacle(p.system),true);
  assert.deepEqual(p.system.carriedObstacle,{id:`scene.${obstacle.id}.duel`,name:"Crate"},"the actor holds only an id and a name");
  assert.deepEqual(carriedEntry(p).region.flags,{"ballistic-asphalt":{terrain:{kind:"obstacle"}}});
  await assert.rejects(command("pickUpObstacle",p,{regionId:obstacle.id}),/already carrying/);
  assert.match(await command("putDownObstacle",p),/put down Crate/);
  assert.equal(carryingObstacle(p.system),false);
  assert.equal(scene.regions.length,1);
  const placed=scene.regions[0].toObject();
  assert.deepEqual(placed.shapes,[rect(88,88,50,50)],"centred on the carrier's square");
  assert.deepEqual(placed.flags,{"ballistic-asphalt":{terrain:{kind:"obstacle"},placedFrom:`scene.${obstacle.id}.duel`}});
  assert.equal(carriedEntry(p),null,"the GM's copy is dropped");
  await assert.rejects(command("putDownObstacle",p),/not carrying an obstacle/);
});

test("immovable, fixed, unreachable and missing obstacles are refused",async()=>{
  const {p}=walker();
  const pothole=region("Pothole",{kind:"obstacle",immovable:true}),wall=region("Wall",{kind:"fixedObstacle",dp:10}),far=region("Far crate",{kind:"obstacle"},rect(400,400,50,50));
  await assert.rejects(command("pickUpObstacle",p,{regionId:pothole.id}),/This obstacle can't be moved\./);
  await assert.rejects(command("pickUpObstacle",p,{regionId:wall.id}),/Only obstacle Regions can be picked up\./);
  await assert.rejects(command("pickUpObstacle",p,{regionId:far.id}),/Stand in or beside the obstacle to pick it up\./);
  await assert.rejects(command("pickUpObstacle",p,{regionId:""}),new RegExp(NO_OBSTACLE_CHOSEN.replace(/\./g,"\\.")));
  assert.deepEqual(obstacleChoices(scene.tokens[0]),[]);
  assert.equal(scene.regions.length,3);assert.equal(carryingObstacle(p.system),false);
});

test("in an encounter, handling takes one turn and a carrier can't use weapons",async()=>{
  const {p}=walker(),q=driver("Target");q.system.pedestrian={pace:"stationary"};game.actors.push(q);token(q,600,600,0);
  const obstacle=crate();
  await command("setupPersonal",p,{preset:"heavyPistol"});const pistol=p.items.at(-1);
  await command("start");
  // The encounter resizes the counter; keep it beside the crate.
  Object.assign(scene.tokens[0],{x:100,y:100,width:0.25,height:0.25});
  assert.match(await command("pickUpObstacle",p,{regionId:obstacle.id}),/completes in 5 phases/);
  assert.equal(p.system.personalOperation.kind,"obstacleCarry");
  await phases(4);
  assert.equal(scene.regions.length,1,"the obstacle stays on the scene until the turn has passed");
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
  assert.equal(carryingObstacle(p.system),false,"the carried record is cleared again");
  assert.equal(scene.regions.length,1);
  scene.deleteEmbeddedDocuments=remove;
  await command("pickUpObstacle",p,{regionId:obstacle.id});
  // Consuming the GM's copy completes a put-down; a failed clear of the
  // carrier's own record is reported and finished by the next put-down.
  const update=p.update.bind(p);
  p.update=async changes=>"system.carriedObstacle" in changes?p:update(changes);
  assert.match(await command("putDownObstacle",p),/put down Crate.*put it down again to clear/);
  p.update=update;
  assert.equal(scene.regions.length,1);assert.equal(carriedEntry(p),null);
  assert.equal(carryingObstacle(p.system),true);
  assert.equal(obstacleCarryContext({sheetId:"s",person:p,state:{active:false},choices:[],...carriedStatus(p)}).obstacleCarry.putDownUnavailable,"");
  assert.match(await command("putDownObstacle",p),/already put down/);
  assert.equal(carryingObstacle(p.system),false);assert.equal(scene.regions.length,1,"no second Region");
  // A failed consume of the GM's copy removes the placed Region again.
  await command("pickUpObstacle",p,{regionId:scene.regions[0].id});
  const set=game.settings.set;game.settings.set=async()=>{};
  await assert.rejects(command("putDownObstacle",p),/record was not saved/);
  game.settings.set=set;
  assert.equal(scene.regions.length,0);assert.ok(carriedEntry(p));assert.equal(carryingObstacle(p.system),true);
});

test("the GM sets an obstacle down for a carrier who can't act",async()=>{
  const {p}=walker(),obstacle=crate();
  await command("pickUpObstacle",p,{regionId:obstacle.id});
  await assert.rejects(command("putDownObstacle",p,{release:true}),/Only a carrier who can't act/);
  p.system.health.value=1;
  await assert.rejects(command("putDownObstacle",p),/This character cannot act\./);
  assert.match(await command("putDownObstacle",p,{release:true}),/put down Crate/);
  assert.equal(carryingObstacle(p.system),false);assert.equal(scene.regions.length,1);
});

test("the sheet explains the same refusals the service gives",async()=>{
  const {p}=walker();
  const view=choices=>obstacleCarryContext({sheetId:"s",person:p,state:{active:false},choices,...carriedStatus(p)}).obstacleCarry;
  assert.equal(view(null).pickUpUnavailable,NO_OBSTACLE_TOKEN);
  assert.equal(view([]).pickUpUnavailable,NO_OBSTACLE_CHOSEN);
  await assert.rejects(command("pickUpObstacle",p,{regionId:""}),error=>error.message===NO_OBSTACLE_CHOSEN);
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
  assert.deepEqual(open.elevation,{bottom:null,top:null,topInclusive:false},"unbounded Regions stay unbounded");
  // A Region that would not be in the carrier's reach is removed again.
  const {p}=walker(),obstacle=crate();
  await command("pickUpObstacle",p,{regionId:obstacle.id});
  await setCarried(p,entry=>{entry.region.elevation={bottom:50,top:60};});
  await assert.rejects(command("putDownObstacle",p),/was not placed on the carrier's square/);
  assert.equal(scene.regions.length,0,"the out-of-reach copy is removed");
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
  assert.equal(scene.regions.length,1,"nothing further happens at the old deadline");
});

test("an encounter left unfinished doesn't block handling between encounters",async()=>{
  const {p}=walker(),obstacle=crate();
  await command("start");Object.assign(scene.tokens[0],{x:100,y:100,width:0.25,height:0.25});
  await command("pickUpObstacle",p,{regionId:obstacle.id});
  await command("end");
  assert.equal(p.system.personalOperation.kind,"obstacleCarry","the stale operation remains until the next encounter");
  const view=obstacleCarryContext({sheetId:"s",person:p,state:{active:false},choices:obstacleChoices(scene.tokens[0])}).obstacleCarry;
  assert.equal(view.pickUpUnavailable,"");
  assert.match(await command("pickUpObstacle",p,{regionId:obstacle.id}),/picked up Crate/);
  assert.deepEqual(p.system.personalOperation,{},"cleared in the same write as the carried record");
  assert.equal(carryingObstacle(p.system),true);
  // The next phase reads the operation's own scene, not only the viewed one.
  await command("start");Object.assign(scene.tokens[0],{x:100,y:100,width:0.25,height:0.25});
  await command("putDownObstacle",p);
  game.scenes={get:id=>id===scene.id?scene:undefined};const active=p.getActiveTokens;p.getActiveTokens=()=>[];
  await phases(5);p.getActiveTokens=active;
  assert.equal(carryingObstacle(p.system),false);assert.equal(scene.regions.length,1);
});

test("a tampered carried record can't create a Region, and nothing on a Region is silently lost",async()=>{
  const {p}=walker(),obstacle=crate(),original=structuredClone(obstacle.source);
  // A Region with behaviors or other flags is refused rather than stripped.
  obstacle.source.behaviors=[{type:"executeScript",system:{source:"evil()"}}];
  await assert.rejects(command("pickUpObstacle",p,{regionId:obstacle.id}),/can't be carried: it has Region behaviors, which would be lost\./);
  obstacle.source.behaviors=[];obstacle.source.flags.core={note:1};
  await assert.rejects(command("pickUpObstacle",p,{regionId:obstacle.id}),/it has other flags, which would be lost/);
  assert.equal(scene.regions.length,1,"the refused Region stays complete");
  obstacle.source.flags=original.flags;Object.assign(obstacle.source,{color:"#336699",visibility:2,highlightMode:"shapes",locked:true});
  await command("pickUpObstacle",p,{regionId:obstacle.id});
  const entry=carriedEntry(p);
  assert.deepEqual(Object.keys(entry.region).sort(),["color","flags","highlightMode","locked","name","restriction","shapes","visibility"]);
  assert.equal(entry.carrier,p.uuid);
  // A player can edit only the actor record. It holds no Region data, the
  // GM's copy stays authoritative, and a forged id finds nothing.
  p.system.carriedObstacle={id:"forged",name:"Crate",region:{name:"Trap",behaviors:[{type:"executeScript"}],shapes:[rect(0,0,50,50)],flags:{"ballistic-asphalt":{terrain:{kind:"obstacle"}}}}};
  assert.match(await command("putDownObstacle",p),/put down Crate/,"the stored copy, not the actor's data, is placed");
  const placed=scene.regions[0].toObject();
  assert.equal(placed.behaviors,undefined);assert.equal(placed.name,"Crate");
  assert.deepEqual([placed.color,placed.visibility,placed.highlightMode,placed.locked],["#336699",2,"shapes",true]);
  p.system.carriedObstacle={id:"forged",name:"Crate"};
  await assert.rejects(execute({action:"putDownObstacle",actorUuid:p.uuid,payload:{}},owner),error=>error.message===NO_CARRIED_RECORD);
  assert.equal(scene.regions.length,1,"nothing is created from the actor's data");
  assert.equal(obstacleCarryContext({sheetId:"s",person:p,state:{active:false},choices:[],...carriedStatus(p)}).obstacleCarry.putDownUnavailable,NO_CARRIED_RECORD);
  // The GM clears a record with no stored copy behind it.
  assert.equal(obstacleCarryContext({sheetId:"s",person:p,state:{active:false},choices:[],...carriedStatus(p,{gm:true})}).obstacleCarry.putDownUnavailable,"");
  assert.match(await command("putDownObstacle",p),/no stored obstacle matches this character's record, so the record was cleared/);
  assert.equal(carryingObstacle(p.system),false);assert.equal(scene.regions.length,1);
  // Clearing the actor's record doesn't free a second pick-up over the first.
  await command("pickUpObstacle",p,{regionId:scene.regions[0].id});
  p.system.carriedObstacle={};
  const second=region("Second crate",{kind:"obstacle"});
  await assert.rejects(command("pickUpObstacle",p,{regionId:second.id}),/already carrying an obstacle/);
  assert.equal(Object.keys(game.settings.get("ballistic-asphalt","carriedObstacles")).length,1);
  assert.equal(obstacleCarryContext({sheetId:"s",person:p,state:{active:false},choices:obstacleChoices(scene.tokens[0]),...carriedStatus(p)}).obstacleCarry.pickUpUnavailable,"");
  assert.match(await command("putDownObstacle",p),/put down Crate/);
  // Even a malformed GM copy is sanitised before use.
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
  // A recreated synthetic actor keeps the mirrored id but has a new UUID.
  const copy=driver("Carrier copy");copy.system.pedestrian={pace:"stationary"};copy.system.carriedObstacle=structuredClone(p.system.carriedObstacle);
  game.actors.push(copy);scene.tokens[0].actor=copy;
  await assert.rejects(execute({action:"putDownObstacle",actorUuid:copy.uuid,payload:{}},owner),/record of this carried obstacle is missing/);
  // While the original carrier exists, its copy is not reachable through another actor.
  assert.equal(carriedEntry(copy,{gm:true}),null);
  documents.delete(p.uuid);
  // Recovery is a GM correction and completes at once, even in an encounter.
  await command("start");Object.assign(scene.tokens[0],{x:100,y:100,width:0.25,height:0.25});
  assert.match(await command("putDownObstacle",copy),/put down Crate/);
  assert.equal(scene.regions.length,1);assert.deepEqual(game.settings.get("ballistic-asphalt","carriedObstacles"),{});
});

test("rollbacks check what persisted, including writes that throw after saving",async()=>{
  const {p}=walker(),obstacle=crate(),update=p.update.bind(p);
  // The carrier write saves, then a hook throws: the put-down keeps its Region.
  await command("pickUpObstacle",p,{regionId:obstacle.id});
  p.update=async changes=>{await update(changes);throw new Error("hook failed after saving");};
  assert.match(await command("putDownObstacle",p),/put down Crate/);
  assert.equal(scene.regions.length,1);assert.equal(carryingObstacle(p.system),false);
  assert.deepEqual(game.settings.get("ballistic-asphalt","carriedObstacles"),{});
  p.update=update;
  // Partly saved: the carrier is cleared but the pending operation is not.
  // The placed Region is kept, and the phase clears the operation itself.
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
  assert.equal(scene.regions.length,1,"the placed Region is kept");
  assert.equal(carryingObstacle(p.system),false);assert.deepEqual(p.system.personalOperation,{});
  assert.deepEqual(game.settings.get("ballistic-asphalt","carriedObstacles"),{});
  // A write that throws after saving during pick-up still completes it.
  await command("end");
  p.update=async changes=>{await update(changes);throw new Error("hook failed after saving");};
  assert.match(await command("pickUpObstacle",p,{regionId:scene.regions[0].id}),/picked up Crate/);
  p.update=update;
  assert.equal(scene.regions.length,0);assert.ok(carriedEntry(p));
  // A Region creation hook that throws after saving keeps the placed Region.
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
  // 200 px per inch: the half-inch crate becomes 100 px wide, not 50.
  scene.grid.size=200;Object.assign(scene.tokens[0],{x:200,y:200});
  await command("putDownObstacle",p);
  const [shape]=scene.regions[0].toObject().shapes;
  assert.equal(shape.width,100);assert.equal(shape.height,100);
  const snapshot={region:{name:"Bend",shapes:[{type:"polygon",points:[0,0,40,0,40,40],gridBased:false,hole:false}],flags:{"ballistic-asphalt":{terrain:{kind:"obstacle"}}}},from:{elevation:0,scale:100}};
  const points=placedObstacleData(snapshot,scene.tokens[0],{x:500,y:500},50).shapes[0].points;
  assert.equal(Math.max(points[0],points[2],points[4])-Math.min(points[0],points[2],points[4]),20,"polygon offsets scale too");
});

test("a concave obstacle is put down with part of it under the carrier",async()=>{
  const {p}=walker();
  // A U shape whose bounding-box centre lies in the open gap, far from its sides.
  const u=region("Barrier",{kind:"obstacle"},{type:"polygon",points:[100,100,300,100,300,300,260,300,260,140,140,140,140,300,100,300],gridBased:false,hole:false});
  assert.deepEqual(obstacleChoices(scene.tokens[0]).map(choice=>choice.id),[u.id]);
  await command("pickUpObstacle",p,{regionId:u.id});
  assert.match(await command("putDownObstacle",p),/put down Barrier/);
  const placed=scene.regions[0].toObject().shapes[0].points,outline=[];
  for(let index=0;index<placed.length;index+=2)outline.push({x:placed[index]/100,y:placed[index+1]/100});
  assert.equal(obstacleInReach({x:1.125,y:1.125},outline),true);
  assert.deepEqual(obstacleChoices(scene.tokens[0]).map(choice=>choice.id),[scene.regions[0].id],"it can be picked up again");
});

test("a forced crawl still moves a carrier only one square per turn",async()=>{
  const {p}=walker(),obstacle=crate();
  await command("pickUpObstacle",p,{regionId:obstacle.id});
  await command("start");Object.assign(scene.tokens[0],{x:100,y:100,width:0.25,height:0.25});
  // Irritant gas or an oil fall sets the pace directly, not through choosePace.
  Object.assign(p.system.pedestrian,{pace:"crawl",prone:true});
  const state={...saved},allowance=phase=>pedestrianAllowance(p.system,{...state,phase});
  assert.equal([1,2,3,4,5].reduce((sum,phase)=>sum+allowance(phase),0)>0.25,true,"each phase alone would allow a square");
  saved.phase=2;
  await command("movePedestrian",p,{dx:1,dy:0});
  saved.phase=4;
  await assert.rejects(command("movePedestrian",p,{dx:1,dy:0}),/No quarter-inch step remains/);
  assert.equal(pedestrianAllowance(p.system,{...saved,phase:4}),0);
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
  assert.equal(game.actors.includes(p),false,"a synthetic actor is not in game.actors");
  const obstacle=crate();
  await command("start");Object.assign(scene.tokens[0],{x:100,y:100,width:0.25,height:0.25});
  assert.ok(saved.participants.includes(p.uuid));
  await command("pickUpObstacle",p,{regionId:obstacle.id});
  await phases(5);
  assert.equal(carryingObstacle(p.system),true);assert.deepEqual(p.system.personalOperation,{});
  // A stale operation is cleared when the next encounter starts.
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
  // The Region was created but the GM's copy was never consumed.
  const set=game.settings.set;game.settings.set=async()=>{throw new Error("disconnected");};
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
  // A pick-up whose Region delete never happened: the original is still there.
  const remove=scene.deleteEmbeddedDocuments;
  await command("pickUpObstacle",p,{regionId:obstacle.id});
  scene.regions.push(obstacle);
  await assert.rejects(command("putDownObstacle",p),/original obstacle Region is still on its scene/);
  assert.equal(scene.regions.length,1);
  scene.regions.splice(0,1);
  // A put-down that placed the Region but kept its copy: nobody else can
  // pick that Region up until the carrier finishes the put-down.
  const set=game.settings.set;game.settings.set=async()=>{throw new Error("disconnected");};
  scene.deleteEmbeddedDocuments=async()=>{};
  await assert.rejects(command("putDownObstacle",p),/must remove one copy/);
  game.settings.set=set;scene.deleteEmbeddedDocuments=remove;
  const placed=scene.regions[0];
  await assert.rejects(command("pickUpObstacle",other,{regionId:placed.id,tokenUuid:scene.tokens[1].uuid}),/last put-down isn't finished/);
  // A misplaced earlier copy is not accepted on retry.
  placed.source.shapes=[rect(700,700,50,50)];
  await assert.rejects(command("putDownObstacle",p),/left a misplaced copy/);
  assert.ok(carriedEntry(p),"the stored copy is kept");
  placed.source.shapes=[rect(88,88,50,50)];
  assert.match(await command("putDownObstacle",p),/already put down/);
  assert.equal(scene.regions.length,1);assert.equal(carriedEntry(p),null);
});

// Every dispatcher action is classified; a new one must be added here, and if
// it uses a weapon, to WEAPON_ACTIONS so the shared carrying guard covers it.
const NOT_WEAPON_USE=new Set(["adjudicateMedical","adjustServiceFunds","applyPersonalExposure","attachBayonet","board","build","buyArmorSpikes","buyPersonal","buyPersonalClip","campaignTransaction","changeBackpack","changePortableKit","changeTripod","changeVest","cleanPersonalVision","collision","conditions","configureGuardPair","configureLink","configureSeat","configureTurret","configureWheelguard","continueSpecial","crash","crew","cycleBladePass","damage","deployEquipmentLink","deployGuardPair","deployTurret","disembark","door","dropProne","elapsePersonalEffects","end","endResponsiveness","finishPedestrianMove","firstAid","hazard","injurePerson","jettisonSidecar","jumpFromVehicle","jumpLanding","loadGrenadeLauncher","magazine","move","movePedestrian","movePersonalStorage","next","operateSearchlight","pedestrianPace","personalCover","pickUp","pickUpObstacle","putDownObstacle","practice","preset","purchaseAccessory","purchaseWeapon","recordCampaign","recordPersonalCharge","recordPersonalPaint","recordTripMass","recoverPerson","refillPersonal","refillPortableExtinguisher","reload","reloadPersonal","reloadTripod","removeCrew","removeEquipment","removePersonal","repair","replaceDisposable","salvage","selectSweepCasualties","service","setNightCombat","skillCheck","skipMovement","speed","standUp","start","startVehicle","startingSkills","stopVehicle","string","transferStock","usePortableExtinguisher","wearFireSuit","wearPersonalArmor","wearPersonalVision","wheel","setupArmorSpikes","setupPersonal","setupPersonalClip","setupTripod","buyTripod","setupTripodMagazine","buyTripodMagazine","improveSkill","installPart","salvageTire","replaceTire","loadPersonalGrenadeLauncher","cancelObstaclePickUp","adoptCarriedObstacle","reconcileObstaclePutDown"]);

test("every weapon command refuses a carrier through the one shared guard",async()=>{
  const services=new URL("../module/services/",import.meta.url);
  const names=new Set();
  for(const file of readdirSync(services).filter(name=>name.endsWith(".mjs"))) {
    const source=readFileSync(new URL(file,services),"utf8");
    for(const match of source.matchAll(/action\s*===?\s*"([A-Za-z]+)"/g))names.add(match[1]);
    for(const match of source.matchAll(/\[((?:"[A-Za-z]+",?)+)\]\.includes\(action\)/g))for(const name of match[1].matchAll(/"([A-Za-z]+)"/g))names.add(name[1]);
  }
  const unclassified=[...names].filter(name=>!WEAPON_ACTIONS.includes(name)&&!NOT_WEAPON_USE.has(name));
  assert.deepEqual(unclassified,[],"classify new dispatcher actions as weapon use or not");
  for(const name of WEAPON_ACTIONS)assert.equal(NOT_WEAPON_USE.has(name),false,name);
  // On foot and aboard a vehicle, each weapon command is refused before
  // anything else, with the same text the sheets show.
  const p=driver("Carrier"),car=vehicle("Car",p);p.system.pedestrian={pace:"stationary"};game.actors.push(p,car);
  token(p,100,100,0);token(car,0,400,0);canvas.scene=scene;
  await command("start");
  p.system.carriedObstacle={id:"scene.crate",name:"Crate"};
  for(const action of WEAPON_ACTIONS)for(const actor of [p,car])
    await assert.rejects(command(action,actor,{person:p.id,itemId:"none"}),error=>error.message===CARRYING_WEAPON_REFUSAL,`${action} by ${actor.name}`);
  // Switching automatic fire off stays allowed.
  const weapon=await gun(car);weapon.system.automatic=true;
  await assert.rejects(command("automatic",car,{person:p.id,itemId:weapon.id}),error=>error.message!==CARRYING_WEAPON_REFUSAL);
  assert.equal(weaponUseRefusal(p.system),CARRYING_WEAPON_REFUSAL);
  p.system.carriedObstacle={};assert.equal(weaponUseRefusal(p.system),null);
});

test("a retried pick-up finishes an interrupted one instead of copying the Region",async()=>{
  const {p}=walker(),obstacle=crate(),other=driver("Helper");other.system.pedestrian={pace:"stationary"};game.actors.push(other);
  const helperFoot=Object.assign(token(other,100,100,0),{width:0.25,height:0.25});
  // The stored copy is saved, then the GM client is lost before the Region is
  // removed and before the copy can be undone.
  const set=game.settings.set,remove=scene.deleteEmbeddedDocuments;let writes=0;
  game.settings.set=async(...args)=>{if(++writes>1)throw new Error("disconnected");return set(...args);};
  scene.deleteEmbeddedDocuments=async()=>{throw new Error("disconnected");};
  await assert.rejects(command("pickUpObstacle",p,{regionId:obstacle.id}),/disconnected; the GM's carried-obstacle record was not cleared, so pick the obstacle up again to finish the pick-up\./);
  game.settings.set=set;scene.deleteEmbeddedDocuments=remove;
  assert.equal(scene.regions.length,1);assert.ok(carriedEntry(p));
  // Nobody else can take that Region, and its carrier can't put a copy down.
  await assert.rejects(command("pickUpObstacle",other,{regionId:obstacle.id,tokenUuid:helperFoot.uuid}),/Another character's pick-up of this obstacle isn't finished/);
  assert.deepEqual(obstacleChoices(helperFoot),[]);
  assert.deepEqual(obstacleChoices(scene.tokens[0]).map(choice=>choice.id),[obstacle.id]);
  await assert.rejects(command("putDownObstacle",p),/original obstacle Region is still on its scene; pick it up again/);
  // The sheet offers to finish it with the pick-up controls.
  const view=obstacleCarryContext({sheetId:"s",person:p,state:{active:false},choices:obstacleChoices(scene.tokens[0]),...carriedStatus(p)}).obstacleCarry;
  assert.deepEqual([view.resuming,view.carrying,view.pickUpUnavailable,view.choices.map(choice=>choice.id)],[true,"",'',[obstacle.id]]);
  assert.match(readFileSync(new URL("../templates/record-sheet.hbs",import.meta.url),"utf8"),/data-obstacle-resume/);
  // Picking it up again finishes the transfer, even during an encounter, and
  // refreshes where it was picked up from.
  await command("start");Object.assign(scene.tokens[0],{x:100,y:100,width:0.25,height:0.25,elevation:12});
  scene.grid.size=200;Object.assign(scene.tokens[0],{x:200,y:200});obstacle.source.shapes=[rect(250,200,100,100)];
  assert.match(await command("pickUpObstacle",p,{regionId:obstacle.id}),/picked up Crate/);
  assert.equal(scene.regions.length,0);assert.equal(Object.keys(game.settings.get("ballistic-asphalt","carriedObstacles")).length,1);
  assert.equal(carryingObstacle(p.system),true);
  assert.deepEqual([carriedEntry(p).from.elevation,carriedEntry(p).from.scale],[12,200]);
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
  await assert.rejects(command("pickUpObstacle",p,{regionId:obstacle.id}),/disconnected/);
  game.settings.set=set;scene.deleteEmbeddedDocuments=remove;
  const id=carriedEntry(p).id;
  // The counter is recreated: same mirrored id, new UUID; the old one is gone.
  const copy=driver("Carrier copy");copy.system.pedestrian={pace:"stationary"};copy.system.carriedObstacle={id,name:"Crate"};
  game.actors.push(copy);scene.tokens[0].actor=copy;documents.delete(p.uuid);
  await assert.rejects(execute({action:"pickUpObstacle",actorUuid:copy.uuid,payload:{regionId:obstacle.id}},owner),/already carrying|isn't finished/);
  const view=obstacleCarryContext({sheetId:"s",person:copy,state:{active:false},choices:[],...carriedStatus(copy,{gm:true})}).obstacleCarry;
  assert.equal(view.resuming,true);assert.deepEqual(view.choices.map(choice=>choice.id),[obstacle.id]);
  assert.match(await command("pickUpObstacle",copy,{regionId:obstacle.id}),/picked up Crate/);
  assert.equal(scene.regions.length,0);assert.equal(carriedEntry(copy).carrier,copy.uuid,"the copy is rebound to the new carrier");
  assert.match(await command("putDownObstacle",copy),/put down Crate/);
  assert.equal(scene.regions.length,1);assert.deepEqual(game.settings.get("ballistic-asphalt","carriedObstacles"),{});
});

test("open character sheets refresh when the carried store or a Region changes",()=>{
  let registration;game.items=new Collection();game.settings.register=(scope,key,options)=>{if(key==="carriedObstacles")registration=options;};
  const p=driver("Carrier");game.actors.push(p);const refreshed=[];
  p.apps.sheet={rendered:true,render:()=>refreshed.push(p.name)};
  registerGameplay();
  registration.onChange();
  for(const action of ["create","update","delete"])hooks[`${action}Region`]();
  assert.deepEqual(refreshed,["Carrier","Carrier","Carrier","Carrier"]);
});

test("the GM takes over an orphaned reservation even when the new counter has no record",async()=>{
  const {p}=walker(),obstacle=crate();
  const set=game.settings.set,remove=scene.deleteEmbeddedDocuments;let writes=0;
  game.settings.set=async(...args)=>{if(++writes>1)throw new Error("disconnected");return set(...args);};
  scene.deleteEmbeddedDocuments=async()=>{throw new Error("disconnected");};
  await assert.rejects(command("pickUpObstacle",p,{regionId:obstacle.id}),/disconnected/);
  game.settings.set=set;scene.deleteEmbeddedDocuments=remove;
  assert.equal(carryingObstacle(p.system),false,"the rollback cleared the mirrored record");
  const copy=driver("Carrier copy");copy.system.pedestrian={pace:"stationary"};
  game.actors.push(copy);scene.tokens[0].actor=copy;documents.delete(p.uuid);
  await assert.rejects(execute({action:"pickUpObstacle",actorUuid:copy.uuid,payload:{regionId:obstacle.id}},owner),/Another character's pick-up of this obstacle isn't finished/);
  assert.match(await command("pickUpObstacle",copy,{regionId:obstacle.id}),/picked up Crate/);
  assert.equal(scene.regions.length,0);assert.equal(Object.values(game.settings.get("ballistic-asphalt","carriedObstacles")).length,1);
  assert.equal(carriedEntry(copy).carrier,copy.uuid);
});

test("an interrupted put-down is only reconciled with a placement on the carrier's own scene",async()=>{
  const {p}=walker(),obstacle=crate();
  await command("pickUpObstacle",p,{regionId:obstacle.id});
  const id=carriedEntry(p).id;
  // Another scene holds a placement of this record, and this scene holds an
  // unrelated Region with the same embedded id.
  const elsewhere=new RegionDocument();elsewhere.id="shared";Object.assign(elsewhere.source,{name:"Crate",shapes:[rect(0,0,50,50)],flags:{"ballistic-asphalt":{terrain:{kind:"obstacle"},placedFrom:id}}});
  const other={id:"other",regions:new Collection(elsewhere)};elsewhere.parent=other;
  const local=region("Local crate",{kind:"obstacle"});local.id="shared";
  game.scenes={contents:[scene,other],get:sceneId=>[scene,other].find(candidate=>candidate.id===sceneId)};
  await assert.rejects(command("putDownObstacle",p),/left a misplaced copy/);
  assert.ok(carriedEntry(p),"the stored copy is kept");
});

test("only the GM's record authorises an obstacle operation; the mirror is display only",async()=>{
  const {p}=walker(),obstacle=crate();
  await command("start");Object.assign(scene.tokens[0],{x:100,y:100,width:0.25,height:0.25});
  // A forged mirror with an expired deadline does nothing but get cleared.
  p.system.personalOperation={kind:"obstacleCarry",action:"pickUp",owner:p.uuid,encounter:saved.id,scene:scene.id,token:scene.tokens[0].id,region:obstacle.id,at:0};
  assert.match(await command("next"),/obstacle handling cancelled; the GM has no record of it/);
  assert.equal(scene.regions.length,1);assert.equal(carryingObstacle(p.system),false);assert.deepEqual(p.system.personalOperation,{});
  // An authorised pick-up: shortening the mirror's deadline changes nothing.
  await command("pickUpObstacle",p,{regionId:obstacle.id});
  assert.equal(obstacleOperation(p).at-obstacleOperation(p).start,5);
  p.system.personalOperation.at=0;
  await command("next");
  assert.equal(scene.regions.length,1,"not completed early");
  // Clearing the mirror neither cancels it nor allows a second operation.
  p.system.personalOperation={};
  await assert.rejects(command("pickUpObstacle",p,{regionId:obstacle.id}),/Finish the pending action before handling an obstacle/);
  const view=obstacleCarryContext({sheetId:"s",person:p,state:saved,choices:obstacleChoices(scene.tokens[0]),...carriedStatus(p)}).obstacleCarry;
  assert.equal(view.pickUpUnavailable,"Finish the pending action before handling an obstacle.","the sheet reads the GM's record too");
  await phases(4);
  assert.equal(carryingObstacle(p.system),true,"completed at the GM's deadline");
  assert.equal(obstacleOperation(p),null);
});

test("the GM sees and can take over orphaned reservations from the sheet, or cancel them",async()=>{
  const {p}=walker(),obstacle=crate();
  const set=game.settings.set,remove=scene.deleteEmbeddedDocuments;let writes=0;
  game.settings.set=async(...args)=>{if(++writes>1)throw new Error("disconnected");return set(...args);};
  scene.deleteEmbeddedDocuments=async()=>{throw new Error("disconnected");};
  await assert.rejects(command("pickUpObstacle",p,{regionId:obstacle.id}),/disconnected/);
  game.settings.set=set;scene.deleteEmbeddedDocuments=remove;
  const copy=driver("Carrier copy");copy.system.pedestrian={pace:"stationary"};
  game.actors.push(copy);scene.tokens[0].actor=copy;documents.delete(p.uuid);
  const foot=scene.tokens[0];
  assert.deepEqual(obstacleChoices(foot),[],"hidden from players");
  assert.deepEqual(obstacleChoices(foot,{gm:true}).map(choice=>choice.id),[obstacle.id],"offered to the GM");
  const status=carriedStatus(copy,{gm:true});
  const entryId=Object.keys(game.settings.get("ballistic-asphalt","carriedObstacles"))[0];
  const view=gm=>obstacleCarryContext({sheetId:"s",person:copy,state:{active:false},choices:obstacleChoices(foot,{gm}),...status,corrections:obstacleCorrections(copy,scene),gm}).obstacleCarry;
  assert.deepEqual(view(true).cancellable,[{entryId,name:"Crate",mode:"cancel"}]);assert.deepEqual(view(false).cancellable,[]);
  assert.match(readFileSync(new URL("../templates/record-sheet.hbs",import.meta.url),"utf8"),/data-action="cancelObstaclePickUp"/);
  // The Region gains behaviors and becomes immovable: it can't be picked up,
  // but the GM can still cancel the reservation, leaving it as it is.
  Object.assign(obstacle.source,{behaviors:[{type:"executeScript"}]});obstacle.source.flags["ballistic-asphalt"].terrain.immovable=true;
  await assert.rejects(command("pickUpObstacle",copy,{regionId:obstacle.id}),/can't be moved/);
  await assert.rejects(execute({action:"cancelObstaclePickUp",actorUuid:copy.uuid,payload:{entryId}},owner),/Only the GM/);
  assert.match(await command("cancelObstaclePickUp",copy,{entryId}),/interrupted pick-up of Crate cancelled; the obstacle stays where it is/);
  assert.deepEqual(game.settings.get("ballistic-asphalt","carriedObstacles"),{});
  assert.equal(scene.regions.length,1);assert.deepEqual(obstacle.source.behaviors,[{type:"executeScript"}]);
  await assert.rejects(command("cancelObstaclePickUp",copy,{entryId}),/No interrupted pick-up/);
});

test("cancelling a carrier's own interrupted pick-up clears its mirrored record and pending operation",async()=>{
  const {p}=walker(),obstacle=crate();
  await command("start");Object.assign(scene.tokens[0],{x:100,y:100,width:0.25,height:0.25});
  await command("pickUpObstacle",p,{regionId:obstacle.id});
  // At the deadline the Region delete is lost and the rollback can't finish.
  const set=game.settings.set,remove=scene.deleteEmbeddedDocuments,update=p.update.bind(p);let writes=0;
  // The first write consumes the operation; the copy is the second.
  game.settings.set=async(...args)=>{if(args[1]==="carriedObstacles"&&++writes>2)throw new Error("disconnected");return set(...args);};
  scene.deleteEmbeddedDocuments=async()=>{throw new Error("disconnected");};
  p.update=async changes=>"system.carriedObstacle" in changes&&!Object.keys(changes["system.carriedObstacle"].value??{}).length?p:update(changes);
  await phases(5).catch(()=>{});
  game.settings.set=set;scene.deleteEmbeddedDocuments=remove;p.update=update;
  assert.ok(carriedEntry(p));assert.equal(carryingObstacle(p.system),true);
  const entryId=carriedEntry(p).id;
  assert.deepEqual(obstacleCorrections(p,scene),[{entryId,name:"Crate",mode:"cancel"}]);
  await command("cancelObstaclePickUp",p,{entryId});
  assert.equal(carryingObstacle(p.system),false);assert.equal(carriedEntry(p),null);assert.equal(obstacleOperation(p),null);
  assert.equal(scene.regions.length,1);
});

test("character sheets refresh when a character's counter moves or is selected",()=>{
  const registered={};globalThis.Hooks={on:(name,callback)=>{(registered[name]??=[]).push(callback);}};
  game.items=new Collection();game.settings.register=()=>{};
  const p=driver("Carrier");game.actors.push(p);const refreshed=[];
  p.apps.sheet={rendered:true,render:()=>refreshed.push(p.name)};
  registerGameplay();
  for(const callback of registered.updateToken)callback({actor:p});
  for(const callback of registered.controlToken)callback({document:{actor:p}});
  for(const callback of registered.updateToken)callback({actor:{type:"vehicle"}});
  for(const callback of [...registered.createToken,...registered.deleteToken])callback({actor:p});
  assert.deepEqual(refreshed,["Carrier","Carrier","Carrier","Carrier"]);
});

test("cancelling by entry id leaves other obstacles and unrelated pending actions alone",async()=>{
  const {p}=walker(),first=crate();
  // p carries a crate picked up on this scene, whose Region is gone.
  await command("pickUpObstacle",p,{regionId:first.id});
  const carried=carriedEntry(p);
  // An orphaned interrupted pick-up elsewhere reuses the same embedded id.
  const other={id:"other",regions:new Collection()};const ghost=new RegionDocument();ghost.id=first.id;ghost.parent=other;Object.assign(ghost.source,{name:"Ghost",shapes:[rect(0,0,50,50)],flags:{"ballistic-asphalt":{terrain:{kind:"obstacle"}}}});other.regions.push(ghost);
  game.scenes={contents:[scene,other],get:id=>[scene,other].find(candidate=>candidate.id===id)};
  const store=game.settings.get("ballistic-asphalt","carriedObstacles");
  store["other.ghost"]={id:"other.ghost",name:"Ghost",carrier:"Actor.gone",region:carried.region,from:{scene:"other",region:first.id,elevation:0,level:null,scale:100}};
  await game.settings.set("ballistic-asphalt","carriedObstacles",store);
  // Only entries reachable from this character's scene are offered, by id.
  assert.deepEqual(obstacleCorrections(p,scene),[]);
  await assert.rejects(command("cancelObstaclePickUp",p,{entryId:"other.ghost"}),/No interrupted pick-up/);
  await assert.rejects(command("cancelObstaclePickUp",p,{entryId:carried.id}),/No interrupted pick-up/);
  assert.deepEqual(carriedEntry(p),carried,"the carried obstacle's copy is untouched");
  // Cancelling an orphan on this scene keeps an unrelated pending put-down.
  scene.regions.push(ghost);ghost.parent=scene;store["other.ghost"].from.scene=scene.id;
  await game.settings.set("ballistic-asphalt","carriedObstacles",store);
  await command("start");Object.assign(scene.tokens[0],{x:100,y:100,width:0.25,height:0.25});
  await command("putDownObstacle",p);
  const pending=obstacleOperation(p);
  assert.match(await command("cancelObstaclePickUp",p,{entryId:"other.ghost"}),/interrupted pick-up of Ghost cancelled/);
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
  assert.equal(obstacleOperation(p).committed,false,"the uncommitted record survived");
  assert.match(await command("next"),/obstacle handling cancelled; its command didn't finish/);
  assert.equal(obstacleOperation(p),null);
  await phases(5);
  assert.equal(scene.regions.length,1);assert.equal(carryingObstacle(p.system),false);
});

test("the GM gives an orphaned carried obstacle to a recreated carrier with no record",async()=>{
  const {p}=walker(),obstacle=crate();
  await command("pickUpObstacle",p,{regionId:obstacle.id});
  const id=carriedEntry(p).id;
  const copy=driver("Carrier copy");copy.system.pedestrian={pace:"stationary"};
  game.actors.push(copy);scene.tokens[0].actor=copy;
  assert.deepEqual(obstacleCorrections(copy,scene),[],"not while the original carrier exists");
  documents.delete(p.uuid);
  assert.deepEqual(obstacleCorrections(copy,scene),[{entryId:id,name:"Crate",mode:"adopt"}]);
  const view=obstacleCarryContext({sheetId:"s",person:copy,state:{active:false},choices:[],...carriedStatus(copy,{gm:true}),corrections:obstacleCorrections(copy,scene),gm:true}).obstacleCarry;
  assert.deepEqual(view.adoptable.map(fix=>fix.entryId),[id]);
  assert.match(readFileSync(new URL("../templates/record-sheet.hbs",import.meta.url),"utf8"),/data-action="adoptCarriedObstacle"/);
  await assert.rejects(execute({action:"adoptCarriedObstacle",actorUuid:copy.uuid,payload:{entryId:id}},owner),/Only the GM/);
  assert.match(await command("adoptCarriedObstacle",copy,{entryId:id}),/now carries Crate/);
  assert.equal(carriedEntry(copy).carrier,copy.uuid);assert.equal(carryingObstacle(copy.system),true);
  assert.deepEqual(obstacleCorrections(copy,scene),[]);
  assert.match(await command("putDownObstacle",copy),/put down Crate/);
  assert.equal(scene.regions.length,1);
});

test("pre-review follow-ups: failed commits restore the character, forged mirrors reach nothing, placed put-downs reconcile at once",async()=>{
  const {p}=walker(),obstacle=crate();
  await command("start");Object.assign(scene.tokens[0],{x:100,y:100,width:0.25,height:0.25});
  // The mirror saves but committing the GM record fails.
  const set=game.settings.set;let writes=0;
  game.settings.set=async(...args)=>{if(args[1]==="carriedObstacles"&&++writes===2)throw new Error("disconnected");return set(...args);};
  await assert.rejects(command("pickUpObstacle",p,{regionId:obstacle.id}),/disconnected/);
  game.settings.set=set;
  assert.deepEqual(p.system.personalOperation,{},"the character's previous (empty) action is restored");assert.equal(obstacleOperation(p),null);
  // Another live character copying p's mirrored id sees no correction for it.
  await command("end");await command("pickUpObstacle",p,{regionId:obstacle.id});
  const twin=driver("Twin");twin.system.pedestrian={pace:"stationary"};twin.system.carriedObstacle={...p.system.carriedObstacle};game.actors.push(twin);
  Object.assign(token(twin,100,100,0),{width:0.25,height:0.25});
  assert.deepEqual(obstacleCorrections(twin,scene),[]);
  await assert.rejects(command("cancelObstaclePickUp",twin,{entryId:carriedEntry(p).id}),/No interrupted pick-up/);
  assert.ok(carriedEntry(p));
  // A put-down that placed its Region but kept the copy reconciles at once,
  // even in an encounter, instead of taking another turn.
  game.settings.set=async(...args)=>{if(args[1]==="carriedObstacles")throw new Error("disconnected");return set(...args);};
  const remove=scene.deleteEmbeddedDocuments;scene.deleteEmbeddedDocuments=async()=>{};
  await assert.rejects(command("putDownObstacle",p),/must remove one copy/);
  game.settings.set=set;scene.deleteEmbeddedDocuments=remove;
  await command("start");Object.assign(scene.tokens[0],{x:100,y:100,width:0.25,height:0.25});
  assert.match(await command("putDownObstacle",p),/already put down/);
  assert.equal(carryingObstacle(p.system),false);assert.equal(scene.regions.filter(region=>region.name!=="Twin").length,1);
});

test("the GM finishes an orphaned put-down, and cancelling removes the reservation and its operation together",async()=>{
  const {p}=walker(),obstacle=crate();
  await command("pickUpObstacle",p,{regionId:obstacle.id});
  const id=carriedEntry(p).id,set=game.settings.set,remove=scene.deleteEmbeddedDocuments;
  game.settings.set=async(...args)=>{if(args[1]==="carriedObstacles")throw new Error("disconnected");return set(...args);};
  scene.deleteEmbeddedDocuments=async()=>{};
  await assert.rejects(command("putDownObstacle",p),/must remove one copy/);
  game.settings.set=set;scene.deleteEmbeddedDocuments=remove;
  // The unlinked carrier is recreated with no record of the obstacle.
  const copy=driver("Carrier copy");copy.system.pedestrian={pace:"stationary"};game.actors.push(copy);scene.tokens[0].actor=copy;documents.delete(p.uuid);
  assert.deepEqual(obstacleCorrections(copy,scene),[{entryId:id,name:"Crate",mode:"reconcile"}]);
  const view=obstacleCarryContext({sheetId:"s",person:copy,state:{active:false},choices:[],...carriedStatus(copy,{gm:true}),corrections:obstacleCorrections(copy,scene),gm:true}).obstacleCarry;
  assert.deepEqual(view.reconcilable.map(fix=>fix.entryId),[id]);
  assert.match(readFileSync(new URL("../templates/record-sheet.hbs",import.meta.url),"utf8"),/data-action="reconcileObstaclePutDown"/);
  await assert.rejects(execute({action:"reconcileObstaclePutDown",actorUuid:copy.uuid,payload:{entryId:id}},owner),/Only the GM/);
  assert.match(await command("reconcileObstaclePutDown",copy,{entryId:id}),/interrupted put-down was finished/);
  assert.deepEqual(game.settings.get("ballistic-asphalt","carriedObstacles"),{});assert.equal(scene.regions.length,1);
  assert.deepEqual(obstacleChoices(scene.tokens[0]).map(choice=>choice.id),[scene.regions[0].id],"the placed obstacle can be picked up again");
  // A cancellation that can't save leaves both the reservation and its operation.
  const store={"r":{id:"r",name:"Crate",carrier:copy.uuid,region:{},from:{scene:scene.id,region:scene.regions[0].id}},[`operation:${copy.uuid}`]:{kind:"obstacleCarry",action:"pickUp",scene:scene.id,region:scene.regions[0].id,committed:true,encounter:"x",at:0}};
  await set("ballistic-asphalt","carriedObstacles",store);
  game.settings.set=async(...args)=>{if(args[1]==="carriedObstacles")throw new Error("disconnected");return set(...args);};
  await assert.rejects(command("cancelObstaclePickUp",copy,{entryId:"r"}),/disconnected/);
  game.settings.set=set;
  assert.deepEqual(Object.keys(game.settings.get("ballistic-asphalt","carriedObstacles")).sort(),["operation:"+copy.uuid,"r"].sort());
  await command("cancelObstaclePickUp",copy,{entryId:"r"});
  assert.deepEqual(game.settings.get("ballistic-asphalt","carriedObstacles"),{},"removed together");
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
  // Inert native values are fine and are what a recreated Region has.
  // Restriction settings, enabled or not, are carried whole and recreated.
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
  await assert.rejects(command("pickUpObstacle",p,{regionId:obstacle.id}),/disconnected/);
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
  // A creation hook reshapes the placed Region: the stored copy is kept.
  const create=scene.createEmbeddedDocuments;
  scene.createEmbeddedDocuments=async(type,records)=>{const made=await create(type,records);made[0].source.shapes=[rect(88,88,30,30)];return made;};
  await assert.rejects(command("putDownObstacle",p),/was not placed on the carrier's square/);
  scene.createEmbeddedDocuments=create;
  assert.equal(scene.regions.length,0);assert.ok(carriedEntry(p));
  // Orphaned put-down with a recreated carrier still mirroring the record.
  const id=carriedEntry(p).id,set=game.settings.set,remove=scene.deleteEmbeddedDocuments;
  game.settings.set=async(...args)=>{if(args[1]==="carriedObstacles")throw new Error("disconnected");return set(...args);};
  scene.deleteEmbeddedDocuments=async()=>{};
  await assert.rejects(command("putDownObstacle",p),/must remove one copy/);
  game.settings.set=set;scene.deleteEmbeddedDocuments=remove;
  const copy=driver("Carrier copy");copy.system.pedestrian={pace:"stationary"};copy.system.carriedObstacle={id,name:"Crate"};
  game.actors.push(copy);scene.tokens[0].actor=copy;documents.delete(p.uuid);
  await command("reconcileObstaclePutDown",copy,{entryId:id});
  assert.equal(carryingObstacle(copy.system),false,"the mirrored record is cleared too");
  // The operation is consumed before it runs. If that write fails, nothing
  // runs, the phase still advances and the operation is tried again later.
  await command("start");Object.assign(scene.tokens[0],{x:100,y:100,width:0.25,height:0.25});
  await command("pickUpObstacle",copy,{regionId:scene.regions[0].id});
  // Only the first removal fails: the same phase must not run it anyway.
  let failing=true;
  game.settings.set=async(...args)=>{if(args[1]==="carriedObstacles"&&failing){failing=false;throw new Error("disconnected");}return set(...args);};
  await phases(4);
  const report=await command("next");
  assert.match(report,/pick-up waits; disconnected, so it is tried again when next checked/);
  assert.doesNotMatch(report,/picked up/);
  assert.equal(saved.phase,1);assert.equal(saved.turn,2);
  assert.equal(carryingObstacle(copy.system),false);assert.equal(scene.regions.length,1);
  game.settings.set=set;
  assert.match(await command("next"),/picked up Crate/);
  assert.equal(obstacleOperation(copy),null);assert.equal(carryingObstacle(copy.system),true);
  assert.equal(Object.keys(game.settings.get("ballistic-asphalt","carriedObstacles")).length,1);
  assert.equal(scene.regions.length,0);
});

test("a cancelled obstacle operation never runs later, even when its mirror cleanup fails",async()=>{
  const {p}=walker(),obstacle=crate();
  await command("start");Object.assign(scene.tokens[0],{x:100,y:100,width:0.25,height:0.25});
  await command("pickUpObstacle",p,{regionId:obstacle.id});
  // Prone at the deadline: cancelled. The mirror cleanup fails too.
  p.system.pedestrian.prone=true;
  const update=p.update.bind(p);
  p.update=async changes=>"system.personalOperation" in changes?p:update(changes);
  await phases(4);
  const report=await command("next");
  p.update=update;
  assert.match(report,/pick-up cancelled; the character is prone\..*it is cleared at the next phase/);
  assert.equal(obstacleOperation(p),null,"consumed before it ran");
  // Standing again does not revive it.
  p.system.pedestrian.prone=false;
  await phases(6);
  assert.equal(carryingObstacle(p.system),false);assert.equal(carriedEntry(p),null);
  assert.equal(scene.regions.length,1);assert.equal(p.system.personalOperation?.kind,undefined);
});

test("placed shapes are compared field by field, and recovery accepts only the stored shape",async()=>{
  const want=[{type:"rectangle",x:10,y:20,width:30,height:40,anchorX:0,anchorY:0,rotation:0,gridBased:false,hole:false}];
  // Reordered keys, an omitted inert field, an extra native default and sub-pixel rounding.
  assert.equal(shapesEquivalent([{hole:false,gridBased:false,rotation:0,anchorY:0,height:40,width:30,y:20.4,x:10,type:"rectangle",radius:0}],want),true);
  assert.equal(shapesEquivalent([{...want[0],hole:true}],want),false);
  assert.equal(shapesEquivalent([{...want[0],width:60}],want),false);
  assert.equal(shapesEquivalent([{...want[0],x:300}],want),false);
  assert.equal(shapesEquivalent([{...want[0],x:300,y:5}],want,{anyPosition:true}),true);
  assert.equal(shapesEquivalent([{...want[0],extra:"set"}],want),false);
  // Anchors and rotation aren't pixels: no tolerance, either way.
  for(const anyPosition of [false,true]) {
    assert.equal(shapesEquivalent([{...want[0],anchorX:1}],want,{anyPosition}),false);
    assert.equal(shapesEquivalent([{...want[0],rotation:1}],want,{anyPosition}),false);
  }
  const poly=[{type:"polygon",points:[0,0,40,0,0,40],gridBased:false,hole:false}];
  assert.equal(shapesEquivalent([{type:"polygon",points:[100,100,140,100,100,141],hole:false}],poly,{anyPosition:true}),true);
  assert.equal(shapesEquivalent([{type:"polygon",points:[100,100,160,100,100,140],hole:false}],poly,{anyPosition:true}),false);
  // A put-down whose creation hook reorders the shape's fields still succeeds.
  const {p}=walker(),obstacle=crate();
  await command("pickUpObstacle",p,{regionId:obstacle.id});
  const create=scene.createEmbeddedDocuments;
  scene.createEmbeddedDocuments=async(type,records)=>{const made=await create(type,records);const [shape]=made[0].source.shapes;made[0].source.shapes=[Object.fromEntries(Object.entries(shape).reverse())];return made;};
  assert.match(await command("putDownObstacle",p),/put down Crate/);
  scene.createEmbeddedDocuments=create;
  // A hook reshapes a placement and its removal fails: neither the carrier's
  // retry nor the GM's reconciliation consumes the stored copy.
  await command("pickUpObstacle",p,{regionId:scene.regions[0].id});
  const id=carriedEntry(p).id,remove=scene.deleteEmbeddedDocuments;
  scene.createEmbeddedDocuments=async(type,records)=>{const made=await create(type,records);made[0].source.shapes=[rect(88,88,30,30)];return made;};
  scene.deleteEmbeddedDocuments=async()=>{};
  await assert.rejects(command("putDownObstacle",p),/must remove it/);
  scene.createEmbeddedDocuments=create;scene.deleteEmbeddedDocuments=remove;
  await assert.rejects(command("putDownObstacle",p),/misplaced copy of this obstacle/);
  assert.ok(carriedEntry(p),"the stored copy is kept");
  const copy=driver("Carrier copy");copy.system.pedestrian={pace:"stationary"};
  game.actors.push(copy);scene.tokens[0].actor=copy;documents.delete(p.uuid);
  assert.deepEqual(obstacleCorrections(copy,scene),[],"no reconcile for a reshaped placement");
  await assert.rejects(command("reconcileObstaclePutDown",copy,{entryId:id}),/No orphaned put-down/);
  // Once the GM removes the misplaced Region, the copy can be given to a character.
  await scene.deleteEmbeddedDocuments("Region",[scene.regions[0].id]);
  assert.deepEqual(obstacleCorrections(copy,scene),[{entryId:id,name:"Crate",mode:"adopt"}]);
});

test("token prompts name the kind of record",()=>{
  assert.equal(NO_OBSTACLE_TOKEN,"Select this character's owned scene token first.");
});

test("a put-down keeps the copy when the placed Region loses configuration",async()=>{
  const {p}=walker(),obstacle=crate();
  obstacle.source.restriction={enabled:true,type:"move",priority:7};
  await command("pickUpObstacle",p,{regionId:obstacle.id});
  const create=scene.createEmbeddedDocuments;
  scene.createEmbeddedDocuments=async(type,records)=>{const made=await create(type,records);made[0].source.restriction={enabled:false};return made;};
  await assert.rejects(command("putDownObstacle",p),/was not placed on the carrier's square/);
  scene.createEmbeddedDocuments=create;
  assert.equal(scene.regions.length,0);assert.ok(carriedEntry(p),"the stored copy is kept");
  // Field order and inert defaults don't count as a change.
  assert.equal(sameSettings({priority:7,type:"move",enabled:true,extra:null},{enabled:true,type:"move",priority:7}),true);
  assert.equal(sameSettings({enabled:false},{enabled:true,type:"move",priority:7}),false);
});

test("a pending put-down only places the obstacle it named",async()=>{
  const {p}=walker(),obstacle=crate();
  await command("pickUpObstacle",p,{regionId:obstacle.id});
  await command("start");
  assert.match(await command("putDownObstacle",p),/putting the obstacle down/);
  // The carried record is swapped for another obstacle before the deadline.
  const store=structuredClone(game.settings.get("ballistic-asphalt","carriedObstacles")),old=carriedEntry(p);
  delete store[old.id];store["other"]={...old,id:"other",name:"Barrel"};
  await game.settings.set("ballistic-asphalt","carriedObstacles",store);p.system.carriedObstacle={id:"other",name:"Barrel"};
  await phases(4);
  assert.match(await command("next"),/put-down cancelled; the character now carries a different obstacle/);
  assert.equal(scene.regions.length,0);assert.equal(carriedEntry(p).id,"other");
});

test("placements can't gain a restriction or spread across floors, even on recovery",()=>{
  const expected={name:"Crate",shapes:[],flags:{"ballistic-asphalt":{terrain:{kind:"obstacle"}}},elevation:{bottom:0,top:10,topInclusive:false},levels:["a"]};
  const region={...structuredClone(expected),levels:["b"]};
  assert.equal(placedConfigMatches(region,expected,{placed:false}),true,"another floor is fine");
  const same=structuredClone(expected);
  assert.equal(placedConfigMatches(same,expected),true,"the unrestricted control matches");
  assert.equal(placedConfigMatches({...same,restriction:{enabled:true}},expected),false,"a copy with no restriction gains none");
  assert.equal(placedConfigMatches({...region,restriction:{enabled:true}},expected,{placed:false}),false);
  assert.equal(placedConfigMatches({...region,elevation:{bottom:0,top:null,topInclusive:false}},expected,{placed:false}),false,"widened elevation");
  assert.equal(placedConfigMatches({...region,elevation:{bottom:5,top:25,topInclusive:false}},expected,{placed:false}),false,"taller span");
  // A carrier without a level places a level-limited copy on none, as placedObstacleData does.
  assert.equal(placedConfigMatches({...region,levels:[]},expected,{placed:false}),true);
  assert.equal(placedConfigMatches({...region,levels:["a","b"]},expected,{placed:false}),false);
  // Level lists as placed: absent stays absent; a list (even empty) becomes at most one level.
  const noLevels={...expected};delete noLevels.levels;
  assert.equal(placedConfigMatches({...region,levels:undefined},noLevels,{placed:false}),true);
  assert.equal(placedConfigMatches(region,noLevels,{placed:false}),false);
  for(const levels of [[],["z"]])assert.equal(placedConfigMatches({...region,levels},{...expected,levels:[]},{placed:false}),true);
  assert.equal(placedConfigMatches({...region,levels:["y","z"]},{...expected,levels:[]},{placed:false}),false);
  // Fractional elevation moved to another floor keeps its span.
  const fractional={...expected,elevation:{bottom:0.1,top:0.3,topInclusive:false}};
  assert.equal(placedConfigMatches({...region,elevation:{bottom:10.1,top:10.3,topInclusive:false}},fractional,{placed:false}),true);
  // Terrain fields the pick-up would refuse are refused at placement too.
  for(const customProperty of [false,0,"",[]]) {
    const added={...same,flags:{"ballistic-asphalt":{terrain:{kind:"obstacle",customProperty}}}};
    assert.equal(placedConfigMatches(added,expected),false);assert.equal(placedConfigMatches(added,expected,{placed:false}),false);
  }
  // Sizes get one pixel even on recovery; only coordinates get two.
  const box=[{type:"rectangle",x:0,y:0,width:10,height:10,anchorX:0,anchorY:0,rotation:0,gridBased:false,hole:false}];
  assert.equal(shapesEquivalent([{...box[0],x:50,width:12}],box,{anyPosition:true}),false);
  assert.equal(shapesEquivalent([{...box[0],x:50,width:11}],box,{anyPosition:true}),true);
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
