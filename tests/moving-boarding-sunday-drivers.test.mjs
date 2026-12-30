// SPDX-License-Identifier: GPL-3.0-only
// Compendium, second edition (1990), pp. 45-46 (moving-vehicle climbing/rooftop
// riding) and Sunday Drivers, second edition (1982), pp. 11-12 (hidden movement
// on foot and faster out-of-contact turns) (#27).
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {
  climbMovingTarget,climbMovingCheck,dropOntoMovingTarget,dropOntoMovingCheck,
  vehicleToVehicleMode,beingNoticedChance,beingNoticedCheck,
  canMoveAtopVehicle,rooftopMoveCheck,rooftopHazardStayOnTarget,rooftopHazardStayOnCheck,
  rooftopWeaponAttackCheck,swingDownCheck
} from "../module/rules/moving-boarding.mjs";
import {
  evaluateHiddenFoot,planOutOfContactFastForward,SUNDAY_DRIVERS_PUBLICATION
} from "../module/rules/sunday-drivers-gm.mjs";
import {publicationSettingKey} from "../module/rules/publications.mjs";
import {resetGameplay,scene,driver,vehicle,token,command,saved,RegionDocument} from "./support/gameplay-fixture.mjs";
import {actorTemplateFiles,driverTemplates} from "./support/driver-templates.mjs";

const COMP="compendium-2e-1990";
const SD=SUNDAY_DRIVERS_PUBLICATION;
const allow=(...books)=>{
  const set=new Set(books.length?books:[COMP]);
  const get=game.settings.get;
  game.settings.get=(scope,key)=>[...set].some(id=>key===publicationSettingKey(id))?true:get(scope,key);
};
const sequenceRoll=values=>{
  let index=0;
  globalThis.Roll=class{
    constructor(formula){this.formula=formula;}
    async evaluate(){
      const next=values[Math.min(index++,values.length-1)];
      if(Array.isArray(next)) {
        this.total=next.reduce((a,b)=>a+b,0);
        this.dice=[{results:next.map(result=>({result,active:true}))}];
      } else {
        const m=/^(\d+)d(\d+)([+-]\d+)?$/.exec(this.formula);
        const count=m?Number(m[1]):1,mod=Number(m?.[3]??0);
        const arr=count===2?[Math.floor(next/2),next-Math.floor(next/2)]:Array(count).fill(next);
        this.total=arr.reduce((a,b)=>a+b,0)+mod;
        this.dice=[{results:arr.map(result=>({result,active:true}))}];
      }
      return this;
    }
  };
};
const funded=(dollars,skills=[])=>({general:10,fundsBase:dollars,ledger:{},ledgerVersion:1,prestige:0,months:12,skillPoints:[],skills,log:[]});

beforeEach(resetGameplay);

async function friendlyTraffic(speed=200) {
  allow(SD);
  const a=driver("A"),b=driver("B"),first=vehicle("First",a),second=vehicle("Second",b);
  first.system.speed=speed;
  second.system.speed=0;
  game.actors.push(a,b,first,second);
  const moving=token(first,600,800,0),other=token(second,600,600,0);
  moving.disposition=other.disposition=1;
  canvas.scene=scene;
  await command("start");
  return {moving,other,advance:()=>command("fastForwardOutOfContact",first,{maxTurns:1})};
}

test("fast-forward stops before sweeping through a parked or approaching friendly car",async()=>{
  const {moving,other,advance}=await friendlyTraffic();
  await assert.rejects(advance(),/First reaches Second/);
  other.y=200;
  other.rotation=180;
  other.actor.system.speed=200;
  await assert.rejects(advance(),/First reaches Second/);
  assert.deepEqual([moving.y,other.y,saved.turn,saved.phase],[800,200,1,1]);
  // Same lane and speed, two inches apart. Their paths overlap at different times.
  moving.y=2800;
  other.y=2600;
  other.rotation=0;
  await advance();
  assert.equal(moving.y,800);
  assert.equal(other.y,600);
});

