// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {construction,originalConstruction} from "../module/rules/construction.mjs";
import {BOATS_OFFERED,BOAT_PRESETS,boatDraft,boatDesign,boatGroundingCheck,torpedoSpec} from "../module/rules/boats.mjs";
import {HELICOPTERS_OFFERED} from "../module/rules/helicopters.mjs";
import {wingPair,rotorCamera,mastSight,marineNoise,keelActive,keelHazard,wingFitErrors} from "../module/rules/air-marine-fittings.mjs";
import {chargeBlast,depthCharge,catalogTorpedo,navalStep,launchRound} from "../module/rules/naval-ordnance.mjs";
import {seaStateFireModifier,seaStateManeuverModifier} from "../module/services/boats.mjs";
import {heliHandlingBonus} from "../module/services/helicopters.mjs";
import {craftFitted,craftView} from "../module/services/air-marine-fittings.mjs";
import {advanceNaval} from "../module/services/naval-ordnance.mjs";
import {PRESETS} from "../module/data/equipment.mjs";
import {reopened} from "./support/data-model.mjs";
import {resetGameplay,driver,vehicle,token,scene,command,saved} from "./support/gameplay-fixture.mjs";

const boat="speedboat",heli="heliStandard";
let allowed;
beforeEach(()=>{
  resetGameplay();allowed=true;
  const get=game.settings.get;
  game.settings.get=(scope,key)=>key==="publication-catalog-from-hell-1992"?allowed:
    key==="publication-compendium-2e-1990"?true:get(scope,key);
});
function setup(body=boat) {
  const p=driver("Pilot"),a=vehicle("Test craft",p);
  Object.assign(a.system.design,{body,plant:body===boat?"boatMedium":"heliStandard",wheels:0,boatTop:"full"});
  game.actors.push(a,p);canvas.scene=scene;token(a,0,500,0);
  const fit=(job,extra={})=>command("craftFitting",a,{job,...extra});
  const fire=(item,extra={})=>command("fireNaval",a,{person:p.id,itemId:item.id,bearing:item.system.kind==="torpedo"?90:0,range:4,...extra});
  return {a,p,fit,fire};
}

test("the Catalog setting and a family change cannot silently keep a fitting",async()=>{
  assert.equal(BOATS_OFFERED,true);assert.equal(HELICOPTERS_OFFERED,true);
  assert.match(construction({externalKeel:true}).errors.join(),/boat or helicopter/);
  const {fit,a}=setup();allowed=false;
  await assert.rejects(fit("keel"),/does not allow/);
  allowed=true;await fit("keel");await fit("silencer");
  const reopenedCraft=await reopened("vehicle",a.system);
  assert.equal(reopenedCraft.design.externalKeel,true);
  const original=originalConstruction(a.system.design);
  assert.throws(()=>originalConstruction({...a.system.design,externalKeel:false},original),/original design/);
  await command("start");await assert.rejects(fit("keel"),/between encounters/);
  assert.match(await command("hazard",a,{difficulty:2}),/keel absorbs/);
});

