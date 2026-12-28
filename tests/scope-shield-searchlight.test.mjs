// SPDX-License-Identifier: GPL-3.0-only
// Laser targeting scope, riot shield and portable searchlight (Compendium, second edition, 1990, pp. 46-47; issue #27).
// Numbers read from printed pp. 46-47 and 91.
import {test,beforeEach} from "node:test";
import {DELUXE_RULESET} from "../module/rules/ruleset.mjs";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {PERSONAL_PRESETS} from "../module/data/personal-equipment.mjs";
import {LASER_SCOPE_SOURCE,LASER_SCOPE_COST,LASER_SCOPE_BONUS,LASER_SCOPE_GUIDE_TO_HIT,canFitLaserScope,hasLaserScope,laserScopeModifier,planLaserScopeFit,canGuidePersonalLaser,canBePersonallyGuided,personalGuidancePrice,hasPersonalGuidanceBeam} from "../module/rules/laser-scope.mjs";
import {RIOT_SHIELD_SOURCE,RIOT_SHIELD_KIND,RIOT_SHIELD_COST,RIOT_SHIELD_GE,RIOT_SHIELD_DP,riotShieldItem,activeRiotShield,riotShieldFirePenalty,hitFromFront,riotShieldInterception} from "../module/rules/riot-shield.mjs";
import {PERSONAL_SEARCHLIGHT_KIND,PERSONAL_SEARCHLIGHT_SOURCE,PORTABLE_SEARCHLIGHT_REQUIRED,PORTABLE_SEARCHLIGHT_CHARGES,PORTABLE_SEARCHLIGHT_RECHARGE_COST,workingSearchlight,searchlightAttempt,searchlightRecord,validSearchlightRecord} from "../module/rules/searchlights.mjs";
import {searchlightConditions,crewBlinded} from "../module/services/searchlights.mjs";
import {fundsBalance} from "../module/rules/funds-ledger.mjs";
import {publicationSettingKey,sourceOf} from "../module/rules/publications.mjs";
import {resetGameplay,scene,driver,vehicle,token,command} from "./support/gameplay-fixture.mjs";

const BOOK="compendium-2e-1990";
const allow=()=>{const get=game.settings.get;game.settings.get=(scope,key)=>key===publicationSettingKey(BOOK)?true:get(scope,key);};
beforeEach(resetGameplay);

test("riot shield pure rules: $750, 3 GE, 7 DP, front-only wheelguard vehicular plastic armor, -1 fire on foot",()=>{
  assert.deepEqual(RIOT_SHIELD_SOURCE,{publication:BOOK,page:47});
  assert.deepEqual([RIOT_SHIELD_COST,RIOT_SHIELD_GE,RIOT_SHIELD_DP],[750,3,7]);
  const preset=PERSONAL_PRESETS.riotShield;
  assert.deepEqual(sourceOf(preset),RIOT_SHIELD_SOURCE);
  assert.deepEqual([preset.system.kind,preset.system.cost,preset.system.ge,preset.system.durability],[RIOT_SHIELD_KIND,750,3,{value:7,max:7}]);
  assert.equal(riotShieldItem(preset),true);
  // Front arc detection: target facing north (0°), attacker north (0, -2) is front; south (0, 2) or east (2, 0) is not.
  const targetPose={x:0,y:0,rotation:0};
  assert.equal(hitFromFront(targetPose,{x:0,y:-2}),true);
  assert.equal(hitFromFront(targetPose,{x:0,y:2}),false);
  assert.equal(hitFromFront(targetPose,{x:2,y:0}),false);
  // Vehicular plastic armor interception: 1-4 intercepts (scaling by vehicleEffect), 5-6 bypasses.
  assert.deepEqual(riotShieldInterception({amount:4,shieldDP:7,die:4,vehicleEffect:"none"}),{intercepted:true,effective:0,shieldDamage:0,remainingShieldDP:7,overflow:0});
  assert.deepEqual(riotShieldInterception({amount:4,shieldDP:7,die:5,vehicleEffect:"none"}),{intercepted:false,effective:4,shieldDamage:0,remainingShieldDP:7,overflow:4});
  assert.deepEqual(riotShieldInterception({amount:6,shieldDP:2,die:1,vehicleEffect:"half"}),{intercepted:true,effective:3,shieldDamage:2,remainingShieldDP:0,overflow:1});
  assert.deepEqual(riotShieldInterception({amount:9,shieldDP:7,die:2,vehicleEffect:"full"}),{intercepted:true,effective:9,shieldDamage:7,remainingShieldDP:0,overflow:2});
  // Only on-foot pedestrians can use the shield; passengers cannot.
  const onFootPerson={system:{onFoot:true},items:[{id:"s1",system:structuredClone(preset.system)}]};
  const aboardPerson={system:{onFoot:false},items:[{id:"s1",system:structuredClone(preset.system)}]};
  assert.ok(activeRiotShield(onFootPerson));
  assert.equal(riotShieldFirePenalty(onFootPerson),-1);
  assert.equal(activeRiotShield(aboardPerson),null);
  assert.equal(riotShieldFirePenalty(aboardPerson),0);
});

