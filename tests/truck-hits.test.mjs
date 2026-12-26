// SPDX-License-Identifier: GPL-3.0-only
// A ten-wheel truck taking hits in play (issue #28; Compendium 1990 pp. 18, 29 and 59-62): the cab and the bed are
// struck and crossed apart. The designer does not offer a truck yet, so the cab is put in the body table for this
// process only.
import test,{after} from "node:test";
import assert from "node:assert/strict";
import {BODIES} from "../module/rules/construction.mjs";
import {truckCabRow,TRUCK_BRAKING_CRASH_TABLE} from "../module/rules/oversized.mjs";
import {TRUCK_FACINGS,CAB_FACINGS,BED_FACINGS,TRUCK_CAB_SHARE,counterLayout,contactPlace,backSectionStart,sectionOpposite,isEndFacing,mountLayout,facingLabel,placeLabel,contactPlaces,counterFace} from "../module/rules/armor-locations.mjs";
import {longCollisionPlace,counterCollisionGeometry,selectCollision} from "../module/rules/collision-contact.mjs";
import {longSideHalf} from "../module/rules/fixed-obstacle-collision.mjs";
import {facePoints} from "../module/rules/collision-preview.mjs";
import {firingPoint} from "../module/rules/line-of-fire.mjs";
import {CAB_TURRET_BLOCKED} from "../module/rules/turrets.mjs";
import {resetGameplay,driver,vehicle,token,command,scene,saved,RegionDocument,mergePath} from "./support/gameplay-fixture.mjs";
import {collisionPreview,phaseKey} from "../module/services/gameplay.mjs";

BODIES.cabOverEngine=truckCabRow("cabOverEngine");
after(()=>{delete BODIES.cabOverEngine;});

// A truck heading north with its counter's top-left corner at (1000, 1000): 50 px wide and 150 px long. The cab
// is the 50 px at the top and the bed the 100 px below it.
function rig(bed="box",points=10) {
  const person=driver("Trucker"),record=vehicle("Hauler",person);
  Object.assign(record.system.design,{body:"cabOverEngine",bed,plant:"truckRegular",tire:"standard",wheels:10});
  const armored=bed==="box"?TRUCK_FACINGS:bed==="open"?[...CAB_FACINGS,"underbodyBack"]:CAB_FACINGS;
  record.system.armor=Object.fromEntries(TRUCK_FACINGS.map(place=>[place,armored.includes(place)?{value:points,max:points,metal:0,metalMax:0}:{value:0,max:0,metal:0,metalMax:0}]));
  game.actors.push(person,record);
  const counter=token(record,1000,1000,0);counter.height=1.5;
  return {record,counter,person};
}
const gun=mount=>({name:`${mount} gun`,type:"weapon",system:{kind:"projectile",mount,location:"equipment",weight:150,cost:1000,spaces:1,quantity:1,durability:{value:3,max:3},ammunition:{value:20,max:20},toHit:7,damage:"1d6"}});
const crate=(name,spaces=2)=>({name,type:"component",system:{kind:"carriedGear",location:"cargo",spaces,weight:100,cost:10,quantity:1,durability:{value:4,max:4}}});
const part=(record,name)=>record.items.contents.find(item=>item.name===name);
const armor=record=>Object.fromEntries(Object.entries(record.system.armor).map(([place,value])=>[place,value.value]));
const layout=bed=>counterLayout("cabOverEngine",1.5,0.5,bed);

test("a truck's places are crossed section by section",()=>{
  for(const [from,to] of [["front","cabBack"],["cabBack","front"],["rear","bedFront"],["bedFront","rear"],["left","right"],["leftBack","rightBack"],["top","underbody"],["topBack","underbodyBack"]])assert.equal(sectionOpposite(from,"cabOverEngine"),to,from);
  // Any other body is crossed end to end.
  assert.equal(sectionOpposite("front","bus40"),"rear");assert.equal(sectionOpposite("rear","van"),"front");
  for(const place of ["front","rear","cabBack","bedFront"])assert.equal(isEndFacing(place),true);
  for(const place of ["left","rightBack","top","underbodyBack"])assert.equal(isEndFacing(place),false);
  assert.deepEqual(mountLayout("cabOverEngine"),{long:true,truck:true});assert.deepEqual(mountLayout("bus40"),{long:true,truck:false});assert.deepEqual(mountLayout("van"),{long:false,truck:false});
  assert.equal(facingLabel("leftBack","truck"),"bed left");assert.equal(facingLabel("leftBack",layout("box")),"bed left");assert.equal(facingLabel("leftBack",true),"back left");
  assert.equal(placeLabel("cabBack","cabOverEngine"),"cab back");
});

