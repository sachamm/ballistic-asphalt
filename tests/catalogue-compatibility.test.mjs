// SPDX-License-Identifier: GPL-3.0-only
// Compatibility corrections from the catalogue check (issue #38; docs/catalogue-check.md).
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {construction} from "../module/rules/construction.mjs";
import {sidecarConstruction} from "../module/rules/cycles-trikes.mjs";
import {dependentDestructions} from "../module/rules/equipment.mjs";
import {PRESETS} from "../module/data/equipment.mjs";
import {designFor} from "../module/services/gameplay.mjs";
import {resetGameplay,driver,vehicle,command} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);

const SPACE="Interior space exceeded.",THIRD="Weapon space on a facing exceeds one third of body space.";
const box=(spaces,location="cargo")=>({type:"component",system:{kind:"accessory",cost:0,weight:0,spaces,location,quantity:1,durability:{value:1,max:1}}});
const gunOf=(spaces,mount="front")=>({type:"weapon",system:{kind:"projectile",cost:0,weight:0,spaces,mount,location:"equipment",quantity:1,durability:{value:1,max:1}}});

test("passengers sit in a cargo area while it has room, then in the body (Classic p. 51)",()=>{
  const wagon=options=>construction({body:"wagon",plant:"car3",...options}),empty=wagon({}),room=empty.cargoSpaces;
  assert.ok(room>=3);
  const two=wagon({passengers:2});
  assert.deepEqual([two.usedSpaces-empty.usedSpaces,two.cargoUsed,two.weight-empty.weight],[0,2,300]);
  const packed=wagon({passengers:2,items:[box(room-1)]});
  assert.deepEqual([packed.usedSpaces-empty.usedSpaces,packed.cargoUsed],[1,room]);
  // Three thirds and two whole spaces leave whole spaces free.
  assert.equal(wagon({passengers:room-3,items:[box(2),box(1/3),box(1/3),box(1/3)]}).usedSpaces,empty.usedSpaces);
  // Half a space of cargo room seats nobody.
  assert.equal(wagon({passengers:1,items:[box(room-0.5)]}).usedSpaces-empty.usedSpaces,1);
  // A car without a cargo area seats them in the body, as before.
  assert.equal(construction({body:"midsize",passengers:2}).usedSpaces-construction({body:"midsize"}).usedSpaces,2);
  // A full body and a free cargo area is a legal design.
  const full=box(empty.spaces-empty.usedSpaces,"equipment");
  assert.equal(wagon({passengers:1,items:[full]}).errors.includes(SPACE),false);
  assert.equal(wagon({passengers:1,items:[full,box(room)]}).errors.includes(SPACE),true);
});

test("one passenger rides behind a cycle's driver without taking a space (Classic p. 51)",async()=>{
  const cycle=passengers=>construction({body:"cycleHeavy",suspension:"heavy",plant:"cycle3",tire:"standard",passengers});
  assert.deepEqual([cycle(1).usedSpaces-cycle(0).usedSpaces,cycle(1).weight-cycle(0).weight],[0,150]);
  // A saved cycle that already carries two still counts the second.
  assert.equal(cycle(2).usedSpaces-cycle(0).usedSpaces,1);
  const rider=driver("Rider"),first=driver("First"),second=driver("Second"),bike=vehicle("Bike",rider);
  bike.system.design={...bike.system.design,body:"cycleHeavy",plant:"cycle3",tire:"standard",wheels:2};
  game.actors.push(rider,first,second,bike);
  await command("crew",bike,{person:first.id,role:"passenger"});
  await assert.rejects(command("crew",bike,{person:second.id,role:"passenger"}),/A cycle carries one passenger behind its driver/);
  await command("crew",bike,{person:first.id,role:"passenger"});
  assert.deepEqual(bike.system.crew.map(member=>member.role),["driver","passenger"]);
});

test("a sidecar's rider takes one space, or two with a weapon there to fire (Classic p. 51)",()=>{
  const spaces=(passenger,items=[])=>sidecarConstruction({frame:"heavySidecar",passenger,items}).usedSpaces;
  assert.deepEqual([spaces(false),spaces(true),spaces(true,[box(1,"equipment")]),spaces(true,[gunOf(1)])],[0,1,2,3]);
  assert.equal(spaces(true,[{...gunOf(1),system:{...gunOf(1).system,location:"cargo"}}]),2);
});

test("a reversed trike's weapon limit is worked out from the space it has (Classic pp. 52, 54)",async()=>{
  const trike=options=>construction({body:"trikeHeavy",plant:"cycle5",tire:"standard",wheels:3,suspension:"heavy",...options}),over=options=>trike(options).errors.includes(THIRD);
  assert.deepEqual([trike({}).spaces,trike({reversed:true}).spaces],[12,11]);
  assert.deepEqual([over({items:[gunOf(4)]}),over({items:[gunOf(3)],reversed:true}),over({items:[gunOf(4)],reversed:true})],[false,false,true]);
  const pilot=driver("Pilot"),car=vehicle("Trike",pilot);game.actors.push(pilot,car);
  car.system.design={...car.system.design,body:"trikeHeavy",plant:"cycle5",tire:"standard",wheels:3,reversed:true};
  await car.createEmbeddedDocuments("Item",[{name:"Wide weapon",...gunOf(4)}]);
  const wide=()=>car.items.contents.map(item=>item.toObject()),refused=items=>designFor(car,items).errors.includes(THIRD);
  assert.equal(refused(),true,"not yet built");
  // One already built with it keeps it, and gets nothing more on that side or four spaces on another.
  car.system.initialized=true;
  assert.deepEqual([refused(),refused([...wide(),gunOf(0.5)]),refused([...wide(),gunOf(4,"rear")]),refused([...wide(),gunOf(3,"rear")])],[false,true,true,false]);
  // A built one without it cannot fit it.
  car.items[0].system.spaces=3;
  assert.deepEqual([refused(),refused([gunOf(4)])],[false,true]);
});

test("a compact television is lost with the engine it runs off (Catalog from Hell p. 67)",()=>{
  const plant={id:"plant",system:{kind:"plant",durability:{value:0,max:10}}},set={id:"tv",system:structuredClone(PRESETS.compactTelevision.system)};
  assert.deepEqual(dependentDestructions([plant,set]),["tv"]);
  assert.deepEqual(dependentDestructions([{...plant,system:{...plant.system,durability:{value:1,max:10}}},set]),[]);
});
