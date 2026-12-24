// SPDX-License-Identifier: GPL-3.0-only
// Issue #23: weapons and accessories bought for a sidecar (Classic p. 53) go
// through the same paid purchase and resumable installation as body parts. The
// design check applies the sidecar's mounting, space and load rules; the
// p. 52 ten-percent charge is waived only for a vacant original sidecar slot.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {fundsBalance} from "../module/rules/funds-ledger.mjs";
import {accessoryPlan,weaponDesignKey,weaponPlan,weaponPurchaseQuote} from "../module/rules/purchases.mjs";
import {PRESETS} from "../module/data/equipment.mjs";
import {resetGameplay,driver,vehicle,command} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);

const FACINGS=["front","rear","left","right","top","underbody"];
// A heavy cycle with an unarmored heavy sidecar on the right (Classic p. 52: 3 spaces, 750 lb).
async function sidecarCycle({mechanic=3,funds=5000,fit=[]}={}) {
  const p=driver("Mechanic"),a=vehicle("Cycle",p);p.system.mechanic=mechanic;
  a.system.design={body:"cycleHeavy",chassis:"standard",suspension:"heavy",plant:"cycle3",tire:"standard",armorType:"plastic",wheels:2,budget:0,sidecar:"heavySidecar",sidecarSide:"right",sidecarSuspension:"light",sidecarArmorType:"plastic"};
  a.system.tires=[{label:"Tire 1",corner:"front",value:4,max:4},{label:"Tire 2",corner:"rear",value:4,max:4}];
  a.system.armor=Object.fromEntries(FACINGS.map(side=>[side,{value:["front","rear"].includes(side)?10:0,max:["front","rear"].includes(side)?10:0,metal:0,metalMax:0}]));
  a.system.sidecarArmor=Object.fromEntries(FACINGS.map(side=>[side,{value:0,max:0,metal:0,metalMax:0}]));
  game.actors.push(p,a);
  for(const [id,data] of fit)await a.createEmbeddedDocuments("Item",[{...structuredClone(PRESETS.gun),_id:id,system:{...structuredClone(PRESETS.gun.system),location:"equipment",...data}}],{keepId:true});
  await command("build",a);
  a.system.service={funds,minutes:0,log:[],salvaged:[]};
  const buy=(action,payload)=>command(action,a,{person:p.id,tools:"basic",...payload});
  return {p,a,buy};
}

test("a weapon bought for the sidecar is mounted on it, priced like a body weapon with the retrofit charge",async()=>{
  const {a,buy}=await sidecarCycle();
  const report=await buy("purchaseWeapon",{preset:"gun",mount:"right",sidecar:true});
  // $1000 gun, $500 of ammunition, $100 retrofit.
  assert.match(report,/\$1600, including \$100 retrofit surcharge/);
  const bought=a.items.find(item=>item.type==="weapon");
  assert.deepEqual({onSidecar:bought.system.onSidecar,mount:bought.system.mount},{onSidecar:true,mount:"right"});
  assert.equal(fundsBalance(a.system.service),3400);
});

test("the sidecar's mounting rules refuse an inner-side or turret weapon and parts kept off sidecars, before any charge",async()=>{
  const {a,buy}=await sidecarCycle();
  await assert.rejects(buy("purchaseWeapon",{preset:"gun",mount:"left",sidecar:true}),/Sidecar weapons can only mount on front, rear, or right/);
  await assert.rejects(buy("purchaseWeapon",{preset:"gun",mount:"turret",sidecar:true}),/Sidecar weapons can only mount on front, rear, or right/);
  await assert.rejects(buy("purchaseAccessory",{preset:"bumperSpikesFront",sidecar:true}),/Mount bumper spikes on the main vehicle, not a sidecar/);
  await assert.rejects(buy("purchaseAccessory",{preset:"wheelguard",corner:"front",sidecar:true}),/not for the sidecar/);
  assert.equal(fundsBalance(a.system.service),5000);assert.deepEqual(a.system.service.log,[]);assert.deepEqual(a.system.service.salvaged,[]);
});

test("an accessory bought for the sidecar is installed on it",async()=>{
  const {a,buy}=await sidecarCycle();
  assert.match(await buy("purchaseAccessory",{preset:"extinguisher",sidecar:true}),/\$330, including \$30 retrofit/);
  const fitted=a.items.find(item=>item.system.kind==="extinguisher");
  assert.equal(fitted.system.onSidecar,true);
});

