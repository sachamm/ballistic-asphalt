// SPDX-License-Identifier: GPL-3.0-only
// The cargo box of twelve grenades (Classic p. 34; Sacha, 2026-12-25, #16 3B).
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {resetGameplay,driver,vehicle,token,command,phases,scene,saved,owner,gmNotices} from "./support/gameplay-fixture.mjs";
import {expandBoxRounds,boxContents,grenadeBoxItem,boxGrenade,boxCounts,takeRows,vehiclesAboard,struckBoxText} from "../module/rules/grenade-box.mjs";
import {SUPPORTED_LAUNCHER_GRENADES} from "../module/rules/grenade-launcher.mjs";
import {construction} from "../module/rules/construction.mjs";
import {execute,encounter} from "../module/services/gameplay.mjs";
import {struckBoxes} from "../module/services/grenade-box.mjs";
import {damageCarrier} from "../module/services/car-top-carrier.mjs";
beforeEach(resetGameplay);

const mixed=["6 smoke","6 fragmentation:impact"];
const grenades=person=>person.items.filter(item=>item.system.kind==="personalGrenade");
async function car({rounds=mixed,name="Hauler"}={}) {
  const p=driver(`${name} driver`),g=driver(`${name} gunner`),a=vehicle(name,p);
  a.system.crew.push({actorId:g.id,role:"gunner"});
  for(const person of [p,g]){person.system.onFoot=false;person.system.seatedVehicle=a.uuid;}
  game.actors.push(p,g,a);token(a,400,400,0);canvas.scene=scene;
  if(rounds)await command("addGrenadeBox",a,{rounds});
  return {p,g,a,box:a.items.find(item=>item.system.kind==="grenadeBox")};
}
const damageInside=actor=>command("damage",actor,{interior:true,amount:1});
const take=(person,{a,box},round="smoke",extra={})=>command("takeGrenadeFromBox",person,{vehicleUuid:a.uuid,itemId:box.id,round,...extra});

test("a box is exactly twelve grenades, 50 lb and one space until it is empty, and costs what is in it",()=>{
  const rounds=expandBoxRounds(mixed);
  assert.equal(rounds.length,12);
  assert.deepEqual(boxContents(rounds),{grenadeRounds:rounds,weight:50,spaces:1,cost:6*20+6*75});
  assert.deepEqual(boxContents(["smoke"]),{grenadeRounds:["smoke"],weight:50,spaces:1,cost:20});
  assert.deepEqual(boxContents([]),{grenadeRounds:[],weight:0,spaces:0,cost:0});
  assert.throws(()=>expandBoxRounds(["11 smoke"]),/exactly 12 grenades; 11 listed/);
  assert.throws(()=>expandBoxRounds(["13 smoke"]),/exactly 12/);
  assert.throws(()=>expandBoxRounds(["12 pebbles"]),/grenade payload/);
  assert.throws(()=>expandBoxRounds("12 smoke"),/List the grenades/);
  const body=items=>construction({body:"van",chassis:"standard",suspension:"heavy",plant:"car3",tire:"resistant",armor:{front:5},crew:1,items}),box={id:"b",...grenadeBoxItem(rounds)};
  assert.equal(body([box]).weight-body([]).weight,50);assert.equal(body([box]).cost-body([]).cost,570);
  assert.equal(body([box]).cargoUsed,1);
});

test("a grenade out of the box is the ordinary hand grenade, with its fuse and price",()=>{
  assert.deepEqual((({grenadeType,grenadeFuse,grenadeDelay,cost,ge,charges})=>({grenadeType,grenadeFuse,grenadeDelay,cost,ge,charges}))(boxGrenade("fragmentation:impact").system),
    {grenadeType:"fragmentation",grenadeFuse:"impact",grenadeDelay:1,cost:75,ge:1,charges:{value:1,max:1}});
  assert.equal(boxGrenade("smoke").system.grenadeFuse,"timer");
  for(const [type,cost] of Object.entries(SUPPORTED_LAUNCHER_GRENADES)){const {system}=boxGrenade(type);assert.deepEqual([system.grenadeType,system.cost],[type,cost]);}
});

test("packing: between encounters, paid from service funds or free during setup, and only where it fits",async()=>{
  const {a,p}=await car({rounds:null});
  await assert.rejects(command("addGrenadeBox",a,{rounds:mixed,paid:true}),/service funds/);
  assert.equal(a.items.length,0);
  a.system.service={funds:600,log:[]};
  assert.match(await command("addGrenadeBox",a,{rounds:mixed,paid:true}),/packed as cargo for \$570/);
  assert.equal(a.items[0].system.kind,"grenadeBox");assert.equal(a.items[0].system.location,"cargo");
  assert.equal(a.system.service.log.at(-1).cost,570);
  assert.equal(Object.values(a.system.service.ledger).reduce((sum,entry)=>sum+entry.delta,0)<=0,true);
  let full=false;for(let i=0;i<40&&!full;i++)full=await command("addGrenadeBox",a,{rounds:["12 inert"]}).then(()=>false,error=>/cannot be packed/.test(error.message));
  assert.equal(full,true);
  await command("start");
  await assert.rejects(command("addGrenadeBox",a,{rounds:mixed}),/between encounters/);
  assert.equal(p.items.length,0);
});

