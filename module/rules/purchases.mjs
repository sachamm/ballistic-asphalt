// SPDX-License-Identifier: GPL-3.0-only
import {retainedFittings} from "./vehicle-mounts.mjs";
import {suppressorPrice} from "./catalog-refits.mjs";
import {installedCover} from "./weapon-covers.mjs";
import {roundsPrice,ROUND_SELECTOR} from "./mixed-loads.mjs";
import {metalFactors,metalFinish,sectionMetalFinish} from "./metal-finish.mjs";
import {AERO_KINDS,CYCLE_AERO_REFUSAL,weaponType} from "./equipment.mjs";
import {HEAVY_BRAKES_KIND,heavyBrakesCost} from "./heavy-brakes.mjs";
import {HEAVY_SHOCKS_KIND,heavyShocksCost,heavyShocksWeight} from "./heavy-shocks.mjs";
import {TIRE_CHAINS_KINDS,tireChainsCost,tireChainsWeight} from "./tire-chains.mjs";
import {OVERDRIVE_KIND,overdriveCost,TRANSMISSION_KIND,transmissionCost,transmissionRefusal} from "./overdrive.mjs";
import {BODIES,designBody,FACINGS,TIRES,wheelProfile,PLASTIC_CORE,tireOptionRefusal,originalConstruction} from "./construction.mjs";
import {PLANTS} from "./power-plants.mjs";
import {ARMOR} from "./armor-types.mjs";
import {COAT_KIND,coatBuild} from "./radar-hiding.mjs";
import {FRONT_SLICK_REFUSAL,dragsterEnginePosition,isDragRacer,isDragster,isSmallWheel} from "./drag-racing.mjs";
import {FLATBED_BOX_ARMOR,isCarTrailer,isFlatbedTrailer,isMiniTrailer,trailerArmorPlaces,trailerTurretCapacity} from "./car-trailers.mjs";
import {SEMI_FLATBED_BOX_ARMOR,TRACTOR_NEEDS_BIG_PLANT,isSemiFlatbed,isSemiTrailer,isTractorBody,isTractorPlant,semiArmorPlaces,semiTurretCapacity} from "./big-rigs.mjs";
import {BUS_NEEDS_TRUCK_PLANT,TRUCK_NEEDS_TRUCK_PLANT,TRUCK_ENGINE_NEEDS_BUS,OVERSIZED_SOURCE,TRUCK_PLANTS,TRUCK_PLANT_NAMES,isBusBody,isOversizedBody,isTruckCab,isTruckPlant,truckArmorRate} from "./oversized.mjs";
import {bodyFacings} from "./armor-locations.mjs";
import {grenadeLauncherFeeds,grenadeRoundsCost,grenadeRoundsWeight,isAutoGrenadeLauncher} from "./grenade-launcher.mjs";
import {wheelguardConstruction} from "./wheelguards.mjs";
import {sidecarName,elevationCost,isLaserTurret,turretFrame,SIDECAR_PLATES} from "./sidecar-turrets.mjs";
import {SIDECAR_FRAMES,SIDECAR_SUSPENSIONS,sidecarAllowedForBody} from "./cycles-trikes.mjs";
import {maintenanceAttempt,serviceDifficulty} from "./maintenance.mjs";
import {choice,finite,nonnegative} from "./validation.mjs";
import {ejectionSeatBodyRefusal} from "./escape-gear.mjs";
import {extraMagazine} from "./ammunition.mjs";
import {bodyPlatformCapacity,laserTurretPlaceRefusal,rocketPlatform} from "./turrets.mjs";
import {SLOPE_ARMOR_COST,LIGHT_FRAME_COST} from "./body-options.mjs";
import {boostedPlantCost,cellsPlant,highOutputPlant} from "./plant-boosters.mjs";
import {fuelTank,gasEngine,gasEngineSize,gasEngineSource,isGasEngine,isTruckEngine,TRUCK_ENGINE_NAMES} from "./gasoline.mjs";
import {CLASSIC_RULESET,isDeluxeRuleset} from "./ruleset.mjs";
import {deluxeAccessoryRefusal,deluxeAeroCostWeight,deluxeAeroRefusal,deluxeArmorTypeAllowed,deluxeCarTireAllowed,deluxeLightPlantAllowed,deluxeRetractableWheelguardSpec,deluxeRocketPlatformAllowed} from "./deluxe/construction-light.mjs";
import {HELICOPTER_PLANTS,isHelicopterBody,isHelicopterPlant} from "./helicopters.mjs";
import {deluxeTruckTire,isDeluxeHelicopterPlant,isDeluxeTruckPlant,isDeluxeTruckTire} from "./deluxe/construction-heavy.mjs";

const roundCurrency=value=>Math.round(value*100)/100;
const activePlan=plan=>plan&&plan.recorded!==false?plan:null;
const LEGACY_SPIKE_KEY=JSON.stringify(["bumperSpikes",0,0,0,0]);
const ARMOR_ACCESSORY_KINDS=["wheelguard","ramplate","spoiler","airdam"];
const TRIVIAL_INSTALL_KINDS=["tire","magazine","ammunition"];
const HARD_INSTALL_KINDS=["plant","reservePlant","radio"];
// Classic p. 41 lists replacing a weapon link as an Easy job; installation uses
// the same roll. Sacha, 2026-12-23: that job covers coordinated (smart) links
// (p. 58) too, since they are allowed wherever an ordinary link is.
// Sacha, 2026-12-23 (#23): fitting or removing a sidecar frame is an Easy job,
// under the rule that an unlisted part installs at its salvage difficulty.
// Sacha, 2026-12-23 (#23, a house rule): a cycle or sidecar suspension upgrade is Easy too, under the same rule.
const EASY_INSTALL_KINDS=["weaponLink","smartLink","sidecarFrame","suspensionKit"];

// Sacha, 2026-12-23 (Classic p. 41): a component with no repair difficulty
// installs at its salvage difficulty. That is Medium for a computer (its
// "impossible" repair is read as repairing a damaged one only) and Easy for
// anything the salvage list does not name. A component with a repair
// difficulty keeps it.
export function componentInstallDifficulty(data={}) {
  const spec={type:"component",kind:data.kind??"accessory",repairClass:data.repairClass??"standard"};
  try{return serviceDifficulty({action:"repair",...spec});}
  catch{return serviceDifficulty({action:"salvage",...spec});}
}

function armorFacingPoints(armor,metal,facing,layer) {
  const entry=armor?.[facing];
  if(layer==="metal") {
    if(metal&&metal[facing]!==undefined)return finite(metal[facing],"Metal armor points",{min:0,integer:true});
    if(entry&&typeof entry==="object")return finite(entry.metalMax??entry.metal??0,"Metal armor points",{min:0,integer:true});
    return 0;
  }
  if(entry&&typeof entry==="object")return finite(entry.max??entry.plastic??entry.value??0,"Plastic armor points",{min:0,integer:true});
  return finite(entry??0,"Plastic armor points",{min:0,integer:true});
}

function vehicleMetalTotal(armor,metal,body) {
  return bodyFacings(body).reduce((sum,facing)=>sum+armorFacingPoints(armor,metal,facing,"metal"),0);
}

function bodyTurretCapacity(body,conversion="") {
  if(isCarTrailer(body))return trailerTurretCapacity(body,conversion);
  if(isSemiTrailer(body))return semiTurretCapacity(body);
  if(isOversizedBody(body))return 4;
  if(body==="van")return 3;
  if(["subcompact","trikeLight"].includes(body)||body.startsWith("cycle"))return 0;
  if(["compact","trikeMedium"].includes(body))return 1;
  return 2;
}

export function tireUnitProfile(design,spec={},{index=null,axle=null,ruleset=CLASSIC_RULESET}={}) {
  const body=choice(design?.body,Object.keys(BODIES),"body");
  const frontDragster=isDragster(body)&&(axle==="front"||(index!==null&&index<2)||(axle!=="rear"&&index===null&&spec.cycle===true));
  const isCycle=body.startsWith("cycle")||frontDragster||isMiniTrailer(body);
  if(spec.cycle!==undefined&&Boolean(spec.cycle)!==isCycle)throw new Error("The tire specification does not match the vehicle family.");
  const tire=choice(spec.tire??design.tire,Object.keys(TIRES),"tire");
  const steelbelt=Boolean(spec.steelbelt??design.steelbelt);
  const radial=Boolean(spec.radial??design.radial);
  const offroad=Boolean(spec.offroad??design.offroad);
  const tireFireproof=Boolean(spec.tireFireproof??design.tireFireproof);
  // A specification that names a tire describes that tire in full: one stored before slicks existed is not a
  // slick, whatever the vehicle now wears. Only an empty specification means the design's own tires.
  const slick=Boolean(spec.slick??(spec.tire===undefined?design.slick:false));
  // As for slicks: a named specification stored before snow tires existed is not one.
  const snowTire=Boolean(spec.snowTire??(spec.tire===undefined?design.snowTire:false));
  const refusal=tireOptionRefusal({tire,steelbelt,radial,offroad,slick,snowTire});
  if(refusal)throw new Error(refusal);
  if(isDragRacer(body)&&slick&&(frontDragster||axle==="front"||(index!==null&&index<2)))throw new Error(FRONT_SLICK_REFUSAL);
  const small=axle==="rear"&&isDragster(body)?false:frontDragster?true:isSmallWheel(body,index??(axle==="front"?0:2));
  // Buses and truck cabs use truck tires (Compendium 1990 pp. 60-61): their own prices, with steel belts and fireproofing only.
  const truck=isOversizedBody(body);
  if(isDeluxeRuleset(ruleset)) {
    if(truck) {
      if(!isDeluxeTruckTire(tire))throw new Error(`Truck tire "${tire}" is not available in Original (Deluxe 1985).`);
      const truckErrs=deluxeTruckTire(tire,{steelbelt,fireproof:tireFireproof,radial,offroad,slick,snowTire}).errors;
      if(truckErrs.length)throw new Error(truckErrs.join(" "));
    } else if(!deluxeCarTireAllowed({tire,steelbelt,radial,offroad,slick,snowTire,tireFireproof})) {
      throw new Error("Tire specification is not available in Original (Deluxe 1985).");
    }
  }
  if(truck&&(radial||offroad||slick||snowTire))throw new Error("Truck tires are not made as radial, off-road, racing or snow tires.");
  if(truck&&tire===PLASTIC_CORE&&tireFireproof)throw new Error("A plastic-core truck tire cannot be fireproofed.");
  const {cost,weight,dp}=wheelProfile({tire,steelbelt,radial,offroad,slick,snowTire,tireFireproof},small,truck,{ruleset});
  // The snow mark is recorded only when set, so specifications made before snow tires existed stay the same.
  return {cost:roundCurrency(cost),weight:roundCurrency(weight),dp,spec:{tire,steelbelt,radial,offroad,tireFireproof,slick,...(snowTire?{snowTire:true}:{}),cycle:isCycle}};
}

