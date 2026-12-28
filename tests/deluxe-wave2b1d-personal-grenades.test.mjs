// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {RegionDocument,resetGameplay,setSaved,phases,driver,vehicle,gm,token} from "./support/gameplay-fixture.mjs";
import {personalAttack} from "../module/services/personal-combat.mjs";
import {tripodEquipment,reloadTripod,finishTripodReload,fireTripod} from "../module/services/personal-tripods.mjs";
import {personalEquipment} from "../module/services/personal-equipment.mjs";
import {resolveGrenades,throwGrenade,pickUpGrenade,setGrenadeTimer,finishGrenadeSetting,fireGrenadeLauncher} from "../module/services/grenades.mjs";
import {takeGrenadeFromBox} from "../module/services/grenade-box.mjs";
import {blastFixedObstacles} from "../module/services/grenade-obstacles.mjs";
import {PERSONAL_PRESETS} from "../module/data/personal-equipment.mjs";
import {legacyRules} from "../module/rules/profiles.mjs";

const mk=(ruleset,id,e={})=>({active:true,id,turn:1,phase:1,participants:[],pending:[],grenades:[],missiles:[],rules:{...legacyRules(),options:{},informationMode:"public",ruleset},...e});
const dx=(e={})=>mk("deluxe-1985","dx1",e),cl=(e={})=>mk("classic-2014","cl1",e);
const rolls=vs=>{let i=0;return async f=>{const v=vs[i++]??vs.at(-1),d=Array.isArray(v)?v:[v];return {total:d.reduce((a,b)=>a+b,0),dice:d,formula:f};};};
const poseOf=t=>({scale:100,width:t.width??0.5,length:t.height??1,pose:{x:(t.x??0)/100+(t.width??0.5)/2,y:(t.y??0)/100+(t.height??1)/2,rotation:t.rotation??0}});

beforeEach(()=>{resetGameplay({ruleset:"deluxe-1985"});});