test("keel price and mass use the hull, and raised foils suspend draft, handling, speed and weather modifiers",()=>{
  const design={body:boat,plant:"boatMedium",hydrofoils:true},other={...design,externalKeel:true};
  const base=boatDesign(design),keel=boatDesign(other);
  assert.deepEqual([keel.weight-base.weight,keel.cost-base.cost,keel.usedSpaces-base.usedSpaces],[270,800,0]);
  assert.equal(keel.handlingClass,base.handlingClass-1);
  assert.equal(keel.foilHandlingClass,base.foilHandlingClass);
  const weighted=boatDesign({...design,otherWeight:270});
  assert.equal(keel.topSpeed,weighted.topSpeed-10);
  assert.equal(keel.topSpeedFoils,weighted.topSpeedFoils);
  assert.equal(boatDraft("yacht",{externalKeel:true}),boatDraft("yacht")+0.75);
  assert.equal(boatGroundingCheck({body:boat,externalKeel:true,speed:0,waterDepth:0.5}).status,"aground");
  assert.match(boatDesign({...other,body:"dinghy"}).errors.join(),/external keel/);
  const actor={system:{design:other,turnState:{boat:{}}}};
  const mods=seaState=>[seaStateFireModifier(actor,{seaState}),seaStateManeuverModifier(actor,{seaState}),keelHazard(keelActive(actor.system),3)];
  assert.deepEqual(mods("stormy"),[1,0,1]);
  assert.deepEqual(mods("majorStorm"),[-3,2,1]);
  actor.system.turnState.boat.foilsRaised=true;
  assert.deepEqual(mods("stormy"),[-2,1,3]);
  assert.equal(boatDraft(boat,{...other,foilsRaised:true}),0);
});
test("grounding reports the base hazard and control takes off D2 just once",async()=>{
  const {a,fit}=setup();
  await fit("keel");await command("start");
  const report=await command("boatGrounding",a,{operation:"check",bottom:"hard",waterDepth:0.25});
  assert.match(report,/D4 hazard/);
  const resolution=await command("hazard",a,{difficulty:4});
  assert.doesNotMatch(resolution,/absorbs/);
  assert.equal(a.system.turnState.hazard.difficulty,2);
});

test("cargo fittings keep their value and weight on both craft families",()=>{
  for(const body of [boat,heli]) {
    const gun=structuredClone(PRESETS.launcher);gun.system.location="cargo";
    const initial=construction({body,items:[gun]});
    gun.system.ammoEjector=true;
    const withGear=construction({body,items:[gun]});
    assert.equal(withGear.fittedGearCost,500);
    assert.deepEqual([withGear.cost-initial.cost,withGear.weight-initial.weight],[500,5]);
  }
});

test("quiet operation includes a jet drive at exactly quarter speed",async()=>{
  const {a,fit}=setup();await fit("silencer");
  Object.assign(a.system,{speed:-20,topSpeed:80});a.system.design.jetDrive=true;
  assert.deepEqual(marineNoise(a.system,a.items,4),{quiet:true,canHome:false,withinHearingLimit:true});
  assert.match(await fit("listen",{range:4.01}),/Outside hearing/);
  a.system.speed=21;assert.equal(marineNoise(a.system,a.items,5).canHome,true);
  a.system.speed=0;a.items.at(-1).system.durability.value=0;
  assert.equal(marineNoise(a.system,a.items,5).quiet,false);
});

test("matched wing sizes, armor, per-side limits and actual equipment placement",async()=>{
  assert.throws(()=>wingPair("heliOneMan",1));
  assert.throws(()=>wingPair("heliSmall",2));assert.throws(()=>wingPair(heli,3));
  assert.throws(()=>wingPair(heli,2,11));
  assert.deepEqual([1,2,3,4].map(n=>wingPair("heliTransport",n).dp),[10,15,18,20]);
  const design={body:heli,plant:"heliStandard",weaponWingSize:2,wingArmor:10};
  const base=construction({body:heli,plant:"heliStandard"});
  const gun=structuredClone(PRESETS.gun);gun.system.wingSide="left";
  const built=construction({...design,items:[gun]});
  assert.equal(built.valid,true,built.errors.join());
  assert.equal(built.usedSpaces,base.usedSpaces);
  assert.equal(built.cost-base.cost,5200+gun.system.cost+gun.system.ammunition.max*gun.system.ammoCost);
  assert.match(construction({...design,items:[gun,gun,gun]}).errors.join(),/left weapon wing/);
  const pod=side=>({data:{kind:"weaponPod",wingSide:side,mount:side,capacity:2},space:0,weight:200});
  assert.deepEqual(wingFitErrors(design,[pod("left"),pod("right")]),[]);
  assert.match(wingFitErrors(design,[pod("left"),pod("right"),{data:{podSide:"right"},weight:10}]).join(),/Balance/);
  const {a,fit}=setup(heli);await fit("wings",{size:2,armor:10});
  await command("preset",a,{preset:"gun"});const item=a.items.at(-1);
  await fit("assignWing",{itemId:item.id,side:"right"});
  assert.equal((await reopened("weapon",item.system)).wingSide,"right");
  a.system.speed=65;assert.equal(heliHandlingBonus(a.system),1);
});
test("mast camera checks the sight ray and requires the matching sensor for each enhancement",async()=>{
  assert.throws(()=>rotorCamera({infrared:true}),/infrared sight/);
  assert.throws(()=>rotorCamera({intensification:true}),/intensification/);
  const record=rotorCamera({infrared:true,laser:true},[PRESETS.irSight]);
  assert.deepEqual([record.cost,record.weight,record.spaces,record.durability.max],[7500,150,1,1]);
  const path={altitude:1,targetHeight:1,range:4,coverDistance:2,coverHeight:1.125};
  assert.equal(mastSight(path),false);
  const {fit}=setup(heli);await fit("camera");
  assert.match(await fit("observe",{...path,coverHeight:1.12}),/sees/);
});

