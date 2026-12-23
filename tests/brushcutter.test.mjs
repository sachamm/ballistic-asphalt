// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {construction} from "../module/rules/construction.mjs";
import {brushcutterClearsSmallTree,dependentDestructions,STATUS_KINDS} from "../module/rules/equipment.mjs";
import {PRESETS} from "../module/data/equipment.mjs";
import {partPurchaseQuote} from "../module/rules/purchases.mjs";
import {equipmentGateFor} from "../module/rules/equipment-gating.mjs";
import {resetGameplay,driver,vehicle,token,command,scene,documents} from "./support/gameplay-fixture.mjs";
import {worldSnapshot} from "./support/architecture-capture.mjs";
beforeEach(resetGameplay);

const cutter=(extra={})=>({type:"component",system:{...structuredClone(PRESETS.brushcutter.system),...extra}});
const spikes=mount=>({type:"component",system:structuredClone(PRESETS[mount==="rear"?"bumperSpikesRear":"bumperSpikesFront"].system)});
const cutterErrors=(design,items)=>construction({...design,items}).errors.filter(error=>/brush blade/.test(error));

// Classic p. 57: $100, 20 lb, no space, whatever the body or armor material.
test("the brush blade adds a flat $100 and 20 lb with no space",()=>{
  for(const design of [{body:"midsize",armor:{front:10}},{body:"van",plant:"car5",armor:{front:10},armorType:"fireproof"},{body:"cycleMedium",plant:"cycle2",armor:{front:4}}]) {
    const bare=construction(design),fitted=construction({...design,items:[cutter()]});
    assert.deepEqual([fitted.cost-bare.cost,fitted.weight-bare.weight,fitted.usedSpaces-bare.usedSpaces],[100,20,0]);
    assert.deepEqual(cutterErrors(design,[cutter()]),[]);
  }
});

test("one front brush blade on the main vehicle, behind front armor, never with bumper spikes",()=>{
  const armored={body:"midsize",armor:{front:10,rear:10}};
  assert.deepEqual(cutterErrors(armored,[cutter({mount:"rear"})]),["A brush blade mounts only at the front."]);
  assert.deepEqual(cutterErrors(armored,[cutter(),cutter()]),["Install only one brush blade."]);
  assert.deepEqual(cutterErrors(armored,[cutter({quantity:2})]),["Install only one brush blade."]);
  assert.deepEqual(cutterErrors({body:"midsize",armor:{rear:10}},[cutter()]),["A brush blade needs front armor."]);
  // Metal alone counts as front armor.
  assert.deepEqual(cutterErrors({body:"midsize",metal:{front:2}},[cutter()]),[]);
  // Spikes at either end conflict: the exclusion covers the whole vehicle, as for ram faces.
  assert.deepEqual(cutterErrors(armored,[cutter(),spikes("front")]),["A brush blade cannot be combined with bumper spikes."]);
  assert.deepEqual(cutterErrors(armored,[cutter(),spikes("rear")]),["A brush blade cannot be combined with bumper spikes."]);
  // Packed spares are not installed equipment.
  assert.deepEqual(cutterErrors(armored,[cutter(),cutter({location:"cargo"}),{...spikes("front"),system:{...spikes("front").system,location:"cargo"}}]),[]);
  assert(construction({...armored,items:[cutter({onSidecar:true})]}).errors.includes("Mount a brush blade on the main vehicle, not a sidecar."));
});

test("only a working installed front blade clears small trees, and it follows the front armor",()=>{
  const blade={id:"blade",system:{...cutter().system,location:"equipment"}};
  assert.equal(brushcutterClearsSmallTree([blade]),true);
  assert.equal(brushcutterClearsSmallTree([{...blade,system:{...blade.system,durability:{value:0,max:1}}}]),false);
  assert.equal(brushcutterClearsSmallTree([{...blade,system:{...blade.system,location:"cargo"}}]),false);
  assert.equal(brushcutterClearsSmallTree([{...blade,system:{...blade.system,mount:"rear"}}]),false);
  assert.equal(brushcutterClearsSmallTree([]),false);
  assert.deepEqual(dependentDestructions([blade],{frontArmorLost:true}),["blade"]);
  assert.deepEqual(dependentDestructions([blade],{rearArmorLost:true}),[]);
  assert(STATUS_KINDS.includes("brushcutter"));
  assert.deepEqual(equipmentGateFor("brushcutter").readyActions,["passive"]);
});

async function treeRun({fitted=true}={}) {
  const pilot=driver("Pilot"),car=vehicle("Cutter car",pilot);game.actors.push(pilot,car);
  if(fitted)await command("preset",car,{preset:"brushcutter"});
  token(car,0,400,0);canvas.scene=scene;await command("start");car.system.speed=60;car.system.handling=0;
  const BaseRoll=Roll,formulas=[];globalThis.Roll=class extends BaseRoll{constructor(formula){super(formula);formulas.push(formula);}};
  return {car,formulas};
}

test("a working front blade mows down a small tree with no roll and no write",async()=>{
  const {car,formulas}=await treeRun();
  const before=worldSnapshot();let writes=0;
  for(const record of new Set(documents.values()))record.update=async()=>{writes++;throw new Error("Unexpected write for a cleared tree");};
  const report=await command("hazard",car,{difficulty:3,smallTree:true});
  assert.match(report,/brush blade mows down the small tree; no D3 hazard/);
  assert.deepEqual(formulas,[]);assert.equal(writes,0);assert.deepEqual(worldSnapshot(),before);
});

test("without a working blade a small tree is the ordinary hazard",async()=>{
  for(const state of ["absent","destroyed"]) {
    resetGameplay();
    const {car,formulas}=await treeRun({fitted:state!=="absent"});
    if(state==="destroyed"){car.system.armor.front.value=1;await command("damage",car,{side:"front",amount:1});assert.equal(car.items.find(item=>item.system.kind==="brushcutter").system.durability.value,0);}
    const handling=car.system.handling;
    const report=await command("hazard",car,{difficulty:2,smallTree:true});
    assert.doesNotMatch(report,/brush blade/);
    assert.equal(car.system.handling,handling-2,state);
    assert(formulas.length>0,state);
  }
});

test("reversing into a small tree takes the hazard even with a working front blade",async()=>{
  const {car}=await treeRun();car.system.speed=-10;
  const handling=car.system.handling;
  assert.doesNotMatch(await command("hazard",car,{difficulty:2,smallTree:true}),/brush blade/);
  assert.equal(car.system.handling,handling-2);
});

test("small-tree requests are limited to D2 or D3 and a boolean flag",async()=>{
  const {car}=await treeRun();
  for(const difficulty of [0,1,4])await assert.rejects(command("hazard",car,{difficulty,smallTree:true}),/D2 or D3/);
  await assert.rejects(command("hazard",car,{difficulty:2,smallTree:"yes"}),/true or false/);
  // An explicit false is the ordinary hazard even with the blade fitted.
  const handling=car.system.handling;
  assert.doesNotMatch(await command("hazard",car,{difficulty:2,smallTree:false}),/brush blade/);
  assert.equal(car.system.handling,handling-2);
});

test("campaign retrofits quote the listed price and install at Easy, the salvage difficulty for unnamed parts",()=>{
  const quote=partPurchaseQuote(structuredClone(PRESETS.brushcutter),{design:{body:"midsize",armorType:"plastic"},armor:{front:10}});
  assert.equal(quote.base,100);assert.equal(quote.weight,20);assert.equal(quote.installSupported,true);assert.equal(quote.installDifficulty,"easy");
});
