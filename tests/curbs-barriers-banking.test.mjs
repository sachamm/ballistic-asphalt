// SPDX-License-Identifier: GPL-3.0-only
// Curbs, crash barriers and banked-turn Regions (#12; Classic pp. 5, 15, 22, 62 with Sacha's rulings of
// 2026-12-24): every curb is a D3 hazard, once per phase, with no tire damage; a crash barrier can't be broken,
// gives half the crash damage and stops a head-on hit; a banked Region sets the bank for a maneuver beginning
// with the vehicle's centre in it.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {terrainRegionData,terrainEventResolver,COUNTED_KINDS} from "../module/rules/terrain-scene.mjs";
import {bankForFacing,bankAtPoint} from "../module/rules/banking.mjs";
import {evaluateTerrainContacts} from "../module/rules/terrain.mjs";
import {crashBarrierCollision,selectFixedObstacleCollision,fixedObstacleChoices,STATIONARY_VEHICLE,SIDESWIPE_SIDE_REQUIRED} from "../module/rules/fixed-obstacle-collision.mjs";
import {damageModifier} from "../module/rules/collision.mjs";
import {terrainFormData,terrainFormValues,describeTerrain,terrainRegionFormView,readTerrainForm,writeTerrainForm} from "../module/sheets/terrain-region-form.mjs";
import {phaseKey,fixedObstaclePreview} from "../module/services/gameplay.mjs";
import {resetGameplay,driver,vehicle,token,command,scene,saved,RegionDocument,mergePath} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);

const rect=(x,y,width,height)=>({type:"rectangle",x,y,width,height,anchorX:0,anchorY:0,rotation:0,gridBased:false,hole:false});
function terrainRegion(name,terrain,shapes) {
  const region=new RegionDocument();
  region.name=name;region.documentName="Region";
  Object.assign(region.source,{name,shapes,flags:{"ballistic-asphalt":{terrain}}});
  region.update=async update=>{for(const [path,value]of Object.entries(update))mergePath(region.source,path,value);return region;};
  region.unsetFlag=async(scope,key)=>{delete region.source.flags?.[scope]?.[key];return region;};
  scene.regions.push(region);return region;
}
// The car's counter covers x 150-200 px, y 500-600 px (100 px per inch); facing 0 it moves up the map (-y).
async function moving({speed=10,handling=3,rotation=0,bank="flat"}={}) {
  const pilot=driver("Pilot"),car=vehicle("Car",pilot);game.actors.push(pilot,car);car.system.speed=speed;
  car.system.conditions={surface:"paved",weather:"dry",bank};car.system.handlingClass=handling;car.system.handling=handling;
  const counter=token(car,150,500,rotation);canvas.scene=scene;await command("start");
  return {car,counter,move:(payload={})=>command("move",car,{kind:"straight",distance:1,tokenUuid:counter.uuid,phase:phaseKey(saved),...payload})};
}

// --- Curbs ---

test("a curb tag keeps only its kind, and counts once per phase like the other obstacles",()=>{
  assert.deepEqual(terrainRegionData({kind:"curb",dp:5,difficulty:1}),{kind:"curb"});
  assert.ok(COUNTED_KINDS.includes("curb"));
  const contact={id:"kerb",kind:"curb",region:{name:"Kerb"}},pose={x:0,y:0,rotation:0};
  const resolver=terrainEventResolver({speed:30});
  const event=resolver.next({contact,first:true,index:1,pose});
  // A D3 hazard and no tire roll.
  assert.deepEqual(event.steps.map(({type,difficulty})=>({type,difficulty})),[{type:"hazard",difficulty:3}]);
  assert.equal(event.halts,false);assert.deepEqual(event.counted,["kerb"]);
  // A second entry in the same move, or one in a later move that phase, does nothing.
  assert.equal(resolver.next({contact,first:false,index:3,pose}),null);
  assert.equal(terrainEventResolver({speed:30,countedThisPhase:["kerb"]}).next({contact,first:true,index:1,pose}),null);
});

