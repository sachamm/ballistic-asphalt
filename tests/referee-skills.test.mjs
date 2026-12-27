// SPDX-License-Identifier: GPL-3.0-only
// Compendium, second edition (1990), pp. 40-42: the fourteen skills the referee judges (#27 step 2).
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {SKILLS,OPTIONAL_SKILLS,skillSource,offeredSkills,usableSkills,requireUsableSkill,startingSkills,advancementPlan,characterSkill} from "../module/rules/characters.mjs";
import {allowedPublications,publicationSettingKey} from "../module/rules/publications.mjs";
import {resetGameplay,driver,command} from "./support/gameplay-fixture.mjs";

const BOOK="compendium-2e-1990",ON=allowedPublications({[BOOK]:true}),OFF=allowedPublications();
const allow=on=>{const get=game.settings.get;game.settings.get=(scope,key)=>key===publicationSettingKey(BOOK)?on:get(scope,key);};
const CLASSIC=["driving","gunnery","cyclist","handgunner","mechanic","running","climbing","areaKnowledge","computerTech","fastTalk","luck","martialArts","paramedic","security","streetwise"];
const PAGES={acrobatics:40,animalHandling:40,archery:40,blade:40,boatPilot:40,bodybuilding:40,communications:40,engineering:40,espionage:40,explosives:41,helicopterPilot:41,hobbies:41,hoverPilot:41,journalism:41,law:41,leadership:41,navigation:42,politics:42,science:42,stealth:42,survival:42,swimming:42,teaching:42,theft:42,trucker:42};
const HIDDEN=/comes from Compendium, second edition \(1990\), which this world does not allow/;
beforeEach(resetGameplay);

test("optional skills carry their Compendium page; the Classic fifteen are unchanged and unlabelled",()=>{
  assert.deepEqual(Object.keys(OPTIONAL_SKILLS).sort(),Object.keys(PAGES).sort());
  for(const [key,page] of Object.entries(PAGES))assert.deepEqual(skillSource(key),{publication:BOOK,page},key);
  for(const key of CLASSIC)assert.equal(skillSource(key),null,key);
  assert.deepEqual(Object.keys(SKILLS),[...CLASSIC,...Object.keys(OPTIONAL_SKILLS)]);
  assert.deepEqual(Object.keys(OPTIONAL_SKILLS).filter(key=>OPTIONAL_SKILLS[key].requires),["engineering"]);
  assert.equal(OPTIONAL_SKILLS.engineering.requires,"mechanic");
});

test("a world offers them only when it allows the publication",()=>{
  assert.deepEqual(offeredSkills(),CLASSIC);
  assert.deepEqual(offeredSkills(OFF),CLASSIC);
  assert.deepEqual(offeredSkills(ON),Object.keys(SKILLS));
});

test("starting points buy an allowed skill at the usual price and refuse a hidden one",()=>{
  assert.throws(()=>startingSkills({driving:0,gunnery:0,law:0}),HIDDEN);
  assert.throws(()=>startingSkills({driving:0,gunnery:0,law:0},{allowed:OFF}),HIDDEN);
  const plan=startingSkills({driving:0,gunnery:0,law:0},{allowed:ON});
  assert.equal(plan.spent,30);
  assert.equal(plan.levels.law,0);
  assert.equal(plan.levels.theft,-1);
  assert.deepEqual(Object.keys(startingSkills({driving:0,gunnery:0,handgunner:0}).levels),CLASSIC,"a Classic-only world records no other skill");
});

test("Engineering needs Mechanic at base level, at the start and later",()=>{
  assert.throws(()=>startingSkills({driving:1,engineering:0},{allowed:ON}),/Engineering requires Mechanic at base level or better/);
  assert.equal(startingSkills({mechanic:0,engineering:1},{allowed:ON}).levels.engineering,1);
  const learn=levelOf=>advancementPlan({skill:"engineering",level:-1,general:10,funds:1000,months:3,allowed:ON,levelOf});
  assert.throws(()=>learn(()=>-1),/Engineering requires Mechanic at base level or better/);
  assert.throws(()=>advancementPlan({skill:"engineering",level:-1,general:10,funds:1000,months:3,allowed:ON}),/requires Mechanic/);
  assert.equal(learn(key=>key==="mechanic"?0:-1).level,0);
});

