// SPDX-License-Identifier: GPL-3.0-only
// Prepare the actor and embedded Item changes without writing either. The GM commits these
// together under the Workshop receipt, including the construction records used at admission.
import {BODIES,builtBody,originalConstruction,PLASTIC_CORE} from "../rules/construction.mjs";
import {armorRecordWith} from "../rules/record-locks.mjs";
import {builtArmorTypes} from "../rules/armor-type-change.mjs";
import {builtTires,checkTireSources} from "../rules/tire-change.mjs";
import {tireFact,tireType,wheelSpecs} from "../rules/tire-fit.mjs";
import {tireCondition} from "../rules/tires.mjs";
import {terrainHandling} from "../rules/conditions.mjs";
import {afloat,waterPerformance} from "../rules/amphibious.mjs";
import {faultedPerformance} from "./gasoline.mjs";
import {hoverHandlingPenalty} from "./hovercraft.mjs";
import {heliEffectivePerformance,heliHandlingBonus} from "./helicopters.mjs";
import {SIDECAR_FRAMES} from "../rules/cycles-trikes.mjs";
import {isRacingBody,RACING_SOURCE,vehicleFamily,wheelPositions} from "../rules/vehicles.mjs";
import {isBusBody,isTruckCab} from "../rules/oversized.mjs";
import {isSemiTrailer,isTractorBody,BIG_RIG_SOURCE} from "../rules/big-rigs.mjs";
import {isCarTrailer,CAR_TRAILER_SOURCE,TRAILER_HITCHES,trailerTongueDP} from "../rules/car-trailers.mjs";
import {dragsterEnginePosition,isDragster} from "../rules/drag-racing.mjs";
import {isWaterBody} from "../rules/boats.mjs";
import {isHelicopterBody} from "../rules/helicopters.mjs";
import {isHoverBody} from "../rules/hovercraft.mjs";
import {isGasEngine,GAS_SOURCE,engineModSource} from "../rules/gasoline.mjs";
import {plantDpChange} from "../rules/capacitor.mjs";
import {turretFrame,SIDECAR_TURRET_SOURCE} from "../rules/sidecar-turrets.mjs";
import {RADAR_PROOF_SOURCE,radarProofType} from "../rules/armor-types.mjs";
import {PLANT_BOOSTER_SOURCE,HIGH_OUTPUT_SOURCE} from "../rules/plant-boosters.mjs";
import {WIND_SHELL_SOURCE} from "../rules/wind-shell.mjs";
import {BODY_OPTIONS_SOURCE,LIGHT_FRAME_SOURCE} from "../rules/body-options.mjs";
import {luxurySeatSources,TRUCK_STOP_SOURCE} from "../rules/truck-stop.mjs";
import {requireAllowedSource,requireAnySource} from "../rules/publications.mjs";
import {requireCraftFit} from "../rules/craft-equipment.mjs";
import {fittedFeed,SHARED_SOURCE} from "../rules/shared-magazine.mjs";
import {pintleOf,PINTLE_SOURCE} from "../rules/pintle.mjs";
import {COVER_SOURCE} from "../rules/weapon-covers.mjs";
import {PORT_PATCH_SOURCE} from "../rules/port-patch.mjs";
import {craftFitted} from "./air-marine-fittings.mjs";
import {weaponPlan,magazinePlan,accessoryPlan,armorPlan,sidecarArmorPlan,bedBoxArmorPlan} from "../rules/purchases.mjs";
import {originalGear} from "../rules/gear-refit.mjs";
import {equipmentHandling,installedWorking} from "../rules/equipment.mjs";
import {bumperTrigger,checkBumper} from "../rules/bumper-trigger.mjs";
import {antiTheft,checkAlarm} from "../rules/anti-theft.mjs";
import {isDeluxeRuleset} from "../rules/ruleset.mjs";
import {worldRuleset} from "./ruleset.mjs";
import {worldAllowedFamilies} from "./publications.mjs";
import {rigTowInit} from "./rig-tow.mjs";