test("personal-combat Deluxe braced, cloudLinePenalty, LAW/VLAW bursts, PFT flame smoke, and targetMissileId",async()=>{
  const sh=driver("Shooter"),tg=driver("Bystander"),car=vehicle("Van",sh);
  car.system.speed=0;car.system.crew=[{actorId:sh.id,role:"passenger"}];sh.system.onFoot=false;sh.system.seatedVehicle=car.uuid;
  await sh.createEmbeddedDocuments("Item",[
    {...structuredClone(PERSONAL_PRESETS.lightAntiTank),system:{...structuredClone(PERSONAL_PRESETS.lightAntiTank.system),personalProfile:"lightAntiTank",ge:1}},
    {...structuredClone(PERSONAL_PRESETS.compactAntiTank),system:{...structuredClone(PERSONAL_PRESETS.compactAntiTank.system),personalProfile:"compactAntiTank",ge:1}},
    {...structuredClone(PERSONAL_PRESETS.portableFlamethrower),system:{...structuredClone(PERSONAL_PRESETS.portableFlamethrower.system),personalProfile:"portableFlamethrower",ge:1}},
    {...structuredClone(PERSONAL_PRESETS.rifle),system:{...structuredClone(PERSONAL_PRESETS.rifle.system),personalProfile:"rifle",ge:1}}
  ]);
  const law=sh.items.contents.find(i=>i.system.personalProfile==="lightAntiTank");
  const vlaw=sh.items.contents.find(i=>i.system.personalProfile==="compactAntiTank");
  const pft=sh.items.contents.find(i=>i.system.personalProfile==="portableFlamethrower");
  const rifle=sh.items.contents.find(i=>i.system.personalProfile==="rifle");
  game.actors.push(sh,tg,car);
  const cTok=token(car,100,100,0),gTok=token(tg,300,100,0),s=dx({participants:[car.uuid,tg.uuid],missiles:[{id:"m1",name:"Missile",pose:{x:3,y:1.5},target:car.uuid}]});
  let burst=null,smokeCalled=0;
  const smokeCloud=[{data:{kind:"smoke"},pose:{x:2.1,y:1.5,rotation:0},width:0.5,length:0.5,levels:new Set()}];
  const deps={
    structuralDeps:()=>({tokenPose:poseOf,state:s}),
    tokenFor:async()=>cTok,
    tokenPose:poseOf,
    assertMovementComplete:async()=>{},
    roadZones:()=>[],
    localState:()=>({maneuver:2}),
    roll:rolls([[6,6],[4,4],[6,6],[4,4],[6,6],[4,4],[6,6],[4,4]]),
    saveEncounter:async()=>{},
    encounter:()=>s,
    occupants:()=>[],
    layFlameSmoke:async()=>{smokeCalled++;return " Flame smoke laid.";},
    burstHits:async(_sc,pt,rad,_st,opts)=>{burst={rad,opts};return {hits:[{actorUuid:tg.uuid,amount:3,personalBurst:true}],reports:["burst 3"]};}
  };
  const fire=(p,st=s,d=deps)=>{
    sh.system.lastFired="";rifle.system.lastFired="";law.system.lastFired="";vlaw.system.lastFired="";pft.system.lastFired="";
    return personalAttack(sh,{firingSide:"right",phase:`${st.id}:1:1`,carrierTokenUuid:cTok.uuid,...p},st,gm,d);
  };

  // Stationary-vehicle braced +1, Deluxe LAW 2" full burst, no firer maneuver penalty in Deluxe
  const lawRep=await fire({itemId:law.id,targetUuid:gTok.uuid});
  assert.match(lawRep,/"braced":1/);
  assert.match(lawRep,/"maneuver":0/);
  assert.equal(burst?.rad,2);
  assert.equal(burst?.opts?.half,false);

  // Deluxe VLAW 2" half burst
  burst=null;
  await fire({itemId:vlaw.id,targetUuid:gTok.uuid});
  assert.equal(burst?.rad,2);
  assert.equal(burst?.opts?.half,true);

  // Deluxe PFT triggers layFlameSmoke
  const pftRep=await fire({itemId:pft.id,targetUuid:gTok.uuid});
  assert.equal(smokeCalled,1);
  assert.match(pftRep,/Flame smoke laid/);

  // Deluxe cloudLinePenalty (-2 per smoke counter vs Classic -1 per inch)
  const cloudRep=await fire({itemId:rifle.id,targetUuid:gTok.uuid},s,{...deps,roadZones:()=>smokeCloud});
  assert.match(cloudRep,/"visibility":-2/);

  // targetMissileId hit/destroy, 0-damage hit, on-foot actor.uuid target, structure conflict, folded stock, hot-smoke IR blocking, unnamed miss/hit, blocked line of fire, and Classic refusal
  // Without a stationary target bonus, even a natural 12 leaves this untrained shooter one short.
  const untrained=await fire({itemId:rifle.id,targetMissileId:"m1"},s,{...deps,roll:rolls([[6,6]])});
  assert.match(untrained,/total 6 vs 7: miss/);
  assert.equal(s.missiles.length,1);
  sh.system.campaign={skills:[{key:"handgunner",level:0}]};
  assert.match(await fire({itemId:rifle.id,targetMissileId:"m1"},s,{...deps,roll:rolls([[6,6],3])}),/guided missile destroyed/);
  assert.equal(s.missiles.length,0);
  s.missiles=[{id:"m-zero",name:"ToughMissile",pose:{x:3,y:1.5},target:car.uuid}];
  const zeroRep=await fire({itemId:rifle.id,targetMissileId:"m-zero"},s,{...deps,roll:rolls([[6,6],0])});
  assert.match(zeroRep,/no effect on the guided missile/);
  assert.doesNotMatch(zeroRep,/queued for phase end/);
  assert.equal(s.missiles.length,1);
  await assert.rejects(fire({itemId:rifle.id,structure:"building",targetMissileId:"m-zero"}),/either a structure or a guided missile/);
  const walker=driver("Walker");walker.system.onFoot=true;game.actors.push(walker);
  await walker.createEmbeddedDocuments("Item",[{...structuredClone(PERSONAL_PRESETS.rifle),system:{...structuredClone(PERSONAL_PRESETS.rifle.system),personalProfile:"rifle",ge:1}}]);
  const wRifle=walker.items.contents.find(i=>i.system.personalProfile==="rifle"),wTok=token(walker,100,200,0);
  const ws=dx({participants:[walker.uuid],missiles:[{id:"m-foot",name:"FootMissile",pose:{x:3,y:2.5},target:walker.uuid}]});
  const footRep=await personalAttack(walker,{itemId:wRifle.id,targetMissileId:"m-foot",phase:"dx1:1:1",tokenUuid:wTok.uuid},ws,gm,{...deps,tokenFor:async()=>wTok,encounter:()=>ws,roll:rolls([[1,1]])});
  assert.match(footRep,/"location":-6/);
  assert.match(footRep,/guided missile unharmed/);
  await rifle.update({"system.foldingStock":true,"system.stockFolded":true});
  await sh.createEmbeddedDocuments("Item",[{name:"IR",type:"component",system:{personal:true,kind:"personalVision",personalVision:"irGoggles",wearMode:"worn",durability:{value:1,max:1}}}]);
  const hotSmoke=[{data:{kind:"smoke",hotSmoke:true},pose:{x:2.1,y:1.5,rotation:0},width:0.5,length:0.5,levels:new Set()}];
  s.missiles=[{id:"m-mod",name:"HotMissile",pose:{x:3,y:1.5},target:car.uuid}];
  const nightState={...s,nightCombat:true};
  const modRep=await fire({itemId:rifle.id,targetMissileId:"m-mod"},nightState,{...deps,encounter:()=>nightState,roadZones:()=>hotSmoke,roll:rolls([[1,1]])});
  assert.match(modRep,/"foldingStock":-1/);
  assert.match(modRep,/"visibility":-5/);
  await rifle.update({"system.foldingStock":false,"system.stockFolded":false});
  s.missiles=[{id:"m2",pose:{x:3,y:1.5},target:car.uuid}];
  assert.match(await fire({itemId:rifle.id,targetMissileId:"m2"},s,{...deps,roll:rolls([[1,1]])}),/Guided missile/);
  assert.match(await fire({itemId:rifle.id,targetMissileId:"m2"},s,{...deps,roll:rolls([[6,6],3])}),/Guided missile.*guided missile destroyed/);
  const blk=vehicle("Blocker",driver("B"));game.actors.push(blk);token(blk,200,100,0);
  s.missiles=[{id:"m3",name:"Blocked",pose:{x:3,y:1.5},target:car.uuid}];s.participants.push(blk.uuid);
  await assert.rejects(fire({itemId:rifle.id,targetMissileId:"m3"}),/blocks the firing line/);
  await assert.rejects(fire({itemId:rifle.id,targetMissileId:"m1"},cl({participants:[car.uuid],missiles:[{id:"m1",name:"M",pose:{x:3,y:1.5},target:car.uuid}]})),/Original \(Deluxe 1985\)/);
});

