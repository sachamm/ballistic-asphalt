// SPDX-License-Identifier: GPL-3.0-only
// The pure sheet view-models of issue #820: vehicle and driver telemetry, the aiming bars' fields, the item
// sheets' options, and which saved fields a viewer may edit.
import {test} from "node:test";
import assert from "node:assert/strict";
import {controlTarget} from "../module/rules/handling.mjs";
import {movementSchedule} from "../module/rules/movement.mjs";
import {CALCULATED_VEHICLE_FIELDS,itemUpdateRefusal,vehicleUpdateRefusal} from "../module/rules/record-locks.mjs";
import {PORT_CLASSES} from "../module/rules/weapon-declaration.mjs";
import {fallbackText,sentenceCase} from "../module/sheets/view-models/i18n.mjs";
import {VEHICLE_AIM_ALWAYS,VEHICLE_AIM_CONDITIONAL,damageFacingPlaces,handlingGauge,moveAllowance,phaseStepper,powerGauge,speedometer,turretDropInstalled,
  vehicleAimingFields,vehicleAlertChips,zeroRiskHandling} from "../module/sheets/view-models/vehicle-telemetry-vm.mjs";
import {DRIVER_AIM_ALWAYS,EXPLOSIVE_FIELDS,GRENADE_FIELDS,compassLegend,driverAimingFields,driverState,driverTelemetry,impairmentChips,stepCompass} from "../module/sheets/view-models/driver-telemetry-vm.mjs";
import {LOCATION_VALUES,MOUNT_VALUES,PLACEMENT_FLAGS,REPAIR_CLASS_VALUES,isSchemaMount,itemFlags,itemSheetModel,locationOptions,mountOptions,observerDefinitionList,
  portClassOptions,repairClassOptions} from "../module/sheets/view-models/item-sheet-vm.mjs";
import {equipmentAddPermitted,equipmentRemovePermitted,itemPresencePermitted,recordFieldPermitted,recordPermissions} from "../module/sheets/view-models/record-permissions.mjs";

const shown=fields=>Object.keys(fields).filter(name=>fields[name]).sort();

test("the text lookup uses the table it is given and falls back to English", () => {
  const plain=fallbackText();
  assert.equal(plain("BA.Missing","Speed {speed} mph",{speed:60}),"Speed 60 mph");
  assert.equal(plain("BA.Missing","{unknown} stays"),"{unknown} stays");
  const table=fallbackText({localize:key=>key==="BA.Known"?"Tempo {speed}":key});
  assert.equal(table("BA.Known","Speed {speed}",{speed:5}),"Tempo 5");
  assert.equal(table("BA.Other","Speed {speed}",{speed:5}),"Speed 5");
  assert.equal(fallbackText(()=>"")("BA.Empty","Fallback"),"Fallback");
  assert.equal(sentenceCase("back left"),"Back left");
});

test("the zero-risk marker is read from the control table for the speed", () => {
  for(const dueltrack of [false,true])for(let speed=-300;speed<=300;speed+=2.5) {
    const top=dueltrack?9:7,marker=zeroRiskHandling(speed,{dueltrack});
    assert.ok(marker!==null&&marker>=-6&&marker<=top,`a safe column at ${speed}`);
    assert.equal(controlTarget(speed,marker),0);
    if(marker>-6)assert.notEqual(controlTarget(speed,marker-1),0,`${marker} is the lowest safe status at ${speed}`);
  }
  assert.equal(zeroRiskHandling(0),-6);
  assert.equal(zeroRiskHandling(60),-1);
  assert.equal(zeroRiskHandling(-60),-1);
  assert.equal(zeroRiskHandling(300),7);
  assert.equal(zeroRiskHandling(Number.NaN),null);
  assert.equal(zeroRiskHandling(305),null);
});

