// SPDX-License-Identifier: GPL-3.0-only
// Side, end and full drops over a scene edge (#209, Sacha's decisions of 2026-12-23).
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {phaseKey} from "../module/services/gameplay.mjs";
import {resetGameplay,driver,vehicle,token,command,scene,saved,Collection} from "./support/gameplay-fixture.mjs";
import {fallStartRecord,readFalling,readDrop} from "../module/rules/falls.mjs";
import {dropLanding,landingControl,dropFire,sideDropControl,readEdgeSlide,slideSpeed} from "../module/rules/edge-drops.mjs";
import {fallingSummary} from "../module/sheets/airborne-status.mjs";
import {edgeLandingSummary} from "../module/sheets/edge-status.mjs";

let walls=0;
beforeEach(()=>{resetGameplay();walls=0;scene.walls=new Collection();});
function edgeWall(c,{dir=2,height=1}={}) {
  const source={_id:`w${++walls}`,c,dir,levels:[],move:0,sight:0,light:0,sound:0,flags:{"ballistic-asphalt":{edge:height}}};
  scene.walls.push({id:source._id,toObject:()=>structuredClone(source)});
}
const CARS=["front-left","front-right","rear-left","rear-right"];
// A 1" by 0.5" counter centred at (0.25", 8.5") facing north, 40 mph.
async function rig({body="midsize",corners=CARS,speed=40,handling=3}={}) {
  const pilot=driver("Pilot"),car=vehicle("Drop",pilot);
  car.system.design={...car.system.design,body,wheels:corners.length};
  car.system.tires=corners.map((corner,index)=>({label:`Tire ${index+1}`,corner,value:9,max:9,missing:false,wheelLost:false}));
  game.actors.push(pilot,car);const counter=token(car,0,800,0);canvas.scene=scene;await command("start");
  Object.assign(car.system,{speed,handling});
  return {car,counter};
}
const move=(counter,extra={})=>({tokenUuid:counter.uuid,kind:"straight",distance:1,...extra});
const stamp=at=>(at.turn-1)*5+at.phase-1;
// Phases pass, the GM waiving each phase's movement, until the fall's impact is due.
async function untilImpact(car) {
  const due=stamp(car.system.turnState.falling.impactAt);
  while(stamp(saved)<due){await command("skipMovement",car).catch(()=>{});await command("next");}
}
const fallHits=()=>saved.pending.filter(hit=>hit.cause==="fall").map(hit=>hit.tire!==undefined?["tire",hit.tire,hit.amount]:[hit.side,hit.amount]);
// Every die shows its highest face.
const highDice=()=>{globalThis.Roll=class{constructor(formula){this.formula=formula;}async evaluate(){const match=/^(\d+)d(\d+)([+-]\d+)?$/.exec(this.formula);const values=Array(Number(match[1])).fill(Number(match[2]));this.total=values.reduce((a,b)=>a+b,0)+Number(match[3]??0);this.dice=[{results:values.map(result=>({result,active:true}))}];return this;}};};

const record=(heightInches,drop,speed=40)=>fallStartRecord({heightInches,speed,at:{turn:1,phase:1},id:"f",drop});

test("a saved drop is admitted only as a front, rear or side drop, and the fall record checks it",()=>{
  assert.deepEqual(readDrop({kind:"front"}),{kind:"front"});
  assert.deepEqual(readDrop({kind:"side",side:"left",controlled:false}),{kind:"side",side:"left",controlled:false});
  for(const bad of [null,{kind:"full"},{kind:"front",side:"left"},{kind:"side",side:"up",controlled:true},{kind:"side",side:"left"}])assert.throws(()=>readDrop(bad),/unsupported/);
  const saved=record(0.5,{kind:"rear"});
  assert.deepEqual(readFalling(structuredClone(saved)),saved);
  assert.throws(()=>readFalling({...saved,drop:{kind:"sideways"}}),/unsupported/);
  assert.deepEqual(readFalling({...saved,drop:undefined}),record(0.5));
  assert.match(fallingSummary(saved),/^Falling 0\.5" over its rear end \(1d6-1 on impact\)|^Falling 0\.5" over its rear end/);
});

