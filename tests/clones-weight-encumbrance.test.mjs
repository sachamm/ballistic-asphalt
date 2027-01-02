// SPDX-License-Identifier: GPL-3.0-only
// Compendium, second edition (1990), pp. 43-44 & 49: clones & memory storage,
// and optional weight-based encumbrance (#27).
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {
  CLONE_GROW_COST,CLONE_FIRST_PROGRAM_COST,CLONE_REPROGRAM_COST,CLONE_UPKEEP_COST,
  MEMORY_UNIT_PROGRAM_COST,CLONE_READ_COST,
  bodyReadable,planGrowClone,planCloneMonthlyAction,planProgramMemoryUnit,planCloneRevival
} from "../module/rules/clones.mjs";
import {
  itemWeightLbs,itemCarryClass,weightSpeedPenalty,evaluateWeightLoadout,weightLoadoutAdditionRefusal
} from "../module/rules/weight-encumbrance.mjs";
import {PERSONAL_PRESETS} from "../module/data/personal-equipment.mjs";
import {publicationSettingKey} from "../module/rules/publications.mjs";
import {fundsBalance} from "../module/rules/funds-ledger.mjs";
import {characterSwimProfile} from "../module/services/aquatic-gear.mjs";
import {clonePanel} from "../module/services/clones.mjs";
import {WEIGHT_ENCUMBRANCE_SETTING,characterWeightLoadout} from "../module/services/weight-encumbrance.mjs";
import {pedestrianAllowance,pedestrianSpeed} from "../module/rules/pedestrians.mjs";
import {reopened} from "./support/data-model.mjs";
import {resetGameplay,scene,driver,vehicle,token,command,phases} from "./support/gameplay-fixture.mjs";

const COMP="compendium-2e-1990";
const allow=(...books)=>{
  const set=new Set(books.length?books:[COMP]);
  const get=game.settings.get;
  game.settings.get=(scope,key)=>[...set].some(id=>key===publicationSettingKey(id))?true:get(scope,key);
};
const funded=(dollars,skills=[])=>({general:10,fundsBase:dollars,ledger:{},ledgerVersion:1,prestige:0,months:12,skillPoints:[],skills,log:[]});

beforeEach(resetGameplay);

test("a laid-down backpack uses pounds at both ends of timed storage, and GE in Classic",async()=>{
  allow();
  const p=driver("Porter");
  p.system.pedestrian={pace:"stationary"};
  game.actors.push(p);
  token(p,200,200,0);
  canvas.scene=scene;
  await command("setupPersonal",p,{preset:"backpack"});
  const pack=p.items.at(-1);
  await command("changeBackpack",p,{itemId:pack.id,mode:"laidDown"});
  const store=item=>command("movePersonalStorage",p,{itemId:item.id,packId:pack.id});
  for(let i=0;i<5;i++){
    await command("setupPersonal",p,{preset:"heavyPistol"});
    await store(p.items.at(-1));
  }
  await command("setupPersonal",p,{preset:"heavyPistol"});
  const sixth=p.items.at(-1);
  await assert.rejects(store(sixth),/five GE/);
  await command("setEncumbranceMode",p,{mode:"weight"});
  await command("setupPersonal",p,{preset:"heavyPistol"});
  const seventh=p.items.at(-1);
  await command("start");
  await store(sixth);
  assert.ok(!sixth.system.storedIn);
  await phases(30);
  assert.equal(sixth.system.storedIn,pack.id);
  assert.equal(characterSwimProfile(p).weightLbs,3);
  await assert.rejects(store(seventh),/20-lb/);
  assert.ok(!seventh.system.storedIn);
  // The GM changes a stored weapon while access is pending. Recheck its weight before saving.
  sixth.system.storedIn="";
  await store(seventh);
  sixth.system.storedIn=pack.id;
  await phases(30);
  assert.ok(!seventh.system.storedIn);
  assert.ok(!p.system.personalOperation.encounter);
  await command("end");
  await command("changeBackpack",p,{itemId:pack.id,mode:"worn"});
  await command("setEncumbranceMode",p,{mode:"ge"});
  assert.equal(characterSwimProfile(p).weightMode,false);
  await command("changeBackpack",p,{itemId:pack.id,mode:"laidDown"});
  await assert.rejects(store(seventh),/five GE/);
  await command("movePersonalStorage",p,{itemId:sixth.id,packId:""});
  assert.ok(!sixth.system.storedIn);
  await command("changeBackpack",p,{itemId:pack.id,mode:"worn"});
});