const switches=new Set(("steelbelt radial offroad tireFireproof slick snowTire reversed streamlined sloped lightFrame windShell "+
  "platinumCatalysts superconductors extraCells highOutputCells cabDoors bedBox wheelRamps assaultRamp emergencyPlate "+
  "windjammer windjammerRetract boatDeck jetDrive hydrofoils metalHydrofoils twinHull externalKeel weightedKeel turbofans "+
  "skirtFireproof verticalStabilizer stowaway cacr improvedTail pontoons retractableLandingGear grasshopper").split(" "));
const counts=new Set(("wheels budget cabExtension windShellArmor luxuryPassengers hitchArmor trailerFrontWheels fifthWheelGuard "+
  "sleeperAreas windjammerArmor propellers weaponWingSize wingArmor oars thrustFans extraMainBlades extraTailBlades "+
  "maneuverFoils mainRotorArmor tailRotorArmor").split(" "));
const choices=new Set(("body chassis suspension plant tire armorType metalFinish driverSide interiorOrder higherTurret enginePosition "+
  "bed trailerConversion hitch hitchRelease kingpin boatTop skirtType fanArmorType sidecar sidecarSide sidecarSuspension "+
  "sidecarArmorType sidecarMetalFinish").split(" "));
const record=value=>value!==null&&typeof value==="object"&&!Array.isArray(value);
function safeKeys(value) {
  if(value&&typeof value==="object")for(const [key,child] of Object.entries(value)){
    if(!/^[a-zA-Z0-9_-]+$/.test(key)||["__proto__","constructor","prototype"].includes(key))
      throw new Error("Invalid design field.");
    safeKeys(child);
  }
}
export function workshopDesign(system,patch={}) {
  if(!record(patch))throw new Error("Provide design choices.");
  safeKeys(patch);
  for(const [key,value] of Object.entries(patch)){
    if(JSON.stringify(system.design[key])===JSON.stringify(value))continue;
    const valid=switches.has(key)?typeof value==="boolean":choices.has(key)?typeof value==="string":
      counts.has(key)?Number.isSafeInteger(value)&&value>=0:key==="engineMods"?Array.isArray(value)&&value.every(mod=>typeof mod==="string"):
      key==="fanArmor"?Array.isArray(value)&&value.every(n=>Number.isSafeInteger(n)&&n>=0):
      ["skirtGuards","wheelTires"].includes(key)?Array.isArray(value)&&value.every(record):
      ["skirts","rearTires"].includes(key)&&record(value);
    if(!valid)throw new Error("Choose a valid Workshop design field and value.");
  }
  const design={...system.design,...patch};
  // rearTires is a SchemaField. A request to clear the axle override must write its
  // empty tire and every false option, otherwise a recursive update retains old values.
  if(patch.rearTires)design.rearTires=tireType(patch.rearTires.tire?patch.rearTires:null);
  if(!Object.hasOwn(BODIES,design.body))throw new Error("Choose a vehicle body.");
  if(design.hitch&&!Object.hasOwn(TRAILER_HITCHES,design.hitch))throw new Error("Choose a trailer hitch.");
  if(design.sidecar&&!Object.hasOwn(SIDECAR_FRAMES,design.sidecar))throw new Error("Choose a sidecar frame.");
  if(!design.sidecar&&system.sidecar?.passengerId)throw new Error("Remove the sidecar passenger before removing the frame.");
  return design;
}