test("page 15 charge records, distances and sonar thresholds",()=>{
  for(const [size,stats] of [["small",[250,100,1,5]],["large",[500,250,2,8]]]) {
    const d=depthCharge(size,{depth:1}).system;
    assert.deepEqual([d.cost,d.weight,d.spaces,d.durability.max],stats);
    assert.equal(d.toHit,5);
  }
  assert.deepEqual([1,2.5,7.5,7.75].map(n=>chargeBlast("small",n)),["3d6","1d6+3","concussion",null]);
  assert.deepEqual([1,2.5,5,10,20,20.25].map(n=>chargeBlast("large",n)),["10d6","7d6","5d6","2d6","concussion",null]);
  assert.equal(chargeBlast("large",1,{surface:true}),null);
  const d=depthCharge("large",{depth:0.25,proximity:true,floating:true}).system;
  assert.equal(d.cost,700);
  const contact=launchRound(d,{x:0,y:0},{bearing:0,range:2},{across:1,acrossSquares:2});
  assert.deepEqual([contact.x,contact.y],[0.5,-2]);
  const floating=navalStep(contact,{nearby:5.1});
  assert.equal(floating.detonated,false);assert.equal(floating.depth,0.25);
  assert.equal(navalStep(floating,{nearby:5}).detonated,true);
});
test("sinking charges check range before debit and explode only on reaching depth",async()=>{
  const {a,p,fit,fire}=setup();await fit("charge",{size:"large",depth:0.5});
  const item=a.items.at(-1);await command("start");
  await assert.rejects(fire(item,{bearing:90}),/firing arc/);
  await assert.rejects(fire(item,{range:6.1}),/range/);
  assert.equal(p.system.lastFired,"");assert.equal(item.system.ammunition.value,1);
  item.system.portPatch="whole";
  await fire(item);assert.equal(item.system.ammunition.value,0);
  assert.equal(item.system.portPatch,"blown");
  assert.equal(saved.navalRounds[0].depth,0);
  await command("next");assert.equal(saved.navalRounds[0].depth,0.25);
  assert.match(await command("next"),/explodes.*10d6/);
  assert.equal(saved.navalRounds.length,0);
});
test("resetting a sinking charge spends an action but leaves the round",async()=>{
  const {a,p,fit,fire}=setup();await fit("charge",{size:"small",depth:1});
  const item=a.items.at(-1);await command("start");
  item.system.portPatch="whole";
  await fire(item,{resetDepth:true,depth:2});
  assert.equal(item.system.portPatch,"whole","no shot, so a cover over its port stays on");
  assert.equal(item.system.naval.depth,2);assert.equal(item.system.ammunition.value,1);
  assert.equal(p.system.lastFired,saved.id+":1");
  await assert.rejects(fire(item),/already/);
});
test("floating charges keep station until a qualifying contact and cannot be reset",async()=>{
  const {a,fit,fire}=setup();await fit("charge",{size:"small",depth:0.25,proximity:true,floating:true});
  const item=a.items.at(-1);await command("start");
  await assert.rejects(fire(item,{resetDepth:true,depth:1}),/sinking/);
  await fire(item);await command("next");await command("next");
  const {depth,id}=saved.navalRounds[0];assert.equal(depth,0.25);
  await assert.rejects(command("navalContact",a,{id,distance:5.1}),/within five/);
  assert.match(await command("navalContact",a,{id,distance:5}),/explodes/);
  assert.equal(saved.navalRounds.length,0);
  assert.match(await fit("blast",{size:"small",distance:2,surface:true,directlyOver:true}),/1d6\+3/);
});

