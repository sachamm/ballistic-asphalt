// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {otherFeedBlocker,portableExtinguisherBlocker,occupiedEncounterVehicle,ignitionBlocker} from "../module/rules/utility-readiness.mjs";
import {feedSelectHelp,extinguisherHelp,ignitionHelp,utilityCommandHelp} from "../module/sheets/utility-availability.mjs";
import {resetGameplay,driver,vehicle,token,command,gun,saved,scene,gm,observer} from "./support/gameplay-fixture.mjs";
import {actorTemplates} from "./support/driver-templates.mjs";
beforeEach(resetGameplay);

// The explanation's reason must be the service's own refusal for the same
// state, and the refused command must write nothing it checks.
async function sameRefusal(explained,run,label,unchanged=()=>"") {
  assert.ok(explained,`${label}: an explanation is shown`);
  const before=unchanged();
  await assert.rejects(run(),error=>{assert.equal(error.message,explained.reason,label);return true;});
  assert.equal(unchanged(),before,`${label}: nothing is written`);
}

// A vehicle weapon with a loaded extra magazine ("duel") and no selector.
async function feedFixture() {
  const pilot=driver("Pilot"),car=vehicle("Car",pilot);game.actors.push(pilot,car);token(car,0,400,0);
  const weapon=await gun(car);await command("magazine",car,{itemId:weapon.id,operation:"add"});
  weapon.system.magazines[0].ammunition.value=3;await command("start");
  return {pilot,car,weapon};
}
const feedInput=f=>({weapon:f.weapon,vehicle:f.car.system});
const selectOther=f=>()=>command("magazine",f.car,{itemId:f.weapon.id,operation:"select",magazineId:"duel"});
const feedState=f=>JSON.stringify({selected:f.weapon.system.selectedMagazine??"",feeds:f.weapon.system.magazines});

test("Select feed explains the selector refusal for another loaded-over feed, and choosing it succeeds once allowed",async()=>{
  const f=await feedFixture();
  const explained=otherFeedBlocker(feedInput(f));
  assert.match(explained.remedy,/Changing feeds needs an empty current magazine or a magazine selector, installed between encounters/);
  await sameRefusal(explained,selectOther(f),"nonempty feed without selector",()=>feedState(f));
  await command("magazine",f.car,{itemId:f.weapon.id,operation:"select",magazineId:""});
  assert.equal(f.weapon.system.selectedMagazine??"","","reselecting the current feed is accepted");
  f.weapon.system.ammunition.value=0;
  assert.equal(otherFeedBlocker(feedInput(f)),null,"an empty current feed can be changed");
  await selectOther(f)();
  assert.equal(f.weapon.system.selectedMagazine,"duel");
});

const feedCases=[
  ["automatic weapon",f=>{f.weapon.system.magazineSwitch=true;f.weapon.system.automatic=true;},/next loaded feed in its programmed order/],
  ["automatic checked before the selector",f=>{f.weapon.system.automatic=true;},/next loaded feed/],
  ["current feed missing",f=>{f.weapon.system.selectedMagazine="gone";},/^$/],
  ["destroyed weapon",f=>{f.weapon.system.durability.value=0;},/needs a working weapon/],
  ["destroyed vehicle",f=>{f.car.system.destroyed=true;f.weapon.system.durability.value=0;},/^$/],
];
for(const [label,prepare,remedy] of feedCases)test(`Select feed explains the service refusal: ${label}`,async()=>{
  const f=await feedFixture();prepare(f);
  const explained=otherFeedBlocker(feedInput(f));
  assert.match(explained?.remedy??"",remedy);
  await sameRefusal(explained,selectOther(f),label,()=>feedState(f));
});