test("personal-tripods Deluxe setup, 20-phase reload, finishTripodReload, and fireTripod cloud/attackModifiers",async()=>{
  const p=driver("Gunner"),tgt=driver("Target");p.system.onFoot=true;tgt.system.onFoot=true;
  game.actors.push(p,tgt);
  const tok=token(p,100,100,0),tTok=token(tgt,300,100,0);
  await tripodEquipment(p,"setupTripod",{preset:"recoilless"},dx({active:false}),gm);
  const tr=p.items.contents.find(i=>i.system.kind==="tripodWeapon");
  assert.equal(tr.system.durability.max,2);
  await tr.update({"system.wearMode":"laidDown","system.ge":0,"system.ammunition.value":9,"system.storagePose":{scene:tok.parent.id,level:tok.level,x:1.25,y:1.5,scale:100}});
  await tripodEquipment(p,"setupTripodMagazine",{itemId:tr.id},dx({active:false}),gm);
  const mag=p.items.contents.find(i=>i.system.kind==="tripodMagazine");
  assert.equal(mag.system.cost,155);

  const s=dx({participants:[p.uuid,tgt.uuid]});
  game.scenes={get:id=>id===tok.parent.id?tok.parent:null};
  assert.match(await reloadTripod(p,{itemId:tr.id,magazineId:mag.id,phase:"dx1:1:1",tokenUuid:tok.uuid},s,gm,{tokenFor:async()=>tok,tokenPose:poseOf,assertMovementComplete:async()=>{}}),/20 phases/);
  assert.equal(p.system.personalOperation.at,20);
  // Stowing or moving out of reach before completion cancels the delayed reload
  await tr.update({"system.wearMode":"carried"});
  assert.match(await finishTripodReload(p,p.system.personalOperation,s,{tokenPose:poseOf}),/no longer deployed/);
  assert.equal(tr.system.ammunition.value,9);
  await tr.update({"system.wearMode":"laidDown"});
  tok.x=500;
  await p.update({"system.personalOperation":{kind:"tripodReload",owner:p.uuid,encounter:s.id,weapon:tr.id,magazine:mag.id,member:0,at:20}});
  assert.match(await finishTripodReload(p,p.system.personalOperation,s,{tokenPose:poseOf}),/Stand beside the deployed tripod weapon/);
  assert.equal(tr.system.ammunition.value,9);
  tok.x=100;
  // Stunned character can finish tripod reload in Deluxe, but not in Classic
  await p.update({"system.personalEffects.stunned":5,"system.personalOperation":{kind:"tripodReload",owner:p.uuid,encounter:s.id,weapon:tr.id,magazine:mag.id,member:0,at:20}});
  assert.match(await finishTripodReload(p,p.system.personalOperation,cl({participants:[p.uuid]}),{tokenPose:poseOf}),/cannot act/);
  assert.equal(tr.system.ammunition.value,9);
  await p.update({"system.personalOperation":{kind:"tripodReload",owner:p.uuid,encounter:s.id,weapon:tr.id,magazine:mag.id,member:0,at:20}});
  assert.match(await finishTripodReload(p,p.system.personalOperation,s,{tokenPose:poseOf}),/loaded 1 round/);
  assert.equal(tr.system.ammunition.value,10);
  await p.update({"system.personalEffects.stunned":0});

  // Launcher magazine reload in firing order
  await p.createEmbeddedDocuments("Item",[
    {name:"GL",type:"weapon",system:{personal:true,kind:"tripodWeapon",personalProfile:"grenadeLauncher",wearMode:"laidDown",durability:{value:2,max:2},ammunition:{value:1,max:3},grenadeRounds:["fragmentation"]}},
    {name:"GLMag",type:"component",system:{personal:true,kind:"tripodMagazine",personalProfile:"grenadeLauncher",wearMode:"carried",durability:{value:1,max:1},ammunition:{value:3,max:3},grenadeRounds:["smoke","flash","fragmentation"],cost:100,weight:10}}
  ]);
  const gl=p.items.contents.find(i=>i.name==="GL"),glMag=p.items.contents.find(i=>i.name==="GLMag");
  await p.update({"system.personalOperation":{kind:"tripodReload",owner:p.uuid,encounter:s.id,weapon:gl.id,magazine:glMag.id,member:0,at:20}});
  assert.match(await finishTripodReload(p,p.system.personalOperation,s),/loaded 2 rounds/);
  assert.deepEqual(gl.system.grenadeRounds,["fragmentation","smoke","flash"]);
  assert.equal(glMag.system.grenadeRounds.length,1);

  // fireTripod Deluxe cloudLinePenalty (-2 per cloud)
  p.system.lastFired="";tr.system.lastFired="";
  const smokeCloud=[{data:{kind:"smoke"},pose:{x:2.1,y:1.5,rotation:0},width:0.5,length:0.5,levels:new Set()}];
  const shootTripod=()=>fireTripod(p,{itemId:tr.id,targetUuid:tTok.uuid,phase:"dx1:1:1",tokenUuid:tok.uuid},s,gm,{
    structuralDeps:()=>({tokenPose:poseOf,state:s}),
    tokenFor:async()=>tok,
    tokenPose:poseOf,
    assertMovementComplete:async()=>{},
    roadZones:()=>smokeCloud,
    localState:()=>({}),
    roll:rolls([[6,6],[3,3]]),
    saveEncounter:async()=>{},
    encounter:()=>s,
    occupants:()=>[]
  });
  assert.match(await shootTripod(),/"visibility":-2/);
  p.system.lastFired="";tr.system.lastFired="";
  p.system.personalEffects={stunned:10};
  assert.match(await shootTripod(),/"visibility":-5/);
});

