// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {execute,encounter,designFor} from "../module/services/gameplay.mjs";
import {PRESETS} from "../module/data/equipment.mjs";
import {repairPartsCost} from "../module/rules/maintenance.mjs";
import {serviceBlocker} from "../module/rules/service-readiness.mjs";
import {serviceAvailabilityText,SERVICE_INPUTS} from "../module/sheets/service-availability.mjs";
import {resetGameplay,driver,vehicle,gun,command,gm,owner} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);

async function fixture({funds=1000,level=3}={}) {
  const mechanic=driver("Mechanic"),car=vehicle("Car",mechanic);mechanic.system.mechanic=level;game.actors.push(mechanic,car);
  const weapon=await gun(car);car.system.service={funds,minutes:0,log:[],salvaged:[]};
  return {mechanic,car,weapon};
}
const explain=(f,payload,user=gm)=>serviceBlocker({
  user,active:encounter().active,operation:payload.operation,target:payload.target,tire:payload.tire,tools:payload.tools,
  items:f.car.items.contents,system:f.car.system,mechanic:game.actors.get(payload.person),
  destination:payload.destinationUuid?game.actors.find(actor=>actor.uuid===payload.destinationUuid):undefined,
  vehicleUuid:f.car.uuid,designFor:items=>designFor(f.car,items)
});
const service=(f,payload,user=gm)=>()=>execute({action:"service",actorUuid:f.car.uuid,payload},user);
// The explanation's reason must be the service's own refusal for the same
// selection, and the refused attempt must record no time, cost or log entry.
async function sameRefusal(f,payload,{user=gm,remedy=/^$/}={}) {
  const explained=explain(f,payload,user),before=structuredClone(f.car.system.service);
  assert.ok(explained,"an explanation is shown");
  assert.match(explained.remedy,remedy);
  await assert.rejects(service(f,payload,user)(),error=>{assert.equal(error.message,explained.reason);return true;});
  assert.deepEqual(f.car.system.service,before,"the refused attempt writes nothing");
  return explained;
}
const payload=(f,extra)=>({operation:"repair",target:f.weapon.id,person:f.mechanic.id,tools:"basic",tire:0,...extra});

test("a legal repair has no explanation and the service attempts it",async()=>{
  const f=await fixture();f.weapon.system.durability.value=2;
  assert.equal(explain(f,payload(f)),null);
  await command("service",f.car,payload(f));
  assert.equal(f.car.system.service.log.length,1);
});

const cases=[
  ["only the GM resolves service",async f=>({}),{user:owner,remedy:/^$/}],
  ["an unconscious mechanic",async f=>{f.mechanic.system.health.value=1;return {};}],
  ["a missing mechanic",async f=>({person:""})],
  ["portable tools without a shop case",async f=>({tools:"portable"}),{remedy:/Choose other tools/}],
  ["armor jury-rig",async f=>({operation:"juryRig",target:"armor:front"})],
  ["an undamaged component",async()=>({})],
  ["repairing a destroyed component",async f=>{f.weapon.system.durability.value=0;return {};}],
  ["jury-rigging a damaged component",async f=>{f.weapon.system.durability.value=2;return {operation:"juryRig"};}],
  ["jury-rigging twice",async f=>{Object.assign(f.weapon.system,{juryRigged:true});f.weapon.system.durability.value=0;return {operation:"juryRig"};}],
  ["a tire chosen for component repair",async()=>({target:"tire:0"})],
  ["reloading a full magazine",async()=>({operation:"reload"})],
  ["replacing a non-disposable weapon",async()=>({operation:"replaceDisposable"})],
  ["a grouped component",async f=>{f.weapon.system.durability.value=2;f.weapon.system.quantity=2;return {};}],
  ["a tire that is still installed",async()=>({operation:"replaceTire",target:"tire:0"})],
  ["a tire that was already removed",async f=>{f.car.system.tires[0].missing=true;return {operation:"salvageTire",target:"tire:0"};}],
  ["a lost wheel",async f=>{f.car.system.tires[0].wheelLost=true;return {operation:"salvageTire",target:"tire:0"};}],
  ["component chosen for tire work",async()=>({operation:"salvageTire"})],
  ["install without a stored part",async()=>({operation:"installPart"})],
  ["a stale stored part",async()=>({operation:"installPart",target:"stock:gone"})],
  ["a destroyed stored part",async f=>{const part=structuredClone(f.weapon.toObject?.()??{name:f.weapon.name,type:f.weapon.type,system:f.weapon.system});part.system.durability.value=0;part.inventoryId="spare";f.car.system.service.salvaged.push(part);return {operation:"installPart",target:"stock:spare"};}],
  ["a transfer without a destination",async()=>({operation:"transferStock",target:"stock:spare"})],
];
for(const [label,prepare,options] of cases)test(`Attempt service explains the service refusal: ${label}`,async()=>{
  const f=await fixture();
  const extra=await prepare(f);
  await sameRefusal(f,payload(f,extra),options);
});

