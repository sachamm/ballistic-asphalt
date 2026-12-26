// SPDX-License-Identifier: GPL-3.0-only
// Equal speeds: the driver with the faster reflexes chooses when to move (Classic p. 8; Sacha's ruling of 2026-12-25).
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {encounter,execute} from "../module/services/gameplay.mjs";
import {breakReflexTies,choosesBefore,driverReflexes,movesBefore,movementOrderRefusal,NO_REFLEXES,REFLEXES_UNRECORDED} from "../module/rules/movement-order.mjs";
import {phaseStatusContext} from "../module/sheets/phase-status.mjs";
import {resetGameplay,driver,vehicle,token,command,scene,saved,owner,observer} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);

const resolve=uuid=>foundry.utils.fromUuidSync(uuid);
function car(name,speed,x) {const person=driver(`${name} driver`),actor=vehicle(name,person);actor.system.speed=speed;game.actors.push(person,actor);const counter=token(actor,x,400,0);return {actor,person,counter,go:(input={})=>command("move",actor,{tokenUuid:counter.uuid,kind:"straight",distance:1,...input}),hold:()=>command("holdMovement",actor)};}
// Starts the fight, then sets each car's whole reflex roll.
async function fight(...rolls) {
  const cars=rolls.map(([name,speed,total],index)=>({...car(name,speed,index*600),total}));canvas.scene=scene;await command("start");
  for(const {actor,total} of cars)if(total!==undefined)actor.system.turnState.reflexCheck.total=total;
  return cars;
}
const status=({actor})=>phaseStatusContext({sheetId:"s",state:encounter(),record:actor,resolve,driverOf:vehicle=>game.actors.get(vehicle.system.crew.find(member=>member.role==="driver")?.actorId)});
const CHOICE=/chooses first: it moves, or lets the others go first/;

test("the order rule: speed first, then reflexes, with ties and unrecorded rolls left free",()=>{
  const at=(reflexes,extra={})=>({speed:40,onFoot:false,reflexes,...extra});
  assert.equal(movesBefore(at(1,{speed:50}),at(6)),true,"faster still goes first");
  assert.equal(movesBefore(at(6),at(1,{speed:50})),false);
  assert.equal(choosesBefore(at(5),at(4)),true);assert.equal(choosesBefore(at(4),at(5)),false);assert.equal(choosesBefore(at(4),at(4)),false);
  assert.equal(choosesBefore(at(5,{held:true}),at(4)),false,"it let them go");
  assert.equal(choosesBefore(at(1),at(NO_REFLEXES)),true);assert.equal(choosesBefore(at(NO_REFLEXES),at(1)),false);assert.equal(choosesBefore(at(NO_REFLEXES),at(NO_REFLEXES)),false);
  for(const other of [at(6),at(NO_REFLEXES),at(undefined)])for(const [a,b] of [[other,at(REFLEXES_UNRECORDED)],[at(REFLEXES_UNRECORDED),other]])assert.equal(choosesBefore(a,b),false);
  assert.equal(movesBefore({speed:40,onFoot:true},at(6)),true,"a pedestrian at this speed still goes first");assert.equal(movesBefore(at(6),{speed:40,onFoot:true}),false);
  assert.equal(movementOrderRefusal([{name:"A",remaining:0,...at(6)}],at(1)),null,"nothing left to move");
});

