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
import {tripodEquipment,reloadTripod,finishTripodReload} from "../module/services/personal-tripods.mjs";
import {injurePerson,expireMedical,medicalAction} from "../module/services/medical.mjs";
import {personalAttack} from "../module/services/personal-combat.mjs";
import {personalEquipment} from "../module/services/personal-equipment.mjs";
import {takeGrenadeFromBox} from "../module/services/grenade-box.mjs";
import {throwGrenade} from "../module/services/grenades.mjs";
import {performService} from "../module/services/maintenance.mjs";
import {powerService} from "../module/services/power-supply.mjs";
import {characterAction} from "../module/services/characters.mjs";
import {recordFightAwards} from "../module/services/fight-awards.mjs";
import {PRESETS} from "../module/data/equipment.mjs";
import {PERSONAL_PRESETS} from "../module/data/personal-equipment.mjs";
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

test("turrets, wheelguards, grenades, and grenade-box 10-phase timing",async()=>{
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
  const tok=token(p,100,100,0),gs=dx({participants:[p.uuid]});
  await throwGrenade(p,{itemId:frag.id,x:3,y:1.5,phase:"dx1:1:1",tokenUuid:tok.uuid},gs,gm,{tokenFor:async()=>tok,tokenPose:poseOf,assertMovementComplete:async()=>{},roadZones:()=>[],roll:rolls([[4,4]]),saveEncounter:async()=>{}});
  assert.equal(gs.grenades[0].landsAt,10);

  const cr=driver("Crew"),van=vehicle("Van",cr);cr.system.onFoot=false;cr.system.seatedVehicle=van.uuid;van.system.crew=[{actorId:cr.id,role:"passenger"}];
  await van.createEmbeddedDocuments("Item",[{name:"Box",type:"component",system:{kind:"grenadeBox",location:"cargo",grenadeRounds:["fragmentation"],weight:12,spaces:1,cost:300,durability:{value:1,max:1}}}]);
  const box=van.items.contents.find(i=>i.system.kind==="grenadeBox");game.actors.push(cr,van);
  assert.match(await takeGrenadeFromBox(cr,{vehicleUuid:van.uuid,itemId:box.id,round:"fragmentation",phase:"dx1:1:1"},dx({participants:[van.uuid]}),gm,{assertMovementComplete:async()=>{}}),/10 phases/);
  assert.equal(cr.system.personalOperation.at,10);
});

test("personal-tripods and medical Deluxe cover, reload, rescue, and recovery",async()=>{
  const p=driver("Gunner");game.actors.push(p);const tok=token(p,100,100,0);
  await tripodEquipment(p,"setupTripod",{preset:"recoilless"},dx({active:false}),gm);
  const tr=p.items.contents.find(i=>i.system.kind==="tripodWeapon");assert.equal(tr.system.durability.max,2);
  await tr.update({"system.wearMode":"laidDown","system.ge":0,"system.ammunition.value":9,"system.storagePose":{scene:tok.parent.id,level:tok.level,x:1.25,y:1.5,scale:100}});
  await tripodEquipment(p,"setupTripodMagazine",{itemId:tr.id},dx({active:false}),gm);
  const mag=p.items.contents.find(i=>i.system.kind==="tripodMagazine");assert.equal(mag.system.cost,155);
  const s=dx({participants:[p.uuid]});game.scenes={get:id=>id===tok.parent.id?tok.parent:null};
  assert.match(await reloadTripod(p,{itemId:tr.id,magazineId:mag.id,phase:"dx1:1:1",tokenUuid:tok.uuid},s,gm,{tokenFor:async()=>tok,tokenPose:poseOf,assertMovementComplete:async()=>{}}),/20 phases/);
  assert.equal(p.system.personalOperation.at,20);
  assert.match(await finishTripodReload(p,p.system.personalOperation,s),/loaded 1 round/);assert.equal(tr.system.ammunition.value,10);
  await p.createEmbeddedDocuments("Item",[{name:"GL",type:"weapon",system:{personal:true,kind:"tripodWeapon",personalProfile:"grenadeLauncher",wearMode:"laidDown",durability:{value:2,max:2},ammunition:{value:1,max:3},grenadeRounds:["fragmentation"]}},{name:"GLMag",type:"component",system:{personal:true,kind:"tripodMagazine",personalProfile:"grenadeLauncher",wearMode:"carried",durability:{value:1,max:1},ammunition:{value:3,max:3},grenadeRounds:["smoke","flash","fragmentation"],cost:100,weight:10}}]);
  const gl=p.items.contents.find(i=>i.name==="GL"),glMag=p.items.contents.find(i=>i.name==="GLMag");
  await p.update({"system.personalOperation":{kind:"tripodReload",owner:p.uuid,encounter:s.id,weapon:gl.id,magazine:glMag.id,member:0,at:20}});
  assert.match(await finishTripodReload(p,p.system.personalOperation,s),/loaded 2 rounds/);
  assert.deepEqual(gl.system.grenadeRounds,["fragmentation","smoke","flash"]);
  assert.equal(glMag.system.grenadeRounds.length,1);
  await injurePerson(p,1,s,{weaponHit:true,tripodShieldInterceptionDie:2,pose:{scene:tok.parent.id,x:1.25,y:1.5}});
  assert.equal(tr.system.durability.value,1);assert.equal(p.system.health.value,3);
  await p.update({"system.health.value":0,"system.medical":{injury:{encounter:"dx1",at:0},stable:false,dead:false}});
  assert.deepEqual(await expireMedical({...s,turn:16,phase:1}),[]);assert.equal((await expireMedical({...s,turn:21,phase:2})).length,1);
  const pat=driver("Patient");pat.system.health={value:2,max:3};game.actors.push(pat);
  await medicalAction(pat,"recoverPerson",{days:7},dx({active:false}),gm,rolls([]));assert.equal(pat.system.health.value,3);
});

