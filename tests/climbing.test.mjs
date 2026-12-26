// SPDX-License-Identifier: GPL-3.0-only
// Climbing in an encounter (house rule: Sacha, 2026-12-25; #15).
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {climbFall,climbOutcome} from "../module/rules/climbing.mjs";
import {terrainRegionData} from "../module/rules/terrain-scene.mjs";
import {describeTerrain,terrainFormData,terrainFormValues} from "../module/sheets/terrain-region-form.mjs";
import {pedestrianControlsContext} from "../module/sheets/pedestrian-availability.mjs";
import {encounter,execute} from "../module/services/gameplay.mjs";
import {resetGameplay,driver,vehicle,token,command,scene,owner,phases,RegionDocument} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);

test("a success climbs 3.75 ft, up to the top or down to the ground",()=>{
  const go=(direction,height,top=15)=>climbOutcome({direction,dice:9,level:0,modifier:-1,height,top}).height;
  assert.deepEqual([go("up",0),go("up",11.25),go("up",7.5,10),go("down",15),go("down",3.75),go("down",2.5,10)],[3.75,15,10,11.25,0,0]);
});
test("a failure falls only from a height, on a miss by 5 or more or a natural 2",()=>{
  const go=(dice,modifier,height=7.5,level=0)=>{const {falls,height:left}=climbOutcome({direction:"up",dice,level,modifier,height,top:15});return [falls,left];};
  assert.deepEqual(go(6,-3),[false,7.5]);assert.deepEqual(go(5,-3),[true,0]);assert.deepEqual(go(2,0,7.5,9),[true,0]);assert.deepEqual(go(3,-5,0),[false,0]);
});
test("a fall counts as jumping at its landing speed",()=>{
  assert.deepEqual([3.75,7.5,11.25,15,30].map(feet=>climbFall(feet).formula),["","1d6-4","1d6-4","1d6-2","1d6"]);
});
test("the map holds the height beside the grade",()=>{
  for(const saved of [{kind:"climb",climb:"tree",climbFeet:15},{kind:"fixedObstacle",dp:20,climb:"fence",climbFeet:7.5},{kind:"climb",climb:"tree"}]){assert.deepEqual(terrainRegionData(saved),saved);assert.deepEqual(terrainFormData(terrainFormValues(saved)),saved);}
  assert.throws(()=>terrainRegionData({kind:"fixedObstacle",dp:20,climbFeet:15}),/needs a climb grade/);
  for(const climbFeet of [0,-5,NaN,2000])assert.throws(()=>terrainRegionData({kind:"climb",climb:"tree",climbFeet}),RangeError);
  assert.equal(describeTerrain({kind:"climb",climb:"tree",climbFeet:15}),"Something to climb, Tree, -1, 15 ft high");
});

let rolled;
const rolls=(...totals)=>{rolled=[];globalThis.Roll=class{constructor(formula){this.formula=formula;}async evaluate(){rolled.push(this.formula);this.total=totals.length>1?totals.shift():totals[0];this.dice=[{results:[{active:true,result:this.total}]}];return this;}};};
const mark=(name,terrain,x,y,size=50)=>{const region=new RegionDocument();region.id=name;region.name=name;Object.assign(region.source,{_id:name,name,shapes:[{type:"rectangle",x,y,width:size,height:size,anchorX:0,anchorY:0,rotation:0,gridBased:false,hole:false}],flags:{"ballistic-asphalt":{terrain}}});scene.regions.push(region);return region;};
async function climber({terrain={kind:"climb",climb:"building3",climbFeet:15},system={}}={}) {
  const p=driver("Climber");p.system.pedestrian={pace:"run",speed:12.5};p.system.campaign={general:0,funds:0,months:0,skillPoints:[],skills:[{key:"climbing",level:2}],log:[]};Object.assign(p.system,system);
  game.actors.push(p);const foot=token(p,400,400,0);foot.width=foot.height=0.25;canvas.scene=scene;
  const region=terrain&&mark("Tower",terrain,425,400);await command("start");Object.assign(foot,{x:400,y:400});
  const act=(direction,user=owner)=>execute({action:"climb",actorUuid:p.uuid,payload:{direction,phase:`${encounter().id}:${encounter().turn}:${encounter().phase}`}},user);
  return {p,foot,region,act,height:()=>p.system.pedestrian.climb?.height??0,aloft:height=>{p.system.pedestrian.climb={encounter:encounter().id,region:"Tower",name:"Tower",height,top:15};}};
}