test("whose roll counts: this fight's, made by the able driver who has the controls",()=>{
  const state={id:"e",participants:[]},person={uuid:"Actor.p",system:{health:{value:3,max:3}}},check={version:1,status:"rolled",encounterId:"e",driverUuid:"Actor.p",total:7};
  const read=(turnState,who=person,crew=[{actorId:"p",role:"driver"}])=>driverReflexes({uuid:"Actor.v",system:{crew,turnState}},who,state);
  assert.equal(read({reflexCheck:check}),7);
  assert.equal(read({}),REFLEXES_UNRECORDED);assert.equal(read({reflexCheck:{...check,encounterId:"old"}}),REFLEXES_UNRECORDED);assert.equal(read({reflexCheck:{...check,version:2}}),REFLEXES_UNRECORDED);assert.equal(read({reflexCheck:{...check,total:"7"}}),REFLEXES_UNRECORDED);
  assert.equal(read({reflexCheck:{version:1,status:"not-rolled",encounterId:"e"}}),NO_REFLEXES);
  assert.equal(read({reflexCheck:check},null),NO_REFLEXES);
  assert.equal(read({reflexCheck:check},{...person,system:{health:{value:1,max:3}}}),NO_REFLEXES,"unconscious");
  assert.equal(read({reflexCheck:check},{...person,system:{...person.system,seatedVehicle:"Actor.other"}}),NO_REFLEXES,"in another vehicle");
  assert.equal(read({reflexCheck:check},{...person,uuid:"Actor.q"},[{actorId:"q",role:"driver"}]),NO_REFLEXES,"a new driver");
  assert.equal(read({reflexCheck:check,substitute:{person:"q",seat:"front"}},{...person,uuid:"Actor.q"}),NO_REFLEXES,"a substitute");
});

test("at equal speeds the slower reflexes wait until the other driver has moved",async()=>{
  const [slow,quick]=await fight(["Alpha",40,2],["Bravo",40,6]);
  await assert.rejects(slow.go(),/Bravo is at the same speed/);await assert.rejects(slow.go(),CHOICE);
  await quick.go();await slow.go();
});

test("the driver with the better reflexes can let the others go first, for this phase only",async()=>{
  const [slow,quick]=await fight(["Alpha",60,2],["Bravo",60,6]);
  // 60 mph moves 2 in. in phase 1: the holder may still step in between.
  await quick.hold();await slow.go();await quick.go();await slow.go();
  await assert.rejects(command("next"),/Bravo still has movement to resolve/);
  await quick.go();await command("next");
  await assert.rejects(slow.go(),CHOICE);
});

test("three at one speed go in order of reflexes, one release at a time",async()=>{
  const [a,b,c]=await fight(["A",40,6],["B",40,4],["C",40,1]);
  await assert.rejects(b.go(),/^Error: A is/);await assert.rejects(b.hold().then(()=>c.go()),/^Error: A is/);
  await a.hold();await c.go();await b.go();await a.go();
});

test("ties, different speeds and fights begun before rolls were kept need no choice",async()=>{
  const [a,b]=await fight(["A",40,4],["B",40,4]);await b.go();await a.go();
  await assert.rejects(a.hold(),/No vehicle at this speed is waiting/);
  resetGameplay();
  const [slow,fast]=await fight(["Slow",20,6],["Fast",50,1]);await assert.rejects(slow.hold(),/No vehicle at this speed/);await fast.go();await slow.go();
  resetGameplay();
  const [old,other]=await fight(["Old",40],["Other",40,6]);delete old.actor.system.turnState.reflexCheck;await old.go();await other.go();
});

test("a driver knocked out can neither choose nor hold the others up",async()=>{
  const [slow,quick]=await fight(["Alpha",40,2],["Bravo",40,6]);
  quick.person.system.health.value=1;
  await assert.rejects(quick.go(),/Alpha is at the same speed/);await slow.go();await quick.go();
});

test("the refusal names whoever goes first of all, whatever the encounter order",()=>{
  const low={speed:40,onFoot:false,reflexes:2},mover=(name,speed,reflexes,onFoot=false)=>({name,speed,onFoot,remaining:1,...(onFoot?{}:{reflexes})});
  const refuse=(...others)=>{const {code,message}=movementOrderRefusal(others,low);return [code,message.split(" ")[0]];};
  assert.deepEqual(refuse(mover("Bravo",40,6),mover("Fast",60,1)),["movement-order","Fast"]);
  assert.deepEqual(refuse(mover("Bravo",40,6),mover("Walker",40,0,true)),["movement-order","Walker"]);
  assert.deepEqual(refuse(mover("Mid",40,4),mover("Top",40,6)),["movement-choice","Top"]);
  const top=mover("Top",60,6),others=[mover("None",60,NO_REFLEXES),mover("Old",60,REFLEXES_UNRECORDED),{...mover("Held",60,9),held:true},mover("Low",60,2)];
  for(let at=0;at<=others.length;at++)assert.deepEqual(refuse(...others.slice(0,at),top,...others.slice(at)),["movement-order","Top"]);
});

