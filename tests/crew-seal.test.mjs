// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {PRESETS} from "../module/data/equipment.mjs";
import {construction} from "../module/rules/construction.mjs";
import {crewSealView,environmentalProtection} from "../module/rules/crew-seal.mjs";
import {execute} from "../module/services/gameplay.mjs";
import {reopened} from "./support/data-model.mjs";
import {resetGameplay,driver,vehicle,token,command,saved,scene,phases,owner} from "./support/gameplay-fixture.mjs";

beforeEach(resetGameplay);
const item=(key,extra={})=>({...PRESETS[key],system:{...PRESETS[key].system,...extra}});
const seal=item("crewSeal"),bottle=item("airBottle");
const system={design:{body:"midsize"}};
const view=(patch={},items=[seal],state={})=>crewSealView({...system,...patch},items,state);

test("the seal and extra bottles use the printed prices, weights and fractional spaces",()=>{
  const base=construction({items:[]});
  for(const quantity of [0,1,3]) {
    const items=[seal,...(quantity?[item("airBottle",{quantity})]:[])];
    const stats=construction({items});
    assert.deepEqual(stats.errors,[]);
    assert.equal(stats.weight-base.weight,50+quantity*50);
    assert.equal(stats.cost-base.cost,60000+quantity*100);
    assert.ok(Math.abs(stats.usedSpaces-base.usedSpaces-1-quantity/3)<1e-9);
    assert.equal(view({},items).capacity,720*(quantity+1));
  }
  for(const items of [[seal,seal],[bottle],[item("crewSeal",{quantity:2})],[seal,item("airBottle",{onSidecar:true})],
    [item("crewSeal",{onSidecar:true})],[item("crewSeal",{location:"cargo"}),bottle]])
    assert.equal(construction({items}).valid,false);
  assert.match(construction({items:[seal],body:"cycleHeavy",plant:"cycle4"}).errors.join(),/crew compartment/);
  assert.equal(view({},[item("crewSeal",{location:"cargo"})]),null);
  assert.equal(view({},[seal,item("airBottle",{location:"cargo"})]).capacity,720);
});

test("outside air is filtered first, then a shared reserve can run out partway through an interval",()=>{
  const use=(hazard,minutes,people=2)=>environmentalProtection(view(),{hazard,minutes,people});
  assert.deepEqual(use("filtered",900),{spent:0,covered:900,unprotected:0,left:720});
  for(const hazard of ["gas","radiation","chemical","biological"])
    assert.deepEqual(use(hazard,365),{spent:720,covered:360,unprotected:5,left:0});
  assert.deepEqual(environmentalProtection(view({reserveAirUsed:719}),{hazard:"gas",minutes:1,people:2}),
    {spent:1,covered:0.5,unprotected:0.5,left:0});
  for(const minutes of [0,-1,Infinity,1.2,"1"])assert.throws(()=>use("gas",minutes));
  assert.throws(()=>use("gas",1,0));
  assert.throws(()=>use("internal",1));
});

test("open doors and roofs suspend protection, while closing does not clear a breach",()=>{
  const state={active:true,id:"race",turn:3,phase:1};
  const open=[view({doors:{right:true}}),view({},[{system:{kind:"ejectionSeat",ejectionState:{spent:true}}},seal]),
    view({},[seal,item("sunroof",{sunroofMove:{encounter:"race",due:1,open:true}})],state),
    view({},[seal,item("convertibleTop",{topMove:{encounter:"race",due:1,down:true}})],state),
    view({},[seal,item("cargoDoorLeft",{cargoDoorMove:{encounter:"race",turn:2,open:true}})],state)];
  for(const status of open)assert.match(status.failure,/open/);
  for(const status of [...open,view({sealBreached:true}),view({},[item("crewSeal",{durability:{value:0}})])])
    assert.deepEqual(environmentalProtection(status,{hazard:"gas",minutes:5,people:3}),{spent:0,covered:0,unprotected:5,left:720});
  assert.equal(view({doors:{left:false}}).failure,"");
});

