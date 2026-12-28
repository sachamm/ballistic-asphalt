// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {scene,saved,driver,vehicle,token,command,phases,resetGameplay,owner} from "./support/gameplay-fixture.mjs";
import {execute,encounter} from "../module/services/gameplay.mjs";
import {PRESETS} from "../module/data/equipment.mjs";
import {autopilotRefusal,pilotPenalty,routeProgram} from "../module/rules/autopilot.mjs";
import {publicationSettingKey} from "../module/rules/publications.mjs";
import {equipmentGateFor} from "../module/rules/equipment-gating.mjs";
import {vehicleManeuverBlocker,vehicleSpeedBlocker} from "../module/rules/movement-readiness.mjs";
import {controllerId} from "../module/rules/substitute-driver.mjs";
import {refreshHandlingEquipment} from "../module/services/equipment.mjs";

beforeEach(resetGameplay);
const route={route:"Mill Road, left at the tower to the docks",cruise:40,turning:15,passing:55,positionFix:true};
const configure=car=>command("programAutopilot",car,route);
const release=car=>command("programAutopilot",car,{engaged:false});
async function build({software=true,sensor="radar",extra=[],cycle=false}={}) {
  const get=game.settings.get;
  game.settings.get=(scope,key)=>key===publicationSettingKey("compendium-2e-1990")?true:get(scope,key);
  const person=driver("Driver"),car=vehicle("Road car",person);
  if(cycle) {
    Object.assign(car.system.design,{body:"cycleHeavy",plant:"cycle3",tire:"standard",wheels:2,sidecar:"heavySidecar",sidecarSide:"right",sidecarSuspension:"improved",sidecarArmorType:"plastic",sidecarMetalFinish:"plain"});
    car.system.tires=["front","rear"].map(corner=>({label:corner,corner,value:4,max:4}));
    for(const [side,face] of Object.entries(car.system.armor))face.value=face.max=["front","rear"].includes(side)?10:0;
    car.system.sidecarArmor=structuredClone(car.system.armor);
  }
  game.actors.push(person,car);
  token(car,500,900,0);canvas.scene=scene;
  for(const preset of ["navigationUnit","mapCard","autopilot",sensor,...(software?["autopilotSoftware"]:[]),...extra])
    await command("preset",car,{preset});
  await command("build",car);
  const find=kind=>car.items.contents.find(item=>item.system.kind===kind);
  return {person,car,base:car.system.handlingClass,find,pack:find("autopilotSoftware")};
}

test("a programmed road vehicle needs a fix, map, navigator, sensor and powered controller",async()=>{
  assert.deepEqual(equipmentGateFor("autopilot").readyActions,["autopilot"]);
  assert.equal(PRESETS.autopilot.system.requiresPlant,true);
  assert.throws(()=>routeProgram({...route,route:" "},80),/roads/);
  assert.throws(()=>routeProgram({...route,positionFix:false},80),/positioning/);
  for(const passing of [NaN,56.5,-1,90])assert.throws(()=>routeProgram({...route,passing},80),/passing speed|2.5 mph/);
  const {car,find}=await build();
  const items=car.items.contents;
  for(const kind of ["plant","autopilot","mapCard","navigationUnit","radar"]) {
    const part=find(kind),location=part.system.location;
    part.system.location="cargo";
    await assert.rejects(configure(car));
    part.system.location=location;
    part.system.durability.value=0;
    await assert.rejects(configure(car));
    part.system.durability.value=1;
  }
  const cycle={design:{body:"cycleLight",sidecar:"light"},sidecar:{attached:true}};
  assert.equal(autopilotRefusal(cycle,items),"");
  cycle.sidecar.attached=false;
  assert.match(autopilotRefusal(cycle,items),/sidecar/);
  const legacy=structuredClone(PRESETS.navigationUnit);
  legacy.system.kind="carriedGear";
  assert.equal(autopilotRefusal(car.system,[...items.filter(item=>item!==find("navigationUnit")),legacy]),"");
});

