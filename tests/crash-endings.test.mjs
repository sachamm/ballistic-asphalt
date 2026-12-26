// SPDX-License-Identifier: GPL-3.0-only
// Classic p. 18: spinouts and rolls end, and what the vehicle can do afterwards.
import assert from "node:assert/strict";
import {test,beforeEach} from "node:test";
import {saved,scene,driver,vehicle,token,command,phases,resetGameplay} from "./support/gameplay-fixture.mjs";
import {rolledSide,rollEnding,spinRecovery,spinFacing,spinTurn,reverseLimit} from "../module/rules/crash-endings.mjs";
import {vehicleSpeedBlocker} from "../module/rules/movement-readiness.mjs";
import {edgeLandingSummary} from "../module/sheets/edge-status.mjs";
import {turnIntoSkid,turnIntoSkidPreview} from "../module/rules/special-movement.mjs";

beforeEach(resetGameplay);
const corners=(...names)=>names.map(corner=>({corner,value:3})),four=corners("front-left","front-right","rear-left","rear-right");

test("quarter-rolls give the side the vehicle lies on",()=>{
  assert.deepEqual([0,1,2,3,4,5].map(n=>rolledSide(n,1)),["wheels","right side","roof","left side","wheels","right side"]);
  assert.deepEqual([1,2,3].map(n=>rolledSide(n,-1)),["left side","roof","right side"]);
});

test("only a car or trike on its wheels with three good corners drives on",()=>{
  const end=(changes={})=>rollEnding({family:"car",quarters:4,direction:1,tires:four,...changes});
  assert.deepEqual(end(),{side:"wheels",drivable:true});assert.equal(end({quarters:0}),null);
  assert.equal(end({quarters:2}).drivable,false);assert.equal(end({tires:four.slice(1)}).drivable,true);
  assert.equal(end({tires:four.slice(2)}).drivable,false);assert.equal(end({tires:[...four.slice(2),{corner:"front-left",value:0},{corner:"front-right",value:2,wheelLost:true}]}).drivable,false);
  assert.equal(end({family:"trike",tires:corners("front","rear-left","rear-right")}).drivable,true);
  assert.equal(end({family:"cycle",tires:corners("front","rear")}).drivable,false);
  // Paired tires on one corner count once.
  assert.equal(end({tires:corners("rear-left","rear-left","rear-right","rear-right")}).drivable,false);
});

test("spin recovery rolls at handling -6, and facing goes to the nearest quarter",()=>{
  assert.equal(spinRecovery({speed:10,roll:2}).success,true);
  // 35-40 mph at -6 needs 4; 90 mph can't be held.
  assert.equal(spinRecovery({speed:40,roll:3}).success,false);assert.equal(spinRecovery({speed:40,roll:4}).success,true);assert.equal(spinRecovery({speed:90}).target,7);
  assert.deepEqual([0,44,45,90,135,136,180,270,316,360].map(angle=>spinFacing(angle,0)),["forward","forward","sideways","sideways","sideways","backward","backward","sideways","forward","forward"]);
  assert.equal(spinTurn(90,0),1);assert.equal(spinTurn(0,90),-1);assert.equal(reverseLimit("car",100),20);assert.equal(reverseLimit("cycle",100),0);
});

const d6=value=>{const Base=globalThis.Roll;globalThis.Roll=class extends Base{async evaluate(){await super.evaluate();if(this.formula==="1d6"){this.total=value;this.dice=[{results:[{result:value,active:true}]}];}return this;}};};
// A car (or cycle) spinning at 40 mph, travelling north, in phase 1.
async function crashing({kind="spin",speed=40,rotation=90,body,working=true,rollSide}={}) {
  const p=driver("Driver"),a=vehicle("Car",p);game.actors.push(p,a);if(body){a.system.design.body=body;a.system.design.wheels=2;a.system.tires=["front","rear"].map(corner=>({label:corner,corner,value:9,max:9}));}
  else a.system.tires=["front-left","front-right","rear-left","rear-right"].map(corner=>({label:corner,corner,value:9,max:9}));
  if(working)await a.createEmbeddedDocuments("Item",[{name:"Plant",type:"component",system:{kind:"plant",location:"frontPlant",durability:{value:10,max:10}}}]);a.system.power={value:100,max:100};
  const counter=token(a,1200,1200,rotation);canvas.scene=scene;await command("start");
  a.system.speed=speed;a.system.topSpeed=100;a.system.turnState.turnStartSpeed=speed;if(rollSide!=null)a.system.turnState.rollSide=rollSide;
  a.system.turnState.crash={kind,total:9,angle:90,direction:1,travelHeading:0,notBefore:0,started:true,deceleration:20,tireDamage:"0",...(kind==="roll"?{damage:"1d6"}:{}),firePenalty:null};
  return {p,a,counter,recover:()=>command("recoverSpin",a,{tokenUuid:counter.uuid}),spent:()=>{a.system.turnState.spent=99;a.system.turnState.phase=`${saved.id}:${saved.turn}:${saved.phase}`;}};
}