function weaponFeedsProfile(data) {
  let hardwareCost=finite(data.cost,"Weapon purchase price",{min:Number.EPSILON});
  // An attached suppressor goes with the gun on salvage and sale.
  // Use the bare gun's price, before magazines and other feed hardware.
  if(data.silencer&&!data.personal)hardwareCost+=suppressorPrice(data);
  let ammunitionCost=0;
  const fittings=retainedFittings(data);
  hardwareCost+=fittings.cost;
  let weight=nonnegative(data.weight??0,"Weapon weight")+fittings.weight;
  const ammo=finite(data.ammunition?.max??0,"Initial ammunition",{min:0,integer:true});
  const magazines=data.magazines??[];
  const launcher=data.kind==="grenadeLauncher",autoLauncher=isAutoGrenadeLauncher(data);
  const launcherFeeds=launcher?grenadeLauncherFeeds(data):null;
  for(const magazine of magazines) {
    const rounds=finite(magazine.ammunition?.max??0,"Extra magazine capacity",{min:0,integer:true});
    hardwareCost+=50;
    if(launcher) {
      const feedRounds=launcherFeeds.find(feed=>feed.id===magazine.id)?.rounds??[];
      ammunitionCost+=grenadeRoundsCost(feedRounds,rounds,{auto:autoLauncher});
      weight+=15+grenadeRoundsWeight(feedRounds,rounds,{auto:autoLauncher});
    } else {
      finite(data.ammoCost??0,"Ammunition price",{min:0});nonnegative(data.ammoWeight??0,"Ammunition weight");
      const load=roundsPrice(data,magazine.rounds,rounds);
      ammunitionCost+=load.cost;
      weight+=15+load.weight+(magazine.roundSelector?ROUND_SELECTOR.weight:0);
      if(magazine.roundSelector)hardwareCost+=ROUND_SELECTOR.cost;
    }
  }
  if(data.magazineSwitch)hardwareCost+=250;
  const primaryRounds=launcher?(launcherFeeds.find(feed=>feed.id==="")?.rounds??[]):null;
  finite(data.ammoCost??0,"Ammunition price",{min:0});nonnegative(data.ammoWeight??0,"Ammunition weight");
  const primaryLoad=launcher?null:roundsPrice(data,data.rounds,ammo);
  ammunitionCost+=launcher?grenadeRoundsCost(primaryRounds,ammo,{auto:autoLauncher}):primaryLoad.cost;
  weight+=(launcher?grenadeRoundsWeight(primaryRounds,ammo,{auto:autoLauncher}):primaryLoad.weight)+(data.roundSelector&&!launcher?ROUND_SELECTOR.weight:0);
  if(data.roundSelector&&!launcher)hardwareCost+=ROUND_SELECTOR.cost;
  return {hardwareCost:roundCurrency(hardwareCost),ammunitionCost:roundCurrency(ammunitionCost),weight:roundCurrency(weight)};
}

// Plans recorded with sidecarKeys tell sidecar-mounted parts (Classic p. 53) apart from the body's; plans recorded
// before that kept one key for both, which they still use, so their original slots stay shared as they were.
export const weaponDesignKey=(item,{sidecarKeys=false}={})=>JSON.stringify(sidecarKeys&&item.system.onSidecar?[item.system.mount??"front",weaponType(item.system),"sidecar"]:[item.system.mount??"front",weaponType(item.system)]);

export function weaponPlan(items,{legacy=false}={}) {
  const counts=new Map();
  for(const item of items.filter(item=>item.type==="weapon"&&item.system.location!=="cargo"&&!item.system.personal)) {
    const key=weaponDesignKey(item,{sidecarKeys:true}),quantity=finite(item.system.quantity??1,"Original weapon quantity",{min:1,integer:true});
    counts.set(key,(counts.get(key)??0)+quantity);
  }
  return {recorded:true,origin:legacy?"legacy-current":"first-build",sidecarKeys:true,slots:[...counts].map(([key,count])=>({key,count}))};
}

// Magazine hardware (Classic p. 57): an extra feed costs $50 and adds 15 lb, one interior space and one weapon DP
// (it arrives empty; its rounds are bought by reloading); a selector costs $250. Bought for one installed weapon,
// it is held as paid stock bound to that weapon. A feed installs as a Trivial job (the p. 41 salvage list names
// magazines); a selector, which no list names, at Easy (Sacha, 2026-12-23: salvage difficulty).
export const MAGAZINE_HARDWARE={
  magazine:{kind:"magazine",label:"Extra magazine",cost:50,weight:15,spaces:1},
  selector:{kind:"magazineSelector",label:"Magazine selector",cost:250,weight:0,spaces:0}
};
export const MAGAZINE_HARDWARE_KINDS=Object.values(MAGAZINE_HARDWARE).map(entry=>entry.kind);
export const hardwareOfKind=kind=>Object.keys(MAGAZINE_HARDWARE).find(key=>MAGAZINE_HARDWARE[key].kind===kind)??null;
// Original hardware is counted per weapon design slot (mount and type), like original weapons.
export const magazineHardwareKey=(weapon,hardware)=>JSON.stringify([weaponDesignKey(weapon),hardware]);
const hardwareCount=(data,hardware)=>hardware==="magazine"?(data.magazines?.length??0):(data.magazineSwitch?1:0);

export function magazinePlan(items,{legacy=false}={}) {
  const counts=new Map();
  for(const item of items.filter(item=>item.type==="weapon"&&item.system.location!=="cargo"&&!item.system.personal)) {
    for(const hardware of Object.keys(MAGAZINE_HARDWARE)) {
      const count=hardwareCount(item.system,hardware)*(item.system.quantity??1);
      if(count)counts.set(magazineHardwareKey(item,hardware),(counts.get(magazineHardwareKey(item,hardware))??0)+count);
    }
  }
  return {recorded:true,origin:legacy?"legacy-current":"first-build",slots:[...counts].map(([key,count])=>({key,count}))};
}

// Whether a weapon can take this hardware now; returns the weapon data with it fitted.
export function fitMagazineHardware(weapon,hardware,id) {
  if(weapon?.type!=="weapon"||weapon.system.location==="cargo"||weapon.system.personal)throw new Error("Choose an installed weapon.");
  const data=weapon.system;
  choice(hardware,Object.keys(MAGAZINE_HARDWARE),"magazine hardware");
  if(data.kind==="laser"||data.disposable||data.rocketMagazine)throw new Error("This weapon does not support magazine hardware.");
  if((data.durability?.value??0)<=0)throw new Error("The weapon is destroyed.");
  if(data.juryRigged)throw new Error("Replace the jury-rigged weapon before adding hardware.");
  if((data.quantity??1)!==1)throw new Error("Split grouped weapons into individual records first.");
  if(hardware==="selector") {
    if(data.magazineSwitch)throw new Error("A magazine selector is already installed.");
    return {...structuredClone(data),magazineSwitch:true};
  }
  const feed=extraMagazine(data,id);
  return {...structuredClone(data),magazines:[...structuredClone(data.magazines??[]),feed],durability:{value:data.durability.value+1,max:data.durability.max+1}};
}

// The p. 52 ten-percent charge applies unless the hardware fills a vacant original slot: the weapon slot's original
// hardware outnumbers what its weapons now carry plus hardware already bought and waiting (pending).
export function magazinePurchaseQuote(weapon,hardware,{original=null,installed=[],pending=0}={}) {
  const fittedData=fitMagazineHardware(weapon,hardware,"quote-check");
  // The paid fitting includes any extra material needed to enclose the feed.
  const before=installedCover(weapon.system),after=installedCover(fittedData);
  const spec=MAGAZINE_HARDWARE[hardware],key=magazineHardwareKey(weapon,hardware);
  const plan=activePlan(original)??{slots:[]};
  const originalCount=plan.slots.find(slot=>slot.key===key)?.count??0;
  const fitted=installed.filter(item=>item.type==="weapon"&&item.system.location!=="cargo"&&!item.system.personal&&weaponDesignKey(item)===weaponDesignKey(weapon)).reduce((sum,item)=>sum+hardwareCount(item.system,hardware)*(item.system.quantity??1),0);
  const originalMatch=fitted+finite(pending,"Pending magazine hardware",{min:0,integer:true})<originalCount;
  const base=spec.cost+after.cost-before.cost,surcharge=originalMatch?0:roundCurrency(base*0.1);
  const {difficulty,batchSize}=installationProcedure({type:"component",system:{kind:spec.kind}});
  return {category:"magazine",hardware,key,base,ammunition:0,surcharge,originalMatch,total:roundCurrency(base+surcharge),weight:spec.weight+after.weight-before.weight,installDifficulty:difficulty,batchSize,installSupported:true};
}

