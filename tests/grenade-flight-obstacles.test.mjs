// SPDX-License-Identifier: GPL-3.0-only
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import {grenadeFlightCounters,grenadeFlightSampleStep,recordGrenadeFlightCounters,grenadeFlightImpacts,resolveGrenadeFlightHistory} from "../module/rules/grenades.mjs";
import {saved,scene,driver,vehicle,token,command,phases,resetGameplay,gmNotices} from "./support/gameplay-fixture.mjs";

const schedule={activatedAt:3,landsAt:8};
const counter=(id,x,y,extra={})=>({id,x,y,rotation:0,length:1,width:0.5,...extra});

test("flight snapshots map each end of phase to the next share of the flight",()=>{
  assert.equal(grenadeFlightSampleStep(schedule,2),null);
  assert.equal(grenadeFlightSampleStep(schedule,3),1);
  assert.equal(grenadeFlightSampleStep(schedule,7),5);
  assert.equal(grenadeFlightSampleStep(schedule,8),null);
  assert.equal(grenadeFlightSampleStep({activatedAt:4,landsAt:4},4),null);
});

test("the first snapshot for a step is kept when an end-of-phase pass repeats",()=>{
  const first=recordGrenadeFlightCounters(undefined,schedule,4,[counter("a",1,1)]);
  assert.equal(first.step,2);assert.deepEqual(first.snapshots,[{step:2,counters:[counter("a",1,1)]}]);
  const repeat=recordGrenadeFlightCounters(first.snapshots,schedule,4,[counter("a",9,9)]);
  assert.equal(repeat.step,null);assert.deepEqual(repeat.snapshots,first.snapshots);
  const late=recordGrenadeFlightCounters(first.snapshots,schedule,8,[counter("a",9,9)]);
  assert.equal(late.step,null);assert.deepEqual(late.snapshots,first.snapshots);
});

test("malformed flight snapshots are refused rather than repaired",()=>{
  assert.deepEqual(grenadeFlightCounters(undefined,schedule),[]);
  assert.throws(()=>grenadeFlightCounters(null,schedule),/must be an array/);
  assert.throws(()=>grenadeFlightCounters([{step:6,counters:[]}],schedule),/Flight step/);
  assert.throws(()=>grenadeFlightCounters([{step:1.5,counters:[]}],schedule),/Flight step/);
  assert.throws(()=>grenadeFlightCounters([{step:1,counters:[]},{step:1,counters:[]}],schedule),/repeat a step/);
  assert.throws(()=>grenadeFlightCounters([{step:1}],schedule),/counter list/);
  assert.throws(()=>grenadeFlightCounters([{step:1,counters:[{x:1,y:1,rotation:0,length:1,width:0.5}]}],schedule),/identifier/);
  assert.throws(()=>grenadeFlightCounters([{step:1,counters:[counter("a",1,Number.NaN)]}],schedule),/Counter Y/);
  assert.throws(()=>grenadeFlightCounters([{step:1,counters:[counter("a",1,1,{width:0})]}],schedule),/Counter width/);
  assert.throws(()=>grenadeFlightCounters([{step:1,counters:[counter("a",1,1),counter("a",2,2)]}],schedule),/repeat a counter/);
  assert.throws(()=>recordGrenadeFlightCounters([{step:9,counters:[]}],schedule,4,[]),/Flight step/);
});

// Path runs from x 4.25 to x 2.25 along y 4.5; a counter centred at x 3.0 has
// edges at x 3.25 (half way, step 3) and x 2.75 (three quarters, step 4).
const origin={x:4.25,y:4.5},target={x:2.25,y:4.5},blocker=counter("blocker",3,4.5);
test("each share of the path meets only the counters recorded for that phase",()=>{
  const away=counter("blocker",3,8.5),snapshots=[1,2,3,4,5].map(step=>({step,counters:[step===3?blocker:away]}));
  const hit=grenadeFlightImpacts(origin,target,schedule,{snapshots});
  assert.deepEqual(hit.missingSteps,[]);assert.equal(hit.history.length,1);
  assert.equal(hit.history[0].id,"blocker");assert.equal(hit.history[0].stamp,6);assert.deepEqual(hit.history[0].point,{x:3.25,y:4.5});
  const late=[1,2,3,4,5].map(step=>({step,counters:[step===5?blocker:away]}));
  assert.deepEqual(grenadeFlightImpacts(origin,target,schedule,{snapshots:late,current:[blocker]}).history,[]);
});