test("the handling gauge spans -6 to +7, or +9 with the Dueltrack columns", () => {
  const gauge=handlingGauge({speed:60,handling:2,handlingClass:3});
  assert.deepEqual([gauge.min,gauge.max,gauge.pips.length],[-6,7,14]);
  assert.equal(gauge.label,"HS +2 / HC 3");
  assert.equal(gauge.zeroRisk,-1);
  assert.equal(gauge.atRisk,false);
  assert.deepEqual(gauge.pips.filter(pip=>pip.current).map(pip=>pip.value),[2]);
  assert.deepEqual(gauge.pips.filter(pip=>pip.recoveryCap).map(pip=>pip.value),[3]);
  assert.deepEqual(gauge.pips.filter(pip=>pip.zeroRisk).map(pip=>pip.value),[-1]);
  for(const pip of gauge.pips)assert.equal(pip.safe,controlTarget(60,pip.value)===0);
  assert.equal(gauge.pips[0].label,"−6");
  const wide=handlingGauge({speed:300,handling:-4,handlingClass:8,dueltrack:true});
  assert.deepEqual([wide.max,wide.pips.length,wide.handlingClass],[9,16,8]);
  assert.equal(wide.atRisk,true);
  assert.equal(wide.pips.find(pip=>pip.value===-4).impossible,true);
  // A status off the table is drawn at its end, and the marker moves with the speed.
  assert.equal(handlingGauge({speed:10,handling:12,handlingClass:3}).status,7);
  assert.notEqual(handlingGauge({speed:200,handling:0}).zeroRisk,handlingGauge({speed:20,handling:0}).zeroRisk);
  assert.equal(handlingGauge({speed:Number.NaN}).zeroRisk,null);
});

test("the speedometer, the phase stepper and the allowance bar", () => {
  assert.equal(speedometer({speed:60,acceleration:10,topSpeed:120}).label,"60 mph");
  const reverse=speedometer({speed:-10,acceleration:5,topSpeed:100,cap:80});
  assert.equal(reverse.label,"REV 10 mph");
  assert.deepEqual(reverse.tags.map(tag=>tag.label),["Accel 5","Max 100","Cap 80"]);
  const stepper=phaseStepper({speed:55,phase:3,active:true});
  assert.deepEqual(stepper.steps.map(step=>step.inches),movementSchedule(55));
  assert.deepEqual(stepper.steps.map(step=>step.label),["1 — Phase 1","2 — Phase 2","3 — Phase 3","4 — Phase 4","5 — Phase 5"]);
  for(const step of stepper.steps)assert.ok(step.text.startsWith(step.label));
  assert.deepEqual(stepper.steps.filter(step=>step.current).map(step=>step.phase),[3]);
  assert.deepEqual(stepper.steps.filter(step=>step.past).map(step=>step.phase),[1,2]);
  assert.equal(stepper.total,5.5);
  assert.equal(phaseStepper({speed:55,phase:3,active:false}).current,null);
  // Reverse moves the same inches in the same phases.
  assert.deepEqual(phaseStepper({speed:-12.5}).steps.map(step=>step.inches),movementSchedule(12.5));
  // A speed off the 2.5 mph steps has no schedule to show.
  assert.equal(phaseStepper({speed:11}).valid,false);
  const bar=moveAllowance({allowed:1,spent:0.5,maneuverUsed:true});
  assert.equal(bar.label,"0.5″ / 1″");
  assert.deepEqual(bar.ticks.map(tick=>tick.spent),[true,true,false,false]);
  assert.equal(bar.maneuverLabel,"Maneuver USED");
  assert.equal(moveAllowance({allowed:0.5}).maneuver,"open");
  assert.deepEqual({ratio:powerGauge({value:50,max:200}).ratio,empty:powerGauge({value:0,max:200}).empty,ignition:powerGauge({value:1,max:2,running:false}).ignition},{ratio:0.25,empty:true,ignition:"Ignition off"});
});

