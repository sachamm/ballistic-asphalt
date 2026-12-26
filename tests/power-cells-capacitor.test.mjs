// SPDX-License-Identifier: GPL-3.0-only
// Extra power cells and the surge capacitor (Compendium 1990 pp. 51-52; issue #27 step 9). Numbers were read from
// the page image.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,driver,vehicle,token,command,phases,scene} from "./support/gameplay-fixture.mjs";
import {construction,originalConstruction} from "../module/rules/construction.mjs";
import {EXTRA_CELLS,CELLS_LOCKED,boostedPlantCost,cellsCapacity,cellsPlant,ownCapacity} from "../module/rules/plant-boosters.mjs";
import {rechargeCost,rechargeMinutes,tripPower} from "../module/rules/power-supply.mjs";
import {partPurchaseQuote,purchasedPlantPart,originalVehicleProfile} from "../module/rules/purchases.mjs";
import {CAPACITOR,CAPACITOR_KIND,CAPACITOR_SOURCE,capacitorDamage,capacitorRepair,capacitorSpent,capacitorsFitted,chargedCapacitors,plantDpChange,spentCapacitors,surgeDamage,surgeLimits,surgePhase,surgeRefusal,surgeSlowing} from "../module/rules/capacitor.mjs";
import {capacitorEndTurn} from "../module/services/capacitor.mjs";
import {speedLimits,surgeEndTurn} from "../module/services/engine-boost.mjs";
import {PRESETS} from "../module/data/equipment.mjs";
import {validSource} from "../module/rules/publications.mjs";
import {fundsBalance} from "../module/rules/funds-ledger.mjs";
beforeEach(()=>{resetGameplay();ui.notifications.warn=()=>{};});

const allow=()=>{const get=game.settings.get;game.settings.get=(scope,key)=>key==="publication-compendium-2e-1990"?true:get(scope,key);};
const base={body:"midsize",chassis:"heavy",suspension:"heavy",plant:"car3",tire:"standard",armor:{front:10,rear:10,left:10,right:10,top:5,underbody:5}};
const capacitor=(extra={})=>({type:"component",system:{...structuredClone(PRESETS.capacitor.system),...extra}});

test("extra power cells: a quarter more price and weight, a tenth more damage points and spaces, half as many power units again",()=>{
  assert.deepEqual(EXTRA_CELLS,{cost:0.25,weight:0.25,dp:0.1,spaces:0.1,powerUnits:0.5});
  const plain=construction(base),cells=construction({...base,extraCells:true});
  // The large plant: $2,000, 900 lb, 5 spaces, 10 damage points, 250 power units.
  assert.equal(cells.cost-plain.cost,500);assert.equal(cells.weight-plain.weight,225);
  assert.equal(cells.usedSpaces-plain.usedSpaces,1);assert.equal(cells.plantDP,11);
  assert.deepEqual([plain.powerCapacity,cells.powerCapacity],[250,375]);
  // Nothing for the power factors: only the added weight changes the performance.
  assert.equal(cells.power,plain.power);
  // Each figure is rounded up.
  assert.deepEqual(cellsPlant({weight:150,spaces:1,dp:3},{extraCells:true}),{weight:188,spaces:2,dp:4});
  assert.deepEqual(cellsPlant({weight:2000,spaces:8,dp:15},{extraCells:true}),{weight:2500,spaces:9,dp:17});
  assert.deepEqual(cellsPlant({weight:150,spaces:1,dp:3},{}),{weight:150,spaces:1,dp:3});
  // A cycle plant's units come from its own damage points: 3 x 25 = 75, and 112 with the cells.
  const cycle=construction({body:"cycleMedium",chassis:"standard",suspension:"heavy",plant:"cycle2",tire:"standard",wheels:2,armor:{front:5,rear:5},extraCells:true});
  assert.equal(cycle.powerCapacity,112);assert.equal(cellsCapacity(75,{extraCells:true}),112);assert.equal(ownCapacity(112,{extraCells:true}),75);assert.equal(ownCapacity(375,{extraCells:true}),250);
  // With superconductors both shares are of the plant's own price: 50% and 25%.
  assert.equal(boostedPlantCost(2000,{superconductors:true,extraCells:true}),3500);
  assert.equal(boostedPlantCost(1001,{extraCells:true}),1252);
  // A combustion engine takes none of it.
  const gas=construction({...base,plant:"gas200"}),gasCells=construction({...base,plant:"gas200",extraCells:true});
  assert.deepEqual([gasCells.cost,gasCells.weight,gasCells.plantDP,gasCells.powerCapacity],[gas.cost,gas.weight,gas.plantDP,gas.powerCapacity]);
});

