// SPDX-License-Identifier: GPL-3.0-only
// Tire chains (Catalog from Hell, 1992, p. 89; issue #27). Numbers were read from the page image.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,driver,vehicle,command,token,scene} from "./support/gameplay-fixture.mjs";
import {construction} from "../module/rules/construction.mjs";
import {partPurchaseQuote} from "../module/rules/purchases.mjs";
import {PRESETS} from "../module/data/equipment.mjs";
import {equipmentGateFor} from "../module/rules/equipment-gating.mjs";
import {equipmentHandling,chainsHandling} from "../module/rules/equipment.mjs";
import {conditionDifficulty,weatherDifficulty,tireHandlingBonus,terrainHandling} from "../module/rules/conditions.mjs";
import {TIRE_CHAINS_KIND,TIRE_CHAINS_SOURCE,TIRE_CHAINS_PER_TIRE,TIRE_CHAINS_WEIGHT_PER_TIRE,TIRE_CHAINS_EASE,TIRE_CHAINS_SPEED_LOSS,TIRE_CHAINS_HANDLING_LOSS,tireChainsCost,tireChainsWeight,tireChainsFitted,chainedTopSpeed} from "../module/rules/tire-chains.mjs";
import {validSource} from "../module/rules/publications.mjs";
beforeEach(resetGameplay);

const ID="ballistic-asphalt";
const base={body:"midsize",chassis:"standard",suspension:"heavy",plant:"car3",tire:"standard",armor:{front:10,rear:10,left:10,right:10,top:5,underbody:5}};
const set=(extra={})=>({type:"component",system:{...structuredClone(PRESETS.tireChains.system),...extra}});
const allow=()=>{const get=game.settings.get;game.settings.get=(scope,key)=>key==="publication-catalog-from-hell-1992"?true:get(scope,key);};

test("the set is $25 and 5 lb a tire with no space, and names its page",()=>{
  assert.deepEqual([TIRE_CHAINS_PER_TIRE,TIRE_CHAINS_WEIGHT_PER_TIRE,TIRE_CHAINS_EASE,TIRE_CHAINS_SPEED_LOSS,TIRE_CHAINS_HANDLING_LOSS],[25,5,3,10,1]);
  assert.equal(validSource(TIRE_CHAINS_SOURCE),true);
  assert.deepEqual(PRESETS.tireChains.flags[ID].source,{publication:"catalog-from-hell-1992",page:89});
  assert.equal(PRESETS.tireChains.system.kind,TIRE_CHAINS_KIND);
  assert.deepEqual(equipmentGateFor("tireChains").readyActions,["passive"]);
  const plain=construction(base),fitted=construction({...base,items:[set()]});
  assert.deepEqual([fitted.cost-plain.cost,fitted.weight-plain.weight,fitted.usedSpaces-plain.usedSpaces],[100,20,0]);
  const six=construction({...base,body:"pickup",wheels:6,items:[set()]}),sixPlain=construction({...base,body:"pickup",wheels:6});
  assert.deepEqual([six.cost-sixPlain.cost,six.weight-sixPlain.weight],[150,30]);
  assert.deepEqual([tireChainsCost(2),tireChainsWeight(3)],[50,15]);
  assert.throws(()=>tireChainsCost(1));
  const quote=partPurchaseQuote(structuredClone(PRESETS.tireChains),{design:{armorType:"plastic",body:"midsize"},armor:{}});
  assert.deepEqual([quote.base,quote.weight],[100,20]);
});

test("one set only, on the vehicle's own tires",()=>{
  assert.ok(construction({...base,items:[set(),set()]}).errors.includes("Install only one set of tire chains."));
  const refusal="Tire chains are fitted on the vehicle's own tires; they cannot be packed as cargo or put on a sidecar.";
  assert.ok(construction({...base,items:[set({location:"cargo"})]}).errors.includes(refusal));
  assert.ok(construction({...base,items:[set({onSidecar:true})]}).errors.includes(refusal));
  assert.equal(construction({...base,items:[set()]}).errors.includes(refusal),false);
  assert.equal(construction({...base,items:[set({location:"cargo"})]}).cost,construction(base).cost);
  assert.deepEqual([tireChainsFitted([set()]),tireChainsFitted([set({location:"cargo"})]),tireChainsFitted([set({onSidecar:true})]),tireChainsFitted([set({durability:{value:0,max:1}})]),tireChainsFitted([{type:"component",system:{kind:"heavyShocks"}}])],[true,false,false,false,false]);
});

test("snow and ice add D3 less with chains; rain and dry roads are unchanged",()=>{
  const with_=weather=>[conditionDifficulty({weather}),conditionDifficulty({weather,chains:true}),weatherDifficulty({weather,chains:true})];
  assert.deepEqual(with_("ice"),[4,1,1]);
  assert.deepEqual(with_("heavySnow"),[3,0,0]);
  assert.deepEqual(with_("lightSnow"),[2,0,0]);
  assert.deepEqual(with_("heavyRain"),[2,2,2]);
  assert.deepEqual(with_("lightRain"),[1,1,1]);
  assert.deepEqual(with_("dry"),[0,0,0]);
  // Only the weather's part is eased: gravel and a bank still count.
  assert.equal(conditionDifficulty({weather:"ice",surface:"gravel",chains:true}),2);
  assert.equal(conditionDifficulty({weather:"lightSnow",surface:"gravel",chains:true}),1);
});