test("alert chips come from the saved state", () => {
  assert.deepEqual(vehicleAlertChips({system:{}}),[]);
  const system={destroyed:true,burning:true,tires:[{burning:false},{burning:true}],turnState:{crash:{due:1},airborne:{},paintedUntil:4}};
  assert.deepEqual(vehicleAlertChips({system,encounter:{active:true,turn:3},plantDrowned:true,reconcile:2}).map(chip=>chip.label),
    ["DESTROYED","ON FIRE","TIRES BURNING","PENDING CRASH","AIRBORNE","PAINTED","DROWNED","RECONCILE"]);
  assert.deepEqual(vehicleAlertChips({system:{},reconcile:1})[0],{key:"reconcile",label:"RECONCILE",jump:"gm",count:1});
  // Paint is over once its last turn has passed, and between encounters.
  assert.ok(!vehicleAlertChips({system,encounter:{active:true,turn:5}}).some(chip=>chip.key==="painted"));
  assert.ok(!vehicleAlertChips({system,encounter:{active:false,turn:3}}).some(chip=>chip.key==="painted"));
  assert.ok(vehicleAlertChips({system:{turnState:{heli:{airborne:true}}}}).some(chip=>chip.key==="airborne"));
  assert.ok(!vehicleAlertChips({system,pendingCrash:false}).some(chip=>chip.key==="pendingCrash"));
});

test("the vehicle's aiming bar shows a field only when it applies", () => {
  assert.deepEqual(shown(vehicleAimingFields()),[...VEHICLE_AIM_ALWAYS].sort());
  assert.deepEqual(Object.keys(vehicleAimingFields()).sort(),[...VEHICLE_AIM_ALWAYS,...VEHICLE_AIM_CONDITIONAL].sort());
  const extra=options=>shown(vehicleAimingFields(options)).filter(name=>!VEHICLE_AIM_ALWAYS.includes(name));
  assert.deepEqual(extra({targetType:"ground"}),["burstReference","groundX","groundY"]);
  assert.deepEqual(extra({targetType:"building"}),["groundX","groundY"]);
  assert.deepEqual(extra({targetType:"lamppost"}),["groundX","groundY"]);
  assert.deepEqual(extra({targetType:"tire"}),["tire"]);
  assert.deepEqual(extra({targetType:"searchlight"}),["searchlightNumber"]);
  assert.deepEqual(extra({targetType:"convertible"}),["targetCrewPosition"]);
  assert.deepEqual(extra({vehicleLaunchers:true}),["grenadeDelay","groundX","groundY"]);
  assert.deepEqual(extra({turretDrop:true}),["dropMount"]);
  assert.deepEqual(extra({buildingScenario:true}),["carryMiss"]);
  // A validation error names a hidden field: it is shown.
  assert.deepEqual(extra({reveal:["tire","notAField"]}),["tire"]);
});

test("a dropped weapon in a turret, alone or linked, asks for a drop direction", () => {
  const item=(id,type,system)=>({id,type,system:{location:"equipment",mount:"front",...system}});
  assert.equal(turretDropInstalled([item("a","weapon",{kind:"mine",mount:"rear"})]),false);
  assert.equal(turretDropInstalled([item("a","weapon",{kind:"mine",mount:"turret"})]),true);
  assert.equal(turretDropInstalled([item("a","weapon",{kind:"oil",mount:"turretBack"})]),true);
  assert.equal(turretDropInstalled([item("a","weapon",{kind:"smoke",mount:"turret",onSidecar:true})]),true);
  assert.equal(turretDropInstalled([item("a","weapon",{kind:"laser",mount:"turret"})]),false);
  assert.equal(turretDropInstalled([item("a","weapon",{kind:"mine",mount:"turret",location:"cargo"})]),false);
  assert.equal(turretDropInstalled({contents:[item("a","weapon",{kind:"spikes",mount:"turret"}),item("b","component",{kind:"weaponLink",linkMembers:["a"]})]}),true);
  assert.equal(turretDropInstalled([item("a","weapon",{kind:"spikes",mount:"rear"}),item("b","component",{kind:"weaponLink",linkMembers:["a"]})]),false);
  assert.equal(turretDropInstalled(null),false);
});