test("the contact summary lists a curb entered as a D3 hazard, apart from obstacles",()=>{
  const contact=kind=>({id:kind,kind,entered:true,entries:1,startedInside:false,endedInside:false,contactAfterStart:true});
  const summary=evaluateTerrainContacts([contact("curb"),contact("obstacle")],{speed:30});
  assert.deepEqual(summary.curbsEntered,[{id:"curb",hazard:3,entries:1}]);
  assert.deepEqual(summary.obstaclesEntered,[{id:"obstacle",hazard:3,entries:1}]);
  assert.deepEqual(evaluateTerrainContacts([{...contact("curb"),entered:false}],{speed:30}).curbsEntered,[]);
});

test("crossing a curb is a D3 hazard with no tire damage, in either direction, once per phase",async()=>{
  const {car,move}=await moving();
  const tires=car.system.tires.map(tire=>tire.value);
  terrainRegion("Kerb",{kind:"curb"},[rect(0,470,600,10)]);
  const report=await move({distance:0.5});
  assert.match(report,/Car, Kerb \(curb\): D3 hazard; handling 0; /);
  assert.doesNotMatch(report,/tire \d/);
  assert.equal(car.system.handling,0);assert.deepEqual(car.system.tires.map(tire=>tire.value),tires);
  assert.deepEqual(car.system.turnState.terrainCounted.ids,[scene.regions.at(-1).id]);
  // The rest of the phase's movement, still over the curb, does not count it again.
  assert.doesNotMatch(await move({distance:0.5}),/Kerb/);
  assert.equal(car.system.handling,0);
  // The other way: a car facing down the map crosses a curb below it.
  resetGameplay();
  const back=await moving({rotation:180});
  terrainRegion("Kerb",{kind:"curb"},[rect(0,620,600,10)]);
  assert.match(await back.move(),/Car, Kerb \(curb\): D3 hazard; handling 0; /);
});

// --- Crash barriers ---

test("a crash barrier tag has no DP; the collision gives half the crash damage, rounded down, and the barrier none",()=>{
  assert.deepEqual(terrainRegionData({kind:"crashBarrier",dp:40}),{kind:"crashBarrier"});
  // 3d6 rolled 9 at 40 mph by a DM 1 car: 9 crash damage, 4 taken; a head-on hit stops it dead.
  const headOn=crashBarrierCollision({type:"head-on",speed:40,weight:5000,damageRoll:9});
  assert.deepEqual([headOn.collisionSpeed,headOn.dice.count,headOn.damageGiven,headOn.vehicleDamage,headOn.objectDamage,headOn.remainingDp,headOn.destroyed,headOn.stopped,headOn.slides,headOn.finalSpeed,headOn.hazard],[40,3,9,4,0,null,false,true,false,0,4]);
  // The halving comes after the vehicle's damage modifier: 14 x 2/3 = 9, then 4.
  const small=crashBarrierCollision({type:"head-on",speed:40,weight:3000,damageRoll:14});
  assert.equal(small.dm,2/3);assert.equal(small.damageGiven,9);assert.equal(small.vehicleDamage,4);
  const truck=crashBarrierCollision({type:"head-on",speed:40,weight:12000,damageRoll:7});
  assert.equal(truck.vehicleDamage,Math.floor(Math.floor(7*damageModifier(12000))/2));
  // A sideswipe is at Swipe-Speed, keeps the vehicle's speed and slides along the barrier.
  const swipe=crashBarrierCollision({type:"sideswipe",speed:50,weight:5000,damageRoll:3});
  assert.deepEqual([swipe.collisionSpeed,swipe.vehicleDamage,swipe.finalSpeed,swipe.slides,swipe.stopped,swipe.hazard],[15,1,50,true,false,2]);
  assert.equal(crashBarrierCollision({type:"head-on",speed:10,weight:5000,damageRoll:-1}).vehicleDamage,0);
  assert.throws(()=>crashBarrierCollision({type:"head-on",speed:0,weight:5000}),{message:STATIONARY_VEHICLE});
  // No obstacle DM is asked for: the barrier never breaks, so there is no speed after a breach.
  assert.deepEqual(selectFixedObstacleCollision({type:"head-on"},{speed:30,unbreakable:true}),{type:"head-on",side:"front",derived:["side"],obstacleDm:null,obstacleDmLabel:null});
  assert.throws(()=>selectFixedObstacleCollision({type:"sideswipe"},{speed:30,unbreakable:true}),{message:SIDESWIPE_SIDE_REQUIRED});
  const choices=fixedObstacleChoices([{id:"b",name:"Armco",shapes:[rect(0,0,10,10)],terrain:{kind:"crashBarrier"}},{id:"t",name:"Tree",shapes:[rect(0,0,10,10)],terrain:{kind:"fixedObstacle",dp:20}}]);
  assert.deepEqual(choices.options,[{value:"b",label:"Armco (crash barrier, does not break)",unbreakable:true},{value:"t",label:"Tree (20 DP)"}]);
});

