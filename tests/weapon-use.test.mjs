// SPDX-License-Identifier: GPL-3.0-only
// The shared weapon-use guard: every weapon command goes through it.
import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync,readdirSync} from "node:fs";
import {WEAPON_ACTIONS,assertMayUseWeapons,weaponUseRefusal,weaponUser} from "../module/rules/weapon-use.mjs";

// Dispatcher actions that don't use a weapon.
const NOT_WEAPON_USE=new Set(["adjudicateMedical","assignSecondDriver","switchDriver","freezeBody","thawBody","switchPlant","feedElectronics","clearStuckTransfer","adjustServiceFunds","adoptCarriedObstacle","applyPersonalExposure","attachBayonet","beamBattery","board","build","fuelTank","buyArmorSpikes","buyPersonal","buyPersonalClip","buyTripod","buyTripodMagazine","campaignTransaction","cancelObstaclePickUp","changeBackpack","changePortableKit","changeTripod","changeVest","cleanPersonalVision","climbDitch","collision","conditions","configureGuardPair","configureLink","configureSeat","configureTurret","configureWheelguard","configureComponentArmor","configureFireInsulation","configureWheelHub","configureWeaponPods","podWeapon","loadRack","configureCarrier","configureLaserGuidance","confirmPhaseEnd","continueSpecial","crash","crew","cycleBladePass","damage","deployEquipmentLink","deployGuardPair","deployTurret","deployStation","deployPanels","discardPhaseDebris","disembark","ditchFall","door","dropProne","elapsePersonalEffects","end","endResponsiveness","evenOut","finishPedestrianMove","firstAid","hazard","improveSkill","injurePerson","installArmor","installPart","jettisonSidecar","jumpFromVehicle","jumpLanding","loadGrenadeLauncher","loadPersonalGrenadeLauncher","magazine","move","movePedestrian","movePersonalStorage","next","obstacleCollision","operateSearchlight","pedestrianPace","personalCover","pickUp","pickUpObstacle","practice","preset","purchaseAccessory","purchaseArmor","purchaseWeapon","putDownObstacle","reconcileObstaclePutDown","recordCampaign","recordPersonalCharge","recordPersonalPaint","recordTripMass","recoverPerson","refillPersonal","refillPortableExtinguisher","reload","reloadPersonal","reloadTripod","removeCrew","removeEquipment","removePersonal","repair","replaceDisposable","replaceTire","rubbleCollision","salvage","salvageTire","selectSweepCasualties","carrySpare","sellInventory","service","setBuildingScenario","setFiringWeather","setNightCombat","setupArmorSpikes","setupPersonal","setupPersonalClip","setupTripod","setupTripodMagazine","skillCheck","skillContest","skipMovement","speed","standUp","start","startVehicle","startingSkills","stopVehicle","string","transferStock","usePortableExtinguisher","wearFireSuit","wearFlakJacket","wearPersonalArmor","wearPersonalVision","wheel"]);
// The GM records or drops what a finished fight earned (issue #590).
NOT_WEAPON_USE.add("recordFightAwards");NOT_WEAPON_USE.add("dropFightReport");
// Loading a magazine with chosen rounds between encounters (#27), like loading the grenade launcher.
NOT_WEAPON_USE.add("loadRounds");
NOT_WEAPON_USE.add("moveCargoDoor");
NOT_WEAPON_USE.add("sunroof");
NOT_WEAPON_USE.add("moveConvertible");
// The GM's race controls (issue #28).
NOT_WEAPON_USE.add("startRace");NOT_WEAPON_USE.add("endRace");NOT_WEAPON_USE.add("correctRace");
// The GM buys a replacement power unit (#23).
NOT_WEAPON_USE.add("purchasePlant");
// A fuel tank or beam battery bought for a combustion-engined vehicle (#28).
NOT_WEAPON_USE.add("purchaseEnginePart");
NOT_WEAPON_USE.add("repairFault");
// A boost bottle is added to a design, and opened with a dashboard button: a firing action, not a weapon (#28).
NOT_WEAPON_USE.add("triggerCapacitors");NOT_WEAPON_USE.add("assignTurretGunner");NOT_WEAPON_USE.add("boostBottle");NOT_WEAPON_USE.add("openBoostBottle");
// Overdrive is switched with a dashboard button: a firing action, not a weapon (#27).
NOT_WEAPON_USE.add("switchOverdrive");
NOT_WEAPON_USE.add("configureRocket");
NOT_WEAPON_USE.add("fireRockets");
NOT_WEAPON_USE.add("detonateBomb");
NOT_WEAPON_USE.add("scanRadar");NOT_WEAPON_USE.add("configureRadarSeeking");NOT_WEAPON_USE.add("connectRadar");
NOT_WEAPON_USE.add("pairGuidance");
NOT_WEAPON_USE.add("switchStealth");
NOT_WEAPON_USE.add("switchJammer");
// Packing a cargo box of grenades and taking one out (#16).
NOT_WEAPON_USE.add("addGrenadeBox");NOT_WEAPON_USE.add("takeGrenadeFromBox");
for(const action of ["connectAtad","setAtadRange","setIffCode","restoreSoftware","crewAir","programAutopilot","douseBattery"])NOT_WEAPON_USE.add(action);
for(const action of ["craftFitting","navalContact","ejectPods","ejectAmmunition","detectHazard"])NOT_WEAPON_USE.add(action);
// A computer gunner fires for itself: no person uses a weapon (#27).
NOT_WEAPON_USE.add("configureLaserWeb");
// An alarm fires its own dischargers without a crew firing action.
for(const action of ["configureAntiTheft","switchAntiTheft","intrusion"])NOT_WEAPON_USE.add(action);
NOT_WEAPON_USE.add("pairIgnition");NOT_WEAPON_USE.add("sendIgnition");
NOT_WEAPON_USE.add("wireTrigger");NOT_WEAPON_USE.add("connectBumper");NOT_WEAPON_USE.add("connectGunnerResponse");NOT_WEAPON_USE.add("linkComputerGunner");NOT_WEAPON_USE.add("orderComputerGunner");NOT_WEAPON_USE.add("computerGunnerFire");
// Pit crews and pit stops (#28).
NOT_WEAPON_USE.add("pitCrew");NOT_WEAPON_USE.add("pitStop");NOT_WEAPON_USE.add("raceAward");
NOT_WEAPON_USE.add("changeTireType");
NOT_WEAPON_USE.add("changeEngineMod");
NOT_WEAPON_USE.add("refitGear");
// Someone takes over from a driver who is out (Classic p. 30).
NOT_WEAPON_USE.add("takeControl");NOT_WEAPON_USE.add("changeDriver");
NOT_WEAPON_USE.add("configurePintle");
for(const name of ["configureLowTechMount","rotateRingMount","salvageMetalPlate","installMetalPlate","patchMetalArmor","fireArtillery","resolveStreetScenery"])NOT_WEAPON_USE.add(name);
NOT_WEAPON_USE.add("configureWeaponCover");NOT_WEAPON_USE.add("setWeaponCover");
NOT_WEAPON_USE.add("jettisonWindShell");
// A fallen cycle is picked up, or the work stopped (Classic p. 45; #15).
NOT_WEAPON_USE.add("pickUpCycle");NOT_WEAPON_USE.add("walkCycle");NOT_WEAPON_USE.add("climb");NOT_WEAPON_USE.add("fallPerson");NOT_WEAPON_USE.add("lookForCover");NOT_WEAPON_USE.add("stopPickUp");
// The driver tries to end a spinout (Classic p. 18).
NOT_WEAPON_USE.add("recoverSpin");
// A driver with the better reflexes lets others at the same speed go first (Classic p. 8).
NOT_WEAPON_USE.add("holdMovement");
// Car trailer coupling, release and hitch/tongue damage (#28).
NOT_WEAPON_USE.add("coupleTrailer");NOT_WEAPON_USE.add("releaseTrailer");NOT_WEAPON_USE.add("damageHitch");
// Tractor & 40-foot trailer rig controls and GM adjudication (#28 Track B Slice 3).
for(const name of ["damageFifthWheel","toggleWindjammer","toggleAssaultRamp","rampCargo"])NOT_WEAPON_USE.add(name);
NOT_WEAPON_USE.add("purchaseSidecar");
NOT_WEAPON_USE.add("purchaseSuspension");
// The GM takes a sidecar off its cycle into the parts inventory (#23).
NOT_WEAPON_USE.add("removeSidecar");
// A mechanic changes a fused mine layer's arming time between fights (#27).
NOT_WEAPON_USE.add("setFuseArming");NOT_WEAPON_USE.add("disarmAntiTheft");
// A mechanic reloads a weapon from a bulk ammunition box between fights, or a person aboard takes a hand-weapon magazine out (#27).
NOT_WEAPON_USE.add("reloadFromBox");NOT_WEAPON_USE.add("takeMagazineFromBox");
// Fitting a folding stock between encounters (#27); folding or unfolding it in play is a weapon action.
NOT_WEAPON_USE.add("setupFoldingStock");NOT_WEAPON_USE.add("buyFoldingStock");
// Fitting a laser scope or personal guidance between encounters, and operating/recharging a portable searchlight (#27).
for(const action of ["setupLaserScope","buyLaserScope","configurePersonalGuidance","operatePortableSearchlight","rechargePortableSearchlight","setupSilencer","buySilencer","setupRifleGrenadeAdapter","buyRifleGrenadeAdapter"])NOT_WEAPON_USE.add(action);
// Cutting plastique bricks into halves or quarters between encounters (#27); emplacing and plunging are weapon actions.
NOT_WEAPON_USE.add("cutPlastique");
// Putting on or taking off swim fins (#27).
NOT_WEAPON_USE.add("changeSwimFins");
NOT_WEAPON_USE.add("waterGear");
// Rocket-shell gun shell preparation, reloading and under-rifle attachment (#27); fireGyroslugger is a weapon action.
for(const action of ["attachUnderRifle","setupGyroShell","buyGyroShell","loadGyroslugger","reloadGyroslugger"])NOT_WEAPON_USE.add(action);
// The GM takes armor points off into the parts inventory (#23).
NOT_WEAPON_USE.add("removeArmor");
// A shop's whole-armor replacement (Classic p. 52, #575).
NOT_WEAPON_USE.add("replaceAllArmor");
// The GM changes a vehicle's plastic armor type (#23).
NOT_WEAPON_USE.add("changeArmorType");
NOT_WEAPON_USE.add("clearDrowned");
// The GM buys magazine hardware for a weapon (#23).
NOT_WEAPON_USE.add("purchaseMagazine");
// The GM records a jump takeoff (#12).
NOT_WEAPON_USE.add("jumpTakeoff");
// The GM clears a corner recorded over a scene edge (#209).
NOT_WEAPON_USE.add("edgeCornerClear");
NOT_WEAPON_USE.add("edgeLandingClear");
// The GM marks a cycle as fallen (#15).
NOT_WEAPON_USE.add("cycleFallMark");
// The GM records a fall and resolves its impact (#209).
for(const name of ["fallStart","fallImpact"])NOT_WEAPON_USE.add(name);
// The GM's hit-recovery commands (#164).
for(const name of ["acknowledgeReconciliation","discardPendingHit"])NOT_WEAPON_USE.add(name);
// Loading a stock design preset in the vehicle designer between encounters (#533).
NOT_WEAPON_USE.add("stockDesign");
// Optional Road Atlas GM scenario tools (#311).
for(const name of ["atlasRoadSection","reinforcementClock","bystanderDriver","eventScoreboard"])NOT_WEAPON_USE.add(name);
// Operating a ten-wheel truck's tipping bed controls (#28).
NOT_WEAPON_USE.add("tipBed");
// Naval controls and adjudication for boats and personal watercraft (#28 Track C).
for(const name of ["changeHull","boatBilgePump","boatAnchor","boatSeaAnchor","boatSeaState","boatGrounding","boatCrash"])NOT_WEAPON_USE.add(name);
// Hovercraft controls and adjudication (#28 Track C).
for(const name of ["hoverVectorAccelerate","hoverRotate","hoverEmergencyBrake","hoverDamagePart","hoverCrash"])NOT_WEAPON_USE.add(name);
// Escape gear: ejection seats, parachute, and hang glider (#27 Track B).
for(const name of ["configureEjectionSeat","fireEjectionSeat","launchHangGlider","maneuverHangGlider","gliderTurbulence"])NOT_WEAPON_USE.add(name);
// Pedestrian discharger mount setup/purchase/position changes (#27 Track B Pack 3); triggering is a weapon action.
for(const name of ["setupPedestrianDischarger","buyPedestrianDischarger","changePedestrianDischarger"])NOT_WEAPON_USE.add(name);
// Helicopter and grasshopper flight controls and adjudication (#28 Track C).
for(const name of ["heliTakeoff","heliAltitude","heliSystemToggle","heliDamagePart","heliCrash"])NOT_WEAPON_USE.add(name);

