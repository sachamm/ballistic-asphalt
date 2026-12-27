// SPDX-License-Identifier: GPL-3.0-only
// Compendium, second edition (1990), pp. 40-42: Acrobatics, Archery, Blade,
// Bodybuilding, Explosives, Stealth, and full Swimming rules (#27).
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {OPTIONAL_SKILLS,characterSkill} from "../module/rules/characters.mjs";
import {
  COMPENDIUM_PUBLICATION,
  acrobaticsJumpBonus,acrobaticsDefenseModifier,acrobaticsBoardingBonus,acrobaticsStuntFailure,
  isArcheryWeapon,archerySkillModifier,
  isEdgedWeapon,hasParryBlade,bladeParry,
  bodybuildingBenefits,characterMaxDP,characterBodyWeight,
  explosivesMishap,
  stealthCheckTerms,
  waterClothingGE,waterEncumbranceGE,baseSwimSpeed,swimEncumbrancePenalty,swimStatus,swimTurnAllowed,breathHoldMaxSeconds,breathHoldStatus
} from "../module/rules/compendium-skills.mjs";
import {bladeSkillModifier} from "../module/rules/personal-blades.mjs";
import {PERSONAL_PRESETS} from "../module/data/personal-equipment.mjs";
import {publicationSettingKey,sourceOf} from "../module/rules/publications.mjs";
import {aquaticPanel} from "../module/services/aquatic-gear.mjs";
import {fightAwards} from "../module/rules/fight-awards.mjs";
import {execute,encounter,phaseKey} from "../module/services/gameplay.mjs";
import {resetGameplay,scene,driver,vehicle,token,command,phases,owner,saved,RegionDocument,mergePath} from "./support/gameplay-fixture.mjs";