test("riot shield in play: -1 to hand-weapon fire, intercepts front hits on 1-4 as vehicular plastic armor, ignores rear hits",async()=>{
  allow();
  const defender=driver("Defender"),attacker=driver("Attacker");
  defender.system.onFoot=true;attacker.system.onFoot=true;
  attacker.system.campaign={skills:[{key:"handgunner",level:4}],log:[]};
  game.actors.push(defender,attacker);
  // Defender at (0, 200) facing north (0°); attacker at (0, 0) is directly in Defender's front arc.
  const dTok=token(defender,0,200,0),aTok=token(attacker,0,0,0);
  canvas.scene=scene;
  await command("setupPersonal",defender,{preset:"riotShield"});
  const shield=defender.items.at(-1);
  await command("setupPersonal",defender,{preset:"heavyPistol"});
  const defPistol=defender.items.at(-1);
  await command("setupPersonal",attacker,{preset:"heavyPistol"}); // vehicleEffect: "none", 2 damage
  const atkPistol=attacker.items.at(-1);
  await command("setupPersonal",attacker,{preset:"antiVehicleRifle"}); // vehicleEffect: "full", 1d6 damage
  const atkRifle=attacker.items.at(-1);
  await command("start");
  // Force hit roll 10, shield interception die 3 (<= 4: intercepts!), damage roll 4.
  globalThis.Roll=class{constructor(formula){this.formula=formula;}async evaluate(){const fixed=/^\d+$/.test(this.formula)?Number(this.formula):this.formula==="2d6"?10:this.formula==="1d6"?3:3;this.total=fixed;this.dice=/d/.test(this.formula)?[{results:[{result:this.formula==="2d6"?5:3,active:true}]}]:[];return this;}};
  await command("finishPedestrianMove",defender);await command("finishPedestrianMove",attacker);
  // Defender firing while carrying riot shield on foot takes -1.
  const defShot=String(await command("personalAttack",defender,{itemId:defPistol.id,targetUuid:aTok.uuid,targetType:"pedestrian"}));
  assert.match(defShot,/"riotShield":-1/);
  // Attacker fires heavy pistol (vehicleEffect: none) from the front -> intercepted by shield, 0 shield DP lost, 0 overflow!
  await command("personalAttack",attacker,{itemId:atkPistol.id,targetUuid:dTok.uuid,targetType:"pedestrian"});
  const phase1=String(await command("next"));
  assert.match(phase1,/riot shield 1d6 3, 0 shield damage \(7 DP left\), 0 overflow/);
  assert.deepEqual([shield.system.durability.value,defender.system.health.value],[7,3]);
  // Advance to turn 2; attacker fires anti-vehicle rifle (vehicleEffect: full, rolled 3) from front -> shield absorbs 3 (7 -> 4 DP), 0 overflow!
  for(let i=0;i<4;i++){await command("finishPedestrianMove",defender);await command("finishPedestrianMove",attacker);await command("next");}
  await command("finishPedestrianMove",defender);await command("finishPedestrianMove",attacker);
  await command("personalAttack",attacker,{itemId:atkRifle.id,targetUuid:dTok.uuid,targetType:"pedestrian"});
  const phase6=String(await command("next"));
  assert.match(phase6,/riot shield 1d6 3, 3 shield damage \(4 DP left\), 0 overflow/);
  assert.deepEqual([shield.system.durability.value,defender.system.health.value],[4,3]);
  // Turn Defender around (180° facing south) so Attacker at (0, 0) is now behind Defender -> shield does NOT intercept!
  dTok.rotation=180;
  for(let i=0;i<4;i++){await command("finishPedestrianMove",defender);await command("finishPedestrianMove",attacker);await command("next");}
  await command("finishPedestrianMove",defender);await command("finishPedestrianMove",attacker);
  await command("personalAttack",attacker,{itemId:atkPistol.id,targetUuid:dTok.uuid,targetType:"pedestrian"});
  const phase11=String(await command("next"));
  assert.doesNotMatch(phase11,/riot shield/);
  assert.deepEqual([shield.system.durability.value,defender.system.health.value],[4,1]);
});