export function weaponPurchaseQuote(item,original,installed) {
  if(item.type!=="weapon")throw new Error("Choose a supported weapon preset for campaign installation.");
  if(item.system?.personal)throw new Error("Assign carried personal equipment to character loadouts, rather than vehicle mounts.");
  if((item.system.quantity??1)!==1)throw new Error("Buy one separately recorded weapon at a time.");
  const plan=activePlan(original);
  const keyed={sidecarKeys:Boolean(plan?.sidecarKeys)};
  const key=weaponDesignKey(item,keyed),originalCount=plan?.slots?.find(slot=>slot.key===key)?.count??0;
  const installedCount=installed.filter(other=>other.type==="weapon"&&other.system.location!=="cargo"&&!other.system.personal&&weaponDesignKey(other,keyed)===key).reduce((count,other)=>count+(other.system.quantity??1),0);
  const originalMatch=installedCount<originalCount;
  const {hardwareCost:base,ammunitionCost:ammunition}=weaponFeedsProfile(item.system);
  const surcharge=originalMatch?0:roundCurrency(base*0.1);
  return {base,ammunition,surcharge,originalMatch,total:roundCurrency(base+ammunition+surcharge)};
}

function hasDestroyedDurability(item) {
  const durability=item?.system?.durability;
  return Boolean(durability&&(durability.max??0)>0&&(durability.value??0)<=0);
}

export function accessoryDesignKey(item,design=null,{sidecarKeys=false}={}) {
  const key=baseAccessoryKey(item,design);
  return sidecarKeys&&(item.system??item).onSidecar?JSON.stringify(["sidecar",key]):key;
}

// A combustion engine part's modifications, sorted: its own record, or the design's for a part that names none.
const engineModsOf=(data,design)=>[...(Array.isArray(data.gas?.mods)?data.gas.mods:Array.isArray(design?.engineMods)?design.engineMods:[])].sort();
function baseAccessoryKey(item,design) {
  const data=item.system??item,kind=data.kind??"accessory";
  if(kind==="wheelguard") {
    const guardPlastic=data.guardArmor?.max??0,guardMetal=data.guardMetal?.max??0;
    const guardMaterial=guardPlastic===0&&guardMetal>0?"metal":(data.armorType||design?.armorType||"plastic");
    return JSON.stringify([kind,data.guardCorner??"",guardMaterial,guardPlastic,guardMetal,...(data.guardFake?["decoy"]:[])]);
  }
  if(AERO_KINDS.includes(kind))return JSON.stringify([kind,data.mount??(kind==="airdam"?"front":"rear"),data.aeroMetal?"metal":(data.armorType||"plastic")]);
  if(kind==="ramplate")return JSON.stringify([kind,data.mount??"front"]);
  if(kind==="fakeTurret")return JSON.stringify([kind,data.mount??"turret"]);
  if(kind==="fakeWeapon")return JSON.stringify([kind,data.portClass,data.mount??"front"]);
  // Match spike sets by end and cargo doors by side when checking the original fittings.
  if(kind==="bumperSpikes"||kind==="cargoDoor"||kind===COAT_KIND)return JSON.stringify([kind,data.mount??"front"]);
  // A universal marker is appended only when set, so recorded ordinary-turret keys stay stable.
  if(rocketPlatform(data))return JSON.stringify([kind,data.capacity??0,"rocketPlatform",...(data.universal?["universal"]:[])]);
  if(isLaserTurret(data))return JSON.stringify([kind,0,Boolean(data.popUp),"laserTurret",...(data.universal?["universal"]:[])]);
  if(kind==="turret")return JSON.stringify(data.universal?[kind,data.capacity??0,Boolean(data.popUp),"universal"]:[kind,data.capacity??0,Boolean(data.popUp)]);
  if(kind==="plant") {
    const plantKey=data.plant||data.gas?.engine||design?.plant||"";
    // A combustion engine is told apart by its modifications too (issue #28): another set is another engine.
    if(isGasEngine(plantKey))return JSON.stringify([kind,plantKey,...engineModsOf(data,design)]);
    return plantKey&&(PLANTS[plantKey]||isTruckPlant(plantKey))?JSON.stringify([kind,plantKey]):JSON.stringify([kind,"",data.durability?.max??0]);
  }
  // A fuel tank is told apart by its type and size (issue #28).
  if(kind==="fuelTank")return JSON.stringify([kind,data.gas?.tank??"",data.gas?.gallons??0]);
  if(kind==="extinguisher")return JSON.stringify([kind,data.capacity??0,data.cost??0,data.weight??0]);
  return JSON.stringify([kind,data.capacity??0,data.cost??0,data.weight??0,data.spaces??0]);
}

export function accessoryPlan(items,{legacy=false,design=null}={}) {
  const counts=new Map();
  for(const item of items.filter(item=>item.type==="component"&&item.system.location!=="cargo"&&!item.system.personal&&!["tire","ammunition"].includes(item.system.kind))) {
    const key=accessoryDesignKey(item,design,{sidecarKeys:true}),quantity=finite(item.system.quantity??1,"Original accessory quantity",{min:1,integer:true});
    counts.set(key,(counts.get(key)??0)+quantity);
  }
  return {recorded:true,origin:legacy?"legacy-current":"first-build",sidecarKeys:true,slots:[...counts].map(([key,count])=>({key,count}))};
}

// The original accessory plan with the original combustion engine's slot added (issue #28). A first build records
// its accessories before the engine exists, so the plan names no engine. While the design still has the engine it
// was built with, that engine and its modifications are the design's; they are written into the plan before the
// first paid engine change, which is the only thing that changes them. A plan that names a plant is left alone.
export function originalEnginePlan(plan,design,originalPlant) {
  if(!plan||!isGasEngine(design?.plant)||(originalPlant||design.plant)!==design.plant||plan.slots?.some(slot=>slot.key.startsWith('["plant"')))return plan;
  const key=accessoryDesignKey({type:"component",system:{kind:"plant",plant:design.plant,gas:{engine:design.plant,mods:[...(design.engineMods??[])]}}},design,{sidecarKeys:Boolean(plan.sidecarKeys)});
  return {...plan,slots:[...(plan.slots??[]),{key,count:1}]};
}

export function armorPlan(design,armor={},{metal=null,legacy=false}={}) {
  const body=choice(design?.body,Object.keys(BODIES),"body");
  const armorType=choice(design.armorType??"plastic",Object.keys(ARMOR),"armor type");
  const cycle=body.startsWith("cycle");
  const facings={};
  for(const facing of bodyFacings(body)) {
    const plastic=armorFacingPoints(armor,metal,facing,"plastic");
    const metalPoints=armorFacingPoints(armor,metal,facing,"metal");
    if(cycle&&!["front","rear"].includes(facing)&&(plastic>0||metalPoints>0))throw new Error("Cycles use front and rear armor facings only.");
    if(isCarTrailer(body)&&!trailerArmorPlaces(body,design?.trailerConversion).includes(facing)&&(plastic>0||metalPoints>0))throw new Error(isFlatbedTrailer(body)?"A flatbed trailer is armored underneath only.":"A dumper trailer has no top to armor.");
    if(isSemiTrailer(body)&&!semiArmorPlaces(body).includes(facing)&&(plastic>0||metalPoints>0))throw new Error(body==="semiFlatbed"?"A flatbed trailer is armored underneath only.":body==="semiDualFlatbed"?"A dual-level flatbed trailer can only armor its underbody and top decks.":"A dumper trailer has no top to armor.");
    facings[facing]={plastic,metal:metalPoints};
  }
  return {recorded:true,origin:legacy?"legacy-current":"first-build",body,armorType,metalFinish:sectionMetalFinish(design,"body"),facings};
}

// A slick marker is appended only when set, so keys recorded before slicks existed stay the same.
export const tireKey=spec=>JSON.stringify([spec.tire,spec.steelbelt,spec.radial,spec.offroad,spec.tireFireproof,spec.cycle,...(spec.slick?["slick"]:[]),...(spec.snowTire?["snowTire"]:[])]);
export function tireSpecKey(design) {
  return tireKey(tireUnitProfile(design).spec);
}

export function originalVehicleProfile({design,armor={},metal=null,items=[]},{legacy=false}={}) {
  const body=choice(design?.body,Object.keys(BODIES),"body");
  const constructionRecord={recorded:true,...originalConstruction(design,{},legacy),body};
  return {
    recorded:true,
    origin:legacy?"legacy-current":"first-build",
    construction:constructionRecord,
    armor:armorPlan(design,armor,{metal,legacy}),
    tireSpec:tireSpecKey(design),
    weapons:weaponPlan(items,{legacy}),
    accessories:accessoryPlan(items,{legacy,design})
  };
}

