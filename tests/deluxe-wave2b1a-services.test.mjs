// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,setRuleset,setSaved,driver,vehicle,gm,token} from "./support/gameplay-fixture.mjs";
import {worldPublications,worldAllowedFamilies} from "../module/services/publications.mjs";
import {catalogJumpsOn,planCatalogTakeoff,planCatalogFall,planCatalogLanding} from "../module/services/catalog-jumps.mjs";
import {criticalOn} from "../module/services/critical-hits.mjs";
import {applyStructuralFire} from "../module/services/structural-fire.mjs";
import {planBomb,rollBomb} from "../module/services/aerial-ordnance.mjs";
import {firingSurface} from "../module/services/shot-conditions.mjs";
import {searchlightConditions} from "../module/services/searchlights.mjs";
import {deployTurret,finishTurretOperations} from "../module/services/turrets.mjs";
import {deployGuardPair,finishGuardOperations,interceptWheelguard} from "../module/services/wheelguards.mjs";
import {injurePerson,expireMedical,medicalAction} from "../module/services/medical.mjs";
import {personalEquipment} from "../module/services/personal-equipment.mjs";
import {performService} from "../module/services/maintenance.mjs";
import {refreshHandlingEquipment} from "../module/services/equipment.mjs";
import {powerService} from "../module/services/power-supply.mjs";
import {characterAction} from "../module/services/characters.mjs";
import {recordFightAwards} from "../module/services/fight-awards.mjs";
import {PRESETS} from "../module/data/equipment.mjs";
import {fundsBalance} from "../module/rules/funds-ledger.mjs";
import {legacyRules} from "../module/rules/profiles.mjs";

const mk=(ruleset,id,e={})=>({active:true,id,turn:1,phase:1,participants:[],pending:[],grenades:[],missiles:[],rules:{...legacyRules(),options:{},informationMode:"public",ruleset},...e});
const dx=(e={})=>mk("deluxe-1985","dx1",e),cl=(e={})=>mk("classic-2014","cl1",e);
const rolls=vs=>{let i=0;return async f=>{const v=vs[i++]??vs.at(-1),d=Array.isArray(v)?v:[v];return {total:d.reduce((a,b)=>a+b,0),dice:d,formula:f};};};
const poseOf=t=>({scale:100,width:t.width??0.5,length:t.height??1,pose:{x:(t.x??0)/100+(t.width??0.5)/2,y:(t.y??0)/100+(t.height??1)/2,rotation:t.rotation??0}});

beforeEach(()=>{resetGameplay({ruleset:"deluxe-1985"});});

test("publications, catalog-jumps, critical-hits, structural-fire, shot-conditions, searchlights",async()=>{
  assert.deepEqual([...worldPublications()],["deluxe-1985"]);
  assert.ok(worldAllowedFamilies().has("helicopter")&&worldAllowedFamilies().has("truck"));
  setRuleset("classic-2014");assert.deepEqual([...worldAllowedFamilies()].sort(),["car","cycle","trike"]);
  setRuleset("deluxe-1985");
  const p=driver("Driver"),car=vehicle("Car",p);car.system.conditions={surface:"offroad",weather:"dry",bank:"flat"};
  const tok=token(car,100,100,0),s=dx({participants:[car.uuid]}),c=cl({participants:[car.uuid]});
  assert.equal(catalogJumpsOn(s),false);
  assert.throws(()=>planCatalogTakeoff(car,{angle:30},{},s),/Original \(Deluxe 1985\)/);
  assert.throws(()=>planCatalogFall(car,{height:2},s),/Original \(Deluxe 1985\)/);
  assert.throws(()=>planCatalogLanding(car,{},s,true),/Original \(Deluxe 1985\)/);
  car.system.turnState={airborne:{...planCatalogFall(car,{height:1},c),id:"f1"}};
  assert.equal(planCatalogLanding(car,{},{...s,turn:1,phase:5},true).record.id,"f1");
  car.system.turnState={};
  assert.equal(await criticalOn({kind:"building",amount:4},s),"double");
  assert.equal(await criticalOn({lamppost:true,amount:3},s),"double");
  assert.equal(await criticalOn({kind:"building",amount:4},c),"");
  const wall={id:"w1",name:"Wall",run:0,dp:8,aim:"building",kind:"building",impact:{x:2,y:1},snapshot:"s"};
  assert.ok((await applyStructuralFire(tok,[{wall,amount:4,critical:true}],[],{tokenPose:poseOf,state:s})).some(l=>/unconfirmed/.test(l)));
  assert.ok((await applyStructuralFire(tok,[{wall,amount:4,critical:true}],[],{tokenPose:poseOf,state:c})).some(l=>/Wall holds against 4/.test(l)));
  assert.equal(firingSurface(car,tok,{state:s,tokenPose:poseOf,roadZones:()=>[]}),-1);
  assert.equal(firingSurface(car,tok,{state:c,tokenPose:poseOf,roadZones:()=>[]}),0);
  assert.equal(searchlightConditions({...s,nightCombat:true,firingWeather:"rain"},{night:-3}).night,-5);
  assert.equal(searchlightConditions({...c,nightCombat:true,firingWeather:"rain"},{night:-3}).night,-3);
});

