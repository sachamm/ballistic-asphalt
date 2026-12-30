// SPDX-License-Identifier: GPL-3.0-only
// Fixed-object collisions (Classic 2014 p. 22, with the pp. 20-21 procedures
// it points to) through the pure rules and the GM collision command.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {fixedObstacleChoices,fixedObstacleCollision,selectFixedObstacleCollision,counterTouchesPolygon,savedPositionTolerance,obstacleDm,NO_FIXED_OBSTACLE,UNSUPPORTED_OBSTACLES,obstacleDmMismatch,crashBarrierCollision,SIDESWIPE_SIDE_REQUIRED,STATIONARY_VEHICLE} from "../module/rules/fixed-obstacle-collision.mjs";
import {terrainRegionData} from "../module/rules/terrain-scene.mjs";
import {terrainFormData,terrainFormValues,describeTerrain} from "../module/sheets/terrain-region-form.mjs";
import {temporarySpeed,damageModifier,collisionResult} from "../module/rules/collision.mjs";
import {readContacts,recordContact,regionReference,FIXED_OBSTACLE_CONTACT} from "../module/rules/collision-contact.mjs";
import {phaseKey,execute,registerGameplay} from "../module/services/gameplay.mjs";
import {mutateEncounter} from "../module/services/encounter-store.mjs";
import {resetGameplay,driver,vehicle,token,gun,command,scene,saved,owner,documents,RegionDocument,mergePath,hooks,roadDrawing} from "./support/gameplay-fixture.mjs";

beforeEach(resetGameplay);

test("the collision calculation itself refuses a stationary vehicle for both collision types",()=>{
  for(const type of ["head-on","sideswipe"])assert.throws(()=>fixedObstacleCollision({type,speed:0,weight:3000,dp:20,obstacleDm:1,damageRoll:6}),{message:STATIONARY_VEHICLE});
});

test("the object returns the damage it takes, capped at its DP",()=>{
  // 3d6 rolled 12 at 40 mph by a DM 1 car against a 20 DP tree.
  const light=fixedObstacleCollision({type:"head-on",speed:40,weight:5000,dp:20,obstacleDm:1,damageRoll:12});
  assert.deepEqual([light.collisionSpeed,light.dice.count,light.damageGiven,light.vehicleDamage,light.objectDamage,light.remainingDp,light.destroyed,light.stopped],[40,3,12,12,12,8,false,true]);
  assert.equal(light.finalSpeed,0);assert.equal(light.hazard,4,"a stop from 40 mph is a 4-step speed change");
  // 11d6 rolled 41 at 80 mph: the tree breaks and the car takes only its 20 DP.
  const heavy=fixedObstacleCollision({type:"head-on",speed:80,weight:5000,dp:20,obstacleDm:1,damageRoll:41});
  assert.deepEqual([heavy.dice.count,heavy.damageGiven,heavy.vehicleDamage,heavy.objectDamage,heavy.remainingDp,heavy.destroyed,heavy.stopped],[11,41,20,20,0,true,false]);
  assert.equal(heavy.finalSpeed,temporarySpeed(80,1,1));assert.equal(heavy.hazard,Math.ceil((80-heavy.finalSpeed)/10));
  // Damage equal to the DP destroys the object.
  assert.equal(fixedObstacleCollision({type:"head-on",speed:40,weight:5000,dp:12,obstacleDm:1,damageRoll:12}).destroyed,true);
});

test("the vehicle's DM and bumper-spike die set the damage given",()=>{
  const small=fixedObstacleCollision({type:"head-on",speed:40,weight:3000,dp:30,obstacleDm:1,damageRoll:14,spike:4});
  assert.equal(small.dm,2/3);assert.equal(small.damageGiven,Math.floor(18*2/3));
  const truck=fixedObstacleCollision({type:"head-on",speed:40,weight:12000,dp:30,obstacleDm:1,damageRoll:14});
  assert.equal(truck.dm,damageModifier(12000));assert.equal(truck.vehicleDamage,28);
});

test("a sideswipe uses the swipe speed, keeps the vehicle's speed and slides along an unbroken object",()=>{
  const swipe=fixedObstacleCollision({type:"sideswipe",speed:50,weight:5000,dp:30,damageRoll:3});
  assert.deepEqual([swipe.collisionSpeed,swipe.dice.count,swipe.dice.modifier,swipe.finalSpeed,swipe.hazard,swipe.slides,swipe.stopped],[15,1,-1,50,2,true,false]);
  const breaks=fixedObstacleCollision({type:"sideswipe",speed:50,weight:5000,dp:2,damageRoll:3});
  assert.deepEqual([breaks.destroyed,breaks.slides,breaks.finalSpeed,breaks.vehicleDamage],[true,false,50,2]);
  // No DM given is the default, DM 1 (Sacha's ruling, 2026-12-25).
  const broken={type:"head-on",speed:80,weight:5000,dp:5,damageRoll:9};
  assert.deepEqual(fixedObstacleCollision(broken),fixedObstacleCollision({...broken,obstacleDm:1}));
  assert.deepEqual([fixedObstacleCollision(broken).finalSpeed,fixedObstacleCollision({...broken,obstacleDm:3}).finalSpeed],[temporarySpeed(80,1,1),temporarySpeed(80,1,3)]);
  assert.notEqual(temporarySpeed(80,1,1),temporarySpeed(80,1,3));
});

test("selection validates the type, facing and obstacle DM before any dice",()=>{
  assert.deepEqual(selectFixedObstacleCollision({type:"head-on"},{speed:30,dm:"2/3"}),{type:"head-on",side:"front",derived:["side"],obstacleDm:2/3,obstacleDmLabel:"2/3"});
  assert.equal(selectFixedObstacleCollision({type:"head-on"},{speed:-10,dm:"3"}).side,"rear","a reversing vehicle leads with its rear");
  // The obstacle's own DM is used: 1 when its Region saves none. A selection that sends the same DM is accepted; a different one is refused.
  assert.deepEqual([selectFixedObstacleCollision({type:"head-on"},{speed:30}).obstacleDmLabel,selectFixedObstacleCollision({type:"head-on",obstacleDm:"1"},{speed:30}).obstacleDmLabel,selectFixedObstacleCollision({type:"head-on",obstacleDm:"2"},{speed:30,dm:"2"}).obstacleDm],["1","1",2]);
  assert.throws(()=>selectFixedObstacleCollision({type:"head-on",obstacleDm:"3"},{speed:30}),{message:obstacleDmMismatch("3","1")});
  assert.throws(()=>selectFixedObstacleCollision({type:"head-on",obstacleDm:"1"},{speed:30,dm:"2"}),{message:obstacleDmMismatch("1","2")});
  assert.equal(selectFixedObstacleCollision({type:"sideswipe",side:"left",obstacleDm:"3"},{speed:30}).obstacleDm,null,"a sideswipe uses no DM");
  assert.equal(selectFixedObstacleCollision({type:"sideswipe",side:"left"},{speed:30}).obstacleDm,null);
  assert.throws(()=>selectFixedObstacleCollision({type:"sideswipe"},{speed:30}),{message:SIDESWIPE_SIDE_REQUIRED});
  assert.throws(()=>selectFixedObstacleCollision({type:"sideswipe",side:"front"},{speed:30}),/sideswipe side/);
  assert.throws(()=>selectFixedObstacleCollision({type:"head-on",side:"left",obstacleDm:"1"},{speed:30}),/head-on facing/);
  assert.throws(()=>selectFixedObstacleCollision({type:"t-bone",obstacleDm:"1"},{speed:30}),/collision type/);
  assert.throws(()=>selectFixedObstacleCollision({type:"head-on",obstacleDm:"1"},{speed:0}),/stationary vehicle/);
  assert.throws(()=>obstacleDm("21"),/printed value/);assert.throws(()=>obstacleDm("0.5"),/printed value/);
  assert.equal(obstacleDm(1/3),1/3);assert.equal(obstacleDm("20"),20);
});

test("a counter touches an obstacle at an edge or overlap, not across a gap",()=>{
  const counter={pose:{x:1.75,y:5.5,rotation:0},length:1,width:0.5};
  const square=(y)=>[{x:1.6,y:y-0.2},{x:1.9,y:y-0.2},{x:1.9,y},{x:1.6,y}];
  assert.equal(counterTouchesPolygon(counter,square(5)),true,"flush with the front edge");
  assert.equal(counterTouchesPolygon(counter,square(5.1)),true,"overlapping");
  assert.equal(counterTouchesPolygon(counter,square(4.99)),false,"a hundredth of an inch away");
  // A corner meeting a polygon corner also counts.
  assert.equal(counterTouchesPolygon(counter,[{x:2,y:5},{x:2.5,y:5},{x:2.5,y:4.5}]),true);
});

test("fixed-obstacle contact records validate their Region reference",()=>{
  const reference=regionReference("scene","r1");
  const records=recordContact([],{actors:["Actor.a",reference],tokens:["Token.t",reference],scene:"scene",turn:1,phase:1,kind:"fixedObstacle",region:"r1"});
  assert.equal(readContacts(records)[0].region,"r1");
  for(const bad of [{kind:"wall"},{region:""},{region:"r2"},{scene:"other"}])
    assert.throws(()=>readContacts([{...records[0],...bad}]),/contact record/);
});

// Command path. The fixture scene has 100 px per tabletop inch and every die rolls 3.
const rect=(x,y,width,height)=>({type:"rectangle",x,y,width,height,anchorX:0,anchorY:0,rotation:0,gridBased:false,hole:false});
function obstacle(name,terrain,shape) {
  const region=new RegionDocument();
  region.name=name;region.documentName="Region";region.uuid=`Scene.scene.Region.${region.id}`;
  Object.assign(region.source,{name,shapes:[shape],flags:terrain===undefined?{}:{"ballistic-asphalt":{terrain}}});
  region.update=async update=>{for(const [path,value]of Object.entries(update))mergePath(region.source,path,value);return region;};
  region.unsetFlag=async(scope,key)=>{delete region.source.flags?.[scope]?.[key];return region;};
  scene.regions.push(region);return region;
}
// The counter's front edge is at y = 500 px; the tree sits flush against it.
async function setup({speed=40,dp=20,dm,terrain={kind:"fixedObstacle",dp,...(dm?{dm}:{})},shape=rect(160,480,30,20)}={}) {
  const pilot=driver("Pilot"),car=vehicle("Car",pilot);game.actors.push(pilot,car);
  const counter=token(car,150,500,0),tree=obstacle("Tree",terrain,shape);
  canvas.scene=scene;await command("start");car.system.speed=speed;car.system.handling=6;
  const collide=payload=>command("obstacleCollision",car,{tokenUuid:counter.uuid,regionId:tree.id,phase:phaseKey(saved),...payload});
  return {car,counter,tree,collide};
}
const dpOf=region=>region.source.flags["ballistic-asphalt"]?.terrain?.dp;

