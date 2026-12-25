// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {execute,encounter,designFor} from "../module/services/gameplay.mjs";
import {accessoryPurchasePart,accessoryPurchaseQuote} from "../module/services/purchases.mjs";
import {PRESETS} from "../module/data/equipment.mjs";
import {purchaseBlocker} from "../module/rules/purchase-readiness.mjs";
import {purchaseAvailabilityText,PURCHASE_INPUTS,PURCHASE_ACTIONS} from "../module/sheets/purchase-availability.mjs";
import {resetGameplay,driver,vehicle,token,command,gm,owner,scene} from "./support/gameplay-fixture.mjs";
import {fundsBalance} from "../module/rules/funds-ledger.mjs";
beforeEach(resetGameplay);

async function fixture({funds=5000,level=3,build=true}={}) {
  const mechanic=driver("Mechanic"),car=vehicle("Car",mechanic);mechanic.system.mechanic=level;game.actors.push(mechanic,car);
  if(build)await command("build",car);
  car.system.service={fundsBase:funds,ledger:{},ledgerVersion:1,minutes:0,log:[],salvaged:[]};
  return {mechanic,car};
}
const ACTION={weapon:"purchaseWeapon",accessory:"purchaseAccessory"};
const explain=(f,kind,payload,user=gm)=>purchaseBlocker({
  kind,vehicle:f.car,user,active:encounter().active,preset:payload.preset,mount:payload.mount,corner:payload.corner,tools:payload.tools,
  items:f.car.items.contents,system:f.car.system,mechanic:game.actors.get(payload.person),designFor:items=>designFor(f.car,items),
  accessoryPart:part=>accessoryPurchasePart(f.car,part),accessoryQuote:part=>accessoryPurchaseQuote(f.car,part)
});
const purchase=(f,kind,payload,user=gm)=>execute({action:ACTION[kind],actorUuid:f.car.uuid,payload},user);
const snapshot=f=>structuredClone({service:f.car.system.service,items:f.car.items.length,originalWeapons:f.car.system.originalWeapons,originalAccessories:f.car.system.originalAccessories});
// The explanation's reason must be the service's own refusal for the same
// selection, and the refused purchase must spend, stock and record nothing.
async function sameRefusal(f,kind,payload,{user=gm,remedy=/^$/}={}) {
  const explained=explain(f,kind,payload,user),before=snapshot(f);
  assert.ok(explained,"an explanation is shown");
  assert.match(explained.remedy,remedy);
  await assert.rejects(purchase(f,kind,payload,user),error=>{assert.equal(error.message,explained.reason);return true;});
  assert.deepEqual(snapshot(f),before,"the refused purchase writes nothing");
  return explained;
}
const weapon=(f,extra)=>({preset:"gun",mount:"front",person:f.mechanic.id,tools:"basic",...extra});
const accessory=(f,extra)=>({preset:"wheelguard",corner:"front-left",person:f.mechanic.id,tools:"basic",...extra});

test("legal weapon and accessory purchases have no explanation and the service buys them",async()=>{
  const f=await fixture();
  assert.equal(explain(f,"weapon",weapon(f)),null);
  assert.equal(explain(f,"accessory",accessory(f)),null);
  assert.match(await purchase(f,"weapon",weapon(f)),/^Purchased /);
  assert.match(await purchase(f,"accessory",accessory(f)),/^Purchased /);
});