export function assertOriginalProfile(design,profile) {
  const record=profile?.construction??profile;
  if(!record||record.recorded===false||profile?.recorded===false)return null;
  if(record.recorded!==true&&profile?.recorded!==true&&!record.chassis&&!record.suspension)return null;
  originalConstruction(design,record,true);
  if(record.body&&design.body!==record.body)throw new Error("The original vehicle body cannot be changed on this vehicle.");
  return record;
}

function resolveInstallationProcedure(target) {
  if(!target||typeof target!=="object")throw new Error("Choose a supported modification target.");
  if(target.system?.personal)throw new Error("Assign carried personal equipment to character loadouts, rather than vehicle mounts.");
  if(target.category==="armor"||target.kind==="armor")return {difficulty:serviceDifficulty({action:"repair",kind:"armor"}),batchSize:3};
  if(target.type==="weapon") {
    return {difficulty:serviceDifficulty({action:"repair",type:"weapon",kind:target.system?.kind,repairClass:target.system?.repairClass}),batchSize:1};
  }
  if(target.type==="component") {
    const data=target.system??{},kind=data.kind??"accessory";
    if(kind==="rollCage")throw new Error("A roll cage cannot be retrofitted after initial construction.");
    // Fitting overdrive is a Hard job (Compendium 1990 p. 90).
    if(kind===OVERDRIVE_KIND)return {difficulty:"hard",batchSize:1};
    if(TRIVIAL_INSTALL_KINDS.includes(kind))return {difficulty:"trivial",batchSize:1};
    if(EASY_INSTALL_KINDS.includes(kind))return {difficulty:"easy",batchSize:1};
    if(ARMOR_ACCESSORY_KINDS.includes(kind))return {difficulty:serviceDifficulty({action:"repair",kind:"armor"}),batchSize:1};
    if(HARD_INSTALL_KINDS.includes(kind))return {difficulty:serviceDifficulty({action:"repair",type:"component",kind,repairClass:data.repairClass}),batchSize:1};
    return {difficulty:componentInstallDifficulty(data),batchSize:1};
  }
  throw new Error("Choose a supported modification target.");
}

export function installationProcedure(target) {
  const procedure=resolveInstallationProcedure(target);
  if(!procedure)throw new Error("This accessory has no verified installation difficulty; GM adjudication is required.");
  return procedure;
}

export function armorPurchaseQuote({design,facing,layer="plastic",points,currentArmor=0,originalArmor=null,originalProfile=null,armorType}) {
  const body=choice(design?.body,Object.keys(BODIES),"body");
  const profile=activePlan(originalProfile);
  if(profile)assertOriginalProfile(design,profile);
  choice(facing,bodyFacings(body),"armor facing");
  choice(layer,["plastic","metal"],"armor layer");
  const resolvedArmorType=layer==="metal"
    ?(armorType===undefined?"metal":choice(armorType,["metal"],"armor type"))
    :choice(armorType??design.armorType??"plastic",Object.keys(ARMOR),"armor type");
  if(body.startsWith("cycle")&&!["front","rear"].includes(facing))throw new Error("Cycles use front and rear armor facings only.");
  if(isCarTrailer(body)&&!trailerArmorPlaces(body,design?.trailerConversion).includes(facing))throw new Error(isFlatbedTrailer(body)?"A flatbed trailer is armored underneath only.":"A dumper trailer has no top to armor.");
  if(isSemiTrailer(body)&&!semiArmorPlaces(body).includes(facing))throw new Error(body==="semiFlatbed"?"A flatbed trailer is armored underneath only.":body==="semiDualFlatbed"?"A dual-level flatbed trailer can only armor its underbody and top decks.":"A dumper trailer has no top to armor.");
  if(layer==="plastic"&&resolvedArmorType!==(design.armorType??"plastic"))throw new Error("Plastic armor additions must match the vehicle's installed armor material.");
  finite(points,"Armor modification points",{min:1,integer:true});
  finite(currentArmor,"Current facing armor",{min:0,integer:true});
  const bedRate=truckArmorRate(body,facing);
  const [armorCost,armorWeight]=bedRate?[bedRate.cost,bedRate.weight]:designBody(design).slice(5,7);
  const [costFactor,weightFactor]=layer==="metal"?metalFactors(design.metalFinish):ARMOR[resolvedArmorType];
  // Sloped armor costs a tenth more a point (Compendium 1990 p. 51); a truck's cab sloping does not change its bed.
  const unitCost=armorCost*costFactor*(design.sloped&&!bedRate?SLOPE_ARMOR_COST:1);
  const unitWeight=armorWeight*weightFactor;
  const plan=activePlan(originalArmor)??activePlan(profile?.armor);
  if(plan?.body&&body!==plan.body)throw new Error("The original vehicle body cannot be changed on this vehicle.");
  // A metal point is original only in the original design's finish; a plan recorded before finishes existed had
  // the current one (it changes only by a paid change, which records it).
  const finish=metalFinish(design.metalFinish);
  const materialMatches=!plan||(layer==="metal"?(plan.metalFinish||finish)===finish:plan.armorType===resolvedArmorType);
  const originalPoints=plan&&materialMatches?(plan.facings?.[facing]?.[layer]??0):0;
  const originalSlotPoints=Math.min(points,Math.max(0,originalPoints-currentArmor));
  const retrofitPoints=points-originalSlotPoints;
  const originalMatch=retrofitPoints===0;
  const base=roundCurrency(points*unitCost);
  const surcharge=roundCurrency(retrofitPoints*unitCost*0.1);
  const {difficulty,batchSize}=installationProcedure({category:"armor"});
  return {
    category:"armor",
    body,
    facing,
    layer,
    armorType:resolvedArmorType,
    points,
    originalSlotPoints,
    retrofitPoints,
    originalMatch,
    unitCost:roundCurrency(unitCost),
    unitWeight:roundCurrency(unitWeight),
    weight:roundCurrency(points*unitWeight),
    base,
    surcharge,
    total:roundCurrency(base+surcharge),
    difficulty,
    batchSize,
    minimumAttempts:Math.ceil(points/batchSize),
    installDifficulty:difficulty,
    installSupported:true
  };
}

// Classic p. 52: an attached sidecar carries armor in all six locations, of one material that may differ from the
// cycle's, priced per point by its frame. Its original armor is recorded like the body's (first build, or the armor
// installed when first needed on an older vehicle).
export function sidecarArmorPlan(design,sidecarArmor={},{legacy=false}={}) {
  const frame=choice(design?.sidecar,Object.keys(SIDECAR_FRAMES),"sidecar frame");
  const armorType=choice(design.sidecarArmorType??"plastic",Object.keys(ARMOR),"sidecar armor type");
  const facings=Object.fromEntries(FACINGS.map(facing=>[facing,{plastic:armorFacingPoints(sidecarArmor,null,facing,"plastic"),metal:armorFacingPoints(sidecarArmor,null,facing,"metal")}]));
  return {recorded:true,origin:legacy?"legacy-current":"first-build",frame,armorType,metalFinish:sectionMetalFinish(design,"sidecar"),facings};
}

// Sidecar armor points (Classic pp. 41, 49 and 52): the frame's per-point cost and weight times the material factors
// (metal 2.5 and 5), ten percent more for points beyond the original sidecar facing, installed like body armor.
// A sidecar of another frame than the recorded one is not original, so all its points pay the retrofit charge.
export function sidecarArmorPurchaseQuote({design,facing,layer="plastic",points,currentArmor=0,originalSidecarArmor=null}) {
  const body=choice(design?.body,Object.keys(BODIES),"body");
  if(!body.startsWith("cycle"))throw new Error("Only a cycle can carry a sidecar.");
  const frame=choice(design.sidecar,Object.keys(SIDECAR_FRAMES),"sidecar frame");
  choice(facing,FACINGS,"armor facing");
  choice(layer,["plastic","metal"],"armor layer");
  const armorType=layer==="metal"?"metal":choice(design.sidecarArmorType??"plastic",Object.keys(ARMOR),"sidecar armor type");
  finite(points,"Armor modification points",{min:1,integer:true});
  finite(currentArmor,"Current facing armor",{min:0,integer:true});
  const {armorCost,armorWeight}=SIDECAR_FRAMES[frame];
  const [costFactor,weightFactor]=layer==="metal"?metalFactors(design.sidecarMetalFinish):ARMOR[armorType];
  const unitCost=armorCost*costFactor,unitWeight=armorWeight*weightFactor;
  const plan=activePlan(originalSidecarArmor);
  const finish=metalFinish(design.sidecarMetalFinish);
  const original=plan&&plan.frame===frame&&(layer==="metal"?(plan.metalFinish||finish)===finish:plan.armorType===armorType);
  const originalPoints=original?(plan.facings?.[facing]?.[layer]??0):0;
  const originalSlotPoints=Math.min(points,Math.max(0,originalPoints-currentArmor));
  const retrofitPoints=points-originalSlotPoints;
  const base=roundCurrency(points*unitCost);
  const surcharge=roundCurrency(retrofitPoints*unitCost*0.1);
  const {difficulty,batchSize}=installationProcedure({category:"armor"});
  return {
    category:"armor",
    section:"sidecar",
    body,
    frame,
    facing,
    layer,
    armorType,
    points,
    originalSlotPoints,
    retrofitPoints,
    originalMatch:retrofitPoints===0,
    unitCost:roundCurrency(unitCost),
    unitWeight:roundCurrency(unitWeight),
    weight:roundCurrency(points*unitWeight),
    base,
    surcharge,
    total:roundCurrency(base+surcharge),
    difficulty,
    batchSize,
    minimumAttempts:Math.ceil(points/batchSize),
    installDifficulty:difficulty,
    installSupported:true
  };
}