for(const guide of [false,true])test("Deluxe stunned operator aiming "+(guide?"laser guidance":"portable searchlight"),async()=>{
  resetGameplay({ruleset:DELUXE_RULESET});allow();
  const person=driver("Lookout"),pilot=driver("Pilot"),car=vehicle("Target",pilot);
  person.system.onFoot=true;
  game.actors.push(person,pilot,car);
  token(person,0,0,0);const target=token(car,0,200,0);canvas.scene=scene;
  await command("setupPersonal",person,{preset:guide?"rifle":"portableSearchlight"});
  const itemId=person.items.at(-1).id;
  if(guide){
    await command("setupLaserScope",person,{itemId});
    await command("configurePersonalGuidance",person,{itemId,role:"laser",paid:false});
  }else await command("setNightCombat",null,{enabled:true});
  await command("start");await command("finishPedestrianMove",person);await command("skipMovement",car);
  person.system.personalEffects={stunned:10};
  const report=await command(guide?"aimLaserScope":"operatePortableSearchlight",person,{itemId,targetUuid:target.uuid,guide,mode:"blind",modifier:3});
  assert.match(report,/total 4 vs [67]: miss/);
  assert.match(report,/"visibility":-3/);
});

test("laser targeting scope pure rules: $500, 0 GE, +1 to hit, personal guidance eligibility",()=>{
  assert.deepEqual(LASER_SCOPE_SOURCE,{publication:BOOK,page:46});
  assert.deepEqual([LASER_SCOPE_COST,LASER_SCOPE_BONUS,LASER_SCOPE_GUIDE_TO_HIT],[500,1,6]);
  const rifle={id:"r1",type:"weapon",system:{...structuredClone(PERSONAL_PRESETS.rifle.system)}};
  const blade={id:"b1",type:"weapon",system:{...structuredClone(PERSONAL_PRESETS.blade.system)}};
  const mprl={id:"m1",type:"weapon",system:{...structuredClone(PERSONAL_PRESETS.portableRocketLauncher.system)}};
  const laserRifle={id:"l1",type:"weapon",system:{...structuredClone(PERSONAL_PRESETS.laserRifle.system)}};
  assert.equal(canFitLaserScope(rifle),true);
  assert.equal(canFitLaserScope(blade),false);
  assert.throws(()=>planLaserScopeFit(blade),/personal ranged weapons and tripod weapons only/);
  assert.deepEqual(planLaserScopeFit(rifle),{cost:620,addedCost:500});
  rifle.system.laserScope=true;
  assert.equal(hasLaserScope(rifle),true);
  assert.equal(laserScopeModifier(rifle),1);
  assert.equal(canGuidePersonalLaser(rifle),true);
  assert.equal(canGuidePersonalLaser(laserRifle),true);
  assert.equal(canBePersonallyGuided(mprl),true);
  assert.equal(canBePersonallyGuided(rifle),false);
  assert.deepEqual(personalGuidancePrice(mprl),{role:"rocket",field:"ammoCost",amount:200});
  assert.deepEqual(personalGuidancePrice(laserRifle),{role:"laser",field:"cost",amount:500});
});