async function atBarrier({speed=40,shape=rect(160,480,30,20)}={}) {
  const pilot=driver("Pilot"),car=vehicle("Car",pilot);game.actors.push(pilot,car);
  const counter=token(car,150,500,0),barrier=terrainRegion("Armco",{kind:"crashBarrier"},[shape]);
  canvas.scene=scene;await command("start");car.system.speed=speed;car.system.handling=6;
  const collide=payload=>command("obstacleCollision",car,{tokenUuid:counter.uuid,regionId:barrier.id,phase:phaseKey(saved),...payload});
  return {car,counter,barrier,collide};
}

test("a head-on hit on a crash barrier stops the car dead with half the damage and leaves the barrier as it was",async()=>{
  const {car,barrier,collide}=await atBarrier(),front=car.system.armor.front.value,tag=JSON.stringify(barrier.source.flags);
  const report=await collide({type:"head-on",side:"auto"});
  const full=Math.floor(9*damageModifier(Number(/Mass input (\d+) lb/.exec(report)[1]))),half=Math.floor(full/2);
  assert.ok(half>0&&half<full);
  assert.match(report,/^Car, head-on with Armco \(crash barrier\): 40 mph impact on the front \(leading face\); impact 3d6 \[3, 3, 3\] = 9; /);
  assert.match(report,new RegExp(`${half} damage taken, half the ${full} of its crash damage, rounded down \\(the barrier does not break\\)\\. The vehicle stops dead against the barrier\\. Final speed 0 mph, D4 hazard\\.`));
  assert.equal(car.system.speed,0);assert.equal(car.system.armor.front.value,front-half);
  assert.equal(JSON.stringify(barrier.source.flags),tag);
  assert.deepEqual(saved.collisionContacts.map(record=>[record.kind,record.region,record.status]),[["fixedObstacle",barrier.id,"applied"]]);
  // Staying against it is not a new collision.
  await assert.rejects(collide({type:"head-on",side:"auto"}),/Continued contact is not a new collision/);
});

test("a sideswipe on a crash barrier keeps the car's speed and slides along it",async()=>{
  // The barrier runs along the counter's right side (x = 200 px).
  const {car,barrier,collide}=await atBarrier({shape:rect(200,500,20,100)}),tag=JSON.stringify(barrier.source.flags);
  await assert.rejects(collide({type:"sideswipe"}),{message:SIDESWIPE_SIDE_REQUIRED});
  const report=await collide({type:"sideswipe",side:"right"});
  assert.match(report,/^Car, sideswipe with Armco \(crash barrier\): 10 mph impact on the right; impact 1d6-2 \[3\] = 1; 0 damage taken, half the \d of its crash damage, rounded down/);
  assert.match(report,/The vehicle finishes the phase sliding along the barrier\. Final speed 40 mph, D1 hazard\./);
  assert.equal(car.system.speed,40);assert.equal(JSON.stringify(barrier.source.flags),tag);
});