test("grenades and grenade-box Deluxe delay 0, 10-phase flight, timer setting, launcher, and cargo take",async()=>{
  const p=driver("Thrower");p.system.onFoot=true;game.actors.push(p);
  await personalEquipment(p,"setupPersonal",{preset:"blastGrenade",grenadeDelay:0},dx({active:false}),gm);
  const frag=p.items.contents.find(i=>i.system.kind==="personalGrenade");
  assert.equal(frag.system.grenadeDelay,0);

  const tok=token(p,100,100,0),gs=dx({participants:[p.uuid]});
  game.scenes={get:id=>id===tok.parent.id?tok.parent:null};
  const throwRep=await throwGrenade(p,{itemId:frag.id,x:3,y:1.5,phase:"dx1:1:1",tokenUuid:tok.uuid},gs,gm,{
    tokenFor:async()=>tok,tokenPose:poseOf,assertMovementComplete:async()=>{},roadZones:()=>[],roll:rolls([[4,4]]),saveEncounter:async()=>{}
  });
  assert.equal(gs.grenades[0].landsAt,10);
  assert.match(throwRep,/10 phases/);

  // pickUpGrenade 10-phase flight
  p.system.lastFired="";
  gs.grenades=[{id:"g-live",actor:p.uuid,scene:tok.parent.id,level:tok.level,type:"fragmentation",fuse:"timer",status:"landed",position:{x:1.25,y:1.5},activatedAt:0,landsAt:0,detonatesAt:30}];
  const pickRep=await pickUpGrenade(p,{grenadeId:"g-live",x:3,y:1.5,phase:"dx1:1:1",tokenUuid:tok.uuid},gs,gm,{
    tokenFor:async()=>tok,tokenPose:poseOf,assertMovementComplete:async()=>{},roadZones:()=>[],roll:rolls([[4,4]]),saveEncounter:async()=>{}
  });
  assert.equal(gs.grenades[0].landsAt,10);
  assert.match(pickRep,/10 phases/);

  // setGrenadeTimer allows delay 0 in Deluxe and takes 10 phases
  await personalEquipment(p,"setupPersonal",{preset:"blastGrenade",grenadeDelay:2},dx({active:false}),gm);
  const frag2=p.items.contents.find(i=>i.id!==frag.id&&i.system.kind==="personalGrenade");
  p.system.lastFired="";
  const setRep=await setGrenadeTimer(p,{itemId:frag2.id,delay:0,phase:"dx1:1:1",tokenUuid:tok.uuid},gs,gm,{
    tokenFor:async()=>tok,tokenPose:poseOf,assertMovementComplete:async()=>{}
  });
  assert.match(setRep,/10 phases/);
  assert.equal(p.system.personalOperation.at,10);
  assert.match(await finishGrenadeSetting(p,p.system.personalOperation,gs),/timer now 0 seconds/);
  assert.equal(frag2.system.grenadeDelay,0);

  // fireGrenadeLauncher uses 10-phase flight in Deluxe and accepts delay 0
  const gunner=driver("Gunner"),van=vehicle("Van",gunner);
  gunner.system.onFoot=false;gunner.system.seatedVehicle=van.uuid;van.system.crew=[{actorId:gunner.id,role:"gunner"}];
  await van.createEmbeddedDocuments("Item",[
    {name:"GL",type:"weapon",system:{kind:"grenadeLauncher",mount:"front",toHit:7,maxRange:20,ammunition:{value:2,max:2},grenadeRounds:["fragmentation","fragmentation:impact"],durability:{value:2,max:2}}},
    {name:"Box",type:"component",system:{kind:"grenadeBox",location:"cargo",grenadeRounds:["fragmentation"],weight:12,spaces:1,cost:300,durability:{value:1,max:1}}}
  ]);
  const gl=van.items.contents.find(i=>i.system.kind==="grenadeLauncher"),box=van.items.contents.find(i=>i.system.kind==="grenadeBox");
  game.actors.push(gunner,van);
  const vTok=token(van,100,100,0),vs=dx({participants:[van.uuid]});
  const glDeps={tokenFor:async()=>vTok,tokenPose:poseOf,assertMovementComplete:async()=>{},roadZones:()=>[],localState:()=>({maneuver:3}),crewActor:()=>gunner,vehicleArc:()=>true,requireWeaponMount:()=>{},aimingBonus:()=>0,saveEncounter:async()=>{}};
  // Zero-delay timed round runs out before 10-phase flight lands; refused without spending ammo
  await assert.rejects(fireGrenadeLauncher(van,{itemId:gl.id,person:gunner.id,x:1.25,y:0.2,delay:0,phase:"dx1:1:1",tokenUuid:vTok.uuid},vs,gm,glDeps),/0-second timer runs out/);
  assert.equal(gl.system.ammunition.value,2);
  assert.equal(gunner.system.lastFired,"");
  const glRep=await fireGrenadeLauncher(van,{itemId:gl.id,person:gunner.id,x:1.25,y:0.2,delay:1,phase:"dx1:1:1",tokenUuid:vTok.uuid},vs,gm,glDeps);
  assert.equal(vs.grenades[0].landsAt,10);
  assert.equal(vs.grenades[0].detonatesAt,19);
  assert.equal(vs.grenades[0].modifiers.maneuver,0);
  assert.match(glRep,/10 phases/);
  gunner.system.lastFired="";gl.system.lastFired="";
  const glImpactRep=await fireGrenadeLauncher(van,{itemId:gl.id,person:gunner.id,x:1.25,y:0.2,delay:0,phase:"dx1:1:1",tokenUuid:vTok.uuid},vs,gm,glDeps);
  assert.equal(vs.grenades[1].landsAt,10);
  assert.equal(vs.grenades[1].detonatesAt,10);
  assert.match(glImpactRep,/10 phases.*impact fuse/);

  // Throwing a hand grenade from a maneuvering vehicle has 0 maneuver penalty in Deluxe
  await personalEquipment(gunner,"setupPersonal",{preset:"blastGrenade",grenadeDelay:1},dx({active:false}),gm);
  const vFrag=gunner.items.contents.find(i=>i.system.kind==="personalGrenade");
  gunner.system.lastFired="";
  await throwGrenade(gunner,{itemId:vFrag.id,firingSide:"right",x:3,y:1.5,phase:"dx1:1:1",carrierTokenUuid:vTok.uuid},vs,gm,{
    tokenFor:async()=>vTok,tokenPose:poseOf,assertMovementComplete:async()=>{},roadZones:()=>[],localState:()=>({maneuver:3}),saveEncounter:async()=>{}
  });
  assert.equal(vs.grenades.at(-1).modifiers.maneuver,0);

  // takeGrenadeFromBox uses 10 phases in Deluxe
  gunner.system.lastFired="";
  assert.match(await takeGrenadeFromBox(gunner,{vehicleUuid:van.uuid,itemId:box.id,round:"fragmentation",phase:"dx1:1:1"},vs,gm,{assertMovementComplete:async()=>{}}),/10 phases/);
  assert.equal(gunner.system.personalOperation.at,10);
});