test("the cells are part of the original design, and a replacement plant comes with them",()=>{
  const design={body:"midsize",chassis:"standard",suspension:"heavy",wheels:4,extraCells:true};
  const first=originalConstruction(design);
  assert.deepEqual([first.cellsRecorded,first.extraCells],[true,true]);
  assert.throws(()=>originalConstruction({...design,extraCells:false},first),error=>error.message===CELLS_LOCKED);
  // A vehicle built before they existed has none, and cannot gain them by editing its design.
  const {cellsRecorded,extraCells,...old}=originalConstruction({...design,extraCells:false});
  assert.deepEqual(originalConstruction({...design,extraCells:false},old),{...old,cellsRecorded:true,extraCells:false});
  assert.throws(()=>originalConstruction(design,old),error=>error.message===CELLS_LOCKED);
  const built={...base,extraCells:true},armor=Object.fromEntries(["front","rear","left","right","top","underbody"].map(face=>[face,{value:10,max:10,metal:0,metalMax:0}]));
  const installed={name:"Power unit",type:"component",system:{kind:"plant",cost:0,durability:{value:11,max:11}}};
  const stock={name:"Replacement",type:"component",system:{kind:"plant",plant:"car3",cost:2000,durability:{value:11,max:11}}};
  const quote=partPurchaseQuote(stock,{design:built,armor,originalProfile:originalVehicleProfile({design:built,armor,items:[installed]}),installed:[]});
  assert.equal(quote.base,2500);assert.equal(quote.weight,1125);
  assert.equal(purchasedPlantPart(built).system.durability.max,11);assert.equal(purchasedPlantPart(base).system.durability.max,10);
});

test("with the cells a full recharge costs and takes twice the plant's own, and a mile uses what it did",()=>{
  // The large plant alone: 250 units, $50 and 10 minutes. With the cells: 375 units, $100 and 20 minutes.
  assert.equal(rechargeCost({value:0,max:250}),50);assert.equal(rechargeCost({value:0,max:375,cells:true}),100);
  assert.equal(rechargeCost({value:300,max:375,cells:true}),20);assert.equal(rechargeCost({value:374,max:375,cells:true}),0.27);
  assert.deepEqual([rechargeMinutes(),rechargeMinutes(true)],[10,20]);
  // 100 miles at top speed uses the plant's own full charge: 250 of the 375 units.
  assert.equal(tripPower({max:ownCapacity(375,{extraCells:true}),topSpeed:100,speed:100,miles:100}),250);
});

test("in play a built car with the cells holds 375 units, pays the dearer recharge and drives half as far again",async()=>{
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);token(a,0,400,0);canvas.scene=scene;
  Object.assign(a.system.design,{plant:"car3",extraCells:true});
  await assert.rejects(command("build",a),/Extra power cells/);
  allow();
  await command("build",a);
  assert.deepEqual([a.system.power.max,a.system.power.value],[375,375]);
  assert.equal(a.items.find(item=>item.system.kind==="plant").system.durability.max,11);
  a.system.design.extraCells=false;
  await assert.rejects(command("build",a),error=>error.message===CELLS_LOCKED);
  a.system.design.extraCells=true;
  await command("adjustServiceFunds",a,{amount:500,note:"Start"});
  const top=a.system.topSpeed;
  // 100 miles at top speed: the plant's own 250 units.
  await command("service",a,{operation:"trip",miles:100,speed:top});
  assert.equal(a.system.power.value,125);
  await assert.rejects(command("service",a,{operation:"trip",miles:60,speed:top}),/needs 150 power units and 125 are left: about 50 miles/);
  const before=fundsBalance(a.system.service);
  assert.match(await command("service",a,{operation:"recharge"}),/recharged 250 power units for \$66\.67 in 20 minutes/);
  assert.equal(a.system.power.value,375);assert.equal(Math.round((before-fundsBalance(a.system.service))*100),6667);
});

