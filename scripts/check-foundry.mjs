// SPDX-License-Identifier: GPL-3.0-only
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";

const app=process.argv[2]??process.env.BA_FOUNDRY_APP;
if(!app)throw new Error("Supply the installed Foundry app directory, containing common/server.mjs.");
await import(pathToFileURL(resolve(app,"common/server.mjs")));
globalThis.getDocumentClass=name=>foundry.documents[`Base${name}`];
globalThis.release=new foundry.config.ReleaseData(JSON.parse(await readFile(resolve(app,"package.json"),"utf8")).release);
const manifest=JSON.parse(await readFile(fileURLToPath(new URL("../system.json",import.meta.url)),"utf8"));
assert.equal(new foundry.packages.BaseSystem(manifest).validate(),true);
const {VehicleData,DriverData,WeaponData,ComponentData}=await import("../module/data-models/records.mjs");
const {legacyRules,validateRulesContext}=await import("../module/rules/profiles.mjs");
const {readTripMass}=await import("../module/rules/trip-mass.mjs");
const {PRESETS}=await import("../module/data/equipment.mjs");
const {STOCK_DESIGNS,stockDesignActorData,stockDesignItems}=await import("../module/data/stock-designs.mjs");
const {PERSONAL_PRESETS}=await import("../module/data/personal-equipment.mjs");
const {personalClip}=await import("../module/rules/personal-equipment.mjs");
const {tripodWeapon,tripodMagazine}=await import("../module/rules/personal-tripods.mjs");
for(const preset of [...Object.values(PRESETS),...Object.values(PERSONAL_PRESETS),personalClip("heavyPistol","extended"),personalClip("bazooka"),tripodWeapon("gun",{gunshieldArmor:5}),tripodMagazine("gun")]) {
  const Model=preset.type==="weapon"?WeaponData:ComponentData;
  const record=new Model(preset.system);
  assert.equal(record.validate(),true,`${preset.name} must validate`);
  const roundtrip=new Model(record.toObject());
  assert.deepEqual(roundtrip.toObject(),record.toObject());
  assert.equal(record.spaces,preset.system.spaces??0);
}
for(const design of Object.values(STOCK_DESIGNS)) {
  const vehicle=new VehicleData(stockDesignActorData(design));
  assert.equal(vehicle.validate(),true,`${design.name} must validate`);
  assert.deepEqual(new VehicleData(vehicle.toObject()).toObject(),vehicle.toObject());
  for(const item of stockDesignItems(design)) {
    const Model=item.type==="weapon"?WeaponData:ComponentData;
    const record=new Model(item.system);
    assert.equal(record.validate(),true,`${design.name}: ${item.name} must validate`);
    assert.deepEqual(new Model(record.toObject()).toObject(),record.toObject());
  }
}
for(const Model of [VehicleData,DriverData,WeaponData,ComponentData]) {
  const record=new Model({});assert.equal(record.validate(),true);
  assert.deepEqual(record.toObject().rules,legacyRules());
  const future={...legacyRules(),schemaVersion:2,futureMeaning:{preserve:true}};
  const preserved=new Model({rules:future});assert.deepEqual(preserved.toObject().rules,future,"Unsupported rules metadata must survive model normalization for export/review");
  const roundtrip=new Model(record.toObject());assert.deepEqual(roundtrip.toObject(),record.toObject());
}
// Present malformed metadata must survive native cleaning rather than become
// the missing/empty legacy default. Check both creation and later source updates.
for(const Model of [VehicleData,DriverData,WeaponData,ComponentData]) {
  const baseline=new Model({}).toObject();delete baseline.rules;
  for(const value of [null,[],["future"],"unsupported","  unsupported  ","",0,false,true,
    {...legacyRules(),schemaVersion:2,futureMeaning:{retain:[1,"original"]}}]) {
    const input={rules:structuredClone(value)},before=structuredClone(input);
    // Native constructors own/mutate their argument, so retain the caller's
    // fixture and pass a copy; admission itself must not mutate raw metadata.
    const created=new Model(structuredClone(input)),saved=created.toObject();
    assert.throws(()=>validateRulesContext(input.rules));assert.deepEqual(input,before);
    assert.deepEqual(saved.rules,value,`${Model.name}: present unsupported metadata must survive cleaning`);
    const reloaded=new Model(structuredClone(saved));assert.deepEqual(reloaded.toObject(),saved);
    assert.throws(()=>validateRulesContext(reloaded.rules));
    const updated=new Model({});updated.updateSource({rules:new foundry.data.operators.ForcedReplacement(value)});
    assert.deepEqual(updated.toObject().rules,value,`${Model.name}: update must retain unsupported metadata`);
    assert.deepEqual(new Model(updated.toObject()).toObject(),updated.toObject());
    const ordinary=new Model({});ordinary.updateSource({rules:structuredClone(value)});
    assert.deepEqual(ordinary.toObject().rules,value,`${Model.name}: ordinary update must retain unsupported metadata`);
    delete saved.rules;assert.deepEqual(saved,baseline,`${Model.name}: profile preservation must not change resources`);
  }
  for(const value of [{},{profileId:"legacy-alpha"},{profileVersion:1}]) {
    const model=new Model({rules:value});assert.deepEqual(model.toObject().rules,value);
    assert.deepEqual(validateRulesContext(model.rules),legacyRules(),"Existing empty/partial legacy-object admission remains supported");
  }
  for(const patch of [{"rules.profileVersion":1},{rules:{profileVersion:1}},{rules:{futureMeaning:{added:true}}}]) {
    const future={...legacyRules(),schemaVersion:2,futureMeaning:{retain:true}};
    const model=new Model({rules:structuredClone(future)}),before=model.toObject();
    assert.throws(()=>model.updateSource(structuredClone(patch)),/schema/);
    assert.deepEqual(model.toObject(),before,`${Model.name}: rejected partial object updates must retain unsupported context`);
    assert.throws(()=>validateRulesContext(model.rules),/schema/);
    assert.deepEqual(new Model(model.toObject()).toObject().rules,future);
  }
  for(const future of [{...legacyRules(),schemaVersion:2,"future.key":{retain:true}},
    {...legacyRules(),schemaVersion:2,futureMeaning:[{"literal.key":"original"}]}]) {
    const model=new Model({rules:structuredClone(future)}),before=model.toObject();
    const resource=Model===VehicleData?"power":Model===DriverData?"health":Model===WeaponData?"ammunition":"durability";
    const patch={"rules.profileVersion":1,[`${resource}.value`]:before[resource].value+1},patchBefore=structuredClone(patch);
    assert.throws(()=>model.updateSource(patch),/schema/);assert.deepEqual(patch,patchBefore);
    assert.deepEqual(model.toObject(),before,"Rejected object merge must preserve literal keys and resources exactly");
    model.updateSource({[`${resource}.value`]:before[resource].value+1});
    assert.deepEqual(model.toObject().rules,future,"Unrelated resource updates must preserve opaque metadata");
    assert.equal(model[resource].value,before[resource].value+1);
    model.updateSource({rules:new foundry.data.operators.ForcedReplacement(structuredClone(future))});
    assert.deepEqual(model.toObject().rules,future);
    model.updateSource({rules:new foundry.data.operators.ForcedReplacement(legacyRules())});
    assert.deepEqual(model.toObject().rules,legacyRules(),"Explicit whole-value replacement remains distinct from object merging");
  }
  for(const value of [null,[],false,0,""]) {
    const model=new Model({rules:structuredClone(value)}),before=model.toObject();
    assert.throws(()=>model.updateSource({rules:{profileVersion:1}}),/Invalid rules metadata/);
    assert.deepEqual(model.toObject(),before);
  }
  const partial=new Model({rules:{schemaVersion:1}});partial.updateSource({"rules.profileVersion":1});
  assert.deepEqual(partial.toObject().rules,{schemaVersion:1,profileVersion:1});
  assert.deepEqual(validateRulesContext(partial.rules),legacyRules());
}
const legacy=new VehicleData({speed:30,handling:-2,armor:{front:{value:12,max:20}},notes:"Original local test record"});
assert.equal(legacy.speed,30);assert.equal(legacy.handling,-2);assert.equal(legacy.armor.front.value,12);assert.equal(legacy.armor.front.metal,0);
assert.deepEqual(legacy.toObject().conditions,{surface:"paved",weather:"dry",bank:"flat"});
// Object fields such as skirts default to {} even on an unrecorded build.
const emptyPlainObject=value=>value!==null&&typeof value==="object"
  &&Object.getPrototypeOf(value)===Object.prototype&&Reflect.ownKeys(value).length===0;