test("grenade-obstacles structural blast resolves cleanly for Deluxe grenade records",async()=>{
  const scene=token(driver("Obs"),100,100,0).parent;
  const region={
    id:"obs1",
    documentName:"Region",
    name:"Barrier",
    levels:new Set(["base"]),
    flags:{"ballistic-asphalt":{terrain:{kind:"fixedObstacle",dp:10},grenadeBlasts:[]}},
    shapes:[{type:"rectangle",x:100,y:100,width:100,height:100}],
    toObject(){return structuredClone({id:this.id,name:this.name,flags:this.flags,shapes:this.shapes});},
    async update(patch){
      for(const [k,v] of Object.entries(patch)){
        const val=v?.constructor?.name==="ForcedReplacement"?v.value:v;
        const parts=k.split(".");let cur=this;
        for(let i=0;i<parts.length-1;i++)cur=cur[parts[i]]??={};
        cur[parts.at(-1)]=structuredClone(val);
      }
      return this;
    }
  };
  scene.regions={contents:[region],get:id=>id===region.id?region:null};
  const reports=await blastFixedObstacles({id:"dx1:g1",type:"fragmentation",position:{x:1.5,y:1.5},level:"base"},scene,6,{scale:100,user:gm});
  assert.equal(reports.length,1);
  assert.match(reports[0],/Barrier: 6 structural damage, DP 10 to 4/);
  assert.equal(region.flags["ballistic-asphalt"].terrain.dp,4);
});

test("Deluxe tripod reload transfers ammunition exactly once after 20 phase advances",async()=>{
  const g=driver("TripodGunner");g.system.onFoot=true;game.actors.push(g);
  const gTok=token(g,100,100,0);
  await tripodEquipment(g,"setupTripod",{preset:"recoilless"},dx({active:false}),gm);
  const tr=g.items.contents.find(i=>i.system.kind==="tripodWeapon");
  await tr.update({"system.wearMode":"laidDown","system.ge":0,"system.ammunition.value":9,"system.storagePose":{scene:gTok.parent.id,level:gTok.level,x:1.25,y:1.5,scale:100}});
  await tripodEquipment(g,"setupTripodMagazine",{itemId:tr.id},dx({active:false}),gm);
  const mag=g.items.contents.find(i=>i.system.kind==="tripodMagazine");
  const s1=dx({participants:[g.uuid],scene:gTok.parent.id});
  game.scenes={get:id=>id===gTok.parent.id?gTok.parent:null,contents:[gTok.parent]};
  setSaved(s1);
  await reloadTripod(g,{itemId:tr.id,magazineId:mag.id,phase:"dx1:1:1",tokenUuid:gTok.uuid},s1,gm,{tokenFor:async()=>gTok,tokenPose:poseOf,assertMovementComplete:async()=>{}});
  assert.equal(g.system.personalOperation.at,20);
  const initial=mag.system.ammunition.value;
  await phases(19);
  assert.equal(tr.system.ammunition.value,9);
  assert.equal(g.system.personalOperation.kind,"tripodReload");
  const done=await phases(1);
  assert.match(done,/loaded 1 round/);
  assert.equal(tr.system.ammunition.value,10);
  assert.equal(g.system.personalOperation?.encounter,undefined);
  await phases(1);
  assert.equal(mag.system.ammunition.value,initial-1);
});