test("sidecar parts need the sidecar present and attached, at purchase and at installation",async()=>{
  const {p,a,buy}=await sidecarCycle({mechanic:0});
  await buy("purchaseAccessory",{preset:"extinguisher",sidecar:true});
  // Mechanic 0 with basic tools fails the Easy roll on 6: the paid part waits in the inventory.
  const entry=a.system.service.salvaged[0];assert.equal(entry.system.onSidecar,true);
  a.system.sidecar.attached=false;
  await assert.rejects(buy("purchaseWeapon",{preset:"gun",mount:"right",sidecar:true}),/sidecar is detached/);
  p.system.mechanic=3;
  await assert.rejects(command("service",a,{operation:"installPart",target:`stock:${entry.inventoryId}`,person:p.id,tools:"basic"}),/is for the sidecar, which is detached/);
  a.system.sidecar.attached=true;
  await command("service",a,{operation:"installPart",target:`stock:${entry.inventoryId}`,person:p.id,tools:"basic"});
  assert.equal(a.items.find(item=>item.system.kind==="extinguisher").system.onSidecar,true);
  const bare=vehicle("Car",driver("Driver"));game.actors.push(bare);await command("build",bare);
  bare.system.service={funds:5000,minutes:0,log:[],salvaged:[]};
  await assert.rejects(command("purchaseWeapon",bare,{preset:"gun",mount:"front",sidecar:true,person:p.id,tools:"basic"}),/has no sidecar/);
});

test("first build keys sidecar parts apart: refilling an original sidecar slot is waived, the same weapon on the body is not",async()=>{
  const {a,buy}=await sidecarCycle({fit:[["sidecarGun000001",{mount:"front",onSidecar:true}]]});
  assert.equal(a.system.originalWeapons.sidecarKeys,true);
  assert.deepEqual(a.system.originalWeapons.slots.map(slot=>slot.key),[weaponDesignKey(a.items.get("sidecarGun000001"),{sidecarKeys:true})]);
  await command("removeEquipment",a,{itemId:"sidecarGun000001"});
  await buy("purchaseWeapon",{preset:"gun",mount:"front"});
  assert.equal(a.system.service.log.at(-2).retrofitCost,100,"a body weapon does not fill the sidecar's slot");
  await buy("purchaseWeapon",{preset:"gun",mount:"front",sidecar:true});
  assert.equal(a.system.service.log.at(-2).retrofitCost,0);assert.equal(a.system.service.log.at(-2).originalMatch,true);
});

test("an original sidecar accessory slot is refilled without the charge, while the body's copy pays it",async()=>{
  const {p,a,buy}=await sidecarCycle();
  await a.createEmbeddedDocuments("Item",[{...structuredClone(PRESETS.extinguisher),_id:"sidecarExting001",system:{...structuredClone(PRESETS.extinguisher.system),location:"equipment",onSidecar:true}}],{keepId:true});
  a.system.originalAccessories={recorded:false,origin:"",sidecarKeys:false,slots:[]};
  await command("start");await command("end");
  assert.equal(a.system.originalAccessories.sidecarKeys,true);
  await command("removeEquipment",a,{itemId:"sidecarExting001"});
  await buy("purchaseAccessory",{preset:"extinguisher"});
  assert.equal(a.system.service.log.at(-2).retrofitCost,30);
  await buy("purchaseAccessory",{preset:"extinguisher",sidecar:true});
  assert.equal(a.system.service.log.at(-2).retrofitCost,0);
  void p;
});

test("a sidecar part that overfills the sidecar is refused before any charge",async()=>{
  const {a,buy}=await sidecarCycle();
  await a.createEmbeddedDocuments("Item",[{_id:"sidecarFiller001",name:"Sidecar filler",type:"component",system:{kind:"accessory",location:"equipment",onSidecar:true,weight:0,cost:0,spaces:3,durability:{value:1,max:1}}}],{keepId:true});
  await assert.rejects(buy("purchaseAccessory",{preset:"extinguisher",sidecar:true}),/Sidecar interior space exceeded/);
  assert.equal(fundsBalance(a.system.service),5000);assert.deepEqual(a.system.service.salvaged,[]);
  // The body still has room for the same part.
  await buy("purchaseAccessory",{preset:"extinguisher"});
  assert.equal(a.items.find(item=>item.system.kind==="extinguisher").system.onSidecar,undefined);
});

test("a plan recorded before sidecar keys keeps sharing its slots between the body and the sidecar",()=>{
  const gun=(extra)=>({type:"weapon",system:{...structuredClone(PRESETS.gun.system),location:"equipment",mount:"front",...extra}});
  const legacy={recorded:true,origin:"first-build",slots:[{key:weaponDesignKey(gun({onSidecar:true})),count:1}]};
  // The shared key, as such plans recorded it, so a body weapon still fills that slot.
  assert.equal(weaponPurchaseQuote(gun(),legacy,[]).originalMatch,true);
  assert.equal(weaponPurchaseQuote(gun({onSidecar:true}),legacy,[]).originalMatch,true);
  assert.equal(weaponPurchaseQuote(gun(),legacy,[gun({onSidecar:true})]).originalMatch,false,"one shared slot, already filled");
  // New plans keep them apart.
  const keyed=weaponPlan([gun({onSidecar:true})]);
  assert.equal(weaponPurchaseQuote(gun(),keyed,[]).originalMatch,false);
  assert.equal(weaponPurchaseQuote(gun({onSidecar:true}),keyed,[]).originalMatch,true);
  const accessories=accessoryPlan([{type:"component",system:{...structuredClone(PRESETS.extinguisher.system),location:"equipment",onSidecar:true}}]);
  assert.equal(accessories.sidecarKeys,true);assert.match(accessories.slots[0].key,/^\["sidecar",/);
});
