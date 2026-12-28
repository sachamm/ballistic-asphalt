// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach,afterEach} from "node:test";
import assert from "node:assert/strict";
import {execute,encounter,designFor} from "../module/services/gameplay.mjs";
import {accessoryPurchasePart,accessoryPurchaseQuote} from "../module/services/purchases.mjs";
import {PRESETS,INSTALLABLE_PRESETS,searchEquipment} from "../module/data/equipment.mjs";
import {PERSONAL_PRESETS} from "../module/data/personal-equipment.mjs";
import {auditEquipmentPresets} from "../module/rules/equipment-gating.mjs";
import {purchaseBlocker} from "../module/rules/purchase-readiness.mjs";
import {
  BASE_PUBLICATION,OPTIONAL_PUBLICATIONS,PUBLICATIONS,allowedFamilies,allowedPublications,allSourcesOf,alsoInOf,
  basePublicationFor,presetAllowed,presetListLabel,publicationSettingKey,requireAllowedPreset,sourceLabel,sourceOf,validSource
} from "../module/rules/publications.mjs";
import {worldAllowedFamilies,worldPublications} from "../module/services/publications.mjs";
import {resetGameplay,setRuleset,driver,vehicle,command,gm} from "./support/gameplay-fixture.mjs";

const OTHER="compendium-2e-1990";
const labelled=(preset,publication,page)=>{const copy=structuredClone(preset);copy.name=`Test ${preset.name}`;copy.flags["ballistic-asphalt"].source={publication,page};delete copy.flags["ballistic-asphalt"].alsoIn;return copy;};
// A stand-in entry from the optional publication; the real tables hold none yet.
const KEYS=["testOptionalGun","testOptionalSeat"];
const allow=on=>{const get=game.settings.get;game.settings.get=(scope,key)=>key===publicationSettingKey(OTHER)?on:get(scope,key);};
beforeEach(()=>{
  resetGameplay();
  PRESETS.testOptionalGun=INSTALLABLE_PRESETS.testOptionalGun=labelled(PRESETS.gun,OTHER,76);
  PRESETS.testOptionalSeat=INSTALLABLE_PRESETS.testOptionalSeat=labelled(PRESETS.safetySeat,OTHER,86);
  PERSONAL_PRESETS.testOptionalPistol=labelled(PERSONAL_PRESETS.heavyPistol,OTHER,48);
});
afterEach(()=>{for(const key of KEYS){delete PRESETS[key];delete INSTALLABLE_PRESETS[key];}delete PERSONAL_PRESETS.testOptionalPistol;});

test("the base publication is always allowed and each other one only when chosen",()=>{
  assert.equal(BASE_PUBLICATION,"classic-2014");
  assert.deepEqual([...OPTIONAL_PUBLICATIONS],[OTHER,"catalog-2039-1989","catalog-from-hell-1992","dueltrack-1986","catalog-2036-1986","catalog-2035-1985","catalog-2038-1988","road-atlases","truck-stop-1983","sunday-drivers-1982","deluxe-1985","vehicle-guide-2-1987"]);
  assert.deepEqual([...allowedPublications()],[BASE_PUBLICATION]);
  assert.deepEqual([...allowedPublications({[BASE_PUBLICATION]:false,[OTHER]:"true",unknown:true})],[BASE_PUBLICATION]);
  assert.deepEqual([...allowedPublications({[OTHER]:true})],[BASE_PUBLICATION,OTHER]);
});

test("a source label reads the publication and page; an item without one is custom and never hidden",()=>{
  assert.deepEqual(sourceOf(PRESETS.gun),{publication:BASE_PUBLICATION,page:55});
  assert.equal(sourceLabel(sourceOf(PRESETS.gun)),"Classic (2014), p. 55");
  assert.equal(sourceLabel({publication:OTHER,page:76}),`${PUBLICATIONS[OTHER].label}, p. 76`);
  assert.equal(sourceLabel({publication:"later-book",page:3}),"later-book, p. 3");
  assert.equal(sourceLabel({publication:OTHER}),PUBLICATIONS[OTHER].label);
  assert.equal(sourceLabel(null),null);
  for(const custom of [{},{flags:{}},{flags:{"ballistic-asphalt":{source:{page:4}}}},{flags:{"ballistic-asphalt":{source:"classic"}}}]) {
    assert.equal(sourceOf(custom),null);
    assert.equal(presetAllowed(custom,allowedPublications()),true);
  }
  assert.equal(validSource({publication:OTHER,page:76}),true);
  for(const bad of [null,{publication:"later-book",page:3},{publication:OTHER,page:0},{publication:OTHER,page:1.5},{publication:OTHER}])assert.equal(validSource(bad),false);
});