test("a head-on collision that leaves the obstacle standing stops the vehicle and lowers its DP",async()=>{
  const {car,tree,collide}=await setup(),front=car.system.armor.front.value;
  const report=await collide({type:"head-on",side:"auto",obstacleDm:"1"});
  const given=Math.floor(9*damageModifier(Number(/Mass input (\d+) lb/.exec(report)[1])));
  assert.ok(given>0&&given<20);
  assert.match(report,/^Car, head-on with Tree: 40 mph impact on the front \(leading face\); impact 3d6 \[3, 3, 3\] = 9;/);
  assert.match(report,new RegExp(`Tree has ${20-given} DP left; the vehicle stops\\. Final speed 0 mph, D4 hazard\\.`));
  assert.equal(car.system.speed,0);assert.equal(dpOf(tree),20-given);
  assert.ok(car.system.armor.front.value<front);
  assert.deepEqual(saved.collisionContacts.map(record=>[record.kind,record.region,record.status]),[["fixedObstacle",tree.id,"applied"]]);
});

test("destroying the obstacle removes its tag and leaves the vehicle at its Temporary Speed",async()=>{
  const {car,tree,collide}=await setup({speed:80,dp:5,dm:"2"});
  const report=await collide({type:"head-on"});
  const dm=damageModifier(Number(/Mass input (\d+) lb/.exec(report)[1])),expected=temporarySpeed(80,dm,2);
  assert.match(report,/Tree is destroyed and its fixed-obstacle tag is removed; the vehicle continues at its Temporary Speed against obstacle DM 2\./);
  assert.match(report,/5 taken by each/);
  assert.equal(car.system.speed,expected);assert.equal(tree.source.flags["ballistic-asphalt"].terrain,undefined);
});

test("a sideswipe keeps the vehicle's speed and records the obstacle's remaining DP",async()=>{
  // The wall runs along the counter's right side (x = 200 px).
  const {car,tree,collide}=await setup({speed:40,dp:30,shape:rect(200,500,20,100)});
  const report=await collide({type:"sideswipe",side:"right"});
  assert.match(report,/sideswipe with Tree: 10 mph impact on the right; impact 1d6-2/);
  assert.match(report,/the vehicle finishes the phase sliding along it\. Final speed 40 mph, D1 hazard\./);
  const given=Math.floor(1*damageModifier(Number(/Mass input (\d+) lb/.exec(report)[1])));
  assert.equal(car.system.speed,40);assert.equal(dpOf(tree),30-given);
});

test("refusals come before any dice or writes",async()=>{
  const {car,tree,collide}=await setup();
  let dice=0;const Previous=globalThis.Roll;globalThis.Roll=class extends Previous{constructor(formula){super(formula);dice++;}};
  const snapshot=()=>JSON.stringify([car.system,saved.collisionContacts]),before=snapshot();
  try {
    await assert.rejects(collide({type:"head-on",obstacleDm:"3"}),{message:obstacleDmMismatch("3","1")});
    await assert.rejects(collide({type:"sideswipe"}),{message:SIDESWIPE_SIDE_REQUIRED});
    await assert.rejects(collide({type:"head-on",obstacleDm:"1",regionId:"missing"}),/Choose a fixed-obstacle Region/);
    car.system.speed=0;await assert.rejects(collide({type:"head-on",obstacleDm:"1"}),/stationary vehicle/);car.system.speed=40;
    assert.equal(dpOf(tree),20);tree.source.shapes=[rect(160,300,30,20)];await assert.rejects(collide({type:"head-on",obstacleDm:"1"}),/Position the counter at actual contact with Tree/);
    tree.source.flags={};await assert.rejects(collide({type:"head-on",obstacleDm:"1"}),{message:NO_FIXED_OBSTACLE});
  } finally {globalThis.Roll=Previous;}
  assert.equal(dice,0);assert.equal(snapshot(),before);
});

// ---- Sacha's ruling of 2026-12-25: DM 1 unless the Region sets another; a front ramplate works on objects ----
test("the rule: a front ramplate doubles the object's damage and halves the vehicle's normal share",()=>{
  const at=(dp,damageRoll,extra={})=>fixedObstacleCollision({type:"head-on",speed:40,weight:5000,dp,damageRoll,ramplate:true,...extra});
  const pick=result=>[result.damageGiven,result.objectDamage,result.remainingDp,result.destroyed,result.vehicleDamage,result.stopped];
  // The object survives: 9 normal, 18 to the object, 4 (half of 9, rounded down) to the vehicle.
  assert.deepEqual(pick(at(40,9)),[18,18,22,false,4,true]);
  // It breaks only because of the doubling: 9 would leave a 15 DP object standing.
  assert.equal(fixedObstacleCollision({type:"head-on",speed:40,weight:5000,dp:15,damageRoll:9}).destroyed,false);
  assert.deepEqual(pick(at(15,9)),[18,15,0,true,4,false]);
  assert.equal(at(15,9,{obstacleDm:3}).finalSpeed,temporarySpeed(40,1,3),"then the Temporary Speed, from the obstacle's DM");
  // At its DP limit: 18 breaks an 18 DP object, and leaves a 19 DP one with 1.
  assert.deepEqual(pick(at(18,9)),[18,18,0,true,4,false]);
  assert.deepEqual(pick(at(19,9)),[18,18,1,false,4,true]);
  // The vehicle's normal share stops at the object's DP before it is halved.
  assert.deepEqual(pick(at(6,9)),[18,6,0,true,3,false]);
  assert.deepEqual(pick(at(40,7)),[14,14,26,false,3,true],"7 halves to 3");
  // A light vehicle's DM of 2/3 or 1/3: the doubling comes before the one rounding down, as in a vehicle collision.
  for(const [weight,roll] of [[3000,10],[3000,7],[3000,1],[1000,5],[1000,2]]) {
    const dm=damageModifier(weight),light=fixedObstacleCollision({type:"head-on",speed:40,weight,dp:40,damageRoll:roll,ramplate:true});
    assert.ok(dm<1,`${weight} lb has a fractional DM`);
    assert.deepEqual([light.normalDamage,light.damageGiven,light.vehicleDamage],[Math.floor(roll*dm),Math.floor(roll*dm*2),Math.floor(Math.floor(roll*dm)/2)],`${weight} lb, roll ${roll}`);
    assert.equal(light.damageGiven,collisionResult({type:"head-on",speedA:40,speedB:0,weightA:weight,weightB:weight,damageRoll:roll,ramplateA:true}).damageB,"the same rounding as a vehicle collision");
  }
  assert.deepEqual((r=>[r.normalDamage,r.damageGiven])(fixedObstacleCollision({type:"head-on",speed:40,weight:3000,dp:40,damageRoll:10,ramplate:true})),[6,13]);
  // A sideswipe has no ramplate effect.
  const swipe={type:"sideswipe",speed:50,weight:5000,dp:30,damageRoll:3};
  assert.deepEqual(fixedObstacleCollision({...swipe,ramplate:true}),fixedObstacleCollision(swipe));
});

test("the rule: an arena wall's breach uses the doubled damage; a crash barrier's half is halved again",()=>{
  const wall=(damageRoll,ramplate)=>fixedObstacleCollision({type:"head-on",speed:40,weight:5000,dp:80,wall:"heavy",damageRoll,ramplate});
  const pick=result=>[result.damageGiven,result.vehicleDamage,result.breach,result.breakThrough,result.remainingDp];
  assert.deepEqual(pick(wall(45,false)),[45,45,false,false,80]);
  assert.deepEqual(pick(wall(45,true)),[90,22,true,false,80],"90 breaches an 80 DP wall; the vehicle takes half of 45");
  assert.deepEqual(pick(wall(85,true)),[170,40,true,true,80],"the vehicle's normal share stops at the wall's 80 DP");
  const barrier=(type,ramplate)=>crashBarrierCollision({type,speed:40,weight:5000,damageRoll:9,ramplate}).vehicleDamage;
  assert.deepEqual([barrier("head-on",false),barrier("head-on",true),barrier("sideswipe",false),barrier("sideswipe",true)],[4,2,4,4]);
});

test("a Region's DM is a printed value, saved only when it is not 1; an older tag reads as DM 1",()=>{
  assert.deepEqual(terrainRegionData({kind:"fixedObstacle",dp:20}),{kind:"fixedObstacle",dp:20});
  assert.deepEqual(terrainRegionData({kind:"fixedObstacle",dp:20,dm:"1"}),{kind:"fixedObstacle",dp:20});
  assert.deepEqual(terrainRegionData({kind:"fixedObstacle",dp:20,dm:"2/3"}),{kind:"fixedObstacle",dp:20,dm:"2/3"});
  assert.deepEqual(terrainRegionData({kind:"fixedObstacle",dp:20,dm:4}),{kind:"fixedObstacle",dp:20,dm:"4"});
  assert.deepEqual(terrainRegionData({kind:"fixedObstacle",dp:80,wall:"heavy",dm:"2"}),{kind:"fixedObstacle",dp:80,wall:"heavy",dm:"2"});
  assert.throws(()=>terrainRegionData({kind:"fixedObstacle",dp:20,dm:"21"}),/printed value/);
  assert.throws(()=>terrainRegionData({kind:"fixedObstacle",dp:20,dm:0.5}),/printed value/);
  // The form: the default shows as 1 and saves no value.
  assert.deepEqual(terrainFormData({kind:"fixedObstacle",dp:"20",wall:"",dm:"1"}),{kind:"fixedObstacle",dp:20});
  assert.deepEqual(terrainFormData({kind:"fixedObstacle",dp:"20",wall:"",dm:"3"}),{kind:"fixedObstacle",dp:20,dm:"3"});
  assert.equal(terrainFormValues({kind:"fixedObstacle",dp:20}).dm,"1");
  assert.equal(terrainFormValues({kind:"fixedObstacle",dp:20,dm:"2/3"}).dm,"2/3");
  assert.deepEqual([describeTerrain({kind:"fixedObstacle",dp:20}),describeTerrain({kind:"fixedObstacle",dp:20,dm:"3"})],["Fixed obstacle, 20 DP, DM 1","Fixed obstacle, 20 DP, DM 3"]);
  assert.deepEqual(fixedObstacleChoices([{id:"a",name:"Tree",shapes:[rect(0,0,10,10)],terrain:{kind:"fixedObstacle",dp:20,dm:"3"}}]).options.map(option=>option.label),["Tree (20 DP, DM 3)"]);
});

const ramplate=(car,system={})=>car.createEmbeddedDocuments("Item",[{type:"equipment",name:"Ramplate",system:{kind:"ramplate",mount:"front",durability:{value:1,max:1},...system}}]);
const givenBy=report=>Math.floor(9*damageModifier(Number(/Mass input (\d+) lb/.exec(report)[1])));

test("a Region saved without a DM counts as DM 1, with no prompt",async()=>{
  const {car,tree,collide}=await setup({speed:80,dp:5});
  const report=await collide({type:"head-on"});
  assert.match(report,/the vehicle continues at its Temporary Speed against obstacle DM 1\./);
  assert.equal(car.system.speed,temporarySpeed(80,damageModifier(Number(/Mass input (\d+) lb/.exec(report)[1])),1));
  assert.equal(tree.source.flags["ballistic-asphalt"].terrain,undefined);
});

test("a surviving obstacle keeps its own DM when its DP is lowered",async()=>{
  const {tree,collide}=await setup({dp:40,dm:"3"});
  const report=await collide({type:"head-on"});
  assert.deepEqual(tree.source.flags["ballistic-asphalt"].terrain,{kind:"fixedObstacle",dp:40-givenBy(report),dm:"3"});
});

