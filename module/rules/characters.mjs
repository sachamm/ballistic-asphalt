// SPDX-License-Identifier: GPL-3.0-only
import {choice,finite} from "./validation.mjs";
import {requireAllowedSource} from "./publications.mjs";
import {CLASSIC_RULESET,isDeluxeRuleset} from "./ruleset.mjs";
import {DELUXE_ADVANCEMENT_POINTS,DELUXE_CORE_SKILLS,DELUXE_FREE_SKILLS,deluxeAdvancementPlan} from "./deluxe/combat.mjs";

const CLASSIC_SKILLS={driving:"Driving",gunnery:"Gunnery",cyclist:"Cyclist",handgunner:"Personal weapons",mechanic:"Mechanic",running:"Running",climbing:"Climbing",areaKnowledge:"Area knowledge",computerTech:"Computer tech",fastTalk:"Fast-talk",luck:"Luck",martialArts:"Martial arts",paramedic:"Paramedic",security:"Security",streetwise:"Streetwise"};
// Compendium, second edition (1990), pp. 40-42: optional skills from the
// Compendium, including combat/physical skills (Acrobatics, Archery, Blade,
// Bodybuilding, Explosives, Stealth, Swimming), vehicle family skills, and
// referee skills. `requires` names a skill the character must already have at
// base level (p. 40). A world offers them only when its GM allows the
// publication; a character who already has one keeps using it.
export const OPTIONAL_SKILLS=Object.freeze(Object.fromEntries(Object.entries({
  acrobatics:["Acrobatics",40],animalHandling:["Animal handling",40],archery:["Archery",40],blade:["Blade",40],boatPilot:["Boat pilot",40],bodybuilding:["Bodybuilding",40],communications:["Communications",40],engineering:["Engineering",40,"mechanic"],
  espionage:["Espionage",40],explosives:["Explosives",41],helicopterPilot:["Helicopter pilot",41],hobbies:["Hobbies and arts",41],hoverPilot:["Hover pilot",41],journalism:["Journalism",41],law:["Law",41],leadership:["Leadership",41],
  navigation:["Navigation",42],politics:["Politics",42],science:["Science",42],stealth:["Stealth",42],survival:["Survival",42],swimming:["Swimming",42],teaching:["Teaching",42],theft:["Theft",42],trucker:["Trucker",42]
}).map(([key,[label,page,requires]])=>[key,Object.freeze({label,source:Object.freeze({publication:"compendium-2e-1990",page}),...(requires?{requires}:{})})])));
export const SKILLS={...CLASSIC_SKILLS,...Object.fromEntries(Object.entries(OPTIONAL_SKILLS).map(([key,{label}])=>[key,label]))};
const CLASSIC_ONLY_SKILL_SOURCE=Object.freeze({publication:"classic-2014",page:40});
// A skill's source label; null for the active ruleset's core skills.
export const skillSource=(key,{ruleset=CLASSIC_RULESET}={})=>{
  if(isDeluxeRuleset(ruleset)) {
    if(DELUXE_CORE_SKILLS.includes(key))return null;
    return OPTIONAL_SKILLS[key]?.source??CLASSIC_ONLY_SKILL_SOURCE;
  }
  return OPTIONAL_SKILLS[key]?.source??null;
};
const offered=(key,allowed,{ruleset=CLASSIC_RULESET}={})=>{
  if(isDeluxeRuleset(ruleset)) {
    if(DELUXE_CORE_SKILLS.includes(key))return true;
    const source=OPTIONAL_SKILLS[key]?.source;
    return Boolean(source&&allowed instanceof Set&&allowed.has(source.publication));
  }
  const source=skillSource(key);
  return !source||(allowed instanceof Set&&allowed.has(source.publication));
};
// The skills a world offers to learn. `allowed` is its set of publications
// (module/rules/publications.mjs); without one, only the base skills.
export const offeredSkills=(allowed,{ruleset=CLASSIC_RULESET}={})=>Object.keys(SKILLS).filter(key=>offered(key,allowed,{ruleset}));
// A hidden skill can still be rolled, and earn points, by a character who has it.
export const usableSkills=(system,allowed,{ruleset=CLASSIC_RULESET}={})=>Object.keys(SKILLS).filter(key=>offered(key,allowed,{ruleset})||characterSkill(system,key,{ruleset})>=0);
function requireOffered(key,allowed,{ruleset=CLASSIC_RULESET}={}) {
  if(!offered(key,allowed,{ruleset})) {
    const source=skillSource(key,{ruleset});
    if(isDeluxeRuleset(ruleset)&&source===CLASSIC_ONLY_SKILL_SOURCE) {
      throw new Error(`${SKILLS[key]} is not a core skill in Original (Deluxe 1985).`);
    }
    requireAllowedSource(SKILLS[key],source,allowed instanceof Set?allowed:new Set());
  }
}
export function requireUsableSkill(system,key,allowed,{ruleset=CLASSIC_RULESET}={}) {
  choice(key,Object.keys(SKILLS),"skill");
  if(characterSkill(system,key,{ruleset})<0)requireOffered(key,allowed,{ruleset});
  return key;
}
const prerequisite=(key,levelOf)=>{
  const needs=OPTIONAL_SKILLS[key]?.requires;
  if(needs&&!(levelOf(needs)>=0))throw new Error(`${SKILLS[key]} requires ${SKILLS[needs]} at base level or better.`);
};
const FREE_SKILLS=["running","climbing","areaKnowledge"];
export function startingSkills(allocations,{allowed,ruleset=CLASSIC_RULESET}={}) {
  if(!allocations||typeof allocations!=="object"||Array.isArray(allocations))throw new Error("Choose starting skill levels.");
  const freeSkills=isDeluxeRuleset(ruleset)?DELUXE_FREE_SKILLS:FREE_SKILLS;
  for(const key of Object.keys(allocations)){choice(key,Object.keys(SKILLS),"skill");requireOffered(key,allowed,{ruleset});}
  const levels=Object.fromEntries(offeredSkills(allowed,{ruleset}).map(key=>[key,freeSkills.includes(key)?0:-1]));
  let spent=0;
  for(const [key,value]of Object.entries(allocations)) {
    const baseline=freeSkills.includes(key)?0:-1;
    levels[key]=finite(value,`${SKILLS[key]} starting level`,{min:baseline,max:3,integer:true});
    spent+=(value-baseline)*10;
  }
  for(const key of Object.keys(allocations))if(levels[key]>=0)prerequisite(key,needs=>levels[needs]);
  if(spent!==30)throw new Error(`Allocate exactly 30 starting points; selected levels cost ${spent}.`);
  return {levels,spent};
}