test("the direct-damage selector offers the body's legal places and a carrier's sides", () => {
  const values=(design,items=[])=>damageFacingPlaces({system:{design},items});
  assert.deepEqual(values({body:"midsize"}).places.map(place=>place.value),["front","rear","left","right","top","underbody"]);
  assert.deepEqual(values({body:"cycleLight"}).places.map(place=>place.value),["front","rear"]);
  assert.deepEqual(values({body:"trailer10Flatbed"}).places.map(place=>place.value),["underbody"]);
  assert.deepEqual(values({body:"semiDualFlatbed"}).places.map(place=>place.value),["underbody","underbodyBack","top","topBack"]);
  assert.deepEqual(values({body:"watercraftHeavy"}).places.map(place=>place.value),["front","rear","underbody"]);
  assert.equal(values({body:"yacht",boatTop:"full"}).places.length,12);
  assert.equal(values({body:"cabOverEngine",bed:"box"}).places.find(place=>place.value==="bedFront").label,"Bed front");
  assert.equal(values({body:"bus30"}).places.find(place=>place.value==="leftBack").label,"Back left");
  assert.deepEqual(values({body:"midsize"}).carrierSides,[]);
  const carried=values({body:"midsize"},[{id:"box1",type:"component",system:{kind:"carTopCarrier",location:"equipment"}}]);
  assert.equal(carried.carrierId,"box1");
  assert.deepEqual(carried.carrierSides.map(side=>side.value),["front","rear","left","right","top"]);
  assert.equal(carried.carrierSides[0].label,"Car-top carrier: front");
  assert.deepEqual(damageFacingPlaces().places.map(place=>place.value),["front","rear","left","right","top","underbody"]);
});

test("a person is on foot or aboard a named vehicle", () => {
  const foot=driverState({system:{onFoot:true}});
  assert.deepEqual({label:foot.label,showCompass:foot.showCompass,openVehicle:foot.openVehicle},{label:"ON FOOT",showCompass:true,openVehicle:null});
  const aboard=driverState({system:{onFoot:false},vehicle:{name:"Amber",uuid:"Actor.abc"}});
  assert.equal(aboard.label,"ABOARD: Amber");
  assert.equal(aboard.showCompass,false);
  assert.deepEqual(aboard.openVehicle,{uuid:"Actor.abc",label:"Open Amber sheet"});
  const lost=driverState({system:{onFoot:false}});
  assert.equal(lost.label,"ABOARD: a vehicle");
  assert.equal(lost.openVehicle,null);
  // The schema's default is on foot.
  assert.equal(driverState({system:{}}).onFoot,true);
});

test("the telemetry strip and the impairment chips", () => {
  const strip=driverTelemetry({system:{health:{value:2,max:3},bodyArmor:{value:1,max:3},encumbranceMode:"weight"},movement:{speed:12.5,spent:0.25,allowance:0.5},load:{value:40,max:120},vision:"Goggles"});
  assert.deepEqual(strip.map(cell=>cell.text),["Health 2/3","Body armor 1/3","Speed / allowance 12.5 mph · 0.25/0.5","Weight 40/120","Vision Goggles"]);
  assert.deepEqual(driverTelemetry({system:{health:{value:3,max:3}}}).map(cell=>cell.value),["3/3","none","—","—","—"]);
  const system={health:{value:3,max:3},personalEffects:{unconscious:2,stunned:1,blind:3,gasMild:4},needleDrug:{active:true,encounter:"enc1"},carriedObstacle:{id:"rock"}};
  assert.deepEqual(impairmentChips({system,encounter:{id:"enc1"}}).map(chip=>chip.label),["UNCONSCIOUS","STUNNED","BLIND","GAS","NEEDLE DRUG","CARRYING OBSTACLE"]);
  assert.ok(!impairmentChips({system,encounter:{id:"enc2"}}).some(chip=>chip.key==="needleDrug"));
  assert.deepEqual(impairmentChips({system:{health:{value:1,max:3}}}).map(chip=>chip.key),["unconscious"]);
  assert.deepEqual(impairmentChips({system:{health:{value:3,max:3},personalEffects:{gasSevere:1}}}).map(chip=>chip.key),["gas"]);
  assert.deepEqual(impairmentChips({system:{health:{value:3,max:3}}}),[]);
  assert.deepEqual(impairmentChips({system:{}}),[]);
});

