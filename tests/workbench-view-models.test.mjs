// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {BODIES,construction} from "../module/rules/construction.mjs";
import {PRESETS} from "../module/data/equipment.mjs";
import {facingLimits} from "../module/rules/facing-limits.mjs";
import {interiorOrderOffered} from "../module/rules/interior-layout.mjs";
import {isBusBody} from "../module/rules/oversized.mjs";
import {CYCLE_PUSH_SPEED} from "../module/rules/cycles-trikes.mjs";
import {encounterRules} from "../module/rules/profiles.mjs";
import {availableTo} from "../module/services/obstacle-carrying.mjs";
import {buildVehicleSchematicVM,formatRailBadge,formatSpaceFraction,spaceFractionSpeech} from "../module/sheets/view-models/vehicle-schematic-vm.mjs";
import {CONTROLLED_SKID_COSTS,ENCOUNTER_ACTION_CATALOG,HIDDEN_MOVER_NOTICE,REMOTE_GUIDANCE_CONTROL_REFUSAL,brakeLadderFor,encounterActionDescriptors,movementWarnings,projectParticipantMovement,projectPhaseObligations} from "../module/sheets/view-models/encounter-actions.mjs";
import {resetGameplay,driver,vehicle,token,command,saved,scene} from "./support/gameplay-fixture.mjs";

const vmOf=(design,items=[],extra={})=>buildVehicleSchematicVM({vehicle:{system:{design,...extra.sys}},items,...extra});
const poolOf=(vm,id)=>vm.pools.find(p=>p.poolId===id);
const actOf=(desc,id)=>desc.actions.find(a=>a.id===id);
const carOf=(uuid,sys={})=>({uuid,name:uuid,type:"vehicle",system:{speed:30,acceleration:10,topSpeed:90,design:{body:"midsize"},crew:[{actorId:"d1",role:"driver"}],turnState:{phase:"enc9:1:1",spent:0},...sys}});

test("facingLimits covers all 67 BODIES and matches family rules",()=>{
  const bodies=Object.keys(BODIES);
  assert.equal(bodies.length,67);
  for(const body of bodies) {
    const res=facingLimits({body});
    assert.equal(res.body,body);
    assert(Object.keys(res.facings).length>=3,body);
  }
  const cycle=facingLimits({body:"cycleMedium"});
  assert.deepEqual([cycle.exempt,cycle.facings.front.exempt,cycle.facings.front.limit,cycle.facings.left.applicable,cycle.facings.left.limit],[true,true,null,false,0]);
  const wc=facingLimits({body:"watercraftMedium"});
  assert.deepEqual([wc.exempt,wc.facings.front.exempt,wc.facings.underbody.applicable],[true,true,false]);
  const dragster=facingLimits({body:"dragster"});
  assert.deepEqual([dragster.facings.front.limit,dragster.facings.rear.limit],[2,5]);
  const bareCab=facingLimits({body:"cabOverEngine",bed:""});
  assert.deepEqual([bareCab.facings.cabBack.applicable,bareCab.facings.bedFront.applicable,bareCab.facings.rear.applicable],[true,false,false]);
  const openBed=facingLimits({body:"cabOverEngine",bed:"open",bedBox:false});
  assert.deepEqual([openBed.facings.cabBack.applicable,openBed.facings.rear.applicable],[true,false]);
  const openBox=facingLimits({body:"cabOverEngine",bed:"open",bedBox:true});
  assert.deepEqual([openBox.facings.rear.applicable,openBox.facings.rear.limit],[true,6]);
  const tipper=facingLimits({body:"cabOverEngine",bed:"tipper"});
  assert.deepEqual([tipper.facings.cabBack.applicable,tipper.facings.topBack.applicable,tipper.facings.rear.limit],[false,false,5]);
  const semiVan=facingLimits({body:"semiVan"});
  assert.equal(semiVan.facings.front.applicable,false);
  assert(semiVan.facings.left.limit>0);
  assert.equal(facingLimits({body:"semiFlatbed",bedBox:false}).facings.rear.applicable,false);
  const heli=facingLimits({body:"heliSmall"});
  assert.equal(heli.facings.top.applicable,false);
  assert(Math.abs(heli.facings.front.limit-19/3)<1e-9);
  assert(Math.abs(facingLimits({body:"hoverSmall"}).facings.front.limit-14/3)<1e-9);
  const boat=facingLimits({body:"cruiser",twinHull:true,boatTop:"full"});
  assert.deepEqual([boat.spaces,boat.facings.front.limit],[22,7]);
});

test("vehicle-schematic-vm covers all 67 BODIES, 45 interiorOrderOffered, 10-wheel buses, collapse rules and pools",()=>{
  const bodies=Object.keys(BODIES);
  assert.equal(bodies.length,67);
  let offeredCount=0;
  const families=new Set();
  for(const body of bodies) {
    const vm=vmOf({body});
    families.add(vm.family);
    if(vm.interiorOrderOffered)offeredCount++;
    assert.equal(vm.interiorOrderOffered,interiorOrderOffered({body}));
    if(isBusBody(body))assert.equal(vm.wheelCount,10,`${body} must have 10 wheels`);
  }
  assert.deepEqual([offeredCount,families.size],[45,11]);

  const cycleVm=vmOf({body:"cycleMedium",sidecar:"lightSidecar",sidecarSide:"right"},[],{sys:{sidecar:{attached:false},sidecarArmor:{front:{value:10,max:10}}}});
  assert.deepEqual(cycleVm.facings.map(f=>f.facing),["front","rear"]);
  assert.deepEqual([cycleVm.centerlineExposed,cycleVm.sidecarBoard.facings.length,cycleVm.sidecarBoard.statusLabel],[true,6,"Jettisoned"]);

  assert.equal(vmOf({body:"cabOverEngine",bed:""}).facings.length,6);
  const openVm=vmOf({body:"cabOverEngine",bed:"open",bedBox:true},[],{sys:{bedBoxArmor:{front:{value:12,max:12}}}});
  assert.deepEqual([openVm.facings.length,openVm.bedBoxBoard.facings.length,openVm.bedBoxBoard.weaponLimit],[7,6,6]);
  const tipperVm=vmOf({body:"cabOverEngine",bed:"tipper"});
  assert.equal(tipperVm.facings.length,11);
  assert(!tipperVm.facings.some(f=>f.facing==="topBack"));
  assert.equal(vmOf({body:"cabOverEngine",bed:"box"}).facings.length,12);
});