test("the collision preview for a crash barrier needs no DM and says the damage is halved",async()=>{
  const {car,counter,barrier}=await atBarrier();
  const preview=selection=>fixedObstaclePreview(car,{tokenUuid:counter.uuid,mode:"obstacle",regionId:barrier.id,...selection});
  assert.deepEqual(preview({type:"head-on",side:"auto"}),{ready:true,text:"Ready: head-on collision with Armco (crash barrier, does not break) on the front facing at 40 mph; impact damage 3d6, rolled when resolved, halved."});
  // The sideswipe still needs its side, with the command's own refusal.
  assert.deepEqual(preview({type:"sideswipe"}),{ready:false,text:SIDESWIPE_SIDE_REQUIRED});
  assert.equal(preview({type:"sideswipe",side:"left"}).ready,true);
});

test("bumper spikes are not rolled against a crash barrier, so they add nothing to the halved damage",async()=>{
  const {car,collide}=await atBarrier();
  await car.createEmbeddedDocuments("Item",[{type:"equipment",name:"Spikes",system:{kind:"bumperSpikes",mount:"front",durability:{value:1,max:1}}}]);
  const report=await collide({type:"head-on",side:"auto"});
  assert.doesNotMatch(report,/bumper spikes|combined/);
  const full=Math.floor(9*damageModifier(Number(/Mass input (\d+) lb/.exec(report)[1])));
  assert.match(report,new RegExp(`impact 3d6 \\[3, 3, 3\\] = 9; ${Math.floor(full/2)} damage taken, half the ${full} of its crash damage`));
});

test("a move that reaches a crash barrier crashes into it there (issue #22)",async()=>{
  const {car,move}=await moving();
  terrainRegion("Armco",{kind:"crashBarrier"},[rect(0,440,600,20)]);
  const report=await move();
  assert.match(report,/Armco \(crash barrier\): contact with a crash barrier, which does not break; Car, Armco/);
  assert.match(report,/Car, head-on with Armco \(crash barrier\)/);
  assert.equal(car.system.speed,0);assert.ok(car.system.handling<3);
});

// --- Banked turns ---

test("a banked tag keeps its direction and whether it is steep",()=>{
  assert.deepEqual(terrainRegionData({kind:"banked",direction:90,steep:true,dp:3}),{kind:"banked",direction:90,steep:true});
  assert.deepEqual(terrainRegionData({kind:"banked",direction:360}),{kind:"banked",direction:0,steep:false});
  assert.throws(()=>terrainRegionData({kind:"banked"}),/Bank direction/);
  assert.throws(()=>terrainRegionData({kind:"banked",direction:400}),/Bank direction/);
  assert.throws(()=>terrainRegionData({kind:"banked",direction:90,steep:"yes"}),/Steep bank/);
});

test("the inside is to the car's left or right from the marked direction; facing along the slope counts as flat",()=>{
  const east={direction:90,steep:false};
  // Inside to the east: a car facing up the map has it on its right, one facing down the map on its left.
  assert.equal(bankForFacing(east,0),"right");assert.equal(bankForFacing(east,180),"left");
  assert.equal(bankForFacing({direction:90,steep:true},0),"steepRight");assert.equal(bankForFacing({direction:90,steep:true},180),"steepLeft");
  // Facing the inside, or directly away from it, the car is driving down or up the slope.
  assert.equal(bankForFacing(east,90),"flat");assert.equal(bankForFacing(east,270),"flat");
  // Within 45 degrees of either counts as flat; just outside it does not.
  assert.equal(bankForFacing(east,45),"flat");assert.equal(bankForFacing(east,135),"flat");
  assert.equal(bankForFacing(east,44),"right");assert.equal(bankForFacing(east,136),"left");
  assert.equal(bankForFacing(east,225),"flat");assert.equal(bankForFacing(east,315),"flat");
  assert.equal(bankForFacing(east,224),"left");assert.equal(bankForFacing(east,316),"right");
  // Rotations outside 0-360 read the same.
  assert.equal(bankForFacing(east,-180),"left");assert.equal(bankForFacing({direction:10,steep:false},280),"right");
});

