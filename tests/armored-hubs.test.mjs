// SPDX-License-Identifier: GPL-3.0-only
// Compendium, second edition (1990), p. 85: armored hubs (#27 step 5). Numbers were read from the page image.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {construction} from "../module/rules/construction.mjs";
import {ARMOR} from "../module/rules/armor-types.mjs";
import {HUB_SOURCE,HUB_KIND,HUB_COST,HUB_WEIGHT,HUB_WEIGHT_LIMIT,HUB_INTERCEPTION,hubSide,hubPositions,hubMaxPoints,hubConstruction,hubForTire,hubTireIndex,hubFaces,hubIntercept,hubErrors,hubRows,metalHubMax,workingHubs} from "../module/rules/armored-hubs.mjs";
import {metalFactors} from "../module/rules/metal-finish.mjs";
import {armorTypeChangePlan} from "../module/rules/armor-type-change.mjs";
import {STATUS_KINDS} from "../module/rules/equipment.mjs";
import {publicationSettingKey} from "../module/rules/publications.mjs";
import {execute} from "../module/services/gameplay.mjs";
import {HUB_AFTER_BUILD} from "../module/services/equipment.mjs";
import {resetGameplay,scene,driver,vehicle,token,gun,command,owner,gm} from "./support/gameplay-fixture.mjs";

const BOOK="compendium-2e-1990";
const allow=()=>{const get=game.settings.get;game.settings.get=(scope,key)=>key===publicationSettingKey(BOOK)?true:get(scope,key);};
beforeEach(resetGameplay);

const hub=(corner,points,extra={})=>({id:`hub-${corner}`,type:"component",system:{kind:HUB_KIND,location:"equipment",guardCorner:corner,armorType:"plastic",guardArmor:{value:points,max:points},quantity:1,durability:{value:1,max:1},...extra}});
const car={body:"midsize",armorType:"plastic",wheels:4};

test("a hub is $10 and 4 lb a point, up to 40 lb, in the vehicle's armor type",()=>{
  assert.deepEqual([HUB_COST,HUB_WEIGHT,HUB_WEIGHT_LIMIT,HUB_INTERCEPTION],[10,4,40,4]);
  assert.deepEqual(HUB_SOURCE,{publication:BOOK,page:85});
  assert.deepEqual(hubConstruction(car,hub("front-left",1)),{weight:4,cost:10});
  assert.deepEqual(hubConstruction(car,hub("front-left",10)),{weight:40,cost:100});
  assert.throws(()=>hubConstruction(car,hub("front-left",11)),/exceeds its 40 lb limit/);
  assert.throws(()=>hubConstruction(car,hub("front-left",0)),/Hub armor/);
  // The armor type's own factors apply, as for a wheel shroud.
  const fireproof={...car,armorType:"fireproof"},reflective={...car,armorType:"reflective"};
  assert.deepEqual(hubConstruction(fireproof,hub("front-left",5,{armorType:"fireproof"}),ARMOR.fireproof),{weight:20,cost:100});
  assert.throws(()=>hubConstruction(fireproof,hub("front-left",5),ARMOR.fireproof),/must match the vehicle armor material/);
  assert.deepEqual([hubMaxPoints(1),hubMaxPoints(ARMOR.reflective[1])],[10,9]);
  assert.throws(()=>hubConstruction(reflective,hub("front-left",10,{armorType:"reflective"}),ARMOR.reflective),/exceeds its 40 lb limit/);
  assert.ok(STATUS_KINDS.includes(HUB_KIND),"a vehicle fire does not burn a hub as if it were an interior part");
});