test("vehicle-schematic-vm proportional bars, 1/6 ticks, 0-space rails (01-99 / 100+), host gear, turret gunner & drag preview",()=>{
  const thirdWeapon={id:"w1",name:"Light discharger",type:"weapon",system:{kind:"smoke",mount:"front",spaces:1/3,weight:10,quantity:1}};
  const halfWeapon={id:"w2",name:"Small launcher",type:"weapon",system:{kind:"projectile",mount:"front",spaces:0.5,weight:20,quantity:1,weaponCover:true,ammoEjector:true,magazines:[{id:"m1",ammunition:{value:5,max:5}}]}};
  const gunnerTurret={id:"t1",name:"Gunner turret",type:"component",system:{kind:"turret",capacity:3,manned:true,spaces:2,weight:200,durability:{value:4,max:4}}};
  const zeroItems=Array.from({length:101},(_,i)=>({id:`z${i}`,name:`Fitting ${i+1}`,type:"component",system:{kind:"weaponLink",weight:0}}));
  const rearPlant={id:"rp1",name:"Reserve plant",type:"component",system:{kind:"reservePlant",location:"cargoPlant",spaces:4,weight:300}};

  const vm=vmOf({body:"van",interiorOrder:"crew-powerPlant-cargo"},[thirdWeapon,halfWeapon,gunnerTurret,rearPlant,...zeroItems],{mode:"edit",hoveredPreset:{name:"Big gun",type:"weapon",system:{kind:"projectile",spaces:20}}});
  const frontPool=poolOf(vm,"facing:front"),turretPool=poolOf(vm,"turret");
  assert.deepEqual([frontPool.bar.showSixthTicks,frontPool.bar.tickStep,frontPool.dropCompatibility.valid],[true,1/6,false]);
  assert.equal(turretPool.limit,1);
  assert(turretPool.nonSpaceConstraints.some(c=>/2 turret spaces/.test(c)));
  assert.deepEqual([vm.zeroSpaceRail.length,vm.zeroSpaceRail[0].badge,vm.zeroSpaceRail[98].badge,vm.zeroSpaceRail[99].badge,vm.zeroSpaceRail[100].badge],[101,"01","99","100","101"]);
  assert.deepEqual([formatRailBadge(0),formatRailBadge(99),formatSpaceFraction(1/3),spaceFractionSpeech(0.5)],["01","100","1/3","half space"]);
  assert.deepEqual([vm.interiorCrates.at(-1).location,vm.interiorCrates.at(-1).lockedLast],[ "rearPlant",true]);
  assert(vm.interiorCrates.at(-1).items.some(e=>e.id==="rp1"));
  assert(!poolOf(vm,"interior").contributingItems.some(e=>e.id==="rp1"));
  assert(poolOf(vm,"cargo").contributingItems.some(e=>e.id==="rp1"));
  assert(!vm.interiorCrates.find(c=>c.location==="cargo").items.some(e=>e.id==="rp1"));
  const hostKinds=frontPool.contributingItems.find(e=>e.id==="w2").hostAttachments.map(a=>a.kind);
  for(const k of ["weaponCover","magazines","ammoEjector"])assert(hostKinds.includes(k));
});

test("encounter action timings match gameplay.mjs dispatcher and service gates behaviorally (§2.1)",async()=>{
  const expected=[
    ["speed","before-movement"],["sunroofStance","before-movement"],["sunroofHatch","any"],
    ["moveConvertible","before-movement"],["fireRockets","before-movement"],["heliClimb","before-movement"],
    ["heliDescend","any"],["switchStealth","any",false],["orderComputerGunner",null,false],
    ["scanRadar",null,false],["heliSystemToggle",null,true],["switchOverdrive","after-movement"],
    ["openBoostBottle","after-movement"],["operateChute","after-movement",true],["sendIgnition","after-movement"]
  ];
  for(const [k,timing,fire] of expected) {
    if(timing)assert.equal(ENCOUNTER_ACTION_CATALOG[k].timing,timing,k);
    if(fire!==undefined)assert.equal(ENCOUNTER_ACTION_CATALOG[k].spendsFiringAction,fire,k);
  }

  resetGameplay();
  const baseGet=game.settings.get;
  game.settings.get=(scope,key)=>key.startsWith("publication-")||baseGet(scope,key);
  const pilot=driver("Pilot"),rider=driver("Rider"),convPilot=driver("Conv"),rocketPilot=driver("Rocket"),heliPilot=driver("Heli");
  heliPilot.system.campaign={skills:[{key:"helicopterPilot",level:1}]};
  const sunroofCar=vehicle("Sunroof",pilot),convCar=vehicle("Conv",convPilot),rocketCar=vehicle("Rocket",rocketPilot),heli=vehicle("Chopper",heliPilot);
  sunroofCar.system.crew.push({actorId:rider.id,role:"passenger"});
  Object.assign(heli.system,{speed:20,acceleration:10,topSpeed:100,design:{body:"heliSmall",plant:"heliSmall",chassis:"standard",suspension:"heavy",tire:"resistant",armorType:"plastic",wheels:0,budget:0},turnState:{heli:{airborne:true,altitude:2,flightPhase:"airborne",warmedUp:true,mainRotorDP:10,mainRotorMaxDP:10,tailRotorDP:5,tailRotorMaxDP:5}}});
  for(const [p,v] of [[pilot,sunroofCar],[rider,sunroofCar],[convPilot,convCar],[rocketPilot,rocketCar],[heliPilot,heli]])Object.assign(p.system,{onFoot:false,seatedVehicle:v.uuid});
  game.actors.push(pilot,rider,convPilot,rocketPilot,heliPilot,sunroofCar,convCar,rocketCar,heli);
  canvas.scene=scene;
  const srTok=token(sunroofCar,100,100,0);
  token(convCar,200,100,0);token(rocketCar,300,100,0);token(heli,400,100,0);

  for(const preset of ["sunroof","overdrive","dragChute","ignitionReceiver"])await command("preset",sunroofCar,{preset});
  const receiver=sunroofCar.items.find(i=>i.system.kind==="ignitionReceiver");
  await command("preset",convCar,{preset:"convertibleTop"});
  await command("preset",rocketCar,{preset:"rocketBooster"});
  await command("build",rocketCar);
  const boosterItem=rocketCar.items.find(i=>i.system.kind==="rocketBooster");
  await command("setupPersonal",pilot,{preset:"ignitionTransmitter"});
  const tx=pilot.items.find(i=>i.system.kind==="ignitionTransmitter");
  await command("pairIgnition",pilot,{itemId:tx.id,receiverUuid:receiver.uuid});
  await command("start");

  saved.movementStarted=true;
  await command("sunroof",sunroofCar,{operation:"open",person:rider.id});
  sunroofCar.items.find(i=>i.system.kind==="sunroof").system.sunroofMove={encounter:saved.id,open:true,due:0};
  await assert.rejects(command("sunroof",sunroofCar,{operation:"stand",person:rider.id}),/before movement/i);
  await assert.rejects(command("moveConvertible",convCar,{down:true,person:convPilot.id}),/before movement/i);
  await assert.rejects(command("fireRockets",rocketCar,{ids:[boosterItem.id],person:rocketPilot.id}),/before movement/i);
  await assert.rejects(command("heliAltitude",heli,{mode:"climb",amount:0.25}),/before movement/i);
  await command("heliAltitude",heli,{mode:"descend",amount:0.5});

  saved.movementStarted=false;
  await assert.rejects(command("switchOverdrive",sunroofCar,{engaged:true,person:pilot.id}),/movement/i);
  await assert.rejects(command("openBoostBottle",sunroofCar,{person:pilot.id}),/movement/i);
  await assert.rejects(command("operateChute",sunroofCar,{operation:"deploy",person:pilot.id}),/movement/i);
  await assert.rejects(command("sendIgnition",pilot,{itemId:tx.id,targetUuid:srTok.uuid,carrierTokenUuid:srTok.uuid,command:"off"}),/movement/i);
});

