// SPDX-License-Identifier: GPL-3.0-only
// The surge protector (Compendium 1990 pp. 88 and 92; issue #27). Numbers were read from the page image.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,driver,vehicle,command,token,phases,scene} from "./support/gameplay-fixture.mjs";
import {encounter} from "../module/services/gameplay.mjs";
import {PRESETS} from "../module/data/equipment.mjs";
import {equipmentGateFor} from "../module/rules/equipment-gating.mjs";
import {dependentDestructions,plantDependentLosses} from "../module/rules/equipment.mjs";
import {SURGE_KIND,SURGE_SOURCE,surgeProtected,surgeHeld,surgeLosses,surgeRestorations} from "../module/rules/surge-protector.mjs";
import {validSource} from "../module/rules/publications.mjs";
beforeEach(resetGameplay);

const allow=()=>{const get=game.settings.get;game.settings.get=(scope,key)=>key==="publication-compendium-2e-1990"?true:get(scope,key);};
const part=(id,system)=>({id,type:"component",system:{location:"equipment",durability:{value:1,max:1},...system}});
const plant=(value=0)=>part("plant",{kind:"plant",durability:{value,max:10}});
const protector=(extra={})=>part("surge",{kind:SURGE_KIND,...extra});

test("the protector is $250 with no weight or space, and names its page",()=>{
  const {kind,cost,weight,spaces}=PRESETS.surgeProtector.system;
  assert.deepEqual([kind,cost,weight,spaces,PRESETS.surgeProtector.flags["ballistic-asphalt"].source],[SURGE_KIND,250,0,0,{publication:"compendium-2e-1990",page:92}]);
  assert.equal(validSource(SURGE_SOURCE),true);
  assert.deepEqual(equipmentGateFor("surgeProtector").readyActions,["passive"]);
  assert.deepEqual([surgeProtected([protector()]),surgeProtected([protector({location:"cargo"})]),surgeProtected([protector({durability:{value:0,max:1}})]),surgeProtected([])],[true,false,false,false]);
});

test("parts lost with the power plant keep their DP on record when a protector is fitted",()=>{
  const extinguisher=part("ext",{kind:"extinguisher",durability:{value:2,max:2}}),radar=part("radar",{kind:"radar",requiresPlant:true}),seat=part("seat",{kind:"seat"});
  const items=[plant(0),extinguisher,radar,seat];
  assert.deepEqual(plantDependentLosses(items),["ext","radar"]);
  assert.deepEqual(plantDependentLosses([plant(3),extinguisher,radar]),[]);
  assert.deepEqual(dependentDestructions(items),["ext","radar"],"what is lost is unchanged");
  // Without a protector they are destroyed outright.
  assert.deepEqual(surgeLosses(items,["ext","radar"]),[{_id:"ext","system.durability.value":0},{_id:"radar","system.durability.value":0}]);
  // With one, each keeps the DP it had.
  assert.deepEqual(surgeLosses([...items,protector()],["ext","radar"]),[{_id:"ext","system.durability.value":0,"system.surgeHeld":2},{_id:"radar","system.durability.value":0,"system.surgeHeld":1}]);
  // A stale mark is cleared when a part is lost with no protector working.
  assert.deepEqual(surgeLosses([plant(0),part("ext",{kind:"extinguisher",surgeHeld:1})],["ext"]),[{_id:"ext","system.durability.value":0,"system.surgeHeld":0}]);
  assert.equal(surgeHeld(part("ext",{kind:"extinguisher",location:"cargo",durability:{value:0,max:1},surgeHeld:1})),false,"a part packed as cargo is not listed as saved");
  // The protector is not itself lost with the plant.
  assert.equal(plantDependentLosses([...items,protector()]).includes("surge"),false);
});