const recordedFields=construction=>Object.entries(construction).filter(([,value])=>value&&!emptyPlainObject(value));
const legacyConstruction=legacy.toObject().originalConstruction;
assert.ok(Object.keys(legacyConstruction).length>0);
assert.deepEqual(recordedFields(legacyConstruction),[],"Unrecorded construction must have no recorded field");
const recordedSkirts=new VehicleData({originalConstruction:{skirts:{front:"extraHeavy"}}});
assert.deepEqual(recordedFields(recordedSkirts.toObject().originalConstruction),[["skirts",{front:"extraHeavy"}]]);
for(const value of [{front:false},[],["heavy"],"heavy",1,true])
  assert.deepEqual(recordedFields({field:value}),[["field",value]]);
const originalFrame=new VehicleData({originalConstruction:{chassis:"heavy",suspension:"offroad",origin:"first-build"}});
assert.deepEqual(new VehicleData({}).toObject().tripMass,{});
const tripRecord={version:1,id:"departure-one",mass:4001,rules:legacyRules()};
const tripVehicle=new VehicleData({tripMass:tripRecord,speed:30});
assert.deepEqual(new VehicleData(tripVehicle.toObject()).toObject().tripMass,tripRecord);
const futureTrip={version:2,id:"future-departure",mass:4001,rules:legacyRules(),futureMeaning:{retain:true}};
assert.deepEqual(new VehicleData({tripMass:futureTrip}).toObject().tripMass,futureTrip,"Unknown departure metadata must survive for export/review");
for(const value of [null,[],["future"],0,"unsupported","  unsupported  ",true]) {
  const record=new VehicleData({tripMass:value}),saved=record.toObject();
  assert.deepEqual(saved.tripMass,value,"Malformed departure data must not become the absent legacy default");
  const roundtrip=new VehicleData(saved);assert.deepEqual(roundtrip.toObject().tripMass,value);
  assert.throws(()=>readTripMass(roundtrip.tripMass,roundtrip.rules));
}
tripVehicle.updateSource({tripMass:new foundry.data.operators.ForcedReplacement({...tripRecord,id:"departure-two",mass:4000})});
assert.equal(tripVehicle.tripMass.mass,4000);assert.equal(tripVehicle.tripMass.id,"departure-two");
assert.deepEqual(new VehicleData(originalFrame.toObject()).toObject().originalConstruction,originalFrame.toObject().originalConstruction);
assert.equal(legacy.originalWeapons.recorded,false);
const weaponBaseline=new VehicleData({originalWeapons:{recorded:true,origin:"first-build",slots:[{key:'["front","original type"]',count:2}]}});
assert.deepEqual(new VehicleData(weaponBaseline.toObject()).toObject().originalWeapons,weaponBaseline.toObject().originalWeapons);
const terrainRecord=new VehicleData({conditions:{surface:"offroad",weather:"heavyRain",bank:"steepLeft"}});
assert.deepEqual(new VehicleData(terrainRecord.toObject()).toObject().conditions,terrainRecord.toObject().conditions);
const assignedAim=new ComponentData({...PRESETS.precisionSingleComputer.system,aimingPosition:"driver",assignedCrew:"person",assignedWeapon:"weapon",aimingWeaponType:"original-type-key",aimingMount:"front"});
assert.deepEqual(new ComponentData(assignedAim.toObject()).toObject(),assignedAim.toObject());
const configuredLink=new ComponentData({...PRESETS.smartLink.system,linkMembers:["weapon-one","weapon-two"],linkAimedWeapon:"weapon-two"});
assert.deepEqual(new ComponentData(configuredLink.toObject()).toObject(),configuredLink.toObject());
const retractingPair=new ComponentData({...PRESETS.guardActuator.system,guardMembers:["guard-left","guard-right"],guardOperation:{encounter:"test",at:9,raised:false}});
assert.deepEqual(new ComponentData(retractingPair.toObject()).toObject(),retractingPair.toObject());
retractingPair.updateSource({guardOperation:new foundry.data.operators.ForcedReplacement({})});
assert.deepEqual(retractingPair.guardOperation,{});
const raisingTurret=new ComponentData({...PRESETS.popup1.system,turretOperation:{encounter:"test",at:7,raised:true}});
assert.deepEqual(new ComponentData(raisingTurret.toObject()).toObject(),raisingTurret.toObject());
raisingTurret.updateSource({turretOperation:new foundry.data.operators.ForcedReplacement({})});
assert.deepEqual(raisingTurret.turretOperation,{});assert.equal(raisingTurret.turretRaised,false);
assert.equal(new ComponentData(PRESETS.turret1.system).turretRaised,true);
const wheelState=new VehicleData({tires:[{label:"Front",corner:"front",value:0,max:9,missing:true,wheelLost:true}]});
assert.equal(new VehicleData(wheelState.toObject()).tires[0].wheelLost,true);
assert.equal(new VehicleData({tires:[{label:"Front",corner:"front",value:9,max:9}]}).tires[0].wheelLost,false);
assert.equal(new DriverData({}).health.value,3);
const temporaryEffects=new DriverData({personalEffects:{unconscious:300,stunned:900,blind:10,gasSevere:300,gasMild:17},personalEffectLog:[{kind:"exposure",cause:"GM concussion",added:{unconscious:300}}]});
assert.deepEqual(new DriverData(temporaryEffects.toObject()).toObject(),temporaryEffects.toObject());
assert.deepEqual(new DriverData({}).toObject().personalEffects,{unconscious:0,stunned:0,blind:0,gasSevere:0,gasMild:0});

