// SPDX-License-Identifier: GPL-3.0-only
// Original ready-made vehicle designs for Ballistic Asphalt (#533).
// Every design, name, equipment loadout and description here is authored from
// scratch for this project and verified against construction().
import {INSTALLABLE_PRESETS} from "./equipment.mjs";
import {BODIES,FACINGS,PLASTIC_CORE,PLASTIC_CORE_SOURCE,construction} from "../rules/construction.mjs";
import {bodyFacings} from "../rules/armor-locations.mjs";
import {BUS_BODY_NAMES,OVERSIZED_SOURCE,isBusBody} from "../rules/oversized.mjs";
import {RACING_BODY_NAMES,RACING_SOURCE,isRacingBody} from "../rules/vehicles.mjs";
import {SLICK_SOURCE} from "../rules/racing-slicks.mjs";
import {SNOW_TIRE_SOURCE} from "../rules/snow-tires.mjs";
import {BODY_OPTIONS_SOURCE,LIGHT_FRAME_SOURCE} from "../rules/body-options.mjs";
import {HIGH_OUTPUT_SOURCE,PLANT_BOOSTER_SOURCE} from "../rules/plant-boosters.mjs";
import {GAS_SOURCE,engineModSource,isGasEngine} from "../rules/gasoline.mjs";
import {allSourcesOf,allowedPublications,presetAllowed,requireAllowedSource,requireAnySource,sourceOf} from "../rules/publications.mjs";
import {CLASSIC_RULESET,DELUXE_RULESET,isDeluxeRuleset,resolveRuleset} from "../rules/ruleset.mjs";

const clone=value=>structuredClone(value);

export const DEFAULT_DESIGN_FIELDS=Object.freeze({
  body:"midsize",chassis:"standard",suspension:"heavy",plant:"car3",tire:"resistant",
  engineMods:[],armorType:"plastic",metalFinish:"plain",wheels:4,driverSide:"left",budget:0,
  steelbelt:false,radial:false,offroad:false,tireFireproof:false,slick:false,snowTire:false,
  reversed:false,streamlined:false,sloped:false,lightFrame:false,
  platinumCatalysts:false,superconductors:false,extraCells:false,highOutputCells:false,
  higherTurret:"turret",bed:"",
  sidecar:"",sidecarSide:"right",sidecarSuspension:"light",sidecarArmorType:"plastic",sidecarMetalFinish:"plain"
});

const BODY_LABELS=Object.freeze({
  subcompact:"Subcompact",compact:"Compact",midsize:"Midsize",sedan:"Sedan",luxury:"Luxury",
  wagon:"Station wagon",pickup:"Pickup",camper:"Camper",van:"Van",
  cycleLight:"Light cycle",cycleMedium:"Medium cycle",cycleHeavy:"Heavy cycle",
  trikeLight:"Light trike",trikeMedium:"Medium trike",trikeHeavy:"Heavy trike",trikeXL:"Extra-heavy trike",
  ...Object.fromEntries(Object.entries(RACING_BODY_NAMES).map(([key,label])=>[key,label[0].toUpperCase()+label.slice(1)])),
  ...Object.fromEntries(Object.entries(BUS_BODY_NAMES).map(([key,label])=>[key,label[0].toUpperCase()+label.slice(1)]))
});

export const bodyDisplayName=body=>BODY_LABELS[body]??String(body);

const armorMap=(front=0,rear=0,left=0,right=0,top=0,underbody=0)=>Object.freeze({front,rear,left,right,top,underbody});
const longArmorMap=(front=0,rear=0,left=0,right=0,top=0,underbody=0,leftBack=left,rightBack=right,topBack=top,underbodyBack=underbody)=>
  Object.freeze({front,rear,left,right,top,underbody,leftBack,rightBack,topBack,underbodyBack});