test("saved parts come back when a power plant works again, and not before",()=>{
  const held=part("ext",{kind:"extinguisher",durability:{value:0,max:2},surgeHeld:2}),dead=part("radar",{kind:"radar",requiresPlant:true,durability:{value:0,max:1}});
  assert.deepEqual([surgeHeld(held),surgeHeld(dead),surgeHeld(part("x",{kind:"radar",surgeHeld:1}))],[true,false,false]);
  assert.deepEqual(surgeRestorations([plant(0),held,dead]),[]);
  assert.deepEqual(surgeRestorations([plant(4),held,dead]),[{_id:"ext","system.surgeHeld":0,"system.durability.value":2}]);
  // One repaired by hand in the meantime only loses its mark.
  assert.deepEqual(surgeRestorations([plant(4),part("ext",{kind:"extinguisher",durability:{value:1,max:2},surgeHeld:2})]),[{_id:"ext","system.surgeHeld":0}]);
  // A part in cargo is left alone, and a plant in cargo powers nothing.
  assert.deepEqual(surgeRestorations([plant(4),{...held,system:{...held.system,location:"cargo"}}]),[]);
  assert.deepEqual(surgeRestorations([{...plant(4),system:{...plant(4).system,location:"cargo"}},held]),[]);
});

// A car in an encounter with an extinguisher and a radar jammer (the fields below call it radar), with or without a protector.
async function car(fitted) {
  resetGameplay();allow();
  const person=driver("Pilot"),a=vehicle("Car",person);game.actors.push(person,a);token(a,0,400,0);canvas.scene=scene;
  await a.createEmbeddedDocuments("Item",[{name:"Plant",type:"component",system:{kind:"plant",location:"frontPlant",durability:{value:10,max:10}}}]);
  await command("preset",a,{preset:"improvedExtinguisher"});await command("preset",a,{preset:"radarJammer"});
  if(fitted)await command("preset",a,{preset:"surgeProtector"});
  await command("start");
  const find=kind=>a.items.contents.find(item=>item.system.kind===kind);
  return {a,plant:find("plant"),extinguisher:find("extinguisher"),radar:find("radarJammer"),person,protector:find(SURGE_KIND)};
}

test("in play the protector saves the extinguisher and the jammer, and they work again with the power plant",async()=>{
  const f=await car(true);
  f.plant.system.durability.value=0;
  await phases(5);
  assert.deepEqual([f.extinguisher.system.durability.value,f.extinguisher.system.surgeHeld,f.radar.system.durability.value,f.radar.system.surgeHeld],[0,1,0,1],"without power, kept on record");
  assert.equal(f.protector.system.durability.value,1);
  await phases(5);
  assert.deepEqual([f.extinguisher.system.durability.value,f.extinguisher.system.surgeHeld],[0,1],"still without power");
  f.plant.system.durability.value=4;
  await phases(5);
  assert.deepEqual([f.extinguisher.system.durability.value,f.extinguisher.system.surgeHeld??0,f.radar.system.durability.value,f.radar.system.surgeHeld??0],[1,0,1,0]);
});

test("in play without the protector they are destroyed, and stay destroyed",async()=>{
  const f=await car(false);
  f.plant.system.durability.value=0;
  await phases(5);
  assert.deepEqual([f.extinguisher.system.durability.value,f.extinguisher.system.surgeHeld??0,f.radar.system.durability.value],[0,0,0]);
  f.plant.system.durability.value=4;
  await phases(5);
  assert.deepEqual([f.extinguisher.system.durability.value,f.radar.system.durability.value],[0,0]);
});

test("in play a destroyed protector saves nothing, and a saved part is not offered for repair",async()=>{
  let f=await car(true);
  f.protector.system.durability.value=0;f.plant.system.durability.value=0;
  await phases(5);
  assert.deepEqual([f.extinguisher.system.durability.value,f.extinguisher.system.surgeHeld??0],[0,0]);
  f=await car(true);
  f.plant.system.durability.value=0;
  await phases(5);
  await command("end");
  await assert.rejects(command("service",f.a,{operation:"repair",target:f.extinguisher.id,person:f.person.id,tools:"basic"}),/is only without power; the surge protector saved it/);
});

test("in play a hit on the power plant does not scramble software when a protector is fitted",async()=>{
  for(const fitted of [false,true]) {
    const f=await car(fitted);
    await f.a.createEmbeddedDocuments("Item",[{name:"Computer gunner",type:"component",system:{kind:"computerGunner",location:"equipment",durability:{value:1,max:1}}},{name:"Computer gunner software",type:"component",system:{kind:"gunnerSoftware",location:"equipment",durability:{value:1,max:1}}}]);
    f.a.system.turnState.plantHit=`${encounter().id}:${encounter().turn}`;
    const report=String(await phases(5));
    if(fitted)assert.doesNotMatch(report,/power plant was hit/);else assert.match(report,/the power plant was hit this turn; Computer gunner software, 1d6 = 3: it holds/);
  }
});