test("service-equivalent movement-obligation projection handles towed, carried, helicopter climb, advanced pedestrians, walkCycle and hidden redaction",()=>{
  const state={active:true,id:"enc1",turn:1,phase:1,movementStarted:false};
  const heliFull={uuid:"Actor.heli1",name:"Chopper A",type:"vehicle",system:{speed:20,turnState:{phase:"enc1:1:1",spent:0,heli:{climbTurn:"enc1:1",climbDeductions:[1,0,0,0,0]}}}};
  const heliPart={uuid:"Actor.heli2",name:"Chopper B",type:"vehicle",system:{speed:20,turnState:{phase:"enc1:1:1",spent:0,heli:{climbTurn:"enc1:1",climbDeductions:[0.5,0,0,0,0]}}}};
  const towed={uuid:"Actor.tr1",name:"Trailer",type:"vehicle",towed:true,system:{speed:60,turnState:{}}};
  const carried={uuid:"Actor.bk1",name:"Stowed Bike",type:"vehicle",carried:true,system:{speed:60,turnState:{}}};
  const advPed={uuid:"Actor.ped0",name:"Done",type:"driver",footSpeed:12.5,footAllowance:0.25,system:{onFoot:true,health:{value:3},pedestrian:{encounter:"enc1",stamp:1,phase:"enc1:1:1",spent:0,pace:"run",speed:12.5}}};
  const ped={uuid:"Actor.ped1",name:"Runner",type:"driver",footSpeed:12.5,footAllowance:0.25,system:{onFoot:true,health:{value:3},pedestrian:{encounter:"enc1",stamp:0,phase:"enc1:1:1",spent:0,pace:"run",speed:12.5}}};

  const ob1=projectPhaseObligations({state,participants:[heliFull,towed,carried,advPed,ped]});
  for(const p of [heliFull,towed,carried,advPed])assert.equal(projectParticipantMovement(p,state).remaining,0);
  assert.deepEqual(ob1.movers.map(m=>m.uuid),["Actor.ped1"]);
  assert.equal(ob1.orderRefusalFor("Actor.ped1"),null);
  assert.equal(ob1.orderRefusalFor("Actor.ped1",{speedOverride:CYCLE_PUSH_SPEED,onFootOverride:true}),null);

  const ob2=projectPhaseObligations({state,participants:[heliPart,ped]});
  assert.equal(projectParticipantMovement(heliPart,state).remaining,0.5);
  assert.match(ob2.orderRefusalFor("Actor.ped1").message,/Chopper B/);
  assert.match(ob2.orderRefusalFor("Actor.ped1",{speedOverride:CYCLE_PUSH_SPEED,onFootOverride:true}).message,/Chopper B/);

  const hiddenCar={uuid:"Actor.hid",name:"Hidden Car",type:"vehicle",hidden:true,system:{speed:60,turnState:{}}};
  const obHidden=projectPhaseObligations({state,participants:[hiddenCar,ped],viewerIsGM:false});
  assert.deepEqual([obHidden.hiddenBlocking,obHidden.hiddenNotice,obHidden.orderRefusalFor("Actor.ped1").message,obHidden.nextPhaseBlocker.reason],[true,HIDDEN_MOVER_NOTICE,HIDDEN_MOVER_NOTICE,HIDDEN_MOVER_NOTICE]);
  assert(!obHidden.movers.some(m=>m.uuid==="Actor.hid")&&!JSON.stringify(obHidden.movers).includes("Hidden Car"));
  assert.equal(projectPhaseObligations({state,participants:[hiddenCar,ped],viewerIsGM:true}).movers[0].name,"Hidden Car");
});