// Compendium 1990 pp. 58, 62-63: an open-bed truck's or 40-foot flatbed's armored weapon box ($11 and 5 lb/pt)
// or a car flatbed trailer's armored weapon box ($9 and 5 lb/pt) carries six armor facings in the vehicle's armor type and metal finish.
const hasArmoredBox=(body,design)=>Boolean(design?.bedBox)&&((isTruckCab(body)&&design?.bed==="open")||isFlatbedTrailer(body)||isSemiFlatbed(body));
export function bedBoxArmorPlan(design,bedBoxArmor={},{legacy=false}={}) {
  const body=choice(design?.body,Object.keys(BODIES),"body");
  if(!hasArmoredBox(body,design))throw new Error("An armored box requires a ten-wheel truck with an open bed or a flatbed trailer with an armored box.");
  const armorType=choice(design.armorType??"plastic",Object.keys(ARMOR),"armor type");
  const facings=Object.fromEntries(FACINGS.map(facing=>[facing,{plastic:armorFacingPoints(bedBoxArmor,null,facing,"plastic"),metal:armorFacingPoints(bedBoxArmor,null,facing,"metal")}]));
  return {recorded:true,origin:legacy?"legacy-current":"first-build",body,armorType,metalFinish:sectionMetalFinish(design,"body"),facings};
}

export function bedBoxArmorPurchaseQuote({design,facing,layer="plastic",points,currentArmor=0,originalBedBoxArmor=null}) {
  const body=choice(design?.body,Object.keys(BODIES),"body");
  if(!hasArmoredBox(body,design))throw new Error("An armored box requires a ten-wheel truck with an open bed or a flatbed trailer with an armored box.");
  choice(facing,FACINGS,"armor facing");
  choice(layer,["plastic","metal"],"armor layer");
  const armorType=layer==="metal"?"metal":choice(design.armorType??"plastic",Object.keys(ARMOR),"armor type");
  finite(points,"Armor modification points",{min:1,integer:true});
  finite(currentArmor,"Current facing armor",{min:0,integer:true});
  const {cost:armorCost,weight:armorWeight}=isSemiFlatbed(body)?SEMI_FLATBED_BOX_ARMOR:isFlatbedTrailer(body)?FLATBED_BOX_ARMOR:truckArmorRate(body,facing,"bedBox");
  const [costFactor,weightFactor]=layer==="metal"?metalFactors(design.metalFinish):ARMOR[armorType];
  const unitCost=armorCost*costFactor,unitWeight=armorWeight*weightFactor;
  const plan=activePlan(originalBedBoxArmor);
  const finish=metalFinish(design.metalFinish);
  const original=plan&&plan.body===body&&(layer==="metal"?(plan.metalFinish||finish)===finish:plan.armorType===armorType);
  const originalPoints=original?(plan.facings?.[facing]?.[layer]??0):0;
  const originalSlotPoints=Math.min(points,Math.max(0,originalPoints-currentArmor));
  const retrofitPoints=points-originalSlotPoints;
  const base=roundCurrency(points*unitCost);
  const surcharge=roundCurrency(retrofitPoints*unitCost*0.1);
  const {difficulty,batchSize}=installationProcedure({category:"armor"});
  return {
    category:"armor",
    section:"bedBox",
    body,
    facing,
    layer,
    armorType,
    points,
    originalSlotPoints,
    retrofitPoints,
    originalMatch:retrofitPoints===0,
    unitCost:roundCurrency(unitCost),
    unitWeight:roundCurrency(unitWeight),
    weight:roundCurrency(points*unitWeight),
    base,
    surcharge,
    total:roundCurrency(base+surcharge),
    difficulty,
    batchSize,
    minimumAttempts:Math.ceil(points/batchSize),
    installDifficulty:difficulty,
    installSupported:true
  };
}

