// SPDX-License-Identifier: GPL-3.0-only
// Corner-to-corner diagonal firing arcs for standard vehicle counters (issue #839):
// Deluxe (1985) p. 14, Classic (1990) p. 25, Compendium 2e (1990) pp. 28 & 64, Classic (2014) p. 25.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {arcHalfWidth,arcFacing,counterCorners,inArc} from "../module/rules/geometry.mjs";
import {vehicleArc,counterSize} from "../module/rules/vehicles.mjs";
import {firingPoint} from "../module/rules/line-of-fire.mjs";
import {hitFromFront} from "../module/rules/riot-shield.mjs";
import {cornerStream} from "../module/rules/corner-mounts.mjs";
import {firingArcPlan,FIRING_ARC_REACH} from "../module/sheets/firing-arc-overlay.mjs";
import {resetGameplay,driver,vehicle,token,command,scene,gun,phases} from "./support/gameplay-fixture.mjs";
import {PUBLICATIONS,publicationSettingKey} from "../module/rules/publications.mjs";
import {encounter} from "../module/services/gameplay.mjs";

const pointAt=(pose,bearing,distance=5)=>{
  const radians=(pose.rotation+bearing)*Math.PI/180;
  return {x:pose.x+Math.sin(radians)*distance,y:pose.y-Math.cos(radians)*distance};
};

test("arcHalfWidth computes exact corner-to-corner diagonal half-widths for rectangular counters",()=>{
  const carFront=Math.atan2(0.5,1)*180/Math.PI;
  const carSide=Math.atan2(1,0.5)*180/Math.PI;
  assert.ok(Math.abs(arcHalfWidth("front",1,0.5)-carFront)<1e-12);
  assert.ok(Math.abs(arcHalfWidth("rear",1,0.5)-carFront)<1e-12);
  assert.ok(Math.abs(arcHalfWidth("left",1,0.5)-carSide)<1e-12);
  assert.ok(Math.abs(arcHalfWidth("right",1,0.5)-carSide)<1e-12);
  assert.ok(Math.abs(arcHalfWidth("front",1,0.5)+arcHalfWidth("right",1,0.5)-90)<1e-12);
  // Square 0.5"x0.5" cycle counter: 45 degrees on every side.
  for(const mount of ["front","rear","left","right"])assert.ok(Math.abs(arcHalfWidth(mount,0.5,0.5)-45)<1e-12);
  // 1.5"x0.5" tractor / dragster counter (Compendium 2e p. 64).
  assert.ok(Math.abs(arcHalfWidth("front",1.5,0.5)-Math.atan2(0.5,1.5)*180/Math.PI)<1e-12);
  assert.ok(Math.abs(arcHalfWidth("left",1.5,0.5)-Math.atan2(1.5,0.5)*180/Math.PI)<1e-12);
  // Wider-than-long mini trailer (0.25"x0.5").
  assert.ok(Math.abs(arcHalfWidth("front",0.25,0.5)-carSide)<1e-12);
  assert.ok(Math.abs(arcHalfWidth("right",0.25,0.5)-carFront)<1e-12);
  assert.throws(()=>arcHalfWidth("front",0,0.5));
  assert.throws(()=>arcHalfWidth("front",1,-0.5));
  assert.throws(()=>arcHalfWidth("front",NaN,0.5));
});