test("movementWarnings, brakeLadderFor, remote receiver refusals and fail-closed unsupported rules",()=>{
  const state={active:true,id:"e1",turn:1,phase:3,movementStarted:false};
  assert(movementWarnings({vehicle:{speed:65,design:{body:"midsize"},turnState:{phase:"e1:1:3",spent:0,maneuvered:false}},state,kind:"straight",distance:0.5}).some(w=>w.code==="forfeit-maneuver"));
  assert(!movementWarnings({vehicle:{speed:65,design:{body:"midsize"},turnState:{phase:"e1:1:3",spent:1,maneuvered:true}},state,kind:"straight",distance:0.5}).some(w=>w.code==="forfeit-maneuver"));
  assert(movementWarnings({vehicle:{speed:5,design:{body:"midsize"},turnState:{}},state:{...state,phase:1},kind:"straight",distance:0.25}).some(w=>w.code==="forfeit-pivot-5"));
  assert(movementWarnings({vehicle:{speed:2.5,design:{body:"bus30"},turnState:{}},state:{...state,phase:1},kind:"straight",distance:0.25}).some(w=>w.code==="forfeit-pivot-2.5"));
  assert(movementWarnings({vehicle:{speed:2.5,design:{body:"midsize"},turnState:{}},state:{...state,phase:1},kind:"pivot",distance:0}).some(w=>w.code==="oversized-only-pivot"));
  assert.deepEqual([CONTROLLED_SKID_COSTS[1].aimBarred,CONTROLLED_SKID_COSTS[1].tireDamage,brakeLadderFor({design:{body:"heliSmall"}}).family],[true,2,"helicopter"]);

  const drv={id:"d1",uuid:"Actor.d1",type:"driver",system:{health:{value:3},onFoot:false}};
  const receiver=carOf("Actor.rx",{guidance:{senderId:"s1"},turnState:{}});
  const takeCtrl=actOf(encounterActionDescriptors({state,actor:receiver,crewActors:[drv],participants:[receiver]}),"takeControl");
  assert.deepEqual([takeCtrl.available,takeCtrl.availability.reason],[false,REMOTE_GUIDANCE_CONTROL_REFUSAL]);

  const blocked=encounterActionDescriptors({state:{...state,rules:{schemaVersion:99}},actor:receiver,crewActors:[drv],participants:[receiver]});
  assert.equal(blocked.status,"unsupported");
  assert(blocked.actions.every(a=>a.available===false));
});

test("pre-review regressions: completed pedestrians, drops, covered space, fractions, construction failure, box rear pool & snapshots",()=>{
  const state={active:true,id:"enc9",turn:1,phase:1,movementStarted:false};
  const exhaustedPed={uuid:"Actor.pEx",name:"Exhausted",type:"driver",footSpeed:12.5,footAllowance:0.25,system:{onFoot:true,health:{value:3},pedestrian:{encounter:"enc9",stamp:0,phase:"enc9:1:1",spent:0.25,pace:"run",speed:12.5}}};
  const advancedPed={uuid:"Actor.pAdv",name:"Advanced",type:"driver",footSpeed:12.5,footAllowance:0.25,system:{onFoot:true,health:{value:3},pedestrian:{encounter:"enc9",stamp:1,phase:"enc9:1:1",spent:0,pace:"run",speed:12.5}}};
  assert.equal(actOf(encounterActionDescriptors({state,actor:exhaustedPed,participants:[exhaustedPed]}),"movePedestrian").available,false);
  assert.equal(actOf(encounterActionDescriptors({state,actor:advancedPed,participants:[advancedPed]}),"movePedestrian").available,false);

  const drv={id:"d1",uuid:"Actor.d1",type:"driver",system:{health:{value:3},onFoot:false,lastFired:""}};
  const car=carOf("Actor.c1");
  const beforeMove=encounterActionDescriptors({state:{...state,movementStarted:false},actor:car,crewActors:[drv],participants:[car]});
  assert.equal(actOf(beforeMove,"speed").available,true);
  assert.equal(actOf(beforeMove,"attack").available,false);
  assert.equal(actOf(encounterActionDescriptors({state:{...state,movementStarted:true},actor:car,crewActors:[drv],participants:[car]}),"speed").available,false);
  const doneCar=carOf("Actor.c1",{turnState:{phase:"enc9:1:1",spent:1}});
  assert.equal(actOf(encounterActionDescriptors({state:{...state,movementStarted:true},actor:doneCar,crewActors:[drv],participants:[doneCar]}),"attack").available,true);
  const firedDrv={...drv,system:{...drv.system,lastFired:"enc9:1"}};
  assert.equal(actOf(encounterActionDescriptors({state:{...state,movementStarted:true},actor:doneCar,crewActors:[firedDrv],participants:[doneCar]}),"attack").available,false);

  const rocketPlat={id:"rp",name:"Rocket platform",type:"component",system:{kind:"turret",rocketPlatform:true,capacity:2,spaces:0,weight:50,durability:{value:2,max:2}}};
  const platPool=poolOf(vmOf({body:"midsize"},[rocketPlat],{mode:"edit",hoveredPreset:PRESETS.gun}),"turret");
  assert.equal(platPool.dropCompatibility.valid,false);
  assert(platPool.dropCompatibility.reasons.some(r=>/rockets that are fired once/i.test(r)));

  const coveredGun={name:"Covered cannon",type:"weapon",system:{...structuredClone(PRESETS.gun.system),spaces:3,weaponCover:true}};
  const covFront=poolOf(vmOf({body:"midsize"},[{id:"w1",name:"Gun",type:"weapon",system:{...structuredClone(PRESETS.gun.system),mount:"front",spaces:1}}],{mode:"edit",hoveredPreset:coveredGun}),"facing:front");
  assert.equal(covFront.dropCompatibility.valid,false);
  assert.equal(covFront.dropCompatibility.projectedUsed,5);

  const fracItems=Array.from({length:17},(_,i)=>({id:`f${i}`,name:`Mini ${i}`,type:"weapon",system:{kind:"smoke",mount:"front",spaces:1/3,weight:5,quantity:1}}));
  const heliFront=poolOf(vmOf({body:"heliSmall",plant:"heliSmall"},fracItems,{mode:"edit",hoveredPreset:{name:"Twin",type:"weapon",system:{kind:"smoke",mount:"front",spaces:2/3,weight:10,quantity:1}}}),"facing:front");
  assert.equal(heliFront.dropCompatibility.projectedOverage,0);
  assert.equal(heliFront.dropCompatibility.valid,true);

  const badVm=vmOf({body:"midsize",chassis:"invalidChassis"},[],{mode:"edit",hoveredPreset:PRESETS.gun});
  assert.equal(badVm.totals.unavailable,true);
  assert.equal(badVm.totals.valid,false);
  assert.equal(badVm.totals.usedSpaces,null);
  assert(badVm.totals.errors.length>0);
  assert.equal(poolOf(badVm,"interior").dropCompatibility.valid,false);
  assert.equal(poolOf(badVm,"facing:front").dropCompatibility.valid,false);

  const busDesign={body:"bus30",plant:"truckRegular",chassis:"standard",suspension:"heavy",tire:"resistant",wheels:10};
  const busArmor={front:{max:20},rear:{max:20},left:{max:15},right:{max:15},top:{max:10},underbody:{max:10},leftBack:{max:25},rightBack:{max:25},topBack:{max:10},underbodyBack:{max:10}};
  const expectedBus=construction({...busDesign,armor:Object.fromEntries(Object.entries(busArmor).map(([k,v])=>[k,v.max]))});
  const busVm=vmOf(busDesign,[],{sys:{armor:busArmor}});
  assert.equal(busVm.totals.weight,expectedBus.weight);
  assert.equal(busVm.totals.cost,expectedBus.cost);

  const boxVm=vmOf({body:"cabOverEngine",plant:"truckRegular",bed:"open",bedBox:true},[{id:"bw1",name:"Heavy rear",type:"weapon",system:{...structuredClone(PRESETS.gun.system),mount:"rear",spaces:6}}],{mode:"edit",hoveredPreset:PRESETS.gun});
  assert.equal(boxVm.facings.length,7);
  assert.equal(boxVm.bedBoxBoard.weaponUsed,6);
  const boxRear=poolOf(boxVm,"facing:rear");
  assert.ok(boxRear);
  assert.equal(boxRear.applicable,true);
  assert.equal(boxRear.limit,6);
  assert.equal(boxRear.used,6);
  assert.equal(boxRear.dropCompatibility.valid,false);
  const boxUnder=poolOf(boxVm,"facing:underbodyBack");
  assert.equal(boxUnder.dropCompatibility.valid,false);
  assert(boxUnder.dropCompatibility.reasons.some(r=>/armored box/i.test(r)));

  const flatbedVm=vmOf({body:"semiFlatbed",bedBox:true});
  assert.deepEqual(flatbedVm.facings.map(f=>f.facing),["underbody","underbodyBack"]);
  assert.equal(poolOf(flatbedVm,"facing:rear")?.applicable,true);

  for(const participants of [undefined,[],[carOf("Actor.otherDone",{turnState:{phase:"enc9:1:1",spent:1}})]]) {
    const snap=encounterActionDescriptors({state,actor:car,crewActors:[drv],participants});
    assert.equal(snap.movementComplete,false);
    assert.equal(snap.mode,"move");
    assert.equal(actOf(snap,"attack").available,false);
    assert(snap.obligations.movers.some(m=>m.uuid===car.uuid));
  }
  const slowMoved=carOf("Actor.s5",{speed:5,turnState:{phase:"enc9:1:1",spent:0.25}});
  assert.equal(actOf(encounterActionDescriptors({state,actor:slowMoved,crewActors:[drv],participants:[slowMoved]}),"pivot").available,false);
});