test("the bank is read under the counter's centre; Regions there that disagree are left to the GM",()=>{
  const box=(id,direction,steep,x,y,size=2)=>({id,name:id,kind:"banked",direction,steep,points:[{x,y},{x:x+size,y},{x:x+size,y:y+size},{x,y:y+size}]});
  const pose={x:1,y:1,rotation:0};
  assert.equal(bankAtPoint([],pose),null);
  assert.equal(bankAtPoint([box("far",90,false,5,5)],pose),null);
  assert.deepEqual(bankAtPoint([box("curve",90,true,0,0)],pose),{bank:"steepRight",conflict:false,regions:[{id:"curve",name:"curve"}]});
  // Two Regions marked the same way agree.
  assert.equal(bankAtPoint([box("a",90,false,0,0),box("b",90,false,0.5,0.5)],pose).bank,"right");
  assert.deepEqual(bankAtPoint([box("a",90,false,0,0),box("b",180,false,0.5,0.5)],pose),{bank:null,conflict:true,regions:[{id:"a",name:"a"},{id:"b",name:"b"}]});
  assert.equal(bankAtPoint([box("a",90,false,0,0),box("b",90,true,0.5,0.5)],pose).conflict,true);
  // A Region listed twice is named once.
  const twice=box("curve",90,false,0,0);
  assert.deepEqual(bankAtPoint([twice,twice],pose).regions,[{id:"curve",name:"curve"}]);
});