test("a rejected weapon debit cannot leave a live counter or spend the crew action",async()=>{
  const {a,p,fit,fire}=setup();await fit("torpedo",{type:"miniTorpedo"});
  const item=a.items.at(-1);await command("start");item.update=async()=>false;
  await assert.rejects(fire(item),/restored/);
  assert.equal(p.system.lastFired,"");assert.equal(item.system.ammunition.value,1);
  assert.equal(saved.navalRounds,undefined);
});

test("mini torpedo advances one inch per phase, passes over deeper targets and hits the underbody",async()=>{
  const {a,fit,fire}=setup();await fit("torpedo",{type:"miniTorpedo"});
  const item=a.items.at(-1),d=await reopened("weapon",item.system);
  assert.deepEqual([d.cost,d.weight,d.spaces,d.damage,d.burst],[200,75,0.5,"2d6",true]);
  await command("start");await fire(item);
  const {x,id}=saved.navalRounds[0];
  await command("next");assert.equal(saved.navalRounds[0].x,x+1);
  await assert.rejects(command("navalContact",a,{id,depth:0.51}),/passes above/);
  assert.match(await command("navalContact",a,{id,depth:0.5}),/2d6, burst, underbody/);
  assert.equal(saved.navalRounds.length,0);
});
test("Compendium torpedoes retain their original family and publication paths",async()=>{
  const {a}=setup();allowed=false;
  await a.createEmbeddedDocuments("Item",[structuredClone(BOAT_PRESETS.standardTorpedo)]);
  assert.equal(Boolean(craftFitted(a)),false);
  assert.equal(construction({body:heli,items:[BOAT_PRESETS.miniTorpedo]}).valid,true);
  await command("build",a);
});

test("torpedo misses leave the scene or can be cleared by the GM with no damage",async()=>{
  const {a,fit,fire}=setup();await fit("torpedo",{type:"miniTorpedo"});const item=a.items.at(-1);
  await command("start");await fire(item);
  const state=structuredClone(saved),round=state.navalRounds[0];
  round.bounds={left:0,right:round.x+0.5,top:0,bottom:100};
  assert.match((await advanceNaval(state,{phaseKey:()=>"phase",resolve:()=>a})).join(),/left the scene/);
  assert.equal(state.navalRounds.length,0);
  assert.match(await command("navalContact",a,{id:round.id,discard:true}),/without damage/);
  assert.equal(saved.navalRounds.length,0);
});

test("normal underwater laser fire steers its own torpedo after a hit",async()=>{
  const {a,p,fit,fire}=setup();
  const q=driver("Other pilot"),b=vehicle("Target boat",q),gunner=driver("Gunner");
  b.system.design={...a.system.design};
  game.actors.push(q,b,gunner);
  a.system.crew.push({actorId:gunner.id,role:"gunner"});
  const mark=token(b,0,0,180);
  await command("preset",a,{preset:"xrayLaser"});
  await assert.rejects(fit("tune",{itemId:a.items.at(-1).id}),/X-ray/);
  await command("preset",a,{preset:"targetingLaser"});
  const laser=a.items.at(-1);
  await fit("tune",{itemId:laser.id});
  assert.equal(laser.system.cost,1250);
  await fit("torpedo",{type:"miniTorpedo",laserId:laser.id});
  const torpedo=a.items.at(-1);
  await a.createEmbeddedDocuments("Item",[{name:"Plant",type:"component",system:{kind:"plant",location:"rearPlant",durability:{value:10,max:10}}}]);
  await command("start");await fire(torpedo);
  await command("attack",a,{itemId:laser.id,person:gunner.id,targetUuid:mark.uuid,targetType:"body",modifier:10});
  assert.equal(laser.system.naval.beam.target,mark.uuid);
  await command("next");
  assert.equal(saved.navalRounds[0].bearing,75);
});

