// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {BODIES,construction} from "../module/rules/construction.mjs";
import {PRESETS} from "../module/data/equipment.mjs";
import {facingLimits} from "../module/rules/facing-limits.mjs";
import {interiorOrderOffered} from "../module/rules/interior-layout.mjs";
import {isBusBody} from "../module/rules/oversized.mjs";
import {CYCLE_PUSH_SPEED} from "../module/rules/cycles-trikes.mjs";
import {availableTo} from "../module/services/obstacle-carrying.mjs";
import {buildVehicleSchematicVM,formatRailBadge,formatSpaceFraction,spaceFractionSpeech} from "../module/sheets/view-models/vehicle-schematic-vm.mjs";
import {CONTROLLED_SKID_COSTS,ENCOUNTER_ACTION_CATALOG,HIDDEN_MOVER_NOTICE,REMOTE_GUIDANCE_CONTROL_REFUSAL,brakeLadderFor,encounterActionDescriptors,movementWarnings,projectParticipantMovement,projectPhaseObligations} from "../module/sheets/view-models/encounter-actions.mjs";

const item=(id,key,extra={})=>{
  const p=structuredClone(PRESETS[key]);
  return {id,name:p.name,type:p.type,system:{...p.system,...extra}};
};

test("facingLimits covers all 67 BODIES and matches family rules",()=>{
  const bodies=Object.keys(BODIES);
  assert.equal(bodies.length,67);
  for(const body of bodies) {
    const res=facingLimits({body});
    assert.equal(res.body,body);
    assert(Object.keys(res.facings).length>=3,body);
  }
  // Cycles: front/rear exempt, sides/top/underbody inapplicable.
  const cycle=facingLimits({body:"cycleMedium"});
  assert.equal(cycle.exempt,true);
  assert.equal(cycle.facings.front.exempt,true);
  assert.equal(cycle.facings.front.limit,null);
  assert.equal(cycle.facings.left.applicable,false);
  assert.equal(cycle.facings.left.limit,0);
  // Personal watercraft: front/rear exempt, underbody inapplicable.
  const wc=facingLimits({body:"watercraftMedium"});
  assert.equal(wc.exempt,true);
  assert.equal(wc.facings.front.exempt,true);
  assert.equal(wc.facings.underbody.applicable,false);
  // Rail dragster front capped at 2 spaces.
  const dragster=facingLimits({body:"dragster"});
  assert.equal(dragster.facings.front.limit,2);
  assert.equal(dragster.facings.rear.limit,5);
  // Ten-wheel truck: bare cab, open bed, open+bedBox, tipper, box bed.
  const bareCab=facingLimits({body:"cabOverEngine",bed:""});
  assert.equal(bareCab.facings.cabBack.applicable,true);
  assert.equal(bareCab.facings.bedFront.applicable,false);
  assert.equal(bareCab.facings.rear.applicable,false);
  const openBed=facingLimits({body:"cabOverEngine",bed:"open",bedBox:false});
  assert.equal(openBed.facings.cabBack.applicable,true);
  assert.equal(openBed.facings.rear.applicable,false);
  const openBox=facingLimits({body:"cabOverEngine",bed:"open",bedBox:true});
  assert.equal(openBox.facings.rear.applicable,true);
  assert.equal(openBox.facings.rear.limit,6);
  const tipper=facingLimits({body:"cabOverEngine",bed:"tipper"});
  assert.equal(tipper.facings.cabBack.applicable,false);
  assert.equal(tipper.facings.topBack.applicable,false);
  assert.equal(tipper.facings.rear.limit,5);
  // 40-foot semi-trailer: no fixed front weapons; flatbed needs bedBox.
  const semiVan=facingLimits({body:"semiVan"});
  assert.equal(semiVan.facings.front.applicable,false);
  assert(semiVan.facings.left.limit>0);
  const semiFlat=facingLimits({body:"semiFlatbed",bedBox:false});
  assert.equal(semiFlat.facings.rear.applicable,false);
  // Helicopter: top blocked by main rotor, 1/3 unfloored on other facings.
  const heli=facingLimits({body:"heliSmall"});
  assert.equal(heli.facings.top.applicable,false);
  assert(Math.abs(heli.facings.front.limit-19/3)<1e-9);
  // Hovercraft: 1/3 unfloored.
  const hover=facingLimits({body:"hoverSmall"});
  assert(Math.abs(hover.facings.front.limit-14/3)<1e-9);
  // Boat twin-hull cuts spaces by 10% rounded up before 1/3 floor.
  const boat=facingLimits({body:"cruiser",twinHull:true,boatTop:"full"});
  assert.equal(boat.spaces,22);
  assert.equal(boat.facings.front.limit,7);
});