test("an entry from a hidden publication is refused by name and allowed once the publication is",()=>{
  const entry=PRESETS.testOptionalGun;
  assert.equal(presetAllowed(entry,allowedPublications()),false);
  assert.equal(presetAllowed(entry),false,"no set means the base publication only");
  assert.throws(()=>requireAllowedPreset(entry,allowedPublications()),/^Error: Test Machine gun comes from Compendium, second edition \(1990\), which this world does not allow\./);
  assert.equal(requireAllowedPreset(entry,allowedPublications({[OTHER]:true})),entry);
  assert.equal(requireAllowedPreset(PRESETS.gun,allowedPublications()),PRESETS.gun);
  assert.equal(presetListLabel(PRESETS.gun),"Machine gun · Classic p. 55");
  assert.equal(presetListLabel(entry),"Test Machine gun · Compendium 1990 p. 76");
});

test("the equipment list leaves out hidden publications and marks allowed ones",()=>{
  const hidden=searchEquipment("test"),shown=searchEquipment("test","",{allowed:allowedPublications({[OTHER]:true})});
  assert.deepEqual(hidden,[]);
  assert.deepEqual(shown.map(entry=>entry.value).sort(),KEYS);
  assert.equal(shown.find(entry=>entry.value==="testOptionalGun").label,"Test Machine gun · Compendium 1990 p. 76");
  assert.equal(searchEquipment("machine gun").some(entry=>entry.value==="gun"),true);
});

test("the preset audit accepts any registered publication with a page and rejects the rest",()=>{
  assert.equal(auditEquipmentPresets().ok,true);
  assert.equal(auditEquipmentPresets({a:labelled(PRESETS.gun,OTHER,76)},{}).ok,true);
  for(const bad of [labelled(PRESETS.gun,"later-book",3),labelled(PRESETS.gun,OTHER,0),{...structuredClone(PRESETS.gun),flags:{}}]) {
    const audit=auditEquipmentPresets({a:bad},{});
    assert.equal(audit.ok,false);
    assert.deepEqual(audit.invalidGateEntries,["a"]);
  }
});

test("every entry in the shipped tables names a registered publication and page",()=>{
  for(const [key,preset] of [...Object.entries(INSTALLABLE_PRESETS),...Object.entries(PERSONAL_PRESETS)])assert.equal(validSource(sourceOf(preset)),true,key);
});

test("the world setting is off by default and read per publication",()=>{
  assert.deepEqual([...worldPublications()],[BASE_PUBLICATION]);
  allow(true);
  assert.deepEqual([...worldPublications()],[BASE_PUBLICATION,OTHER]);
  allow("yes");
  assert.deepEqual([...worldPublications()],[BASE_PUBLICATION]);
  game.settings.get=()=>{throw new Error("not registered");};
  assert.deepEqual([...worldPublications()],["deluxe-1985"]);
});

test("worldPublications and worldAllowedFamilies respect the active world ruleset",()=>{
  assert.deepEqual([...worldPublications()],[BASE_PUBLICATION]);
  assert.deepEqual([...worldAllowedFamilies()].sort(),["car","cycle","trike"]);
  setRuleset("deluxe-1985");
  assert.deepEqual([...worldPublications()],["deluxe-1985"]);
  assert.deepEqual([...worldAllowedFamilies()].sort(),["bus","car","cycle","helicopter","semi","tractor","trailer","trike","truck"]);
  allow(true);
  assert.deepEqual([...worldPublications()],["deluxe-1985",OTHER]);
  assert.equal(worldAllowedFamilies().has("boat"),true);
});

async function fixture() {
  const mechanic=driver("Mechanic"),car=vehicle("Car",mechanic);mechanic.system.mechanic=3;game.actors.push(mechanic,car);
  return {mechanic,car};
}
const REFUSED=/which this world does not allow/;

test("installing, buying and equipping refuse a hidden publication for the GM too, and write nothing",async()=>{
  const f=await fixture(),person=f.mechanic;
  const before=f.car.items.length,carried=person.items.length;
  await assert.rejects(execute({action:"preset",actorUuid:f.car.uuid,payload:{preset:"testOptionalGun"}},gm),REFUSED);
  await assert.rejects(execute({action:"setupPersonal",actorUuid:person.uuid,payload:{preset:"testOptionalPistol"}},gm),REFUSED);
  await assert.rejects(execute({action:"setupTripod",actorUuid:person.uuid,payload:{preset:["testOptionalGun"]}},gm),REFUSED);
  await command("build",f.car);
  f.car.system.service={fundsBase:50000,ledger:{},ledgerVersion:1,minutes:0,log:[],salvaged:[]};
  const service=structuredClone(f.car.system.service),built=f.car.items.length;
  const weapon={preset:"testOptionalGun",mount:"front",person:person.id,tools:"basic"},seat={preset:"testOptionalSeat",person:person.id,tools:"basic"};
  await assert.rejects(execute({action:"purchaseWeapon",actorUuid:f.car.uuid,payload:weapon},gm),REFUSED);
  await assert.rejects(execute({action:"purchaseAccessory",actorUuid:f.car.uuid,payload:seat},gm),REFUSED);
  assert.equal(built>=before,true);
  assert.equal(f.car.items.length,built);
  assert.equal(person.items.length,carried);
  assert.deepEqual(f.car.system.service,service);
});

