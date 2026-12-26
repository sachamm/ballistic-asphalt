// SPDX-License-Identifier: GPL-3.0-only
// What else reaches a climber: tripods, personal launchers, searchlights, area sweeps and bursting smoke clouds (#15).
// See docs/rules-sources.md, "A climber's height".
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {PRESETS} from "../module/data/equipment.mjs";
import {activeTripodShield} from "../module/rules/personal-tripods.mjs";
import {encounter} from "../module/services/gameplay.mjs";
import {resetGameplay,driver,vehicle,token,command,scene,phases,roadDrawing} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);

const rolls=total=>{globalThis.Roll=class{constructor(formula){this.formula=formula;}async evaluate(){this.total=total;this.dice=[{results:[{active:true,result:total}]}];return this;}};};
const cloud=(data,x,y,width,height)=>roadDrawing({x,y,rotation:0,shape:{width,height},flags:{"ballistic-asphalt":{hazard:{kind:"smoke",created:1,checked:[],...data}}}});
const TOP=60;
function walker(name,x,y) {
  const p=driver(name);p.system.pedestrian={pace:"stationary"};p.system.bodyArmor={value:20,max:20};game.actors.push(p);
  return {p,foot:Object.assign(token(p,x,y,0),{width:0.25,height:0.25})};
}
// Up a climb of 60 ft where they stand.
const aloft=({p},height,top=TOP)=>{p.system.pedestrian.climb=height?{encounter:encounter().id,region:"Tower",name:"Tower",height,top}:null;};
const modifiers=report=>JSON.parse(/modifiers (\{[^}]*\})/.exec(report)[1]);
const penalty=(report,name)=>modifiers(report)[name]??0;

async function tripodShot({height=0,firer=0,preset="gun",distance=500,smoke=false}={}) {
  resetGameplay();canvas.scene=scene;const shooter=walker("Shooter",400,200+distance),target=walker("Climber",400,200);
  await command("setupTripod",shooter.p,{preset,initialMode:"laidDown"});const tripod=shooter.p.items.at(-1);
  await command("start");if(smoke)cloud({},350,300,150,100);
  aloft(target,height);aloft(shooter,firer);rolls(6);
  return {shooter,target,tripod,fire:()=>command("fireTripod",shooter.p,{itemId:tripod.id,targetUuid:target.foot.uuid,modifier:10})};
}

test("a tripod's range and height penalty count a climber's height, and it fires over smoke at them",async()=>{
  const ground=modifiers(await (await tripodShot()).fire());
  // 30 ft up is two inches, so five inches along is 5.39 to them.
  const high=modifiers(await (await tripodShot({height:30})).fire());
  assert.equal(ground.height,undefined);assert.equal(high.height,-3);assert.ok(high.range<=ground.range);
  const over=await (await tripodShot({height:TOP,smoke:true})).fire(),through=await (await tripodShot({smoke:true})).fire();
  assert.ok(penalty(through,"visibility")<penalty(over,"visibility"));
});

test("a tripod shot at a climber stops at the weapon's range, height included",async()=>{
  for(const [height,reached] of [[0,true],[45,false]]) {
    const f=await tripodShot({height});f.tripod.system.maxRange=5.5;
    if(reached)await f.fire();else await assert.rejects(f.fire(),/maximum range of 5\.5 inches/);
  }
});

test("a tripod works only at the height it was laid down at",async()=>{
  // Left on the ground, by someone now at the top.
  const f=await tripodShot({firer:30}),{shooter,tripod}=f;aloft(shooter,30,30);
  await assert.rejects(f.fire(),/tripod weapon is on the ground, out of reach/);
  await assert.rejects(command("changeTripod",shooter.p,{itemId:tripod.id,mode:"carried"}),/on the ground, out of reach/);
  aloft(shooter,0);await f.fire();
  // Carried up, it can't be set down part of the way, but it can at the top, and it stays there.
  const g=await tripodShot(),own=g.shooter;aloft(own,0);await command("changeTripod",own.p,{itemId:g.tripod.id,mode:"carried"});await phases(5);
  aloft(own,15,30);await assert.rejects(command("changeTripod",own.p,{itemId:g.tripod.id,mode:"laidDown"}),/nowhere to lay/);
  aloft(own,30,30);await command("changeTripod",own.p,{itemId:g.tripod.id,mode:"laidDown"});await phases(5);
  aloft(own,0);await assert.rejects(g.fire(),/30 ft up a climb, out of reach/);
  aloft(own,30,30);assert.equal(modifiers(await g.fire()).height,undefined,"aiming down is not harder");
  // No height is kept after the encounter, for them or for the tripod.
  aloft(own,0);await phases(1);await command("end");await command("changeTripod",own.p,{itemId:g.tripod.id,mode:"carried"});assert.equal(g.tripod.system.wearMode,"carried");
});

test("a tripod's gunshield covers only an operator at its own height",async()=>{
  canvas.scene=scene;const {p}=walker("Operator",400,400);
  await command("setupTripod",p,{preset:"gun",gunshieldArmor:5,initialMode:"laidDown"});const tripod=p.items.at(-1),pose=tripod.system.storagePose;await command("start");
  assert.equal(activeTripodShield(p,pose,encounter()),tripod);aloft({p},30,30);assert.equal(activeTripodShield(p,pose,encounter()),null);
});