test("a contact on a truck's side strikes the cab or the bed by where the cab ends",()=>{
  // The join is a quarter inch ahead of the counter's middle.
  assert.equal(backSectionStart(layout("box")),0.25);assert.equal(backSectionStart({length:8/3,width:0.5}),0);
  assert.equal(contactPlace("left",0.5,layout("box")),"left");assert.equal(contactPlace("left",0.25,layout("box")),"left");
  assert.equal(contactPlace("left",0.1,layout("box")),"leftBack");assert.equal(contactPlace("right",-0.5,layout("box")),"rightBack");
  assert.equal(contactPlace("front",0.75,layout("box")),"front");assert.equal(contactPlace("rear",-0.75,layout("box")),"rear");
  // A bus still divides at its middle.
  assert.equal(contactPlace("left",0.1,{length:8/3,width:0.5}),"left");assert.equal(contactPlace("left",-0.1,{length:8/3,width:0.5}),"leftBack");
  // A bare cab has no bed: its frame's side is the cab's side, and its back the cab's back.
  assert.equal(contactPlace("left",-0.5,layout("")),"left");assert.equal(contactPlace("rear",-0.75,layout("")),"cabBack");assert.equal(contactPlace("front",0.75,layout("")),"front");
  const counter={pose:{x:0,y:0,rotation:0},length:1.5,width:0.5};
  assert.equal(longCollisionPlace("left",counter,{x:-0.25,y:-0.1},layout("box")),"leftBack");assert.equal(longCollisionPlace("left",counter,{x:-0.25,y:-0.3},layout("box")),"left");
  // Without a layout the same point is on the front half of an even counter.
  assert.equal(longCollisionPlace("left",counter,{x:-0.25,y:-0.1}),"left");
  // The GM may name the cab's back only for a bare cab.
  const named=(sideB,longB)=>selectCollision({type:"rear-end",sideA:"front",sideB,rammerConfirmed:true},null,{longB});
  assert.equal(named("cabBack",layout("")).sideB,"cabBack");assert.throws(()=>named("cabBack",layout("box")));assert.throws(()=>named("cabBack",true));
  assert.equal(named("leftBack",layout("box")).sideB,"leftBack");
});

test("a car driven into a truck's side meets the cab or the bed",()=>{
  const truck={pose:{x:0,y:0,rotation:0},length:1.5,width:0.5},car=y=>({pose:{x:-0.75,y,rotation:90},length:1,width:0.5});
  const meet=y=>counterCollisionGeometry(car(y),truck,{speedA:40,speedB:0,longB:layout("box")}).faceB;
  assert.equal(meet(-0.5),"left");assert.equal(meet(0.25),"leftBack");
});

test("the part of a truck's side nearer a wall is the one that scrapes it, divided at the cab",()=>{
  const counter={pose:{x:0,y:0,rotation:0},length:1.5,width:0.5};
  const wall=(top,bottom)=>[{x:-0.4,y:top},{x:-0.25,y:top},{x:-0.25,y:bottom},{x:-0.4,y:bottom}];
  // Level with the first inch behind the cab: the bed on a truck, the front half of an even counter.
  assert.equal(longSideHalf(counter,"left",wall(-0.2,-0.05),TRUCK_CAB_SHARE),"back");assert.equal(longSideHalf(counter,"left",wall(-0.2,-0.05)),"front");
  assert.equal(longSideHalf(counter,"left",wall(-0.7,-0.4),TRUCK_CAB_SHARE),"front");
  // The drawn face follows the same division.
  const shape={pose:{x:0,y:0,rotation:0},length:1.5,width:0.5},y=points=>points.map(point=>Math.round(point.y*100)/100).sort((a,b)=>a-b);
  assert.deepEqual(y(facePoints(shape,"left",layout("box"))),[-0.75,-0.25]);assert.deepEqual(y(facePoints(shape,"leftBack",layout("box"))),[-0.25,0.75]);
  assert.deepEqual(y(facePoints(shape,"left",true)),[-0.75,0]);
});

