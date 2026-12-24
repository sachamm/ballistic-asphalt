// SPDX-License-Identifier: GPL-3.0-only
// Issue #236, Sacha's decision of 2026-12-23: a tire type change swaps the whole set; the new set costs its normal
// price with no p. 52 retrofit charge and installs as a Trivial job (p. 41); each tire taken off becomes its
// own inventory entry with its damage; a stored tire fits only a vehicle with the same tire type.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,driver,vehicle,command,gm,owner,observer} from "./support/gameplay-fixture.mjs";
import {fundsBalance} from "../module/rules/funds-ledger.mjs";
import {TIRES} from "../module/rules/construction.mjs";
import {tireTypeChange,tireChangeQuote,tireChangeOffer,currentTireSpec} from "../module/rules/tire-change.mjs";
import {resolveGmQuery} from "../module/services/gameplay.mjs";
beforeEach(resetGameplay);

// The fixture's 2d6 always rolls 6: a Mechanic+3 passes a Trivial job with basic tools.
async function car({funds=5000}={}) {
  const p=driver("Mechanic"),a=vehicle("Car",p);p.system.mechanic=3;game.actors.push(p,a);await command("build",a);
  a.system.service={funds,minutes:0,log:[],salvaged:[],replacements:[]};
  return {p,a,payload:{person:p.id,tools:"basic"}};
}

test("the change prices the whole set at the new tires' normal price and stores every tire still on a wheel",()=>{
  const design={body:"midsize",tire:"standard",steelbelt:false,radial:false,offroad:false,tireFireproof:false};
  const tires=[{label:"FL",value:4,max:4},{label:"FR",value:1,max:4},{label:"RL",value:0,max:4,missing:true},{label:"RR",value:4,max:4}];
  const plan=tireTypeChange(design,tires,{tire:"reinforced"});
  assert.equal(plan.unit.cost,TIRES.reinforced[0]);assert.equal(plan.unit.dp,TIRES.reinforced[2]);
  assert.equal(plan.count,4);assert.equal(plan.total,4*TIRES.reinforced[0],"every wheel gets a new tire, the missing one too");
  assert.deepEqual(plan.removed.map(({tire})=>tire.label),["FL","FR","RR"],"a missing tire has nothing to store");
  assert.throws(()=>tireTypeChange(design,tires,{tire:"standard"}),/already has these tires/);
  assert.throws(()=>tireTypeChange(design,tires,{tire:"standard",radial:true,offroad:true}),/cannot be combined/);
  assert.throws(()=>tireTypeChange(design,tires,{tire:"bogus"}),/tire type/);
  assert.throws(()=>tireTypeChange(design,[{...tires[0],wheelLost:true}],{tire:"solid"}),/wheel replacement/);
  // An option alone is a change of type.
  assert.equal(tireTypeChange(design,tires,{tire:"standard",steelbelt:true}).spec.steelbelt,true);
  assert.match(tireChangeQuote(design,tires,{tire:"reinforced"}),new RegExp(`^\\$${4*TIRES.reinforced[0]}: 4 tires at \\$${TIRES.reinforced[0]} each \\(${TIRES.reinforced[2]} DP\\), no retrofit charge; Trivial installation\\. 3 old tires go to the parts inventory with their damage\\.$`));
  assert.equal(tireChangeQuote(design,tires,currentTireSpec(design)),"The vehicle already has these tires.");
  const offer=tireChangeOffer(design,tires);
  assert.deepEqual(offer.types.filter(type=>type.selected).map(type=>type.value),["standard"]);
  assert.ok(offer.options.every(option=>option.checked===false));
});

test("a tire change charges the new set with no retrofit charge, fits it at full DP and stores each old tire with its damage",async()=>{
  const {a,payload}=await car();
  const old=a.system.design.tire,count=a.system.tires.length;
  a.system.tires[0].value=1;a.system.tires[1].missing=true;a.system.tires[1].value=0;
  const report=await command("changeTireType",a,{...payload,tire:"reinforced"});
  const [unit,,dp]=TIRES.reinforced;
  assert.match(report,new RegExp(`^Fitted ${count} reinforced tires for \\$${unit*count} \\(\\$${unit} each, no retrofit charge\\); ${count-1} old tires stored in the parts inventory`));
  assert.equal(fundsBalance(a.system.service),5000-unit*count);
  assert.equal(a.system.design.tire,"reinforced");
  assert.ok(a.system.tires.every(tire=>tire.value===dp&&tire.max===dp&&!tire.missing),"the whole set is new");
  const stored=a.system.service.salvaged;
  assert.equal(stored.length,count-1,"the missing tire is not stored");
  assert.ok(stored.every(entry=>entry.system.kind==="tire"&&entry.tireSpec.tire===old&&entry.inventoryId));
  assert.equal(stored[0].system.durability.value,1,"each stored tire keeps its own damage");
  assert.equal(new Set(stored.map(entry=>entry.inventoryId)).size,stored.length);
  const [record]=a.system.service.log.filter(entry=>entry.operation==="changeTires");
  assert.equal(record.retrofitCost,0);assert.equal(record.success,true);assert.deepEqual(record.stored,stored.map(entry=>entry.inventoryId));
  // The old tires no longer match the vehicle's tire type.
  a.system.tires[0].missing=true;
  await assert.rejects(command("service",a,{...payload,operation:"installPart",target:`stock:${stored[0].inventoryId}`,tire:0}),/must match the vehicle's tire specification/);
  // The same request again changes nothing and charges nothing.
  await assert.rejects(command("changeTireType",a,{...payload,tire:"reinforced"}),/already has these tires/);
  assert.equal(fundsBalance(a.system.service),5000-unit*count);
});

test("a tire change the funds cannot cover is refused before anything is written",async()=>{
  const {a,payload}=await car({funds:10});
  const before=structuredClone({design:a.system.design,tires:a.system.tires,service:a.system.service});
  await assert.rejects(command("changeTireType",a,{...payload,tire:"solid"}),/costs \$\d+ from the vehicle's service funds/);
  assert.deepEqual({design:a.system.design,tires:a.system.tires,service:a.system.service},before);
});

test("only the owner or the GM changes tires, through the GM query",async()=>{
  const {a,payload}=await car();
  await assert.rejects(resolveGmQuery({action:"changeTireType",actorUuid:a.uuid,payload:{...payload,tire:"reinforced"}},{user:observer}),/You must own this vehicle/);
  assert.match(await resolveGmQuery({action:"changeTireType",actorUuid:a.uuid,payload:{...payload,tire:"reinforced"}},{user:gm}),/^Fitted \d+ reinforced tires/);
});