test("inArc supports rectangular counter dimensions while preserving 45-degree default and numeric overrides",()=>{
  const origin={x:0,y:0,rotation:0},car={length:1,width:0.5};
  // Default 3-argument call preserves ±45° for square/non-car checks.
  assert.equal(inArc(origin,pointAt(origin,35),"front"),true);
  assert.equal(inArc(origin,pointAt(origin,45),"front"),true);
  assert.equal(inArc(origin,pointAt(origin,46),"front"),false);
  // Explicit numeric halfWidth override (e.g. 90° sponson/pintle) is preserved.
  assert.equal(inArc(origin,pointAt(origin,89),"front",90),true);
  assert.equal(inArc(origin,pointAt(origin,90),"front",90),true);
  assert.equal(inArc(origin,pointAt(origin,91),"front",90),false);
  // 1"x0.5" car diagonals: front/rear ±26.565°, left/right ±63.435°.
  assert.equal(inArc(origin,pointAt(origin,26),"front",car),true);
  assert.equal(inArc(origin,pointAt(origin,27),"front",car),false);
  assert.equal(inArc(origin,pointAt(origin,35),"front",car),false);
  assert.equal(inArc(origin,pointAt(origin,35),"right",car),true);
  assert.equal(inArc(origin,pointAt(origin,26),"right",car),false);
  assert.equal(inArc(origin,pointAt(origin,153),"right",car),true);
  assert.equal(inArc(origin,pointAt(origin,154),"right",car),false);
  assert.equal(inArc(origin,pointAt(origin,154),"rear",car),true);
  assert.equal(inArc(origin,pointAt(origin,206),"rear",car),true);
  assert.equal(inArc(origin,pointAt(origin,207),"rear",car),false);
  assert.equal(inArc(origin,pointAt(origin,207),"left",car),true);
  assert.equal(inArc(origin,pointAt(origin,333),"left",car),true);
  assert.equal(inArc(origin,pointAt(origin,334),"left",car),false);
  assert.equal(inArc(origin,pointAt(origin,334),"front",car),true);
  // Exact opposite-corner rays belong to both adjacent arcs across arbitrary rotations.
  for(const rotation of [0,37,90,215]) {
    const pose={x:4,y:7,rotation};
    const [frontRight,frontLeft,rearLeft,rearRight]=counterCorners(pose,1,0.5);
    const ray=corner=>({x:pose.x+(corner.x-pose.x)*10,y:pose.y+(corner.y-pose.y)*10});
    assert.equal(inArc(pose,ray(frontRight),"front",car),true);
    assert.equal(inArc(pose,ray(frontRight),"right",car),true);
    assert.equal(inArc(pose,ray(frontLeft),"front",car),true);
    assert.equal(inArc(pose,ray(frontLeft),"left",car),true);
    assert.equal(inArc(pose,ray(rearLeft),"rear",car),true);
    assert.equal(inArc(pose,ray(rearLeft),"left",car),true);
    assert.equal(inArc(pose,ray(rearRight),"rear",car),true);
    assert.equal(inArc(pose,ray(rearRight),"right",car),true);
  }
  // Turrets stay 360° regardless of dimensions.
  assert.equal(inArc(origin,pointAt(origin,180),"turret",car),true);
  assert.equal(inArc(origin,pointAt(origin,180),"turretBack",car),true);
});

test("arcFacing agrees with rectangular diagonal arcs across all four quadrants",()=>{
  const pose={x:2,y:3,rotation:30},car={length:1,width:0.5},cycle={length:0.5,width:0.5},tractor={length:1.5,width:0.5};
  assert.equal(arcFacing(pose,pointAt(pose,25),car),"front");
  assert.equal(arcFacing(pose,pointAt(pose,35),car),"right");
  assert.equal(arcFacing(pose,pointAt(pose,150),car),"right");
  assert.equal(arcFacing(pose,pointAt(pose,160),car),"rear");
  assert.equal(arcFacing(pose,pointAt(pose,210),car),"left");
  assert.equal(arcFacing(pose,pointAt(pose,330),car),"left");
  assert.equal(arcFacing(pose,pointAt(pose,335),car),"front");
  // Square cycle keeps 45-degree boundary.
  assert.equal(arcFacing(pose,pointAt(pose,35),cycle),"front");
  assert.equal(arcFacing(pose,pointAt(pose,50),cycle),"right");
  // 1.5"x0.5" tractor narrows front/rear to ±18.435°.
  assert.equal(arcFacing(pose,pointAt(pose,18),tractor),"front");
  assert.equal(arcFacing(pose,pointAt(pose,20),tractor),"right");
  // Exact corner diagonals resolve consistently to front/rear across rotations without floating-point drift.
  for(const rotation of [0,17,37,90,143,215,311]) {
    const rotated={x:4.3,y:7.1,rotation};
    const [frontRight,frontLeft,rearLeft,rearRight]=counterCorners(rotated,1,0.5);
    const ray=corner=>({x:rotated.x+(corner.x-rotated.x)*10,y:rotated.y+(corner.y-rotated.y)*10});
    assert.equal(arcFacing(rotated,ray(frontRight),car),"front",`frontRight @ ${rotation}`);
    assert.equal(arcFacing(rotated,ray(frontLeft),car),"front",`frontLeft @ ${rotation}`);
    assert.equal(arcFacing(rotated,ray(rearLeft),car),"rear",`rearLeft @ ${rotation}`);
    assert.equal(arcFacing(rotated,ray(rearRight),car),"rear",`rearRight @ ${rotation}`);
  }
});