async function setup({start=false,two=false,van=false}={}) {
  const pilot=driver("Pilot"),car=vehicle("Car",pilot);
  game.actors.push(car,pilot);
  token(car,200,400,0);canvas.scene=scene;
  await assert.rejects(command("preset",car,{preset:"crewSeal"}),/does not allow/);
  const get=game.settings.get;
  game.settings.get=(s,k)=>k==="publication-compendium-2e-1990"||get(s,k);
  await command("preset",car,{preset:"crewSeal"});
  if(two){
    const person=driver("Passenger");game.actors.push(person);
    await command("crew",car,{person:person.id,role:"passenger"});
    await command("preset",car,{preset:"airBottle"});
  }
  if(van) {
    Object.assign(car.system.design,{body:"van",plant:"car5",chassis:"extraHeavy",wheels:6});
    for(const preset of ["cargoDoorLeft","cargoDoorRight"])await command("preset",car,{preset});
  }
  await command("build",car);
  if(start)await command("start");
  const air=(operation="exposure",minutes=1,hazard="gas")=>command("crewAir",car,{operation,minutes,hazard,people:500});
  const hit=(amount,extra={})=>saved.pending.push({actorUuid:car.uuid,side:"top",amount,weapon:true,travelHeading:0,...extra});
  return {car,pilot,unit:car.items.find(i=>i.system.kind==="crewSeal"),air,hit};
}

test("only the GM records exposure, using the actual occupants and persisted supply",async()=>{
  const {car,air}=await setup({two:true});
  await assert.rejects(execute({action:"crewAir",actorUuid:car.uuid,payload:{operation:"refill"}},owner),/GM/);
  assert.match(await air("exposure",90,"filtered"),/1440 person-minutes/);
  assert.match(await air("exposure",700),/40 person-minutes/);
  assert.equal((await reopened("vehicle",car.system)).reserveAirUsed,1400);
  assert.match(await air("exposure",25),/unprotected for 5 min/);
  assert.match(await air(),/unprotected for 1 min/);
  await air("refill");
  assert.equal(car.system.reserveAirUsed,0);
});

test("losing the last armor point is different from penetration, even on retry",async()=>{
  const {car,hit,air}=await setup({start:true});
  hit(car.system.armor.top.value);
  await phases(1);
  assert.equal(car.system.armor.top.value,0);
  assert.ok(!car.system.sealBreached);
  await air();
  const update=car.update;
  car.update=async function(patch,...args){
    if(patch["system.sealBreached"])return undefined;
    return update.call(this,patch,...args);
  };
  hit(1);
  await assert.rejects(phases(1),/cancelled/);
  assert.ok(!car.system.sealBreached);
  car.update=update;
  await phases(1);
  assert.equal((await reopened("vehicle",car.system)).sealBreached,true);
  assert.match(await air(),/Armor penetrated.*unprotected for 1 min/);
  assert.equal(car.system.reserveAirUsed,1);
  for(const operation of ["refill","reseal"])await assert.rejects(air(operation),/between encounters/);
});

test("an interior blast damages the shielding without punching through the hull",async()=>{
  const {car,unit,hit,air}=await setup({start:true});
  hit(2,{interior:true});
  await phases(1);
  assert.equal(unit.system.durability.value,0);
  assert.ok(!car.system.sealBreached);
  assert.match(await air(),/Shielding destroyed/);
});

test("an inside blast reaches only fitted seals and spares stowed inside",async()=>{
  const {car,unit,hit}=await setup({start:true});
  const copies=[{}, {onRack:true}, {inCarrier:true}, {dropped:true}].map(place=>
    item("crewSeal",{location:"cargo",...place}));
  await car.createEmbeddedDocuments("Item",copies.map(copy=>structuredClone(copy)));
  const [inside,rack,carrier,dropped]=car.items.contents.slice(-4);
  hit(1,{interior:true});
  await phases(1);
  assert.deepEqual([unit,inside,rack,carrier,dropped].map(part=>part.system.durability.value),[1,1,2,2,2]);
});

