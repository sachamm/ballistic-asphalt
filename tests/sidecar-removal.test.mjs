// SPDX-License-Identifier: GPL-3.0-only
// Issue #23, Sacha's decisions of 2026-12-23: taking a sidecar off a cycle is an Easy job. It goes into the parts
// inventory as one entry with its frame, suspension, side, armor (with its damage) and mounted parts, and installing
// that entry refits it, to this cycle or another after a transfer, with an Easy roll and no charge. Both update the
// built-sidecar record (the #242 lock) in the same ledger write.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {fundsBalance} from "../module/rules/funds-ledger.mjs";
import {maintenanceRequirements} from "../module/rules/maintenance.mjs";
import {SIDECAR_FRAMES,SIDECAR_SUSPENSIONS} from "../module/rules/cycles-trikes.mjs";
import {inventorySaleQuote,saleRefusal} from "../module/rules/inventory-sale.mjs";
import {refitPartIds,sidecarCarries,sidecarRemovalRefusal,storedSidecarEntry} from "../module/rules/sidecar-removal.mjs";
import {PRESETS} from "../module/data/equipment.mjs";
import {designFor} from "../module/services/gameplay.mjs";
import {resetGameplay,driver,vehicle,command} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);

const FACINGS=["front","rear","left","right","top","underbody"];
const gun=(id,extra={})=>({...structuredClone(PRESETS.gun),_id:id,system:{...structuredClone(PRESETS.gun.system),location:"equipment",mount:"right",onSidecar:true,...extra}});
// A heavy cycle with a heavy sidecar on the right, armored and carrying a gun. The fixture's 2d6 always rolls 6, so a
// Mechanic+3 passes an Easy job (and a Mechanic+0 fails it).
async function sidecarCycle({mechanic=3,name="Cycle",sidecar="heavySidecar",armor=true,armorType="plastic",metalFinish="plain",parts=[gun("sidecarGun00001")]}={}) {
  const p=driver(`${name} mechanic`),a=vehicle(name,p);p.system.mechanic=mechanic;
  a.system.design={body:"cycleHeavy",chassis:"standard",suspension:"heavy",plant:"cycle3",tire:"standard",armorType:"plastic",wheels:2,budget:0,sidecar,sidecarSide:"right",sidecarSuspension:"improved",sidecarArmorType:armorType,sidecarMetalFinish:metalFinish};
  a.system.tires=[{label:"Tire 1",corner:"front",value:4,max:4},{label:"Tire 2",corner:"rear",value:4,max:4}];
  a.system.armor=Object.fromEntries(FACINGS.map(side=>[side,{value:["front","rear"].includes(side)?10:0,max:["front","rear"].includes(side)?10:0,metal:0,metalMax:0}]));
  a.system.sidecarArmor=Object.fromEntries(FACINGS.map(side=>[side,{value:0,max:armor&&side==="right"?6:0,metal:0,metalMax:0}]));
  if(armor)a.system.sidecarArmor.right.value=6;
  game.actors.push(p,a);
  if(sidecar&&parts.length)await a.createEmbeddedDocuments("Item",parts,{keepId:true});
  await command("build",a);
  a.system.service={funds:1000,minutes:0,log:[],salvaged:[]};
  const service=payload=>command("service",a,{person:p.id,tools:"basic",...payload});
  return {p,a,remove:()=>service({operation:"removeSidecar"}),install:inventoryId=>service({operation:"installPart",target:`stock:${inventoryId}`}),service};
}
const stored=a=>a.system.service.salvaged.find(entry=>entry.system.kind==="sidecarFrame");

