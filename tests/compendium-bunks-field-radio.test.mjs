// SPDX-License-Identifier: GPL-3.0-only
// Compendium, second edition (1990): passenger bunks (p. 90) and the long-range field radio for people on foot
// (p. 47), each with the one rule the book gives it (#27 step 2). Numbers were read from each entry on its page.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {PRESETS,searchEquipment} from "../module/data/equipment.mjs";
import {PERSONAL_PRESETS} from "../module/data/personal-equipment.mjs";
import {construction,BODIES,BUNK_BODIES} from "../module/rules/construction.mjs";
import {isBusBody} from "../module/rules/oversized.mjs";
import {equipmentGateFor,auditEquipmentPresets} from "../module/rules/equipment-gating.mjs";
import {personalLoad} from "../module/rules/personal-equipment.mjs";
import {portableKitChange,validatePortableKits,wornPortableKit,backUnitBulk,FIELD_RADIO_BULK} from "../module/rules/personal-gear.mjs";
import {medicalEquipmentBonus} from "../module/rules/personal-tools.mjs";
import {allowedPublications,publicationSettingKey,sourceOf} from "../module/rules/publications.mjs";
import {resetGameplay,saved,driver,vehicle,token,gun,scene,command,phases} from "./support/gameplay-fixture.mjs";

const BOOK="compendium-2e-1990";
const allow=()=>{const get=game.settings.get;game.settings.get=(scope,key)=>key===publicationSettingKey(BOOK)?true:get(scope,key);};
const rollOnes=()=>{let checks=0;const BaseRoll=Roll;globalThis.Roll=class extends BaseRoll{async evaluate(){await super.evaluate();if(this.formula==="1d6"){checks++;this.total=1;this.dice=[{results:[{result:1,active:true}]}];}return this;}};return ()=>checks;};
const rollSixes=()=>{const BaseRoll=Roll;globalThis.Roll=class extends BaseRoll{async evaluate(){await super.evaluate();if(this.formula==="1d6"){this.total=6;this.dice=[{results:[{result:6,active:true}]}];}return this;}};};
const copy=(key,id,changes={})=>({id,...structuredClone(PERSONAL_PRESETS[key]),system:{...structuredClone(PERSONAL_PRESETS[key].system),...changes}});
beforeEach(resetGameplay);
resetGameplay();
foundry.applications??={api:{HandlebarsApplicationMixin:Base=>Base},sheets:{ActorSheetV2:class{},ItemSheetV2:class{}}};
const {personalEquipmentRows}=await import("../module/sheets/record-sheet.mjs");

test("a bunk carries the p. 90 numbers: $500, 100 lb and 2 spaces for each passenger",()=>{
  const preset=PRESETS.bunk,data=preset.system;
  assert.deepEqual(sourceOf(preset),{publication:BOOK,page:90});
  assert.deepEqual([preset.type,data.kind,data.cost,data.weight,data.spaces,data.durability],["component","bunk",500,100,2,{value:1,max:1}]);
  assert.deepEqual([...equipmentGateFor("bunk").readyActions],["carried"]);
  assert.equal(auditEquipmentPresets().ok,true);
});