const guard=(guardCorner,plastic,{metal=0,armorType="plastic"}={})=>({
  preset:"wheelguard",guardCorner,armorType,guardArmor:{value:plastic,max:plastic},guardMetal:{value:metal,max:metal},guardConfigured:true,guardRaised:true
});
const aero=(preset,armorType="plastic")=>({preset,armorType});

export const DEFAULT_PRACTICE_DESIGN="tarmacPacer";

export const STOCK_DESIGNS=Object.freeze({
  // --- Budget & Light Classic Designs ---
  ochreMagpie:Object.freeze({
    name:"Ochre Magpie",
    role:"Budget light cycle that rides past first, then fires a rear micro-missile launcher on reinforced tires.",
    design:{body:"cycleLight",chassis:"standard",suspension:"improved",plant:"cycle2",tire:"reinforced",wheels:2,driverSide:""},
    crew:1,gunners:0,passengers:0,
    armor:armorMap(4,9),
    items:[{preset:"microLauncher",mount:"rear"}]
  }),
  copperRivet:Object.freeze({
    name:"Copper Rivet",
    role:"Entry-level subcompact skirmisher built for tight budgets with front gun and rear spikes.",
    design:{body:"subcompact",chassis:"standard",suspension:"heavy",plant:"car1",tire:"reinforced",wheels:4},
    crew:1,gunners:0,passengers:0,
    armor:armorMap(14,10,8,8,1,1),
    items:[{preset:"gun",mount:"front"},{preset:"spikes",mount:"rear"}]
  }),
  shingleRunner:Object.freeze({
    name:"Shingle Runner",
    role:"Affordable light trike pairing a front micro-missile launcher with rear spikes.",
    design:{body:"trikeLight",chassis:"standard",suspension:"heavy",plant:"cycle2",tire:"resistant",wheels:3},
    crew:1,gunners:0,passengers:0,
    armor:armorMap(24,18,16,16,6,4),
    items:[{preset:"microLauncher",mount:"front"},{preset:"spikes",mount:"rear"},{preset:"extinguisher"}]
  }),
  gravelSkiff:Object.freeze({
    name:"Gravel Skiff",
    role:"Budget compact dueler balancing puncture-resistant tires, a front rocket launcher and rear smoke.",
    design:{body:"compact",chassis:"standard",suspension:"heavy",plant:"car2",tire:"resistant",wheels:4},
    crew:1,gunners:0,passengers:0,
    armor:armorMap(28,22,18,18,6,6),
    items:[{preset:"launcher",mount:"front"},{preset:"smoke",mount:"rear"},{preset:"extinguisher"}]
  }),
  flintStrider:Object.freeze({
    name:"Flint Strider",
    role:"Fast medium cycle carrying a forward recoilless rifle and front wheel guard.",
    design:{body:"cycleMedium",chassis:"standard",suspension:"heavy",plant:"cycle2",tire:"resistant",wheels:2,driverSide:""},
    crew:1,gunners:0,passengers:0,
    armor:armorMap(10,6),
    items:[{preset:"recoilless",mount:"front"},guard("front",8)]
  }),

  // --- Mid-Tier Classic Designs ---
  trestleThree:Object.freeze({
    name:"Trestle Three",
    role:"Turreted medium trike with a roof machine gun, rear oil jet and roll cage.",
    design:{body:"trikeMedium",chassis:"heavy",suspension:"heavy",plant:"cycle3",tire:"resistant",wheels:3,steelbelt:true},
    crew:1,gunners:0,passengers:0,
    armor:armorMap(30,24,20,20,8,6),
    items:[{preset:"turret1"},{preset:"gun",mount:"turret"},{preset:"oil",mount:"rear"},{preset:"rollCage"}]
  }),
  cinderWedge:Object.freeze({
    name:"Cinder Wedge",
    role:"High-speed subcompact rammer fitted with a front ram plate, spoiler and forward machine gun.",
    design:{body:"subcompact",chassis:"extraHeavy",suspension:"heavy",plant:"car2",tire:"resistant",wheels:4},
    crew:1,gunners:0,passengers:0,
    armor:armorMap(20,12,10,10,2,2),
    items:[{preset:"ramplate",mount:"front"},aero("spoiler"),{preset:"gun",mount:"front"}]
  }),
  tarmacPacer:Object.freeze({
    name:"Tarmac Pacer",
    role:"Balanced midsize arena dueler with front machine gun, rear smokescreen and full-perimeter plastic armor.",
    design:{body:"midsize",chassis:"standard",suspension:"heavy",plant:"car3",tire:"resistant",wheels:4},
    crew:1,gunners:0,passengers:0,
    armor:armorMap(32,24,22,22,8,6),
    items:[{preset:"gun",mount:"front"},{preset:"smoke",mount:"rear"},{preset:"extinguisher"}]
  }),
  anvilRig:Object.freeze({
    name:"Anvil Rig",
    role:"Heavy cycle with an armored heavy sidecar, jettison joining, cycle blades and sidecar micro-missiles.",
    design:{body:"cycleHeavy",chassis:"standard",suspension:"heavy",plant:"cycle4",tire:"resistant",wheels:2,armorType:"fireproof",driverSide:"",
      sidecar:"heavySidecar",sidecarSide:"right",sidecarSuspension:"heavy",sidecarArmorType:"fireproof"},
    crew:1,gunners:0,passengers:0,sidecarPassenger:false,
    armor:armorMap(26,20),
    sidecarArmor:armorMap(10,6,2,7,2,2),
    items:[
      {preset:"gun",mount:"front"},{preset:"cycleBlades"},{preset:"jettisonJoining"},
      {preset:"microLauncher",mount:"front",onSidecar:true},{preset:"spikes",mount:"rear",onSidecar:true}
    ]
  }),
  ironSpindle:Object.freeze({
    name:"Iron Spindle",
    role:"Compact arena fighter pairing a roof turret machine gun with twin front micro-missiles and rear wheel guards.",
    design:{body:"compact",chassis:"heavy",suspension:"heavy",plant:"car3",tire:"resistant",wheels:4,radial:true},
    crew:1,gunners:0,passengers:0,
    armor:armorMap(36,28,24,24,10,8),
    items:[
      {preset:"turret1"},{preset:"gun",mount:"turret"},{preset:"microLauncher",mount:"front"},
      {preset:"paint",mount:"rear"},{preset:"aimComputer"},
      guard("rear-left",8),guard("rear-right",8)
    ]
  }),
  shalePlow:Object.freeze({
    name:"Shale Plow",
    role:"Reversed heavy trike built for frontal clashes with a ram plate, air dam, front rotary gun and rear mine dropper.",
    design:{body:"trikeHeavy",chassis:"heavy",suspension:"heavy",plant:"cycle5",tire:"resistant",wheels:3,reversed:true,steelbelt:true},
    crew:1,gunners:0,passengers:0,
    armor:armorMap(34,24,22,22,8,6),
    items:[
      {preset:"ramplate",mount:"front"},aero("airdam"),{preset:"rotary",mount:"front"},
      {preset:"mine",mount:"rear"},{preset:"extinguisher"}
    ]
  }),
  hearthSaloon:Object.freeze({
    name:"Hearth Saloon",
    role:"Mid-tier four-door sedan sporting a two-space turret recoilless rifle, front bumper spikes and rear flaming oil.",
    design:{body:"sedan",chassis:"heavy",suspension:"heavy",plant:"car4",tire:"resistant",wheels:4,steelbelt:true,armorType:"fireproof"},
    crew:1,gunners:0,passengers:0,
    armor:armorMap(34,26,22,22,8,6),
    items:[
      {preset:"turret2"},{preset:"recoilless",mount:"turret"},{preset:"bumperSpikesFront",mount:"front"},
      {preset:"burningOil",mount:"rear"},{preset:"safetySeat"},{preset:"improvedExtinguisher"}
    ]
  }),
  turnpikeCarryall:Object.freeze({
    name:"Turnpike Carryall",
    role:"Utility station wagon with open cargo room, a turret rocket launcher, rear mine dropper and off-road suspension.",
    design:{body:"wagon",chassis:"heavy",suspension:"offroad",plant:"car4",tire:"resistant",wheels:4,offroad:true,steelbelt:true},
    crew:1,gunners:0,passengers:0,
    armor:armorMap(36,30,24,24,10,8),
    items:[
      {preset:"turret2"},{preset:"launcher",mount:"turret"},{preset:"gun",mount:"front"},
      {preset:"mine",mount:"rear"},{preset:"brushcutter",mount:"front"},{preset:"extinguisher"}
    ]
  }),
  redrockFlatbed:Object.freeze({
    name:"Redrock Flatbed",
    role:"Six-wheeled extra-heavy pickup hauling a front recoilless rifle, roof turret gun and rear smokescreen with open bed space.",
    design:{body:"pickup",chassis:"extraHeavy",suspension:"heavy",plant:"car4",tire:"solid",wheels:6},
    crew:1,gunners:0,passengers:0,
    armor:armorMap(42,30,26,26,10,10),
    items:[
      {preset:"recoilless",mount:"front"},{preset:"turret1"},{preset:"gun",mount:"turret"},
      {preset:"smoke",mount:"rear"},{preset:"extinguisher"}
    ]
  }),

  // --- Upper-Mid & Heavy Classic Designs ---
  basaltSled:Object.freeze({
    name:"Basalt Sled",
    role:"Heavy-hitting midsize dueler combining a front autocannon, rear spikes, braking control and reflective armor.",
    design:{body:"midsize",chassis:"extraHeavy",suspension:"heavy",plant:"car4",tire:"solid",wheels:4,armorType:"reflective"},
    crew:1,gunners:0,passengers:0,
    armor:armorMap(40,30,26,26,10,8),
    items:[
      {preset:"cannon",mount:"front"},{preset:"spikes",mount:"rear"},
      {preset:"brakeControl"},{preset:"aimComputer"},{preset:"improvedExtinguisher"}
    ]
  }),
  kilnRedoubt:Object.freeze({
    name:"Kiln Redoubt",
    role:"Reversed extra-heavy trike mounting a turret medium laser, front machine gun and solid tires.",
    design:{body:"trikeXL",chassis:"extraHeavy",suspension:"heavy",plant:"cycle5",tire:"solid",wheels:3,reversed:true},
    crew:1,gunners:0,passengers:0,
    armor:armorMap(36,26,24,24,10,6),
    items:[
      {preset:"turret2"},{preset:"mediumLaser",mount:"turret"},{preset:"gun",mount:"front"},
      {preset:"smoke",mount:"rear"},{preset:"aimComputer"},{preset:"extinguisher"}
    ]
  }),
  quarryEscort:Object.freeze({
    name:"Quarry Escort",
    role:"Beam-armed sedan pairing a turret laser with a high-resolution targeting computer, active suspension and rear wheel guards.",
    design:{body:"sedan",chassis:"extraHeavy",suspension:"heavy",plant:"car5",tire:"solid",wheels:4,armorType:"reflective"},
    crew:1,gunners:0,passengers:0,
    armor:armorMap(44,34,30,30,12,10),
    items:[
      {preset:"turret2"},{preset:"laser",mount:"turret"},{preset:"improvedMine",mount:"rear"},
      {preset:"precisionAimComputer"},{preset:"activeSuspension"},
      guard("rear-left",9,{armorType:"reflective"}),guard("rear-right",9,{armorType:"reflective"})
    ]
  }),
  mesaWayfarer:Object.freeze({
    name:"Mesa Wayfarer",
    role:"Two-crew armored camper with a turret rotary machine gun, forward rocket launcher, rear flaming oil and fireproof armor.",
    design:{body:"camper",chassis:"extraHeavy",suspension:"heavy",plant:"car5",tire:"solid",wheels:6,armorType:"fireproof"},
    crew:2,gunners:1,passengers:0,
    armor:armorMap(40,34,28,28,12,10),
    items:[
      {preset:"turret2"},{preset:"rotary",mount:"turret"},{preset:"launcher",mount:"front"},
      {preset:"burningOil",mount:"rear"},{preset:"aimComputer"},{preset:"improvedExtinguisher"}
    ]
  }),
  velvetTouring:Object.freeze({
    name:"Velvet Touring",
    role:"Executive two-crew luxury cruiser with a turret laser, front heavy rockets, metal front plate and full safety suite.",
    design:{body:"luxury",chassis:"extraHeavy",suspension:"heavy",plant:"car5",tire:"solid",wheels:4,armorType:"reflective",metalFinish:"reflective"},
    crew:2,gunners:1,passengers:0,
    armor:armorMap(36,34,30,30,12,10),
    metal:armorMap(6,0,0,0,0,0),
    items:[
      {preset:"turret2"},{preset:"laser",mount:"turret"},
      {preset:"rocket",mount:"front"},{preset:"rocket",mount:"front"},
      {preset:"smoke",mount:"rear"},{preset:"aimComputer"},{preset:"brakeControl"},
      {preset:"safetySeat"},{preset:"improvedExtinguisher"}
    ]
  }),
  gantryVault:Object.freeze({
    name:"Gantry Vault",
    role:"Six-wheeled armored security van with a three-space turret autocannon, front twin machine guns, rear improved mines and spare cargo space.",
    design:{body:"van",chassis:"extraHeavy",suspension:"heavy",plant:"car5",tire:"resistant",wheels:6,armorType:"fireproof"},
    crew:2,gunners:1,passengers:0,
    armor:armorMap(30,24,20,20,8,8),
    items:[
      {preset:"turret3"},{preset:"cannon",mount:"turret"},
      {preset:"gun",mount:"front"},{preset:"gun",mount:"front"},
      {preset:"improvedMine",mount:"rear"},{preset:"paint",mount:"rear"},
      {preset:"aimComputer"},{preset:"improvedExtinguisher"}
    ]
  }),

  // --- Compendium (1990) Racing Body Designs ---
  brickyardDash:Object.freeze({
    name:"Brickyard Dash",
    role:"Short-track sprint racer equipped with racing suspension, rear spoiler, front rotary machine gun and steelbelted tires.",
    design:{body:"sprint",chassis:"standard",suspension:"heavy",plant:"car3",tire:"resistant",wheels:4,steelbelt:true},
    crew:1,gunners:0,passengers:0,
    armor:armorMap(26,20,18,18,6,4),
    items:[{preset:"rotary",mount:"front"},aero("spoiler"),{preset:"extinguisher"}]
  }),
  meridianFormula:Object.freeze({
    name:"Meridian Formula",
    role:"Open-wheel racer built for blistering speed with racing slicks, a nose light laser, spoiler and targeting computer.",
    design:{body:"formulaOne",chassis:"heavy",suspension:"heavy",plant:"car5",tire:"resistant",wheels:4,slick:true,armorType:"reflective"},
    crew:1,gunners:0,passengers:0,
    armor:armorMap(30,22,20,20,8,6),
    items:[{preset:"lightLaser",mount:"front"},aero("spoiler","reflective"),{preset:"aimComputer"},{preset:"brakeControl"},{preset:"extinguisher"}]
  }),
  solsticeTrack:Object.freeze({
    name:"Solstice Track",
    role:"Two-seat sports racer pairing a driver and gunner with a turret medium laser, front machine gun, rear wheel guards and racing slicks.",
    design:{body:"canAm",chassis:"heavy",suspension:"heavy",plant:"car5",tire:"resistant",wheels:4,slick:true,armorType:"reflective"},
    crew:2,gunners:1,passengers:0,
    armor:armorMap(30,24,22,22,10,8),
    items:[
      {preset:"turret2"},{preset:"mediumLaser",mount:"turret"},{preset:"gun",mount:"front"},
      {preset:"smoke",mount:"rear"},{preset:"aimComputer"},{preset:"brakeControl"},
      guard("rear-left",9,{armorType:"reflective"}),guard("rear-right",9,{armorType:"reflective"})
    ]
  }),

  // --- Compendium (1990) Bus Designs ---
  depotShuttle:Object.freeze({
    name:"Depot Shuttle",
    role:"Armored minibus with a roof turret machine gun, rear smokescreen and ten reinforced truck tires.",
    design:{body:"minibus",chassis:"standard",suspension:"heavy",plant:"truckSmall",tire:"reinforced",wheels:10},
    crew:2,gunners:1,passengers:0,
    armor:armorMap(36,30,28,28,12,10),
    items:[
      {preset:"turret2"},{preset:"gun",mount:"turret"},
      {preset:"smoke",mount:"rear"},{preset:"extinguisher"}
    ]
  }),
  causewayCoach:Object.freeze({
    name:"Causeway Coach",
    role:"Thirty-foot highway coach carrying a turret autocannon, forward machine gun and ten-facing plastic armor.",
    design:{body:"bus30",chassis:"heavy",suspension:"heavy",plant:"truckRegular",tire:"resistant",wheels:10},
    crew:2,gunners:1,passengers:0,
    armor:longArmorMap(40,32,26,26,12,10,24,24,10,8),
    items:[
      {preset:"turret3"},{preset:"cannon",mount:"turret"},
      {preset:"gun",mount:"front"},{preset:"spikes",mount:"rear"},
      {preset:"extinguisher"}
    ]
  }),
  viaductLiner:Object.freeze({
    name:"Viaduct Liner",
    role:"Forty-foot armored liner pairing a raised front laser turret with a rear machine-gun turret and reflective plating.",
    design:{body:"bus40",chassis:"heavy",suspension:"heavy",plant:"truckLarge",tire:"resistant",wheels:10,steelbelt:true,armorType:"reflective",higherTurret:"turret"},
    crew:2,gunners:1,passengers:0,
    armor:longArmorMap(45,35,30,30,14,10,28,28,12,10),
    items:[
      {preset:"turret3"},{preset:"lightLaser",mount:"turret"},
      {preset:"turret2",mount:"turretBack"},{preset:"gun",mount:"turretBack"},
      {preset:"oil",mount:"rear"},{preset:"improvedExtinguisher"}
    ]
  }),
  overlandTourer:Object.freeze({
    name:"Overland Tourer",
    role:"Thirty-foot recreational vehicle built on the long bus hull with a scrambling communications center, roof turret and passenger quarters.",
    design:{body:"bus30",chassis:"heavy",suspension:"heavy",plant:"truckRegular",tire:"resistant",wheels:10},
    crew:2,gunners:1,passengers:4,
    armor:longArmorMap(32,26,20,20,10,8,20,20,8,6),
    items:[
      {preset:"turret2"},{preset:"gun",mount:"turret"},
      {preset:"communicationsCenter"},{preset:"smoke",mount:"rear"},
      {preset:"extinguisher"}
    ]
  })
});