test("a bend in a banked Region is a level easier toward the inside and a level harder away from it",async()=>{
  // Inside to the east. Facing up the map, a right bend (positive angle) is toward the inside.
  const bend=async(angle,{rotation=0,steep=false,region=rect(0,300,600,400),bank="flat"}={})=>{
    resetGameplay();
    const {car,move}=await moving({rotation,bank});
    terrainRegion("Curve",{kind:"banked",direction:90,steep},[region]);
    const report=await move({kind:"bend",angle});
    return {report,handling:car.system.handling};
  };
  // A 15 degree bend is D1: D0 toward the inside (no handling loss), D2 away from it.
  const inward=await bend(15);
  assert.equal(inward.handling,3);assert.match(inward.report,/banked turn Curve: Inside to vehicle's right/);
  assert.equal((await bend(-15)).handling,1);
  // Steep: two levels.
  const steep=await bend(-15,{steep:true});
  assert.equal(steep.handling,0);assert.match(steep.report,/banked turn Curve: Steep, inside to right/);
  // The same Region for a car facing down the map: the inside is now on its left.
  const down=await bend(15,{rotation:180});
  assert.equal(down.handling,1);assert.match(down.report,/banked turn Curve: Inside to vehicle's left/);
  assert.equal((await bend(-15,{rotation:180})).handling,3);
  // Facing the inside the car is on the slope, not across it: level.
  const along=await bend(15,{rotation:90});
  assert.equal(along.handling,2);assert.match(along.report,/banked turn Curve: Level/);
  // The Region overrides a bank set by hand; outside it the hand-set bank applies.
  assert.equal((await bend(15,{bank:"steepLeft"})).handling,3);
  const outside=await bend(15,{bank:"steepLeft",region:rect(0,0,600,100)});
  assert.equal(outside.handling,0);assert.doesNotMatch(outside.report,/banked turn/);
});

test("the bank goes by the centre at the start of the maneuver, and disagreeing Regions fall back to the hand-set bank",async()=>{
  // The Region covers the counter's front half only: the centre (y 550 px) is outside it.
  const edge=await moving();
  terrainRegion("Curve",{kind:"banked",direction:90,steep:false},[rect(0,300,600,240)]);
  assert.doesNotMatch(await edge.move({kind:"bend",angle:-15}),/banked turn/);
  assert.equal(edge.car.system.handling,2);
  resetGameplay();
  const {car,move}=await moving({bank:"right"});
  terrainRegion("Curve",{kind:"banked",direction:90,steep:false},[rect(0,300,600,400)]);
  terrainRegion("Apron",{kind:"banked",direction:270,steep:false},[rect(0,300,600,400)]);
  const report=await move({kind:"bend",angle:15});
  assert.match(report,/banked Regions Curve, Apron under the vehicle are marked differently, so the bank set by hand \(Inside to vehicle's right\) was used; the GM rules on it/);
  assert.equal(car.system.handling,3);
  // A straight move reads no bank.
  resetGameplay();
  const straight=await moving();
  terrainRegion("Curve",{kind:"banked",direction:90,steep:true},[rect(0,300,600,400)]);
  assert.doesNotMatch(await straight.move(),/banked/);
  // Nor does a maneuver a bank does not change, such as a bootlegger.
  resetGameplay();
  const reversal=await moving({speed:30,handling:10});
  terrainRegion("Curve",{kind:"banked",direction:90,steep:true},[rect(0,300,600,400)]);
  assert.doesNotMatch(await reversal.move({kind:"bootlegger",angle:15}),/banked/);
});

// --- The GM's terrain form ---

test("the terrain form offers the three kinds, with a direction and steep box only for a banked turn",()=>{
  assert.deepEqual(terrainFormData({kind:"curb",dp:"5"}),{kind:"curb"});
  assert.deepEqual(terrainFormData({kind:"crashBarrier",dp:"5"}),{kind:"crashBarrier"});
  assert.deepEqual(terrainFormData({kind:"banked",direction:"270",steep:"on"}),{kind:"banked",direction:270,steep:true});
  assert.deepEqual(terrainFormData({kind:"banked",direction:""}),{kind:"banked",direction:undefined,steep:false});
  assert.equal(terrainFormValues({kind:"banked",direction:270,steep:true}).direction,270);assert.equal(terrainFormValues({kind:"banked",direction:270,steep:true}).steep,true);
  assert.equal(describeTerrain({kind:"curb"}),"Curb");assert.equal(describeTerrain({kind:"crashBarrier"}),"Crash barrier (cannot be broken)");
  assert.equal(describeTerrain({kind:"banked",direction:270,steep:true}),"Banked turn, steep, inside toward 270 degrees");
  const source={shapes:[rect(0,0,100,100)],flags:{}};
  const view=terrainRegionFormView({source,isGM:true,values:{kind:"banked",direction:"",steep:false}});
  assert.equal(view.show.banked,true);assert.equal(view.show.fixedObstacle,false);
  assert.match(view.problem,/Terrain was not set: Bank direction/);
  assert.equal(terrainRegionFormView({source,isGM:true,values:{kind:"banked",direction:"90",steep:true}}).problem,"");
  // A crash barrier shows no DP input and needs none.
  const barrier=terrainRegionFormView({source,isGM:true,values:{kind:"crashBarrier",heightFeet:"3"}});
  assert.equal(barrier.problem,"");assert.equal(barrier.show.fixedObstacle,false);assert.equal(barrier.show.crashBarrier,true);
  for(const kind of ["curb","crashBarrier","banked"])assert.ok(view.options.some(option=>option.value===kind),kind);
});

test("the form's controls read and write the banked direction and steep box",()=>{
  const controls={kind:{value:"banked"},depthFeet:{value:""},widthFeet:{value:""},dp:{value:""},angle:{value:""},direction:{value:"135"},hasRamp:{checked:false},immovable:{checked:false},steep:{checked:true}};
  const root={querySelector:selector=>controls[/^\[name="(.+)"\]$/.exec(selector)[1]]??null};
  const draft=readTerrainForm(root);
  assert.equal(draft.kind,"banked");assert.equal(draft.direction,"135");assert.equal(draft.steep,true);
  assert.deepEqual(terrainFormData(draft),{kind:"banked",direction:135,steep:true});
  // Writing a draft back (after a re-render) restores both controls.
  writeTerrainForm(root,{...draft,direction:"270",steep:false});
  assert.equal(controls.direction.value,"270");assert.equal(controls.steep.checked,false);
  assert.deepEqual(readTerrainForm(root),{...draft,direction:"270",steep:false});
});

// Where this meets the arena walls of #290: one collision command, three kinds of fixed object.
test("a fixed obstacle, an arena wall and a crash barrier each go through the collision command their own way",async()=>{
  const hit=async(terrain,extra={})=>{
    resetGameplay();
    const pilot=driver("Pilot"),car=vehicle("Car",pilot);game.actors.push(pilot,car);
    const counter=token(car,150,500,0),target=terrainRegion("Thing",terrain,[rect(160,480,30,20)]);
    canvas.scene=scene;await command("start");car.system.speed=40;car.system.handling=6;
    const front=car.system.armor.front.value;
    const report=await command("obstacleCollision",car,{tokenUuid:counter.uuid,regionId:target.id,phase:phaseKey(saved),type:"head-on",side:"auto",...extra});
    const full=Math.floor(9*damageModifier(Number(/Mass input (\d+) lb/.exec(report)[1])));
    return {report,full,taken:front-car.system.armor.front.value,tag:target.source.flags["ballistic-asphalt"]?.terrain,speed:car.system.speed};
  };
  // A plain fixed obstacle takes the damage and loses that much DP.
  const tree=await hit({kind:"fixedObstacle",dp:20},{obstacleDm:"1"});
  assert.match(tree.report,/^Car, head-on with Thing: 40 mph impact/);
  assert.equal(tree.taken,tree.full);assert.deepEqual(tree.tag,{kind:"fixedObstacle",dp:20-tree.full});assert.equal(tree.speed,0);
  // An arena wall needs no DM, keeps its DP and gives the full damage back.
  const wall=await hit({kind:"fixedObstacle",dp:80,wall:"heavy"});
  assert.match(wall.report,/^Car, head-on with Thing \(heavy wall\): 40 mph impact/);
  assert.match(wall.report,/The heavy wall Thing is unharmed: damage under its 80 DP has no effect and isn't tracked/);
  assert.equal(wall.taken,wall.full);assert.deepEqual(wall.tag,{kind:"fixedObstacle",dp:80,wall:"heavy"});assert.equal(wall.speed,0);
  // A wall hit for its DP or more reports the breach, and still keeps its tag and DP.
  const thin=await hit({kind:"fixedObstacle",dp:3,wall:"low"});
  assert.match(thin.report,/^Car, head-on with Thing \(low wall\)/);assert.match(thin.report,/breach/i);
  assert.equal(thin.tag.dp,3);assert.equal(thin.tag.wall,"low");assert.equal(thin.tag.breaches.length,1);
  // A crash barrier needs no DM, has no DP and halves the damage.
  const barrier=await hit({kind:"crashBarrier"});
  assert.match(barrier.report,/^Car, head-on with Thing \(crash barrier\): 40 mph impact/);
  assert.equal(barrier.taken,Math.floor(barrier.full/2));assert.deepEqual(barrier.tag,{kind:"crashBarrier"});assert.equal(barrier.speed,0);
  assert.ok(barrier.taken<wall.taken);
  // The three are listed together for the command, each with its own label.
  const choices=fixedObstacleChoices([{id:"t",name:"Tree",shapes:[rect(0,0,10,10)],terrain:{kind:"fixedObstacle",dp:20}},{id:"w",name:"Wall",shapes:[rect(0,0,10,10)],terrain:{kind:"fixedObstacle",dp:80,wall:"heavy"}},{id:"b",name:"Armco",shapes:[rect(0,0,10,10)],terrain:{kind:"crashBarrier"}}]);
  assert.deepEqual(choices.options.map(option=>option.label),["Tree (20 DP)","Wall (heavy wall, 80 DP)","Armco (crash barrier, does not break)"]);
});

test("with Region elevations, only the fixed obstacle needs DP and wall fields",()=>{
  const source={shapes:[rect(0,0,100,100)],flags:{},elevation:{bottom:0,top:12}};
  const view=values=>terrainRegionFormView({source,isGM:true,values:{dp:"",wall:"",direction:"",...values}});
  const shown=values=>Object.entries(view(values).show).filter(([,on])=>on).map(([name])=>name);
  assert.deepEqual(shown({kind:"fixedObstacle"}),["fixedObstacle"]);
  assert.match(view({kind:"fixedObstacle"}).problem,/Fixed obstacle DP/);
  // An arena wall with no DP entered takes its printed DP, so nothing is missing.
  assert.equal(view({kind:"fixedObstacle",wall:"heavy"}).problem,"");
  assert.deepEqual(shown({kind:"crashBarrier"}),["crashBarrier"]);assert.equal(view({kind:"crashBarrier"}).problem,"");
  assert.deepEqual(shown({kind:"curb"}),["curb"]);assert.equal(view({kind:"curb"}).problem,"");
  assert.deepEqual(shown({kind:"bunker"}),[]);assert.equal(view({kind:"bunker"}).problem,"");
  assert.deepEqual(shown({kind:"banked",direction:"90"}),["banked"]);
  // A wall setting left in the draft is not carried onto a barrier, and a barrier's tag has no DP.
  assert.deepEqual(terrainFormData({kind:"crashBarrier",dp:"40",wall:"heavy"}),{kind:"crashBarrier"});
  assert.deepEqual(terrainFormData({kind:"fixedObstacle",dp:"",wall:"low"}),{kind:"fixedObstacle",dp:80,wall:"low"});
});

// --- Notes from the review of #292 ---

test("a grenade blast beside a crash barrier leaves it unchanged and reports nothing for it",async()=>{
  const {blastFixedObstacles}=await import("../module/services/grenade-obstacles.mjs");
  canvas.scene=scene;const barrier=terrainRegion("Armco",{kind:"crashBarrier"},[rect(100,100,50,50)]),tag=JSON.stringify(barrier.source.flags);
  assert.deepEqual(await blastFixedObstacles({id:"g1",type:"fragmentation",position:{x:1.25,y:0.75}},scene,4,{scale:100}),[]);
  assert.equal(JSON.stringify(barrier.source.flags),tag);
  // The same blast does reach a fixed obstacle there.
  terrainRegion("Block",{kind:"fixedObstacle",dp:10},[rect(100,100,50,50)]);
  assert.deepEqual(await blastFixedObstacles({id:"g2",type:"fragmentation",position:{x:1.25,y:0.75}},scene,4,{scale:100}),["Block: 4 structural damage, DP 10 to 6"]);
});

for(const [label,payload] of [["swerve",{kind:"swerve",angle:15}],["controlled skid",{kind:"controlledSkid",angle:15,skid:0.25}]])
  test(`a ${label} in a banked Region uses the bank: a level easier toward the inside, a level harder away from it`,async()=>{
    // Inside to the east; facing up the map, a positive angle is toward the inside.
    const run=async(angle,banked)=>{
      resetGameplay();const {car,move}=await moving({speed:30,handling:6});
      if(banked)terrainRegion("Curve",{kind:"banked",direction:90,steep:false},[rect(0,300,600,400)]);
      return {report:await move({...payload,angle}),handling:car.system.handling};
    };
    const flat=await run(15,false),inward=await run(15,true),outward=await run(-15,true);
    assert.doesNotMatch(flat.report,/banked turn/);assert.match(inward.report,/banked turn Curve: Inside to vehicle's right/);
    assert.equal(inward.handling,flat.handling+1);assert.equal(outward.handling,flat.handling-1);
    assert.equal((await run(-15,false)).handling,flat.handling);
  });

// As built: these Regions are for vehicles. A pedestrian's step onto one is an ordinary step.
for(const terrain of [{kind:"curb"},{kind:"crashBarrier"},{kind:"banked",direction:90,steep:false}])
  test(`a pedestrian stepping onto a ${terrain.kind} Region takes an ordinary step, with no hazard, stop or refusal`,async()=>{
    const walker=driver("Walker");walker.system.pedestrian={pace:"run"};game.actors.push(walker);
    const counter=token(walker,100,400,0);canvas.scene=scene;await command("start");
    terrainRegion("Marked",terrain,[rect(counter.x+25,counter.y-100,50,300)]);const x=counter.x;
    assert.equal(await command("movePedestrian",walker,{dx:1,dy:0}),"Walker: moved one quarter-inch square; 0.25/0.25 this phase.");
    assert.equal(counter.x,x+25);assert.equal(walker.system.pedestrian.prone,false);assert.equal(walker.system.pedestrian.cover??null,null);
  });