test("the step compass is three by three and every name starts with its visible label", () => {
  const compass=stepCompass();
  assert.deepEqual(compass.map(cell=>cell.label),["NW","N","NE","W","Done","E","SW","S","SE"]);
  assert.deepEqual(compass.map(cell=>cell.ariaLabel),["NW — Step northwest","N — Step north","NE — Step northeast","W — Step west","Done — Finish moving",
    "E — Step east","SW — Step southwest","S — Step south","SE — Step southeast"]);
  for(const [index,cell] of compass.entries()) {
    assert.ok(cell.ariaLabel.startsWith(cell.label),cell.key);
    assert.deepEqual([cell.row,cell.column],[Math.floor(index/3),index%3]);
  }
  const steps=compass.filter(cell=>cell.action==="movePedestrian");
  assert.equal(steps.length,8);
  assert.equal(new Set(steps.map(cell=>`${cell.dx},${cell.dy}`)).size,8);
  assert.deepEqual(steps.find(cell=>cell.key==="nw"),{key:"nw",row:0,column:0,label:"NW",ariaLabel:"NW — Step northwest",action:"movePedestrian",dx:-1,dy:-1,disabled:false});
  assert.deepEqual([steps.find(cell=>cell.key==="se").dx,steps.find(cell=>cell.key==="se").dy],[1,1]);
  assert.equal(compass[4].action,"finishPedestrianMove");
  assert.ok(stepCompass({disabled:true}).every(cell=>cell.disabled));
  // A translated label stays at the start of the name.
  const translated=stepCompass({i18n:key=>key==="BA.Compass.NW"?"NO":key})[0];
  assert.ok(translated.ariaLabel.startsWith("NO — "));
  assert.ok(compassLegend().length>0);
});

test("the person's aiming bar shows a field only when it applies", () => {
  const extra=options=>shown(driverAimingFields(options)).filter(name=>!DRIVER_AIM_ALWAYS.includes(name));
  assert.deepEqual(extra(),[]);
  assert.deepEqual(extra({onFoot:false}),["personalFiringSide"]);
  const grenade=[...GRENADE_FIELDS,"grenadeX","grenadeY"].sort();
  assert.deepEqual(extra({hasGrenades:true}),grenade);
  // A live grenade in reach, or one inside the vehicle, keeps the X and Y in view for someone carrying none.
  assert.deepEqual(extra({liveGrenades:1}),grenade);
  assert.deepEqual(extra({insideGrenades:2}),grenade);
  assert.deepEqual(extra({personalTarget:"building"}),["grenadeX","grenadeY"]);
  assert.deepEqual(extra({personalTarget:"lamppost"}),["grenadeX","grenadeY"]);
  assert.deepEqual(extra({personalTarget:"tire"}),["personalTire"]);
  assert.deepEqual(extra({personalTarget:"searchlight"}),["personalSearchlight"]);
  assert.deepEqual(extra({personalTarget:"convertible"}),["targetCrewPosition"]);
  assert.deepEqual(extra({doubleBarrel:true}),["personalBarrels"]);
  assert.deepEqual(extra({buildingScenario:true}),["personalCarryMiss"]);
  assert.deepEqual(extra({hasExplosives:true}),[...EXPLOSIVE_FIELDS].sort());
  assert.deepEqual(extra({powerPacks:1}),["personalPowerPack"]);
  assert.deepEqual(extra({reloadHelper:true}),["personalReloadHelper"]);
  assert.deepEqual(extra({portableExtinguisher:true}),["portableFireType"]);
  assert.deepEqual(extra({reveal:["personalCarryMiss"]}),["personalCarryMiss"]);
});

