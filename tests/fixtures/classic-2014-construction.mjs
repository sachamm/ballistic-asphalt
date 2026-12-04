// SPDX-License-Identifier: GPL-3.0-only
// Necessary numeric mechanics from rendered pages, independent of runtime data.
export const CONSTRUCTION_ORACLE={id:"classic-2014.car-construction.1",profile:"classic-2014",profileVersion:1,harnessVersion:1,procedures:["construction.car-body-values","construction.car-power-values","construction.tire-values","construction.chassis-suspension","construction.loaded-design","construction.electric-performance"],source:{publication:"classic-2014",sha256:"6e0944095a32dfda01e78759e8be63aa3f8242e0b7ef2e596cc1c55b65daec0f",pdfPages:[48,49,50,51,52,55,57],printedPages:[48,49,50,51,52,55,57]},review:{author:"Codex rendered-page and exact-rational arithmetic pass, 2026-12-03",independentChecker:"Independent Codex review agent /root/review_motion_oracle, 2026-12-03",status:"selected-car-values-and-cases-approved"},units:{weight:"pounds",cost:"dollars",space:"construction spaces",speed:"mph"},limits:"Car numerical rows and selected derived design cases only. Tire-factor fractions are unrounded intermediates; exact rounding stage is not certified. Other families, passenger-seat allocation, refits, polished metal, range/overspeed, all equipment interactions and fractional-weight performance ordering require separate contracts. No complete catalogue or gameplay claim."};
// Price, empty weight, total load limit, interior spaces, cargo spaces,
// ordinary armor price/weight per point. Neutral implementation keys only.
export const CAR_BODY_ROWS={
  subcompact:[300,1000,2300,7,0,11,5],compact:[400,1300,3700,10,0,13,6],
  midsize:[600,1600,4800,13,0,16,8],sedan:[700,1700,5100,16,0,18,9],
  luxury:[800,1800,5500,19,0,20,10],wagon:[800,1800,5500,14,7,20,10],
  pickup:[900,2100,6500,13,11,22,11],camper:[1400,2300,6500,17,7,30,14],van:[1000,2000,6000,24,6,30,14]
};
// Price, weight, spaces, durability, electric power factors.
export const CAR_POWER_ROWS={car1:[500,500,3,5,800],car2:[1000,700,4,8,1400],car3:[2000,900,5,10,2000],car4:[3000,1100,6,12,2600],car5:[6000,1000,6,12,3000],car6:[12000,2000,8,15,6700]};
export const CAR_TIRE_ROWS={standard:[50,30,4],reinforced:[100,40,6],resistant:[200,50,9],solid:[500,75,12]};
export const CAR_ARMOR_FACTORS={plastic:[1,1],fireproof:[2,1],reflective:[1.1,1.1],reflectiveFireproof:[2.5,1.1]};
// Same base for all selected totals: midsize, standard chassis, light suspension,
// third electric unit, four ordinary tires, one driver, no armor/equipment.
export const BASE_CAR={body:"midsize",chassis:"standard",suspension:"light",plant:"car3",tire:"standard",wheels:4,crew:1};
export const CHASSIS_CASES=[["light",2680,4320],["standard",2800,4800],["heavy",3100,5280],["extraHeavy",3400,5760]];
// Body, suspension, total cost, handling class. No suspension weight/space change.
export const SUSPENSION_CASES=[
  ["midsize","light",2800,1],["midsize","improved",3400,2],["midsize","heavy",3700,3],["midsize","offroad",5800,2],
  ["van","light",3200,0],["van","improved",4200,1],["van","heavy",4700,2],["van","offroad",8200,1],
  ["subcompact","light",2500,2],["subcompact","improved",2800,3],["subcompact","heavy",2950,4],["subcompact","offroad",4000,3]
];
// Explicit modified-tire inputs and unrounded intermediate per-tire price/weight,
// rounded durability and on-road HC; aggregate rounding stage remains qualified.
export const TIRE_OPTION_CASES=[
  [{tire:"standard",steelbelt:true},75,45,5,1],
  [{tire:"reinforced",steelbelt:true},150,60,7,1],
  [{tire:"resistant",steelbelt:true},300,75,11,1],
  [{tire:"solid",steelbelt:true},750,112.5,15,1],
  [{tire:"standard",steelbelt:true,radial:true},187.5,54,4,2],
  [{tire:"resistant",steelbelt:true,radial:true},750,90,10,2],
  [{tire:"solid",steelbelt:true,radial:true},1875,135,14,2],
  [{tire:"standard",offroad:true},60,35,4,1],
  [{tire:"standard",steelbelt:true,offroad:true},90,50,5,1],
  [{tire:"standard",steelbelt:true,radial:true,tireFireproof:true},375,54,4,2]
];
// Power, weight, acceleration, top speed. Null omits a powered-speed claim for
// underpowered inputs; those must fail construction admission.
export const PERFORMANCE_CASES=[
  [1400,5500,0,null],[2000,5500,5,95],[2750,5500,10,120],[2000,4000,10,120],[5500,5500,15,180],
  [1999,6000,0,null],[2000,6000,5,90],[2999,6000,5,117.5],[3000,6000,10,120],[5999,6000,10,177.5],[6000,6000,15,180],
  [2000,5578,5,95],[2000,5579,5,92.5],[3000,5000,10,135],[3000,5001,10,132.5],[3000,4999,10,135]
];
// Original fixture builder for the checked p55 numerical load; no publisher prose.
export function loadedTestWeapon({mount="front",location="equipment",extraMagazine=false}={}) {
  return {type:"weapon",system:{kind:"projectile",weight:150,cost:1000,spaces:1,mount,location,ammunition:{value:20,max:20},ammoWeight:2.5,ammoCost:25,...(extraMagazine?{magazines:[{id:"fixture-spare",ammunition:{value:20,max:20}}]}:{})}};
}
export const LOADED_CASES=[
  {id:"base",input:{},expected:{weight:2770,cost:2800,usedSpaces:7,cargoUsed:0,handlingClass:1,acceleration:10,topSpeed:150,powerCapacity:250,valid:true}},
  {id:"loaded-weapon",input:{items:[loadedTestWeapon()]},expected:{weight:2970,cost:4300,usedSpaces:8,cargoUsed:0,acceleration:10,topSpeed:142.5,valid:true}},
  {id:"loaded-extra-magazine",input:{items:[loadedTestWeapon({extraMagazine:true})]},expected:{weight:3035,cost:4850,usedSpaces:9,cargoUsed:0,acceleration:10,topSpeed:142.5,valid:true}},
  {id:"driver-and-gunner",input:{crew:2,gunners:1},expected:{weight:2920,cost:2800,usedSpaces:9,valid:true}},
  {id:"six-wheels",input:{wheels:6},expected:{weight:2830,cost:3000,usedSpaces:7,valid:true}},
  {id:"ten-plastic",input:{armor:{front:10}},expected:{weight:2850,cost:2960,valid:true}},
  {id:"ten-fireproof",input:{armorType:"fireproof",armor:{front:10}},expected:{weight:2850,cost:3120,valid:true}},
  {id:"ten-reflective",input:{armorType:"reflective",armor:{front:10}},expected:{weight:2858,cost:2976,valid:true}},
  {id:"ten-reflective-fireproof",input:{armorType:"reflectiveFireproof",armor:{front:10}},expected:{weight:2858,cost:3200,valid:true}},
  {id:"ten-metal",input:{metal:{front:10}},expected:{weight:3170,cost:3200,valid:true}},
  {id:"layered-armor",input:{armor:{front:10},metal:{front:10}},expected:{weight:3250,cost:3360,valid:true}},
  {id:"fractional-armor-rounded-total",input:{armorType:"reflective",armor:{front:1}},expected:{weight:2779,cost:2818,topSpeed:150,valid:true}}
];
// Seven installed loads exactly fill the wagon's14 interior spaces. The eighth
// load and its extra magazine are explicitly packed as cargo, requiring2 spaces.
export const CARGO_SPARE_CASE={input:{...BASE_CAR,body:"wagon",items:[...Array.from({length:7},(_,i)=>loadedTestWeapon({mount:i<4?"front":"rear"})),loadedTestWeapon({location:"cargo",extraMagazine:true})]},expected:{weight:4635,cost:15550,usedSpaces:14,cargoUsed:2,acceleration:5,topSpeed:107.5,valid:true}};