test("the example: three climbs, then a fall from 11.25 ft that costs a point",async()=>{
  const f=await climber();
  for(const [dice,height] of [[9,3.75],[8,7.5],[10,11.25]]) {
    rolls(dice);assert.match(await f.act("up"),new RegExp(`success; now ${height} of 15 ft up\\. No further movement or firing`));assert.equal(f.height(),height);await phases(5);
  }
  rolls(3,1);assert.match(await f.act("up"),/total 2, failure; falls 11\.25 ft and lands prone; .*1 damage/);
  assert.deepEqual(rolled,["2d6","1d6-4"]);assert.equal(f.p.system.health.value,2);assert.equal(f.p.system.pedestrian.prone,true);assert.equal(f.p.system.pedestrian.climb,null);
  assert.equal(encounter().pending.length,0);await phases(5);await assert.rejects(f.act("up"),/Stand up before climbing/);
});

test("one check is the turn's whole move and its firing action",async()=>{
  const f=await climber();rolls(9);await f.act("up");
  assert.equal(f.p.system.lastFired,`${encounter().id}:${encounter().turn}`);await assert.rejects(f.act("up"),/already used this turn's firing action/);
  await phases(5);const g=f.p.system.pedestrian;g.climb=null;rolls(9);
  await command("movePedestrian",f.p,{dx:0,dy:1,tokenUuid:f.foot.uuid});await assert.rejects(f.act("up"),/whole turn's movement/);assert.equal(rolled.length,0);
});

test("a small miss is no progress, and from the ground nobody falls",async()=>{
  const f=await climber();rolls(2);assert.match(await f.act("up"),/no progress, still on the ground/);assert.equal(f.p.system.pedestrian.prone??false,false);
  await phases(5);f.aloft(7.5);rolls(7);assert.match(await f.act("up"),/no progress, still 7\.5 of 15 ft up/);assert.equal(f.height(),7.5);
});

test("a fall from 3.75 ft hurts nobody but lands them prone",async()=>{
  const f=await climber();f.aloft(3.75);rolls(2);
  assert.match(await f.act("up"),/falls 3\.75 ft and lands prone; no injury/);assert.deepEqual(rolled,["2d6"]);assert.equal(f.p.system.health.value,3);assert.equal(f.p.system.pedestrian.prone,true);
});

test("body armor doesn't help in a fall and impact armor halves it",async()=>{
  const plain=await climber({system:{bodyArmor:{value:6,max:6}}});plain.aloft(15-3.75);rolls(2,2);await plain.act("up");
  assert.deepEqual([plain.p.system.health.value,plain.p.system.bodyArmor.value],[1,6]);
  resetGameplay();const padded=await climber({system:{bodyArmor:{value:6,max:6},bodyArmorType:"impact"}});padded.aloft(11.25);rolls(2,2);await padded.act("up");
  assert.deepEqual([padded.p.system.health.value,padded.p.system.bodyArmor.value],[3,5]);
});

test("part of the way up only climbing moves them; at the top they stay on it",async()=>{
  const f=await climber();f.aloft(7.5);
  for(const [action,payload] of [["movePedestrian",{dx:0,dy:1,tokenUuid:f.foot.uuid}],["dropProne",{}]])await assert.rejects(command(action,f.p,payload),/7\.5 of 15 ft up Tower; climb down first/);
  f.aloft(15);await assert.rejects(command("movePedestrian",f.p,{dx:-1,dy:0,tokenUuid:f.foot.uuid}),/That step leaves Tower/);
  assert.match(await command("movePedestrian",f.p,{dx:1,dy:0,tokenUuid:f.foot.uuid}),/nothing on the ground is checked/);assert.equal(f.height(),15);assert.equal(f.foot.x,425);
  await command("finishPedestrianMove",f.p);await phases(1);await command("pedestrianPace",f.p,{pace:"stationary"});await phases(4);await assert.rejects(f.act("up"),/Already at the top/);rolls(9);assert.match(await f.act("down"),/now 11\.25 of 15 ft up/);
  await phases(5);f.aloft(3.75);assert.match(await f.act("down"),/back on the ground/);assert.equal(f.p.system.pedestrian.climb,null);await assert.rejects(f.act("down"),/firing action/);
});

test("nothing is rolled without a grade and a height on the map",async()=>{
  rolls(9);const none=await climber({terrain:null});await assert.rejects(none.act("up"),/nothing with a climb grade here\. The GM sets/);await assert.rejects(none.act("down"),/on the ground/);
  resetGameplay();rolls(9);const flat=await climber({terrain:{kind:"climb",climb:"tree"}});await assert.rejects(flat.act("up"),/Tower has no height/);
  resetGameplay();rolls(9);const two=await climber();mark("Shed",{kind:"fixedObstacle",dp:20,climb:"building3",climbFeet:7.5},350,400);await assert.rejects(two.act("up"),/different grades or heights \(Tower, Shed\)/);
  two.aloft(7.5);assert.match(await two.act("up"),/Tower.*now 11\.25/,"a climb under way stays on its own object");assert.equal(rolled.length,1);
});

test("only the GM puts a climber on the ground, awake or not, without a roll",async()=>{
  const f=await climber();f.aloft(7.5);f.p.system.health.value=0;rolls(9);
  await assert.rejects(f.act("ground"),/Only the GM/);assert.match(await f.act("ground",game.user),/put on the ground by the GM, from 7\.5 of 15 ft/);
  assert.equal(f.height(),0);assert.equal(rolled.length,0);await assert.rejects(f.act("ground",game.user),/on the ground/);
});

test("a height counts only in its own encounter, and the sheet shows it",async()=>{
  const f=await climber();f.aloft(7.5);const view=()=>pedestrianControlsContext({sheetId:"s",person:f.p,state:encounter()});
  assert.equal(view().pedestrianClimb,"7.5 of 15 ft up Tower.");assert.match(view().pedestrianHelp.step.text,/climb down first/);
  f.p.system.pedestrian.climb.encounter="old";assert.equal(view().pedestrianClimb,"");assert.equal(view().pedestrianHelp.step.text,"");
});

test("a change during the roll applies nothing, and a failed save leaves the turn unspent",async()=>{
  const f=await climber();globalThis.Roll=class{constructor(formula){this.formula=formula;}async evaluate(){f.p.system.health.value=2;this.total=9;this.dice=[];return this;}};
  await assert.rejects(f.act("up"),/changed while this climb was rolled; nothing was applied/);assert.equal(f.height(),0);
  f.p.system.health.value=3;rolls(9);const update=f.p.update;f.p.update=async()=>{throw new Error("offline");};await assert.rejects(f.act("up"),/could not be saved; nothing was applied/);f.p.update=update;
  assert.notEqual(f.p.system.lastFired,`${encounter().id}:${encounter().turn}`);await f.act("up");assert.equal(f.height(),3.75);
});

test("while another hit is unfinished the fall's injury waits behind it",async()=>{
  const f=await climber();f.aloft(11.25);const state=encounter();state.pending=[{actorUuid:f.p.uuid,amount:0,dice:[]}];state.hitStarted="started";await game.settings.set("ballistic-asphalt","encounter",state);
  rolls(2,2);assert.match(await f.act("up"),/another hit is unfinished, so this one applies at phase end/);assert.equal(encounter().pending.length,2);assert.equal(f.p.system.health.value,3);
});

test("a runner on the ground is stopped by a climber, not in collision with them",async()=>{
  const f=await climber();f.aloft(7.5);const r=driver("Runner");r.system.pedestrian={pace:"run",speed:12.5};game.actors.push(r);
  const foot=token(r,400,425,0);foot.width=foot.height=0.25;const state=encounter();state.participants.push(r.uuid);await game.settings.set("ballistic-asphalt","encounter",state);rolls(6);
  await assert.rejects(command("movePedestrian",r,{dx:0,dy:-1,tokenUuid:foot.uuid}),/The step enters Climber/);assert.equal(f.p.system.health.value,3);
});

test("a vehicle's path past a climber is reported for the GM, not applied",async()=>{
  const f=await climber();f.aloft(7.5);const p=driver("Pilot"),car=vehicle("Car",p);game.actors.push(p,car);
  const counter=token(car,385,500,0),state=encounter();state.participants.push(car.uuid);await game.settings.set("ballistic-asphalt","encounter",state);car.system.speed=50;f.p.system.pedestrian.pace="stationary";scene.regions.length=0;
  assert.match(await command("move",car,{kind:"straight",distance:1,tokenUuid:counter.uuid}),/crosses someone 7\.5 of 15 ft up Tower; not applied/);assert.equal(f.p.system.health.value,3);
});

test("at the top the ground below is ignored, and a joined object of the same height carries on",async()=>{
  const f=await climber();mark("Lake",{kind:"water",depthFeet:9},300,300,400);mark("Gully",{kind:"ditch",widthFeet:9,hasRamp:false},390,390,45);mark("Heap",{kind:"rubble"},420,390,60);
  mark("Annex",{kind:"climb",climb:"fence",climbFeet:15},475,400);f.aloft(15);f.foot.x=425;
  const steps=async count=>{for(let done=0;done<count;){const before=f.foot.x;try{assert.doesNotMatch(await command("movePedestrian",f.p,{dx:1,dy:0,tokenUuid:f.foot.uuid}),/half speed|rubble|climbed out/);}catch(error){if(!/No quarter-inch step/.test(error.message))throw error;await phases(1);}if(f.foot.x!==before)done++;}};
  await steps(3);assert.equal(f.foot.x,500);assert.equal(f.p.system.pedestrian.climb.name,"Annex");assert.equal(f.height(),15);
});

test("a map height lowered below the climber still reads sensibly",async()=>{
  const f=await climber();f.aloft(11.25);f.region.source.flags["ballistic-asphalt"].terrain.climbFeet=7.5;rolls(7);
  assert.match(await f.act("down"),/no progress/);assert.equal(f.p.system.pedestrian.climb.top,11.25);
});
