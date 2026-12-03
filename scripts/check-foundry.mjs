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
const {PRESETS}=await import("../module/data/equipment.mjs");
for(const preset of Object.values(PRESETS)) {
  const Model=preset.type==="weapon"?WeaponData:ComponentData;
  const record=new Model(preset.system);
  assert.equal(record.validate(),true,`${preset.name} must validate`);
  const roundtrip=new Model(record.toObject());
  assert.deepEqual(roundtrip.toObject(),record.toObject());
  assert.equal(record.spaces,preset.system.spaces??0);
}
for(const Model of [VehicleData,DriverData,WeaponData,ComponentData]) {
  const record=new Model({});assert.equal(record.validate(),true);
  const roundtrip=new Model(record.toObject());assert.deepEqual(roundtrip.toObject(),record.toObject());
}
const legacy=new VehicleData({speed:30,handling:-2,armor:{front:{value:12,max:20}},notes:"Original local test record"});
assert.equal(legacy.speed,30);assert.equal(legacy.handling,-2);assert.equal(legacy.armor.front.value,12);assert.equal(legacy.armor.front.metal,0);
assert.deepEqual(legacy.toObject().conditions,{surface:"paved",weather:"dry",bank:"flat"});
assert.deepEqual(legacy.toObject().originalConstruction,{chassis:"",suspension:"",origin:""});
const originalFrame=new VehicleData({originalConstruction:{chassis:"heavy",suspension:"offroad",origin:"first-build"}});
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
const fatalCasualty=new DriverData({health:{value:-2,max:3},medical:{dead:true,injury:{encounter:"test",at:7},log:[{action:"injury",health:-2}]}});
assert.deepEqual(new DriverData(fatalCasualty.toObject()).toObject(),fatalCasualty.toObject());assert.equal(fatalCasualty.health.value,-2);
assert.deepEqual(new DriverData({health:{value:0,max:3}}).medical,{});
const sideways=new VehicleData({turnState:{turnStartSpeed:35,specialAimBlocked:true,special:{kind:"tStop",initialSpeed:35,lost:20,travelHeading:15,notBefore:8}}});
assert.deepEqual(new VehicleData(sideways.toObject()).turnState,sideways.turnState);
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
handlebars.precompile(await readFile(fileURLToPath(new URL("../templates/practice-setup.hbs",import.meta.url)),"utf8"));
handlebars.registerHelper("localize",key=>key);
const html=handlebars.compile(template)({editable:false,name:"<unsafe>",groups:[]});
assert(html.includes("disabled"));assert(html.includes("&lt;unsafe&gt;"));assert(!html.includes('value="<unsafe>"'));
console.log("Installed Foundry core: manifest and four models validate; models round-trip and preserve legacy state; both templates compile and user text is escaped.");
console.log("This check does not replace a licensed, multiplayer browser smoke test.");