const wornArmor=new DriverData({wornArmor:"armor",bodyArmorType:"impact",bodyArmor:{value:4,max:6}});
assert.deepEqual(new DriverData(wornArmor.toObject()).toObject(),wornArmor.toObject());assert.equal(new DriverData({}).bodyArmorType,"legacy");
const exposedSuit=new ComponentData({...PERSONAL_PRESETS.fireSuit.system,thermalExposure:{turns:39,last:"duel:12"}});
assert.deepEqual(new ComponentData(exposedSuit.toObject()).thermalExposure,{turns:39,last:"duel:12"});
const wornKit=new ComponentData({...PERSONAL_PRESETS.portableMedikit.system,wearMode:"worn",ge:3,durability:{value:1,max:2}});
assert.deepEqual(new ComponentData(wornKit.toObject()).toObject(),wornKit.toObject());
const portableExtinguisher=new ComponentData({...PERSONAL_PRESETS.portableExtinguisher.system,charges:{value:7,max:20}});
const groundPack=new ComponentData({...PERSONAL_PRESETS.backpack.system,wearMode:"laidDown",storagePose:{scene:"scene",x:2,y:3}});
const wornVest=new ComponentData({...PERSONAL_PRESETS.vest.system,wearMode:"worn",ge:3});
const armoredVest=new ComponentData({...PERSONAL_PRESETS.armoredVest.system,wearMode:"worn",ge:3,durability:{value:1,max:3}});
const paintedOptics=new ComponentData({...PERSONAL_PRESETS.nightMask.system,wearMode:"worn",painted:true});
const spentGrenade=new ComponentData({...PERSONAL_PRESETS.smokeGrenade.system,grenadeFuse:"impact",grenadeDelay:4,charges:{value:0,max:1},ge:0});
assert.equal(new ComponentData(spentGrenade.toObject()).grenadeFuse,"impact");assert.equal(spentGrenade.grenadeDelay,4);assert.equal(spentGrenade.charges.value,0);
// Wave 2B-1a Deluxe schema boundaries: airPhases max 144000, streamerPhase max 10, grenadeDelay min 0 (initial 1), originalConstruction.ruleset text.
assert.equal(new ComponentData({}).grenadeDelay,1);
assert.equal(new ComponentData({grenadeDelay:0}).validate(),true);
assert.equal(new ComponentData({grenadeDelay:0}).grenadeDelay,0);
assert.ok(ComponentData.schema.getField("grenadeDelay").validate(-1));
assert.ok(ComponentData.schema.getField("grenadeDelay").validate(6));
assert.equal(new ComponentData({airPhases:144000}).validate(),true);
assert.equal(new ComponentData({airPhases:144000}).airPhases,144000);
assert.ok(ComponentData.schema.getField("airPhases").validate(144001));
assert.equal(new WeaponData({streamerPhase:10}).validate(),true);
assert.equal(new WeaponData({streamerPhase:10}).streamerPhase,10);
assert.ok(WeaponData.schema.getField("streamerPhase").validate(11));
assert.equal(new VehicleData({}).originalConstruction.ruleset,"");
const deluxeOrigin=new VehicleData({originalConstruction:{ruleset:"deluxe-1985"}});
assert.equal(deluxeOrigin.validate(),true);
assert.equal(new VehicleData(deluxeOrigin.toObject()).originalConstruction.ruleset,"deluxe-1985");
assert.equal(new ComponentData(paintedOptics.toObject()).personalVision,"combined");assert.equal(paintedOptics.painted,true);
assert.equal(new ComponentData(armoredVest.toObject()).vestArmored,true);assert.equal(armoredVest.durability.value,1);
assert.equal(new ComponentData(wornVest.toObject()).wearMode,"worn");assert.equal(wornVest.ge,3);
assert.equal(new ComponentData(groundPack.toObject()).storagePose.y,3);assert.equal(groundPack.wearMode,"laidDown");
const packedWeapon=new WeaponData({...PERSONAL_PRESETS.rifle.system,storedIn:"pack"});
const bayonet=new WeaponData({...PERSONAL_PRESETS.blade.system,attachedTo:"rifle"});
assert.equal(new WeaponData(bayonet.toObject()).attachedTo,"rifle");assert.equal(bayonet.personalMelee,true);
assert.equal(new WeaponData(packedWeapon.toObject()).storedIn,"pack");
assert.equal(new ComponentData(portableExtinguisher.toObject()).charges.value,7);assert.equal(portableExtinguisher.weight,20);assert.equal(portableExtinguisher.spaces,0.5);
const fatalCasualty=new DriverData({health:{value:-2,max:3},medical:{dead:true,injury:{encounter:"test",at:7},log:[{action:"injury",health:-2}]}});
assert.deepEqual(new DriverData(fatalCasualty.toObject()).toObject(),fatalCasualty.toObject());assert.equal(fatalCasualty.health.value,-2);
assert.deepEqual(new DriverData({health:{value:0,max:3}}).medical,{});
const pedestrian=new DriverData({onFoot:true,pedestrian:{encounter:"test",pace:"rest",sprintPhases:30,restPhases:4,prone:true,standingUntil:null}});
assert.deepEqual(new DriverData(pedestrian.toObject()).toObject(),pedestrian.toObject());
const boarding=new DriverData({onFoot:false,seatedVehicle:"Actor.vehicle",boarding:{encounter:"test",action:"disembark",at:23,side:"left",point:{x:3.875,y:4.625}}});
assert.deepEqual(new DriverData(boarding.toObject()).toObject(),boarding.toObject());
const opening=new VehicleData({doors:{left:true},ignition:{running:false,operation:{encounter:"test",at:15}}});
assert.deepEqual(new VehicleData(opening.toObject()).toObject(),opening.toObject());
opening.updateSource({"ignition.operation":new foundry.data.operators.ForcedReplacement({})});assert.deepEqual(opening.ignition.operation,{});
assert.equal(new VehicleData({}).ignition.running,true);
const reloadState=new DriverData({personalOperation:{encounter:"test",owner:"Actor.person",weapon:"sidearm",clip:"spare",at:7},lastFired:"test:1"});
assert.deepEqual(new DriverData(reloadState.toObject()).personalOperation,reloadState.personalOperation);
reloadState.updateSource({personalOperation:new foundry.data.operators.ForcedReplacement({})});assert.deepEqual(reloadState.personalOperation,{});
const compactBurst=new WeaponData(PRESETS.miniRocket.system);assert.equal(compactBurst.burstRadius,0.5);
const automaticProjector=new WeaponData({...PRESETS.spikeProjector.system,automatic:true,automaticGroundRange:3.25});
assert.equal(new WeaponData(automaticProjector.toObject()).automaticGroundRange,3.25);
const sideways=new VehicleData({turnState:{turnStartSpeed:35,specialAimBlocked:true,special:{kind:"tStop",initialSpeed:35,lost:20,travelHeading:15,notBefore:8}}});
assert.deepEqual(new VehicleData(sideways.toObject()).turnState,sideways.turnState);
const recordedReflex={version:1,status:"rolled",encounterId:"test",driverUuid:"Actor.test",formula:"1d6",dice:[4],die:4,skillModifier:1,personalPenalty:0,modifier:1,total:5,handlingBonus:1};
const reflexState=new VehicleData({reflex:1,turnState:{reflexCheck:recordedReflex}});
assert.deepEqual(new VehicleData(reflexState.toObject()).turnState.reflexCheck,recordedReflex);
assert.equal(new VehicleData({reflex:1,turnState:{phase:"old"}}).turnState.reflexCheck,undefined);
const futureReflex=new VehicleData({turnState:{reflexCheck:{version:2,futureMeaning:"retain for review"}}});
assert.deepEqual(new VehicleData(futureReflex.toObject()).turnState.reflexCheck,{version:2,futureMeaning:"retain for review"});
// Validate replacement semantics against the installed v14 model rather than
// assuming an ObjectField update replaces its previous object.
const transient=new VehicleData({turnState:{crash:{kind:"roll",damage:"1d6"},firePenalty:null}});
transient.updateSource({turnState:new foundry.data.operators.ForcedReplacement({phase:"next:1:1",spent:0})});
assert.deepEqual(transient.turnState,{phase:"next:1:1",spent:0});
transient.updateSource({"turnState.crash":{kind:"roll",damage:"1d6",started:true}});
transient.updateSource({"turnState.crash":new foundry.data.operators.ForcedReplacement({kind:"skid"})});
assert.deepEqual(transient.turnState.crash,{kind:"skid"});
const require=createRequire(pathToFileURL(resolve(app,"package.json")));
const handlebars=require("handlebars");
const template=await readFile(fileURLToPath(new URL("../templates/record-sheet.hbs",import.meta.url)),"utf8");
handlebars.precompile(template);
const itemTemplate=await readFile(fileURLToPath(new URL("../templates/item-sheet.hbs",import.meta.url)),"utf8");
handlebars.precompile(itemTemplate);
const hubParts=await Promise.all(["head","team","gear","health","notes"].map(part=>readFile(fileURLToPath(new URL(`../templates/driver-hub-${part}.hbs`,import.meta.url)),"utf8")));
for(const part of hubParts)handlebars.precompile(part);
const blueprintParts=await Promise.all(["view","edit","public"].map(part=>readFile(fileURLToPath(new URL(`../templates/vehicle-blueprint-${part}.hbs`,import.meta.url)),"utf8")));
for(const part of blueprintParts)handlebars.precompile(part);
handlebars.precompile(await readFile(fileURLToPath(new URL("../templates/practice-setup.hbs",import.meta.url)),"utf8"));
handlebars.precompile(await readFile(fileURLToPath(new URL("../templates/ruleset-setup.hbs",import.meta.url)),"utf8"));
handlebars.precompile(await readFile(fileURLToPath(new URL("../templates/fight-awards.hbs",import.meta.url)),"utf8"));
handlebars.registerHelper("localize",key=>key);
const html=handlebars.compile(template)({editable:false,name:"<unsafe>",groups:[]});
assert(html.includes("disabled"));assert(html.includes("&lt;unsafe&gt;"));assert(!html.includes('value="<unsafe>"'));
const itemHtml=handlebars.compile(itemTemplate)({editable:false,name:"<unsafe>",notes:"<unsafe>"});
assert(itemHtml.includes("&lt;unsafe&gt;")&&!itemHtml.includes("<unsafe>"));
const head=handlebars.compile(hubParts[0])({name:"<unsafe>",hub:{summary:"<unsafe>"}});
assert(head.includes("&lt;unsafe&gt;")&&!head.includes("<unsafe>"));
for(const part of blueprintParts){const page=handlebars.compile(part)({view:{name:"<unsafe>",summary:"<unsafe>",workshop:{},deploy:{}}});assert(page.includes("&lt;unsafe&gt;")&&!page.includes("<unsafe>"));}
console.log("Installed Foundry core: manifest and four models validate; models round-trip and preserve legacy state; the record sheet, item sheets, Driver Hub, Vehicle Blueprint, practice, ruleset and fight award templates compile and user text is escaped.");
console.log("This check does not replace a licensed, multiplayer browser smoke test.");
// Check the serialized projection against installed public scalar cleaning,
// without constructing or mutating Token documents.
globalThis.CONFIG??={};CONFIG.Token??={};
const {projectTokenPosition}=await import("../module/rules/token-position.mjs");
const {captureTokenPosition,verifyTokenPosition}=await import("../module/services/token-position.mjs");
const tokenClass=foundry.documents.BaseToken,tokenSchema=tokenClass.schema;
let projectionChecks=0;
for(const grid of [{size:100,distance:15,width:.5,height:1},{size:83,distance:12,width:.37,height:1.13}]) {
  const geometry={scale:grid.size*15/grid.distance,offsetX:grid.width*grid.size/2,offsetY:grid.height*grid.size/2};
  const counter={constructor:tokenClass},projection=captureTokenPosition(counter,geometry);
  for(const pixel of [-101.51,-1.5,-.5,0,.5,1.5,403.49])for(const rotation of [-721.25,-360,-.1,0,.1,359.999,360,721.25]) {
    const pose={x:(pixel+geometry.offsetX)/geometry.scale,y:(pixel+geometry.offsetY)/geometry.scale,rotation};
    const projected=projectTokenPosition(pose,projection);
    verifyTokenPosition(counter,pose,projection,projected.patch);
    for(const key of ["x","y","rotation"])assert.equal(tokenSchema.getField(key).clean(projected.raw[key],{migrate:false})||0,projected.patch[key]);
    assert.deepEqual(projectTokenPosition(projected.preview,projection).patch,projected.patch);
    projectionChecks++;
  }
}
console.log(`Installed Token scalar cleaning matches ${projectionChecks} projected positions, including signed half-pixel ties, fractional dimensions, alternate grids and wrapped angles.`);
for(const options of [{choices:[0]},{readonly:true},{gmOnly:true},{validate:()=>false}]) {
  const constrained=new foundry.data.fields.NumberField({required:true,integer:true,nullable:false,...options});
  const counter={constructor:{schema:{getField:key=>key==="x"?constrained:tokenSchema.getField(key)}}};
  assert.throws(()=>captureTokenPosition(counter,{scale:100,offsetX:25,offsetY:50}),/schema is unsupported/);
}
console.log("Installed validation-only Token constraints reject projection admission.");
assert.equal(tokenSchema.getField("rotation").clean(-1e-20,{migrate:false}),360);
assert.equal(tokenSchema.getField("rotation").clean(360,{migrate:false}),0);
assert.throws(()=>projectTokenPosition({x:0,y:0,rotation:-1e-20},{version:1,kind:"integer-pixel-position",scale:100,offsetX:0,offsetY:0}),/cannot be projected stably/);
console.log("The native non-idempotent tiny-negative-angle boundary rejects projection.");
const {copyMovementData,copyMovementItemData,sameMovementData}=await import("../module/services/movement-snapshot.mjs");
for(const Model of [VehicleData,DriverData,WeaponData,ComponentData]) {
  const raw=new Model({}).toObject(),copied=copyMovementData(raw);
  assert(sameMovementData(raw,copied));
}
const ownDataModel=new VehicleData({turnState:{future:{equals:"saved",toJSON:"saved",values:[null,0,false,"text"]}}});
assert(sameMovementData(ownDataModel.turnState,copyMovementData(ownDataModel.turnState)));
console.log("Four native system-model source trees and plain extended turn data pass movement working-data admission without changing their values.");
// Exercise actual document DTOs, whose nonenumerable compatibility shims are
// absent from the standalone system-model checks above.
CONFIG.Item={dataModels:{weapon:WeaponData,component:ComponentData}};
CONFIG.ActiveEffect={dataModels:{base:foundry.data.ActiveEffectTypeDataModel}};
globalThis.game={model:{Item:{weapon:{},component:{}},ActiveEffect:{base:{}}},system:{id:manifest.id,version:manifest.version,documentTypes:{Item:{weapon:{},component:{}},ActiveEffect:{base:{}}}},modules:new Map(),release,user:{id:"FixtureUser00001",isGM:true}};
let itemSourceCases=0;
for(const start of [null,{combat:null,combatant:null,initiative:0,time:0,round:0,turn:0}])for(const changes of [[],[{key:"system.handling",type:"add",value:"0"}]])for(const exportSource of [null,{worldId:"fixture",coreVersion:release.version,systemId:manifest.id,systemVersion:manifest.version}]) {
  const item=new foundry.documents.BaseItem({name:"Original source DTO fixture",type:"component",_stats:{exportSource},effects:[{name:"Original disabled DTO effect",type:"base",disabled:true,system:{changes},start,duration:{value:1,units:"rounds"}}]}),raw=item.toObject();
  let getters=0,setters=0;
  const instrument=value=>{if(!value||typeof value!=="object")return;for(const key of Reflect.ownKeys(value)){const descriptor=Object.getOwnPropertyDescriptor(value,key);if(!descriptor.enumerable&&typeof descriptor.get==="function"){const get=descriptor.get,set=descriptor.set;Object.defineProperty(value,key,{...descriptor,get(){getters++;return get.call(this);},set:set?function(next){setters++;return set.call(this,next);}:undefined});}else if(Object.hasOwn(descriptor,"value"))instrument(descriptor.value);}};
  instrument(raw);const before=Object.getOwnPropertyDescriptor(raw.flags,"exportSource"),copied=copyMovementItemData(raw);
  assert(sameMovementData(copied,foundry.utils.deepClone(raw)));
  assert.deepEqual(JSON.parse(JSON.stringify(copied)),JSON.parse(JSON.stringify(raw)));
  assert.deepEqual(Object.getOwnPropertyDescriptor(raw.flags,"exportSource"),before);assert.equal(getters,0);assert.equal(setters,0);
  assert.equal(Object.hasOwn(copied.flags,"exportSource"),false);assert.equal(Object.hasOwn(copied.effects[0],"changes"),false);
  assert.deepEqual(copied._stats.exportSource,exportSource);itemSourceCases++;
}
console.log(`Native Item/embedded ActiveEffect DTO admission passes ${itemSourceCases} canonical-source cases with zero compatibility getter/setter calls. No effect execution claim.`);