for(const exitOpen of [false,true])test("a hit through an open cargo door "+(exitOpen?"leaves by another opening":"breaches the opposite armor"),async()=>{
  const {car,hit}=await setup({start:true,van:true});
  const doors=car.items.filter(item=>item.system.kind==="cargoDoor");
  for(const door of doors)if(door.system.mount==="left"||exitOpen)
    door.system.cargoDoorMove={encounter:saved.id,turn:saved.turn,open:true};
  const {left,right}=car.system.armor;
  hit(50,{side:"left"});
  await phases(1);
  assert.equal(car.system.armor.left.value,left.max);
  assert.equal(car.system.armor.right.value,exitOpen?right.max:0);
  for(const door of doors)door.system.cargoDoorMove={};
  assert.equal(Boolean(car.system.sealBreached),!exitOpen);
  if(!exitOpen)assert.equal(crewSealView(car.system,car.items.contents,saved).failure,"Armor penetrated");
});

test("a gas release inside still reaches the crew and does not consume reserve air",async()=>{
  const {car,pilot}=await setup({start:true});
  saved.insideGas=[{vehicle:car.uuid,expiresPhase:300}];
  await phases(1);
  assert.ok(saved.gasRolls.people.includes(pilot.uuid));
  assert.ok(!car.system.reserveAirUsed);
});

test("an open door can admit a blast without permanently breaching the seal",async()=>{
  const {car,hit,air}=await setup({start:true});
  car.system.doors={left:true};
  hit(1,{side:"left",burst:true});
  await phases(1);
  assert.ok(!car.system.sealBreached);
  assert.match(await air(),/Compartment open/);
  car.system.doors.left=false;
  assert.match(await air(),/Reserve air/);
});

test("an empty vehicle or ordinary air needs no exposure ruling",async()=>{
  const {car,pilot,air}=await setup();
  car.system.sealBreached=true;
  assert.match(await air("exposure",15,"filtered"),/No hazardous exposure/);
  pilot.system.health.value=0;
  assert.match(await air(),/nobody aboard/);
  assert.ok(!car.system.reserveAirUsed);
});

test("tire damage is external, while a turret shot can pierce the same roof armor",async()=>{
  const {car,hit}=await setup({start:true});
  hit(1,{side:"left",tire:0,wheelDamage:true});
  await phases(1);
  assert.ok(!car.system.sealBreached);
  await car.createEmbeddedDocuments("Item",[structuredClone(PRESETS.turret1)]);
  car.system.armor.top.value=1;
  hit(2,{turret:true});
  await phases(1);
  assert.equal(car.system.armor.top.value,0);
  assert.equal(car.system.sealBreached,true);
});

test("the GM confirms repairs and refills separately",async()=>{
  const {car,unit,air}=await setup();
  car.system.sealBreached=true;car.system.reserveAirUsed=60;
  unit.system.durability.value=0;
  await assert.rejects(air("reseal"),/Repair/);
  unit.system.durability.value=2;
  await air("reseal");
  assert.equal(car.system.sealBreached,false);
  assert.equal(car.system.reserveAirUsed,60);
  car.update=async()=>undefined;
  await assert.rejects(air(),/did not save/);
});

test("the sheet reads the outside hazard and minutes and keeps repair commands separate",async()=>{
  foundry.applications??={api:{HandlebarsApplicationMixin:Base=>Base},sheets:{ActorSheetV2:class{},ItemSheetV2:class{}}};
  const {BallisticActorSheet}=await import("../module/sheets/record-sheet.mjs");
  const sheet=new BallisticActorSheet();
  sheet._input=(key,numeric)=>key==="airMinutes"&&numeric?15:key==="airHazard"?"chemical":"";
  sheet._command=(action,payload)=>({action,payload});
  const run=operation=>BallisticActorSheet.DEFAULT_OPTIONS.actions.crewAir.call(sheet,null,{dataset:{operation}});
  assert.deepEqual(run("exposure"),{action:"crewAir",payload:{operation:"exposure",hazard:"chemical",minutes:15}});
  assert.deepEqual(run("reseal"),{action:"crewAir",payload:{operation:"reseal"}});
});
