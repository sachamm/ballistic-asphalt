// SPDX-License-Identifier: GPL-3.0-only
// An unconscious or dead carrier drops the obstacle in their own square (Sacha, 2026-12-25; Classic p. 23).
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {carryingObstacle} from "../module/rules/obstacle-carrying.mjs";
import {obstacleOperation} from "../module/services/obstacle-carrying.mjs";
import {resetGameplay,driver,token,command,scene,phases,RegionDocument,gmNotices} from "./support/gameplay-fixture.mjs";
beforeEach(()=>{resetGameplay();let next=0;foundry.utils.randomID=()=>`id${++next}`;});

const store=()=>game.settings.get("ballistic-asphalt","carriedObstacles");
async function carrying({active=true}={}) {
  const p=driver("Carrier");p.system.pedestrian={pace:"stationary"};game.actors.push(p);
  const foot=Object.assign(token(p,100,100,0),{width:0.25,height:0.25});canvas.scene=scene;
  const crate=new RegionDocument();crate.name="Crate";crate.documentName="Region";
  Object.assign(crate.source,{name:"Crate",shapes:[{type:"rectangle",x:125,y:100,width:50,height:50,anchorX:0,anchorY:0,rotation:0,gridBased:false,hole:false}],flags:{"ballistic-asphalt":{terrain:{kind:"obstacle"}}}});
  scene.regions.push(crate);
  await command("pickUpObstacle",p,{regionId:crate.id});assert.equal(scene.regions.length,0);
  if(active)await command("start");
  return {p,foot};
}
const dropped=p=>{
  assert.equal(carryingObstacle(p.system),false);assert.deepEqual(store(),{});assert.equal(scene.regions.length,1);
  const [shape]=[...scene.regions][0].source.shapes;assert.deepEqual([shape.x+shape.width/2,shape.y+shape.height/2],[113,113],"on the carrier's own square, centre (112.5, 112.5) to a pixel");
};

for(const [name,out] of [["killed",p=>{p.system.health.value=0;}],["knocked unconscious",p=>{p.system.health.value=1;}],["gassed unconscious",p=>{p.system.personalEffects={unconscious:50};}]])
  test(`a carrier ${name} drops the obstacle at the phase end`,async()=>{
    const {p}=await carrying();out(p);
    assert.match(await phases(1),/Carrier is unconscious or dead and drops the obstacle\. Carrier: put down Crate/);dropped(p);
    assert.doesNotMatch(await phases(1),/drops the obstacle/);assert.equal(scene.regions.length,1);
  });

test("the command that knocks them out drops it at once, in or out of an encounter",async()=>{
  for(const active of [true,false]) {
    resetGameplay();const {p}=await carrying({active});
    assert.match(await command("injurePerson",p,{amount:2}),/drops the obstacle/,String(active));dropped(p);
  }
});

test("one already out in a world saved before the rule drops it when its encounter resumes",async()=>{
  const {p}=await carrying({active:false});p.system.health.value=1;
  assert.match(await command("start"),/drops the obstacle/);dropped(p);
});

for(const [name,change] of [["stunned",p=>{p.system.personalEffects={stunned:50};}],["prone",p=>{p.system.pedestrian.prone=true;}],["aboard a vehicle",p=>{p.system.health.value=1;p.system.onFoot=false;}]])
  test(`a carrier who is ${name} keeps it`,async()=>{
    const {p}=await carrying();change(p);assert.doesNotMatch(String(await phases(1)),/drops the obstacle/);assert.equal(carryingObstacle(p.system),true);assert.equal(scene.regions.length,0);
  });

test("a pending put-down ends with the drop, and only one obstacle is placed",async()=>{
  const {p}=await carrying();await command("putDownObstacle",p);assert.ok(obstacleOperation(p));p.system.health.value=1;
  await phases(1);dropped(p);assert.equal(obstacleOperation(p),null);assert.notEqual(p.system.personalOperation?.kind,"obstacleCarry");
  await phases(6);assert.equal(scene.regions.length,1);
});

test("a drop that can't be saved is reported to the GM and tried again",async()=>{
  const {p}=await carrying();p.system.health.value=1;const create=scene.createEmbeddedDocuments;
  scene.createEmbeddedDocuments=async()=>{throw new Error("disconnected");};
  const notices=gmNotices();
  try{assert.match(await phases(1),/could not be set down \(the GM has the reason\)/);}finally{scene.createEmbeddedDocuments=create;}
  assert.ok(notices.length>0);assert.equal(carryingObstacle(p.system),true);assert.equal(scene.regions.length,0);
  assert.match(await phases(1),/drops the obstacle/);dropped(p);
});

test("between encounters a drop that can't be saved is reported at once",async()=>{
  const {p}=await carrying({active:false}),create=scene.createEmbeddedDocuments,notices=gmNotices();
  scene.createEmbeddedDocuments=async()=>{throw new Error("disconnected");};
  try{assert.match(await command("injurePerson",p,{amount:2}),/could not be set down \(the GM has the reason\)/);}finally{scene.createEmbeddedDocuments=create;}
  assert.ok(notices.length>0);assert.equal(carryingObstacle(p.system),true);
});

test("a carrier who comes round while it is being set down is not reported as a failure",async()=>{
  const {p}=await carrying();p.system.health.value=1;const create=scene.createEmbeddedDocuments,notices=gmNotices();
  scene.createEmbeddedDocuments=async()=>{p.system.health.value=3;throw new Error("disconnected");};
  try{assert.doesNotMatch(String(await phases(1)),/could not be set down/);}finally{scene.createEmbeddedDocuments=create;}
  assert.ok(notices.every(text=>!/can no longer carry/.test(text)));assert.equal(carryingObstacle(p.system),true);
});