test("vehicleArc uses corner-to-corner diagonals for standard counters while preserving overrides and long counters",()=>{
  const pose={x:0,y:0,rotation:0};
  // Standard 1"x0.5" car: 35° off nose is in right arc, not front.
  assert.equal(vehicleArc(pose,pointAt(pose,26),"front","midsize"),true);
  assert.equal(vehicleArc(pose,pointAt(pose,27),"front","midsize"),false);
  assert.equal(vehicleArc(pose,pointAt(pose,35),"front","midsize"),false);
  assert.equal(vehicleArc(pose,pointAt(pose,35),"right","midsize"),true);
  assert.equal(vehicleArc(pose,pointAt(pose,145),"right","midsize"),true);
  assert.equal(vehicleArc(pose,pointAt(pose,145),"rear","midsize"),false);
  assert.equal(vehicleArc(pose,pointAt(pose,160),"rear","midsize"),true);
  // Square 0.5"x0.5" cycle: ±45° front/rear; no side mounts unless on sidecar.
  assert.equal(vehicleArc(pose,pointAt(pose,44),"front","cycleMedium"),true);
  assert.equal(vehicleArc(pose,pointAt(pose,46),"front","cycleMedium"),false);
  assert.equal(vehicleArc(pose,pointAt(pose,90),"right","cycleMedium"),false);
  assert.equal(vehicleArc(pose,pointAt(pose,90),"right","cycleMedium",{onSidecar:true,sidecarSide:"right"}),true);
  // Trike (1"x0.5"): front is ±26.565°, while left/right + front each form a continuous 180° arc.
  assert.equal(vehicleArc(pose,pointAt(pose,35),"front","trikeMedium"),false);
  assert.equal(vehicleArc(pose,pointAt(pose,25),"left","trikeMedium"),true);
  assert.equal(vehicleArc(pose,pointAt(pose,27),"left","trikeMedium"),false);
  assert.equal(vehicleArc(pose,pointAt(pose,207),"left","trikeMedium"),true);
  assert.equal(vehicleArc(pose,pointAt(pose,206),"left","trikeMedium"),false);
  assert.equal(vehicleArc(pose,pointAt(pose,334),"right","trikeMedium"),true);
  assert.equal(vehicleArc(pose,pointAt(pose,333),"right","trikeMedium"),false);
  // Tractor (1.5"x0.5", Compendium 2e p. 64): front/rear ±18.435°, left/right ±71.565°.
  assert.equal(vehicleArc(pose,pointAt(pose,18),"front","tractorCabover"),true);
  assert.equal(vehicleArc(pose,pointAt(pose,19),"front","tractorCabover"),false);
  assert.equal(vehicleArc(pose,pointAt(pose,19),"right","tractorCabover"),true);
  // Explicit 90° half-width overrides (sponsons and pintles) stay 180° total.
  assert.equal(vehicleArc(pose,pointAt(pose,1),"right","midsize",{sponson:true}),true);
  assert.equal(vehicleArc(pose,pointAt(pose,179),"right","midsize",{sponson:true}),true);
  assert.equal(vehicleArc(pose,pointAt(pose,181),"right","midsize",{sponson:true}),false);
  assert.equal(vehicleArc(pose,pointAt(pose,89),"front","midsize",{pintle:true}),true);
  assert.equal(vehicleArc(pose,pointAt(pose,91),"front","midsize",{pintle:true}),false);
  // Blocked turret end on a 1"x0.5" hovercraft blocks only its diagonal rear arc (±26.565°).
  assert.equal(vehicleArc(pose,pointAt(pose,150),"turret","hoverStandard",{blockedEnd:"rear"}),true);
  assert.equal(vehicleArc(pose,pointAt(pose,155),"turret","hoverStandard",{blockedEnd:"rear"}),false);
  assert.equal(vehicleArc(pose,pointAt(pose,205),"turret","hoverStandard",{blockedEnd:"rear"}),false);
  assert.equal(vehicleArc(pose,pointAt(pose,210),"turret","hoverStandard",{blockedEnd:"rear"}),true);
  // Salvo arc restriction on a standard car uses diagonal arcs.
  assert.equal(vehicleArc(pose,pointAt(pose,35),"turret","midsize",{salvoArc:"front"}),false);
  assert.equal(vehicleArc(pose,pointAt(pose,35),"turret","midsize",{salvoArc:"right"}),true);
  // Long bodies continue to use split-side longCounterArcs.
  assert.equal(vehicleArc(pose,{x:2,y:-0.4},"right","bus40"),true);
  assert.equal(vehicleArc(pose,{x:2,y:0.4},"rightBack","bus40"),true);
});

