// SPDX-License-Identifier: GPL-3.0-only
// Extra power cells added to a finished vehicle (Compendium, second edition, 1990, p. 51; issue #27). Numbers were read
// from the page image. Two dice show `two`.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,driver,vehicle,command,owner} from "./support/gameplay-fixture.mjs";
import {execute,designFor} from "../module/services/gameplay.mjs";
import {fundsBalance} from "../module/rules/funds-ledger.mjs";
import {cellsRefusal} from "../module/rules/plant-boosters.mjs";
import {catalogFittings} from "../module/rules/catalog-refits.mjs";
import {worldPublications} from "../module/services/publications.mjs";

beforeEach(resetGameplay);
const dice=two=>{globalThis.Roll=class{constructor(formula){this.formula=formula;}async evaluate(){this.total=/^\d+$/.test(this.formula)?Number(this.formula):two;this.dice=[{results:[{result:this.total}]}];return this;}};};
async function setup({body="midsize",plant="car4",skill=3,book=true,design={}}={}) {
  const get=game.settings.get;game.settings.get=(scope,key)=>key==="publication-compendium-2e-1990"?book:get(scope,key);
  ui.notifications.warn=()=>{};
  const p=driver("Mechanic"),a=vehicle("Car",p);p.system.mechanic=skill;game.actors.push(p,a);
  Object.assign(a.system.design,{body,plant,...design});
  // A cycle has no armor or tires but its two ends'.
  if(body.startsWith("cycle")) {
    for(const face of Object.keys(a.system.armor))Object.assign(a.system.armor[face],{value:0,max:0});
    a.system.tires=["front","rear"].map(corner=>({label:corner,corner,value:4,max:4}));
  }
  await command("build",a);
  a.system.service={funds:5000,minutes:0,log:[],salvaged:[],replacements:[]};
  return {a,p,plant:a.items.contents.find(item=>item.system.kind==="plant"),order:(extra={})=>execute({action:"refitGear",actorUuid:a.uuid,payload:{person:p.id,tools:"garage",job:"fitExtraCells",...extra}},owner),
    rows:()=>catalogFittings(a.system,a.items.contents,worldPublications()).filter(row=>row.job==="fitExtraCells")};
}

test("a mechanic adds the cells to a finished vehicle: price, weight, spaces, damage points and power units",async()=>{
  dice(12);
  const f=await setup(),before=designFor(f.a),own=f.plant.system.durability.max;
  f.plant.system.durability.value=own-2;f.a.system.power.value=40;
  assert.equal(f.rows().length,1);
  const report=await f.order();
  const after=designFor(f.a);
  assert.match(report,/Extra power cells: completed/);
  assert.deepEqual([f.a.system.design.extraCells,f.a.system.originalConstruction.extraCells],[true,true]);
  // A super plant: $3,000, 1,100 lb, 6 spaces, 12 DP and 300 units.
  assert.deepEqual([after.cost-before.cost,after.weight-before.weight,after.usedSpaces-before.usedSpaces],[750,275,1]);
  assert.equal(fundsBalance(f.a.system.service),5000-825);
  assert.deepEqual([f.plant.system.durability.max,f.plant.system.durability.value],[own+2,own],"its old damage stays");
  assert.deepEqual([f.a.system.power.max,f.a.system.power.value],[450,40],"the new cells are empty");
  assert.deepEqual([after.power,after.maxLoad],[before.power,before.maxLoad]);
  assert.deepEqual(f.rows(),[]);
  await assert.rejects(f.order(),/already has extra power cells/);
  // The finished design can be checked and built again.
  await command("build",f.a);
  assert.equal(f.a.system.design.extraCells,true);
});

test("clearing the design's choice does not let the cells be bought twice",async()=>{
  dice(12);
  const f=await setup();
  await f.order();const points=f.plant.system.durability.max;
  f.a.system.design.extraCells=false;
  assert.deepEqual(f.rows(),[]);
  await assert.rejects(f.order(),/they cannot be taken out/);
  assert.equal(f.plant.system.durability.max,points);
});

test("a cycle takes them too, and a truck does not",async()=>{
  dice(12);
  const f=await setup({body:"cycleHeavy",plant:"cycle3",design:{wheels:2}}),before=designFor(f.a);
  assert.match(await f.order(),/completed/);
  const after=designFor(f.a);
  assert.equal(f.a.system.design.extraCells,true);
  assert.ok(after.cost>before.cost&&after.weight>before.weight&&f.a.system.power.max>before.powerCapacity);
  resetGameplay();
  assert.match(cellsRefusal({design:{body:"bus30",plant:"truckMedium"}},[]),/fit only a car/);
});
test("it is a Very Hard job: a failed roll takes time, costs nothing and changes nothing",async()=>{
  dice(2);
  const f=await setup();
  assert.match(await f.order(),/failed/);
  assert.equal(fundsBalance(f.a.system.service),5000);
  assert.ok(f.a.system.service.minutes>0);
  assert.equal(Boolean(f.a.system.design.extraCells),false);
  // Trained mechanics only.
  resetGameplay();await assert.rejects((await setup({skill:0})).order(),/cannot be attempted/);
});

test("it needs the book, a working electric plant and room for the cells",async()=>{
  await assert.rejects((await setup({book:false})).order(),/Compendium/);
  resetGameplay();const broken=await setup();broken.plant.system.durability.value=0;
  await assert.rejects(broken.order(),/Repair or replace the power plant/);
  assert.deepEqual(broken.rows(),[]);
  resetGameplay();const full=await setup();
  const room=designFor(full.a);
  await full.a.createEmbeddedDocuments("Item",[{name:"Ballast",type:"component",system:{kind:"accessory",location:"equipment",weight:0,cost:0,spaces:room.spaces-room.usedSpaces,quantity:1,durability:{value:1,max:1}}}]);
  await assert.rejects(full.order(),/space/i);
  assert.equal(Boolean(full.a.system.design.extraCells),false);
});

test("changing the design's own choice after the first build is still refused",async()=>{
  const f=await setup();
  f.a.system.design.extraCells=true;
  await assert.rejects(command("build",f.a),/a mechanic adds extra power cells/);
});