test("changing speed ends a hold: the choice at the new speed is a new one",async()=>{
  const [slow,quick,third]=await fight(["Alpha",40,2],["Bravo",40,6],["Charlie",35,1]);
  await quick.hold();await command("speed",quick.actor,{speed:35});
  await slow.go();await assert.rejects(third.go(),/Bravo is at the same speed/);await quick.go();await third.go();
});

test("a skid that slows a holding vehicle gives it the choice again at its new speed",async()=>{
  const [slow,quick,third]=await fight(["Alpha",70,2],["Bravo",70,6],["Charlie",60,2]);
  await quick.hold();await slow.go();await slow.go();
  quick.actor.system.turnState.crash={kind:"skid",total:5,distance:0.75,deceleration:10,tireDamage:"0",firePenalty:-6,followup:0,travelHeading:0,notBefore:0};
  await command("crash",quick.actor,{tokenUuid:quick.counter.uuid});assert.equal(quick.actor.system.speed,60);
  await assert.rejects(third.go(),/Bravo is at the same speed/);assert.equal(status(quick).hold,true);
  await quick.hold();await third.go();
});

test("a sideways stop's next inch and a crash wait for whoever goes first",async()=>{
  const [slow,quick]=await fight(["Alpha",30,2],["Bravo",30,6]);
  slow.actor.system.turnState.special={kind:"tStop",direction:1,initialSpeed:30,lost:0,difficulty:3,crashModifier:2,controlDifficulty:3,travelHeading:0,notBefore:0};
  const next=()=>command("continueSpecial",slow.actor,{tokenUuid:slow.counter.uuid});
  await assert.rejects(next(),CHOICE);await quick.hold();await next();
  resetGameplay();
  const [skidding,fast]=await fight(["Skid",40,6],["Fast",60,1]);
  skidding.actor.system.turnState.crash={kind:"skid",total:2,distance:0.25,deceleration:0,tireDamage:"0",firePenalty:-3,followup:0,travelHeading:0,notBefore:0};
  const crash=()=>command("crash",skidding.actor,{tokenUuid:skidding.counter.uuid});
  await assert.rejects(crash(),/Fast has movement to resolve first/);await fast.go();await fast.go();await crash();
});

test("a crash waits for the better reflexes at its speed",async()=>{
  const [slow,quick]=await fight(["Alpha",40,2],["Bravo",40,6]);
  slow.actor.system.turnState.crash={kind:"skid",total:4,distance:0.5,deceleration:5,tireDamage:"0",firePenalty:-6,followup:0,travelHeading:0,notBefore:0};
  await assert.rejects(command("crash",slow.actor,{tokenUuid:slow.counter.uuid}),CHOICE);
  await quick.go();await command("crash",slow.actor,{tokenUuid:slow.counter.uuid});assert.equal(slow.actor.system.speed,35);
});

test("holding is one write that keeps the rest of the phase's record, and repeats harmlessly",async()=>{
  const [slow,quick]=await fight(["Alpha",60,2],["Bravo",60,6]);
  await quick.go();const before=structuredClone(quick.actor.system.turnState),update=quick.actor.update,writes=[];
  quick.actor.update=async function(patch,...rest){writes.push(Object.keys(patch));return update.call(this,patch,...rest);};
  await quick.hold();assert.match(await quick.hold(),/already let/);quick.actor.update=update;
  assert.deepEqual(writes,[["system.turnState.heldMove"]]);
  assert.deepEqual(quick.actor.system.turnState,{...before,heldMove:`${saved.id}:1:1@60`});
  await slow.go();
});