test("a weapon fires from the middle of its own section's side",()=>{
  const counter={pose:{x:0,y:0,rotation:0},length:1.5,width:0.5},at=mount=>{const point=firingPoint(counter,mount,mountLayout("cabOverEngine"));return [Math.round(point.x*1000)/1000,Math.round(point.y*1000)/1000];};
  assert.deepEqual(at("front"),[0,-0.75]);assert.deepEqual(at("rear"),[0,0.75]);
  assert.deepEqual(at("left"),[-0.25,-0.5]);assert.deepEqual(at("right"),[0.25,-0.5]);
  assert.deepEqual(at("leftBack"),[-0.25,0.25]);assert.deepEqual(at("rightBack"),[0.25,0.25]);
  assert.deepEqual(at("cabBack"),[0,-0.25]);assert.deepEqual(at("bedFront"),[0,-0.25]);assert.deepEqual(at("turret"),[0,0]);
});

test("a bare cab is met on its own places only, and its back is drawn and judged as the counter's rear",()=>{
  const bare=counterLayout("cabOverEngine",22.5,7.5,""),full=counterLayout("cabOverEngine",22.5,7.5,"box");
  assert.deepEqual(contactPlaces(bare),["front","left","right","top","underbody","cabBack"]);
  assert.deepEqual(contactPlaces(full),["front","rear","left","right","top","underbody","leftBack","rightBack"]);
  assert.deepEqual(contactPlaces(false),["front","rear","left","right","top","underbody"]);
  assert.equal(counterFace("cabBack"),"rear");assert.equal(counterFace("bedFront"),"front");assert.equal(counterFace("leftBack"),"left");
  const shape={pose:{x:0,y:0,rotation:0},length:22.5,width:7.5};
  assert.deepEqual(facePoints(shape,"cabBack",bare),facePoints(shape,"rear",bare));
  assert.equal(facePoints(shape,"cabBack",bare).length,2);
});

test("a bare cab cannot be named as struck on a bed it does not have, in a collision or by damage",async()=>{
  const named=sideB=>selectCollision({type:"rear-end",sideA:"front",sideB,rammerConfirmed:true},null,{longB:layout("")});
  assert.equal(named("cabBack").sideB,"cabBack");
  for(const place of ["rear","leftBack","rightBack"])assert.throws(()=>named(place),/Second collision facing/);
  resetGameplay();
  const {record}=rig("");
  await assert.rejects(command("damage",record,{side:"rear",amount:5}),/A bare cab has no bed to hit/);
  await assert.rejects(command("damage",record,{side:"leftBack",amount:5}),/A bare cab has no bed to hit/);
  assert.match(await command("damage",record,{side:"cabBack",amount:3}),/./);
  assert.equal(armor(record).cabBack,7);
});

test("a truck record is built with ten tires, a truck plant's figures and handling class 1",async()=>{
  resetGameplay();
  const {record}=rig();
  // Cab 3,000 + plant 3,000 + tires 600 + 60 cab points at 14 lb + bed 1,150 + 60 bed points at 14 lb + driver 150.
  // Cab 10,500 + plant 15,000 + tires 1,500 + bed 2,300 + 120 points of armor at $30.
  assert.match(await command("build",record),/9580 lb, \$32900, acceleration 2\.5, top speed 160 mph/);
  assert.equal(record.system.tires.length,10);assert.equal(record.system.handlingClass,1);
  for(const corner of ["rear-left","rear-right"])assert.equal(record.system.tires.filter(tire=>tire.corner===corner).length,4);
});

test("a hit through the bed reaches the bed's weapon and the cargo, never the cab",async()=>{
  resetGameplay();
  const {record,person}=rig();
  await command("build",record);await command("start");
  await record.createEmbeddedDocuments("Item",[gun("left"),gun("leftBack"),crate("Crate")]);
  const health=person.system.health.value,plant=record.items.contents.find(item=>item.system.kind==="plant").system.durability.value;
  // Ten points of armor stop ten of twelve; two reach the gun on the bed's left.
  assert.match(await command("damage",record,{side:"leftBack",amount:12}),/2 penetrated/);
  assert.equal(part(record,"leftBack gun").system.durability.value,1);assert.equal(part(record,"left gun").system.durability.value,3);
  // The bed's left armor is gone now. Eight more: one finishes the gun, four break the crate, and three go on to
  // the bed's right armor.
  await command("damage",record,{side:"leftBack",amount:8});
  assert.equal(part(record,"leftBack gun").system.durability.value,0);assert.equal(part(record,"Crate").system.durability.value,0);
  assert.equal(armor(record).rightBack,7);assert.equal(armor(record).right,10);
  assert.equal(person.system.health.value,health);assert.equal(record.items.contents.find(item=>item.system.kind==="plant").system.durability.value,plant);
});