test("vehicle-schematic-vm covers all 67 BODIES, 45 interiorOrderOffered, 10-wheel buses, collapse rules and pools",()=>{
  const bodies=Object.keys(BODIES);
  assert.equal(bodies.length,67);
  let offeredCount=0;
  const families=new Set();
  for(const body of bodies) {
    const vm=buildVehicleSchematicVM({vehicle:{system:{design:{body}}}});
    families.add(vm.family);
    if(vm.interiorOrderOffered)offeredCount++;
    assert.equal(vm.interiorOrderOffered,interiorOrderOffered({body}));
    if(isBusBody(body))assert.equal(vm.wheelCount,10,`${body} must have 10 wheels`);
  }
  assert.equal(offeredCount,45);
  assert.equal(families.size,11);

  // Cycle: 2 body facings + centerlineExposed + sidecarArmor sub-board.
  const cycleVm=buildVehicleSchematicVM({
    vehicle:{system:{design:{body:"cycleMedium",sidecar:"lightSidecar",sidecarSide:"right"},sidecar:{attached:false},sidecarArmor:{front:{value:10,max:10}}}},
    items:[]
  });
  assert.deepEqual(cycleVm.facings.map(f=>f.facing),["front","rear"]);
  assert.equal(cycleVm.centerlineExposed,true);
  assert.equal(cycleVm.sidecarBoard.facings.length,6);
  assert.equal(cycleVm.sidecarBoard.statusLabel,"Jettisoned");

  // Truck bed collapse: bare cab (6), open bed (7 + bedBoxArmor), tipper (11, no topBack), box (12).
  assert.equal(buildVehicleSchematicVM({vehicle:{system:{design:{body:"cabOverEngine",bed:""}}}}).facings.length,6);
  const openVm=buildVehicleSchematicVM({vehicle:{system:{design:{body:"cabOverEngine",bed:"open",bedBox:true},bedBoxArmor:{front:{value:12,max:12}}}}});
  assert.equal(openVm.facings.length,7);
  assert.equal(openVm.bedBoxBoard.facings.length,6);
  assert.equal(openVm.bedBoxBoard.weaponLimit,6);
  const tipperVm=buildVehicleSchematicVM({vehicle:{system:{design:{body:"cabOverEngine",bed:"tipper"}}}});
  assert.equal(tipperVm.facings.length,11);
  assert(!tipperVm.facings.some(f=>f.facing==="topBack"));
  assert.equal(buildVehicleSchematicVM({vehicle:{system:{design:{body:"cabOverEngine",bed:"box"}}}}).facings.length,12);
});