export function characterSkill(system,key,{ruleset=CLASSIC_RULESET}={}) {
  choice(key,Object.keys(SKILLS),"skill");
  if(["driving","gunnery","mechanic"].includes(key))return system[key]??(key==="mechanic"?-1:0);
  const freeSkills=isDeluxeRuleset(ruleset)?DELUXE_FREE_SKILLS:FREE_SKILLS;
  return system.campaign?.skills?.find(skill=>skill.key===key)?.level??(freeSkills.includes(key)?0:-1);
}

export function vehicleGunnery(system,{ruleset=CLASSIC_RULESET}={}) {
  const level=characterSkill(system,"gunnery",{ruleset});
  return (level<0?-3:level)-(system.health?.value===2?2:0);
}

// `allowed` is the world's set of publications. `levelOf(key)` gives the
// character's other skill levels, for a skill that requires another.
export function advancementPlan({skill,level,general=0,specific=0,funds=0,months=0,allowed,levelOf=()=>-1,ruleset=CLASSIC_RULESET}) {
  choice(skill,Object.keys(SKILLS),"skill");finite(level,"Skill level",{min:-1,integer:true});
  requireOffered(skill,allowed,{ruleset});prerequisite(skill,levelOf);
  for(const [name,value] of Object.entries({general,specific,funds,months}))finite(value,name,{min:0,integer:name!=="funds"});
  if(isDeluxeRuleset(ruleset)) {
    if(DELUXE_CORE_SKILLS.includes(skill))return deluxeAdvancementPlan({skill,level,general,specific,funds,months});
    const points=DELUXE_ADVANCEMENT_POINTS;
    const cost=level<0?1000:0,requiredMonths=level<0?3:0;
    if(general+specific<points)throw new Error(`Improvement requires ${points} eligible skill points.`);
    if(funds<cost)throw new Error(`Learning this skill requires $${cost}.`);
    if(months<requiredMonths)throw new Error(`Learning this skill requires ${requiredMonths} available downtime months.`);
    const usedSpecific=Math.min(specific,points);
    return {level:level+1,general:general-(points-usedSpecific),specific:specific-usedSpecific,funds:funds-cost,months:months-requiredMonths,monthsUsed:requiredMonths,pointsSpent:points,cost};
  }
  if(skill==="mechanic") {
    if(level>=3)throw new Error("Mechanic advancement ends at level +3.");
    const years=[1,2,3,5][level+1],requiredMonths=years*12;
    if(months<requiredMonths)throw new Error(`Mechanic training requires ${requiredMonths} available downtime months.`);
    return {level:level+1,general,specific,funds:funds+years*[6000,8000,10000,15000][level+1],months:months-requiredMonths,monthsUsed:requiredMonths,pointsSpent:0,cost:0};
  }
  const points=level<0?10:10*(Math.floor(level/3)+1);
  const cost=level<0?1000:0,requiredMonths=level<0?3:0;
  if(general+specific<points)throw new Error(`Improvement requires ${points} eligible skill points.`);
  if(funds<cost)throw new Error(`Learning this skill requires $${cost}.`);
  if(months<requiredMonths)throw new Error(`Learning this skill requires ${requiredMonths} available downtime months.`);
  const usedSpecific=Math.min(specific,points);
  return {level:level+1,general:general-(points-usedSpecific),specific:specific-usedSpecific,funds:funds-cost,months:months-requiredMonths,monthsUsed:requiredMonths,pointsSpent:points,cost};
}

