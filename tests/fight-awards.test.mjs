// SPDX-License-Identifier: GPL-3.0-only
// What a fight earns the people in it (issue #590; Classic 2014 pp. 38-39, 41-43).
import test from "node:test";
import assert from "node:assert/strict";
import {vehicleOut,witnessed,aceMilestones,fightAwards,awardTotals,DEATHS} from "../module/rules/fight-awards.mjs";

const person=(id,more={})=>({id,name:id,side:"",prestige:0,kills:0,hurt:false,dead:false,onFoot:false,footAttack:false,out:null,left:false,quit:false,...more});
const car=(id,crew,more={})=>({id,name:id,side:"",crew,driver:crew[0]?{person:crew[0],skill:"driving"}:null,gunners:[],out:null,left:false,working:true,salvageable:false,...more});
const by=(vehicle,crew,more={})=>({vehicle,person:crew[0],skill:"gunnery",hand:false,driver:{person:crew[0],skill:"driving"},crew,...more});
const foot=(id,skill="handgunner")=>({vehicle:null,person:id,skill,hand:true,driver:null,crew:[]});
const duel=(more={})=>({kind:"arena",counts:true,vehicles:[car("A",["ann"],{gunners:["ann"]}),car("B",["bob"],{working:false,out:{reason:"helpless",by:by("A",["ann"])}})],people:[person("ann"),person("bob")],attacks:[{from:"A",to:"B"}],...more});
const totals=(result,id)=>awardTotals(result.people.find(row=>row.id===id)?.lines??[]);
const keys=(result,id)=>(result.people.find(row=>row.id===id)?.lines??[]).map(line=>line.key).sort();

test("a vehicle is beaten when it can neither move nor fire, gives up or is abandoned",()=>{
  assert.equal(vehicleOut({}),null);
  assert.equal(vehicleOut({canMove:false}),null,"it can still fire");
  assert.equal(vehicleOut({canFire:false}),null,"it can still move");
  assert.equal(vehicleOut({canMove:false,canFire:false}),"helpless");
  assert.equal(vehicleOut({canMove:false,surrendered:true}),"surrendered");
  assert.equal(vehicleOut({aboard:0}),"abandoned");
  assert.equal(vehicleOut({aboard:0,crewed:false}),null,"it never had a crew");
  assert.equal(vehicleOut({destroyed:true}),"destroyed");
  assert.equal(vehicleOut({escaped:true,canMove:false,canFire:false}),null,"it got away");
});

test("a road fight counts only when a TV crew saw it",()=>{
  assert.equal(witnessed({kind:"arena"}),true);
  assert.deepEqual([1,2,3,6].map(die=>witnessed({kind:"road",die})),[true,true,false,false]);
  assert.equal(witnessed({kind:"road",die:4,chance:4}),true);
  assert.equal(witnessed({kind:"road",die:1,chance:0}),false);
  assert.throws(()=>witnessed({kind:"road",die:null}));
});

test("an arena duel pays the winner who drove and fired, and the loser",()=>{
  const result=fightAwards(duel());
  assert.equal(result.winner,"A");
  // Driving 1 and a kill 1; gunnery the same; 3 general for the win; prestige 1 combat, 2 win, 2 kill.
  assert.deepEqual(totals(result,"ann"),{prestige:5,general:3,specific:{driving:2,gunnery:2}});
  assert.equal(result.people.find(row=>row.id==="ann").kills,1);
  // The loser: 1 for driving, 1 general for surviving, prestige 1 for combat less 1 for the car.
  assert.deepEqual(totals(result,"bob"),{prestige:0,general:1,specific:{driving:1}});
});

test("a separate gunner gets the gunnery points and shares the kill's prestige",()=>{
  const crew=["ann","gus"],facts=duel({people:[person("ann"),person("gus"),person("bob")],vehicles:[car("A",crew,{gunners:["gus"]}),car("B",["bob"],{out:{reason:"destroyed",by:by("A",crew,{person:"gus"})}})]});
  const result=fightAwards(facts);
  assert.deepEqual(totals(result,"ann").specific,{driving:2});
  assert.deepEqual(totals(result,"gus").specific,{gunnery:2});
  assert.equal(totals(result,"gus").prestige,5);
});