test("the mount select offers exactly the schema's mounts and keeps a saved value it does not know", () => {
  assert.deepEqual([...MOUNT_VALUES],["front","rear","left","right","leftBack","rightBack","cabBack","top","underbody","turret","turretBack","frontLeft","frontRight","rearLeft","rearRight"]);
  const options=mountOptions("cabBack");
  assert.deepEqual(options.map(option=>option.value),[...MOUNT_VALUES]);
  assert.deepEqual(options.filter(option=>option.selected).map(option=>option.value),["cabBack"]);
  assert.ok(options.every(option=>option.label&&!option.legacy));
  assert.equal(mountOptions(undefined).find(option=>option.selected).value,"front");
  const legacy=mountOptions("roof rack");
  assert.equal(legacy.length,MOUNT_VALUES.length+1);
  assert.deepEqual(legacy.at(-1),{value:"roof rack",label:"Saved value: roof rack",selected:true,legacy:true});
  assert.equal(legacy.filter(option=>option.selected).length,1);
  assert.equal(mountOptions("").at(-1).label,"Saved value: (blank)");
  assert.ok(isSchemaMount("turretBack")&&!isSchemaMount("sponson")&&!isSchemaMount("sidecar"));
  // No mount stands for a flag.
  for(const flag of PLACEMENT_FLAGS)assert.ok(!MOUNT_VALUES.some(value=>value.toLowerCase().includes(flag.toLowerCase())));
});

test("location, repair category and port class are typed selects", () => {
  assert.deepEqual(locationOptions("cargo").map(option=>option.value),[...LOCATION_VALUES]);
  assert.equal(locationOptions(undefined).find(option=>option.selected).value,"equipment");
  assert.equal(locationOptions("trunk").at(-1).legacy,true);
  assert.deepEqual(repairClassOptions("laser").map(option=>option.value),[...REPAIR_CLASS_VALUES]);
  assert.equal(repairClassOptions(undefined).find(option=>option.selected).value,"standard");
  assert.deepEqual(portClassOptions("laser").map(option=>option.value),["",...PORT_CLASSES]);
  assert.equal(portClassOptions("laser").find(option=>option.selected).label,"Laser");
  assert.equal(portClassOptions(undefined)[0].selected,true);
});

test("the sidecar and side-turret flags are checkboxes of their own, never a mount", () => {
  const weapon=itemSheetModel({type:"weapon",system:{mount:"left",onSidecar:true,sponson:true},parentHasSidecar:true});
  const placement=weapon.flags.filter(flag=>flag.placement);
  assert.deepEqual(placement.map(flag=>[flag.path,flag.checked]),[["system.onSidecar",true],["system.sponson",true]]);
  assert.equal(weapon.mount.path,"system.mount");
  assert.equal(weapon.mount.options.find(option=>option.selected).value,"left");
  assert.equal(weapon.portClass,null);
  // A component has the sidecar flag and no side-turret flag.
  const component=itemSheetModel({type:"component",system:{kind:"turret"},parentHasSidecar:true});
  assert.deepEqual(component.flags.map(flag=>flag.name),["onSidecar"]);
  assert.deepEqual(itemSheetModel({type:"component",system:{kind:"turret"}}).flags,[]);
  assert.deepEqual(itemFlags({type:"component",system:{onSidecar:true}}).map(flag=>flag.name),["onSidecar"]);
  // A weapon with no sidecar to mount on still has its side-turret flag.
  assert.deepEqual(itemFlags({type:"weapon",system:{}}).filter(flag=>flag.placement).map(flag=>flag.name),["sponson"]);
  // A personal weapon is not mounted on a vehicle at all.
  assert.deepEqual(itemFlags({type:"weapon",system:{personal:true},parentHasSidecar:true}).filter(flag=>flag.placement),[]);
  assert.ok(itemSheetModel({type:"component",system:{kind:"fakeWeapon",portClass:"rocket"}}).portClass.options.some(option=>option.selected&&option.value==="rocket"));
  assert.equal(new Set([weapon.mount.path,weapon.location.path,weapon.repairClass.path,...weapon.flags.map(flag=>flag.path)]).size,3+weapon.flags.length);
});