test("a hit through the cab reaches the cab's weapon, the plant and the crew, never the cargo",async()=>{
  resetGameplay();
  const {record}=rig();
  await command("build",record);await command("start");
  await record.createEmbeddedDocuments("Item",[gun("front"),crate("Crate")]);
  const plant=()=>record.items.contents.find(item=>item.system.kind==="plant").system.durability.value,before=plant();
  // Front armor 10, the gun 3, then the plant.
  await command("damage",record,{side:"front",amount:18});
  assert.equal(armor(record).front,0);assert.equal(part(record,"front gun").system.durability.value,0);assert.equal(plant(),before-5);
  assert.equal(part(record,"Crate").system.durability.value,4);
  for(const place of BED_FACINGS)assert.equal(armor(record)[place],10,place);
});

test("what crosses the cab from the front leaves by the cab's back, and what crosses the bed from behind by the bed's front",async()=>{
  resetGameplay();
  const {record}=rig("box",2);
  await command("build",record);await command("start");
  // An empty bed: 2 points of back armor, nothing inside, and the rest meets the bed's front armor.
  await command("damage",record,{side:"rear",amount:3});
  assert.equal(armor(record).rear,0);assert.equal(armor(record).bedFront,1);assert.equal(armor(record).front,2);assert.equal(armor(record).cabBack,2);
  // From above the bed: the bed's top, then its underbody.
  await command("damage",record,{side:"topBack",amount:3});
  assert.equal(armor(record).topBack,0);assert.equal(armor(record).underbodyBack,1);assert.equal(armor(record).top,2);assert.equal(armor(record).underbody,2);
});

test("a car that rams a truck's side damages the cab or the bed it meets, by their own names",async()=>{
  resetGameplay();canvas.scene=scene;
  const big=rig("box",30);
  const person=driver("Rammer driver"),ram=vehicle("Rammer",person);game.actors.push(person,ram);
  // Heading east into the truck's left edge, level with the cab at first.
  const counter=token(ram,925,1000,90);
  await command("build",big.record);await command("build",ram);await command("start");
  ram.system.speed=40;
  const payload={tokenUuid:counter.uuid,targetUuid:big.counter.uuid,type:"auto",sideA:"auto",sideB:"auto"};
  assert.match(collisionPreview(ram,payload).text,/Rammer's front against Hauler's cab left/);
  // Level with the bed it is the bed's left.
  counter.y=1075;
  assert.match(collisionPreview(ram,payload).text,/Rammer's front against Hauler's bed left/);
  const before=armor(big.record);
  assert.match(await command("collision",ram,payload),/^t-bone: 40 mph impact on facings front\/bed left/);
  const after=armor(big.record);
  assert.ok(after.leftBack<before.leftBack);
  for(const place of TRUCK_FACINGS.filter(place=>place!=="leftBack"))assert.equal(after[place],before[place],place);
});

test("a truck that scrapes a wall beside its bed damages the bed's armor",async()=>{
  resetGameplay();canvas.scene=scene;
  const big=rig("box",30);
  // A wall against the left edge, level with the first inch behind the cab.
  const wall=new RegionDocument();
  wall.name="Wall";wall.documentName="Region";wall.uuid=`Scene.scene.Region.${wall.id}`;
  Object.assign(wall.source,{name:"Wall",shapes:[{type:"rectangle",x:980,y:1060,width:20,height:30,anchorX:0,anchorY:0,rotation:0,gridBased:false,hole:false}],flags:{"ballistic-asphalt":{terrain:{kind:"fixedObstacle",dp:40}}}});
  wall.update=async update=>{for(const [path,value]of Object.entries(update))mergePath(wall.source,path,value);return wall;};
  wall.unsetFlag=async(scope,key)=>{delete wall.source.flags?.[scope]?.[key];return wall;};
  scene.regions.push(wall);
  await command("build",big.record);await command("start");
  big.record.system.speed=40;big.record.system.handling=6;
  const before=armor(big.record);
  assert.match(await command("obstacleCollision",big.record,{tokenUuid:big.counter.uuid,phase:phaseKey(saved),regionId:wall.id,type:"sideswipe",side:"left"}),/impact on the bed left/);
  assert.ok(armor(big.record).leftBack<before.leftBack);assert.equal(armor(big.record).left,before.left);
});

