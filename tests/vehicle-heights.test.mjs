// SPDX-License-Identifier: GPL-3.0-only
// Vehicle heights by body (#37): Catalog From Hell (1992) p. 154 and Sacha's rulings of 2026-12-25.
import assert from "node:assert/strict";
import {test} from "node:test";
import {bodyHeightFeet,bodyHasHeight,firingHeightFeet,aimHeightFeet,canShootOver,SHOOT_OVER_MODIFIER,PERSON_HEIGHT_FT,vaultQuartersFlown,turnedHeightFeet,tumbleOf} from "../module/rules/vehicle-heights.mjs";
import {arcPosition,flightAtSpeed,readAirborne} from "../module/rules/airborne.mjs";
import {jumpHeightFeet,jumpTravel,vaultTravel,vehicleMet} from "../module/rules/fall-contact.mjs";
import {BODIES} from "../module/rules/construction.mjs";
import {BUS_BODIES,TRUCK_CABS} from "../module/rules/oversized.mjs";
import {saved,scene,driver,vehicle,token,gun,command,resetGameplay} from "./support/gameplay-fixture.mjs";
import {vehicleHeightFeet} from "../module/rules/cloud-lines.mjs";
import {PRESETS} from "../module/data/equipment.mjs";

test("the page's heights by body, in feet",()=>{
  for(const body of ["subcompact","compact","cycleLight","cycleMedium","cycleHeavy","trikeLight","trikeMedium","trikeHeavy","trikeXL"])assert.equal(bodyHeightFeet(body),3.75,body);
  for(const body of ["midsize","sedan","luxury","wagon"])assert.equal(bodyHeightFeet(body),5.625,body);
  for(const body of ["pickup","camper","van"])assert.equal(bodyHeightFeet(body),7.5,body);
  for(const body of ["cabOverEngine","cabLongHood"])assert.equal(bodyHeightFeet(body),11.25,body);
});

test("Sacha's heights for bodies the page does not list",()=>{
  for(const body of ["formulaOne","canAm","sprint"])assert.equal(bodyHeightFeet(body),3.75,body);
  assert.equal(bodyHeightFeet("minibus"),7.5);
  assert.equal(bodyHeightFeet("bus30"),11.25);assert.equal(bodyHeightFeet("bus40"),11.25);
  assert.equal(PERSON_HEIGHT_FT,5);
});

test("every body that can be designed has a height of its own",()=>{
  for(const body of [...Object.keys(BODIES),...Object.keys(BUS_BODIES),...Object.keys(TRUCK_CABS)])assert.equal(bodyHasHeight(body),true,body);
});

test("a body with no height recorded counts as the lowest class",()=>{
  for(const body of [undefined,null,"","hoverTank",7,"constructor","toString"]){assert.equal(bodyHeightFeet(body),3.75);assert.equal(bodyHasHeight(body),false);}
});

test("a weapon fires from half the vehicle's height, a turret weapon from the roof",()=>{
  assert.equal(firingHeightFeet({body:"compact",mount:"front"}),1.875);
  assert.equal(firingHeightFeet({body:"compact",mount:"turret"}),3.75);
  assert.equal(firingHeightFeet({body:"midsize",mount:"left"}),2.8125);
  assert.equal(firingHeightFeet({body:"van",mount:""}),3.75);
  assert.equal(firingHeightFeet({body:"van",mount:"turret"}),7.5);
  assert.equal(firingHeightFeet({body:"bus40",mount:"turret"}),11.25);
  assert.equal(firingHeightFeet({pedestrian:true,body:"van",mount:"turret"}),5);
  assert.equal(firingHeightFeet(),1.875);
});

test("a shot is aimed at half the target's height, or its roof for the turret",()=>{
  assert.equal(aimHeightFeet({body:"van",part:"body"}),3.75);
  assert.equal(aimHeightFeet({body:"van",part:"turret"}),7.5);
  assert.equal(aimHeightFeet({body:"sedan",part:"tire"}),2.8125);
  assert.equal(aimHeightFeet({pedestrian:true}),5);
  assert.equal(aimHeightFeet({ground:true,pedestrian:true,body:"van"}),0);
});