test("Select feed is not explained when another feed can be chosen or there is none",async()=>{
  const f=await feedFixture();
  f.weapon.system.magazineSwitch=true;
  assert.equal(otherFeedBlocker(feedInput(f)),null);
  await selectOther(f)();assert.equal(f.weapon.system.selectedMagazine,"duel");
  f.weapon.system.magazines=[];f.weapon.system.selectedMagazine="";f.weapon.system.automatic=true;
  assert.equal(otherFeedBlocker(feedInput(f)),null,"one feed has no other choice");
});

// A seated occupant carrying a portable extinguisher, with its vehicle burning.
async function extinguisherFixture() {
  const person=driver("Responder"),car=vehicle("Burning car",person);person.system.onFoot=false;person.system.seatedVehicle=car.uuid;game.actors.push(person,car);
  const target=token(car,400,400,0);canvas.scene=scene;
  await command("setupPersonal",person,{preset:"portableExtinguisher"});const item=person.items[0];await command("start");car.system.burning=true;
  return {person,car,target,item};
}
const extinguisherInput=f=>({person:f.person,item:f.item,state:saved});
const useExtinguisher=f=>()=>command("usePortableExtinguisher",f.person,{itemId:f.item.id,targetUuid:f.target.uuid,fireType:"standard"});
const extinguisherState=f=>JSON.stringify({charges:f.item.system.charges,lastFired:f.person.system.lastFired,burning:f.car.system.burning});

test("Use extinguisher on target is not explained when the character and extinguisher are ready, and use succeeds",async()=>{
  const f=await extinguisherFixture();
  assert.equal(portableExtinguisherBlocker(extinguisherInput(f)),null);
  await useExtinguisher(f)();
  assert.equal(f.item.system.charges.value,19);
  const spent=portableExtinguisherBlocker(extinguisherInput(f));
  assert.match(spent.remedy,/firing action, which renews next turn/);
  await sameRefusal(spent,useExtinguisher(f),"firing action used",()=>extinguisherState(f));
});

const extinguisherCases=[
  ["stunned character",f=>{f.person.system.personalEffects={stunned:2};},/needs a character who can act/],
  ["pending boarding action",f=>{f.person.system.boarding={encounter:saved.id,action:"door",at:99};},/no pending action/],
  ["pending personal equipment action",f=>{f.person.system.personalOperation={encounter:saved.id,kind:"reload",at:99};},/no pending action/],
  ["busy before the firing action",f=>{f.person.system.personalEffects={stunned:2};f.person.system.lastFired=`${saved.id}:${saved.turn}`;},/needs a character who can act/],
  ["resting on foot",f=>{f.person.system.pedestrian={pace:"rest",restPhases:0,sprintPhases:10};},/needs a character who can act/],
  ["standing up",f=>{f.person.system.pedestrian={pace:"stationary",standingUntil:999};},/needs a character who can act/],
  ["firing action already used",f=>{f.person.system.lastFired=`${saved.id}:${saved.turn}`;},/renews next turn/],
  ["empty extinguisher",f=>{f.item.system.charges.value=0;},/needs a refill, done between encounters \(\$20\)/],
  ["destroyed extinguisher",f=>{f.item.system.durability.value=0;},/^$/],
  ["grouped extinguisher record",f=>{f.item.system.quantity=2;},/^$/],
];
for(const [label,prepare,remedy] of extinguisherCases)test(`Use extinguisher on target explains the service refusal: ${label}`,async()=>{
  const f=await extinguisherFixture();prepare(f);
  const explained=portableExtinguisherBlocker(extinguisherInput(f));
  assert.match(explained?.remedy??"",remedy);
  await sameRefusal(explained,useExtinguisher(f),label,()=>extinguisherState(f));
});

// A seated driver in an encounter vehicle whose power unit is running.
async function ignitionFixture() {
  const pilot=driver("Pilot"),car=vehicle("Car",pilot);game.actors.push(pilot,car);const target=token(car,0,400,0);
  await command("build",car);await command("start");
  return {pilot,car,target,payload:{targetUuid:target.uuid,side:"left"}};
}
const ignitionInput=(f,start,person=f.pilot)=>({person,vehicle:f.car,state:saved,start});
const ignite=(f,start,person=f.pilot)=>()=>command(start?"startVehicle":"stopVehicle",person,f.payload);
const ignitionState=f=>JSON.stringify({ignition:f.car.system.ignition??null,lastFired:f.pilot.system.lastFired});