// The open Luck roll and the GM's highway chase controls (#37).
for(const name of ["conformPivot","luckRoll","pursuitDebris","roadFork","tireFire"])NOT_WEAPON_USE.add(name);
// Compendium clone bank & weight-based encumbrance controls (#27).
for(const name of ["cloneService","setEncumbranceMode"])NOT_WEAPON_USE.add(name);
// Compendium moving-vehicle boarding and Sunday Drivers GM tools (#27).
for(const name of ["boardMovingVehicle","hiddenFootMovement","fastForwardOutOfContact"])NOT_WEAPON_USE.add(name);
// Driver hub, Equipment Catalogue and roster work, between encounters (#965).
for(const name of ["createOwnedDriverAsset","installCataloguePreset","reconcileInstall","deployOwnedToken","repairRoster","swapSeats","restorePractice"])NOT_WEAPON_USE.add(name);
// Vehicle Workshop edits and GM inventory corrections (#981).
for(const name of ["workshopSave","workshopResetBuild","clearPendingPaidArmor"])NOT_WEAPON_USE.add(name);
// Original (Deluxe 1985) phase chart, secret ACC lock/reveal, reflex Jump-In, Phase Stops and GM cycling (#1029).
for(const name of ["skipEmptyPhases","revealSpeeds","togglePriorityPause","reclaimMovement","lockSpeed","togglePhaseStop"])NOT_WEAPON_USE.add(name);