test("personal-combat Deluxe braced, LAW burst, and targetMissileId",async()=>{
  const sh=driver("Shooter"),tg=driver("Bystander"),car=vehicle("Van",sh);
  car.system.speed=0;car.system.crew=[{actorId:sh.id,role:"passenger"}];sh.system.onFoot=false;sh.system.seatedVehicle=car.uuid;
  await sh.createEmbeddedDocuments("Item",[{...structuredClone(PERSONAL_PRESETS.lightAntiTank),system:{...structuredClone(PERSONAL_PRESETS.lightAntiTank.system),personalProfile:"lightAntiTank"}},{...structuredClone(PERSONAL_PRESETS.rifle),system:{...structuredClone(PERSONAL_PRESETS.rifle.system),personalProfile:"rifle"}}]);
  const law=sh.items.contents.find(i=>i.system.personalProfile==="lightAntiTank"),rifle=sh.items.contents.find(i=>i.system.personalProfile==="rifle");
  game.actors.push(sh,tg,car);
  const cTok=token(car,100,100,0),gTok=token(tg,300,100,0),s=dx({participants:[car.uuid,tg.uuid],missiles:[{id:"m1",name:"Missile",pose:{x:3,y:1.5},target:car.uuid}]});
  let burst=null;
  const deps={structuralDeps:()=>({tokenPose:poseOf,state:s}),tokenFor:async()=>cTok,tokenPose:poseOf,assertMovementComplete:async()=>{},roadZones:()=>[],localState:()=>({}),roll:rolls([[6,6],[4,4]]),saveEncounter:async()=>{},encounter:()=>s,occupants:()=>[],burstHits:async(_sc,pt,rad,_st,opts)=>{burst={rad,opts};return {hits:[{actorUuid:tg.uuid,amount:3,personalBurst:true}],reports:["burst 3"]};}};
  const fire=(p,st=s,d=deps)=>{sh.system.lastFired="";rifle.system.lastFired="";return personalAttack(sh,{firingSide:"right",phase:`${st.id}:1:1`,carrierTokenUuid:cTok.uuid,...p},st,gm,d);};
  assert.match(await fire({itemId:law.id,targetUuid:gTok.uuid}),/"braced":1/);
  assert.equal(burst?.rad,2);assert.equal(burst?.opts?.half,false);
  assert.match(await fire({itemId:rifle.id,targetMissileId:"m1"},s,{...deps,roll:rolls([[6,6],3])}),/guided missile destroyed/);
  assert.equal(s.missiles.length,0);
  s.missiles=[{id:"m2",pose:{x:3,y:1.5},target:car.uuid}];
  assert.match(await fire({itemId:rifle.id,targetMissileId:"m2"},s,{...deps,roll:rolls([[1,1]])}),/Guided missile/);
  assert.match(await fire({itemId:rifle.id,targetMissileId:"m2"},s,{...deps,roll:rolls([[6,6],3])}),/Guided missile.*guided missile destroyed/);
  const blk=vehicle("Blocker",driver("B"));game.actors.push(blk);token(blk,200,100,0);
  s.missiles=[{id:"m3",name:"Blocked",pose:{x:3,y:1.5},target:car.uuid}];s.participants.push(blk.uuid);
  await assert.rejects(fire({itemId:rifle.id,targetMissileId:"m3"}),/blocks the firing line/);
  await assert.rejects(fire({itemId:rifle.id,targetMissileId:"m1"},cl({participants:[car.uuid],missiles:[{id:"m1",name:"M",pose:{x:3,y:1.5},target:car.uuid}]})),/Original \(Deluxe 1985\)/);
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