test("a stored sidecar keeps its frame, suspension, side, armor with its damage and its parts, priced as construction does",()=>{
  const design={body:"cycleHeavy",tire:"standard",sidecar:"heavySidecar",sidecarSide:"left",sidecarSuspension:"improved",sidecarArmorType:"fireproof"};
  const sidecarArmor={right:{value:2,max:6,metal:1,metalMax:2}};
  const link={_id:"link",name:"Link",type:"component",system:{kind:"weaponLink",linkMembers:["a","b"],linkAimedWeapon:"a"}};
  const entry=storedSidecarEntry({design,sidecarArmor,parts:[{_id:"gun",name:"Gun",type:"weapon",system:{kind:"projectile",onSidecar:true,durability:{value:1,max:3}}},link],inventoryId:"sc"});
  assert.equal(entry.name,"Sidecar (heavy, improved suspension, left side)");
  assert.deepEqual({frame:entry.system.sidecarFrame,suspension:entry.system.sidecarSuspension,side:entry.system.sidecarSide,armorType:entry.system.sidecarArmorType},{frame:"heavySidecar",suspension:"improved",side:"left",armorType:"fireproof"});
  assert.equal(entry.system.cost,SIDECAR_FRAMES.heavySidecar.cost*(1+SIDECAR_SUSPENSIONS.improved.costFactor)+50);
  assert.deepEqual(entry.system.sidecarArmor.right,{value:2,max:6,metal:1,metalMax:2});
  assert.deepEqual(entry.system.sidecarArmor.front,{value:0,max:0,metal:0,metalMax:0});
  assert.deepEqual(entry.system.mountedParts.map(part=>[part._id,part.system.durability?.value]),[[undefined,1],[undefined,undefined]],"parts keep their damage, without their old ids");
  assert.deepEqual([entry.system.mountedParts[1].system.linkMembers,entry.system.mountedParts[1].system.linkAimedWeapon],[[],""],"a stored link is emptied");
  assert.equal(sidecarCarries(entry),true);
  assert.equal(sidecarCarries(storedSidecarEntry({design,sidecarArmor:{},parts:[],inventoryId:"bare"})),false);
  assert.deepEqual(refitPartIds("abcdefghijklmnop",2),["abcdefghijklmn00","abcdefghijklmn01"]);
});

test("the GM takes the sidecar off with an Easy roll: stored with armor, damage and parts, cleared from the cycle, lock updated",async()=>{
  const {a,remove}=await sidecarCycle();
  a.system.sidecarArmor.right.value=4;
  a.items.get("sidecarGun00001").system.durability.value=1;
  const report=await remove();
  assert.match(report,/^Sidecar \(heavy, improved suspension, right side\): taken off Cycle into its parts inventory with its armor and 1 mounted part;/);
  const entry=stored(a);
  assert.equal(entry.removing,undefined,"the removal finished");
  assert.deepEqual(entry.system.sidecarArmor.right,{value:4,max:6,metal:0,metalMax:0});
  assert.deepEqual(entry.system.mountedParts.map(part=>[part.name,part.system.durability.value,part.system.onSidecar]),[[PRESETS.gun.name,1,true]]);
  assert.equal(a.items.get("sidecarGun00001"),undefined,"the gun came off with the sidecar");
  assert.deepEqual(a.system.sidecar,{attached:false,detachedSpeed:0,passengerId:"",frame:"",side:"",spaces:0});assert.equal(a.system.design.sidecar,"");
  assert.ok(FACINGS.every(face=>a.system.sidecarArmor[face].max===0));
  assert.deepEqual([a.system.armorTypes.sidecar,a.system.armorTypes.sidecarMetal],["",""],"no sidecar armor material is recorded");
  assert.deepEqual({recorded:a.system.originalConstruction.sidecarRecorded,sidecar:a.system.originalConstruction.sidecar,suspension:a.system.originalConstruction.sidecarSuspension},{recorded:true,sidecar:"",suspension:""});
  const [log]=a.system.service.log.filter(record=>record.operation==="removeSidecar");
  assert.equal(log.threshold,maintenanceRequirements({skill:3,difficulty:"easy",tools:"basic"}).threshold,"rolled as an Easy job");
  assert.equal(a.system.service.ledger[log.txId].kind,"service-removeSidecar","the result is a ledger write");
  assert.equal(fundsBalance(a.system.service),1000,"removal costs nothing");
  assert.equal(designFor(a).valid,true,"the cycle without its sidecar is still a valid design");
  await assert.rejects(remove(),/no sidecar/);
});

test("a failed removal changes nothing but the service log",async()=>{
  const {a,remove}=await sidecarCycle({mechanic:0});
  assert.match(await remove(),/^Taking the sidecar off failed/);
  assert.equal(a.system.design.sidecar,"heavySidecar");assert.ok(a.items.get("sidecarGun00001"));
  assert.deepEqual(a.system.service.salvaged,[]);
  assert.equal(a.system.service.log.at(-1).success,false);
});

