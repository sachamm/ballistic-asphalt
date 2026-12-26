// SPDX-License-Identifier: GPL-3.0-only
// Uncle Albert's 2035 Catalog (1985) p. 33: the tripod battery worn as a backpack (#27; raised on #36). Numbers were
// read from the page image.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,driver,vehicle,token,command,phases,scene,owner} from "./support/gameplay-fixture.mjs";
import {execute,encounter} from "../module/services/gameplay.mjs";
import {injurePerson} from "../module/services/medical.mjs";
import {PACK_BATTERY,takingOffBattery,batteryFireChecks,packBatteryItem,wornPackBattery,wornPortableKit,backUnitStrikeOn,batteryIgnites,validatePortableKits} from "../module/rules/personal-gear.mjs";
import {personalInterception} from "../module/rules/personal-vests.mjs";
import {TRIPOD_BATTERY_MODES,tripodModes,tripodCarryBulk} from "../module/rules/personal-tripods.mjs";
import {tripodChangeBlocker} from "../module/rules/personal-readiness.mjs";
import {PERSONAL_PRESETS} from "../module/data/personal-equipment.mjs";
beforeEach(resetGameplay);

const allow=(...ids)=>{const get=game.settings.get;game.settings.get=(scope,key)=>key.startsWith("publication-")?ids.includes(key.slice(12)):get(scope,key);};
const BOOK="catalog-2035-1985";
// Every die shows `one`.
const dice=one=>{globalThis.Roll=class{constructor(formula){this.formula=formula;}async evaluate(){const d6=/^(\d+)d6([+-]\d+)?$/.exec(this.formula);this.total=d6?Number(d6[1])*one+Number(d6[2]??0):Number(this.formula)||1;this.dice=d6?[{results:Array.from({length:Number(d6[1])},()=>({result:one,active:true}))}]:[];return this;}};};
const battery=(id,extra={})=>({id,type:"component",system:{...structuredClone(PERSONAL_PRESETS.tripodBattery.system),...extra}});

// A person on foot with one battery, in a started encounter.
async function wearer() {
  allow(BOOK);
  const p=driver("Operator");p.system.pedestrian={pace:"stationary"};game.actors.push(p);token(p,0,400,0);canvas.scene=scene;
  await command("setupPersonal",p,{preset:"tripodBattery"});const cell=p.items.find(packBatteryItem);
  return {p,cell,change:mode=>command("changeTripod",p,{itemId:cell.id,mode})};
}

test("the worn battery's numbers: struck on 1 or 2, alight on 1, 1 damage a turn, 3 GE",()=>{
  assert.deepEqual(PACK_BATTERY,{strikeOn:2,fireOn:1,burn:1});
  assert.deepEqual(TRIPOD_BATTERY_MODES,["carried","laidDown","worn"]);
  assert.deepEqual(tripodModes(battery("b")),TRIPOD_BATTERY_MODES);
  assert.deepEqual(tripodModes({system:{personal:true,kind:"tripodMagazine"}}),["carried","laidDown"]);
  assert.deepEqual(["carried","worn","laidDown"].map(wearMode=>tripodCarryBulk(battery("b",{wearMode}))),[3,3,0]);
  assert.deepEqual([1,2,3,6].map(batteryIgnites),[true,false,false,false]);assert.throws(()=>batteryIgnites(0));
  assert.deepEqual([backUnitStrikeOn(battery("b")),backUnitStrikeOn({system:{personal:true,kind:"personalFieldRadio"}})],[2,1]);
  // A hit of 5 on a 2-point battery: struck on a 1 or 2, and what the battery cannot take goes on.
  assert.deepEqual([1,2,3].map(kitDie=>personalInterception({amount:5,kitDP:2,kitDie,kitOn:2}).kit),[2,2,0]);
  assert.deepEqual([1,2].map(kitDie=>personalInterception({amount:5,kitDP:2,kitDie}).kit),[2,0],"other back units are still struck on a 1 only");
  assert.throws(()=>personalInterception({amount:5,kitOn:0}));
});