test("beam guidance uses only the tuned hit in the same turn, including phase retries",async()=>{
  assert.throws(()=>torpedoSpec("heavyTorpedo",{homing:true,laserGuided:true}),/homing/);
  const d=catalogTorpedo("heavyTorpedo",{laserId:"laser"}).system;
  assert.equal(d.cost,800);
  const round=launchRound(d,{x:0,y:0},{bearing:355});
  const state={scene:"sea",turn:1,phase:2,navalRounds:[{...round,source:"boat"}]};
  const source={items:new Map([["laser",{type:"weapon",system:{kind:"laser",mount:"underbody",durability:{value:1},naval:{blueGreen:true,underwater:true,beam:{turn:"1",target:"mark"}}}}]])};
  const deps={turnKey:s=>String(s.turn),phaseKey:s=>s.turn+":"+s.phase,resolve:id=>id==="boat"?source:{parent:{id:"sea"}},tokenPose:()=>({pose:{x:5,y:0}})};
  await advanceNaval(state,deps);assert.equal(state.navalRounds[0].bearing,10);
  await advanceNaval(state,deps);assert.equal(state.navalRounds[0].bearing,10);
  state.phase++;await advanceNaval(state,deps);assert.equal(state.navalRounds[0].bearing,25);
  state.turn++;await advanceNaval(state,deps);assert.equal(state.navalRounds[0].bearing,25);
});

for(const [mode,hits] of [["no keel",0],["keel",2],["raised foils",0]]) {
  test("major storm area sweep with "+mode+" applies the sea modifier once",async()=>{
    const {a,p,fit}=setup();
    p.system.gunnery=2;
    const targetUuids=[0,30].map(x=>{
      const person=driver("Target "+x);
      person.system.pedestrian={pace:"stationary"};
      game.actors.push(person);
      return token(person,x,200,0).uuid;
    });
    await command("preset",a,{preset:"gun"});
    const gun=a.items.at(-1);
    if(mode!=="no keel")await fit("keel");
    await command("start");
    await command("boatSeaState",a,{seaState:"majorStorm",force:true});
    if(mode==="raised foils") {
      a.system.design.hydrofoils=true;
      a.system.turnState.boat={foilsRaised:true};
    }
    const report=await command("areaSweep",a,{itemId:gun.id,person:p.id,targetUuids,modifier:3});
    assert.match(report,hits ? /2\/2 hits/ : /0 hits/);
  });
}

test("underwing balance includes each pod weapon's protection and attached hardware",()=>{
  const pod=side=>({id:"pod-"+side,type:"component",system:{kind:"weaponPod",location:"equipment",mount:side,wingSide:side,
    capacity:1,guardArmor:{value:0,max:0},quantity:1,durability:{value:1,max:1}}});
  const gun=(side,extra)=>({id:side,type:"weapon",system:{...structuredClone(PRESETS.gun.system),mount:"front",podSide:side,...extra}});
  const build=(left,right)=>construction({body:heli,plant:"heliStandard",weaponWingSize:1,
    items:[pod("left"),pod("right"),gun("left",left),gun("right",right)]});
  assert.deepEqual(build().errors,[]);
  for(const gear of [{componentArmor:{value:10,max:10}},{fireInsulated:true},{ammoEjector:true},{stabilized:true}]) {
    assert.match(build(gear).errors.join(),/Balance/);
    const matching=gear.componentArmor?{weight:PRESETS.gun.system.weight+20}:gear;
    assert.deepEqual(build(gear,matching).errors,[]);
  }
  assert.match(build({protectedAmmo:true}).errors.join(),/internal volatile/);
});