test("laser targeting scope in play: +1 to hit, aim without rolling for sustained fire, and laser guidance for MPRL",async()=>{
  const spotter=driver("Spotter"),gunner=driver("Gunner"),carPilot=driver("Pilot"),car=vehicle("TargetCar",carPilot);
  spotter.system.onFoot=true;gunner.system.onFoot=true;
  spotter.system.campaign={fundsBase:2000,ledger:{},ledgerVersion:1,skills:[{key:"handgunner",level:3}],log:[]};
  gunner.system.campaign={fundsBase:2000,ledger:{},ledgerVersion:1,skills:[{key:"handgunner",level:0}],log:[]};
  game.actors.push(spotter,gunner,carPilot,car);
  token(spotter,0,0,0);token(gunner,50,0,0);const cTok=token(car,0,300,0);canvas.scene=scene;
  await command("setupPersonal",spotter,{preset:"rifle"});
  const rifle=spotter.items.at(-1);
  await assert.rejects(command("setupLaserScope",spotter,{itemId:rifle.id}),/does not allow/);
  allow();
  // Buy laser scope ($500, 0 GE) and tune it for guidance ($500).
  const buyScope=String(await command("buyLaserScope",spotter,{itemId:rifle.id}));
  assert.match(buyScope,/laser targeting scope fitted to Rifle for \$500 \(\+1 to hit, 0 GE\)/);
  assert.deepEqual([rifle.system.laserScope,rifle.system.cost,fundsBalance(spotter.system.campaign)],[true,620,1500]);
  await command("configurePersonalGuidance",spotter,{itemId:rifle.id,role:"laser",paid:true});
  assert.deepEqual([rifle.system.guidanceLink,fundsBalance(spotter.system.campaign)],[true,1000]);
  // Give gunner an MPRL with laser-guided rockets (+$200/rocket -> $250/shot).
  await command("setupPersonal",gunner,{preset:"portableRocketLauncher"});
  const mprl=gunner.items.at(-1);
  await command("configurePersonalGuidance",gunner,{itemId:mprl.id,role:"rocket",paid:false});
  assert.deepEqual([mprl.system.laserGuided,mprl.system.ammoCost],[true,250]);
  await command("start");
  // Turn 1: Spotter "fires" the LTS for sustained fire (no roll needed, no ammo spent).
  await command("finishPedestrianMove",spotter);await command("finishPedestrianMove",gunner);await command("skipMovement",car);
  const aimReport=String(await command("aimLaserScope",spotter,{itemId:rifle.id,targetUuid:cTok.uuid}));
  assert.match(aimReport,/aimed for sustained fire \(no roll needed; sustained bonus next turn \+1\); no ammunition spent/);
  assert.deepEqual([rifle.system.ammunition.value,rifle.system.sustained],[20,1]);
  // Gunner fires guided MPRL without any guidance beam -> automatic miss!
  const unguided=String(await command("personalAttack",gunner,{itemId:mprl.id,targetUuid:cTok.uuid,targetType:"body"}));
  assert.match(unguided,/no guidance beam: miss/);
  // Advance to Turn 2: Spotter fires rifle normally -> gets BOTH laserScope: 1 AND sustained: 1!
  for(let i=0;i<5;i++){await command("next");if(i<4){await command("finishPedestrianMove",spotter);await command("finishPedestrianMove",gunner);await command("skipMovement",car);}}
  await command("finishPedestrianMove",spotter);await command("finishPedestrianMove",gunner);await command("skipMovement",car);
  const scopedShot=String(await command("personalAttack",spotter,{itemId:rifle.id,targetUuid:cTok.uuid,targetType:"body"}));
  assert.match(scopedShot,/"laserScope":1/);
  assert.match(scopedShot,/"sustained":1/);
  // Advance to Turn 3: Spotter guides with LTS (to-hit 6, NO laserScope +1 bonus!) -> paints target -> Gunner's guided MPRL hits on unmodified 4+!
  for(let i=0;i<5;i++){await command("next");if(i<4){await command("finishPedestrianMove",spotter);await command("finishPedestrianMove",gunner);await command("skipMovement",car);}}
  await command("finishPedestrianMove",spotter);await command("finishPedestrianMove",gunner);await command("skipMovement",car);
  globalThis.Roll=class{constructor(formula){this.formula=formula;}async evaluate(){this.total=this.formula==="2d6"?5:7;this.dice=[{results:[{result:3,active:true},{result:2,active:true}]}];return this;}};
  const guideReport=String(await command("aimLaserScope",spotter,{itemId:rifle.id,guide:true,targetUuid:cTok.uuid}));
  assert.match(guideReport,/vs 6: target painted for guided rockets this turn/);
  assert.doesNotMatch(guideReport,/"laserScope":/);
  const guidedShot=String(await command("personalAttack",gunner,{itemId:mprl.id,targetUuid:cTok.uuid,targetType:"body"}));
  assert.match(guidedShot,/guided 2d6 5 vs 4: hit/);
});