test("firingPoint side midpoints and non-car 45-degree checks stay intact",()=>{
  const car={pose:{x:10,y:10,rotation:0},length:1,width:0.5};
  assert.deepEqual(firingPoint(car,"front"),{x:10,y:9.5});
  assert.deepEqual(firingPoint(car,"rear"),{x:10,y:10.5});
  assert.deepEqual(firingPoint(car,"left"),{x:9.75,y:10});
  assert.deepEqual(firingPoint(car,"right"),{x:10.25,y:10});
  assert.deepEqual(firingPoint(car,"turret"),{x:10,y:10});
  // Pedestrian riot shield remains ±45°.
  const walker={x:0,y:0,rotation:0};
  assert.equal(hitFromFront(walker,pointAt(walker,40)),true);
  assert.equal(hitFromFront(walker,pointAt(walker,46)),false);
  // Corner streamer outward quadrant remains ±45° around the corner's diagonal bisector.
  assert.doesNotThrow(()=>cornerStream(car,"frontRight",{x:11,y:9.5},false));
  assert.throws(()=>cornerStream(car,"frontRight",{x:10,y:9.5},false),/outward/);
});

test("firingArcPlan traces corner-to-corner diagonal boundaries cleanly",()=>{
  const gm={id:"gm",isGM:true};
  const planFor=(body,mount)=>{
    const size=counterSize(body),actor={type:"vehicle",system:{design:{body},speed:0},items:{contents:[]},testUserPermission:()=>true};
    const weapon={type:"weapon",name:"Test gun",parent:actor,system:{kind:"projectile",mount,location:"equipment",maxRange:1000}};
    return firingArcPlan({actor,weapon,user:gm,counter:{sceneId:"s",scale:100,pose:{x:10,y:10,rotation:0},length:size.height,width:size.width}});
  };
  const front=planFor("midsize","front"),right=planFor("midsize","right");
  assert.match(front.text,/53\.1° \(333\.4° to 26\.6° clockwise from the nose\)/);
  assert.match(right.text,/126\.9° \(26\.6° to 153\.4° clockwise from the nose\)/);
  // First and last outer vertices of the front polygon lie right along the counter's front-left and front-right diagonals.
  const [outline]=front.overlay.arcs;
  const startBearing=(Math.atan2(outline[0]-10,10-outline[1])*180/Math.PI+360)%360;
  const endBearing=(Math.atan2(outline[outline.length-4]-10,10-outline[outline.length-3])*180/Math.PI+360)%360;
  const expectedFront=Math.atan2(0.5,1)*180/Math.PI;
  assert.ok(Math.abs(startBearing-(360-expectedFront))<0.01,`start bearing ${startBearing}`);
  assert.ok(Math.abs(endBearing-expectedFront)<0.01,`end bearing ${endBearing}`);
  assert.ok(Math.abs(Math.hypot(outline[0]-10,outline[1]-10)-FIRING_ARC_REACH)<1e-6);
  // Square cycle keeps 90° front arc; 1.5"x0.5" tractor narrows to 36.9°.
  assert.match(planFor("cycleHeavy","front").text,/90° \(315° to 45° clockwise from the nose\)/);
  assert.match(planFor("tractorCabover","front").text,/36\.9° \(341\.6° to 18\.4° clockwise from the nose\)/);
});