// Build fresh embedded Item payloads from a stock design's item entries.
export function stockDesignItems(entry) {
  return (entry.items??[]).map(spec=>{
    const base=INSTALLABLE_PRESETS[spec.preset];
    if(!base)throw new Error(`Unknown equipment preset "${spec.preset}" in ready-made design "${entry.name}".`);
    const item=clone(base);
    if(spec.mount!==undefined)item.system.mount=spec.mount;
    if(spec.location!==undefined)item.system.location=spec.location;
    if(spec.onSidecar!==undefined)item.system.onSidecar=spec.onSidecar;
    if(spec.quantity!==undefined)item.system.quantity=spec.quantity;
    if(spec.armorType!==undefined)item.system.armorType=spec.armorType;
    if(spec.guardCorner!==undefined)item.system.guardCorner=spec.guardCorner;
    if(spec.guardArmor!==undefined)item.system.guardArmor=clone(spec.guardArmor);
    if(spec.guardMetal!==undefined)item.system.guardMetal=clone(spec.guardMetal);
    if(spec.guardConfigured!==undefined)item.system.guardConfigured=spec.guardConfigured;
    if(spec.guardRaised!==undefined)item.system.guardRaised=spec.guardRaised;
    return item;
  });
}

// Compute full construction totals for a stock design without mutating it.
export function evaluateStockDesign(entry,{ruleset=CLASSIC_RULESET}={}) {
  const design={...DEFAULT_DESIGN_FIELDS,...entry.design};
  return construction({
    ...design,
    ruleset,
    crew:entry.crew??1,
    gunners:entry.gunners??0,
    passengers:entry.passengers??0,
    sidecarPassenger:Boolean(entry.sidecarPassenger),
    armor:entry.armor??{},
    metal:entry.metal??{},
    sidecarArmor:entry.sidecarArmor??{},
    sidecarMetal:entry.sidecarMetal??{},
    sidecarAttached:Boolean(design.sidecar),
    items:stockDesignItems(entry)
  });
}