test("portable searchlight: $100, 2 GE, 4 s full intensity at to-hit 7, lifts night penalty, blinds crews, $5 recharge",async()=>{
  assert.deepEqual(PERSONAL_SEARCHLIGHT_SOURCE,{publication:BOOK,page:47});
  assert.deepEqual([PORTABLE_SEARCHLIGHT_REQUIRED,PORTABLE_SEARCHLIGHT_CHARGES,PORTABLE_SEARCHLIGHT_RECHARGE_COST],[7,4,5]);
  const preset=PERSONAL_PRESETS.portableSearchlight;
  assert.deepEqual([preset.system.kind,preset.system.cost,preset.system.ge,preset.system.charges],[PERSONAL_SEARCHLIGHT_KIND,100,2,{value:4,max:4}]);
  assert.equal(workingSearchlight(preset),true);
  const attempt=searchlightAttempt({mode:"track",dice:7,night:true,portable:true});
  assert.deepEqual([attempt.required,attempt.success,attempt.tracked,attempt.portable],[7,true,true,true]);
  const rec=searchlightRecord({attempt,turn:"e1:1",operatorId:"op",targetActorUuid:"Actor.t",targetName:"Car"});
  assert.equal(validSearchlightRecord(rec,"e1:1"),true);
  assert.equal(validSearchlightRecord({...rec,required:3},"e1:1"),false);

  allow();
  const lookout=driver("Lookout"),carPilot=driver("Pilot"),car=vehicle("NightCar",carPilot);
  lookout.system.onFoot=true;
  lookout.system.campaign={fundsBase:50,ledger:{},ledgerVersion:1,skills:[{key:"handgunner",level:3}],log:[]};
  game.actors.push(lookout,carPilot,car);
  token(lookout,0,0,0);const cTok=token(car,0,200,0);canvas.scene=scene;
  await command("setupPersonal",lookout,{preset:"portableSearchlight"});
  const light=lookout.items.at(-1);
  // Already full -> recharge refused.
  await assert.rejects(command("rechargePortableSearchlight",lookout,{itemId:light.id}),/already fully charged/);
  await command("start");
  await command("finishPedestrianMove",lookout);await command("skipMovement",car);
  // Daylight refuses searchlight.
  await assert.rejects(command("operatePortableSearchlight",lookout,{itemId:light.id,mode:"blind",targetUuid:cTok.uuid}),/enable night combat/);
  await command("setNightCombat",null,{enabled:true});
  globalThis.Roll=class{constructor(formula){this.formula=formula;}async evaluate(){this.total=8;this.dice=[{results:[{result:4,active:true},{result:4,active:true}]}];return this;}};
  const report=String(await command("operatePortableSearchlight",lookout,{itemId:light.id,mode:"blind",targetUuid:cTok.uuid}));
  assert.match(report,/vs 7: success.*occupants are blinded and lit for attackers this turn \(3 \/ 4 s left\)/);
  assert.equal(light.system.charges.value,3);
  // Shared searchlight effects pick up the portable searchlight!
  const state=game.settings.get("ballistic-asphalt","encounter");
  assert.equal(searchlightConditions(state,{night:-3,targetActorUuid:car.uuid}).tracked,true);
  assert.equal(searchlightConditions(state,{night:-3,targetActorUuid:car.uuid}).night,0);
  assert.equal(crewBlinded(state,car.uuid),true);
  // End encounter and recharge for $5.
  await command("end");
  const recharge=String(await command("rechargePortableSearchlight",lookout,{itemId:light.id}));
  assert.match(recharge,/recharged to 4 seconds full intensity for \$5/);
  assert.deepEqual([light.system.charges.value,fundsBalance(lookout.system.campaign)],[4,45]);
  // Sheet & template controls check.
  const template=readFileSync(new URL("../templates/record-sheet.hbs",import.meta.url),"utf8"),sheet=readFileSync(new URL("../module/sheets/record-sheet.mjs",import.meta.url),"utf8");
  for(const part of ["data-laser-scope",'data-action="aimLaserScope"','data-action="setupLaserScope"','data-action="buyLaserScope"','data-action="configurePersonalGuidance"','data-action="operatePortableSearchlight"','data-action="rechargePortableSearchlight"'])assert.equal(template.includes(part),true,part);
  assert.match(sheet,/operatePortableSearchlight: function/);
  assert.match(sheet,/aimLaserScope: function/);
});