// Issue #141 keyed funds ledger, against the installed core's cleaning,
// migration and ObjectField update semantics.
{
  const {fundsBalance,FUNDS_LEDGER_VERSION}=await import("../module/rules/funds-ledger.mjs");
  for(const [Model,key] of [[VehicleData,"service"],[DriverData,"campaign"]]) {
    const legacy=new Model({[key]:{funds:1599.999}}),record=legacy.toObject()[key];
    assert.equal(record.fundsBase,1599.999);assert.deepEqual(record.ledger,{});assert.equal(record.ledgerVersion,FUNDS_LEDGER_VERSION);
    assert.equal(Object.hasOwn(record,"funds"),false,`${Model.name}: the legacy total is not kept beside the base`);
    assert.equal(fundsBalance(record),1599.999,`${Model.name}: migration preserves the balance`);
    assert.deepEqual(new Model(legacy.toObject()).toObject(),legacy.toObject(),`${Model.name}: migration is idempotent`);
    assert.equal(new Model({}).toObject()[key].ledgerVersion,FUNDS_LEDGER_VERSION,"new records start migrated");
    // Partial update diffs also pass through migrateData; they must not reset the base.
    const model=new Model({[key]:{funds:1000}});
    model.updateSource({[key]:{ledger:{a:{delta:-600,kind:"purchase",label:"",at:1}}}});
    model.updateSource({[key]:{ledger:{b:{delta:-300,kind:"repair",label:"",at:2}}}});
    assert.deepEqual(Object.keys(model._source[key].ledger).sort(),["a","b"],`${Model.name}: different transaction keys merge`);
    assert.equal(model._source[key].fundsBase,1000,`${Model.name}: a partial update keeps the base`);
    assert.deepEqual(model.updateSource({[key]:{ledger:{a:{delta:-600,kind:"purchase",label:"",at:1}}}}),{},`${Model.name}: rewriting a transaction is a no-op`);
    // A whole-record write without funds fields (as services send) keeps the ledger.
    model.updateSource({[key]:{log:[{note:"stale copy"}]}});
    assert.equal(fundsBalance(model._source[key]),100);
    // The exact shape applyFundsTransaction sends: a stripped whole record plus a dotted ledger key.
    model.updateSource(foundry.utils.expandObject({[key]:{log:[{note:"paid"}]},[`${key}.ledger.c`]:{delta:-40,kind:"x",label:"",at:3}}));
    assert.deepEqual(Object.keys(model._source[key].ledger).sort(),["a","b","c"]);assert.equal(fundsBalance(model._source[key]),60);
    assert.deepEqual(model._source[key].log,[{note:"paid"}]);
    // A malformed stored ledger is kept as stored, refused, and never merged into or replaced.
    for(const malformed of [[],"text",null,7]) {
      for(const source of [{fundsBase:10,ledger:structuredClone(malformed),ledgerVersion:FUNDS_LEDGER_VERSION},{funds:10,ledger:structuredClone(malformed)}]) {
        const broken=new Model({[key]:source});
        assert.deepEqual(broken.toObject()[key].ledger,malformed,`${Model.name}: a malformed ledger survives cleaning and migration`);
        assert.throws(()=>fundsBalance(broken._source[key]),/malformed/);
        assert.throws(()=>broken.updateSource({[key]:{ledger:{z:{delta:5,kind:"x",label:"",at:1}}}}),/malformed/);
        assert.deepEqual(broken._source[key].ledger,malformed);
        // Unpaid whole-record work still saves and leaves the malformed ledger alone.
        broken.updateSource({[key]:{log:[{note:"unpaid"}]}});
        assert.deepEqual(broken._source[key].ledger,malformed,`${Model.name}: an unpaid update keeps a malformed ledger`);
      }
    }
    // A whole-ledger replacement value is refused on a well-formed ledger too.
    assert.throws(()=>model.updateSource({[key]:{ledger:"reset"}}),/own keys/);
    // Replacing the whole record, as Import Data (a non-recursive update) and a copied vehicle's cleared service do,
    // takes a well-formed ledger as given, drops entries it does not hold, and still refuses a malformed one.
    const {ForcedReplacement}=foundry.data.operators,entry={delta:-25,kind:"repair",label:"",at:4};
    const imported={...model.toObject()[key],fundsBase:500,ledger:{d:entry}};
    model.updateSource({[key]:structuredClone(imported)},{recursive:false});
    assert.deepEqual(model._source[key].ledger,{d:entry},`${Model.name}: an import replaces the ledger`);assert.equal(fundsBalance(model._source[key]),475);
    for(const malformed of [[],"text",null,7]) {
      assert.throws(()=>model.updateSource({[key]:{...structuredClone(imported),ledger:malformed}},{recursive:false}),/malformed/);
      assert.deepEqual(model._source[key].ledger,{d:entry},`${Model.name}: a refused import changes nothing`);
    }
    model.updateSource({[key]:new ForcedReplacement({...structuredClone(imported),fundsBase:0,ledger:{}})});
    assert.deepEqual(model._source[key].ledger,{},`${Model.name}: a replaced record can start with an empty ledger`);assert.equal(fundsBalance(model._source[key]),0);
    // Replacing only the ledger is still refused.
    assert.throws(()=>model.updateSource({[key]:{ledger:new ForcedReplacement({x:entry})}}),/own keys/);
  }
  console.log("Keyed funds ledger: legacy totals migrate to an unchanged opening base; partial updates keep it; distinct transaction keys merge, a repeated key is a no-op, and a malformed ledger is kept and refused; replacing the whole record takes a well-formed ledger.");
}