test("the capacitor: $500, 75 lb, one space, a damage point for the plant, three at most, electric plants only",()=>{
  assert.deepEqual(CAPACITOR_SOURCE,{publication:"compendium-2e-1990",page:51});
  assert.equal(validSource(PRESETS.capacitor.flags["ballistic-asphalt"].source),true);
  assert.deepEqual(PRESETS.capacitor.flags["ballistic-asphalt"].source,CAPACITOR_SOURCE);
  assert.equal(PRESETS.capacitor.system.kind,CAPACITOR_KIND);
  assert.deepEqual([PRESETS.capacitor.system.cost,PRESETS.capacitor.system.weight,PRESETS.capacitor.system.spaces],[CAPACITOR.cost,CAPACITOR.weight,CAPACITOR.spaces]);
  assert.deepEqual([CAPACITOR.cost,CAPACITOR.weight,CAPACITOR.spaces,CAPACITOR.plantDp,CAPACITOR.most],[500,75,1,1,3]);
  const plain=construction(base),one=construction({...base,items:[capacitor()]}),three=construction({...base,items:[capacitor(),capacitor(),capacitor()]});
  assert.deepEqual([one.cost-plain.cost,one.weight-plain.weight,one.usedSpaces-plain.usedSpaces,one.plantDP,one.plantOwnDP],[500,75,1,11,10]);
  assert.equal(three.plantDP,13);assert.deepEqual(three.errors,[]);
  assert.match(construction({...base,items:[capacitor(),capacitor(),capacitor(),capacitor()]}).errors.join(" "),/No more than 3 acceleration capacitors/);
  assert.match(construction({...base,plant:"gas200",items:[capacitor()]}).errors.join(" "),/only with an electric power plant/);
  // One carried as cargo is neither counted nor refused.
  const packed=construction({...base,items:[capacitor({location:"cargo"})]});
  assert.equal(packed.plantDP,10);
  assert.match(construction({...base,items:[capacitor({quantity:2})]}).errors.join(" "),/each acceleration capacitor as a separate item/);assert.equal(capacitorsFitted([capacitor({location:"cargo"}),capacitor({onSidecar:true}),capacitor()]),1);
});

test("the surge: three turns, 5 mph and 20 mph each, a third of the plant's damage points each, then 10 mph a turn down",()=>{
  assert.deepEqual([CAPACITOR.acceleration,CAPACITOR.topSpeed,CAPACITOR.turns,CAPACITOR.slowing,CAPACITOR.rechargeCost,CAPACITOR.rechargeMinutes],[5,20,3,10,10,2]);
  const record={encounter:"e",opened:4,count:2};
  assert.deepEqual([4,6,7].map(turn=>surgePhase(record,{encounter:"e",turn})),["active","active","over"]);
  assert.equal(surgePhase(record,{encounter:"x",turn:4}),"none");assert.equal(surgePhase(null,{encounter:"e",turn:4}),"none");assert.equal(surgePhase({encounter:"e",opened:4},{encounter:"e",turn:4}),"none");
  assert.deepEqual(surgeLimits({acceleration:10,topSpeed:100},1),{acceleration:15,topSpeed:120});
  assert.deepEqual(surgeLimits({acceleration:10,topSpeed:100},3),{acceleration:25,topSpeed:160});
  assert.deepEqual(surgeLimits({acceleration:0,topSpeed:100},2),{acceleration:0,topSpeed:140});
  // 10 damage points: 3 each. 11: still 3. 12: 4. 2: none.
  assert.deepEqual([surgeDamage(10,1),surgeDamage(11,1),surgeDamage(12,1),surgeDamage(10,3),surgeDamage(2,1)],[3,3,4,9,0]);
  assert.equal(surgeSlowing({speed:125,limit:100}),115);assert.equal(surgeSlowing({speed:105,limit:100}),95);assert.equal(surgeSlowing({speed:100,limit:100}),null);
  assert.equal(surgeSlowing({speed:-25,limit:20}),-15);assert.ok(Object.is(surgeSlowing({speed:-5,limit:0}),0));
  const ok={electric:true,plantWorking:true,charged:2,count:2,phase:"none"};
  assert.equal(surgeRefusal(ok),"");
  assert.match(surgeRefusal({...ok,electric:false}),/electric/);assert.match(surgeRefusal({...ok,charged:0}),/no charged/);
  assert.match(surgeRefusal({...ok,plantWorking:false}),/must be working/);assert.match(surgeRefusal({...ok,phase:"active"}),/already running/);
  assert.match(surgeRefusal({...ok,count:3}),/Only 2 charged/);assert.match(surgeRefusal({...ok,charged:5,count:4}),/No more than 3/);
  assert.equal(surgePhase({encounter:"e",opened:4,count:4},{encounter:"e",turn:4}),"none");assert.match(surgeRefusal({...ok,count:0}),/how many/);assert.match(surgeRefusal({...ok,count:1.5}),/how many/);
  // Which are charged: installed, working and not used.
  const items=[capacitor(),capacitor({capacitor:{spent:true}}),capacitor({durability:{value:0,max:1}}),capacitor({location:"cargo"})];
  assert.equal(chargedCapacitors(items).length,1);assert.equal(spentCapacitors(items).length,1);assert.equal(capacitorSpent(items[1]),true);
});