test("an unseen road fight pays skill points and no prestige, not even a kill",()=>{
  const result=fightAwards(duel({kind:"road",counts:false}));
  assert.deepEqual(totals(result,"ann"),{prestige:0,general:1,specific:{driving:2,gunnery:2}});
  assert.equal(result.people.find(row=>row.id==="ann").kills,0);
  assert.deepEqual(totals(result,"bob"),{prestige:0,general:0,specific:{driving:1}});
});

test("winning a road fight while outnumbered pays 2",()=>{
  const facts=duel({kind:"road",people:[person("ann"),person("bob",{side:"gang"}),person("cat",{side:"gang"})]});
  facts.vehicles[1].side="gang";facts.vehicles.push(car("C",["cat"],{side:"gang",left:true}));facts.attacks.push({from:"C",to:"A"});
  const result=fightAwards(facts);
  assert.equal(result.outnumbered,true);assert.equal(totals(result,"ann").general,2);
  assert.ok(!keys(result,"cat").includes("win"));
});

test("nobody wins while a foe can still fight, and a teammate wins with the side",()=>{
  const facts=duel();facts.vehicles[1].out=null;
  assert.equal(fightAwards(facts).winner,null);
  const team=duel({people:[person("ann",{side:"red"}),person("bob"),person("rae",{side:"red"})]});
  team.vehicles[0].side="red";team.vehicles.push(car("R",["rae"],{side:"red",out:{reason:"destroyed",by:by("B",["bob"])}}));team.attacks.push({from:"B",to:"R"});
  const result=fightAwards(team);
  assert.equal(result.winner,"red");assert.ok(keys(result,"rae").includes("win"));
  assert.equal(result.people.find(row=>row.id==="bob").kills,1);
});

test("hitting your own side is neither combat nor a kill",()=>{
  const facts=duel({people:[person("ann",{side:"red"}),person("bob",{side:"red"})]});facts.vehicles.forEach(entry=>{entry.side="red";});
  assert.deepEqual(fightAwards(facts).people,[]);
});

test("a crash nobody is credited with is a loss but no kill",()=>{
  const facts=duel();facts.vehicles[1].out={reason:"helpless",by:null};
  const result=fightAwards(facts);
  assert.equal(result.people.find(row=>row.id==="ann").kills,0);
  assert.ok(keys(result,"bob").includes("lostVehicle"));
});

test("on foot: entering combat, downing a pedestrian and beating a vehicle",()=>{
  const people=[person("pat",{onFoot:true,footAttack:true}),person("bob"),person("cat",{onFoot:true,out:{by:foot("pat")}})];
  const facts=duel({people,vehicles:[car("B",["bob"],{out:{reason:"helpless",by:foot("pat")}})],attacks:[{from:"pat",to:"B"},{from:"pat",to:"cat"}]});
  const pat=totals(fightAwards(facts),"pat");
  assert.deepEqual(pat.specific,{handgunner:6});
  // General: 3 for the win and 1 for going in on foot. Prestige: combat 1, win 2, kill 2, hand weapons 1.
  assert.equal(pat.general,4);assert.equal(pat.prestige,6);
});

test("a vehicle gets nothing for downing someone on foot",()=>{
  const facts=duel({people:[person("ann"),person("cat",{onFoot:true,out:{by:by("A",["ann"])}})],vehicles:[car("A",["ann"],{gunners:["ann"]})],attacks:[{from:"A",to:"cat"}]});
  const result=fightAwards(facts);
  assert.deepEqual(totals(result,"ann").specific,{driving:1,gunnery:1});
  assert.equal(result.people.find(row=>row.id==="ann").kills,0);
});

test("a hand weapon fired from a vehicle earns prestige for the kill and no skill points",()=>{
  const facts=duel();facts.vehicles[0].gunners=[];facts.vehicles[1].out.by=by("A",["ann"],{skill:"handgunner",hand:true});
  assert.deepEqual(totals(fightAwards(facts),"ann"),{prestige:5,general:3,specific:{driving:1}});
});