// Every optional-publication source required by this stock design.
export function stockDesignSources(entry) {
  const design=entry.design??{},sources=[];
  if(isRacingBody(design.body))sources.push({name:bodyDisplayName(design.body),source:RACING_SOURCE});
  if(isBusBody(design.body))sources.push({name:bodyDisplayName(design.body),source:OVERSIZED_SOURCE,sources:[OVERSIZED_SOURCE,{publication:DELUXE_RULESET,page:design.body==="minibus"?38:46}]});
  if(design.slick)sources.push({name:"A racing slick tire",source:SLICK_SOURCE});
  if(design.snowTire)sources.push({name:"A snow tire",source:SNOW_TIRE_SOURCE});
  if(design.tire===PLASTIC_CORE)sources.push({name:"A plastic-core tire",source:PLASTIC_CORE_SOURCE});
  if(design.streamlined)sources.push({name:"Streamlining",source:BODY_OPTIONS_SOURCE});
  if(design.sloped)sources.push({name:"Sloped armor",source:BODY_OPTIONS_SOURCE});
  if(design.lightFrame)sources.push({name:"A lightweight frame",source:LIGHT_FRAME_SOURCE});
  if(design.platinumCatalysts||design.superconductors||design.extraCells)sources.push({name:"Power plant options",source:PLANT_BOOSTER_SOURCE});
  if(design.highOutputCells)sources.push({name:"High-output cells",source:HIGH_OUTPUT_SOURCE});
  if(isGasEngine(design.plant)) {
    sources.push({name:"A combustion engine",source:GAS_SOURCE});
    for(const mod of design.engineMods??[]) {
      const source=engineModSource(mod);
      if(source)sources.push({name:mod,source});
    }
  }
  for(const spec of entry.items??[]) {
    const preset=INSTALLABLE_PRESETS[spec.preset],all=allSourcesOf(preset),source=sourceOf(preset);
    if(source)sources.push({name:preset.name,source,...(all.length>1?{sources:all}:{})});
  }
  return sources;
}