test("missing steps use the counters at landing and are listed; walls cover the whole path",()=>{
  const away=counter("blocker",3,8.5),partial=grenadeFlightImpacts(origin,target,schedule,{snapshots:[{step:1,counters:[away]},{step:2,counters:[away]}],current:[blocker]});
  assert.deepEqual(partial.missingSteps,[3,4,5]);assert.deepEqual(partial.history.map(entry=>[entry.id,entry.stamp]),[["blocker",6],["blocker",7]]);
  const wall={id:"wall",a:{x:3.6,y:4},b:{x:3.6,y:5}},walled=grenadeFlightImpacts(origin,target,schedule,{snapshots:[1,2,3,4,5].map(step=>({step,counters:[]})),walls:[wall]});
  assert.equal(walled.history.length,1);assert.equal(walled.history[0].id,"wall");assert.ok(Math.abs(walled.history[0].fraction-0.325)<1e-9);
  const placed=grenadeFlightImpacts(origin,target,{activatedAt:4,landsAt:4},{current:[blocker]});
  assert.deepEqual(placed.missingSteps,[]);assert.equal(placed.history[0].id,"blocker");
});

beforeEach(resetGameplay);
function exactLanding() {
  const BaseRoll=Roll;
  globalThis.Roll=class extends BaseRoll{async evaluate(){await super.evaluate();if(this.formula==="2d6"){this.total=12;this.dice=[{results:[{result:6,active:true},{result:6,active:true}]}];}return this;}};
}
// A seated thrower in a car centred at (4.25, 4.5) throws an impact-fused smoke
// grenade to (2.25, 4.5). A second car starts well clear of the path at (3.0, 8.5).
async function flightScene(preset="smokeGrenade") {
  const p=driver("Seated grenadier"),a=vehicle("Grenade car",p);p.system.onFoot=false;p.system.seatedVehicle=a.uuid;
  const q=driver("Crossing driver"),other=vehicle("Crossing car",q);globalThis.game.actors.push(p,a,q,other);token(a,400,400,0);const crossing=token(other,275,800,0);globalThis.canvas.scene=scene;
  await command("setupPersonal",p,{preset,impactFuse:true});const item=p.items.at(-1);await command("start");exactLanding();
  await command("throwGrenade",p,{itemId:item.id,x:2.25,y:4.5,firingSide:"left"});
  return {crossing,into:()=>{crossing.y=400;},away:()=>{crossing.y=800;}};
}

for(const [label,change] of [["hidden",other=>{other.hidden=true;}],["since removed",other=>scene.deleteEmbeddedDocuments("Token",[other.id])]])
  test(`a struck counter that is ${label} is reported as a vehicle, with no name or id`,async()=>{
    const {crossing,into}=await flightScene();
    into();await phases(4);await change(crossing);await phases(1);
    const {landingReport}=saved.grenadeHistory[0];
    assert.match(landingReport,/solid-object impact at a vehicle during flight phase 3/);
    assert.doesNotMatch(landingReport,/Crossing car/);assert.ok(!landingReport.includes(crossing.uuid));
  });

for(const kind of ["smoke","paint"])for(const hidden of [true,false])
  test(`a ${kind} impact keeps follow-on reports for a ${hidden?"hidden":"visible"} vehicle on the right client`,async()=>{
    const {crossing,into}=await flightScene(`${kind}Grenade`),notices=gmNotices();
    into();crossing.hidden=hidden;
    const report=await phases(5);
    assert.match(report,hidden?/solid-object impact at a vehicle/:/solid-object impact at Crossing car/);
    assert.ok(!report.includes(crossing.uuid));
    if(hidden)assert.doesNotMatch(report,/Crossing car|Crossing driver/);
    const details=hidden?notices.join(" "):report;
    assert.ok(details.includes(`Crossing car, ${kind}: direct contact`));
    if(kind==="paint"){
      assert.match(details,/Crossing car: paint coating recorded/);
      assert.ok(crossing.actor.system.turnState.paintedUntil>saved.turn);
    }
  });

test("paint on hidden pedestrians' equipment is recorded and reported only to the GM",async()=>{
  const walker=driver("Hidden walker");
  walker.system.pedestrian={pace:"stationary"};
  game.actors.push(walker);
  token(walker,200,400,0).hidden=true;
  canvas.scene=scene;
  await command("setupPersonal",walker,{preset:"nightMask"});
  const mask=walker.items.at(-1);
  await command("wearPersonalVision",walker,{itemId:mask.id,mode:"worn"});
  await flightScene("paintGrenade");
  const notices=gmNotices();
  assert.doesNotMatch(await phases(5),/Hidden walker/);
  assert.match(notices.join(" "),/Hidden walker: paint recorded/);
  assert.equal(mask.system.painted,true);
});