test("vehicle-schematic-vm proportional bars, 1/6 ticks, 0-space rails (01-99 / 100+), host gear, turret gunner & drag preview",()=>{
  // Mixed 1/3 + 0.5 triggers 1/6 ticks; pure 0.5 does not.
  const thirdWeapon={id:"w1",name:"Light discharger",type:"weapon",system:{kind:"smoke",mount:"front",spaces:1/3,weight:10,quantity:1}};
  const halfWeapon={id:"w2",name:"Small launcher",type:"weapon",system:{kind:"projectile",mount:"front",spaces:0.5,weight:20,quantity:1,weaponCover:true,ammoEjector:true,magazines:[{id:"m1",ammunition:{value:5,max:5}}]}};
  const gunnerTurret={id:"t1",name:"Gunner turret",type:"component",system:{kind:"turret",capacity:3,manned:true,spaces:2,weight:200,durability:{value:4,max:4}}};
  const zeroItems=Array.from({length:101},(_,i)=>({id:`z${i}`,name:`Fitting ${i+1}`,type:"component",system:{kind:"weaponLink",weight:0}}));
  const rearPlant={id:"rp1",name:"Reserve plant",type:"component",system:{kind:"reservePlant",location:"cargoPlant",spaces:4,weight:300}};

  const vm=buildVehicleSchematicVM({
    vehicle:{system:{design:{body:"van",interiorOrder:"crew-powerPlant-cargo"}}},
    items:[thirdWeapon,halfWeapon,gunnerTurret,rearPlant,...zeroItems],
    mode:"edit",
    hoveredPreset:{name:"Big gun",type:"weapon",system:{kind:"projectile",spaces:20}}
  });
  const frontPool=vm.pools.find(p=>p.poolId==="facing:front");
  assert.equal(frontPool.bar.showSixthTicks,true);
  assert.equal(frontPool.bar.tickStep,1/6);
  assert.equal(frontPool.dropCompatibility.valid,false);
  const turretPool=vm.pools.find(p=>p.poolId==="turret");
  assert.equal(turretPool.limit,1); // 3 - 2 gunner reservation
  assert(turretPool.nonSpaceConstraints.some(c=>/2 turret spaces/.test(c)));
  assert.equal(vm.zeroSpaceRail.length,101);
  assert.equal(vm.zeroSpaceRail[0].badge,"01");
  assert.equal(vm.zeroSpaceRail[98].badge,"99");
  assert.equal(vm.zeroSpaceRail[99].badge,"100");
  assert.equal(vm.zeroSpaceRail[100].badge,"101");
  assert.equal(formatRailBadge(0),"01");
  assert.equal(formatRailBadge(99),"100");
  assert.equal(formatSpaceFraction(1/3),"1/3");
  assert.equal(spaceFractionSpeech(0.5),"half space");
  assert.equal(vm.interiorCrates.at(-1).location,"rearPlant");
  assert.equal(vm.interiorCrates.at(-1).lockedLast,true);
  // Reserve plant in cargoPlant belongs in cargo pool, NOT interior pool.
  assert(!vm.pools.find(p=>p.poolId==="interior").contributingItems.some(e=>e.id==="rp1"));
  assert(vm.pools.find(p=>p.poolId==="cargo").contributingItems.some(e=>e.id==="rp1"));
  const hostEntry=frontPool.contributingItems.find(e=>e.id==="w2");
  assert(hostEntry.hostAttachments.some(a=>a.kind==="weaponCover"));
  assert(hostEntry.hostAttachments.some(a=>a.kind==="magazines"));
  assert(hostEntry.hostAttachments.some(a=>a.kind==="ammoEjector"));
});

