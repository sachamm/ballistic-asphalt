// SPDX-License-Identifier: GPL-3.0-only
// The record of a fight kept during an encounter (issue #590).
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,driver,vehicle,token,gun,command,phases,scene,saved} from "./support/gameplay-fixture.mjs";
import {newFight,updateFight,queueChange,fightFacts} from "../module/rules/fight-record.mjs";
import {fightAwards,awardTotals} from "../module/rules/fight-awards.mjs";
beforeEach(resetGameplay);

const ride=(id,crew,more={})=>({id,name:id,side:"",aboard:crew,driver:crew[0]?{person:crew[0],skill:"driving"}:null,mobile:true,armed:true,able:crew.length>0,selfArmed:false,destroyed:false,burning:false,...more});
const body=(id,more={})=>({id,name:id,side:"",foot:false,awake:true,dead:false,health:3,prestige:0,kills:0,...more});
const shot=(vehicle,person)=>({vehicle,person,skill:"gunnery",hand:false});
const entry=(fight,key)=>[...fight.vehicles,...fight.people].find(row=>row.key===key);

test("queued hits are followed through additions, removals and equal hits",()=>{
  const hit=(actorUuid,amount=1)=>({actorUuid,amount});
  assert.deepEqual(queueChange([hit("A")],[hit("A"),hit("B")]),{slots:[0,null],gone:[]});
  assert.deepEqual(queueChange([hit("A"),hit("A")],[hit("A")]).gone,[1]);
  assert.deepEqual(queueChange([hit("A"),hit("B")],[hit("C"),hit("B")]),{slots:[null,1],gone:[0]});
  // A waiting hit that was filled in is the same hit while nothing has settled.
  assert.deepEqual(queueChange([hit("A")],[{...hit("A"),queueId:"q"}],false),{slots:[0],gone:[]});
});

test("the last foe to strike is credited once, and a later shot at the wreck changes nothing",()=>{
  const people=["ann","bob","cat"].map(id=>body(id)),views=(more={})=>({people,vehicles:[ride("A",["ann"]),ride("B",["bob"],more),ride("C",["cat"])]});
  let fight=updateFight(newFight("f"),views());
  fight=updateFight(fight,{...views({mobile:false}),struck:[{by:shot("C","cat"),target:"B"}]});
  assert.equal(entry(fight,"B").out,null,"it can still fire");
  fight=updateFight(fight,{...views({mobile:false,armed:false}),struck:[{by:shot("A","ann"),target:"B"}],turn:3});
  assert.deepEqual(entry(fight,"B").out,{reason:"helpless",turn:3,by:{...shot("A","ann"),driver:{person:"ann",skill:"driving"},crew:["ann"]}});
  fight=updateFight(fight,{...views({mobile:false,armed:false,destroyed:true}),struck:[{by:shot("C","cat"),target:"B"}],turn:4});
  assert.equal(entry(fight,"B").out.by.vehicle,"A");assert.equal(entry(fight,"B").out.reason,"destroyed");
  // One that recovers is back in the fight.
  assert.equal(entry(updateFight(fight,views()),"B").out,null);
});

test("harm by its own side or by itself credits nobody",()=>{
  const people=[body("ann"),body("bob")],vehicles=[ride("A",["ann"],{side:"friendly"}),ride("B",["bob"],{side:"friendly",mobile:false,armed:false})];
  const fight=updateFight(newFight("f"),{people,vehicles,struck:[{by:shot("A","ann"),target:"B"},{by:shot("B","bob"),target:"B"}]});
  assert.equal(entry(fight,"B").out.by,null);assert.deepEqual(fight.attacks,[]);
});

test("leaving a working vehicle is noted until its rider is back; leaving a stuck one is not",()=>{
  const people=[body("ann")];
  let fight=updateFight(newFight("f"),{people,vehicles:[ride("A",["ann"])]});
  const out=updateFight(fight,{people:[body("ann",{foot:true})],vehicles:[ride("A",[],{driver:null})]});
  assert.equal(entry(out,"ann").quit,true);assert.equal(entry(out,"A").out.reason,"abandoned");
  assert.equal(entry(updateFight(out,{people,vehicles:[ride("A",["ann"])]}),"ann").quit,false);
  assert.equal(entry(updateFight(fight,{people:[body("ann",{foot:true})],vehicles:[ride("A",[],{mobile:false})]}),"ann").quit,false);
  assert.equal(fightFacts(out).people[0].onFoot,false,"she came in a vehicle");
});