test("an observer reads a list of terms and values, and nothing of a concealed record", () => {
  const system={weight:150,cost:1000,spaces:2,quantity:1,mount:"turretBack",location:"equipment",repairClass:"laser",durability:{value:1,max:2},damage:"3d6",toHit:6,
    ammunition:{value:4,max:10},sponson:true,automatic:false};
  const rows=observerDefinitionList({type:"weapon",system});
  assert.deepEqual(rows.map(row=>[row.term,row.value]),[["Weight (lb)","150"],["Cost ($)","1000"],["Spaces","2"],["Quantity","1"],["Mount","Back turret"],["Location","Installed equipment"],
    ["Repair category","Laser"],["Damage points","1/2"],["Damage","3d6"],["To hit","6"],["Shots","4/10"],["Side or rear turret mount","Yes"]]);
  assert.equal(observerDefinitionList({type:"weapon",system,concealed:true}),null);
  const component=observerDefinitionList({type:"component",system:{weight:0,mount:"hood scoop"}});
  assert.ok(!component.some(row=>row.key==="damage"));
  assert.equal(component.find(row=>row.key==="mount").value,"Saved value: hood scoop");
});

const gm={id:"gm",isGM:true},owner={id:"owner",isGM:false},observer={id:"observer",isGM:false};
const actor=(type,system)=>({documentName:"Actor",type,system,_source:{system},testUserPermission:(user,level)=>user?.isGM===true||user?.id==="owner"&&level==="OWNER"});
const car=(initialized,extra={})=>actor("vehicle",{initialized,speed:0,handling:0,handlingClass:3,power:{value:5,max:10},design:{body:"midsize",wheels:4,budget:0},
  armor:{front:{value:5,max:5,metal:0,metalMax:0}},service:{fundsBase:100,ledger:{}},notes:"",...extra});

test("calculated fields are read-only for everyone", () => {
  for(const built of [false,true])for(const user of [gm,owner])for(const field of CALCULATED_VEHICLE_FIELDS)
    assert.equal(recordFieldPermitted(car(built),`system.${field}`,user),false,`${field} for ${user.id}`);
  assert.equal(recordFieldPermitted(car(false),"system.power",gm),false);
  assert.equal(recordFieldPermitted(car(false),"system.power.value",gm),true);
});

test("before the first build an owner edits the design; afterwards only the GM corrects it", () => {
  const draft=car(false),built=car(true);
  for(const path of ["system.design.body","system.design.wheels","system.armor.front.max","system.armor.front.value","system.speed","system.design.bedBox","system.notes","name"])
    assert.equal(recordFieldPermitted(draft,path,owner),true,`draft ${path}`);
  for(const path of ["system.armor.front.max","system.armor.front.value","system.sidecarArmor.left.metalMax","system.bedBoxArmor.top.max","system.speed","system.handling","system.power.value",
    "system.design.bedBox","system.design.enginePosition","system.initialized","system.installedArmor"])
    assert.equal(recordFieldPermitted(built,path,owner),false,`built ${path}`);
  for(const path of ["system.notes","name","system.design.budget"])assert.equal(recordFieldPermitted(built,path,owner),true,`built ${path}`);
  for(const path of ["system.armor.front.max","system.speed","system.design.bedBox","system.initialized","system.design.body","system.design.wheels"])
    assert.equal(recordFieldPermitted(built,path,gm),true,`GM ${path}`);
  // The answer is the save lock's own answer.
  for(const path of ["armor.front.max","speed","design.bedBox","notes","design.budget","tow.trailer","guidance.senderId"])for(const record of [draft,built])
    assert.equal(recordFieldPermitted(record,`system.${path}`,owner),vehicleUpdateRefusal(record,{[`system.${path}`]:1},owner)===null,path);
});

test("service money and stock are the GM's to edit, before the build as after", () => {
  for(const built of [false,true]) {
    for(const path of ["system.service.fundsBase","system.service.ledger","system.service.salvaged","system.service"])assert.equal(recordFieldPermitted(car(built),path,owner),false,path);
    assert.equal(recordFieldPermitted(car(built),"system.service.fundsBase",gm),true);
    assert.equal(recordPermissions(car(built),owner).serviceEditable,false);
    assert.equal(recordPermissions(car(built),gm).serviceEditable,true);
  }
});