test("firing over a vehicle: a turret weapon only, when firer and target are both taller than it",()=>{
  const van=bodyHeightFeet("van"),compact=bodyHeightFeet("compact"),sedan=bodyHeightFeet("sedan");
  assert.equal(SHOOT_OVER_MODIFIER,-2);
  assert.equal(canShootOver({turret:true,firer:van,between:compact,target:van}),true);
  assert.equal(canShootOver({turret:true,firer:van,between:compact,target:sedan}),true);
  assert.equal(canShootOver({turret:false,firer:van,between:compact,target:van}),false);
  // The target is no taller than the vehicle in between.
  assert.equal(canShootOver({turret:true,firer:van,between:sedan,target:compact}),false);
  assert.equal(canShootOver({turret:true,firer:van,between:sedan,target:sedan}),false);
  // The firer is no taller.
  assert.equal(canShootOver({turret:true,firer:compact,between:compact,target:van}),false);
  // Heights count from one zero: a compact on a deck 10 ft up is taller than a van on the road.
  assert.equal(canShootOver({turret:true,firer:10+compact,between:van,target:10+compact}),true);
  assert.throws(()=>canShootOver({turret:true,firer:van,between:Number.NaN,target:van}),/in between/);
});

// In play: a turret weapon fires over a shorter vehicle (Catalog From Hell p. 154; Sacha's ruling of 2026-12-25).
const shotModifiers=report=>JSON.parse(report.match(/modifiers (\{[^}]*\})/)[1]);
// A shooter faces up at a target 6 inches away, with another vehicle halfway; one inch is 100 pixels.
async function line({shooter="van",between="compact",target="van",mount="turret",foot=false}={}) {
  resetGameplay();
  const p=driver("Gunner"),q=driver("Target pilot"),r=driver("Middle pilot"),a=vehicle("Shooter",p),b=vehicle("Target",q),c=vehicle("Middle",r);game.actors.push(p,q,r,a,b,c);
  a.system.design.body=shooter;b.system.design.body=target;c.system.design.body=between;
  const weapon=await gun(a);weapon.system.mount=mount;
  if(mount==="turret")await a.createEmbeddedDocuments("Item",[{name:"Turret",type:"component",system:{kind:"turret",durability:{value:1,max:1}}}]);
  const source=token(a,400,1200,0),aimed=token(b,400,600,0),middle=token(c,400,900,0);canvas.scene=scene;
  let bystander;if(foot){const walker=driver("Bystander");walker.system.onFoot=true;walker.system.pedestrian={pace:"stationary"};game.actors.push(walker);bystander=token(walker,400,1100,0);}
  await command("start");
  // In front of the turret's middle, close enough to hide the whole target.
  if(bystander){bystander.x=412.5;bystander.y=1170;}
  return {weapon,middle,fire:()=>command("attack",a,{itemId:weapon.id,tokenUuid:source.uuid,targetUuid:aimed.uuid,person:p.id,side:"rear"})};
}

test("a vehicle's height is read from its body",()=>{
  assert.equal(vehicleHeightFeet({system:{design:{body:"van"}}}),7.5);
  assert.equal(vehicleHeightFeet({system:{design:{body:"sedan"}}}),5.625);
  assert.equal(vehicleHeightFeet(null),3.75);assert.equal(vehicleHeightFeet({system:{}}),3.75);
});

test("a van's turret fires over a compact at another van, at -2",async()=>{
  const f=await line();
  const report=await f.fire();
  assert.match(report,/→ Target/);assert.equal(shotModifiers(report).shootOver,-2);
});

test("with nothing in between shorter to fire over, no modifier is added",async()=>{
  const f=await line();f.middle.x=900;
  const report=await f.fire();
  assert.match(report,/→ Target/);assert.equal(shotModifiers(report).shootOver,undefined);
});

for(const [name,options] of [
  ["a weapon that is not in a turret",{mount:"front"}],
  ["a firer no taller than the vehicle in between",{shooter:"compact"}],
  ["a target no taller than the vehicle in between",{between:"sedan",target:"sedan"}],
  ["a vehicle in between as tall as the firer",{between:"pickup"}]
])test(`the vehicle in between still blocks ${name}`,async()=>{
  const f=await line(options),rounds=f.weapon.system.ammunition.value;
  await assert.rejects(f.fire(),/Middle blocks the firing line/);
  assert.equal(f.weapon.system.ammunition.value,rounds);assert.equal(saved.pending.length,0);
});

test("a person on foot in the line still blocks a turret that could fire over the vehicle",async()=>{
  const f=await line({foot:true});
  await assert.rejects(f.fire(),/Bystander blocks the firing line/);
});