test("a funds shortfall names the exact amount, and adding it clears the refusal",async()=>{
  const f=await fixture({funds:0});f.weapon.system.durability.value=2;
  const {cost}=repairPartsCost({value:2,max:3,originalCost:1000});
  const explained=await sameRefusal(f,payload(f),{remedy:new RegExp(`^Add \\$${cost} to this vehicle's service funds\\.$`)});
  assert.equal(explained.reason,`Repair parts require $${cost} from the vehicle's service funds.`);
  f.car.system.service.funds=cost-1;
  assert.match(explain(f,payload(f)).remedy,/^Add \$1 to/);
  f.car.system.service.funds=cost;
  assert.equal(explain(f,payload(f)),null);
  await command("service",f.car,payload(f));
});

test("reload and tire shortfalls name the exact amount",async()=>{
  const f=await fixture({funds:100});f.weapon.system.ammunition.value=10;
  await sameRefusal(f,payload(f,{operation:"reload"}),{remedy:/^Add \$150 to/});
  f.car.system.tires[0].missing=true;
  const tireCost=designFor(f.car).tireCost;
  f.car.system.service.funds=0;
  await sameRefusal(f,payload(f,{operation:"replaceTire",target:"tire:0"}),{remedy:new RegExp(`^Add \\$${tireCost} to`)});
});

test("a job beyond the mechanic names the lowest Mechanic level the table allows",async()=>{
  const f=await fixture({level:-1});f.weapon.system.durability.value=2;
  const explained=await sameRefusal(f,payload(f),{remedy:/^Choose a mechanic with Mechanic \+0 or better\.$/});
  assert.equal(explained.reason,"This job cannot be attempted at this mechanic level.");
  f.mechanic.system.mechanic=0;
  assert.equal(explain(f,payload(f)),null);
  await command("service",f.car,payload(f));
  // Jury-rigging a rocket-class part is very hard: +1 is the lowest level.
  f.weapon.system.durability.value=0;f.weapon.system.repairClass="rocket";
  await sameRefusal(f,payload(f,{operation:"juryRig"}),{remedy:/Mechanic \+1 or better/});
});

test("a working portable shop clears the tools refusal",async()=>{
  const f=await fixture();f.weapon.system.durability.value=2;
  await sameRefusal(f,payload(f,{tools:"portable"}),{remedy:/portable shop case/});
  await f.car.createEmbeddedDocuments("Item",Array.from({length:4},()=>structuredClone(PRESETS.portableShopCase)));
  assert.equal(explain(f,payload(f,{tools:"portable"})),null);
});

test("the sheet adapter prefixes the explanation and stays quiet when legal or unreadable",async()=>{
  const f=await fixture();
  const selection={mechanic:f.mechanic.id,target:f.weapon.id,operation:"repair",destination:"",tire:"1",tools:"basic"};
  const view=extra=>serviceAvailabilityText({vehicle:f.car,user:gm,active:false,selection:{...selection,...extra},actors:game.actors,resolveUuid:()=>null,designFor:items=>designFor(f.car,items)});
  assert.equal(view(),"Attempt service unavailable for this selection: This component is undamaged.");
  assert.equal(view({tools:"portable"}),"Attempt service unavailable for this selection: This vehicle carries no working portable shop case. Choose other tools, or carry a working portable shop case on this vehicle.");
  f.weapon.system.durability.value=2;
  assert.equal(view(),"");
  // Unsupported records are refused at admission; that is not explained here.
  f.mechanic.system.rules={...f.mechanic.system.rules,profileVersion:99};
  assert.equal(view({mechanic:f.mechanic.id,tools:"portable"}),"");
  assert.deepEqual(Object.keys(SERVICE_INPUTS),["mechanic","target","operation","destination","tire","tools"]);
});

test("the sheet connects the explanation to Attempt service",()=>{
  const template=readFileSync(new URL("../templates/record-sheet.hbs",import.meta.url),"utf8");
  assert.match(template,/\n    <p id="\{\{serviceHelpId\}\}" class="ba-action-unavailable" data-service-unavailable hidden><\/p>\n    <div class="ba-controls"><label>Mechanic<select data-input="mechanic">/);
  assert.match(template,/<\/select><\/label><\/div><button type="button" data-action="service">Attempt service<\/button>/);
  const sheet=readFileSync(new URL("../module/sheets/record-sheet.mjs",import.meta.url),"utf8");
  assert.match(sheet,/serviceHelpId:`\$\{this\.id\}-service-unavailable`/);
  assert.match(sheet,/if\(text\)button\.setAttribute\("aria-describedby",help\.id\);else button\.removeAttribute\("aria-describedby"\);/);
  // The sheet sends the same inputs the explanation reads.
  for(const input of Object.values(SERVICE_INPUTS))assert.ok(sheet.includes(`this._input("${input}"`),input);
});