export function skillCheck({dice,level=-1,modifier=0}) {
  finite(dice,"Two-die roll",{min:2,max:12,integer:true});finite(level,"Skill level",{min:-1,integer:true});finite(modifier,"Skill modifier");
  const total=dice+(level<0?-4:level)+modifier;
  return {dice,total,success:dice!==2&&total>=7};
}

// Classic pp. 38 and 41, in our words: when no skill covers what a character tries, the player rolls two dice and the
// higher the total the better; Luck adds its level. There is no number to beat, so the total is only reported and the
// GM judges it. Untrained and base-level Luck add nothing, as a base-level skill gives no bonus (p. 38; our reading, in
// docs/rules-sources.md). It is not for a job another skill covers.
export function catchAllRoll({dice,luck=-1,modifier=0}) {
  finite(dice,"Two-die roll",{min:2,max:12,integer:true});finite(luck,"Luck level",{min:-1,integer:true});finite(modifier,"Roll modifier");
  const bonus=Math.max(0,luck);
  return {dice,bonus,total:dice+bonus+modifier};
}

// Classic p. 39: a roll against a vehicle skill adds how far the vehicle's handling class is above 2, or takes off how
// far it is below.
export const VEHICLE_SKILLS=Object.freeze(["driving","cyclist","boatPilot","hoverPilot","helicopterPilot","trucker"]);
export const vehicleSkillModifier=handlingClass=>finite(handlingClass,"Handling class")-2;

// Classic p. 39 Contests of Skill. The referee calls the contest, picks each
// side's skill and modifiers, and decides whether an inconclusive contest goes
// on. In an ordinary contest each side makes a normal skill check: a success
// beats a failure, two failures are inconclusive, and two successes are won
// only by a side that succeeds by five or more than the other. Both sides need
// 7, so comparing margins is comparing totals. A quick contest is one roll each
// with the higher score winning and a tie inconclusive; it compares scores
// only, so a natural two is just a low score there (our reading: p. 39 gives
// the natural-two failure for checks, and a quick contest has no success test).
export const CONTEST_KINDS=Object.freeze({ordinary:"Contest of skills",quick:"Quick contest of skills"});
export function skillContest({kind,sides}) {
  choice(kind,Object.keys(CONTEST_KINDS),"contest kind");
  if(!Array.isArray(sides)||sides.length!==2)throw new Error("A contest of skills has exactly two sides.");
  const [a,b]=sides.map(side=>skillCheck(side));
  if(kind==="quick") {
    const winner=a.total===b.total?null:a.total>b.total?0:1;
    return {kind,results:[a,b],winner,reason:winner===null?"tie":"higher score"};
  }
  if(a.success!==b.success)return {kind,results:[a,b],winner:a.success?0:1,reason:"only success"};
  if(!a.success)return {kind,results:[a,b],winner:null,reason:"both failed"};
  const difference=a.total-b.total;
  return Math.abs(difference)>=5?{kind,results:[a,b],winner:difference>0?0:1,reason:"succeeded by 5 or more"}:{kind,results:[a,b],winner:null,reason:"both succeeded by less than 5 apart"};
}

// Classic p. 40: everyone has base-level Climbing. A tree is -1, a fence -2 and
// some buildings -3 to -5; the referee grades the building. Climbing time,
// distance and fall injury are not given there and stay with the GM.
export const CLIMBING_TASKS=Object.freeze({
  tree:Object.freeze({label:"Tree",modifier:-1}),
  fence:Object.freeze({label:"Fence",modifier:-2}),
  building3:Object.freeze({label:"Building, GM grade",modifier:-3}),
  building4:Object.freeze({label:"Building, GM grade",modifier:-4}),
  building5:Object.freeze({label:"Building, GM grade",modifier:-5})
});
// The grade as text: "Tree, -1".
export const climbGradeText=task=>CLIMBING_TASKS[task]?`${CLIMBING_TASKS[task].label}, ${CLIMBING_TASKS[task].modifier}`:String(task);
export function climbingTask(task) {
  return CLIMBING_TASKS[choice(task,Object.keys(CLIMBING_TASKS),"climbing task")];
}

export function campaignTransaction({kind,amount,prestige=0,funds=0,personalUse=false}) {
  choice(kind,["arenaPrize","newVehicle","repairBill","ammunition","upkeep"],"transaction type");
  finite(amount,"Amount",{min:0});finite(prestige,"Prestige",{integer:true});finite(funds,"Funds",{min:0});
  if(kind==="upkeep")finite(amount,"Upkeep weeks",{min:0,integer:true});
  const prizeBonus=prestige>=10?prestige/100:0;
  const discount=personalUse&&["newVehicle","repairBill"].includes(kind)?prestige>=25?0.5:prestige>=15?0.25:0:0;
  const base=kind==="upkeep"?amount*150:amount;
  const delta=Math.round((kind==="arenaPrize"?base*(1+prizeBonus):-base*(1-discount))*100)/100;
  if(funds+delta<0)throw new Error("Insufficient campaign funds.");
  return {funds:Math.round((funds+delta)*100)/100,delta,discount,prizeBonus:kind==="arenaPrize"?prizeBonus:0};
}