test("wing weapons use wing capacity separately from the hull facing limit",()=>{
  const design={body:heli,plant:"heliStandard",weaponWingSize:1};
  const items=Array.from({length:Math.floor(construction(design).spaces/3)+1},()=>structuredClone(PRESETS.gun));
  assert.match(construction({...design,items}).errors.join(),/one third/);
  items[0].system.wingSide="left";
  assert.doesNotMatch(construction({...design,items}).errors.join(),/one third/);
});

test("construction rechecks camera sensors after a sight is stowed or removed",()=>{
  const sight=structuredClone(PRESETS.irSight);
  const camera={type:"component",system:rotorCamera({infrared:true},[sight])};
  const errors=items=>construction({body:heli,plant:"heliStandard",items}).errors.join();
  assert.doesNotMatch(errors([camera,sight]),/infrared sight/);
  sight.system.location="cargo";
  assert.match(errors([camera,sight]),/infrared sight/);
  assert.match(errors([camera]),/infrared sight/);
});

test("only untuned conventional facing lasers appear in the tuning selector",async()=>{
  const {a}=setup();
  const lasers=[{}, {personal:true},{mount:"turret"},{location:"cargo"},{infrared:true},{naval:{blueGreen:true}}]
    .map(extra=>({type:"weapon",name:"Laser",system:{...PRESETS.laser.system,mount:"front",...extra}}));
  await a.createEmbeddedDocuments("Item",[...lasers,structuredClone(PRESETS.xrayLaser)]);
  const view=craftView(a,{},new Set(["catalog-from-hell-1992"]),true);
  assert.deepEqual(Array.from(view.tunable,item=>item.id),[a.items[0].id]);
});

test("depth charges check crash restrictions and apply current maneuver, hazard and firing penalties",async()=>{
  const {a,p,fit,fire}=setup();
  await fit("charge",{size:"small",depth:1});
  const item=a.items.at(-1);
  await command("start");
  const phase=[saved.id,saved.turn,saved.phase].join(":");
  Object.assign(a.system.turnState,{phase,maneuver:2,hazard:{phase,difficulty:3},firePenalty:null});
  await assert.rejects(fire(item),/crash prevents/);
  a.system.turnState.firePenalty=-1;
  const Roll=globalThis.Roll;
  try {
    globalThis.Roll=class {constructor(){throw new Error("Unexpected dice");}};
    await assert.rejects(fire(item,{modifier:31}),/Other fire modifiers/);
  } finally {globalThis.Roll=Roll;}
  assert.equal(p.system.lastFired,"");assert.equal(item.system.ammunition.value,1);
  assert.match(await fire(item),/Landing 0 vs 5/);
});

test("stale phase penalties do not follow a charge into the next phase",async()=>{
  const {a,fit,fire}=setup();await fit("charge",{size:"small",depth:1});
  await command("start");
  Object.assign(a.system.turnState,{phase:"past",maneuver:2,hazard:{phase:"past",difficulty:3}});
  assert.match(await fire(a.items.at(-1)),/Landing 6 vs 5/);
});

for(const [job,options] of [["charge",{size:"small",depth:1}],["torpedo",{type:"miniTorpedo"}]]) {
  test("ordinary automatic fire cannot consume a naval "+job,async()=>{
    const {a,p,fit}=setup();await fit(job,options);
    const item=a.items.at(-1);
    await command("start");
    const toggle=()=>command("automatic",a,{person:p.id,itemId:item.id});
    await assert.rejects(toggle(),/naval launch/);
    assert.equal(p.system.lastFired,"");
    item.system.automatic=true;
    for(let i=0;i<5;i++)await command("next");
    assert.equal(item.system.ammunition.value,1);
    assert.equal(saved.navalRounds?.length??0,0);
    await toggle();assert.equal(item.system.automatic,false);
  });
}