export function stockDesignAllowed(entry,allowed,{ruleset=CLASSIC_RULESET}={}) {
  const pubs=allowed??allowedPublications({},{ruleset});
  for(const spec of entry.items??[]) {
    const preset=INSTALLABLE_PRESETS[spec.preset];
    if(!preset||!presetAllowed(preset,pubs))return false;
  }
  const pubOk=stockDesignSources(entry).every(({source,sources})=>
    sources
      ? sources.some(s=>presetAllowed({flags:{"ballistic-asphalt":{source:s}}},pubs))
      : presetAllowed({flags:{"ballistic-asphalt":{source}}},pubs)
  );
  if(!pubOk)return false;
  if(isDeluxeRuleset(ruleset))return cachedStockDesignStats(entry,DELUXE_RULESET).valid;
  return true;
}

export function requireAllowedStockDesign(entry,allowed,{ruleset=CLASSIC_RULESET}={}) {
  const pubs=allowed??allowedPublications({},{ruleset});
  for(const {name,source,sources} of stockDesignSources(entry)) {
    if(sources&&sources.length>1)requireAnySource(name,sources,source,pubs);
    else requireAllowedSource(name,source,pubs);
  }
  if(isDeluxeRuleset(ruleset)) {
    const stats=cachedStockDesignStats(entry,DELUXE_RULESET);
    if(!stats.valid)throw new Error(`${entry.name} is not valid under Original (Deluxe 1985): ${stats.errors.join(" ")}`);
  }
  return entry;
}

