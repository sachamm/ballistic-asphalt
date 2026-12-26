// SPDX-License-Identifier: GPL-3.0-only
// Tractor & 40' trailer gameplay services, fifth wheel/kingpin coupling, linked follow,
// 90° jackknife, windjammer retract, assault ramp, rampCargo, loose semi/plate/full trailers,
// 40' flatbed spill & campaign refit parity (issue #28, Track B slice 3b; Compendium pp. 18-19, 62-64).
import test,{after,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {BODIES,construction} from "../module/rules/construction.mjs";
import {
  RIGS_OFFERED,TRACTOR_BODIES,SEMI_TRAILERS,tractorBodyRow,semiTrailerBodyRow,
  FIFTH_WHEEL_DP,LANDING_LEG_DP,EMERGENCY_PLATE,SEMI_FLATBED_BOX_ARMOR,
  semiArmorPlaces,semiTrailerWheels,semiTankerLocationMeetsMinimum,
  tractorDesignerChoices,semiTrailerDesignerChoices,windjammerBlocksFrontTurret
} from "../module/rules/big-rigs.mjs";
import {trailerBodyRow} from "../module/rules/car-trailers.mjs";
import {bodyFacings} from "../module/rules/armor-locations.mjs";
import {turretBlockedEnd} from "../module/rules/turrets.mjs";
import {armorPlan,armorPurchaseQuote,bedBoxArmorPlan,bedBoxArmorPurchaseQuote,partPurchaseQuote} from "../module/rules/purchases.mjs";
import {facingArmorRepair,repairableArmorTargets} from "../module/rules/armor-repair.mjs";
import {armorRemovalPlan} from "../module/rules/armor-removal.mjs";
import {armorReplacementPlan} from "../module/rules/armor-replacement.mjs";
import {armorTypeChangePlan} from "../module/rules/armor-type-change.mjs";
import {coupledTrailerActor,towingActorOf} from "../module/services/trailers.mjs";
import {designFor} from "../module/services/gameplay.mjs";
import {resetGameplay,driver,vehicle,token,command,scene,phases} from "./support/gameplay-fixture.mjs";

assert.equal(RIGS_OFFERED,false);
for(const k of Object.keys(TRACTOR_BODIES))BODIES[k]=tractorBodyRow(k);
for(const k of Object.keys(SEMI_TRAILERS))BODIES[k]=semiTrailerBodyRow(k);
after(()=>{for(const k of Object.keys(TRACTOR_BODIES))delete BODIES[k];for(const k of Object.keys(SEMI_TRAILERS))delete BODIES[k];});

function queueRolls(...values) {
  const q=[...values],Base=globalThis.Roll;
  globalThis.Roll=class extends Base {
    async evaluate() {
      if(!q.length)return super.evaluate();
      const m=/^(\d+)d(\d+)([+-]\d+)?$/.exec(this.formula);
      if(m&&Number(m[1])===1&&Number(m[2])!==6)return super.evaluate();
      const v=q.shift();this.total=v;this.dice=m?[{results:[{result:v,active:true}]}]:[];return this;
    }
  };
}
const allowAll=()=>{if(game.settings.get._all)return;const g=game.settings.get;const w=(s,k)=>k.startsWith("publication-")?true:g(s,k);w._all=true;game.settings.get=w;};
beforeEach(()=>{resetGameplay();allowAll();});

const trucker=name=>{const p=driver(name);p.system.campaign={skills:[{key:"trucker",level:2}]};return p;};
function makeTractor(name,p,extra={}) {
  const t=vehicle(name,p);
  Object.assign(t.system.design,{body:"tractorCabover",chassis:"heavy",suspension:"heavy",plant:"truckSuper",tire:"standard",wheels:10,fifthWheelGuard:0,sleeperAreas:0,windjammer:false,windjammerArmor:0,windjammerRetract:false,windjammerState:{},...extra});
  t.system.initialized=false;t.items.splice(0);
  for(const f of bodyFacings(t.system.design.body))t.system.armor[f]={value:10,max:10,metal:0,metalMax:0};
  return t;
}
function makeSemi(name,p,body="semiVan",extra={}) {
  const front=Number(extra.trailerFrontWheels??0),t=vehicle(name,p);
  Object.assign(t.system.design,{body,chassis:"standard",suspension:"heavy",tire:"standard",wheels:semiTrailerWheels(front),trailerFrontWheels:front,kingpin:"standard",wheelRamps:false,assaultRamp:false,emergencyPlate:false,bedBox:false,...extra});
  t.system.crew=[];t.system.initialized=false;t.items.splice(0);
  const ok=semiArmorPlaces(body);
  for(const f of bodyFacings(body))t.system.armor[f]={value:ok.includes(f)?10:0,max:ok.includes(f)?10:0,metal:0,metalMax:0};
  return t;
}

test("build, couple/uncouple, HC 0->1, linked follow, guard D3 cap, 2.5 mph pivot & GM repair",async()=>{
  canvas.scene=scene;
  const alice=trucker("Alice"),tractor=makeTractor("Big Rig",alice,{fifthWheelGuard:5}),semi=makeSemi("Box 40",alice,"semiVan",{kingpin:"quickRelease",emergencyPlate:true}),car=vehicle("Sedan",alice);
  game.actors.push(alice,tractor,semi,car);
  await command("build",tractor);await command("build",semi);
  assert.equal(semi.items.some(i=>i.system.kind==="plant"),false);
  assert.equal(tractor.system.handlingClass,0);
  assert.equal(tractor.system.tow.fifthWheelDP,FIFTH_WHEEL_DP);
  assert.equal(tractor.system.tow.fifthWheelGuard,5);
  assert.equal(semi.system.tow.landingLegDP,LANDING_LEG_DP);
  assert.equal(semi.system.tow.emergencyPlateDP,EMERGENCY_PLATE.dp);
  await assert.rejects(()=>command("coupleTrailer",tractor,{trailerUuid:car.uuid}),/40-foot trailer/);
  car.system.design.hitch="heavy";
  await assert.rejects(()=>command("coupleTrailer",car,{trailerUuid:semi.uuid}),/fifth wheel/);
  const tTok=token(tractor,300,300,0),sTok=token(semi,600,600,90),soloTop=tractor.system.topSpeed;
  assert.match(await command("coupleTrailer",tractor,{trailerUuid:semi.uuid}),/coupled Box 40/);
  assert.equal(coupledTrailerActor(tractor),semi);assert.equal(towingActorOf(semi),tractor);
  assert.equal(tractor.system.handlingClass,1);assert.ok(tractor.system.topSpeed<soloTop);
  assert.equal(sTok.rotation,0);assert.ok(sTok.y>tTok.y);
  await command("start");
  await tractor.update({"system.speed":30,"system.turnState.turnStartSpeed":30});await semi.update({"system.speed":30});
  await assert.rejects(()=>command("move",semi,{kind:"straight",distance:0.5}),/coupled trailer.*cannot move independently/i);
  await assert.rejects(()=>command("move",tractor,{kind:"bootlegger",angle:180,distance:1}),/bootlegger/);
  await assert.rejects(()=>command("move",tractor,{kind:"swerve",distance:1,lateral:0.5,angle:90}),/fifth wheel guard.*D3/i);
  const y0=sTok.y;await command("move",tractor,{kind:"straight",distance:1});assert.ok(sTok.y<y0);
  await tractor.update({"system.speed":0});await semi.update({"system.speed":0});await phases(5);
  await tractor.update({"system.speed":2.5,"system.turnState.turnStartSpeed":2.5});await semi.update({"system.speed":2.5});
  await command("move",tractor,{kind:"pivot",distance:0,angle:45});assert.equal(tTok.rotation,45);
  await command("end");
  assert.match(await command("damageFifthWheel",tractor,{target:"fifthWheel",amount:13}),/guard absorbed 5 \(0 left\), 8 to fifth wheel \(0 DP left\)/);
  assert.equal(tractor.system.tow.fifthWheelBroken,true);assert.equal(coupledTrailerActor(tractor),null);
  assert.match(await command("damageFifthWheel",semi,{target:"landingLegs",amount:5}),/0 DP left; legs collapse/);
  assert.equal(semi.system.tow.landingLegsBroken,true);
  await assert.rejects(()=>command("coupleTrailer",tractor,{trailerUuid:semi.uuid}),/broken fifth wheel/);
  await command("coupleTrailer",tractor,{repair:true});await command("coupleTrailer",semi,{repair:true});
  assert.equal(tractor.system.tow.fifthWheelDP,FIFTH_WHEEL_DP);assert.equal(tractor.system.tow.fifthWheelGuard,5);assert.equal(semi.system.tow.landingLegDP,LANDING_LEG_DP);
  await command("coupleTrailer",tractor,{trailerUuid:semi.uuid});assert.equal(tractor.system.handlingClass,1);
  await command("coupleTrailer",tractor,{uncouple:true});assert.equal(tractor.system.handlingClass,0);
});

test("releaseTrailer kingpins, emergency plate vs full trailer loose resolution & weapon fire rules",async()=>{
  canvas.scene=scene;
  const alice=trucker("Alice"),bob=driver("Bob"),tractor=makeTractor("Rig One",alice),stdSemi=makeSemi("Std Semi",alice,"semiVan",{kingpin:"standard"}),plateSemi=makeSemi("Plate Semi",alice,"semiVan",{kingpin:"quickRelease",emergencyPlate:true}),fullTr=makeSemi("Full Trailer",alice,"semiVan",{kingpin:"explosive",trailerFrontWheels:4}),targetCar=vehicle("Target",bob);
  const gunIds={};
  for(const tr of [plateSemi,fullTr]) {
    tr.system.crew=[{actorId:bob.id,role:"gunner"}];
    const [mg]=await tr.createEmbeddedDocuments("Item",[{name:"MG",type:"weapon",system:{kind:"projectile",mount:"rear",location:"equipment",toHit:7,damage:"1d6",maxRange:10,cost:1000,weight:150,spaces:1,quantity:1,durability:{value:3,max:3},ammunition:{value:10,max:10},ammoCost:25,ammoWeight:2.5,lastFired:""}}]);
    gunIds[tr.name]=mg.id;
  }
  game.actors.push(alice,bob,tractor,stdSemi,plateSemi,fullTr,targetCar);
  for(const a of [tractor,stdSemi,plateSemi,fullTr])await command("build",a);
  const tTok=token(tractor,300,300,0),sTok=token(stdSemi,300,450,0),pTok=token(plateSemi,500,450,0),tgtTok=token(targetCar,300,650,0);
  await command("coupleTrailer",tractor,{trailerUuid:stdSemi.uuid});await command("start");
  await assert.rejects(()=>command("releaseTrailer",tractor,{person:alice.id}),/explosive or quick-release kingpin/);
  await command("end");await command("coupleTrailer",tractor,{uncouple:true});
  await command("coupleTrailer",tractor,{trailerUuid:plateSemi.uuid});await command("start");
  await tractor.update({"system.speed":40,"system.turnState.turnStartSpeed":40});await plateSemi.update({"system.speed":40});
  queueRolls(6,2,1);
  assert.match(await command("releaseTrailer",tractor,{person:alice.id}),/drops onto its emergency plate/);
  assert.equal(plateSemi.system.tow.emergencyPlateDeployed,true);assert.equal(plateSemi.system.tow.kingpinBroken,false);
  await command("skipMovement",tractor);await command("skipMovement",plateSemi);
  await plateSemi.update({"system.turnState.crash":null,"system.turnState.firePenalty":0});
  await assert.rejects(()=>command("attack",plateSemi,{itemId:gunIds[plateSemi.name],person:bob.id,tokenUuid:pTok.uuid,targetUuid:tgtTok.uuid}),/moving loose semi-trailer cannot fire/i);
  const ub0=plateSemi.system.armor.underbody.value;
  for(let i=0;i<5;i++){await command("skipMovement",tractor);await command("skipMovement",plateSemi);await phases(1);}
  assert.equal(plateSemi.system.speed,10);assert.equal(plateSemi.system.armor.underbody.value,ub0);
  queueRolls(3,4,2);
  assert.match(await command("damageFifthWheel",plateSemi,{target:"emergencyPlate",amount:8}),/plate destroyed.*plate fails at 10 mph/i);
  assert.equal(plateSemi.system.tow.emergencyPlateBroken,true);assert.equal(plateSemi.system.tow.kingpinBroken,true);assert.ok(plateSemi.system.armor.underbody.value<ub0);
  await command("end");
  alice.system.lastFired="";await plateSemi.update({"system.speed":0,"system.tow.loose":false});
  await command("coupleTrailer",tractor,{trailerUuid:fullTr.uuid});
  const fTok=token(fullTr,300,450,0);await command("start");
  await tractor.update({"system.speed":30,"system.turnState.turnStartSpeed":30});await fullTr.update({"system.speed":30});
  queueRolls(6);
  assert.match(await command("releaseTrailer",tractor,{person:alice.id}),/full trailer.*rolls free.*slows 5 mph\/turn/i);
  assert.equal(fullTr.system.tow.kingpinBroken,true);assert.equal(fullTr.system.tow.loose,true);
  await assert.rejects(()=>command("damageFifthWheel",fullTr,{target:"landingLegs",amount:2}),/full trailer/);
  await command("skipMovement",tractor);await command("skipMovement",fullTr);await targetCar.update({"system.speed":0});
  queueRolls(10,3);
  assert.match(await command("attack",fullTr,{itemId:gunIds[fullTr.name],person:bob.id,tokenUuid:fTok.uuid,targetUuid:tgtTok.uuid}),/MG/);
  for(let i=0;i<5;i++){await command("skipMovement",tractor);await command("skipMovement",fullTr);await phases(1);}
  assert.equal(fullTr.system.speed,25);await command("end");
  assert.ok(tTok&&sTok);
});

test("retractable windjammer (5 phases), assault ramp drop/close & rampCargo",async()=>{
  canvas.scene=scene;
  const alice=trucker("Alice"),bob=driver("Bob"),tractor=makeTractor("Wind Rig",alice,{body:"tractorSleeperLongnose",windjammer:true,windjammerArmor:6,windjammerRetract:true}),van=makeSemi("Assault Van",alice,"semiVan",{assaultRamp:true}),van2=makeSemi("Second Van",alice,"semiVan",{wheelRamps:true}),cargoCar=vehicle("Cargo Car",alice);
  await tractor.createEmbeddedDocuments("Item",[{name:"Turret",type:"component",system:{kind:"turret",capacity:2,location:"equipment",cost:1500,weight:200,spaces:2,durability:{value:4,max:4}}},{name:"MG",type:"weapon",system:{kind:"projectile",mount:"front",location:"equipment",toHit:7,damage:"1d6",maxRange:20,cost:1000,weight:150,spaces:1,quantity:1,durability:{value:3,max:3},ammunition:{value:10,max:10},ammoCost:25,ammoWeight:2.5,lastFired:""}}]);
  const gun=tractor.items.find(i=>i.type==="weapon");
  game.actors.push(alice,bob,tractor,van,van2,cargoCar);
  await command("build",tractor);await command("build",van);await command("build",van2);await command("coupleTrailer",tractor,{trailerUuid:van.uuid});
  assert.equal(windjammerBlocksFrontTurret(tractor.system.design),true);
  assert.equal(turretBlockedEnd(tractor.items.contents,tractor.system.design,"turret"),"front");
  assert.match(await command("toggleWindjammer",tractor,{lowered:true}),/lowered/);
  assert.equal(turretBlockedEnd(tractor.items.contents,tractor.system.design,"turret"),"");
  await command("toggleWindjammer",tractor,{lowered:false});
  const tTok=token(tractor,300,300,0),vTok=token(van,300,450,0),cTok=token(cargoCar,300,520,0),top0=tractor.system.topSpeed;
  assert.match(await command("rampCargo",van,{mode:"load",vehicleUuid:cargoCar.uuid}),/loaded Cargo Car \(23 spaces/);
  assert.equal(van.system.tow.carriedVehicles.length,1);assert.equal(cargoCar.system.tow.carriedBy,van.uuid);assert.equal(cTok.hidden,true);assert.ok(designFor(van).weight>3000);assert.ok(tractor.system.topSpeed<=top0);
  // P2-2: cross-carrier duplicate loading, moving, and targeting a carried vehicle are refused; carrier drives past old spot unobstructed.
  await assert.rejects(()=>command("rampCargo",van2,{mode:"load",vehicleUuid:cargoCar.uuid}),/already loaded aboard Assault Van/);
  await command("start");
  await cargoCar.update({"system.speed":10});
  await assert.rejects(()=>command("move",cargoCar,{kind:"straight",distance:1}),/carried aboard a trailer cannot move/i);
  await assert.rejects(()=>command("attack",tractor,{itemId:gun.id,person:alice.id,tokenUuid:tTok.uuid,targetUuid:cTok.uuid}),/carried aboard a trailer cannot be targeted/i);
  await tractor.update({"system.speed":10,"system.turnState.turnStartSpeed":10});await van.update({"system.speed":10});
  await command("move",tractor,{kind:"straight",distance:1});
  await tractor.update({"system.speed":0});await van.update({"system.speed":0});
  assert.match(await command("toggleWindjammer",tractor,{lowered:true,person:alice.id}),/completes in 5 phases/);
  assert.equal(windjammerBlocksFrontTurret(tractor.system.design),true);
  await assert.rejects(()=>command("rampCargo",van,{mode:"unload",vehicleUuid:cargoCar.uuid}),/Drop the assault ramp open/);
  van.system.crew=[{actorId:bob.id,role:"gunner"}];
  assert.match(await command("toggleAssaultRamp",van,{open:true,person:bob.id}),/drops the assault ramp open immediately/);
  assert.match(await command("rampCargo",van,{mode:"unload",vehicleUuid:cargoCar.uuid}),/unloaded Cargo Car/);
  assert.equal(van.system.tow.carriedVehicles.length,0);assert.equal(cargoCar.system.tow.carriedBy,"");assert.equal(cTok.hidden,false);assert.ok(cTok.y>vTok.y);
  await cargoCar.update({"system.speed":0});
  // In-play loading rejects vehicles out of reach of the rear ramp.
  cTok.y=900;await assert.rejects(()=>command("rampCargo",van,{mode:"load",vehicleUuid:cargoCar.uuid}),/within reach of the carrier's rear ramp/i);
  await phases(5);
  assert.equal(windjammerBlocksFrontTurret(tractor.system.design),false);
  assert.equal(turretBlockedEnd(tractor.items.contents,tractor.system.design,"turret"),"");
  assert.match(await command("toggleAssaultRamp",van,{open:false,person:bob.id}),/completes in 5 phases/);
  assert.equal(van.system.tow.assaultRampOpen,true);await phases(5);assert.equal(van.system.tow.assaultRampOpen,false);
  await command("end");
});

test("40' flatbed box, 3d6 overload spill, campaign refit parity & designer choices",async()=>{
  canvas.scene=scene;
  const alice=trucker("Alice"),tractor=makeTractor("Flat Rig",alice),flat=makeSemi("Flat 40",alice,"semiFlatbed",{bedBox:true,wheelRamps:true});
  for(const f of ["front","rear","left","right","top","underbody"])flat.system.bedBoxArmor[f]={value:5,max:5,metal:0,metalMax:0};
  const [crateA]=await flat.createEmbeddedDocuments("Item",[
    {name:"Crate A",type:"component",system:{kind:"cargo",location:"cargo",weight:500,spaces:30,cost:0,durability:{value:1,max:1}}},
    {name:"Crate B",type:"component",system:{kind:"cargo",location:"cargo",weight:500,spaces:20,cost:0,durability:{value:1,max:1}}},
    {name:"Crate C",type:"component",system:{kind:"cargo",location:"cargo",weight:500,spaces:15,cost:0,durability:{value:1,max:1}}}
  ]);
  game.actors.push(alice,tractor,flat);await command("build",tractor);await command("build",flat);
  assert.equal(flat.system.originalBedBoxArmor.recorded,true);
  const boxQuote=bedBoxArmorPurchaseQuote({design:flat.system.design,facing:"front",layer:"plastic",points:2,currentArmor:5,originalBedBoxArmor:flat.system.originalBedBoxArmor});
  assert.equal(boxQuote.unitCost,SEMI_FLATBED_BOX_ARMOR.cost);assert.equal(boxQuote.unitWeight,SEMI_FLATBED_BOX_ARMOR.weight);
  assert.equal(bedBoxArmorPlan(flat.system.design,flat.system.bedBoxArmor).recorded,true);
  assert.equal(facingArmorRepair(flat.system,"bedBox:front").section,"bedBox");
  assert.ok(repairableArmorTargets(flat.system).some(t=>t.value==="bedBox:front"));
  assert.equal(armorRemovalPlan({system:flat.system,section:"bedBox",facing:"front",layer:"plastic",points:2,inventoryId:"r1"}).taken,2);
  flat.system.bedBoxArmor.front.value=3;
  assert.ok(armorReplacementPlan(flat.system).rows.some(r=>r.section==="bedBox"&&r.facing==="front"));
  assert.throws(()=>armorPlan(flat.system.design,{front:5}),/armored underneath only/);
  assert.throws(()=>armorPurchaseQuote({design:flat.system.design,facing:"front",points:1}),/armored underneath only/);
  assert.throws(()=>partPurchaseQuote({type:"component",system:{kind:"plant",plant:"truckRegular"}},{design:flat.system.design}),/trailer has no power plant/i);
  assert.throws(()=>partPurchaseQuote({type:"component",system:{kind:"plant",plant:"truckSmall"}},{design:tractor.system.design}),/Regular, Large or Super/);
  assert.throws(()=>armorTypeChangePlan({design:{...tractor.system.design,fifthWheelGuard:4},armor:tractor.system.armor,armorType:"fireproof"}),/fifth wheel guard/i);
  assert.throws(()=>armorTypeChangePlan({design:{...tractor.system.design,windjammer:true,windjammerArmor:4},armor:tractor.system.armor,armorType:"fireproof"}),/windjammer armor/i);
  token(tractor,300,300,0);token(flat,300,450,0);
  await command("coupleTrailer",tractor,{trailerUuid:flat.uuid});await command("start");
  await tractor.update({"system.speed":30,"system.turnState.turnStartSpeed":30});
  queueRolls(1,10);
  assert.match(await command("hazard",tractor,{difficulty:3}),/40-foot flatbed 15 spaces over its safe load.*the load falls, 3d6 10/i);
  assert.equal(flat.items.get(crateA.id).system.dropped,true);await command("end");
  const mix=construction({body:"semiVan",chassis:"standard",suspension:"heavy",tire:"standard",wheels:8,wheelTires:[{index:0,tire:"solid"}],armor:{front:10,rear:10,left:10,leftBack:10,right:10,rightBack:10,top:10,topBack:10,underbody:10,underbodyBack:10},crew:0});
  assert.equal(mix.valid,true);assert.equal(mix.tireMismatch,true);
  assert.equal(semiTankerLocationMeetsMinimum(20,0),true);assert.equal(semiTankerLocationMeetsMinimum(0,4),true);assert.equal(semiTankerLocationMeetsMinimum(10,1),false);
  const tc=tractorDesignerChoices({body:"tractorSleeperLongnose",chassis:"heavy",suspension:"heavy",plant:"truckSuper"});
  assert.deepEqual(tc.chassis,["standard","heavy","extraHeavy"]);assert.equal(tc.plant.includes("truckSmall"),false);assert.equal(tc.flag("windjammer"),true);
  const sc=semiTrailerDesignerChoices({body:"semiVan",chassis:"standard",suspension:"heavy",kingpin:"quickRelease",trailerFrontWheels:0});
  assert.deepEqual(sc.chassis,["standard"]);assert.equal(sc.flag("assaultRamp"),true);assert.equal(sc.flag("emergencyPlate"),true);assert.equal(sc.flag("bedBox"),false);
  assert.equal(semiTrailerDesignerChoices({body:"semiVan",trailerFrontWheels:4}).flag("emergencyPlate"),false);
});

test("90-degree jackknife immediately destroys fifth wheel guard and breaks kingpin on 1-3",async()=>{
  canvas.scene=scene;
  const alice=trucker("Alice"),tractor=makeTractor("Jackknife Rig",alice,{fifthWheelGuard:4}),semi=makeSemi("Jackknife Semi",alice,"semiVan",{kingpin:"standard"});
  game.actors.push(alice,tractor,semi);await command("build",tractor);await command("build",semi);
  const tTok=token(tractor,300,300,0),sTok=token(semi,300,500,0);
  await command("coupleTrailer",tractor,{trailerUuid:semi.uuid});await command("start");
  await tractor.update({"system.speed":2.5,"system.turnState.turnStartSpeed":2.5});await semi.update({"system.speed":2.5});
  queueRolls(2,6,1);
  const moveMsg=await command("move",tractor,{kind:"pivot",distance:0,angle:90});
  assert.match(moveMsg,/rig jackknifed at 90° — fifth wheel guard destroyed/i);
  assert.match(moveMsg,/kingpin snaps/i);
  assert.equal(tractor.system.tow.fifthWheelGuard,0);assert.equal(coupledTrailerActor(tractor),null);
  assert.equal(semi.system.tow.kingpinBroken,true);assert.equal(semi.system.tow.loose,true);
  assert.equal(tTok.rotation,90);assert.equal(sTok.rotation,0);
  await command("end");
});

test("pre-review regressions: car-trailer pivot stays seated & bus assault ramp works",async()=>{
  canvas.scene=scene;
  BODIES.trailer6Van=trailerBodyRow("trailer6Van");
  try {
    const alice=driver("Alice"),car=vehicle("Tow Car",alice),tr=vehicle("Small Tr",alice),bus=vehicle("Assault Bus",alice),bike=vehicle("Bike",alice);
    Object.assign(car.system.design,{body:"midsize",chassis:"standard",suspension:"heavy",plant:"car5",tire:"standard",hitch:"standard"});car.system.initialized=false;car.items.splice(0);
    Object.assign(tr.system.design,{body:"trailer6Van",chassis:"standard",suspension:"heavy",tire:"standard",wheels:2});tr.system.crew=[];tr.system.initialized=false;tr.items.splice(0);
    Object.assign(bus.system.design,{body:"bus40",chassis:"standard",suspension:"heavy",plant:"truckRegular",tire:"standard",wheels:10,assaultRamp:true});bus.system.initialized=false;bus.items.splice(0);
    for(const f of bodyFacings("bus40"))bus.system.armor[f]={value:10,max:10,metal:0,metalMax:0};
    Object.assign(bike.system.design,{body:"cycleHeavy",chassis:"standard",suspension:"heavy",plant:"cycle2",tire:"standard",wheels:2});bike.system.initialized=false;bike.items.splice(0);
    for(const f of ["left","right","top","underbody"])bike.system.armor[f]={value:0,max:0,metal:0,metalMax:0};
    game.actors.push(alice,car,tr,bus,bike);
    for(const a of [car,tr,bus,bike])await command("build",a);
    const cTok=token(car,300,300,0),trTok=token(tr,300,500,0);
    await command("coupleTrailer",car,{trailerUuid:tr.uuid});
    const yBefore=trTok.y;
    await command("start");
    await car.update({"system.speed":5,"system.turnState.turnStartSpeed":5});await tr.update({"system.speed":5});
    await command("move",car,{kind:"pivot",distance:0.25,angle:45});
    assert.equal(cTok.rotation,45);assert.notEqual(trTok.y,yBefore);
    await command("end");
    assert.match(await command("toggleAssaultRamp",bus,{open:true}),/dropped open/);
    assert.match(await command("rampCargo",bus,{mode:"load",vehicleUuid:bike.uuid}),/loaded Bike/);
    assert.equal(bike.system.tow.carriedBy,bus.uuid);
  } finally {delete BODIES.trailer6Van;}
});
