// SPDX-License-Identifier: GPL-3.0-only
// Flash grenades (Classic p. 36; Sacha, 2026-12-24, Q3): at night, everyone
// within 2" with a clear line to the blast is blinded for 1 second (2 with
// light-intensifier goggles), people inside cars included, through the real
// commands and the grenade resolver.
import {test,describe,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {flashExposure,FLASH_RADIUS} from "../module/rules/flash-grenade.mjs";
import {sightPenalty} from "../module/rules/personal-effects.mjs";
import {resolveGrenades} from "../module/services/grenades.mjs";
import {riderExposureProfile} from "../module/rules/grenade-interactions.mjs";
import {PERSONAL_PRESETS} from "../module/data/personal-equipment.mjs";
import {resetGameplay,driver,vehicle,token,command,scene,saved,roadDrawing} from "./support/gameplay-fixture.mjs";

const blindFor=effects=>effects.blind/5;
const noEffects={unconscious:0,stunned:0,blind:0,gasSevere:0,gasMild:0};

test("the rule: night only, within 2 inches, a clear line; 1 second, 2 with goggles",()=>{
  assert.equal(FLASH_RADIUS,2);
  assert.equal(blindFor(flashExposure({distance:1.9,night:true}).effects),1);
  assert.equal(blindFor(flashExposure({distance:2+4e-16,night:true,goggles:true}).effects),2,"the 2-inch edge, goggles");
  assert.deepEqual(flashExposure({distance:0.5,night:false}),{status:"clear",reason:"daylight"});
  assert.deepEqual(flashExposure({distance:2.01,night:true}),{status:"clear",reason:"out of reach"});
  assert.deepEqual(flashExposure({distance:0.5,night:true,line:"blocked"}),{status:"clear",reason:"no line"});
  for(const bad of [{distance:-1,night:true},{distance:1,night:"yes"},{distance:1,night:true,line:"smoky"},{distance:1,night:true,goggles:1}])assert.throws(()=>flashExposure(bad),RangeError);
});

test("blindness and a searchlight's blinding are one -10, never added",()=>{
  const person=blind=>({health:{value:3},personalEffects:{...noEffects,blind}});
  assert.equal(sightPenalty(person(0),0),0);
  assert.equal(sightPenalty(person(0),-10),-10);
  assert.equal(sightPenalty(person(5),0),-10);
  assert.equal(sightPenalty(person(5),-10),-10);
});

test("the flash charge is a Classic p. 36 preset at $150",()=>{
  const {grenadeType,cost,ge,kind}=PERSONAL_PRESETS.flashGrenade.system;
  assert.deepEqual({grenadeType,cost,ge,kind},{grenadeType:"flash",cost:150,ge:1,kind:"personalGrenade"});
  assert.equal(PERSONAL_PRESETS.flashGrenade.flags["ballistic-asphalt"].source.page,36);
});

test("the older rider profile follows the ruling: people in intact cars see a flash",()=>{
  assert.equal(riderExposureProfile("enclosedIntact").flashExposed,true);
  assert.equal(riderExposureProfile("enclosedIntact",{smokeOrPaint:"blocked"}).flashExposed,false);
});

// ---- Through the real commands --------------------------------------------
// 100 px to the inch; a pedestrian's counter centre is (x + 37.5, y + 62.5) px.
// The grenadier throws an impact flash grenade to (1.25, 3.75) in.
function walker(name,x,y,pedestrian={}) {
  const person=driver(name);person.system.pedestrian={pace:"stationary",...pedestrian};game.actors.push(person);token(person,x,y,0);return person;
}
async function grenadier() {
  const g=walker("Grenadier",100,300);canvas.scene=scene;
  await command("setupPersonal",g,{preset:"flashGrenade",impactFuse:true});
  return {g,item:()=>g.items.find(entry=>entry.system.kind==="personalGrenade")};
}
const throwIt=(g,item)=>command("throwGrenade",g,{itemId:item.id,x:1.25,y:3.75});
const blindClock=person=>person.system.personalEffects?.blind??0;

describe("through the real commands",()=>{
  beforeEach(resetGameplay);
  test("at night: blinded with a line, 2 s with goggles; walls, safe cover, smoke and distance block",async()=>{
    const {g,item}=await grenadier();
    const near=walker("Near",100,400),peek=walker("Peeker",150,250,{cover:"peeking"}),rubble=walker("Rubble",150,350,{cover:"rubble"});
    const goggled=walker("Goggled",100,450);await command("setupPersonal",goggled,{preset:"nightGoggles"});goggled.items.at(-1).system.wearMode="worn";
    const walled=walker("Walled",-100,300),safe=walker("Safe",200,350,{cover:"safe"}),far=walker("Far",600,300),smoked=walker("Smoked",230,250);
    scene.walls={contents:[{id:"w1",move:20,sight:20,door:0,ds:0,c:[0,0,0,1000],levels:[]}]};
    await command("setNightCombat",null,{enabled:true});await command("start");
    // A smoke cloud from x 2.3 to 2.5 in, between the blast and Smoked (centre 2.675, 3.125).
    roadDrawing({x:230,y:0,rotation:0,levels:["defaultLevel0000"],shape:{width:20,height:1000},flags:{"ballistic-asphalt":{hazard:{kind:"smoke",created:1,checked:[]}}}});
    const report=await throwIt(g,item());
    for(const name of ["Grenadier","Near","Peeker","Rubble"])assert.match(report,new RegExp(`${name}: blinded 1 s(;|\\.)`),name);
    assert.match(report,/Goggled: blinded 2 s \(light-intensifier goggles\)/);
    for(const name of ["Walled","Safe","Far","Smoked"])assert.doesNotMatch(report,new RegExp(name),name);
    assert.ok(saved.pending.every(hit=>hit.personalEffects&&hit.effectRoll===undefined&&hit.amount===undefined),"blindness only: no roll, no damage");
    const advanced=await command("next");
    assert.match(advanced,/Near: flash grenade; Blind/);
    assert.doesNotMatch(advanced,/effect 1d6/);
    // Applied with one extra phase, then ticked once by the advance: the full time remains.
    assert.deepEqual([near,peek,rubble,goggled,walled,safe,far,smoked].map(blindClock),[5,5,5,10,0,0,0,0]);
    // A second advance does not apply the hits again.
    await command("next");
    assert.equal(blindClock(near),4);
  });
  test("clouds on the line: paint and smoke block, burning oil does not; the trace starts at the grenade's own elevation",async()=>{
    const {g,item}=await grenadier();
    const painted=walker("Painted",100,500),oiled=walker("Oiled",100,150),sooty=walker("Sooty",0,150),raised=walker("Raised",250,300);
    // Raised stands 12 ft up, above a ground cloud's 10 ft top; the blast is on the ground.
    scene.tokens.at(-1).elevation=12;
    await command("setNightCombat",null,{enabled:true});await command("start");
    const field=(x,y,width,height,hazard)=>roadDrawing({x,y,rotation:0,levels:["defaultLevel0000"],shape:{width,height},flags:{"ballistic-asphalt":{hazard:{created:1,checked:[],...hazard}}}});
    field(130,535,15,10,{kind:"paint"});
    field(130,260,10,10,{kind:"burningOil",sourceKind:"burningOil",ignites:0,burnsOut:99999});
    // The smoke a burnt-out oil fire leaves; a smokeFire grenade's cloud is this same smoke kind.
    field(75,290,15,10,{kind:"burningOil",sourceKind:"burningOil",ignites:0,burnsOut:0});
    field(160,360,10,20,{kind:"smoke"});
    const report=await throwIt(g,item());
    assert.match(report,/Oiled: blinded 1 s/,"burning oil does not block the line");
    for(const name of ["Painted","Sooty","Raised"])assert.doesNotMatch(report,new RegExp(name),name);
    await command("next");
    assert.deepEqual([painted,oiled,sooty,raised].map(blindClock),[0,5,0,0]);
  });
  test("a flash on an upper level is traced from that level: ground smoke below does not block, deck smoke does",async()=>{
    const UPPER="upperLevel000000";
    scene.levels.set(UPPER,{elevation:{bottom:30}});
    const {g,item}=await grenadier();
    const deck=walker("Deck",250,300),fogged=walker("Fogged",100,500);
    for(const counter of scene.tokens)Object.assign(counter,{level:UPPER,elevation:30});
    await command("setNightCombat",null,{enabled:true});await command("start");
    const smoke=(x,y,width,height,level)=>roadDrawing({x,y,rotation:0,levels:[level],shape:{width,height},flags:{"ballistic-asphalt":{hazard:{kind:"smoke",created:1,checked:[]}}}});
    smoke(160,360,10,20,"defaultLevel0000");smoke(130,535,15,10,UPPER);
    const report=await throwIt(g,item());
    assert.equal(saved.grenadeHistory.at(-1).level,UPPER,"the grenade carries its thrower's level");
    assert.match(report,/Deck: blinded 1 s/,"ground smoke lies 20 ft below the line");
    assert.doesNotMatch(report,/Fogged/);
    await command("next");
    assert.deepEqual([deck,fogged].map(blindClock),[5,0]);
  });
  test("in daylight a flash grenade has no effect, and the report says so",async()=>{
    const {g,item}=await grenadier();walker("Near",100,400);
    await command("start");
    const report=await throwIt(g,item());
    assert.match(report,/flash grenade: daylight, no effect \(night only\)\./);
    assert.deepEqual(saved.pending,[]);
  });
  test("a driver blinded by a flash maneuvers at +D3",async()=>{
    const q=driver("Dark driver"),b=vehicle("Dark car",q);game.actors.push(q,b);canvas.scene=scene;
    const darkToken=token(b,0,0,180);b.system.speed=30;
    await command("setNightCombat",null,{enabled:true});await command("start");
    await command("move",b,{tokenUuid:darkToken.uuid,kind:"straight",distance:1});
    q.system.personalEffects={...noEffects,blind:10};
    await command("next");await command("next");
    const report=await command("move",b,{tokenUuid:darkToken.uuid,kind:"bend",angle:15,distance:1});
    assert.match(report,/blinded driver, maneuver at \+D3/);
    assert.equal(b.system.turnState.maneuver,4);
  });
  test("a driver blinded by a flash brakes hard at +D3",async()=>{
    const q=driver("Dark driver"),b=vehicle("Dark car",q);game.actors.push(q,b);canvas.scene=scene;
    const darkToken=token(b,0,0,180);b.system.speed=30;
    await command("setNightCombat",null,{enabled:true});await command("start");
    await command("move",b,{tokenUuid:darkToken.uuid,kind:"straight",distance:1});
    q.system.personalEffects={...noEffects,blind:10};
    await command("next");
    // 30 to 10 mph is a 20 mph deceleration: D2, plus D3.
    assert.match(await command("speed",b,{speed:10}),/blinded driver, D2\+3/);
    assert.equal(b.system.turnState.maneuver,5);
  });
  test("a gunner blinded both by a flash and a searchlight fires at one -10",async()=>{
    const drv=driver("Van driver"),gunner=driver("Tripod gunner"),spot=driver("Spotter");
    const van=vehicle("Van",drv),lampCar=vehicle("Lamp car",spot);
    van.system.design.body="van";van.system.crew.push({actorId:gunner.id,role:"tripodGunner"});
    gunner.system.onFoot=false;gunner.system.seatedVehicle=van.uuid;
    game.actors.push(drv,gunner,spot,van,lampCar);
    const vanToken=token(van,0,400,0),lampToken=token(lampCar,400,400,0);canvas.scene=scene;
    await command("setupTripod",gunner,{preset:"gun"});const tripod=gunner.items.at(-1);
    await command("preset",lampCar,{preset:"searchlight"});const lamp=lampCar.items.at(-1);
    await command("setNightCombat",null,{enabled:true});await command("start");
    await command("operateSearchlight",lampCar,{itemId:lamp.id,mode:"blind",person:spot.id,targetUuid:vanToken.uuid});
    gunner.system.personalEffects={...noEffects,blind:5};
    const report=await command("fireTripod",gunner,{itemId:tripod.id,targetUuid:lampToken.uuid,firingSide:"right",modifier:10});
    assert.equal(Number(/"visibility":(-?\d+)/.exec(report)[1]),-13,"night -3 and one blinded -10");
  });
});

// ---- The resolver on its own: vehicles, riders, openings ----------------------
// A cycle with a rider and an attached sidecar's passenger, its counter centred
// 1 in east of the blast; 300 px to the inch.
function cycleScene({walls=[],night=true,inside=false,blocker=false}={}) {
  const people=[{id:"rider",uuid:"Actor.rider",name:"Rider",type:"driver",system:{onFoot:false,seatedVehicle:"Actor.cycle"},items:[]},{id:"sidecar",uuid:"Actor.sidecar",name:"Passenger",type:"driver",system:{onFoot:false,seatedVehicle:"Actor.cycle"},items:[]}];
  const car={id:"driver",uuid:"Actor.driver",name:"Driver",type:"driver",system:{onFoot:false,seatedVehicle:"Actor.car"},items:[]};people.push(car);
  const cycle={uuid:"Actor.cycle",name:"Cycle",type:"vehicle",system:{design:{body:"cycleMedium",sidecar:"light"},crew:[{actorId:"rider",role:"driver"},{actorId:"sidecar",role:"passenger"}],sidecar:{attached:true,passengerId:"sidecar"},tires:[],armor:{}}};
  const sedan={uuid:"Actor.car",name:"Sedan",type:"vehicle",system:{design:{body:"midsize"},crew:[{actorId:"driver",role:"driver"}],tires:[],armor:{}}};
  const sceneDoc={id:"s1",grid:{size:100,distance:5},width:0,height:0,walls:{contents:walls},tokens:{contents:[
    {uuid:"Scene.s1.Token.c",actor:cycle,actorLink:true,rotation:0,shape:{pose:{x:6,y:5,rotation:0},length:0.5,width:0.25,scale:300}},
    {uuid:"Scene.s1.Token.s",actor:sedan,actorLink:true,rotation:0,shape:{pose:{x:5,y:6.5,rotation:0},length:1,width:0.5,scale:300}}]},drawings:[]};
  // An empty van parked between the blast and the cycle.
  if(blocker)sceneDoc.tokens.contents.push({uuid:"Scene.s1.Token.v",actor:{uuid:"Actor.van",name:"Van",type:"vehicle",system:{design:{body:"van"},crew:[],tires:[],armor:{}}},actorLink:true,rotation:0,shape:{pose:{x:5.5,y:5,rotation:0},length:0.4,width:0.4,scale:300}});
  globalThis.game={scenes:{get:id=>id==="s1"?sceneDoc:undefined},actors:{get:id=>people.find(entry=>entry.id===id),find:fn=>people.find(fn)}};
  const grenade={id:"g1",actor:"Actor.thrower",scene:"s1",type:"flash",fuse:"impact",status:"landed",landsAt:0,detonatesAt:0,origin:{x:0,y:5},position:{x:5,y:5},...(inside?{insideVehicle:"Actor.car"}:{})};
  const state={id:"e1",active:true,turn:2,phase:1,participants:[],pending:[],grenades:[grenade],nightCombat:night};
  return {state,deps:{tokenPose:entry=>entry.shape,roll:async()=>{throw new Error("a flash rolls no dice");}}};
}
const blinded=state=>state.pending.map(hit=>[hit.actorUuid,hit.personalEffects.blind,hit.rider??hit.inside??null]);

test("riders, a sidecar passenger and an enclosed car's occupants are blinded at night",async()=>{
  const {state,deps}=cycleScene();
  const [report]=await resolveGrenades(state,deps);
  assert.deepEqual(blinded(state),[["Actor.rider",5,"Actor.cycle"],["Actor.sidecar",5,null],["Actor.driver",5,null]]);
  assert.match(report,/flash grenade: Rider: blinded 1 s; Passenger: blinded 1 s; Driver: blinded 1 s\./);
});

test("a solid wall or vehicle counter blocks the line; an open door, a window or a limited wall does not",async()=>{
  const line=wall=>({move:20,c:[5.5*300,0,5.5*300,10*300],...wall});
  const walled=cycleScene({walls:[line({id:"w1",sight:20})]});
  await resolveGrenades(walled.state,walled.deps);
  assert.deepEqual(blinded(walled.state).map(([uuid])=>uuid),["Actor.driver"],"the wall stands only between the blast and the cycle");
  const parked=cycleScene({blocker:true});
  await resolveGrenades(parked.state,parked.deps);
  assert.deepEqual(blinded(parked.state).map(([uuid])=>uuid),["Actor.driver"],"a vehicle counter between blocks the line");
  for(const wall of [{id:"d1",sight:20,door:1,ds:1},{id:"w0",sight:0},{id:"w10",sight:10},{id:"w30",sight:30,threshold:{sight:5}}]) {
    const open=cycleScene({walls:[line(wall)]});
    await resolveGrenades(open.state,open.deps);
    assert.equal(open.state.pending.length,3,wall.id);
  }
});

test("in daylight nobody is blinded, and the report says so",async()=>{
  const {state,deps}=cycleScene({night:false});
  assert.deepEqual(await resolveGrenades(state,deps),["flash grenade: daylight, no effect (night only)."]);
  assert.deepEqual(state.pending,[]);
});

test("a flash going off inside a car blinds everyone in it at night and nobody outside",async()=>{
  const {state,deps}=cycleScene({inside:true});
  const [report]=await resolveGrenades(state,deps);
  assert.deepEqual(blinded(state),[["Actor.driver",5,"Actor.car"]]);
  assert.match(report,/flash grenade went off inside Sedan: Driver: blinded 1 s\./);
  const day=cycleScene({inside:true,night:false});
  assert.deepEqual(await resolveGrenades(day.state,day.deps),["flash grenade went off inside Sedan: daylight, no effect (night only)."]);
});
