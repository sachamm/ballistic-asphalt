// SPDX-License-Identifier: GPL-3.0-only
// Foam grenades (Classic pp. 33, 36; Sacha, 2026-12-24, Q5): with a fire
// within 1/2", one 1d6; on a 1 every burning vehicle and burning-oil field in
// the 1" square is put out. Separately, each vehicle within 1/2" with nothing
// solid between has its windows foamed, as paint. Through the real commands
// and the grenade resolver.
import {test,describe,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {resolveGrenades} from "../module/services/grenades.mjs";
import {PERSONAL_PRESETS} from "../module/data/personal-equipment.mjs";
import {SUPPORTED_LAUNCHER_GRENADES} from "../module/rules/grenade-launcher.mjs";
import {GRENADE_PAYLOADS} from "../module/rules/grenade-readiness.mjs";
import {resetGameplay,driver,vehicle,token,command,scene,saved,roadDrawing} from "./support/gameplay-fixture.mjs";

test("the fire foam capsule is a Classic p. 36 preset at $30, and a launcher round at $30",()=>{
  const preset=PERSONAL_PRESETS.foamGrenade;
  assert.deepEqual([preset.system.grenadeType,preset.system.cost,preset.system.ge,preset.flags["ballistic-asphalt"].source.page],["foam",30,1,36]);
  assert.equal(SUPPORTED_LAUNCHER_GRENADES.foam,30);
  assert.ok(GRENADE_PAYLOADS.includes("foam"));
});

// 100 px to the inch. A vehicle counter at token (x, y) covers x to x+50 px
// and y to y+100 px. The grenadier throws an impact foam grenade to
// (1.25, 3.75) in: its 1-inch square covers x 0.75 to 1.75, y 3.25 to 4.25.
function car(name,x,y,{burning=false}={}) {
  const person=driver(`${name} driver`),record=vehicle(name,person);game.actors.push(person,record);token(record,x,y,0);
  if(burning)record.system.burning=true;
  return record;
}
// The next 1d6 rolls give these values; any other roll keeps the fixture's.
function nextDice(...values) {
  const Base=Roll,left=[...values];
  globalThis.Roll=class extends Base{async evaluate(){await super.evaluate();if(this.formula==="1d6"&&left.length){const value=left.shift();this.total=value;this.dice=[{results:[{result:value,active:true}]}];}return this;}};
  return {left,restore:()=>{globalThis.Roll=Base;}};
}
async function withDice(values,run) {const dice=nextDice(...values);try{return [await run(),dice.left.length];}finally{dice.restore();}}
const oil=(x,y,width,height)=>roadDrawing({x,y,rotation:0,levels:["defaultLevel0000"],shape:{width,height},flags:{"ballistic-asphalt":{hazard:{kind:"burningOil",sourceKind:"burningOil",ignites:0,burnsOut:99999,expiresPhase:999999,created:1,checked:[]}}}});
const hazard=drawing=>drawing.getFlag("ballistic-asphalt","hazard");
async function foamScene({nearFire=true}={}) {
  const g=driver("Grenadier");g.system.pedestrian={pace:"stationary"};game.actors.push(g);token(g,100,300,0);canvas.scene=scene;
  await command("setupPersonal",g,{preset:"foamGrenade",impactFuse:true});
  const cars={
    // 1/4" from the blast, in the square.
    burner:car("Burner",150,300,{burning:nearFire}),
    // In the square's corner, 0.64" from the blast.
    corner:car("Corner",170,420,{burning:true}),
    // 0.4" from the blast, not burning.
    bystander:car("Bystander",100,415),
    // 0.35" from the blast and in the square, behind a solid wall at x 0.95 in.
    shielded:car("Shielded",40,330,{burning:true}),
    far:car("Far",600,300,{burning:true})};
  scene.walls={contents:[{id:"w1",move:20,sight:20,door:0,ds:0,c:[95,0,95,1000],levels:[]}]};
  await command("start");
  const fields={inside:oil(160,380,40,40),outside:oil(300,300,50,50)};
  const throwIt=()=>command("throwGrenade",g,{itemId:g.items.find(entry=>entry.system.kind==="personalGrenade").id,x:1.25,y:3.75});
  return {g,cars,fields,throwIt};
}
const burning=cars=>Object.fromEntries(Object.entries(cars).map(([key,record])=>[key,record.system.burning===true]));
const coated=cars=>Object.fromEntries(Object.entries(cars).map(([key,record])=>[key,record.system.turnState?.paintedUntil??null]));

describe("through the real commands",()=>{
  beforeEach(resetGameplay);
  test("a 1 puts out every fire in the 1-inch square; windows within 1/2 inch are foamed unless something solid is between",async()=>{
    const {cars,fields,throwIt}=await foamScene();
    // Already painted for longer, and for less.
    cars.bystander.system.turnState={...cars.bystander.system.turnState,paintedUntil:99};
    cars.burner.system.turnState={...cars.burner.system.turnState,paintedUntil:1};
    const [report,unused]=await withDice([1,1],throwIt);
    assert.equal(unused,1,"one die for the grenade, not one for each fire");
    assert.match(report,/foam grenade: 1d6 \[1\] = 1: put out a burning-oil field, Burner, Corner, Shielded; windows foamed \(-2 to hit through turn 4\): Burner, Bystander\./);
    // The field is put out at once, with the grenade's roll recorded on it; the cars wait in the queue.
    assert.equal(hazard(fields.inside).foam.roll,1);
    assert.equal(hazard(fields.outside).foam,undefined);
    assert.deepEqual(burning(cars),{burner:true,corner:true,bystander:false,shielded:true,far:true});
    assert.equal(saved.pending.length,4);
    const advanced=await command("next");
    assert.match(advanced,/Burner: foam grenade; fire put out; windows foamed, -2 to hit through turn 4\./);
    assert.match(advanced,/Corner: foam grenade; fire put out\./);
    assert.match(advanced,/Shielded: foam grenade; fire put out\./);
    assert.match(advanced,/Bystander: foam grenade; windows already coated at least as long\./);
    assert.deepEqual(burning(cars),{burner:false,corner:false,bystander:false,shielded:false,far:true});
    assert.deepEqual(coated(cars),{burner:4,corner:null,bystander:99,shielded:null,far:null},"the later end stands; nothing is added");
    assert.equal(saved.pending.length,0);
    // The put-out field is the smoke a burnt-out fire leaves; the other still burns.
    const {hazardState}=await import("../module/rules/hazards.mjs");
    assert.deepEqual([fields.inside,fields.outside].map(field=>hazardState(hazard(field),saved).kind),["smoke","burningOil"]);
    // A second advance does not apply anything again.
    assert.doesNotMatch(await command("next"),/foam/);
  });

  test("any other roll leaves every fire burning; the windows are foamed all the same",async()=>{
    const {cars,fields,throwIt}=await foamScene();
    const [report]=await withDice([2],throwIt);
    assert.match(report,/foam grenade: 1d6 \[2\] = 2: the fire keeps burning; windows foamed \(-2 to hit through turn 4\): Burner, Bystander\./);
    await command("next");
    assert.deepEqual(burning(cars),{burner:true,corner:true,bystander:false,shielded:true,far:true});
    assert.deepEqual(coated(cars),{burner:4,corner:null,bystander:4,shielded:null,far:null});
    assert.equal(hazard(fields.inside).foam,undefined);
  });

  test("no fire within 1/2 inch: no roll, even with a fire in the square's corner",async()=>{
    const {cars,fields,throwIt}=await foamScene({nearFire:false});
    // The field and the shielded car are within 1/2 inch; take them away.
    fields.inside.flags["ballistic-asphalt"].hazard.burnsOut=0;cars.shielded.system.burning=false;
    const [report,unused]=await withDice([1],throwIt);
    assert.equal(unused,1,"no die rolled");
    assert.match(report,/foam grenade: no fire within 1\/2 inch, no roll; windows foamed \(-2 to hit through turn 4\): Burner, Bystander\./);
    await command("next");
    assert.equal(cars.corner.system.burning,true);
  });

  test("a fire exactly 1/2 inch away, touching the square's edge, allows the roll and is put out",async()=>{
    const g=driver("Grenadier");g.system.pedestrian={pace:"stationary"};game.actors.push(g);token(g,100,300,0);canvas.scene=scene;
    await command("setupPersonal",g,{preset:"foamGrenade",impactFuse:true});
    // The car's near edge is x 1.75 in and the field's is y 4.25 in: both 1/2" from the blast at (1.25, 3.75).
    const edge=car("Edge",175,325,{burning:true});
    await command("start");
    const field=oil(100,425,50,50);
    const [report]=await withDice([1],()=>command("throwGrenade",g,{itemId:g.items.find(entry=>entry.system.kind==="personalGrenade").id,x:1.25,y:3.75}));
    assert.match(report,/foam grenade: 1d6 \[1\] = 1: put out a burning-oil field, Edge; windows foamed \(-2 to hit through turn 4\): Edge\./);
    assert.equal(hazard(field).foam.roll,1);
    await command("next");
    assert.equal(edge.system.burning,false);
  });

  test("a field partly in water counts by its dry cells",async()=>{
    const {cars,fields,throwIt}=await foamScene({nearFire:false});
    cars.shielded.system.burning=false;cars.corner.system.burning=false;
    // The field's only dry cell is its far corner, outside the square and over 1/2" away.
    fields.inside.flags["ballistic-asphalt"].hazard.dry=[{forward:-0.15,right:0.15,length:0.1,width:0.1}];
    const [report,unused]=await withDice([1],throwIt);
    assert.equal(unused,1);
    assert.match(report,/no fire within 1\/2 inch, no roll/);
    assert.equal(hazard(fields.inside).foam,undefined);
  });

  test("on a 1, a field whose wet part alone overlaps the square keeps burning",async()=>{
    const {cars,fields,throwIt}=await foamScene();
    // The field's only dry cell is its far corner, outside the square; Burner allows the roll.
    fields.inside.flags["ballistic-asphalt"].hazard.dry=[{forward:-0.15,right:0.15,length:0.1,width:0.1}];
    const [report]=await withDice([1],throwIt);
    assert.match(report,/1d6 \[1\] = 1: put out Burner, Corner, Shielded;/);
    assert.equal(hazard(fields.inside).foam,undefined);
    await command("next");
    assert.equal(cars.burner.system.burning,false);
  });

  test("a cancelled field write leaves the grenade pending; the retry keeps the first field's roll",async()=>{
    const {cars,fields,throwIt}=await foamScene();
    const second=oil(80,340,40,40),update=second.update;
    second.update=async()=>undefined;
    const [,unused]=await withDice([1,6],async()=>{await assert.rejects(throwIt(),/A burning-oil field's foam update was cancelled before it saved/);});
    assert.equal(unused,1);
    assert.equal(hazard(fields.inside).foam.roll,1,"the first field was put out and holds the roll");
    assert.equal(cars.burner.system.burning,true);
    second.update=update;
    // The grenade is still in flight in the saved encounter. Resolved again at the phase end: no new die, the recorded 1 stands.
    const [report,left]=await withDice([6],()=>command("next"));
    assert.equal(left,1,"no new die");
    assert.match(report,/1d6 \[1\] = 1 \(recorded\): put out a burning-oil field \(already put out\), a burning-oil field, Burner, Corner, Shielded/);
    assert.equal(hazard(second).foam.roll,1);
  });

  test("a foam write that saved is applied once; a cancelled one stays pending",async()=>{
    const {cars,throwIt}=await foamScene();
    await withDice([1],throwIt);
    const update=cars.burner.update;cars.burner.update=async()=>undefined;
    try{await assert.rejects(command("next"),/Burner.*was cancelled before it saved/);}finally{cars.burner.update=update;}
    assert.equal(cars.burner.system.burning,true);
    assert.ok(saved.pending.some(hit=>hit.actorUuid===cars.burner.uuid),"still queued");
    await command("next");
    assert.equal(cars.burner.system.burning,false);
    assert.equal(cars.burner.system.turnState.paintedUntil,4);
  });
});

// ---- The resolver on its own: inside a car, and a detonation resolved again ----
function fakeScene({inside=false,carBurning=true,drawings=[]}={}) {
  const sedan={uuid:"Actor.car",name:"Sedan",type:"vehicle",system:{burning:carBurning,design:{body:"midsize"},crew:[],tires:[],armor:{}}};
  const other={uuid:"Actor.other",name:"Other",type:"vehicle",system:{burning:true,design:{body:"midsize"},crew:[],tires:[],armor:{}}};
  const sceneDoc={id:"s1",grid:{size:100,distance:15},width:0,height:0,walls:{contents:[]},tokens:{contents:[
    {uuid:"Scene.s1.Token.s",actor:sedan,actorLink:true,rotation:0,shape:{pose:{x:5,y:5.6,rotation:0},length:1,width:0.5,scale:100}},
    {uuid:"Scene.s1.Token.o",actor:other,actorLink:true,rotation:0,shape:{pose:{x:5.6,y:5,rotation:0},length:1,width:0.5,scale:100}}]},drawings:{contents:drawings}};
  globalThis.game={scenes:{get:id=>id==="s1"?sceneDoc:undefined},actors:{get:()=>undefined,find:()=>undefined}};
  const grenade={id:"g1",actor:"Actor.thrower",scene:"s1",type:"foam",fuse:"impact",status:"landed",landsAt:0,detonatesAt:0,origin:{x:0,y:5},position:{x:5,y:5},...(inside?{insideVehicle:"Actor.car"}:{})};
  const state={id:"e1",active:true,turn:2,phase:1,participants:[],pending:[],grenades:[grenade]};
  const rolls=[];
  const deps=value=>({tokenPose:entry=>entry.shape,roadZones:()=>[],roll:async()=>{rolls.push(value);return {total:value,dice:[value]};}});
  return {state,deps,rolls};
}

test("inside a car: the same 1 in 6 puts out that car's fire and nothing outside; its own windows are not foamed",async()=>{
  const lucky=fakeScene({inside:true});
  const [report]=await resolveGrenades(lucky.state,lucky.deps(1));
  assert.match(report,/foam grenade went off inside Sedan: 1d6 \[1\] = 1: its fire is put out \(queued\)\./);
  assert.deepEqual(lucky.state.pending.map(hit=>[hit.actorUuid,hit.foam]),[["Actor.car",{extinguish:true}]]);
  const unlucky=fakeScene({inside:true});
  assert.match((await resolveGrenades(unlucky.state,unlucky.deps(2)))[0],/1d6 \[2\] = 2: the fire keeps burning\./);
  assert.deepEqual(unlucky.state.pending,[]);
  const none=fakeScene({inside:true,carBurning:false});
  assert.deepEqual(await resolveGrenades(none.state,none.deps(1)),["foam grenade went off inside Sedan: no fire aboard, no effect."]);
  assert.deepEqual([none.rolls,none.state.pending],[[],[]]);
});

test("a detonation resolved again keeps the roll recorded on the field it put out",async()=>{
  const drawing={getFlag:()=>({kind:"burningOil",sourceKind:"burningOil",ignites:0,burnsOut:6,foam:{grenade:"g1",roll:1,dice:[1]}})};
  const again=fakeScene({drawings:[drawing]});
  const [report]=await resolveGrenades(again.state,again.deps(6));
  assert.deepEqual(again.rolls,[],"no new die");
  assert.match(report,/foam grenade: 1d6 \[1\] = 1 \(recorded\): put out a burning-oil field \(already put out\), Sedan, Other; windows foamed/);
  assert.deepEqual(again.state.pending.map(hit=>[hit.actorUuid,hit.foam.extinguish]),[["Actor.car",true],["Actor.other",true]]);
});