test("buying guided ammo charges only for loaded rounds (empty launcher pays $0 now) and works on self-guided MPRL and guided tripod rockets",async()=>{
  allow();
  const gunner=driver("Gunner"),tripodOp=driver("TripodOp"),carPilot=driver("Pilot"),car=vehicle("TargetCar",carPilot);
  gunner.system.onFoot=true;tripodOp.system.onFoot=true;
  gunner.system.campaign={fundsBase:2000,ledger:{},ledgerVersion:1,skills:[{key:"handgunner",level:3}],log:[]};
  tripodOp.system.gunnery=3;
  tripodOp.system.campaign={fundsBase:2000,ledger:{},ledgerVersion:1,skills:[{key:"gunnery",level:3}],log:[]};
  game.actors.push(gunner,tripodOp,carPilot,car);
  token(gunner,0,0,0);token(tripodOp,50,0,0);const cTok=token(car,0,300,0);canvas.scene=scene;
  // Empty MPRL converted with paid:true charges $0 (not 4 * $200), then refills at $250/shot.
  await command("setupPersonal",gunner,{preset:"portableRocketLauncher"});
  const mprl=gunner.items.at(-1);
  mprl.system.ammunition.value=0;
  const emptyConv=String(await command("configurePersonalGuidance",gunner,{itemId:mprl.id,role:"rocket",paid:true}));
  assert.match(emptyConv,/empty launcher; future refills pay the guided price/);
  assert.deepEqual([mprl.system.laserGuided,mprl.system.ammoCost,fundsBalance(gunner.system.campaign)],[true,250,2000]);
  // Partly loaded MPRL (2 rockets) charges 2 * $200 = $400.
  await command("setupPersonal",tripodOp,{preset:"portableMicroLauncher"});
  const pmml=tripodOp.items.at(-1);
  pmml.system.ammunition.value=2;
  await command("configurePersonalGuidance",tripodOp,{itemId:pmml.id,role:"rocket",paid:true});
  assert.deepEqual([pmml.system.laserGuided,pmml.system.ammoCost,fundsBalance(tripodOp.system.campaign)],[true,230,1600]);
  // Fit tuned LTS directly onto gunner's MPRL and load 1 rocket: self-guided fire rolls LTS (6+) then guided rocket (4+).
  mprl.system.ammunition.value=1;
  await command("setupLaserScope",gunner,{itemId:mprl.id});
  await command("configurePersonalGuidance",gunner,{itemId:mprl.id,role:"laser",paid:false});
  // Tripod rocket launcher with tuned LTS on tripodOp (remove PMML to make GE room).
  await command("removePersonal",tripodOp,{itemId:pmml.id});
  await command("setupTripod",tripodOp,{preset:"launcher"});
  const tripodRL=tripodOp.items.at(-1);
  await command("changeTripod",tripodOp,{itemId:tripodRL.id,mode:"laidDown"});
  await command("setupLaserScope",tripodOp,{itemId:tripodRL.id});
  await command("configurePersonalGuidance",tripodOp,{itemId:tripodRL.id,role:"laser",paid:false});
  await command("configurePersonalGuidance",tripodOp,{itemId:tripodRL.id,role:"rocket",paid:false});
  await command("start");
  await command("finishPedestrianMove",gunner);await command("finishPedestrianMove",tripodOp);await command("skipMovement",car);
  globalThis.Roll=class{constructor(formula){this.formula=formula;}async evaluate(){this.total=this.formula==="2d6"?5:7;this.dice=[{results:[{result:3,active:true},{result:2,active:true}]}];return this;}};
  const selfGuided=String(await command("personalAttack",gunner,{itemId:mprl.id,targetUuid:cTok.uuid,targetType:"body"}));
  assert.match(selfGuided,/laser scope guidance 2d6 5, total 8 vs 6: painted; guided 2d6 5 vs 4: hit/);
  assert.doesNotMatch(selfGuided,/"laserScope":/);
  const tripodGuided=String(await command("fireTripod",tripodOp,{itemId:tripodRL.id,targetUuid:cTok.uuid,targetType:"body"}));
  assert.match(tripodGuided,/laser scope guidance 2d6 5, total 8 vs 6: painted; guided 2d6 5 vs 4: hit/);
});
