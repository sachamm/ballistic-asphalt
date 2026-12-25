// SPDX-License-Identifier: GPL-3.0-only
// Heavy-duty shock absorbers (Compendium 1990 p. 86; issue #27). Numbers were read from the page image.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,driver,vehicle,command,token,roadDrawing,scene} from "./support/gameplay-fixture.mjs";
import {construction} from "../module/rules/construction.mjs";
import {partPurchaseQuote} from "../module/rules/purchases.mjs";
import {PRESETS} from "../module/data/equipment.mjs";
import {equipmentGateFor} from "../module/rules/equipment-gating.mjs";
import {HEAVY_SHOCKS_KIND,HEAVY_SHOCKS_SOURCE,HEAVY_SHOCKS_PER_TIRE,HEAVY_SHOCKS_WEIGHT_PER_TIRE,HEAVY_SHOCKS_EASE,heavyShocksCost,heavyShocksWeight,heavyShocksFitted,shockedHazard} from "../module/rules/heavy-shocks.mjs";
import {validSource} from "../module/rules/publications.mjs";
beforeEach(resetGameplay);

const ID="ballistic-asphalt";
const base={body:"midsize",chassis:"standard",suspension:"heavy",plant:"car3",tire:"standard",armor:{front:10,rear:10,left:10,right:10,top:5,underbody:5}};
const set=(extra={})=>({type:"component",system:{...structuredClone(PRESETS.heavyShocks.system),...extra}});
const allow=()=>{const get=game.settings.get;game.settings.get=(scope,key)=>key==="publication-compendium-2e-1990"?true:get(scope,key);};

test("the set is $400 and 5 lb a tire with no space, and names its page",()=>{
  assert.deepEqual([HEAVY_SHOCKS_PER_TIRE,HEAVY_SHOCKS_WEIGHT_PER_TIRE,HEAVY_SHOCKS_EASE],[400,5,1]);
  assert.equal(validSource(HEAVY_SHOCKS_SOURCE),true);
  assert.deepEqual(PRESETS.heavyShocks.flags[ID].source,{publication:"compendium-2e-1990",page:86});
  assert.equal(PRESETS.heavyShocks.system.kind,HEAVY_SHOCKS_KIND);
  assert.deepEqual(equipmentGateFor("heavyShocks").readyActions,["passive"]);
  const plain=construction(base),fitted=construction({...base,items:[set()]});
  assert.deepEqual([fitted.cost-plain.cost,fitted.weight-plain.weight,fitted.usedSpaces-plain.usedSpaces],[1600,20,0]);
  const six=construction({...base,body:"pickup",wheels:6,items:[set()]}),sixPlain=construction({...base,body:"pickup",wheels:6});
  assert.deepEqual([six.cost-sixPlain.cost,six.weight-sixPlain.weight],[2400,30]);
  const cycle={body:"cycleMedium",chassis:"standard",suspension:"heavy",plant:"cycle3",tire:"standard",armor:{}};
  assert.deepEqual([construction({...cycle,items:[set()]}).cost-construction(cycle).cost,construction({...cycle,items:[set()]}).weight-construction(cycle).weight],[800,10]);
  assert.deepEqual([heavyShocksCost(3),heavyShocksWeight(3)],[1200,15]);
  assert.throws(()=>heavyShocksCost(1));
});

test("one set only, at the vehicle's own tires",()=>{
  assert.ok(construction({...base,items:[set(),set()]}).errors.includes("Install only one set of heavy-duty shock absorbers."));
  assert.ok(construction({...base,items:[set({quantity:2})]}).errors.includes("Install only one set of heavy-duty shock absorbers."));
  const refusal="Heavy-duty shock absorbers are fitted at the vehicle's own tires; they cannot be packed as cargo or put on a sidecar.";
  assert.ok(construction({...base,items:[set({location:"cargo"})]}).errors.includes(refusal));
  assert.equal(construction({...base,items:[set()]}).errors.includes(refusal),false);
  // Packed as cargo it is not priced as fitted.
  assert.equal(construction({...base,items:[set({location:"cargo"})]}).cost,construction(base).cost);
  assert.deepEqual([heavyShocksFitted([set()]),heavyShocksFitted([set({location:"cargo"})]),heavyShocksFitted([set({onSidecar:true})]),heavyShocksFitted([set({durability:{value:0,max:1}})]),heavyShocksFitted([{type:"component",system:{kind:"heavyBrakes"}}])],[true,false,false,false,false]);
});