const statsCache=new WeakMap();
const cachedStockDesignStats=(entry,ruleset=CLASSIC_RULESET)=>{
  const key=resolveRuleset(ruleset);
  let byRuleset=statsCache.get(entry);
  if(!byRuleset){byRuleset=new Map();statsCache.set(entry,byRuleset);}
  let cached=byRuleset.get(key);
  if(!cached){cached=Object.freeze(evaluateStockDesign(entry,{ruleset:key}));byRuleset.set(key,cached);}
  return cached;
};

export function stockDesignLabel(entry,stats=cachedStockDesignStats(entry)) {
  return `${entry.name} · ${bodyDisplayName(entry.design.body)} · $${stats.cost.toLocaleString("en-US")} · HC ${stats.handlingClass} · ${stats.topSpeed} mph`;
}

// List allowed stock designs sorted by price, then name.
export function stockDesignChoices({allowed,ruleset=CLASSIC_RULESET}={}) {
  const pubs=allowed??allowedPublications({},{ruleset});
  return Object.entries(STOCK_DESIGNS)
    .filter(([,entry])=>stockDesignAllowed(entry,pubs,{ruleset}))
    .map(([value,entry])=>{
      const stats=cachedStockDesignStats(entry,ruleset);
      return {value,name:entry.name,body:entry.design.body,cost:stats.cost,label:stockDesignLabel(entry,stats),role:entry.role};
    })
    .sort((a,b)=>a.cost-b.cost||a.name.localeCompare(b.name));
}