test("a plant gains a damage point with each capacitor added and keeps count of the damage they did",()=>{
  const plant=(value,max,record={})=>({system:{kind:"plant",durability:{value,max},capacitor:record}});
  assert.deepEqual(plantDpChange(plant(10,10),1),{max:11,value:11,fitted:1});
  assert.deepEqual(plantDpChange(plant(6,10),2),{max:12,value:8,fitted:2});
  // A destroyed plant stays destroyed; one taken out takes its point with it, so the damage carried stays the same.
  assert.deepEqual(plantDpChange(plant(0,10),1),{max:11,value:0,fitted:1});
  assert.deepEqual(plantDpChange(plant(12,12,{fitted:2}),1),{max:11,value:11,fitted:1});
  assert.deepEqual(plantDpChange(plant(5,12,{fitted:2}),0),{max:10,value:3,fitted:0});
  // Out and in again heals nothing: 6 of 11, then 5 of 10, then 6 of 11.
  const out=plantDpChange(plant(6,11,{fitted:1}),0);
  assert.deepEqual(out,{max:10,value:5,fitted:0});assert.deepEqual(plantDpChange(plant(out.value,out.max,{fitted:0}),1),{max:11,value:6,fitted:1});
  assert.deepEqual(plantDpChange(plant(1,11,{fitted:1}),0),{max:10,value:0,fitted:0});
  // A rebuild gives the full figure itself.
  assert.deepEqual(plantDpChange(plant(7,10),1,13),{max:13,value:8,fitted:1});
  // The count of capacitor damage is never more than is missing, and is repaired first at half price.
  assert.equal(capacitorDamage(plant(7,10,{damage:3})),3);assert.equal(capacitorDamage(plant(9,10,{damage:3})),1);assert.equal(capacitorDamage(plant(10,10,{damage:3})),0);
  assert.equal(capacitorDamage({system:{kind:"laser",durability:{value:1,max:3},capacitor:{damage:2}}}),0);
  assert.deepEqual(capacitorRepair(plant(7,10,{damage:3})),{share:0.5,left:2});assert.deepEqual(capacitorRepair(plant(7,10)),{share:1,left:0});
});

// An electric car in an encounter with capacitors installed: acceleration 10, top speed 100, a 10-point plant.
async function car(count=1) {
  allow();
  const person=driver("Driver"),record=vehicle("Car",person);game.actors.push(person,record);
  person.system.onFoot=false;person.system.seatedVehicle=record.uuid;
  for(let i=0;i<count;i++)await command("preset",record,{preset:"capacitor"});
  await record.createEmbeddedDocuments("Item",[{name:"Plant",type:"component",system:{kind:"plant",location:"frontPlant",quantity:1,durability:{value:10,max:10}}}]);
  Object.assign(record.system,{acceleration:10,topSpeed:100,speed:0});
  token(record,400,400,0);canvas.scene=scene;
  return {person,car:record,plant:record.items.find(item=>item.system.kind==="plant")};
}
// The rest of the turn passes with the car's movement waived each phase.
const coast=async record=>{let report="";do{await command("skipMovement",record);report=await command("next");}while(!/Turn \d+, phase 1\b/.test(report));return report;};

