// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,driver,vehicle,token,command,scene} from "./support/gameplay-fixture.mjs";
import {designFor} from "../module/services/gameplay.mjs";
import {RAMPLATE_CONTACT_CASES} from "./fixtures/classic-2014-ramplate.mjs";
beforeEach(resetGameplay);

for(const participant of ["A","B"])for(const sample of RAMPLATE_CONTACT_CASES)test(`collision ram plate ${participant}: ${sample.name}`,async()=>{
  const p=driver("Pilot A"),q=driver("Pilot B"),a=vehicle("Car A",p),b=vehicle("Car B",q);
  game.actors.push(p,q,a,b);
  const plated=participant==="A"?a:b;
  // Keep both cars inside mass modifier one, independent of carried plate mass.
  for(const actor of [a,b])await actor.createEmbeddedDocuments("Item",[{type:"component",name:"Fixture ballast",system:{kind:"cargo",location:"cargo",weight:500,spaces:0,cost:0,durability:{value:1,max:1}}}]);
  for(const data of sample.items)await plated.createEmbeddedDocuments("Item",[{type:"component",name:"Fixture plate",system:structuredClone(data)}]);
  for(const actor of [a,b])assert(designFor(actor).weight>=4001&&designFor(actor).weight<=8000);
  const source=token(a,400,400,0),target=token(b,400,400,180);canvas.scene=scene;
  await command("start");
  a.system.speed=20;b.system.speed=0;
  const sideA=participant==="A"?sample.side:"front",sideB=participant==="B"?sample.side:"front";
  const beforeA=a.system.armor[sideA].value,beforeB=b.system.armor[sideB].value;
  const dice=[];
  globalThis.Roll=class{constructor(formula){this.formula=formula;}async evaluate(){dice.push(this.formula);this.total=6;this.dice=[{results:[{result:6,active:true}]}];return this;}};
  await command("collision",a,{tokenUuid:source.uuid,targetUuid:target.uuid,type:"head-on",sideA,sideB});
  assert.deepEqual(dice,["1d6"]);
  const damageA=sample.active?(participant==="A"?3:12):6,damageB=sample.active?(participant==="A"?12:3):6;
  assert.equal(beforeA-a.system.armor[sideA].value,damageA);
  assert.equal(beforeB-b.system.armor[sideB].value,damageB);
});

test("a front plate does not bypass contact admission or consume impact dice at a distance",async()=>{
  const p=driver("Pilot A"),q=driver("Pilot B"),a=vehicle("Car A",p),b=vehicle("Car B",q);
  game.actors.push(p,q,a,b);
  await command("preset",a,{preset:"ramplate"});
  const source=token(a,400,400,0),target=token(b,1400,400,180);canvas.scene=scene;
  await command("start");
  const snapshot=()=>JSON.stringify({actors:game.actors.map(actor=>({record:actor.toObject(),items:actor.items.map(item=>item.toObject())})),poses:scene.tokens.map(t=>[t.x,t.y,t.rotation]),encounter:game.settings.get()});
  const before=snapshot();let dice=0;
  globalThis.Roll=class{constructor(){dice++;throw new Error("Unexpected impact roll");}};
  await assert.rejects(command("collision",a,{tokenUuid:source.uuid,targetUuid:target.uuid,type:"head-on"}),/actual contact/);
  assert.equal(dice,0);assert.equal(snapshot(),before);
});
