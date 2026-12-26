// SPDX-License-Identifier: GPL-3.0-only
// Lift-body drag racer (funny car) and rail dragster rules and workflows
// (issue #28, Track B slice 1; Compendium 1990 pp. 54, 75; Dueltrack 1986 p. 23).
import test,{after,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {BODIES,construction,wheelProfile} from "../module/rules/construction.mjs";
import {
  DRAG_ACCELERATION,DRAG_BODIES,DRAG_BODY_NAMES,DRAG_RACERS_OFFERED,DRAGSTER_FRONT_WEAPON_REFUSAL,
  DRAGSTER_LENGTH,FRONT_SLICK_REFUSAL,FUNNY_CAR_REPAIR_BONUS,SHELL_PHASES,
  dragBodyRow,dragManeuverLimit,dragManeuverRefusal,dragRacerAcceleration,
  dragsterEnginePosition,dragsterTurretBlockedEnd,funnyCarRepairBonus,
  isDragRacer,isDragster,isFunnyCar,isSmallWheel,shellArmorExposed,shellExposed,shellOpen,shellState
} from "../module/rules/drag-racing.mjs";
import {slickHandlingBonus} from "../module/rules/racing-slicks.mjs";
import {terrainHandling,tireHandlingBonus} from "../module/rules/conditions.mjs";
import {counterSize,vehicleArc} from "../module/rules/vehicles.mjs";
import {movementPreview} from "../module/rules/geometry.mjs";
import {planVehicleMove} from "../module/rules/move-plan.mjs";
import {specialManeuver} from "../module/rules/special-movement.mjs";
import {targetSizeModifier} from "../module/rules/target-size.mjs";
import {bodyPlatformCapacity,turretBlockedEnd,turretBlockedMessage} from "../module/rules/turrets.mjs";
import {bodyHeightFeet,LOW_HEIGHT_FT} from "../module/rules/vehicle-heights.mjs";
import {tireSize} from "../module/rules/tire-fit.mjs";
import {tireUnitProfile,purchasedPlantPart} from "../module/rules/purchases.mjs";
import {reopened} from "./support/data-model.mjs";
import {fitStoredTire,removedTireEntry,tireTypeChange} from "../module/rules/tire-change.mjs";
import {maintenanceAttempt} from "../module/rules/maintenance.mjs";
import {PRESETS} from "../module/data/equipment.mjs";
import {fuelTankPart} from "../module/rules/gasoline.mjs";
import {resetGameplay,driver,vehicle,token,command,scene,phases} from "./support/gameplay-fixture.mjs";

// Confirm both bodies stay gated out of BODIES until live verification on #186.
assert.equal(DRAG_RACERS_OFFERED,false);
assert.equal(Object.hasOwn(BODIES,"funnyCar"),false);
assert.equal(Object.hasOwn(BODIES,"dragster"),false);

// Register both bodies for this test process only (matching tests/truck-*.test.mjs).
BODIES.funnyCar=dragBodyRow("funnyCar");
BODIES.dragster=dragBodyRow("dragster");
after(()=>{delete BODIES.funnyCar;delete BODIES.dragster;});

const allowAll=()=>{
  const get=game.settings.get;
  game.settings.get=(scope,key)=>key.startsWith("publication-")?true:get(scope,key);
};
beforeEach(()=>{resetGameplay();allowAll();});

const baseDesign=(body,extra={})=>({
  body,chassis:"standard",suspension:"heavy",plant:"car3",tire:"standard",
  armor:{front:5,rear:5,left:5,right:5,top:2,underbody:2},...extra
});

test("lift-body drag racer and rail dragster carry printed body figures, heights, counter sizes and gating",()=>{
  assert.deepEqual(DRAG_BODIES.funnyCar,[6600,700,4500,20,0,26,13]);
  assert.deepEqual(DRAG_BODIES.dragster,[6200,600,4000,16,0,20,8]);
  assert.equal(isFunnyCar("funnyCar"),true);
  assert.equal(isDragster("dragster"),true);
  assert.equal(isDragRacer("funnyCar"),true);
  assert.equal(isDragRacer("dragster"),true);
  assert.equal(DRAG_BODY_NAMES.funnyCar,"lift-body drag racer");
  assert.equal(DRAG_BODY_NAMES.dragster,"rail dragster");
  assert.equal(bodyHeightFeet("funnyCar"),LOW_HEIGHT_FT);
  assert.equal(bodyHeightFeet("dragster"),LOW_HEIGHT_FT);
  assert.equal(bodyPlatformCapacity("funnyCar"),0);
  assert.equal(bodyPlatformCapacity("dragster"),0);
  // Funny Car uses a 1" x 0.5" car counter; Dragster uses a 1.5" x 0.5" counter.
  assert.deepEqual(counterSize("funnyCar"),{width:0.5,height:1});
  assert.deepEqual(counterSize("dragster"),{width:0.5,height:DRAGSTER_LENGTH/15});
  assert.equal(counterSize("dragster").height,1.5);
  // Wheelguards: allowed on lift-body drag racer, refused on rail dragster.
  const guard={_id:"g1",type:"component",system:{...structuredClone(PRESETS.wheelguard.system),guardCorner:"rear-left",guardConfigured:true}};
  assert.equal(construction(baseDesign("funnyCar",{items:[guard]})).errors.includes("This racing body cannot mount wheel guards."),false);
  assert.ok(construction(baseDesign("dragster",{items:[guard]})).errors.includes("This racing body cannot mount wheel guards."));
  // Driver-only seating, no 6-wheel, no streamlined/lightweight frame.
  for(const body of ["funnyCar","dragster"]) {
    assert.ok(construction(baseDesign(body,{passengers:1})).errors.includes("This racing body seats the driver only."));
    assert.ok(construction(baseDesign(body,{wheels:6})).errors.includes("This body cannot use six wheels."));
    assert.ok(construction(baseDesign(body,{streamlined:true})).errors.includes("A racing body cannot be streamlined."));
    assert.ok(construction(baseDesign(body,{lightFrame:true})).errors.includes("A racing body cannot take a lightweight frame."));
  }
});

test("20 mph/turn base acceleration when power factors strictly exceed twice vehicle weight",()=>{
  assert.equal(dragRacerAcceleration("funnyCar",4001,2000,15),DRAG_ACCELERATION);
  assert.equal(dragRacerAcceleration("dragster",4000,2000,15),15);
  assert.equal(dragRacerAcceleration("formulaOne",5000,2000,15),15);
  // Gas 500 cu in has 9,500 PF; loaded dragster weighs well under 4,750 lb -> 20 mph/turn.
  const tank=fuelTankPart("light",5);
  const fastDragster=construction(baseDesign("dragster",{plant:"gas500",items:[tank]}));
  assert.deepEqual(fastDragster.errors,[]);
  assert.ok(fastDragster.power>2*fastDragster.weight);
  assert.equal(fastDragster.acceleration,20);
  // With supercharger (+5 mph), becomes 25 mph/turn.
  const superDragster=construction(baseDesign("dragster",{plant:"gas500",engineMods:["supercharger"],items:[tank]}));
  assert.deepEqual(superDragster.errors,[]);
  assert.equal(superDragster.acceleration,25);
  // With electric car5 (3,000 PF): 1,500 <= weight <= 3,000 -> 15 mph; weight < 1,500 -> 20 mph.
  const midFunny=construction(baseDesign("funnyCar",{plant:"car5",armor:{front:15,rear:15,left:15,right:15,top:5,underbody:5}}));
  assert.ok(midFunny.power>=midFunny.weight&&midFunny.power<=2*midFunny.weight);
  assert.equal(midFunny.acceleration,15);
  const lightDragster=construction(baseDesign("dragster",{plant:"car6",armor:{front:0,rear:0,left:0,right:0,top:0,underbody:0}}));
  assert.ok(lightDragster.power>2*lightDragster.weight);
  assert.equal(lightDragster.acceleration,20);
});

test("rail dragster mixes motorcycle front tires with car rear tires; both drag racers allow slicks on rear axle only (+1 HC)",()=>{
  assert.equal(isSmallWheel("dragster",0),true);
  assert.equal(isSmallWheel("dragster",1),true);
  assert.equal(isSmallWheel("dragster",2),false);
  assert.equal(isSmallWheel("dragster",3),false);
  assert.equal(tireSize("dragster",0),"cycle");
  assert.equal(tireSize("dragster",2),"dragster");
  // Standard tire: car = 30 lb, cycle = 15 lb. Two front cycle + two rear car = 90 lb.
  const plainDragster=construction(baseDesign("dragster"));
  assert.deepEqual(plainDragster.errors,[]);
  assert.equal(plainDragster.wheelProfiles[0].weight,15);
  assert.equal(plainDragster.wheelProfiles[1].weight,15);
  assert.equal(plainDragster.wheelProfiles[2].weight,30);
  assert.equal(plainDragster.wheelProfiles[3].weight,30);
  assert.equal(plainDragster.handlingClass,5);
  // Rear-only slicks: legal on both drag racers, add +1 HC (p. 54), not a mismatched-axle penalty.
  const rearSlick={tire:"standard",slick:true};
  const slickFunny=construction(baseDesign("funnyCar",{rearTires:rearSlick}));
  assert.deepEqual(slickFunny.errors,[]);
  assert.equal(slickFunny.tireMismatch,false);
  assert.equal(slickFunny.handlingClass,6);
  assert.equal(slickFunny.wheelProfiles[0].weight,30);
  assert.equal(slickFunny.wheelProfiles[2].weight,60);
  assert.equal(slickFunny.wheelProfiles[2].cost,200);
  assert.equal(slickFunny.wheelProfiles[2].dp,5);
  const slickDragster=construction(baseDesign("dragster",{rearTires:rearSlick}));
  assert.deepEqual(slickDragster.errors,[]);
  assert.equal(slickDragster.handlingClass,6);
  // Off-road takes back only the +1 HC granted by one-end slicks.
  assert.equal(tireHandlingBonus({body:"funnyCar",wheels:4,tire:"standard",rearTires:rearSlick}),1);
  assert.equal(terrainHandling({body:"funnyCar",wheels:4,suspension:"heavy",tire:"standard",rearTires:rearSlick},{surface:"offroad"}),-4);
  assert.equal(slickHandlingBonus([{slick:false},{slick:false},{slick:true},{slick:true}]),1);
  assert.equal(slickHandlingBonus([{slick:true},{slick:true},{slick:true},{slick:true}]),2);
  // Front slicks refused in construction, tireUnitProfile, tireTypeChange, and fitStoredTire.
  for(const body of ["funnyCar","dragster"]) {
    assert.ok(construction(baseDesign(body,{slick:true})).errors.includes(FRONT_SLICK_REFUSAL));
    assert.throws(()=>tireUnitProfile(baseDesign(body),{tire:"standard",slick:true},{axle:"front"}),new RegExp(FRONT_SLICK_REFUSAL));
    assert.throws(()=>tireTypeChange(baseDesign(body),[{value:4,max:4},{value:4,max:4},{value:4,max:4},{value:4,max:4}],{tire:"standard",slick:true,axle:"front"}),new RegExp(FRONT_SLICK_REFUSAL));
    assert.throws(()=>tireTypeChange(baseDesign(body),[{value:4,max:4},{value:4,max:4},{value:4,max:4},{value:4,max:4}],{tire:"standard",slick:true,axle:"all"}),new RegExp(FRONT_SLICK_REFUSAL));
    const rearChange=tireTypeChange(baseDesign(body),[{value:4,max:4},{value:4,max:4},{value:4,max:4},{value:4,max:4}],{tire:"standard",slick:true,axle:"rear"});
    assert.equal(rearChange.count,2);
    assert.equal(rearChange.total,400);
  }
  // Stored tire size matching on a dragster: front wheel takes cycle tires, rear wheel takes dragster tires.
  const frontRemoved=removedTireEntry({label:"Tire 1",value:4,max:4},baseDesign("dragster"),"t1","Standard",0);
  const rearRemoved=removedTireEntry({label:"Tire 3",value:4,max:4},baseDesign("dragster"),"t3","Standard",2);
  assert.equal(frontRemoved.tireSpec.cycle,true);
  assert.equal(frontRemoved.tireSpec.size,"cycle");
  assert.equal(frontRemoved.system.weight,wheelProfile({tire:"standard"},true,false).weight);
  assert.equal(rearRemoved.tireSpec.cycle,false);
  assert.equal(rearRemoved.tireSpec.size,"dragster");
  assert.equal(rearRemoved.system.weight,wheelProfile({tire:"standard"},false,false).weight);
  assert.doesNotThrow(()=>fitStoredTire(baseDesign("dragster"),frontRemoved,0,new Set()));
  assert.throws(()=>fitStoredTire(baseDesign("dragster"),frontRemoved,2,new Set()),/wrong size/);
  assert.throws(()=>fitStoredTire(baseDesign("dragster"),rearRemoved,0,new Set()),/wrong size/);
});

test("rail dragster front weapon cap, engine-position turret blocking, target size, and front-inch turning",async()=>{
  // Max 2 spaces in front arc.
  const twoSpaceGun={_id:"w1",type:"weapon",system:{...structuredClone(PRESETS.cannon.system),mount:"front",spaces:2}};
  const oneSpaceGun={_id:"w2",type:"weapon",system:{...structuredClone(PRESETS.gun.system),mount:"front",spaces:1}};
  assert.deepEqual(construction(baseDesign("dragster",{items:[twoSpaceGun]})).errors,[]);
  assert.ok(construction(baseDesign("dragster",{items:[twoSpaceGun,oneSpaceGun]})).errors.includes(DRAGSTER_FRONT_WEAPON_REFUSAL));
  // Turret arc block depends on enginePosition (rear default -> blocks rear; front -> blocks front).
  assert.equal(dragsterEnginePosition({body:"dragster"}),"rear");
  assert.equal(dragsterTurretBlockedEnd({body:"dragster",enginePosition:"rear"}),"rear");
  assert.equal(dragsterTurretBlockedEnd({body:"dragster",enginePosition:"front"}),"front");
  assert.equal(turretBlockedEnd([],{body:"dragster",enginePosition:"rear"},"turret"),"rear");
  assert.equal(turretBlockedEnd([],{body:"dragster",enginePosition:"front"},"turret"),"front");
  assert.match(turretBlockedMessage({body:"dragster",enginePosition:"rear"}),/rear arc/);
  assert.match(turretBlockedMessage({body:"dragster",enginePosition:"front"}),/front arc/);
  const origin={x:10,y:10,rotation:0};
  const ahead={x:10,y:5},behind={x:10,y:15},rightSide={x:15,y:10};
  assert.equal(vehicleArc(origin,ahead,"turret","dragster",{blockedEnd:"rear"}),true);
  assert.equal(vehicleArc(origin,rightSide,"turret","dragster",{blockedEnd:"rear"}),true);
  assert.equal(vehicleArc(origin,behind,"turret","dragster",{blockedEnd:"rear"}),false);
  assert.equal(vehicleArc(origin,ahead,"turret","dragster",{blockedEnd:"front"}),false);
  assert.equal(vehicleArc(origin,behind,"turret","dragster",{blockedEnd:"front"}),true);
  // Target size modifiers: Dragster is +1 side, -1 front/rear; Funny Car uses standard car (-1 front/rear, 0 side).
  assert.equal(targetSizeModifier({body:"dragster",side:"left"}),1);
  assert.equal(targetSizeModifier({body:"dragster",side:"right"}),1);
  assert.equal(targetSizeModifier({body:"dragster",side:"front"}),-1);
  assert.equal(targetSizeModifier({body:"dragster",side:"rear"}),-1);
  assert.equal(targetSizeModifier({body:"funnyCar",side:"left"}),0);
  assert.equal(targetSizeModifier({body:"funnyCar",side:"front"}),-1);
  // Front-inch turning key alignment for 1.5" counter: pivot matches a 1" counter shifted +0.25" forward.
  const dragMove=movementPreview({x:10,y:10,rotation:0},{kind:"bend",distance:1,angle:15,length:1.5,width:0.5});
  const frontInchMove=movementPreview({x:10,y:9.75,rotation:0},{kind:"bend",distance:1,angle:15,length:1,width:0.5});
  const rad=frontInchMove.rotation*Math.PI/180;
  assert.ok(Math.abs(dragMove.x-(frontInchMove.x-Math.sin(rad)*0.25))<1e-9);
  assert.ok(Math.abs(dragMove.y-(frontInchMove.y+Math.cos(rad)*0.25))<1e-9);
  // Built dragster sets plant location to rearPlant when rear-engined, frontPlant when front-engined.
  const pilot=driver("Drag Pilot"),rearCar=vehicle("Rear Rail",pilot);
  Object.assign(rearCar.system.design,baseDesign("dragster",{enginePosition:"rear"}));
  rearCar.system.initialized=false;
  for(const item of [...rearCar.items])rearCar.items.splice(rearCar.items.indexOf(item),1);
  game.actors.push(pilot,rearCar);
  await command("build",rearCar);
  assert.equal(rearCar.items.find(item=>item.system.kind==="plant").system.location,"rearPlant");
  const frontCar=vehicle("Front Rail",pilot);
  Object.assign(frontCar.system.design,baseDesign("dragster",{enginePosition:"front"}));
  frontCar.system.initialized=false;
  for(const item of [...frontCar.items])frontCar.items.splice(frontCar.items.indexOf(item),1);
  game.actors.push(frontCar);
  await command("build",frontCar);
  assert.equal(frontCar.items.find(item=>item.system.kind==="plant").system.location,"frontPlant");
});

test("maneuver restrictions enforce unmodified difficulty caps by speed for both drag racers",()=>{
  // Pure helper checks.
  assert.deepEqual(dragManeuverLimit("dragster",20),{maxDifficulty:1,noBootlegger:true});
  assert.deepEqual(dragManeuverLimit("dragster",15),{maxDifficulty:3,noBootlegger:true});
  assert.deepEqual(dragManeuverLimit("funnyCar",20),{maxDifficulty:3,noBootlegger:true});
  assert.deepEqual(dragManeuverLimit("funnyCar",15),{maxDifficulty:Infinity,noBootlegger:true});
  assert.equal(dragManeuverRefusal("dragster",20,{kind:"bend",baseDifficulty:1}),"");
  assert.match(dragManeuverRefusal("dragster",20,{kind:"bend",baseDifficulty:2}),/above D1/);
  assert.equal(dragManeuverRefusal("dragster",15,{kind:"bend",baseDifficulty:3}),"");
  assert.match(dragManeuverRefusal("dragster",15,{kind:"bend",baseDifficulty:4}),/above D3/);
  assert.equal(dragManeuverRefusal("funnyCar",25,{kind:"bend",baseDifficulty:3}),"");
  assert.match(dragManeuverRefusal("funnyCar",25,{kind:"bend",baseDifficulty:4}),/above D3/);
  assert.equal(dragManeuverRefusal("funnyCar",15,{kind:"bend",baseDifficulty:6}),"");
  assert.match(dragManeuverRefusal("funnyCar",15,{kind:"bootlegger",baseDifficulty:7}),/bootlegger/);
  // Bootlegger blocked in specialManeuver.
  assert.throws(()=>specialManeuver({kind:"bootlegger",speed:25,turnStartSpeed:25,body:"funnyCar",angle:90}),/bootlegger/);
  assert.throws(()=>specialManeuver({kind:"bootlegger",speed:25,turnStartSpeed:25,body:"dragster",angle:90}),/bootlegger/);
  // Integration through planVehicleMove:
  const moveInput=(body,speed,extra={})=>({
    speed,body,phase:1,stamp:1,
    local:{spent:0,maneuvered:false,turnStartSpeed:speed},
    geometry:{pose:{x:10,y:10,rotation:0},length:body==="dragster"?1.5:1,width:0.5,scale:100},
    conditions:{surface:"paved",weather:"dry",bank:"flat"},...extra
  });
  // Dragster at 20 mph: 15° bend (D1) allowed even on gravel (+D1 modified), 30° bend (D2) refused, T-stop (D2) refused.
  assert.ok(planVehicleMove(moveInput("dragster",20,{conditions:{surface:"gravel",weather:"dry",bank:"flat"}}),{kind:"bend",angle:15,distance:1}).difficulty>=2);
  assert.throws(()=>planVehicleMove(moveInput("dragster",20),{kind:"bend",angle:30,distance:1}),/above D1/);
  assert.throws(()=>planVehicleMove(moveInput("dragster",20),{kind:"tStop",angle:90,distance:1}),/above D1/);
  // Dragster at 15 mph: 45° bend (D3) allowed, 60° bend (D4) refused.
  assert.ok(planVehicleMove(moveInput("dragster",15),{kind:"bend",angle:45,distance:1}));
  assert.throws(()=>planVehicleMove(moveInput("dragster",15),{kind:"bend",angle:60,distance:1}),/above D3/);
  // Funny Car at 30 mph: 45° bend (D3) and T-stop (D3) allowed; at 35 mph T-stop (D4) refused; at 15 mph 90° bend (D6) allowed.
  assert.ok(planVehicleMove(moveInput("funnyCar",30),{kind:"bend",angle:45,distance:1}));
  assert.ok(planVehicleMove(moveInput("funnyCar",30),{kind:"tStop",angle:90,distance:1}));
  assert.throws(()=>planVehicleMove(moveInput("funnyCar",35),{kind:"tStop",angle:90,distance:1}),/above D3/);
  assert.ok(planVehicleMove(moveInput("funnyCar",15),{kind:"bend",angle:90,distance:1}));
});

test("lift-body drag racer hinged body shell takes 5 seconds, exposes front/side armor without destroying it, gates exit, and grants +1 to mechanic repairs",async()=>{
  assert.equal(FUNNY_CAR_REPAIR_BONUS,1);
  assert.equal(funnyCarRepairBonus("funnyCar"),1);
  assert.equal(funnyCarRepairBonus("dragster"),0);
  assert.equal(maintenanceAttempt({skill:1,difficulty:"medium",tools:"basic",dice:8,bonus:1}).success,true);
  assert.equal(maintenanceAttempt({skill:1,difficulty:"medium",tools:"basic",dice:8,bonus:0}).success,false);
  // Pure shell state helpers.
  assert.equal(shellState({}),"closed");
  assert.equal(shellOpen({shell:"open"}),true);
  assert.equal(shellExposed({shell:"raising"}),true);
  assert.equal(shellArmorExposed("funnyCar",{shell:"raising"},"front"),true);
  assert.equal(shellArmorExposed("funnyCar",{shell:"raising"},"left"),true);
  assert.equal(shellArmorExposed("funnyCar",{shell:"raising"},"right"),true);
  assert.equal(shellArmorExposed("funnyCar",{shell:"raising"},"rear"),false);
  assert.equal(shellArmorExposed("funnyCar",{shell:"closed"},"front"),false);

  canvas.scene=scene;
  const pilot=driver("Shell Driver"),attacker=driver("Shooter");
  pilot.system.mechanic=1;
  const funny=vehicle("Flip Top",pilot),foe=vehicle("Foe",attacker);
  Object.assign(funny.system.design,baseDesign("funnyCar",{plant:"gas350",rearTires:{tire:"standard",slick:true}}));
  funny.system.initialized=false;
  for(const item of [...funny.items])funny.items.splice(funny.items.indexOf(item),1);
  await funny.createEmbeddedDocuments("Item",[fuelTankPart("light",5),structuredClone(PRESETS.gun)]);
  for(const face of ["front","rear","left","right"])funny.system.armor[face]={value:15,max:15,metal:0,metalMax:0};
  funny.system.service={fundsBase:5000,ledger:{},ledgerVersion:1,minutes:0,log:[],salvaged:[]};
  game.actors.push(pilot,attacker,funny,foe);
  const funnyTok=token(funny,1000,1000,0),foeTok=token(foe,1000,700,180);
  await command("build",funny);
  await command("build",foe);

  // Between encounters: +1 repair roll bonus works on weapon repair and engine fault repair (2d6=8 + 1 = 9 >= 9 Medium for Mechanic +1 basic tools).
  const gun=funny.items.find(item=>item.type==="weapon");
  gun.system.durability.value=gun.system.durability.max-1;
  const savedRoll=globalThis.Roll;
  globalThis.Roll=class{constructor(formula){this.formula=formula;}async evaluate(){this.total=8;this.dice=[{results:[{result:4,active:true},{result:4,active:true}]}];return this;}};
  try {
    const rep=await command("service",funny,{operation:"repair",target:gun.id,person:pilot.id,tools:"basic"});
    assert.match(rep,/succeeded; 9 against 9/);
    // Engine fault repair also receives +1 (wearTenMinutes is Medium -> 9).
    const engine=funny.items.find(item=>item.system.kind==="plant");
    engine.system.gas.faults=[{key:"wearTenMinutes",ran:0}];
    const faultRep=await command("service",funny,{operation:"repairFault",target:engine.id,fault:"wearTenMinutes",person:pilot.id,tools:"basic"});
    assert.match(faultRep,/succeeded; 9 against 9/);
  } finally {globalThis.Roll=savedRoll;}

  // In encounter: start stationary, cannot disembark or jump with shell closed.
  await command("start");
  funny.system.speed=0;
  await assert.rejects(command("disembark",pilot,{targetUuid:funnyTok.uuid,side:"left"}),/Raise the body shell/);
  funny.system.speed=20;
  await assert.rejects(command("jumpFromVehicle",pilot,{targetUuid:funnyTok.uuid,side:"left"}),/Raise the body shell/);
  funny.system.speed=0;

  // Raise body shell: takes 25 phases (5 seconds) and immediately exposes front & side armor.
  const raiseReport=await command("door",pilot,{targetUuid:funnyTok.uuid,side:"left",open:true});
  assert.match(raiseReport,new RegExp(`raising body shell.*${SHELL_PHASES} phases`));
  assert.equal(funny.system.doors.shell,"raising");

  // While raising, front damage bypasses the 15 front armor without reducing it!
  const beforeFront=funny.system.armor.front.value;
  const frontDamage=await command("damage",funny,{side:"front",amount:3});
  assert.match(frontDamage,/armor absorbed 0; 3 penetrated; lifted body shell \(no front armor\)/);
  assert.equal(funny.system.armor.front.value,beforeFront);
  // Rear armor STILL protects while the shell is raised/raising!
  const rearDamage=await command("damage",funny,{side:"rear",amount:3});
  assert.match(rearDamage,/armor absorbed 3; 0 penetrated/);
  assert.equal(funny.system.armor.rear.value,12);

  // Advance 25 phases: shell finishes raising -> "open", driver can now disembark!
  await phases(SHELL_PHASES);
  assert.equal(funny.system.doors.shell,"open");
  const exitStart=await command("disembark",pilot,{targetUuid:funnyTok.uuid,side:"left"});
  assert.match(exitStart,/leaving seat/);
  await phases(5);
  assert.equal(pilot.system.onFoot,true);

  // Driver outside lowers the body shell (25 phases); once lowered, front armor protects again!
  const lowerStart=await command("door",pilot,{targetUuid:funnyTok.uuid,side:"left",open:false});
  assert.match(lowerStart,/lowering body shell/);
  assert.equal(funny.system.doors.shell,"lowering");
  // While lowering, side armor is still bypassed.
  const leftBefore=funny.system.armor.left.value;
  const leftDuringLower=await command("damage",funny,{side:"left",amount:2});
  assert.match(leftDuringLower,/armor absorbed 0; 2 penetrated; lifted body shell \(no left armor\)/);
  assert.equal(funny.system.armor.left.value,leftBefore);
  // Finish lowering -> closed, front armor protects again!
  await phases(SHELL_PHASES);
  assert.equal(funny.system.doors.shell,"closed");
  const frontBeforeClosedHit=funny.system.armor.front.value;
  assert.ok(frontBeforeClosedHit>=4);
  const frontClosed=await command("damage",funny,{side:"front",amount:4});
  assert.match(frontClosed,/armor absorbed 4; 0 penetrated/);
  assert.equal(funny.system.armor.front.value,frontBeforeClosedHit-4);
  void foeTok;
});

test("pre-review regressions: dragster all-axle refit, rear plant purchase, one-end slick on midsize, data-model round-trip, and shell rollback",async()=>{
  // 1. Non-slick axle:"all" tire change on a rail dragster profiles front as cycle weight and rear as car weight.
  const allChange=tireTypeChange(baseDesign("dragster"),[{value:4,max:4},{value:4,max:4},{value:4,max:4},{value:4,max:4}],{tire:"reinforced",steelbelt:true,axle:"all"});
  assert.equal(allChange.count,4);
  assert.equal(allChange.units.length,4);
  assert.equal(allChange.units[0].weight,wheelProfile({tire:"reinforced",steelbelt:true},true,false).weight);
  assert.equal(allChange.units[1].weight,wheelProfile({tire:"reinforced",steelbelt:true},true,false).weight);
  assert.equal(allChange.units[2].weight,wheelProfile({tire:"reinforced",steelbelt:true},false,false).weight);
  assert.equal(allChange.units[3].weight,wheelProfile({tire:"reinforced",steelbelt:true},false,false).weight);
  assert.equal(allChange.total,4*150);
  // 2. Replacement plant purchase for a rear-engined dragster preserves rearPlant location.
  assert.equal(purchasedPlantPart(baseDesign("dragster",{enginePosition:"rear"}),"car3").system.location,"rearPlant");
  assert.equal(purchasedPlantPart(baseDesign("dragster",{enginePosition:"front"}),"car3").system.location,"frontPlant");
  // 3. One-end racing slicks on an ordinary midsize car add +1 HC (p. 54) and lose -1 off-road.
  const midPlain=construction(baseDesign("midsize"));
  const midRearSlick=construction(baseDesign("midsize",{rearTires:{tire:"standard",slick:true}}));
  assert.equal(midRearSlick.handlingClass,midPlain.handlingClass+1);
  assert.equal(terrainHandling({body:"midsize",wheels:4,suspension:"heavy",tire:"standard",rearTires:{tire:"standard",slick:true}},{surface:"offroad"}),-4);
  // 4. Data-model round-trip preserves design.enginePosition, doors.shell, and boarding.shell.
  const reopenedVehicle=await reopened("vehicle",{design:{body:"dragster",enginePosition:"front"},doors:{shell:"raising"}});
  assert.equal(reopenedVehicle.design.enginePosition,"front");
  assert.equal(reopenedVehicle.doors.shell,"raising");
  const reopenedDriver=await reopened("driver",{boarding:{action:"door",shell:true,open:true}});
  assert.equal(reopenedDriver.boarding.shell,true);
  // 5. If person.update fails while starting a shell raise, vehicle.system.doors.shell rolls back to closed.
  canvas.scene=scene;
  const pilot=driver("Rollback Pilot"),funny=vehicle("Rollback Car",pilot);
  Object.assign(funny.system.design,baseDesign("funnyCar"));
  funny.system.initialized=false;
  for(const item of [...funny.items])funny.items.splice(funny.items.indexOf(item),1);
  game.actors.push(pilot,funny);
  const tok=token(funny,1000,1000,0);
  await command("build",funny);
  await command("start");
  funny.system.speed=0;
  const origUpdate=pilot.update.bind(pilot);
  pilot.update=async()=>{throw new Error("simulated person write failure");};
  await assert.rejects(command("door",pilot,{targetUuid:tok.uuid,side:"left",open:true}),/simulated person write failure/);
  pilot.update=origUpdate;
  assert.equal(funny.system.doors.shell,"closed");
});