test("in play a car's weapons and defender off-facing -2 checks use corner-to-corner diagonal arcs",async()=>{
  resetGameplay();
  const pilot=driver("Pilot"),foePilot=driver("Foe"),a=vehicle("Shooter",pilot),b=vehicle("Target",foePilot);
  game.actors.push(pilot,foePilot,a,b);
  // Shooter faces north at (4.25, 10.5) inches; target at 35° clockwise from shooter's nose (distance ~5 in).
  // Shooter's token top-left: width 0.5 (50 px), height 1 (100 px) -> center at (425, 1050) px = (4.25, 10.5) in.
  const source=token(a,400,1000,0);
  // Place target at 35° clockwise from (4.25, 10.5) at distance 5 in: dx=+2.868, dy=-4.096 -> center (7.12, 6.40) in.
  // Give target rotation=180 (facing south) so shooter is ALSO 35° off target's front nose (in target's right arc).
  const target=token(b,687,590,180);
  canvas.scene=scene;
  const frontGun=await gun(a);
  await gun(a);
  const rightGun=a.items.at(-1);
  await rightGun.update({"system.mount":"right"});
  await command("start");
  // At 35° off the shooter's nose, the front weapon is outside the ±26.565° front diagonal arc.
  await assert.rejects(command("attack",a,{tokenUuid:source.uuid,targetUuid:target.uuid,itemId:frontGun.id,person:pilot.id,modifier:10}),/outside the weapon's firing arc/);
  // The right weapon covers 26.565°..153.435°, so it fires cleanly.
  // Aiming at the target's right armor (whose diagonal arc holds the shooter at 35°) incurs no -2 off-facing penalty.
  const rightReport=String(await command("attack",a,{tokenUuid:source.uuid,targetUuid:target.uuid,itemId:rightGun.id,person:pilot.id,side:"right",modifier:0}));
  assert.match(rightReport,/"other":0\b/);
  // Reset turn to test aiming at the target's visible front armor from 35° (outside target's ±26.565° front arc -> -2).
  rightGun.system.lastFired="";pilot.system.lastFired="";
  const frontArmorReport=String(await command("attack",a,{tokenUuid:source.uuid,targetUuid:target.uuid,itemId:rightGun.id,person:pilot.id,side:"front",modifier:0}));
  assert.match(frontArmorReport,/"other":-2\b/);
  // Omitting `side` defaults to the diagonal arc holding the shooter (right) with no -2 penalty.
  rightGun.system.lastFired="";pilot.system.lastFired="";
  const autoSideReport=String(await command("attack",a,{tokenUuid:source.uuid,targetUuid:target.uuid,itemId:rightGun.id,person:pilot.id,modifier:0}));
  assert.match(autoSideReport,/"other":0\b/);
  // Verify hand weapon fired through the car's right side arc also accepts 35° (inside ±63.435° right diagonal arc).
  await pilot.createEmbeddedDocuments("Item",[{name:"Sidearm",type:"weapon",system:{personal:true,kind:"personalWeapon",location:"equipment",quantity:1,durability:{value:1,max:1},ammunition:{value:10,max:10},toHit:7,damage:"1d6",maxRange:20,lastFired:"",lastTarget:"",sustained:0}}]);
  const sidearm=pilot.items.at(-1);
  pilot.system.lastFired="";
  const handReport=String(await command("personalAttack",pilot,{carrierTokenUuid:source.uuid,targetUuid:target.uuid,itemId:sidearm.id,firingSide:"right",side:"right",modifier:0}));
  assert.match(handReport,/"other":0\b/);
  // Aiming the same hand weapon at the target's front armor from 35° takes the -2 off-facing penalty.
  sidearm.system.lastFired="";pilot.system.lastFired="";
  const handOffFacing=String(await command("personalAttack",pilot,{carrierTokenUuid:source.uuid,targetUuid:target.uuid,itemId:sidearm.id,firingSide:"right",side:"front",modifier:0}));
  assert.match(handOffFacing,/"other":-2\b/);
});

test("personal wire-guided missile at 35° off a moving car's nose keeps 45° movement speed modifier and diagonal damage facing",async()=>{
  resetGameplay();
  const get=game.settings.get;
  game.settings.get=(scope,key)=>Object.keys(PUBLICATIONS).some(id=>key===publicationSettingKey(id))||get(scope,key);
  const op=driver("Op"),foePilot=driver("Foe"),targetCar=vehicle("Moving",foePilot);
  op.system.gunnery=2;
  targetCar.system.speed=60;
  game.actors.push(op,foePilot,targetCar);
  await command("setupPersonal",op,{preset:"tripodWireMissile"});
  const twgm=op.items.find(item=>item.system.personalProfile==="tripodWireMissile");
  // Place target car facing north at (5.25, 8.5); operator at 35° clockwise from target's nose (~3 in away: dx=+1.72, dy=-2.46 -> (6.97, 6.04)).
  token(targetCar,500,800,0);
  const opTok=token(op,685,592,215);
  opTok.width=0.25;opTok.height=0.25;
  canvas.scene=scene;
  await command("changeTripod",op,{itemId:twgm.id,mode:"laidDown"});
  await command("start");
  await command("pedestrianPace",op,{pace:"stationary"});
  await command("skipMovement",targetCar);
  const targetTok=scene.tokens.contents.find(tok=>tok.actor===targetCar);
  await command("fireTripod",op,{itemId:twgm.id,targetUuid:targetTok.uuid});
  assert.equal(encounter().missiles.length,1);
  // Force hit roll (2d6=12) when missile arrives in phase 1 (3" <= 5" missile speed).
  const BaseRoll=Roll;
  globalThis.Roll=class extends BaseRoll {
    async evaluate(){await super.evaluate();if(this.formula==="2d6"){this.total=12;this.dice=[{results:[{result:6,active:true},{result:6,active:true}]}];}return this;}
  };
  const report=String(await phases(1));
  // At 60 mph, 45° movement arc classifies 35° as "front" -> effective speed 30 mph -> speed modifier -1 (not -4 for 60 mph side).
  assert.match(report,/"speed":-1\b/);
  // Diagonal arc classifies 35° as "right" -> midsize side target size 0 (not -1 for front) and damages right armor.
  assert.match(report,/"size":0\b/);
  assert.match(report,/: hit/);
  assert.ok(targetCar.system.armor.right.value<targetCar.system.armor.right.max,"damaged right diagonal armor");
  assert.equal(targetCar.system.armor.front.value,targetCar.system.armor.front.max,"front armor untouched");
});

test("personal wire-guided missile at exact 45° off a moving car's nose keeps side movement speed modifier",async()=>{
  resetGameplay();
  const get=game.settings.get;
  game.settings.get=(scope,key)=>Object.keys(PUBLICATIONS).some(id=>key===publicationSettingKey(id))||get(scope,key);
  const op=driver("Op"),foePilot=driver("Foe"),targetCar=vehicle("Moving",foePilot);
  op.system.gunnery=2;
  targetCar.system.speed=60;
  game.actors.push(op,foePilot,targetCar);
  await command("setupPersonal",op,{preset:"tripodWireMissile"});
  const twgm=op.items.find(item=>item.system.personalProfile==="tripodWireMissile");
  // Target center at (5.25, 8.5); operator center at (7.25, 6.5) -> dx=+2, dy=-2 -> exact 45° clockwise from target's nose.
  token(targetCar,500,800,0);
  const opTok=token(op,712.5,637.5,225);
  opTok.width=0.25;opTok.height=0.25;
  canvas.scene=scene;
  await command("changeTripod",op,{itemId:twgm.id,mode:"laidDown"});
  await command("start");
  await command("pedestrianPace",op,{pace:"stationary"});
  await command("skipMovement",targetCar);
  const targetTok=scene.tokens.contents.find(tok=>tok.actor===targetCar);
  await command("fireTripod",op,{itemId:twgm.id,targetUuid:targetTok.uuid});
  const report=String(await phases(1));
  // Exact 45° keeps the pre-existing side movement-table arc: 60 mph side -> speed modifier -4 (not -1 front).
  assert.match(report,/"speed":-4\b/);
  assert.match(report,/"size":0\b/);
});