test("in play triggering is a firing action that damages the plant and lifts the limits for three turns",async()=>{
  const {car:record,person,plant}=await car(2);
  await command("start");
  await command("skipMovement",record);
  await assert.rejects(command("triggerCapacitors",record,{person:person.id,count:3}),/Only 2 charged/);
  const report=await command("triggerCapacitors",record,{person:person.id});
  assert.match(report,/triggers an acceleration capacitor \(firing action\)\. For 3 turns, this one included: 5 mph more acceleration and a top speed of 120 mph\. The power plant takes 3 damage \(7 of 10 left\), with no fire and no hazard\./);
  assert.equal(plant.system.durability.value,7);assert.equal(plant.system.capacitor.damage,3);assert.equal(record.system.burning,false);
  assert.equal(chargedCapacitors(record.items.contents).length,1);
  const id=record.system.turnState.capacitor.encounter;
  assert.deepEqual(record.system.turnState.capacitor,{encounter:id,opened:1,count:1});
  const limits=speedLimits(record,{id,turn:1});
  assert.deepEqual([limits.acceleration,limits.topSpeed],[15,120]);assert.match(limits.notes.join(" "),/acceleration capacitor \+5 mph acceleration, \+20 mph top speed/);
  // The firing action is used, and a second surge waits for the first to end.
  await assert.rejects(command("triggerCapacitors",record,{person:person.id}),/already used this turn's firing action/);
  person.system.lastFired="";
  await assert.rejects(command("triggerCapacitors",record,{person:person.id}),/already running/);
  // Turn 3 is the last; on turn 4 the car's own figures are back.
  assert.deepEqual([speedLimits(record,{id,turn:3}).topSpeed,speedLimits(record,{id,turn:4}).topSpeed],[120,100]);
  await coast(record);
  await command("speed",record,{speed:15});
  assert.equal(record.system.speed,15);
});

test("in play two triggered together double the gain and the damage, and a dead plant takes no surge",async()=>{
  const {car:record,person,plant}=await car(3);
  await command("start");
  await command("skipMovement",record);
  const report=await command("triggerCapacitors",record,{person:person.id,count:2});
  assert.match(report,/triggers 2 acceleration capacitors.*10 mph more acceleration and a top speed of 140 mph\. The power plant takes 6 damage \(4 of 10 left\)/);
  assert.equal(plant.system.capacitor.damage,6);
  // The third, on a later surge, would do 3 more to a plant with 4 left; one with 2 left is destroyed by it.
  record.system.turnState.capacitor=null;person.system.lastFired="";plant.system.durability.value=2;
  const last=await command("triggerCapacitors",record,{person:person.id,count:1});
  assert.match(last,/takes 2 damage \(0 of 10 left\).*The power plant is destroyed/);
  assert.equal(plant.system.capacitor.damage,8);
  // A dead plant takes no surge: the limits are the car's own.
  const dead=speedLimits(record,{id:record.system.turnState.capacitor.encounter,turn:record.system.turnState.capacitor.opened});
  assert.deepEqual([dead.acceleration,dead.topSpeed,dead.notes],[10,100,[]]);
  record.system.turnState.capacitor=null;person.system.lastFired="";
  await assert.rejects(command("triggerCapacitors",record,{person:person.id}),/no charged acceleration capacitor/);
});

test("in play a failed save gives the firing action back and changes nothing",async()=>{
  const {car:record,person,plant}=await car(1);
  await command("start");
  await command("skipMovement",record);
  const update=record.update.bind(record);
  record.update=async changes=>{if("system.turnState.capacitor" in changes)throw new Error("refused");return update(changes);};
  await assert.rejects(command("triggerCapacitors",record,{person:person.id}),/was not saved.*nothing changed and the firing action is still available/);
  assert.equal(plant.system.durability.value,10);assert.equal(chargedCapacitors(record.items.contents).length,1);assert.notEqual(person.system.lastFired,undefined);
  record.update=update;
  assert.match(await command("triggerCapacitors",record,{person:person.id}),/triggers an acceleration capacitor/);
});

test("when the surge ends above the top speed the car loses 10 mph a turn, and overdrive keeps its 20 mph",async()=>{
  const {car:record}=await car(1);
  await command("start");
  const id="e";
  record.system.turnState.capacitor={encounter:id,opened:1,count:1};record.system.speed=120;
  // Its last turn is 3: nothing at the end of turn 2, 10 mph at the end of turn 3.
  const during={};assert.deepEqual(capacitorEndTurn(record,{id,turn:2},during,100),[]);assert.deepEqual(during,{});
  const update={};
  assert.match(surgeEndTurn(record,{id,turn:3},update).join(" "),/the capacitor's surge is over; it slows to 110 mph, toward its top speed of 100 mph \(no braking hazard\)/);
  assert.equal(update["system.speed"],110);assert.equal("system.turnState.capacitor" in update,false);
  record.system.speed=110;
  const second={};surgeEndTurn(record,{id,turn:4},second);
  assert.equal(second["system.speed"],100);assert.equal(second["system.turnState.capacitor"],null);
  // A greater slowing already planned is left alone.
  record.system.speed=120;
  const planned={"system.speed":90};assert.deepEqual(surgeEndTurn(record,{id,turn:3},planned),[]);
  assert.equal(planned["system.speed"],90);assert.equal(planned["system.turnState.capacitor"],null);
  // At or under the top speed the record just goes; another encounter's record goes too.
  record.system.speed=100;
  const done={};assert.deepEqual(surgeEndTurn(record,{id,turn:3},done),[]);assert.equal(done["system.turnState.capacitor"],null);
  const stale={};assert.deepEqual(surgeEndTurn(record,{id:"other",turn:1},stale),[]);assert.equal(stale["system.turnState.capacitor"],null);
  // With overdrive engaged the top speed to come down to is 120.
  await record.createEmbeddedDocuments("Item",[structuredClone(PRESETS.overdrive)]);
  record.system.turnState.overdrive={encounter:id,on:true};record.system.speed=140;
  const geared={};
  assert.match(surgeEndTurn(record,{id,turn:3},geared).join(" "),/slows to 130 mph, toward its top speed of 120 mph/);
});

test("between encounters a used capacitor is recharged for $10 in two minutes, and its damage is repaired at half price",async t=>{
  allow();
  const p=driver("Mechanic"),a=vehicle("Car",p);p.system.mechanic=3;game.actors.push(p,a);
  a.system.design.plant="car3";
  await command("preset",a,{preset:"capacitor"});await command("preset",a,{preset:"capacitor"});
  await command("build",a);
  const plant=a.items.find(item=>item.system.kind==="plant");
  // Two capacitors: the large plant's 10 damage points are 12.
  assert.deepEqual([plant.system.durability.value,plant.system.durability.max,plant.system.capacitor.fitted],[12,12,2]);
  a.system.service={funds:2000,minutes:0,log:[],salvaged:[]};
  await assert.rejects(command("service",a,{operation:"rechargeCapacitor"}),/no used acceleration capacitor/);
  for(const item of a.items.contents.filter(item=>item.system.kind==="capacitor"))item.system.capacitor={spent:true};
  const before=fundsBalance(a.system.service);
  assert.match(await command("service",a,{operation:"rechargeCapacitor"}),/recharged 2 acceleration capacitors for \$20 in 4 minutes/);
  assert.equal(fundsBalance(a.system.service),before-20);assert.equal(chargedCapacitors(a.items.contents).length,2);assert.equal(a.system.service.minutes,4);
  // Five points missing, one of them a capacitor's. The first repaired point is the capacitor's, at half price.
  plant.system.durability.value=7;plant.system.capacitor={fitted:2,damage:1};
  const mech={person:p.id,tools:"basic"};
  // Every mechanic's roll is a 12.
  const BaseRoll=Roll;globalThis.Roll=class extends BaseRoll{async evaluate(){await super.evaluate();if(this.formula==="2d6")this.total=12;return this;}};
  t.after(()=>{globalThis.Roll=BaseRoll;});
  const funds=()=>fundsBalance(a.system.service);
  let at=funds();
  assert.match(await command("service",a,{...mech,operation:"repair",target:plant.id}),/repair succeeded/);
  const half=at-funds();at=funds();
  assert.equal(plant.system.capacitor.damage,0);assert.equal(plant.system.durability.value,8);
  // The plant's price is $2,000: the fifth missing point costs 2 x 200 x 2/3 = $266.67, halved to the cent above; the fourth, in full, is $266.66 by the same running total.
  assert.equal(Math.round(half*100),13334);
  assert.match(await command("service",a,{...mech,operation:"repair",target:plant.id}),/repair succeeded/);
  assert.equal(Math.round((at-funds())*100),26666);
});

test("a capacitor put in or taken out later moves the plant's damage points, and a world installs it only with the Compendium",async()=>{
  const p=driver("Owner"),a=vehicle("Car",p);game.actors.push(p,a);
  await assert.rejects(command("preset",a,{preset:"capacitor"}),/Compendium/);
  allow();
  a.system.design.plant="car3";
  await command("build",a);
  const plant=a.items.find(item=>item.system.kind==="plant");
  assert.equal(plant.system.durability.max,10);
  plant.system.durability.value=6;
  await command("preset",a,{preset:"capacitor"});
  await command("build",a);
  assert.deepEqual([plant.system.durability.value,plant.system.durability.max,plant.system.capacitor.fitted],[7,11,1]);
  // Built again with nothing changed: nothing more is added.
  await command("build",a);
  assert.deepEqual([plant.system.durability.value,plant.system.durability.max],[7,11]);
});
