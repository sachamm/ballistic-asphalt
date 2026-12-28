// SPDX-License-Identifier: GPL-3.0-only
// Vehicles hitting pedestrians (Classic p. 45) and what blades, brushcutters and bumper spikes add (pp. 53, 57; #15).
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {pedestrianCollision,pedestrianImpact,pedestrianImpactSpeed} from "../module/rules/pedestrian-collision.mjs";
import {encounter,collisionPreview,previewMove,movementPreviewFeedback,phaseKey} from "../module/services/gameplay.mjs";
import {fallStartRecord} from "../module/rules/falls.mjs";
import {previewReadout} from "../module/sheets/tactical-bar-inputs.mjs";
import {resetGameplay,driver,vehicle,token,command,scene,gm,owner,gmNotices} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);

const base={type:"t-bone",speed:30,vehicleDm:1,damageRoll:10};
test("the person takes the roll times the vehicle's modifier, the vehicle a fifth of it, each rounded down",()=>{
  const {personDamage,vehicleDamage,speed,dice}=pedestrianCollision(base);
  assert.deepEqual([personDamage,vehicleDamage,speed,dice],[10,2,30,{count:1,modifier:0}]);
  for(let roll=0;roll<=600;roll++)for(const [dm,top,bottom] of [[1/3,1,3],[2/3,2,3],[1,1,1],[2,2,1]]) {
    const out=pedestrianCollision({...base,vehicleDm:dm,damageRoll:roll});
    assert.equal(out.personDamage,Math.floor(roll*top/bottom));assert.equal(out.vehicleDamage,Math.floor(roll/5));
  }
});
test("the spike die alone is doubled; blades and brushcutter add 2 each, unscaled; a ramplate doubles and halves",()=>{
  const small={...base,vehicleDm:1/3,damageRoll:4};
  assert.equal(pedestrianCollision({...small,spike:4}).personDamage,4);
  assert.equal(pedestrianCollision({...small,spike:4}).vehicleDamage,0);
  assert.equal(pedestrianCollision({...small,blades:true}).personDamage,3);
  assert.equal(pedestrianCollision({...small,blades:true,brushcutter:true}).personDamage,5);
  assert.deepEqual([pedestrianCollision({...base,ramplate:true}).personDamage,pedestrianCollision({...base,ramplate:true}).vehicleDamage],[20,1]);
  assert.equal(pedestrianCollision({...base,speed:0,damageRoll:0,blades:true}).personDamage,0);
});
test("the face that leads rams; a face that slides past brushes at a quarter of the speed",()=>{
  const car={pose:{x:0,y:0,rotation:0},length:1,width:0.5},at=(x,y)=>({pose:{x,y,rotation:0},length:0.24,width:0.24});
  assert.deepEqual(pedestrianImpact(car,at(0,-0.6),0),{face:"front",type:"t-bone"});
  assert.deepEqual(pedestrianImpact(car,at(0.36,0),0),{face:"right",type:"sideswipe"});
  // Sliding sideways, the leading side is the one that rams (p. 18); reversing, the rear.
  assert.deepEqual(pedestrianImpact(car,at(0.36,0),90),{face:"right",type:"t-bone"});
  assert.deepEqual(pedestrianImpact(car,at(0,0.6),180),{face:"rear",type:"t-bone"});
  assert.equal(pedestrianImpact(car,at(2,2),0),null);
  assert.deepEqual([pedestrianImpactSpeed("sideswipe",60),pedestrianImpactSpeed("sideswipe",25),pedestrianImpactSpeed("t-bone",25)],[15,10,25]);
});

// A car driving north from (2.25, 5.5) in.; the pedestrian's square is centred at the given inches.
async function meeting({speed=60,x=2.375,y=4.375,presets=[],body=null,hidden=false}={}) {
  const p=driver("Pilot"),ped=driver("Walker"),car=vehicle("Car",p);
  ped.system.pedestrian={pace:"stationary"};ped.system.bodyArmor={value:6,max:6};ped.system.health={value:30,max:30};
  if(body)Object.assign(car.system.design,body);
  for(const preset of presets)if(typeof preset==="string")await command("preset",car,{preset});else await car.createEmbeddedDocuments("Item",[structuredClone(preset)]);
  car.system.speed=speed;game.actors.push(p,ped,car);
  const source=token(car,200,500,0),walker=token(ped,x*100-12.5,y*100-12.5,0);walker.width=0.25;walker.height=0.25;walker.hidden=hidden;
  canvas.scene=scene;await command("start");
  return {p,car,ped,source,walker,go:(distance=1)=>command("move",car,{kind:"straight",distance})};
}
async function withDice(values,run) {
  const Base=globalThis.Roll,asked=[];
  globalThis.Roll=class extends Base {async evaluate(){asked.push(this.formula);const next=values.shift();await super.evaluate();if(next!==undefined)this.total=next;return this;}};
  try{return [await run(),asked];}finally{globalThis.Roll=Base;}
}