export function checkBuildSources(design,previous,items,allowed) {
  const {body}=design,changed=key=>design[key]&&design[key]!==previous[key];
  const require=(label,source)=>requireAllowedSource(label,source,allowed);
  // A first build also admits fittings already present on the unbuilt record.
  if(!previous.body){
    const mounted=items.filter(item=>item.system.location!=="cargo");
    const weapons=mounted.filter(item=>item.type==="weapon");
    if(mounted.some(item=>radarProofType(item.system.armorType)))require("Radar-proof armor",RADAR_PROOF_SOURCE);
    if(items.some(fittedFeed))require("A shared magazine",SHARED_SOURCE);
    if(pintleOf(items))require("Standing mount",PINTLE_SOURCE);
    if(weapons.some(item=>item.system.weaponCover))require("Weapon concealment",COVER_SOURCE);
    if(weapons.some(item=>item.system.portPatch))require("A firing-port cover",PORT_PATCH_SOURCE);
    if(items.some(({system:s})=>s.ammoEjector||s.stabilized||s.sponson||s.protectedAmmo||s.kind==="sponson"||s.retractableBlade))
      require("Vehicle fittings",{publication:"catalog-from-hell-1992",page:48});
    if(items.some(({system:s})=>s.naval?.type||s.naval?.blueGreen))
      require("Naval equipment",{publication:"compendium-2e-1990",page:78});
    if(craftFitted({system:{design},items}))
      require("Craft fittings",{publication:"catalog-from-hell-1992",page:isHelicopterBody(body)?121:126});
  }
  if(changed("body")){
    const family=isDragster(body)?"dragster":isRacingBody(body)?"racing":isBusBody(body)?"bus":isTruckCab(body)?"truck":
      isTractorBody(body)?"tractor":isSemiTrailer(body)?"semi":isCarTrailer(body)?"trailer":vehicleFamily(body);
    if(isDeluxeRuleset(worldRuleset())&&!worldAllowedFamilies().has(family))throw new Error("This vehicle family requires an allowed publication.");
    if(isRacingBody(body))require("A racing body",RACING_SOURCE);
    if(isTractorBody(body)||isSemiTrailer(body))require("Tractors and trailers",BIG_RIG_SOURCE);
    for(const item of items)if(item.system.location!=="cargo")requireCraftFit(item,design,allowed);
  }
  if(isGasEngine(design.plant)){
    if(changed("plant"))require("A combustion engine",GAS_SOURCE);
    for(const mod of design.engineMods??[])if(!previous.engineMods?.includes(mod))require("Engine modification",engineModSource(mod));
  }
  if(changed("sidecar")&&turretFrame(design.sidecar))require("A turret sidecar",SIDECAR_TURRET_SOURCE);
  if(changed("hitch")||changed("body")&&isCarTrailer(body))require("Trailers and hitches",CAR_TRAILER_SOURCE);
  for(const key of ["armorType","sidecarArmorType","fanArmorType"])if(changed(key)&&radarProofType(design[key]))require("Radar-proof armor",RADAR_PROOF_SOURCE);
  const old=previous.body?wheelSpecs(previous):[];
  wheelSpecs(design).forEach((spec,i)=>checkTireSources(spec,allowed,old[i]));
  if(changed("windShell"))require("Wind shell",WIND_SHELL_SOURCE);
  if(changed("streamlined")||changed("sloped"))require("Body options",BODY_OPTIONS_SOURCE);
  if(changed("lightFrame"))require("Light frame",LIGHT_FRAME_SOURCE);
  if(changed("cabExtension"))require("Cab extension",{publication:"catalog-from-hell-1992"});
  if(changed("externalKeel")||changed("weaponWingSize"))require("Craft fittings",{publication:"catalog-from-hell-1992"});
  if(changed("highOutputCells"))require("High-output cells",HIGH_OUTPUT_SOURCE);
  if(["platinumCatalysts","superconductors","extraCells"].some(changed))require("Power plant fittings",PLANT_BOOSTER_SOURCE);
  if(changed("luxuryPassengers"))requireAnySource("Luxury bus seating",luxurySeatSources(body),TRUCK_STOP_SOURCE,allowed);
}

// Defaults for empty schema records. ObjectField values (installed armor, rear tires) use
// replacement, so obsolete facings and sparse per-wheel overrides cannot survive a refit.
const blank=record=>Object.fromEntries(Object.entries(record??{}).map(([key,value])=>[key,
  typeof value==="boolean"?false:typeof value==="number"?0:typeof value==="string"?"":Array.isArray(value)?[]:{}]));
