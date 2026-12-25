// SPDX-License-Identifier: GPL-3.0-only
// #19 slice 1: concussion grenades (Classic 2014 p. 35). One point of damage
// to pedestrians and exposed cyclists within 1"; a d6 effect roll for people
// within 2"; intact vehicle armor protects occupants; a solid object between
// adds 5. Cases this slice leaves to the GM are reported, never immune.
import {test,describe,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {concussionExposure,concussionOutcome} from "../module/rules/concussion-grenade.mjs";
import {resolveGrenades} from "../module/services/grenades.mjs";
import {PERSONAL_PRESETS} from "../module/data/personal-equipment.mjs";
import {resetGameplay,driver,vehicle,token,command,phases,scene,saved} from "./support/gameplay-fixture.mjs";

test("the rule: who a concussion reaches, and how",()=>{
  assert.deepEqual(concussionExposure({kind:"onFoot",distance:0.6}),{status:"exposed",injury:1,cover:"open"});
  assert.deepEqual(concussionExposure({kind:"onFoot",distance:1+4e-16}),{status:"exposed",injury:1,cover:"open"},"the 1-inch edge");
  assert.deepEqual(concussionExposure({kind:"onFoot",distance:1.5}),{status:"exposed",injury:0,cover:"open"});
  assert.deepEqual(concussionExposure({kind:"onFoot",distance:0.5,cover:"solid"}),{status:"exposed",injury:0,cover:"solid"},"no injury behind solid cover");
  assert.deepEqual(concussionExposure({kind:"rider",distance:2}),{status:"exposed",injury:0,cover:"open"});
  assert.equal(concussionExposure({kind:"onFoot",distance:2.01}).status,"clear");
  assert.deepEqual(concussionExposure({kind:"onFoot",distance:1,cover:"unresolved"}),{status:"gm",reason:"cover"});
  assert.deepEqual(concussionExposure({kind:"occupant",distance:0.5,armor:"intact"}),{status:"clear",reason:"intact armor"});
  assert.deepEqual(concussionExposure({kind:"occupant",distance:0.5,armor:"breached"}),{status:"gm",reason:"breached armor"});
  assert.deepEqual(concussionExposure({kind:"occupant",distance:0.5,armor:"unknown"}),{status:"gm",reason:"unknown armor"});
  assert.deepEqual(concussionExposure({kind:"inside",distance:0}),{status:"exposed",injury:1,cover:"open"});
  for(const bad of [{kind:"crew",distance:1},{kind:"onFoot",distance:-1},{kind:"onFoot",distance:1,cover:"window"},{kind:"occupant",distance:1,armor:"thin"}])assert.throws(()=>concussionExposure(bad),RangeError);
});

test("the rule: the p. 35 effect table in phases, with +5 for solid cover",()=>{
  const open={status:"exposed",injury:0,cover:"open"},solid={...open,cover:"solid"};
  const seconds=effects=>Object.fromEntries(Object.entries(effects).filter(([,v])=>v>0).map(([k,v])=>[k,v/5]));
  assert.deepEqual(seconds(concussionOutcome(open,1)),{unconscious:600});
  assert.deepEqual(seconds(concussionOutcome(open,2)),{unconscious:600});
  assert.deepEqual(seconds(concussionOutcome(open,3)),{unconscious:60,stunned:180});
  assert.deepEqual(seconds(concussionOutcome(open,4)),{unconscious:10,stunned:130});
  assert.deepEqual(seconds(concussionOutcome(open,5)),{stunned:30});
  assert.deepEqual(seconds(concussionOutcome(open,6)),{stunned:10});
  assert.deepEqual(seconds(concussionOutcome(solid,1)),{stunned:10},"1 + 5 = 6");
  assert.deepEqual(seconds(concussionOutcome(solid,2)),{},"7 or more: no effect");
  assert.throws(()=>concussionOutcome({status:"gm",reason:"cover"},3),RangeError);
  assert.throws(()=>concussionOutcome(open,7),RangeError);
});

test("the concussion charge is a Classic p. 35 preset at $40",()=>{
  const {grenadeType,cost,ge,kind}=PERSONAL_PRESETS.concussionGrenade.system;
  assert.deepEqual({grenadeType,cost,ge,kind},{grenadeType:"concussion",cost:40,ge:1,kind:"personalGrenade"});
  assert.equal(PERSONAL_PRESETS.concussionGrenade.flags["ballistic-asphalt"].source.page,35);
});

// ---- Through the real commands --------------------------------------------
// The fixture's grid is 100 px to the inch and every die rolls 3. A
// grenadier (counter centre 1.25, 3.5 in) throws an impact concussion grenade
// into the next square, at (1.25, 3.75); it goes off on landing.
function walker(name,x,y,pedestrian={}) {
  const person=driver(name);person.system.pedestrian={pace:"stationary",...pedestrian};game.actors.push(person);token(person,x,y,0);return person;
}
async function grenadier({count=1}={}) {
  const g=walker("Grenadier",100,300);g.system.bodyArmor={value:100,max:100};canvas.scene=scene;
  for(let i=0;i<count;i++)await command("setupPersonal",g,{preset:"concussionGrenade",impactFuse:true});
  return {g,item:()=>g.items.find(entry=>entry.system.kind==="personalGrenade")};
}
const throwIt=(g,item)=>command("throwGrenade",g,{itemId:item.id,x:1.25,y:3.75});
const clocks=person=>({unconscious:person.system.personalEffects?.unconscious??0,stunned:person.system.personalEffects?.stunned??0});

describe("through the real commands",()=>{
  beforeEach(resetGameplay);
  test("people on foot: 1 point within 1\", the effect roll within 2\", +5 behind a wall, the GM's peeking cover reported",async()=>{
    const {g,item}=await grenadier();
    const near=walker("Near",100,400),mid=walker("Mid",200,450),far=walker("Far",600,300),peek=walker("Peeker",150,250,{cover:"peeking"});
    const walled=walker("Walled",-100,300),safe=walker("Safe",200,350,{cover:"safe"});
    scene.walls={contents:[{id:"w1",move:20,sight:20,door:0,ds:0,c:[0,0,0,1000],levels:[]}]};
    await command("start");
    const report=await throwIt(g,item());
    assert.match(report,/concussion grenade: Grenadier: 1 personal damage queued; effect 1d6 \[3\] = 3: unconscious 60 s, stunned 180 s/);
    assert.match(report,/Near: 1 personal damage queued; effect 1d6 \[3\] = 3: unconscious 60 s, stunned 180 s/);
    assert.match(report,/Mid: effect 1d6 \[3\] = 3: unconscious 60 s, stunned 180 s/);
    assert.match(report,/Walled: effect 1d6 \[3\] = 3 \+5 for solid cover: no effect/);
    assert.match(report,/Safe: effect 1d6 \[3\] = 3 \+5 for solid cover: no effect/,"the GM's safe cover is a solid object");
    assert.ok(saved.pending.every(hit=>hit.actorUuid!==safe.uuid));
    assert.match(report,/GM resolves \(p\. 35, 1d6 each, the 1 point within 1"\): Peeker \(the GM's peeking cover\)/);
    assert.doesNotMatch(report,/Far/);
    assert.deepEqual(saved.pending.map(hit=>[game.actors.find(a=>a.uuid===hit.actorUuid).name,hit.amount??null,hit.personalEffects?hit.effectRoll:null]),[["Grenadier",1,null],["Grenadier",null,3],["Near",1,null],["Near",null,3],["Mid",null,3]]);
    const advanced=await command("next");
    assert.match(advanced,/Near: concussion grenade, effect 1d6 3; Unconsciousness 60 seconds, Controls disabled 180 seconds; health DP unchanged/);
    // Applied with one extra phase, then ticked once by the advance.
    assert.deepEqual(clocks(near),{unconscious:300,stunned:900});
    assert.deepEqual(clocks(mid),{unconscious:300,stunned:900});
    assert.deepEqual(clocks(walled),{unconscious:0,stunned:0});
    assert.deepEqual(clocks(far),{unconscious:0,stunned:0});
    assert.deepEqual(clocks(peek),{unconscious:0,stunned:0},"reported for the GM, not applied");
    assert.equal(near.system.health.value,2,"the 1 point");
    assert.equal(mid.system.health.value,3);
    assert.equal(g.system.bodyArmor.value,99,"body armor takes the 1 point");
    assert.equal(near.system.pedestrian.prone,true,"an unconscious pedestrian falls");
    assert.equal(saved.pending.length,0);
  });

  test("an effect write that saved is applied once; a cancelled one stays pending",async()=>{
    const {g,item}=await grenadier();
    const near=walker("Near",100,400);
    await command("start");await throwIt(g,item());
    const original=near.update.bind(near);
    near.update=async update=>"system.personalEffects" in update?undefined:original(update);
    await assert.rejects(command("next"),/Near's concussion grenade effects was cancelled before it saved/);
    assert.deepEqual(clocks(near),{unconscious:0,stunned:0});
    assert.ok(saved.pending.some(hit=>hit.actorUuid===near.uuid&&hit.personalEffects));
    near.update=async update=>{const result=await original(update);if("system.personalEffects" in update)throw new Error("render hook failed");return result;};
    await assert.rejects(command("next"),/render hook failed/);
    assert.deepEqual(clocks(near),{unconscious:301,stunned:901},"written, not yet ticked");
    near.update=original;
    assert.match(await command("next"),/Near: concussion grenade effects from this hit already applied/);
    assert.deepEqual(clocks(near),{unconscious:300,stunned:900});
    assert.equal(saved.pending.length,0);
  });

  async function carBeside({breached=false}={}) {
    const {g,item}=await grenadier();
    const q=driver("Occupant");q.system.onFoot=false;const car=vehicle("Car",q);q.system.seatedVehicle=car.uuid;game.actors.push(q,car);
    token(car,250,300,0);
    // The car faces north; the blast is on its left.
    if(breached)car.system.armor.left={...car.system.armor.left,value:0,metal:0};
    await command("start");
    return {report:await throwIt(g,item()),q};
  }
  test("occupants behind intact armor facing the blast are safe",async()=>{
    const {report,q}=await carBeside();
    assert.doesNotMatch(report,/Occupant/);
    assert.ok(saved.pending.every(hit=>hit.actorUuid!==q.uuid));
  });
  test("an occupant whose armor facing the blast is breached goes to the GM, not to immunity",async()=>{
    const {report,q}=await carBeside({breached:true});
    assert.match(report,/GM resolves .*Occupant \(the vehicle's armor facing the blast is breached\)/);
    assert.ok(saved.pending.every(hit=>hit.actorUuid!==q.uuid));
  });
});

test("a concussion grenade dropped inside a vehicle exposes every occupant with no cover, and the 1 point",async()=>{
  resetGameplay();
  const p=driver("Thrower"),a=vehicle("Grenade car",p),o=driver("Gunner");
  for(const person of [p,o]){person.system.onFoot=false;person.system.seatedVehicle=a.uuid;}
  a.system.crew.push({actorId:o.id,role:"gunner"});
  game.actors.push(p,a,o);token(a,400,400,0);canvas.scene=scene;
  await command("setupPersonal",p,{preset:"concussionGrenade",impactFuse:true});
  await command("start");
  const BaseRoll=Roll;
  globalThis.Roll=class extends BaseRoll{async evaluate(){await super.evaluate();if(this.formula==="2d6"){this.total=2;this.dice=[{results:[{result:1,active:true},{result:1,active:true}]}];}return this;}};
  let report;
  try{await command("throwGrenade",p,{itemId:p.items.at(-1).id,x:2.25,y:4.5,firingSide:"left"});report=await phases(5);}
  finally{globalThis.Roll=BaseRoll;}
  assert.match(report,/concussion grenade went off inside Grenade car: Thrower: 1 personal damage queued; effect 1d6 \[3\] = 3: unconscious 60 s, stunned 180 s; Gunner: 1 personal damage queued; effect 1d6 \[3\] = 3: unconscious 60 s, stunned 180 s/);
  await command("next");
  assert.deepEqual(clocks(p),{unconscious:300,stunned:900});
  assert.deepEqual(clocks(o),{unconscious:300,stunned:900});
  assert.equal(p.system.health.value,2);assert.equal(o.system.health.value,2);
});

// ---- Exposed cycle riders (service, as tests/grenade-rider-blasts.test.mjs) ----
function riderScene({walls=[]}={}) {
  const people=[{id:"rider",uuid:"Actor.rider",name:"Rider",type:"driver",system:{onFoot:false,seatedVehicle:"Actor.cycle"}},{id:"sidecar",uuid:"Actor.sidecar",name:"Passenger",type:"driver",system:{onFoot:false,seatedVehicle:"Actor.cycle"}}];
  const cycle={uuid:"Actor.cycle",name:"Cycle",type:"vehicle",system:{design:{body:"cycleMedium",sidecar:"light"},crew:[{actorId:"rider",role:"driver"},{actorId:"sidecar",role:"passenger"}],sidecar:{attached:true,passengerId:"sidecar"},tires:[],armor:{}}};
  const sceneDoc={id:"s1",grid:{size:100,distance:5},width:0,height:0,walls:{contents:walls},tokens:{contents:[{uuid:"Scene.s1.Token.c",actor:cycle,actorLink:true,rotation:0,shape:{pose:{x:6,y:5,rotation:0},length:0.5,width:0.25,scale:300}}]},drawings:[]};
  globalThis.game={scenes:{get:id=>id==="s1"?sceneDoc:undefined},actors:{get:id=>people.find(entry=>entry.id===id),find:fn=>people.find(fn)}};
  const grenade={id:"g1",actor:"Actor.thrower",scene:"s1",type:"concussion",fuse:"impact",status:"landed",landsAt:0,detonatesAt:0,origin:{x:0,y:5},position:{x:5,y:5}};
  const state={id:"e1",active:true,turn:2,phase:1,participants:[],pending:[],grenades:[grenade]};
  return {state,deps:{tokenPose:entry=>entry.shape,roll:async()=>({total:4,dice:[4]})}};
}

test("an exposed cycle rider takes the 1 point and the roll; the sidecar passenger goes to the GM; a wall gives +5",async()=>{
  const {state,deps}=riderScene();
  const [report]=await resolveGrenades(state,deps);
  assert.deepEqual(state.pending.map(hit=>[hit.actorUuid,hit.amount??null,hit.effectRoll??null,hit.rider]),[["Actor.rider",1,null,"Actor.cycle"],["Actor.rider",null,4,"Actor.cycle"]]);
  assert.match(report,/Rider: 1 personal damage queued; effect 1d6 \[4\] = 4: unconscious 10 s, stunned 130 s; GM resolves .*Passenger \(a sidecar passenger\)/);
  const walled=riderScene({walls:[{id:"w1",move:20,c:[5.5*300,0,5.5*300,10*300]}]});
  const [shielded]=await resolveGrenades(walled.state,walled.deps);
  assert.deepEqual(walled.state.pending,[],"4 + 5 = 9: no effect and no injury");
  assert.match(shielded,/Rider: effect 1d6 \[4\] = 4 \+5 for solid cover: no effect/);
});

test("an open door or see-through wall between goes to the GM",async()=>{
  for(const wall of [{id:"d1",move:20,sight:20,door:1,ds:1,c:[5.5*300,0,5.5*300,10*300]},{id:"g1",move:20,sight:0,door:0,ds:0,c:[5.5*300,0,5.5*300,10*300]}]) {
    const {state,deps}=riderScene({walls:[wall]});
    const [report]=await resolveGrenades(state,deps);
    assert.deepEqual(state.pending,[],wall.id);
    assert.match(report,/GM resolves .*Rider \(an open door or see-through wall between\)/,wall.id);
  }
});