// Issue #186: a mixed-link volley is one Actor update carrying the vehicle's
// power and its embedded Items. Run the system's own save and readback against
// the installed core's embedded-Item merge and ForcedReplacement handling. Only
// the database round trip is replaced: update() applies straight to the source.
{
  const {saveVehicle,startLinkedMechanisms,mechanismUnits}=await import("../module/services/linked-deployments.mjs");
  const {ForcedReplacement}=foundry.data.operators,ids={gun:"FixtureGun000001",spare:"FixtureGun000002",turret:"FixtureTurret001"};
  CONFIG.Actor={dataModels:{vehicle:VehicleData,driver:DriverData}};
  game.model.Actor={vehicle:{},driver:{}};game.system.documentTypes.Actor={vehicle:{},driver:{}};
  const fixture=apply=>{
    const actor=new foundry.documents.BaseActor({_id:"FixtureActor0001",name:"Core merge fixture",type:"vehicle",system:{power:{value:50,max:50}},items:[
      {_id:ids.gun,name:"Linked gun",type:"weapon",system:{ammunition:{value:20,max:20}}},
      {_id:ids.spare,name:"Untouched gun",type:"weapon",system:{ammunition:{value:9,max:20}}},
      {_id:ids.turret,name:"Linked turret",type:"component",system:{...PRESETS.popup1.system,turretOperation:{encounter:"old",at:3,raised:false,stale:true}}}
    ]});
    Object.defineProperty(actor,"update",{value:async data=>apply(actor,data)});
    return actor;
  };
  const read=actor=>({power:actor.system.power.value,ammo:actor.items.get(ids.gun).system.ammunition.value,turret:actor.items.get(ids.turret).system.turretOperation});
  const operation={encounter:"duel",at:7,raised:true},updates=[{_id:ids.turret,"system.turretOperation":operation}];
  const units=actor=>[{id:ids.gun,rows:[[null,"system.power.value",48],[ids.gun,"system.ammunition.value",19]],key:()=>true,done:"fired",undone:"did not fire",notes:["damage note"]},...mechanismUnits(actor,updates)];
  const shot=()=>({"system.power.value":48,items:[{_id:ids.gun,system:{ammunition:{value:19}}},{_id:ids.turret,system:{turretOperation:new ForcedReplacement(structuredClone(operation))}}]});
  const saved=(actor,data)=>{actor.updateSource(data);return actor;};

  const volley=fixture(saved),before=volley.toObject();
  assert.equal(before.items[2].system.turretOperation.stale,true,"The fixture must start with the key the replacement drops");
  await saveVehicle(volley,shot(),units(volley));
  assert.deepEqual(read(volley),{power:48,ammo:19,turret:operation},"One update must save power, ammunition and the replaced operation without the old operation's extra key");
  const after=volley.toObject();
  assert.deepEqual(after.items.map(item=>item._id),before.items.map(item=>item._id),"Items the update leaves out must stay, in order");
  assert.deepEqual(after.items[1],before.items[1],"An Item the update leaves out must not change");
  assert.equal(after.items[0].system.ammunition.max,20,"A partial Item update must keep its sibling fields");

  // #592: a new pair and its payment can be written together. Removing it
  // brings weapons inside and must preserve every unrelated Item.
  const {fittingEffects}=await import("../module/services/gear-refit.mjs");
  const {gearRefitPlan}=await import("../module/rules/gear-refit.mjs");
  const car=fixture(saved),unchanged=car.items.get(ids.spare).toObject();
  const {construction}=await import("../module/rules/construction.mjs");
  const {applyFundsTransaction}=await import("../module/services/funds.mjs");
  const {fundsBalance}=await import("../module/rules/funds-ledger.mjs");
  await car.update({"system.service.fundsBase":2000});
  const order={job:"configureWeaponPods",size:1,armor:2};
  const planFor=job=>gearRefitPlan(car.items.contents,car.system,job,new Set(["compendium-2e-1990"]),items=>construction({body:"luxury",plant:"car3",items}));
  const fit=planFor(order);
  await applyFundsTransaction(car,{txId:"testRefit",delta:-fit.total,kind:"purchase",label:fit.label},
    {items:fittingEffects(car,fit),"system.service.minutes":30,"system.originalGear":fit.original});
  assert.equal(fundsBalance(car.system.service),856);
  const pods=car.items.filter(item=>item.system.kind==="weaponPod");
  assert.equal(pods.length,2);
  assert.equal(new Set(pods.map(item=>item.id)).size,2);
  assert.equal(car.system.service.minutes,30);
  assert.equal(pods[0].system.guardArmor.value,2);
  await car.update({items:[{_id:ids.gun,system:{podSide:"left"}}]});
  const removed=planFor({...order,size:0});
  await car.update({items:fittingEffects(car,removed),"system.service.minutes":60});
  assert.equal(car.items.size,3);
  assert.equal(car.items.get(ids.gun).system.podSide,"");
  assert.deepEqual(car.items.get(ids.spare).toObject(),unchanged);
  assert.equal(car.system.service.minutes,60);
  console.log("External refits: embedded creation, removal and returning weapons inside preserve unrelated Items.");

  const mechanisms=fixture(saved);
  await startLinkedMechanisms(mechanisms,{updates});
  assert.deepEqual(read(mechanisms),{power:50,ammo:20,turret:operation});

  const cancelled=fixture(()=>undefined);
  await assert.rejects(saveVehicle(cancelled,shot(),units(cancelled)),/was cancelled/);
  const partial=fixture((actor,data)=>saved(actor,{...data,items:data.items.slice(0,1)}));
  await assert.rejects(saveVehicle(partial,shot(),units(partial)),error=>error.committed===true&&/saved in part/.test(error.message)&&/fired; damage note/.test(error.message)&&/was not started/.test(error.message),"Readback must report the gun that saved and the turret that did not");
  console.log("Mixed-link save: one Actor update merges embedded Items by id, ForcedReplacement drops old operation keys, untouched Items stay, and readback reports cancelled and partial saves. The database round trip is not exercised.");
}