test("removal is refused with a passenger aboard, a detached sidecar, a pending sidecar job, or during an encounter",async()=>{
  const {a,remove}=await sidecarCycle();
  a.system.sidecar.passengerId="someone";
  await assert.rejects(remove(),/passenger/);a.system.sidecar.passengerId="";
  a.system.sidecar.attached=false;
  await assert.rejects(remove(),/detached/);a.system.sidecar.attached=true;
  a.system.service.replacements=[{itemId:"sidecarGun00001",name:"Gun"}];
  await assert.rejects(remove(),/pending replacement/);a.system.service.replacements=[];
  a.system.service.armorStock=[{stockId:"s",section:"sidecar",facing:"right",layer:"plastic",remainingPoints:3,totalPoints:3}];
  await assert.rejects(remove(),/sidecar armor stock/);a.system.service.armorStock=[];
  a.system.service.salvaged=[{inventoryId:"g",name:"Gun",installing:{itemId:"x"},system:{kind:"projectile",onSidecar:true}}];
  await assert.rejects(remove(),/saved installation of a part on the sidecar/);
  a.system.service.salvaged=[{inventoryId:"m",name:"Magazine",system:{kind:"magazine",weaponId:"sidecarGun00001"}}];
  await assert.rejects(remove(),/magazine hardware bought for a sidecar weapon/);
  a.system.service.salvaged=[{inventoryId:"j",name:"Jettison joining",installing:{itemId:"y"},system:{kind:"jettisonJoining"}}];
  await assert.rejects(remove(),/saved installation of a part on the sidecar/,"the joining goes with the sidecar");
  a.system.service.salvaged=[];
  await command("start",a);
  await assert.rejects(remove(),/between encounters/);
  assert.equal(a.system.design.sidecar,"heavySidecar");
  assert.equal(sidecarRemovalRefusal({design:{body:"midsize",sidecar:""}},[]),"Only a cycle has a sidecar to remove.");
});