test("an area sweep from a van's turret fires over a compact at people beyond it; from a body mount it is blocked",async()=>{
  resetGameplay();
  const p=driver("Sweeper"),r=driver("Middle pilot"),a=vehicle("Shooter",p),c=vehicle("Middle",r);game.actors.push(p,r,a,c);
  a.system.design.body="van";c.system.design.body="compact";
  await a.createEmbeddedDocuments("Item",[structuredClone(PRESETS.gun),{name:"Turret",type:"component",system:{kind:"turret",durability:{value:1,max:1}}}]);
  const weapon=a.items.find(item=>item.type==="weapon");weapon.system.mount="turret";
  const source=token(a,400,1200,0);token(c,400,900,0);canvas.scene=scene;
  const targets=["Near","Far"].map((name,index)=>{const walker=driver(name);walker.system.onFoot=true;walker.system.pedestrian={pace:"stationary"};walker.system.bodyArmor={value:20,max:20};game.actors.push(walker);return token(walker,430,630-30*index,0);});
  await command("start");
  const sweep=()=>command("areaSweep",a,{itemId:weapon.id,tokenUuid:source.uuid,targetUuids:targets.map(entry=>entry.uuid),modifier:4});
  weapon.system.mount="front";
  await assert.rejects(sweep(),/Middle blocks the firing line/);
  weapon.system.mount="turret";
  assert.match(await sweep(),/area sweep/);
});

// Which side is up (Sacha's ruling of 2026-12-25) and the arc of a jump a hit has shortened.
test("a vault is on its wheels for its first half inch, then turns a quarter every half inch",()=>{
  assert.deepEqual([0,0.25,0.5,0.75,1,1.5,2,2.5].map(vaultQuartersFlown),[0,0,1,1,2,3,4,5]);
  assert.throws(()=>vaultQuartersFlown(-1),/Vault distance/);
});

test("a turned vehicle is as high as its body, its counter's width on its side, or its length on end",()=>{
  const van={body:"van",lengthFeet:15,widthFeet:7.5};
  assert.deepEqual([0,1,2,3,4].map(quarters=>turnedHeightFeet({...van,quarters})),[7.5,7.5,7.5,7.5,7.5]);
  const sedan={body:"sedan",lengthFeet:15,widthFeet:7.5};
  assert.deepEqual([0,1,2,3].map(quarters=>turnedHeightFeet({...sedan,quarters})),[5.625,7.5,5.625,7.5]);
  assert.deepEqual([0,1,2,3].map(quarters=>turnedHeightFeet({...sedan,quarters,endOverEnd:true})),[5.625,15,5.625,15]);
  assert.equal(turnedHeightFeet({body:"cycleMedium",lengthFeet:7.5,widthFeet:7.5,quarters:1}),7.5);
  assert.equal(turnedHeightFeet({body:"sedan"}),5.625);
  assert.throws(()=>turnedHeightFeet({...sedan,quarters:1.5}),/Quarter turns/);
});

test("the saved turn state says how a vehicle is turned",()=>{
  const vault=(inches,remaining,more={})=>({crash:{kind:"vault",started:true,inches,remaining,...more}});
  assert.deepEqual(tumbleOf(vault(4,4)),{quarters:0,endOverEnd:false});
  assert.deepEqual(tumbleOf(vault(4,3.5)),{quarters:1,endOverEnd:false});
  assert.deepEqual(tumbleOf(vault(4,2,{flip:true})),{quarters:4,endOverEnd:true});
  // Not yet launched, or saved before its inches were kept: as on its wheels.
  assert.deepEqual(tumbleOf({crash:{kind:"vault",remaining:4}}),{quarters:0,endOverEnd:false});
  assert.deepEqual(tumbleOf({crash:{kind:"vault",started:true,remaining:2}}),{quarters:0,endOverEnd:false});
  assert.deepEqual(tumbleOf({crash:{kind:"roll"},rollSide:3}),{quarters:3,endOverEnd:false});
  assert.deepEqual(tumbleOf({crash:{kind:"roll"},rollSide:"x"}),{quarters:0,endOverEnd:false});
  assert.deepEqual(tumbleOf({rolledTo:{side:"left side"}}),{quarters:1,endOverEnd:false});
  assert.deepEqual(tumbleOf({rolledTo:{side:"roof"}}),{quarters:0,endOverEnd:false});
  for(const state of [undefined,null,{},{crash:{kind:"skid"}}])assert.deepEqual(tumbleOf(state),{quarters:0,endOverEnd:false});
});