test("one package counts, no stacking or replacement by a spare, and the gunner package stays separate",async()=>{
  const {car,pack,base}=await build({sensor:"longRadar",extra:["gunnerSoftware","autopilotSoftware"]});
  assert.equal(pilotPenalty(car.items.contents),1);
  await configure(car);
  await configure(car);
  assert.equal(car.system.handlingClass,base-1);
  pack.system.durability.value=0;
  await refreshHandlingEquipment(car);
  assert.equal(car.system.handlingClass,base-2);
  await release(car);
  assert.equal(car.system.handlingClass,base);
});

test("a driverless car steers and changes speed under computer control until the sensor fails",async()=>{
  const {car,base,find}=await build({software:false,sensor:"irSight"});
  car.system.crew=[];
  await configure(car);
  assert.equal(car.system.autopilot.route,route.route);
  car.system.speed=45;
  await command("start");
  assert.equal(car.system.handlingClass,base-2);
  assert.equal(car.system.turnState.reflexCheck.status,"not-rolled");
  const reason=blocker=>blocker({vehicle:car.system,items:car.items.contents,vehicleUuid:car.uuid,state:encounter()})?.reason??"";
  assert.equal(reason(vehicleSpeedBlocker),"");
  assert.equal(reason(vehicleManeuverBlocker),"");
  await assert.rejects(configure(car),/between encounters/);
  await assert.rejects(command("speed",car,{speed:60}),/programmed/);
  await command("speed",car,{speed:50});
  const move=()=>command("move",car,{kind:"bend",angle:15,distance:1});
  await move();
  assert.equal(car.system.turnState.spent,1);
  await command("next");
  find("irSight").system.durability.value=0;
  assert.match(reason(vehicleManeuverBlocker),/driverless/);
  await assert.rejects(move(),/driverless/);
  await release(car);
  assert.equal(car.system.handlingClass,base);
});

test("recovery adds the base rate but stops at computer HC, without the human driver's skill",async()=>{
  const {car,person,base}=await build();
  person.system.driving=5;
  await configure(car);
  await command("start");
  assert.equal(controllerId(car.system),"");
  car.system.handling=-6;
  await phases(5);
  assert.equal(car.system.handling,-6+base);
  car.system.handling=base-2;
  await phases(5);
  assert.equal(car.system.handling,base-1);
  await release(car);
  assert.equal(car.system.handlingClass,base);
  assert.equal(car.system.reflex,0);
  assert.equal(controllerId(car.system),person.id);
});

test("a plant hit scrambles driving software, with a GM-only restoration outside play",async()=>{
  const {car,pack,base}=await build();
  await configure(car);
  await command("start");
  car.system.turnState.plantHit=encounter().id+":1";
  const Dice=globalThis.Roll;
  globalThis.Roll=class extends Dice{async evaluate(){await super.evaluate();if(this.formula==="1d6"){this.total=1;if(this.dice?.[0]?.results)this.dice[0].results=[{result:1,active:true}];}return this;}};
  try{assert.match(String(await phases(5)),/scrambled, and its \+1 to handling is now -2/);}finally{globalThis.Roll=Dice;}
  assert.equal(pack.system.scrambled,true);
  assert.equal(car.system.handlingClass,base-4);
  const payload={itemId:pack.id};
  await assert.rejects(command("restoreSoftware",car,payload),/between encounters/);
  await command("end");
  await assert.rejects(execute({action:"restoreSoftware",actorUuid:car.uuid,payload},owner),/Only the GM/);
  await command("restoreSoftware",car,payload);
  assert.equal(car.system.handlingClass,base-1);
});

test("a refused route write neither hands over control nor changes handling",async()=>{
  const {car,base}=await build();
  car.update=async()=>undefined;
  await assert.rejects(configure(car),/not confirmed/);
  assert.equal(car.system.handlingClass,base);
  assert.ok(!car.system.autopilot?.engaged);
});