async function personalShot(profile="rifle"){
  const actor=driver("Firer"),enemy=vehicle("Enemy",driver("Driver"));
  actor.system.onFoot=true;
  game.actors.push(actor,enemy);
  const preset=structuredClone(PERSONAL_PRESETS[profile]);
  Object.assign(preset.system,{personalProfile:profile,ge:1});
  const [weapon]=await actor.createEmbeddedDocuments("Item",[preset]);
  const source=token(actor,100,100,0),target=token(enemy,300,100,0);
  const state=dx({participants:[actor.uuid,enemy.uuid]});
  const payload={phase:"dx1:1:1",tokenUuid:source.uuid};
  const deps={structuralDeps:()=>({tokenPose:poseOf,state}),tokenFor:async()=>source,tokenPose:poseOf,assertMovementComplete:async()=>{},roadZones:()=>[],localState:()=>({}),roll:rolls([[6,6],[6]]),saveEncounter:async()=>{},encounter:()=>state,occupants:()=>[]};
  const fire=(aim={targetUuid:target.uuid})=>personalAttack(actor,{itemId:weapon.id,...payload,...aim},state,gm,deps);
  return {actor,enemy,source,state,payload,deps,fire};
}

test("Deluxe stunned firers can shoot and throw with a -3 visibility penalty",async()=>{
  const {actor,state,payload,deps,fire}=await personalShot();
  actor.system.personalEffects={stunned:10};
  assert.match(await fire(),/"visibility":-3/);
  actor.system.lastFired="";
  await personalEquipment(actor,"setupPersonal",{preset:"blastGrenade",grenadeDelay:1},dx({active:false}),gm);
  const frag=actor.items.contents.find(i=>i.system.kind==="personalGrenade");
  await throwGrenade(actor,{...payload,itemId:frag.id,x:3,y:1.5},state,gm,{...deps,roll:rolls([[4,4]])});
  assert.equal(state.grenades[0].modifiers.visibility,-3);
});

test("Deluxe stunned firers take the same visibility penalty against missiles",async()=>{
  const {actor,state,fire}=await personalShot();
  actor.system.personalEffects={stunned:10};
  state.missiles=[{id:"incoming",name:"Incoming",pose:{x:2.5,y:1.5},target:actor.uuid}];
  assert.match(await fire({targetMissileId:"incoming"}),/"visibility":-3/);
});

test("Deluxe laser fire uses a clear edge when smoke covers the target center",async()=>{
  const {deps,fire}=await personalShot("laserRifle");
  deps.roadZones=()=>[{data:{kind:"smoke"},pose:{x:3.25,y:1.5,rotation:0},width:0.2,length:0.2,levels:new Set()}];
  assert.match(await fire(),/"visibility":0/);
});

for(const armored of [true,false])test("Deluxe portable flamethrower critical against "+(armored?"armor":"an unarmored vehicle"),async()=>{
  const {enemy,state,fire}=await personalShot("portableFlamethrower");
  const get=game.settings.get;
  game.settings.get=(scope,key)=>["publication-deluxe-1985","criticalHits"].includes(key)?true:get(scope,key);
  if(!armored)for(const armor of Object.values(enemy.system.armor))armor.value=0;
  assert.match(await fire(),/critical/i);
  assert.equal(state.pending[0].vehicleEffect,"full");
  assert.equal(state.pending[0].amount,armored?6:12);
});

test("A prone firer cannot shoot a guided missile over a low wall without peeking",async()=>{
  const {actor,source,state,fire}=await personalShot();
  actor.system.pedestrian={prone:true,cover:"open"};
  const lowWall={id:"lw1",documentName:"Region",name:"Low Wall",levels:new Set(),flags:{"ballistic-asphalt":{terrain:{kind:"fixedObstacle",wall:"low",dp:10}}},shapes:[{type:"rectangle",x:200,y:50,width:20,height:200}],toObject(){return structuredClone({id:this.id,name:this.name,flags:this.flags,shapes:this.shapes});}};
  source.parent.regions={contents:[lowWall],get:id=>id===lowWall.id?lowWall:null};
  state.missiles=[{id:"m-wall",name:"WallMissile",pose:{x:3,y:1.5},target:actor.uuid}];
  await assert.rejects(fire({targetMissileId:"m-wall"}),/low wall/i);
});

test("A driver cannot fire forward at a missile through a lowered convertible top",async()=>{
  const pilot=driver("Pilot"),car=vehicle("Convertible",pilot);
  Object.assign(pilot.system,{onFoot:false,seatedVehicle:car.uuid});
  game.actors.push(pilot,car);
  const source=token(car,100,400,0);
  const state=dx({participants:[car.uuid],missiles:[{id:"front",target:car.uuid,pose:{x:1.25,y:1}}]});
  await car.createEmbeddedDocuments("Item",[{type:"component",name:"Top",system:{kind:"convertibleTop",topMove:{down:true,encounter:state.id,due:0}}}]);
  const [gun]=await pilot.createEmbeddedDocuments("Item",[structuredClone(PERSONAL_PRESETS.rifle)]);
  const ammo=gun.system.ammunition.value;
  const deps={tokenFor:async()=>source,tokenPose:poseOf,assertMovementComplete:async()=>{},localState:()=>({}),roadZones:()=>[],roll:()=>assert.fail("unexpected roll"),encounter:()=>state};
  await assert.rejects(personalAttack(pilot,{carrierTokenUuid:source.uuid,itemId:gun.id,phase:"dx1:1:1",targetMissileId:"front"},state,gm,deps),/cannot fire forward/);
  assert.equal(gun.system.ammunition.value,ammo);
  assert.equal(pilot.system.lastFired,"");
});

