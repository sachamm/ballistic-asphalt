// SPDX-License-Identifier: GPL-3.0-only
// Classic p. 24: a vehicle under 20 mph that tries to cross a 2–4 ft ditch
// falls in and hits the far wall at full speed, through the fixed-obstacle
// collision path with a wall that does not break.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {ditchFallCollision,ditchFallChoices,STATIONARY_DITCH,NO_DITCH} from "../module/rules/fixed-obstacle-collision.mjs";
import {damageModifier,ramDice} from "../module/rules/collision.mjs";
import {readContacts} from "../module/rules/collision-contact.mjs";
import {phaseKey,registerGameplay} from "../module/services/gameplay.mjs";
import {resetGameplay,driver,vehicle,token,command,scene,saved,RegionDocument,mergePath} from "./support/gameplay-fixture.mjs";

beforeEach(resetGameplay);

test("a fall into a 2–4 ft ditch under 20 mph takes the full ram damage for its speed and stops",()=>{
  const ten=ditchFallCollision({speed:10,weight:4000,widthFeet:3,damageRoll:5});
  assert.deepEqual(ten.dice,ramDice(10));
  assert.equal(ten.vehicleDamage,Math.floor(5*damageModifier(4000)));
  assert.equal(ten.damageGiven,ten.vehicleDamage);
  assert.equal(ten.objectDamage,0);assert.equal(ten.destroyed,false);assert.equal(ten.remainingDp,null);
  assert.equal(ten.finalSpeed,0);assert.equal(ten.stopped,true);assert.equal(ten.hazard,1);
  assert.equal(ditchFallCollision({speed:15,weight:4000,widthFeet:2,damageRoll:2}).hazard,2);
  assert.equal(ditchFallCollision({speed:5,weight:4000,widthFeet:4,damageRoll:-3}).vehicleDamage,0,"a negative modified roll does no damage");
});

test("a ditch the vehicle would not fall into is refused, with the crossing rule's reason",()=>{
  assert.throws(()=>ditchFallCollision({speed:0,weight:4000,widthFeet:3}),{message:STATIONARY_DITCH});
  assert.throws(()=>ditchFallCollision({speed:30,weight:4000,widthFeet:3}),/At 30 mph this 3 ft ditch is not a fall: it is crossed, with a hazard, not fallen into/);
  assert.throws(()=>ditchFallCollision({speed:42,weight:4000,widthFeet:3}),/At 42 mph this 3 ft ditch is not a fall: it is crossed, with a hazard/);
  assert.throws(()=>ditchFallCollision({speed:10,weight:4000,widthFeet:1.5}),/1.5 ft ditch is not a fall: it is crossed/);
  assert.throws(()=>ditchFallCollision({speed:60,weight:4000,widthFeet:6,hasRamp:true}),/6 ft ditch is not a fall: it has a ramp, so the crossing is a jump/);
});

test("Sacha's ruling (2026-12-24): 20 to under 25 mph at a 2-4 ft ditch, and any speed over 4 ft without a ramp, is a fall",()=>{
  for(const [speed,widthFeet] of [[20,3],[24.9,2],[22.5,4],[60,6],[5,4.5]]) {
    const result=ditchFallCollision({speed,weight:4000,widthFeet});
    assert.equal(result.collisionSpeed,speed);assert.equal(result.stopped,true);assert.equal(result.finalSpeed,0);
  }
});

test("ditch choices list each usable ditch with its width",()=>{
  const view=ditchFallChoices([{id:"d1",name:"Trench",terrain:{kind:"ditch",widthFeet:3,hasRamp:false},shapes:[{type:"rectangle",x:0,y:0,width:10,height:10,rotation:0}]},{id:"t1",name:"Tree",terrain:{kind:"fixedObstacle",dp:20}}]);
  assert.equal(view.available,true);assert.deepEqual(view.options.map(option=>option.label),["Trench (3 ft)"]);
  assert.equal(ditchFallChoices([]).status,NO_DITCH);
});