async function duel({damage="1d6"}={}) {
  const ann=driver("Ann"),bob=driver("Bob"),a=vehicle("Red",ann),b=vehicle("Blue",bob);
  for(const [person,car] of [[ann,a],[bob,b]]){person.system.onFoot=false;person.system.seatedVehicle=car.uuid;game.actors.push(person,car);}
  await gun(a);await gun(b);await command("build",a);await command("build",b);
  const source=token(a,0,400,0),target=token(b,0,0,180);canvas.scene=scene;
  const weapon=a.items.find(item=>item.type==="weapon");weapon.system.damage=damage;
  await command("start");
  const fire=(modifier=5)=>command("attack",a,{itemId:weapon.id,tokenUuid:source.uuid,targetUuid:target.uuid,targetType:"body",modifier});
  return {ann,bob,a,b,weapon,fire};
}

test("in play: a miss is an exchange of fire, and a hit is credited when it lands",async()=>{
  const f=await duel();
  assert.match(String(await f.fire(-10)),/miss/);
  assert.deepEqual(saved.fight.now.attacks.map(({from,to})=>[from,to]),[[f.a.uuid,f.b.uuid]]);
  assert.equal(saved.fight.now.vehicles.find(row=>row.key===f.b.uuid).foe,null,"nothing has struck it");
  await phases(5);await f.fire();
  assert.equal(saved.pending.length,1);assert.deepEqual(saved.fight.now.origins,[{vehicle:f.a.uuid,person:f.ann.uuid,skill:"gunnery",hand:false}]);
  assert.equal(Object.hasOwn(saved.pending[0],"by"),false,"the hit itself is unchanged");
  await phases(1);
  assert.deepEqual(saved.fight.now.origins,[]);
  assert.equal(saved.fight.now.vehicles.find(row=>row.key===f.b.uuid).foe.vehicle,f.a.uuid);
});

test("in play: a beaten car is the shooter's, and the ended encounter keeps facts the awards can use",async()=>{
  const f=await duel({damage:"1d6-1"});
  // Blue has no armor in front, its gun is gone and its power unit has one point left: 2 damage takes that and hurts Bob.
  const blue0=f.b.items;f.b.system.armor.front.value=0;
  blue0.find(item=>item.type==="weapon").system.durability.value=0;blue0.find(item=>item.system.kind==="plant").system.durability.value=1;
  await f.fire();assert.equal(f.bob.system.health.value,3);
  await phases(1);await command("end");
  assert.equal(saved.fight.now,undefined);assert.equal(saved.fight.reports.length,1);
  const facts=saved.fight.reports[0],blue=facts.vehicles.find(row=>row.name==="Blue");
  assert.equal(blue.out.reason,"helpless");assert.equal(blue.out.by.person,f.ann.uuid);assert.equal(blue.salvageable,true);
  const result=fightAwards({...facts,kind:"arena",counts:true}),totals=person=>awardTotals(result.people.find(row=>row.id===person.uuid).lines);
  assert.deepEqual(totals(f.ann),{prestige:5,general:4,specific:{driving:2,gunnery:2}});
  assert.deepEqual(totals(f.bob),{prestige:-1,general:1,specific:{driving:1}});
  // The next encounter starts a new record and keeps the finished one.
  await command("start");
  assert.equal(saved.fight.reports.length,1);assert.deepEqual(saved.fight.now.attacks,[]);
});

test("in play: an encounter without an attack leaves nothing to award, and a refused command writes nothing",async()=>{
  const f=await duel(),before=JSON.stringify(saved);
  await assert.rejects(command("attack",f.a,{itemId:"none"}));
  assert.equal(JSON.stringify(saved),before);
  await command("end");assert.deepEqual(saved.fight.reports,[]);
});

test("in play: a fault in the record never stops play",async()=>{
  const f=await duel(),kept=structuredClone(saved.fight),error=console.error;
  saved.fight.now.vehicles=null;console.error=()=>{};
  try{assert.match(String(await f.fire()),/hit/);assert.equal(saved.pending.length,1);assert.equal(saved.fight.now.vehicles,null);}finally{console.error=error;}
  assert.ok(kept);
});