test("fast-forward leaves a guided missile, its target and the clock untouched",async()=>{
  const {moving,advance}=await friendlyTraffic(10);
  saved.missiles=[{id:"in-flight",target:moving.uuid}];
  await assert.rejects(advance(),/missile/i);
  assert.deepEqual([moving.y,saved.turn,saved.phase,saved.missiles[0].id],[800,1,1,"in-flight"]);
});

async function elevatedDrop(dice) {
  allow();
  const rider=driver("Rider"),pilot=driver("Pilot"),bus=vehicle("Bus",pilot);
  bus.system.design.body="bus30";
  bus.system.speed=10;
  game.actors.push(rider,pilot,bus);
  const host=token(bus,200,200,0),foot=token(rider,225,375,0);
  host.height=2;
  host.elevation=3;
  foot.width=foot.height=0.25;
  foot.elevation=20;
  foot.level="upperLevel000001";
  canvas.scene=scene;
  await command("start");
  sequenceRoll([dice,1]);
  const report=await command("boardMovingVehicle",rider,{mode:"drop",targetUuid:host.uuid});
  return {foot,host,rider,report};
}

test("a missed drop lands prone behind the vehicle on its road surface",async()=>{
  const {rider,foot,host,report}=await elevatedDrop([1,1]);
  assert.match(report,/failed drop/);
  assert.doesNotMatch(report,/GM places/);
  assert.equal(rider.system.pedestrian.prone,true);
  assert.equal(rider.system.pedestrian.climb,null);
  assert.equal(foot.y,400);
  assert.equal(foot.elevation,host.elevation);
  assert.equal(foot.level,host.level);
});

test("a drop near the rear corner of a bus preserves the actual roof square",async()=>{
  const {rider,foot,host,report}=await elevatedDrop([6,6]);
  assert.match(report,/boarded top/);
  const {forward,right}=rider.system.pedestrian.climb.roof;
  assert.deepEqual([forward,right],[-0.875,0.125]);
  assert.deepEqual([foot.x,foot.y,foot.elevation,foot.level],[225,375,host.elevation,host.level]);
});

test("ordinary personal fire waits the full five phases after boarding",async()=>{
  allow();
  const rider=driver("Rider"),pilot=driver("Pilot"),truck=vehicle("Truck",pilot);
  game.actors.push(rider,pilot,truck);
  await command("setupPersonal",rider,{preset:"heavyPistol"});
  const pistol=rider.items.at(-1);
  token(rider,200,200,0);
  const host=token(truck,250,200,0);
  canvas.scene=scene;
  await command("start");
  sequenceRoll([[3,3],2]);
  await command("boardMovingVehicle",rider,{mode:"climb",targetUuid:host.uuid});
  const fire=()=>command("personalAttack",rider,{itemId:pistol.id,targetUuid:host.uuid,modifier:0});
  await assert.rejects(fire(),/Finish boarding/);
  await assert.rejects(command("dropProne",rider),/Finish reaching the top/);
  for(let i=0;i<4;i++)await command("next");
  await assert.rejects(fire(),/Finish boarding/);
  await command("next");
  await fire();
});