test("in play the turret on a truck's cab cannot fire back past its bed, and the bed's turret can",async()=>{
  resetGameplay();
  const big=rig(),other=driver("Car driver"),car=vehicle("Car",other);game.actors.push(other,car);
  const mount=(name,place,type)=>({name,type,system:{kind:type==="weapon"?"projectile":"turret",mount:place,location:"equipment",weight:0,cost:0,spaces:type==="weapon"?1:0,quantity:1,durability:{value:3,max:3},...(type==="weapon"?{ammunition:{value:20,max:20},toHit:7,damage:"1d6"}:{capacity:2})}});
  await big.record.createEmbeddedDocuments("Item",[mount("Cab turret","turret","component"),mount("Bed turret","turretBack","component"),mount("Cab gun","turret","weapon"),mount("Bed gun","turretBack","weapon")]);
  await command("build",big.record);await command("build",car);
  // The car is straight behind the truck.
  const target=token(car,1000,1900,0);canvas.scene=target.parent;
  await command("start");
  const shot=name=>command("attack",big.record,{itemId:part(big.record,name).id,targetUuid:target.uuid,person:big.person.id,modifier:0});
  await assert.rejects(shot("Cab gun"),new RegExp(CAB_TURRET_BLOCKED.slice(0,30)));
  assert.equal(part(big.record,"Cab gun").system.ammunition.value,20);
  // The bed's turret fires all round.
  await shot("Bed gun");assert.equal(part(big.record,"Bed gun").system.ammunition.value,19);
});

test("a truck that loses control braking goes to the second crash table, where a car goes to the first",async()=>{
  assert.equal(TRUCK_BRAKING_CRASH_TABLE,2);
  // Both brake from 50 to 35 mph at handling -4 and lose control on the fixture's die; the crash dice total 5.
  const brake=async truck=>{
    resetGameplay();canvas.scene=scene;
    const record=truck?rig().record:(()=>{const person=driver("Driver"),car=vehicle("Car",person);game.actors.push(person,car);token(car,1000,1000,0);return car;})();
    await command("build",record);await command("start");
    record.system.speed=50;record.system.handling=-4;
    const report=await command("speed",record,{speed:35});
    return {report,crash:record.system.turnState.crash};
  };
  const truck=await brake(true),car=await brake(false);
  assert.equal(truck.crash.total,5);assert.equal(car.crash.total,5);
  // The first table's 5 is a skid; the second table's is a fishtail.
  assert.equal(car.crash.kind,"skid");assert.equal(truck.crash.kind,"fishtail");
  assert.match(truck.report,/control target 4, lost; next movement: fishtail/);
});

test("in play a shot from ahead may name the bed's front, at -2, and never the hidden back of the cab",async()=>{
  resetGameplay();
  const big=rig(),other=driver("Car driver"),car=vehicle("Car",other);game.actors.push(other,car);
  // The car is ahead of the truck, facing it.
  token(car,1000,200,180);canvas.scene=scene;
  await car.createEmbeddedDocuments("Item",[gun("front")]);
  await command("build",big.record);await command("build",car);await command("start");
  const shot=side=>command("attack",car,{itemId:part(car,"front gun").id,targetUuid:big.counter.uuid,person:other.id,modifier:0,side});
  await assert.rejects(shot("cabBack"),/hidden from this attacker/);
  await assert.rejects(shot("leftBack"),/hidden from this attacker/);
  assert.equal(part(car,"front gun").system.ammunition.value,20);
  // The bed's front shows over the cab: in its arc from here, and a small target.
  assert.match(await shot("bedFront"),/"location":0,"size":-2/);
});