// Foundry Actor system patch for loading a stock design onto a new or unbuilt vehicle.
export function stockDesignActorData(entry) {
  const design={...DEFAULT_DESIGN_FIELDS,...clone(entry.design)};
  if(design.body.startsWith("cycle"))design.driverSide="";
  // Write every facing the target body uses (six for standard bodies, ten for long buses).
  const armor=Object.fromEntries(bodyFacings(design.body).map(face=>{
    const max=entry.armor?.[face]??0,metalMax=entry.metal?.[face]??0;
    return [face,{value:max,max,metal:metalMax,metalMax}];
  }));
  const sidecarArmor=Object.fromEntries(FACINGS.map(face=>{
    const max=entry.sidecarArmor?.[face]??0,metalMax=entry.sidecarMetal?.[face]??0;
    return [face,{value:max,max,metal:metalMax,metalMax}];
  }));
  const sidecar=design.sidecar?{attached:true,frame:design.sidecar,side:design.sidecarSide}:{attached:false};
  return {
    design,
    armor,
    sidecarArmor,
    sidecar,
    notes:`${entry.name} (${bodyDisplayName(design.body)}): ${entry.role}`
  };
}

// Every body key currently offered in BODIES.
export const COVERED_BODIES=Object.freeze(Object.keys(BODIES));