test("bunks fit only vans, buses, trucks, tractors and non-flatbed semis, installed or in cargo space",()=>{
  assert.deepEqual([...BUNK_BODIES],["van","minibus","bus30","bus40","cabOverEngine","cabLongHood",
    "tractorCabover","tractorLongnose","tractorSleeperCabover","tractorSleeperLongnose","semiVan","semiReefer","semiTanker","semiDumper"]);
  const message="Passenger bunks fit only a van or a larger vehicle.";
  for(const body of Object.keys(BODIES)) {
    const plant=isBusBody(body)?"truckSmall":body.startsWith("cycle")||body.startsWith("trike")?"cycle3":"car3";
    for(const location of [undefined,"cargo"]) {
      const bunk=structuredClone(PRESETS.bunk);if(location)bunk.system.location=location;
      assert.equal(construction({body,plant,items:[bunk]}).errors.includes(message),!BUNK_BODIES.includes(body),`${body} ${location??"installed"}`);
    }
    assert.equal(construction({body,plant}).errors.includes(message),false,body);
  }
  const empty=construction({body:"van"}),two=structuredClone(PRESETS.bunk);two.system.quantity=2;
  const built=construction({body:"van",items:[two]});
  assert.deepEqual([built.cost-empty.cost,built.weight-empty.weight,built.usedSpaces-empty.usedSpaces],[1000,200,4]);
  const stowed=structuredClone(PRESETS.bunk);stowed.system.location="cargo";
  const cargo=construction({body:"van",items:[stowed]});
  assert.deepEqual([cargo.usedSpaces-empty.usedSpaces,cargo.cargoUsed],[0,2],"a bunk may use cargo space");
  assert.deepEqual([built.handlingClass,built.acceleration],[empty.handlingClass,empty.acceleration]);
});

test("a world lists and installs bunks only when it allows the Compendium",async()=>{
  assert.equal(searchEquipment("bunk","component").length,0);
  assert.deepEqual(searchEquipment("bunk","component",{allowed:allowedPublications({[BOOK]:true})}).map(entry=>entry.value),["bunk"]);
  const person=driver("Owner"),car=vehicle("Car",person);game.actors.push(person,car);
  await assert.rejects(command("preset",car,{preset:"bunk"}),/which this world does not allow/);
  allow();
  await command("preset",car,{preset:"bunk"});
  assert.deepEqual(car.items.at(-1).flags["ballistic-asphalt"].source,{publication:BOOK,page:90});
});

test("the field radio carries the p. 47 numbers: $500, 3 GE and 1 DP",()=>{
  const preset=PERSONAL_PRESETS.fieldRadio,data=preset.system;
  assert.deepEqual(sourceOf(preset),{publication:BOOK,page:47});
  assert.deepEqual([preset.type,data.kind,data.personal,data.cost,data.ge,data.wearMode,data.durability,data.repairClass,data.personalProfile],["component","personalFieldRadio",true,500,3,"carried",{value:1,max:1},"radio","fieldRadio"]);
  assert.equal(FIELD_RADIO_BULK,3);
  assert.deepEqual([backUnitBulk(preset,"worn"),backUnitBulk(preset,"carried")],[3,3],"3 GE on the back or in hand");
  assert.throws(()=>backUnitBulk(preset,"laidDown"),/field radio mode/);
  assert.equal(medicalEquipmentBonus([preset]),0,"a radio is no medical kit");
});

test("one back unit is worn at a time: a field radio or a portable medical kit",()=>{
  const radio=copy("fieldRadio","r1"),kit=copy("portableMedikit","k1");
  const plan=portableKitChange([radio,kit],"r1","worn");
  assert.deepEqual([plan.ge,plan.previous,plan.mode,personalLoad(plan.proposed,20)],[3,"carried","worn",8]);
  const wornRadio=copy("fieldRadio","r1",{wearMode:"worn"}),wornKit=copy("portableMedikit","k1",{wearMode:"worn",ge:3});
  assert.throws(()=>portableKitChange([wornRadio,kit],"k1","worn"),/Only one of a portable medical kit and a field radio/);
  assert.throws(()=>portableKitChange([radio,wornKit],"r1","worn"),/Only one of a portable medical kit and a field radio/);
  assert.throws(()=>validatePortableKits([wornRadio,wornKit]),/Only one of a portable medical kit and a field radio/);
  assert.throws(()=>portableKitChange([wornRadio,copy("fieldRadio","r2")],"r2","worn"),/one worn field radio/);
  assert.throws(()=>validatePortableKits([wornRadio,copy("fieldRadio","r2",{wearMode:"worn"})]),/one worn field radio/);
  assert.throws(()=>portableKitChange([wornRadio],"r1","worn"),/already in that mode/);
  assert.equal(portableKitChange([wornRadio],"r1","carried").ge,3);
  const broken=copy("fieldRadio","r3");broken.system.durability.value=0;
  assert.throws(()=>portableKitChange([broken],"r3","worn"),/available individual field radio/);
  assert.throws(()=>validatePortableKits([copy("fieldRadio","r4",{quantity:2})]),/Track field radios as individual/);
  // Which one a hit may strike: the worn one with damage points left.
  assert.equal(wornPortableKit({items:[radio,wornKit]}).id,"k1");
  assert.equal(wornPortableKit({items:[wornRadio,kit]}).id,"r1");
  assert.equal(wornPortableKit({items:[radio,kit]}),undefined);
  broken.system.wearMode="worn";assert.equal(wornPortableKit({items:[broken]}),undefined);
});