test("one thing on the back: one battery, and not with a kit or a radio",()=>{
  const kit={id:"k",type:"component",system:{personal:true,kind:"personalPortableMedikit",wearMode:"worn",ge:3,durability:{value:1,max:1}}};
  assert.doesNotThrow(()=>validatePortableKits([battery("a",{wearMode:"worn"}),battery("b")]));
  assert.throws(()=>validatePortableKits([battery("a",{wearMode:"worn"}),battery("b",{wearMode:"worn"})]),/Only one tripod battery/);
  assert.throws(()=>validatePortableKits([battery("a",{wearMode:"worn"}),kit]),/Only one of a portable medical kit, a field radio and a tripod battery/);
  const person={items:[battery("a",{wearMode:"worn"})]};
  assert.equal(wornPackBattery(person).id,"a");assert.equal(wornPortableKit(person).id,"a");
  // Destroyed, it is still on the back but no longer takes hits.
  const dead={items:[battery("a",{wearMode:"worn",durability:{value:0,max:2}})]};
  assert.equal(wornPackBattery(dead).id,"a");assert.equal(wornPortableKit(dead),undefined);
});

test("in play the battery is put on and taken off as a firing action, and only a battery can be worn",async()=>{
  const f=await wearer();
  assert.match(await f.change("worn"),/now worn on the back/);
  assert.deepEqual([f.cell.system.wearMode,f.cell.system.ge],["worn",3]);
  assert.equal(tripodChangeBlocker({person:f.p,item:f.cell,mode:"worn",items:f.p.items,state:{active:false}}).reason,"This tripod equipment is already in that position.");
  await command("start");
  assert.match(await f.change("carried"),/now carried; firing action used/);
  await assert.rejects(f.change("worn"),/already|fired|action/i);
  resetGameplay();
  const g=await wearer();
  await command("setupTripod",g.p,{preset:"lightLaser",initialMode:"laidDown"});const tripod=g.p.items.at(-1);
  await assert.rejects(command("changeTripod",g.p,{itemId:tripod.id,mode:"worn"}),/Only a tripod battery can be worn on the back/);
  assert.equal(tripodChangeBlocker({person:g.p,item:tripod,mode:"worn",items:g.p.items,state:{active:false}}).reason,"Only a tripod battery can be worn on the back.");
  // With a kit on the back the battery cannot go on.
  await command("setupPersonal",g.p,{preset:"portableMedikit",initialMode:"worn"});
  await assert.rejects(g.change("worn"),/Only one of a portable medical kit, a field radio and a tripod battery/);
});

test("in play a hit on the wearer strikes the battery on a 1 or 2, and the rest of the hit goes on",async()=>{
  const f=await wearer();await f.change("worn");await command("start");
  const health=f.p.system.health.value;
  let report=String(await injurePerson(f.p,1,encounter(),{weaponHit:true,kitInterceptionDie:3}));
  assert.match(report,/tripod battery 1d6 3, 0 damage intercepted/);
  assert.deepEqual([f.cell.system.durability.value,f.cell.system.fireChecks??0,f.p.system.health.value],[2,0,health-1]);
  report=String(await injurePerson(f.p,1,encounter(),{weaponHit:true,kitInterceptionDie:2}));
  assert.match(report,/tripod battery 1d6 2, 1 damage intercepted/);
  assert.deepEqual([f.cell.system.durability.value,f.cell.system.fireChecks,f.p.system.health.value],[1,1,health-1]);
  // Three points on its last point: one is taken, two go on to the wearer.
  await injurePerson(f.p,3,encounter(),{weaponHit:true,kitInterceptionDie:1,fatal:false});
  assert.deepEqual([f.cell.system.durability.value,f.cell.system.fireChecks],[0,2]);
  assert.ok(f.p.system.health.value<health-1);
  // Carried in the hands it is not struck.
  resetGameplay();
  const g=await wearer();await command("start");
  assert.doesNotMatch(String(await injurePerson(g.p,1,encounter(),{weaponHit:true,kitInterceptionDie:1})),/tripod battery/);
  assert.equal(g.cell.system.durability.value,2);
});