// Issue #186: a dotted key in saved document data becomes nested objects, and a world setting keeps its keys. The test
// documents (tests/support/gameplay-fixture.mjs) copy this, so compare their expansion with the core's own.
{
  const {expandKeys}=await import("../tests/support/gameplay-fixture.mjs"),{packKeys,unpackKeys}=await import("../module/services/flag-keys.mjs");
  const {ForcedReplacement}=foundry.data.operators;
  const record=()=>({"Actor.a1":{"system.speed":[0,5]},list:[{"Item.b2":1,inner:{"c.d":2}}],plain:{e3:true}}),split=expandKeys(record());
  assert.deepEqual(split.Actor,{a1:{system:{speed:[0,5]}}});
  const made=new VehicleData({turnState:record()});assert.deepEqual(made.toObject().turnState,split,"creation");
  for(const value of [record(),new ForcedReplacement(record())]) {
    const model=new VehicleData({});model.updateSource({turnState:value});assert.deepEqual(model.toObject().turnState,split,"update");
  }
  const logged=new VehicleData({});logged.updateSource({"service.log":[record()]});assert.deepEqual(logged.toObject().service.log,[split],"a list's entries");
  const merged=new VehicleData({turnState:record()});merged.updateSource({turnState:{"Actor.z9":1}});
  assert.deepEqual(merged.toObject().turnState,{...split,Actor:{...split.Actor,z9:1}},"an object merges into the saved one");
  // Keys that overlap: the later one wins or adds to the earlier, in the order written.
  for(const overlap of [{"a.b":1,a:{c:2}},{a:{c:2},"a.b":1},{"a.b.c":1,"a.b":{d:2}},{"a.b":{d:2},"a.b.c":1}])
    assert.deepEqual(new VehicleData({turnState:structuredClone(overlap)}).toObject().turnState,expandKeys(overlap),JSON.stringify(overlap));
  const packed=new VehicleData({});packed.updateSource({turnState:new ForcedReplacement(packKeys(record()))});
  assert.deepEqual(unpackKeys(packed.toObject().turnState),record(),"packed keys survive a save");
  const setting=new foundry.documents.BaseSetting({key:"world.check",value:JSON.stringify(record())});
  assert.deepEqual(setting.value,record(),"a created setting keeps its keys");
  setting.updateSource({value:JSON.stringify({"Actor.z9":record()})});assert.deepEqual(setting.value,{"Actor.z9":record()},"an updated setting keeps its keys");
  console.log("Dotted keys: the core splits them in document data as the test documents do, packed keys survive, and a world setting keeps its own. The database round trip is not exercised.");
}