test("a hit on the wearer strikes the worn radio first on a 1, and only then",async()=>{
  allow();
  const person=driver("Signaller");person.system.bodyArmor={value:3,max:3};game.actors.push(person);
  await command("setupPersonal",person,{preset:"fieldRadio"});
  const radio=person.items[0];
  assert.deepEqual([radio.system.wearMode,radio.system.ge],["carried",3]);
  // Carried in the hand, it is not in the way.
  const checks=rollOnes();
  assert.doesNotMatch(await command("injurePerson",person,{amount:1}),/field radio/);
  assert.deepEqual([checks(),radio.system.durability.value,person.system.bodyArmor.value],[0,1,2]);
  await command("changePortableKit",person,{itemId:radio.id,mode:"worn"});
  assert.deepEqual([radio.system.wearMode,radio.system.ge],["worn",3]);
  // Falls and fire are not hits on the wearer.
  await command("injurePerson",person,{amount:1,physicalImpact:true});
  assert.deepEqual([checks(),radio.system.durability.value,person.system.health.value],[0,1,2]);
  // A 1: the radio's single damage point goes first and the rest carries on.
  const report=await command("injurePerson",person,{amount:3});
  assert.match(report,/field radio 1d6 1, 1 damage intercepted/);
  assert.deepEqual([checks(),radio.system.durability.value,person.system.bodyArmor.value,person.system.health.value],[1,0,0,2]);
  // A destroyed radio stops nothing and is not rolled for.
  await command("injurePerson",person,{amount:1});
  assert.deepEqual([checks(),person.system.health.value],[1,1]);
});

test("on any other roll the radio is untouched",async()=>{
  allow();
  const person=driver("Signaller");game.actors.push(person);
  await command("setupPersonal",person,{preset:"fieldRadio",initialMode:"worn"});
  const radio=person.items[0];assert.equal(radio.system.wearMode,"worn");
  rollSixes();
  assert.match(await command("injurePerson",person,{amount:1}),/field radio 1d6 6, 0 damage intercepted/);
  assert.deepEqual([radio.system.durability.value,person.system.health.value],[1,2]);
});

test("vehicle gunfire at a person on foot resolves the radio at the phase end",async()=>{
  allow();
  const firer=driver("Vehicle firer"),walker=driver("Signaller"),car=vehicle("Car",firer);walker.system.pedestrian={pace:"stationary"};
  game.actors.push(firer,walker,car);token(car,0,400,0);const target=token(walker,0,0,0);canvas.scene=scene;
  await command("setupPersonal",walker,{preset:"fieldRadio",initialMode:"worn"});const radio=walker.items[0];
  const weapon=await gun(car);await command("start");rollOnes();
  await command("attack",car,{itemId:weapon.id,person:firer.id,targetUuid:target.uuid,modifier:20});
  assert.equal(radio.system.durability.value,1);
  const report=await command("next");
  assert.match(report,/field radio 1d6 1, 1 damage intercepted/);
  assert.deepEqual([radio.system.durability.value,walker.system.health.value],[0,3]);
});