test("a laid-down backpack and a grenade on the ground are out of a climber's reach",async()=>{
  canvas.scene=scene;const {p}=walker("Packer",400,400);await command("setupPersonal",p,{preset:"backpack"});const pack=p.items.at(-1);
  await command("start");await command("changeBackpack",p,{itemId:pack.id,mode:"laidDown"});await phases(5);
  aloft({p},30,30);await assert.rejects(command("changeBackpack",p,{itemId:pack.id,mode:"carried"}),/backpack is on the ground, out of reach/);
  aloft({p},15,30);
  const state=encounter(),at={x:4.125,y:4.125};state.grenades=[{id:"live",actor:"Actor.other",scene:scene.id,type:"fragmentation",fuse:"timer",origin:at,target:at,position:at,placed:true,modifiers:{},activatedAt:0,landsAt:0,detonatesAt:1000,status:"landed"}];await game.settings.set("ballistic-asphalt","encounter",state);
  await assert.rejects(command("pickUpGrenade",p,{grenadeId:"live",x:6,y:6}),/on the ground, out of reach from up a climb/);
  aloft({p},0);await command("changeBackpack",p,{itemId:pack.id,mode:"carried"});assert.equal(pack.system.wearMode,"carried");await phases(5);
  // Carried up, it is laid down only at the top, and stays there.
  const lay=mode=>command("changeBackpack",p,{itemId:pack.id,mode});
  aloft({p},15,30);await assert.rejects(lay("laidDown"),/nowhere to lay/);aloft({p},30,30);await lay("laidDown");await phases(5);
  aloft({p},0);await assert.rejects(lay("carried"),/backpack is 30 ft up a climb/);aloft({p},30,30);await lay("carried");assert.equal(pack.system.wearMode,"carried");
});

test("a climber's grenade launcher counts the drop to its target in the range",async()=>{
  const shot=async(height,y)=>{
    resetGameplay();canvas.scene=scene;const {p}=walker("Launcher",400,400);await command("setupPersonal",p,{preset:"grenadeLauncher"});const item=p.items.at(-1);
    await command("loadPersonalGrenadeLauncher",p,{itemId:item.id,rounds:["fragmentation"]});await command("start");aloft({p},height);
    await command("firePersonalGrenadeLauncher",p,{itemId:item.id,x:4.125,y});return encounter().grenades.at(-1);
  };
  // Half an inch away is point-blank from the ground, and two inches and a bit from 30 ft up.
  const low=await shot(0,4.625),high=await shot(30,4.625);assert.deepEqual([low.modifiers.range,high.modifiers.range,high.placed],[4,0,false]);
  await shot(0,24);await assert.rejects(shot(TOP,24),/maximum range of 20 inches/);
});

test("a searchlight's beam goes up to a climber: over smoke, at the longer range and the higher angle",async()=>{
  const track=async(height,smoke=false)=>{
    resetGameplay();canvas.scene=scene;const p=driver("Spotter"),car=vehicle("Lamp car",p);game.actors.push(p,car);token(car,375,900,0);const target=walker("Climber",400,200);
    await command("preset",car,{preset:"searchlight"});const lamp=car.items.at(-1);await command("setNightCombat",null,{enabled:true});await command("start");
    if(smoke)cloud({},350,350,150,100);aloft(target,height);
    return modifiers(await command("operateSearchlight",car,{itemId:lamp.id,mode:"track",person:p.id,targetUuid:target.foot.uuid}));
  };
  const ground=await track(0),high=await track(TOP);assert.equal(ground.height,undefined);assert.ok(high.height<0);assert.ok(high.range<ground.range);
  assert.ok((await track(0,true)).visibility<ground.visibility);assert.equal((await track(TOP,true)).visibility,high.visibility);
});

test("an area sweep takes each person at their own height, and refuses one it can't be raised to",async()=>{
  const sweep=async (heights,modifier=10)=>{
    resetGameplay();canvas.scene=scene;const p=driver("Gunner"),car=vehicle("Gun car",p);await car.createEmbeddedDocuments("Item",[structuredClone(PRESETS.gun)]);game.actors.push(p,car);token(car,375,900,0);
    const people=heights.map((height,index)=>walker(`Climber ${index}`,400+index*50,200));await command("start");people.forEach((person,index)=>aloft(person,heights[index]));rolls(7);
    return command("areaSweep",car,{itemId:car.items.at(-1).id,targetUuids:people.map(({foot})=>foot.uuid),modifier});
  };
  // On a 7 the one on the ground is hit with +2 or more, and the one 30 ft up needs 3 more.
  const hits=async(...args)=>Number(/(\d)\/2 hits/.exec(await sweep(...args))?.[1]??0);
  assert.deepEqual([await hits([0,0],1),await hits([0,0],2),await hits([0,30],4),await hits([0,30],5)],[0,2,1,2]);
  await assert.rejects(sweep([0,300]),/raised|elevat|steep|angle/i);
});

test("a bursting smoke cloud gives a climber two dice inside it, one die just above it and none far above",async()=>{
  for(const [height,formula] of [[7.5,"2d6"],[11.25,"1d6"],[37.5,"1d6"],[41.25,null]]) {
    resetGameplay();canvas.scene=scene;const f=walker("Climber",400,400);await command("start");const now=encounter();
    // The bomb was laid earlier and is due at the end of this phase.
    cloud({cloudBomb:{encounter:now.id,bursts:0}},350,300,100,200);aloft(f,height);
    const report=await phases(1);assert.match(report,/smoke cloud bursts/);
    const got=/Climber: (?:in the cloud|near it), (\dd6)/.exec(report)?.[1]??null;assert.equal(got,formula,`${height} ft: ${report}`);
  }
});