test("an interrupted removal keeps its saved roll; running it again finishes it without another roll",async()=>{
  const {a,remove}=await sidecarCycle();
  const remover=a.deleteEmbeddedDocuments;
  a.deleteEmbeddedDocuments=async()=>{throw new Error("network down");};
  await assert.rejects(remove(),/were not taken off the cycle/);
  const entry=stored(a);
  assert.deepEqual(entry.removing,{itemIds:["sidecarGun00001"]});
  assert.equal(a.system.design.sidecar,"","the roll's result is saved");
  // A half-removed sidecar can't be installed, moved or sold.
  assert.equal(saleRefusal(entry),`${entry.name} is still coming off its cycle; run Remove sidecar on that cycle again to finish first.`);
  await assert.rejects(command("service",a,{operation:"installPart",target:`stock:${entry.inventoryId}`,person:a.system.crew[0].actorId,tools:"basic"}),/still coming off/);
  const other=vehicle("Other",driver("Other driver"));game.actors.push(other);
  await assert.rejects(command("service",a,{operation:"transferStock",target:`stock:${entry.inventoryId}`,destinationUuid:other.uuid}),/still coming off/);
  // Nor can another sidecar be fitted while this one's parts are still on the cycle.
  a.system.service.salvaged.push({...structuredClone(entry),inventoryId:"other",removing:undefined});delete a.system.service.salvaged.at(-1).removing;
  await assert.rejects(command("service",a,{operation:"installPart",target:"stock:other",person:a.system.crew[0].actorId,tools:"basic"}),/Finish the last sidecar's removal/);
  a.system.service.salvaged.pop();
  a.deleteEmbeddedDocuments=remover;
  const rolls=a.system.service.log.length;
  // Finished from the saved roll: garage tools chosen now did nothing, so the report doesn't name them.
  const finished=await command("service",a,{operation:"removeSidecar",person:a.system.crew[0].actorId,tools:"garage"});
  assert.match(finished,/removal finished from its saved successful roll/);
  assert.doesNotMatch(finished,/Garage/);
  assert.equal(a.system.service.log.length,rolls,"no second roll");
  assert.equal(stored(a).removing,undefined);assert.equal(a.items.get("sidecarGun00001"),undefined);
});

test("a link on the cycle drops the sidecar's weapons and stops aiming at one; the stored link is emptied",async()=>{
  const {a,remove}=await sidecarCycle();
  await a.createEmbeddedDocuments("Item",[{_id:"bodyGun00000001",...gun("bodyGun00000001",{onSidecar:false,mount:"front"})},{_id:"bodyLink0000001",name:"Link",type:"component",system:{kind:"weaponLink",location:"equipment",linkMembers:["bodyGun00000001","sidecarGun00001"],linkAimedWeapon:"sidecarGun00001"}},{_id:"bodyLink0000002",name:"Aim only",type:"component",system:{kind:"smartLink",location:"equipment",linkMembers:["bodyGun00000001"],linkAimedWeapon:"sidecarGun00001"}}],{keepId:true});
  await remove();
  assert.deepEqual([a.items.get("bodyLink0000001").system.linkMembers,a.items.get("bodyLink0000001").system.linkAimedWeapon],[["bodyGun00000001"],""]);
  assert.deepEqual([a.items.get("bodyLink0000002").system.linkMembers,a.items.get("bodyLink0000002").system.linkAimedWeapon],[["bodyGun00000001"],""]);
  assert.equal(stored(a).system.mountedParts.length,1);
});

test("refitting on the same cycle is an Easy roll at no charge that restores the armor, its damage, the parts and the lock",async()=>{
  const {a,remove,install}=await sidecarCycle({armorType:"fireproof"});
  a.system.sidecarArmor.right.value=3;
  await remove();
  const entry=stored(a);
  a.system.design.sidecarArmorType="plastic";// the stored entry, not the cycle's leftover field, sets the material
  assert.match(await install(entry.inventoryId),/installPart succeeded/);
  assert.equal(fundsBalance(a.system.service),1000,"a stored sidecar refits free");
  assert.deepEqual({sidecar:a.system.design.sidecar,suspension:a.system.design.sidecarSuspension,side:a.system.design.sidecarSide,armorType:a.system.design.sidecarArmorType},{sidecar:"heavySidecar",suspension:"improved",side:"right",armorType:"fireproof"});
  assert.equal(a.system.sidecar.attached,true);
  assert.deepEqual(a.system.sidecarArmor.right,{value:3,max:6,metal:0,metalMax:0});
  const refitted=[...a.items.filter(item=>item.system.onSidecar)];
  assert.deepEqual(refitted.map(item=>item.name),[PRESETS.gun.name]);
  assert.deepEqual({sidecar:a.system.originalConstruction.sidecar,suspension:a.system.originalConstruction.sidecarSuspension},{sidecar:"heavySidecar",suspension:"improved"});
  assert.equal(stored(a),undefined,"the entry is released");
  const [log]=a.system.service.log.filter(record=>record.operation==="installPart");
  assert.equal(log.threshold,maintenanceRequirements({skill:3,difficulty:"easy",tools:"basic"}).threshold);
  assert.equal(designFor(a).valid,true);
});

test("an interrupted refit creates its parts only once",async()=>{
  const {a,remove,install}=await sidecarCycle();
  await remove();
  const entry=stored(a),update=a.update.bind(a);
  let refuse=true;
  a.update=async change=>{if(refuse&&"system.design.sidecar" in change){refuse=false;throw new Error("network down");}return update(change);};
  await assert.rejects(install(entry.inventoryId),/not fitted/);
  assert.equal(a.items.filter(item=>item.system.onSidecar).length,1,"its parts were created");
  assert.equal(a.system.design.sidecar,"");
  const rolls=a.system.service.log.length;
  assert.match(await install(entry.inventoryId),/installation finished from its saved successful roll/);
  assert.equal(a.system.service.log.length,rolls,"no second roll");
  assert.equal(a.items.filter(item=>item.system.onSidecar).length,1,"and not again");
  assert.equal(a.system.design.sidecar,"heavySidecar");
});

test("a stored sidecar moves to another cycle and is refitted there",async()=>{
  const first=await sidecarCycle({name:"First",armorType:"fireproof",metalFinish:"reflective"});
  const second=await sidecarCycle({name:"Second",sidecar:"",armor:false});
  await first.remove();
  const entry=stored(first.a);
  await command("service",first.a,{operation:"transferStock",target:`stock:${entry.inventoryId}`,destinationUuid:second.a.uuid});
  const moved=stored(second.a);
  assert.ok(moved);assert.equal(stored(first.a),undefined);
  await second.install(moved.inventoryId);
  assert.equal(second.a.system.design.sidecar,"heavySidecar");
  assert.deepEqual(second.a.system.sidecarArmor.right,{value:6,max:6,metal:0,metalMax:0});
  assert.equal(second.a.items.filter(item=>item.system.onSidecar).length,1);
  assert.equal(second.a.system.originalConstruction.sidecar,"heavySidecar");
  assert.deepEqual([second.a.system.design.sidecarArmorType,second.a.system.design.sidecarMetalFinish],["fireproof","reflective"]);
  assert.deepEqual([second.a.system.armorTypes.sidecar,second.a.system.armorTypes.sidecarMetal],["fireproof","reflective"],"recorded as the built sidecar armor");
  await command("build",second.a);// the armor type and sidecar locks accept the refitted sidecar
  assert.equal(designFor(second.a).valid,true);
});

test("a stored sidecar with armor or parts sells as the sum of its pieces, each at half its salvage value",async()=>{
  const {a,remove}=await sidecarCycle({metalFinish:"reflective"});
  // Heavy sidecar armor is $5 a point: plastic at 1x, reflective metal at 2.75x (#246).
  Object.assign(a.system.sidecarArmor.right,{value:3,max:6,metal:1,metalMax:2});
  a.system.installedArmor={};// set up by hand, so built without an armor record (#23)
  a.items.get("sidecarGun00001").system.durability.value=1;
  await remove();
  const entry=stored(a),frame=(SIDECAR_FRAMES.heavySidecar.cost*(1+SIDECAR_SUSPENSIONS.improved.costFactor)+50)/2;
  const quote=inventorySaleQuote(entry,{design:a.system.design,armor:a.system.armor});
  assert.deepEqual(quote.lines.map(line=>[line.label,line.listPrice,line.repairCost,line.price]),[
    ["frame",frame*2,0,frame],
    ["right plastic armor",30,150,0],// 6 points at $5; patching 3 holes at $50 costs more than the armor
    ["right metal armor",27.5,250,0],// 2 points at $13.75; one reflective metal point costs $50 x 2.5 x 2 to reweld
    [PRESETS.gun.name,1000,300,350]// the gun's hardware price; 2 hits cost three tenths to mend
  ]);
  assert.equal(quote.price,Math.round((frame+350)*100)/100);
  assert.equal(saleRefusal(entry),null);
  const report=await command("sellInventory",a,{target:`stock:${entry.inventoryId}`});
  assert.match(report,/sold Sidecar \(heavy, improved suspension, right side\) for \$[\d.]+, half of each piece's list price less its repair: frame .*right plastic armor \$0 \(half of \$30 list price less \$150 repair, 3\/6 points\).*1\/3 DP/);
  assert.equal(fundsBalance(a.system.service),1000+quote.price);
  assert.equal(stored(a),undefined);
  const [log]=a.system.service.log.filter(record=>record.operation==="sale");
  assert.equal(log.amount,quote.price);assert.equal(log.lines.length,4);
});

test("a bare stored sidecar sells as a frame",async()=>{
  const bare=await sidecarCycle({name:"Bare",armor:false,parts:[]});
  await bare.remove();
  const frame=stored(bare.a);
  const quote=inventorySaleQuote(frame,{design:bare.a.system.design,armor:bare.a.system.armor});
  assert.equal(quote.price,frame.system.cost/2);assert.equal(quote.lines,undefined);
});

test("a mounted part that can't be priced stops the whole sale",()=>{
  const entry=storedSidecarEntry({design:{body:"cycleHeavy",tire:"standard",sidecar:"lightSidecar"},sidecarArmor:{},parts:[{name:"Mystery",type:"component",system:{kind:"notAPart",onSidecar:true,durability:{value:1,max:1}}}],inventoryId:"m"});
  assert.throws(()=>inventorySaleQuote(entry,{design:{body:"cycleHeavy",tire:"standard",armorType:"plastic"},armor:{}}),/Mystery/);
});