test("a hub goes on an outside wheel that faces a side",()=>{
  assert.deepEqual([hubSide("front-left"),hubSide("rear-right"),hubSide("front"),hubSide(undefined)],["left","right",null,null]);
  assert.deepEqual(hubPositions(car),["front-left","front-right","rear-left","rear-right"]);
  assert.deepEqual(hubPositions({...car,wheels:6}),["front-left","front-right","rear-left","rear-right"]);
  assert.deepEqual(hubPositions({body:"trikeMedium",wheels:3}),["rear-left","rear-right"]);
  assert.deepEqual(hubPositions({body:"trikeMedium",wheels:3,reversed:true}),["front-left","front-right"]);
  // A cycle's two wheels each take a hub on the left and one on the right.
  assert.deepEqual(hubPositions({body:"cycleMedium",wheels:2}),["front-left","front-right","rear-left","rear-right"]);
  assert.throws(()=>hubConstruction({body:"trikeMedium",wheels:3,armorType:"plastic"},hub("front",2)),/outside wheel that faces the vehicle's side/);
  assert.throws(()=>hubConstruction({body:"cycleMedium",wheels:2,armorType:"plastic"},hub("front",2)),/outside wheel that faces the vehicle's side/);
  assert.deepEqual(hubConstruction({body:"cycleMedium",wheels:2,armorType:"plastic"},hub("front-left",2)),{weight:8,cost:20});
  // p. 85: a cycle buys two, one for each side of the wheel.
  const cycle={body:"cycleMedium"};
  assert.deepEqual(hubErrors([hub("front-left",2),hub("front-right",2)],cycle),[]);
  assert.deepEqual(hubErrors([hub("front-left",2),hub("rear-right",2)],cycle).length,1);
  assert.match(hubErrors([hub("front-left",2)],cycle)[0],/needs an armored hub on each side/);
  assert.deepEqual(hubErrors([hub("front-left",2)],car),[],"a car's hubs need no partner");
  // The wheel a cycle's hub covers, and the hub that faces a shot.
  const wheels=[{corner:"front"},{corner:"rear"}],pair=[hub("front-left",2),hub("front-right",3)];
  assert.deepEqual([hubTireIndex(wheels,"front-left"),hubTireIndex(wheels,"rear-right"),hubTireIndex(wheels,"front"),hubTireIndex([{corner:"front-left"}],"front-left")],[0,1,0,0]);
  // A hub left on a trike never covers its single wheel.
  const trike=[{corner:"front"},{corner:"rear-left"},{corner:"rear-right"}],reversed=[{corner:"front-left"},{corner:"front-right"},{corner:"rear"}];
  assert.deepEqual([hubTireIndex(trike,"front-left"),hubForTire([hub("front-left",2)],trike,0,"left"),hubForTire([hub("front-left",2)],trike,0),hubTireIndex(reversed,"rear-left"),hubForTire([hub("rear-left",2)],reversed,2,"left")],[-1,null,null,-1,null]);
  assert.equal(hubErrors([hub("front-left",2),hub("front-left",3)],cycle).length,2,"two on one side: a duplicate and a missing partner");
  assert.deepEqual([hubForTire(pair,wheels,0,"left")?.id,hubForTire(pair,wheels,0,"right")?.id,hubForTire(pair,wheels,0,"front"),hubForTire(pair,wheels,1,"left"),hubForTire(pair,wheels,0)?.id],["hub-front-left","hub-front-right",null,null,"hub-front-left"]);
  assert.deepEqual(hubErrors([hub("front-left",2),hub("front-right",2)]),[]);
  assert.deepEqual(hubErrors([hub("front-left",2),hub("front-left",3)]),["Install only one armored hub at each wheel position."]);
  assert.deepEqual(hubErrors([hub("front-left",2,{quantity:2})]),["Record each armored hub as a separate item."]);
  assert.deepEqual(hubErrors([hub("front-left",2,{onSidecar:true})]),["Armored hubs on a sidecar are not supported yet."]);
  assert.deepEqual(hubErrors([hub("front-left",2,{location:"cargo"}),hub("front-left",2)]),[],"a hub packed as cargo is not fitted");
});

test("the hub covers the outside tire, against a shot from its own side, on a roll of 1 to 4",()=>{
  const tires=[{corner:"front-left"},{corner:"front-right"},{corner:"rear-left"},{corner:"rear-right"},{corner:"rear-left"},{corner:"rear-right"}];
  const items=[hub("rear-left",3),hub("front-right",0)];
  assert.equal(hubForTire(items,tires,2)?.id,"hub-rear-left");
  assert.equal(hubForTire(items,tires,4),null,"the second tire listed at a paired position is the inside one");
  assert.equal(hubForTire(items,tires,0),null);
  assert.equal(hubForTire(items,tires,1),null,"a hub with no armor left stops nothing");
  assert.deepEqual(workingHubs(items).map(item=>item.id),["hub-rear-left"]);
  assert.deepEqual(["left","right","front","rear","top","underbody",undefined].map(side=>hubFaces("rear-left",side)),[true,false,false,false,false,false,false]);
  assert.equal(hubFaces("front","front"),false);
  assert.deepEqual([1,2,3,4,5,6].map(hubIntercept),[true,true,true,true,false,false]);
  assert.throws(()=>hubIntercept(7),/Hub interception die/);
});

test("construction adds each hub's price and weight, no space, and no handling change",()=>{
  const bare=construction({body:"midsize"}),two=construction({body:"midsize",items:[hub("front-left",5),hub("front-right",10)]});
  assert.deepEqual([two.cost-bare.cost,two.weight-bare.weight,two.usedSpaces-bare.usedSpaces,two.handlingClass-bare.handlingClass],[150,60,0,0]);
  assert.deepEqual(two.errors,bare.errors);
  assert.ok(construction({body:"midsize",items:[hub("front-left",11)]}).errors.includes("Hub armor exceeds its 40 lb limit."));
  assert.ok(construction({body:"midsize",items:[hub("front-left",2),hub("front-left",2)]}).errors.includes("Install only one armored hub at each wheel position."));
  assert.ok(construction({body:"midsize",armorType:"fireproof",items:[hub("front-left",2)]}).errors.includes("Hub armor must match the vehicle armor material."));
  const packed=construction({body:"midsize",items:[hub("front-left",5,{location:"cargo"})]});
  assert.deepEqual([packed.cost-bare.cost,packed.weight-bare.weight],[0,0]);
});

test("the vehicle's armor type cannot be changed while a hub of the old type is fitted",()=>{
  const armor=Object.fromEntries(["front","rear","left","right","top","underbody"].map(side=>[side,{value:10,max:10,metal:0,metalMax:0}]));
  assert.throws(()=>armorTypeChangePlan({design:{...car},armorType:"fireproof",armor,items:[hub("front-left",3)]}),/Armored hubs share the vehicle's armor type; the GM removes them/);
  assert.doesNotThrow(()=>armorTypeChangePlan({design:{...car},armorType:"fireproof",armor,items:[]}));
});

test("the sheet lists every wheel that can carry a hub, and a fitted hub the design no longer has a place for",()=>{
  assert.deepEqual(hubRows(car,[hub("front-left",4,{guardArmor:{value:1,max:4}})]),[{corner:"front-left",decoy:false,fitted:4,left:1,max:10},{corner:"front-right",decoy:false,fitted:0,left:0,max:10},{corner:"rear-left",decoy:false,fitted:0,left:0,max:10},{corner:"rear-right",decoy:false,fitted:0,left:0,max:10}]);
  assert.deepEqual(hubRows(car,[],1.1).map(row=>row.max),[9,9,9,9]);
  // A body changed to a cycle, or a trike reversed: the hub stays listed so it can be taken off, and takes no new points.
  assert.deepEqual(hubRows({body:"cycleMedium",wheels:2},[hub("rear-left",3)]).map(row=>[row.corner,row.fitted,row.max]),[["front-left",0,10],["front-right",0,10],["rear-left",3,10],["rear-right",0,10]]);
  assert.deepEqual(hubRows({body:"trikeMedium",wheels:3},[hub("front-left",3)]).map(row=>[row.corner,row.fitted,row.max]),[["rear-left",0,10],["rear-right",0,10],["front-left",3,0]]);
  assert.deepEqual(hubRows({body:"trikeMedium",wheels:3,reversed:true},[hub("rear-left",3)]).map(row=>[row.corner,row.fitted,row.max]),[["front-left",0,10],["front-right",0,10],["rear-left",3,0]]);
  assert.deepEqual(hubRows(car,[hub("front-left",3,{location:"cargo"}),hub("front-left",3,{onSidecar:true})]).map(row=>row.fitted),[0,0,0,0]);
});

// Every d6 shows `one`; 2d6 always hits.
const dice=one=>{globalThis.Roll=class{constructor(formula){this.formula=formula;}async evaluate(){this.total=this.formula==="2d6"?12:/^\d+$/.test(this.formula)?Number(this.formula):this.formula==="1d6"?one:1;this.dice=/d/.test(this.formula)?[{results:[{result:this.total,active:true}]}]:[];return this;}};};
const turn=async()=>{const reports=[];for(let i=0;i<5;i++)reports.push(String(await command("next")));return reports.join("\n");};
const hubsOf=actor=>actor.items.filter(item=>item.system.kind===HUB_KIND);

test("in play a hub is fitted, changed and removed between encounters; only the GM can bypass a service order after the first build",async()=>{
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);token(a,0,400,0);canvas.scene=scene;
  const as=(user,corner,points)=>execute({action:"configureWheelHub",actorUuid:a.uuid,payload:{corner,points}},user);
  await assert.rejects(as(owner,"front-left",4),/Compendium|publication|allow/i);
  allow();
  assert.match(await as(owner,"front-left",4),/armored hub on front-left, 4 points\./);
  assert.equal(hubsOf(a).length,1);
  const fitted=hubsOf(a)[0];
  assert.deepEqual([fitted.system.guardCorner,fitted.system.armorType,fitted.system.guardArmor,fitted.system.location],["front-left","plastic",{value:4,max:4},"equipment"]);
  assert.deepEqual(fitted.flags["ballistic-asphalt"].source,{publication:BOOK,page:85});
  await assert.rejects(as(owner,"front",4),/outside wheel that faces the vehicle's side/);
  await assert.rejects(as(owner,"front-right",11),/exceeds its 40 lb limit/);
  await assert.rejects(as(owner,"front-right",0),/no armored hub/);
  await assert.rejects(as(owner,"front-right",1.5),/Hub armor points/);
  // A worn hub refitted keeps no more than it had left.
  fitted.system.guardArmor.value=1;
  assert.match(await as(owner,"front-left",6),/6 points \(1 left\)/);
  assert.deepEqual(fitted.system.guardArmor,{value:1,max:6});
  assert.equal(hubsOf(a).length,1);
  assert.match(await as(owner,"front-left",0),/armored hub removed from front-left/);
  assert.equal(hubsOf(a).length,0);
  await as(owner,"front-left",3);
  await command("build",a);
  for(const points of [5,0])await assert.rejects(as(owner,"front-left",points),error=>error.message===HUB_AFTER_BUILD);
  assert.match(await as(gm,"front-left",5),/armored hub on front-left/);
  await command("start");
  await assert.rejects(as(gm,"front-left",2),/between encounters/);
});

// The gunner's car shoots tire 1 (front-left) of a car 4 inches away, from the side `side` of that car.
async function range(points,side="left") {
  const p=driver("Gunner"),q=driver("Target pilot"),a=vehicle("Shooter",p),b=vehicle("Target",q);game.actors.push(p,q,a,b);
  const weapon=await gun(a);weapon.system.damage="3";
  if(points){allow();await command("configureWheelHub",b,{corner:"front-left",points});}
  const source=token(a,400,1200,0),target=token(b,400,800,{left:270,right:90,front:180}[side]);canvas.scene=scene;await command("start");
  return {b,hub:()=>hubsOf(b)[0],fire:async()=>{await command("attack",a,{itemId:weapon.id,tokenUuid:source.uuid,targetUuid:target.uuid,person:p.id,side,modifier:5,targetType:"tire",tire:0});return turn();}};
}

test("in play a side shot at the tire meets the hub first on 1 to 4",async()=>{
  const f=await range(4);dice(4);
  const report=await f.fire();
  assert.match(report,/hub intercepted \(4\), absorbed 3/);
  assert.deepEqual([f.hub().system.guardArmor.value,f.b.system.tires[0].value],[1,9]);
  const second=await f.fire();
  assert.match(second,/hub intercepted \(4\), absorbed 1/);
  assert.deepEqual([f.hub().system.guardArmor.value,f.hub().system.durability.value,f.b.system.tires[0].value],[0,0,7],"the rest goes on to the tire");
  const third=await f.fire();
  assert.doesNotMatch(third,/hub/);
  assert.equal(f.b.system.tires[0].value,4);
});

test("in play a 5 or 6 goes past the hub to the tire",async()=>{
  const f=await range(4);dice(5);
  assert.match(await f.fire(),/hub bypassed \(5\)/);
  assert.deepEqual([f.hub().system.guardArmor.value,f.b.system.tires[0].value],[4,6]);
});

test("in play a shot at the tire from the front, or at a wheel with no hub, is not rolled for",async()=>{
  let f=await range(4,"front");dice(1);
  assert.doesNotMatch(await f.fire(),/hub/);
  assert.deepEqual([f.hub().system.guardArmor.value,f.b.system.tires[0].value],[4,6]);
  resetGameplay();
  f=await range(0);dice(1);
  assert.doesNotMatch(await f.fire(),/hub/);
  assert.equal(f.b.system.tires[0].value,6);
});

test("in play damage that gets through a wheel shroud meets the hub next, each with its own roll",async()=>{
  const p=driver("Gunner"),q=driver("Target pilot"),a=vehicle("Shooter",p),b=vehicle("Target",q);game.actors.push(p,q,a,b);
  const weapon=await gun(a);weapon.system.damage="3";allow();
  await command("preset",b,{preset:"wheelguard"});
  const shroud=b.items.find(item=>item.system.kind==="wheelguard");
  await command("configureWheelguard",b,{itemId:shroud.id,corner:"front-left",plastic:2,metal:0});
  await command("configureWheelHub",b,{corner:"front-left",points:4});
  const source=token(a,400,1200,0),target=token(b,400,800,270);canvas.scene=scene;await command("start");dice(4);
  await command("attack",a,{itemId:weapon.id,tokenUuid:source.uuid,targetUuid:target.uuid,person:p.id,side:"left",modifier:5,targetType:"tire",tire:0});
  const report=await turn();
  assert.match(report,/wheel guard intercepted \(4\), absorbed 2; hub intercepted \(4\), absorbed 1/);
  assert.deepEqual([shroud.system.guardArmor.value,hubsOf(b)[0].system.guardArmor.value,b.system.tires[0].value],[0,3,9]);
});

test("in play a hub left on a vehicle changed to a trike can still be removed",async()=>{
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);allow();
  await command("configureWheelHub",a,{corner:"front-left",points:3});
  a.system.design.body="trikeMedium";a.system.design.wheels=3;
  await assert.rejects(command("configureWheelHub",a,{corner:"front-left",points:2}),/outside wheel that faces the vehicle's side/);
  assert.match(await command("configureWheelHub",a,{corner:"front-left",points:0}),/armored hub removed/);
  assert.equal(hubsOf(a).length,0);
});

// A cycle with a 3-point hub on each side of both wheels; the shooter is at its left side or dead ahead.
async function cycleRange(side) {
  allow();
  const p=driver("Gunner"),r=driver("Rider"),a=vehicle("Shooter",p),c=vehicle("Cycle",r);game.actors.push(p,r,a,c);
  c.system.design={body:"cycleHeavy",chassis:"standard",suspension:"heavy",plant:"cycle3",tire:"standard",armorType:"plastic",wheels:2,budget:0};
  c.system.tires=[{label:"Tire 1",corner:"front",value:4,max:4},{label:"Tire 2",corner:"rear",value:4,max:4}];
  for(const corner of ["front-left","front-right","rear-left","rear-right"])await command("configureWheelHub",c,{corner,points:3});
  const weapon=await gun(a);weapon.system.damage="5";
  const source=token(a,400,1200,0),target=token(c,400,800,{left:270,front:180}[side]);canvas.scene=scene;await command("start");
  // 2d6: the shot hits, then the location roll gives a wheel (11). Every single die shows 3; a pick takes the first.
  let pairs=0;const Original=globalThis.Roll;
  globalThis.Roll=class{constructor(formula){this.formula=formula;}async evaluate(){const two=this.formula==="2d6";this.total=two?(pairs++?11:12):/^\d+$/.test(this.formula)?Number(this.formula):this.formula==="1d6"?3:1;this.dice=/d/.test(this.formula)?[{results:[{result:this.total,active:true}]}]:[];return this;}};
  try{await command("attack",a,{itemId:weapon.id,tokenUuid:source.uuid,targetUuid:target.uuid,person:p.id,side,modifier:5});const report=String(await command("next"));return {c,report,hubs:Object.fromEntries(hubsOf(c).map(item=>[item.system.guardCorner,item.system.guardArmor.value]))};}
  finally{globalThis.Roll=Original;}
}

test("in play a cycle's hub on the side shot at meets the hit first; the other side's is untouched",async()=>{
  const f=await cycleRange("left");
  assert.match(f.report,/hub intercepted \(3\), absorbed 3/);
  const struck=f.c.system.tires.findIndex(tire=>tire.value<4),end=["front","rear"][struck];
  assert.equal(f.c.system.tires[struck].value,2,"5 damage, 3 stopped by the hub");
  assert.deepEqual([f.hubs[`${end}-left`],f.hubs[`${end}-right`]],[0,3]);
});

test("in play a cycle's hubs do nothing for a wheel hit from the front",async()=>{
  const f=await cycleRange("front");
  assert.doesNotMatch(f.report,/hub/);
  assert.equal(f.c.system.tires[0].value,0);
  assert.deepEqual(Object.values(f.hubs),[3,3,3,3]);
});

test("a cycle is built with hubs in pairs, and priced for each",()=>{
  const base={body:"cycleHeavy",plant:"cycle3",suspension:"heavy",tire:"standard"},one=hub("front-left",3),two=hub("front-right",3);
  const plain=construction(base),paired=construction({...base,items:[one,two]}),single=construction({...base,items:[one]});
  assert.deepEqual([paired.cost-plain.cost,paired.weight-plain.weight],[60,24]);
  assert.ok(!paired.errors.some(error=>/hub/.test(error)),paired.errors.join("; "));
  assert.ok(single.errors.some(error=>/needs an armored hub on each side/.test(error)));
});

// Metal hubs (p. 85: hubs match the car's armor as wheelguards do; p. 87: metal at metal armor's cost and weight).
const steel=(corner,points,extra={})=>hub(corner,0,{guardArmor:{value:0,max:0},guardMetal:{value:points,max:points},...extra});
test("a metal hub takes metal armor's price and weight, so two points at most, and needs metal armor on the vehicle",()=>{
  assert.deepEqual(hubConstruction(car,steel("front-left",2)),{weight:40,cost:20*metalFactors("plain")[0]});
  assert.deepEqual(hubConstruction({...car,metalFinish:"reflective"},steel("front-left",1)),{weight:20,cost:10*metalFactors("reflective")[0]});
  assert.throws(()=>hubConstruction(car,steel("front-left",3)),/exceeds its 40 lb limit/);
  assert.throws(()=>hubConstruction(car,steel("front-left",1,{guardArmor:{value:1,max:1}})),/plastic or metal, not both/);
  assert.deepEqual(hubConstruction({...car,armorType:"fireproof"},steel("front-left",1)).weight,20,"the plastic type does not matter to it");
  assert.equal(metalHubMax(car),2);
  assert.deepEqual(hubRows(car,[steel("front-left",2,{guardMetal:{value:1,max:2}})])[0],{corner:"front-left",decoy:false,fitted:2,left:1,max:10,metal:true});
  assert.deepEqual(workingHubs([steel("front-left",2),steel("front-right",2,{guardMetal:{value:0,max:2}})]).map(item=>item.id),["hub-front-left"]);
  const design={body:"midsize",armor:{front:5,rear:5,left:5,right:5,top:5,underbody:5}};
  assert.match(construction({...design,items:[steel("front-left",1)]}).errors.join(),/Metal hubs require metal armor/);
  const clad={...design,metal:{front:1,rear:0,left:0,right:0,top:0,underbody:0}},bare=construction(clad),fitted=construction({...clad,items:[steel("front-left",2)]});
  assert.deepEqual([fitted.weight-bare.weight,fitted.cost-bare.cost],[40,20*metalFactors("plain")[0]]);
  assert.doesNotMatch(fitted.errors.join(),/hub/i);
});

test("in play a metal hub stops damage and loses a point only for each 6 on the damage dice",async()=>{
  const f=await range(4);allow();
  await command("end");
  assert.match(String(await command("configureWheelHub",f.b,{corner:"front-left",points:2,metal:true})),/metal hub on front-left, 2 points\./);
  const fitted=f.hub();
  assert.deepEqual([fitted.system.guardArmor,fitted.system.guardMetal],[{value:0,max:0},{value:2,max:2}]);
  await command("start");dice(4);
  assert.match(await f.fire(),/hub intercepted \(4\), absorbed 2/);
  assert.deepEqual([fitted.system.guardMetal.value,fitted.system.durability.value,f.b.system.tires[0].value],[2,1,8],"no 6 was rolled");
  assert.equal(fitted.system.guardArmor.value,0);
  // A worn metal hub changed to plastic is a new, whole one; the metal is gone.
  await command("end");
  fitted.system.guardMetal.value=1;
  await command("configureWheelHub",f.b,{corner:"front-left",points:3});
  assert.deepEqual([fitted.system.guardArmor,fitted.system.guardMetal],[{value:3,max:3},{value:0,max:0}]);
});

test("in play a metal hub loses a point to a 6 and stops nothing once gone",async()=>{
  const f=await range(4);allow();
  await command("end");
  await command("configureWheelHub",f.b,{corner:"front-left",points:1,metal:true});
  await command("start");
  const gunItem=game.actors.find(actor=>actor.name==="Shooter").items.contents[0];gunItem.system.damage="2d6";
  // 2d6 hits on 12 and does 12: two sixes.
  globalThis.Roll=class{constructor(formula){this.formula=formula;}async evaluate(){this.dice=/d/.test(this.formula)?[{results:(this.formula==="2d6"?[6,6]:[1]).map(result=>({result,active:true}))}]:[];this.total=this.dice.length?this.dice[0].results.reduce((sum,die)=>sum+die.result,0):Number(this.formula);return this;}};
  assert.match(await f.fire(),/hub intercepted \(1\), absorbed 1/);
  assert.deepEqual([f.hub().system.guardMetal.value,f.hub().system.durability.value],[0,0]);
});

test("a metal hub shares the metal finish, not the plastic type, when the vehicle's armor is changed",()=>{
  const armor=Object.fromEntries(["front","rear","left","right","top","underbody"].map(face=>[face,{value:5,max:5,metal:1,metalMax:1}])),design={body:"midsize",wheels:4,armorType:"plastic",metalFinish:"plain"};
  const plan=(layer,armorType,items)=>armorTypeChangePlan({design,layer,armorType,armor,items});
  assert.throws(()=>plan("metal","reflective",[steel("front-left",1)]),/hubs.*with metal armor share/);
  assert.ok(plan("metal","reflective",[hub("front-left",1)]));
  assert.throws(()=>plan("plastic","fireproof",[hub("front-left",1)]),/Armored hubs share/);
  assert.ok(plan("plastic","fireproof",[steel("front-left",1)]));
});