test("facing along its travel, a recovered vehicle drives on",async()=>{
  const f=await crashing({rotation:0});d6(4);assert.match(await f.recover(),/target 4: the spin stops and the vehicle drives on/);
  assert.equal(f.a.system.turnState.crash,null);assert.equal(f.a.system.speed,40);
  await command("move",f.a,{tokenUuid:f.counter.uuid,kind:"straight",distance:1});
});

test("a failed try leaves the spin, and only one is allowed each phase",async()=>{
  const f=await crashing();d6(3);assert.match(await f.recover(),/the spin goes on/);assert.equal(f.a.system.turnState.crash.kind,"spin");
  d6(6);await assert.rejects(f.recover(),/already tried/);
  await command("crash",f.a,{tokenUuid:f.counter.uuid});await phases(1);
  assert.match(await f.recover(),/the spin stops/);
});

test("facing backward, a recovered vehicle reverses and slows by 5 mph a turn until it is under its limit",async()=>{
  const f=await crashing({rotation:180});d6(6);assert.match(await f.recover(),/now moves in reverse/);assert.equal(f.a.system.speed,-40);
  const turns=[];for(let turn=0;turn<5;turn++){for(let phase=0;phase<5;phase++){f.spent();await phases(1);}turns.push(f.a.system.speed);}
  assert.deepEqual(turns,[-35,-30,-25,-20,-20]);
});

test("facing sideways, a recovered vehicle goes into a T-stop that keeps its direction of travel",async()=>{
  const f=await crashing();f.a.system.handling=6;d6(6);
  assert.match(await f.recover(),/T-stop at D4/);assert.equal(f.a.system.turnState.crash,null);assert.equal(f.a.system.handling,2);
  const {special}=f.a.system.turnState;assert.equal(special.kind,"tStop");assert.equal(special.travelHeading,0);assert.equal(special.initialSpeed,40);
  const y=f.counter.y;await command("continueSpecial",f.a,{tokenUuid:f.counter.uuid});assert.equal(f.a.system.speed,20);assert.ok(f.counter.y<y);assert.equal(f.counter.rotation,90);
});

test("the T-stop's own control roll can fail into a new crash",async()=>{
  const f=await crashing();f.a.system.handling=-6;d6(4);const Base=globalThis.Roll;let dice=0;
  // The recovery makes its 4; the T-stop at handling -6 then rolls a 1.
  globalThis.Roll=class extends Base{async evaluate(){await super.evaluate();if(this.formula==="1d6")this.total=dice++?1:4;return this;}};
  await f.recover();assert.equal(f.a.system.turnState.special,null);assert.ok(f.a.system.turnState.crash);assert.equal(f.a.system.turnState.crash.started,undefined);
});

for(const [name,change,reason] of [
  ["without an able driver",f=>{f.p.system.health.value=1;},/cannot act/],
  ["with a stunned driver",f=>{f.p.system.personalEffects={blind:0,stunned:5,unconscious:0,gasMild:0,gasSevere:0};},/cannot act/],
  ["after moving this phase",f=>f.spent(),/before the vehicle moves/],
  ["before the spin has begun",f=>{f.a.system.turnState.crash.started=false;},/Only a spinout under way/],
  ["for a roll",f=>{f.a.system.turnState.crash.kind="roll";},/Only a spinout under way/]
])test(`no spin recovery ${name}`,async()=>{const f=await crashing();change(f);const before=structuredClone(f.a.system);await assert.rejects(f.recover(),reason);assert.deepEqual(f.a.system,before);});

const stop=async f=>{f.a.system.speed=0;return phases(1);};
test("a spin is over when the vehicle stops, and doesn't come back",async()=>{
  const f=await crashing();assert.match(await stop(f),/Car stops spinning/);assert.equal(f.a.system.turnState.crash,null);
  await command("speed",f.a,{speed:5});assert.equal(f.a.system.speed,5);
});

test("a roll that ends on its wheels can be driven, one on its roof can't until the GM rights it",async()=>{
  let f=await crashing({kind:"roll",rollSide:4});assert.match(await stop(f),/rolling, on its wheels and drivable/);assert.equal(f.a.system.turnState.rollSide,0);await command("speed",f.a,{speed:5});
  resetGameplay();f=await crashing({kind:"roll",rollSide:2});assert.match(await stop(f),/rolling, on its roof/);
  await assert.rejects(command("speed",f.a,{speed:5}),/lies on its roof/);
  for(let phase=0;phase<6;phase++)await phases(1);
  await assert.rejects(command("speed",f.a,{speed:5}),/lies on its roof/);
  assert.match(vehicleSpeedBlocker({vehicle:f.a.system,items:f.a.items.contents,driver:f.p,vehicleUuid:f.a.uuid,state:saved}).reason,/lies on its roof/);assert.match(edgeLandingSummary(f.a.system.turnState),/lies on its roof/);
  await command("edgeLandingClear",f.a);await command("speed",f.a,{speed:5});assert.equal(f.a.system.speed,5);
});

