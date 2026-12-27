// SPDX-License-Identifier: GPL-3.0-only
// The time the pure sheet view-models take (issue #820; docs/planning/ui-ux-plan.md section 8.1): one pass builds
// every view-model for twelve vehicles, one of each family and a second car, and checks each vehicle against a
// hundred road hazards. Twenty passes warm the engine up, two hundred are timed, and the 95th percentile must stay
// under fifty milliseconds. Nothing here touches a page: it measures the compute a render waits on.
import {test} from "node:test";
import assert from "node:assert/strict";
import {performance} from "node:perf_hooks";
import {controlRequirement} from "../module/rules/handling.mjs";
import {longCounterOffset} from "../module/rules/armor-locations.mjs";
import {SCHEMATIC_FAMILIES,facingInspector,legalArmorPlaces,vehicleSchematic} from "../module/sheets/view-models/vehicle-schematic-vm.mjs";
import {damageFacingPlaces,handlingGauge,moveAllowance,phaseStepper,speedometer,turretDropInstalled,vehicleAimingFields,vehicleAlertChips} from "../module/sheets/view-models/vehicle-telemetry-vm.mjs";
import {driverAimingFields,driverState,driverTelemetry,impairmentChips,stepCompass} from "../module/sheets/view-models/driver-telemetry-vm.mjs";
import {itemSheetModel,observerDefinitionList} from "../module/sheets/view-models/item-sheet-vm.mjs";
import {recordPermissions} from "../module/sheets/view-models/record-permissions.mjs";

const WARM_UPS=20,SAMPLES=200,BUDGET_MS=50;
const DESIGNS=[{body:"midsize",wheels:4},{body:"cycleHeavy",wheels:2,sidecar:"heavy"},{body:"trikeHeavy",wheels:3},{body:"dragster",wheels:4,enginePosition:"front"},
  {body:"bus40",wheels:10},{body:"cabOverEngine",wheels:10,bed:"open",bedBox:true},{body:"trailer30Van",wheels:8},{body:"semiDualFlatbed",wheels:8,bedBox:true},
  {body:"yacht",wheels:0,boatTop:"full",propellers:2},{body:"hoverCargo",wheels:0,thrustFans:4},{body:"heliStandard",wheels:0,weaponWingSize:2},{body:"van",wheels:6}];
const SIX=["front","rear","left","right","top","underbody"];
const PATHS=["name","system.notes","system.speed","system.handling","system.handlingClass","system.power.max","system.armor.front.value","system.armor.front.max",
  "system.design.body","system.design.bedBox","system.service.fundsBase","system.initialized"];
const TARGETS=["body","tire","ground","building","searchlight","convertible"];

function fixtureItems(index) {
  const item=(n,type,name,system)=>({id:`v${index}i${n}`,name,type,system:{location:"equipment",mount:"front",durability:{value:3,max:3},quantity:1,...system}});
  const items=[item(0,"component","Turret",{kind:index%2?"turret":"fakeTurret",mount:"turret"}),item(1,"component","Plate",{kind:index%2?"ramplate":"decoyRamplate"}),
    item(2,"component","Guard",{kind:"wheelguard",guardCorner:"front-left",guardArmor:{value:3,max:3},guardMetal:{value:0,max:0}}),
    item(3,"component","Link",{kind:"weaponLink",linkMembers:[`v${index}i4`,`v${index}i5`]})];
  // Twenty weapons round the body, some covered, patched, packed or in the turret.
  for(let n=4;n<24;n++)items.push(item(n,"weapon",`Weapon ${n}`,{kind:n%5===0?"mine":n%3===0?"projectile":"laser",mount:n%7===0?"turret":SIX[n%4],
    location:n%11===0?"cargo":"equipment",weaponCover:n%6===0,coverClosed:n%6===0,portPatch:n%9===0?"whole":"",lastFired:n%8===0?"enc1:1:1":""}));
  return items;
}
function fixture() {
  const users={gm:{id:"gm",isGM:true},owner:{id:"owner",isGM:false}};
  const vehicles=DESIGNS.map((design,index)=>{
    const places=legalArmorPlaces(design);
    const system={initialized:index%2===0,speed:10*index,handling:index%7-3,handlingClass:3,power:{value:50,max:100},destroyed:false,burning:index===3,design,
      armor:Object.fromEntries(places.map((place,n)=>[place,{value:n,max:20,metal:n%2,metalMax:2}])),
      sidecarArmor:Object.fromEntries(SIX.map(place=>[place,{value:3,max:5,metal:0,metalMax:0}])),bedBoxArmor:Object.fromEntries(SIX.map(place=>[place,{value:3,max:5,metal:0,metalMax:0}])),
      tires:Array.from({length:design.wheels},(_,n)=>({corner:n%2?"rear-left":"front-right",label:"",value:4,max:6,missing:false,wheelLost:false,burning:n===1})),
      turnState:{paintedUntil:index},service:{fundsBase:0,ledger:{}},notes:""};
    return {documentName:"Actor",type:"vehicle",system,_source:{system},items:fixtureItems(index),pose:{x:index*40,y:index*25,rotation:index*30},
      testUserPermission:(user,level)=>user?.isGM===true||user?.id==="owner"&&level==="OWNER"};
  });
  const hazards=Array.from({length:100},(_,n)=>({x:(n*37)%500,y:(n*91)%400,difficulty:n%6+1}));
  const person={onFoot:false,health:{value:2,max:3},bodyArmor:{value:1,max:3},personalEffects:{stunned:1},needleDrug:{},carriedObstacle:{}};
  return {users,vehicles,hazards,person,encounter:{active:true,id:"enc1",turn:3,phase:2}};
}