test("after the first build a player buys the box; only the GM adds one free",async()=>{
  const {a}=await car({rounds:null});a.system.initialized=true;
  await assert.rejects(execute({action:"addGrenadeBox",actorUuid:a.uuid,payload:{rounds:mixed}},owner),/buy the box or ask the GM/);
});

test("in an encounter it takes the character's turn: in hand five phases later, one a turn, and the driver cannot drive meanwhile",async()=>{
  const f=await car();await command("start");
  assert.match(await take(f.g,f),/in hand in five phases/);
  assert.equal(f.box.system.grenadeRounds.length,12);
  await assert.rejects(take(f.g,f),/no other action/);
  await phases(4);assert.equal(grenades(f.g).length,0);
  assert.match(await command("next"),/Smoke capsule taken from the box/);
  assert.equal(grenades(f.g).length,1);assert.equal(f.box.system.grenadeRounds.length,11);
  assert.deepEqual([f.box.system.weight,f.box.system.spaces],[50,1]);
  assert.equal(f.g.system.personalOperation.kind,undefined);
  await take(f.p,f,"fragmentation:impact");
  // As with any other gear, the driver is away from the controls until it is done.
  await assert.rejects(command("move",f.a,{maneuver:"straight",distance:0.25}),/driverless/);
  await assert.rejects(take(f.g,f,"smoke",{phase:"old"}),/current encounter phase/);
});