test("an end drop tumbles one facing per movement phase; the facing down decides the landing",()=>{
  // At 40 mph from phase 1: a quarter inch spans 2 movement phases, a half inch 3, an inch 4.
  assert.deepEqual(dropLanding(record(0.25,{kind:"front"}),{kind:"front"}),{phases:2,down:"top",plain:false,then:null,upsideDown:true,slide:true,landingControl:false,fire:false});
  assert.deepEqual(dropLanding(record(0.5,{kind:"front"}),{kind:"front"}),{phases:3,down:"rear",plain:false,then:{location:"tires",dice:"1d6",perTire:true},upsideDown:false,slide:false,landingControl:false,fire:false});
  assert.deepEqual(dropLanding(record(0.5,{kind:"rear"}),{kind:"rear"}),{phases:3,down:"front",plain:false,then:{location:"top",dice:"1d6",perTire:false},upsideDown:true,slide:true,landingControl:false,fire:false});
  assert.deepEqual(dropLanding(record(1,{kind:"rear"}),{kind:"rear"}),{phases:4,down:"underbody",plain:true,then:null,upsideDown:false,slide:false,landingControl:false,fire:false});
});

test("a side drop: control held lands on the tires and slides; lost, it rolls one side per movement phase",()=>{
  assert.deepEqual(dropLanding(record(0.5),{kind:"side",side:"left",controlled:true}),{phases:3,down:"underbody",plain:true,then:null,upsideDown:false,slide:true,landingControl:false,fire:false});
  assert.equal(dropLanding(record(0.5),{kind:"side",side:"left",controlled:false}).down,"right");
  assert.equal(dropLanding(record(0.25),{kind:"side",side:"right",controlled:false}).down,"top");
  assert.deepEqual(dropLanding(record(0.5,null,10),{kind:"side",side:"right",controlled:false}),{phases:1,down:"right",plain:false,then:null,upsideDown:false,slide:false,landingControl:true,fire:true});
  assert.deepEqual(sideDropControl({speed:40,handling:3,roll:1}),{handling:0,target:0,success:true});
  assert.deepEqual(sideDropControl({speed:40,handling:-3,roll:3}),{handling:-6,target:4,success:false});
  assert.deepEqual(landingControl({speed:40,roll:4}),{target:4,success:true});
  assert.deepEqual([dropFire(3),dropFire(4)],[false,true]);
  assert.deepEqual(readEdgeSlide({perTurn:30,roof:true}),{perTurn:30,roof:true});
  assert.throws(()=>readEdgeSlide({perTurn:20,roof:true}),/unsupported/);
  assert.deepEqual([slideSpeed(-40,{perTurn:30}),slideSpeed(20,{perTurn:30})],[-10,0]);assert.ok(Object.is(slideSpeed(-20,{perTurn:30}),0));
});