test("ignition explains only what the occupied vehicle's state refuses, and switching off then starting succeeds",async()=>{
  const f=await ignitionFixture();
  assert.equal(occupiedEncounterVehicle({person:f.pilot,state:saved,actors:game.actors}),f.car);
  assert.equal(ignitionBlocker(ignitionInput(f,false)),null);
  const running=ignitionBlocker(ignitionInput(f,true));
  assert.match(running.remedy,/needs the vehicle switched off/);
  await sameRefusal(running,ignite(f,true),"already running",()=>ignitionState(f));
  await ignite(f,false)();
  assert.equal(ignitionBlocker(ignitionInput(f,false)),null,"switching off again is accepted");
  await ignite(f,false)();
  assert.equal(ignitionBlocker(ignitionInput(f,true)),null);
  assert.equal(ignitionHelp({sheetId:"sheet",person:f.pilot,state:saved,actors:game.actors,user:gm}),null,"nothing to explain");
  await ignite(f,true)();
  const starting=ignitionBlocker(ignitionInput(f,true));
  assert.match(starting.remedy,/fifteen phases/);
  await sameRefusal(starting,ignite(f,true),"already starting",()=>ignitionState(f));
});

const ignitionCases=[
  ["unconscious driver",f=>{f.pilot.system.health.value=1;},[true,false],/needs a conscious character/],
  ["pending door action",f=>{f.pilot.system.boarding={encounter:saved.id,action:"door",at:99};},[true,false],/needs (that action|the rest or standing) complete/],
  ["pending personal equipment action",f=>{f.pilot.system.personalOperation={encounter:saved.id,kind:"reload",at:99};},[true,false],/needs (that action|the rest or standing) complete/],
  ["standing up",f=>{f.pilot.system.pedestrian={pace:"stationary",standingUntil:999};},[true,false],/needs (that action|the rest or standing) complete/],
  ["moving vehicle",f=>{f.car.system.speed=10;},[true,false],/needs the vehicle stopped/],
  ["destroyed vehicle",f=>{f.car.system.destroyed=true;},[true,false],/^$/],
  ["stunned driver",f=>{f.pilot.system.personalEffects={stunned:2};},[true,false],/not stunned/],
  ["switched off without a working power unit",f=>{f.car.system.ignition={running:false,operation:{}};f.car.items.find(item=>item.system.kind==="plant").system.durability.value=0;},[true],/^$/],
  ["switched off without fuel",f=>{f.car.system.ignition={running:false,operation:{}};f.car.system.power.value=0;},[true],/^$/],
];
for(const [label,prepare,modes,remedy] of ignitionCases)for(const start of modes)test(`${start?"Start":"Switch off"} targeted vehicle explains the service refusal: ${label}`,async()=>{
  const f=await ignitionFixture();prepare(f);
  const explained=ignitionBlocker(ignitionInput(f,start));
  assert.match(explained?.remedy??"",remedy);
  await sameRefusal(explained,ignite(f,start),label,()=>ignitionState(f));
});

test("a seated gunner is told that the driver operates ignition",async()=>{
  const f=await ignitionFixture();
  const gunner=driver("Gunner");game.actors.push(gunner);f.car.system.crew.push({actorId:gunner.id,role:"gunner"});gunner.system.onFoot=false;gunner.system.seatedVehicle=f.car.uuid;
  for(const start of [true,false]) {
    const explained=ignitionBlocker(ignitionInput(f,start,gunner));
    assert.equal(explained.remedy,"");
    await sameRefusal(explained,ignite(f,start,gunner),"gunner",()=>ignitionState(f));
  }
});