test("a cycle can't be driven after a roll, even upright",async()=>{
  const f=await crashing({kind:"roll",rollSide:4,body:"cycleHeavy"});assert.match(await stop(f),/on its wheels but not drivable/);
  await assert.rejects(command("speed",f.a,{speed:5}),/can't be driven after its roll/);
});

test("a rolling vehicle ignores its driver and slows by 20 mph a turn, driver or not",async()=>{
  const f=await crashing({kind:"roll",working:false});await assert.rejects(command("speed",f.a,{speed:35}),/out of the driver's control/);
  f.p.system.health.value=1;for(let phase=0;phase<5;phase++){f.spent();await phases(1);}
  assert.equal(f.a.system.speed,20);
});

test("a crash ends in the same phase its scheduled speed loss stops the vehicle",async()=>{
  const f=await crashing({kind:"roll",speed:10,rollSide:4});f.a.system.turnState.deceleration={amount:10,at:1};f.spent();
  assert.match(await phases(1),/rolling, on its wheels and drivable/);assert.equal(f.a.system.speed,0);assert.equal(f.a.system.turnState.crash,null);
});

test("a blinded driver's forced T-stop is harder",async()=>{
  const f=await crashing();f.a.system.handling=6;f.p.system.personalEffects={blind:10,stunned:0,unconscious:0,gasMild:0,gasSevere:0};d6(6);
  assert.match(await f.recover(),/T-stop at D4\+3/);assert.equal(f.a.system.handling,-1);
});

// Classic p. 18 with Sacha's ruling of 2026-12-25: turning into the skid is a bend of the angle corrected.
async function slidingSideways({handling=6,rotation=90}={}) {
  const f=await crashing({rotation});f.a.system.handling=handling;d6(4);await f.recover();
  const slide=()=>command("continueSpecial",f.a,{tokenUuid:f.counter.uuid}),turn=()=>command("move",f.a,{tokenUuid:f.counter.uuid,kind:"turnIntoSkid",distance:1});
  return {...f,slide,turn};
}
test("turning into the skid breaks off a forced sideways stop at D1 for each 15 degrees",async()=>{
  const f=await slidingSideways();
  await assert.rejects(f.turn(),/Only one maneuver/,"the stop itself is this phase's maneuver");
  await f.slide();assert.equal(f.a.system.speed,20);await assert.rejects(f.turn(),/next phase with movement/);
  // 20 mph moves in phases 1 and 3.
  await phases(1);await assert.rejects(f.turn());await phases(1);
  const before={x:f.counter.x,y:f.counter.y},handling=f.a.system.handling;assert.match(await f.turn(),/turned 90 degrees into its skid \(D6\)/);
  assert.equal(f.a.system.handling,Math.max(-6,handling-6));assert.equal(f.a.system.speed,20);
  assert.equal(f.counter.rotation,0);assert.ok(f.counter.y<before.y,"it went on along the skid");
  assert.equal(f.a.system.turnState.special,null);assert.equal(f.a.system.turnState.specialAimBlocked,false);assert.equal(f.a.system.turnState.maneuver,6);
  await phases(3);await command("move",f.a,{tokenUuid:f.counter.uuid,kind:"straight",distance:1});
});
test("a failed turn into the skid ends the stop in a crash along the skid, without the stop's crash modifier",async()=>{
  const f=await slidingSideways({handling:0});await f.slide();await phases(2);d6(1);
  await f.turn();const {crash,special}=f.a.system.turnState;
  assert.equal(special,null);assert.equal(crash.travelHeading,0);assert.equal(crash.notBefore,3,"page 17's timing");
  // 2d6 of 6, -2 at 20 mph and +3 for D6.
  assert.equal(crash.total,7);
});
test("only a stop forced by a spinout can be broken off, and the correction sets the difficulty",()=>{
  const stop=(travelHeading,extra={})=>({kind:"tStop",fromSpin:true,notBefore:0,travelHeading,...extra});
  assert.throws(()=>turnIntoSkid(stop(0,{fromSpin:undefined}),90,0),/Only a sideways stop forced by a spinout/);assert.throws(()=>turnIntoSkid(null,90,0),/Only a sideways stop/);
  assert.deepEqual([[0,90],[0,270],[0,60],[350,50],[0,45],[0,120]].map(([travel,facing])=>{const {angle,difficulty}=turnIntoSkid(stop(travel),facing,0);return [angle,difficulty];}),[[-90,6],[90,6],[-60,4],[-60,4],[-45,3],[-120,8]]);
  assert.equal(turnIntoSkid(stop(0),90.0000001,0).difficulty,6);
  // One inch north, then a bend's turn about a rear corner; a long counter does it by its front inch.
  const end=turnIntoSkidPreview({x:5,y:5,rotation:90},{angle:-90,travelHeading:0});assert.deepEqual([end.x,end.y,end.rotation].map(value=>Math.round(value*1e6)/1e6),[4.75,3.25,0]);
  assert.equal(turnIntoSkidPreview({x:5,y:5,rotation:90},{angle:-90,travelHeading:0,length:2}).rotation,0);
});