test("aerial-ordnance Deluxe scatter and 2d6 bomb burst",async()=>{
  const pilot=driver("Pilot"),heli=vehicle("Heli",pilot),td=driver("Target"),tc=vehicle("Target",td);
  heli.system.design.body="heliSmall";heli.system.turnState={heli:{airborne:true,altitude:10,bombBayState:"open"}};
  await heli.createEmbeddedDocuments("Item",[{name:"Bay",type:"component",system:{kind:"bombBay",location:"equipment",durability:{value:2,max:2}}},{name:"Bomb",type:"weapon",system:{kind:"bomb",location:"equipment",mount:"underbody",toHit:7,damage:"2d6",burst:true,ammunition:{value:1,max:1},durability:{value:1,max:1}}}]);
  game.actors.push(pilot,heli,td,tc);
  const hTok=token(heli,100,100,0),cTok=token(tc,100,100,0),s=dx({participants:[heli.uuid,tc.uuid]});
  const shot=planBomb(heli,hTok,cTok,{targetType:"body"},s,{tokenPose:poseOf,visibility:0,skill:0,computer:0,maneuver:0,hazard:0,penalty:0});
  shot.key={weapon:heli.items.contents.find(i=>i.system.kind==="bomb")};
  const r=await rollBomb(shot,rolls([[1,1],1,3,[4,3]]),()=>{throw new Error("Classic unused");});
  assert.equal(r.attacks[0].hit,false);assert.equal(r.hits[0]?.amount,7);assert.match(r.report,/Scatter 1"/);
});

test("turrets, wheelguards, and personal-equipment Deluxe timing and fuse",async()=>{
  const g=driver("Gunner"),car=vehicle("Car",g);
  await car.createEmbeddedDocuments("Item",[structuredClone(PRESETS.popup1),{...structuredClone(PRESETS.wheelguard),system:{...structuredClone(PRESETS.wheelguard.system),location:"equipment",guardCorner:"front-left",guardConfigured:true,guardRaised:false,guardArmor:{value:10,max:10},armorType:"reflective"}},{...structuredClone(PRESETS.wheelguard),system:{...structuredClone(PRESETS.wheelguard.system),location:"equipment",guardCorner:"front-right",guardConfigured:true,guardRaised:false,guardArmor:{value:10,max:10},armorType:"reflective"}}]);
  const turret=car.items.contents.find(i=>i.system.kind==="turret"),[g1,g2]=car.items.contents.filter(i=>i.system.kind==="wheelguard");
  await car.createEmbeddedDocuments("Item",[{name:"Actuator",type:"component",system:{kind:"guardActuator",location:"equipment",durability:{value:1,max:1},guardMembers:[g1.id,g2.id]}}]);
  const act=car.items.contents.find(i=>i.system.kind==="guardActuator"),s=dx();
  assert.match(await deployTurret(car,{itemId:turret.id,raised:true},s,g),/10 phases/);assert.equal(turret.system.turretOperation.at,10);
  assert.deepEqual(await finishTurretOperations(car,{...s,turn:1,phase:6}),[]);assert.equal((await finishTurretOperations(car,{...s,turn:2,phase:1})).length,1);
  g.system.lastFired="";assert.match(await deployGuardPair(car,{itemId:act.id,raised:true},s,g),/10 phases/);
  assert.equal((await finishGuardOperations(car,{...s,turn:2,phase:1})).length,1);
  car.system.tires=[{label:"FL",corner:"front-left",value:9,max:9,missing:false,wheelLost:false,burning:false}];
  assert.equal((await interceptWheelguard(car,0,{wheelDamage:true,amount:5,laser:true},rolls([1]),s)).guard.system.guardArmor.value,8);

  const p=driver("Thrower");p.system.onFoot=true;game.actors.push(p);
  await personalEquipment(p,"setupPersonal",{preset:"blastGrenade",grenadeDelay:0},dx({active:false}),gm);
  const frag=p.items.contents.find(i=>i.system.kind==="personalGrenade");assert.equal(frag.system.grenadeDelay,0);
});

test("medical Deluxe tripod cover, rescue window, and recovery",async()=>{
  const p=driver("Gunner");game.actors.push(p);const tok=token(p,100,100,0);
  await p.createEmbeddedDocuments("Item",[{name:"TRR",type:"weapon",system:{personal:true,kind:"tripodWeapon",personalProfile:"recoilless",wearMode:"laidDown",durability:{value:2,max:2},tripodShield:{value:0,max:0},storagePose:{scene:tok.parent.id,level:tok.level,x:1.25,y:1.5,scale:100}}}]);
  const tr=p.items.contents.find(i=>i.system.kind==="tripodWeapon");
  const s=dx({participants:[p.uuid]});game.scenes={get:id=>id===tok.parent.id?tok.parent:null};
  await injurePerson(p,1,s,{weaponHit:true,tripodShieldInterceptionDie:2,pose:{scene:tok.parent.id,x:1.25,y:1.5}});
  assert.equal(tr.system.durability.value,1);assert.equal(p.system.health.value,3);
  await p.update({"system.health.value":0,"system.medical":{injury:{encounter:"dx1",at:0},stable:false,dead:false}});
  assert.deepEqual(await expireMedical({...s,turn:16,phase:1}),[]);assert.equal((await expireMedical({...s,turn:21,phase:2})).length,1);
  const pat=driver("Patient");pat.system.health={value:2,max:3};game.actors.push(pat);
  await medicalAction(pat,"recoverPerson",{days:7},dx({active:false}),gm,rolls([]));assert.equal(pat.system.health.value,3);
});

test("handling refresh uses the active encounter, then the world after it ends",async()=>{
  const car=vehicle("Car",driver("Mechanic"));
  await car.createEmbeddedDocuments("Item",[PRESETS.activeSuspension]);
  setRuleset("classic-2014");
  setSaved(dx());
  await refreshHandlingEquipment(car);
  assert.equal(car.system.equipmentHandling??0,0);
  setSaved(dx({active:false}));
  await refreshHandlingEquipment(car);
  assert.equal(car.system.equipmentHandling,1);
});

test("Deluxe truck cabs pay the full truck fee without Truck Stop pricing",async()=>{
  for(const body of ["cabOverEngine","cabLongHood"]){
    const car=vehicle(body,driver("Trucker"));
    car.system.design.body=body;
    car.system.initialized=true;
    car.system.power={value:100,max:200};
    car.system.service={fundsBase:1000,ledger:{},ledgerVersion:1,minutes:0,log:[],salvaged:[]};
    await car.createEmbeddedDocuments("Item",[{name:"Plant",type:"component",system:{kind:"plant",location:"equipment",durability:{value:10,max:10}}}]);
    await powerService(car,{operation:"recharge"},rolls([]));
    assert.equal(fundsBalance(car.system.service),900,body);
  }
});

test("maintenance, power-supply, characters, and fight-awards Deluxe",async()=>{
  const mech=driver("Mech"),car=vehicle("Car",mech);
  mech.system.mechanic=3;car.system.initialized=true;car.system.design.armorType="fireproof";
  car.system.armor.front={value:19,max:20,metal:0,metalMax:0};car.system.installedArmor={body:{front:{plastic:20,metal:0}}};
  car.system.service={fundsBase:1000,ledger:{},ledgerVersion:1,minutes:0,log:[],salvaged:[]};game.actors.push(mech,car);
  await performService(car,{operation:"repair",target:"armor:front",person:mech.id,tools:"garage"},dx({active:false}),gm,rolls([[6,6]]));
  assert.equal(fundsBalance(car.system.service),900);
  car.system.power={value:100,max:200};
  await car.createEmbeddedDocuments("Item",[{name:"Plant",type:"component",system:{kind:"plant",location:"equipment",plantType:"car3",durability:{value:10,max:10}}}]);
  assert.match(await powerService(car,{operation:"recharge"},rolls([])),/\$50/);assert.equal(fundsBalance(car.system.service),850);
  mech.system.campaign={general:10,fundsBase:5000,ledger:{},ledgerVersion:1,prestige:0,months:6,skillPoints:[],skills:[],log:[]};
  assert.match(await characterAction(mech,"improveSkill",{skill:"trucker"},dx({active:false}),gm,rolls([])),/Trucker improved to 0; 10 points/);
  const a=driver("Winner"),b=driver("Loser");game.actors.push(a,b);
  setSaved({active:false,fight:{reports:[{id:"f1",kind:"arena",scene:"Arena",ruleset:"deluxe-1985",vehicles:[{id:"v1",side:"A",crew:[a.uuid],gunners:[a.uuid],driver:{person:a.uuid}},{id:"v2",side:"B",crew:[b.uuid],gunners:[b.uuid],driver:{person:b.uuid},out:{reason:"destroyed",by:{vehicle:"v1",person:a.uuid,skill:"gunnery",driver:{person:a.uuid},crew:[a.uuid]}}}],people:[{id:a.uuid,name:a.name,side:"A",ride:"v1",prestige:0,kills:0,dead:false},{id:b.uuid,name:b.name,side:"B",ride:"v2",prestige:0,kills:0,dead:false}],attacks:[{from:"v1",to:"v2"}]}]}});
  await recordFightAwards({fight:"f1"},gm);assert.equal(a.system.campaign.prestige,3);
});