test("prestige for famous foes, injury, leaving and death",()=>{
  for(const [prestige,extra] of [[14,0],[15,1],[20,1],[21,2]]) {
    const facts=duel({people:[person("ann"),person("bob",{prestige})]});
    assert.equal(totals(fightAwards(facts),"ann").prestige,5+extra,`occupant prestige ${prestige}`);
  }
  assert.equal(totals(fightAwards(duel({people:[person("ann"),person("bob",{hurt:true})]})),"bob").prestige,-1);
  assert.equal(totals(fightAwards(duel({people:[person("ann"),person("bob",{quit:true})]})),"bob").prestige,-1);
  const away=duel();Object.assign(away.vehicles[1],{out:null,left:true,working:true});
  assert.equal(totals(fightAwards(away),"bob").prestige,0);
  assert.equal(totals(fightAwards({...away,kind:"road"}),"bob").prestige,1);
  for(const [death,{prestige}] of Object.entries(DEATHS)) {
    const dead=totals(fightAwards(duel({people:[person("ann"),person("bob",{dead:true,hurt:true,death})]})),"bob");
    assert.deepEqual(dead,{prestige:1+prestige,general:0,specific:{}},death);
  }
});

test("a wreck worth salvaging gives a general point",()=>{
  const facts=duel();facts.vehicles[1].salvageable=true;
  assert.equal(totals(fightAwards(facts),"ann").general,4);
});

test("the fifth and tenth confirmed kills each pay once",()=>{
  assert.deepEqual(aceMilestones(3,1),[]);
  assert.deepEqual(aceMilestones(4,1).map(entry=>entry.amount),[5]);
  assert.deepEqual(aceMilestones(5,1),[]);
  assert.deepEqual(aceMilestones(4,6).map(entry=>entry.amount),[5,10]);
  assert.equal(totals(fightAwards(duel({people:[person("ann",{kills:9}),person("bob")]})),"ann").prestige,15);
});

test("someone who got out of a vehicle with no named side stays on its side",()=>{
  const ann=person("ann",{footAttack:true}),bob=person("bob"),cal=person("cal");
  const beaten=car("B",["bob"],{out:{reason:"destroyed",by:foot("ann")}}),attacks=[{from:"B",to:"A"},{from:"ann",to:"B"}];
  // Her car still stands: car and driver are one side, and it won.
  const both=fightAwards({kind:"road",counts:true,vehicles:[car("A",["ann"]),beaten],people:[ann,bob],attacks});
  assert.equal(both.winner,"A");assert.ok(keys(both,"ann").includes("roadWin"));
  // Her car is beaten and she wins on foot, against two.
  const lost=car("A",["ann"],{aboard:[],out:{reason:"destroyed",by:by("B",["bob"])}}),second=car("C",["cal"],{out:{reason:"destroyed",by:foot("ann")}});
  const alone=fightAwards({kind:"road",counts:true,vehicles:[lost,beaten,second],people:[ann,bob,cal],attacks:[...attacks,{from:"ann",to:"C"}]});
  assert.equal(alone.winner,"A");assert.equal(alone.outnumbered,true);
  assert.ok(keys(alone,"ann").includes("roadWinOutnumbered"));assert.ok(keys(alone,"ann").includes("win"));
  // Fire between a car and its own driver is no combat.
  assert.deepEqual(fightAwards({kind:"road",counts:true,vehicles:[car("A",["ann"])],people:[ann],attacks:[{from:"ann",to:"A"}]}).people,[]);
});

test("someone fighting on foot counts as an opponent when their vehicle took no part",()=>{
  const result=fightAwards({kind:"road",counts:true,vehicles:[car("A",["ann"]),car("B",["bob"],{out:{reason:"destroyed",by:foot("ann")}})],people:[person("ann",{footAttack:true}),person("bob")],attacks:[{from:"ann",to:"B"}]});
  assert.equal(result.winner,"A");assert.equal(result.outnumbered,false);
  assert.ok(keys(result,"ann").includes("roadWin"));
});