test("only someone who controls the vehicle can hold it",async()=>{
  const [,quick]=await fight(["Alpha",40,2],["Bravo",40,6]);
  const request={action:"holdMovement",actorUuid:quick.actor.uuid,payload:{phase:`${saved.id}:1:1`}};
  await assert.rejects(execute(request,observer));await execute(request,owner);
});

test("the phase panel names the choice and offers it only to the driver who has it",async()=>{
  const [slow,quick]=await fight(["Alpha",40,2],["Bravo",40,6]);
  assert.match(status(slow).own,/still has 1″ to move, after Bravo\.$/);assert.equal(status(slow).hold,false);
  assert.match(status(quick).own,/better reflexes than Alpha at this speed, so it moves now or lets them go first\.$/);assert.equal(status(quick).hold,true);
  assert.deepEqual(status(quick).lines.slice(0,2),["Next to move: Bravo (1″ left).","Then: Alpha (1″ left)."]);
  await quick.hold();
  assert.equal(status(quick).hold,false);assert.match(status(quick).own,/let the others at its speed go first, and may still move at any time\.$/);
  assert.match(status(slow).own,/^This vehicle is next to move/);
});

test("tied reflexes are rolled again until one wins, and the winners of each round are never rolled again",async()=>{
  const dice=values=>async()=>{if(!values.length)throw new Error("an extra die");return values.shift();};
  // A, B and C tie at 5 (B's driver has +1); D is alone at 3. A 2, B 3+1, C 4: B and C tie again, then 1+1 against 6.
  const checks=[["A",5,0],["B",5,1],["C",5,0],["D",3,0]].map(([key,total,modifier])=>({key,total,modifier}));
  const ties=await breakReflexTies(checks,dice([2,3,4,1,6]));
  assert.deepEqual([...ties],[["A",{rolls:[2],place:0}],["B",{rolls:[4,2],place:1}],["C",{rolls:[4,6],place:2}]]);
  assert.equal((await breakReflexTies([checks[0],checks[3]],dice([]))).size,0);
  let count=0;const stuck=await breakReflexTies(checks.slice(0,2).map(check=>({...check,modifier:0})),async()=>{count++;return 3;});
  assert.equal(count,40);assert.deepEqual([...stuck.values()].map(tie=>tie.place),[0,0]);
  const state={id:"e",participants:[]},person={uuid:"Actor.p",system:{health:{value:3,max:3}}},read=tie=>driverReflexes({uuid:"v",system:{crew:[{actorId:"p",role:"driver"}],turnState:{reflexCheck:{version:1,status:"rolled",encounterId:"e",driverUuid:"Actor.p",total:5,tie}}}},person,state);
  assert.ok(read({rolls:[6],place:1})>read({rolls:[2],place:0}));assert.ok(read({place:5})<6);assert.equal(read({place:"9"}),5);
});

test("a fight that starts with tied reflexes has an order, saved with the roll and reported",async()=>{
  const a=car("Alpha",40,0),b=car("Bravo",40,600);canvas.scene=scene;const Base=globalThis.Roll,queue=[4,4,2,5];
  globalThis.Roll=class extends Base{async evaluate(){await super.evaluate();if(this.formula==="1d6"&&queue.length){this.total=queue.shift();this.dice=[{results:[{result:this.total,active:true}]}];}return this;}};
  let report;try{report=await command("start");}finally{globalThis.Roll=Base;}
  assert.match(report,/Alpha: tied reflexes, rolled again: 2/);assert.match(report,/Bravo: tied reflexes, rolled again: 5/);
  assert.equal(b.actor.system.turnState.reflexCheck.total,4);assert.deepEqual(b.actor.system.turnState.reflexCheck.tie,{rolls:[5],place:1});assert.equal(b.actor.system.reflex,0);
  await assert.rejects(a.go(),/Bravo is at the same speed/);await b.go();await a.go();
});