test("PR #843 review regressions: full interior, crew totals, host fittings, pod identity, encounter rules, afloat braking & ultra-slow pivots",()=>{
  // 1. Full interior (car3=5 + driver=2 + bulk=6 = 13/13) rejects fixed weapon drop into empty front facing.
  const fullVm=vmOf({body:"midsize",plant:"car3"},[{id:"g1",name:"Bulk",type:"component",system:{kind:"computer",spaces:6,weight:100,quantity:1}}],{mode:"edit",hoveredPreset:PRESETS.gun});
  assert.equal(fullVm.totals.usedSpaces,13);
  const fullFront=poolOf(fullVm,"facing:front");
  assert.equal(fullFront.used,0);
  assert.equal(fullFront.dropCompatibility.valid,false);
  assert(fullFront.dropCompatibility.reasons.some(r=>/interior space/i.test(r)));

  // 2. Fallback construction totals include system.crew (plant 5 + driver 2 + gunner 2 + rack 3 = 12/13).
  const twoCrewVm=vmOf({body:"midsize",plant:"car3"},[{id:"g2",name:"Rack",type:"component",system:{kind:"computer",spaces:3,weight:100,quantity:1}}],{sys:{crew:[{actorId:"d1",role:"driver"},{actorId:"g1",role:"gunner"}]},mode:"edit",hoveredPreset:{name:"Part",type:"component",system:{kind:"computer",spaces:2,weight:50}}});
  assert.equal(twoCrewVm.totals.usedSpaces,12);
  assert.equal(poolOf(twoCrewVm,"interior").dropCompatibility.valid,false);

  // 3. Host fittings: componentArmor + fireInsulation take turret capacity (3/2); magazines take interior space.
  const turret2={id:"t2",name:"Turret",type:"component",system:{kind:"turret",capacity:2,spaces:1,weight:100,durability:{value:4,max:4}}};
  const shielded={id:"mg1",name:"Shielded MG",type:"weapon",system:{...structuredClone(PRESETS.gun.system),mount:"turret",spaces:1,componentArmor:{max:5,value:5,type:"plastic"},fireInsulated:true}};
  const tPool=poolOf(vmOf({body:"midsize",plant:"car3"},[turret2,shielded]),"turret");
  assert.equal(tPool.used,3);
  assert.equal(tPool.overage,1);
  assert.equal(tPool.statusLabel,"3 / 2");
  const dropTPool=poolOf(vmOf({body:"midsize",plant:"car3"},[turret2],{mode:"edit",hoveredPreset:shielded}),"turret");
  assert.equal(dropTPool.dropCompatibility.valid,false);
  assert.equal(dropTPool.dropCompatibility.projectedUsed,3);
  const magWeapon={name:"MG+mag",type:"weapon",system:{...structuredClone(PRESETS.gun.system),spaces:1,magazines:[{id:"m1",ammunition:{value:10,max:10}}]}};
  const magTPool=poolOf(vmOf({body:"midsize",plant:"car3"},[turret2,{id:"fill",name:"Filler",type:"component",system:{kind:"computer",spaces:5,weight:100}}],{mode:"edit",hoveredPreset:magWeapon}),"turret");
  assert.equal(magTPool.dropCompatibility.projectedUsed,1);
  assert.equal(magTPool.dropCompatibility.valid,false);
  assert(magTPool.dropCompatibility.reasons.some(r=>/interior space/i.test(r)));

  // 4. Pod drop preview applies destination podSide before checking mount restrictions.
  const pod3={id:"pL",name:"Left pod",type:"component",system:{kind:"weaponPod",mount:"left",capacity:3,spaces:0,weight:400,durability:{value:4,max:4}}};
  const leftPod=poolOf(vmOf({body:"midsize",plant:"car3"},[pod3],{mode:"edit",hoveredPreset:PRESETS.heavyRotary}),"pod:left");
  assert.equal(leftPod.dropCompatibility.valid,false);
  assert(leftPod.dropCompatibility.reasons.some(r=>/heavy rotary/i.test(r)));

  // 5. Encounter state using encounterRules([]) is validated with validateEncounterRules.
  const drv={id:"d1",uuid:"Actor.d1",type:"driver",system:{health:{value:3},onFoot:false,lastFired:""}};
  const car=carOf("Actor.c1",{turnState:{phase:"encR:1:1",spent:0}});
  const validState={active:true,id:"encR",turn:1,phase:1,movementStarted:false,rules:encounterRules([],{ruleset:"classic-2014"})};
  const validDesc=encounterActionDescriptors({state:validState,actor:car,crewActors:[drv],participants:[car]});
  assert.equal(validDesc.status,"ready");
  assert.equal(actOf(validDesc,"speed").available,true);
  const badInfoDesc=encounterActionDescriptors({state:{...validState,rules:{...encounterRules([]),informationMode:"private"}},actor:car,crewActors:[drv],participants:[car]});
  assert.equal(badInfoDesc.status,"unsupported");
  assert(badInfoDesc.actions.every(a=>a.available===false));

  // 6. Afloat amphibious & boat brake ladders derive maxDecel from boatMaxDeceleration.
  assert.equal(brakeLadderFor({design:{body:"midsize"},acceleration:10,amphibious:{water:true}}).maxDecel,10);
  assert.equal(brakeLadderFor({design:{body:"speedboat",jetDrive:false},acceleration:10}).maxDecel,10);
  assert.equal(brakeLadderFor({design:{body:"speedboat",jetDrive:true},acceleration:15}).maxDecel,5);
  assert.equal(brakeLadderFor({design:{body:"speedboat"},acceleration:10,turnState:{boat:{anchor:{deployed:true,bottomed:true},seaAnchor:{deployed:true,deployedTurn:1}}}},[],{id:"e1",turn:2,phase:1}).maxDecel,35);

  // 7. Oversized 2.5 mph ultra-slow pivot (P1) & airborne helicopter rotation (<=20 mph).
  const bus=carOf("Actor.bus",{speed:2.5,acceleration:5,topSpeed:60,design:{body:"bus30"},turnState:{phase:"encR:1:1",spent:0,maneuvered:false}});
  assert.equal(actOf(encounterActionDescriptors({state:validState,actor:bus,crewActors:[drv],participants:[bus]}),"pivot").available,true);
  assert.equal(actOf(encounterActionDescriptors({state:validState,actor:{...bus,system:{...bus.system,crew:[]}},crewActors:[],participants:[bus]}),"pivot").available,false);
  assert.equal(actOf(encounterActionDescriptors({state:{...validState,phase:2},actor:bus,crewActors:[drv],participants:[bus]}),"pivot").available,false);
  const airHeli=carOf("Actor.h1",{speed:15,design:{body:"heliSmall"},turnState:{phase:"encR:1:3",spent:0,maneuvered:false,heli:{airborne:true,altitude:2}}});
  assert.equal(actOf(encounterActionDescriptors({state:{...validState,phase:3},actor:airHeli,crewActors:[drv],participants:[airHeli]}),"pivot").available,true);
});