test("in play a shot from ahead with no place named strikes the cab's front, with nothing for size",async()=>{
  resetGameplay();
  const big=rig(),other=driver("Car driver"),car=vehicle("Car",other);game.actors.push(other,car);
  token(car,1000,200,180);canvas.scene=scene;
  await car.createEmbeddedDocuments("Item",[gun("front")]);
  await command("build",big.record);await command("build",car);await command("start");
  const before=armor(big.record);
  assert.match(await command("attack",car,{itemId:part(car,"front gun").id,targetUuid:big.counter.uuid,person:other.id,modifier:0}),/hit; modifiers \{[^}]*"location":0,"size":0/);
  await command("next");
  assert.ok(armor(big.record).front<before.front);assert.equal(armor(big.record).bedFront,before.bedFront);
});

test("in play an open bed's armored box protects bed weapons apart from exposed cargo, and takes aimed and GM box hits",async()=>{
  resetGameplay();canvas.scene=scene;
  const big=rig("open",10);
  big.record.system.design.bedBox=true;
  big.record.system.bedBoxArmor=Object.fromEntries(["front","rear","left","right","top","underbody"].map(face=>[face,{value:6,max:6,metal:0,metalMax:0}]));
  await big.record.createEmbeddedDocuments("Item",[gun("rear"),gun("leftBack"),crate("Crate",4)]);
  const other=driver("Car driver"),car=vehicle("Car",other);game.actors.push(other,car);
  token(car,1000,1800,0);
  await car.createEmbeddedDocuments("Item",[gun("front")]);
  await command("build",big.record);await command("build",car);await command("start");
  assert.equal(big.record.system.bedBoxArmor.rear.value,6);

  // An ordinary hit on the open bed's rear (0 body armor) strikes exposed cargo and NEVER bypasses the armored box to hit bed weapons!
  await command("damage",big.record,{side:"rear",amount:10});
  assert.equal(part(big.record,"Crate").system.durability.value,0);
  assert.equal(part(big.record,"rear gun").system.durability.value,3);
  assert.equal(big.record.system.bedBoxArmor.rear.value,6);

  // Targeting bedBox on a vehicle without one is refused (both GM damage and aimed attack, before spending a shot).
  const plain=rig("box",10);plain.counter.x=1200;
  await assert.rejects(command("damage",plain.record,{side:"rear",bedBox:true,amount:5}),/no armored box on an open bed/);
  await assert.rejects(command("attack",car,{itemId:part(car,"front gun").id,targetUuid:plain.counter.uuid,person:other.id,targetType:"bedBox",side:"rear",modifier:0}),/no armored box on an open bed/);

  // Aiming at the armored box from behind hits with location 0 and size 0, reducing bedBoxArmor.rear.
  const shotReport=await command("attack",car,{itemId:part(car,"front gun").id,targetUuid:big.counter.uuid,person:other.id,targetType:"bedBox",side:"rear",modifier:0});
  assert.match(shotReport,/"location":0,"size":0/);
  await command("next");
  // Fixture's 1d6 damage = 3 -> rear box armor goes 6 -> 3.
  assert.equal(big.record.system.bedBoxArmor.rear.value,3);
  assert.equal(part(big.record,"rear gun").system.durability.value,3);

  // GM damage directly on the armored box rear: 3 stops in box rear armor, 3 breaks rear gun, 3 breaks leftBack gun, 2 hits box front armor (6 -> 4).
  const dmgReport=await command("damage",big.record,{side:"rear",bedBox:true,amount:11});
  assert.match(dmgReport,/damage to armored box rear; armor absorbed 3; 8 penetrated/);
  assert.equal(big.record.system.bedBoxArmor.rear.value,0);
  assert.equal(part(big.record,"rear gun").system.durability.value,0);
  assert.equal(part(big.record,"leftBack gun").system.durability.value,0);
  assert.equal(big.record.system.bedBoxArmor.front.value,4);
  // Cab armor untouched.
  assert.equal(big.record.system.armor.cabBack.value,10);
});

test("after build, typed-in armored box points are refused on rebuild",async()=>{
  resetGameplay();canvas.scene=scene;
  const big=rig("open",10);
  big.record.system.design.bedBox=true;
  big.record.system.bedBoxArmor=Object.fromEntries(["front","rear","left","right","top","underbody"].map(face=>[face,{value:5,max:5,metal:0,metalMax:0}]));
  await command("build",big.record);
  big.record.system.bedBoxArmor.rear.max=8;big.record.system.bedBoxArmor.rear.value=8;
  await assert.rejects(command("build",big.record),/After the first build, armor points are added only through a paid armor purchase/);
});