// Command path. The fixture scene has 100 px per tabletop inch and every die rolls 3.
const rect=(x,y,width,height)=>({type:"rectangle",x,y,width,height,anchorX:0,anchorY:0,rotation:0,gridBased:false,hole:false});
function region(name,terrain,shape) {
  const document=new RegionDocument();
  document.name=name;document.documentName="Region";document.uuid=`Scene.scene.Region.${document.id}`;
  Object.assign(document.source,{name,shapes:[shape],flags:{"ballistic-asphalt":{terrain}}});
  document.update=async update=>{for(const [path,value]of Object.entries(update))mergePath(document.source,path,value);return document;};
  scene.regions.push(document);return document;
}
// The counter's front edge is at y = 500 px; the ditch lies flush against it.
async function setup({speed=10,widthFeet=3,hasRamp=false,shape=rect(160,480,30,20)}={}) {
  const pilot=driver("Pilot"),car=vehicle("Car",pilot);game.actors.push(pilot,car);
  const counter=token(car,150,500,0),ditch=region("Trench",{kind:"ditch",widthFeet,hasRamp},shape);
  canvas.scene=scene;await command("start");car.system.speed=speed;car.system.handling=6;
  const fall=()=>command("ditchFall",car,{tokenUuid:counter.uuid,regionId:ditch.id,phase:phaseKey(saved)});
  return {car,counter,ditch,fall};
}

test("the ditch fall command damages the leading face, stops the vehicle and records the contact",async()=>{
  const {car,ditch,fall}=await setup({speed:10}),front=car.system.armor.front.value,terrain=structuredClone(ditch.source.flags);
  const report=await fall();
  // 10 mph: 1d6-2, the fixture die rolls 3, so the modified roll is 1.
  const damage=Math.floor(1*damageModifier(Number(/Mass input (\d+) lb/.exec(report)[1])));
  assert.match(report,/^Car falls into Trench \(3 ft\) and hits the far wall head-on at 10 mph on the front; impact 1d6-2 \[3\] = 1; \d+ damage taken, the full ram damage for its speed \(the wall does not break\)\. The vehicle stops in the ditch\. Final speed 0 mph, D1 hazard\./);
  assert.equal(car.system.armor.front.value,Math.max(0,front-damage));
  assert.equal(car.system.speed,0);assert.equal(car.system.turnState.stopStamp,saved.turn*5+saved.phase-1);
  assert.deepEqual(ditch.source.flags,terrain,"the ditch Region is not written");
  const [record]=readContacts(saved.collisionContacts);
  assert.equal(record.status,"applied");assert.equal(record.region,ditch.id);
});

test("a reversing vehicle falls in rear first",async()=>{
  const {car,fall}=await setup({speed:-15,shape:rect(160,600,30,20)});
  const rear=car.system.armor.rear.value,front=car.system.armor.front.value;
  const report=await fall();
  // 15 mph: 1d6-1, the fixture die rolls 3, so the modified roll is 2.
  const damage=Math.floor(2*damageModifier(Number(/Mass input (\d+) lb/.exec(report)[1])));
  assert.match(report,/hits the far wall head-on at 15 mph on the rear; impact 1d6-1 \[3\] = 2;.*D2 hazard/);
  assert.equal(car.system.armor.rear.value,Math.max(0,rear-damage));assert.equal(car.system.armor.front.value,front);
  assert.equal(car.system.speed,0);
});