export function resetRecords(system,plant) {
  if(plant)plant.system.gas={...plant.system.gas,engine:"",mods:[]};
  return {initialized:false,originalConstruction:blank(system.originalConstruction),installedPlant:"",
    installedArmor:{},installedTires:blank(system.installedTires),armorTypes:blank(system.armorTypes),
    design:{...system.design,engineMods:[]}};
}

function initialTow(design){
  const rig=rigTowInit(design);
  if(rig)return isSemiTrailer(design.body)?{...rig["system.tow"],landingLegsBroken:false}:rig["system.tow"];
  if(isCarTrailer(design.body)){
    const dp=trailerTongueDP(design.body,design.chassis);
    return {tongueDP:dp,tongueMax:dp,tongueBroken:false};
  }
  if(!design.hitch)return {};
  const dp=TRAILER_HITCHES[design.hitch][3],armor=design.hitchArmor??0;
  return {hitch:design.hitch,release:design.hitchRelease||"",hitchDP:dp,hitchMax:dp,hitchBroken:false,hitchArmor:armor,hitchArmorMax:armor};
}

// Compare the two designs, not the damaged live values. Only write fields of
// changed fittings, leaving coupling links, carried vehicles and damage alone.
function towChanges({design,tow={},initialized},previousDesign){
  const next=initialTow(design),old=initialTow(previousDesign);
  if(!initialized||old.hitch!==next.hitch||Object.keys(old).some(key=>!(key in next)))
    return {...blank(old),...next};
  const patch={};
  for(const [key,value] of Object.entries(next))if(value!==old[key])patch[key]=value;
  if(next.kingpin!==old.kingpin)patch.kingpinBroken=false;
  if(next.landingLegMax!==old.landingLegMax)patch.landingLegsBroken=false;
  if(next.emergencyPlateMax!==old.emergencyPlateMax){
    patch.emergencyPlateBroken=false;
    patch.emergencyPlateDeployed=false;
  }
  if(next.tongueMax!==old.tongueMax)patch.tongueBroken=false;
  for(const key of ["hitchArmor","fifthWheelGuard"]){
    if(next[key]===old[key]||old[key]===undefined)continue;
    const damage=old[key]-(tow[key]??old[key]);
    patch[key]=Math.max(0,Math.min(next[key],next[key]-damage));
  }
  return patch;
}

