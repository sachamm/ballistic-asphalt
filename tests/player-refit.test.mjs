// SPDX-License-Identifier: GPL-3.0-only
// Issue #23, Sacha's ruling of 2026-12-24: "Players run refit on their own cars. They can buy, install, take off,
// sell and repair between fights. The GM's client still checks every rule, makes the rolls and moves the money, so
// nothing is free. A GM needs to be connected. Corrections and free edits stay GM-only."
// Requests go through the real dispatcher (execute, as the chat command hook calls it) and the GM query handler, with
// the authenticated requester; the fixture's "owner" owns every document unless a test says otherwise, "observer"
// owns none.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,driver,vehicle,gun,command,gm,owner,observer} from "./support/gameplay-fixture.mjs";
import {designFor,encounter,execute,phaseKey,requestGmQuery,requestGmQueryReport,resolveGmQuery} from "../module/services/gameplay.mjs";
import {fundsBalance} from "../module/rules/funds-ledger.mjs";
import {GARAGE_TOOL_ACTIONS,garageToolsNote,MECHANIC_NOT_OWNED,REFIT_NOT_OWNER,assertRefitRequester,mechanicRefusal,refitRefusal} from "../module/rules/refit-access.mjs";
import {ARMOR_EXCEEDS_RECORD,LOCKED_SERVICE} from "../module/rules/record-locks.mjs";
import {checkVehicleUpdate} from "../module/services/record-locks.mjs";
import {removeArmor} from "../module/services/armor-removal.mjs";
import {storedArmorFit} from "../module/rules/armor-removal.mjs";
import {plasticUnit} from "../module/rules/armor-type-change.mjs";
beforeEach(()=>{resetGameplay();ui.notifications.warn=()=>{};});

const OWN=/You must own this vehicle/;
// The fixture's gun() returns the first item, which on a built car is its power unit.
const testGun=async a=>{await gun(a);return a.items.find(item=>item.name==="Test gun");};
const notOwnedBy=document=>{document.testUserPermission=(user,level)=>user.isGM||level==="OBSERVER";};
async function car({skill=3,funds=5000}={}) {
  const p=driver("Mechanic"),a=vehicle("Car",p);p.system.mechanic=skill;game.actors.push(p,a);
  await command("build",a);
  a.system.service={funds,minutes:0,log:[],salvaged:[],replacements:[]};
  return {p,a,mech:{person:p.id,tools:"basic"}};
}
// The dispatcher as the chat command hook runs it, for this requester.
const as=(user,action,actor,payload={})=>execute({action,actorUuid:actor.uuid,payload:{phase:phaseKey(encounter()),...payload}},user);
const query=(user,action,actor,payload={})=>resolveGmQuery({action,actorUuid:actor.uuid,payload},{user});

// --- The owner runs refit ------------------------------------------------------------------------------------------
test("the owner buys and installs a weapon and armor; the GM's side prices, rolls and debits",async()=>{
  const {a,mech}=await car();
  const items=a.items.length;
  assert.match(await as(owner,"purchaseWeapon",a,{...mech,preset:"gun",mount:"front"}),/^Purchased /);
  assert.equal(a.items.length,items+1);
  assert.ok(fundsBalance(a.system.service)<5000,"the price came off the vehicle's funds");
  const front=a.system.armor.front.max;
  assert.match(await query(owner,"purchaseArmor",a,{...mech,facing:"front",layer:"plastic",points:3}),/Installed 3 plastic armor points/);
  assert.equal(a.system.armor.front.max,front+3);
});

test("the owner repairs, salvages, takes armor off, reinstalls it and sells from the inventory",async()=>{
  const {a,mech}=await car();
  const weapon=await testGun(a);weapon.system.durability.value=1;
  assert.match(await as(owner,"service",a,{...mech,operation:"repair",target:weapon.id}),/succeeded/);
  assert.match(await as(owner,"service",a,{...mech,operation:"salvage",target:weapon.id}),/succeeded/);
  assert.match(await as(owner,"service",a,{...mech,operation:"removeArmor",facing:"front",layer:"plastic",points:3}),/taken off/);
  const armor=a.system.service.salvaged.find(entry=>entry.system.kind==="storedArmor");
  assert.match(await as(owner,"service",a,{...mech,operation:"installPart",target:`stock:${armor.inventoryId}`}),/Installed 3 stored/);
  const part=a.system.service.salvaged.find(entry=>entry.name==="Test gun"),before=fundsBalance(a.system.service);
  assert.match(await query(owner,"sellInventory",a,{target:`stock:${part.inventoryId}`}),/sold Test gun/);
  assert.ok(fundsBalance(a.system.service)>before);
});