test("a front ramplate in a head-on: the obstacle takes double and the car half",async()=>{
  const {car,tree,collide}=await setup({dp:40});await ramplate(car);
  const front=car.system.armor.front.value,report=await collide({type:"head-on"}),given=givenBy(report);
  assert.match(report,/impact 3d6 \[3, 3, 3\] = 9; front ram plate;/);
  assert.match(report,new RegExp(`${given*2} damage given \\(doubled by the front ram plate before rounding down; ${given} without it\\), ${given*2} taken by Tree and ${Math.floor(given/2)} by the vehicle \\(half its share without the ram plate, rounded down\\)\\. Tree has ${40-given*2} DP left; the vehicle stops\\.`));
  assert.equal(dpOf(tree),40-given*2);assert.equal(front-car.system.armor.front.value,Math.floor(given/2));assert.equal(car.system.speed,0);
});

test("a front ramplate breaks an obstacle that the normal damage would leave standing",async()=>{
  const plain=await setup({dp:20});
  const given=givenBy(await plain.collide({type:"head-on"}));
  assert.equal(dpOf(plain.tree),20-given,"with no ram plate it stands");
  resetGameplay();
  // One point more than the normal damage, and exactly the doubled damage.
  for(const dp of [given+1,given*2]) {
    const {car,tree,collide}=await setup({speed:40,dp,dm:"2"});await ramplate(car);
    const front=car.system.armor.front.value,report=await collide({type:"head-on"});
    assert.match(report,/Tree is destroyed and its fixed-obstacle tag is removed; the vehicle continues at its Temporary Speed against obstacle DM 2\./,String(dp));
    assert.equal(tree.source.flags["ballistic-asphalt"].terrain,undefined);
    assert.equal(front-car.system.armor.front.value,Math.floor(Math.min(given,dp)/2));
    assert.equal(car.system.speed,temporarySpeed(40,damageModifier(Number(/Mass input (\d+) lb/.exec(report)[1])),2));
    resetGameplay();
  }
  // One point over the doubled damage: it stands with 1 DP.
  const {car,tree,collide}=await setup({dp:given*2+1});await ramplate(car);
  await collide({type:"head-on"});assert.equal(dpOf(tree),1);assert.equal(car.system.speed,0);
});

test("no ramplate effect: a rear or reversing head-on, a sideswipe, a fake ramplate and a destroyed one",async()=>{
  const each=/damage given, (\d+) taken by each\./;
  // Reversing into the obstacle with the rear.
  let f=await setup({speed:-40,dp:40,shape:rect(160,600,30,20)});await ramplate(f.car);
  let report=await f.collide({type:"head-on"});
  assert.match(report,/on the rear \(leading face\)/);assert.match(report,each);assert.doesNotMatch(report,/ram ?plate/);
  assert.equal(dpOf(f.tree),40-givenBy(report));
  resetGameplay();
  // A sideswipe.
  f=await setup({speed:40,dp:30,shape:rect(200,500,20,100)});await ramplate(f.car);
  report=await f.collide({type:"sideswipe",side:"right"});
  assert.match(report,each);assert.doesNotMatch(report,/ram ?plate/);
  resetGameplay();
  // A fake ramplate, and a real one that has been destroyed.
  for(const system of [{kind:"decoyRamplate"},{durability:{value:0,max:1}}]) {
    f=await setup({dp:40});await ramplate(f.car,system);
    report=await f.collide({type:"head-on"});
    assert.match(report,each,JSON.stringify(system));assert.doesNotMatch(report,/ram ?plate/);
    assert.equal(dpOf(f.tree),40-givenBy(report));
    resetGameplay();
  }
});

test("a front ramplate against an arena wall and a crash barrier",async()=>{
  // The wall's DP is one more than the normal damage: only the doubled damage breaches it.
  const probe=await setup({dp:40}),given=givenBy(await probe.collide({type:"head-on"}));
  resetGameplay();
  let f=await setup({terrain:{kind:"fixedObstacle",dp:given+1,wall:"heavy"}});
  assert.match(await f.collide({type:"head-on"}),/is unharmed/,"no ram plate: no breach");
  resetGameplay();
  f=await setup({terrain:{kind:"fixedObstacle",dp:given+1,wall:"heavy"}});await ramplate(f.car);
  let front=f.car.system.armor.front.value,report=await f.collide({type:"head-on"});
  assert.match(report,new RegExp(`${given*2} damage given \\(doubled by the front ram plate before rounding down; ${given} without it\\), ${Math.floor(given/2)} taken by the vehicle \\(half its share without the ram plate, rounded down\\)\\.`));
  assert.match(report,/a breach at that spot/);
  assert.equal(front-f.car.system.armor.front.value,Math.floor(given/2));
  const wall=f.tree.source.flags["ballistic-asphalt"].terrain;
  assert.equal(wall.dp,given+1);
  assert.equal(wall.breaches[0].width,25);
  resetGameplay();
  f=await setup({terrain:{kind:"crashBarrier"}});await ramplate(f.car);
  front=f.car.system.armor.front.value;report=await f.collide({type:"head-on"});
  assert.match(report,new RegExp(`${Math.floor(given/4)} damage taken, a quarter of the ${given} of its crash damage, rounded down: half for the barrier and half again for the front ram plate`));
  assert.equal(front-f.car.system.armor.front.value,Math.floor(given/4));assert.equal(f.car.system.speed,0);
});

test("continued contact is not a new collision until a phase end finds the counter clear",async()=>{
  const {car,counter,collide}=await setup({dp:40});
  await collide({type:"head-on",obstacleDm:"1"});
  car.system.speed=40;const armor=JSON.stringify(car.system.armor);
  await assert.rejects(collide({type:"head-on",obstacleDm:"1"}),/has stayed in contact with Tree since their collision in turn 1, phase 1/);
  assert.equal(JSON.stringify(car.system.armor),armor);
  car.system.speed=0;await command("next");assert.equal(saved.collisionContacts.length,1,"still touching");
  counter.y=700;await command("next");assert.deepEqual(saved.collisionContacts,[]);
});