// `originalPlant` is the power unit type of the original design (the design's own type when none is recorded).
export function partPurchaseQuote(item,{design,armor={},metal=null,originalProfile=null,originalWeapons=null,originalAccessories=null,installed=[],originalPlant="",ruleset=CLASSIC_RULESET}={}) {
  const deluxe=isDeluxeRuleset(ruleset);
  const profile=activePlan(originalProfile);
  if(profile&&design)assertOriginalProfile(design,profile);
  if((item.system?.quantity??1)!==1)throw new Error("Buy one separately recorded part at a time.");
  if(item.system?.personal)throw new Error("Assign carried personal equipment to character loadouts, rather than vehicle mounts.");
  if(item.type==="weapon") {
    const plan=activePlan(originalWeapons)??activePlan(profile?.weapons)??{slots:[]};
    const quote=weaponPurchaseQuote(item,plan,installed);
    const {difficulty,batchSize}=installationProcedure(item);
    return {
      category:"weapon",
      ...quote,
      weight:weaponFeedsProfile(item.system).weight,
      installDifficulty:difficulty,
      batchSize,
      installSupported:true
    };
  }
  if(item.type!=="component")throw new Error("Choose a supported weapon or component for campaign modification.");
  const data=item.system??{},kind=data.kind??"accessory";
  if(deluxe){const accRefusal=deluxeAccessoryRefusal(item);if(accRefusal)throw new Error(accRefusal);}
  if(kind==="rollCage")throw new Error("A roll cage cannot be retrofitted after initial construction.");
  // A stored sidecar frame or suspension kit lists at the base price it was bought at.
  if(kind==="sidecarFrame"||kind==="suspensionKit") {
    const base=finite(data.cost,"Stored part price",{min:0});
    return {category:kind,base,ammunition:0,surcharge:0,total:base,originalMatch:false,weight:data.weight,installDifficulty:"easy",batchSize:1,installSupported:true};
  }
  const body=choice(design?.body,Object.keys(BODIES),"body");
  const deluxePlantOk=plantName=>isHelicopterBody(body)?isDeluxeHelicopterPlant(plantName):design?.grasshopper&&isDeluxeHelicopterPlant(plantName)?true:isOversizedBody(body)?(!isGasEngine(plantName)&&isDeluxeTruckPlant(plantName)):(!isGasEngine(plantName)&&deluxeLightPlantAllowed(plantName,body));
  const armorType=choice(design.armorType??"plastic",Object.keys(ARMOR),"armor type");
  const cycle=body.startsWith("cycle"),trike=body.startsWith("trike"),small=cycle||trike;
  const [,,,,,armorCost,armorWeight]=designBody(design);
  const [costFactor,weightFactor]=ARMOR[armorType];
  let base=0,weight=nonnegative(data.weight??0,"Accessory weight"),originalMatch=false;
  if(kind==="ramplate") {
    if(cycle)throw new Error("Cycles cannot carry a ram plate.");
    if(trike&&!design.reversed)throw new Error("Only reversed trikes can carry a ram plate.");
    if((data.mount??"front")!=="front")throw new Error("A ram plate mounts only at the front.");
    const frontPlastic=armorFacingPoints(armor,metal,"front","plastic");
    const frontMetal=armorFacingPoints(armor,metal,"front","metal");
    if(frontPlastic+frontMetal<=0)throw new Error("A ram plate requires front armor on the vehicle.");
    base=roundCurrency(1.5*(frontPlastic*armorCost*costFactor+frontMetal*armorCost*metalFactors(design.metalFinish)[0])*(design.sloped?SLOPE_ARMOR_COST:1));
    weight=roundCurrency(frontPlastic*armorWeight*weightFactor/2+frontMetal*armorWeight*5/2);
  } else if(kind==="decoyRamplate"||kind==="bumperSpikes") {
    // Sacha, 2026-12-23: priced as at construction (p. 57), from the facing's installed armor when bought: five
    // points of the vehicle's material, or of metal when the facing carries only metal (a mixed facing uses the
    // material).
    if(kind==="decoyRamplate"&&(data.mount??"front")!=="front")throw new Error("A fake ram plate mounts only at the front.");
    const facing=kind==="decoyRamplate"?"front":choice(data.mount??"front",["front","rear"],"bumper spike end");
    const metalOnly=armorFacingPoints(armor,metal,facing,"plastic")===0&&armorFacingPoints(armor,metal,facing,"metal")>0;
    const [unitCost,unitWeight]=metalOnly?metalFactors(design.metalFinish):[costFactor,weightFactor];
    base=roundCurrency(5*armorCost*unitCost);
    weight=roundCurrency(5*armorWeight*unitWeight);
  } else if(kind===HEAVY_BRAKES_KIND||kind===OVERDRIVE_KIND) {
    // $100 for each wheel the vehicle was built with (Compendium 1990 pp. 89-90).
    base=(kind===OVERDRIVE_KIND?overdriveCost:heavyBrakesCost)(Number(design.wheels)||(cycle?2:trike?3:4));
  } else if(kind===HEAVY_SHOCKS_KIND) {
    // $400 and 5 lb for each tire the vehicle was built with (Compendium 1990 p. 86).
    const tires=Number(design.wheels)||(cycle?2:trike?3:4);
    base=heavyShocksCost(tires);weight=heavyShocksWeight(tires);
  } else if(TIRE_CHAINS_KINDS.includes(kind)) {
    // For each tire the vehicle was built with: $25 and 5 lb (Catalog from Hell p. 89), or $20 (Deluxe 1985 p. 32).
    const tires=Number(design.wheels)||(cycle?2:trike?3:4);
    base=tireChainsCost(tires,kind);weight=tireChainsWeight(tires,kind);
  } else if(kind===TRANSMISSION_KIND) {
    // The body's price with its chassis's addition (p. 89), as the design prices it.
    const refusal=transmissionRefusal({family:small?(cycle?"cycle":"trike"):"car",chassis:design.chassis||"standard",plant:design.plant});
    if(refusal)throw new Error(refusal);
    base=roundCurrency(transmissionCost(designBody(design)[0]*(design.lightFrame?LIGHT_FRAME_COST:1),{light:-0.2,standard:0,heavy:0.5,extraHeavy:1}[design.chassis||"standard"]));
  } else if(kind===COAT_KIND) {
    const coat=coatBuild(body,data.mount??"front",{cost:armorCost,weight:armorWeight});
    base=roundCurrency(coat.cost);
    weight=roundCurrency(coat.weight);
  } else if(kind==="bodyBlades") {
    if(cycle)throw new Error("Cycles use cycle blades rather than body blades.");
    base=roundCurrency(3*armorCost*ARMOR.plastic[0]);
    weight=roundCurrency(3*armorWeight*ARMOR.plastic[1]);
  } else if(AERO_KINDS.includes(kind)) {
    if(deluxe) {
      const aeroRefusal=deluxeAeroRefusal({kind,body,suspension:design.suspension??"heavy",oversized:isOversizedBody(body)});
      if(aeroRefusal)throw new Error(aeroRefusal);
      if(data.aeroMetal)throw new Error("Metal armor is not available in Original (Deluxe 1985).");
      const aeroMat=data.armorType||"plastic";
      if(!deluxeArmorTypeAllowed(aeroMat))throw new Error(`Armor type "${aeroMat}" is not available in Original (Deluxe 1985).`);
      const aeroBuilt=deluxeAeroCostWeight(aeroMat);
      base=roundCurrency(aeroBuilt.cost);
      weight=roundCurrency(aeroBuilt.weight);
    } else {
      if(cycle)throw new Error(CYCLE_AERO_REFUSAL);
      if(kind==="airdam"&&trike&&!design.reversed)throw new Error("Only reversed trikes can carry an air dam.");
      const aeroFactors=data.aeroMetal?metalFactors(design.metalFinish):ARMOR[choice(data.armorType||"plastic",Object.keys(ARMOR),"Spoiler or air dam material")];
      base=roundCurrency(25*armorCost*aeroFactors[0]);
      weight=roundCurrency(10*armorWeight*aeroFactors[1]);
    }
  } else if(deluxe&&kind==="guardActuator") {
    const guardCount=Array.isArray(data.guardMembers)&&data.guardMembers.length?data.guardMembers.length:2;
    const spec=deluxeRetractableWheelguardSpec(body,guardCount);
    if(!spec.allowed)throw new Error(spec.error);
    base=roundCurrency(spec.cost);
    weight=roundCurrency(spec.weight);
  } else if(kind==="wheelguard") {
    const metalOnly=(data.guardArmor?.max??0)===0&&(data.guardMetal?.max??0)>0;
    const rawGuardType=metalOnly&&data.armorType==="metal"?(design.armorType||"plastic"):(data.armorType||design.armorType||"plastic");
    const guardArmorType=choice(rawGuardType,Object.keys(ARMOR),"armor type");
    const guard=wheelguardConstruction(design,{...data,armorType:guardArmorType},ARMOR[guardArmorType],{ruleset});
    if(!deluxe&&(data.guardMetal?.max??0)>0&&vehicleMetalTotal(armor,metal,design.body)===0)throw new Error("Metal wheel guards require metal armor on the vehicle.");
    base=roundCurrency(guard.cost);
    weight=roundCurrency(guard.weight);
  } else if(kind==="plant") {
    if(isCarTrailer(body)||isSemiTrailer(body))throw new Error("A trailer has no power plant.");
    const named=data.plant||data.gas?.engine||design.plant;
    const oversized=isOversizedBody(body),heli=isHelicopterBody(body);
    if(deluxe&&!deluxePlantOk(named))throw new Error(`Power plant "${named}" is not available in Original (Deluxe 1985).`);
    if(isTractorBody(body)&&!isTractorPlant(named))throw new Error(TRACTOR_NEEDS_BIG_PLANT);
    if(isGasEngine(named)) {
      // A combustion engine fits any vehicle whose design passes with it (Compendium 1990 p. 52; issue #28): a
      // truck engine in a bus or ten-wheel truck, a car engine in anything else (p. 61).
      if(oversized!==isTruckEngine(named))throw new Error(oversized?(isBusBody(body)?BUS_NEEDS_TRUCK_PLANT:TRUCK_NEEDS_TRUCK_PLANT):TRUCK_ENGINE_NEEDS_BUS);
      const engine=gasEngine(named,engineModsOf(data,design));
      if(engine.errors.length)throw new Error(engine.errors.join(" "));
      base=roundCurrency(engine.cost);
      weight=roundCurrency(engine.weight);
    } else if(heli||(design?.grasshopper&&isHelicopterPlant(named))) {
      const plantKey=choice(named,Object.keys(HELICOPTER_PLANTS),"helicopter power plant");
      const [plantCost,plantWeight]=HELICOPTER_PLANTS[plantKey];
      base=roundCurrency(plantCost);
      weight=roundCurrency(plantWeight);
    } else {
      // A bus or ten-wheel truck takes a truck plant, which has no plant options (Compendium 1990 p. 61).
      const plantKey=choice(named,Object.keys(oversized?TRUCK_PLANTS:PLANTS),oversized?"truck plant":"power plant");
      if(!oversized&&small!==plantKey.startsWith("cycle"))throw new Error("The power plant does not match the vehicle family.");
      const [plantCost,plantWeight]=(oversized?TRUCK_PLANTS:PLANTS)[plantKey];
      const boosters=oversized?{}:design;
      // A vehicle built with platinum catalysts, superconductors or extra power cells has them on its replacement plant too (Compendium 1990 p. 51).
      // High-output cells (2036 Catalog p. 22) come with the replacement plant of a cycle or trike built with them.
      const highOutput=highOutputPlant(plantCost,{highOutputCells:small&&design?.highOutputCells});
      base=roundCurrency(boostedPlantCost(plantCost,boosters)+highOutput.cost);
      weight=roundCurrency(cellsPlant({weight:plantWeight,spaces:0,dp:0},boosters).weight+highOutput.weight);
    }
  } else if(kind==="fuelTank") {
    // Priced empty from its type and size; its item carries no price of its own (Compendium 1990 p. 52).
    const tank=fuelTank(data.gas?.tank,data.gas?.gallons);
    base=roundCurrency(tank.cost);
    weight=roundCurrency(tank.weight);
  } else if(kind==="tire") {
    const tireProfile=tireUnitProfile(design,item.tireSpec??data.tireSpec??{},{ruleset});
    base=tireProfile.cost;
    weight=tireProfile.weight;
    const key=tireKey(tireProfile.spec);
    originalMatch=Boolean(profile?.tireSpec&&profile.tireSpec===key);
  } else if(kind==="ammunition") {
    const ammoTotal=roundCurrency(finite(data.cost,"Ammunition purchase price",{min:Number.EPSILON}));
    const {difficulty,batchSize}=installationProcedure(item);
    return {
      category:"accessory",
      kind,
      base:0,
      ammunition:ammoTotal,
      surcharge:0,
      originalMatch:true,
      total:ammoTotal,
      weight:roundCurrency(weight),
      installDifficulty:difficulty,
      batchSize,
      installSupported:true
    };
  } else {
    if(deluxe&&kind==="reservePlant"&&data.plantType&&!deluxePlantOk(data.plantType))throw new Error(`Power plant "${data.plantType}" is not available in Original (Deluxe 1985).`);
    if(kind==="safetySeat"&&cycle)throw new Error("Cycles cannot carry safety seats.");
    if(kind==="ejectionSeat"){const refusal=ejectionSeatBodyRefusal(body,Boolean(data.onSidecar));if(refusal)throw new Error(refusal);}
    if(kind==="cycleBlades"&&!cycle)throw new Error("Cycle blades can only be installed on cycles.");
    if(kind==="jettisonJoining"&&(!cycle||!design.sidecar))throw new Error("A sidecar jettison joining requires a cycle with an attached sidecar.");
    if(rocketPlatform(data)){
      if(data.popUp)throw new Error("A rocket platform cannot be a pop-up turret.");
      const capacity=finite(data.capacity,"Rocket platform capacity",{min:1,integer:true});
      if(capacity>bodyPlatformCapacity(body,{ruleset}))throw new Error("Rocket platform capacity exceeds this body profile.");
      if(isDeluxeRuleset(ruleset)){
        const check=deluxeRocketPlatformAllowed(body,{capacity,oversized:isOversizedBody(body)});
        if(!check.allowed)throw new Error(check.error);
      }
    }else if(isLaserTurret(data)) {
      const sidecar=Boolean(data.onSidecar),refusal=sidecar&&!design?.sidecar?"Attach a sidecar before buying a turret for it.":laserTurretPlaceRefusal(body,{sidecar,turretSidecar:Boolean(turretFrame(design?.sidecar))});
      if(refusal)throw new Error(refusal);
    }
    else if(kind==="turret"&&finite(data.capacity,"Turret capacity",{min:1,integer:true})>bodyTurretCapacity(body,design?.trailerConversion))throw new Error("Turret capacity exceeds this body profile.");
    base=roundCurrency(finite(data.cost,"Accessory purchase price",{min:Number.EPSILON}));
  }
  if(kind!=="tire") {
    const plan=activePlan(originalAccessories)??activePlan(profile?.accessories)??{slots:[]};
    const keyed={sidecarKeys:Boolean(plan.sidecarKeys)},key=accessoryDesignKey(item,design,keyed);
    const slotCount=slotKey=>plan.slots.find(slot=>slot.key===slotKey)?.count??0;
    const installedOf=slotKey=>installed.filter(other=>other.type==="component"&&other.system.location!=="cargo"&&!other.system.personal&&accessoryDesignKey(other,design,keyed)===slotKey).reduce((count,other)=>count+(other.system.quantity??1),0);
    let originalCount=slotCount(key);
    if(kind==="bumperSpikes") {
      // Plans recorded before spike sets were keyed by end hold them under the general key, for either end; a set
      // already on the other end beyond that end's own slots takes one of them.
      const otherKey=JSON.stringify([kind,(data.mount??"front")==="front"?"rear":"front"]);
      originalCount+=Math.max(0,slotCount(LEGACY_SPIKE_KEY)-Math.max(0,installedOf(otherKey)-slotCount(otherKey)));
    }
    // A first build records its accessories before it creates the power unit, so a plan with no plant slot names
    // none: the original design's plant is then the original one (p. 52 charges only parts that vary from the original
    // design). After a type change that is the recorded original type, not the design's current one.
    // An original combustion engine is never guessed here: its modifications belong to it, and the design's change
    // with a paid engine change. Its slot is recorded in the plan before the first such change (originalEnginePlan).
    const firstPlant=originalPlant||design.plant;
    if(kind==="plant"&&!isGasEngine(firstPlant)&&!plan.slots.some(slot=>slot.key.startsWith('["plant"'))&&key===accessoryDesignKey({type:"component",system:{kind:"plant",plant:firstPlant}},design,keyed))originalCount=Math.max(originalCount,1);
    originalMatch=installedOf(key)<originalCount;
  }
  // Compendium p. 89 gives a specific retrofit price in place of the usual percentage.
  const surcharge=originalMatch?0:kind==="convertibleTop"?1000:roundCurrency(base*0.1);
  const procedure=resolveInstallationProcedure(item);
  const installDifficulty=procedure?.difficulty??null,batchSize=procedure?.batchSize??null,installSupported=Boolean(procedure);
  return {
    category:"accessory",
    kind,
    base,
    ammunition:0,
    surcharge,
    originalMatch,
    total:roundCurrency(base+surcharge),
    weight:roundCurrency(weight),
    installDifficulty,
    batchSize,
    installSupported
  };
}