const cases=[
  ["a mechanic the player doesn't own","weapon",async f=>{f.mechanic.testUserPermission=(user,level)=>user.isGM||level==="OBSERVER";return {};},{user:owner}],
  ["garage tools for a player","weapon",async()=>({tools:"garage"}),{user:owner}],
  ["an unconscious mechanic","weapon",async f=>{f.mechanic.system.health.value=1;return {};}],
  ["a missing mechanic","accessory",async()=>({person:""})],
  ["portable tools without a shop case","weapon",async()=>({tools:"portable"}),{remedy:/^Choose other tools, or carry a working portable shop case on this vehicle\.$/}],
  ["portable tools without a shop case (accessory)","accessory",async()=>({tools:"portable"}),{remedy:/Choose other tools/}],
  ["a component preset for a weapon purchase","weapon",async()=>({preset:"extinguisher"})],
  ["an unknown preset","weapon",async()=>({preset:"gone"})],
  ["an invalid weapon mount","weapon",async()=>({mount:"underbody"})],
  ["exceeding turret capacity","weapon",async()=>({mount:"turret"})],
  ["a weapon preset for an accessory purchase","accessory",async()=>({preset:"gun"})],
  ["an integral roll frame","accessory",async()=>({preset:"rollCage"})],
  ["an unknown wheel position","accessory",async()=>({corner:"middle"})],
  ["an occupied wheel position","accessory",async f=>{await command("preset",f.car,{preset:"wheelguard"});await command("configureWheelguard",f.car,{itemId:f.car.items.at(-1).id,corner:"front-left",plastic:5,metal:0});return {};}],
];
for(const [label,kind,prepare,options] of cases)test(`Buy ${kind} explains the service refusal: ${label}`,async()=>{
  const f=await fixture();
  const extra=await prepare(f);
  await sameRefusal(f,kind,(kind==="weapon"?weapon:accessory)(f,extra),options);
});

test("an incomplete original design is explained",async()=>{
  const f=await fixture({build:false});
  const explained=await sameRefusal(f,"weapon",weapon(f));
  assert.equal(explained.reason,"Complete the original design before purchasing campaign modifications.");
});

test("a changed original chassis is explained with the construction refusal",async()=>{
  const f=await fixture();f.car.system.design.suspension="light";
  await sameRefusal(f,"accessory",accessory(f));
});