test("a jump a hit has shortened keeps its arc over the new length, from the point of the hit",()=>{
  const close=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-6,`${actual} is not ${expected}`);
  // 50 mph from a 30 degree ramp: 3 inches, 5.77 ft up after one inch and after two.
  const whole={kind:"jump",angle:30,speed:50,feet:45,inches:3,flownInches:1,takeoff:{turn:1,phase:1}},peak=Math.tan(Math.PI/6)*15*2/3;
  close(jumpHeightFeet(whole,1),peak);close(jumpHeightFeet(whole,1.5),Math.tan(Math.PI/6)*15*0.75);
  // Slowed to 25 mph one inch in: the two inches left become one, and the rest of the arc is fitted to it.
  const slowed=flightAtSpeed(whole,25);
  assert.deepEqual([slowed.reach,slowed.reachSpeed,slowed.reachFrom,slowed.reachArc],[2,25,1,1]);
  assert.equal(readAirborne(slowed),slowed);
  close(jumpHeightFeet(slowed,1),peak);close(jumpHeightFeet(slowed,1.5),peak);close(jumpHeightFeet(slowed,1.75),Math.tan(Math.PI/6)*15*2.5*(1-2.5/3));close(jumpHeightFeet(slowed,2),0);
  assert.equal(arcPosition(slowed,1.25),1.5);
  // A second hit half an inch later stops it: it comes down where it is.
  const stopped=flightAtSpeed({...slowed,flownInches:1.5},0);
  assert.deepEqual([stopped.reach,stopped.reachSpeed,stopped.reachFrom,stopped.reachArc],[1.5,0,1.5,2]);
  close(jumpHeightFeet(stopped,1.5),0);
  // Sped up instead: the arc stretches.
  const faster=flightAtSpeed(whole,100);assert.equal(faster.reach,5);close(jumpHeightFeet(faster,3),peak);close(jumpHeightFeet(faster,5),0);
  // A record saved after a hit but before the arc was kept has no known height, and still reads.
  const old={...whole,reach:2,reachSpeed:25};
  assert.equal(jumpHeightFeet(old,1.5),null);assert.equal(readAirborne(old),old);
  assert.equal(flightAtSpeed(old,10).reachFrom,undefined);
  // The arc's two fields come together, and only with a reach.
  for(const bad of [{...slowed,reachArc:undefined},{...whole,reachFrom:1,reachArc:1},{...slowed,reachFrom:5},{...slowed,reachArc:9}])assert.throws(()=>readAirborne(bad),/flight record is unsupported/);
});

test("a vault's move reads the vehicle's height at each point along it",()=>{
  // An end-over-end vault of 2 inches, moved one inch from its start: flat for the first half inch, on its nose after.
  const path=Array.from({length:21},(_,index)=>({x:0,y:10-index*0.05,rotation:0}));
  const heightAt=flown=>turnedHeightFeet({body:"sedan",lengthFeet:15,widthFeet:7.5,quarters:vaultQuartersFlown(flown),endOverEnd:true});
  const travel=vaultTravel(path,{inches:2,before:0,distance:1,heightAt});
  assert.deepEqual([0,0.4,0.5,0.9,1].map(fraction=>travel.fall.heightAt(fraction)),[5.625,5.625,15,15,5.625]);
  // Something hanging 14 ft above the road, over the second half of the move: only a vehicle on end reaches it.
  const beam={pose:{x:0,y:9.2,rotation:0},length:0.2,width:1,elevation:0,fall:{dropFeet:0,feet:14}};
  const mover={length:1,width:0.5,elevation:0,height:5.625};
  assert.equal(vehicleMet(travel,mover,[beam]),beam);
  assert.equal(vehicleMet(vaultTravel(path,{inches:2,before:0,distance:1}),mover,[beam]),null);
});

test("a shortened or lengthened jump's move follows its new arc to its new end; an old record has none",()=>{
  const whole={kind:"jump",angle:30,speed:50,feet:45,inches:3,flownInches:1,takeoff:{turn:1,phase:1}},path=[{x:0,y:1,rotation:0},{x:0,y:0,rotation:0}];
  const slowed=flightAtSpeed(whole,25),move=jumpTravel(path,slowed,1);
  assert.ok(Math.abs(move.fall.feetAt(0)-jumpHeightFeet(whole,1))<1e-6);assert.equal(move.fall.feetAt(1),0);
  // Lengthened to five inches: three inches on it is still in the air.
  const faster={...flightAtSpeed(whole,100),flownInches:3};
  assert.ok(jumpTravel(path,faster,1).fall.feetAt(0.5)>0);assert.equal(jumpTravel(path,{...faster,flownInches:4},1).fall.feetAt(1),0);
  assert.equal(jumpTravel(path,{...whole,reach:2,reachSpeed:25},1),null);
});