const BOOK=COMPENDIUM_PUBLICATION;
const allow=(...books)=>{
  const set=new Set(books.length?books:[BOOK]);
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
const waterRegion=(name,depthFeet,x,y,width,height)=>{
  const region=new RegionDocument();
  region.name=name;region.documentName="Region";region.uuid=`Scene.scene.Region.${region.id}`;
  Object.assign(region.source,{name,shapes:[{type:"rectangle",x,y,width,height,anchorX:0,anchorY:0,rotation:0,gridBased:false,hole:false}],flags:{"ballistic-asphalt":{terrain:{kind:"water",depthFeet}}}});
  region.update=async update=>{for(const [path,value] of Object.entries(update))mergePath(region.source,path,value);return region;};
  scene.regions.push(region);return region;
};
const campaignOf=(skills=[],extra={})=>({general:30,fundsBase:5000,ledger:{},ledgerVersion:1,prestige:0,months:12,skillPoints:[],skills,log:[],...extra});

beforeEach(resetGameplay);

test("six new Compendium combat/physical skills are registered without duplicating Swimming or vehicle skills",()=>{
  for(const [key,page] of [["acrobatics",40],["archery",40],["blade",40],["bodybuilding",40],["explosives",41],["stealth",42],["swimming",42]]) {
    assert.deepEqual(OPTIONAL_SKILLS[key].source,{publication:BOOK,page},key);
  }
  assert.deepEqual(sourceOf(PERSONAL_PRESETS.compendiumSword),{publication:BOOK,page:40});
  assert.deepEqual([PERSONAL_PRESETS.compendiumSword.system.cost,PERSONAL_PRESETS.compendiumSword.system.weight,PERSONAL_PRESETS.compendiumSword.system.ge,PERSONAL_PRESETS.compendiumSword.system.toHit,PERSONAL_PRESETS.compendiumSword.system.damage],[75,3,2,7,"1d6-3"]);
});

test("Acrobatics rules: jump bonus, defense modifier, boarding bonus, and stunt failure injury (p. 40)",async()=>{
  assert.deepEqual([-1,0,1,2,3,4,5].map(acrobaticsJumpBonus),[0,0,0,0.25,0.25,0.5,0.5]);
  assert.deepEqual([-1,0,1,2,3,4,5].map(acrobaticsDefenseModifier),[0,0,0,-1,-1,-2,-2]);
  assert.deepEqual([-1,0,1,2,3].map(acrobaticsBoardingBonus),[0,0,1,2,3]);
  assert.deepEqual(acrobaticsStuntFailure({total:3,success:false}),{hurt:false,missedBy:4,damage:0});
  assert.deepEqual(acrobaticsStuntFailure({total:2,success:false,damageDie:6}),{hurt:true,missedBy:5,damageDie:6,damage:2});
  assert.deepEqual(acrobaticsStuntFailure({total:2,success:false,damageDie:4}),{hurt:true,missedBy:5,damageDie:4,damage:0});

  // Stunt check missing by 5 or more deals 1d6-4 physical impact injury
  allow();
  const gymnast=driver("Gymnast"),shooter=driver("Shooter");
  gymnast.system.campaign=campaignOf([{key:"acrobatics",level:0}]);
  shooter.system.campaign=campaignOf([{key:"handgunner",level:0}]);
  game.actors.push(gymnast,shooter);
  sequenceRoll([[1,1],6]); // 2d6 = 2 (missed 7 by 5), then 1d6 = 6 -> 6 - 4 = 2 damage
  const report=await command("skillCheck",gymnast,{skill:"acrobatics"});
  assert.match(report,/stunt fall 1d6-4 \[6\] = 2 damage/);
  assert.equal(gymnast.system.health.value,1);

  // Defense modifier applies when fired on with Compendium enabled, and NOT in Classic-only mode
  gymnast.system.health.value=3;
  gymnast.system.campaign=campaignOf([{key:"acrobatics",level:4}]); // -2 enemy to-hit
  await command("setupPersonal",shooter,{preset:"rifle"});
  const rifle=shooter.items.at(-1);
  token(shooter,200,200,0);
  const gymTok=token(gymnast,400,200,0);
  canvas.scene=scene;
  await command("start");
  await command("pedestrianPace",gymnast,{pace:"stationary"});
  await command("finishPedestrianMove",shooter);
  await command("finishPedestrianMove",gymnast);
  sequenceRoll([[4,4],3]);
  const shot=await command("personalAttack",shooter,{itemId:rifle.id,targetUuid:gymTok.uuid});
  assert.match(shot,/"acrobatics":-2/);

  // Vehicle weapon firing on acrobatic pedestrian also applies -floor(level/2)
  await command("end");
  const pilot=driver("Pilot"),car=vehicle("Car",pilot);
  game.actors.push(pilot,car);
  await command("preset",car,{preset:"gun",mount:"front"});
  const mg=car.items.contents.find(i=>i.type==="weapon");
  token(car,400,400,0);
  await command("start");
  await command("pedestrianPace",gymnast,{pace:"stationary"});
  await command("finishPedestrianMove",shooter);
  await command("finishPedestrianMove",gymnast);
  sequenceRoll([[5,5],3]);
  const vehShot=await command("attack",car,{itemId:mg.id,person:pilot.id,targetUuid:gymTok.uuid});
  assert.match(vehShot,/"acrobatics":-2/);
});

test("Archery rules: to-hit bonus on bows/crossbows and +1 Archery point on bow combat (p. 40)",async()=>{
  assert.equal(isArcheryWeapon({system:{personalProfile:"bow"}}),true);
  assert.equal(isArcheryWeapon({system:{personalProfile:"crossbow"}}),true);
  assert.equal(isArcheryWeapon({system:{personalProfile:"avCrossbow"}}),true);
  assert.equal(isArcheryWeapon({system:{personalProfile:"rifle"}}),false);
  assert.equal(archerySkillModifier({health:{value:3},campaign:{skills:[]}}).total,-2);
  assert.equal(archerySkillModifier({health:{value:3},campaign:{skills:[{key:"archery",level:3}]}}).total,3);
  assert.equal(archerySkillModifier({health:{value:2},campaign:{skills:[{key:"archery",level:3}]}}).total,1);

  // Fight award grants 1 point toward Archery when entering combat with a bow
  const awards=fightAwards({
    kind:"road",
    people:[
      {id:"a",name:"Archer",side:"good",prestige:0,kills:0,hurt:false,dead:false,onFoot:true,footAttack:true,bowCombat:true},
      {id:"b",name:"Raider",side:"bad",prestige:0,kills:0,hurt:false,dead:false,onFoot:true,footAttack:true}
    ],
    attacks:[{from:"a",to:"b"}]
  });
  const archerRow=awards.people.find(p=>p.id==="a");
  assert.ok(archerRow.lines.some(line=>line.type==="specific"&&line.skill==="archery"&&line.amount===1));

  // Service test: Compendium + Dueltrack uses Archery instead of Handgunner for bow shots
  allow(BOOK,"dueltrack-1986");
  const archer=driver("Archer"),foe=driver("Foe");
  archer.system.campaign=campaignOf([{key:"archery",level:3},{key:"handgunner",level:0}]);
  game.actors.push(archer,foe);
  await command("setupPersonal",archer,{preset:"bow"});
  const bow=archer.items.at(-1);
  token(archer,200,200,0);
  const foeTok=token(foe,350,200,0);
  canvas.scene=scene;
  await command("start");
  await command("pedestrianPace",foe,{pace:"stationary"});
  await command("finishPedestrianMove",archer);
  await command("finishPedestrianMove",foe);
  sequenceRoll([[4,4],4]);
  const shot=await command("personalAttack",archer,{itemId:bow.id,targetUuid:foeTok.uuid});
  assert.match(shot,/"skill":3/);
});

test("Blade rules: to-hit bonus, Compendium sword, and parrying another blade attack (p. 40)",async()=>{
  assert.equal(isEdgedWeapon(PERSONAL_PRESETS.compendiumSword),true);
  assert.equal(isEdgedWeapon(PERSONAL_PRESETS.blade),true);
  assert.equal(isEdgedWeapon(PERSONAL_PRESETS.bat),false);
  assert.equal(bladeSkillModifier({health:{value:3},campaign:{skills:[{key:"blade",level:2}]}},{useBladeSkill:true}).total,2);
  assert.equal(bladeSkillModifier({health:{value:3},campaign:{skills:[{key:"blade",level:2}]}},{useBladeSkill:false}).total,-2);
  assert.equal(bladeParry({dice:8,level:2,attackMargin:3}).parried,true); // 8 + 2 - 3 = 7
  assert.equal(bladeParry({dice:7,level:2,attackMargin:3}).parried,false); // 7 + 2 - 3 = 6
  assert.throws(()=>bladeParry({dice:10,level:-1,attackMargin:0}),/Blade skill/);

  allow();
  const fencer=driver("Fencer"),defender=driver("Defender");
  fencer.system.campaign=campaignOf([{key:"blade",level:2}]);
  defender.system.campaign=campaignOf([{key:"blade",level:3}]);
  game.actors.push(fencer,defender);
  await command("setupPersonal",fencer,{preset:"compendiumSword"});
  const swordA=fencer.items.at(-1);
  await command("setupPersonal",defender,{preset:"compendiumSword"});
  assert.equal(hasParryBlade(defender.items.contents),true);

  token(fencer,200,200,0);
  const defTok=token(defender,225,200,0);
  canvas.scene=scene;
  await command("start");
  await command("pedestrianPace",fencer,{pace:"stationary"});
  await command("pedestrianPace",defender,{pace:"stationary"});
  await command("finishPedestrianMove",fencer);
  await command("finishPedestrianMove",defender);

  // Attack: 2d6 = 9, modifiers: +1 stationary firer, +1 stationary target, -3 pedestrian, +2 blade = +1 => total 10 vs 7 (margin 3)
  // Non-GM attacker cannot trigger defender's parry on meleeAttack
  const asOwner=(action,actor,payload={})=>execute({action,actorUuid:actor.uuid,payload:{phase:phaseKey(encounter()),...payload}},owner);
  fencer.testUserPermission=(user)=>user===owner||user.isGM;
  await assert.rejects(asOwner("meleeAttack",fencer,{targetUuid:defTok.uuid,mode:"blade",itemId:swordA.id,parry:true}),/Only the defender/);

  // Attack hits and queues a parryable blade hit; defender (not attacker!) parries and cancels the queued damage
  sequenceRoll([[5,4],6]); // 2d6 = 9 (+1 mods = 10 vs 7, margin 3), damage die 6 (1d6-3 = 3 damage queued)
  const melee=await command("meleeAttack",fencer,{targetUuid:defTok.uuid,mode:"blade",itemId:swordA.id});
  assert.match(melee,/"skill":2/);
  assert.equal(saved.pending.length,1);
  assert.equal(saved.pending[0].bladeParry.margin,3);

  // Attacker's owner cannot roll defender's bladeParry; stunned defender cannot parry; defender's owner parries and cancels queued hit!
  defender.testUserPermission=(user)=>user.isGM;
  await assert.rejects(asOwner("bladeParry",defender),/Own the character record/);
  defender.testUserPermission=(user)=>user===owner||user.isGM;
  defender.system.personalEffects={stunned:5};
  await assert.rejects(asOwner("bladeParry",defender),/incapacitated or stunned/);
  defender.system.personalEffects={stunned:0};
  sequenceRoll([[4,4]]); // 8 + 3 blade - 3 margin = 8 >= 7 -> parried!
  const parry=await asOwner("bladeParry",defender);
  assert.match(parry,/parried — queued damage cancelled/);
  assert.equal(saved.pending.length,0);
  await phases(1);
  assert.equal(defender.system.health.value,3,"parried blade attack dealt no damage at phase end");

  // Standalone bladeParry command when no queued hit is pending
  sequenceRoll([[5,4]]);
  const standalone=await command("bladeParry",defender,{attackMargin:2});
  assert.match(standalone,/Blade parry \(attack margin -2\): 2d6 9, total 10; parried/);
});

test("Bodybuilding rules: repeating carry/DP/weight cycle matches printed +4 and +7 examples and updates health.max (p. 40)",async()=>{
  assert.deepEqual(bodybuildingBenefits(-1),{level:-1,extraCarryLbs:0,extraDP:0,extraBodyWeightLbs:0,maxDP:3,bodyWeightLbs:150,unpenalizedCarryLbs:20});
  assert.deepEqual(bodybuildingBenefits(0),{level:0,extraCarryLbs:25,extraDP:0,extraBodyWeightLbs:0,maxDP:3,bodyWeightLbs:150,unpenalizedCarryLbs:45});
  assert.deepEqual(bodybuildingBenefits(1),{level:1,extraCarryLbs:25,extraDP:1,extraBodyWeightLbs:0,maxDP:4,bodyWeightLbs:150,unpenalizedCarryLbs:45});
  assert.deepEqual(bodybuildingBenefits(2),{level:2,extraCarryLbs:25,extraDP:1,extraBodyWeightLbs:25,maxDP:4,bodyWeightLbs:175,unpenalizedCarryLbs:45});
  assert.deepEqual(bodybuildingBenefits(4),{level:4,extraCarryLbs:50,extraDP:2,extraBodyWeightLbs:25,maxDP:5,bodyWeightLbs:175,unpenalizedCarryLbs:70});
  assert.deepEqual(bodybuildingBenefits(7),{level:7,extraCarryLbs:75,extraDP:3,extraBodyWeightLbs:50,maxDP:6,bodyWeightLbs:200,unpenalizedCarryLbs:95});
  assert.equal(characterMaxDP({campaign:{skills:[{key:"bodybuilding",level:4}]}}),5);
  assert.equal(characterBodyWeight({campaign:{skills:[{key:"bodybuilding",level:7}]}}),200);

  allow();
  const lifter=driver("Lifter");
  lifter.system.campaign=campaignOf([],{general:0,months:0,fundsBase:0});
  game.actors.push(lifter);
  await command("startingSkills",lifter,{allocations:{driving:0,bodybuilding:1}}); // 10 + 20 = 30 pts -> +1 BB => 4 DP
  assert.equal(characterSkill(lifter.system,"bodybuilding"),1);
  assert.equal(lifter.system.health.max,4);
  assert.equal(lifter.system.health.value,4);

  // Train up to +4 -> max DP 5, body weight 175 lb
  await command("recordCampaign",lifter,{kind:"general",amount:40,note:"Training"});
  await command("improveSkill",lifter,{skill:"bodybuilding"}); // +2
  await command("improveSkill",lifter,{skill:"bodybuilding"}); // +3
  const to4=await command("improveSkill",lifter,{skill:"bodybuilding"}); // +4
  assert.match(to4,/max DP 5, body weight 175 lb, \+50 lb alternate carry/);
  assert.equal(lifter.system.health.max,5);
  assert.equal(lifter.system.health.value,5);
});

test("Explosives rules: mishap table on failed check and optional emplacement check (p. 41)",async()=>{
  assert.equal(explosivesMishap(2).code,"premature");
  assert.equal(explosivesMishap(3).code,"early");
  assert.equal(explosivesMishap(4).code,"early");
  assert.equal(explosivesMishap(5).code,"halfDamage");
  assert.equal(explosivesMishap(6).code,"halfDamage");
  assert.equal(explosivesMishap(7).code,"dud");
  assert.equal(explosivesMishap(9).code,"dud");
  assert.equal(explosivesMishap(10).code,"late");
  assert.equal(explosivesMishap(11).code,"late");
  assert.equal(explosivesMishap(12).code,"doubleDamage");

  allow();
  const sapper=driver("Sapper"),bystander=driver("Bystander");
  sapper.system.campaign=campaignOf([{key:"explosives",level:0}]);
  game.actors.push(sapper,bystander);

  // Standalone Explosives skill check failure rolls mishap table
  sequenceRoll([[2,2],[6,6]]); // fail 4 < 7, then mishap 12 = double damage
  const checkReport=await command("skillCheck",sapper,{skill:"explosives"});
  assert.match(checkReport,/Explosives mishap 2d6 12: Detonation deals double normal damage/);

  // Emplace with explosivesCheck: true -> dud prevents damage
  await command("setupPersonal",sapper,{preset:"limpetMine"});
  const mine=sapper.items.at(-1);
  token(sapper,200,200,0);
  token(bystander,225,200,0);
  canvas.scene=scene;
  await command("start");
  await command("pedestrianPace",bystander,{pace:"stationary"});
  await command("finishPedestrianMove",sapper);
  await command("finishPedestrianMove",bystander);
  sequenceRoll([[2,2],[4,4]]); // fail check (4), mishap roll 8 = dud
  const placed=await command("emplaceExplosive",sapper,{itemId:mine.id,delay:1,explosivesCheck:true});
  assert.match(placed,/Dud: the explosive fails to detonate/);
  for(let i=0;i<5;i++)await command("next");
  assert.equal(bystander.system.health.value,3,"dud explosive deals no damage");
});

test("Stealth rules: on-foot only, refused under direct observation, lighting/terrain/camouflage modifiers (p. 42)",async()=>{
  assert.throws(()=>stealthCheckTerms({onFoot:false}),/only on foot/);
  assert.throws(()=>stealthCheckTerms({onFoot:true,underObservation:true}),/direct observation/);
  assert.equal(stealthCheckTerms({lighting:"good",terrain:"open",camouflage:false}).total,-8);
  assert.equal(stealthCheckTerms({lighting:"average",terrain:"dense",camouflage:true}).total,1);
  assert.equal(stealthCheckTerms({lighting:"fair",terrain:"standard",camouflage:false}).total,-1);
  assert.equal(stealthCheckTerms({lighting:"poor",terrain:"dense",camouflage:true}).total,4);

  allow();
  const sneaks=driver("Sneak");
  sneaks.system.campaign=campaignOf([{key:"stealth",level:1}]);
  game.actors.push(sneaks);
  await assert.rejects(command("skillCheck",sneaks,{skill:"stealth",underObservation:true}),/direct observation/);
  sneaks.system.onFoot=false;
  await assert.rejects(command("skillCheck",sneaks,{skill:"stealth"}),/only on foot/);
  sneaks.system.onFoot=true;
  sequenceRoll([[3,3]]); // 6 + 1 skill - 3 average + 2 dense + 2 camo = 8 >= 7
  const stealthRoll=await command("skillCheck",sneaks,{skill:"stealth",stealthLighting:"average",stealthTerrain:"dense",stealthCamouflage:true});
  assert.match(stealthRoll,/Average lighting -3, Forest, jungle or dense cover \+2, camouflage \+2/);
  assert.match(stealthRoll,/total 8; success/);
});

test("Full Swimming rules: speed tiers, water clothing GE, encumbrance sinking, 90-deg turns, breath-holding, and deep-water movement (p. 42)",async()=>{
  assert.deepEqual([-1,0,1,2,3,4,5].map(l=>baseSwimSpeed(l,{fins:false})),[0,2.5,2.5,5,5,5,5]);
  assert.equal(baseSwimSpeed(4,{fins:true}),7.5);
  assert.equal(swimEncumbrancePenalty({ge:3}),0);
  assert.equal(swimEncumbrancePenalty({ge:4}),2.5);
  assert.equal(swimEncumbrancePenalty({ge:6}),2.5);
  assert.equal(swimEncumbrancePenalty({ge:7}),5);
  assert.equal(swimEncumbrancePenalty({ge:9}),5);
  assert.equal(swimEncumbrancePenalty({ge:10}),7.5);
  assert.equal(swimEncumbrancePenalty({weightLbs:15,bodyWeightLbs:150}),0);
  assert.equal(swimEncumbrancePenalty({weightLbs:30,bodyWeightLbs:150}),2.5);
  assert.equal(swimEncumbrancePenalty({weightLbs:45,bodyWeightLbs:150}),5);
  assert.equal(swimEncumbrancePenalty({weightLbs:46,bodyWeightLbs:150}),7.5);
  assert.equal(swimStatus({level:-1,ge:3}).treading,true);
  assert.equal(swimStatus({level:-1,ge:4}).sinking,true);
  assert.equal(swimStatus({level:0,ge:4}).treading,true);
  assert.equal(swimStatus({level:0,ge:7}).sinking,true);
  assert.equal(swimStatus({level:2,ge:4}).speed,2.5);
  assert.equal(swimTurnAllowed(0,90),true);
  assert.equal(swimTurnAllowed(0,91),false);
  assert.equal(breathHoldMaxSeconds(-1),0);
  assert.equal(breathHoldMaxSeconds(0),30);
  assert.equal(breathHoldMaxSeconds(2),50);
  assert.equal(breathHoldStatus({level:0,elapsedPhases:100}).remainingSeconds,10);
  assert.equal(breathHoldStatus({level:0,elapsedPhases:150}).exhausted,true);
  assert.equal(waterClothingGE({bodyArmorType:"standard",bodyArmor:{value:3}}),2);
  assert.equal(waterClothingGE({bodyArmorType:"improved",bodyArmor:{value:6}}),3);
  assert.equal(waterClothingGE({bodyArmorType:"standard",bodyArmor:{value:3},wornFireSuit:"suit1"},[{id:"suit1",system:{}}]),4);

  // Trained swimmer enters deep water without fins when Compendium is allowed, and tracks breath-holding
  allow();
  const swimmer=driver("Swimmer");
  swimmer.system.campaign=campaignOf([{key:"swimming",level:2}]); // 5 mph, 50s breath hold
  game.actors.push(swimmer);
  assert.equal(waterEncumbranceGE(swimmer.system,swimmer.items.contents),0);
  const panel=aquaticPanel(swimmer,{});
  assert.ok(panel&&panel.canHoldBreath&&panel.swim.speed===5&&panel.breath.maxSeconds===50);

  // Breath-holding underwater timer expires after 50 s (250 phases)
  assert.match(await command("waterGear",swimmer,{job:"immersion",mode:"underwater"}),/holding breath up to 50 s, 5 mph/);
  assert.match(await command("waterGear",swimmer,{job:"time",seconds:40,weather:"calm"}),/10 s of 50 s left/);
  assert.match(await command("waterGear",swimmer,{job:"time",seconds:10,weather:"calm"}),/breath exhausted after 50 s/);
  assert.equal(swimmer.system.waterExposure.drowning,true);
  await command("waterGear",swimmer,{job:"immersion",mode:"dry"});

  // Deep-water movement without fins at 5 mph, plus 90-degree turn enforcement and sinking refusal
  token(swimmer,150,200,0);
  waterRegion("River",8,200,0,400,600);
  canvas.scene=scene;
  await command("start");
  const swStep=await command("movePedestrian",swimmer,{dx:1,dy:0});
  assert.match(swStep,/swimming at 5 mph \(Compendium p\. 42\)/);
  await command("finishPedestrianMove",swimmer);
  await phases(1); // phase 2
  await command("finishPedestrianMove",swimmer);
  await phases(1); // phase 3: next 5 mph step; 180-deg turn West is refused, 90-deg turn South succeeds
  await assert.rejects(command("movePedestrian",swimmer,{dx:-1,dy:0}),/up to 90 degrees/);
  const swTurn=await command("movePedestrian",swimmer,{dx:0,dy:1});
  assert.match(swTurn,/swimming at 5 mph/);
  await command("finishPedestrianMove",swimmer);

  // Sinking swimmer (too much GE without fins) is refused entry into deep water and triggers drowning at surface
  await command("end");
  const heavy=driver("Heavy");
  heavy.system.campaign=campaignOf([{key:"swimming",level:0}]); // 2.5 mph base without fins
  game.actors.push(heavy);
  await command("setupPersonal",heavy,{preset:"bodyArmor"});
  await command("wearPersonalArmor",heavy,{itemId:heavy.items.at(-1).id}); // +2 water GE
  await command("setupPersonal",heavy,{preset:"tools"}); // +6 GE -> total 8 water GE (-5 mph -> sinking!)
  assert.equal(waterEncumbranceGE(heavy.system,heavy.items.contents),8);
  assert.equal(waterClothingGE({bodyArmorType:"standard",bodyArmor:{value:3},wornArmor:"adg"},[{id:"adg",system:{divingSet:true}}]),0,"armored diving gear is not double-counted");
  token(heavy,150,250,0);
  await command("start");
  await assert.rejects(command("movePedestrian",heavy,{dx:1,dy:0}),/Too encumbered to swim/);
  await command("end");
  await command("waterGear",heavy,{job:"immersion",mode:"surface"});
  const sinkRep=await command("waterGear",heavy,{job:"time",seconds:5,weather:"calm"});
  assert.match(sinkRep,/sinking/);
  assert.equal(heavy.system.waterExposure.drowning,true);
});

test("tripod Archery + Acrobatics defense and premature/half/double Explosives mishaps",async()=>{
  allow(BOOK,"dueltrack-1986");
  const gunner=driver("Arbalist"),acrobat=driver("Tumbler");
  gunner.system.campaign=campaignOf([{key:"archery",level:2}]);
  acrobat.system.campaign=campaignOf([{key:"acrobatics",level:4}]);
  game.actors.push(gunner,acrobat);
  await command("setupPersonal",gunner,{preset:"avCrossbow"});
  const avx=gunner.items.at(-1);
  token(gunner,200,200,0);
  const acroTok=token(acrobat,500,200,0);
  canvas.scene=scene;
  await command("start");
  await command("pedestrianPace",acrobat,{pace:"stationary"});
  await command("finishPedestrianMove",gunner);
  await command("finishPedestrianMove",acrobat);
  await command("changeTripod",gunner,{itemId:avx.id,mode:"laidDown"});
  await phases(5);
  await command("finishPedestrianMove",gunner);
  await command("finishPedestrianMove",acrobat);
  sequenceRoll([[5,5],[3,3]]);
  const tripodShot=await command("fireTripod",gunner,{itemId:avx.id,targetUuid:acroTok.uuid});
  assert.match(tripodShot,/"skill":2/);
  assert.match(tripodShot,/"acrobatics":-2/);

  // Premature detonation (mishap 2) and double-damage mishap (12) on emplaceExplosive
  await phases(1);
  await command("end");
  const sapper=driver("Blaster"),victim=driver("TargetPed");
  sapper.system.campaign=campaignOf([{key:"explosives",level:0}]);
  game.actors.push(sapper,victim);
  await command("setupPersonal",sapper,{preset:"limpetMine"});
  const mine1=sapper.items.at(-1);
  await command("setupPersonal",sapper,{preset:"limpetMine"});
  const mine2=sapper.items.at(-1);
  token(sapper,200,300,0);
  token(victim,225,300,0);
  await command("start");
  await command("pedestrianPace",victim,{pace:"stationary"});
  await command("finishPedestrianMove",sapper);
  await command("finishPedestrianMove",victim);

  // Mishap 12 = double damage: 1d6=3 -> doubled to 6 damage!
  sequenceRoll([[2,2],[6,6],3]); // fail check (4), mishap 12, later burst 3
  const doublePlaced=await command("emplaceExplosive",sapper,{itemId:mine1.id,delay:1,explosivesCheck:true});
  assert.match(doublePlaced,/double normal damage/);
  await phases(5);
  assert.equal(victim.system.health.value,3-6,"double damage mishap doubled 3 to 6");

  // Mishap 2 = premature detonation immediately while setting it!
  sapper.system.health.value=3;
  await command("finishPedestrianMove",sapper);
  sequenceRoll([[2,2],[1,1],4]); // fail check (4), mishap 2, immediate burst 4
  const prem=await command("emplaceExplosive",sapper,{itemId:mine2.id,delay:5,explosivesCheck:true});
  assert.match(prem,/Premature detonation/);
  await phases(1);
  assert.equal(sapper.system.health.value,3-4,"premature detonation injured sapper immediately");

  // Mishap 5 = half damage scales structural fixed-obstacle damage before applying it
  await command("end");
  sapper.system.health.value=3;
  sapper.system.medical={};
  victim.system.health.value=3;
  victim.system.medical={};
  await command("setupPersonal",sapper,{preset:"limpetMine"});
  const mine3=sapper.items.at(-1);
  const block=new RegionDocument();
  block.name="Wall block";block.documentName="Region";block.uuid=`Scene.scene.Region.${block.id}`;
  Object.assign(block.source,{name:"Wall block",shapes:[{type:"rectangle",x:200,y:300,width:50,height:50,anchorX:0,anchorY:0,rotation:0,gridBased:false,hole:false}],flags:{"ballistic-asphalt":{terrain:{kind:"fixedObstacle",dp:10}}}});
  block.update=async update=>{for(const [path,value] of Object.entries(update))mergePath(block.source,path,value);return block;};
  block.unsetFlag=async(scope,key)=>{delete block.source.flags?.[scope]?.[key];return block;};
  scene.regions.push(block);
  await command("start");
  await command("finishPedestrianMove",sapper);
  await command("finishPedestrianMove",victim);
  sequenceRoll([[2,2],[2,3],4]); // fail check (4), mishap 5 (half damage), burst 4 -> 2 structural damage!
  const halfPlaced=await command("emplaceExplosive",sapper,{itemId:mine3.id,delay:1,explosivesCheck:true});
  assert.match(halfPlaced,/half normal damage/);
  await phases(5);
  assert.equal(block.source.flags["ballistic-asphalt"].terrain.dp,8,"half-damage mishap halved structural damage from 4 to 2 (10 -> 8 DP)");

  // Mishap 12 = double damage with blast roll 4 (would fail die(8) if pre-scaled!) deals 8 structural damage (10 -> 2 DP)
  await command("end");
  sapper.system.health.value=3;sapper.system.medical={};sapper.system.lastFired="";
  victim.system.health.value=3;victim.system.medical={};victim.system.lastFired="";
  await command("setupPersonal",sapper,{preset:"limpetMine"});
  const mine4=sapper.items.at(-1);
  block.source.flags["ballistic-asphalt"].terrain.dp=10;
  await command("start");
  await command("finishPedestrianMove",sapper);
  await command("finishPedestrianMove",victim);
  sequenceRoll([[2,2],[6,6],4]); // fail check (4), mishap 12 (double), burst 4 -> 8 structural damage (10 -> 2 DP)
  await command("emplaceExplosive",sapper,{itemId:mine4.id,delay:1,explosivesCheck:true});
  await phases(5);
  assert.equal(block.source.flags["ballistic-asphalt"].terrain.dp,2,"double-damage mishap doubled blast roll 4 to 8 structural damage (10 -> 2 DP)");
});

test("Regression: untrained fins respect Compendium sinking/speed, swimmer collisions use skill speed, and stored-rifle bayonets cannot parry",async()=>{
  allow();
  // 1. Bayonet attached to a rifle stored inside a backpack cannot parry
  const holder=driver("Holder");
  holder.system.campaign=campaignOf([{key:"blade",level:2}]);
  game.actors.push(holder);
  await command("setupPersonal",holder,{preset:"backpack"});
  const pack=holder.items.at(-1);
  await command("changeBackpack",holder,{itemId:pack.id,mode:"laidDown"});
  await command("setupPersonal",holder,{preset:"rifle"});
  const rifle=holder.items.at(-1);
  await command("setupPersonal",holder,{preset:"blade"});
  const bayonet=holder.items.at(-1);
  await command("attachBayonet",holder,{itemId:bayonet.id,rifleId:rifle.id});
  sequenceRoll([2]);
  await command("movePersonalStorage",holder,{itemId:rifle.id,packId:pack.id});
  assert.equal(hasParryBlade(holder.items.contents),false);
  await assert.rejects(command("bladeParry",holder,{attackMargin:0}),/available edged weapon/);

  // 2. Swim fins give uniform 7.5 mph base (no skill inversion) AND enforce Compendium encumbrance penalties
  const novice=driver("Novice"),trained=driver("Trained");
  trained.system.campaign=campaignOf([{key:"swimming",level:0}]);
  game.actors.push(novice,trained);
  await command("setupPersonal",novice,{preset:"swimFins",initialMode:"worn"});
  await command("setupPersonal",trained,{preset:"swimFins",initialMode:"worn"});
  assert.equal(baseSwimSpeed(-1,{fins:true}),7.5);
  assert.equal(baseSwimSpeed(0,{fins:true}),7.5);
  // Heavy encumbrance (10 water GE -> -7.5 mph penalty) slows fins swimmers to 0 mph uniformly
  await command("setupPersonal",novice,{preset:"bodyArmor"});
  await command("wearPersonalArmor",novice,{itemId:novice.items.at(-1).id}); // +2 water GE
  await command("setupPersonal",novice,{preset:"fireSuit"});
  await command("wearFireSuit",novice,{itemId:novice.items.at(-1).id}); // +2 water GE
  await command("setupPersonal",novice,{preset:"tools"}); // +6 GE -> total 10 water GE (-7.5 mph -> 0 mph)
  waterRegion("Lagoon",8,200,0,400,600);
  token(novice,150,200,0);
  token(trained,150,250,0);
  canvas.scene=scene;
  await command("start");
  await assert.rejects(command("movePedestrian",novice,{dx:1,dy:0}),/Encumbrance slows swimming to 0 mph/);
  assert.match(await command("movePedestrian",trained,{dx:1,dy:0}),/swimming at 7\.5 mph with swim fins/);
  await command("end");

  // 3. Two Swimming-0 characters colliding head-on in deep water collide at 5 mph (2.5 + 2.5), not 12.5 mph
  resetGameplay();
  allow();
  const s1=driver("SwimmerA"),s2=driver("SwimmerB");
  s1.system.campaign=campaignOf([{key:"swimming",level:0}]);
  s2.system.campaign=campaignOf([{key:"swimming",level:0}]);
  game.actors.push(s1,s2);
  waterRegion("Channel",8,0,0,600,600);
  token(s1,200,200,0);
  token(s2,250,200,0);
  canvas.scene=scene;
  await command("start");
  // Move s2 one square West (towards s1) on Phase 1 at 2.5 mph (Swimming 0)
  await command("movePedestrian",s2,{dx:-1,dy:0});
  // Now s1 moves East into s2's square: head-on at 2.5 + 2.5 = 5 mph (1d6-5 -> die 6 = 1 damage? Wait: 5 mph is 1d6-5 -> 1; 12.5 mph would be 1d6-3!)
  sequenceRoll([5]);
  const collide=await command("movePedestrian",s1,{dx:1,dy:0});
  assert.match(collide,/head-on at 5 mph/);
  await command("end");

  // 4. Untrained non-swimmer already in deep water cannot move deep->deep, but can step onto dry shore
  resetGameplay();
  allow();
  const nonSwimmer=driver("NonSwimmer");
  game.actors.push(nonSwimmer);
  waterRegion("DeepPool",8,200,0,400,600);
  token(nonSwimmer,187.5,200,0); // square [2.00", 2.25"] inside DeepPool [2.00", 6.00"]; dx=-1 reaches dry shore [1.75", 2.00"]
  canvas.scene=scene;
  await command("start");
  await assert.rejects(command("movePedestrian",nonSwimmer,{dx:1,dy:0}),/only tread water \(0 mph\) or step onto shore/);
  assert.match(await command("movePedestrian",nonSwimmer,{dx:-1,dy:0}),/moved one quarter-inch square/);
  await command("end");

  // 5. Crawling in deep water is still capped by Swimming speed (2.5 mph -> phase 2 has 0 steps, phase 1 has 0.25")
  resetGameplay();
  allow();
  const crawler=driver("Crawler");
  crawler.system.campaign=campaignOf([{key:"swimming",level:0}]);
  game.actors.push(crawler);
  waterRegion("Canal",8,0,0,600,600);
  token(crawler,200,200,0);
  canvas.scene=scene;
  await command("start");
  await command("dropProne",crawler);
  await command("pedestrianPace",crawler,{pace:"crawl"});
  await command("finishPedestrianMove",crawler);
  await phases(1); // phase 2: crawling normally gets 0.25" on phases 2 & 4, but 2.5 mph swim cap gives 0 on phase 2!
  await assert.rejects(command("movePedestrian",crawler,{dx:1,dy:0}),/Swimming at 2\.5 mph leaves no step/);
  await command("end");

  // 6. bladeParry refuses a queued hit that has already started resolving
  resetGameplay();
  allow();
  const duelist=driver("Fencer");
  duelist.system.campaign=campaignOf([{key:"blade",level:3}]);
  game.actors.push(duelist);
  await command("setupPersonal",duelist,{preset:"compendiumSword"});
  token(duelist,200,200,0);
  canvas.scene=scene;
  await command("start");
  saved.pending.push({actorUuid:duelist.uuid,amount:2,bladeParry:{margin:1,attackerName:"Foe",attempted:false}});
  saved.hitStarted=true;
  await assert.rejects(command("bladeParry",duelist),/already started resolving/);

  // 7. Underwater breath-holding mode receives the same underwater laser attenuation as diving mode
  resetGameplay();
  allow();
  const shooter=driver("Gunner"),submerged=driver("Submerged");
  submerged.system.campaign=campaignOf([{key:"swimming",level:2}]);
  const car=vehicle("LaserCar",shooter);
  game.actors.push(shooter,submerged,car);
  car.system.power={value:20,max:20};
  await car.createEmbeddedDocuments("Item",[{name:"Plant",type:"component",system:{kind:"plant",durability:{value:10,max:10}}}]);
  await command("preset",car,{preset:"laser",mount:"front"});
  const laser=car.items.contents.find(i=>i.type==="weapon");
  token(car,200,400,0);
  const subTok=token(submerged,200,100,0); // 3" north
  canvas.scene=scene;
  await command("waterGear",submerged,{job:"immersion",mode:"underwater"});
  await command("start");
  await command("finishPedestrianMove",submerged);
  sequenceRoll([[6,6],[6,6,6]]); // hit easily, 3d6 = 18 raw laser damage attenuated by 3" underwater!
  await command("attack",car,{itemId:laser.id,targetUuid:subTok.uuid});
  assert.ok(saved.pending.at(-1).amount<18,`underwater mode attenuated laser damage (${saved.pending.at(-1).amount} < 18)`);
});

test("Classic-only mode leaves skills hidden and Classic behavior unchanged",async()=>{
  const classic=driver("Classic");
  game.actors.push(classic);
  for(const skill of ["acrobatics","archery","blade","bodybuilding","explosives","stealth","swimming"]) {
    await assert.rejects(command("skillCheck",classic,{skill}),/which this world does not allow/);
  }
  await assert.rejects(command("bladeParry",classic,{attackMargin:0}),/which this world does not allow/);
  await assert.rejects(command("waterGear",classic,{job:"immersion",mode:"underwater"}),/which this world does not allow/);
  assert.equal(aquaticPanel(classic,{}),null);
});
