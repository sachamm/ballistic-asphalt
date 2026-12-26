// SPDX-License-Identifier: GPL-3.0-only
// Looking for cover in open ground, an optional rule (AADA Atlas 4 p. 54; #15).
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {coverFound,lookAllows,lookLimit} from "../module/rules/open-cover.mjs";
import {pedestrianTarget} from "../module/rules/pedestrians.mjs";
import {foundCover,registerOpenGroundCover} from "../module/services/open-cover.mjs";
import {pedestrianPosture} from "../module/services/terrain-regions.mjs";
import {encounter,openCoverHere} from "../module/services/gameplay.mjs";
import {resetGameplay,driver,token,command,scene,phases} from "./support/gameplay-fixture.mjs";
beforeEach(()=>{resetGameplay();turnOn(true);});

const turnOn=value=>{const settings=game.settings,get=settings.get;settings.get=function(scope,key){return key==="openGroundCover"?value:get.apply(this,arguments);};};
let formulas=[];
const rolls=(total,during=()=>{})=>{formulas=[];globalThis.Roll=class{constructor(formula){this.formula=formula;}async evaluate(){formulas.push(this.formula);during();this.total=total;this.dice=[{results:[{active:true,result:total}]}];return this;}};};
const tokenPose=counter=>({scale:100,length:0.25,width:0.25,pose:{x:counter.x/100+0.125,y:counter.y/100+0.125,rotation:0}});
async function walker(system={}) {
  const p=driver("Walker");p.system.pedestrian={pace:"run",speed:12.5,...system};game.actors.push(p);
  const foot=Object.assign(token(p,400,400,0),{width:0.25,height:0.25});canvas.scene=scene;await command("start");
  return {p,foot,look:care=>command("lookForCover",p,{tokenUuid:foot.uuid,...(care?{care}:{})}),step:(dx=0,dy=1)=>command("movePedestrian",p,{dx,dy,tokenUuid:foot.uuid}),
    fire:()=>pedestrianPosture(foot,{tokenPose}).modifier,search:()=>p.system.pedestrian.search};
}

test("the die: 1-2 nothing, 3-4 -1, 5 -2, 6 and over -4; half and quarter speed in whole squares",()=>{
  assert.deepEqual([1,2,3,4,5,6,7,8].map(coverFound),[0,0,-1,-1,-2,-4,-4,-4]);
  assert.deepEqual(["quick","careful","thorough"].map(care=>lookLimit(care,12.5)),[null,2,1]);assert.deepEqual([lookLimit("careful",25),lookLimit("thorough",25),lookLimit("thorough",7.5)],[5,2,0]);
  assert.throws(()=>lookLimit("hasty",10));
  const data={search:{turn:"e:1",limit:2},movementTurn:"e:1",turnMoved:0.25};
  assert.deepEqual([lookAllows(data,"e:1"),lookAllows({...data,movementTurn:"e:0"},"e:1"),lookAllows(data,"e:2"),lookAllows({},"e:1")],[0.25,0.5,Infinity,Infinity]);
});

test("cover found adds to lying prone, not to a strike or to other cover",()=>{
  const at=(pedestrian,options)=>pedestrianTarget({pedestrian},{found:-2,...options}).modifier;
  assert.deepEqual([at({}),at({prone:true}),at({},{fire:false}),at({prone:true},{fire:false}),at({},{inRubble:true}),at({cover:"rubble"}),at({cover:"peeking"})],[-2,-3,0,-1,-4,-4,-3]);
});

test("the setting is a world setting, off by default, and off refuses the look",async()=>{
  let registered;const {register}=game.settings;game.settings.register=(scope,key,data)=>{registered={key,...data};};
  const changed=()=>{};try{registerOpenGroundCover(changed);}finally{game.settings.register=register;}
  assert.deepEqual([registered.key,registered.scope,registered.config,registered.type,registered.default,registered.onChange],["openGroundCover","world",true,Boolean,false,changed]);
  const f=await walker();turnOn(false);rolls(6);await assert.rejects(f.look(),/this world has it off/);assert.deepEqual([formulas,openCoverHere(f.foot)],[[],null]);
});