test("a hazard is one difficulty easier, and never below D0",()=>{
  assert.deepEqual(shockedHazard(3,true),{difficulty:2,eased:true});
  assert.deepEqual(shockedHazard(1,true),{difficulty:0,eased:true});
  assert.deepEqual(shockedHazard(0,true),{difficulty:0,eased:false});
  assert.deepEqual(shockedHazard(3,false),{difficulty:3,eased:false});
  assert.throws(()=>shockedHazard(-1,true));
});

test("bought later it is priced by the vehicle's tires, with the retrofit charge",()=>{
  const quote=design=>partPurchaseQuote(structuredClone(PRESETS.heavyShocks),{design:{armorType:"plastic",...design},armor:{}});
  assert.deepEqual([quote({body:"midsize"}).base,quote({body:"midsize"}).surcharge,quote({body:"midsize"}).total,quote({body:"midsize"}).weight],[1600,160,1760,20]);
  assert.deepEqual([quote({body:"pickup",wheels:6}).base,quote({body:"pickup",wheels:6}).weight],[2400,30]);
  assert.equal(quote({body:"trikeMedium"}).base,1200);
  assert.equal(quote({body:"cycleMedium"}).base,800);
});

async function car(fitted) {
  resetGameplay();allow();
  const person=driver("Pilot"),a=vehicle("Car",person);game.actors.push(person,a);token(a,0,400,0);canvas.scene=scene;
  if(fitted)await command("preset",a,{preset:"heavyShocks"});
  await command("start");
  a.system.speed=30;a.system.handling=3;
  return a;
}

test("in play a hazard costs one less handling with the set, and a D1 hazard costs nothing and has no roll",async()=>{
  let a=await car(false);
  await command("hazard",a,{difficulty:3});
  assert.equal(a.system.handling,0);
  a=await car(true);
  let report=String(await command("hazard",a,{difficulty:3}));
  assert.equal(a.system.handling,1);
  assert.match(report,/heavy-duty shock absorbers took D1 off the D3 hazard/);
  a=await car(true);
  // A handling status low enough that any hazard would need a roll.
  a.system.speed=100;a.system.handling=-3;
  report=String(await command("hazard",a,{difficulty:1}));
  assert.equal(a.system.handling,-3);
  assert.match(report,/bring the D1 hazard to D0: no control roll/);
  assert.doesNotMatch(report,/1d6/);
  assert.ok(!a.system.turnState.crash);
});

test("in play a destroyed set does nothing, and a maneuver is not eased",async()=>{
  let a=await car(true);
  a.items.contents.find(item=>item.system.kind===HEAVY_SHOCKS_KIND).system.durability.value=0;
  await command("hazard",a,{difficulty:2});
  assert.equal(a.system.handling,1);
  const left={};
  for(const fitted of [false,true]) {
    a=await car(fitted);
    a.system.speed=40;
    await command("speed",a,{speed:20});
    left[fitted]=a.system.handling;
  }
  assert.equal(left.true,left.false);assert.ok(left.false<3,"braking 20 mph is a maneuver with a difficulty");
});

test("in play the set eases the hazard of a field on the road",async()=>{
  const left={};
  for(const fitted of [false,true]) {
    const a=await car(fitted);a.system.handling=9;
    roadDrawing({x:0,y:250,rotation:0,shape:{width:50,height:100},flags:{[ID]:{hazard:{kind:"ice",expiresPhase:2000,checked:[]}}}});
    await command("move",a,{kind:"straight",distance:1});
    left[fitted]=a.system.handling;
  }
  assert.equal(left.true-left.false,1);
});
