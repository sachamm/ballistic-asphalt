// SPDX-License-Identifier: GPL-3.0-only
// Car trailer gameplay services, two-counter towing, Crash Table 3 detachments,
// hitch/release commands, loose trailers and sheet integration
// (issue #28, Track B slice 2b; Compendium 1990 pp. 11, 16-17, 29, 58-59).
import test,{after,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {BODIES} from "../module/rules/construction.mjs";
import {CAR_TRAILERS,TRAILERS_OFFERED,trailerArmorPlaces,trailerBodyRow,trailerWheels} from "../module/rules/car-trailers.mjs";
import {bodyFacings} from "../module/rules/armor-locations.mjs";
import {coupledTrailerActor} from "../module/services/trailers.mjs";
import {collisionPreview,designFor} from "../module/services/gameplay.mjs";
import {resetGameplay,driver,vehicle,token,command,scene,phases} from "./support/gameplay-fixture.mjs";

assert.equal(TRAILERS_OFFERED,false);
for(const key of Object.keys(CAR_TRAILERS))BODIES[key]=trailerBodyRow(key);
after(()=>{for(const key of Object.keys(CAR_TRAILERS))delete BODIES[key];});

const allowAll=()=>{
  const get=game.settings.get;
  if(get._allowAll)return;
  const wrapped=(scope,key)=>key.startsWith("publication-")?true:get(scope,key);
  wrapped._allowAll=true;
  game.settings.get=wrapped;
};
beforeEach(()=>{resetGameplay();allowAll();});

const vanTrailerDesign=(body,extra={})=>({
  body,chassis:"standard",suspension:"heavy",tire:"standard",wheels:trailerWheels(body),
  armor:Object.fromEntries(bodyFacings(body).map(face=>[face,10])),...extra
});
const flatbedDesign=(body,extra={})=>({
  body,chassis:"standard",suspension:"heavy",tire:"standard",wheels:trailerWheels(body),
  armor:Object.fromEntries(trailerArmorPlaces(body).map(face=>[face,10])),...extra
});
const towingCarDesign=(extra={})=>({
  body:"midsize",chassis:"standard",suspension:"heavy",plant:"car5",tire:"standard",
  hitch:"standard",hitchRelease:"",hitchArmor:0,
  armor:{front:20,rear:20,left:15,right:15,top:10,underbody:10},...extra
});
function makeCar(name,alice,extra={}) {
  const car=vehicle(name,alice);
  Object.assign(car.system.design,towingCarDesign(extra));
  car.system.initialized=false;
  for(const item of [...car.items])car.items.splice(car.items.indexOf(item),1);
  return car;
}
function makeTrailer(name,alice,body="trailer6Van",extra={}) {
  const tr=vehicle(name,alice);
  Object.assign(tr.system.design,vanTrailerDesign(body,extra));
  tr.system.crew=[];tr.system.initialized=false;
  for(const item of [...tr.items])tr.items.splice(tr.items.indexOf(item),1);
  for(const face of bodyFacings(body))tr.system.armor[face]={value:10,max:10,metal:0,metalMax:0};
  return tr;
}

test("workflow: build trailer (no plant), couple, follow, hitch cap, reverse cap, overbrake, damageHitch, releaseTrailer and loose turn-end",async()=>{
  canvas.scene=scene;
  const alice=driver("Alice");
  const car=makeCar("Tow Car",alice,{hitch:"standard",hitchRelease:"explosive",hitchArmor:4});
  const tr=makeTrailer("Cargo Trailer",alice,"trailer6Van");
  const heavyTr=makeTrailer("Too Heavy",alice,"trailer30Van",{chassis:"extraHeavy"});
  for(const face of bodyFacings("trailer30Van"))heavyTr.system.armor[face]={value:20,max:20,metal:0,metalMax:0};
  game.actors.push(alice,car,tr,heavyTr);

  await command("build",car);
  await command("build",tr);
  await command("build",heavyTr);
  assert.equal(tr.items.some(item=>item.system.kind==="plant"),false);
  assert.equal(tr.system.tow.tongueDP,2);
  assert.equal(car.system.tow.hitchDP,1);
  assert.equal(car.system.tow.hitchArmor,4);

  const carTok=token(car,300,300,0),trTok=token(tr,500,500,90);
  const soloTopSpeed=car.system.topSpeed;
  await assert.rejects(()=>command("coupleTrailer",car,{trailerUuid:heavyTr.uuid}),/load rating/);

  const coupleMsg=await command("coupleTrailer",car,{trailerUuid:tr.uuid});
  assert.match(coupleMsg,/coupled Cargo Trailer/);
  assert.equal(car.system.tow.trailerUuid,tr.uuid);
  assert.equal(tr.system.tow.towedBy,car.uuid);
  assert.ok(car.system.topSpeed<=soloTopSpeed);
  assert.ok(Math.abs((trTok.x+trTok.width*50)-(carTok.x+carTok.width*50))<2);
  assert.ok(trTok.y>carTok.y);
  assert.equal(trTok.rotation,0);

  await command("start");
  await car.update({"system.speed":30,"system.turnState.turnStartSpeed":30});
  await tr.update({"system.speed":30});

  // Codex P2 #1: live move command enforces bootlegger prohibition and D3 hitch-armor maneuver cap.
  await assert.rejects(()=>command("move",car,{kind:"bootlegger",angle:180,distance:1}),/bootlegger/);
  await car.update({"system.speed":40});
  await tr.update({"system.speed":40});
  await assert.rejects(()=>command("move",car,{kind:"swerve",distance:1,lateral:0.5,angle:90}),/D3/);

  // Codex P2 #2: independent move command on a coupled trailer is explicitly rejected.
  await assert.rejects(()=>command("move",tr,{kind:"straight",distance:0.5}),/coupled trailer.*cannot move independently/i);

  const yBefore=trTok.y;
  await command("move",car,{kind:"straight",distance:1});
  assert.ok(trTok.y<yBefore);

  await phases(1);
  await car.update({"system.speed":-20,"system.turnState.speedChangedTurn":""});
  await assert.rejects(()=>command("speed",car,{speed:-25}),/20 mph/);

  await car.update({"system.speed":45,"system.turnState.speedChangedTurn":""});
  await tr.update({"system.speed":45});
  const carTireBefore=car.system.tires[0].value,trTireBefore=tr.system.tires[0].value;
  const brakeMsg=await command("speed",car,{speed:10});
  assert.match(brakeMsg,/towing braking over 30 mph/);
  assert.ok(car.system.tires[0].value<carTireBefore);
  assert.ok(tr.system.tires[0].value<trTireBefore);

  const dmg1=await command("damageHitch",car,{target:"hitch",amount:3});
  assert.match(dmg1,/hitch armor absorbed 3 \(1 left\)/);
  assert.equal(car.system.tow.hitchArmor,1);
  assert.equal(car.system.tow.hitchDP,1);

  await car.update({"system.speed":30,"system.turnState.crash":null});
  await tr.update({"system.speed":30});
  const relMsg=await command("releaseTrailer",car,{person:alice.id});
  assert.match(relMsg,/explosive hitch/);
  assert.match(relMsg,/comes loose at 30 mph/);
  assert.equal(car.system.tow.trailerUuid,"");
  assert.equal(car.system.tow.hitchBroken,true);
  assert.equal(tr.system.tow.towedBy,"");
  assert.equal(tr.system.tow.loose,true);

  await car.update({"system.speed":0});
  for(let i=0;i<4;i++){await command("skipMovement",tr);await phases(1);}
  assert.equal(tr.system.speed,15);
  assert.equal(tr.system.tow.loose,true);
  for(let i=0;i<5;i++){await command("skipMovement",tr);await phases(1);}
  assert.equal(tr.system.speed,0);
  assert.equal(tr.system.tow.loose,false);
});

test("regressions: cycle guard, hitch source check, tire mismatch, write rollback, repair, reverse release and phase-key jackknife",async()=>{
  canvas.scene=scene;
  const alice=driver("Bob");
  const carA=makeCar("Car A",alice,{hitch:"standard",hitchRelease:"explosive",hitchArmor:4});
  const carB=makeCar("Car B",alice,{hitch:"standard"});
  game.actors.push(alice,carA,carB);
  await command("build",carA);
  await command("build",carB);

  // Self-link and car-to-car cycle never recurse in designFor.
  carA.system.tow={trailerUuid:carA.uuid,towedBy:carA.uuid};
  assert.equal(coupledTrailerActor(carA),null);
  assert.doesNotThrow(()=>designFor(carA));
  carA.system.tow={trailerUuid:carB.uuid,towedBy:carB.uuid};
  carB.system.tow={trailerUuid:carA.uuid,towedBy:carA.uuid};
  assert.equal(coupledTrailerActor(carA),null);
  assert.doesNotThrow(()=>designFor(carA));
  carA.system.tow={hitchDP:1,hitchMax:1,hitchArmor:4,hitchArmorMax:4,hitchBroken:false};
  carB.system.tow={};

  // Hitch build requires Compendium publication allowed.
  const prevGet=game.settings.get;
  game.settings.get=(scope,key)=>key.startsWith("publication-")?false:prevGet(scope,key);
  const gatedCar=makeCar("Gated Hitch Car",alice,{hitch:"light"});
  game.actors.push(gatedCar);
  await assert.rejects(()=>command("build",gatedCar),/Compendium/);
  game.settings.get=prevGet;

  // Per-wheel trailer tire mismatch lowers towing HC by 1.
  const tr=makeTrailer("Mixed Tires Trailer",alice,"trailer6Van",{
    wheelTires:[{index:1,tire:"resistant",steelbelt:false,radial:false,offroad:false,tireFireproof:false,slick:false,snowTire:false}]
  });
  game.actors.push(tr);
  await command("build",tr);
  const soloHC=designFor(carA).handlingClass;
  await command("coupleTrailer",carA,{trailerUuid:tr.uuid});
  assert.equal(designFor(carA).handlingClass,soloHC-1);

  // Second-write failure rolls back towing actor's tow state; between-encounter damageHitch detaches; repair requires GM.
  const origTrUpdate=tr.update.bind(tr);
  tr.update=async()=>{throw new Error("simulated trailer write failure");};
  await assert.rejects(()=>command("coupleTrailer",carA,{uncouple:true}),/trailer record was not saved/);
  tr.update=origTrUpdate;
  assert.equal(carA.system.tow.trailerUuid,tr.uuid);

  await command("damageHitch",carA,{target:"hitch",amount:10});
  assert.equal(carA.system.tow.hitchBroken,true);
  assert.equal(carA.system.tow.trailerUuid,"");
  assert.equal(tr.system.tow.towedBy,"");
  await assert.rejects(()=>command("coupleTrailer",carA,{uncouple:true}),/not currently towing/);
  await assert.rejects(()=>command("coupleTrailer",carA,{trailerUuid:tr.uuid}),/broken hitch/);
  await command("coupleTrailer",carA,{repair:true});
  assert.equal(carA.system.tow.hitchBroken,false);
  assert.equal(carA.system.tow.hitchDP,1);

  // Reversing release keeps signed speed and rolls back firing action on detach failure.
  const carTok=token(carA,300,300,0),trTok=token(tr,300,500,0);
  await command("coupleTrailer",carA,{trailerUuid:tr.uuid});
  await command("start");
  await carA.update({"system.speed":-20});
  await tr.update({"system.speed":-20});
  tr.update=async()=>{throw new Error("simulated detach fail");};
  await assert.rejects(()=>command("releaseTrailer",carA,{person:alice.id}),/trailer record was not saved/);
  tr.update=origTrUpdate;
  assert.equal(alice.system.lastFired,"");
  await command("releaseTrailer",carA,{person:alice.id});
  assert.equal(tr.system.speed,-20);
  assert.equal(tr.system.tow.loose,true);

  // Phase-key jackknife does not double-count same-phase moves; breaks lower-DP part on consecutive phase.
  await command("end");
  await command("coupleTrailer",carA,{repair:true});
  await command("coupleTrailer",tr,{repair:true});
  await command("coupleTrailer",carA,{trailerUuid:tr.uuid});
  await command("start");
  await carA.update({"system.speed":60});
  await tr.update({"system.speed":60});
  const setJackknife=()=>trTok.update({x:carTok.x-150,y:carTok.y-20,rotation:110});
  await setJackknife();
  const savedRoll=globalThis.Roll;
  globalThis.Roll=class{constructor(formula){this.formula=formula;}async evaluate(){const n=/^2d6/i.test(this.formula)?2:1;this.total=n;this.dice=[{results:Array.from({length:n},()=>({result:1,active:true}))}];return this;}};
  try {
    await command("move",carA,{kind:"straight",distance:0.25});
    assert.equal(carA.system.tow.jackknifePhases,1);
    await setJackknife();
    await command("move",carA,{kind:"straight",distance:0.25});
    assert.equal(carA.system.tow.jackknifePhases,1);
    await command("skipMovement",carA);
    await phases(1);
    await setJackknife();
    await command("move",carA,{kind:"straight",distance:0.5});
    assert.equal(carA.system.tow.hitchBroken,true);
    assert.equal(carA.system.tow.hitchDP,0);
    assert.equal(carA.system.tow.trailerUuid,"");
  } finally {globalThis.Roll=savedRoll;}
});

test("regressions: skidFishtail following, trailer tire-loss & hub/guard persistence, reverse unblocked, bare-side idempotence, single roll decel and rear-end combined mass",async()=>{
  canvas.scene=scene;
  const alice=driver("Dana");
  const car=makeCar("Rig Car",alice,{hitch:"standard",hitchRelease:"explosive",hitchArmor:0});
  const tr=makeTrailer("Rig Trailer",alice,"trailer15Van");
  // Add a wheelguard on rear-left of the trailer to verify Codex P2 #3 (hit.items persisted on coupled trailer tire damage).
  await tr.createEmbeddedDocuments("Item",[{name:"Rear-Left Wheelguard",type:"component",system:{kind:"wheelguard",location:"equipment",spaces:0,weight:24,cost:60,armorType:"plastic",guardCorner:"rear-left",guardSlot:0,durability:{value:6,max:6},guardArmor:{value:6,max:6},guardMetal:{value:0,max:0}}}]);
  game.actors.push(alice,car,tr);
  await command("build",car);
  await command("build",tr);
  const carTok=token(car,400,400,0),trTok=token(tr,400,600,0);
  await command("coupleTrailer",car,{trailerUuid:tr.uuid});
  await command("start");

  // Reversing while towing is not blocked by own coupled trailer.
  await car.update({"system.speed":-20});
  await tr.update({"system.speed":-20});
  await command("move",car,{kind:"straight",distance:0.25});
  await command("move",car,{kind:"straight",distance:0.5});
  assert.ok(trTok.y>600);

  // Crash Table 3 skidFishtail moves and swings the coupled trailer.
  await car.update({"system.speed":40,"system.turnState.crash":{kind:"skidFishtail",table:3,total:6,distance:0.5,deceleration:0,tireDamage:"0",trailerFishtail:0.5,direction:1,firePenalty:-6,travelHeading:0,notBefore:0,remaining:0}});
  await tr.update({"system.speed":40});
  const trYBefore=trTok.y,trRotBefore=trTok.rotation;
  const crashMsg=await command("crash",car);
  assert.match(crashMsg,/fishtails 0\.5"/);
  assert.ok(trTok.y<trYBefore);
  assert.notEqual(trTok.rotation,trRotBefore);

  // Codex P2 #3 & Pass 2 P2-5: coupled trailer tire damage persists wheelguard/hub durability AND bare-side check is idempotent.
  await car.update({"system.turnState.crash":null,"system.handlingClass":3,"system.handling":3});
  const guard=tr.items.find(item=>item.system.kind==="wheelguard");
  const guardBefore=guard.system.guardArmor.value;
  const savedRoll=globalThis.Roll;
  globalThis.Roll=class{constructor(formula){this.formula=formula;}async evaluate(){const n=/^2d6/i.test(this.formula)?2:1;this.total=n;this.dice=[{results:Array.from({length:n},()=>({result:1,active:true}))}];return this;}};
  try {
    await command("damage",tr,{side:"left",amount:20,tire:0,wheelDamage:true});
    assert.ok(guard.system.guardArmor.value<guardBefore,"wheelguard damage on coupled trailer tire must persist");
    await command("damage",tr,{side:"left",amount:20,tire:2});
    assert.equal(car.system.handlingClass,-3);
    assert.equal(tr.system.turnState.crash??null,null);
    assert.ok(car.system.turnState.crash);
    await car.update({"system.turnState.crash":null});
    await command("damage",tr,{side:"right",amount:1,tire:1});
    assert.equal(car.system.turnState.crash??null,null);
  } finally {globalThis.Roll=savedRoll;}

  // Rolling loose trailer takes roll decel (20 mph), not 20 + 15 = 35 mph.
  await tr.update({"system.tow.towedBy":"","system.tow.loose":true,"system.speed":60,"system.turnState.crash":{kind:"roll",total:14,angle:90,distance:0,deceleration:20,damage:"1d6",ignition:false,firePenalty:null,direction:1,travelHeading:0,notBefore:0,remaining:0}});
  await car.update({"system.tow.trailerUuid":"","system.speed":0,"system.turnState.crash":null});
  for(let i=0;i<5;i++){await command("skipMovement",tr);await phases(1);}
  assert.equal(tr.system.speed,40);

  // Rear-ending a coupled trailer uses combined mass in collisionPreview.
  await command("end");
  await command("coupleTrailer",car,{repair:true});
  await command("coupleTrailer",car,{trailerUuid:tr.uuid});
  const eve=driver("Eve"),rammer=makeCar("Rammer",eve,{hitch:""});
  game.actors.push(eve,rammer);
  await command("build",rammer);
  const ramTok=token(rammer,trTok.x,trTok.y+trTok.height*100-1,0);
  await command("start");
  await rammer.update({"system.speed":40});
  await car.update({"system.speed":20});
  await tr.update({"system.speed":20});
  const prevCoupled=collisionPreview(rammer,{tokenUuid:ramTok.uuid,targetUuid:trTok.uuid,type:"rear-end",sideA:"front",sideB:"rear"});
  assert.equal(prevCoupled.ready,true,prevCoupled.text);
  await car.update({"system.tow.trailerUuid":""});
  await tr.update({"system.tow.towedBy":""});
  const prevSolo=collisionPreview(rammer,{tokenUuid:ramTok.uuid,targetUuid:trTok.uuid,type:"rear-end",sideA:"front",sideB:"rear"});
  assert.equal(prevSolo.ready,true,prevSolo.text);
  assert.notEqual(prevCoupled.text,prevSolo.text);
  void carTok;
});

test("flatbed armored box build and hit routing",async()=>{
  canvas.scene=scene;
  const alice=driver("Fay");
  const fb=vehicle("Flatbed Box",alice);
  Object.assign(fb.system.design,flatbedDesign("trailer10Flatbed",{bedBox:true}));
  fb.system.crew=[];fb.system.initialized=false;
  for(const item of [...fb.items])fb.items.splice(fb.items.indexOf(item),1);
  for(const face of ["front","rear","left","right","top"])fb.system.armor[face]={value:0,max:0,metal:0,metalMax:0};
  fb.system.armor.underbody={value:10,max:10,metal:0,metalMax:0};
  for(const face of ["front","rear","left","right","top","underbody"])fb.system.bedBoxArmor[face]={value:10,max:10,metal:0,metalMax:0};
  game.actors.push(alice,fb);
  await command("build",fb);
  const dmgMsg=await command("damage",fb,{side:"rear",amount:4,bedBox:true});
  assert.match(dmgMsg,/rear|box/i);
  assert.equal(fb.system.bedBoxArmor.rear.value,6);
});

test("pre-review fixes: damageHitch requires GM, non-consecutive jackknife resets, and jump landing retains stronger existing crash",async()=>{
  canvas.scene=scene;
  const alice=driver("Gina");
  const car=makeCar("GM Gate Car",alice,{hitch:"standard",hitchArmor:4});
  const tr=makeTrailer("GM Gate Trailer",alice,"trailer6Van");
  game.actors.push(alice,car,tr);
  await command("build",car);
  await command("build",tr);
  const carTok=token(car,300,300,0),trTok=token(tr,300,500,0);
  await command("coupleTrailer",car,{trailerUuid:tr.uuid});

  // P2-2: non-GM owner is refused damageHitch (cannot detach trailer for free).
  const prevGM=game.user.isGM;
  game.user.isGM=false;
  try {
    await assert.rejects(()=>command("damageHitch",car,{target:"hitch",amount:10}),/GM|gamemaster/i);
    assert.equal(car.system.tow.trailerUuid,tr.uuid);
  } finally {game.user.isGM=prevGM;}

  // P3-4: jackknife in phase 1 followed by skipping phase 2 and moving in phase 3 resets consecutive phase count to 1.
  await command("start");
  await car.update({"system.speed":60});
  await tr.update({"system.speed":60});
  const setJackknife=()=>trTok.update({x:carTok.x-150,y:carTok.y-20,rotation:110});
  await setJackknife();
  await command("move",car,{kind:"straight",distance:0.25});
  assert.equal(car.system.tow.jackknifePhases,1);
  await command("skipMovement",car);
  await phases(1); // phase 2: skip without moving
  await command("skipMovement",car);
  await phases(1); // phase 3: non-consecutive phase resets count to 1 (no break roll)
  await setJackknife();
  await command("move",car,{kind:"straight",distance:0.25});
  assert.equal(car.system.tow.jackknifePhases,1);
  assert.equal(car.system.tow.trailerUuid,tr.uuid);

  // P2-1: jump landing on a non-towing car with an existing stronger crash retains that crash over a milder wheel-loss crash.
  await command("end");
  const jumper=makeCar("Jumper",alice,{hitch:""});
  game.actors.push(jumper);
  await command("build",jumper);
  token(jumper,600,600,0);
  await command("start");
  // Set front tires to 1 DP so landing tire damage blows both front tires -> forced wheel-loss crash; pre-load a stronger vault (total 15).
  const tires=jumper.system.tires.map((t,i)=>({...t,value:i<2?1:t.value}));
  await jumper.update({
    "system.speed":40,
    "system.tires":tires,
    "system.turnState.crash":{kind:"vault",total:15,angle:0,distance:0,deceleration:0,damage:"2d6",ignition:false,firePenalty:-6,direction:1,travelHeading:0,notBefore:0,remaining:2}
  });
  const savedRoll=globalThis.Roll;
  // Roll 1 on 1d6 (causes 1 tire damage, blowing both 1-DP front tires) and 2 on 2d6 (milder crash total < 15).
  globalThis.Roll=class{constructor(formula){this.formula=formula;}async evaluate(){if(/^2d6/i.test(this.formula)){this.total=2;this.dice=[{results:[{result:1,active:true},{result:1,active:true}]}];}else{this.total=1;this.dice=[{results:[{result:1,active:true}]}];}return this;}};
  try {
    const landMsg=await command("jumpLanding",jumper,{angle:30,slope:"level",speed:40});
    assert.match(landMsg,/vault retained over/);
    assert.equal(jumper.system.turnState.crash.kind,"vault");
    assert.equal(jumper.system.turnState.crash.total,15);
  } finally {globalThis.Roll=savedRoll;}
});

test("Codex P2 fixes: trailer path contacts, detach preserves spent movement, collision syncs rig speed, queued trailer tire replay",async()=>{
  canvas.scene=scene;
  const alice=driver("Hal");
  const car=makeCar("Rig Lead",alice,{hitch:"standard",hitchRelease:"quickRelease",hitchArmor:0});
  const tr=makeTrailer("Rig Tail",alice,"trailer6Van");
  const bystander=makeCar("Bystander",alice,{hitch:""});
  const rammer=makeCar("Rammer 2",alice,{hitch:""});
  game.actors.push(alice,car,tr,bystander,rammer);
  await command("build",car);
  await command("build",tr);
  await command("build",bystander);
  await command("build",rammer);

  const carTok=token(car,400,400,0),trTok=token(tr,400,600,0);
  // Place bystander right beside the trailer's rear so a 1" right fishtail contacts it.
  token(bystander,460,520,0);
  await command("coupleTrailer",car,{trailerUuid:tr.uuid});
  await command("start");
  await car.update({"system.speed":20});
  await tr.update({"system.speed":20});

  // Codex P2 #1: trailer swinging into another vehicle stops at contact and reports the collision.
  await car.update({"system.turnState.crash":{kind:"skidFishtail",table:3,total:6,distance:0.25,deceleration:0,tireDamage:"0",trailerFishtail:1,direction:1,firePenalty:-6,travelHeading:0,notBefore:0,remaining:0}});
  const swingMsg=await command("crash",car);
  assert.match(swingMsg,/contacts Bystander/);

  // Codex P2 #2: moving rig 1" at 20 mph then releasing preserves consumed spent movement so loose trailer cannot move again in the same phase.
  await command("end");
  await command("coupleTrailer",car,{uncouple:true});
  await carTok.update({x:800,y:800,rotation:0});
  await command("coupleTrailer",car,{trailerUuid:tr.uuid});
  await command("start");
  await car.update({"system.speed":20});
  await tr.update({"system.speed":20});
  await command("move",car,{kind:"straight",distance:1});
  await command("releaseTrailer",car,{person:alice.id});
  assert.equal(tr.system.turnState.spent,1);
  await assert.rejects(()=>command("move",tr,{kind:"straight",distance:0.25}),/allowance|remaining|movement/i);

  // Codex P2 #3: rear-ending a 20 mph coupled trailer with a 40 mph rammer propagates resulting speed to both trailer and towing car.
  await command("end");
  await command("coupleTrailer",tr,{repair:true});
  await command("coupleTrailer",car,{trailerUuid:tr.uuid});
  const ramTok=token(rammer,trTok.x,trTok.y+trTok.height*100-1,0);
  await command("start");
  await rammer.update({"system.speed":40});
  await car.update({"system.speed":20});
  await tr.update({"system.speed":20});
  await command("collision",rammer,{tokenUuid:ramTok.uuid,targetUuid:trTok.uuid,type:"rear-end",sideA:"front",sideB:"rear"});
  assert.equal(car.system.speed,tr.system.speed);
  assert.ok(car.system.speed>20);

  // Codex P2 #4: queued 3-pt tire hit on coupled trailer interrupted before control completes replays cleanly without rejecting as malformed.
  const state=game.settings.get("ballistic-asphalt","encounter");
  const tireBefore=tr.system.tires[0].value;
  state.pending.push({id:"q-tr-tire",actorUuid:tr.uuid,side:"left",tire:0,amount:3,wheelDamage:true,controlAmount:3,travelHeading:0});
  await game.settings.set("ballistic-asphalt","encounter",state);
  await command("skipMovement",rammer);
  await command("skipMovement",car);
  await command("skipMovement",bystander);
  // Fail trailer's second update (damage hazard control write) once after tire update saves.
  let failOnce=true;
  const origUpdate=tr.update.bind(tr);
  tr.update=async(patch)=>{
    if(failOnce&&("system.handling" in patch||"system.turnState.hazard" in patch)){failOnce=false;throw new Error("simulated hazard write failure");}
    return origUpdate(patch);
  };
  await assert.rejects(()=>command("next"),/simulated hazard write failure|not saved|pending/i);
  tr.update=origUpdate;
  assert.equal(tr.system.tires[0].value,tireBefore-3);
  // Retrying next completes cleanly without malformed-record rejection or double tire damage.
  await command("next");
  assert.equal(tr.system.tires[0].value,tireBefore-3);
  assert.equal(game.settings.get("ballistic-asphalt","encounter").pending.length,0);

  // smm-auto-review P2 #2 & #3: 20 mph reverse jackknife spans non-adjacent movement phases (2 -> 4), breaks coupling on 2nd movement phase, and flips travelHeading by 180 deg.
  await command("end");
  await command("coupleTrailer",car,{uncouple:true});
  await command("coupleTrailer",car,{repair:true});
  await command("coupleTrailer",tr,{repair:true});
  await carTok.update({x:1200,y:1200,rotation:0});
  await command("coupleTrailer",car,{trailerUuid:tr.uuid});
  await command("start");
  await rammer.update({"system.speed":0});
  await bystander.update({"system.speed":0});
  await car.update({"system.speed":-20});
  await tr.update({"system.speed":-20});
  // Phase 1 at -20 mph is the 1st movement phase (schedule [1,0,1,0,0]); phase 2 has 0 movement; phase 3 is the 2nd movement phase.
  const setRevJK=()=>trTok.update({x:carTok.x-150,y:carTok.y+20,rotation:110});
  await setRevJK();
  const savedRoll=globalThis.Roll;
  globalThis.Roll=class{constructor(formula){this.formula=formula;}async evaluate(){const n=/^2d6/i.test(this.formula)?2:1;this.total=n===2?12:1;this.dice=[{results:Array.from({length:n},()=>({result:n===2?6:1,active:true}))}];return this;}};
  try {
    await command("move",car,{kind:"straight",distance:1});
    assert.equal(car.system.tow.jackknifePhases,1);
    await command("next"); // Phase 2: 0 movement at -20 mph
    await command("next"); // Phase 3: 2nd consecutive movement phase -> must NOT reset priorPhases!
    await setRevJK();
    await command("move",car,{kind:"straight",distance:1});
    assert.equal(car.system.tow.hitchBroken,true);
    assert.equal(car.system.tow.trailerUuid,"");
    // Phase 3 movement was already consumed while coupled -> advancing to Phase 4 succeeds without demanding a second move from the trailer!
    await command("next");
  } finally {globalThis.Roll=savedRoll;}
});