test("the turn's firing action is used, so someone who fired cannot take one",async()=>{
  const f=await car();await command("start");
  f.g.system.lastFired=`${encounter().id}:${encounter().turn}`;
  await assert.rejects(take(f.g,f),/already used this turn's firing action/);
});

test("only someone aboard reaches the box, and only a box inside the vehicle",async()=>{
  const f=await car(),other=driver("Bystander");other.system.onFoot=true;game.actors.push(other);
  await assert.rejects(take(other,f),/Only someone aboard/);
  for(const where of ["onRack","inCarrier","dropped"]) {
    f.box.system[where]=true;await assert.rejects(take(f.g,f),/packed inside the vehicle/,where);f.box.system[where]=false;
  }
  await assert.rejects(take(f.g,f,"foam"),/no longer in the box/);
  f.a.system.destroyed=true;await assert.rejects(take(f.g,f),/destroyed/);
});

test("between encounters it is immediate, up to the carrying limit, and the empty box weighs nothing",async()=>{
  const f=await car({rounds:["12 smoke"]});
  for(let i=0;i<6;i++)await take(f.g,f);
  await assert.rejects(take(f.g,f),/6 GE/);
  assert.equal(f.box.system.grenadeRounds.length,6);
  for(let i=0;i<5;i++)await take(f.p,f);
  assert.deepEqual([f.box.system.weight,f.box.system.spaces,f.box.system.cost],[50,1,20]);
  assert.match(await take(f.p,f),/empty and no longer takes weight or space/);
  assert.deepEqual([f.box.system.weight,f.box.system.spaces,f.box.system.cost],[0,0,0]);
  await assert.rejects(take(f.p,f),/Choose a box/);
});

test("two people after the last grenade: one gets it and the other is told",async()=>{
  const f=await car();f.box.system.grenadeRounds=["smoke"];await command("start");
  await take(f.p,f);await take(f.g,f);
  const report=await phases(5);
  assert.match(report,/taken from the box/);assert.match(report,/no grenade was taken from cargo/);
  assert.equal(grenades(f.p).length+grenades(f.g).length,1);
});

test("a grenade that cannot be given goes back in the box, and a refused box write gives nothing",async()=>{
  const f=await car(),create=f.g.createEmbeddedDocuments;
  f.g.createEmbeddedDocuments=async()=>[];
  await assert.rejects(take(f.g,f),/could not be added/);
  assert.equal(f.box.system.grenadeRounds.length,12);
  f.g.createEmbeddedDocuments=create;
  const update=f.a.update;f.a.update=async()=>undefined;
  await assert.rejects(take(f.g,f),/could not be saved/);
  f.a.update=update;assert.equal(grenades(f.g).length,0);
  // In an encounter, when neither the grenade nor its return can be saved, the report says only that.
  await command("start");await take(f.g,f);await phases(4);
  f.g.createEmbeddedDocuments=async()=>{f.a.update=async()=>undefined;return [];};
  const report=await command("next");f.a.update=update;
  assert.match(report,/left the box in Hauler but could not be given/);assert.doesNotMatch(report,/no grenade was taken/);
});

test("a new encounter clears an unfinished taking and leaves the box alone",async()=>{
  const f=await car();await command("start");await take(f.g,f);await command("end");await command("start");
  assert.equal(f.g.system.personalOperation.kind,undefined);assert.equal(f.box.system.grenadeRounds.length,12);assert.equal(grenades(f.g).length,0);
});

test("damage that reaches the box changes nothing about it and asks the GM to decide",async()=>{
  const f=await car();await command("start");
  // Crew, plant and cargo are the layers behind the front armor.
  const report=await command("damage",f.a,{side:"front",amount:60});
  assert.match(report,/a box of grenades in the cargo space was in the way of this damage\. GM: decide/);
  assert.equal(f.box.system.grenadeRounds.length,12);
  assert.doesNotMatch(await command("damage",f.a,{side:"left",amount:1}),/box of grenades/);
});

test("a hit on one of two boxes tells the GM alone which box it was and what is left in it",async()=>{
  const f=await car({rounds:["12 smoke"]});await command("addGrenadeBox",f.a,{rounds:["5 flash","7 inert:impact"]});
  const [first,second]=f.a.items,notices=gmNotices();
  assert.deepEqual(struckBoxes(f.a,[{id:`item:${second.id}`}]),[second]);
  await command("start");notices.length=0;
  const report=await command("damage",f.a,{side:"front",amount:60});
  // The fixture's component die picks one box.
  const told=notices.filter(text=>/box \d/.test(text));
  assert.equal(told.length,1);
  assert.match(told[0],/box 2: 12 left \(5 Flash charge, 7 Inert practice device \(impact fuse\)\)/);assert.doesNotMatch(told[0],/box 1|Smoke/);
  assert.doesNotMatch(report,/Flash|Inert|box 2/);
  assert.equal(first.system.grenadeRounds.length,12);
});

test("the last grenade, neither given nor put back, still refreshes the vehicle, and is named with its fuse",async()=>{
  const f=await car();f.box.system.grenadeRounds=["smoke:impact"];f.a.system.initialized=true;
  const update=f.a.update,writes=[];
  f.g.createEmbeddedDocuments=async()=>{f.a.update=async function(change){if(change.items)return undefined;writes.push(change);return update.call(this,change);};return [];};
  await assert.rejects(take(f.g,f,"smoke:impact"),/Smoke capsule \(impact fuse\) left the box/);
  f.a.update=update;assert.equal(writes.some(change=>"system.topSpeed" in change),true);
});

test("a blast inside, and damage past a carrier's armor, ask the GM too",async()=>{
  const f=await car();await command("start");
  assert.match(await command("damage",f.a,{interior:true,amount:3}),/A box of grenades in the cargo space was in the way/);
  await command("end");f.box.system.inCarrier=true;
  assert.doesNotMatch(await damageInside(f.a),/box of grenades/);
  await f.a.createEmbeddedDocuments("Item",[{name:"Carrier",type:"component",system:{kind:"carTopCarrier",location:"equipment",capacity:2,weight:0,cost:0,spaces:0,quantity:1,durability:{value:1,max:1},carrierArmor:{front:{value:2,max:2}}}}]);
  const id=f.a.items.at(-1).id;
  assert.doesNotMatch(await damageCarrier(f.a,{carrier:id,side:"front",amount:2}),/box of grenades/);
  assert.match(await damageCarrier(f.a,{carrier:id,side:"front",amount:1}),/box of grenades in the car-top carrier was in the way/);
  assert.equal(f.box.system.grenadeRounds.length,12);
});

test("a burning vehicle asks the GM about the box at each end of turn it burns",async()=>{
  const f=await car();await command("start");f.a.system.burning=true;
  const report=await phases(5);
  assert.match(report,/the burning vehicle carries a box of grenades\. GM: decide/);
  assert.equal(f.box.system.grenadeRounds.length,12);
  f.a.system.burning=false;assert.doesNotMatch(await phases(5),/box of grenades/);
});

test("the sheet lists each box for people aboard and sends the chosen grenade",async()=>{
  const f=await car(),state=saved;
  assert.deepEqual([...vehiclesAboard(f.g,state,game.actors)].map(actor=>actor.id),[f.a.id]);
  const [row]=takeRows([f.a]);
  assert.equal(row.left,12);assert.equal(row.vehicleUuid,f.a.uuid);
  assert.deepEqual(row.rounds,boxCounts(f.box));assert.deepEqual(row.rounds.map(({token,count})=>[token,count]),[["smoke",6],["fragmentation:impact",6]]);
  assert.equal(struckBoxText([]),"");
  const template=readFileSync(new URL("../templates/record-sheet.hbs",import.meta.url),"utf8");
  for(const action of ["addGrenadeBox","takeGrenadeFromBox"])assert.match(template,new RegExp(`data-action="${action}"`));
});