test("the purchase explanation gives the service's own refusal, and none once the publication is allowed",async()=>{
  const f=await fixture();
  await command("build",f.car);
  f.car.system.service={fundsBase:50000,ledger:{},ledgerVersion:1,minutes:0,log:[],salvaged:[]};
  const payload={preset:"testOptionalGun",mount:"front",person:f.mechanic.id,tools:"basic"};
  const explain=allowed=>purchaseBlocker({
    kind:"weapon",vehicle:f.car,user:gm,active:encounter().active,preset:payload.preset,mount:payload.mount,tools:payload.tools,
    items:f.car.items.contents,system:f.car.system,mechanic:f.mechanic,designFor:items=>designFor(f.car,items),
    accessoryPart:part=>accessoryPurchasePart(f.car,part),accessoryQuote:part=>accessoryPurchaseQuote(f.car,part),allowed
  });
  const explained=explain(worldPublications());
  assert.match(explained.reason,REFUSED);
  await assert.rejects(execute({action:"purchaseWeapon",actorUuid:f.car.uuid,payload},gm),error=>{assert.equal(error.message,explained.reason);return true;});
  allow(true);
  assert.equal(explain(worldPublications()),null);
  assert.match(await execute({action:"purchaseWeapon",actorUuid:f.car.uuid,payload},gm),/^Purchased /);
  const bought=f.car.items.contents.find(item=>item.name==="Test Machine gun");
  assert.deepEqual(bought.flags["ballistic-asphalt"].source,{publication:OTHER,page:76});
});

test("allowed entries install and equip with their label, and stay after the publication is hidden again",async()=>{
  const f=await fixture();
  allow(true);
  await execute({action:"preset",actorUuid:f.car.uuid,payload:{preset:"testOptionalGun"}},gm);
  await execute({action:"setupPersonal",actorUuid:f.mechanic.uuid,payload:{preset:"testOptionalPistol"}},gm);
  allow(false);
  const gun=f.car.items.contents.find(item=>item.name==="Test Machine gun"),pistol=f.mechanic.items.contents.find(item=>item.name==="Test Heavy pistol");
  assert.equal(sourceLabel(sourceOf(gun)),"Compendium, second edition (1990), p. 76");
  assert.equal(sourceLabel(sourceOf(pistol)),"Compendium, second edition (1990), p. 48");
  await assert.rejects(execute({action:"preset",actorUuid:f.car.uuid,payload:{preset:"testOptionalGun"}},gm),REFUSED);
  assert.equal(f.car.items.contents.includes(gun),true);
});

test("basePublicationFor, alsoIn and allowedFamilies support Deluxe 1985 without breaking Classic defaults",()=>{
  assert.equal(basePublicationFor(),"classic-2014");
  assert.equal(basePublicationFor("classic-2014"),"classic-2014");
  assert.equal(basePublicationFor("deluxe-1985"),"deluxe-1985");
  assert.deepEqual([...allowedPublications({},{ruleset:"deluxe-1985"})],["deluxe-1985"]);
  assert.deepEqual([...allowedPublications({"compendium-2e-1990":true},{ruleset:"deluxe-1985"})],["deluxe-1985","compendium-2e-1990"]);

  const classicFams=allowedFamilies(allowedPublications({},{ruleset:"classic-2014"}),"classic-2014");
  assert.deepEqual([...classicFams].sort(),["car","cycle","trike"]);
  const deluxeFams=allowedFamilies(allowedPublications({},{ruleset:"deluxe-1985"}),"deluxe-1985");
  assert.deepEqual([...deluxeFams].sort(),["bus","car","cycle","helicopter","semi","tractor","trailer","trike","truck"]);
  const compFams=allowedFamilies(allowedPublications({"compendium-2e-1990":true},{ruleset:"deluxe-1985"}),"deluxe-1985");
  assert.ok(compFams.has("boat")&&compFams.has("hovercraft")&&compFams.has("racing"));

  assert.ok(alsoInOf(PRESETS.gun).some(entry=>entry.publication==="deluxe-1985"));
  assert.ok(allSourcesOf(PRESETS.gun).length>=2);
  assert.equal(presetAllowed(PRESETS.gun,allowedPublications({},{ruleset:"deluxe-1985"})),true);
  assert.equal(presetAllowed(PRESETS.smartLink,allowedPublications({},{ruleset:"deluxe-1985"})),false);

  const badAlsoIn=labelled(PRESETS.gun,OTHER,76);
  badAlsoIn.flags["ballistic-asphalt"].alsoIn=[{publication:"classic-2014",page:55}];
  const audit=auditEquipmentPresets({bad:badAlsoIn},{});
  assert.equal(audit.ok,false);
  assert.deepEqual(audit.invalidGateEntries,["bad"]);
});