// Sacha, 2026-12-23: a newly bought power plant arrives charged to its own full
// capacity, and the old plant's charge leaves with it. It is the design's type
// (a replacement) or another type (an upgrade or a change, also decided by Sacha
// on 2026-12-23), named in system.plant so its price, retrofit charge (it varies
// from the original design) and design check use that type; installing it sets
// the design's type. Its inventory entry carries arrivesCharged until installed.
// `typeLabel` names an electric plant of another type for the player.
export function purchasedPlantPart(design,plant=design?.plant,engineMods=[],typeLabel=plant) {
  const location=isDragster(design?.body)&&dragsterEnginePosition(design)==="rear"?"rearPlant":"frontPlant";
  // A combustion engine (Compendium 1990 pp. 52-53; issue #28) names its engine and modifications as play reads them.
  if(isGasEngine(plant)) {
    const engine=gasEngine(plant,engineMods);
    if(engine.errors.length)throw new Error(engine.errors.join(" "));
    return {name:isTruckEngine(plant)?`Engine (${TRUCK_ENGINE_NAMES[plant]})`:`Engine (${gasEngineSize(plant)} cu in)`,type:"component",arrivesCharged:true,flags:{"ballistic-asphalt":{source:{...gasEngineSource(plant)}}},system:{kind:"plant",plant,location,weight:0,cost:0,spaces:0,durability:{value:engine.dp,max:engine.dp},gas:{engine:plant,mods:[...engine.mods]}}};
  }
  if(isTruckPlant(plant)){const dp=TRUCK_PLANTS[plant][3];return {name:plant===design?.plant?"Power unit":`Power unit (${TRUCK_PLANT_NAMES[plant]})`,type:"component",arrivesCharged:true,flags:{"ballistic-asphalt":{source:{...OVERSIZED_SOURCE}}},system:{kind:"plant",plant,location:"frontPlant",weight:0,cost:0,spaces:0,durability:{value:dp,max:dp}}};}
  const plantKey=choice(plant,Object.keys(PLANTS),"power plant"),plantDP=cellsPlant({weight:0,spaces:0,dp:PLANTS[plantKey][3]},design).dp+highOutputPlant(0,{highOutputCells:plantKey.startsWith("cycle")&&design?.highOutputCells}).dp;
  return {name:plantKey===design?.plant?"Power unit":`Power unit (${typeLabel})`,type:"component",arrivesCharged:true,system:{kind:"plant",plant:plantKey,location,weight:0,cost:0,spaces:0,durability:{value:plantDP,max:plantDP}}};
}

// The charge an installed part sets on the vehicle: full capacity for a bought
// plant, none (the current charge stays) for any other part, a salvaged plant included.
export function installedPlantCharge(stock,capacity) {
  if(stock?.system?.kind!=="plant"||stock.arrivesCharged!==true)return null;
  // A combustion engine holds no charge: the vehicle's beam battery keeps its own (issue #28).
  if(isGasEngine(stock.system.plant)||isGasEngine(stock.system.gas?.engine))return null;
  return finite(capacity,"Power unit capacity",{min:0,integer:true});
}

export function createPaidModificationStock(quote,item=null) {
  if(!quote||typeof quote!=="object")throw new Error("Provide a valid modification quote.");
  if(quote.category==="armor") {
    const stockBody=quote.body===undefined?undefined:choice(quote.body,Object.keys(BODIES),"body");
    const section=choice(quote.section??"body",["body","sidecar","bedBox"],"armor section");
    const sidecar=section==="sidecar",bedBox=section==="bedBox";
    choice(quote.facing,section==="body"?bodyFacings(stockBody):FACINGS,"armor facing");
    const stockFrame=sidecar?choice(quote.frame,Object.keys(SIDECAR_FRAMES),"sidecar frame"):null;
    if(section==="body"&&stockBody?.startsWith("cycle")&&!["front","rear"].includes(quote.facing))throw new Error("Cycles use front and rear armor facings only.");
    choice(quote.layer,["plastic","metal"],"armor layer");
    const stockArmorType=quote.layer==="metal"
      ?(quote.armorType===undefined?"metal":choice(quote.armorType,["metal"],"armor type"))
      :choice(quote.armorType,Object.keys(ARMOR),"armor type");
    finite(quote.points,"Armor modification points",{min:1,integer:true});
    finite(quote.total,"Armor modification cost",{min:0});
    const {difficulty,batchSize}=installationProcedure({category:"armor"});
    return {
      category:"armor",
      paid:true,
      ...(stockBody?{body:stockBody}:{}),
      ...(sidecar?{section:"sidecar",frame:stockFrame}:bedBox?{section:"bedBox"}:{}),
      facing:quote.facing,
      layer:quote.layer,
      armorType:stockArmorType,
      totalPoints:quote.points,
      remainingPoints:quote.points,
      installedPoints:0,
      purchaseCost:quote.total,
      retrofitCost:quote.surcharge,
      originalMatch:quote.originalMatch,
      difficulty,
      batchSize
    };
  }
  if(!item)throw new Error("Provide the purchased part record.");
  if((item.system?.quantity??1)!==1)throw new Error("Buy one separately recorded part at a time.");
  finite(quote.total,"Part modification cost",{min:0});
  const {difficulty,batchSize}=installationProcedure(item);
  if(hasDestroyedDurability(item))throw new Error("A destroyed part cannot be stocked for new installation.");
  return {
    category:quote.category??(item.type==="weapon"?"weapon":"accessory"),
    paid:true,
    item:structuredClone(item),
    purchaseCost:quote.total,
    retrofitCost:quote.surcharge,
    originalMatch:quote.originalMatch,
    difficulty,
    batchSize
  };
}

