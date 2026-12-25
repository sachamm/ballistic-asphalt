// SPDX-License-Identifier: GPL-3.0-only
// Satellite station (Compendium 1990, p. 90; issue #27). Numbers were read from the page image.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {PRESETS} from "../module/data/equipment.mjs";
import {construction} from "../module/rules/construction.mjs";
import {attackModifiers} from "../module/rules/combat.mjs";
import {equipmentGateFor} from "../module/rules/equipment-gating.mjs";
import {STATION_SOURCE,STATION_KIND,STATION_AIM_MODIFIER,STATION_SETUP_PHASES,fittedStations,workingStation,stationStatus,stationPhasesLeft,stationSetUpRecord,stationErrors,stationDamage,stationPanel} from "../module/rules/earth-station.mjs";
import {resetGameplay,driver,vehicle,token,command,saved,scene,gun,phases} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);

const allow=()=>{const get=game.settings.get;game.settings.get=(scope,key)=>key==="publication-compendium-2e-1990"?true:get(scope,key);};
const station=(extra={})=>({id:"dish",name:"Station",type:"component",system:{kind:STATION_KIND,location:"equipment",cost:700,weight:150,spaces:2,quantity:1,durability:{value:1,max:1},...extra}});
const at=(turn,phase,id="e1")=>({active:true,id,turn,phase});

test("the page's numbers: $700, 150 lb, 2 spaces, 1 DP, -2 to hit, two turns to set up",()=>{
  const preset=PRESETS.earthStation;
  assert.deepEqual(preset.flags["ballistic-asphalt"].source,{publication:"compendium-2e-1990",page:90});
  assert.deepEqual([preset.system.kind,preset.system.cost,preset.system.weight,preset.system.spaces,preset.system.durability],[STATION_KIND,700,150,2,{value:1,max:1}]);
  assert.deepEqual(STATION_SOURCE,{publication:"compendium-2e-1990",page:90});
  assert.deepEqual([STATION_AIM_MODIFIER,STATION_SETUP_PHASES],[-2,10]);
  assert.equal(attackModifiers({range:4,target:"station"}).location,-2);
  assert.deepEqual([...equipmentGateFor("earthStation").readyActions],["deployStation","passive"]);
  const bare=construction({body:"van",items:[]}),fitted=construction({body:"van",items:[station()]});
  assert.deepEqual([fitted.cost-bare.cost,fitted.weight-bare.weight,fitted.usedSpaces-bare.usedSpaces],[700,150,2]);
  assert.deepEqual(fitted.errors,bare.errors);
});

test("it cannot share the roof with a turret, a rocket platform, a car-top carrier or a pod on top",()=>{
  const part=(kind,extra={})=>({id:kind,type:"component",system:{kind,location:"equipment",...extra}});
  assert.deepEqual(stationErrors([station()]),[]);assert.deepEqual(stationErrors([part("turret")]),[],"no station, nothing to say");
  assert.deepEqual(stationErrors([station(),part("turret")]),["A vehicle with a turret or rocket platform cannot carry a satellite station."]);
  assert.deepEqual(stationErrors([station(),part("turret",{rocketPlatform:true})]),["A vehicle with a turret or rocket platform cannot carry a satellite station."]);
  assert.deepEqual(stationErrors([station(),part("turret",{location:"cargo"})]),[]);
  assert.deepEqual(stationErrors([station(),part("carTopCarrier")]),["A vehicle with a car-top carrier cannot carry a satellite station."]);
  assert.deepEqual(stationErrors([station(),part("weaponPod",{mount:"top"})]),["A vehicle with a weapon pod on top cannot carry a satellite station."]);
  assert.deepEqual(stationErrors([station(),part("weaponPod",{mount:"left"})]),[]);
  assert.deepEqual(stationErrors([station(),{...station(),id:"second"}]),["Install only one satellite station."]);
  assert.deepEqual(stationErrors([station({onSidecar:true})]),["A satellite station goes under a vehicle's roof, not on a sidecar."]);
  assert.deepEqual(stationErrors([station({location:"cargo"}),part("turret")]),[],"a spare packed as cargo is not on the roof");
  assert.ok(construction({body:"van",items:[station(),part("turret",{spaces:0,weight:0,cost:0,capacity:2,quantity:1,durability:{value:1,max:1}})]}).errors.includes("A vehicle with a turret or rocket platform cannot carry a satellite station."));
});

test("set-up takes ten phases in the encounter it was started in; anything else is stowed",()=>{
  const record=stationSetUpRecord(at(2,3));
  assert.deepEqual(record,{encounter:"e1",at:17});
  const dish=station({stationSetUp:record});
  assert.equal(stationStatus(station(),at(2,3)),"stowed");
  assert.deepEqual([stationStatus(dish,at(2,3)),stationPhasesLeft(dish,at(2,3))],["settingUp",10]);
  assert.deepEqual([stationStatus(dish,at(4,2)),stationPhasesLeft(dish,at(4,2))],["settingUp",1]);
  assert.deepEqual([stationStatus(dish,at(4,3)),stationPhasesLeft(dish,at(4,3))],["setUp",0]);
  assert.equal(stationStatus(dish,at(9,1)),"setUp");
  assert.equal(stationStatus(dish,at(9,1,"e2")),"stowed","another encounter");
  assert.equal(stationStatus(dish,{active:false,id:"e1",turn:9,phase:1}),"stowed","between encounters");
  assert.equal(stationStatus(station({stationSetUp:{}}),at(1,1)),"stowed");
  assert.deepEqual([fittedStations([station(),station({location:"cargo"})]).length,workingStation([station({durability:{value:0,max:1}})])],[1,null]);
  assert.deepEqual(stationDamage({durability:1,amount:4}),{value:0,absorbed:1,excess:3,destroyed:true});
  assert.deepEqual(stationDamage({durability:0,amount:4}),{value:0,absorbed:0,excess:4,destroyed:false});
  assert.equal(stationPanel([],at(1,1)),null);
  const panel=stationPanel([dish],at(4,2));
  assert.deepEqual([panel.status,panel.settingUp,panel.readyIn,panel.working],["settingUp",true,"1 phase",true]);
  assert.deepEqual([stationPanel([station({durability:{value:0,max:1}})],at(1,1)).working,stationPanel([station()],{active:false}).stowed],[false,true]);
});