test("every dispatcher action is classified as weapon use or not",()=>{
  const services=new URL("../module/services/",import.meta.url);
  const names=new Set();
  for(const file of readdirSync(services).filter(name=>name.endsWith(".mjs"))) {
    const source=readFileSync(new URL(file,services),"utf8");
    for(const match of source.matchAll(/action\s*===?\s*["']([A-Za-z]+)["']/g))names.add(match[1]);
    for(const match of source.matchAll(/\[\s*((?:["'][A-Za-z]+["']\s*,?\s*)+)\]\.includes\(\s*action\s*\)/g))for(const name of match[1].matchAll(/["']([A-Za-z]+)["']/g))names.add(name[1]);
    // Only switch statements over the action itself name actions.
    for(const block of source.matchAll(/switch\s*\(\s*action\s*\)\s*\{([\s\S]*?)\n\s*\}/g))for(const match of block[1].matchAll(/case\s+["']([A-Za-z]+)["']\s*:/g))names.add(match[1]);
  }
  assert.ok(names.has("attack")&&names.has("next"),"the scan finds dispatcher actions");
  const unclassified=[...names].filter(name=>!WEAPON_ACTIONS.includes(name)&&!NOT_WEAPON_USE.has(name));
  assert.deepEqual(unclassified,[],"classify new dispatcher actions as weapon use or not");
  for(const name of WEAPON_ACTIONS)assert.equal(NOT_WEAPON_USE.has(name),false,name);
});

test("the dispatcher runs the guard before any command",()=>{
  const source=readFileSync(new URL("../module/services/gameplay.mjs",import.meta.url),"utf8");
  const body=source.slice(source.indexOf("export async function execute("));
  const guard=body.indexOf("assertMayUseWeapons(actor,action,payload");
  assert.ok(guard>0,"execute calls the guard");
  // Every weapon command is dispatched after the guard.
  for(const action of WEAPON_ACTIONS) {
    const dispatch=[...body.matchAll(new RegExp(`["']${action}["']`,"g"))].map(match=>match.index);
    assert.ok(dispatch.length&&dispatch.every(index=>index>guard),`${action} is dispatched after the guard`);
  }
});

test("the guard refuses weapon commands for the person whose hands use the weapon",()=>{
  const person={type:"driver",id:"p",system:{blocked:true}},free={type:"driver",id:"q",system:{}};
  const actors=new Map([["p",person],["q",free]]);
  const refusal=system=>system.blocked?"No weapons now.":null;
  const car={type:"vehicle",system:{crew:[{role:"driver",actorId:"p"},{role:"gunner",actorId:"q"}]},items:new Map([["gun",{system:{automatic:true}}],["off",{system:{automatic:false}}]])};
  const check=(actor,action,payload={})=>assertMayUseWeapons(actor,action,payload,{actors,refusal});
  for(const action of WEAPON_ACTIONS)assert.throws(()=>check(person,action),/No weapons now\./,action);
  // Aboard a vehicle: the selected crew member, else the driver.
  assert.throws(()=>check(car,"attack"),/No weapons now\./);
  assert.doesNotThrow(()=>check(car,"attack",{person:"q"}));
  assert.throws(()=>check(car,"attack",{person:"p"}),/No weapons now\./);
  assert.equal(weaponUser(car,{},actors),person);assert.equal(weaponUser(person,{},actors),person);
  // Switching automatic fire off isn't weapon use; switching it on is.
  assert.doesNotThrow(()=>check(car,"automatic",{itemId:"gun"}));
  assert.throws(()=>check(car,"automatic",{itemId:"off"}),/No weapons now\./);
  // Other commands and unblocked people pass.
  assert.doesNotThrow(()=>check(person,"movePedestrian"));
  assert.doesNotThrow(()=>check(free,"attack"));
  // The registered conditions: carrying an obstacle (Classic p. 23).
  assert.equal(weaponUseRefusal(person.system),null);
  assert.equal(weaponUseRefusal({carriedObstacle:{id:"scene.crate",name:"Crate"}}),"Put the carried obstacle down before using a weapon.");
  assert.equal(weaponUseRefusal({},[()=>null,()=>"second",()=>"third"]),"second");
});
