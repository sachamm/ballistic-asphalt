// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {construction} from "../module/rules/construction.mjs";
import {dependentDestructions,ramplateAtContact,STATUS_KINDS} from "../module/rules/equipment.mjs";
import {PRESETS} from "../module/data/equipment.mjs";
import {partPurchaseQuote} from "../module/rules/purchases.mjs";
import {equipmentGateFor} from "../module/rules/equipment-gating.mjs";
import {resetGameplay,driver,vehicle,token,command,scene} from "./support/gameplay-fixture.mjs";
import {designFor} from "../module/services/gameplay.mjs";
import {fundsBalance} from "../module/rules/funds-ledger.mjs";
beforeEach(resetGameplay);

const decoy=(extra={})=>({type:"component",system:{...structuredClone(PRESETS.decoyRamplate.system),...extra}});
const increment=(design,items=[decoy()])=>{
  const bare=construction(design),fitted=construction({...design,items});
  return {cost:fitted.cost-bare.cost,weight:fitted.weight-bare.weight,errors:fitted.errors};
};

// Classic p. 57: a decoy face costs and weighs as much as five points of the
// vehicle's front armor, including special-material modifiers. Mid-size armor
// is $16 and 8 lb per plastic point (p. 49); each value below is worked by hand.
test("decoy ram face prices as five front armor points of the vehicle's material",()=>{
  const midsize={body:"midsize",armor:{front:10}};
  assert.deepEqual(increment(midsize),{cost:80,weight:40,errors:[]});
  assert.deepEqual(increment({...midsize,armorType:"fireproof"}),{cost:160,weight:40,errors:[]});
  const reflective=increment({...midsize,armorType:"reflective"});
  assert.equal(Math.round(reflective.cost*100)/100,88);assert.equal(Math.round(reflective.weight*100)/100,44);
  // A metal-only front facing uses metal's 2.5 cost and five weight factors.
  assert.deepEqual(increment({body:"midsize",metal:{front:4}}),{cost:200,weight:200,errors:[]});
  // A mixed front uses the vehicle's plastic material (documented interpretation).
  assert.deepEqual(increment({body:"midsize",armor:{front:10},metal:{front:4}}),{cost:80,weight:40,errors:[]});
  // Body armor rates change the result: a van's plastic point is $30 and 14 lb.
  assert.deepEqual(increment({body:"van",plant:"car5",armor:{front:10}}),{cost:150,weight:70,errors:[]});
  // A packed spare is priced as cargo but is not an installed face.
  const spare=construction({body:"cycleMedium",plant:"cycle2",items:[decoy({location:"cargo"})]});
  assert(!spare.errors.some(error=>/ram face/.test(error)));
});

test("ram faces follow the p. 57 family list and decoys mount only at the front",()=>{
  const errors=(design,items)=>construction({...design,items}).errors.filter(error=>/ram face/.test(error));
  for(const kind of ["ramplate","decoyRamplate"]) {
    const face={type:"component",system:{kind,mount:"front"}};
    assert.deepEqual(errors({body:"cycleMedium",plant:"cycle2"},[face]),["Cycles cannot carry a real or decoy ram face."],kind);
    assert.deepEqual(errors({body:"trikeLight",plant:"cycle2"},[face]),["Only reversed trikes can carry a real or decoy ram face."],kind);
    assert.deepEqual(errors({body:"trikeLight",plant:"cycle2",reversed:true},[face]),[],kind);
    assert.deepEqual(errors({body:"midsize"},[face]),[],kind);
  }
  assert.deepEqual(errors({body:"midsize"},[decoy({mount:"rear"})]),["A decoy ram face mounts only at the front."]);
});

test("a decoy face never transforms collision damage and is destroyed with front armor",()=>{
  const face={id:"decoy",system:{...structuredClone(PRESETS.decoyRamplate.system),location:"equipment"}};
  assert.equal(ramplateAtContact([face],"front"),false);
  const plant={id:"plant",system:{kind:"plant",durability:{value:0}}};
  assert.deepEqual(dependentDestructions([plant,face]),[]);
  assert.deepEqual(dependentDestructions([face],{frontArmorLost:true}),["decoy"]);
  const spare={id:"spare",system:{...face.system,location:"cargo"}},lost={id:"lost",system:{...face.system,durability:{value:0}}};
  assert.deepEqual(dependentDestructions([spare,lost],{frontArmorLost:true}),[]);
  assert(STATUS_KINDS.includes("decoyRamplate"));
  const readiness=equipmentGateFor("decoyRamplate");
  assert.deepEqual(readiness.readyActions,["passive"]);
});

test("an installed decoy face leaves a head-on impact at ordinary damage",async()=>{
  const p=driver("Pilot A"),q=driver("Pilot B"),a=vehicle("Car A",p),b=vehicle("Car B",q);
  game.actors.push(p,q,a,b);
  for(const actor of [a,b])await actor.createEmbeddedDocuments("Item",[{type:"component",name:"Fixture ballast",system:{kind:"cargo",location:"cargo",weight:500,spaces:0,cost:0,durability:{value:1,max:1}}}]);
  await command("preset",a,{preset:"decoyRamplate"});
  for(const actor of [a,b])assert(designFor(actor).weight>=4001&&designFor(actor).weight<=8000);
  const source=token(a,400,400,0),target=token(b,400,400,180);canvas.scene=scene;
  await command("start");
  a.system.speed=20;b.system.speed=0;
  const beforeA=a.system.armor.front.value,beforeB=b.system.armor.front.value;
  globalThis.Roll=class{constructor(formula){this.formula=formula;}async evaluate(){this.total=6;this.dice=[{results:[{result:6,active:true}]}];return this;}};
  await command("collision",a,{tokenUuid:source.uuid,targetUuid:target.uuid,type:"head-on",sideA:"front",sideB:"front"});
  assert.equal(beforeA-a.system.armor.front.value,6);
  assert.equal(beforeB-b.system.armor.front.value,6);
});

test("depleting the front facing destroys an installed decoy face during play",async()=>{
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);
  await command("preset",a,{preset:"decoyRamplate"});const face=a.items[0];
  assert.equal(face.system.kind,"decoyRamplate");
  a.system.armor.front.value=2;await command("damage",a,{side:"front",amount:1});
  assert.equal(face.system.durability.value,1);
  await command("damage",a,{side:"front",amount:1});
  assert.equal(face.system.durability.value,0);
});

test("campaign retrofits reject a decoy face instead of quoting a zero price",()=>{
  assert.throws(()=>partPurchaseQuote(structuredClone(PRESETS.decoyRamplate),{design:{body:"midsize",armorType:"plastic"},armor:{front:10}}),/purchase price/);
});

test("the campaign accessory purchase command refuses a decoy face without spending funds or stocking it",async()=>{
  const p=driver("Mechanic"),a=vehicle("Car",p);p.system.mechanic=3;game.actors.push(p,a);await command("build",a);
  a.system.service={funds:1000,minutes:0,log:[],salvaged:[]};
  await assert.rejects(command("purchaseAccessory",a,{preset:"decoyRamplate",person:p.id,tools:"basic"}),/purchase price/);
  assert.equal(fundsBalance(a.system.service),1000);assert.deepEqual(a.system.service.log,[]);assert.deepEqual(a.system.service.salvaged,[]);
  assert(!a.items.some(item=>item.system.kind==="decoyRamplate"));
});