test("cover counts in its square until they leave, and one look a turn and a square",async()=>{
  const f=await walker();rolls(5);
  assert.match(await f.look(),/Walker looks for cover: .*; fire at them is at -2 until they leave this square\.$/);
  assert.equal(f.fire(),-2);assert.match(openCoverHere(f.foot).text,/at -2/);await assert.rejects(f.look(),/already looked for cover this turn/);
  await command("pedestrianPace",f.p,{pace:"stationary"});await phases(5);assert.equal(f.fire(),-2,"it lasts");await assert.rejects(f.look(),/in this square. Move first/);
  await command("pedestrianPace",f.p,{pace:"run",speed:12.5});
  for(let phase=0;phase<5&&f.foot.y===400;phase++){try{await f.step();}catch{await phases(1);}}
  assert.equal(f.foot.y,425);assert.equal(f.fire(),0);assert.equal(openCoverHere(f.foot).text,"");
  rolls(2);assert.match(await f.look(),/nothing here/);assert.equal(f.fire(),0);
});

test("cover stops with the setting, on another level, and where rubble counts instead",async()=>{
  const f=await walker();rolls(6);await f.look();assert.equal(f.fire(),-4);
  turnOn(false);assert.equal(f.fire(),0);turnOn(true);
  const level=f.foot.level,saved=f.foot.toObject;f.foot.toObject=()=>({...saved?.call(f.foot,true),level:"upstairs"});assert.equal(f.fire(),0);f.foot.toObject=saved;f.foot.level=level;assert.equal(f.fire(),-4);
  f.p.system.pedestrian.cover="rubble";assert.deepEqual([f.fire(),openCoverHere(f.foot).text],[-4,""]);f.p.system.pedestrian.cover="open";
  assert.match(openCoverHere(f.foot).text,/at -4/);
  scene.grid.distance=0;assert.equal(openCoverHere(f.foot).text,"","a scene that can't be read breaks nothing");assert.equal(openCoverHere(null).text,"");
});

test("a careful look adds to the die and keeps the turn to that speed",async()=>{
  const f=await walker();rolls(5);
  assert.match(await f.look("thorough"),/\+2 for care, total 7; fire at them is at -4.*No more than 0.25 in of movement this turn, 0 in already made/);
  const turn=encounter().turn;let steps=0;
  while(encounter().turn===turn){try{await f.step();steps++;}catch{await phases(1);}}
  assert.equal(steps,1,"one square for the turn");
  steps=0;while(encounter().turn===turn+1){try{await f.step();steps++;}catch{await phases(1);}}
  assert.equal(steps,5,"the limit ends with the turn");
});

test("a look that allows less than they already moved is refused before the roll",async()=>{
  const f=await walker();rolls(6);f.p.system.pedestrian.movementTurn=`${encounter().id}:${encounter().turn}`;f.p.system.pedestrian.turnMoved=0.5;
  await assert.rejects(f.look("thorough"),/already moved 0.5 in this turn, more than the 0.25 in/);assert.deepEqual(formulas,[]);
  assert.match(await f.look("careful"),/No more than 0.5 in of movement this turn, 0.5 in already made/);
});

test("other cover and a climb refuse a look; the GM's cover choice ends what was found",async()=>{
  const f=await walker();rolls(6);await command("personalCover",f.p,{cover:"rubble"});await assert.rejects(f.look(),/already has cover here/);
  await command("personalCover",f.p,{cover:"open"});await f.look();assert.equal(f.fire(),-4);
  f.p.system.pedestrian.climb={encounter:encounter().id,region:"Tower",name:"Tower",height:15,top:15};assert.equal(foundCover(f.foot,{tokenPose}),0,"not from up a climb");
  await assert.rejects(f.look(),/Climb down before looking for cover/);f.p.system.pedestrian.climb=null;
  await command("personalCover",f.p,{cover:"open"});assert.equal(f.fire(),0);await assert.rejects(f.look(),/already looked for cover this turn/);
});

test("a change during the roll or a failed save applies nothing, and a new encounter starts without cover",async()=>{
  const f=await walker();rolls(6,()=>{f.p.system.health.value-=1;});await assert.rejects(f.look(),/Something changed/);assert.equal(f.search()??null,null);
  rolls(6);const update=f.p.update;f.p.update=async()=>undefined;await assert.rejects(f.look(),/could not be saved/);f.p.update=update;assert.equal(f.search()??null,null);
  await f.look();assert.equal(f.fire(),-4);await command("end");await command("start");assert.equal(f.fire(),0);
});