test("the field radio is set up and worn only as the loadout allows",async()=>{
  const person=driver("Signaller");game.actors.push(person);
  await assert.rejects(command("setupPersonal",person,{preset:"fieldRadio"}),/which this world does not allow/);
  allow();
  await command("setupPersonal",person,{preset:"portableMedikit",initialMode:"worn"});
  await assert.rejects(command("setupPersonal",person,{preset:"fieldRadio",initialMode:"worn"}),/Only one of a portable medical kit and a field radio/);
  await command("setupPersonal",person,{preset:"fieldRadio"});
  const kit=person.items[0],radio=person.items[1];
  assert.equal(personalLoad(person.items.contents),6);
  await assert.rejects(command("changePortableKit",person,{itemId:radio.id,mode:"worn"}),/Only one of a portable medical kit and a field radio/);
  // Taking the kit off needs 5 GE in hand: no room beside the radio.
  await assert.rejects(command("changePortableKit",person,{itemId:kit.id,mode:"carried"}),/Make room/);
  await command("removePersonal",person,{itemId:radio.id});
  await command("changePortableKit",person,{itemId:kit.id,mode:"carried"});
  await command("removePersonal",person,{itemId:kit.id});
  await command("setupPersonal",person,{preset:"fieldRadio"});
  const again=person.items[0];
  await command("changePortableKit",person,{itemId:again.id,mode:"worn"});
  await assert.rejects(command("removePersonal",person,{itemId:again.id}),/Take off this field radio/);
  await command("changePortableKit",person,{itemId:again.id,mode:"carried"});
  await command("removePersonal",person,{itemId:again.id});
  assert.equal(person.items.length,0);
});

test("the character sheet offers the radio the same wear control as the medical kit, in its own words",async()=>{
  allow();
  const person=driver("Signaller"),medic=driver("Medic");game.actors.push(person,medic);
  await command("setupPersonal",person,{preset:"fieldRadio"});await command("setupPersonal",medic,{preset:"portableMedikit"});
  const rows=(who=person)=>personalEquipmentRows(who,{id:"sheet",state:saved,actors:game.actors});
  const [radio]=rows(),[kit]=rows(medic);
  assert.deepEqual([radio.portableKit,radio.portableKitNoun,radio.portableKitBulkLabel,radio.portableKitPosition,radio.worn,radio.ge,radio.resource,radio.portableKitActionLabel],[true,"field radio","Radio","carried by hand",false,3,"Voice contact within 25 miles · 1 / 1 DP","Field radio"]);
  assert.deepEqual([kit.portableKit,kit.portableKitNoun,kit.portableKitBulkLabel,kit.portableKitActionLabel],[true,"medical kit","Kit","Portable medical kit"]);
  await command("changePortableKit",person,{itemId:person.items[0].id,mode:"worn"});
  assert.deepEqual([rows()[0].worn,rows()[0].portableKitPosition],[true,"worn"]);
});

test("in an encounter the radio goes on after ten phases, and an injury on the way cancels the change",async()=>{
  allow();
  const person=driver("Signaller");person.system.pedestrian={pace:"stationary"};game.actors.push(person);token(person,0,400,0);canvas.scene=scene;
  await command("setupPersonal",person,{preset:"fieldRadio"});const radio=person.items[0];
  await command("start");
  assert.match(await command("changePortableKit",person,{itemId:radio.id,mode:"worn"}),/completes in ten phases/);
  assert.deepEqual([radio.system.wearMode,person.system.personalOperation.kind,person.system.personalOperation.item],["carried","portableKit",radio.id]);
  await phases(9);assert.equal(radio.system.wearMode,"carried");
  assert.match(await phases(1),/Field radio now worn, 3 GE/);
  assert.deepEqual([radio.system.wearMode,radio.system.ge,person.system.personalOperation],["worn",3,{}]);
  await phases(40);
  await command("changePortableKit",person,{itemId:radio.id,mode:"carried"});
  await command("injurePerson",person,{amount:3,physicalImpact:true});
  await phases(10);
  assert.deepEqual([radio.system.wearMode,person.system.personalOperation],["worn",{}]);
});