test("a heavy load reduces the armored sprint before clamping speed",()=>{
  const system=driver("Runner").system;
  system.bodyArmorType="improved";
  system.pedestrian={pace:"sprint"};
  const penalty={weightPenaltyMph:weightSpeedPenalty(121).penaltyMph};
  assert.equal(pedestrianSpeed(system),12.5);
  assert.equal(pedestrianSpeed(system,null,penalty),2.5);
  system.pedestrian.pace="run";
  assert.equal(pedestrianSpeed(system,null,penalty),0);
});

test("Clone bank & memory storage: fees, monthly updates, body readability, rollback and body revival (pp. 43-44)",async()=>{
  assert.deepEqual([CLONE_GROW_COST,CLONE_FIRST_PROGRAM_COST,CLONE_REPROGRAM_COST,CLONE_UPKEEP_COST,MEMORY_UNIT_PROGRAM_COST,CLONE_READ_COST],[10000,1000,3000,1000,25000,5000]);
  assert.equal(bodyReadable({burned:true,damageTaken:3,hoursSinceDeath:1}).readable,false);
  assert.equal(bodyReadable({burned:false,damageTaken:11,hoursSinceDeath:1}).readable,false);
  assert.equal(bodyReadable({burned:false,damageTaken:10,hoursSinceDeath:24}).readable,true);
  assert.equal(bodyReadable({burned:false,damageTaken:10,hoursSinceDeath:25,frozenWithin24h:false}).readable,false);
  assert.equal(bodyReadable({burned:false,damageTaken:10,hoursSinceDeath:168,frozenWithin24h:true}).readable,true);
  assert.equal(bodyReadable({burned:false,damageTaken:10,hoursSinceDeath:169,frozenWithin24h:true}).readable,false);

  // Pure lifecycle: grow -> mature -> first program -> upkeep wipes after 2 months -> memory unit -> revival
  const g=planGrowClone({},{id:"c1"});
  const m=planCloneMonthlyAction(g.record,{cloneId:"c1",action:"growTick"});
  assert.equal(m.matured,true);
  const snap={driving:1,gunnery:0,mechanic:-1,general:5,skills:[],skillPoints:[],healthMax:3};
  const p=planCloneMonthlyAction(m.record,{cloneId:"c1",action:"firstProgram",snapshot:snap});
  assert.equal(p.cost,1000);
  const u1=planCloneMonthlyAction(p.record,{cloneId:"c1",action:"upkeep"});
  assert.equal(u1.wiped,false);
  const u2=planCloneMonthlyAction(u1.record,{cloneId:"c1",action:"upkeep"});
  assert.equal(u2.wiped,true,"memory goes blank after >1 month without reprogramming");
  const mu=planProgramMemoryUnit(u2.record,{snapshot:snap});
  assert.equal(mu.cost,25000);
  const rev=planCloneRevival(mu.record,{cloneId:"c1",source:"memoryUnit"});
  assert.equal(rev.cost,5000);
  assert.equal(rev.rollback,true);

  // Service workflow gated behind Compendium
  const citizen=driver("Citizen");
  citizen.system.driving=1;
  citizen.system.campaign=funded(60000,[{key:"handgunner",level:1}]);
  game.actors.push(citizen);
  await assert.rejects(command("cloneService",citizen,{job:"grow"}),/which this world does not allow/);

  allow();
  assert.match(await command("cloneService",citizen,{job:"grow",cloneId:"alpha"}),/\$10000.*month 1/);
  assert.equal(fundsBalance(citizen.system.campaign),50000);
  // Instant growTick before 1 elapsed month passes is refused!
  await assert.rejects(command("cloneService",citizen,{job:"monthly",cloneId:"alpha",monthlyAction:"growTick"}),/still growing/);
  // Advance 1 campaign month -> clone matures! Spending training downtime via improveSkill MUST NOT rewind elapsed clone clock!
  await command("recordCampaign",citizen,{kind:"months",amount:1,note:"One month passes"});
  await command("improveSkill",citizen,{skill:"fastTalk"}); // spends 3 training months from campaign.months (13 -> 10)
  assert.equal(clonePanel(citizen).clones.find(c=>c.id==="alpha").matured,true,"spending downtime does not rewind elapsed clone clock");
  await command("cloneService",citizen,{job:"monthly",cloneId:"alpha",monthlyAction:"growTick"});
  await command("cloneService",citizen,{job:"monthly",cloneId:"alpha",monthlyAction:"firstProgram"});
  assert.equal(fundsBalance(citizen.system.campaign),48000); // 50k - 1k fastTalk training - 1k firstProgram
  // Upkeep in the same month as programming is refused (no charge, no phantom aging); next month upkeep keeps backup intact!
  await assert.rejects(command("cloneService",citizen,{job:"monthly",cloneId:"alpha",monthlyAction:"upkeep"}),/already current/);
  await command("recordCampaign",citizen,{kind:"months",amount:1,note:"One month upkeep"});
  assert.match(await command("cloneService",citizen,{job:"monthly",cloneId:"alpha",monthlyAction:"upkeep"}),/paid \$1000 monthly upkeep/);
  assert.equal(citizen.system.clone.clones[0].programmed,true,"backup stays intact after 1 month of upkeep");
  assert.equal(fundsBalance(citizen.system.campaign),47000);

  // Advance skill AFTER programming, then die: programming while dead is refused, and revive rolls back!
  citizen.system.driving=2;
  citizen.system.health.value=-1;
  citizen.system.medical={dead:true};
  await assert.rejects(command("cloneService",citizen,{job:"monthly",cloneId:"alpha",monthlyAction:"reprogram"}),/dead character cannot record/);
  await assert.rejects(command("cloneService",citizen,{job:"programMemoryUnit"}),/dead character cannot record/);
  const revived=await command("cloneService",citizen,{job:"revive",cloneId:"alpha",source:"programmedClone"});
  assert.match(revived,/rolled back to last backup/);
  assert.equal(citizen.system.driving,1,"driving skill rolled back to backup snapshot");
  assert.equal(citizen.system.health.value,3,"revived at full DP");
  assert.equal(citizen.system.medical.dead,false);
  assert.equal(citizen.system.clone.clones.length,0);

  // Second clone: revive from fresh dead body with $5,000 read + $5,000 transport -> keeps current skills
  citizen.system.driving=3;
  await command("cloneService",citizen,{job:"grow",cloneId:"beta"});
  await command("recordCampaign",citizen,{kind:"months",amount:1,note:"Beta grows"});
  await command("cloneService",citizen,{job:"monthly",cloneId:"beta",monthlyAction:"growTick"});
  citizen.system.health.value=-2;
  citizen.system.medical={dead:true};
  await assert.rejects(command("cloneService",citizen,{job:"revive",cloneId:"beta",source:"body",burned:true}),/burned/);
  const bodyRev=await command("cloneService",citizen,{job:"revive",cloneId:"beta",source:"body",damageTaken:6,hoursSinceDeath:12,transportFee:5000});
  assert.match(bodyRev,/all memories and skills retained/);
  assert.equal(citizen.system.driving,3,"body transfer retained skill gains");
  assert.equal(fundsBalance(citizen.system.campaign),27000); // 47k - 10k grow - 10k (5k read + 5k transport)

  // Campaign time advancing >1 month without upkeep/reprogramming flags arrears, blanks memory, and refuses programmedClone revival!
  await command("recordCampaign",citizen,{kind:"funds",amount:50000,note:"Backup funds"});
  await command("cloneService",citizen,{job:"grow",cloneId:"stale"});
  await command("recordCampaign",citizen,{kind:"months",amount:1,note:"Stale grows"});
  await command("cloneService",citizen,{job:"monthly",cloneId:"stale",monthlyAction:"firstProgram"});
  await command("recordCampaign",citizen,{kind:"months",amount:2,note:"Two months pass with no upkeep"});
  const staleView=clonePanel(citizen).clones.find(c=>c.id==="stale");
  assert.match(staleView.label,/overdue \(2 mo unpaid; memory blank\)/);
  citizen.system.health.value=-2;
  citizen.system.medical={dead:true,log:[]};
  await assert.rejects(command("cloneService",citizen,{job:"revive",cloneId:"stale",source:"programmedClone"}),/unpaid storage/);
  // Paying 2 months overdue upkeep ($2,000) settles arrears, blanks memory, and still refuses programmedClone revival!
  assert.match(await command("cloneService",citizen,{job:"monthly",cloneId:"stale",monthlyAction:"upkeep"}),/paid \$2000.*memory went blank/);
  await assert.rejects(command("cloneService",citizen,{job:"revive",cloneId:"stale",source:"programmedClone"}),/memory goes blank/);
  await command("cloneService",citizen,{job:"monthly",cloneId:"stale",monthlyAction:"forfeit"});
  citizen.system.health.value=3;
  citizen.system.medical={dead:false,log:[]};

  // Monotonic auto-IDs after forfeit & duplicate ID refusal, plus memory-unit revival through service
  await command("recordCampaign",citizen,{kind:"funds",amount:20000,note:"More backup funds"});
  await command("cloneService",citizen,{job:"grow"});
  await command("cloneService",citizen,{job:"grow"});
  const [firstAuto,secondAuto]=citizen.system.clone.clones.map(c=>c.id);
  await command("cloneService",citizen,{job:"monthly",cloneId:firstAuto,monthlyAction:"forfeit"});
  await command("cloneService",citizen,{job:"grow"}); // monotonic next ID, never duplicates secondAuto!
  const thirdAuto=citizen.system.clone.clones.find(c=>c.id!==secondAuto)?.id;
  assert.ok(thirdAuto&&thirdAuto!==firstAuto&&thirdAuto!==secondAuto);
  await assert.rejects(command("cloneService",citizen,{job:"grow",cloneId:secondAuto}),/already exists/);
  await command("cloneService",citizen,{job:"programMemoryUnit"});
  await command("recordCampaign",citizen,{kind:"months",amount:1,note:"Auto clones mature"});
  await command("cloneService",citizen,{job:"monthly",cloneId:thirdAuto,monthlyAction:"growTick"});
  citizen.system.health.value=-2;
  citizen.system.medical={dead:true,log:[]};
  const memRevive=await command("cloneService",citizen,{job:"revive",cloneId:thirdAuto,source:"memoryUnit"});
  assert.match(memRevive,/permanent memory storage unit.*\$5000/);
  assert.equal(citizen.system.health.value,3);
  assert.equal(fundsBalance(citizen.system.campaign),24000,"ledger debit preserved alongside campaign rollback");

  // Schema round-trip preserves clone record and encumbranceMode
  const savedSystem=await reopened("driver",citizen.system);
  assert.equal(savedSystem.clone.revivals,3);
  assert.equal(savedSystem.encumbranceMode,"ge");
  assert.equal(savedSystem.holsters,0);
  assert.equal(savedSystem.slings,0);
});