for(const laser of [true,false])test("Missile shots through brush "+(laser?"block lasers before rolling":"apply the brush modifier"),async()=>{
  const {actor,source,state,deps,fire}=await personalShot(laser?"laserRifle":"rifle");
  const get=game.settings.get;
  game.settings.get=(scope,key)=>key==="publication-road-atlases"||get(scope,key);
  const brush=new RegionDocument();
  brush.name="Brush";brush.documentName="Region";
  Object.assign(brush.source,{name:brush.name,flags:{"ballistic-asphalt":{terrain:{kind:"brush"}}},shapes:[{type:"rectangle",x:145,y:130,width:110,height:40,anchorX:0,anchorY:0,rotation:0,gridBased:false,hole:false}]});
  source.parent.regions.push(brush);
  state.missiles=[{id:"incoming",name:"Incoming",pose:{x:2.8,y:1.5},target:actor.uuid}];
  const shoot=()=>fire({targetMissileId:"incoming"});
  if(!laser)return assert.match(await shoot(),/"brush":-1/);
  const gun=actor.items.contents[0],power=gun.system.personalPower.value;
  deps.roll=()=>assert.fail("unexpected roll");
  await assert.rejects(shoot(),/Lasers cannot fire through light brush/);
  assert.equal(gun.system.personalPower.value,power);
  assert.equal(actor.system.lastFired,"");
});

for(const [label,make,perTurn] of [["Deluxe",dx,10],["Classic",cl,5]])test(label+" interior concussion, flash and tear gas use encounter phase durations",async()=>{
  const pilot=driver("Pilot"),car=vehicle("Car",pilot);
  Object.assign(pilot.system,{onFoot:false,seatedVehicle:car.uuid});
  game.actors.push(pilot,car);
  const source=token(car,100,100,0);
  canvas.scene=source.parent;
  const grenades=["concussion","flash","irritant"].map(type=>({id:type,type,actor:pilot.uuid,scene:source.parent.id,insideVehicle:car.uuid,fuse:"impact",status:"landed",landsAt:0,detonatesAt:0,position:{x:1.25,y:1.5}}));
  const state=make({turn:2,phase:2,participants:[car.uuid],nightCombat:true,grenades});
  const [report]=await resolveGrenades(state,{tokenPose:poseOf,roll:rolls([[3]])});
  assert.deepEqual(state.pending.map(hit=>hit.actorUuid),[pilot.uuid,pilot.uuid,pilot.uuid]);
  const [injury,concussion,flash]=state.pending;
  assert.equal(injury.amount,1);
  assert.equal(concussion.personalEffects.unconscious,60*perTurn);
  assert.equal(concussion.personalEffects.stunned,180*perTurn);
  assert.ok(report.includes(`unconscious ${concussion.personalEffects.unconscious/perTurn} s, stunned ${concussion.personalEffects.stunned/perTurn} s`),report);
  assert.equal(flash.personalEffects.blind,perTurn);
  assert.deepEqual(state.insideGas,[{vehicle:car.uuid,expiresPhase:61*perTurn+1}]);
});

for(const [label,make,penalty] of [["Deluxe",dx,0],["Classic",cl,-3]])test(label+" vehicle throws and launchers handle a current-phase D3 hazard",async()=>{
  const gunner=driver("Gunner"),van=vehicle("Van",gunner);
  Object.assign(gunner.system,{onFoot:false,seatedVehicle:van.uuid});
  van.system.crew=[{actorId:gunner.id,role:"gunner"}];
  game.actors.push(gunner,van);
  const source=token(van,100,100,0),state=make({participants:[van.uuid]}),phase=state.id+":1:1";
  const [launcher]=await van.createEmbeddedDocuments("Item",[
    {name:"GL",type:"weapon",system:{kind:"grenadeLauncher",mount:"front",toHit:7,maxRange:20,ammunition:{value:1,max:1},grenadeRounds:["fragmentation"],durability:{value:2,max:2}}}
  ]);
  await personalEquipment(gunner,"setupPersonal",{preset:"blastGrenade",grenadeDelay:1},make({active:false}),gm);
  const frag=gunner.items.contents.find(item=>item.system.kind==="personalGrenade");
  const deps={tokenFor:async()=>source,tokenPose:poseOf,assertMovementComplete:async()=>{},roadZones:()=>[],
    localState:()=>({phase,hazard:{phase,difficulty:3}}),crewActor:()=>gunner,vehicleArc:()=>true,requireWeaponMount:()=>{},aimingBonus:()=>0,saveEncounter:async()=>{}};
  await fireGrenadeLauncher(van,{itemId:launcher.id,person:gunner.id,x:1.25,y:0.2,delay:1,phase,tokenUuid:source.uuid},state,gm,deps);
  gunner.system.lastFired="";
  await throwGrenade(gunner,{itemId:frag.id,firingSide:"right",x:3,y:1.5,phase,carrierTokenUuid:source.uuid},state,gm,deps);
  assert.deepEqual(state.grenades.map(entry=>entry.modifiers.hazard),[penalty,penalty]);
});