// One whole pass: what the sheets would compute to draw every vehicle for an owner and for a stranger.
function pass({users,vehicles,hazards,person,encounter}) {
  let work=0;
  for(const [index,vehicle] of vehicles.entries()) {
    const {system,items}=vehicle;
    for(const inspector of [true,false]) {
      const model=vehicleSchematic({system,items,inspector,encounter});
      for(const facing of model.facings)work+=facingInspector(model,facing.key).ports.length;
      work+=model.facings.length+model.turrets.length;
    }
    work+=handlingGauge({speed:system.speed,handling:system.handling,handlingClass:system.handlingClass,dueltrack:index%2===0}).pips.length;
    work+=phaseStepper({speed:system.speed,phase:encounter.phase,active:true}).steps.length+speedometer(system).tags.length+moveAllowance({allowed:1,spent:0.5}).ticks.length;
    work+=vehicleAlertChips({system,encounter,reconcile:index}).length+damageFacingPlaces({system,items}).places.length;
    const turretDrop=turretDropInstalled(items);
    for(const targetType of TARGETS)work+=Object.keys(vehicleAimingFields({targetType,turretDrop,vehicleLaunchers:index%3===0,buildingScenario:index%4===0})).length;
    for(const user of Object.values(users)) {
      const permissions=recordPermissions(vehicle,user,{encounterActive:index%5===0});
      for(const path of PATHS)work+=permissions.field(path)?1:0;
    }
    for(const item of items.slice(0,6))work+=itemSheetModel({type:item.type,system:item.system,parentHasSidecar:Boolean(system.design.sidecar)}).flags.length+(observerDefinitionList({type:item.type,system:item.system})?.length??0);
    // Legality against every hazard on the road: where it lies from the counter, and the control roll it would ask.
    for(const hazard of hazards) {
      const offset=longCounterOffset(vehicle.pose,hazard);
      work+=controlRequirement({speed:system.speed,handling:system.handling,difficulty:hazard.difficulty}).target+(offset.forward>0?1:0);
    }
  }
  work+=driverState({system:person,vehicle:{name:"Amber",uuid:"Actor.a"}}).label.length+driverTelemetry({system:person}).length+impairmentChips({system:person,encounter}).length+stepCompass().length;
  for(const personalTarget of TARGETS)work+=Object.keys(driverAimingFields({personalTarget,hasGrenades:true,buildingScenario:true})).length;
  return work;
}

test("one pass over twelve vehicles and a hundred hazards stays under 50 ms at the 95th percentile", () => {
  const data=fixture();
  assert.equal(data.vehicles.length,12);
  assert.equal(data.hazards.length,100);
  // Every family is in the fixture.
  assert.deepEqual([...new Set(data.vehicles.map(vehicle=>vehicleSchematic({system:vehicle.system,items:vehicle.items}).family))].sort(),[...SCHEMATIC_FAMILIES].sort());
  const expected=pass(data);
  assert.ok(expected>1000,"the pass does real work");
  for(let run=1;run<WARM_UPS;run++)assert.equal(pass(data),expected);
  const samples=[];
  for(let run=0;run<SAMPLES;run++) {
    const start=performance.now();
    const work=pass(data);
    samples.push(performance.now()-start);
    // The view-models are pure: the same input gives the same output every time.
    assert.equal(work,expected);
  }
  samples.sort((a,b)=>a-b);
  const p95=samples[Math.ceil(SAMPLES*0.95)-1],median=samples[Math.floor(SAMPLES/2)];
  assert.equal(samples.length,SAMPLES);
  assert.ok(p95<BUDGET_MS,`95th percentile ${p95.toFixed(2)} ms (median ${median.toFixed(2)} ms) is over the ${BUDGET_MS} ms budget`);
});

test("the view-models leave their input as they found it", () => {
  const data=fixture(),before=JSON.stringify({vehicles:data.vehicles,person:data.person});
  pass(data);
  assert.equal(JSON.stringify({vehicles:data.vehicles,person:data.person}),before);
});