test("Optional weight-based encumbrance: printed weights, Bodybuilding shift, speed penalties, rest every other turn, and swimming % (p. 49)",async()=>{
  assert.equal(itemWeightLbs(PERSONAL_PRESETS.bodyArmor),10);
  assert.equal(itemWeightLbs(PERSONAL_PRESETS.improvedArmor),25);
  assert.equal(itemWeightLbs(PERSONAL_PRESETS.rifle),10);
  assert.equal(itemWeightLbs(PERSONAL_PRESETS.heavyPistol),3);
  assert.equal(itemWeightLbs(PERSONAL_PRESETS.medikit),50);
  assert.equal(itemWeightLbs(PERSONAL_PRESETS.tools),40);
  assert.equal(itemWeightLbs(PERSONAL_PRESETS.plastique),5);
  assert.equal(itemWeightLbs(PERSONAL_PRESETS.backpack),5);
  assert.equal(itemCarryClass(PERSONAL_PRESETS.rifle),"twoHanded");
  assert.equal(itemCarryClass(PERSONAL_PRESETS.heavyPistol),"oneHanded");
  assert.equal(itemCarryClass(PERSONAL_PRESETS.bodyArmor),"noHanded");
  assert.equal(itemCarryClass(PERSONAL_PRESETS.backpack),"backpack");

  // Speed penalty tiers (standard and Bodybuilding +4 -> +50 lb)
  assert.equal(weightSpeedPenalty(20).penaltySquares,0);
  assert.equal(weightSpeedPenalty(21).penaltySquares,1);
  assert.equal(weightSpeedPenalty(41).penaltySquares,2);
  assert.equal(weightSpeedPenalty(61).penaltySquares,3);
  assert.deepEqual([weightSpeedPenalty(121).penaltySquares,weightSpeedPenalty(121).restEveryOtherTurn],[4,true]);
  assert.equal(weightSpeedPenalty(201).overLimit,true);
  assert.equal(weightSpeedPenalty(70,{bodybuildingLevel:4}).penaltySquares,0,"Bodybuilder +4 carries 70 lb unpenalized");
  assert.equal(weightSpeedPenalty(95,{bodybuildingLevel:7}).penaltySquares,0,"Bodybuilder +7 carries 95 lb unpenalized");

  // Hand & backpack validation
  const twoRifles=evaluateWeightLoadout([PERSONAL_PRESETS.rifle,PERSONAL_PRESETS.shotgun]);
  assert.equal(twoRifles.valid,false,"cannot hold two two-handed weapons without a sling");
  const slung=evaluateWeightLoadout([PERSONAL_PRESETS.rifle,PERSONAL_PRESETS.shotgun],{slings:1});
  assert.equal(slung.valid,true);
  const drivingPack=evaluateWeightLoadout([structuredClone({...PERSONAL_PRESETS.backpack,system:{...PERSONAL_PRESETS.backpack.system,wearMode:"worn"}})],{driving:true,onCycle:false});
  assert.equal(drivingPack.valid,false,"cannot wear backpack while driving a car");

  // Classic-only refuses setEncumbranceMode
  const porter=driver("Porter");
  game.actors.push(porter);
  await assert.rejects(command("setEncumbranceMode",porter,{mode:"weight"}),/which this world does not allow/);

  // Enable Compendium and opt into weight mode: 40 lb Tools (-1 sq = -2.5 mph -> 10 mph)
  allow();
  await command("setupPersonal",porter,{preset:"tools"}); // 40 lb
  assert.match(await command("setEncumbranceMode",porter,{mode:"weight"}),/40 lb, -2\.5 mph penalty/);
  token(porter,200,200,0);
  canvas.scene=scene;
  await command("start");
  const paceMsg=await command("pedestrianPace",porter,{pace:"run",speed:10});
  assert.match(paceMsg,/10 mph \(-2\.5 mph weight encumbrance\)/);
  await assert.rejects(command("pedestrianPace",porter,{pace:"run",speed:12.5}),/Running speed/);

  // Swimming profile uses weight % when in weight mode (40 lb / 150 lb = 26.7% -> <=30% -> -5 mph!)
  porter.system.campaign=funded(0,[{key:"swimming",level:2}]); // 5 mph base
  const swim=characterSwimProfile(porter);
  assert.equal(swim.weightMode,true);
  assert.equal(swim.weightLbs,40);
  assert.equal(swim.penalty,5);
  assert.equal(swim.speed,0);

  // Weight mode enforces hand/backpack/weight limits during personalEquipment setup!
  await command("end");
  await command("setEncumbranceMode",porter,{mode:"weight"});
  // Porter already holds 1 two-handed item (tools, 40 lb) -> adding a second two-handed rifle is refused!
  await assert.rejects(command("setupPersonal",porter,{preset:"rifle"}),/Ready hands can hold at most one two-handed item/);
  // Legal 125 lb heavy loadout: tools (40, 2H) + portableMedikit worn (25, backpack) + improvedArmor (25, noHanded) + fireSuit (10, noHanded) + 25 lb grenades = 125 lb
  await command("setupPersonal",porter,{preset:"portableMedikit",initialMode:"worn"}); // +25 -> 65 lb
  await command("setupPersonal",porter,{preset:"improvedArmor"}); // +25 -> 90 lb
  await command("setupPersonal",porter,{preset:"fireSuit"}); // +10 -> 100 lb
  await command("setupPersonal",porter,{preset:"blastGrenade"});
  porter.items.at(-1).system.quantity=30; // +30 -> 123 lb (121-200 lb: 2.5 mph, rest every other turn!)
  await command("start");
  await command("movePedestrian",porter,{dx:1,dy:0}); // Turn 1 phase 1 move succeeds
  for(let i=0;i<5;i++)await command("next"); // advance to Turn 2
  await assert.rejects(command("movePedestrian",porter,{dx:1,dy:0}),/resting every other turn/);
  await command("end");
  // Exceeding 200 lb solo limit is refused on setupPersonal AND on live movement if pushed past 200 lb
  porter.items.push({id:"ballast",type:"equipment",name:"Ballast",system:{personal:true,kind:"personalArmor",weight:60,quantity:1,ge:0}}); // 183 lb total
  await assert.rejects(command("setupPersonal",porter,{preset:"improvedArmor"}),/exceeds the solo 200-lb maximum/); // 183 + 25 = 208 lb
  porter.items.push({id:"heavy1",type:"equipment",name:"Lead Block",system:{personal:true,kind:"personalArmor",weight:30,quantity:1,ge:0}}); // 213 lb > 200 lb
  await command("start");
  await assert.rejects(command("movePedestrian",porter,{dx:1,dy:0}),/exceeds the solo carrying limit/);
  await command("end");

  // World setting alternateEncumbrance="weight" also activates weight mode (and boolean true from wildcard mocks does NOT)
  await command("setEncumbranceMode",porter,{mode:"ge"});
  const prevGet=game.settings.get;
  game.settings.get=(s,k)=>k===WEIGHT_ENCUMBRANCE_SETTING?true:prevGet(s,k);
  assert.equal(characterSwimProfile(porter).weightMode,false);
  game.settings.get=(s,k)=>k===WEIGHT_ENCUMBRANCE_SETTING?"weight":prevGet(s,k);
  assert.equal(characterSwimProfile(porter).weightMode,true);

  // Pre-review regressions: persisted holsters/slings allow rifle + pistol, migrated invalid loadout doesn't block no-handed armor,
  // seated car driver flags worn backpack, and swimming doesn't double-apply land weight penalty!
  resetGameplay();
  allow();
  const trooper=driver("Trooper");
  game.actors.push(trooper);
  await command("setupPersonal",trooper,{preset:"rifle"}); // 10 lb, 2H
  await command("setEncumbranceMode",trooper,{mode:"weight"});
  await assert.rejects(command("setupPersonal",trooper,{preset:"heavyPistol"}),/Ready hands can hold/);
  assert.match(await command("setEncumbranceMode",trooper,{holsters:1,slings:1}),/1 holsters, 1 slings/);
  assert.equal(trooper.system.holsters,1);
  assert.equal(trooper.system.slings,1);
  await command("setupPersonal",trooper,{preset:"heavyPistol"}); // 3 lb, 1H -> holstered!
  await command("setupPersonal",trooper,{preset:"shotgun"}); // 8 lb, 2H -> slung!
  const loadout=characterWeightLoadout(trooper);
  assert.equal(loadout.valid,true);
  assert.equal(loadout.totalWeightLbs,21.5,"10 rifle + 3 pistol + 8 shotgun + 0.25 holster + 0.25 sling");
  // Migrated GE-valid rifle + pistol with 0 holsters: adding no-handed armor still succeeds, adding another 2H rifle fails
  await command("setEncumbranceMode",trooper,{holsters:0,slings:0});
  assert.equal(characterWeightLoadout(trooper).valid,false);
  await command("setupPersonal",trooper,{preset:"bodyArmor"}); // no-handed armor allowed!
  await assert.rejects(command("setupPersonal",trooper,{preset:"assaultRifle"}),/Ready hands can hold/);
  // Seated car driver wearing a backpack triggers driving-backpack warning automatically
  const sedan=vehicle("Sedan",trooper);
  game.actors.push(sedan);
  await command("setupPersonal",trooper,{preset:"backpack",initialMode:"worn"});
  trooper.system.onFoot=false;
  trooper.system.seatedVehicle=sedan.id;
  assert.ok(characterWeightLoadout(trooper).issues.some(msg=>msg.includes("while driving")));
  // Swimming in weight mode is not double-penalized by land weightPenaltyMph
  const swimmer=driver("Swimmer");
  swimmer.system.pedestrian={pace:"run",speed:12.5};
  assert.equal(pedestrianAllowance(swimmer.system,{id:"e",turn:1,phase:3},{swimSpeed:5,weightPenaltyMph:10}),0.25,"swimSpeed 5 mph moves 0.25 in on phase 3 even when land weightPenaltyMph is 10");

  // Codex P2 regressions:
  // 1) Laid-down container excludes stored contents from carried weight
  const laidPack={id:"pack1",type:"equipment",name:"Backpack",system:{personal:true,kind:"personalBackpack",personalProfile:"backpack",wearMode:"laidDown",quantity:1}};
  const storedGun={id:"pistol1",type:"weapon",name:"Heavy Pistol",system:{personal:true,kind:"personalWeapon",personalProfile:"heavyPistol",storedIn:"pack1",quantity:1}};
  assert.equal(evaluateWeightLoadout([laidPack,storedGun]).totalWeightLbs,0,"laid-down backpack contents excluded from weight");

  // 2) Grouped item quantities count toward carrying slots
  const twoPistols={id:"p2",type:"weapon",name:"Heavy Pistol",system:{personal:true,kind:"personalWeapon",personalProfile:"heavyPistol",quantity:2}};
  const thirdPistol={id:"p3",type:"weapon",name:"Heavy Pistol",system:{personal:true,kind:"personalWeapon",personalProfile:"heavyPistol",quantity:1}};
  const grouped=evaluateWeightLoadout([twoPistols,thirdPistol],{holsters:0});
  assert.equal(grouped.readyOneHanded,3);
  assert.equal(grouped.valid,false,"3 one-handed pistols across 2 records refused with 0 holsters");

  // 3) personalGyroShell weighs 1 lb and does not consume ready weapon hands
  const gs1=structuredClone(PERSONAL_PRESETS.gyroslugger1);
  const gyroSpare={id:"gsShell",type:"equipment",name:"Rocket-shell gun HE shell",system:{personal:true,kind:"personalGyroShell",personalProfile:"gyroslugger1",quantity:2}};
  const gsLoad=evaluateWeightLoadout([gs1,gyroSpare]);
  assert.equal(gsLoad.valid,true);
  assert.equal(gsLoad.totalWeightLbs,16,"14 lb GS1 + 2 x 1 lb gyroslugger spares");
  assert.equal(gsLoad.readyTwoHanded,1);

  // 4) Weight-mode firing admission AND backpack position changes allow >6 GE loadouts that are legal by weight/slings/holsters
  resetGameplay();
  allow();
  const shooter=driver("Shooter"),target=driver("Target");
  game.actors.push(shooter,target);
  await command("setEncumbranceMode",shooter,{mode:"weight",holsters:1,slings:2});
  await command("setupPersonal",shooter,{preset:"rifle"}); // 2 GE, 10 lb
  await command("setupPersonal",shooter,{preset:"shotgun"}); // 2 GE, 8 lb
  await command("setupPersonal",shooter,{preset:"smg"}); // 2 GE, 9 lb
  await command("setupPersonal",shooter,{preset:"heavyPistol"}); // 1 GE, 3 lb -> 7 GE total
  await command("setupPersonal",shooter,{preset:"backpack",initialMode:"worn"}); // 5 lb -> 35.75 lb total!
  const pack=shooter.items.contents.find(i=>i.system.kind==="personalBackpack");
  const pistol=shooter.items.contents.find(i=>i.system.personalProfile==="heavyPistol");
  token(shooter,200,200,0);
  const targetTok=token(target,400,200,0);
  canvas.scene=scene;
  // Laying down worn backpack succeeds in weight mode even at >6 GE!
  assert.match(await command("changeBackpack",shooter,{itemId:pack.id,mode:"laidDown"}),/now laidDown/);
  assert.match(await command("changeBackpack",shooter,{itemId:pack.id,mode:"worn"}),/now worn/);
  await command("start");
  await command("pedestrianPace",shooter,{pace:"stationary"});
  await command("pedestrianPace",target,{pace:"stationary"});
  const fireMsg=await command("personalAttack",shooter,{itemId:pistol.id,targetUuid:targetTok.uuid});
  assert.match(fireMsg,/Shooter/);

  // 5) Shielded tripod weapon weight subtracts shield before halving base weapon weight (150 lb MG + 10-pt 40 lb shield -> 25 + 75 + 40 = 140 lb)
  const shieldedMg={id:"mgTripod",type:"weapon",name:"Tripod MG",system:{personal:true,kind:"tripodWeapon",weight:190,tripodShield:{value:10,max:10},quantity:1}};
  assert.equal(itemWeightLbs(shieldedMg),140,"gunshield weight subtracted before halving base weapon weight");

  // 6) Encumbered pedestrian collision uses weight-reduced speed (15 mph -> 1d6-1, not 17.5 mph -> 1d6)
  resetGameplay();
  allow();
  const runner=driver("Runner"),bystander=driver("Bystander");
  game.actors.push(runner,bystander);
  await command("setEncumbranceMode",runner,{mode:"weight"});
  await command("setupPersonal",runner,{preset:"tools"}); // 40 lb -> -2.5 mph -> sprint 15 mph!
  token(runner,200,200,0);
  token(bystander,225,200,0);
  canvas.scene=scene;
  await command("start");
  await command("pedestrianPace",runner,{pace:"sprint"});
  await command("pedestrianPace",bystander,{pace:"stationary"});
  const colMsg=await command("movePedestrian",runner,{dx:1,dy:0});
  assert.match(colMsg,/15 mph/);

  // 7) Tripod grenade-launcher magazine keeps persisted 15-lb weight (no hand-weapon 11-lb override or double grenade count)
  const tripodGlMag={id:"tglm",type:"equipment",name:"Tripod GL Mag",system:{personal:true,kind:"tripodMagazine",personalProfile:"grenadeLauncher",weight:15,ammunition:{value:5,max:10},quantity:1}};
  assert.equal(itemWeightLbs(tripodGlMag),15);

  // 8) Retrieving an item from an over-limit backpack shrinks the container violation and is allowed!
  const overPack={id:"op",type:"equipment",name:"Backpack",system:{personal:true,kind:"personalBackpack",personalProfile:"backpack",wearMode:"worn",quantity:1}};
  const inPackA={id:"pa",type:"weapon",name:"Heavy Pistol A",system:{personal:true,kind:"personalWeapon",personalProfile:"heavyPistol",storedIn:"op",quantity:1}};
  const inPackB={id:"pb",type:"equipment",name:"Spare Gear",system:{personal:true,kind:"personalArmor",weight:27,storedIn:"op",quantity:1}};
  const beforeOver=[overPack,inPackA,inPackB]; // 30 lb in 20-lb pack!
  const afterRetrieve=[overPack,{...inPackA,system:{...inPackA.system,storedIn:""}},inPackB]; // 27 lb in pack -> shrunk!
  assert.equal(weightLoadoutAdditionRefusal(beforeOver,afterRetrieve,{holsters:1}),null,"shrinking over-limit backpack weight is allowed");
});
