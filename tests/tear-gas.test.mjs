// SPDX-License-Identifier: GPL-3.0-only
// Tear gas grenades (Classic p. 36; Sacha, 2026-12-24, Q4): a 1-inch cloud
// for a minute; each unprotected person on foot or exposed cycle rider in it
// rolls once a turn, at the end of the first phase they are in it. An equal
// or worse roll starts its time again; a milder one changes nothing while
// the worse effect lasts. People inside cars and anyone masked are safe from a
// cloud outside. One going off inside a vehicle reaches everyone aboard
// without a mask (Sacha, 2026-12-25, #17).
import {test,describe,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {tearGasRank,runningGasRank,tearGasRoll,tearGasExposed} from "../module/rules/tear-gas.mjs";
import {hazardTiming,ZONE_KINDS} from "../module/rules/hazards.mjs";
import {tearGasExposures} from "../module/services/tear-gas.mjs";
import {resolveGrenades} from "../module/services/grenades.mjs";
import {riderExposureProfile} from "../module/rules/grenade-interactions.mjs";
import {PERSONAL_PRESETS} from "../module/data/personal-equipment.mjs";
import {resetGameplay,driver,vehicle,token,command,scene,saved,setSaved,roadDrawing,gun} from "./support/gameplay-fixture.mjs";

const none={unconscious:0,stunned:0,blind:0,gasSevere:0,gasMild:0};
const added=outcome=>Object.fromEntries(Object.entries(outcome.added).filter(([,value])=>value>0));

test("the rule: the table's order, and its times counted from the next phase",()=>{
  assert.deepEqual([1,2,3,4,5,6].map(tearGasRank),[3,2,2,2,1,1]);
  for(const bad of [0,7,2.5,"3"])assert.throws(()=>tearGasRank(bad),RangeError);
  assert.deepEqual(added(tearGasRoll(none,1,{phase:3})),{unconscious:1500},"5 minutes");
  assert.deepEqual(added(tearGasRoll(none,4,{phase:3})),{gasSevere:300},"1 minute");
  assert.deepEqual(added(tearGasRoll(none,5,{phase:2})),{gasMild:18},"the rest of this turn (3 phases) and 3 more turns");
  assert.deepEqual(added(tearGasRoll(none,6,{phase:5})),{gasMild:15},"rolled at the turn's end: 3 more turns");
  assert.throws(()=>tearGasRoll(none,3,{phase:6}),RangeError);
});

test("the rule: an equal or worse roll starts its time again; a milder one changes nothing while the worse lasts",()=>{
  assert.equal(runningGasRank(none),0);
  assert.equal(runningGasRank({...none,gasMild:4}),1);
  assert.equal(runningGasRank({...none,gasMild:4,gasSevere:1}),2);
  assert.equal(runningGasRank({...none,unconscious:1,gasSevere:9}),3);
  const equal=tearGasRoll({...none,gasSevere:120},2,{phase:1});
  assert.deepEqual([equal.applies,equal.restarted,added(equal)],[true,true,{gasSevere:300}]);
  const worse=tearGasRoll({...none,gasMild:10},3,{phase:1});
  assert.deepEqual([worse.applies,worse.restarted,added(worse)],[true,false,{gasSevere:300}]);
  const worst=tearGasRoll({...none,gasSevere:200},1,{phase:1});
  assert.deepEqual([worst.applies,added(worst)],[true,{unconscious:1500}]);
  for(const [current,roll] of [[{...none,gasSevere:2},5],[{...none,unconscious:5},3],[{...none,unconscious:5},6]]) {
    const milder=tearGasRoll(current,roll,{phase:1});
    assert.deepEqual([milder.applies,added(milder)],[false,{}],`roll ${roll}`);
  }
  // A worse effect on its last phase ends with this phase end, so it no longer blocks a milder roll.
  assert.deepEqual(added(tearGasRoll({...none,gasSevere:1},5,{phase:1})),{gasMild:19});
  assert.deepEqual(added(tearGasRoll({...none,unconscious:1},3,{phase:1})),{gasSevere:300});
  // Once the worse effect has run out, a milder roll applies normally.
  assert.deepEqual(added(tearGasRoll({...none,gasSevere:0},6,{phase:1})),{gasMild:19});
});

test("the rule: who rolls",()=>{
  assert.equal(tearGasExposed({kind:"onFoot",inCloud:true}),true);
  assert.equal(tearGasExposed({kind:"rider",inCloud:true}),true);
  assert.equal(tearGasExposed({kind:"onFoot",inCloud:true,masked:true}),false);
  assert.equal(tearGasExposed({kind:"onFoot",inCloud:false}),false);
  assert.equal(tearGasExposed({kind:"occupant",inCloud:true}),false,"people inside cars are safe");
  assert.equal(tearGasExposed({kind:"sidecar",inCloud:true}),false);
  // Gas inside the vehicle reaches everyone aboard it but the masked.
  for(const kind of ["rider","occupant","sidecar"]) {
    assert.equal(tearGasExposed({kind,inCloud:false,inside:true}),true,kind);
    assert.equal(tearGasExposed({kind,inCloud:true,inside:true,masked:true}),false,kind);
  }
  assert.throws(()=>tearGasExposed({kind:"onFoot",inCloud:false,inside:true}),RangeError);
  assert.throws(()=>tearGasExposed({kind:"crew",inCloud:true}),RangeError);
});

test("the cloud lasts one minute and is a known field kind; the capsule is a p. 36 preset at $30",()=>{
  assert.deepEqual(hazardTiming("irritant",{turn:2,phase:3}),{expiresPhase:7+300});
  assert.ok(ZONE_KINDS.includes("irritant"));
  const {grenadeType,cost,ge,kind}=PERSONAL_PRESETS.irritantGrenade.system;
  assert.deepEqual({grenadeType,cost,ge,kind},{grenadeType:"irritant",cost:30,ge:1,kind:"personalGrenade"});
  assert.equal(PERSONAL_PRESETS.irritantGrenade.flags["ballistic-asphalt"].source.page,36);
});

test("the older rider profile follows the ruling: nobody inside a car is exposed to gas",()=>{
  assert.equal(riderExposureProfile("enclosedIntact").gasExposed,false);
  assert.equal(riderExposureProfile("enclosedBreached").gasExposed,false);
  assert.equal(riderExposureProfile("cycle").gasExposed,true);
  assert.equal(riderExposureProfile("cycle",{gasProtected:true}).gasExposed,false);
});

// ---- Through the real commands --------------------------------------------
// 100 px to the inch; a pedestrian's counter centre is (x + 37.5, y + 62.5) px.
// The grenadier throws an impact tear gas grenade to (1.25, 3.75) in: its
// cloud covers x 0.75 to 1.75, y 3.25 to 4.25.
function walker(name,x,y) {
  const person=driver(name);person.system.pedestrian={pace:"stationary"};game.actors.push(person);token(person,x,y,0);return person;
}
// The next 1d6 rolls give these values; any other roll keeps the fixture's.
function nextDice(...values) {
  const Base=Roll,left=[...values];
  globalThis.Roll=class extends Base{async evaluate(){await super.evaluate();if(this.formula==="1d6"&&left.length){const value=left.shift();this.total=value;this.dice=[{results:[{result:value,active:true}]}];}return this;}};
  return {left,restore:()=>{globalThis.Roll=Base;}};
}
async function withDice(values,run) {const dice=nextDice(...values);try{return [await run(),dice.left.length];}finally{dice.restore();}}
const gasClocks=person=>({unconscious:person.system.personalEffects?.unconscious??0,gasSevere:person.system.personalEffects?.gasSevere??0,gasMild:person.system.personalEffects?.gasMild??0});
async function gassed() {
  const g=walker("Grenadier",100,300);canvas.scene=scene;
  await command("setupPersonal",g,{preset:"irritantGrenade",impactFuse:true});
  await command("setupPersonal",g,{preset:"gasMask"});g.items.at(-1).system.wearMode="worn";
  const near=walker("Near",100,350),edge=walker("Edge",150,350),far=walker("Far",600,300);
  await command("start");
  const thrown=await command("throwGrenade",g,{itemId:g.items.find(entry=>entry.system.kind==="personalGrenade").id,x:1.25,y:3.75});
  return {g,near,edge,far,thrown};
}

describe("through the real commands",()=>{
  beforeEach(resetGameplay);
  test("one roll a turn at the first phase end in the cloud; masked, touching and distant people do not roll",async()=>{
    const {g,near,edge,far,thrown}=await gassed();
    assert.match(thrown,/irritant grenade: 1-inch field placed/);
    const [first,unused]=await withDice([5,1,1,1],()=>command("next"));
    assert.equal(unused,3,"only Near rolled");
    assert.match(first,/Tear gas, this turn's roll: Near: 1d6 \[5\] = 5\./);
    assert.match(first,/Near: tear gas 1d6 5; Mild gas 3\.8 seconds; health DP unchanged\./);
    assert.deepEqual(gasClocks(near),{unconscious:0,gasSevere:0,gasMild:19},"phases 2 to 5 and three more turns");
    for(const person of [g,edge,far])assert.deepEqual(gasClocks(person),{unconscious:0,gasSevere:0,gasMild:0},person.name);
    assert.deepEqual(saved.gasRolls,{turn:`${saved.id}:1`,people:[near.uuid]});
    assert.equal(near.system.personalEffectLog.at(-1).turn,`${saved.id}:1`,"the roll is logged with the clocks");
    // No second roll in the rest of the turn.
    const [,rest]=await withDice([1,1,1,1],async()=>{for(let i=0;i<4;i++)assert.doesNotMatch(await command("next"),/Tear gas/);});
    assert.equal(rest,4);
    assert.deepEqual(gasClocks(near),{unconscious:0,gasSevere:0,gasMild:15});
  });

  test("turn after turn: a worse roll applies, a milder one changes nothing, an equal one starts again",async()=>{
    const {near}=await gassed();
    // Severe gas leaves a crawl to resolve each phase; Near declines it and stays in the cloud.
    const stay=async()=>{if(near.system.pedestrian.pace==="crawl")await command("finishPedestrianMove",near);};
    const turn=async value=>{await stay();const [report]=await withDice([value],()=>command("next"));for(let i=0;i<4;i++){await stay();await command("next");}return report;};
    await turn(5);
    assert.deepEqual(gasClocks(near),{unconscious:0,gasSevere:0,gasMild:15});
    // Turn 2: a 3 is worse than the mild effect running.
    assert.match(await turn(3),/Near: tear gas 1d6 3; Severe gas 60 seconds/);
    assert.deepEqual(gasClocks(near),{unconscious:0,gasSevere:296,gasMild:10});
    assert.equal(near.system.pedestrian.prone,true,"severe gas: crawling only");
    // Turn 3: a 6 is milder than the severe effect still running.
    assert.match(await turn(6),/Near: tear gas 1d6 6; milder than the effect still running, no change/);
    assert.deepEqual(gasClocks(near),{unconscious:0,gasSevere:291,gasMild:5});
    assert.deepEqual(saved.gasRolls.people,[near.uuid],"the milder roll still counts as this turn's roll");
    // Turn 4: a 2 equals it, so its minute starts again.
    assert.match(await turn(2),/Near: tear gas 1d6 2, its time starts again; Severe gas 60 seconds/);
    assert.deepEqual(gasClocks(near),{unconscious:0,gasSevere:296,gasMild:0});
    // Turn 5: a 1.
    assert.match(await turn(1),/Near: tear gas 1d6 1; Unconsciousness 300 seconds/);
    assert.deepEqual(gasClocks(near),{unconscious:1496,gasSevere:291,gasMild:0});
    // Turn 6: a 4 is milder than unconsciousness.
    assert.match(await turn(4),/milder than the effect still running, no change/);
    assert.deepEqual(gasClocks(near),{unconscious:1491,gasSevere:286,gasMild:0});
  });

  test("a milder roll on the last phase of a worse effect applies, since that effect ends with the phase",async()=>{
    const {near}=await gassed();
    near.system.personalEffects={unconscious:0,stunned:0,blind:0,gasSevere:1,gasMild:0};
    const [report]=await withDice([6],()=>command("next"));
    assert.match(report,/Near: tear gas 1d6 6; Mild gas 3\.8 seconds/);
    assert.deepEqual(gasClocks(near),{unconscious:0,gasSevere:0,gasMild:19});
  });
  test("a phase end retried after its roll was saved does not roll again and applies once",async()=>{
    const {near}=await gassed();
    const original=near.update.bind(near);
    near.update=async update=>"system.personalEffects" in update?undefined:original(update);
    const dice=nextDice(5,1,1);
    try {
      await assert.rejects(command("next"),/Near's tear gas effects was cancelled before it saved/);
      assert.deepEqual(gasClocks(near),{unconscious:0,gasSevere:0,gasMild:0});
      assert.deepEqual(saved.pending.filter(hit=>hit.gas).map(hit=>[hit.actorUuid,hit.effectRoll]),[[near.uuid,5]]);
      assert.deepEqual(saved.gasRolls.people,[near.uuid]);
      near.update=async update=>{const result=await original(update);if("system.personalEffects" in update)throw new Error("render hook failed");return result;};
      await assert.rejects(command("next"),/render hook failed/);
      assert.deepEqual(gasClocks(near),{unconscious:0,gasSevere:0,gasMild:20},"written, not yet ticked");
      near.update=original;
      assert.match(await command("next"),/Near: tear gas effects from this hit already applied/);
      assert.deepEqual(gasClocks(near),{unconscious:0,gasSevere:0,gasMild:19});
      assert.equal(dice.left.length,2,"the saved 5 was used; no further die was rolled");
    } finally {dice.restore();}
  });

  test("a tear gas cloud affects fire like smoke: it blocks a laser and costs a gun its cloud penalty",async()=>{
    const {roadDrawing}=await import("./support/gameplay-fixture.mjs");
    const p=driver("Shooter"),q=driver("Target driver"),a=vehicle("Gun car",p),b=vehicle("Target car",q);game.actors.push(p,q,a,b);
    token(a,0,400,0);const target=token(b,0,0,180);const weapon=await gun(a);canvas.scene=scene;
    await command("start");
    const clear=Number(/"visibility":(-?\d+)/.exec(await command("attack",a,{itemId:weapon.id,person:p.id,targetUuid:target.uuid,side:"front"}))?.[1]??0);
    for(let i=0;i<5;i++)await command("next");
    roadDrawing({x:0,y:200,rotation:0,levels:["defaultLevel0000"],shape:{width:50,height:100},flags:{"ballistic-asphalt":{hazard:{kind:"irritant",created:1,checked:[]}}}});
    const gas=Number(/"visibility":(-?\d+)/.exec(await command("attack",a,{itemId:weapon.id,person:p.id,targetUuid:target.uuid,side:"front"}))[1]);
    assert.equal(gas,clear-2,"one inch of cloud: two half-inch steps");
    for(let i=0;i<5;i++)await command("next");
    weapon.system.kind="laser";a.system.power={value:50,max:50};
    await a.createEmbeddedDocuments("Item",[{name:"Plant",type:"component",system:{kind:"plant",durability:{value:10,max:10}}}]);
    await assert.rejects(command("attack",a,{itemId:weapon.id,person:p.id,targetUuid:target.uuid,side:"front"}),/A smoke, paint or gas cloud blocks this beam weapon\./);
  });

  test("moving through tear gas has no contact effect on a vehicle or a pedestrian",async()=>{
    const p=driver("Driver"),car=vehicle("Car",p);game.actors.push(p,car);const counter=token(car,0,800,0);
    const w=walker("Walker",300,400);w.system.pedestrian={pace:"run"};canvas.scene=scene;
    await command("setupPersonal",w,{preset:"gasMask"});const mask=w.items.at(-1);await command("wearPersonalVision",w,{itemId:mask.id,mode:"worn"});
    await command("start");Object.assign(car.system,{speed:40,handling:3});
    const gas=(x,y,width,height)=>roadDrawing({x,y,rotation:0,shape:{width,height},flags:{"ballistic-asphalt":{hazard:{kind:"irritant",created:1,checked:[]}}}});
    // One cloud across the car's first inch ahead, one across the walker's step.
    const road=gas(-50,650,200,150),path=gas(300,400,200,200);
    const before=JSON.stringify([car.system.handling,car.system.tires,car.system.turnState?.paintedUntil??null,car.system.turnState?.fireEffects,car.system.burning??false,car.system.armor]);
    const driven=await command("move",car,{tokenUuid:counter.uuid,kind:"straight",distance:1});
    // The contact is named, as for smoke, and does nothing.
    assert.equal(driven,"Car: moved 1 inches; 1/1 this phase. Car, tear gas: direct contact.");
    assert.equal(JSON.stringify([car.system.handling,car.system.tires,car.system.turnState?.paintedUntil??null,car.system.turnState?.fireEffects,car.system.burning??false,car.system.armor]),before,"nothing on the car changed");
    const walked=await command("movePedestrian",w,{dx:1,dy:0});
    assert.doesNotMatch(walked,/gas|irritant/i);
    assert.notEqual(mask.system.painted,true,"gas does not coat a mask");
    assert.deepEqual(gasClocks(w),{unconscious:0,gasSevere:0,gasMild:0});
    // Only the bookkeeping of who is in the field, as for smoke; a person on foot is not recorded.
    assert.deepEqual([road,path].map(field=>field.flags["ballistic-asphalt"].hazard.checked),[[car.uuid],[]]);
    assert.equal(saved.pending.length,0,"nothing queued");
  });

  test("a queued rider's roll is still written if the rider has dismounted by then",async()=>{
    const {far}=await gassed();
    // Far rolled as a cycle rider; the queue stalled and Far is now on foot, away from the cloud.
    saved.pending.push({actorUuid:far.uuid,effectRoll:3,gas:{turn:`${saved.id}:${saved.turn}`,phase:saved.phase},cause:"tear gas",rider:"Actor.cycleGone"});
    setSaved(saved);
    const report=await command("next");
    assert.match(report,/Far: tear gas 1d6 3; Severe gas 60 seconds/);
    assert.equal(gasClocks(far).gasSevere,300);
  });
});

// ---- The phase-end exposure on its own: riders, cars, levels, two clouds ----
function exposureScene() {
  const person=(id,name,system={},items=[])=>({id,uuid:`Actor.${id}`,name,type:"driver",items,system:{health:{value:3},bodyArmor:{value:0},onFoot:true,...system}});
  const mask={system:{personal:true,personalVision:"mask",wearMode:"worn",durability:{value:1}}};
  const people=[
    person("rider","Rider",{onFoot:false,seatedVehicle:"Actor.cycle"}),person("side","Passenger",{onFoot:false,seatedVehicle:"Actor.cycle"}),
    person("driver","Driver",{onFoot:false,seatedVehicle:"Actor.car"}),
    person("walker","Walker"),person("masked","Masked",{},[mask]),person("armored","Armored",{bodyArmorType:"improved",bodyArmor:{value:3}}),
    person("corpse","Corpse",{health:{value:0}}),person("upstairs","Upstairs"),person("clear","Clear")];
  const cycle={uuid:"Actor.cycle",name:"Cycle",type:"vehicle",system:{design:{body:"cycleMedium",sidecar:"light"},crew:[{actorId:"rider",role:"driver"},{actorId:"side",role:"passenger"}],sidecar:{attached:true,passengerId:"side"},tires:[],armor:{}}};
  const car={uuid:"Actor.car",name:"Sedan",type:"vehicle",system:{design:{body:"midsize"},crew:[{actorId:"driver",role:"driver"}],tires:[],armor:{}}};
  const at=(uuid,actor,x,y,level="ground",length=0.25,width=0.25)=>({uuid:`Scene.s1.Token.${uuid}`,actor,actorLink:true,level,shape:{pose:{x,y,rotation:0},length,width,scale:100}});
  const byId=id=>people.find(entry=>entry.id===id);
  const tokens=[at("c",cycle,5,5,"ground",0.5,0.25),at("s",car,5.3,5.3,"ground",1,0.5),at("w",byId("walker"),5,5.4),at("m",byId("masked"),5.3,5),at("a",byId("armored"),4.7,5),at("x",byId("corpse"),5,4.7),at("u",byId("upstairs"),5.2,5.2,"upper"),at("f",byId("clear"),8,8)];
  const sceneDoc={id:"s1",grid:{size:100,distance:15},tokens:{contents:tokens},drawings:[]};
  globalThis.game={scenes:{get:id=>id==="s1"?sceneDoc:undefined},actors:{get:id=>byId(id),find:fn=>people.find(fn)}};
  // Two overlapping 1-inch clouds on the ground level.
  const zones=[{data:{kind:"irritant"},levels:["ground"],pose:{x:5,y:5,rotation:0},length:1,width:1},{data:{kind:"irritant"},levels:["ground"],pose:{x:5.2,y:5.2,rotation:0},length:1,width:1},{data:{kind:"smoke"},levels:["ground"],pose:{x:8,y:8,rotation:0},length:1,width:1}];
  const rolls=[];
  const deps={tokenPose:entry=>entry.shape,scenes:()=>[sceneDoc],roll:async()=>{rolls.push(1);return {total:4,dice:[4]};},
    roadZones:(_scene,_scale,_state,{token}={})=>zones.filter(zone=>!token||zone.levels.includes(token.level))};
  return {state:{id:"e1",active:true,turn:2,phase:3,participants:[],pending:[]},deps,rolls,zones};
}

test("an exposed cycle rider and a walker roll once, even in two clouds; everyone else is safe",async()=>{
  const {state,deps,rolls}=exposureScene();
  const reports=await tearGasExposures(state,deps);
  assert.deepEqual(state.pending.map(hit=>[hit.actorUuid,hit.effectRoll,hit.gas,hit.rider??null]),[["Actor.rider",4,{turn:"e1:2",phase:3},"Actor.cycle"],["Actor.walker",4,{turn:"e1:2",phase:3},null]]);
  assert.equal(rolls.length,2);
  assert.deepEqual(reports,["Tear gas, this turn's roll: Rider: 1d6 [4] = 4; Walker: 1d6 [4] = 4."]);
  assert.deepEqual(state.gasRolls,{turn:"e1:2",people:["Actor.rider","Actor.walker"]});
  // A later phase of the same turn: nobody rolls again.
  state.phase=4;state.pending=[];
  assert.deepEqual(await tearGasExposures(state,deps),[]);
  assert.equal(rolls.length,2);
  // The next turn: they roll again.
  state.turn=3;state.phase=1;
  await tearGasExposures(state,deps);
  assert.equal(rolls.length,4);
  assert.deepEqual(state.gasRolls,{turn:"e1:3",people:["Actor.rider","Actor.walker"]});
});

test("someone who walks into a cloud later in the turn rolls at that phase end",async()=>{
  const {state,deps,zones}=exposureScene();
  const kept=zones.splice(0,2);
  assert.deepEqual(await tearGasExposures(state,deps),[],"no tear gas on the scene: nothing rolls");
  zones.push(...kept);state.phase=5;
  await tearGasExposures(state,deps);
  assert.deepEqual(state.pending.map(hit=>hit.gas.phase),[5,5]);
});

// ---- Going off inside a vehicle (Sacha, 2026-12-25, #17) ------------------
const insideGrenade=(vehicle,extra={})=>({id:"g1",actor:"Actor.driver",scene:"s1",type:"irritant",fuse:"impact",status:"landed",landsAt:0,detonatesAt:0,origin:{x:5,y:5},position:{x:5,y:5},insideVehicle:vehicle,...extra});

test("a tear gas grenade going off inside a car: its occupants roll, once a turn for a minute; no cloud is placed",async()=>{
  const {state,deps,rolls,zones}=exposureScene();
  zones.length=0;state.grenades=[insideGrenade("Actor.car")];
  const created=[];game.scenes.get("s1").createEmbeddedDocuments=async(...args)=>{created.push(args);return [{}];};
  const [report]=await resolveGrenades(state,deps);
  assert.match(report,/^irritant grenade went off inside Sedan: tear gas fills it for one minute; .*without a gas mask rolls once a turn\. No cloud is placed outside\.$/);
  assert.deepEqual([state.pending,created,state.grenades],[[],[],[]]);
  assert.deepEqual(state.insideGas,[{vehicle:"Actor.car",expiresPhase:7+300}]);
  assert.deepEqual(await tearGasExposures(state,deps),["Tear gas, this turn's roll: Driver (inside Sedan): 1d6 [4] = 4."]);
  assert.deepEqual(state.pending.map(hit=>[hit.actorUuid,hit.effectRoll,hit.gas]),[["Actor.driver",4,{turn:"e1:2",phase:3}]]);
  // Once a turn; again the next turn; a second grenade inside starts the minute again and adds no roll.
  state.phase=4;assert.deepEqual(await tearGasExposures(state,deps),[]);
  state.turn=3;state.phase=1;state.grenades=[insideGrenade("Actor.car",{id:"g2"})];
  await resolveGrenades(state,deps);await tearGasExposures(state,deps);
  assert.equal(rolls.length,2);assert.deepEqual(state.insideGas,[{vehicle:"Actor.car",expiresPhase:10+300}]);
  // The last phase of the minute, then the gas is gone and so is its record.
  state.turn=62;state.phase=5;await tearGasExposures(state,deps);assert.equal(rolls.length,3);
  state.turn=63;state.phase=1;assert.deepEqual(await tearGasExposures(state,deps),[]);
  assert.equal(rolls.length,3);assert.equal(state.insideGas,undefined);
});

test("gas inside spares the masked, the dead and whoever has left; a cycle's rider and sidecar passenger both roll",async()=>{
  const {state,deps,zones}=exposureScene();zones.length=0;
  const driver=game.actors.get("driver"),mask=game.actors.get("masked").items;
  state.insideGas=[{vehicle:"Actor.car",expiresPhase:400}];
  driver.items=mask;assert.deepEqual(await tearGasExposures(state,deps),[],"masked");
  driver.items=[];driver.system.health.value=0;assert.deepEqual(await tearGasExposures(state,deps),[],"dead");
  // Getting out leaves the person on foot, with a pace, in the encounter.
  driver.system.health.value=3;Object.assign(driver.system,{onFoot:true,seatedVehicle:"",pedestrian:{pace:"stationary"}});state.participants=["Actor.driver"];assert.deepEqual(await tearGasExposures(state,deps),[],"got out");
  assert.equal(state.gasRolls,undefined);
  state.insideGas=[{vehicle:"Actor.cycle",expiresPhase:400}];
  await tearGasExposures(state,deps);
  assert.deepEqual(state.pending.map(hit=>hit.actorUuid),["Actor.rider","Actor.side"]);
});

test("a rider in a cloud on a gassed cycle still rolls only once a turn",async()=>{
  const {state,deps}=exposureScene();state.insideGas=[{vehicle:"Actor.cycle",expiresPhase:400}];
  await tearGasExposures(state,deps);
  assert.deepEqual(state.pending.map(hit=>hit.actorUuid),["Actor.rider","Actor.walker","Actor.side"]);
});

test("through the real commands: a dropped tear gas grenade gasses the crew that phase, and a mask protects",async()=>{
  resetGameplay();
  const p=driver("Thrower"),a=vehicle("Gas car",p),g=driver("Gunner");
  for(const person of [p,g]){person.system.onFoot=false;person.system.seatedVehicle=a.uuid;}
  a.system.crew.push({actorId:g.id,role:"gunner"});game.actors.push(p,a,g);token(a,400,400,0);canvas.scene=scene;
  await command("setupPersonal",p,{preset:"irritantGrenade",impactFuse:true});const item=p.items.at(-1);
  await command("setupPersonal",g,{preset:"gasMask"});g.items.at(-1).system.wearMode="worn";
  await command("start");
  // A natural 2 drops it inside.
  const Base=Roll;
  globalThis.Roll=class extends Base{async evaluate(){await super.evaluate();if(this.formula==="2d6"){this.total=2;this.dice=[{results:[{result:1,active:true},{result:1,active:true}]}];}return this;}};
  let report="";
  try{await command("throwGrenade",p,{itemId:item.id,x:2.25,y:4.5,firingSide:"left"});for(let n=0;n<6&&!/went off inside/.test(report);n++)report=await command("next");}
  finally{globalThis.Roll=Base;}
  assert.match(report,/irritant grenade went off inside Gas car/);
  // It lands and goes off as the new phase begins; the crew roll as that phase ends.
  report=await command("next");
  assert.match(report,/Tear gas, this turn's roll: Thrower \(inside Gas car\): 1d6 \[3\] = 3\./);
  assert.match(report,/Thrower: tear gas 1d6 3; Severe gas 60 seconds/);
  assert.equal(gasClocks(p).gasSevere,300);
  assert.deepEqual(gasClocks(g),{unconscious:0,gasSevere:0,gasMild:0},"masked");
  assert.equal(scene.drawings.length,0);assert.equal(saved.insideGas.length,1);
});