test("PR #843 round-2 regressions: substitute controller, heli climb readiness, wing weapons, cargo overflow & turret sidecars",()=>{
  const state={active:true,id:"encR2",turn:1,phase:1,movementStarted:false};
  const outDrv={id:"d1",uuid:"Actor.d1",type:"driver",system:{health:{value:0},onFoot:false,lastFired:""}};
  const subCrew={id:"g1",uuid:"Actor.g1",type:"driver",system:{health:{value:3},onFoot:false,lastFired:""}};

  // 1. Conscious substitute taking over from an incapacitated driver keeps speed, maneuvers, and pivots enabled.
  const subCar=carOf("Actor.sub",{speed:5,crew:[{actorId:"d1",role:"driver"},{actorId:"g1",role:"gunner"}],turnState:{phase:"encR2:1:1",spent:0,maneuvered:false,substitute:{person:"g1",seat:"front"}}});
  const subDesc=encounterActionDescriptors({state,actor:subCar,crewActors:[outDrv,subCrew],participants:[subCar]});
  assert.deepEqual([actOf(subDesc,"speed").available,actOf(subDesc,"move").previewSpec.maneuverAllowed,actOf(subDesc,"pivot").available],[true,true,true]);

  // 2. Helicopter climb deductions subtract from move and maneuver readiness (full & partial).
  const climbFull=carOf("Actor.hf",{speed:20,design:{body:"heliSmall"},turnState:{phase:"encR2:1:1",spent:0,maneuvered:false,heli:{airborne:true,altitude:2,climbTurn:"encR2:1",climbDeductions:[1,0,0,0,0]}}});
  const climbFullDesc=encounterActionDescriptors({state,actor:climbFull,crewActors:[subCrew],participants:[climbFull]});
  assert.deepEqual([actOf(climbFullDesc,"move").available,actOf(climbFullDesc,"pivot").available],[false,false]);
  const climbHalf=carOf("Actor.hh",{speed:20,design:{body:"heliSmall"},crew:[{actorId:"g1",role:"driver"}],turnState:{phase:"encR2:1:1",spent:0,maneuvered:false,heli:{airborne:true,altitude:2,climbTurn:"encR2:1",climbDeductions:[0.5,0,0,0,0]}}});
  const climbHalfDesc=encounterActionDescriptors({state,actor:climbHalf,crewActors:[subCrew],participants:[climbHalf]});
  assert.deepEqual([actOf(climbHalfDesc,"move").available,actOf(climbHalfDesc,"move").previewSpec.maneuverAllowed,actOf(climbHalfDesc,"pivot").available],[true,false,true]);

  // 3. Wing-mounted weapons do not consume hull-facing pools on helicopters.
  const wingGun={id:"wg1",name:"Wing MG",type:"weapon",system:{...structuredClone(PRESETS.gun.system),mount:"front",wingSide:"left",spaces:1}};
  const heliVm=vmOf({body:"heliSmall",plant:"heliSmall",weaponWingSize:2},[wingGun],{mode:"edit",hoveredPreset:{name:"Hull gun",type:"weapon",system:{...structuredClone(PRESETS.gun.system),spaces:6}}});
  assert.deepEqual([poolOf(heliVm,"wing:left").used,poolOf(heliVm,"facing:front").used,poolOf(heliVm,"facing:front").dropCompatibility.valid],[1,0,true]);

  // 4. Ground-vehicle cargo overflow counts toward occupied interior space (car3=5 + driver=2 + cargo=6 = 13/13).
  const cargoFill={id:"cg1",name:"Cargo crate",type:"component",system:{kind:"computer",location:"cargo",spaces:6,weight:100}};
  const overflowVm=vmOf({body:"midsize",plant:"car3"},[cargoFill],{mode:"edit",hoveredPreset:{name:"Part",type:"component",system:{kind:"computer",spaces:1,weight:50}}});
  assert.deepEqual([poolOf(overflowVm,"interior").used,poolOf(overflowVm,"interior").statusLabel,overflowVm.totals.usedSpaces,poolOf(overflowVm,"interior").dropCompatibility.valid],[13,"13 / 13",13,false]);

  // 5. Turreted sidecar frames enforce 1 body space and turret weapon capacity separately.
  const scDesign={body:"cycleHeavy",plant:"cycleHeavy",sidecar:"turretSidecar2",sidecarSide:"right"};
  const scArmor={front:{max:5},rear:{max:5},left:{max:5},right:{max:5},underbody:{max:5}};
  const scBodyDrop=vmOf(scDesign,[],{sys:{sidecarArmor:scArmor},mode:"edit",hoveredPreset:{name:"Bulk part",type:"component",system:{kind:"computer",spaces:2,weight:50}}});
  assert.deepEqual([poolOf(scBodyDrop,"sidecar").limit,poolOf(scBodyDrop,"sidecarTurret").limit,poolOf(scBodyDrop,"sidecar").dropCompatibility.valid,poolOf(scBodyDrop,"sidecarTurret").dropCompatibility.valid],[1,2,false,false]);
  const scTurretWeapon={id:"stw1",name:"Sidecar MG",type:"weapon",system:{...structuredClone(PRESETS.gun.system),onSidecar:true,mount:"turret",spaces:1}};
  const scTurretDrop=vmOf(scDesign,[scTurretWeapon],{sys:{sidecarArmor:scArmor},mode:"edit",hoveredPreset:{name:"Heavy gun",type:"weapon",system:{...structuredClone(PRESETS.gun.system),spaces:2}}});
  assert.deepEqual([poolOf(scTurretDrop,"sidecar").used,poolOf(scTurretDrop,"sidecarTurret").used,poolOf(scTurretDrop,"sidecarTurret").dropCompatibility.valid],[0,1,false]);
  const scMagDrop=vmOf(scDesign,[{id:"sb1",name:"Gear",type:"component",system:{kind:"computer",onSidecar:true,spaces:1,weight:20}}],{sys:{sidecarArmor:scArmor},mode:"edit",hoveredPreset:{name:"MG+mag",type:"weapon",system:{...structuredClone(PRESETS.gun.system),spaces:1,magazines:[{id:"m1",ammunition:{value:10,max:10}}]}}});
  assert.equal(poolOf(scMagDrop,"sidecarTurret").dropCompatibility.valid,false);
});

