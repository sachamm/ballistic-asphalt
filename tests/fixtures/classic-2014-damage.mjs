// SPDX-License-Identifier: GPL-3.0-only
// Original necessary numeric examples from the selected damage/layer procedures.
export const DAMAGE_ORACLE={id:"classic-2014.damage.1",profile:"classic-2014",profileVersion:1,harnessVersion:1,procedures:["damage.armor-penetration","damage.metal-erosion","damage.internal-routing","damage.exterior-collision-barrier","damage.roll-cage-stage"],source:{publication:"classic-2014",sha256:"6e0944095a32dfda01e78759e8be63aa3f8242e0b7ef2e596cc1c55b65daec0f",pdfPages:[28,29,30,48,49,58],printedPages:[28,29,30,48,49,58]},review:{author:"Codex rendered-page pass, 2026-12-03",independentChecker:"Independent source-review agent, 2026-12-03",status:"bounded-source-approved"},units:{damage:"damage points",armor:"remaining armor points"},limits:"Selected scalar armor outcomes, damage-layer arithmetic and one-receiver cage stage only. Two odd-point cases retain the first-listed allocation convention, not source authority. Exterior excess disposition, compartment layout/selection authority, multi-component cage allocation/rounding/empty locations/far weapons/turrets, personal protection, fire, family exceptions and full damage workflow remain unverified. Reflective inputs describe nonmetal armor over which plain metal may be layered; polished metal is not represented."};
// Input; expected remaining plastic, metal, inward damage, plastic loss, metal loss.
export const ARMOR_CASES=[
  [{amount:5,plastic:20},[15,0,0,5,0]],
  [{amount:20,plastic:20},[0,0,0,20,0]],
  [{amount:21,plastic:20},[0,0,1,20,0]],
  [{amount:7},[0,0,7,0,0]],
  [{amount:5,metal:5,dice:[2,3]},[0,5,0,0,0]],
  [{amount:8,metal:5,plastic:2,dice:[6,2]},[0,4,1,2,1]],
  [{amount:11,metal:5,plastic:10,dice:[5,6],burst:true},[4,3,0,6,2]],
  [{amount:11,metal:5,plastic:10,dice:[5,6]},[4,4,0,6,1]],
  [{amount:12,metal:1,dice:[6,6]},[0,0,11,0,1]],
  [{amount:7,plastic:10,laser:true,reflective:true},[7,0,0,3,0]],
  [{amount:7,plastic:10,reflective:true},[3,0,0,7,0]],
  [{amount:11,plastic:4,laser:true,reflective:true},[0,0,1,4,0]],
  [{amount:1,metal:3,collision:true},[0,2,0,0,1]],
  [{amount:6,metal:3,collision:true},[0,1,0,0,2]],
  [{amount:11,metal:3,collision:true},[0,1,2,0,2]],
  [{amount:29,metal:8,collision:true},[0,4,5,0,4]],
  [{amount:29,metal:8,plastic:4,collision:true},[0,4,1,4,4]]
];
// Independently checked reflection-stage boundaries for plain outer metal.
export const REFLECTION_STAGE_CASES=[
  [{amount:11,metal:4,plastic:10,dice:[5,6],laser:true,reflective:true},[7,3,0,3,1]],
  [{amount:11,plastic:0,laser:true,reflective:true},[0,0,11,0,0]],
  [{amount:11,metal:4,plastic:0,dice:[5,6],laser:true,reflective:true},[0,3,7,0,1]]
];
export const INTERNAL_CASES=[
  {id:"projectile-continues-inward",amount:10,layout:{near:[],locations:[[{id:"plant",value:2}],[{id:"driver",value:3},{id:"gunner",value:3}],[{id:"cargo",value:4}]],far:[{id:"rear",value:5}]},options:{selections:[0,0,1,0,0]},expected:{changes:[{id:"plant",value:0},{id:"gunner",value:0},{id:"cargo",value:0},{id:"rear",value:4}],remaining:0}},
  {id:"side-projectile-selects-one-location",amount:9,layout:{near:[],locations:[[{id:"plant",value:8}],[{id:"driver",value:3},{id:"gunner",value:3}],[{id:"empty-cargo",value:0}]],far:[{id:"far",value:5}],sideHit:true},options:{location:1,selections:[0,0,1,0,0]},expected:{changes:[{id:"gunner",value:0},{id:"far",value:0}],remaining:1}},
  {id:"internal-collision-overflow-can-pass-surviving-companion",amount:9,layout:{near:[],locations:[[{id:"driver",value:3},{id:"gunner",value:6}],[{id:"cargo",value:4}]],far:[]},options:{collision:true},expected:{changes:[{id:"driver",value:0},{id:"gunner",value:2},{id:"cargo",value:2}],remaining:0}},
  {id:"side-collision-splits-by-location-before-item",amount:9,layout:{near:[],locations:[[{id:"plant",value:8}],[{id:"driver",value:3},{id:"gunner",value:3}],[{id:"empty-cargo",value:0}]],far:[],sideHit:true},options:{collision:true},expected:{changes:[{id:"plant",value:5},{id:"driver",value:1},{id:"gunner",value:2},{id:"empty-cargo",value:0}],remaining:3}},
  {id:"all-exterior-destroyed-before-overflow",amount:6,layout:{near:[{id:"outside-a",value:1},{id:"outside-b",value:1}],locations:[[{id:"plant",value:8}]],far:[]},options:{collision:true},expected:{changes:[{id:"outside-a",value:0},{id:"outside-b",value:0},{id:"plant",value:4}],remaining:0}}
];
// Even sharing avoids any odd-point assignment question. The source barrier
// forbids inward damage while an exposed component survives; excess disposition
// (retention, redistribution or explicit decision) is not assumed by this case.
export const EXTERIOR_BARRIER_CASE={amount:4,layout:{near:[{id:"fragile",value:1},{id:"strong",value:5}],locations:[[{id:"plant",value:8}]],far:[]},options:{collision:true,exteriorBarrier:true},protectedId:"plant",protectedValue:8};

// One internal receiver and even inward damage isolate the protection stage.
export const CAGE_STAGE_CASES=[
  {cause:"ram",expected:[{id:"outside",value:0},{id:"plant",value:5}]},
  {cause:"roll",expected:[{id:"outside",value:0}]}
];