test("a counter that crosses the path mid-flight deflects the grenade even after it moves on",async()=>{
  const {crossing,into,away}=await flightScene();
  await phases(2);into();await phases(1);away();
  assert.deepEqual(saved.grenades[0].flightCounters.map(entry=>[entry.step,entry.counters.map(item=>item.y)]),[[1,[8.5]],[2,[8.5]],[3,[4.5]]]);
  assert.ok(saved.grenades[0].flightCounters.every(entry=>entry.counters.every(item=>item.id===crossing.uuid)));
  await phases(2);
  const record=saved.grenadeHistory[0];
  assert.deepEqual(record.position,{x:3.25,y:4.5});assert.match(record.landingReport,/solid-object impact at Crossing car during flight phase 3/);assert.ok(!record.landingReport.includes(crossing.uuid));
  assert.doesNotMatch(record.landingReport,/no counter record/);
});

test("a counter that only reaches the path's earlier stretch after the grenade passes does not deflect it",async()=>{
  const {into}=await flightScene();
  await phases(4);into();await phases(1);
  const record=saved.grenadeHistory[0];
  assert.deepEqual(record.position,{x:2.25,y:4.5});assert.doesNotMatch(record.landingReport,/solid-object/);
});

test("a flight record without snapshots uses landing positions and says so",async()=>{
  const {into}=await flightScene();
  await phases(4);delete saved.grenades[0].flightCounters;into();await phases(1);
  const record=saved.grenadeHistory[0];
  assert.deepEqual(record.position,{x:3.25,y:4.5});assert.match(record.landingReport,/no counter record for flight phases 1, 2, 3, 4, landing positions used/);
});

test("a malformed flight record stops the phase advance before any effect",async()=>{
  await flightScene();await phases(1);
  const before={turn:saved.turn,phase:saved.phase};saved.grenades[0].flightCounters=[{step:7,counters:[]}];
  await assert.rejects(phases(1),/Flight step/);
  assert.deepEqual({turn:saved.turn,phase:saved.phase},before);assert.equal(saved.grenades[0].status,"flying");
});

test("an earlier wall takes precedence over a later mid-flight counter",()=>{
  const snapshots=[1,2,3,4,5].map(step=>({step,counters:step===3?[blocker]:[]})),wall={id:"wall",a:{x:3.6,y:4},b:{x:3.6,y:5}};
  const flight=grenadeFlightImpacts(origin,target,schedule,{snapshots,walls:[wall]});
  assert.deepEqual(flight.history.map(entry=>entry.id).sort(),["blocker","wall"]);
  const resolved=resolveGrenadeFlightHistory(origin,target,flight.history,{fuse:"impact"});
  assert.equal(resolved.impact.id,"wall");assert.deepEqual(resolved.position,{x:3.6,y:4.5});
  assert.throws(()=>grenadeFlightImpacts(origin,target,schedule,{current:null}),/must be an array/);
  assert.throws(()=>grenadeFlightImpacts(origin,target,schedule,{current:[blocker,blocker]}),/repeat a counter/);
});

test("a timer grenade bounces straight back off a counter that crossed its path mid-flight",async()=>{
  const p=driver("Seated grenadier"),a=vehicle("Grenade car",p);p.system.onFoot=false;p.system.seatedVehicle=a.uuid;
  const q=driver("Crossing driver"),other=vehicle("Crossing car",q);globalThis.game.actors.push(p,a,q,other);token(a,400,400,0);const crossing=token(other,275,800,0);globalThis.canvas.scene=scene;
  await command("setupPersonal",p,{preset:"smokeGrenade"});const item=p.items.at(-1);await command("start");exactLanding();
  await command("throwGrenade",p,{itemId:item.id,x:2.25,y:4.5,firingSide:"left"});
  await phases(2);crossing.y=400;await phases(1);crossing.y=800;await phases(2);
  const grenade=saved.grenades[0],die=Number(/solid-object bounce die (\d) \(impact during flight phase 3\)/.exec(grenade.landingReport)?.[1]);
  assert.equal(grenade.status,"landed");assert.ok(die>=1&&die<=6);
  assert.ok(Math.abs(grenade.position.x-(3.25+(die-1)*0.25))<1e-9);assert.ok(Math.abs(grenade.position.y-4.5)<1e-9);
});
