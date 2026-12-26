// SPDX-License-Identifier: GPL-3.0-only
// Records keyed by uuids and update paths (#186): the test documents split dotted keys as Foundry 14.371 does, world
// settings keep them, and packKeys carries them through a save.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {packKeys,unpackKeys} from "../module/services/flag-keys.mjs";
import {resetGameplay,driver,vehicle,token,gun,roadDrawing,scene,ForcedReplacement,expandKeys} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);
const ID="ballistic-asphalt",record=()=>({"Actor.a1":{"system.speed":[0,5]},list:[{"Item.b2":1}],plain:{c3:true}});
const split={Actor:{a1:{system:{speed:[0,5]}}},list:[{Item:{b2:1}}],plain:{c3:true}};

test("every test document splits dotted keys as it saves and as it is created",async()=>{
  const pilot=driver("Pilot"),car=vehicle("Car",pilot);await gun(car);const counter=token(car,0,0,0),path=`flags.${ID}.mark`;
  const drawing=roadDrawing({flags:{[ID]:{made:record()}}}),entry=await JournalEntry.create({flags:{[ID]:{made:record()}}});
  const [region]=await scene.createEmbeddedDocuments("Region",[{name:"Region",flags:{[ID]:{made:record()}}}]);
  for(const made of [drawing,entry,region])assert.deepEqual(made.flags[ID].made,split);
  for(const document of [car,pilot,car.items[0],counter,drawing,entry]) {
    await document.update({[path]:record()});assert.deepEqual(document.flags[ID].mark,split);
    await document.update({[path]:{"Actor.z9":1}});assert.deepEqual(document.flags[ID].mark,{...split,Actor:{...split.Actor,z9:1}},"an object merges");
    await document.update({[path]:new ForcedReplacement(record())});assert.deepEqual(document.flags[ID].mark,split,"a replaced one is split too");
  }
  await car.update({items:[{_id:car.items[0].id,"system.mark":record()}]});assert.deepEqual(car.items[0].system.mark,split);
  await car.updateEmbeddedDocuments("Item",[{_id:car.items[0].id,"system.other":record()}]);assert.deepEqual(car.items[0].system.other,split);
  await drawing.setFlag(ID,"set",record());assert.deepEqual(drawing.getFlag(ID,"set"),split);
});

test("a world setting is JSON text: it keeps its keys",async()=>{
  await game.settings.set(ID,"carriedObstacles",record());assert.deepEqual(game.settings.get(ID,"carriedObstacles"),record());
});

test("packed keys come through a save whole, and unpack to the record that was packed",()=>{
  for(const value of [record(),{"100%":1,"a%2Eb":2,"a.b":3,"%25":{"%.":4}}])assert.deepEqual(unpackKeys(expandKeys(packKeys(value))),value);
  assert.deepEqual(unpackKeys({Actor:{a1:1}}),{Actor:{a1:1}},"an older record, already split, is read as it stands");
});