test("in play a struck battery catches fire on a 1 at the turn's end, then burns its wearer each turn it is on",async()=>{
  const f=await wearer();await f.change("worn");await command("start");
  await injurePerson(f.p,1,encounter(),{weaponHit:true,kitInterceptionDie:1});
  const health=f.p.system.health.value;
  dice(1);
  let report=String(await phases(5));
  assert.match(report,/was struck this turn, 1d6 = 1: it catches fire/);
  assert.deepEqual([f.cell.system.packBurning,f.cell.system.fireChecks,f.p.system.health.value],[true,0,health],"no damage in the turn it lights");
  report=String(await phases(5));
  assert.match(report,/worn and on fire/);
  assert.equal(f.p.system.health.value,health-1);
  // Taken off, it does no more damage.
  f.p.system.lastFired="";await f.change("carried");
  await phases(5);
  assert.equal(f.p.system.health.value,health-1);
  // Only the GM puts it out.
  await assert.rejects(execute({action:"douseBattery",actorUuid:f.p.uuid,payload:{itemId:f.cell.id}},owner),/Only the GM/);
  assert.match(String(await command("douseBattery",f.p,{itemId:f.cell.id})),/the fire is out/);
  assert.equal(f.cell.system.packBurning,false);
  assert.match(String(await command("douseBattery",f.p,{itemId:f.cell.id})),/not on fire/);
});

test("in play a struck battery does not catch fire on a 2 to 6, and one check is made for each hit that struck it",async()=>{
  const f=await wearer();await f.change("worn");await command("start");
  await injurePerson(f.p,1,encounter(),{weaponHit:true,kitInterceptionDie:1});
  await injurePerson(f.p,1,encounter(),{weaponHit:true,kitInterceptionDie:2});
  assert.equal(f.cell.system.fireChecks,2);
  const report=String(await phases(5));
  assert.match(report,/was struck this turn, 1d6 = 3, 3: no fire/);
  assert.deepEqual([f.cell.system.packBurning??false,f.cell.system.fireChecks],[false,0]);
});

test("in play a battery worn by someone aboard a vehicle is checked and burns too",async()=>{
  allow(BOOK);
  const p=driver("Pilot"),a=vehicle("Car",p);game.actors.push(p,a);token(a,0,400,0);canvas.scene=scene;
  await command("setupPersonal",p,{preset:"tripodBattery"});const cell=p.items.find(packBatteryItem);
  await command("changeTripod",p,{itemId:cell.id,mode:"worn"});
  await command("start");
  cell.system.packBurning=true;
  const health=p.system.health.value;
  assert.match(String(await phases(5)),/worn and on fire/);
  assert.equal(p.system.health.value,health-1);
  // Aboard, the battery comes off the back into the hands as a firing action; it is not set down on the ground.
  assert.equal(tripodChangeBlocker({person:p,item:cell,mode:"carried",items:p.items,state:encounter()}),null);
  assert.match(tripodChangeBlocker({person:p,item:cell,mode:"laidDown",items:p.items,state:encounter()}).reason,/while on foot/);
  await assert.rejects(command("changeTripod",p,{itemId:cell.id,mode:"laidDown"}),/while on foot/);
  assert.match(String(await command("changeTripod",p,{itemId:cell.id,mode:"carried"})),/now carried; firing action used/);
  assert.equal(p.system.lastFired,`${encounter().id}:${encounter().turn}`);
  assert.notEqual(p.system.pedestrian?.pace,"stationary","no on-foot pace is written for someone aboard");
  await phases(5);
  assert.equal(p.system.health.value,health-1);
});