test("the owner transfers stored parts between two cars they own, but not to a car they don't",async()=>{
  const {a,mech}=await car();
  const weapon=await testGun(a);
  await as(owner,"service",a,{...mech,operation:"salvage",target:weapon.id});
  const [entry]=a.system.service.salvaged;
  const {a:mine}=await car(),{a:theirs}=await car();notOwnedBy(theirs);
  await assert.rejects(as(owner,"service",a,{operation:"transferStock",target:`stock:${entry.inventoryId}`,destinationUuid:theirs.uuid}),/Choose another owned vehicle/);
  await as(owner,"service",a,{operation:"transferStock",target:`stock:${entry.inventoryId}`,destinationUuid:mine.uuid});
  assert.equal(mine.system.service.salvaged.at(-1).name,"Test gun");
});

// --- Who may ask -----------------------------------------------------------------------------------------------------
test("a user who doesn't own the vehicle is refused every refit request, and nothing changes",async()=>{
  const {a,mech}=await car();
  const weapon=await testGun(a);weapon.system.durability.value=1;
  const before=structuredClone(a.system.service);
  await assert.rejects(as(observer,"purchaseWeapon",a,{...mech,preset:"gun",mount:"front"}),OWN);
  await assert.rejects(query(observer,"purchaseArmor",a,{...mech,facing:"front",layer:"plastic",points:3}),OWN);
  await assert.rejects(as(observer,"service",a,{...mech,operation:"repair",target:weapon.id}),OWN);
  await assert.rejects(query(observer,"sellInventory",a,{target:"stock:x"}),OWN);
  assert.deepEqual(a.system.service,before);
  // The services' own check, should another route reach them.
  assert.equal(refitRefusal(a,observer),REFIT_NOT_OWNER);
  assert.equal(refitRefusal(a,owner),null);assert.equal(refitRefusal(a,gm),null);
  assert.throws(()=>assertRefitRequester(a,undefined),new RegExp(REFIT_NOT_OWNER));
});

test("a player's mechanic must be their own character; the GM may use anyone",async()=>{
  const {a,p,mech}=await car();
  notOwnedBy(p);
  const weapon=await testGun(a);weapon.system.durability.value=1;
  await assert.rejects(as(owner,"purchaseWeapon",a,{...mech,preset:"gun",mount:"front"}),error=>error.message===MECHANIC_NOT_OWNED);
  await assert.rejects(query(owner,"purchaseArmor",a,{...mech,facing:"front",layer:"plastic",points:3}),error=>error.message===MECHANIC_NOT_OWNED);
  await assert.rejects(as(owner,"service",a,{...mech,operation:"repair",target:weapon.id}),error=>error.message===MECHANIC_NOT_OWNED);
  assert.equal(mechanicRefusal(p,gm),null);
  assert.match(await command("service",a,{...mech,operation:"repair",target:weapon.id}),/succeeded/);
});