export function buildRecords(system,items,stats,{canEditStructure,newId,installOnly=false,previousDesign}) {
  const {design,armor,sidecarArmor,bedBoxArmor}=system,{body}=design,fresh=!system.initialized;
  const original=canEditStructure?originalConstruction(design):
    originalConstruction(design,originalConstruction(previousDesign,system.originalConstruction,true),!fresh);
  if(!original.driverSide)design.driverSide="";
  for(const trigger of items.filter(bumperTrigger))checkBumper(system,items,trigger,trigger.system.mount,trigger.system.linkMembers,{allowEmpty:!trigger.system.triggerArmed,saved:true});
  for(const unit of items.filter(antiTheft))checkAlarm(items,unit,unit.system.linkMembers);
  const plant=items.find(item=>item.system.kind==="plant");
  const trailer=isCarTrailer(body)||isSemiTrailer(body);
  if(trailer&&plant)throw new Error("Remove the existing power unit before converting to a trailer.");
  const installedPlant=trailer?"":design.plant,engine=stats.engine?installedPlant:"",mods=stats.engine?.mods??[];
  const fitted=stats.engine?0:stats.capacitors??0;
  const location=isWaterBody(body)||isHoverBody(body)||isHelicopterBody(body)||isDragster(body)&&dragsterEnginePosition(design)==="rear"?"rearPlant":"frontPlant";
  if(plant){
    const dp=plantDpChange(plant,fitted,stats.plantDP);
    if(!installOnly)Object.assign(plant.system,{location,gas:{...plant.system.gas,engine,mods}});
    Object.assign(plant.system,{capacitor:{...plant.system.capacitor,fitted},durability:{max:dp.max,value:dp.value}});
  }else if(!trailer&&!installOnly){
    items.push({_id:newId(),type:"component",name:engine?"Engine":"Power unit",system:{kind:"plant",location,
      weight:0,cost:0,spaces:0,durability:{value:fresh?stats.plantDP:0,max:stats.plantDP},gas:{engine,mods},capacitor:{fitted}}});
  }
  const previousWheelCount=isCarTrailer(previousDesign.body)||isSemiTrailer(previousDesign.body)
    ?wheelSpecs(previousDesign).length:builtBody(previousDesign).wheels;
  const tires=wheelPositions(design,stats.wheels).map((corner,i)=>{
    const old=system.tires?.[i],max=stats.wheelProfiles[i].dp;
    const newWheel=fresh||(!old&&(previousDesign.body!==body||i>=previousWheelCount));
    return {label:"Tire "+(i+1),corner,max,value:newWheel?max:Math.min(old?.value??0,max),
      missing:!newWheel&&(!old||!!old.missing),wheelLost:!newWheel&&!!old?.wheelLost,burning:!newWheel&&!!old?.burning};
  });
  const activeSuspension=installedWorking(items,"activeSuspension"),water=afloat(system);
  const base=faultedPerformance({items:{contents:items}},water?waterPerformance(stats):stats);
  const perf=fresh?{...base,handlingClass:null}:heliEffectivePerformance(system,stats,base);
  const penalty=tireCondition(tires,{family:vehicleFamily(body),activeSuspension,plasticCore:tireFact(design,spec=>spec.tire===PLASTIC_CORE)}).penalty;
  const handlingClass=system.rocketFrameBent?-6:water?1:perf.handlingClass??(stats.handlingClass-penalty+
    (fresh?0:heliHandlingBonus(system)-hoverHandlingPenalty(system))+terrainHandling(design,system.conditions));
  const performance={acceleration:perf.acceleration,topSpeed:perf.topSpeed,handlingClass,
    handling:fresh?handlingClass:Math.max(-6,Math.min(system.handling,handlingClass)),
    power:{max:stats.powerCapacity,value:fresh?stats.powerCapacity:Math.min(system.power.value,stats.powerCapacity)},
    equipmentHandling:equipmentHandling(items,system.conditions,system.speed,design,{ruleset:worldRuleset()}),activeSuspension};
  // A quick install may change performance, but cannot establish a new build, repair a
  // missing wheel, reattach a detached sidecar or re-record the vehicle's design history.
  if(installOnly)return performance;
  const sidecar=design.sidecar?{...system.sidecar,attached:true,detachedSpeed:0,frame:design.sidecar,
    side:design.sidecarSide??"right",spaces:SIDECAR_FRAMES[design.sidecar].spaces}:{attached:false};
  const initial={initialized:true,design,armor,sidecarArmor,bedBoxArmor,sidecar,tires,installedPlant,
    installedArmor:armorRecordWith({...system,installedArmor:{}},[]),armorTypes:builtArmorTypes(design,{}),
    installedTires:{rearTires:{},wheelTires:[],...builtTires(design,{})},
    originalConstruction:canEditStructure?{...blank(system.originalConstruction),...original,
      origin:fresh?"first-build":system.originalConstruction?.origin||original.origin,
      ruleset:system.originalConstruction?.ruleset,camperShell:system.originalConstruction?.camperShell}:original,
    originalPlant:system.originalPlant||installedPlant,
    originalGear:originalGear(items,system.originalGear),...performance};
  initial.tow=towChanges(system,previousDesign);
  if(!system.originalWeapons?.recorded)initial.originalWeapons=weaponPlan(items);
  if(!system.originalMagazines?.recorded)initial.originalMagazines=magazinePlan(items);
  if(!system.originalAccessories?.recorded)initial.originalAccessories=accessoryPlan(items,{design});
  if(!system.originalArmor?.recorded)initial.originalArmor=armorPlan(design,armor);
  if(design.sidecar&&!system.originalSidecarArmor?.recorded)initial.originalSidecarArmor=sidecarArmorPlan(design,sidecarArmor);
  if(design.bedBox&&!system.originalBedBoxArmor?.recorded)initial.originalBedBoxArmor=bedBoxArmorPlan(design,bedBoxArmor);
  return initial;
}