test("an interrupted collision is refused on repeat",async()=>{
  const {car,tree,collide}=await setup({dp:40});
  tree.update=async()=>{throw new Error("Region save failed.");};
  await assert.rejects(collide({type:"head-on",obstacleDm:"1"}),/Region save failed\. The [a-z-]+ collision of Car with Tree on the vehicle's [a-z]+ .* may be partly applied, and its record reads as interrupted, so repeating the command is refused/);
  assert.deepEqual(saved.collisionContacts.map(record=>record.status),["applying"]);
  await assert.rejects(collide({type:"head-on",obstacleDm:"1"}),/was interrupted and may be partly applied/);
});

test("phase end forgets a contact whose obstacle was destroyed or removed",async()=>{
  const {car,tree,collide}=await setup({dp:40});
  await collide({type:"head-on",obstacleDm:"1"});car.system.speed=0;
  scene.regions.splice(scene.regions.indexOf(tree),1);
  await command("next");assert.deepEqual(saved.collisionContacts,[]);
});

test("an unreadable obstacle shape at phase end keeps the contact record",async()=>{
  const {car,tree,collide}=await setup({dp:40});
  await collide({type:"head-on",obstacleDm:"1"});car.system.speed=0;
  const shapes=tree.source.shapes;tree.source.shapes=[{type:"ellipse",x:0,y:0,radiusX:1,radiusY:1}];
  await command("next");assert.equal(saved.collisionContacts.length,1,"contact cannot be confirmed clear");
  tree.source.shapes=shapes;car.system.speed=40;
  await assert.rejects(collide({type:"head-on",obstacleDm:"1"}),/has stayed in contact with Tree/);
});

test("a final speed that does not save marks the collision interrupted",async()=>{
  const {car,collide}=await setup({dp:40});
  const update=car.update.bind(car);car.update=async data=>"system.speed" in data?car:update(data);
  await assert.rejects(collide({type:"head-on",obstacleDm:"1"}),/Car: a vehicle write while the final speed was written did not save\. The [a-z-]+ collision of Car with Tree on the vehicle's [a-z]+ .* may be partly applied, and its record reads as interrupted, so repeating the command is refused/);
  assert.deepEqual(saved.collisionContacts.map(record=>record.status),["applying"]);
});

test("a negative modified ram roll deals no damage instead of failing",async()=>{
  const {car,tree,collide}=await setup({speed:40,dp:30,shape:rect(200,500,20,100)});
  const Previous=globalThis.Roll;globalThis.Roll=class extends Previous{async evaluate(){await super.evaluate();if(this.formula==="1d6-2"){this.total=-1;this.dice=[{results:[{result:1,active:true}]}];}return this;}};
  try {
    const report=await collide({type:"sideswipe",side:"right"});
    assert.match(report,/impact 1d6-2 \[1\] = -1; combined 0; 0 damage given, 0 taken by each\. Tree has 30 DP left/);
    assert.equal(dpOf(tree),30);assert.equal(car.system.speed,40);
  } finally {globalThis.Roll=Previous;}
});

test("a Region with more than one shape is refused before any dice",async()=>{
  const {car,tree,collide}=await setup();
  tree.source.shapes=[rect(160,480,30,20),rect(160,300,30,20)];const before=JSON.stringify(car.system);
  await assert.rejects(collide({type:"head-on",obstacleDm:"1"}),/Tree: Terrain regions need exactly one shape/);
  assert.equal(JSON.stringify(car.system),before);assert.equal(saved.collisionContacts,undefined);
});

test("a reversing vehicle strikes with its rear and keeps its reverse sign; spikes add their die",async()=>{
  const {car,counter,tree,collide}=await setup({speed:-20,dp:40,dm:"2/3",shape:rect(160,600,30,20)});
  await car.createEmbeddedDocuments("Item",[{type:"equipment",name:"Spikes",system:{kind:"bumperSpikes",mount:"rear",durability:{value:1,max:1}}}]);
  const rear=car.system.armor.rear.value,report=await collide({type:"head-on"});
  assert.match(report,/20 mph impact on the rear \(leading face\); impact 1d6 \[3\] = 3; bumper spikes 1d6 \[3\] = 3;/);
  const given=Math.floor(6*damageModifier(Number(/Mass input (\d+) lb/.exec(report)[1])));
  assert.equal(dpOf(tree),40-given);assert.ok(car.system.armor.rear.value<rear);assert.equal(car.system.speed,0);assert.ok(counter);
});

test("a Region edited while the dice roll is refused without overwriting it",async()=>{
  const {car,tree,collide}=await setup({dp:40});
  const Previous=globalThis.Roll;globalThis.Roll=class extends Previous{async evaluate(){await super.evaluate();tree.source.flags["ballistic-asphalt"].terrain={kind:"fixedObstacle",dp:7};return this;}};
  const armor=JSON.stringify(car.system.armor);
  try {
    await assert.rejects(collide({type:"head-on",obstacleDm:"1"}),/Tree, the counter's position, the vehicle's speed, armor or equipment, or the encounter changed while the collision was being resolved, so its roll \(impact 3d6 .*\) is discarded: the damage, speed and hazard depend on what changed\. No collision effects were applied/);
  } finally {globalThis.Roll=Previous;}
  assert.equal(dpOf(tree),7,"the edit is kept");assert.equal(JSON.stringify(car.system.armor),armor);assert.equal(saved.collisionContacts,undefined);
});

test("a destroyed obstacle leaves a reversing vehicle at a negative Temporary Speed",async()=>{
  const {car,collide}=await setup({speed:-60,dp:3,shape:rect(160,600,30,20)});
  const report=await collide({type:"head-on",obstacleDm:"1"});
  const expected=-temporarySpeed(60,damageModifier(Number(/Mass input (\d+) lb/.exec(report)[1])),1);
  assert.ok(expected<0);assert.equal(car.system.speed,expected);assert.match(report,new RegExp(`Final speed ${expected} mph`));
});

test("a non-GM cannot resolve a fixed-obstacle collision",async()=>{
  const {car,counter,tree}=await setup();
  const before=JSON.stringify([car.system,tree.source]);
  await assert.rejects(execute({action:"obstacleCollision",actorUuid:car.uuid,payload:{tokenUuid:counter.uuid,regionId:tree.id,phase:phaseKey(saved),type:"head-on",obstacleDm:"1"}},owner),/Only the GM can perform this action/);
  assert.equal(JSON.stringify([car.system,tree.source]),before);assert.equal(saved.collisionContacts,undefined);
});

test("a failed lookup at phase end keeps the obstacle contact",async()=>{
  const {car,counter,collide}=await setup({dp:40});
  await collide({type:"head-on",obstacleDm:"1"});car.system.speed=0;
  const previous=globalThis.fromUuid;globalThis.fromUuid=async uuid=>{if(uuid===counter.uuid)throw new Error("lookup failed");return previous(uuid);};
  try{await command("next");}finally{globalThis.fromUuid=previous;}
  assert.equal(saved.collisionContacts.length,1);
});

test("phase end forgets a contact whose obstacle was destroyed in place",async()=>{
  const {car,tree,collide}=await setup({speed:80,dp:5});
  await collide({type:"head-on",obstacleDm:"1"});
  assert.ok(scene.regions.includes(tree));assert.equal(tree.source.flags["ballistic-asphalt"].terrain,undefined);
  assert.equal(saved.collisionContacts.length,1);car.system.speed=0;
  await command("next");assert.deepEqual(saved.collisionContacts,[]);
});

test("a fixed obstacle hit redistributes excess before reaching the interior",async()=>{
  const {car,collide}=await setup({speed:20,dp:40});
  await gun(car);await gun(car);car.items.filter(item=>item.type==="weapon")[0].system.durability.value=1;car.system.armor.front.value=0;
  await collide({type:"head-on",obstacleDm:"1"});
  assert.deepEqual([...car.items.filter(i=>i.type==="weapon").map(i=>i.system.durability.value)],[0,1]);
  assert.equal(car.system.speed,0);assert.equal(saved.collisionContacts[0].status,"applied");
});

for(const [label,change]of [
  ["the counter moves away",({counter})=>{counter.y=700;}],
  ["the obstacle is moved",({tree})=>{tree.source.shapes=[rect(160,300,30,20)];}],
  ["the obstacle moves to another touching face",({tree})=>{tree.source.shapes=[rect(160,600,30,20)];}],
  ["the obstacle changes elevation",({tree})=>{tree.source.elevation={bottom:5,top:10};}],
  ["the counter changes elevation",({counter})=>{counter.elevation=5;}],
  ["the vehicle's speed changes",({car})=>{car.system.speed=10;}],
  ["the counter rotates in place",({counter})=>{counter.rotation=180;}],
  ["the counter is deleted",({counter})=>{scene.tokens.splice(scene.tokens.indexOf(counter),1);}],
  ["the counter is reassigned to another vehicle",({counter})=>{counter.actor=vehicle("Other",driver("Other pilot"));}]
])test(`a collision is refused when ${label} while the dice roll`,async()=>{
  const context=await setup({dp:40}),{car,tree,collide}=context,armor=JSON.stringify(car.system.armor);
  const Previous=globalThis.Roll;globalThis.Roll=class extends Previous{async evaluate(){await super.evaluate();change(context);return this;}};
  try{await assert.rejects(collide({type:"head-on",obstacleDm:"1"}),/changed while the collision was being resolved.*No collision effects were applied/);}
  finally{globalThis.Roll=Previous;}
  assert.equal(JSON.stringify(car.system.armor),armor);assert.equal(dpOf(tree),40);assert.equal(saved.collisionContacts,undefined);
});

test("a speed edited while the Region saves is not overwritten; the collision is interrupted",async()=>{
  const {car,tree,collide}=await setup({dp:40});
  const armor=JSON.stringify(car.system.armor),update=tree.update;
  tree.update=async data=>{const result=await update(data);car.system.speed=25;return result;};
  await assert.rejects(collide({type:"sideswipe",side:"left"}),/Tree, the counter or the vehicle changed while the obstacle's remaining DP was saved; nothing more was written\. The [a-z-]+ collision of Car with Tree on the vehicle's [a-z]+ .* may be partly applied, and its record reads as interrupted, so repeating the command is refused/);
  assert.equal(car.system.speed,25);assert.equal(JSON.stringify(car.system.armor),armor,"no vehicle effect after the conflict");
  assert.deepEqual(saved.collisionContacts.map(record=>record.status),["applying"]);
});

for(const [label,options]of [["a lowered DP",{dp:40,speed:40}],["a removed tag",{dp:5,speed:80}]])test(`a Region save that resolves without persisting ${label} is caught before vehicle damage`,async()=>{
  const {car,tree,collide}=await setup(options);
  const armor=JSON.stringify(car.system.armor),flags=JSON.stringify(tree.source.flags);
  tree.update=async()=>tree;tree.unsetFlag=async()=>tree;
  await assert.rejects(collide({type:"head-on",obstacleDm:"1"}),/Tree: the obstacle's remaining DP did not save\. The [a-z-]+ collision of Car with Tree on the vehicle's [a-z]+ .* may be partly applied, and its record reads as interrupted, so repeating the command is refused/);
  assert.equal(JSON.stringify(tree.source.flags),flags);assert.equal(JSON.stringify(car.system.armor),armor);assert.equal(car.system.speed,options.speed);
  assert.deepEqual(saved.collisionContacts.map(record=>record.status),["applying"]);
});

test("a speed edited during vehicle damage is not overwritten; the collision is interrupted",async()=>{
  const {car,collide}=await setup({dp:40});
  const update=car.update.bind(car);let edited=false;
  car.update=async data=>{const result=await update(data);if(!edited&&Object.keys(data).some(key=>key.startsWith("system.armor"))){edited=true;car.system.speed=25;}return result;};
  const handling=car.system.handling;
  await assert.rejects(collide({type:"head-on",obstacleDm:"1"}),/Tree, the counter or the vehicle changed while vehicle damage was applied; nothing more was written\. The [a-z-]+ collision of Car with Tree on the vehicle's [a-z]+ .* may be partly applied, and its record reads as interrupted, so repeating the command is refused/);
  assert.ok(edited);assert.equal(car.system.speed,25);assert.equal(car.system.handling,handling,"no control roll after the conflict");
  assert.deepEqual(saved.collisionContacts.map(record=>record.status),["applying"]);
});

test("a sideswipe writes no speed",async()=>{
  const {car,collide}=await setup({speed:40,dp:30,shape:rect(200,500,20,100)});
  const update=car.update.bind(car),writes=[];car.update=async data=>{writes.push(...Object.keys(data));return update(data);};
  await collide({type:"sideswipe",side:"right"});
  assert.equal(writes.includes("system.speed"),false);assert.equal(car.system.speed,40);
});

test("obstacles with unsupported shapes are listed with their reason, not offered",()=>{
  const good={id:"r1",name:"Tree",shapes:[rect(0,0,10,10)],terrain:{kind:"fixedObstacle",dp:20}};
  const bad={id:"r2",name:"Wall",shapes:[rect(0,0,10,10),rect(20,0,10,10)],terrain:{kind:"fixedObstacle",dp:30}};
  const both=fixedObstacleChoices([good,bad]);
  assert.deepEqual(both.options,[{value:"r1",label:"Tree (20 DP)"}]);assert.deepEqual(both.unsupported,["Wall: Terrain regions need exactly one shape."]);
  const only=fixedObstacleChoices([bad]);
  assert.deepEqual([only.available,only.tagged,only.status],[false,true,UNSUPPORTED_OBSTACLES]);
  assert.deepEqual(fixedObstacleChoices([]).status,NO_FIXED_OBSTACLE);
  assert.deepEqual(fixedObstacleChoices([{id:"x",terrain:{kind:"water",depthFeet:1}}]).tagged,false);
});

test("a change during the first encounter save withdraws the record so a corrected retry works",async()=>{
  const {car,tree,collide}=await setup({dp:40});
  const set=game.settings.set.bind(game.settings);let once=true;
  game.settings.set=async(...args)=>{const result=await set(...args);if(once){once=false;tree.source.flags["ballistic-asphalt"].terrain={kind:"fixedObstacle",dp:35};}return result;};
  const armor=JSON.stringify(car.system.armor);
  try{await assert.rejects(collide({type:"head-on",obstacleDm:"1"}),/changed while the collision was being resolved.*No collision effects were applied/);}
  finally{game.settings.set=set;}
  assert.equal(JSON.stringify(car.system.armor),armor);assert.equal(dpOf(tree),35);assert.deepEqual(saved.collisionContacts,[]);
  assert.match(await collide({type:"head-on",obstacleDm:"1"}),/Car, head-on with Tree:/);
});

test("the spike die joins the signed ram roll before it is floored at zero",async()=>{
  const {car,tree,collide}=await setup({speed:10,dp:40});
  await car.createEmbeddedDocuments("Item",[{type:"equipment",name:"Spikes",system:{kind:"bumperSpikes",mount:"front",durability:{value:1,max:1}}}]);
  const Previous=globalThis.Roll;globalThis.Roll=class extends Previous{async evaluate(){await super.evaluate();if(this.formula==="1d6-2"){this.total=-1;this.dice=[{results:[{result:1,active:true}]}];}return this;}};
  try {
    const report=await collide({type:"head-on",obstacleDm:"1"});
    const given=Math.floor(2*damageModifier(Number(/Mass input (\d+) lb/.exec(report)[1])));
    assert.match(report,new RegExp(`; ${given} damage given`));assert.equal(dpOf(tree),40-given,"1 - 2 + 3 = 2, not 0 + 3");
  } finally {globalThis.Roll=Previous;}
});

for(const [label,change]of [
  ["armor",car=>{car.system.armor.front.value=1;}],
  ["equipment",car=>{car.items.push({id:"new",system:{kind:"bumperSpikes",mount:"front",location:"equipment",durability:{value:1,max:1}}});}]
])test(`${label} edited during the first encounter save withdraws the collision before any effect`,async()=>{
  const {car,tree,collide}=await setup({dp:40});
  const set=game.settings.set.bind(game.settings);let once=true;
  game.settings.set=async(...args)=>{const result=await set(...args);if(once){once=false;change(car);}return result;};
  try{await assert.rejects(collide({type:"head-on",obstacleDm:"1"}),/changed while the collision was being resolved.*No collision effects were applied/);}
  finally{game.settings.set=set;}
  assert.equal(dpOf(tree),40);assert.equal(car.system.speed,40);assert.deepEqual(saved.collisionContacts,[]);
});

// An outside edit lands right after each write step; the next step must not run.
// Steps and the hook that ends each one (Region save, handling refresh, vehicle
// damage, control roll, final speed).
const outsideEdits=[["speed",car=>{car.system.speed+=5;}],["armor",car=>{car.system.armor.left.value-=1;}],["equipment",car=>{car.items.push({id:"late",system:{kind:"bumperSpikes",mount:"rear",location:"equipment",durability:{value:1,max:1}}});}],["token pose",(car,counter)=>{counter.rotation=90;}],["Region shape",(car,counter,tree)=>{tree.source.shapes=[rect(150,480,40,20)];}]];
for(const [label,edit]of outsideEdits)test(`an outside ${label} edit after the Region save stops the collision before any vehicle effect`,async()=>{
  const {car,counter,tree,collide}=await setup({dp:40});
  const update=tree.update;tree.update=async data=>{const result=await update(data);edit(car,counter,tree);return result;};
  const front=car.system.armor.front.value;
  await assert.rejects(collide({type:"head-on",obstacleDm:"1"}),/changed while the obstacle's remaining DP was saved; nothing more was written\. The [a-z-]+ collision of Car with Tree on the vehicle's [a-z]+ .* may be partly applied, and its record reads as interrupted, so repeating the command is refused/);
  assert.equal(car.system.armor.front.value,front);assert.deepEqual(saved.collisionContacts.map(record=>record.status),["applying"]);
});
// Each damage write may change only the fields it names, so an edit to
// another face or a new item landing during the write is caught too.
for(const [label,edit]of outsideEdits)test(`an outside ${label} edit during vehicle damage stops the collision before the control roll`,async()=>{
  const {car,counter,tree,collide}=await setup({dp:40});
  const update=car.update.bind(car);let done=false;
  car.update=async data=>{const result=await update(data);if(!done&&Object.keys(data).some(key=>key.startsWith("system.armor"))){done=true;edit(car,counter,tree);}return result;};
  const handling=car.system.handling,speed=car.system.speed;
  await assert.rejects(collide({type:"head-on",obstacleDm:"1"}),/changed while vehicle damage was applied; nothing more was written/);
  assert.ok(done);assert.equal(car.system.handling,handling,"no control roll");
  if(label!=="speed")assert.equal(car.system.speed,speed,"no final speed written");
});
test("an outside edit during a handling or control write stops the final speed write",async()=>{
  const {car,counter,collide}=await setup({dp:40});
  const update=car.update.bind(car);let done=false;
  car.update=async data=>{const result=await update(data);if(!done&&"system.handling" in data){done=true;counter.rotation=90;}return result;};
  await assert.rejects(collide({type:"head-on",obstacleDm:"1"}),/changed while (handling was refreshed|the control roll); nothing more was written/);
  assert.ok(done);assert.equal(car.system.speed,40,"the stop was not written");
});

test("an outside edit to the vehicle during the final speed write is caught",async()=>{
  const {car,collide}=await setup({dp:40});
  const update=car.update.bind(car);
  car.update=async data=>{const result=await update(data);if("system.speed" in data)car.system.armor.left.value-=1;return result;};
  await assert.rejects(collide({type:"head-on",obstacleDm:"1"}),/changed while the final speed was written; nothing more was written/);
});

test("a Region shape edited during the Region save is caught by the exact Region check",async()=>{
  const {tree,collide}=await setup({dp:40});
  const update=tree.update;tree.update=async data=>{const result=await update(data);tree.source.shapes=[rect(150,480,40,20)];return result;};
  await assert.rejects(collide({type:"head-on",obstacleDm:"1"}),/changed while the obstacle's remaining DP was saved/);
});
test("only unusable obstacles: the command gives the sheet's availability text",async()=>{
  const {tree,collide}=await setup();
  tree.source.shapes=[rect(160,480,30,20),rect(160,300,30,20)];
  await assert.rejects(collide({type:"head-on",obstacleDm:"1",regionId:""}),{message:UNSUPPORTED_OBSTACLES});
});

test("a terrain flag saved with its keys in another order resolves normally",async()=>{
  const {tree,collide}=await setup({dp:40});
  tree.source.flags["ballistic-asphalt"].terrain={dp:40,kind:"fixedObstacle"};
  assert.match(await collide({type:"head-on",obstacleDm:"1"}),/Car, head-on with Tree:/);
  assert.ok(dpOf(tree)<40);
});

for(const [label,edit]of [["armor",car=>{car.system.armor.left.value-=1;}],["equipment",car=>{car.items.push({id:"late",system:{kind:"bumperSpikes",mount:"rear",location:"equipment",durability:{value:1,max:1}}});}]])
  for(const [step,key,pattern]of [["the first handling refresh","system.equipmentHandling",/changed while handling was refreshed; nothing more was written/],["the control roll","system.handling",/changed while (the control roll|handling was refreshed); nothing more was written/]])
    test(`an outside ${label} edit during ${step} is caught`,async()=>{
      const {car,collide}=await setup({dp:40});
      car.system.equipmentHandling=5;// forces the handling refresh to write
      const update=car.update.bind(car);let done=false,armorWritten=false;
      car.update=async data=>{const result=await update(data);if(Object.keys(data).some(k=>k.startsWith("system.armor")))armorWritten=true;if(!done&&key in data&&(step==="the control roll"?armorWritten:true)){done=true;edit(car);}return result;};
      await assert.rejects(collide({type:"head-on",obstacleDm:"1"}),pattern);
      assert.ok(done);
      if(step==="the first handling refresh")assert.equal(armorWritten,false,"no vehicle damage after the conflict");
      assert.equal(car.system.speed,40,"no final speed");
    });

for(const [label,change]of [["the grid scale",()=>{scene.grid.size=200;}],["the Region's level membership",(tree)=>{tree.includedInLevel=()=>false;}]])
  test(`a change to ${label} while the dice roll is refused before any effect`,async()=>{
    const {car,tree,collide}=await setup({dp:40}),armor=JSON.stringify(car.system.armor);
    const Previous=globalThis.Roll;globalThis.Roll=class extends Previous{async evaluate(){await super.evaluate();change(tree);return this;}};
    try{await assert.rejects(collide({type:"head-on",obstacleDm:"1"}),/changed while the collision was being resolved.*No collision effects were applied/);}
    finally{globalThis.Roll=Previous;scene.grid.size=100;}
    assert.equal(JSON.stringify(car.system.armor),armor);assert.equal(dpOf(tree),40);assert.equal(saved.collisionContacts,undefined);
  });

test("obstacles with the same name and DP get the Region id in their labels",()=>{
  const tree=id=>({id,name:"Tree",shapes:[rect(0,0,10,10)],terrain:{kind:"fixedObstacle",dp:20}});
  assert.deepEqual(fixedObstacleChoices([tree("a1"),tree("b2"),{...tree("c3"),name:"Oak"}]).options.map(option=>option.label),["Tree (20 DP) · a1","Tree (20 DP) · b2","Oak (20 DP)"]);
});

test("an interrupted collision reports its control hazard, original speed and last completed step",async()=>{
  const {car,collide}=await setup({dp:40});
  const update=car.update.bind(car);let done=false;
  car.update=async data=>{const result=await update(data);if(!done&&Object.keys(data).some(key=>key.startsWith("system.armor"))){done=true;car.system.armor.left.value-=1;}return result;};
  await assert.rejects(collide({type:"head-on",obstacleDm:"1"}),/control hazard D\d+ at 40 mph, final speed \d+ mph; last completed step: (handling was refreshed|the obstacle's remaining DP was saved)\) may be partly applied, and its record reads as interrupted/);
});

test("a design edit landing during the armor write is caught",async()=>{
  const {car,collide}=await setup({dp:40});
  const update=car.update.bind(car);let done=false;
  car.update=async data=>{const result=await update(data);if(!done&&Object.keys(data).some(key=>key.startsWith("system.armor"))){done=true;car.system.design.armorType="metal";}return result;};
  await assert.rejects(collide({type:"head-on",obstacleDm:"1"}),/changed while vehicle damage was applied; nothing more was written/);
});

for(const [label,match]of [["armor",key=>key.startsWith("system.armor")],["equipment",key=>key==="system.durability.value"],["control",key=>key==="system.handling"]])
  test(`a silently discarded ${label} write marks the collision interrupted`,async()=>{
    const {car,collide}=await setup({dp:40,speed:label==="equipment"?60:40});
    if(label==="equipment"){car.system.armor.front.value=1;await gun(car);}
    const discard=document=>{const update=document.update.bind(document);document.update=async data=>Object.keys(data).some(match)?document:update(data);};
    discard(car);for(const item of car.items)discard(item);
    await assert.rejects(collide({type:"head-on",obstacleDm:"1"}),/a vehicle write while (vehicle damage was applied|the control roll|handling was refreshed) did not save\. The [a-z-]+ collision of Car with Tree on the vehicle's [a-z]+ .* may be partly applied, and its record reads as interrupted, so repeating the command is refused/);
    assert.deepEqual(saved.collisionContacts.map(record=>record.status),["applying"]);
  });

test("an independent update to the actor while the collision awaits a die is caught, not taken as the collision's own",async()=>{
  const {car,collide}=await setup({dp:40});
  car.system.handling=-6;// the control roll is made and fails
  const Previous=globalThis.Roll;let edited=false,armorWritten=false;
  const update=car.update.bind(car);car.update=async data=>{if(Object.keys(data).some(key=>key.startsWith("system.armor")))armorWritten=true;return update(data);};
  globalThis.Roll=class extends Previous{async evaluate(){await super.evaluate();if(armorWritten&&!edited&&this.formula==="1d6"){edited=true;await car.update({"system.armor.left.value":car.system.armor.left.value-1});}return this;}};
  try{await assert.rejects(collide({type:"head-on",obstacleDm:"1"}),/changed while the control roll; nothing more was written/);}
  finally{globalThis.Roll=Previous;}
  assert.ok(edited);assert.equal(car.system.speed,40,"no final speed after the conflict");
});

test("a counter moved during the first damage write stops the second before it runs",async()=>{
  const {car,counter,collide}=await setup({dp:40,speed:60});
  car.system.armor.front.value=1;await gun(car);
  const update=car.update.bind(car);let moved=false;
  car.update=async data=>{const result=await update(data);if(!moved&&Object.keys(data).some(key=>key.startsWith("system.armor"))){moved=true;counter.rotation=90;}return result;};
  const durability=car.items[0].system.durability.value;
  await assert.rejects(collide({type:"head-on",obstacleDm:"1"}),/changed while vehicle damage was applied; nothing more was written/);
  assert.ok(moved);assert.equal(car.items[0].system.durability.value,durability,"the equipment write never ran");
});

test("penetrating damage reaches front equipment and a failed control roll records crash state",async()=>{
  const {car,collide}=await setup({dp:40,speed:60});
  car.system.armor.front.value=1;car.system.handling=-6;await gun(car);
  const durability=car.items[0].system.durability.value;
  await collide({type:"head-on",obstacleDm:"1"});
  assert.equal(car.system.armor.front.value,0);assert.ok(car.items[0].system.durability.value<durability,"the gun took damage");
  assert.ok(car.system.turnState.crash,"a crash result is recorded");assert.equal(car.system.speed,0);
  assert.deepEqual(saved.collisionContacts.map(record=>record.status),["applied"]);
});

test("another user's DP edit landing inside the Region save is caught even when the values look like the collision's",async()=>{
  const {car,tree,collide}=await setup({dp:40});registerGameplay();
  const update=tree.update;tree.update=async data=>{hooks.updateRegion(tree,{},{}, "other-user");return update(data);};
  const front=car.system.armor.front.value;
  await assert.rejects(collide({type:"head-on",obstacleDm:"1"}),/changed while the obstacle's remaining DP was saved; nothing more was written/);
  assert.equal(car.system.armor.front.value,front,"no vehicle effect after the conflict");
});

// Foundry passes a write's options to its hooks; the stubs below do the same.
test("an untagged vehicle or item edit during damage is caught, from another user or the same GM; the collision's own writes are not",async()=>{
  for(const [hook,target,user]of [["updateActor",car=>car,"other-user"],["updateItem",car=>Object.assign(car.items[0],{parent:car}),"other-user"],["updateActor",car=>car,"gm"]]) {
    resetGameplay();
    const {car,collide}=await setup({dp:40,speed:60});car.system.armor.front.value=1;await gun(car);registerGameplay();
    const update=car.update.bind(car);let sent=false;
    car.update=async(data,options)=>{const result=await update(data);hooks.updateActor(car,data,options,game.user.id);if(!sent&&Object.keys(data).some(key=>key.startsWith("system.armor"))){sent=true;hooks[hook](target(car),{},{},user==="gm"?game.user.id:user);}return result;};
    await assert.rejects(collide({type:"head-on",obstacleDm:"1"}),/changed while vehicle damage was applied; nothing more was written/);
  }
  resetGameplay();
  const {car,collide}=await setup({dp:40});registerGameplay();const update=car.update.bind(car);
  car.update=async(data,options)=>{const result=await update(data);hooks.updateActor(car,data,options,game.user.id);return result;};
  await collide({type:"head-on",obstacleDm:"1"});assert.equal(car.system.speed,0);
});

test("an encounter change during the collision stops it, and the completion save never overwrites one",async()=>{
  const {car,collide}=await setup({dp:40});
  const update=car.update.bind(car);let done=false;
  car.update=async(data,options)=>{const result=await update(data,options);if(!done&&"system.speed" in data){done=true;saved.nightCombat=!saved.nightCombat;}return result;};
  await assert.rejects(collide({type:"head-on",obstacleDm:"1"}),/changed while the final speed was written; nothing more was written/);
  assert.deepEqual(saved.collisionContacts.map(record=>record.status),["applying"],"the other change is kept");
});

test("a control write that saves an unnamed field instead of its own is caught",async()=>{
  const {car,collide}=await setup({dp:40});
  car.system.handling=-6;// the control roll fails and writes crash state
  const update=car.update.bind(car);
  car.update=async data=>{if("system.turnState.crash" in data){const {"system.turnState.crash":_,...rest}=data;return update({...rest,"system.turnState.trace":[]});}return update(data);};
  // The trace array is named by no write, so the change is refused.
  await assert.rejects(collide({type:"head-on",obstacleDm:"1"}),/the control roll/);
});

test("an encounter save that does not persist the collision record applies no effects",async()=>{
  const {car,tree,collide}=await setup({dp:40});
  const set=game.settings.set;game.settings.set=async()=>{};
  const front=car.system.armor.front.value;
  try{await assert.rejects(collide({type:"head-on",obstacleDm:"1"}),/The collision record for Car and Tree did not save, so no collision effects were applied\. Try again\./);}
  finally{game.settings.set=set;}
  assert.equal(car.system.armor.front.value,front);assert.equal(dpOf(tree),40);
});

test("a withdrawal that does not persist says the record stays and a retry is refused",async()=>{
  const {counter,collide}=await setup({dp:40});
  const set=game.settings.set;let saves=0;
  game.settings.set=async(...args)=>{if(++saves===1){counter.rotation=90;return set(...args);}};
  try{await assert.rejects(collide({type:"head-on",obstacleDm:"1"}),/could not be withdrawn: its record reads as interrupted, so repeating the command is refused/);}
  finally{game.settings.set=set;}
  assert.deepEqual(saved.collisionContacts.map(record=>record.status),["applying"]);
});

test("a conflict that leaves the collision record in place does not offer a retry; one withdrawn does",async()=>{
  {
    const {counter,collide}=await setup({dp:40});
    const set=game.settings.set;let saves=0;
    game.settings.set=async(...args)=>{if(++saves===1){counter.rotation=90;return set(...args);}};
    let error;try{await collide({type:"head-on",obstacleDm:"1"});}catch(caught){error=caught;}finally{game.settings.set=set;}
    assert.match(error.message,/repeating the command is refused/);assert.doesNotMatch(error.message,/resolve the collision again/);
  }
  resetGameplay();registerGameplay();
  {
    const {counter,collide}=await setup({dp:40});
    const set=game.settings.set;let saves=0;
    game.settings.set=async(...args)=>{await set(...args);if(++saves===1)counter.rotation=90;};
    try{await assert.rejects(collide({type:"head-on",obstacleDm:"1"}),/No collision effects were applied; resolve the collision again\.$/);}
    finally{game.settings.set=set;}
    assert.deepEqual(saved.collisionContacts,[]);
  }
});

test("a same-pair resolution recorded while this one rolls discards this roll and names the recorded collision",async()=>{
  const {car,counter,tree,collide}=await setup({dp:40});
  const reference=regionReference("scene",tree.id),Previous=globalThis.Roll;let rival=false;
  globalThis.Roll=class extends Previous{async evaluate(){await super.evaluate();if(!rival){rival=true;await mutateEncounter(state=>{state.collisionContacts=recordContact(state.collisionContacts,{actors:[car.uuid,reference],tokens:[counter.uuid,reference],scene:"scene",turn:state.turn,phase:state.phase,kind:FIXED_OBSTACLE_CONTACT,region:tree.id,operation:"another"});});}return this;}};
  let error;try{await collide({type:"head-on",obstacleDm:"1"});}catch(caught){error=caught;}finally{globalThis.Roll=Previous;}
  assert.match(error?.message??"",/^Another resolution of the collision between Car and Tree was recorded while this one was being resolved \(turn 1, phase 1, in progress or interrupted\)\. This command applied no effects and its roll is discarded: do not adjudicate or repeat it; the recorded collision stands\.$/);
  assert.equal(car.system.speed,40);assert.deepEqual(saved.collisionContacts.map(record=>record.operation),["another"]);
});

test("the collision's own embedded Item updates carry its operation id through the update hook",async()=>{
  const {car,collide}=await setup({dp:40});registerGameplay();
  const weapon=await gun(car);car.system.armor.front.value=0;
  // Forward the options to the Item hook, as Foundry does for embedded updates.
  const items=car.updateEmbeddedDocuments.bind(car);let forwarded=0;
  car.updateEmbeddedDocuments=async(type,updates,options)=>{const result=await items(type,updates,options);for(const update of updates){forwarded++;hooks.updateItem({uuid:`${car.uuid}.Item.${update._id}`,parent:car},update,options,"gm");}return result;};
  await collide({type:"head-on",obstacleDm:"1"});
  assert.ok(forwarded>0,"penetrating damage updated an Item");
  assert.ok(weapon.system.durability.value<3,"the weapon took damage");
  assert.deepEqual(saved.collisionContacts.map(record=>record.status),["applied"]);
});

test("an unbroken obstacle that stops the vehicle records the stop time and ends a pending special maneuver",async()=>{
  const {car,collide}=await setup({dp:40});
  car.system.turnState.stopStamp=null;car.system.turnState.stoppedTurn=false;
  car.system.turnState.special={kind:"bootlegger",lost:0,notBefore:0};car.system.turnState.specialAimBlocked=true;
  await collide({type:"head-on",obstacleDm:"1"});
  assert.equal(car.system.speed,0);
  assert.equal(car.system.turnState.stopStamp,saved.turn*5+saved.phase-1);assert.equal(car.system.turnState.stoppedTurn,false);
  assert.equal(car.system.turnState.special,null);assert.equal(car.system.turnState.specialAimBlocked,false);
  assert.deepEqual(saved.collisionContacts.map(record=>record.status),["applied"]);
});

test("a destroyed obstacle that leaves the vehicle moving records no stop",async()=>{
  const {car,collide}=await setup({dp:1});
  car.system.turnState.stopStamp=null;
  await collide({type:"head-on",obstacleDm:"1"});
  assert.ok(car.system.speed>0);assert.equal(car.system.turnState.stopStamp,null);
});

test("an obstacle weakened past destruction while the dice roll discards the derived numbers",async()=>{
  const {car,tree,collide}=await setup({dp:40});
  const Previous=globalThis.Roll;let changed=false;
  globalThis.Roll=class extends Previous{async evaluate(){await super.evaluate();if(!changed){changed=true;tree.source.flags["ballistic-asphalt"].terrain={kind:"fixedObstacle",dp:1};}return this;}};
  let error;try{await collide({type:"head-on",obstacleDm:"1"});}catch(caught){error=caught;}finally{globalThis.Roll=Previous;}
  assert.match(error.message,/so its roll \(impact 3d6 \[3, 3, 3\] = 9\) is discarded: the damage, speed and hazard depend on what changed\. No collision effects were applied; resolve the collision again\.$/);
  assert.doesNotMatch(error.message,/planned damage|Preserve these numbers|final speed/);
  assert.equal(car.system.speed,40);
});

test("an obstacle weakened during the admission save discards the derived numbers when the record is withdrawn",async()=>{
  const {car,tree,collide}=await setup({dp:40});
  const set=game.settings.set;let saves=0;
  game.settings.set=async(...args)=>{await set(...args);if(++saves===1)tree.source.flags["ballistic-asphalt"].terrain={kind:"fixedObstacle",dp:1};};
  let error;try{await collide({type:"head-on",obstacleDm:"1"});}catch(caught){error=caught;}finally{game.settings.set=set;}
  assert.match(error.message,/is discarded: the damage, speed and hazard depend on what changed\. No collision effects were applied; resolve the collision again\.$/);
  assert.doesNotMatch(error.message,/planned damage|Preserve these numbers/);
  assert.deepEqual(saved.collisionContacts,[]);assert.equal(car.system.speed,40);
});

test("an interrupted sideswipe names its type, vehicle and selected facing for recovery",async()=>{
  const {tree,collide}=await setup({dp:40});
  tree.update=async()=>{throw new Error("Region save failed.");};
  await assert.rejects(collide({type:"sideswipe",side:"left"}),/Region save failed\. The sideswipe collision of Car with Tree on the vehicle's left \(impact /);
});

test("the saved-position tolerance covers whole-pixel rounding and stays far below a quarter-inch step",()=>{
  assert.equal(savedPositionTolerance(100),Math.SQRT1_2/100+1e-6);
  assert.ok(savedPositionTolerance(100)<0.25/10);
  assert.ok(savedPositionTolerance(1e9)>=1e-6);
  // Corners exactly √½ px (at 100 px per inch) from a diagonal edge touch at
  // every position along it; a full pixel away does not.
  const triangle=[{x:0.5,y:0.5},{x:1.49,y:0.5},{x:0.5,y:1.49}],tolerance=savedPositionTolerance(100);
  const at=(x,y)=>({pose:{x:x+0.25,y:y+0.5,rotation:0},length:1,width:0.5});
  for(const [x,y]of [[1,1],[0.75,1.25],[1.25,0.75]])assert.equal(counterTouchesPolygon(at(x,y),triangle,{tolerance}),true,`corner (${x}, ${y})`);
  assert.equal(counterTouchesPolygon(at(1.0071,1.0071),triangle,{tolerance}),false,"a full pixel beyond the edge");
  assert.throws(()=>savedPositionTolerance(0),/Pixels per inch/);
});

test("a counter saved half a pixel short of an angled obstacle still resolves the collision",async()=>{
  // The counter spans x 150–200 and y 500–600 px. The obstacle's angled edge
  // runs 0.4 px from its corner (150, 500): the gap whole-pixel saving leaves.
  const gap=0.4*Math.SQRT2,c=650-gap;
  const angled={type:"polygon",points:[100,450,c-450,450,100,c-100],anchorX:0,anchorY:0,rotation:0,gridBased:false,hole:false};
  const {car,collide}=await setup({dp:40,shape:angled});
  await collide({type:"head-on",obstacleDm:"1"});
  assert.equal(car.system.speed,0);assert.deepEqual(saved.collisionContacts.map(record=>record.status),["applied"]);
  // At phase end the contact is still found, so the record is kept.
  await command("next");assert.equal(saved.collisionContacts.length,1);
});

test("an annotation Drawing edited during the control roll does not interrupt the collision",async()=>{
  const {car,collide}=await setup({dp:40});
  const note=roadDrawing({x:1000,y:1000,rotation:0,shape:{width:50,height:50},flags:{}});
  const Previous=globalThis.Roll;let edited=false;
  globalThis.Roll=class extends Previous{async evaluate(){await super.evaluate();if(this.formula==="1d6"&&!edited){edited=true;note.x=1200;note.text="moved";}return this;}};
  car.system.handling=0;
  try{await collide({type:"head-on",obstacleDm:"1"});}finally{globalThis.Roll=Previous;}
  assert.ok(edited);assert.deepEqual(saved.collisionContacts.map(record=>record.status),["applied"]);
});

test("a reversing vehicle that loses control after an obstacle collision crashes in its direction of travel",async()=>{
  const {car,collide}=await setup({speed:-40,dp:40});
  car.system.handling=-6;
  await collide({type:"sideswipe",side:"left"});
  assert.equal(car.system.speed,-40);
  assert.equal(car.system.turnState.crash?.travelHeading,180);
});

test("a collision whose inputs cannot be read is refused before any dice or writes",async()=>{
  const {car,tree,collide}=await setup({dp:40});
  const regions=scene.regions,get=regions.get.bind(regions);let dice=0;
  // The obstacle resolves for the command but cannot be read by the guard.
  const Previous=globalThis.Roll;globalThis.Roll=class extends Previous{constructor(formula){super(formula);dice++;}};
  let reads=0;regions.get=id=>{if(id===tree.id&&++reads>1)throw new Error("unreadable");return get(id);};
  try{await assert.rejects(collide({type:"head-on",obstacleDm:"1"}),/could not be read, so the collision was not resolved and no dice were rolled/);}
  finally{regions.get=get;globalThis.Roll=Previous;}
  assert.equal(dice,0);assert.equal(car.system.speed,40);assert.equal(saved.collisionContacts,undefined);
});

test("an admission that leaves unreadable contact records asks the GM to repair them, not to retry",async()=>{
  const {car,collide}=await setup({dp:40});
  const set=game.settings.set;let saves=0;
  game.settings.set=async(...args)=>{await set(...args);if(++saves===1)saved.collisionContacts=[...saved.collisionContacts,{key:"broken"}];};
  let error;try{await collide({type:"head-on",obstacleDm:"1"});}catch(caught){error=caught;}finally{game.settings.set=set;}
  assert.match(error.message,/No collision effects were applied, and the saved collision records cannot be read.*repair or remove the malformed contact record/);
  assert.doesNotMatch(error.message,/Try again/);assert.equal(car.system.speed,40);
});

test("a completion save that does not persist says the collision was fully applied",async()=>{
  const {car,collide}=await setup({dp:40});
  const set=game.settings.set;let saves=0;
  game.settings.set=async(...args)=>{if(++saves===1)return set(...args);};
  try{await assert.rejects(collide({type:"head-on",obstacleDm:"1"}),/^Error: The collision was fully applied \(final speed 0 mph\), but its record reads as interrupted, so repeating the command is refused; do not reapply any of its effects\.$/);}
  finally{game.settings.set=set;}
  assert.equal(car.system.speed,0);assert.deepEqual(saved.collisionContacts.map(record=>record.status),["applying"]);
});

test("the obstacle's DP before the collision is named for recovery when another user's edit lands inside the Region save",async()=>{
  const {tree,collide}=await setup({dp:40});registerGameplay();
  const update=tree.update;tree.update=async data=>{tree.source.flags["ballistic-asphalt"].terrain={kind:"fixedObstacle",dp:7};hooks.updateRegion(tree,{},{}, "other-user");return update(data);};
  await assert.rejects(collide({type:"head-on",obstacleDm:"1"}),/to the obstacle, which had 40 DP, 34 DP left.* Another user edited Tree during the collision, leaving it as a fixed obstacle with 7 DP; the collision's own save may have written over that edit, so reconcile it\.$/);
});

test("a collision with unequal exposed parts still rejects a stale obstacle",async()=>{
  const {car,tree,collide}=await setup({speed:20,dp:40});
  await gun(car);await gun(car);car.items.filter(item=>item.type==="weapon")[0].system.durability.value=1;car.system.armor.front.value=0;
  const Previous=globalThis.Roll;let changed=false;
  globalThis.Roll=class extends Previous{async evaluate(){await super.evaluate();if(!changed){changed=true;tree.source.flags["ballistic-asphalt"].terrain={kind:"fixedObstacle",dp:1};}return this;}};
  try{await assert.rejects(collide({type:"head-on",obstacleDm:"1"}),error=>error.code===undefined&&/changed while the collision was being resolved, so its roll .* No collision effects were applied; resolve the collision again\./.test(error.message));}
  finally{globalThis.Roll=Previous;}
  assert.ok(changed);assert.equal(saved.collisionContacts,undefined);
});

test("an encounter changed between validation and the baseline is refused before any effect",async()=>{
  const {car,collide}=await setup({dp:40});
  const get=game.settings.get;let reads=0;
  // The command validated an encounter that another GM has since changed.
  game.settings.get=(...args)=>{const value=get(...args);if(args[1]!=="encounter")return value;return ++reads>1?{...value,nightCombat:!value.nightCombat}:value;};
  try{await assert.rejects(collide({type:"head-on",obstacleDm:"1"}),/or the encounter changed while the collision was being resolved.*No collision effects were applied/);}
  finally{game.settings.get=get;}
  assert.equal(car.system.speed,40);assert.deepEqual(saved.collisionContacts??[],[]);
});

test("an encounter edit during the record save is kept when the record is withdrawn",async()=>{
  const {car,collide}=await setup({dp:40});
  const set=game.settings.set;let saves=0;
  game.settings.set=async(...args)=>{await set(...args);if(++saves===1)saved.nightCombat=!saved.nightCombat;};
  const night=saved.nightCombat;
  try{await assert.rejects(collide({type:"head-on",obstacleDm:"1"}),/or the encounter changed while the collision was being resolved.*No collision effects were applied/);}
  finally{game.settings.set=set;}
  assert.equal(saved.nightCombat,!night,"the other edit survives");assert.deepEqual(saved.collisionContacts,[]);assert.equal(car.system.speed,40);
});

test("an interrupted collision whose record someone removed says a repeat would not be refused",async()=>{
  const {car,collide}=await setup({dp:40});
  const update=car.update.bind(car);let done=false;
  car.update=async(data,options)=>{const result=await update(data,options);if(!done&&Object.keys(data).some(key=>key.startsWith("system.armor"))){done=true;saved.collisionContacts=[];}return result;};
  await assert.rejects(collide({type:"head-on",obstacleDm:"1"}),/may be partly applied, and its record is missing, so repeating the command would not be refused; do not repeat it/);
});

test("an interrupted collision whose saved records became unreadable asks the GM to repair them first",async()=>{
  const {car,collide}=await setup({dp:40});
  const update=car.update.bind(car);let done=false;
  car.update=async(data,options)=>{const result=await update(data,options);if(!done&&Object.keys(data).some(key=>key.startsWith("system.armor"))){done=true;saved.collisionContacts=[{key:"broken"}];}return result;};
  await assert.rejects(collide({type:"head-on",obstacleDm:"1"}),/may be partly applied, and the saved collision records cannot be read, so repeating the command would not be refused; repair or remove the malformed contact record before resolving anything else, and do not repeat this collision/);
});

test("oil added far from the counter during the control roll does not interrupt the collision",async()=>{
  const {car,collide}=await setup({dp:40});
  const Previous=globalThis.Roll;let placed=false;
  globalThis.Roll=class extends Previous{async evaluate(){await super.evaluate();if(this.formula==="1d6"&&!placed){placed=true;roadDrawing({x:1500,y:1500,rotation:0,shape:{width:150,height:200},flags:{"ballistic-asphalt":{hazard:{kind:"oil"}}}});}return this;}};
  car.system.handling=0;
  try{await collide({type:"head-on",obstacleDm:"1"});}finally{globalThis.Roll=Previous;}
  assert.ok(placed,"the control die was rolled");assert.deepEqual(saved.collisionContacts.map(record=>record.status),["applied"]);
});

test("removing a destroyed obstacle's tag through a Foundry-style unsetFlag is the collision's own write",async()=>{
  const {car,tree,collide}=await setup({speed:80,dp:5,dm:"2"});registerGameplay();
  const update=tree.update;
  tree.update=async function(data,options){const result=await update(data);hooks.updateRegion(this,data,options,game.user.id);return result;};
  // Like Foundry's unsetFlag, it writes through this.update (the stub merge clears the value).
  tree.unsetFlag=async function(scope,key){return this.update({[`flags.${scope}.${key}`]:undefined});};
  await collide({type:"head-on"});
  assert.equal(tree.source.flags["ballistic-asphalt"].terrain,undefined);assert.ok(car.system.speed>0);
  assert.deepEqual(saved.collisionContacts.map(record=>record.status),["applied"]);
});

test("the rule joins a signed modified roll and the spike die, then floors the sum at zero",()=>{
  const at=(damageRoll,spike)=>fixedObstacleCollision({type:"sideswipe",speed:20,weight:5000,dp:30,damageRoll,spike});
  assert.deepEqual([at(-1,0).combinedRoll,at(-1,0).damageGiven],[0,0]);
  assert.deepEqual([at(-1,3).combinedRoll,at(-1,3).damageGiven],[2,2]);
  assert.deepEqual([at(-4,3).combinedRoll,at(4,3).combinedRoll],[0,7]);
  assert.throws(()=>at(1.5,0),/Modified ram roll/);assert.throws(()=>at(1,-1),/Bumper-spike die/);
});

test("a withdrawal keeps another resolution's record for the same pair and discards this roll",async()=>{
  const {counter,collide}=await setup({dp:40});
  const set=game.settings.set;let saves=0;
  game.settings.set=async(...args)=>{await set(...args);if(++saves===1){counter.rotation=90;saved.collisionContacts=saved.collisionContacts.map(record=>({...record,operation:"another"}));}};
  try{await assert.rejects(collide({type:"head-on",obstacleDm:"1"}),/Another resolution of the collision between Car and Tree was recorded while this one was being resolved .*its roll is discarded: do not adjudicate or repeat it/);}
  finally{game.settings.set=set;}
  assert.deepEqual(saved.collisionContacts.map(record=>[record.operation,record.status]),[["another","applying"]]);
});

test("another writer's encounter save during the record save is caught even when it leaves the same values",async()=>{
  const {car,collide}=await setup({dp:40});registerGameplay();
  const set=game.settings.set;let saves=0;
  game.settings.set=async(scope,key,value,options)=>{await set(scope,key,value,options);if(++saves===1)hooks.updateSetting({key:"ballistic-asphalt.encounter"},{},{}, "other-user");};
  try{await assert.rejects(collide({type:"head-on",obstacleDm:"1"}),/or the encounter changed while the collision was being resolved.*No collision effects were applied/);}
  finally{game.settings.set=set;}
  assert.equal(car.system.speed,40);
});

test("the collision's own tagged encounter saves are not taken as outside edits",async()=>{
  const {car,collide}=await setup({dp:40});registerGameplay();
  const set=game.settings.set;
  game.settings.set=async(scope,key,value,options)=>{await set(scope,key,value,options);hooks.updateSetting({key:"ballistic-asphalt.encounter"},{},options,game.user.id);};
  try{await collide({type:"head-on",obstacleDm:"1"});}finally{game.settings.set=set;}
  assert.equal(car.system.speed,0);assert.deepEqual(saved.collisionContacts.map(record=>record.status),["applied"]);
});

test("an outside encounter save overlapping the record save is flagged for reconciliation, not withdrawn",async()=>{
  const {car,collide}=await setup({dp:40});registerGameplay();
  const set=game.settings.set;let saves=0;
  game.settings.set=async(scope,key,value,options)=>{if(++saves===1)hooks.updateSetting({key:"ballistic-asphalt.encounter"},{},{}, "other-user");return set(scope,key,value,options);};
  try{await assert.rejects(collide({type:"head-on",obstacleDm:"1"}),/No collision effects were applied.*Another encounter save overlapped this collision's own and may have been lost; reconcile the encounter .* Its record reads as interrupted/);}
  finally{game.settings.set=set;}
  assert.equal(saves,1,"no withdrawal save over the possibly lost change");assert.equal(car.system.speed,40);
});

test("an outside encounter save overlapping the withdrawal is flagged too",async()=>{
  const {counter,collide}=await setup({dp:40});registerGameplay();
  const set=game.settings.set;let saves=0;
  game.settings.set=async(scope,key,value,options)=>{saves++;if(saves===2)hooks.updateSetting({key:"ballistic-asphalt.encounter"},{},{}, "other-user");await set(scope,key,value,options);if(saves===1)counter.rotation=90;};
  try{await assert.rejects(collide({type:"head-on",obstacleDm:"1"}),/Another encounter save overlapped .* may have been lost/);}
  finally{game.settings.set=set;}
});

test("an update that rewrites its own argument cannot make discarded damage look saved",async()=>{
  const {car,collide}=await setup({dp:40});
  const update=car.update.bind(car);
  car.update=async(data,options)=>{for(const key of Object.keys(data))if(key.startsWith("system.armor.front"))data[key]=key.endsWith("metal")?car.system.armor.front.metal:car.system.armor.front.value;return update(data,options);};
  await assert.rejects(collide({type:"head-on",obstacleDm:"1"}),/a vehicle write while vehicle damage was applied did not save/);
});

test("another user's vehicle edit during the completion save is not reported as encounter loss",async()=>{
  const {car,collide}=await setup({dp:40});registerGameplay();
  const set=game.settings.set;let saves=0;
  game.settings.set=async(...args)=>{await set(...args);if(++saves===2)hooks.updateActor(car,{},{}, "other-user");};
  try{await collide({type:"head-on",obstacleDm:"1"});}finally{game.settings.set=set;}
  assert.deepEqual(saved.collisionContacts.map(record=>record.status),["applied"]);
});

test("an admission save that persists and then rejects counts as saved, as the encounter store confirms it",async()=>{
  const {car,collide}=await setup({dp:40});
  const set=game.settings.set;let saves=0;
  game.settings.set=async(...args)=>{await set(...args);if(++saves===1)throw new Error("Socket timeout.");};
  try{await collide({type:"head-on",obstacleDm:"1"});}
  finally{game.settings.set=set;}
  assert.equal(car.system.speed,0);assert.deepEqual(saved.collisionContacts.map(record=>record.status),["applied"]);
});

test("an encounter save queued before the completion mark lands first and is never saved over",async()=>{
  const {car,collide}=await setup({dp:40});
  const set=game.settings.set,update=car.update.bind(car);let queued=null;
  // Another command's encounter change starts while the final speed is written;
  // its save is slow, so a direct write could land between its read and its save.
  game.settings.set=async(scope,key,value,options)=>{if(!options?.["ballistic-asphalt"]?.collision)await new Promise(resolve=>setTimeout(resolve,20));return set(scope,key,value,options);};
  car.update=async(data,options)=>{const result=await update(data,options);if(!queued&&"system.speed" in data)queued=mutateEncounter(state=>{state.nightCombat=!state.nightCombat;});return result;};
  const night=saved.nightCombat;
  try{await assert.rejects(collide({type:"head-on",obstacleDm:"1"}),/The encounter changed while the collision was being applied, so its record was not updated. The collision was fully applied \(final speed 0 mph\), but its record reads as interrupted/);await queued;}
  finally{game.settings.set=set;}
  assert.equal(saved.nightCombat,!night,"the other change is kept");assert.deepEqual(saved.collisionContacts.map(record=>record.status),["applying"]);
});

test("road modifiers for the control roll come from the selected counter, not the vehicle's first one",async()=>{
  const {car,counter,collide}=await setup({dp:40});
  // A second linked counter, listed first, sits in oil far from the obstacle.
  const other=token(car,1500,1500,0);
  car.getActiveTokens=()=>[other,counter];
  roadDrawing({x:1450,y:1450,rotation:0,shape:{width:150,height:200},flags:{"ballistic-asphalt":{hazard:{kind:"oil"}}}});
  car.system.handling=3;
  await collide({type:"head-on",obstacleDm:"1"});
  assert.equal(car.system.handling,3-4,"D4 from the stop, with no oil from the unrelated counter");
});

test("an oil Drawing placed under the counter during the control roll interrupts the collision before the control write",async()=>{
  const {car,collide}=await setup({dp:40});
  const Previous=globalThis.Roll;let placed=false;
  globalThis.Roll=class extends Previous{async evaluate(){await super.evaluate();if(this.formula==="1d6"&&!placed){placed=true;roadDrawing({x:100,y:450,rotation:0,shape:{width:150,height:200},flags:{"ballistic-asphalt":{hazard:{kind:"oil"}}}});}return this;}};
  car.system.handling=0;const handling=car.system.handling;
  try{await assert.rejects(collide({type:"head-on",obstacleDm:"1"}),/changed while the control roll; nothing more was written/);}
  finally{globalThis.Roll=Previous;}
  assert.ok(placed,"the control die was rolled");
  assert.equal(car.system.handling,handling);assert.deepEqual(saved.collisionContacts.map(record=>record.status),["applying"]);
});

test("a control write that drops its crash record leaves the collision interrupted",async()=>{
  const {car,collide}=await setup({dp:40});
  car.system.handling=-6;// the control roll is lost and writes a crash record
  const update=car.update.bind(car);
  car.update=async(data,options)=>{if("system.turnState.crash" in data){const {"system.turnState.crash":_,...rest}=data;return update(rest,options);}return update(data,options);};
  await assert.rejects(collide({type:"head-on",obstacleDm:"1"}),/a vehicle write while the control roll did not save/);
  assert.equal(car.system.turnState.crash,undefined);assert.deepEqual(saved.collisionContacts.map(record=>record.status),["applying"]);
});

test("with the optional rule on, hitting a fixed object can stun the driver and makes the hazard D2 harder",async()=>{
  const get=game.settings.get;
  for(const on of [false,true]) {
    resetGameplay();const {car,collide}=await setup(),pilot=game.actors.find(actor=>actor.type==="driver"),plain=game.settings.get;
    if(on)game.settings.get=(scope,key)=>key==="ramConcussion"?true:plain(scope,key);
    const Base=globalThis.Roll;globalThis.Roll=class extends Base{async evaluate(){await super.evaluate();if(this.formula==="2d6")this.total=2;return this;}};
    const report=await collide({type:"head-on",obstacleDm:"1"});
    // A stop from 40 mph needs a 4.
    if(on){assert.match(report,/D6 hazard\. Concussion: Pilot 2d6 .* against 4, stunned for 5 phases\./);assert.equal(pilot.system.personalEffects.stunned,5);}
    else{assert.match(report,/D4 hazard\./);assert.doesNotMatch(report,/Concussion/);}
    assert.equal(car.system.speed,0);assert.equal(saved.collisionContacts[0].status,"applied");
  }
  game.settings.get=get;
});

test("legacy obstacle collision defers control loss on the Original clock",async()=>{
  resetGameplay({ruleset:"deluxe-1985"});
  const {car,collide}=await setup();
  delete saved.rules.ruleset;
  const original=structuredClone(saved.rules);
  Object.assign(saved,{turn:2,phase:2});
  car.system.handling=-6;
  await collide({type:"head-on",obstacleDm:"1"});
  assert.equal(car.system.turnState.crash?.notBefore,12);
  assert.deepEqual(saved.rules,original);
});

test("afloat control loss at a standing obstacle saves swamping and the collision stop",async()=>{
  const {car,collide}=await setup({speed:40,dp:30});
  car.system.amphibious={water:true};
  car.system.handling=-6;
  const report=await collide({type:"head-on",side:"auto",obstacleDm:"1"});
  assert.match(report,/Final speed 0 mph/);
  assert.equal(car.system.speed,0);
  assert.equal(car.system.turnState.stopStamp,5);
  assert.equal(car.system.turnState.boat.waterSpaces,1);
  assert.equal(car.system.turnState.firePenalty,-3);
  assert.equal(car.system.turnState.crash??null,null);
  assert.equal(saved.collisionContacts[0].status,"applied");
});

test("a sideswipe cannot restore speed lost to Table 5 swamping",async()=>{
  const {car,collide}=await setup({speed:40,dp:30,shape:rect(200,500,20,100)});
  car.system.amphibious={water:true};
  car.system.handling=-6;
  const report=await collide({type:"sideswipe",side:"right"});
  assert.match(report,/Final speed 30 mph/);
  assert.equal(car.system.speed,30);
  assert.equal(saved.collisionContacts[0].status,"applied");
});

test("the collision guard accepts destruction from flooding",async()=>{
  const {car,collide}=await setup({dp:30});
  car.system.amphibious={water:true};
  car.system.turnState.boat={waterSpaces:12};
  car.system.handling=-6;
  await collide({type:"head-on",side:"auto",obstacleDm:"1"});
  assert.equal(car.system.turnState.boat.sunk,true);
  assert.equal(car.system.destroyed,true);
  assert.equal(saved.collisionContacts[0].status,"applied");
});

test("an unrelated edit during the guarded boat crash still interrupts the collision",async()=>{
  const {car,collide}=await setup({dp:30});
  car.system.amphibious={water:true};
  car.system.handling=-6;
  const update=car.update.bind(car);
  car.update=async data=>{
    const result=await update(data);
    if(data["system.turnState.boat"])car.system.speed=25;
    return result;
  };
  await assert.rejects(collide({type:"head-on",side:"auto",obstacleDm:"1"}),/control roll.*interrupted/);
  assert.equal(car.system.speed,25);
  assert.equal(saved.collisionContacts[0].status,"applying");
});