test("a skill award without its skill is refused",()=>assert.throws(()=>awardTotals([{type:"specific",amount:1}]),/needs its skill/));

test("someone who got out before their vehicle left can still win on foot",()=>{
  const facts=duel({vehicles:[car("A",["ann","gus"],{left:true,aboard:["gus"]}),car("B",["bob"],{out:{reason:"destroyed",by:foot("ann")}})],people:[person("ann",{footAttack:true}),person("gus"),person("bob")],attacks:[{from:"A",to:"B"},{from:"ann",to:"B"}]});
  const result=fightAwards(facts),row=id=>result.people.find(entry=>entry.id===id);
  assert.equal(result.winner,"A");assert.equal(row("ann").winner,true);assert.equal(row("gus").winner,false);
  assert.ok(!keys(result,"ann").includes("leftArena"));assert.ok(keys(result,"gus").includes("leftArena"));
});

test("a rescued crew member's awards do not hang on the order of the vehicles",()=>{
  const beaten=car("R",["rae"],{side:"red",aboard:[],out:{reason:"destroyed",by:by("B",["bob"])}}),rescuer=car("A",["ann","rae"],{side:"red"}),foe=car("B",["bob"],{out:{reason:"destroyed",by:by("A",["ann","rae"])}});
  const facts=vehicles=>duel({vehicles,people:[person("ann"),person("rae"),person("bob")],attacks:[{from:"B",to:"R"},{from:"A",to:"B"}]});
  const one=fightAwards(facts([beaten,rescuer,foe])),other=fightAwards(facts([rescuer,beaten,foe]));
  for(const id of ["ann","rae","bob"])assert.deepEqual(keys(one,id),keys(other,id),id);
  assert.equal(keys(one,"rae").filter(key=>key==="lostVehicle").length,1);assert.ok(keys(one,"rae").includes("arenaWin"));
});

test("a rescued crew member is on the side they came with, whatever the order, when no vehicle has a side",()=>{
  const beaten=car("R",["rae"],{aboard:[],out:{reason:"destroyed",by:by("B",["bob"])}}),rescuer=car("A",["ann","rae"]),foe=car("B",["bob"],{out:{reason:"destroyed",by:by("A",["ann","rae"])}});
  const facts=vehicles=>duel({vehicles,people:[person("ann",{ride:"A"}),person("rae",{ride:"R"}),person("bob",{ride:"B"})],attacks:[{from:"B",to:"R"},{from:"A",to:"B"}]});
  const one=fightAwards(facts([beaten,rescuer,foe])),other=fightAwards(facts([foe,rescuer,beaten]));
  for(const result of [one,other]){assert.equal(result.winner,"A");assert.equal(result.people.find(row=>row.id==="rae").winner,false);}
  for(const id of ["ann","rae","bob"])assert.deepEqual(keys(one,id),keys(other,id),id);
});

test("a famous passenger counts only when aboard as the credited attack struck",()=>{
  const beaten=(more,out={})=>duel({vehicles:[car("A",["ann"]),car("B",["bob","star"],{...more,out:{reason:"destroyed",by:by("A",["ann"]),...out}})],people:[person("ann"),person("bob"),person("star",{prestige:21})]});
  assert.ok(keys(fightAwards(beaten({})),"ann").includes("famousFoe"));
  assert.ok(!keys(fightAwards(beaten({aboard:["bob"]})),"ann").includes("famousFoe"));
  assert.ok(keys(fightAwards(beaten({aboard:[]},{aboard:["bob","star"]})),"ann").includes("famousFoe"),"got out of the wreck afterwards");
});

test("someone who fought on foot and got back in falls with their vehicle",()=>{
  const facts=aboard=>duel({vehicles:[car("A",["ann"]),car("B",["bob"],{aboard,out:{reason:"surrendered",by:by("A",["ann"])}})],people:[person("ann"),person("bob",{footAttack:true})],attacks:[{from:"bob",to:"A"},{from:"A",to:"B"}]});
  assert.equal(fightAwards(facts(["bob"])).winner,"A");
  assert.equal(fightAwards(facts([])).winner,null,"on foot, he is still in the fight");
});