test("a funds shortfall names the exact amount, and adding it clears the refusal",async()=>{
  const f=await fixture({funds:100});
  const explained=await sameRefusal(f,"weapon",weapon(f),{remedy:/^Add \$1500 to this vehicle's service funds\.$/});
  assert.equal(explained.reason,"Purchase requires $1600 from the vehicle's service funds ($100 retrofit surcharge).");
  f.car.system.service.fundsBase=1599;
  assert.match(explain(f,"weapon",weapon(f)).remedy,/^Add \$1 to/);
  f.car.system.service.fundsBase=1599.999;
  assert.equal(explain(f,"weapon",weapon(f)).remedy,"","a sub-cent shortfall names no $0 remedy");
  f.car.system.service.fundsBase=1600;
  assert.equal(explain(f,"weapon",weapon(f)),null);
  await purchase(f,"weapon",weapon(f));
  assert.equal(fundsBalance(f.car.system.service),0);
});

test("an accessory shortfall names the exact amount",async()=>{
  const f=await fixture({funds:40});
  const explained=await sameRefusal(f,"accessory",accessory(f),{remedy:/^Add \$15 to this vehicle's service funds\.$/});
  assert.equal(explained.reason,"Purchase requires $55 from the vehicle's service funds ($5 retrofit surcharge).");
});

test("an installation beyond the mechanic names the lowest Mechanic level the table allows",async()=>{
  const f=await fixture({level:-1});
  const explained=await sameRefusal(f,"weapon",weapon(f),{remedy:/^Choose a mechanic with Mechanic \+\d or better\.$/});
  assert.equal(explained.reason,"This job cannot be attempted at this mechanic level.");
  const level=Number(explained.remedy.match(/\+(\d)/)[1]);
  f.mechanic.system.mechanic=level;
  assert.equal(explain(f,"weapon",weapon(f)),null);
  if(level>0){f.mechanic.system.mechanic=level-1;assert.ok(explain(f,"weapon",weapon(f)),"the named level is the lowest");}
  f.mechanic.system.mechanic=-1;
  await sameRefusal(f,"accessory",accessory(f),{remedy:/^Choose a mechanic with Mechanic \+\d or better\.$/});
});

test("a working portable shop clears the tools refusal",async()=>{
  const f=await fixture();
  await sameRefusal(f,"weapon",weapon(f,{tools:"portable"}),{remedy:/portable shop case/});
  await f.car.createEmbeddedDocuments("Item",Array.from({length:4},()=>structuredClone(PRESETS.portableShopCase)));
  assert.equal(explain(f,"weapon",weapon(f,{tools:"portable"})),null);
});

test("an active encounter is explained with a generic remedy",async()=>{
  const f=await fixture();token(f.car,0,400,0);canvas.scene=scene;await command("start");
  assert.equal(encounter().active,true);
  const explained=await sameRefusal(f,"weapon",weapon(f),{remedy:/^Purchases resume once the encounter ends\.$/});
  assert.equal(explained.reason,"Purchase and install campaign equipment between encounters.");
});

test("the sheet adapter explains only the button matching the preset, and selected-record admission",async()=>{
  const f=await fixture({funds:40});
  const selection={preset:"wheelguard",mount:"front",corner:"front-left",mechanic:f.mechanic.id,tools:"basic"};
  const view=(extra,user=gm)=>purchaseAvailabilityText({vehicle:f.car,user,state:encounter(),selection:{...selection,...extra},actors:game.actors,resolveUuid:uuid=>game.actors.find(actor=>actor.uuid===uuid)??null,designFor:items=>designFor(f.car,items),accessoryPart:payload=>accessoryPurchasePart(f.car,payload),accessoryQuote:part=>accessoryPurchaseQuote(f.car,part)});
  const send=(kind,extra={},user=gm)=>{const s={...selection,...extra};return purchase(f,kind,{preset:s.preset,mount:s.mount,corner:s.corner,person:s.mechanic,tools:s.tools},user);};
  assert.deepEqual(view(),{weapon:"",accessory:"Buy accessory unavailable for this selection: Purchase requires $55 from the vehicle's service funds ($5 retrofit surcharge). Add $15 to this vehicle's service funds."});
  assert.deepEqual(view({preset:"gun"}),{weapon:"Buy weapon unavailable for this selection: Purchase requires $1600 from the vehicle's service funds ($100 retrofit surcharge). Add $1560 to this vehicle's service funds.",accessory:""});
  // Neither button is explained for a preset the sheet already disables both for.
  const personal=Object.keys(PRESETS).find(key=>!["weapon","component"].includes(PRESETS[key].type));
  if(personal)assert.deepEqual(view({preset:personal}),{weapon:"",accessory:""});
  assert.deepEqual(view({preset:""}),{weapon:"",accessory:""});
  // The vehicle's owner gets the same explanation as the GM (Sacha, 2026-12-24).
  assert.deepEqual(view({},owner),view());
  const permission=f.car.testUserPermission;f.car.testUserPermission=()=>false;
  const unowned=view().accessory;
  assert.equal(unowned,"Buy accessory unavailable for this selection: You must own this vehicle.");
  await assert.rejects(send("accessory"),error=>{assert.equal(unowned,`Buy accessory unavailable for this selection: ${error.message}`);return true;});
  f.car.testUserPermission=permission;
  f.car.system.service.fundsBase=5000;
  assert.deepEqual(view(),{weapon:"",accessory:""});
  assert.deepEqual(view({preset:"gun"}),{weapon:"",accessory:""});
  // The dispatcher admits the selected mechanic; that refusal is the command's own message.
  const outside=driver("Outside mechanic");game.actors.push(outside);outside.system.rules={profileVersion:99};
  const mechanicText=view({mechanic:outside.id,preset:"gun"}).weapon;
  assert.match(mechanicText,/Unsupported rules profile/);
  await assert.rejects(send("weapon",{mechanic:outside.id,preset:"gun"}),error=>{assert.equal(mechanicText,`Buy weapon unavailable for this selection: ${error.message}`);return true;});
  // An unsupported vehicle or crew record is left to the service.
  f.mechanic.system.rules={profileVersion:99};
  assert.deepEqual(view({tools:"portable"}),{weapon:"",accessory:""});
  f.mechanic.system.rules=undefined;
  assert.match(view({tools:"portable"}).accessory,/no working portable shop case/);
  f.car.system.rules={...f.car.system.rules,profileVersion:99};
  assert.deepEqual(view({tools:"portable"}),{weapon:"",accessory:""});
  assert.deepEqual(Object.keys(PURCHASE_INPUTS),["preset","mount","corner","mechanic","tools"]);
});

test("during an encounter an unsupported participant leaves the explanation to the service",async()=>{
  const f=await fixture();token(f.car,0,400,0);canvas.scene=scene;await command("start");
  const other=vehicle("Other",driver("Other driver"));game.actors.push(other);
  const view=state=>purchaseAvailabilityText({vehicle:f.car,user:gm,state,selection:{preset:"gun",mount:"front",corner:"",mechanic:"",tools:"basic"},actors:game.actors,resolveUuid:uuid=>game.actors.find(actor=>actor.uuid===uuid)??null,designFor:items=>designFor(f.car,items),accessoryPart:payload=>accessoryPurchasePart(f.car,payload),accessoryQuote:part=>accessoryPurchaseQuote(f.car,part)});
  // The mechanic control is hidden during an encounter, so none is sent.
  const text=view(encounter()).weapon;
  assert.equal(text,"Buy weapon unavailable for this selection: Purchase and install campaign equipment between encounters. Purchases resume once the encounter ends.");
  await assert.rejects(purchase(f,"weapon",{preset:"gun",mount:"front",person:"",tools:"basic"}),error=>{assert.equal(text,`Buy weapon unavailable for this selection: ${error.message} Purchases resume once the encounter ends.`);return true;});
  other.system.rules={profileVersion:99};
  assert.deepEqual(view({...encounter(),participants:[...encounter().participants,other.uuid]}),{weapon:"",accessory:""});
});

test("an unknown purchase kind is a caller error, not a refusal",()=>{
  assert.throws(()=>purchaseBlocker({kind:"armor",user:gm,system:{}}),RangeError);
});

test("the sheet connects each explanation to its Buy button",()=>{
  const template=readFileSync(new URL("../templates/record-sheet.hbs",import.meta.url),"utf8");
  assert.match(template,/\{\{#if refitAllowed\}\}\{\{#if initialized\}\}<p id="\{\{purchaseHelpIds\.weapon\}\}" class="ba-action-unavailable" data-purchase-unavailable="weapon" hidden><\/p><p id="\{\{purchaseHelpIds\.accessory\}\}" class="ba-action-unavailable" data-purchase-unavailable="accessory" hidden><\/p><div class="ba-controls"><label>Purchased weapon mount/);
  for(const action of Object.values(PURCHASE_ACTIONS))assert.ok(template.includes(`data-action="${action}"`),action);
  const sheet=readFileSync(new URL("../module/sheets/record-sheet.mjs",import.meta.url),"utf8");
  assert.match(sheet,/purchaseHelpIds:\{weapon:`\$\{this\.id\}-purchase-weapon-unavailable`,accessory:`\$\{this\.id\}-purchase-accessory-unavailable`\}/);
  assert.match(sheet,/if\(text\)button\.setAttribute\("aria-describedby",help\.id\);else button\.removeAttribute\("aria-describedby"\);\n      \}\n    \}\n    \/\/ Bound after the equipment filter/);
  assert.match(sheet,/filter\(\);\n      this\._bindPurchaseAvailability\(listenerOptions\);/);
  // The sheet sends the same inputs the explanation reads.
  for(const [kind,action] of Object.entries(PURCHASE_ACTIONS)) {
    const handler=sheet.match(new RegExp(`${action}: function\\(\\) \\{return this\\._command\\("${action}",\\{(.*?)\\}\\);\\},`))?.[1];
    assert.ok(handler,action);
    const sent=["preset",kind==="weapon"?"mount":"corner","mechanic","tools"].map(key=>PURCHASE_INPUTS[key]);
    for(const input of sent)assert.ok(handler.includes(`this._input("${input}")`),`${action} sends ${input}`);
  }
});

// Issue #141: the same equality holds when the balance is derived from ledger entries.
test("a purchase shortfall from ledger debits names the service's own refusal",async()=>{
  const f=await fixture({funds:2000});
  f.car.system.service.ledger={spent:{delta:-1900,kind:"purchase"}};
  const explained=await sameRefusal(f,"weapon",weapon(f),{remedy:/^Add \$1500 to this vehicle's service funds\.$/});
  assert.equal(explained.reason,"Purchase requires $1600 from the vehicle's service funds ($100 retrofit surcharge).");
});

test("a malformed ledger gives the purchase service's own refusal",async()=>{
  const f=await fixture({funds:5000});f.car.system.service.ledger=[];
  const explained=await sameRefusal(f,"weapon",weapon(f));
  assert.equal(explained.reason,"The funds ledger is malformed; review it before changing funds.");
});