// Garage work (+2, Classic p. 41), Sacha's ruling of 2026-12-24: "Players can choose it themselves, and the chat report
// shows it."
const GARAGE=/ Garage tools were used \(\+2 to the mechanic's roll\), chosen by Pat\.$/;
test("the owner chooses garage tools on every kind of route, and each report says so",async()=>{
  owner.name="Pat";
  try{
    const {a,mech}=await car();const garage={...mech,tools:"garage"};
    const weapon=await testGun(a);weapon.system.durability.value=1;
    // Chat commands: a repair, a removal, an installation from the inventory and a purchase that installs.
    assert.match(await as(owner,"service",a,{...garage,operation:"repair",target:weapon.id}),new RegExp(`succeeded.*${GARAGE.source}`));
    assert.equal(a.system.service.log.at(-1).tools,"garage");
    assert.match(await as(owner,"service",a,{...garage,operation:"removeArmor",facing:"front",layer:"plastic",points:3}),GARAGE);
    const armor=a.system.service.salvaged.find(entry=>entry.system.kind==="storedArmor");
    assert.match(await as(owner,"service",a,{...garage,operation:"installPart",target:`stock:${armor.inventoryId}`}),GARAGE);
    assert.match(await as(owner,"purchaseWeapon",a,{...garage,preset:"gun",mount:"rear"}),/^Purchased /);
    assert.match(await as(owner,"purchaseWeapon",a,{...garage,preset:"gun",mount:"left"}),GARAGE);
    // GM query purchases, resolved by the handler and through the requester's own report card.
    assert.match(await query(owner,"purchaseArmor",a,{...garage,facing:"front",layer:"plastic",points:3}),GARAGE);
    // The owner's client asks the GM's; the handler runs as the GM with the owner as the authenticated sender.
    game.user=owner;const chat=globalThis.ChatMessage;globalThis.ChatMessage={create:async data=>data};
    gm.query=async(name,data)=>{game.user=gm;try{return await resolveGmQuery(data,{user:owner});}finally{game.user=owner;}};
    try{
      const card=await requestGmQueryReport("purchaseArmor",a.uuid,{...garage,facing:"left",layer:"plastic",points:2});
      assert.equal(card.flags["ballistic-asphalt"].status,"complete",card.content);
      assert.match(card.content,/Garage tools were used \(\+2 to the mechanic.{1,6}s roll\), chosen by Pat\./);
    }finally{globalThis.ChatMessage=chat;delete gm.query;}
  }finally{delete owner.name;game.user=gm;}
});

test("garage tools are named for the GM too, never for a job without a mechanic, and a non-owner is still refused",async()=>{
  const {a,mech}=await car();
  const weapon=await testGun(a);weapon.system.durability.value=1;
  const before=structuredClone(a.system.service);
  await assert.rejects(as(observer,"service",a,{...mech,tools:"garage",operation:"repair",target:weapon.id}),OWN);
  await assert.rejects(query(observer,"purchaseArmor",a,{...mech,tools:"garage",facing:"front",layer:"plastic",points:3}),OWN);
  assert.deepEqual(a.system.service,before);
  assert.match(await command("service",a,{...mech,tools:"garage",operation:"repair",target:weapon.id}),/succeeded.* Garage tools were used \(\+2 to the mechanic's roll\), chosen by the requester\.$/);
  // Other tools add nothing; a stock transfer uses no mechanic, so the tools in its request are not reported.
  assert.doesNotMatch(await command("service",a,{...mech,operation:"salvage",target:weapon.id}),/Garage/);
  const {a:other}=await car();const [entry]=a.system.service.salvaged;
  assert.doesNotMatch(await command("service",a,{tools:"garage",operation:"transferStock",target:`stock:${entry.inventoryId}`,destinationUuid:other.uuid}),/Garage/);
  assert.equal(garageToolsNote({action:"sellInventory",payload:{tools:"garage"}},gm),null);
  // The sheet's metal finish change is sent as changeArmorType, which the note covers.
  const {readFileSync}=await import("node:fs");
  assert.match(readFileSync(new URL("../module/sheets/record-sheet.mjs",import.meta.url),"utf8"),/changeMetalFinish: function\(\) \{return this\._command\("changeArmorType",\{[^}]*tools:this\._input\("serviceTools"\)/);
  assert.ok(GARAGE_TOOL_ACTIONS.has("changeArmorType"));
});

test("corrections and free grants stay GM-only: funds entries, stuck transfers, a drowned power unit, wheels and departure mass",async()=>{
  const {a}=await car();
  await assert.rejects(as(owner,"adjustServiceFunds",a,{amount:100,note:"Sponsor"}),/Only the GM/);
  await assert.rejects(as(owner,"clearStuckTransfer",a,{target:"stock:x"}),/Only the GM clears a stuck transfer/);
  await assert.rejects(query(owner,"clearDrowned",a),/Only the GM/);
  await assert.rejects(as(owner,"wheel",a,{tire:0}),/GM/);
  await assert.rejects(as(owner,"recordTripMass",a,{mass:3000}),/Only the GM/);
});

test("refit waits for a connected GM, and only between encounters",async()=>{
  const {a,mech}=await car();
  game.users.activeGM=null;
  await assert.rejects(requestGmQuery("purchaseArmor",a.uuid,{...mech,facing:"front",layer:"plastic",points:3}),/A connected GM is required for this work/);
  game.users.activeGM=gm;
  await command("start",a);
  await assert.rejects(as(owner,"purchaseWeapon",a,{...mech,preset:"gun",mount:"front"}),/between encounters/);
  await assert.rejects(as(owner,"service",a,{...mech,operation:"removeArmor",facing:"front",layer:"plastic",points:3}),/between encounters/);
  await assert.rejects(query(owner,"sellInventory",a,{target:"stock:x"}),/between encounters/);
});

// --- Money and inventory are not hand-edited ---------------------------------------------------------------------------
test("a player can't hand-edit service funds, the ledger or the parts inventory, before or after the build; the GM can",async()=>{
  const p=driver("Mechanic"),fresh=vehicle("Car",p);game.actors.push(p,fresh);
  const {a}=await car();
  for(const vehicle of [fresh,a])for(const changes of [{"system.service.funds":99999},{"system.service.fundsBase":99999},{"system.service.ledger.x":{delta:5000}},{"system.service.salvaged":[{name:"Free gun",system:{cost:1}}]},{system:{service:{minutes:0}}}]) {
    const warnings=[];ui.notifications.warn=text=>warnings.push(text);
    assert.equal(checkVehicleUpdate(vehicle,changes,{},owner.id),false,JSON.stringify(changes));
    assert.deepEqual(warnings,[LOCKED_SERVICE]);
    assert.equal(checkVehicleUpdate(vehicle,changes,{},gm.id),true);
  }
  assert.equal(checkVehicleUpdate(fresh,{"system.notes":"x"},{},owner.id),true,"other fields of an unbuilt vehicle stay open");
});

// --- Follow-ups from #257's review -----------------------------------------------------------------------------------
test("no inventory service starts while armor is over its record, armor or not",async()=>{
  const {a,mech}=await car();
  const weapon=await testGun(a);
  await command("service",a,{...mech,operation:"salvage",target:weapon.id});
  a.system.armor.front.max+=5;a.system.armor.front.value+=5;
  const [entry]=a.system.service.salvaged;
  await assert.rejects(command("service",a,{...mech,operation:"installPart",target:`stock:${entry.inventoryId}`}),error=>error.message===ARMOR_EXCEEDS_RECORD);
  await assert.rejects(command("service",a,{...mech,operation:"salvageTire",target:"tire:0"}),error=>error.message===ARMOR_EXCEEDS_RECORD);
});

test("taking armor off runs the design check before the roll, refusing an error the removal adds",async()=>{
  const {a,p}=await car();
  const rolls=[];
  await assert.rejects(removeArmor(a,{section:"body",facing:"front",layer:"plastic",points:3,tools:"basic"},p,async formula=>{rolls.push(formula);return {total:6};},null,(items,armor)=>armor?{valid:false,errors:["A design rule refuses this."]}:{valid:true,errors:[]}),/A design rule refuses this\./);
  assert.deepEqual(rolls,[]);
});

test("stored armor in the inventory adds no design weight: taking points off lowers the weight by exactly their weight",async()=>{
  const {a,mech}=await car();
  const before=designFor(a).weight,unit=plasticUnit(a.system.design,"body","plastic");
  await command("service",a,{...mech,operation:"removeArmor",facing:"front",layer:"plastic",points:3});
  assert.equal(a.system.service.salvaged.length,1);
  assert.equal(designFor(a).weight,Math.round(before-unit.weight*3));
});

test("stored armor that doesn't record its body is refused with a clear reason",async()=>{
  const {a}=await car();
  const entry={inventoryId:"old",name:"Stored plastic armor (front, 3 points)",storedArmor:{section:"body",facing:"front",armorType:"plastic",points:3},system:{kind:"storedArmor",cost:30,weight:15,durability:{value:3,max:3}}};
  assert.throws(()=>storedArmorFit(entry,a.system),/doesn't record the body it was made for, so it can't be matched to a vehicle; it can still be sold or transferred\./);
});

test("the sheet shows refit controls to the owner, keeps GM corrections GM-only and says when no GM is connected",async()=>{
  const {readFileSync}=await import("node:fs");
  const template=readFileSync(new URL("../templates/record-sheet.hbs",import.meta.url),"utf8");
  assert.match(template,/\{\{#if vehicle\}\}\{\{#if refitAllowed\}\}\{\{#unless encounterActive\}\}<details class="ba-panel"><summary data-focus-key="campaign-service">Campaign service<\/summary>\{\{#unless gmConnected\}\}<p class="ba-action-unavailable" data-refit-no-gm>No GM is connected\./);
  assert.match(template,/\{\{#if refitAllowed\}\}\{\{#if initialized\}\}<p id="\{\{purchaseHelpIds\.weapon\}\}"/);
  assert.match(template,/\{\{#if gm\}\}<div class="ba-controls"><label>Service funds adjustment/);
  assert.match(template,/transfer unfinished\{\{#if @root\.gm\}\} <button type="button" data-action="clearStuckTransfer"/);
  // Garage tools are offered to whoever sees the service controls (Sacha, 2026-12-24).
  assert.match(template,/<option value="portable">Portable workshop<\/option><option value="garage">Garage \(\+2\)<\/option><\/select>/);
  assert.match(template,/\{\{#if gm\}\}\{\{#if plantDrowned\}\}<div class="ba-buttons"><button type="button" data-action="clearDrowned">/);
  const sheet=readFileSync(new URL("../module/sheets/record-sheet.mjs",import.meta.url),"utf8");
  assert.match(sheet,/refitAllowed:vehicle&&refitRefusal\(document,game\.user\)===null,gmConnected:this\._gmConnected/);
  assert.match(sheet,/this\._gmConnected=Boolean\(game\.users\?\.activeGM\);/);
  // The owner can choose what to buy: the preset selector is shown to them after the first build too.
  assert.match(sheet,/presetAllowed:mayAddEquipment\(document,game\.user\)\|\|game\.user\.isGM\|\|refitRefusal\(document,game\.user\)===null/);
  assert.match(sheet,/mechanics:!refit\?\[\]:game\.actors\.filter\(actor=>actor\.type==="driver"&&mechanicRefusal\(actor,game\.user\)===null\)/);
});