// A gun car four inches in front of a parked van that carries the station; the van faces the firer.
async function standoff() {
  allow();
  const p=driver("Shooter"),q=driver("Operator"),a=vehicle("Gun car",p),b=vehicle("Relay van",q);game.actors.push(p,q,a,b);
  token(a,0,400,0);const target=token(b,0,0,180);canvas.scene=scene;
  await gun(a);const weapon=a.items.at(-1);
  await b.createEmbeddedDocuments("Item",[structuredClone({...PRESETS.earthStation,system:{...PRESETS.earthStation.system,location:"equipment",quantity:1}})]);
  return {p,q,a,b,target,weapon,dish:b.items.at(-1)};
}
const shot=(weapon,target,extra={})=>({itemId:weapon.id,targetUuid:target.uuid,targetType:"station",modifier:10,...extra});

test("a crew member sets it up during an encounter; it is ready two turns later and stowed at once",async()=>{
  const {q,b,dish}=await standoff();
  await assert.rejects(command("deployStation",b,{person:q.id,setUp:true}),/encounter/i);
  await command("start");
  await assert.rejects(command("deployStation",b,{person:q.id}),/Choose set up or stow/);
  await assert.rejects(command("deployStation",b,{person:q.id,setUp:false}),/already stowed/);
  assert.match(await command("deployStation",b,{person:q.id,setUp:true}),/Operator starts setting up .* ready in two turns/);
  assert.deepEqual(dish.system.stationSetUp,{encounter:saved.id,at:10});
  await assert.rejects(command("deployStation",b,{person:q.id,setUp:true}),/already being set up/);
  assert.equal(stationStatus(dish,saved),"settingUp");
  await phases(9);assert.equal(stationStatus(dish,saved),"settingUp");
  await phases(1);assert.equal(stationStatus(dish,saved),"setUp");
  await assert.rejects(command("deployStation",b,{person:q.id,setUp:true}),/already set up/);
  assert.match(await command("deployStation",b,{person:q.id,setUp:false}),/Operator stows/);
  assert.equal(stationStatus(dish,saved),"stowed");assert.ok(!dish.system.stationSetUp?.encounter);
});

test("stowed or still being set up it cannot be aimed at; set up it is hit at -2 and its one DP is all that is lost",async()=>{
  const {q,a,b,target,weapon,dish}=await standoff();
  await command("start");
  await assert.rejects(command("attack",a,shot(weapon,target)),/not set up/);
  await command("deployStation",b,{person:q.id,setUp:true});
  await phases(5);
  await assert.rejects(command("attack",a,shot(weapon,target)),/not set up/);
  assert.equal(weapon.system.ammunition.value,20);
  await phases(5);
  const top=b.system.armor.top.value,front=b.system.armor.front.value;
  const report=await command("attack",a,shot(weapon,target));
  assert.match(report,/"location":-2/);
  assert.equal(saved.pending[0].station,dish.id);
  const resolved=await command("next");
  assert.match(resolved,/took 1 of \d+ damage and is destroyed; \d+ excess not applied/);
  assert.equal(dish.system.durability.value,0);
  assert.deepEqual([b.system.armor.top.value,b.system.armor.front.value],[top,front]);
  // Repaired in the same encounter, it is stowed and has to be set up again.
  dish.system.durability.value=1;assert.equal(stationStatus(dish,saved),"stowed");dish.system.durability.value=0;
  // Destroyed, it is no longer a target, and cannot be set up or stowed.
  await phases(5);
  await assert.rejects(command("attack",a,shot(weapon,target)),/no working satellite station/);
  await assert.rejects(command("deployStation",b,{person:q.id,setUp:false}),/no working satellite station/);
});

test("a hand weapon cannot aim at a station that is missing or stowed, and strikes one that is set up",async()=>{
  allow();
  const p=driver("Walker"),q=driver("Operator"),b=vehicle("Relay van",q);p.system.pedestrian={pace:"stationary"};game.actors.push(p,q,b);
  token(p,0,400,0);const target=token(b,0,0,180);canvas.scene=scene;
  await command("setupPersonal",p,{preset:"antiVehicleRifle"});const weapon=p.items.at(-1);
  await command("start");
  await assert.rejects(command("personalAttack",p,{itemId:weapon.id,targetUuid:target.uuid,targetType:"station",modifier:10}),/no working satellite station/);
  await b.createEmbeddedDocuments("Item",[structuredClone({...PRESETS.earthStation,system:{...PRESETS.earthStation.system,location:"equipment",quantity:1}})]);const dish=b.items.at(-1);
  await assert.rejects(command("personalAttack",p,{itemId:weapon.id,targetUuid:target.uuid,targetType:"station",modifier:10}),/not set up/);
  await command("deployStation",b,{person:q.id,setUp:true});await phases(10);
  const report=await command("personalAttack",p,{itemId:weapon.id,targetUuid:target.uuid,targetType:"station",modifier:10});
  assert.match(report,/"location":-2/);assert.equal(saved.pending[0].station,dish.id);
  assert.match(await command("next"),/is destroyed/);assert.equal(dish.system.durability.value,0);
});