for(const scope of [true,false])test("Missile fire applies the firer's "+(scope?"laser scope bonus":"on-foot riot shield penalty"),async()=>{
  const {actor,state,fire}=await personalShot();
  if(scope)actor.items.contents[0].system.laserScope=true;
  else await actor.createEmbeddedDocuments("Item",[structuredClone(PERSONAL_PRESETS.riotShield)]);
  state.missiles=[{id:"incoming",name:"Incoming",pose:{x:2.5,y:1.5},target:actor.uuid}];
  const report=await fire({targetMissileId:"incoming"});
  assert.match(report,scope?/"laserScope":1/:/"riotShield":-1/);
  assert.doesNotMatch(report,/riotShieldTarget/);
});

for(const [profile,compendium,expected] of [["bow",true,3],["bow",false,1],["rifle",true,1]]) {
  test("Deluxe missile shot with "+profile+" and Compendium "+(compendium?"enabled":"disabled")+" uses skill "+expected,async()=>{
    const get=game.settings.get;
    game.settings.get=(scope,key)=>key==="publication-compendium-2e-1990"?compendium:key==="publication-dueltrack-1986"||get(scope,key);
    const {actor,state,fire}=await personalShot(profile);
    actor.system.campaign={skills:[{key:"archery",level:3},{key:"handgunner",level:1}]};
    state.missiles=[{id:"incoming",name:"Incoming",pose:{x:2.5,y:1.5},target:actor.uuid}];
    const report=await fire({targetMissileId:"incoming"});
    assert.match(report,new RegExp('"skill":'+expected+'[,}]'));
  });
}

test("Deluxe zero-delay throw lands and detonates once at the end of phase ten",async()=>{
  const thrower=driver("Thrower"),target=driver("Target");
  thrower.system.onFoot=target.system.onFoot=true;
  game.actors.push(thrower,target);
  const source=token(thrower,100,100,0);
  token(target,300,100,0);
  canvas.scene=source.parent;
  const state=dx({participants:[thrower.uuid,target.uuid]});
  await personalEquipment(thrower,"setupPersonal",{preset:"blastGrenade",grenadeDelay:0},dx({active:false}),gm);
  const grenade=thrower.items.contents.find(item=>item.system.kind==="personalGrenade");
  const deps={tokenFor:async()=>source,tokenPose:poseOf,assertMovementComplete:async()=>{},roadZones:()=>[],roll:rolls([[6,6],[4]]),saveEncounter:async()=>{}};
  await throwGrenade(thrower,{itemId:grenade.id,x:3.25,y:1.5,phase:"dx1:1:1",tokenUuid:source.uuid},state,gm,deps);
  const [{id,landsAt,detonatesAt}]=state.grenades;
  assert.deepEqual([landsAt,detonatesAt],[10,9]);
  for(;state.phase<10;state.phase++)await resolveGrenades(state,deps,{endPhase:true});
  await resolveGrenades(state,deps);
  assert.equal(state.grenades[0].status,"flying");
  assert.equal(state.pending.length,0);
  await resolveGrenades(state,deps,{endPhase:true});
  assert.equal(state.grenades.length,0);
  const [completed]=state.grenadeHistory;
  assert.equal(completed.id,id);
  assert.equal(completed.completedAt,9);
  assert.equal(completed.landingDice,12);
  assert.equal(completed.blastRoll,4);
  assert.ok(state.pending.some(hit=>hit.actorUuid===target.uuid&&hit.amount>0));
  const queued=state.pending.length;
  await resolveGrenades(state,{...deps,roll:()=>assert.fail("duplicate detonation")},{endPhase:true});
  assert.equal(state.pending.length,queued);
  assert.equal(state.grenadeHistory.length,1);
});

for(const falling of [true,false])test((falling?"Falling":"Grounded")+" carrier applies the same firing modifier to missile and stationary targets",async()=>{
  const shooter=driver("Shooter"),car=vehicle("Car",shooter),target=vehicle("Target",driver("Pilot"));
  Object.assign(shooter.system,{onFoot:false,seatedVehicle:car.uuid});
  game.actors.push(shooter,car,target);
  const source=token(car,100,100,0),other=token(target,400,100,0);
  car.system.speed=20;
  const [rifle]=await shooter.createEmbeddedDocuments("Item",[structuredClone(PERSONAL_PRESETS.rifle)]);
  const state=dx({participants:[car.uuid,target.uuid],missiles:[
    {id:"incoming",pose:{x:3,y:1.5},target:car.uuid},
    {id:"passing",pose:{x:3,y:1.5},target:target.uuid}
  ]});
  const deps={tokenFor:async()=>source,tokenPose:poseOf,assertMovementComplete:async()=>{},roadZones:()=>[],
    localState:()=>falling?{falling:{}}:{},roll:rolls([[1,1]]),encounter:()=>state,saveEncounter:async()=>{},occupants:()=>[]};
  for(const [aim,location] of [[{targetUuid:other.uuid},null],[{targetMissileId:"incoming"},-6],[{targetMissileId:"passing"},-10]]){
    shooter.system.lastFired="";rifle.system.lastFired="";
    const report=await personalAttack(shooter,{itemId:rifle.id,carrierTokenUuid:source.uuid,firingSide:"right",phase:"dx1:1:1",...aim},state,gm,deps);
    const modifiers=JSON.parse(report.match(/modifiers (\{[^}]+\})/)[1]);
    assert.equal(modifiers.airborne??0,falling?-2:0);
    assert.equal(modifiers.stationaryTarget,aim.targetMissileId?0:1);
    if(aim.targetMissileId){
      assert.equal(modifiers.location,location);
      assert.equal(modifiers.speed,0);
    }
  }
});