test("an attached sidecar passenger's cycle is the occupied vehicle, and only its driver operates ignition",async()=>{
  const f=await ignitionFixture();
  const rider=driver("Sidecar rider");game.actors.push(rider);rider.system.onFoot=false;
  f.car.system.design.sidecar=true;f.car.system.sidecar={attached:true,passengerId:rider.id};
  assert.equal(occupiedEncounterVehicle({person:rider,state:saved,actors:game.actors}),f.car);
  const explained=ignitionBlocker(ignitionInput(f,false,rider));
  assert.equal(explained.reason,"The seated driver operates ignition.");
  await sameRefusal(explained,ignite(f,false,rider),"sidecar passenger",()=>ignitionState(f));
});

test("the occupied vehicle is found only for a seated occupant of exactly one encounter vehicle",async()=>{
  const f=await ignitionFixture();
  const find=person=>occupiedEncounterVehicle({person,state:saved,actors:game.actors});
  f.pilot.system.seatedVehicle="Actor.elsewhere";assert.equal(find(f.pilot),null,"seated in a different vehicle");
  f.pilot.system.seatedVehicle="";f.pilot.system.onFoot=true;saved.participants.push(f.pilot.uuid);assert.equal(find(f.pilot),null,"on foot");
  f.pilot.system.onFoot=false;saved.participants.pop();
  const other=vehicle("Second car",f.pilot);game.actors.push(other);saved.participants.push(other.uuid);
  assert.equal(find(f.pilot),null,"crew of two encounter vehicles without a recorded seat");
  f.pilot.system.seatedVehicle=f.car.uuid;assert.equal(find(f.pilot),f.car,"the recorded seat decides");
});

test("the sheet context keys each refused utility command with a unique help id, only in an encounter",async()=>{
  const f=await feedFixture();
  const feeds=(sheetId="sheet",state=saved)=>feedSelectHelp({sheetId,items:f.car.items.contents,vehicle:f.car.system,vehicleUuid:f.car.uuid,state});
  assert.deepEqual(feeds(),{[f.weapon.id]:{selectUnavailable:"Install a magazine selector to change a nonempty feed. Changing feeds needs an empty current magazine or a magazine selector, installed between encounters.",selectHelpId:`sheet-feed-select-unavailable-${f.weapon.id}`,selectAll:false}});
  f.weapon.system.durability.value=0;
  assert.equal(feeds()[f.weapon.id].selectAll,true,"a destroyed weapon refuses every feed, including the current one");
  await assert.rejects(command("magazine",f.car,{itemId:f.weapon.id,operation:"select",magazineId:""}),/The weapon is destroyed/);
  f.weapon.system.durability.value=4;
  assert.notEqual(feeds("other")[f.weapon.id].selectHelpId,feeds()[f.weapon.id].selectHelpId,"ids are unique per open sheet");
  assert.deepEqual(feeds("sheet",{...saved,active:false}),{},"no commands between encounters");
  assert.deepEqual(feeds("sheet",{...saved,participants:[]}),{},"not in this encounter");
  f.weapon.system.magazines[0].ammunition.value=99;
  assert.deepEqual(feeds(),{},"malformed records are left to the service");
  const doc={type:"vehicle",uuid:f.car.uuid,items:f.car.items,system:f.car.system};
  f.weapon.system.magazines[0].ammunition.value=3;
  assert.deepEqual(Object.keys(utilityCommandHelp({sheetId:"sheet",document:doc,state:saved,user:gm}).feeds),[f.weapon.id]);
  assert.deepEqual(utilityCommandHelp({sheetId:"sheet",document:doc,state:saved,user:gm,inspector:false}).feeds,{},"concealed weapons are not explained");
});