test("parts are added outright before the build, and afterwards by the GM alone", () => {
  assert.equal(equipmentAddPermitted(car(false),owner),true);
  assert.equal(equipmentAddPermitted(car(true),owner),false);
  assert.equal(equipmentAddPermitted(car(true),gm),true);
  assert.equal(equipmentRemovePermitted(car(true),owner),false);
  assert.deepEqual([recordPermissions(car(false),owner).addAllowed,recordPermissions(car(true),owner).addAllowed,recordPermissions(car(true),gm).addAllowed],[true,false,true]);
  assert.equal(recordPermissions(car(true),gm).built,true);
  // Someone who cannot edit the record adds nothing, built or not.
  assert.equal(recordPermissions(car(false),observer).addAllowed,false);
  const part=parent=>({documentName:"Item",type:"weapon",parent,system:{damage:"1d6",notes:"",mount:"front"}});
  assert.equal(itemPresencePermitted(part(car(true)),owner),false);
  assert.equal(itemPresencePermitted(part(car(true)),gm),true);
  assert.equal(itemPresencePermitted(part(car(false)),owner),true);
});

test("a part's stats lock with its vehicle; its notes stay open", () => {
  const part=parent=>({documentName:"Item",type:"weapon",parent,system:{damage:"1d6",notes:"",mount:"front",sponson:false},testUserPermission:(user,level)=>user?.isGM===true||user?.id==="owner"&&level==="OWNER"});
  const built=part(car(true)),draft=part(car(false));
  for(const path of ["system.damage","system.sponson","system.toHit","system.ammunition.max"]) {
    assert.equal(recordFieldPermitted(built,path,owner),false,path);
    assert.equal(recordFieldPermitted(built,path,gm),true,path);
    assert.equal(recordFieldPermitted(draft,path,owner),true,path);
    assert.equal(recordFieldPermitted(built,path,owner),itemUpdateRefusal(built,{[path]:1},owner)===null);
  }
  assert.equal(recordFieldPermitted(built,"system.notes",owner),true);
  assert.equal(recordFieldPermitted(built,"system.notes",owner,{concealed:true}),false);
  assert.equal(recordPermissions(built,owner).built,true);
});

test("the sheet's own state closes fields: no edit rights, an unsupported profile, a running encounter", () => {
  const draft=car(false),person=actor("driver",{onFoot:true,notes:"",health:{value:3,max:3}});
  assert.equal(recordFieldPermitted(draft,"system.notes",observer),false);
  assert.equal(recordFieldPermitted(draft,"system.notes",owner,{editable:false}),false);
  assert.equal(recordFieldPermitted(draft,"system.notes",observer,{editable:true}),true);
  assert.equal(recordFieldPermitted(draft,"system.notes",gm,{rulesSupported:false}),false);
  assert.equal(recordFieldPermitted(draft,"",owner),false);
  assert.equal(recordFieldPermitted(null,"system.notes",gm),false);
  assert.equal(recordFieldPermitted(draft,"system.notes",null),false);
  // While an encounter runs a player's hand edits wait, apart from the notes; the GM still corrects.
  assert.equal(recordFieldPermitted(draft,"system.speed",owner,{encounterActive:true}),false);
  assert.equal(recordFieldPermitted(draft,"system.notes",owner,{encounterActive:true}),true);
  assert.equal(recordFieldPermitted(draft,"system.speed",gm,{encounterActive:true}),true);
  assert.equal(recordFieldPermitted(person,"system.health.value",owner),true);
  assert.equal(recordFieldPermitted(person,"system.health.value",owner,{encounterActive:true}),false);
  // What the token stands for does not change mid-encounter, for the GM either.
  assert.equal(recordFieldPermitted(person,"system.onFoot",owner),true);
  assert.equal(recordFieldPermitted(person,"system.onFoot",gm,{encounterActive:true}),false);
  const permissions=recordPermissions(draft,owner,{encounterActive:true});
  assert.equal(permissions.field("system.notes"),true);
  assert.equal(permissions.field("system.speed"),false);
  // Nor does a player add or remove parts outright mid-encounter, on a draft either; the GM does.
  assert.deepEqual([permissions.addAllowed,permissions.removeAllowed],[false,false]);
  assert.equal(recordPermissions(draft,gm,{encounterActive:true}).addAllowed,true);
  // The same question twice has the same answer.
  assert.equal(recordFieldPermitted(draft,"system.speed",owner),recordFieldPermitted(draft,"system.speed",owner));
});