export function resolvePaidModificationInstall({stock,skill=-1,tools="basic",wounded=false,dice,design=null,originalProfile=null}) {
  if(design&&originalProfile)assertOriginalProfile(design,originalProfile);
  if(!stock?.paid)throw new Error("Provide a paid modification stock entry.");
  if(stock.category==="armor") {
    if(stock.body!==undefined)choice(stock.body,Object.keys(BODIES),"body");
    const section=choice(stock.section??"body",["body","sidecar","bedBox"],"armor section");
    choice(stock.facing,section==="body"?bodyFacings(stock.body):FACINGS,"armor facing");
    choice(stock.layer,["plastic","metal"],"armor layer");
    const stockArmorType=stock.layer==="metal"
      ?(stock.armorType===undefined?"metal":choice(stock.armorType,["metal"],"armor type"))
      :choice(stock.armorType,Object.keys(ARMOR),"armor type");
    if(design) {
      const body=choice(design.body,Object.keys(BODIES),"body");
      if(stock.body&&body!==stock.body)throw new Error("Armor stock does not match the vehicle body.");
      if(section==="sidecar") {
        if(!design.sidecar||design.sidecar!==stock.frame)throw new Error("Sidecar armor stock does not match the vehicle's sidecar.");
        if(stock.layer==="plastic"&&stockArmorType!==(design.sidecarArmorType??"plastic"))throw new Error("Plastic sidecar armor additions must match the sidecar's armor material.");
      } else if(section==="bedBox") {
        if(!hasArmoredBox(body,design))throw new Error("Armored box armor stock requires a ten-wheel truck with an open bed or a flatbed trailer with an armored box.");
        if(stock.layer==="plastic"&&stockArmorType!==(design.armorType??"plastic"))throw new Error("Plastic armor additions must match the vehicle's installed armor material.");
      } else {
        if(body.startsWith("cycle")&&!["front","rear"].includes(stock.facing))throw new Error("Cycles use front and rear armor facings only.");
        if(stock.layer==="plastic"&&stockArmorType!==(design.armorType??"plastic"))throw new Error("Plastic armor additions must match the vehicle's installed armor material.");
      }
    }
    finite(stock.remainingPoints,"Remaining paid armor stock",{min:1,integer:true});
    const {difficulty,batchSize}=installationProcedure({category:"armor"});
    const attempt=maintenanceAttempt({skill,difficulty,tools,wounded,dice});
    if(!attempt.success) {
      return {...attempt,difficulty,category:"armor",appliedPoints:0,installedItem:null,stockRetained:true,remainingStock:structuredClone(stock)};
    }
    const appliedPoints=Math.min(stock.remainingPoints,batchSize);
    const nextRemaining=stock.remainingPoints-appliedPoints;
    const remainingStock=nextRemaining>0?{...structuredClone(stock),remainingPoints:nextRemaining,installedPoints:(stock.installedPoints??0)+appliedPoints}:null;
    return {...attempt,difficulty,category:"armor",appliedPoints,installedItem:null,stockRetained:nextRemaining>0,remainingStock};
  }
  if(!stock.item)throw new Error("Paid modification stock is missing its part record.");
  if((stock.item.system?.quantity??1)!==1)throw new Error("Install one separately recorded part at a time.");
  if(hasDestroyedDurability(stock.item))throw new Error("A destroyed salvaged part must be replaced or jury-rigged before installation.");
  const {difficulty}=installationProcedure(stock.item);
  const attempt=maintenanceAttempt({skill,difficulty,tools,wounded,dice});
  if(!attempt.success) {
    return {...attempt,difficulty,category:stock.category,appliedPoints:0,installedItem:null,stockRetained:true,remainingStock:structuredClone(stock)};
  }
  return {...attempt,difficulty,category:stock.category,appliedPoints:1,installedItem:structuredClone(stock.item),stockRetained:false,remainingStock:null};
}

// A sidecar frame bought for a cycle in a campaign (issue #23). Sacha,
// 2026-12-23: it costs its p. 52 table price plus the 10% retrofit charge
// (p. 52), waived when it refills the cycle's original sidecar fitting (the
// frame recorded with the original sidecar armor), and fitting it is an Easy
// job. The price is the frame with its suspension factor and its wheel, as
// construction prices a sidecar. Turret frames include the five required plates.
export function sidecarFrameQuote({design,frame,suspension="light",side="right",armorType="plastic",originalSidecarArmor=null}) {
  const body=choice(design?.body,Object.keys(BODIES),"body");
  if(!body.startsWith("cycle"))throw new Error("Only a cycle can pull a sidecar.");
  if(!sidecarAllowedForBody(body))throw new Error("Only medium and heavy cycles can pull a sidecar.");
  if(design.sidecar)throw new Error("This cycle already has a sidecar.");
  choice(frame,Object.keys(SIDECAR_FRAMES),"sidecar frame");
  choice(suspension,Object.keys(SIDECAR_SUSPENSIONS),"sidecar suspension");
  choice(side,["left","right"],"sidecar side");
  choice(armorType,Object.keys(ARMOR),"sidecar armor type");
  const wheel=tireUnitProfile(design,{}),spec=SIDECAR_FRAMES[frame];
  const plates=spec.capacity?SIDECAR_PLATES.length:0;
  const framePrice=roundCurrency(spec.cost*(1+SIDECAR_SUSPENSIONS[suspension].costFactor)+wheel.cost+elevationCost(spec));
  const base=roundCurrency(framePrice+plates*spec.armorCost*ARMOR[armorType][0]);
  const plan=activePlan(originalSidecarArmor),originalMatch=Boolean(plan&&plan.frame===frame);
  const surcharge=originalMatch?0:roundCurrency(base*0.1);
  return {category:"sidecarFrame",frame,suspension,side,armorType,base,ammunition:0,surcharge,total:roundCurrency(base+surcharge),originalMatch,...(plates?{framePrice}:{}),weight:spec.weight+wheel.weight+plates*spec.armorWeight*ARMOR[armorType][1],installDifficulty:"easy",batchSize:1,installSupported:true};
}


// The inventory entry a sidecar frame purchase stocks. It has no DP rating.
export function sidecarFramePart(quote) {
  return {name:`Sidecar frame (${sidecarName(quote.frame)}, ${quote.suspension} suspension, ${quote.side} side)`,type:"component",system:{kind:"sidecarFrame",location:"equipment",sidecarFrame:quote.frame,sidecarSuspension:quote.suspension,sidecarSide:quote.side,sidecarArmorType:quote.armorType,weight:quote.weight,cost:quote.framePrice??quote.base,
    ...(quote.framePrice?{sidecarArmor:Object.fromEntries(SIDECAR_PLATES.map(face=>[face,{value:1,max:1,metal:0,metalMax:0}]))}:{}),spaces:0,durability:{value:0,max:0}}};
}

// The design fields a stored sidecar frame sets when it is fitted.
export function sidecarFrameDesign(stock) {
  const data=stock?.system??{};
  return {sidecar:choice(data.sidecarFrame,Object.keys(SIDECAR_FRAMES),"sidecar frame"),sidecarSide:choice(data.sidecarSide,["left","right"],"sidecar side"),sidecarSuspension:choice(data.sidecarSuspension,Object.keys(SIDECAR_SUSPENSIONS),"sidecar suspension"),sidecarArmorType:choice(data.sidecarArmorType??"plastic",Object.keys(ARMOR),"sidecar armor type"),sidecarMetalFinish:metalFinish(data.sidecarMetalFinish)};
}

// A suspension upgrade for a cycle or its sidecar after the first build (issue #23). Sacha, 2026-12-23: a deliberate
// house rule departing from Classic p. 52's suspension lock, for cycles and sidecars only (car and trike bodies stay
// as built). The new suspension costs its p. 53 percentage of the frame's cost (Improved 100%, Heavy 200%, Off-road
// 300%; Light 0%) plus the ten-percent retrofit charge (p. 52), and fitting it is an Easy job. A cycle's frame cost
// is its body's base price; a sidecar's is its frame's. A downgrade is allowed and refunds nothing: it costs the
// lesser suspension's own percentage, like any fitting. Handling stays the sum of the cycle's and the sidecar's (p. 53).
export const SUSPENSION_TARGETS=["cycle","sidecar"];
export const SUSPENSION_LABELS={light:"Light",improved:"Improved",heavy:"Heavy",offroad:"Off-road"};
export function suspensionUpgradeQuote({design,target,suspension,sidecarAttached=true}) {
  const body=choice(design?.body,Object.keys(BODIES),"body");
  choice(target,SUSPENSION_TARGETS,"suspension to change");
  if(!body.startsWith("cycle"))throw new Error("Only a cycle's or sidecar's suspension can be changed after it is built; car and trike suspensions stay as built (Classic p. 52).");
  choice(suspension,Object.keys(SIDECAR_SUSPENSIONS),"suspension");
  let frameCost,current;
  if(target==="cycle") {frameCost=designBody(design)[0]*(design.lightFrame?LIGHT_FRAME_COST:1);current=design.suspension||"light";}
  else {
    if(!design.sidecar)throw new Error("This cycle has no sidecar.");
    if(!sidecarAttached)throw new Error("The sidecar is detached; change its suspension once it is attached again.");
    frameCost=SIDECAR_FRAMES[choice(design.sidecar,Object.keys(SIDECAR_FRAMES),"sidecar frame")].cost;current=design.sidecarSuspension||"light";
  }
  if(suspension===current)throw new Error(`The ${target} already has ${SUSPENSION_LABELS[suspension].toLowerCase()} suspension.`);
  const base=roundCurrency(frameCost*SIDECAR_SUSPENSIONS[suspension].costFactor),surcharge=roundCurrency(base*0.1);
  const downgrade=SIDECAR_SUSPENSIONS[suspension].costFactor<SIDECAR_SUSPENSIONS[current].costFactor;
  return {category:"suspensionKit",target,suspension,current,frameCost,base,ammunition:0,surcharge,total:roundCurrency(base+surcharge),downgrade,originalMatch:false,weight:0,installDifficulty:"easy",batchSize:1,installSupported:true};
}
// The inventory entry a suspension purchase stocks: no DP rating, no weight of its own.
export function suspensionKitPart(quote) {
  return {name:`${quote.target==="cycle"?"Cycle":"Sidecar"} suspension (${SUSPENSION_LABELS[quote.suspension]})`,type:"component",system:{kind:"suspensionKit",location:"equipment",suspensionTarget:quote.target,suspension:quote.suspension,frameCost:quote.frameCost,weight:0,cost:quote.base,spaces:0,durability:{value:0,max:0}}};
}
// The design field and value a stored suspension kit sets when fitted.
export function suspensionKitDesign(stock) {
  const data=stock?.system??{},target=choice(data.suspensionTarget,SUSPENSION_TARGETS,"suspension to change");
  return {[target==="cycle"?"suspension":"sidecarSuspension"]:choice(data.suspension,Object.keys(SIDECAR_SUSPENSIONS),"suspension")};
}