test("a hit on the sidecar causes a driving hazard while the computer steers",async()=>{
  const {car}=await build({cycle:true});
  await configure(car);
  await command("start");
  const before=car.system.handling;
  saved.pending.push({actorUuid:car.uuid,weapon:true,sidecar:true,side:"front",amount:3,travelHeading:0});
  const report=String(await command("next"));
  assert.equal(car.system.sidecarArmor.front.value,7);
  assert.equal(car.system.handling,before-1,report);
});

test("a driverless vehicle holds its speed until offline, then coasts",async()=>{
  const {car,find}=await build();
  car.system.crew=[];
  car.system.speed=50;
  await configure(car);
  await command("start");
  async function turn(){
    for(let phase=1;phase<=5;phase++){
      await command("skipMovement",car);
      await command("next");
    }
  }
  await turn();
  assert.equal(car.system.speed,50);
  find("mapCard").system.durability.value=0;
  await turn();
  assert.equal(car.system.speed,45);
});

test("taking over restores a seated novice's penalty without a new reflex roll",async()=>{
  const {car,person,base}=await build();
  person.system.driving=-1;
  await configure(car);
  await command("start");
  assert.equal(car.system.handlingClass,base-1);
  await release(car);
  assert.equal(car.system.handlingClass,base-2);
  assert.equal(car.system.turnState.reflexCheck.status,"not-rolled");
});

for(const sensor of ["radar","longRadar"])test(sensor+" driving suspends under the onboard jammer and resumes when switched off",async()=>{
  const {car,person,base}=await build({sensor,extra:["radarJammer"]});
  await configure(car);
  await command("start");
  const toggle=on=>command("switchJammer",car,{person:person.id,on});
  const reason=blocker=>blocker({vehicle:car.system,items:car.items.contents,vehicleUuid:car.uuid,state:encounter()})?.reason??"";
  await toggle(true);
  assert.match(reason(vehicleSpeedBlocker),/jammer/);
  assert.equal(car.system.handlingClass,base);
  await phases(1);
  await assert.rejects(command("speed",car,{speed:5}),/jammer/);
  car.system.speed=50;
  assert.match(reason(vehicleManeuverBlocker),/driverless/);
  await assert.rejects(command("move",car,{kind:"bend",angle:15,distance:1}),/driverless/);
  car.system.speed=0;
  await phases(4);
  await toggle(false);
  assert.equal(car.system.handlingClass,base-1);
  assert.equal(reason(vehicleSpeedBlocker),"");
  await command("speed",car,{speed:5});
});

test("infrared sustains control through jamming, and a powerless jammer cannot blind radar",async()=>{
  const {car,person,base,find}=await build({extra:["radarJammer","irSight"]});
  await configure(car);
  await command("start");
  await command("switchJammer",car,{person:person.id,on:true});
  assert.equal(car.system.handlingClass,base-1);
  await phases(1);
  await command("speed",car,{speed:5});
  find("irSight").system.durability.value=0;
  await refreshHandlingEquipment(car);
  assert.equal(car.system.handlingClass,base);
  car.system.power.value=0;
  await refreshHandlingEquipment(car);
  assert.equal(car.system.handlingClass,base-1);
});

test("automatic jammer cutoff restores radar handling without a second switch action",async()=>{
  const {car,person,base}=await build({extra:["radarJammer"]});
  await configure(car);
  await command("start");
  car.system.power.value=1;
  await command("switchJammer",car,{person:person.id,on:true});
  assert.equal(car.system.handlingClass,base);
  car.system.turnState.jammerUse={encounter:encounter().id,through:-1,phases:299};
  await phases(1);
  assert.equal(car.system.turnState.jammer,null);
  assert.equal(car.system.handlingClass,base-1);
  assert.equal(car.system.turnState.driverPenalty,1);
});

test("an old jammer record cannot blind radar in the next encounter",async()=>{
  const {car,person,base}=await build({extra:["radarJammer"]});
  await configure(car);
  await command("start");
  await command("switchJammer",car,{person:person.id,on:true});
  await command("end");
  await refreshHandlingEquipment(car);
  assert.equal(car.system.handlingClass,base-1);
  await configure(car);
  await command("start");
  assert.equal(car.system.handlingClass,base-1);
  await command("speed",car,{speed:5});
});