test("a speed or width that does not make a fall is refused before any dice or writes",async()=>{
  for(const [speed,widthFeet,hasRamp,reason] of [[30,3,false,/30 mph this 3 ft ditch is not a fall/],[10,1,false,/1 ft ditch is not a fall/],[0,3,false,/stationary vehicle does not fall into a ditch/],[42,3,false,/42 mph this 3 ft ditch is not a fall: it is crossed, with a hazard/],[10,6,true,/6 ft ditch is not a fall: it has a ramp, so the crossing is a jump/]]) {
    resetGameplay();
    const {car,fall}=await setup({speed,widthFeet,hasRamp});
    let dice=0;const Previous=globalThis.Roll;globalThis.Roll=class extends Previous{constructor(formula){super(formula);dice++;}};
    const before=JSON.stringify(car.system);
    try{await assert.rejects(fall(),reason);}finally{globalThis.Roll=Previous;}
    assert.equal(dice,0);assert.equal(JSON.stringify(car.system),before);assert.equal(saved.collisionContacts,undefined);
  }
});

test("the ditch fall command resolves the falls Sacha's ruling added: 22 mph at 3 ft, and 60 mph at 6 ft without a ramp",async()=>{
  for(const [speed,widthFeet] of [[22,3],[60,6]]) {
    resetGameplay();
    const {car,fall}=await setup({speed,widthFeet});
    const report=await fall();
    assert.match(report,new RegExp(`falls into Trench \\(${widthFeet} ft\\) and hits the far wall head-on at ${speed} mph`));
    assert.equal(car.system.speed,0);
  }
});

test("a ditch that makes no fall is refused for that reason, not for a ramplate",async()=>{
  const {car,fall}=await setup({speed:30});
  await car.createEmbeddedDocuments("Item",[{type:"equipment",name:"Ramplate",system:{kind:"ramplate",mount:"front",durability:{value:1,max:1}}}]);
  await assert.rejects(fall(),/30 mph this 3 ft ditch is not a fall/);
});

test("a ramplate impact with the far wall is still left to the GM",async()=>{
  const {car,fall}=await setup({speed:15});
  await car.createEmbeddedDocuments("Item",[{type:"equipment",name:"Ramplate",system:{kind:"ramplate",mount:"front",durability:{value:1,max:1}}}]);
  const armor=JSON.stringify(car.system.armor);
  await assert.rejects(fall(),/A ram plate impact with a ditch wall or rubble is not covered, so it is not automated/);
  assert.equal(JSON.stringify(car.system.armor),armor);
});

test("bumper spikes are not rolled against the far wall",async()=>{
  const {car,fall}=await setup({speed:15});
  await car.createEmbeddedDocuments("Item",[{type:"equipment",name:"Spikes",system:{kind:"bumperSpikes",mount:"front",durability:{value:1,max:1}}}]);
  const rolled=[];const Previous=globalThis.Roll;globalThis.Roll=class extends Previous{constructor(formula){super(formula);rolled.push(formula);}};
  try{await fall();}finally{globalThis.Roll=Previous;}
  assert.equal(rolled[0],"1d6-1");assert.notEqual(rolled[1],"1d6","no spike die follows the impact roll");
});

test("a fall is not repeated while the counter stays in the ditch, and the record clears once it is out",async()=>{
  const {car,counter,fall}=await setup({speed:10});registerGameplay();
  await fall();
  await assert.rejects(fall(),/has stayed in contact with Trench/);
  await command("next");assert.equal(readContacts(saved.collisionContacts).length,1,"still touching the ditch");
  counter.y=800;await command("next");assert.deepEqual(saved.collisionContacts,[]);
});

test("a fixed-obstacle collision cannot target a ditch, and a ditch fall cannot target a fixed obstacle",async()=>{
  const {car,counter,ditch}=await setup({speed:10});
  await assert.rejects(command("obstacleCollision",car,{tokenUuid:counter.uuid,regionId:ditch.id,type:"head-on",obstacleDm:"1",phase:phaseKey(saved)}),/No fixed-obstacle Region|Choose a fixed-obstacle Region/);
  const tree=region("Tree",{kind:"fixedObstacle",dp:20},rect(100,480,30,20));
  await assert.rejects(command("ditchFall",car,{tokenUuid:counter.uuid,regionId:tree.id,phase:phaseKey(saved)}),/Choose a ditch Region/);
});