test("the character sheet context covers extinguishers and the occupied vehicle's ignition for its owner",async()=>{
  const f=await extinguisherFixture();
  f.item.system.charges.value=0;
  assert.deepEqual(extinguisherHelp({sheetId:"sheet",person:f.person,items:f.person.items.contents,state:saved}),{[f.item.id]:{useUnavailable:"This portable extinguisher is empty. Using it needs a refill, done between encounters ($20).",useHelpId:`sheet-extinguisher-unavailable-${f.item.id}`}});
  assert.deepEqual(extinguisherHelp({sheetId:"sheet",person:f.person,items:f.person.items.contents,state:{...saved,active:false}}),{});
  f.item.system.charges=undefined;
  assert.deepEqual(extinguisherHelp({sheetId:"sheet",person:f.person,items:f.person.items.contents,state:saved}),{},"malformed records are left to the service");
  const help=user=>ignitionHelp({sheetId:"sheet",person:f.person,state:saved,actors:game.actors,user});
  assert.deepEqual(help(gm),{vehicleName:"Burning car",startUnavailable:"The vehicle is already running. Starting needs the vehicle switched off.",startHelpId:"sheet-ignition-start-unavailable",stopUnavailable:"",stopHelpId:""});
  assert.equal(help(observer),null,"a viewer who does not own the vehicle gets no prediction");
  f.car.system.ignition={running:false,operation:{}};
  assert.equal(help(gm).startUnavailable,"Starting requires an operational power unit with fuel.","an unbuilt vehicle has no power unit");
  const all=utilityCommandHelp({sheetId:"sheet",document:f.person,state:saved,actors:game.actors,user:gm});
  assert.deepEqual(Object.keys(all).sort(),["extinguishers","feeds","ignition"]);
  assert.deepEqual(utilityCommandHelp({sheetId:"sheet",document:f.person,state:{...saved,active:false},actors:game.actors,user:gm}),{feeds:{},extinguishers:{},ignition:null});
});