test("front first from half an inch: the rear lands with the fall damage, then each tire takes 1d6",async()=>{
  const {car,counter}=await rig();edgeWall([-100,750,200,750],{height:0.5});
  assert.match(await command("move",car,move(counter)),/front end first \(Wall w1, 0\.5"\); falls 0\.5"/);
  await untilImpact(car);
  const report=await command("fallImpact",car,{fall:car.system.turnState.falling.id});
  assert.match(report,/over front end first; 3 movement phases of tumbling: lands rear down; rear \d+; tips onto its wheels: 1d6 to each tire \(Tire 1 3, Tire 2 3, Tire 3 3, Tire 4 3\); queued for phase end/);
  const hits=fallHits();
  assert.equal(hits[0][0],"rear");
  assert.deepEqual(hits.slice(1),[["tire",0,3],["tire",1,3],["tire",2,3],["tire",3,3]]);
  assert.equal(car.system.turnState.falling,null);
  assert.equal(car.system.turnState.upsideDown,undefined);
});

test("rear first in reverse from half an inch: the front lands, it tips onto its top for 1d6 and slides on its roof",async()=>{
  const {car,counter}=await rig({speed:-40});edgeWall([-100,950,200,950],{dir:1,height:0.5});
  assert.match(await command("move",car,move(counter)),/rear end first \(Wall w1, 0\.5"\)/);
  assert.deepEqual(car.system.turnState.falling.drop,{kind:"rear"});
  await untilImpact(car);
  const report=await command("fallImpact",car);
  assert.match(report,/lands front down; front \d+; tips onto its top: 1d6 \[3\] = 3; upside down; slides on its roof, slowing 30 mph a turn/);
  assert.deepEqual(fallHits().map(hit=>hit[0]),["front","top"]);
  assert.equal(car.system.turnState.upsideDown,true);
  assert.deepEqual(car.system.turnState.edgeSlide,{perTurn:30,roof:true});
  assert.match(edgeLandingSummary(car.system.turnState),/upside down; sliding on its roof, slowing 30 mph/);
  // At the turn's end the slide takes 30 mph off; the next one stops it.
  // Other end-of-turn slowing applies as usual: another 5 mph comes off first here.
  const reports=[];
  for(let turns=0;turns<2;turns++){const turn=saved.turn;while(saved.turn===turn){await command("skipMovement",car).catch(()=>{});reports.push(await command("next"));}}
  assert.match(reports.join(" "),/Drop: slides on its roof, -5 mph/);
  assert.match(reports.join(" "),/Drop: slides on its roof, 0 mph; stopped/);
  assert.equal(car.system.speed,0);assert.equal(car.system.turnState.edgeSlide,null);
  assert.equal(car.system.turnState.upsideDown,true);
  assert.match(await command("edgeLandingClear",car),/no longer upside down or sliding/);
  assert.equal(car.system.turnState.upsideDown,null);
});

test("front first from a quarter inch lands top down: the top takes the damage and the vehicle stays upside down",async()=>{
  const {car,counter}=await rig();edgeWall([-100,750,200,750],{height:0.25});
  await command("move",car,move(counter));await untilImpact(car);
  assert.match(await command("fallImpact",car),/lands top down; top \d+; upside down; slides on its roof/);
  assert.deepEqual(fallHits().map(hit=>hit[0]),["top"]);
});

// A vertical edge just right of the counter, dropping east: a drift to the right takes the right side over.
const rightLedge=height=>edgeWall([60,600,60,1000],{height});
const drift=counter=>({tokenUuid:counter.uuid,kind:"drift",drift:0.25,distance:1});

test("over the right side with control held: it lands on its tires (the plain split) and slides 30 mph a turn",async()=>{
  const {car,counter}=await rig();rightLedge(1);
  const report=await command("move",car,drift(counter));
  assert.match(report,/right side first \(Wall w1, 1"\); control roll at D3: handling -?\d+, no roll needed, held: it lands on its tires; falls 1"/);
  assert.deepEqual(car.system.turnState.falling.drop,{kind:"side",side:"right",controlled:true});
  await untilImpact(car);
  assert.match(await command("fallImpact",car),/over its right side, control held; 4 movement phases of tumbling: lands underbody down; .*Tire 1: \d.*slides, slowing 30 mph a turn/);
  assert.ok(fallHits().every(hit=>hit[0]==="tire"||hit[0]==="underbody"));
  assert.deepEqual(car.system.turnState.edgeSlide,{perTurn:30,roof:false});
});

test("over the side with control lost: it rolls, the side down takes the damage, then handling -6, the control check and the fire roll",async()=>{
  const {car,counter}=await rig({handling:-3});rightLedge(0.5);
  const report=await command("move",car,drift(counter));
  assert.match(report,/control roll at D3: handling -6, target 4, lost: it rolls/);
  await untilImpact(car);
  const impact=await command("fallImpact",car);
  assert.match(impact,/over its right side, control lost; 3 movement phases of tumbling: lands left down; left \d+; handling -6; control check at 40 mph, target 4: lost, it keeps rolling \(the GM resolves the roll\); fire 1d6 3: no fire/);
  assert.deepEqual(fallHits().map(hit=>hit[0]),["left"]);
  assert.equal(car.system.handling,-6);assert.equal(car.system.burning,false);assert.equal(car.system.speed,40);
});

test("a held landing check stops the vehicle, and fire catches on 4-6",async()=>{
  const {car,counter}=await rig({handling:-3});rightLedge(0.5);
  car.system.turnState.falling=fallStartRecord({heightInches:0.5,speed:40,at:{turn:1,phase:1},id:"rolled",drop:{kind:"side",side:"right",controlled:false}});
  await untilImpact(car);highDice();
  assert.match(await command("fallImpact",car),/held, it stops; fire 1d6 6: it catches fire/);
  assert.equal(car.system.speed,0);assert.equal(car.system.burning,true);assert.equal(car.system.handling,-6);
});

test("a cycle drifting over an edge along its length drops both wheels at once: a plain wheels-down fall",async()=>{
  const {car,counter}=await rig({body:"cycleMedium",corners:["front","rear"]});edgeWall([40,600,40,1000],{height:1});
  assert.match(await command("move",car,drift(counter)),/went over the edge every wheel at once \(Wall w1, 1"\); falls 1"/);
  assert.equal(car.system.turnState.falling.drop,undefined);
});

test("a crash slide and a special-maneuver stage are checked against the edges too",async()=>{
  const {car,counter}=await rig();edgeWall([-100,750,20,750]);
  car.system.turnState.crash={kind:"skid",total:0,distance:1,deceleration:0,tireDamage:"0",firePenalty:-3,followup:0,travelHeading:0,direction:1,controlled:true};
  assert.match(await command("crash",car,{tokenUuid:counter.uuid}),/front-left corner over edge Wall w1; HC/);
  resetGameplay();walls=0;scene.walls=new Collection();
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);const t=token(a,0,400,0);a.system.speed=30;canvas.scene=scene;
  await command("start");a.system.handling=10;
  await command("move",a,{kind:"bootlegger",angle:15,distance:1,tokenUuid:t.uuid});
  // A flagged Wall that cannot be an edge is named in each checked move's result.
  edgeWall([900,900,950,900],{dir:0});
  await command("next");await command("next");
  assert.match(await command("continueSpecial",a),/edge Wall w1 is not usable/);
});

test("a new encounter keeps the upside-down mark and the slide",async()=>{
  const {car}=await rig();
  car.system.turnState.upsideDown=true;car.system.turnState.edgeSlide={perTurn:30,roof:true};
  await command("end");await command("start");
  assert.equal(car.system.turnState.upsideDown,true);
  assert.deepEqual(car.system.turnState.edgeSlide,{perTurn:30,roof:true});
  assert.equal(phaseKey(saved).length>0,true);
});

test("a crash slide over an edge drops at the speed the slide began, not the slowed one",async()=>{
  const {car,counter}=await rig();edgeWall([-100,750,200,750],{height:0.5});
  car.system.turnState.crash={kind:"skid",total:0,distance:1,deceleration:20,tireDamage:"0",firePenalty:-3,followup:0,travelHeading:0,direction:1,controlled:true};
  assert.match(await command("crash",car,{tokenUuid:counter.uuid}),/front end first \(Wall w1, 0\.5"\); falls 0\.5"/);
  assert.equal(car.system.speed,20);
  assert.equal(car.system.turnState.falling.speed,40);
});

test("a slide waits while the vehicle is falling, and a new drop ends an earlier slide",async()=>{
  const {car,counter}=await rig();edgeWall([-100,750,200,750],{height:4});
  car.system.turnState.edgeSlide={perTurn:30,roof:false};
  await command("move",car,move(counter));
  assert.equal(car.system.turnState.edgeSlide,null);
  car.system.turnState.edgeSlide={perTurn:30,roof:false};
  const reports=[],turn=saved.turn;while(saved.turn===turn){await command("skipMovement",car).catch(()=>{});reports.push(await command("next"));}
  assert.doesNotMatch(reports.join(" "),/slides/);
  assert.deepEqual(car.system.turnState.edgeSlide,{perTurn:30,roof:false});
  assert.ok(car.system.turnState.falling);
});

test("a landing whose write failed is applied as rolled when the impact is resolved again",async()=>{
  const {car}=await rig({handling:-3});
  car.system.turnState.falling=fallStartRecord({heightInches:0.5,speed:40,at:{turn:1,phase:1},id:"again",drop:{kind:"side",side:"right",controlled:false}});
  await untilImpact(car);highDice();
  const update=car.update.bind(car);let failed=false;
  car.update=async changes=>{if(!failed&&"system.turnState.falling" in changes){failed=true;throw new Error("refused");}return update(changes);};
  await assert.rejects(command("fallImpact",car),/record could not be removed and the landing was not applied/);
  assert.equal(car.system.burning,false);
  // Ordinary dice now: the saved landing (held check, fire) is applied, not rerolled.
  globalThis.Roll=class{constructor(formula){this.formula=formula;}async evaluate(){this.total=1;this.dice=[{results:[{result:1,active:true}]}];return this;}};
  assert.match(await command("fallImpact",car),/already queued; only its record remains to be cleared, with the landing as rolled \(.*held, it stops; fire 1d6 6: it catches fire; queued for phase end\)/);
  assert.equal(car.system.burning,true);assert.equal(car.system.speed,0);
  assert.equal(fallHits().length,1);
});

test("a phase end retried after its final save failed slows a sliding vehicle only once",async()=>{
  const {car}=await rig({speed:100});
  car.system.turnState.edgeSlide={perTurn:30,roof:false};
  while(saved.phase<5){await command("skipMovement",car).catch(()=>{});await command("next");}
  await command("skipMovement",car).catch(()=>{});
  const turn=saved.turn,set=game.settings.set;let failed=false;
  // The save that would record the new turn fails once, after the slide was written.
  game.settings.set=async(scope,key,value)=>{if(!failed&&key==="encounter"&&value?.turn===turn+1&&car.system.turnState.edgeSlideTurn){failed=true;throw new Error("refused");}return set(scope,key,value);};
  try{await assert.rejects(command("next"));}finally{game.settings.set=set;}
  assert.ok(failed,"the slide was written before the failed save");
  const once=car.system.speed;
  assert.equal(saved.turn,turn);
  await command("next");
  assert.equal(saved.turn,turn+1);
  assert.equal(car.system.speed,once,"the retry does not slow it again");
  assert.ok(once<=70&&once>=65,`one slowing of 30 (plus any ordinary 5): ${once}`);
});