test("a move into a pedestrian hurts both at once, with a D3 hazard and no speed change",async()=>{
  const {car,ped,go,source}=await meeting(),handling=car.system.handling,front=car.system.armor.front.value;
  const report=await go();
  // 60 mph rolls 7d6 (the fixture's total); body armor does not stop a collision (p. 46).
  const hurt=30-ped.system.health.value;
  assert.match(report,/Car hits Walker: t-bone on the front at 60 mph, 7d6/);assert.match(report,/D3 hazard/);
  assert.ok(hurt>0);assert.equal(ped.system.bodyArmor.value,6);
  assert.equal(car.system.speed,60);assert.notEqual(car.system.handling,handling);assert.ok(car.system.armor.front.value<=front);
  assert.deepEqual(encounter().pending,[]);assert.equal(encounter().collisionContacts.length,1);assert.equal(encounter().collisionContacts[0].status,"applied");
  assert.equal(source.y,400);
  // Driving on through the same person is continued contact.
  assert.doesNotMatch(await go(),/hits Walker/);assert.equal(30-ped.system.health.value,hurt);
});
test("passing in the next square is not a collision",async()=>{
  const {ped,go}=await meeting({x:2.625});
  assert.doesNotMatch(await go(),/Walker/);assert.equal(ped.system.health.value,30);assert.deepEqual(encounter().collisionContacts??[],[]);
});
test("a covered or already touching pedestrian is reported and not hit; a dead one is ignored",async()=>{
  let f=await meeting();f.ped.system.pedestrian.cover="safe";
  assert.match(await f.go(),/pedestrian in cover; not applied/);assert.equal(f.ped.system.health.value,30);
  resetGameplay();f=await meeting({y:5.375});
  assert.match(await f.go(),/already touching as the move began/);assert.equal(f.ped.system.health.value,30);
  resetGameplay();f=await meeting();f.ped.system.medical={dead:true};
  assert.doesNotMatch(await f.go(),/Walker/);
});
test("blades add 2 and are not counted again as a passing strike",async()=>{
  const plain=await meeting({speed:10});await withDice([4],()=>plain.go());const without=30-plain.ped.system.health.value;
  resetGameplay();const f=await meeting({speed:10,presets:["bodyBlades"]});
  const [report]=await withDice([4],()=>f.go());
  assert.match(report,/body blades \+2/);assert.equal(30-f.ped.system.health.value,without+2);
  await assert.rejects(command("cycleBladePass",f.car,{targetUuid:f.walker.uuid}),/hit this pedestrian/);
});
test("a brushcutter adds 2 at the front only; imitation blades add nothing",async()=>{
  let f=await meeting({speed:10,presets:["brushcutter","fakeBlades"]});
  let [report]=await withDice([4],()=>f.go());assert.match(report,/brushcutter \+2/);assert.doesNotMatch(report,/blades/);
  resetGameplay();f=await meeting({speed:-10,y:6.375,presets:["brushcutter"]});
  [report]=await withDice([4],()=>f.go());assert.match(report,/on the rear/);assert.doesNotMatch(report,/brushcutter/);
});
test("bumper spikes roll one more die, doubled",async()=>{
  const g=await meeting({speed:20,presets:["bumperSpikesFront"]});
  const spikes=g.car.items.find(item=>item.system.kind==="bumperSpikes");assert.equal(spikes.system.mount,"front");
  const [report,asked]=await withDice([3,5],()=>g.go());
  assert.deepEqual(asked.slice(0,2),["1d6","1d6"]);assert.match(report,/bumper spikes 1d6.* = 5, doubled/);assert.ok(30-g.ped.system.health.value>=8);
});
test("a failed save applies nothing and tells the GM; an interrupted hit finishes at phase end, once",async()=>{
  const f=await meeting(),notices=gmNotices(),set=game.settings.set;
  game.settings.set=async(scope,key,value)=>{if(value?.collisionContacts?.length)throw new Error("offline");return set.call(game.settings,scope,key,value);};
  await assert.rejects(f.go(),/could not be recorded .*nothing of it was applied/);game.settings.set=set;
  assert.equal(f.ped.system.health.value,30);assert.deepEqual(encounter().pending,[]);assert.ok(notices);
  resetGameplay();const g=await meeting(),update=g.ped.update;let failed=false;
  g.ped.update=async function(change){if(!failed&&Object.keys(change).some(path=>path.startsWith("system.health"))){failed=true;throw new Error("offline");}return update.call(this,change);};
  await assert.rejects(g.go(),/interrupted .*resolves at phase end/);assert.equal(failed,true);
  assert.equal(g.ped.system.health.value,30);assert.equal(encounter().pending.length,2);
  await command("skipMovement",g.car);await command("next");
  const hurt=30-g.ped.system.health.value;assert.ok(hurt>0);assert.deepEqual(encounter().pending,[]);
  await command("skipMovement",g.car).catch(()=>{});await command("next");assert.equal(30-g.ped.system.health.value,hurt);
});
test("crash movement hits people: a skid with the hazard, a roll without",async()=>{
  let f=await meeting({speed:40});
  f.car.system.turnState.crash={kind:"skid",total:1,distance:1,deceleration:20,tireDamage:"0",firePenalty:null,followup:0,travelHeading:0,direction:1};
  let report=await command("crash",f.car,{tokenUuid:f.source.uuid});
  // The impact is at the speed the skid began with.
  assert.match(report,/hits Walker: t-bone on the front at 40 mph.*D3 hazard/);assert.equal(f.car.system.speed,20);
  resetGameplay();f=await meeting({speed:20});
  f.car.system.turnState.crash={kind:"roll",total:11,direction:1,travelHeading:0,damage:"1d6",firePenalty:null};
  report=await command("crash",f.car,{tokenUuid:f.source.uuid});
  assert.match(report,/hits Walker: t-bone on the \w+ at 20 mph/);assert.doesNotMatch(report,/D3 hazard/);
});
test("the move preview names who it would hit, a hidden counter only to the GM",async()=>{
  const f=await meeting({hidden:true}),seen=[];
  globalThis.PIXI={Graphics:class {lineStyle(){}beginFill(){}drawPolygon(){}endFill(){}destroy(){}}};canvas.controls={addChild(){}};
  for(const user of [gm,owner]) {
    await previewMove(f.car,{kind:"straight",distance:1,phase:phaseKey(encounter()),tokenUuid:f.source.uuid},user);
    seen.push(previewReadout({ok:true,...movementPreviewFeedback(f.car.uuid)}).notes.join());
  }
  assert.match(seen[0],/Person in the path: \w+/);assert.equal(seen[1],"");
});
test("the GM's collision control previews and resolves a pedestrian, once",async()=>{
  const f=await meeting({y:4.9}),payload={tokenUuid:f.source.uuid,targetUuid:f.walker.uuid,type:"auto",sideA:"auto",sideB:"auto",opposite:"auto"};
  assert.match(collisionPreview(f.car,payload).text,/^Ready: Car hits Walker, a pedestrian: t-bone on the front facing at 60 mph; 7d6/);
  assert.match(collisionPreview(f.car,{...payload,type:"head-on"}).text,/no facing/);
  assert.match(await command("collision",f.car,payload),/Car hits Walker/);assert.ok(f.ped.system.health.value<30);
  await assert.rejects(command("collision",f.car,payload),/already hit Walker/);
});
test("a loss of control on the hazard stops the move's automation before the next person",async()=>{
  const f=await meeting({y:4.875}),second=driver("Second");second.system.pedestrian={pace:"stationary"};second.system.health={value:30,max:30};
  game.actors.push(second);const other=token(second,225,425,0);other.width=0.25;other.height=0.25;encounter();
  await game.settings.set("ballistic-asphalt","encounter",{...encounter(),participants:[...encounter().participants,second.uuid]});
  f.car.system.handling=-6;
  const [report]=await withDice([6,1,4,4,4],()=>f.go());
  assert.match(report,/Second: hit after loss of control on hitting Walker; not applied/);assert.equal(second.system.health.value,30);assert.ok(f.car.system.turnState.crash);
});
test("the hazard needs no able driver",async()=>{
  const f=await meeting();f.p.system.health.value=1;f.car.system.driverId=f.p.id;
  assert.match(await f.go(),/D3 hazard/);assert.notEqual(f.car.system.handling,3);
});
test("a sideways stop hits at the speed left where it struck, a bootlegger at 15 mph on its leading side",async()=>{
  for(const [kind,speed,expected] of [["tStop",40,/on the left at (35|30|25) mph/],["bootlegger",30,/ at 15 mph/]]) {
    resetGameplay();const f=await meeting({speed,y:4.7,x:2.125});
    f.source.rotation=90;
    f.car.system.turnState={...f.car.system.turnState,phase:phaseKey(encounter()),spent:0,special:{kind,direction:1,lost:0,notBefore:0,difficulty:3,controlDifficulty:3,crashModifier:0,travelHeading:0,initialSpeed:speed}};
    const report=await command("continueSpecial",f.car,{tokenUuid:f.source.uuid});
    assert.match(report,/hits Walker/,kind);assert.match(report,expected,kind);
  }
});
test("a ram roll below zero counts as none: the hazard and the blades' 2 still apply",async()=>{
  const f=await meeting({speed:5,y:4.875,presets:["bodyBlades"]}),before=f.car.system.handling;
  f.car.system.speed=10;const [report]=await withDice([-1],()=>f.go());
  assert.match(report,/2 damage to Walker, 0 to the vehicle; D3 hazard/);assert.equal(f.ped.system.health.value,28);assert.notEqual(f.car.system.handling,before);
});
test("impact armor halves the damage; the GM's facing sets the type",async()=>{
  const plain=await meeting();await withDice([20],()=>plain.go());const full=30-plain.ped.system.health.value;
  resetGameplay();const f=await meeting();f.ped.system.bodyArmorType="impact";await withDice([20],()=>f.go());
  const taken=30-f.ped.system.health.value+6-f.ped.system.bodyArmor.value;assert.ok(taken>0&&taken<=Math.ceil(full/2),`${taken} of ${full}`);
  resetGameplay();const g=await meeting({y:4.9}),pick=sideA=>collisionPreview(g.car,{tokenUuid:g.source.uuid,targetUuid:g.walker.uuid,type:"auto",sideA}).text;
  assert.match(pick("right"),/sideswipe on the right/);assert.match(pick("front"),/t-bone on the front/);
});
test("blades already used in a passing strike this phase add nothing to a later hit",async()=>{
  const f=await meeting({x:2.625,presets:["bodyBlades"]});
  await f.go();await f.go();f.walker.y=f.source.y+25;
  assert.match(await command("cycleBladePass",f.car,{targetUuid:f.walker.uuid}),/body blades/);
  f.walker.x=237.5;f.walker.y=f.source.y+25;
  const text=collisionPreview(f.car,{tokenUuid:f.source.uuid,targetUuid:f.walker.uuid,type:"auto",sideA:"front"}).text;
  assert.match(text,/^Ready/);assert.doesNotMatch(text,/body blades/);
});
test("a falling vehicle passes over people it is still above",async()=>{
  const f=await meeting();f.car.system.turnState.falling=fallStartRecord({heightInches:1,speed:60,at:{turn:1,phase:1},id:"fall"});
  const report=await f.go();assert.doesNotMatch(report,/Walker/);assert.equal(f.ped.system.health.value,30);
});

test("a pedestrian contact leaves a vehicle stuck on its edge",async()=>{
  const {car,source,walker}=await meeting({y:4.9,speed:0});
  const wheels={scene:"scene",off:["front-left","front-right","rear-left"].map(corner=>({corner,edge:"w1"})),stuck:true};
  car.system.turnState.edgeWheels=structuredClone(wheels);
  const hit=()=>command("collision",car,{tokenUuid:source.uuid,targetUuid:walker.uuid,type:"auto",sideA:"auto",sideB:"auto",opposite:"auto"});
  await assert.rejects(hit(),/stationary vehicle/);
  assert.deepEqual(car.system.turnState.edgeWheels,wheels);
  car.system.speed=10;
  const report=await hit();
  assert.doesNotMatch(report,/off the edge|checks the fall/);
  assert.equal(car.system.turnState.airborne??null,null);
  assert.deepEqual(car.system.turnState.edgeWheels,wheels);
});