// #973: verify every seeded Deluxe 1985 and Classic 2014 driver, initialized vehicle, and embedded Item passes Foundry v14 DataModel validation and post-persistence construction locks.
{
  const {buildInitializedVehicleData, buildSeededDriverData, loadSampleCatalog} = await import("../module/services/world-samples.mjs");
  const {originalConstruction, installedPlantType} = await import("../module/rules/construction.mjs");
  const {builtArmorTypes} = await import("../module/rules/armor-type-change.mjs");
  const {builtTires} = await import("../module/rules/tire-change.mjs");
  const {builtArmor, installedArmorView} = await import("../module/rules/record-locks.mjs");
  for (const ruleset of ["deluxe-1985", "classic-2014"]) {
    const catalog = await loadSampleCatalog(ruleset);
    for (const sample of catalog.drivers) {
      const data = buildSeededDriverData(sample);
      const record = new DriverData(data.system);
      assert.equal(record.validate(), true, `${ruleset} driver ${sample.key} must validate`);
      assert.deepEqual(new DriverData(record.toObject()).toObject(), record.toObject(), `${ruleset} driver ${sample.key} round-trip`);
      for (const item of data.items) {
        const Model = item.type === "weapon" ? WeaponData : ComponentData;
        const itemRecord = new Model(item.system);
        assert.equal(itemRecord.validate(), true, `${ruleset} driver ${sample.key} item ${item.name} must validate`);
      }
    }
    for (const sample of catalog.vehicles) {
      const data = buildInitializedVehicleData(sample, {resolveVehicleItem: catalog.resolveVehicleItem, ruleset});
      const record = new VehicleData(structuredClone(data.system));
      assert.equal(record.validate(), true, `${ruleset} vehicle ${sample.key} must validate`);
      const saved = record.toObject();
      assert.deepEqual(new VehicleData(structuredClone(saved)).toObject(), saved, `${ruleset} vehicle ${sample.key} round-trip`);
      originalConstruction(saved.design, saved.originalConstruction, true);
      installedPlantType(saved.design, saved.installedPlant);
      builtArmorTypes(saved.design, saved.armorTypes);
      builtTires(saved.design, saved.installedTires);
      builtArmor(installedArmorView(saved), saved.installedArmor);
      for (const item of data.items) {
        const Model = item.type === "weapon" ? WeaponData : ComponentData;
        const itemRecord = new Model(item.system);
        assert.equal(itemRecord.validate(), true, `${ruleset} vehicle ${sample.key} item ${item.name} must validate`);
      }
    }
    console.log(`Seeded samples (${ruleset}): ${catalog.drivers.length} drivers and ${catalog.vehicles.length} initialized vehicles validated.`);
  }
}