test("availableTo export from obstacle-carrying enforces GM, hidden, visibility and ownership",()=>{
  const makeRegion=source=>({hidden:Boolean(source.hidden),toObject:()=>source,testUserPermission:(user,lvl)=>Boolean(source.testObs?.[user?.id]&&lvl==="OBSERVER")});
  const player={id:"u1",isGM:false},gm={id:"gm",isGM:true};
  assert.equal(availableTo(makeRegion({hidden:true}),gm,true),true);
  assert.equal(availableTo(makeRegion({hidden:true}),player,false),false);
  assert.equal(availableTo(makeRegion({visibility:1}),player,false),false);
  assert.equal(availableTo(makeRegion({ownership:{u1:0}}),player,false),false);
  assert.equal(availableTo(makeRegion({visibility:3,testObs:{u1:false}}),player,false),false);
  assert.equal(availableTo(makeRegion({visibility:3,testObs:{u1:true}}),player,false),true);
  assert.equal(availableTo(makeRegion({visibility:4}),player,false),true);
});

test("PR #843 round-3 regressions: crew eligibility, bed/heli cargo pools, sponsons, controlled skids & box back turret",()=>{
  const st={active:true,id:"encR3",turn:1,phase:1,movementStarted:true},tk="encR3:1";
  const crew=(id,hp=3,lastFired="")=>({id,uuid:`Actor.${id}`,type:"driver",system:{health:{value:hp},onFoot:false,lastFired}});
  const gunItem=(id,extra)=>({id,name:id,type:"weapon",system:{...structuredClone(PRESETS.gun.system),...extra}});
  const dF=crew("d1",3,tk),g1=crew("g1"),gF=crew("g1",3,tk),dOut=crew("d1",0),sd={id:"sd1",name:"2nd",type:"component",system:{kind:"secondDriver",durability:{value:2,max:2}}};
  // 1. On-foot driver ignores crewActors[0]; multi-crew & non-index-0 substitute check eligible crew.
  const ped={id:"p1",uuid:"Actor.p1",type:"driver",footSpeed:12.5,footAllowance:0.25,system:{onFoot:true,health:{value:3},lastFired:"",pedestrian:{encounter:"encR3",stamp:1,phase:"encR3:1:1",spent:0,pace:"run",speed:12.5}}};
  assert.equal(actOf(encounterActionDescriptors({state:st,actor:ped,crewActors:[dF],participants:[ped]}),"personalAttack").available,true);
  assert.equal(actOf(encounterActionDescriptors({state:st,actor:{...ped,system:{...ped.system,lastFired:tk}},crewActors:[g1],participants:[ped]}),"personalAttack").available,false);
  const mc=carOf("Actor.mc",{crew:[{actorId:"d1",role:"driver"},{actorId:"g1",role:"gunner"}],turnState:{phase:"encR3:1:1",spent:1}});
  const md=encounterActionDescriptors({state:st,actor:mc,items:[sd],crewActors:[dF,g1],participants:[mc]});
  assert.deepEqual([actOf(md,"attack").available,actOf(md,"switchDriver").available],[true,true]);
  assert.equal(actOf(encounterActionDescriptors({state:st,actor:mc,items:[sd],crewActors:[dF,g1],actingCrewId:"d1",participants:[mc]}),"attack").available,false);
  assert.equal(actOf(encounterActionDescriptors({state:st,actor:mc,items:[sd],crewActors:[dF,g1],actingCrewId:"g1",participants:[mc]}),"attack").available,true);
  const af=encounterActionDescriptors({state:st,actor:mc,items:[sd],crewActors:[dF,gF],participants:[mc]});
  assert.deepEqual([actOf(af,"attack").available,actOf(af,"switchDriver").available],[false,false]);
  const so=encounterActionDescriptors({state:st,actor:mc,crewActors:[crew("d1",0,tk),g1],participants:[mc]});
  assert.deepEqual([actOf(so,"takeControl").available,actOf(so,"attack").available],[true,true]);
  const sc=carOf("Actor.sc",{crew:mc.system.crew,turnState:{phase:"encR3:1:1",spent:1,substitute:{person:"g1",seat:"front"}}});
  assert.equal(actOf(encounterActionDescriptors({state:st,actor:sc,crewActors:[dOut,gF],participants:[sc]}),"attack").available,false);
  // 2. Truck bed & helicopter rear weapons route to cargoItems, not interiorItems.
  const mag=[{id:"m1",ammunition:{value:10,max:10}}];
  const tVm=vmOf({body:"cabOverEngine",plant:"truckRegular",bed:"box"},[gunItem("bg1",{mount:"rear",spaces:2,magazines:mag,componentArmor:{max:5,value:5,type:"plastic"}})]);
  assert.equal(poolOf(tVm,"interior").contributingItems.some(e=>e.id==="bg1"),false);
  assert.deepEqual([poolOf(tVm,"cargo").used,poolOf(tVm,"cargo").bar.segments.reduce((s,e)=>s+e.spaces,0)],[4,4]);
  const hVm=vmOf({body:"heliStandard",plant:"heliStandard"},[gunItem("hr1",{mount:"rear",spaces:2,magazines:mag,fireInsulated:true}),gunItem("hr2",{mount:"rear",spaces:1})]);
  assert.deepEqual([poolOf(hVm,"cargo").used,poolOf(hVm,"cargo").bar.segments.reduce((s,e)=>s+e.spaces,0)],[4,4]);
  assert.deepEqual([poolOf(hVm,"interior").contributingItems.some(e=>e.id==="hr2"),poolOf(hVm,"interior").contributingItems.find(e=>e.id==="hr1")?.spaces],[false,1]);
  // 3. Sponson hardware counts on hull facing; sponson-mounted weapon stays inside sponson.
  const sp={id:"sp1",name:"Sponson",type:"component",system:{...structuredClone(PRESETS.sponson2.system),mount:"left"}};
  const spL=poolOf(vmOf({body:"midsize",plant:"car3"},[sp,gunItem("smg",{mount:"left",sponson:true,spaces:1})],{mode:"edit",hoveredPreset:PRESETS.cannon}),"facing:left");
  assert.deepEqual([spL.used,spL.statusLabel,spL.contributingItems.map(e=>e.id),spL.dropCompatibility.valid,spL.dropCompatibility.projectedUsed],[2,"2 / 4",["sp1"],false,5]);
  // 4. Controlled-skid warnings trigger for controlledSkid/controlledSwerve, not ordinary bend/swerve.
  for(const kind of ["controlledSkid","controlledSwerve"]) {
    const w=movementWarnings({vehicle:{speed:40,design:{body:"midsize"},turnState:{}},state:st,kind,skid:1}).find(x=>x.code==="controlled-skid");
    assert.deepEqual([w?.skidCost.aimBarred,w?.skidCost.speedLostNextPhase,w?.skidCost.tireDamage],[true,10,2],kind);
  }
  for(const kind of ["bend","swerve"])assert.equal(movementWarnings({vehicle:{speed:40,design:{body:"midsize"},turnState:{}},state:st,kind,skid:1}).some(x=>x.code==="controlled-skid"),false);
  // 5. Truck open-bed armored box attaches sharedCap to turretBack and charges magSpaces + protectedSpace.
  const bt={id:"bt1",name:"Back turret",type:"component",system:{kind:"turret",mount:"turretBack",capacity:2,spaces:2,weight:200,durability:{value:4,max:4}}};
  const bf=gunItem("bf1",{mount:"rear",spaces:6});
  const okDrop=poolOf(vmOf({body:"cabOverEngine",plant:"truckRegular",bed:"open",bedBox:true},[bt,bf],{mode:"edit",hoveredPreset:PRESETS.gun}),"turretBack");
  const badDrop=poolOf(vmOf({body:"cabOverEngine",plant:"truckRegular",bed:"open",bedBox:true},[bt,bf],{mode:"edit",hoveredPreset:gunItem("mgM",{spaces:1,magazines:mag})}),"turretBack");
  assert.deepEqual([okDrop.sharedCap.label,okDrop.dropCompatibility.valid,badDrop.dropCompatibility.valid],["armored box",true,false]);
  assert(badDrop.dropCompatibility.reasons.some(r=>/armored box/i.test(r)));
});