test("the actor windows link each unavailable utility command to its visible explanation",()=>{
  const template=actorTemplates();
  const sheet=readFileSync(new URL("../module/sheets/record-sheet.mjs",import.meta.url),"utf8");
  assert.match(sheet,/utilityCommandHelp:this\._utilityHelpView\(state,inspector\),/);
  assert.match(sheet,/utilityCommandHelp\(\{sheetId:this\.id,document,state,actors:/);
  assert.match(template,/\{\{#if \.\.\/encounterActive\}\}\{\{#with \(lookup \.\.\/utilityCommandHelp\.feeds id\) as \|help\|\}\}<p id="\{\{help\.selectHelpId\}\}" class="ba-action-unavailable" data-feed-select-unavailable>Select feed\{\{#unless help\.selectAll\}\} for another magazine\{\{\/unless\}\} unavailable now: \{\{help\.selectUnavailable\}\}<\/p>\{\{\/with\}\}\{\{\/if\}\}<button type="button" data-action="magazine" data-operation="select"/);
  assert.match(template,/aria-label="Select feed for \{\{weaponActionLabel\}\}"\{\{#if \.\.\/encounterActive\}\}\{\{#with \(lookup \.\.\/utilityCommandHelp\.feeds id\) as \|help\|\}\} aria-describedby="\{\{help\.selectHelpId\}\}"\{\{\/with\}\}\{\{\/if\}\}>Select feed<\/button>/);
  assert.match(template,/<p id="\{\{help\.useHelpId\}\}" class="ba-action-unavailable" data-extinguisher-unavailable>Use extinguisher on target unavailable now: \{\{help\.useUnavailable\}\}<\/p>\{\{\/with\}\}<button type="button" data-action="usePortableExtinguisher" data-item-id="\{\{id\}\}"\{\{#with \(lookup \.\.\/utilityCommandHelp\.extinguishers id\) as \|help\|\}\} aria-describedby="\{\{help\.useHelpId\}\}"\{\{\/with\}\}>Use extinguisher on target<\/button>/);
  for(const [key,action,label] of [["start","startVehicle","Start targeted vehicle"],["stop","stopVehicle","Switch off targeted vehicle"]]) {
    assert.match(template,new RegExp(`<p id="\\{\\{help\\.${key}HelpId\\}\\}" class="ba-action-unavailable" data-ignition-${key}-unavailable>${label} unavailable now for \\{\\{help\\.vehicleName\\}\\}: \\{\\{help\\.${key}Unavailable\\}\\}</p>`),label);
    assert.match(template,new RegExp(`<button type="button" data-action="${action}"\\{\\{#with utilityCommandHelp\\.ignition as \\|help\\|\\}\\}\\{\\{#if help\\.${key}Unavailable\\}\\} aria-describedby="\\{\\{help\\.${key}HelpId\\}\\}"\\{\\{/if\\}\\}\\{\\{/with\\}\\}>${label}</button>`),label);
  }
  assert.doesNotMatch(template,/\{\{\{help\.(select|use|start|stop)Unavailable/,"explanations stay escaped");
});

// A remedy names a necessary condition; it must never promise that the command
// becomes legal while another blocker remains.
const PROMISE=/\b(?:is possible|will (?:work|be)|can be used|use it next turn|once\b)/i;
test("remedies never promise legality while another blocker remains",async()=>{
  const e=await extinguisherFixture();
  e.item.system.charges.value=0;e.person.system.lastFired=`${saved.id}:${saved.turn}`;
  const spentAndEmpty=portableExtinguisherBlocker(extinguisherInput(e));
  assert.equal(spentAndEmpty.reason,"This character has already used this turn's firing action.");
  assert.doesNotMatch(spentAndEmpty.remedy,PROMISE);
  await sameRefusal(spentAndEmpty,useExtinguisher(e),"spent and empty",()=>extinguisherState(e));
  e.person.system.lastFired="";e.person.system.personalEffects={stunned:2};
  assert.doesNotMatch(portableExtinguisherBlocker(extinguisherInput(e)).remedy,PROMISE,"busy and empty");

  resetGameplay();
  const f=await ignitionFixture();
  const gunner=driver("Gunner");game.actors.push(gunner);f.car.system.crew.push({actorId:gunner.id,role:"gunner"});gunner.system.onFoot=false;gunner.system.seatedVehicle=f.car.uuid;
  for(const [label,prepare] of [
    ["pending equipment action",()=>{gunner.system.personalOperation={encounter:saved.id,kind:"reload",at:99};}],
    ["pending door action",()=>{gunner.system.boarding={encounter:saved.id,action:"door",at:99};}],
    ["standing up",()=>{gunner.system.pedestrian={pace:"stationary",standingUntil:999};}],
    ["unconscious",()=>{gunner.system.health.value=1;}],
    ["stunned",()=>{gunner.system.personalEffects={stunned:2};}],
    ["moving vehicle",()=>{f.car.system.speed=10;}],
  ]) {
    gunner.system.personalOperation={};gunner.system.boarding={};gunner.system.pedestrian={};gunner.system.health.value=3;gunner.system.personalEffects={};f.car.system.speed=0;
    prepare();
    for(const start of [true,false]) {
      const explained=ignitionBlocker(ignitionInput(f,start,gunner));
      assert.doesNotMatch(explained.remedy,PROMISE,`gunner, ${label}`);
      await sameRefusal(explained,ignite(f,start,gunner),`gunner, ${label}`,()=>ignitionState(f));
    }
  }
});

test("no utility remedy text promises legality",()=>{
  const source=readFileSync(new URL("../module/rules/utility-readiness.mjs",import.meta.url),"utf8");
  for(const [,remedy] of source.matchAll(/(?:blocker|every)\("[^"]*","([^"]+)"\)/g))assert.doesNotMatch(remedy,PROMISE,remedy);
  assert.doesNotMatch(source,/is possible once|will be possible|can be used once/);
});
