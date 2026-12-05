// SPDX-License-Identifier: GPL-3.0-only
// Necessary mechanical expectations transcribed from original pages, not presets.
export const VEHICLE_WEAPON_VALUES_ORACLE={
  id:"classic-2014.selected-vehicle-weapon-values.1",profile:"classic-2014",profileVersion:1,harnessVersion:1,
  procedures:["equipment.vehicle-weapon-values","equipment.infrared-lasers","equipment.extra-magazines"],
  source:{publication:"classic-2014",sha256:"6e0944095a32dfda01e78759e8be63aa3f8242e0b7ef2e596cc1c55b65daec0f",pdfPages:[55,56,57],printedPages:[55,56,57],rowPageMeaning:"entry start, not every scalar locator",continuations:{rocketPod:[55,56]}},
  review:{author:"Codex original-page pass, 2026-12-05",independentChecker:"Independent source-review agent /root/review_engine_and_sheets, 2026-12-05",status:"selected-values-and-derived-cases-approved",externalReviewSha256:"8ccf1d42373d01131e2963409eb32cc47eedd0139b8f042cc317b1689192135e"},
  units:{cost:"dollars",weight:"pounds",space:"construction spaces",energy:"electric power units per shot"},
  initial:{quantity:1,location:"equipment",magazineCount:0,designProjection:"fully supplied design, not live departure mass"},
  choices:{loadedMagazine:"one added full-capacity feed; same weapon; no selector purchase",mounts:["front","turret"]},
  randomness:[],
  limits:"Twenty-five supported base entries and four infrared derivations only. Null is not stated here, not zero or a certified application default. Listed single-use cost/weight is the complete disposable weapon/load. Pod capacity encoding, damage distribution, fire/burst tags, supplemental radii, scene geometry, source eligibility, runtime authority, loaded departure mass, unsupported grenade launcher, full procedures/catalogue and printing equivalence are outside this oracle. No inventory denominator or profile certification."
};

// ID, entry-start page, printed aim/damage, DP, listed cost/weight, spaces,
// repeat/single-shot capacity (pod excluded), per-round cost/weight,
// printed loaded weapon cost/weight, printed loaded extra-magazine cost/weight.
// Nulls deliberately avoid certifying application filler or unrelated procedures.
export const VEHICLE_WEAPON_VALUE_ROWS=[
  ["cannon",55,6,"3d6",4,6500,500,3,10,75,10,7250,600,800,115],
  ["gun",55,7,"1d6",3,1000,150,1,20,25,2.5,1500,200,550,65],
  ["recoilless",55,7,"2d6",4,1500,300,2,10,35,5,1850,350,400,65],
  ["rotary",55,6,"2d6",3,2000,350,2,20,35,5,2700,450,750,115],
  ["antiArmor",55,8,"3d6",5,2000,600,3,10,50,10,2500,700,550,115],
  ["spikeProjector",55,7,"1d6",2,750,150,2,10,40,10,1150,250,450,115],
  ["rocket",55,9,"3d6",2,200,100,1,1,null,null,null,null,null,null],
  ["lightRocket",55,9,"1d6",1,75,25,1/2,1,null,null,null,null,null,null],
  ["mediumRocket",55,9,"2d6",2,140,50,1,1,null,null,null,null,null,null],
  ["microLauncher",55,8,"1d6",2,750,100,1,10,20,2.5,950,125,250,40],
  ["miniRocket",55,9,"1d6-1",1,50,20,1/3,1,null,null,null,null,null,null],
  ["rocketPod",55,9,"1d6",3,450,150,2,null,null,null,null,null,null,null],
  ["launcher",56,8,"2d6",2,1000,200,2,10,35,5,1350,250,400,65],
  ["heavyLaser",56,6,"4d6",2,12000,1000,3,null,null,null,null,null,null,null],
  ["laser",56,6,"3d6",2,8000,500,2,null,null,null,null,null,null,null],
  ["lightLaser",56,6,"1d6",2,3000,200,1,null,null,null,null,null,null,null],
  ["mediumLaser",56,6,"2d6",2,5500,350,2,null,null,null,null,null,null,null],
  ["flame",56,6,"1d6",2,500,450,2,10,25,5,750,500,300,65],
  ["paint",56,null,null,2,400,25,1,25,10,2,650,75,300,65],
  ["smoke",56,null,null,4,250,25,1,10,10,5,350,75,150,65],
  ["burningOil",56,null,"1d6-2",3,300,30,2,25,35,2,1175,80,925,65],
  ["oil",56,null,null,3,250,25,2,25,10,2,500,75,300,65],
  ["mine",56,null,"2d6",2,500,150,2,10,50,5,1000,200,550,65],
  ["improvedMine",56,null,"2d6+3",2,750,150,2,5,100,10,1250,200,550,65],
  ["spikes",56,null,null,4,100,25,1,10,20,5,300,75,250,65]
];

// Source mappings: pod damage is per rocket, mine damage is underbody only.
// No oracle for a six-round separate-trigger pod or for mine per-tire mechanics.
export const VEHICLE_WEAPON_DAMAGE_SCOPES={rocketPod:"each rocket",mine:"underbody",improvedMine:"underbody",spikeProjector:"direct tires or pedestrians; ground field is separate"};
export const VEHICLE_BEAM_POWER_ROWS=[["lightLaser",1],["mediumLaser",2],["laser",2],["heavyLaser",3]];
// Original derivations of doubled costs, not four additional printed base rows.
export const INFRARED_WEAPON_VALUE_ROWS=[
  ["infraredLightLaser","lightLaser",6000],
  ["infraredMediumLaser","mediumLaser",11000],
  ["infraredLaser","laser",16000],
  ["infraredHeavyLaser","heavyLaser",24000]
];

function freeze(value) {
  if(value&&typeof value==="object") {
    for(const child of Object.values(value))freeze(child);
    Object.freeze(value);
  }
  return value;
}
for(const record of [VEHICLE_WEAPON_VALUES_ORACLE,VEHICLE_WEAPON_VALUE_ROWS,VEHICLE_WEAPON_DAMAGE_SCOPES,VEHICLE_BEAM_POWER_ROWS,INFRARED_WEAPON_VALUE_ROWS])freeze(record);