test("Moving-vehicle climbing, dropping, being noticed, moving atop, attacking weapons, swinging down, and hazard stay-on (pp. 45-46)",async()=>{
  // Climb table + non-cumulative shifts + Acrobatics bonus
  assert.equal(climbMovingTarget(10).automatic,true);
  assert.equal(climbMovingTarget(15).target,4);
  assert.equal(climbMovingTarget(20).target,5);
  assert.equal(climbMovingTarget(25).target,7);
  assert.equal(climbMovingTarget(30).target,9);
  assert.equal(climbMovingTarget(35).target,10);
  assert.equal(climbMovingTarget(40).target,11);
  assert.equal(climbMovingTarget(45).impossible,true);
  // Tractor from side uses +15 (worst), NOT +20
  assert.equal(climbMovingCheck({speed:20,body:"tractorCabover",fromSide:true,dice:10}).target,10);
  assert.equal(climbMovingCheck({speed:20,body:"tractorCabover",fromSide:false,dice:7}).target,7);
  assert.equal(climbMovingCheck({speed:25,body:"midsize",acrobaticsLevel:2,dice:5}).success,true,"5 + 2 Acrobatics = 7 >= 7");

  // Drop targets + tractor double failure damage
  assert.deepEqual(dropOntoMovingTarget({body:"bus30"}),{target:4,doubleFailureDamage:false});
  assert.deepEqual(dropOntoMovingTarget({body:"tractorCabover"}),{target:5,doubleFailureDamage:true});
  assert.deepEqual(dropOntoMovingTarget({body:"semiTanker"}),{target:6,doubleFailureDamage:false});
  assert.deepEqual(dropOntoMovingTarget({body:"pickup"}),{target:6,doubleFailureDamage:false});
  assert.deepEqual(dropOntoMovingTarget({body:"midsize"}),{target:7,doubleFailureDamage:false});
  assert.deepEqual(dropOntoMovingTarget({body:"subcompact"}),{target:8,doubleFailureDamage:false});
  assert.equal(dropOntoMovingCheck({body:"tractorCabover",speed:30,dice:4}).failureImpact.doubleDamage,true);

  // Vehicle-to-vehicle gap classification & Acrobatics jump reach
  assert.equal(vehicleToVehicleMode(0.25).mode,"climb");
  assert.equal(vehicleToVehicleMode(0.5).mode,"drop");
  assert.equal(vehicleToVehicleMode(0.75).mode,"tooFar");
  assert.equal(vehicleToVehicleMode(0.75,{acrobaticsLevel:2}).mode,"drop");

  // Being noticed chances
  assert.equal(beingNoticedChance({body:"bus30",occupied:true}),5);
  assert.equal(beingNoticedChance({body:"semiVan",occupied:false,hitchedOccupiedTractor:true}),3);
  assert.equal(beingNoticedChance({body:"midsize",occupied:true}),6);
  assert.equal(beingNoticedChance({body:"midsize",occupied:false}),0);
  assert.equal(beingNoticedCheck({body:"bus30",occupied:true,dieRoll:6}).noticed,false);

  // Rooftop movement & hazard stay-on & weapon attack & swing down
  assert.equal(canMoveAtopVehicle("pickup"),true);
  assert.equal(canMoveAtopVehicle("midsize"),false);
  assert.equal(rooftopMoveCheck({squaresPerTurn:1,phase:5}).automatic,true);
  assert.throws(()=>rooftopMoveCheck({squaresPerTurn:1,phase:1}),/phase 5/);
  assert.equal(rooftopMoveCheck({squaresPerTurn:2,phase:1,dice:4}).success,true);
  assert.equal(rooftopMoveCheck({squaresPerTurn:3,phase:3,dice:5}).success,false);
  assert.equal(rooftopHazardStayOnTarget(50),8);
  assert.equal(rooftopHazardStayOnCheck({speed:50,hazard:1,maneuver:2}).required,false);
  assert.equal(rooftopHazardStayOnCheck({speed:50,hazard:2,dice:8}).success,true);
  assert.equal(rooftopHazardStayOnCheck({speed:50,maneuver:3,dice:7}).success,false);
  assert.deepEqual(rooftopWeaponAttackCheck({bypassDie:3}),{hit:true,damage:1,bypassDie:3,bypassesArmor:true});
  assert.deepEqual(rooftopWeaponAttackCheck({bypassDie:4}),{hit:true,damage:1,bypassDie:4,bypassesArmor:false});
  assert.equal(swingDownCheck({speed:10,body:"pickup"}).automatic,true);

  // Classic-only refuses boardMovingVehicle
  const classicClimber=driver("ClassicClimber"),classicPilot=driver("ClassicPilot");
  const classicTruck=vehicle("Classic Pickup",classicPilot);
  classicTruck.system.design.body="pickup";
  game.actors.push(classicClimber,classicPilot,classicTruck);
  token(classicClimber,225,200,0);
  const classicTruckTok=token(classicTruck,250,200,0);
  canvas.scene=scene;
  await command("start");
  await assert.rejects(command("boardMovingVehicle",classicClimber,{mode:"climb",targetUuid:classicTruckTok.uuid}),/which this world does not allow/);

  // Service end-to-end: climb onto moving pickup, wait 1s, move on top, attack weapon, hazard stay-on, swing down
  resetGameplay();
  allow();
  const climber=driver("Climber"),pilot=driver("TruckDriver");
  climber.system.campaign=funded(0,[{key:"acrobatics",level:2}]);
  const truck=vehicle("Cargo Pickup",pilot);
  truck.system.design.body="pickup";
  truck.system.speed=20;
  game.actors.push(climber,pilot,truck);
  await command("preset",truck,{preset:"gun",mount:"front"});
  const gun=truck.items.contents.find(i=>i.type==="weapon");
  token(climber,225,200,0);
  const truckTok=token(truck,250,200,0);
  canvas.scene=scene;
  await command("start");
  sequenceRoll([[3,3]]); // 6 + 2 Acrobatics = 8 >= 5 (20 mph); noticed auto (occupied pickup)
  const climbed=await command("boardMovingVehicle",climber,{mode:"climb",targetUuid:truckTok.uuid});
  assert.match(climbed,/boarded top of Cargo Pickup/);
  assert.equal(climber.system.pedestrian.climb.roof.vehicle,truckTok.uuid);

  // Refused moving on top, attacking weapon, and swinging down before 1s (5 phases) stand-up delay finishes
  await assert.rejects(command("boardMovingVehicle",climber,{mode:"moveOnTop",squaresPerTurn:1,dForward:1}),/Finish reaching the top/);
  await assert.rejects(command("boardMovingVehicle",climber,{mode:"attackWeapon",targetItemId:gun.id,side:"front"}),/Finish reaching the top/);
  await assert.rejects(command("boardMovingVehicle",climber,{mode:"swingDown"}),/Finish reaching the top/);
  // Advance to Turn 2 Phase 5 (9 phases: T1P2,P3,P4,P5, T2P1,P2,P3,P4,P5)
  truck.system.speed=0;
  for(let i=0;i<9;i++)await command("next");
  truck.system.speed=20;

  // Phase 5: safe 1 sq/turn move on top of pickup bed; second move in same phase is refused!
  const moved=await command("boardMovingVehicle",climber,{mode:"moveOnTop",squaresPerTurn:1,dForward:1});
  assert.match(moved,/moved on top of Cargo Pickup \(safe/);
  await assert.rejects(command("boardMovingVehicle",climber,{mode:"moveOnTop",squaresPerTurn:1,dForward:1}),/Already moved on top/);

  // Attack front weapon from on top -> 1d6=2 bypasses armor and queues direct weapon hit!
  sequenceRoll([2]);
  const atk=await command("boardMovingVehicle",climber,{mode:"attackWeapon",targetItemId:gun.id,side:"front"});
  assert.match(atk,/bypasses armor to hit weapon directly/);
  assert.equal(saved.pending.at(-1).directItemId,gun.id);

  // Hazard stay-on check at 50 mph with D2 hazard: roll 8 >= 8 stays on
  truck.system.speed=50;
  sequenceRoll([[4,4]]);
  const stay=await command("boardMovingVehicle",climber,{mode:"hazardCheck",hazard:2});
  assert.match(stay,/stays aboard Cargo Pickup/);

  // Swing down at 10 mph -> automatic success without injury
  truck.system.speed=10;
  const down=await command("boardMovingVehicle",climber,{mode:"swingDown"});
  assert.match(down,/swung down from Cargo Pickup.*without injury/);
  assert.equal(climber.system.pedestrian.climb,null);

  // Drop onto moving vehicle requires elevation above vehicle roof AND being within drop reach;
  // advance 1 turn first since swingDown ended this turn's boarding actions
  truck.system.speed=0;
  sequenceRoll([3]);
  for(let i=0;i<5;i++)await command("next");
  truck.system.speed=20;
  await assert.rejects(command("boardMovingVehicle",climber,{mode:"drop",targetUuid:truckTok.uuid}),/elevated position above its roof/);
  const climberTok=scene.tokens.contents.find(t=>t.actor?.uuid===climber.uuid);
  climberTok.elevation=20;climberTok.x=800; // elevated, but too far away (>0.75" + 0.25" Acrobatics)
  await assert.rejects(command("boardMovingVehicle",climber,{mode:"drop",targetUuid:truckTok.uuid}),/within .* of the vehicle footprint/);

  // Pre-review P2 regressions:
  // 1) Elevated pedestrian cannot bypass drop table via climb mode!
  climberTok.x=250;climberTok.y=200; // adjacent horizontally, but 20 ft up!
  await assert.rejects(command("boardMovingVehicle",climber,{mode:"climb",targetUuid:truckTok.uuid}),/ground level; use drop mode/);
  // 2) Drop failure onto tractor applies double impact damage, marks prone/stoppedTurn, and refuses immediate retry!
  const rigDriver=driver("RigDriver");
  const tractor=vehicle("Cabover",rigDriver);
  tractor.system.design.body="tractorCabover";tractor.system.speed=30;
  game.actors.push(rigDriver,tractor);
  const tractorTok=token(tractor,250,200,0);
  saved.participants.push(tractor.uuid);
  climber.system.health.value=6;climber.system.health.max=6;
  sequenceRoll([[1,1],[1]]); // 2d6=2 fails drop vs 5; failure impact doubled by tractor (leaves climber conscious so retry guard is exercised)
  const dropFail=await command("boardMovingVehicle",climber,{mode:"drop",targetUuid:tractorTok.uuid});
  assert.match(dropFail,/failed drop onto Cabover.*x2 \(tractor\)/);
  assert.equal(climber.system.pedestrian.prone,true);
  await assert.rejects(command("boardMovingVehicle",climber,{mode:"drop",targetUuid:tractorTok.uuid}),/cannot attempt boarding|already moved or attempted boarding/);
  // 3) Impossible >=45 mph climb is refused without rolling or taking fall damage!
  climber.system.pedestrian={pace:"stationary"};climber.system.health.value=3;climber.system.medical={};
  climberTok.elevation=0;climberTok.x=225;climberTok.y=200;
  tractor.system.speed=45;
  await assert.rejects(command("boardMovingVehicle",climber,{mode:"climb",targetUuid:tractorTok.uuid}),/impossible \(45 mph or faster\)/);
  assert.equal(climber.system.health.value,3);
  // 4) moveOnTop validates phase & direction BEFORE rolling so invalid phase/zero direction never falls off!
  climber.system.pedestrian={pace:"stationary",prone:true,climb:{encounter:saved.id,region:`roof:${truckTok.uuid}`,name:truck.name,height:10,top:10,roof:{vehicle:truckTok.uuid,foot:climberTok.uuid,forward:0,right:0,noticed:true,readyAt:0}}};
  saved.phase=2; // invalid phase for rate 2 (phases 1 & 5)
  sequenceRoll([[1,1]]); // would fail if rolled!
  await assert.rejects(command("boardMovingVehicle",climber,{mode:"moveOnTop",squaresPerTurn:2,dForward:1}),/phases 1, 5/);
  assert.ok(climber.system.pedestrian.climb.roof,"rider stayed on roof because validation ran before rolling");
  saved.phase=5;
  await assert.rejects(command("boardMovingVehicle",climber,{mode:"moveOnTop",squaresPerTurn:1,dForward:0,dRight:0}),/Choose a rooftop step direction/);
  // Valid rooftop move after readyAt clears lingering prone flag from a prior drop!
  await command("boardMovingVehicle",climber,{mode:"moveOnTop",squaresPerTurn:1,dForward:1});
  assert.equal(climber.system.pedestrian.prone,false,"prone flag cleared once acting atop roof");

  // End-to-end vehicle-to-vehicle transfer uses rider's actual roof offset, and non-GM gapInches cannot bypass geometry
  resetGameplay();
  allow();
  const busDriver=driver("BusDriver"),sedanDriver=driver("SedanDriver"),jumper=driver("Jumper");
  jumper.system.campaign=funded(0,[{key:"acrobatics",level:2}]);
  const bus=vehicle("Coach",busDriver),sedan=vehicle("Follower",sedanDriver),farCar=vehicle("FarCar",driver("FarDriver"));
  bus.system.design.body="bus30";bus.system.speed=20; // 2" long (30 ft)
  sedan.system.design.body="midsize";sedan.system.speed=20; // 1" long
  game.actors.push(busDriver,sedanDriver,jumper,bus,sedan,farCar);
  // Bus heading north (rot 0) centered at y=3.00" (covers y=2.00"..4.00"); Sedan right behind at y=4.60" (covers y=4.10"..5.10") -> 0.10" bumper-to-bumper gap!
  const busTok=token(bus,200,200,0);busTok.height=2; // 2" (30 ft) bus centered at (2.25", 3.00")
  const sedanTok=token(sedan,200,410,0); // center (2.25", 4.60")
  const farTok=token(farCar,900,900,0);
  const riderTok=token(jumper,200,400,0);
  canvas.scene=scene;
  jumper.system.pedestrian={pace:"stationary",climb:{encounter:"e",region:`roof:${busTok.uuid}`,name:bus.name,height:10,top:10,roof:{vehicle:busTok.uuid,foot:riderTok.uuid,forward:-1,right:0,noticed:true,readyAt:0}}};
  await command("start");
  jumper.system.pedestrian.climb.encounter=saved.id;
  // Non-GM passing gapInches:0 to a distant vehicle cannot bypass server-side distance check!
  const nonGm={isGM:false,id:"player1"};
  jumper.testUserPermission=u=>u===nonGm||u.isGM;
  const {execute}=await import("../module/services/gameplay.mjs");
  await assert.rejects(execute({action:"boardMovingVehicle",actorUuid:jumper.uuid,payload:{phase:`${saved.id}:${saved.turn}:${saved.phase}`,mode:"vehicleToVehicle",targetUuid:farTok.uuid,gapInches:0}},nonGm),/too far apart/);
  // From rear edge of 30' bus (forward=-1 -> y=4.00") to sedan (y=4.10") is 0.10" <= 0.25" -> climb mode at 0 mph relative speed!
  // 1) Heading-aware relative speed: if sedan is heading south (180 deg) at 40 mph vs bus heading north (0 deg) at 40 mph, closing speed is 80 mph -> impossible!
  bus.system.speed=40;sedan.system.speed=40;sedanTok.rotation=180;
  await assert.rejects(execute({action:"boardMovingVehicle",actorUuid:jumper.uuid,payload:{phase:`${saved.id}:${saved.turn}:${saved.phase}`,mode:"vehicleToVehicle",targetUuid:sedanTok.uuid}},nonGm),/80 mph effective speed.*impossible/);
  // 2) Same-direction 60 mph transfer that fails on natural 2 inflicts 60 mph road fall damage, NOT 0 mph relative damage!
  bus.system.speed=60;sedan.system.speed=60;sedanTok.rotation=0;
  sequenceRoll([[1,1],[3]]); // natural 2 fails transfer -> 60 mph road fall damage!
  const v2vFail=await execute({action:"boardMovingVehicle",actorUuid:jumper.uuid,payload:{phase:`${saved.id}:${saved.turn}:${saved.phase}`,mode:"vehicleToVehicle",targetUuid:sedanTok.uuid}},nonGm);
  assert.match(v2vFail,/failed vehicleToVehicle onto Follower.*impact 5d6/);
  // 3) Same-direction 20 mph transfer succeeds!
  bus.system.speed=20;sedan.system.speed=20;
  jumper.system.health.value=3;jumper.system.medical={};
  jumper.system.pedestrian={pace:"stationary",climb:{encounter:saved.id,region:`roof:${busTok.uuid}`,name:bus.name,height:10,top:10,roof:{vehicle:busTok.uuid,foot:riderTok.uuid,forward:-1,right:0,noticed:true,readyAt:0}}};
  sequenceRoll([[4,4]]);
  const v2v=await execute({action:"boardMovingVehicle",actorUuid:jumper.uuid,payload:{phase:`${saved.id}:${saved.turn}:${saved.phase}`,mode:"vehicleToVehicle",targetUuid:sedanTok.uuid}},nonGm);
  assert.match(v2v,/boarded top of Follower \(vehicleToVehicle/);
  assert.equal(jumper.system.pedestrian.climb.roof.forward,0.5);
});

test("Sunday Drivers GM tools: hidden movement on foot (p. 12) and fast-forward out-of-contact turns (p. 11)",async()=>{
  // Pure hidden foot rules
  assert.equal(evaluateHiddenFoot({zone:"open",position:{x:1,y:1}}).canHide,false);
  assert.equal(evaluateHiddenFoot({zone:"building",position:{x:1,y:1}}).canHide,true);
  assert.equal(evaluateHiddenFoot({zone:"building",firedAt:{x:1,y:1},position:{x:1,y:1}}).canHide,false);
  assert.equal(evaluateHiddenFoot({zone:"building",firedAt:{x:1,y:1},position:{x:1.25,y:1}}).canHide,true);
  assert.equal(evaluateHiddenFoot({zone:"park",firedAt:{x:1,y:1},position:{x:3,y:1},nearestEnemyInches:10}).canHide,false,"only moved 2 inches in park");
  assert.equal(evaluateHiddenFoot({zone:"park",firedAt:{x:1,y:1},position:{x:5,y:1},nearestEnemyInches:6}).canHide,false,"enemy within 6 inches blocks hiding");
  assert.equal(evaluateHiddenFoot({zone:"park",firedAt:{x:1,y:1},position:{x:5,y:1},nearestEnemyInches:7}).canHide,true,"moved 4 inches and enemy >6 inches away");

  // Pure fast-forward planner
  const already=planOutOfContactFastForward({turn:1,phase:1,maxTurns:3,units:[{id:"a",type:"vehicle",speed:20,pose:{x:0,y:0,rotation:90}}],hasContact:()=>({a:"A",b:"B",distance:5})});
  assert.equal(already.alreadyInContact,true);
  const ff=planOutOfContactFastForward({
    turn:1,phase:1,maxTurns:3,
    units:[
      {id:"a",type:"vehicle",speed:50,pose:{x:0,y:0,rotation:90}},
      {id:"b",type:"vehicle",speed:0,pose:{x:10,y:0,rotation:270}}
    ],
    hasContact:u=>Math.hypot(u[0].pose.x-u[1].pose.x,u[0].pose.y-u[1].pose.y)<=7?{a:"A",b:"B",distance:7}:null
  });
  assert.equal(ff.alreadyInContact,false);
  assert.equal(ff.phasesAdvanced,3,"50 mph moves 1 in/phase -> reaches x=3 (dist 7) on phase 3");
  assert.equal(ff.endPhase,4,"resumes on phase 4 so phase 3 movement is never repeated");

  // Classic-only refuses both Sunday Drivers GM commands
  const walker=driver("Walker"),foe=driver("Rival");
  game.actors.push(walker,foe);
  const wTok=token(walker,200,200,0);
  const fTok=token(foe,1000,200,0);
  wTok.disposition=1;fTok.disposition=-1;
  canvas.scene=scene;
  await command("start");
  await assert.rejects(command("hiddenFootMovement",walker,{job:"setZone",zone:"park"}),/which this world does not allow/);
  await assert.rejects(command("fastForwardOutOfContact",walker,{maxTurns:3}),/which this world does not allow/);

  // Enable Sunday Drivers
  allow(SD);
  // Hide Walker in park -> token.hidden becomes true!
  assert.match(await command("hiddenFootMovement",walker,{job:"setZone",zone:"park"}),/hidden \(GM-only token\)/);
  assert.equal(wTok.hidden,true);

  // Mark Walker fired -> becomes visible; passing stale zone:"open" does NOT overwrite stored park zone!
  assert.match(await command("hiddenFootMovement",walker,{job:"markFired",zone:"open"}),/Walker \(park\): visible/);
  assert.equal(wTok.hidden,false);
  await assert.rejects(command("hiddenFootMovement",walker,{job:"hide",zone:"open"}),/at least 3"/);

  // Move Walker 4" away while foe is 8" away -> can re-hide (stored zone still park)!
  wTok.x=200;wTok.y=600; // moved 4" south (scale 100 px/in)
  assert.match(await command("hiddenFootMovement",walker,{job:"hide",zone:"open"}),/Walker \(park\): hidden \(GM-only token\)/);
  assert.equal(wTok.hidden,true);

  // Fast-forward out of contact: place a wall blocking LOS until car drives past it
  resetGameplay();
  allow(SD);
  const driverA=driver("DriverA"),driverB=driver("DriverB");
  const carA=vehicle("SedanA",driverA),carB=vehicle("SedanB",driverB);
  carA.system.speed=50; // 1 in/phase heading north (rotation 0)
  carB.system.speed=0;
  game.actors.push(driverA,driverB,carA,carB);
  const tokA=token(carA,200,600,0);tokA.disposition=1; // center (225, 650) = (2.25", 6.5")
  const tokB=token(carB,600,200,0);tokB.disposition=-1; // center (625, 250) = (6.25", 2.5")
  // Heavy wall region at x=380..420, y=400..800 blocks line from (225,650) to (625,250) until carA moves north!
  const wall=new RegionDocument();
  wall.name="Building Wall";wall.documentName="Region";wall.uuid="Scene.scene.Region."+wall.id;
  Object.assign(wall.source,{name:"Building Wall",shapes:[{type:"rectangle",x:380,y:400,width:40,height:400,anchorX:0,anchorY:0,rotation:0,gridBased:false,hole:false}],flags:{"ballistic-asphalt":{terrain:{kind:"fixedObstacle",wall:"heavy",dp:80}}}});
  wall.flags=wall.source.flags;
  scene.regions.push(wall);
  canvas.scene=scene;
  await command("start");
  // Fast-forward refused if movement already started in current phase
  saved.movementStarted=true;
  await assert.rejects(command("fastForwardOutOfContact",carA,{maxTurns:5}),/Finish the current phase/);
  saved.movementStarted=false;

  const ffReport=await command("fastForwardOutOfContact",carA,{maxTurns:5});
  assert.match(ffReport,/Fast-forwarded .* first contact established between SedanA and SedanB/);
  assert.ok(tokA.y<600,"carA moved north until clearing the wall");
  assert.ok(saved.phase>1||saved.turn>1,"resumes on the next phase after contact movement");
  // Now already in contact -> calling again is refused!
  await assert.rejects(command("fastForwardOutOfContact",carA,{maxTurns:2}),/already have line of sight/);

  // Rooftop hostile rider atop a vehicle is included in contact checks (cannot fast-forward past an enemy on your roof!)
  resetGameplay();
  allow(SD);
  const hostDriver=driver("HostDriver"),roofFoe=driver("RoofFoe");
  const pickup=vehicle("HostPickup",hostDriver);
  pickup.system.speed=30;
  game.actors.push(hostDriver,roofFoe,pickup);
  const pTok=token(pickup,200,200,0);pTok.disposition=1;
  const rTok=token(roofFoe,200,200,0);rTok.disposition=-1;
  canvas.scene=scene;
  await command("start");
  roofFoe.system.pedestrian={pace:"stationary",climb:{encounter:saved.id,region:`roof:${pTok.uuid}`,name:pickup.name,height:10,top:10,roof:{vehicle:pTok.uuid,foot:rTok.uuid,forward:0,right:0,noticed:true,readyAt:0}}};
  await assert.rejects(command("fastForwardOutOfContact",pickup,{maxTurns:3}),/already have line of sight.*HostPickup.*RoofFoe/);
});

test("the actor windows keep balanced Handlebars blocks and the Driver Hub exposes moving-boarding and Sunday Drivers GM panels",()=>{
  const src=driverTemplates();
  assert.match(src,/data-moving-boarding/);
  assert.match(src,/data-sunday-drivers-gm/);
  for(const [name,text] of actorTemplateFiles()) {
    const stack=[];
    for(const match of text.matchAll(/\{\{(#|\/)(if|unless|each|with)\b/g)) {
      const [,kind,tag]=match;
      if(kind==="#")stack.push(tag);
      else assert.equal(stack.pop(),tag,`${name}: balanced {{/${tag}}}`);
    }
    assert.deepEqual(stack,[],`all Handlebars blocks balanced in ${name}`);
    const openSections=(text.match(/<section\b/g)??[]).length;
    const closeSections=(text.match(/<\/section>/g)??[]).length;
    assert.equal(openSections,closeSections,`balanced <section> tags in ${name}`);
  }
});