test("learning and improving cost what any skill costs",()=>{
  const classic=advancementPlan({skill:"security",level:-1,general:10,funds:1000,months:3});
  const referee=advancementPlan({skill:"navigation",level:-1,general:10,funds:1000,months:3,allowed:ON});
  assert.deepEqual(referee,classic);
  assert.deepEqual(advancementPlan({skill:"navigation",level:0,general:10,allowed:ON}),advancementPlan({skill:"security",level:0,general:10}));
  assert.throws(()=>advancementPlan({skill:"navigation",level:-1,general:10,funds:1000,months:3}),HIDDEN);
  assert.throws(()=>advancementPlan({skill:"navigation",level:2,general:10,allowed:OFF}),HIDDEN,"a hidden skill is not improved either");
});

test("a character who has a hidden skill keeps using it; nobody else can pick it",()=>{
  const trained={campaign:{skills:[{key:"survival",level:1}]}},untrained={campaign:{skills:[]}};
  assert.equal(requireUsableSkill(trained,"survival",OFF),"survival");
  assert.throws(()=>requireUsableSkill(untrained,"survival",OFF),HIDDEN);
  assert.equal(requireUsableSkill(untrained,"survival",ON),"survival");
  assert.throws(()=>requireUsableSkill(untrained,"gone",ON),/Invalid skill/);
  assert.deepEqual(usableSkills(trained,OFF),[...CLASSIC,"survival"]);
  assert.deepEqual(usableSkills(untrained,OFF),CLASSIC);
  assert.deepEqual(usableSkills(untrained,ON),Object.keys(SKILLS));
});

test("through the commands: start, roll, earn points and improve, then hide the publication",async()=>{
  const person=driver("Navigator");game.actors.push(person);
  person.system.campaign={fundsBase:0,ledger:{},ledgerVersion:1,general:0,prestige:0,months:0,skillPoints:[],skills:[],log:[]};
  const start={allocations:{driving:0,gunnery:0,navigation:0}};
  await assert.rejects(command("startingSkills",person,start),HIDDEN);
  assert.deepEqual(person.system.campaign.skills,[]);
  allow(true);
  await command("startingSkills",person,start);
  assert.equal(characterSkill(person.system,"navigation"),0);
  assert.match(await command("skillCheck",person,{skill:"navigation",modifier:20}),/^Navigator, Navigation: .*success\.$/);
  await command("recordCampaign",person,{kind:"specific",skill:"navigation",amount:10,note:"Plotted the convoy route"});
  assert.match(await command("improveSkill",person,{skill:"navigation"}),/Navigation improved to 1; 10 points/);
  allow(false);
  assert.match(await command("skillCheck",person,{skill:"navigation",modifier:20}),/success/);
  await command("recordCampaign",person,{kind:"specific",skill:"navigation",amount:10,note:"Second route"});
  await assert.rejects(command("improveSkill",person,{skill:"navigation"}),HIDDEN);
  await assert.rejects(command("skillCheck",person,{skill:"law"}),HIDDEN);
  await assert.rejects(command("recordCampaign",person,{kind:"specific",skill:"law",amount:5,note:"No such skill here"}),HIDDEN);
  assert.equal(characterSkill(person.system,"navigation"),1);
});

test("through the commands: Engineering waits for Mechanic, and a contest takes a hidden skill only from its owner",async()=>{
  const sheet=()=>({fundsBase:5000,ledger:{},ledgerVersion:1,general:30,prestige:0,months:12,skillPoints:[],skills:[],log:[]});
  const builder=driver("Builder"),rival=driver("Rival");game.actors.push(builder,rival);
  builder.system.campaign=sheet();rival.system.campaign=sheet();
  allow(true);
  await assert.rejects(command("improveSkill",builder,{skill:"engineering"}),/Engineering requires Mechanic at base level or better/);
  assert.equal(characterSkill(builder.system,"engineering"),-1);
  builder.system.mechanic=0;
  assert.match(await command("improveSkill",builder,{skill:"engineering"}),/Engineering improved to 0/);
  allow(false);
  const contest=(skill,opponentSkill)=>command("skillContest",builder,{kind:"quick",opponent:rival.id,skill,opponentSkill,modifier:0,opponentModifier:0});
  assert.match(await contest("engineering","mechanic"),/Builder, Engineering: /);
  await assert.rejects(contest("mechanic","engineering"),HIDDEN);
});