test("in play a battery already alight is not rolled for again",async()=>{
  const f=await wearer();await f.change("worn");await command("start");
  await injurePerson(f.p,1,encounter(),{weaponHit:true,kitInterceptionDie:1});
  f.cell.system.packBurning=true;f.cell.system.fireChecks=1;f.cell.system.fireTurn=`${encounter().id}:${encounter().turn}`;
  const report=String(await phases(5));
  assert.doesNotMatch(report,/was struck this turn/);
  assert.deepEqual([f.cell.system.fireChecks,f.cell.system.packBurning],[0,true]);
});

test("in play a destroyed battery can still be taken off, which stops the burning and frees the back",async()=>{
  const f=await wearer();await f.change("worn");await command("start");
  f.cell.system.durability.value=0;f.cell.system.packBurning=true;
  const health=f.p.system.health.value;
  await phases(5);
  assert.equal(f.p.system.health.value,health-1,"destroyed and alight, it still burns its wearer");
  assert.equal(tripodChangeBlocker({person:f.p,item:f.cell,mode:"carried",items:f.p.items,state:encounter()}),null);
  assert.match(await f.change("carried"),/now carried/);
  await phases(5);
  assert.equal(f.p.system.health.value,health-1);
  // Destroyed, it cannot be put back on or set down from the hands.
  f.p.system.lastFired="";
  await assert.rejects(f.change("worn"),/Choose an available individual tripod weapon, magazine or battery/);
  await assert.rejects(f.change("laidDown"),/Choose an available individual tripod weapon, magazine or battery/);
  assert.deepEqual([takingOffBattery(battery("b",{wearMode:"worn"}),"carried"),takingOffBattery(battery("b",{wearMode:"worn"}),"laidDown"),takingOffBattery(battery("b"),"laidDown"),takingOffBattery(battery("b",{wearMode:"worn"}),"worn")],[true,true,false,false]);
  // The back is free again for another battery.
  assert.doesNotThrow(()=>validatePortableKits([battery("old",{wearMode:"carried",durability:{value:0,max:2}}),battery("new",{wearMode:"worn"})]));
});

test("in play a fire check left from an earlier turn or encounter is dropped without a roll",async()=>{
  assert.deepEqual([batteryFireChecks(battery("b",{fireChecks:2,fireTurn:"e:3"}),"e:3"),batteryFireChecks(battery("b",{fireChecks:2,fireTurn:"e:2"}),"e:3"),batteryFireChecks(battery("b",{fireChecks:2}),"e:3")],[2,0,0]);
  const f=await wearer();await f.change("worn");await command("start");
  f.cell.system.fireChecks=3;f.cell.system.fireTurn="another-encounter:1";
  dice(1);
  const report=String(await phases(5));
  assert.doesNotMatch(report,/was struck this turn/);
  assert.deepEqual([f.cell.system.fireChecks,f.cell.system.packBurning??false],[0,false]);
  // A hit in this turn starts the count again from one.
  f.cell.system.fireChecks=3;f.cell.system.fireTurn="another-encounter:1";
  await injurePerson(f.p,1,encounter(),{weaponHit:true,kitInterceptionDie:1});
  assert.deepEqual([f.cell.system.fireChecks,f.cell.system.fireTurn],[1,`${encounter().id}:${encounter().turn}`]);
  // Outside an encounter a hit makes no fire check.
  resetGameplay();
  const g=await wearer();await g.change("worn");
  await injurePerson(g.p,1,encounter(),{weaponHit:true,kitInterceptionDie:1});
  assert.deepEqual([g.cell.system.durability.value,g.cell.system.fireChecks??0],[1,0]);
});

test("in play a worn battery powers the tripod as a carried one does",async()=>{
  const f=await wearer();
  const q=driver("Target");q.system.pedestrian={pace:"stationary"};game.actors.push(q);const target=token(q,0,0,0);
  await command("setupTripod",f.p,{preset:"lightLaser",initialMode:"laidDown"});const weapon=f.p.items.at(-1);
  await f.change("worn");
  await command("start");
  await command("fireTripod",f.p,{itemId:weapon.id,targetUuid:target.uuid,modifier:10});
  assert.equal(f.cell.system.power.value,11);
});