test("construction removes exactly the tire bonus earned before fitting chains",()=>{
  const rear={tire:"standard",slick:true};
  const layouts=[
    [{radial:true},1],
    [{slick:true},2],
    [{rearTires:rear},1],
    [{wheelTires:[{...rear,index:0},{...rear,index:1}]},1],
    [{radial:true,rearTires:{tire:"standard"}},0]
  ];
  const plain=construction(base).handlingClass;
  for(const [layout,bonus] of layouts){
    const design={...base,...layout};
    assert.equal(construction(design).handlingClass,plain+bonus);
    assert.equal(construction({...design,items:[set()]}).handlingClass,plain-1);
    const offroad=construction({...design,items:[set()],conditions:{surface:"offroad"}});
    assert.equal(offroad.handlingClass,plain+bonus-1,"terrain removes the bonus off-road");
  }
  for(const suspension of ["heavy","improved"]){
    const trike={body:"trikeMedium",plant:"cycle3",reversed:true,suspension,tire:"standard"};
    assert.equal(construction({...trike,radial:true,items:[set()]}).handlingClass,construction(trike).handlingClass-1);
  }
});

test("chains cost 10 mph of top speed, one handling class, and the bonus of radials or slicks",()=>{
  const plain=construction(base),fitted=construction({...base,items:[set()]});
  assert.equal(plain.topSpeed-fitted.topSpeed,10);
  assert.deepEqual([chainedTopSpeed(100),chainedTopSpeed(5)],[90,0]);
  const car={body:"midsize",suspension:"heavy"};
  assert.equal(equipmentHandling([set()],{},0,car),-1);
  assert.equal(equipmentHandling([set()],{},0,{...car,radial:true}),-2);
  assert.equal(equipmentHandling([set()],{},0,{...car,slick:true}),-3);
  assert.equal(equipmentHandling([set({durability:{value:0,max:1}})],{},0,{...car,slick:true}),0);
  // Open country has already taken the tire bonus back: it is not taken twice.
  assert.equal(chainsHandling([set()],{surface:"offroad"},{...car,radial:true}),1);
  assert.equal(terrainHandling({...car,radial:true},{surface:"offroad"}),-4);
  // A reversed trike's class stops at 3: only the part of the bonus it was given is lost.
  const trike={body:"trikeMedium",reversed:true,suspension:"heavy",radial:true};
  assert.deepEqual([tireHandlingBonus(trike),tireHandlingBonus({...trike,suspension:"improved"}),tireHandlingBonus({...car,slick:true}),tireHandlingBonus(car)],[0,1,2,0]);
  assert.equal(chainsHandling([set()],{},trike),1);
});

async function car(fitted,weather) {
  resetGameplay();allow();
  const person=driver("Pilot"),a=vehicle("Car",person);game.actors.push(person,a);token(a,0,400,0);canvas.scene=scene;
  if(fitted)await command("preset",a,{preset:"tireChains"});
  await command("start");
  a.system.speed=30;a.system.handling=9;a.system.conditions={surface:"paved",weather,bank:"flat"};
  return a;
}

test("in play a hazard on ice costs three less handling with chains, and the same in rain",async()=>{
  const left={};
  for(const weather of ["ice","heavySnow","heavyRain"])for(const fitted of [false,true]) {
    const a=await car(fitted,weather),before=a.system.handling;
    await command("hazard",a,{difficulty:1});
    left[`${weather}:${fitted}`]=before-a.system.handling;
    assert.equal("chains" in a.system.conditions,false,"the mark is never saved with the conditions");
  }
  assert.equal(left["ice:false"]-left["ice:true"],3);
  assert.equal(left["heavySnow:false"]-left["heavySnow:true"],3);
  assert.equal(left["heavyRain:false"],left["heavyRain:true"]);
});

test("in play a maneuver on snow is eased too, and a destroyed set does nothing",async()=>{
  const left={};
  for(const state of ["none","fitted","destroyed"]) {
    const a=await car(state!=="none","heavySnow");
    if(state==="destroyed")a.items.contents.find(item=>item.system.kind===TIRE_CHAINS_KIND).system.durability.value=0;
    const before=a.system.handling;
    await command("move",a,{kind:"drift",drift:0.25,distance:1});
    left[state]=before-a.system.handling;
  }
  assert.equal(left.none-left.fitted,3);
  // The broken set no longer eases the snow, and the handling class it cost comes back with the next check.
  assert.equal(left.destroyed,left.none-1);
});

test("in play fitting the set lowers the handling class by one",async()=>{
  const chained=await car(true,"dry");
  await command("hazard",chained,{difficulty:1});
  const bare=await car(false,"dry");await command("hazard",bare,{difficulty:1});
  assert.equal(bare.system.handlingClass-chained.system.handlingClass,1);
  assert.equal(chained.system.equipmentHandling,-1);
});

test("in play the set is hidden until the GM allows its book",async()=>{
  resetGameplay();
  const person=driver("Pilot"),a=vehicle("Car",person);game.actors.push(person,a);token(a,0,400,0);canvas.scene=scene;
  await assert.rejects(command("preset",a,{preset:"tireChains"}),/Catalog|publication|allow/i);
});