test("encounter action timings match gameplay.mjs dispatcher and services verbatim (§2.1)",()=>{
  const gameplaySrc=readFileSync(new URL("../module/services/gameplay.mjs",import.meta.url),"utf8");
  const heliSrc=readFileSync(new URL("../module/services/helicopters.mjs",import.meta.url),"utf8");
  const sunroofSrc=readFileSync(new URL("../module/services/sunroof.mjs",import.meta.url),"utf8");
  const convSrc=readFileSync(new URL("../module/services/convertible-top.mjs",import.meta.url),"utf8");
  const rocketSrc=readFileSync(new URL("../module/services/rocket-boosters.mjs",import.meta.url),"utf8");
  const remoteSrc=readFileSync(new URL("../module/services/remote-ignition.mjs",import.meta.url),"utf8");

  // Verify key before-movement / any / after-movement distinctions directly against source gates.
  assert.equal(ENCOUNTER_ACTION_CATALOG.speed.timing,"before-movement");
  assert.equal(ENCOUNTER_ACTION_CATALOG.sunroofStance.timing,"before-movement");
  assert.equal(ENCOUNTER_ACTION_CATALOG.sunroofHatch.timing,"any");
  assert.equal(ENCOUNTER_ACTION_CATALOG.moveConvertible.timing,"before-movement");
  assert.equal(ENCOUNTER_ACTION_CATALOG.fireRockets.timing,"before-movement");
  assert.equal(ENCOUNTER_ACTION_CATALOG.heliClimb.timing,"before-movement");
  assert.equal(ENCOUNTER_ACTION_CATALOG.heliDescend.timing,"any");
  assert.equal(ENCOUNTER_ACTION_CATALOG.switchStealth.timing,"any");
  assert.equal(ENCOUNTER_ACTION_CATALOG.switchStealth.spendsFiringAction,false);
  assert.equal(ENCOUNTER_ACTION_CATALOG.orderComputerGunner.spendsFiringAction,false);
  assert.equal(ENCOUNTER_ACTION_CATALOG.scanRadar.spendsFiringAction,false);
  assert.equal(ENCOUNTER_ACTION_CATALOG.heliSystemToggle.spendsFiringAction,true);
  assert.equal(ENCOUNTER_ACTION_CATALOG.switchOverdrive.timing,"after-movement");
  assert.equal(ENCOUNTER_ACTION_CATALOG.openBoostBottle.timing,"after-movement");
  assert.equal(ENCOUNTER_ACTION_CATALOG.operateChute.timing,"after-movement");
  assert.equal(ENCOUNTER_ACTION_CATALOG.operateChute.spendsFiringAction,true);
  assert.equal(ENCOUNTER_ACTION_CATALOG.sendIgnition.timing,"after-movement");

  assert.match(sunroofSrc,/if\(state\.movementStarted\)/);
  assert.match(convSrc,/if\(state\.movementStarted\)/);
  assert.match(rocketSrc,/if\(state\.movementStarted\)/);
  assert.match(heliSrc,/if \(mode !== "descend" && state\.movementStarted\)/);
  assert.match(remoteSrc,/assertMovementSettled\(live\)/);
  assert.match(gameplaySrc,/if\(action==="switchOverdrive"\)\{await assertMovementComplete\(state\)/);
  assert.match(gameplaySrc,/if\(action==="openBoostBottle"\)\{await assertMovementComplete\(state\)/);
  assert.match(gameplaySrc,/if\(action==="operateChute"\)[\s\S]{0,160}await assertMovementComplete\(state\)/);
});

test("service-equivalent movement-obligation projection handles towed, carried, helicopter climb, advanced pedestrians, walkCycle and hidden redaction",()=>{
  const state={active:true,id:"enc1",turn:1,phase:1,movementStarted:false};
  const heliFullClimb={
    uuid:"Actor.heli1",name:"Chopper A",type:"vehicle",
    system:{speed:20,turnState:{phase:"enc1:1:1",spent:0,heli:{climbTurn:"enc1:1",climbDeductions:[1,0,0,0,0]}}}
  };
  const heliPartialClimb={
    uuid:"Actor.heli2",name:"Chopper B",type:"vehicle",
    system:{speed:20,turnState:{phase:"enc1:1:1",spent:0,heli:{climbTurn:"enc1:1",climbDeductions:[0.5,0,0,0,0]}}}
  };
  const towedTrailer={uuid:"Actor.tr1",name:"Trailer",type:"vehicle",towed:true,system:{speed:60,turnState:{}}};
  const carriedBike={uuid:"Actor.bk1",name:"Stowed Bike",type:"vehicle",carried:true,system:{speed:60,turnState:{}}};
  const advancedPed={uuid:"Actor.ped0",name:"Already Done",type:"driver",footSpeed:12.5,footAllowance:0.25,system:{onFoot:true,health:{value:3},pedestrian:{encounter:"enc1",stamp:1,phase:"enc1:1:1",spent:0,pace:"run",speed:12.5}}};
  const ped={uuid:"Actor.ped1",name:"Runner",type:"driver",footSpeed:12.5,footAllowance:0.25,system:{onFoot:true,health:{value:3},pedestrian:{encounter:"enc1",stamp:0,phase:"enc1:1:1",spent:0,pace:"run",speed:12.5}}};

  // Full climb deduction + towed + carried + already-advanced pedestrian -> only Runner owes movement!
  const ob1=projectPhaseObligations({state,participants:[heliFullClimb,towedTrailer,carriedBike,advancedPed,ped]});
  assert.equal(projectParticipantMovement(heliFullClimb,state).remaining,0);
  assert.equal(projectParticipantMovement(towedTrailer,state).remaining,0);
  assert.equal(projectParticipantMovement(carriedBike,state).remaining,0);
  assert.equal(projectParticipantMovement(advancedPed,state).remaining,0);
  assert.deepEqual(ob1.movers.map(m=>m.uuid),["Actor.ped1"]);
  assert.equal(ob1.orderRefusalFor("Actor.ped1"),null);
  assert.equal(ob1.orderRefusalFor("Actor.ped1",{speedOverride:CYCLE_PUSH_SPEED,onFootOverride:true}),null);

  // Helicopter with partial climb deduction (1.0 - 0.5 = 0.5 remaining) still blocks both pedestrian and walkCycle.
  const ob2=projectPhaseObligations({state,participants:[heliPartialClimb,ped]});
  assert.equal(projectParticipantMovement(heliPartialClimb,state).remaining,0.5);
  assert.match(ob2.orderRefusalFor("Actor.ped1").message,/Chopper B/);
  assert.match(ob2.orderRefusalFor("Actor.ped1",{speedOverride:CYCLE_PUSH_SPEED,onFootOverride:true}).message,/Chopper B/);

  // Hidden faster participant is never named or placed in non-GM view; generic message only.
  const hiddenCar={uuid:"Actor.hid",name:"Hidden Car",type:"vehicle",hidden:true,system:{speed:60,turnState:{}}};
  const obHidden=projectPhaseObligations({state,participants:[hiddenCar,ped],viewerIsGM:false});
  assert.equal(obHidden.hiddenBlocking,true);
  assert.equal(obHidden.hiddenNotice,HIDDEN_MOVER_NOTICE);
  assert(!obHidden.movers.some(m=>m.uuid==="Actor.hid"));
  assert.equal(obHidden.orderRefusalFor("Actor.ped1").message,HIDDEN_MOVER_NOTICE);
  assert.equal(obHidden.nextPhaseBlocker.reason,HIDDEN_MOVER_NOTICE);
  assert(!JSON.stringify(obHidden.movers).includes("Hidden Car"));
  // GM sees the hidden mover normally.
  const obGM=projectPhaseObligations({state,participants:[hiddenCar,ped],viewerIsGM:true});
  assert.equal(obGM.movers[0].name,"Hidden Car");
});

test("movementWarnings, brakeLadderFor, remote receiver refusals and fail-closed unsupported rules",()=>{
  const state={active:true,id:"e1",turn:1,phase:3,movementStarted:false};
  // 65 mph P3 allowance is 1.5": 0.5" straight first forfeits maneuver; after maneuvered it does not.
  const w1=movementWarnings({vehicle:{speed:65,design:{body:"midsize"},turnState:{phase:"e1:1:3",spent:0,maneuvered:false}},state,kind:"straight",distance:0.5});
  assert(w1.some(w=>w.code==="forfeit-maneuver"));
  const w2=movementWarnings({vehicle:{speed:65,design:{body:"midsize"},turnState:{phase:"e1:1:3",spent:1,maneuvered:true}},state,kind:"straight",distance:0.5});
  assert(!w2.some(w=>w.code==="forfeit-maneuver"));
  // 5 mph straight forfeits pivot; 2.5 mph oversized warns straight; non-oversized 2.5 mph pivot refused.
  assert(movementWarnings({vehicle:{speed:5,design:{body:"midsize"},turnState:{}},state:{...state,phase:1},kind:"straight",distance:0.25}).some(w=>w.code==="forfeit-pivot-5"));
  assert(movementWarnings({vehicle:{speed:2.5,design:{body:"bus30"},turnState:{}},state:{...state,phase:1},kind:"straight",distance:0.25}).some(w=>w.code==="forfeit-pivot-2.5"));
  assert(movementWarnings({vehicle:{speed:2.5,design:{body:"midsize"},turnState:{}},state:{...state,phase:1},kind:"pivot",distance:0}).some(w=>w.code==="oversized-only-pivot"));
  // Controlled skid 1" bars aimed fire and applies 2 tire damage on completion.
  assert.equal(CONTROLLED_SKID_COSTS[1].aimBarred,true);
  assert.equal(CONTROLLED_SKID_COSTS[1].tireDamage,2);
  assert.equal(brakeLadderFor({design:{body:"heliSmall"}}).family,"helicopter");

  // Remote receiver refuses takeControl and switchDriver.
  const driver={id:"d1",uuid:"Actor.d1",type:"driver",system:{health:{value:3},onFoot:false}};
  const receiver={uuid:"Actor.rx",name:"Drone",type:"vehicle",system:{speed:30,acceleration:10,topSpeed:90,design:{body:"midsize"},crew:[{actorId:"d1",role:"driver"}],guidance:{senderId:"s1"},turnState:{}}};
  const desc=encounterActionDescriptors({state,actor:receiver,crewActors:[driver],participants:[receiver]});
  const takeCtrl=desc.actions.find(a=>a.id==="takeControl");
  assert.equal(takeCtrl.available,false);
  assert.equal(takeCtrl.availability.reason,REMOTE_GUIDANCE_CONTROL_REFUSAL);

  // Unsupported rules fail closed.
  const badState={...state,rules:{schemaVersion:99}};
  const blocked=encounterActionDescriptors({state:badState,actor:receiver,crewActors:[driver],participants:[receiver]});
  assert.equal(blocked.status,"unsupported");
  assert(blocked.actions.every(a=>a.available===false));
});

test("pre-review regressions: completed pedestrians, incompatible drops, covered weapon space, exact fractional fit and construction failure",()=>{
  // 1. Exhausted and already-advanced pedestrians cannot be offered movePedestrian.
  const state={active:true,id:"enc9",turn:1,phase:1,movementStarted:false};
  const exhaustedPed={uuid:"Actor.pEx",name:"Exhausted",type:"driver",footSpeed:12.5,footAllowance:0.25,system:{onFoot:true,health:{value:3},pedestrian:{encounter:"enc9",stamp:0,phase:"enc9:1:1",spent:0.25,pace:"run",speed:12.5}}};
  const advancedPed={uuid:"Actor.pAdv",name:"Advanced",type:"driver",footSpeed:12.5,footAllowance:0.25,system:{onFoot:true,health:{value:3},pedestrian:{encounter:"enc9",stamp:1,phase:"enc9:1:1",spent:0,pace:"run",speed:12.5}}};
  assert.equal(encounterActionDescriptors({state,actor:exhaustedPed,participants:[exhaustedPed]}).actions.find(a=>a.id==="movePedestrian").available,false);
  assert.equal(encounterActionDescriptors({state,actor:advancedPed,participants:[advancedPed]}).actions.find(a=>a.id==="movePedestrian").available,false);

  // Behavioral timing gate checks: before-movement locks once movementStarted, after-movement unlocks once movementComplete, spendsFiringAction locks once fired.
  const drv={id:"d1",uuid:"Actor.d1",type:"driver",system:{health:{value:3},onFoot:false,lastFired:""}};
  const car={uuid:"Actor.c1",name:"Car",type:"vehicle",system:{speed:30,acceleration:10,topSpeed:90,design:{body:"midsize"},crew:[{actorId:"d1",role:"driver"}],turnState:{phase:"enc9:1:1",spent:0}}};
  const beforeMove=encounterActionDescriptors({state:{...state,movementStarted:false},actor:car,crewActors:[drv],participants:[car]});
  assert.equal(beforeMove.actions.find(a=>a.id==="speed").available,true);
  assert.equal(beforeMove.actions.find(a=>a.id==="attack").available,false);
  const duringMove=encounterActionDescriptors({state:{...state,movementStarted:true},actor:car,crewActors:[drv],participants:[car]});
  assert.equal(duringMove.actions.find(a=>a.id==="speed").available,false);
  const doneCar={...car,system:{...car.system,turnState:{phase:"enc9:1:1",spent:1}}};
  const afterMove=encounterActionDescriptors({state:{...state,movementStarted:true},actor:doneCar,crewActors:[drv],participants:[doneCar]});
  assert.equal(afterMove.actions.find(a=>a.id==="attack").available,true);
  const firedDrv={...drv,system:{...drv.system,lastFired:"enc9:1"}};
  assert.equal(encounterActionDescriptors({state:{...state,movementStarted:true},actor:doneCar,crewActors:[firedDrv],participants:[doneCar]}).actions.find(a=>a.id==="attack").available,false);

  // 2. Incompatible weapon on rocket-only platform rejected even when spaces fit.
  const rocketPlat={id:"rp",name:"Rocket platform",type:"component",system:{kind:"turret",rocketPlatform:true,capacity:2,spaces:0,weight:50,durability:{value:2,max:2}}};
  const platVm=buildVehicleSchematicVM({
    vehicle:{system:{design:{body:"midsize"}}},
    items:[rocketPlat],
    mode:"edit",
    hoveredPreset:PRESETS.gun
  });
  const platPool=platVm.pools.find(p=>p.poolId==="turret");
  assert.equal(platPool.dropCompatibility.valid,false);
  assert(platPool.dropCompatibility.reasons.some(r=>/rockets that are fired once/i.test(r)));

  // 3. Covered weapon at capacity boundary accounts for installedCover(data).space (>2 covered spaces adds +1 space).
  const coveredGun={name:"Covered cannon",type:"weapon",system:{...structuredClone(PRESETS.gun.system),spaces:3,weaponCover:true}};
  const covVm=buildVehicleSchematicVM({
    vehicle:{system:{design:{body:"midsize"}}}, // spaces=13 => facing limit=4
    items:[{id:"w1",name:"Existing gun",type:"weapon",system:{...structuredClone(PRESETS.gun.system),mount:"front",spaces:1}}],
    mode:"edit",
    hoveredPreset:coveredGun
  });
  const covFront=covVm.pools.find(p=>p.poolId==="facing:front");
  assert.equal(covFront.dropCompatibility.valid,false);
  assert.equal(covFront.dropCompatibility.projectedUsed,5);

  // 4. Exact-fit fractional drop on heliSmall (limit 19/3): 17/3 used + 2/3 added = 19/3 exact fit!
  const fracItems=Array.from({length:17},(_,i)=>({id:`f${i}`,name:`Mini ${i}`,type:"weapon",system:{kind:"smoke",mount:"front",spaces:1/3,weight:5,quantity:1}}));
  const twoThirds={name:"Twin dropper",type:"weapon",system:{kind:"smoke",mount:"front",spaces:2/3,weight:10,quantity:1}};
  const heliVm=buildVehicleSchematicVM({
    vehicle:{system:{design:{body:"heliSmall",plant:"heliSmall"}}},
    items:fracItems,
    mode:"edit",
    hoveredPreset:twoThirds
  });
  const heliFront=heliVm.pools.find(p=>p.poolId==="facing:front");
  assert.equal(heliFront.dropCompatibility.projectedOverage,0);
  assert.equal(heliFront.dropCompatibility.valid,true);

  // 5. Construction failure preserves error, marks totals unavailable, and disables drop previews.
  const badVm=buildVehicleSchematicVM({
    vehicle:{system:{design:{body:"midsize",chassis:"invalidChassis"}}},
    items:[],
    mode:"edit",
    hoveredPreset:PRESETS.gun
  });
  assert.equal(badVm.totals.unavailable,true);
  assert.equal(badVm.totals.valid,false);
  assert.equal(badVm.totals.usedSpaces,null);
  assert(badVm.totals.errors.length>0);
  assert.equal(badVm.pools.find(p=>p.poolId==="interior").dropCompatibility.valid,false);
  assert.equal(badVm.pools.find(p=>p.poolId==="facing:front").dropCompatibility.valid,false);

  // 6. Extended armor on long bodies (leftBack/rightBack) is included in schematic construction totals.
  const busDesign={body:"bus30",plant:"truckRegular",chassis:"standard",suspension:"heavy",tire:"resistant",wheels:10};
  const busArmor={front:{max:20},rear:{max:20},left:{max:15},right:{max:15},top:{max:10},underbody:{max:10},leftBack:{max:25},rightBack:{max:25},topBack:{max:10},underbodyBack:{max:10}};
  const expectedBus=construction({...busDesign,armor:Object.fromEntries(Object.entries(busArmor).map(([k,v])=>[k,v.max]))});
  const busVm=buildVehicleSchematicVM({vehicle:{system:{design:busDesign,armor:busArmor}},items:[]});
  assert.equal(busVm.totals.weight,expectedBus.weight);
  assert.equal(busVm.totals.cost,expectedBus.cost);

  // 7. Armored weapon box enforces shared capacity across facings.
  const fullBoxItems=[{id:"bw1",name:"Heavy rear weapon",type:"weapon",system:{...structuredClone(PRESETS.gun.system),mount:"rear",spaces:6}}];
  const boxVm=buildVehicleSchematicVM({
    vehicle:{system:{design:{body:"cabOverEngine",plant:"truckRegular",bed:"open",bedBox:true}}},
    items:fullBoxItems,
    mode:"edit",
    hoveredPreset:PRESETS.gun
  });
  assert.equal(boxVm.bedBoxBoard.weaponUsed,6);
  const boxUnder=boxVm.pools.find(p=>p.poolId==="facing:underbodyBack");
  assert.equal(boxUnder.dropCompatibility.valid,false);
  assert(boxUnder.dropCompatibility.reasons.some(r=>/armored box/i.test(r)));

  // 8. Omitted participants fails closed for after-movement actions & fire mode; partially moved 5 mph vehicle cannot pivot.
  const omitted=encounterActionDescriptors({state,actor:car,crewActors:[drv]});
  assert.equal(omitted.movementComplete,false);
  assert.equal(omitted.mode,"move");
  assert.equal(omitted.actions.find(a=>a.id==="attack").available,false);
  const slowMoved={uuid:"Actor.s5",name:"SlowCar",type:"vehicle",system:{speed:5,acceleration:10,topSpeed:90,design:{body:"midsize"},crew:[{actorId:"d1",role:"driver"}],turnState:{phase:"enc9:1:1",spent:0.25}}};
  assert.equal(encounterActionDescriptors({state,actor:slowMoved,crewActors:[drv],participants:[slowMoved]}).actions.find(a=>a.id==="pivot").available,false);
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
