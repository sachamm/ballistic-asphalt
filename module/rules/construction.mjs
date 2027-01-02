// SPDX-License-Identifier: GPL-3.0-only
import {wingFitErrors,wingPair,rotorCamera} from "./air-marine-fittings.mjs";
import {accessoryPrice} from "./combat-accessories.mjs";
import {retainedFittings,PROTECTED_STORAGE,storageWeight,rotatingGun,SIDE_POSITIONS} from "./vehicle-mounts.mjs";
import {suppressorPrice} from "./catalog-refits.mjs";
import {foilErrors} from "./oversized-foils.mjs";
import {chuteErrors} from "./drag-chute.mjs";
import {sharedHardware} from "./shared-magazine.mjs";
import {wheelSpecs,mismatchedAxle,splitAxles} from "./tire-fit.mjs";
import {metalFactors} from "./metal-finish.mjs";
import {cornerErrors,rearCorner} from "./corner-mounts.mjs";
import {spikePlate} from "./hazards.mjs";
import {roundsPrice,ROUND_SELECTOR} from "./mixed-loads.mjs";
import {tripodAmmoLoad,tripodMembers} from "./personal-tripods.mjs";
import { finite, choice, nonnegative } from "./validation.mjs";
import {DROPPED_KINDS,equipmentHandling,AERO_KINDS,CYCLE_AERO_REFUSAL,aeroCounts,CUTTER_RAMPLATE_REFUSAL,cutterWithRamplate,RAM_FACE_KINDS,BUMPER_SPIKE_FACINGS} from "./equipment.mjs";
import {wheelguardConstruction,wheelguardPair,guardPlacementErrors} from "./wheelguards.mjs";
import {HUB_KIND,hubConstruction,hubErrors,isMetalHub} from "./armored-hubs.mjs";
import {secondDriverErrors} from "./second-driver.mjs";
import {frozenBodyWeight} from "./body-freezer.mjs";
import {PLANTS} from "./power-plants.mjs";
import {CARGO_PLANT,plantUnits,secondPlant,secondPlantErrors} from "./second-plant.mjs";
import {turretFrame} from "./sidecar-turrets.mjs";
import {rocketPlatform,bodyPlatformCapacity,platformRocket,GUNNER_TURRET,BACK_TURRET,TURRET_MOUNTS,isTurretMount,laserTurretErrors,turretPlace} from "./turrets.mjs";
import {boostedPlantCost,boostedPower,builtBoosters,BOOSTERS_LOCKED,builtCells,cellsPlant,cellsCapacity,CELLS_LOCKED,builtHighOutput,highOutputPlant,HIGH_OUTPUT_FAMILY,HIGH_OUTPUT_LOCKED} from "./plant-boosters.mjs";
import {windShellBuild,windShellClosed} from "./wind-shell.mjs";
import {STREAMLINE_COST,SLOPE_ARMOR_COST,shapedSpaces,streamlinedTopSpeed,builtShape,SHAPE_LOCKED,LIGHT_FRAME_COST,LIGHT_FRAME_WEIGHT,builtFrame,FRAME_LOCKED} from "./body-options.mjs";
import {booster,boosterErrors} from "./rocket-boosters.mjs";
import {POD_KIND,podConstruction,podErrors,podded,podHandlingLoss,podTopSpeed,workingPods} from "./weapon-pods.mjs";
import {droppedCargo,onRack,rackErrors} from "./cargo-racks.mjs";
import {stationErrors} from "./earth-station.mjs";
import {convertibleErrors,convertibleSpaces} from "./convertible-top.mjs";
import {pintleHardware} from "./pintle.mjs";
import {LOW_TECH_GUNNER_SPACES,lowTechAdditionalMetalUnit,lowTechBaseHandlingClass,lowTechVehicleErrors,lowTechWeaponAvailability,lowTechWeaponKey,mountedHandWeaponSpaces,mountedOnLowTechMount,validateLowTechMounts} from "./low-tech-campaign.mjs";
import {crewSealErrors} from "./crew-seal.mjs";
import {sunroofErrors} from "./sunroof.mjs";
import {turretCapacity as bodyTurretCapacity} from "./turrets.mjs";
import {cargoDoorErrors} from "./cargo-door.mjs";
import {ejectionSeatErrors} from "./escape-gear.mjs";
import {panelErrors} from "./solar-panel.mjs";
import {areaLightMountError} from "./flares.mjs";
import {CARRIER_KIND,carrierConstruction,carrierErrors,carrierTopSpeed,fittedCarrier,inCarrier} from "./car-top-carrier.mjs";
import {grenadeLauncherFeeds,grenadeRoundsCost,grenadeRoundsWeight,isAutoGrenadeLauncher} from "./grenade-launcher.mjs";
import {restrictedMountRefusal} from "./restricted-mounts.mjs";
import {ARMOR} from "./armor-types.mjs";
import {COAT_KIND,coatBuild,coatErrors,isCoat} from "./radar-hiding.mjs";
import {sidecarConstruction} from "./cycles-trikes.mjs";
import {RACING_BODIES,isRacingBody,vehicleFamily} from "./vehicles.mjs";
import {DRAG_BODIES,DRAG_RACERS_OFFERED,DRAGSTER_FRONT_WEAPON_SPACES,DRAGSTER_FRONT_WEAPON_REFUSAL,ENGINE_POSITIONS,FRONT_SLICK_REFUSAL,dragBodyRow,dragRacerAcceleration,isDragRacer,isDragster,isSmallWheel} from "./drag-racing.mjs";
import {CAR_TRAILERS,FLATBED_BOX_SPACES,TRAILERS_OFFERED,dumperWeaponLimit,flatbedBoxSums,hitchConstruction,isCarTrailer,isFlatbedTrailer,isLongCarTrailer,isVanTrailer,tankerLocationMeetsMinimum,trailerArmorPlaces,trailerBodyRow,trailerConversionStats,trailerMaxTurrets,trailerTireMismatch,trailerTongueDP,trailerTurretCapacity,trailerWheels} from "./car-trailers.mjs";
import {RIGS_OFFERED,RIG_LOCKED,TRACTOR_BODIES,SEMI_TRAILERS,TRACTOR_SOLO_HC,TRACTOR_COUPLED_HC,TRACTOR_NEEDS_BIG_PLANT,SLEEPER_AREA_SPACES,FIFTH_WHEEL_DP,LANDING_LEG_DP,isTractorBody,isSleeperTractor,isSemiTrailer,isSemiFlatbed,isTractorPlant,tractorBodyRow,semiTrailerBodyRow,semiTrailerWheels,semiTurretCapacity,semiMaxTurrets,fifthWheelGuardConstruction,semiFlatbedBoxSums,kingpinConstruction,rampsConstruction,emergencyPlateConstruction,windjammerConstruction,hasRigOptions,builtRig,rigRecordChanged,semiTrailerErrors} from "./big-rigs.mjs";
import {slickHandlingBonus} from "./racing-slicks.mjs";
import {BASE_FACINGS,CAB_FACINGS,bodyFacings,isBackHalf,isBedFacing,isLongBody,tallBed} from "./armor-locations.mjs";
import {CAB_DOORS_COST,BUSES_OFFERED,BUS_BODIES,BUS_NEEDS_TRUCK_PLANT,TRUCK_PLANT_NEEDS_BUS,TRUCK_ENGINE_NEEDS_BUS,busBodyRow,isTruckPlant,BUS_REFUSED_KINDS,BUS_PASSENGER_SPACES,BUS_PASSENGER_WEIGHT,LUXURY_BUS_PASSENGER_SPACES,LUXURY_BUS_PASSENGER_WEIGHT,LUXURY_BUS_PASSENGER_COST,OVERSIZED_HANDLING_CLASS,OVERSIZED_WHEELS,TRUCK_PLANTS,TRUCK_TIRES,isBusBody,oversizedAcceleration,oversizedTopSpeed,TRUCKS_OFFERED,TRUCK_CABS,TRUCK_REFUSED_KINDS,TRUCK_NEEDS_TRUCK_PLANT,OPEN_BED_BOX_SPACES,TIPPER_WEAPON_SPACES,CREW_SPACES,isTruckCab,truckCabRow,truckBedSums,openBedBoxSums} from "./oversized.mjs";
import {BOATS_OFFERED,BOAT_HULLS,WATERCRAFT_FRAMES,BOAT_PLANTS,BOAT_LOCKED,BOAT_TURRET_CAPACITY,isBoatHull,isWatercraftFrame,isWaterBody,isBoatPlant,boatBodyRow,watercraftBodyRow,builtBoat,boatDesign,watercraftDesign,boatWeaponMountError} from "./boats.mjs";
import {HOVERCRAFT_OFFERED,HOVER_BODIES,HOVER_LOCKED,HOVER_TURRET_CAPACITY,isHoverBody,isOversizedHover,hoverBodyRow,hoverDefaultPlant,builtHovercraft,hoverDesign,hoverWeaponMountError} from "./hovercraft.mjs";
import {bombLoad,isBomb} from "./aerial-ordnance.mjs";
import {HELICOPTERS_OFFERED,HELICOPTER_BODIES,HELICOPTER_PLANTS,HELI_BATTERY_UNITS,HELICOPTER_LOCKED,HELICOPTER_TURRET_CAPACITY,GRASSHOPPER_SPEC,isHelicopterBody,isHelicopterPlant,helicopterBodyRow,helicopterDefaultPlant,builtHelicopter,helicopterDesign,grasshopperSpec,helicopterWeaponMountError} from "./helicopters.mjs";
import {HEAVY_BRAKES_KIND,heavyBrakesCost} from "./heavy-brakes.mjs";
import {HEAVY_SHOCKS_KIND,heavyShocksCost,heavyShocksWeight} from "./heavy-shocks.mjs";
import {SNOW_NOT_SLICK,snowTireCost} from "./snow-tires.mjs";
import {tireChainsItem,tireChainsCost,tireChainsWeight,slowTireChainsFitted,chainedTopSpeed} from "./tire-chains.mjs";
import {CAPACITOR,CAPACITOR_KIND,capacitorsFitted} from "./capacitor.mjs";
import {stealthRefusal} from "./stealth.mjs";
import {OVERDRIVE_KIND,overdriveCost,TRANSMISSION_KIND,transmissionCost,transmissionRefusal,transmissionAcceleration} from "./overdrive.mjs";
import {alarmDesignErrors} from "./anti-theft.mjs";
import {dischargerErrors} from "./dischargers.mjs";
import {ATAD_KIND,atadSensorCost} from "./automatic-targeting.mjs";
import {coverFamily,coverCandidate,installedCover} from "./weapon-covers.mjs";
import {installedPatch} from "./port-patch.mjs";
import {componentArmorBuild,componentArmorErrors,componentArmorFitted,componentArmorShared} from "./component-armor.mjs";
import {fireInsulated,fireInsulationBuild,fireInsulationCovered,fireInsulationErrors} from "./fire-insulation.mjs";
import {reserveItem} from "./laser-reserve.mjs";
import {FUEL_TANKS,LASER_BATTERY,fuelTank,fuelTankItem,gasEngine,gasPerformance,isGasEngine,isTruckEngine,tankSpaces} from "./gasoline.mjs";
import {CLASSIC_RULESET,isDeluxeRuleset} from "./ruleset.mjs";
import {
  DELUXE_CAR_BODIES,DELUXE_POWER_UNITS,deluxeAccessoryRefusal,deluxeAeroCostWeight,deluxeAeroRefusal,
  deluxeArmorTypeAllowed,deluxeAxleMismatch,deluxeBuiltHandlingClass,deluxeCarTireAllowed,deluxeCarTireProfile,
  deluxeLightPlantAllowed,deluxePlantTopSpeed,deluxeRetractableWheelguardSpec,deluxeRocketPlatformAllowed,
  deluxeSixWheelsAllowed,deluxeTrikeChassisRefusal,deluxeTrikeSideWeaponRefusal,deluxeWeaponMaxDp
} from "./deluxe/construction-light.mjs";
import {
  DELUXE_TRUCK_TIRES,deluxeBusMaxTurrets,deluxeTruckTire,isDeluxeHelicopterPlant,isDeluxeTruckPlant,isDeluxeTruckTire
} from "./deluxe/construction-heavy.mjs";

export function weaponEffectiveMaxDp(itemOrData,{ruleset=CLASSIC_RULESET}={}) {
  const data=itemOrData?.system??itemOrData;
  const baseDp=finite(data?.durability?.max??1,"Base weapon DP",{min:1,integer:true});
  if(!isDeluxeRuleset(ruleset))return baseDp;
  return deluxeWeaponMaxDp(baseDp,Array.isArray(data?.magazines)?data.magazines:0);
}

export const BOTTLE_NOT_FOR_TRUCK_ENGINE="A boost bottle does not work with a truck engine.";
// Every power unit a design can name: electric plants, boat plants, helicopter plants and combustion engines (Compendium 1990 pp. 52-53, 65, 72).
export const isPlantKey=key=>Object.hasOwn(PLANTS,key)||isBoatPlant(key)||isHelicopterPlant(key)||isGasEngine(key);
// A power unit's price: an electric plant's, a boat plant's, a helicopter plant's, or a combustion engine's with its modifications.
export const plantPrice=(key,engineMods=[])=>isGasEngine(key)?gasEngine(key,engineMods).cost:isBoatPlant(key)?BOAT_PLANTS[key][0]:isHelicopterPlant(key)?HELICOPTER_PLANTS[key][0]:PLANTS[choice(key,Object.keys(PLANTS),"power plant")][0];

// The catalogue uses the pickup size. Save the fitted size on new items and
// recalculate it in construction when a draft's body or shape changes.
export function sizeConvertible(part,design) {
  if(part.system.kind==="convertibleTop"&&BODIES[design.body]) {
    const spaces=convertibleSpaces(design.body,shapedSpaces(designBody(design)[3],design));
    return {...part,system:{...part.system,spaces}};
  }
  return part;
}

// Bare numeric construction relationships, Classic pp. 48-54. Original UI labels.
export const BODIES = {
  subcompact: [300,1000,2300,7,0,11,5], compact: [400,1300,3700,10,0,13,6],
  midsize: [600,1600,4800,13,0,16,8], sedan: [700,1700,5100,16,0,18,9],
  luxury: [800,1800,5500,19,0,20,10], wagon: [800,1800,5500,14,7,20,10],
  pickup: [900,2100,6500,13,11,22,11], camper: [1400,2300,6500,17,7,30,14],
  van: [1000,2000,6000,24,6,30,14],
  // Racing bodies (Compendium 1990 p. 75). Their price includes a racing suspension that cannot be changed.
  formulaOne: [6500,600,4000,15,0,22,10], canAm: [6500,800,4500,18,0,24,12], sprint: [5600,300,3200,10,0,15,7],
  cycleLight: [200,250,800,4,0,10,4], cycleMedium: [300,300,1100,5,0,11,5], cycleHeavy: [400,350,1300,7,0,12,6],
  trikeLight: [250,300,1600,8,0,11,5], trikeMedium: [300,500,2100,10,0,12,6], trikeHeavy: [400,700,2800,12,0,14,7], trikeXL: [550,950,3500,14,0,16,8]
};
// Buses (Compendium 1990 p. 64) join the table when they are offered; see BUSES_OFFERED.
if(BUSES_OFFERED)for(const body of Object.keys(BUS_BODIES))BODIES[body]=busBodyRow(body);
// So do the cabs of ten-wheel trucks (pp. 60-61); see TRUCKS_OFFERED.
if(TRUCKS_OFFERED)for(const body of Object.keys(TRUCK_CABS))BODIES[body]=truckCabRow(body);
// Lift-body drag racer and rail dragster (Compendium 1990 p. 75); see DRAG_RACERS_OFFERED.
if(DRAG_RACERS_OFFERED)for(const body of Object.keys(DRAG_BODIES))BODIES[body]=dragBodyRow(body);
// Car trailers (Compendium 1990 pp. 58-59); see TRAILERS_OFFERED.
if(TRAILERS_OFFERED)for(const body of Object.keys(CAR_TRAILERS))BODIES[body]=trailerBodyRow(body);
if(RIGS_OFFERED) {
  for(const body of Object.keys(TRACTOR_BODIES))BODIES[body]=tractorBodyRow(body);
  for(const body of Object.keys(SEMI_TRAILERS))BODIES[body]=semiTrailerBodyRow(body);
}
// Boats and personal watercraft (Compendium 1990 pp. 65, 68); see BOATS_OFFERED.
if(BOATS_OFFERED) {
  for(const body of Object.keys(BOAT_HULLS))BODIES[body]=boatBodyRow(body);
  for(const body of Object.keys(WATERCRAFT_FRAMES))BODIES[body]=watercraftBodyRow(body);
}
// Hovercraft (Compendium 1990 pp. 69-71); see HOVERCRAFT_OFFERED.
if(HOVERCRAFT_OFFERED)for(const body of Object.keys(HOVER_BODIES))BODIES[body]=hoverBodyRow(body);
// Helicopters (Compendium 1990 pp. 72-74); see HELICOPTERS_OFFERED.
if(HELICOPTERS_OFFERED)for(const body of Object.keys(HELICOPTER_BODIES))BODIES[body]=helicopterBodyRow(body);
// Racing slicks (Compendium 1990 p. 54): the factors on price and weight, the added DP and the handling bonus.
export const SLICK=Object.freeze({cost:4,weight:2,dp:1,handling:2});
export const SLICK_ALONE="A racing slick cannot also be a radial or an off-road tire.";
// The plastic-core tire (Compendium 1990 p. 54) has a rubber tread over a solid plastic core. It is the only type
// here from outside Classic; what it does in play is in tires.mjs.
export const TIRES = { standard: [50,30,4], reinforced: [100,40,6], resistant: [200,50,9], solid: [500,75,12], plasticCore: [1000,150,25] };
export const PLASTIC_CORE="plasticCore";
export const PLASTIC_CORE_SOURCE=Object.freeze({publication:"compendium-2e-1990",page:54});
export const PLASTIC_CORE_PLAIN="A plastic-core tire cannot be steelbelted, radial or off-road.";
// The first option a tire type refuses, for a tire's price and a tire type change. A design reports every refusal
// together, so construction() below repeats these three checks one by one: change both.
export const tireOptionRefusal=({tire,steelbelt=false,radial=false,offroad=false,slick=false,snowTire=false})=>
  slick&&snowTire?SNOW_NOT_SLICK:radial&&offroad?"Radial and off-road tire options cannot be combined.":slick&&(radial||offroad)?SLICK_ALONE:tire===PLASTIC_CORE&&(steelbelt||radial||offroad)?PLASTIC_CORE_PLAIN:"";
export function wheelProfile({tire,steelbelt,radial,offroad,slick,snowTire,tireFireproof},small,truck,{ruleset=CLASSIC_RULESET}={}) {
  if(isDeluxeRuleset(ruleset)) {
    if(truck&&isDeluxeTruckTire(tire)) {
      const [cost,weight,dp]=DELUXE_TRUCK_TIRES[tire];
      return {cost,weight,dp};
    }
    if(!truck&&deluxeCarTireAllowed({tire,steelbelt,radial,offroad,slick,snowTire,tireFireproof})) {
      const profile=deluxeCarTireProfile({tire,steelbelt,radial,offroad,slick,snowTire,tireFireproof},{small});
      return {cost:profile.cost,weight:profile.weight,dp:profile.dp};
    }
  }
  choice(tire,Object.keys(truck?TRUCK_TIRES:TIRES),"tire");
  let [cost,weight,dp]=(truck?TRUCK_TIRES:TIRES)[tire];
  if(small)weight/=2;
  if(steelbelt){cost*=1.5;weight*=1.5;dp=Math.floor(dp*1.25);}
  if(radial){cost*=2.5;weight*=1.2;dp--;}
  if(offroad){cost*=1.2;weight+=small?2.5:5;}
  if(slick){cost*=SLICK.cost;weight*=SLICK.weight;dp+=SLICK.dp;}
  if(tireFireproof)cost*=2;
  if(snowTire)cost+=snowTireCost(offroad);
  return {cost:Math.round(cost*100)/100,weight:Math.round(weight*100)/100,dp};
}
export const FACINGS = BASE_FACINGS;
// Compendium 1990 p. 90: passenger bunks go only in a van or a larger vehicle (including tractors and enclosed or dump trailers).
export const BUNK_BODIES = Object.freeze(["van", ...(BUSES_OFFERED ? Object.keys(BUS_BODIES) : []), ...Object.keys(TRUCK_CABS), ...(RIGS_OFFERED ? [...Object.keys(TRACTOR_BODIES), ...Object.keys(SEMI_TRAILERS).filter(body => !isSemiFlatbed(body))] : [])]);

// The built chassis and suspension, and (issue #23; Sacha, 2026-12-23) the built sidecar frame and sidecar
// suspension, which after the first build change only through a paid campaign job that updates this record in the
// same write. A record from before the sidecar was recorded (no sidecarRecorded) adopts the current sidecar.
export const SIDECAR_LOCKED="After the first build, the sidecar frame, its suspension and its side change only through a paid campaign purchase, removal or upgrade.";
export const builtSidecar=design=>({sidecar:design.sidecar??"",sidecarSuspension:design.sidecar?(design.sidecarSuspension||"light"):""});
// Sacha, 2026-12-24: the sidecar's side (left or right) locks with its frame and suspension. A record from before
// this (no sidecarSideRecorded) adopts the current side.
export const builtSidecarSide=design=>design.sidecar?(design.sidecarSide||"right"):"";
// Sacha, 2026-12-24: the body, the wheel count and the reversed-trike layout are locked after the first build too.
// p. 52 fixes the chassis and suspension; p. 49 prices six wheels and p. 54 prices a reversed trike as chassis
// options, so they are chassis choices; and changing the body means building a different vehicle. The wheel count is
// the design's, or its body family's default. A record from before this (no bodyRecorded) adopts the current values.
export const SPIKE_PLATE_BODY_REFUSAL="A spike plate cannot be fitted under a cycle, a light trike, a reversed trike or a subcompact.";
export const SPIKE_PLATE_MOUNT_REFUSAL="A spike plate is mounted on the underbody.";
export const BODY_LOCKED="After the first build, the body, the wheel count and the reversed-trike layout cannot be changed on this vehicle; like the chassis, they are part of the original design.";
export function checkBuiltBody(design,record) {
  if(!record?.bodyRecorded)return;
  const now=builtBody(design);
  if(now.body!==(record.body??"")||now.wheels!==Number(record.wheels)||now.reversed!==Boolean(record.reversed))throw new Error(BODY_LOCKED);
}
export const builtBody=design=>{const body=String(design.body??"");return {body,wheels:isHelicopterBody(body)?(design.retractableLandingGear?3:0):isWaterBody(body)||isHoverBody(body)?0:Number(design.wheels)||(isSemiTrailer(body)?semiTrailerWheels(design.trailerFrontWheels??0):isBusBody(body)||isTruckCab(body)||isTractorBody(body)?OVERSIZED_WHEELS:body.startsWith("cycle")?2:body.startsWith("trike")?3:4),reversed:Boolean(design.reversed)};};
export const TRUCK_BED_LOCKED="After the first build, a truck's load bed, cab back doors and open-bed armored box cannot be changed on this vehicle; they are part of the original design.";
export const builtTruck=design=>isTruckCab(design?.body)?{bed:String(design.bed??""),cabDoors:Boolean(design.cabDoors),bedBox:Boolean(design.bedBox)}:{bed:"",cabDoors:false,bedBox:false};
// Classic p. 51: the driver sits on the left or the right, said when the vehicle is built (Sacha, 2026-12-25, #34). No
// rule reads the side. A cycle's driver sits astride, so it has none. A vehicle built before this
// is left-seated, and that is fixed too: a build record without a side holds the left.
export const DRIVER_SIDE_LOCKED="After the first build, the side the driver sits on cannot be changed on this vehicle; it is chosen when the vehicle is built.";
export const builtDriverSide=design=>String(design.body??"").startsWith("cycle")?"":(design.driverSide||"left");
// The side a built vehicle is fixed to.
export const fixedDriverSide=(design,record={})=>record.driverSideRecorded?(record.driverSide??""):builtDriverSide({body:design.body});
function driverSideRecord(design,record) {
  const driverSide=fixedDriverSide(design,record);
  if(builtDriverSide(design)!==driverSide)throw new Error(DRIVER_SIDE_LOCKED);
  return {driverSideRecorded:true,driverSide};
}
export function originalConstruction(design,record={},legacy=false) {
  if(record.chassis||record.suspension) {
    if(design.chassis!==record.chassis||design.suspension!==record.suspension)throw new Error("The original chassis and suspension cannot be changed on this vehicle.");
    if(Boolean(record.windShell)!==Boolean(design.windShell)||(record.windShellArmor??0)!==(design.windShellArmor??0))throw new Error("The original wind shell and its armor cannot be changed after construction.");
    let next={...record};
    if(!record.sidecarRecorded)next={...next,sidecarRecorded:true,...builtSidecar(design)};
    else {
      const now=builtSidecar(design);
      if(now.sidecar!==(record.sidecar??"")||now.sidecarSuspension!==(record.sidecarSuspension??""))throw new Error(SIDECAR_LOCKED);
    }
    if(!record.sidecarSideRecorded)next={...next,sidecarSideRecorded:true,sidecarSide:builtSidecarSide(design)};
    else if(builtSidecarSide(design)!==(record.sidecarSide??""))throw new Error(SIDECAR_LOCKED);
    // A vehicle built before these options existed has neither; one built since keeps what it was built with.
    {
      const now=builtShape(design);
      if(now.streamlined!==Boolean(record.streamlined)||now.sloped!==Boolean(record.sloped))throw new Error(SHAPE_LOCKED);
      if(!record.shapeRecorded)next={...next,shapeRecorded:true,...now};
    }
    {
      const now=builtFrame(design);
      if((now.cabExtension??0)!==(record.cabExtension??0))throw new Error("The pickup cab size is fixed at the first build.");
      if(now.lightFrame!==Boolean(record.lightFrame))throw new Error(FRAME_LOCKED);
      if(!record.frameRecorded)next={...next,frameRecorded:true,...now};
    }
    {
      const now=builtBoosters(design);
      if(now.platinumCatalysts!==Boolean(record.platinumCatalysts)||now.superconductors!==Boolean(record.superconductors))throw new Error(BOOSTERS_LOCKED);
      if(!record.boostersRecorded)next={...next,boostersRecorded:true,...now};
    }
    {
      const now=builtCells(design);
      if(now.extraCells!==Boolean(record.extraCells))throw new Error(CELLS_LOCKED);
      if(!record.cellsRecorded)next={...next,cellsRecorded:true,...now};
    }
    {
      const now=builtHighOutput(design);
      if(now.highOutputCells!==Boolean(record.highOutputCells))throw new Error(HIGH_OUTPUT_LOCKED);
      if(!record.highOutputRecorded)next={...next,highOutputRecorded:true,...now};
    }
    if(!record.bodyRecorded)next={...next,bodyRecorded:true,...builtBody(design)};
    else checkBuiltBody(design,record);
    if(isTruckCab(design.body)||record.truckRecorded) {
      const now=builtTruck(design);
      if(record.truckRecorded&&(now.bed!==(record.bed??"")||now.cabDoors!==Boolean(record.cabDoors)||now.bedBox!==Boolean(record.bedBox)))throw new Error(TRUCK_BED_LOCKED);
      if(!record.truckRecorded)next={...next,truckRecorded:true,...now};
    }
    if(hasRigOptions(design)||record.rigRecorded) {
      const changed=rigRecordChanged(design,record);
      if(record.rigRecorded&&changed)throw new Error(RIG_LOCKED);
      if(!record.rigRecorded) {
        if(!isTractorBody(design.body)&&!isSemiTrailer(design.body)&&changed)throw new Error(RIG_LOCKED);
        next={...next,rigRecorded:true,...builtRig(design)};
      }
    }
    if(isWaterBody(design.body)||record.boatRecorded) {
      const now=builtBoat(design);
      if(record.boatRecorded&&(now.boatTop!==(record.boatTop??"none")||now.boatDeck!==Boolean(record.boatDeck)||now.jetDrive!==Boolean(record.jetDrive)||now.hydrofoils!==Boolean(record.hydrofoils)||now.metalHydrofoils!==Boolean(record.metalHydrofoils)||now.twinHull!==Boolean(record.twinHull)||Boolean(now.externalKeel)!==Boolean(record.externalKeel)||now.weightedKeel!==Boolean(record.weightedKeel)))throw new Error(BOAT_LOCKED);
      if(!record.boatRecorded)next={...next,boatRecorded:true,...now};
    }
    if(isHoverBody(design.body)||record.hoverRecorded) {
      const now=builtHovercraft(design);
      const sameSkirts=JSON.stringify(Object.entries(now.skirts).sort())===JSON.stringify(Object.entries(record.skirts??{}).sort());
      if(record.hoverRecorded&&(now.thrustFans!==Number(record.thrustFans??3)||now.turbofans!==Boolean(record.turbofans)||now.skirtType!==(record.skirtType??"standard")||!sameSkirts||now.skirtFireproof!==Boolean(record.skirtFireproof)||now.verticalStabilizer!==Boolean(record.verticalStabilizer)))throw new Error(HOVER_LOCKED);
      if(!record.hoverRecorded)next={...next,hoverRecorded:true,...now};
    }
    if(isHelicopterBody(design.body)||Boolean(design.grasshopper)||record.heliRecorded) {
      const now=builtHelicopter(design);
      const changed=now.stowaway!==Boolean(record.stowaway)||now.cacr!==Boolean(record.cacr)||now.extraMainBlades!==Number(record.extraMainBlades??0)||now.extraTailBlades!==Number(record.extraTailBlades??0)||now.improvedTail!==Boolean(record.improvedTail)||(now.weaponWingSize??0)!==(record.weaponWingSize??0)||(now.wingArmor??0)!==(record.wingArmor??0)||now.maneuverFoils!==Number(record.maneuverFoils??0)||now.pontoons!==Boolean(record.pontoons)||now.retractableLandingGear!==Boolean(record.retractableLandingGear)||now.grasshopper!==Boolean(record.grasshopper);
      if(record.heliRecorded&&changed)throw new Error(HELICOPTER_LOCKED);
      if(!record.heliRecorded) {
        if(!isHelicopterBody(design.body)&&changed)throw new Error(HELICOPTER_LOCKED);
        next={...next,heliRecorded:true,...now};
      }
    }
    return {...next,...driverSideRecord(design,record)};
  }
  return {...(design.windShell?{windShell:true,windShellArmor:design.windShellArmor??0}:{}),chassis:design.chassis,suspension:design.suspension,origin:legacy?"legacy-current":"first-build",sidecarRecorded:true,...builtSidecar(design),sidecarSideRecorded:true,sidecarSide:builtSidecarSide(design),bodyRecorded:true,...builtBody(design),shapeRecorded:true,...builtShape(design),boostersRecorded:true,...builtBoosters(design),cellsRecorded:true,...builtCells(design),highOutputRecorded:true,...builtHighOutput(design),frameRecorded:true,...builtFrame(design),...(isTruckCab(design.body)?{truckRecorded:true,...builtTruck(design)}:{}),...(hasRigOptions(design)?{rigRecorded:true,...builtRig(design)}:{}),...(isWaterBody(design.body)?{boatRecorded:true,...builtBoat(design)}:{}),...(isHoverBody(design.body)?{hoverRecorded:true,...builtHovercraft(design)}:{}),...(isHelicopterBody(design.body)||Boolean(design.grasshopper)?{heliRecorded:true,...builtHelicopter(design)}:{}),...(legacy?driverSideRecord(design):{driverSideRecorded:true,driverSide:builtDriverSide(design)})};
}

// Sacha, 2026-12-23: once a vehicle is built, its power unit type changes only by
// buying and installing a unit of the new type (Classic pp. 41, 49, 52), never by
// editing the design. `recorded` is the type it was built or refitted with (none
// on a vehicle built before this was recorded: its design's type is adopted).
export const PLANT_TYPE_LOCKED="The power unit type changes only by buying a power unit of the new type; set the design's power unit back to the installed one.";
export function installedPlantType(design,recorded="") {
  if(recorded&&design.plant!==recorded)throw new Error(PLANT_TYPE_LOCKED);
  return recorded||design.plant;
}

export function performance(power, weight) {
  nonnegative(power, "Power factors"); finite(weight, "Weight", { min: Number.EPSILON });
  return { acceleration: power < weight / 3 ? 0 : power < weight / 2 ? 5 : power < weight ? 10 : 15, topSpeed: Math.floor((360 * power / (power + weight)) / 2.5) * 2.5 };
}

// The weapon space on each facing of the main vehicle, as construction counts it.
export function weaponSpacesByFacing(items) {
  const result = {};
  for (const item of items) {
    const data = item.system ?? item;
    if ((item.type !== "weapon" && !booster(item)) || data.location === "cargo" || data.onSidecar || podded(item)) continue;
    const face = data.mount ?? "front";
    result[face] = (result[face] ?? 0) + ((Number(data.spaces) || 0) + installedCover(data).space) * (data.quantity ?? 1);
  }
  return result;
}

// Classic p. 51: a cycle seats one passenger behind its driver, who adds weight but takes no space.
export const CYCLE_PILLION = 1;

// Helicopters and grasshopper conversions stay gated behind HELICOPTERS_OFFERED unless helicopter bodies are registered.
const helicoptersAvailable = () => HELICOPTERS_OFFERED || Object.keys(HELICOPTER_BODIES).some(b => Object.hasOwn(BODIES, b));

// Reserve a normal turret position for an imitation, including all the
// ordinary roof conflicts. Never use that projection for firing or repairs.
function reserveFakeTurrets(items,body,conversion,errors) {
  const data=item=>item.system??item;
  const fake=item=>data(item).kind==="fakeTurret"&&data(item).location!=="cargo";
  if(!items.some(fake))return items;
  return items.map(item=>{
    if(!fake(item))return item;
    const part=data(item),place=turretPlace(part);
    if(!coverFamily(vehicleFamily(body))||!bodyTurretCapacity(body,conversion)||part.onSidecar||!isTurretMount(part.mount)||
       (part.quantity??1)!==1||part.manned||part.popUp||part.universal||part.rocketPlatform||part.capacity>0)
      errors.push("A fake turret needs one ordinary turret position on a land vehicle.");
    if(isTurretMount(part.mount)&&items.some(other=>other!==item&&data(other).kind!=="fakeWeapon"&&!data(other).onSidecar&&
      data(other).location!=="cargo"&&data(other).mount===place))
      errors.push("A fake turret takes only fake weapons.");
    return {type:"component",id:item.id??item._id,system:{...part,kind:"turret",capacity:0}};
  });
}

// A draft can change body with the shell controls still filled in. Keep the
// totals and validation visible so the owner can clear the incompatible fit.
// Catalog from Hell p. 71. Modify the frame before chassis, shaping and armor.
export function designBody({body,cabExtension=0}) {
  const row=BODIES[body];
  if(body!=="pickup"||!cabExtension)return row;
  const [cost,weight,load,inside,cargo,price,pounds]=row;
  return cabExtension===1?[cost+1000,weight+100,load,inside+1,cargo-1,price,pounds]
    :[cost+1500,weight+250,load,inside+2,cargo-2,24,12];
}

import {craftRefusal} from "./craft-equipment.mjs";
export function construction(options) {
  if ((options.windShell || options.windShellArmor) && !options.body?.startsWith("cycle")) {
    const stats = vehicleConstruction({...options,windShell:false,windShellArmor:0});
    return {...stats,valid:false,errors:[...stats.errors,"Only a cycle can carry a wind shell."]};
  }
  const {fittings,errors}=sharedHardware(options.items??[]);
  const fittedCraft=(options.items??[]).map(i=>i.system??i).filter(d=>d.location!=="cargo");
  if(fittedCraft.filter(d=>d.kind==="amphibiousMod").reduce((n,d)=>n+(d.quantity??1),0)>1)errors.push("Only one amphibious hull fits.");
  for(const item of options.items??[]) {
    const data=item.system??item;
    if(data.location==="cargo")continue;
    // Existing personal watercraft could carry these items before the catalogue
    // had host filters. Keep counting the original load, never a new fitting.
    if(isWatercraftFrame(options.body)&&["bilgePump","depthFinder","lifeRaft","seaAnchor","sonar"].includes(data.kind)&&
      options.mountedWatercraftGear?.some(part=>part.id&&part.id===(item._id??item.id)&&part.kind===data.kind&&part.quantity>=(data.quantity??1)))continue;
    const reason=craftRefusal(data,{...options,body:options.body??"midsize"});
    if(reason)errors.push(reason);
  }
  if(options.cabExtension && (options.body!=="pickup"||![1,2].includes(options.cabExtension)))errors.push("Choose a one- or two-space extension on a pickup.");
  // Keep the gun's own price unchanged. It identifies the ammunition
  // family, linked weapons and dedicated aiming aids.
  for(const item of options.items??[]) {
    const data=item.system??item;
    if(!data.silencer||data.personal)continue;
    const cost=suppressorPrice(data);
    if(!cost)errors.push("Vehicle suppressors fit only machine guns and rotary machine guns.");
    else fittings.push({type:"component",system:{kind:"suppressor",location:data.location??"equipment",spaces:0,weight:0,cost:cost*(data.quantity??1)}});
  }
  const mount=pintleHardware(options.items??[]);
  if(mount.fittings.length&&!coverFamily(vehicleFamily(options.body??"midsize")))errors.push("A standing mount requires a land vehicle with a crew opening.");
  fittings.push(...mount.fittings);
  errors.push(...mount.errors);
  const body=options.body??"midsize";
  const reserves=(options.items??[]).filter(reserveItem).map(item=>item.system??item);
  if(reserves.length&&(isGasEngine(options.plant)||isCarTrailer(body)||isSemiTrailer(body)))
    errors.push("The electric laser reserve requires an electric power plant.");
  if(reserves.some(data=>data.location==="cargo"||data.onSidecar||(data.quantity??1)!==1))
    errors.push("Fit each laser reserve separately beside the main power plant.");
  if((options.items??[]).some(item=>(item.system??item).kind==="torpedoDecoy"&&(item.system??item).location!=="cargo"&&
    (vehicleFamily(body)!=="boat"||(item.system??item).mount!=="rear")))errors.push("Fit a floating decoy at a boat's stern.");
  errors.push(...laserTurretErrors(options.items??[],body,{turretSidecar:Boolean(turretFrame(options.sidecar))}));
  errors.push(...secondDriverErrors(options.items??[],options));
  errors.push(...secondPlantErrors(options.items??[],{...options,body,cargoSpaces:BODIES[body]?.[4]??0,capacitors:capacitorsFitted(options.items??[])}));
  errors.push(...bombLoad(body,options.items??[]).errors);
  errors.push(...chuteErrors(options),...foilErrors(body,options.items??[]));
  errors.push(...crewSealErrors(options.items??[],body));
  errors.push(...validateLowTechMounts({body,armor:options.armor,metal:options.metal,items:options.items??[]}));
  if(options.lowTech===true)errors.push(...lowTechVehicleErrors(options,options.items??[]));
  // Check installed and stowed bunks before dispatching to the separate vehicle families.
  if(!BUNK_BODIES.includes(body)&&(options.items??[]).some(item=>(item.system??item).kind==="bunk"))
    errors.push("Passenger bunks fit only a van or a larger vehicle.");
  const items=reserveFakeTurrets(options.items??[],body,options.trailerConversion,errors);
  const stats=vehicleConstruction({...options,items:fittings.length?[...items,...fittings]:items});
  if (options.items?.some(booster)&&(isHelicopterBody(body)||isWaterBody(body)||isHoverBody(body)||isCarTrailer(body)||isSemiTrailer(body)))
    return {...stats,valid:false,errors:[...stats.errors,...errors,"Booster controls require a powered land vehicle."]};
  if(errors.length)return {...stats,valid:false,errors:[...stats.errors,...errors]};
  const installed=(options.items??[]).map(item=>item.system??item).filter(data=>data.location!=="cargo");
  if((!isBoatHull(options.body)&&(options.externalKeel||installed.some(data=>["propSilencer","depthCharge"].includes(data.kind)||data.naval?.type&&(!isHelicopterBody(options.body)||data.naval.wireGuided)||data.naval?.blueGreen)))||
     (!isHelicopterBody(options.body)&&(options.weaponWingSize||options.wingArmor||installed.some(data=>data.wingSide||data.kind==="rotorCamera"))))
    return {...stats,valid:false,errors:[...stats.errors,"Fit the accessory on its own boat or helicopter body."]};
  if((isHelicopterBody(options.body)||isWaterBody(options.body)||isHoverBody(options.body))&&installed.some(isCoat))
    return {...stats,valid:false,errors:[...stats.errors,...coatErrors(options,options.items??[])]};
  if (!coverFamily(vehicleFamily(options.body??"midsize")) && options.items?.some(item=>(item.system??item).weaponCover&&(item.system??item).location!=="cargo"))
    return {...stats,valid:false,errors:[...stats.errors,"Weapon concealment requires a land vehicle."]};
  return stats;
}

function vehicleConstruction({ ruleset = CLASSIC_RULESET, lowTech = false, secondPlantRunning = "", cabExtension = 0, camperShell = false, bed = "", cabDoors = false, bedBox = false, bedBoxArmor = {}, bedBoxMetal = {}, trailerConversion = "", hitch = "", hitchRelease = "", hitchArmor = 0, towedWeight = 0, towedTireMismatch = false, trailerFrontWheels = 0, kingpin = "standard", fifthWheelGuard = 0, sleeperAreas = 0, wheelRamps = false, assaultRamp = false, emergencyPlate = false, windjammer = false, windjammerArmor = 0, windjammerRetract = false, coupledRig = false, boatTop = "none", boatDeck = false, propellers = null, jetDrive = false, hydrofoils = false, metalHydrofoils = false, twinHull = false, externalKeel = false, weightedKeel = false, oars = 0, thrustFans = 3, turbofans = false, skirtType = "standard", skirts = null, skirtFireproof = false, skirtGuards = [], fanArmor = [], fanArmorType = "plastic", verticalStabilizer = false, stowaway = false, cacr = false, extraMainBlades = 0, extraTailBlades = 0, improvedTail = false, weaponWingSize = 0, wingArmor = 0, maneuverFoils = 0, pontoons = false, retractableLandingGear = false, mainRotorArmor = 0, tailRotorArmor = 0, grasshopper = false, body = "midsize", chassis = "standard", suspension = "heavy", plant, enginePosition = "rear", tire = "resistant", rearTires, wheelTires=[], wheels, armor = {}, armorType = "plastic", metal = {}, metalFinish = "plain", crew = 1, gunners = 0, passengers = 0, luxuryPassengers = 0, tripodOperators = 0, mountedSpaces = {}, mountedAero = {}, mountedCutterRamplate = false, items = [], budget = 0, steelbelt = false, radial = false, offroad = false, slick = false, snowTire = false, tireFireproof = false, reversed = false, windShell = false, windShellArmor = 0, windShellState = {}, streamlined = false, sloped = false, lightFrame = false, platinumCatalysts = false, superconductors = false, extraCells = false, highOutputCells = false, sidecar = "", sidecarSide = "right", sidecarSuspension = "light", sidecarArmorType = "plastic", sidecarMetalFinish = "plain", sidecarArmor = {}, sidecarMetal = {}, sidecarPassenger = false, sidecarAttached = true, conditions={}, speed=0, engineMods = [] }) {
  const deluxe = isDeluxeRuleset(ruleset);
  choice(body, Object.keys(BODIES), "body");
  if (isHelicopterBody(body)) {
    const heliPlant = plant === undefined ? helicopterDefaultPlant(body) : plant;
    return helicopterConstruction({
      ruleset, body, plant: heliPlant, stowaway, cacr, extraMainBlades, extraTailBlades, improvedTail, weaponWingSize, wingArmor, maneuverFoils,
      pontoons, retractableLandingGear, mainRotorArmor, tailRotorArmor, armor, armorType, metal, metalFinish,
      crew, gunners, passengers, items, budget
    });
  }
  const shellDesign = {body,sidecar,windShell,windShellArmor,windShellState};
  if (isWaterBody(body)) {
    const waterPlant = plant === undefined ? (grasshopper ? "heliMini" : isWatercraftFrame(body) ? "boatMini" : "boatMedium") : plant;
    const waterResult = waterConstruction({
      body, plant: waterPlant, engineMods, boatTop, boatDeck, propellers, jetDrive, hydrofoils, metalHydrofoils, twinHull, externalKeel, weightedKeel, oars,
      grasshopper, cacr, extraMainBlades, extraTailBlades, retractableLandingGear,
      armor, armorType, metal, metalFinish, crew, gunners, passengers, items, budget, streamlined, sloped
    });
    return deluxe ? {...waterResult, valid: false, errors: [...waterResult.errors, `Body "${body}" is not available in Original (Deluxe 1985).`]} : waterResult;
  }
  if (isHoverBody(body)) {
    const hoverPlant = plant === undefined ? (grasshopper ? "heliMini" : hoverDefaultPlant(body)) : plant;
    const hoverResult = hoverConstruction({
      body, plant: hoverPlant, engineMods, thrustFans, turbofans, skirtType, skirts, skirtFireproof, skirtGuards, fanArmor, fanArmorType, verticalStabilizer,
      grasshopper, cacr, extraMainBlades, extraTailBlades, retractableLandingGear,
      armor, armorType, metal, metalFinish, crew, gunners, passengers, items, budget, streamlined, sloped
    });
    return deluxe ? {...hoverResult, valid: false, errors: [...hoverResult.errors, `Body "${body}" is not available in Original (Deluxe 1985).`]} : hoverResult;
  }
  plant ??= "car3";
  const boatPlant = isBoatPlant(plant);
  const heliPlant = isHelicopterPlant(plant);
  // Car trailers (Compendium 1990 pp. 58-59) and 40-foot semi/full trailers (p. 63): unpowered towed bodies.
  const smallTrailer = isCarTrailer(body), semiTrailer = isSemiTrailer(body), carTrailer = smallTrailer || semiTrailer;
  // A bus (pp. 60-61, 64), ten-wheel truck (pp. 60-62) or tractor (p. 62) runs on ten truck tires and a truck plant.
  const bus = isBusBody(body);
  const truck = isTruckCab(body), tractor = isTractorBody(body), oversized = bus || truck || tractor, truckTires = oversized || semiTrailer;
  // A plant of the wrong kind for the body is listed as a problem below, so a record that names one can still be
  // opened and put right; a name no table holds is refused.
  const truckPlant = isTruckPlant(plant);
  if(!carTrailer && !truckPlant && !boatPlant && !heliPlant && !isPlantKey(plant)) choice(plant, Object.keys(oversized ? TRUCK_PLANTS : PLANTS), oversized ? "truck plant" : "plant");
  choice(tire, Object.keys(truckTires ? TRUCK_TIRES : TIRES), truckTires ? "truck tire" : "tire");
  choice(chassis, ["light", "standard", "heavy", "extraHeavy"], "chassis"); choice(suspension, ["light", "improved", "heavy", "offroad"], "suspension"); choice(armorType, Object.keys(ARMOR), "armor type"); choice(enginePosition || "rear", ENGINE_POSITIONS, "engine position");
  [crew, gunners, passengers, luxuryPassengers, tripodOperators].forEach(value => finite(value, "Crew count", { min: 0, integer: true }));
  finite(sleeperAreas, "Sleeper areas", { min: 0, integer: true });
  nonnegative(towedWeight, "Towed trailer weight");
  if (tripodOperators > gunners) throw new Error("Count each vehicle tripod operator among the vehicle's gunners.");
  const cycle = body.startsWith("cycle"), trike = body.startsWith("trike"), small = cycle || trike;
  wheels ??= smallTrailer ? trailerWheels(body) : semiTrailer ? semiTrailerWheels(trailerFrontWheels) : oversized ? OVERSIZED_WHEELS : cycle ? 2 : trike ? 3 : 4;
  finite(wheels, "Wheels", { min: 2, max: 12, integer: true }); nonnegative(budget, "Budget");
  const trailerConv = smallTrailer ? trailerConversionStats(body, trailerConversion, {ruleset}) : null;
  const [rawCost, rawWeight, load, rawSpaces, bodyCargo, armorCost, armorWeight] = designBody({body,cabExtension});
  // A shell leaves the pickup's existing frame, suspension and chassis intact.
  const converted=camperShell&&body==="camper";
  const baseCost = converted ? BODIES.pickup[0] : trailerConv ? trailerConv.cost : rawCost;
  const baseWeight = converted ? BODIES.pickup[1] : trailerConv ? trailerConv.weight : rawWeight;
  const effectiveLoad = trailerConv?.load ?? load;
  const bodySpaces = trailerConv ? trailerConv.spaces : rawSpaces;
  // Streamlining and sloped armor take interior space, the cargo area's worked out separately (Compendium 1990 p. 51).
  // A truck's cargo area is its bed, which the cab's shape does not change.
  const [costFactor, weightFactor] = ARMOR[armorType];
  // Metal's cost factor carries its finish (p. 49: a laser-reflective finish adds 10%, no weight).
  const [metalCost] = metalFactors(metalFinish);
  const bedSums = truck ? truckBedSums({bed, armor, metal}, {factors: [costFactor, weightFactor], metalCost}) : null;
  const boxSums = truck ? openBedBoxSums({bed, bedBox, armor: bedBoxArmor, metal: bedBoxMetal}, {factors: [costFactor, weightFactor], metalCost}) : isSemiFlatbed(body) ? semiFlatbedBoxSums({body, bedBox, armor: bedBoxArmor, metal: bedBoxMetal}, {factors: [costFactor, weightFactor], metalCost}) : smallTrailer ? flatbedBoxSums({body, bedBox, armor: bedBoxArmor, metal: bedBoxMetal}, {factors: [costFactor, weightFactor], metalCost}) : null;
  const hitchSums = !carTrailer && !tractor ? hitchConstruction({hitch, hitchRelease, hitchArmor}, {factors: [costFactor, weightFactor], ruleset}) : null;
  const guardSums = fifthWheelGuardConstruction({body, fifthWheelGuard}, {factors: [costFactor, weightFactor], ruleset});
  const kingpinSums = kingpinConstruction({body, kingpin});
  const rampSums = rampsConstruction({body, wheelRamps, assaultRamp});
  const plateSums = emergencyPlateConstruction({body, trailerFrontWheels, emergencyPlate}, {ruleset});
  const hasSpoiler = items.some(item => (item.system ?? item).kind === "spoiler" && (item.system ?? item).location !== "cargo");
  const jammerSums = windjammerConstruction({body, windjammer, windjammerArmor, windjammerRetract, hasSpoiler}, {factors: [costFactor, weightFactor], ruleset});
  const spaces = shapedSpaces(bodySpaces, {streamlined, sloped}), cargoSpaces = truck ? bedSums.spaces : shapedSpaces(bodyCargo, {streamlined, sloped});
  // Sloping adds a tenth to the price of all armor, a reinforced ram face included; streamlining costs half the body's price.
  const slopeCost = sloped ? SLOPE_ARMOR_COST : 1;
  // A lightweight frame (p. 50) is taken first: the chassis and suspension prices are worked out from the dearer body.
  const frameCost = baseCost * (lightFrame ? LIGHT_FRAME_COST : 1), frameWeight = baseWeight * (lightFrame ? LIGHT_FRAME_WEIGHT : 1);
  // A combustion engine carries its modifications in its own price, weight, spaces and power (Compendium 1990 pp. 52-53).
  // An electric plant has none: modifications left in a design from an engine it no longer names are not read.
  // A truck engine goes in a bus and a car engine in anything else; the wrong kind is summed without an engine.
  const truckEngine=!carTrailer&&isTruckEngine(plant),gas=!carTrailer&&isGasEngine(plant)&&truckEngine===oversized,engine=gas?gasEngine(plant,engineMods):null;
  // A truck plant is rated by the heaviest vehicle it moves, not in power factors (p. 61).
  // A bus given another plant is summed without one, and a truck plant in another body gives no power.
  const plantLoad = !oversized || (tractor && !isTractorPlant(plant)) ? 0 : engine ? engine.load : truckPlant ? TRUCK_PLANTS[plant][4] : 0;
  const [barePlantCost, ownPlantWeight, ownPlantSpaces, ownPlantDP, barePower] = carTrailer?[0,0,0,0,0]:engine?[engine.cost,engine.weight,engine.spaces,engine.dp,engine.power]:truckPlant?[...TRUCK_PLANTS[plant].slice(0,4),0]:grasshopper&&heliPlant?[...HELICOPTER_PLANTS[plant]]:oversized||truckEngine||boatPlant||heliPlant?[0,0,0,0,0]:PLANTS[plant];
  // Platinum catalysts and superconductors (Compendium 1990 p. 51) add to an electric plant's price and power factors.
  // They do nothing for a combustion engine, which has its own list: a vehicle built with them and later given an engine keeps working.
  // Extra power cells (same page) add to an electric plant's price, weight, spaces, damage points and power units.
  const boosters = carTrailer || gas || oversized || heliPlant ? {} : {platinumCatalysts, superconductors, extraCells};
  // High-output cells (2036 Catalog p. 22) are for a cycle's or a trike's electric plant only.
  const highOutput = highOutputPlant(barePlantCost, {highOutputCells: !carTrailer && highOutputCells && !gas && !heliPlant && small});
  const celled = cellsPlant({weight:ownPlantWeight,spaces:ownPlantSpaces,dp:ownPlantDP},boosters);
  const plantWeight = celled.weight + highOutput.weight, plantSpaces = celled.spaces, plantOwnDP = celled.dp + highOutput.dp;
  // Each surge capacitor in an electric vehicle adds a damage point to its plant (p. 51).
  const capacitors = carTrailer ? 0 : capacitorsFitted(items), plantDP = plantOwnDP + (gas ? 0 : capacitors * CAPACITOR.plantDp);
  const plantCost = boostedPlantCost(barePlantCost, boosters) + highOutput.cost;
  // While the second plant runs (Deluxe 1985 p. 30), the vehicle has that plant's power factors, charge and damage points. What each of the two weighs and costs does not change.
  const second = secondPlantRunning ? PLANTS[secondPlantRunning] : null, power = second ? second[4] : boostedPower(barePower, boosters);
  const [loadMultiplier, chassisCost] = semiTrailer ? [1, 0] : {light:[0.9,-0.2],standard:[1,0],heavy:[1.1,0.5],extraHeavy:[1.2,1]}[chassis];
  const suspensionIndex = ["light", "improved", "heavy", "offroad"].indexOf(suspension);
  // A racing body's own suspension sets its handling class and is in its price. The design's suspension stays at
  // heavy (checked below), so nothing else reads an off-road or other suspension the body does not have.
  const racing = isRacingBody(body) ? RACING_BODIES[body] : null;
  const suspensionCost = carTrailer || racing || oversized ? 0 : (small ? [0,1,2,3] : [0,1,1.5,5])[suspensionIndex];
  // A bus has the one suspension its price includes, at handling class 1 (p. 64).
  // Dueltrack p. 14: low-tech cars/pickups/vans have base HC 1 (HC 0 for vans).
  const lowTechCar = lowTech && !small && !carTrailer && !oversized && !racing && !tractor;
  let handlingClass = lowTechCar ? lowTechBaseHandlingClass(body) : carTrailer ? 0 : tractor ? (coupledRig || towedWeight > 0 ? TRACTOR_COUPLED_HC : TRACTOR_SOLO_HC) : oversized ? OVERSIZED_HANDLING_CLASS : racing ? racing.handling : (small ? [0,1,2,2] : [1,2,3,2])[suspensionIndex] + (!deluxe && body === "subcompact" ? 1 : 0) + (reversed && trike ? 1 : 0);
  // A long body's ten places all count (module/rules/armor-locations.mjs). A truck's cab has six of its twelve; the
  // bed's are priced with the bed.
  const hullFacings = truck ? CAB_FACINGS : bodyFacings(body);
  const armorPoints = hullFacings.reduce((sum, face) => sum + finite(armor[face] ?? 0, "Armor", { min: 0, integer: true }), 0);
  const metalPoints = hullFacings.reduce((sum, face) => sum + finite(metal[face] ?? 0, "Metal armor", { min: 0, integer: true }), 0);
  const layout={body,wheels,tire,steelbelt,radial,offroad,slick,snowTire,tireFireproof,rearTires,wheelTires,trailerFrontWheels};
  const positions=new Set();
  for(const spec of wheelTires) {
    if(!Number.isInteger(spec.index)||spec.index<0||spec.index>=wheels||positions.has(spec.index)) {
      throw new Error("Each replacement must name a different wheel on the vehicle.");
    }
    positions.add(spec.index);
  }
  const specs=wheelSpecs(layout),wheelProfiles=specs.map((spec,index)=>wheelProfile(spec,isSmallWheel(body,index),truckTires,{ruleset}));
  const {cost:tireCost,weight:tireWeight,dp:tireDP}=wheelProfiles[0];
  const tireMismatch=carTrailer?trailerTireMismatch(specs):splitAxles(layout)&&(deluxe?deluxeAxleMismatch(specs):mismatchedAxle(specs));
  if(!carTrailer) {
    if(specs.every(spec=>spec.radial))handlingClass++;
    handlingClass+=slickHandlingBonus(specs);
    if(tireMismatch)handlingClass--;
    if(towedTireMismatch)handlingClass--;
    if(trike&&reversed)handlingClass=Math.min(3,handlingClass);
  }
  const lowTechMetal = lowTech ? lowTechAdditionalMetalUnit({cost: armorCost, weight: armorWeight}) : null;
  const bodyMetalWeight = lowTechMetal ? metalPoints * lowTechMetal.weight : metalPoints * armorWeight * 5;
  const bodyMetalCost = lowTechMetal ? metalPoints * lowTechMetal.cost : metalPoints * armorCost * metalCost;
  const bodyArmorWeight = deluxe ? Math.round(armorPoints * armorWeight * weightFactor) : armorPoints * armorWeight * weightFactor;
  const bodyArmorCost = deluxe ? Math.round(armorPoints * armorCost * costFactor) : armorPoints * armorCost * costFactor;
  const luxuryCount = bus ? luxuryPassengers : 0;
  let weight = frameWeight + plantWeight + wheelProfiles.reduce((sum,wheel)=>sum+wheel.weight,0) + bodyArmorWeight + bodyMetalWeight + 150 * crew + (bus ? BUS_PASSENGER_WEIGHT : 150) * passengers + luxuryCount * LUXURY_BUS_PASSENGER_WEIGHT + (truck ? bedSums.weight + bedSums.armorWeight + boxSums.armorWeight : 0) + (boxSums && !truck ? boxSums.armorWeight : 0) + (hitchSums ? hitchSums.weight : 0) + guardSums.weight + kingpinSums.weight + rampSums.weight + plateSums.weight + jammerSums.weight;
  let cost = frameCost * (1 + chassisCost + suspensionCost) + (reversed && trike ? baseCost * 0.5 : 0) + plantCost + wheelProfiles.reduce((sum,wheel)=>sum+wheel.cost,0) + (bodyArmorCost + bodyMetalCost) * slopeCost + (streamlined ? baseCost * STREAMLINE_COST : 0) + (wheels === 6 ? 100 : 0) + luxuryCount * LUXURY_BUS_PASSENGER_COST + (truck ? bedSums.cost + bedSums.armorCost + boxSums.armorCost : 0) + (boxSums && !truck ? boxSums.armorCost : 0) + (hitchSums ? hitchSums.cost : 0) + guardSums.cost + kingpinSums.cost + rampSums.cost + plateSums.cost + jammerSums.cost;
  const camperShellCost=converted?Math.round(500*costFactor):0;
  if(converted) {
    cost+=camperShellCost;
    weight+=200*weightFactor;
  }
  const shell = windShellBuild(shellDesign, ARMOR[armorType]);
  weight += shell.weight;
  cost += shell.cost;
  // A gunner's turret carries one gunner inside it (Compendium 1990 p. 82): that gunner takes no room in the body.
  // Dueltrack p. 14: in a low-tech campaign, gunners take 1 space each while drivers still take 2.
  const mannedTurret = items.map(item => item.system ?? item).find(data => data.kind === "turret" && data.manned === true && data.location !== "cargo");
  const crewSpaces = lowTech ? (crew - gunners) * 2 + gunners * LOW_TECH_GUNNER_SPACES : crew * 2;
  let usedSpaces = plantSpaces + crewSpaces + tripodOperators - (mannedTurret && gunners > 0 ? GUNNER_TURRET.gunnerSpaces : 0) + (isSleeperTractor(body) ? sleeperAreas * SLEEPER_AREA_SPACES : 0) + rampSums.spaces + plateSums.spaces + jammerSums.spaces;
  const mountSpaces = Object.fromEntries([...bodyFacings(body), ...TURRET_MOUNTS].map(mount => [mount,0]));
  let cargoUsed = 0;
  // Of that, what the weapons and the turret fixed to a truck's bed take, and the weapons' share of it.
  let bedFixed = 0, bedWeaponSpaces = 0, trailerWeaponSpaces = 0;
  // Cargo that fell off with a destroyed cargo rack is no longer on the vehicle (Catalog from Hell p. 79).
  items = items.filter(item => !droppedCargo(item));
  const sponsonLoad=new Map();
  const guardErrors=[],guardCorners=[];
  const sidecarItems = items.filter(item => Boolean((item.system ?? item).onSidecar) && (item.system ?? item).location !== "cargo");
  const mainItems = items.filter(item => !((item.system ?? item).onSidecar && (item.system ?? item).location !== "cargo"));
  // What is fixed to the power plant is armored with it (Compendium 1990 p. 85), so its space counts in the armor's price.
  let fittedGearCost = 0;
  const plantAttached = mainItems.map(item => item.system ?? item).filter(data => data.location !== "cargo" && (data.kind === "laserBattery" || data.requiresPlant)).reduce((total, data) => total + (Number(data.spaces) || 0) * (data.quantity ?? 1), 0);
  for (const item of mainItems) {
    const data = item.system ?? item;
    const count = finite(data.quantity ?? 1, "Quantity", { min: 1, integer: true });
    const ammo = finite(data.ammunition?.max ?? 0, "Loaded ammunition", { min: 0, integer: true });
    const magazines=data.magazines??[];
    const launcher = data.kind === "grenadeLauncher", autoLauncher = isAutoGrenadeLauncher(data);
    // A weapon mounted on a truck's bed takes the bed's space, with its magazines and its own armor (p. 61). So does
    // the turret that stands on the bed.
    // A weapon in the bed's turret rides in the turret, but its extra magazines are in the bed.
    const inBed = truck && data.location !== "cargo" && (item.type === "weapon" || data.kind === "sharedMagazine" ? isBedFacing(data.mount) || rearCorner(data.mount) || data.mount === BACK_TURRET : data.kind === "turret" && data.mount === BACK_TURRET);
    const take = amount => { if (inBed) { cargoUsed += amount; bedFixed += amount; if (item.type === "weapon") bedWeaponSpaces += amount; } else { usedSpaces += amount; if (carTrailer && item.type === "weapon" && !podded(item)) trailerWeaponSpaces += amount; } };
    let launcherFeeds = null;
    if (launcher) {
      try { launcherFeeds = grenadeLauncherFeeds(data); } catch (error) { guardErrors.push(error.message); }
    }
    for(const magazine of magazines) {
      const rounds=finite(magazine.ammunition.max,"Extra magazine capacity",{min:0,integer:true});
      if (launcher) {
        const feedRounds = launcherFeeds?.find(feed => feed.id === magazine.id)?.rounds ?? [];
        weight += (15 + grenadeRoundsWeight(feedRounds, rounds, {auto: autoLauncher})) * count;
        cost += (50 + grenadeRoundsCost(feedRounds, rounds, {auto: autoLauncher})) * count;
      } else {
        // A mixed load is priced and weighed round by round (Compendium 1990 p. 84); a round selector is $500 and 10 lb.
        nonnegative(data.ammoWeight??0,"Ammunition weight");nonnegative(data.ammoCost??0,"Ammunition cost");
        const load=roundsPrice(data,magazine.rounds,rounds),selector=magazine.roundSelector?ROUND_SELECTOR:{cost:0,weight:0};
        weight+=(15+load.weight+selector.weight)*count;
        cost+=(50+load.cost+selector.cost)*count;
      }
      // A packed spare and its attached magazines occupy the same cargo store.
      // Installed magazines still use interior space, including turret feeds.
      if(data.location==="cargo"){if(!onRack(item)&&!inCarrier(item))cargoUsed+=count;}else take(count);
    }
    if(data.location==="cargo"&&(data.ammoEjector||data.stabilized||data.protectedAmmo)) {
      const gear=retainedFittings(data);
      cost+=gear.cost*count; fittedGearCost+=gear.cost*count; weight+=gear.weight*count;
    } else if(data.ammoEjector||data.stabilized) {
      try {
        const gear=accessoryPrice(data);
        cost+=gear.cost; fittedGearCost+=gear.cost; weight+=gear.weight;
      } catch(error) {guardErrors.push(error.message);}
    }
    if(data.protectedAmmo&&data.location!=="cargo") {
      const pounds=storageWeight(data);
      if(pounds===null)guardErrors.push("Protected storage needs one installed volatile weapon with separately weighed ammunition.");
      else {
        cost+=PROTECTED_STORAGE.cost; fittedGearCost+=PROTECTED_STORAGE.cost; weight+=pounds;
        take(1);
        const face=data.mount??"front";
        if(bodyFacings(body).includes(face))mountSpaces[face]=(mountSpaces[face]??0)+1;
      }
    }
    if(data.magazineSwitch)cost+=250*count;
    const ramWeight = data.kind === "ramplate" ? (armor.front ?? 0) * armorWeight * weightFactor / 2 + (metal.front ?? 0) * armorWeight * 5 / 2 : 0;
    const ramCost = data.kind === "ramplate" ? 1.5 * ((armor.front ?? 0) * armorCost * costFactor + (metal.front ?? 0) * armorCost * metalCost) * slopeCost : 0;
    // A decoy face prices as five front armor points of the vehicle's material;
    // a front facing carrying only metal armor uses metal's cost/weight factors.
    const decoy=data.kind==="decoyRamplate",decoyFactors=decoy&&!(armor.front??0)&&(metal.front??0)>0?[metalCost,5]:[costFactor,weightFactor];
    const decoyWeight=decoy?5*armorWeight*decoyFactors[1]:0,decoyCost=decoy?5*armorCost*decoyFactors[0]:0;
    // Bumper spikes price as five armor points of the vehicle's material on
    // their own facing; a metal-only facing uses metal's factors.
    const spikes=data.kind==="bumperSpikes",spikeSide=data.mount??"front",spikeFactors=spikes&&!(armor[spikeSide]??0)&&(metal[spikeSide]??0)>0?[metalCost,5]:[costFactor,weightFactor];
    const spikeWeight=spikes?5*armorWeight*spikeFactors[1]:0,spikeCost=spikes?5*armorCost*spikeFactors[0]:0;
    // Body blades (p. 57) price as three plastic armor points of the body,
    // whatever armor the vehicle carries.
    const bladeWeight=data.kind==="bodyBlades"?3*armorWeight*ARMOR.plastic[1]:0,bladeCost=data.kind==="bodyBlades"?3*armorCost*ARMOR.plastic[0]:0;
    // A radar coat (Compendium 1990 p. 87) is priced and weighed from one point of its location's plastic armor; one
    // shot away weighs nothing.
    const coat=data.kind===COAT_KIND&&data.location!=="cargo"?coatBuild(body,data.mount??"front",{cost:armorCost,weight:armorWeight},(data.durability?.value??1)>0):{cost:0,weight:0};
    // Heavy-duty brakes (Compendium 1990 p. 89) are bought for every wheel.
    // Overdrive (p. 90) is bought the same way. A heavy-duty transmission (p. 89) costs what the body does with its chassis.
    const brakeCost=data.location==="cargo"||data.onSidecar?0:data.kind===HEAVY_BRAKES_KIND?heavyBrakesCost(wheels):data.kind===OVERDRIVE_KIND?overdriveCost(wheels):data.kind===TRANSMISSION_KIND?transmissionCost(frameCost,chassisCost):0;
    // Heavy-duty shock absorbers (p. 86) are bought for every tire: $400 and 5 lb each.
    const shocked=data.kind===HEAVY_SHOCKS_KIND&&data.location!=="cargo"&&!data.onSidecar,chained=tireChainsItem(data)&&data.location!=="cargo"&&!data.onSidecar,shockCost=(shocked?heavyShocksCost(wheels):0)+(chained?tireChainsCost(wheels,data.kind):0),shockWeight=(shocked?heavyShocksWeight(wheels):0)+(chained?tireChainsWeight(wheels,data.kind):0);
    const cageFacings=cycle?2:hullFacings.length,cageWeight=data.kind==="rollCage"?armorWeight*5*cageFacings:0,cageCost=data.kind==="rollCage"?150*cageFacings:0;
    let guard={weight:0,cost:0};
    if(data.kind==="wheelguard") {
      try{guard=wheelguardConstruction({body,reversed,wheels,armorType,metalFinish},data,ARMOR[armorType],{ruleset});}catch(error){guardErrors.push(error.message);}
      if(!deluxe&&(data.guardMetal?.max??0)>0&&metalPoints===0&&data.location!=="cargo")guardErrors.push("Metal wheel guards require metal armor on the vehicle.");
      if(data.location!=="cargo"){guardCorners.push(data.guardCorner);if(count!==1)guardErrors.push("Record each wheel guard as a separate item.");}
    }
    // An armored hub (Compendium 1990 p. 85) is priced and weighed by its points, in the vehicle's armor type.
    if(data.kind===HUB_KIND&&data.location!=="cargo") {
      try{const hub=hubConstruction({body,reversed,wheels,armorType,metalFinish},data,ARMOR[armorType]);guard={weight:guard.weight+hub.weight,cost:guard.cost+hub.cost};}catch(error){guardErrors.push(error.message);}
      if(isMetalHub(data)&&metalPoints===0)guardErrors.push("Metal hubs require metal armor on the vehicle.");
    }
    // A car-top carrier (Compendium 1990 p. 88) is priced and weighed by its size and its own armor.
    if(data.kind===CARRIER_KIND&&data.location!=="cargo") {
      try{const carrier=carrierConstruction(data);guard={weight:guard.weight+carrier.weight,cost:guard.cost+carrier.cost};}catch{/* reported with the other carrier errors */}
    }
    // A weapon pod (Compendium 1990 p. 83) is priced and weighed by its size and its own armor.
    if(data.kind===POD_KIND&&data.location!=="cargo") {
      try{const pod=podConstruction(data);guard={weight:guard.weight+pod.weight,cost:guard.cost+pod.cost};}catch{/* reported with the other pod errors */}
    }
    const aero=AERO_KINDS.includes(data.kind),aeroMat=aero?choice(data.armorType??"plastic",Object.keys(ARMOR),"Spoiler or air dam material"):"plastic",aeroFactors=aero?ARMOR[aeroMat]:[0,0];
    const deluxeAero=aero&&deluxe&&deluxeArmorTypeAllowed(aeroMat)?deluxeAeroCostWeight(aeroMat):null;
    const aeroCost=deluxeAero?deluxeAero.cost:25*armorCost*aeroFactors[0]*(data.aeroMetal?metalCost:1),aeroWeight=deluxeAero?deluxeAero.weight:10*armorWeight*aeroFactors[1]*(data.aeroMetal?5:1);
    const primaryRounds = launcher ? (launcherFeeds?.find(feed => feed.id === "")?.rounds ?? []) : null;
    nonnegative(data.ammoWeight ?? 0, "Ammunition weight"); nonnegative(data.ammoCost ?? 0, "Ammunition cost");
    const primaryLoad = launcher ? null : data.tripodLinked?.length ? tripodAmmoLoad(tripodMembers(data), {full: true}) : roundsPrice(data, data.rounds, ammo);
    const primarySelector = data.roundSelector && !launcher ? ROUND_SELECTOR : {cost: 0, weight: 0};
    const primaryAmmoWeight = (launcher ? grenadeRoundsWeight(primaryRounds, ammo, {auto: autoLauncher}) : primaryLoad.weight) + primarySelector.weight;
    const primaryAmmoCost = (launcher ? grenadeRoundsCost(primaryRounds, ammo, {auto: autoLauncher}) : primaryLoad.cost) + primarySelector.cost;
    let rarityExtraCost = 0;
    if (lowTech && item.type === "weapon" && data.location !== "cargo" && !data.personal) {
      const avail = lowTechWeaponAvailability(lowTechWeaponKey(item));
      if (!avail.available) guardErrors.push(`${item.name ?? data.kind} is not available in a low-tech campaign.`);
      else if (avail.costMultiplier > 1) rarityExtraCost = (nonnegative(data.cost ?? 0, "Equipment cost") + primaryAmmoCost) * (avail.costMultiplier - 1);
    }
    const deluxeActuator = deluxe && data.kind === "guardActuator" && data.location !== "cargo"
      ? deluxeRetractableWheelguardSpec(body, Array.isArray(data.guardMembers) ? Math.max(1, data.guardMembers.length) : 1)
      : null;
    const itemWeightBase = deluxeActuator?.allowed ? deluxeActuator.weight : nonnegative(data.weight ?? 0, "Equipment weight");
    const itemCostBase = deluxeActuator?.allowed ? deluxeActuator.cost : nonnegative(data.cost ?? 0, "Equipment cost");
    weight += (itemWeightBase + ramWeight + decoyWeight + spikeWeight + coat.weight + bladeWeight + cageWeight + shockWeight + aeroWeight + guard.weight + primaryAmmoWeight + frozenBodyWeight(data)) * count;
    cost += (itemCostBase + rarityExtraCost + ramCost + decoyCost + spikeCost + coat.cost + bladeCost + cageCost + brakeCost + shockCost + aeroCost + guard.cost + primaryAmmoCost) * count;
    const cover = item.type==="weapon" ? installedCover(data) : {cost:0,weight:0,space:0};
    cost += cover.cost * count;
    fittedGearCost += cover.cost * count;
    weight += cover.weight * count;
    const lowTechMount = item.type === "weapon" && data.location !== "cargo" ? mountedOnLowTechMount(items, item.id ?? item._id) : null;
    const baseItemSpace = lowTechMount?.kind === "ringMount"
      ? 0
      : lowTechMount?.kind === "articulatedMount" && data.personal
        ? mountedHandWeaponSpaces("articulatedMount", data.ge ?? 0)
        : deluxeActuator?.allowed
          ? deluxeActuator.spaces
          : data.kind==="convertibleTop"&&data.location!=="cargo"?convertibleSpaces(body,spaces):nonnegative(data.spaces ?? 0, "Equipment space");
    const space = (cover.space + baseItemSpace) * count;
    // Cargo hung on a cargo rack is outside the body: the rack has its own eight spaces.
    if (data.location === "cargo") { if (!onRack(item) && !inCarrier(item)) cargoUsed += space; }
    else if (data.location === CARGO_PLANT) cargoUsed += space;
    // A weapon in a pod is outside the body: it takes no interior space and none of a facing's share.
    // A turret's own item takes body space like any part; only a weapon inside a turret rides outside the body.
    else if(item.type==="weapon"&&data.sponson) {
      if(!rotatingGun(data))guardErrors.push("Use an installed, manually fired side or rear weapon for a side turret.");
      sponsonLoad.set(data.mount,(sponsonLoad.get(data.mount)??0)+space);
      mountSpaces[data.mount]=(mountSpaces[data.mount]??0)+magazines.length;
    }
    else if (!(item.type === "weapon" && isTurretMount(data.mount)) && !podded(item)) take(space);
    if ((item.type === "weapon"&&!data.sponson || booster(item)||data.kind==="sponson") && data.location !== "cargo" && !podded(item)) mountSpaces[data.mount ?? "front"] = (mountSpaces[data.mount ?? "front"] ?? 0) + space;
    // Component armor (Compendium 1990 p. 85): priced by the space of the part it protects, a weapon with its extra
    // magazines or the plant with what is fixed to it, and one space of its own.
    const takeShield=amount=>{
      if(item.type==="weapon"&&data.sponson)sponsonLoad.set(data.mount,(sponsonLoad.get(data.mount)??0)+amount);
      else if(item.type==="weapon"&&isTurretMount(data.mount))mountSpaces[data.mount]+=amount;
      else take(amount);
    };
    if (componentArmorFitted(data) && data.location !== "cargo") {
      // A linked set of identical weapons on one mount shares one armor: it is priced once, with the first weapon
      // of the set, by the set's total space, and takes one space.
      const set = componentArmorShared(items, item), own = entry => nonnegative((entry.system ?? entry).spaces ?? 0, "Equipment space") + ((entry.system ?? entry).magazines ?? []).length;
      if (!set || (set[0].id ?? set[0]._id) === (item.id ?? item._id)) {
        const shell = componentArmorBuild(componentArmorFitted(data), data.kind === "plant" ? plantSpaces + plantAttached : set ? set.reduce((total, entry) => total + own(entry), 0) : own(item));
        weight += shell.weight; cost += shell.cost; fittedGearCost += shell.cost;
        // A turret weapon's armor rides in the turret with it; any other takes room in the body.
        takeShield(shell.space);
      }
    }
    // Fire insulation (Compendium 1990 p. 86): priced by the space of the part it protects, and one space of its own.
    if (fireInsulated(data) && data.location !== "cargo") {
      const jacket = fireInsulationBuild(fireInsulationCovered(item, {plantSpaces}));
      weight += jacket.weight; cost += jacket.cost; fittedGearCost += jacket.cost;
      takeShield(jacket.space);
    }
  }
  // Automatic targeting (Compendium 1990 p. 87): $1,000 for each weapon or linked set connected, once for the vehicle
  // however many units it carries, with a sidecar's weapons counted.
  if(items.some(item=>(item.system??item).kind===ATAD_KIND&&(item.system??item).location!=="cargo")){const price=atadSensorCost(items);cost+=price;fittedGearCost+=price;}
  // Fuel tanks (Compendium 1990 p. 52): each is priced and weighed by its type and size, with a full fill; the
  // installed tanks share their space, none for the first 5 gallons and one for each 10 gallons or part after.
  const tankErrors=[];let tankGallons=0,tanks=0;
  for(const item of mainItems.filter(fuelTankItem)) {
    const data=item.system??item,record=data.gas;
    if(record===null||typeof record!=="object"||!Object.hasOwn(FUEL_TANKS,record.tank)||!Number.isSafeInteger(record.gallons)||record.gallons<1){tankErrors.push("A fuel tank needs a type and a whole number of gallons.");continue;}
    if((data.quantity??1)!==1)tankErrors.push("Record each fuel tank as a separate item.");
    const tank=fuelTank(record.tank,record.gallons);
    weight+=tank.weight+tank.fuelWeight;cost+=tank.cost+tank.fuelCost;
    if(data.location==="cargo")tankErrors.push("Install a fuel tank in the vehicle, not in cargo.");
    else{tankGallons+=record.gallons;tanks++;}
  }
  usedSpaces+=tankSpaces(tankGallons);
  // Classic p. 51: a passenger takes one space, in a cargo area while it has room and in the body otherwise. One
  // passenger rides behind a cycle's driver and takes none.
  // A bus passenger, with luggage and aisle, takes two spaces (Compendium 1990 p. 64).
  // Everyone riding in a truck's cab takes two spaces, as its crew do, and nobody rides in the bed.
  const seatedPassengers = Math.max(0, passengers - (cycle ? CYCLE_PILLION : 0)) * (bus ? BUS_PASSENGER_SPACES : truck || tractor || semiTrailer ? CREW_SPACES : 1) + luxuryCount * LUXURY_BUS_PASSENGER_SPACES;
  const cargoPassengers = truck ? 0 : Math.min(seatedPassengers, Math.max(0, Math.floor(cargoSpaces - cargoUsed + 1e-9)));
  cargoUsed += cargoPassengers;
  usedSpaces += seatedPassengers - cargoPassengers;
  // A reversed trike has one space fewer (p. 54).
  const usableSpaces = spaces - (reversed && trike ? 1 : 0);
  if(sidecarItems.some(item=>fuelTankItem(item)||(item.system??item).kind==="laserBattery"))tankErrors.push("Install fuel tanks and laser batteries in the main vehicle, not on a sidecar.");
  if (!lowTech && (body === "van" || (body === "pickup" && weight > 5500))) handlingClass--;
  const activeItems = sidecarAttached ? items : mainItems;
  handlingClass+=equipmentHandling(activeItems.map(item=>({system:item.system??item})),conditions,speed,{...shellDesign,...layout,suspension,reversed},{ruleset});
  if(deluxe&&!carTrailer)handlingClass=deluxeBuiltHandlingClass(handlingClass);
  cost += new Set(items.filter(item=>item.type==="weapon"&&(item.system??item).link).map(item=>(item.system??item).link)).size*50;
  if(items.some(item=>(item.system??item).weaponCover&&(item.system??item).location!=="cargo"&&!coverCandidate(item)))guardErrors.push("Fit concealment to one installed weapon that takes space.");
  const errors = [...shell.errors,...cornerErrors(items,body,bed),...guardErrors,...tankErrors,...(engine?.errors??[]),...guardSums.errors,...kingpinSums.errors,...rampSums.errors,...plateSums.errors,...jammerSums.errors];
  if(deluxe) {
    if(racing||(!small&&!carTrailer&&!oversized&&!DELUXE_CAR_BODIES.includes(body))) {
      errors.push(`Body "${body}" is not available in Original (Deluxe 1985).`);
    }
    if(!deluxeArmorTypeAllowed(armorType))errors.push(`Armor type "${armorType}" is not available in Original (Deluxe 1985).`);
    if(metalPoints>0)errors.push("Metal armor is not available in Original (Deluxe 1985).");
    const deluxePlantAllowed=p=>(grasshopper&&isDeluxeHelicopterPlant(p))||(!oversized?(!isGasEngine(p)&&deluxeLightPlantAllowed(p,body)):(!isGasEngine(p)&&isDeluxeTruckPlant(p)));
    const checkedPlants=new Set();
    const checkDeluxePlant=p=>{
      if(!p||checkedPlants.has(p))return;
      checkedPlants.add(p);
      if(!deluxePlantAllowed(p))errors.push(`Power plant "${p}" is not available in Original (Deluxe 1985).`);
    };
    if(!carTrailer)checkDeluxePlant(plant);
    if(!carTrailer)checkDeluxePlant(secondPlantRunning);
    if(truckTires) {
      const truckTireErrors=new Set();
      for(const spec of specs) {
        if(!isDeluxeTruckTire(spec.tire))truckTireErrors.add(`Truck tire "${spec.tire}" is not available in Original (Deluxe 1985).`);
        else for(const msg of deluxeTruckTire(spec.tire,{steelbelt:spec.steelbelt,fireproof:spec.tireFireproof,radial:spec.radial,offroad:spec.offroad,slick:spec.slick,snowTire:spec.snowTire}).errors)truckTireErrors.add(msg);
      }
      errors.push(...truckTireErrors);
    } else if(specs.some(spec=>!deluxeCarTireAllowed(spec))) {
      errors.push("Tire specification is not available in Original (Deluxe 1985).");
    }
    if(!small&&!carTrailer&&!oversized&&!racing&&wheels===6&&!deluxeSixWheelsAllowed(body)) {
      errors.push("A six-wheel chassis is allowed only on pickups and vans.");
    }
    const trikeChassisErr=deluxeTrikeChassisRefusal(body,chassis);
    if(trikeChassisErr)errors.push(trikeChassisErr);
    for(const item of items) {
      const part=item.system??item;
      if(part.location==="cargo")continue;
      if((part.kind==="reservePlant"||part.kind==="plant")&&part.plantType&&!carTrailer)checkDeluxePlant(part.plantType);
      const accErr=deluxeAccessoryRefusal(item);
      if(accErr)errors.push(accErr);
      if(item.type==="weapon") {
        const sideWepErr=deluxeTrikeSideWeaponRefusal(body,item);
        if(sideWepErr)errors.push(sideWepErr);
      }
      if(AERO_KINDS.includes(part.kind)) {
        if(part.aeroMetal)errors.push("Metal armor is not available in Original (Deluxe 1985).");
        if(!deluxeArmorTypeAllowed(part.armorType??"plastic"))errors.push(`Armor type "${part.armorType}" is not available in Original (Deluxe 1985).`);
        const aeroErr=deluxeAeroRefusal({kind:part.kind,body,suspension,oversized});
        if(aeroErr)errors.push(aeroErr);
      }
    }
  }
  if(sleeperAreas > 0 && !isSleeperTractor(body))errors.push("Sleeper areas can only be allocated in a sleeper cab tractor.");
  if(luxuryPassengers > 0 && !bus)errors.push("Luxury bus seating fits only a bus.");
  if(cycle&&!sidecar&&items.some(item=>{const part=item.system??item;return part.kind==="autopilot"&&part.location!=="cargo";}))errors.push("A motorcycle needs a sidecar for an autopilot.");
  // Doors in the back of a truck's cab lead into its bed (Compendium 1990 p. 61).
  if(cabDoors){if(!truck)errors.push("Only a truck's cab takes back doors.");else if(!bed)errors.push("Back doors in a cab need a load bed to open into.");else cost+=CAB_DOORS_COST;}
  if(gas&&!tanks)errors.push("A combustion engine needs an installed fuel tank.");
  // Only a long vehicle has a back half to mount a weapon on.
  const fitted = items.map(item => item.system ?? item).filter(data => data.location !== "cargo" && !data.onSidecar);
  if(!isLongBody(body) && fitted.some(data => isBackHalf(data.mount)))errors.push("Only a long vehicle has a back half to mount a weapon on.");
  for (const data of fitted) {
    const refusal = restrictedMountRefusal(data, body);
    if (refusal) errors.push(refusal);
  }
  // A spike plate goes on the underside, and not under a cycle, a light trike, a reversed trike or a subcompact
  // (Compendium 1990 p. 80).
  // One on a sidecar is counted too: a sidecar's cycle is refused like any other.
  const plates=items.map(item=>item.system??item).filter(data=>data.location!=="cargo"&&spikePlate(data.kind,data.fieldLoad));
  if(plates.length&&(cycle||body==="trikeLight"||(trike&&reversed)||body==="subcompact"))errors.push(SPIKE_PLATE_BODY_REFUSAL);
  if(plates.some(data=>data.mount!=="underbody"))errors.push(SPIKE_PLATE_MOUNT_REFUSAL);
  if(boatPlant)errors.push("A boat power plant fits only a boat, personal watercraft or hovercraft.");
  if(heliPlant&&!grasshopper)errors.push("A helicopter power plant fits only a helicopter or convertible helicopter.");
  if(!grasshopper&&fitted.some(data=>data.kind==="bomb"||data.kind==="clusterBomb"))errors.push("Bombs and cluster bombs can only be carried by aircraft.");
  let grasshopperResult=null;
  if(grasshopper) {
    if(!helicoptersAvailable())errors.push("Convertible helicopters are not enabled yet.");
    cost+=GRASSHOPPER_SPEC.cost;
    usedSpaces+=GRASSHOPPER_SPEC.extraPlantSpaces;
    const ghTurretCount=items.filter(item=>(item.system??item).kind==="turret"&&(item.system??item).location!=="cargo").reduce((sum,item)=>sum+((item.system??item).quantity??1),0);
    if(!deluxe&&items.some(item=>(item.system??item).kind==="turret"&&(item.system??item).location!=="cargo"&&(!(item.system??item).popUp||turretPlace(item)===BACK_TURRET))) {
      errors.push("A convertible helicopter can only mount an underbody pop-up turret.");
    }
    grasshopperResult=grasshopperSpec({body,plant,weight:Math.round(weight),turrets:ghTurretCount,cacr,extraMainBlades,extraTailBlades,retractableLandingGear,ruleset});
    errors.push(...grasshopperResult.errors);
  }
  if(tractor&&!isTractorPlant(plant))errors.push(TRACTOR_NEEDS_BIG_PLANT);
  else if(oversized&&!truckPlant&&!truckEngine)errors.push(bus?BUS_NEEDS_TRUCK_PLANT:TRUCK_NEEDS_TRUCK_PLANT);
  if(!oversized&&!semiTrailer&&truckPlant)errors.push(TRUCK_PLANT_NEEDS_BUS);
  if(!oversized&&!semiTrailer&&truckEngine)errors.push(TRUCK_ENGINE_NEEDS_BUS);
  if(bus) {
    // Dropped weapons stay off the front half of a bus (p. 64): on a long bus they go at the rear or on a back
    // half, and on a minibus anywhere but the front.
    const frontHalf = isLongBody(body) ? ["front","left","right","top","underbody"] : ["front"];
    if(fitted.some(data => DROPPED_KINDS.includes(data.kind) && frontHalf.includes(data.mount ?? "front")))errors.push("Mount a dropped weapon behind the front half of a bus.");
  }
  if(oversized) {
    const name = bus ? "bus" : tractor ? "tractor" : "truck";
    // What a bus or a truck cannot have (pp. 60-61), and what is not built for one yet.
    if(radial||offroad||slick||snowTire)errors.push("Truck tires are not made as radial, off-road, racing or snow tires.");
    if(tire===PLASTIC_CORE&&tireFireproof)errors.push("A plastic-core truck tire cannot be fireproofed.");
    // No light chassis is made for one (pp. 60, 62). One named by the record is summed as it stands and listed.
    if(chassis==="light")errors.push(`A ${name} takes a standard, heavy or extra-heavy chassis.`);
    if(suspension!=="heavy")errors.push(`A ${name} comes with its own suspension. Leave the suspension choice at heavy; it adds no cost.`);
    if(platinumCatalysts||superconductors||extraCells||highOutputCells)errors.push("Truck plants take no plant options.");
    if(sidecar||reversed)errors.push(`A ${name} has no sidecar and no reversed layout.`);
    // What the pages rule out, and what has no rule for one yet (issue #28; module/rules/oversized.mjs).
    const refused = bus ? BUS_REFUSED_KINDS : TRUCK_REFUSED_KINDS;
    for(const kind of new Set(items.map(item=>(item.system??item).kind).filter(kind=>Object.hasOwn(refused,kind))))errors.push(refused[kind]);
  }
  if(!truck && !smallTrailer && !isSemiFlatbed(body) && (bedBox || BASE_FACINGS.some(face => (bedBoxArmor[face] ?? 0) > 0 || (bedBoxMetal[face] ?? 0) > 0)))errors.push("Only a truck with an open bed can mount an armored box.");
  if(tractor && (hitch || hitchRelease || hitchArmor > 0))errors.push("A tractor uses its built-in fifth wheel rather than a car trailer hitch.");
  if(!carTrailer) {
    if(hitchSums)errors.push(...hitchSums.errors);
    if(trailerConversion)errors.push("Trailer conversions apply to car trailers only.");
    if(towedWeight > 0 && !tractor) {
      if(!hitch)errors.push("Attach a trailer hitch before towing a trailer.");
      else if(towedWeight > hitchSums.maxLoad)errors.push("Trailer weight exceeds the hitch's load rating.");
    }
  }
  if(semiTrailer) {
    if(boxSums)errors.push(...boxSums.errors);
    errors.push(...semiTrailerErrors({body,chassis,suspension,tire,radial,offroad,slick,snowTire,tireFireproof,platinumCatalysts,superconductors,extraCells,highOutputCells,sidecar,reversed,trailerConversion,hitch,hitchRelease,hitchArmor,armor,metal,bedBox,items,fitted,totalWeaponSpaces:trailerWeaponSpaces+(mountSpaces.turret??0)+(mountSpaces.turretBack??0),tankerOk:tankerLocationMeetsMinimum,droppedKinds:DROPPED_KINDS,ruleset}));
  }
  if(smallTrailer) {
    errors.push(...trailerConv.errors, ...boxSums.errors);
    if(hitch || hitchRelease || hitchArmor > 0)errors.push("Mount trailer hitches and hitch armor on the towing vehicle.");
    const allowedPlaces = trailerArmorPlaces(body, trailerConversion);
    if(hullFacings.some(face => !allowedPlaces.includes(face) && ((armor[face] ?? 0) > 0 || (metal[face] ?? 0) > 0))) {
      errors.push(isFlatbedTrailer(body) ? "A flatbed trailer is armored underneath only." : "A dumper trailer has no top to armor.");
    }
    if(trailerConversion === "tanker" && allowedPlaces.some(face => !tankerLocationMeetsMinimum(armor[face] ?? 0, metal[face] ?? 0))) {
      errors.push("A tanker trailer needs at least 20 points of plastic armor (or 4 points of metal armor) in each location.");
    }
    const totalTrailerWeaponSpaces = trailerWeaponSpaces + (mountSpaces.turret ?? 0) + (mountSpaces.turretBack ?? 0);
    if(isFlatbedTrailer(body)) {
      if(totalTrailerWeaponSpaces > 0 && !bedBox)errors.push("Weapons on a flatbed trailer require an armored box.");
      if(bedBox && totalTrailerWeaponSpaces > FLATBED_BOX_SPACES)errors.push(`A flatbed trailer's armored box holds at most ${FLATBED_BOX_SPACES} spaces of weapons.`);
    }
    if(trailerConversion === "dumper") {
      if(fitted.some(data => data.mount === "top" || data.mount === "topBack"))errors.push("A dumper trailer has no top to mount a weapon on.");
      if(totalTrailerWeaponSpaces > dumperWeaponLimit(spaces))errors.push(`A dumper trailer can devote at most one sixth of its spaces (${dumperWeaponLimit(spaces)}) to weapons.`);
    }
  }
  if(truck) {
    errors.push(...bedSums.errors, ...boxSums.errors);
    const weapons = items.filter(item => item.type === "weapon" && !podded(item)).map(item => item.system ?? item).filter(data => data.location !== "cargo" && !data.onSidecar);
    const bedWeapons = weapons.filter(data => isBedFacing(data.mount) || rearCorner(data.mount) || data.mount === BACK_TURRET);
    // A cab fires forward and to its sides. Its back is covered by any bed but an open one (p. 61).
    if(tallBed(bed) && weapons.some(data => data.mount === "cabBack"))errors.push("A weapon cannot fire from the back of a cab that has a bed standing behind it.");
    // A bed fires to its sides and its back, never forward (p. 62).
    if(weapons.some(data => data.mount === "bedFront"))errors.push("A bed mounts no weapon on its front.");
    if(bedWeapons.length && !bedSums.spaces)errors.push("A weapon on the bed needs a load bed.");
    else if(bed === "open") {
      if(bedWeapons.length && !bedBox)errors.push("Weapons on an open bed require an armored box.");
      if(bedBox && bedWeaponSpaces > OPEN_BED_BOX_SPACES)errors.push(`An open bed's armored box holds at most ${OPEN_BED_BOX_SPACES} spaces of weapons.`);
    }
    if(bed === "tipper") {
      // All but five of a tipping bed's spaces are kept for its load, and it has no top (p. 61).
      if(weapons.some(data => data.mount === "topBack"))errors.push("A tipping bed has no top to mount a weapon on.");
      if(bedWeaponSpaces > TIPPER_WEAPON_SPACES)errors.push(`A tipping bed gives at most ${TIPPER_WEAPON_SPACES} spaces to weapons.`);
    }
  }
  if(mainItems.some(item=>(item.system??item).kind==="laserBattery"&&(item.system??item).location==="cargo"))errors.push("Install a laser battery in the vehicle, not in cargo.");
  // A boost bottle feeds a combustion engine (Compendium 1990 p. 53).
  if(items.some(item=>(item.system??item).kind==="boostBottle")) {
    if(!gas)errors.push("A boost bottle needs a combustion engine.");
    // A truck engine's one performance part is its own turbocharger (p. 61).
    else if(truckEngine)errors.push(BOTTLE_NOT_FOR_TRUCK_ENGINE);
    if(items.some(item=>(item.system??item).kind==="boostBottle"&&((item.system??item).location==="cargo"||(item.system??item).onSidecar)))errors.push("Install a boost bottle in the main vehicle, not in cargo or on a sidecar.");
  }
  let sidecarResult = null;
  if (sidecar) {
    choice(sidecarArmorType, Object.keys(ARMOR), "sidecar armor type");
    sidecarResult = sidecarConstruction({
      body, frame: sidecar, side: sidecarSide, suspension: sidecarSuspension,
      armorType: sidecarArmorType, armorFactors: ARMOR[sidecarArmorType], metalFinish: sidecarMetalFinish,
      armor: sidecarArmor, metal: sidecarMetal, tireCost, tireWeight,
      items: sidecarItems, passenger: sidecarPassenger, ruleset
    });
    errors.push(...sidecarResult.errors);
    cost += sidecarResult.cost;
    if (sidecarAttached) handlingClass += sidecarResult.handlingClass;
  } else if (sidecarItems.length) {
    errors.push("Attach a sidecar before mounting equipment on a sidecar.");
  }
  if (!cycle && items.some(item => (item.system ?? item).kind === "cycleBlades" && (item.system ?? item).location !== "cargo")) {
    errors.push("Cycle blades can only be installed on cycles.");
  }
  const bladeSets=items.filter(item=>(item.system??item).kind==="bodyBlades"&&(item.system??item).location!=="cargo").map(item=>item.system??item);
  if(cycle&&bladeSets.length)errors.push("Cycles use cycle blades rather than body blades.");
  if(bladeSets.some(data=>data.onSidecar))errors.push("Mount body blades on the main vehicle, not a sidecar.");
  if(bladeSets.reduce((total,data)=>total+(data.quantity??1),0)>1)errors.push("Install only one set of body blades.");
  if ((!cycle || !sidecar) && items.some(item => (item.system ?? item).kind === "jettisonJoining" && (item.system ?? item).location !== "cargo")) {
    errors.push("A sidecar jettison joining requires a cycle with an attached sidecar.");
  }
  const unmountedPersonalGear = items.some(item => {
    const data = item.system ?? item;
    if (!data.personal || data.location === "cargo") return false;
    if (item.type !== "weapon" || (data.quantity ?? 1) !== 1) return true;
    const mount = mountedOnLowTechMount(items, item.id ?? item._id)?.mount;
    return mount?.type !== "component" || (mount.system ?? mount).linkMembers.length !== 1;
  });
  if (unmountedPersonalGear) errors.push("Assign carried personal equipment to character loadouts, rather than vehicle mounts.");
  const actuatedGuards=[];
  for(const item of items.filter(item=>(item.system??item).kind==="guardActuator"&&(item.system??item).location!=="cargo")) {
    const data=item.system??item;
    try{wheelguardPair(items.map(item=>({...item,system:item.system??item})),data.guardMembers,{body,reversed},{ruleset});actuatedGuards.push(...data.guardMembers);}catch(error){errors.push(error.message);}
    if((data.quantity??1)!==1)errors.push("Record each actuator pair as a separate item.");
  }
  if(new Set(actuatedGuards).size!==actuatedGuards.length)errors.push("A wheel guard cannot belong to two actuator pairs.");
  // One wheelguard at each wheel position; a bus takes one for each of the two pairs at a back corner (p. 64).
  errors.push(...guardPlacementErrors({body},items));
  if(!deluxe&&trike&&!reversed&&items.some(item=>(item.system??item).kind==="airdam"&&(item.system??item).location!=="cargo"))errors.push("Only reversed trikes can carry an air dam.");
  const aeroFitted=aeroCounts(items);
  if(AERO_KINDS.some(kind=>aeroFitted[kind]>1))errors.push("Install at most one spoiler and one air dam.");
  // Sacha, 2026-12-25: no stabilizers on cycles. `mountedAero` is what a built vehicle already carries: a cycle built
  // before this ruling keeps those, and gets no more.
  if(!deluxe&&cycle&&AERO_KINDS.some(kind=>aeroFitted[kind]>(mountedAero[kind]??0)))errors.push(CYCLE_AERO_REFUSAL);
  if(cycle&&items.some(item=>(item.system??item).kind==="safetySeat"&&(item.system??item).location!=="cargo"))errors.push("Cycles cannot carry safety seats.");
  if(capacitors&&gas)errors.push("An acceleration capacitor works only with an electric power plant.");
  if(items.some(item=>(item.system??item).kind===CAPACITOR_KIND&&((item.system??item).quantity??1)!==1))errors.push("Record each acceleration capacitor as a separate item.");
  if(capacitors>CAPACITOR.most)errors.push(`No more than ${CAPACITOR.most} acceleration capacitors can be fitted.`);
  for(const [kind,name] of [[OVERDRIVE_KIND,"Overdrive"],[TRANSMISSION_KIND,"A heavy-duty transmission"]]) {
    const sets=items.map(item=>item.system??item).filter(data=>data.kind===kind);
    if(sets.some(data=>data.location==="cargo"||data.onSidecar))errors.push(`${name} is built into the vehicle; it cannot be packed as cargo or put on a sidecar.`);
    if(sets.reduce((count,data)=>count+(data.quantity??1),0)>1)errors.push(`${name} can be fitted only once.`);
  }
  const stealthError=stealthRefusal(items,body,{ruleset});
  if(stealthError)errors.push(stealthError);
  const geared=items.map(item=>item.system??item).some(data=>data.kind===TRANSMISSION_KIND&&data.location!=="cargo"&&!data.onSidecar);
  // It would turn a second plant too once that one runs (Deluxe 1985 p. 30), so both must take it.
  if(geared){const spare=secondPlant(items),refusal=[plant,...(spare?[(spare.system??spare).plantType]:[])].map(type=>transmissionRefusal({family:vehicleFamily(body),chassis,plant:type})).find(Boolean);if(refusal)errors.push(refusal);}
  const brakeSets=items.map(item=>item.system??item).filter(data=>data.kind===HEAVY_BRAKES_KIND);
  if(brakeSets.some(data=>data.location==="cargo"||data.onSidecar))errors.push("Heavy-duty brakes are fitted to the vehicle's own wheels; they cannot be packed as cargo or put on a sidecar.");
  if(brakeSets.reduce((count,data)=>count+(data.quantity??1),0)>1)errors.push("Install only one set of heavy-duty brakes.");
  const shockSets=items.map(item=>item.system??item).filter(data=>data.kind===HEAVY_SHOCKS_KIND);
  if(shockSets.some(data=>data.location==="cargo"||data.onSidecar))errors.push("Heavy-duty shock absorbers are fitted at the vehicle's own tires; they cannot be packed as cargo or put on a sidecar.");
  if(shockSets.reduce((count,data)=>count+(data.quantity??1),0)>1)errors.push("Install only one set of heavy-duty shock absorbers.");
  const chainSets=items.map(item=>item.system??item).filter(tireChainsItem);
  if(chainSets.some(data=>data.location==="cargo"||data.onSidecar))errors.push("Tire chains are fitted on the vehicle's own tires; they cannot be packed as cargo or put on a sidecar.");
  if(chainSets.reduce((count,data)=>count+(data.quantity??1),0)>1)errors.push("Install only one set of tire chains.");
  if(items.filter(item=>(item.system??item).kind==="rollCage"&&(item.system??item).location!=="cargo").reduce((count,item)=>count+((item.system??item).quantity??1),0)>1)errors.push("Install only one roll cage.");
  if (smallTrailer ? wheels !== trailerWheels(body) : semiTrailer ? wheels !== semiTrailerWheels(trailerFrontWheels) : oversized ? wheels !== OVERSIZED_WHEELS : cycle ? wheels !== 2 : trike ? wheels !== 3 : ![4,6].includes(wheels)) errors.push("Wheel count does not match the body family.");
  if (wheels === 6 && (["subcompact","compact"].includes(body) || racing)) errors.push("This body cannot use six wheels.");
  if (racing) {
    if (suspension !== "heavy") errors.push("A racing body comes with its own suspension. Leave the suspension choice at heavy; it adds no cost.");
    if (crew - 1 + passengers > racing.others) errors.push(racing.others ? "This racing body seats the driver and one gunner or passenger." : "This racing body seats the driver only.");
    if (!racing.wheelguards && items.some(item => (item.system ?? item).kind === "wheelguard" && (item.system ?? item).location !== "cargo")) errors.push("This racing body cannot mount wheel guards.");
    // Compendium 1990 p. 75: lift-body drag racers and rail dragsters mount racing slicks on the rear wheels only.
    if (isDragRacer(body) && specs.slice(0, 2).some(spec => spec.slick)) errors.push(FRONT_SLICK_REFUSAL);
    // Compendium 1990 p. 75: rail dragsters carry at most two spaces of weaponry in the front arc.
    if (isDragster(body) && (mountSpaces.front ?? 0) > DRAGSTER_FRONT_WEAPON_SPACES) errors.push(DRAGSTER_FRONT_WEAPON_REFUSAL);
  }
  if (cycle && chassis !== "standard") errors.push("Cycle frames require a standard chassis.");
  const ramFaces=items.filter(item=>RAM_FACE_KINDS.includes((item.system??item).kind)&&(item.system??item).location!=="cargo").map(item=>item.system??item);
  if(cycle&&ramFaces.length)errors.push("Cycles cannot carry a real or fake ram plate.");
  if(trike&&!reversed&&ramFaces.length)errors.push("Only reversed trikes can carry a real or fake ram plate.");
  // Classic p. 57: a ramplate mounts only on the front; the page states no count.
  if(ramFaces.some(data=>data.kind==="ramplate"&&(data.mount??"front")!=="front"))errors.push("A ram plate mounts only at the front.");
  if(ramFaces.some(data=>data.kind==="decoyRamplate"&&(data.mount??"front")!=="front"))errors.push("A fake ram plate mounts only at the front.");
  const spikeSets=items.filter(item=>(item.system??item).kind==="bumperSpikes"&&(item.system??item).location!=="cargo").map(item=>item.system??item);
  if(spikeSets.some(data=>data.onSidecar))errors.push("Mount bumper spikes on the main vehicle, not a sidecar.");
  if(spikeSets.some(data=>!BUMPER_SPIKE_FACINGS.includes(data.mount??"front")))errors.push("Bumper spikes mount only at the front or rear.");
  for(const side of BUMPER_SPIKE_FACINGS)if(spikeSets.filter(data=>(data.mount??"front")===side).reduce((total,data)=>total+(data.quantity??1),0)>1)errors.push(`Install only one set of bumper spikes at the ${side}.`);
  if(spikeSets.some(data=>BUMPER_SPIKE_FACINGS.includes(data.mount??"front")&&(armor[data.mount??"front"]??0)+(metal[data.mount??"front"]??0)<=0))errors.push("Bumper spikes need armor on their facing.");
  if(spikeSets.length&&ramFaces.some(data=>data.kind==="ramplate"))errors.push("Bumper spikes cannot be combined with a ram plate.");
  // Classic p. 57: one front brush blade, never alongside bumper spikes, and lost with the front armor.
  const cutters=items.filter(item=>(item.system??item).kind==="brushcutter"&&(item.system??item).location!=="cargo").map(item=>item.system??item);
  if(cutters.some(data=>data.onSidecar))errors.push("Mount a brushcutter on the main vehicle, not a sidecar.");
  if(cutters.some(data=>(data.mount??"front")!=="front"))errors.push("A brushcutter mounts only at the front.");
  if(cutters.reduce((total,data)=>total+(data.quantity??1),0)>1)errors.push("Install only one brushcutter.");
  if(cutters.length&&(armor.front??0)+(metal.front??0)<=0)errors.push("A brushcutter needs front armor.");
  if(cutters.length&&spikeSets.length)errors.push("A brushcutter cannot be combined with bumper spikes.");
  // Sacha, 2026-12-25: nor with a ramplate in Classic, since the page does not allow the pair. `mountedCutterRamplate`: a vehicle
  // built with both before this ruling keeps them. Deluxe 1985 (p. 58) allows brushcutter + ramplate together.
  if(!deluxe&&!mountedCutterRamplate&&cutterWithRamplate(items))errors.push(CUTTER_RAMPLATE_REFUSAL);
  // Compendium 1990 p. 85: one discharger for each 7.5 feet of the facing it is fixed to.
  errors.push(...dischargerErrors(items,body),...alarmDesignErrors(items));
  errors.push(...hubErrors(items,{body}));
  errors.push(...podErrors(items,body,{sidecar}),...boosterErrors(items));
  errors.push(...rackErrors(items,body));
  errors.push(...carrierErrors(items,{body,spaces:bodySpaces,streamlined}));
  if(streamlined&&racing)errors.push("A racing body cannot be streamlined.");
  if(lightFrame&&racing)errors.push("A racing body cannot take a lightweight frame.");
  // One pod of a pair unbalances the vehicle (p. 83).
  handlingClass-=podHandlingLoss(items);
  errors.push(...componentArmorErrors(items,{cycle}));
  errors.push(...stationErrors(items));
  // An illumination launcher goes on top (Compendium 1990 p. 77).
  errors.push(...new Set(items.filter(item=>(item.system??item).location!=="cargo").map(item=>areaLightMountError(item.system??item)).filter(Boolean)));
  errors.push(...fireInsulationErrors(items,{cycle}));
  // Classic p. 59: a portable shop is four separately recorded 2-DP cases.
  const shopCases=items.filter(item=>(item.system??item).kind==="portableShopCase").map(item=>item.system??item);
  if(shopCases.some(data=>(data.quantity??1)!==1))errors.push("Record each portable shop case as a separate item.");
  if(shopCases.reduce((total,data)=>total+(data.quantity??1),0)>4)errors.push("A portable shop has only four cases.");
  if (!carTrailer && !gas && !oversized && !truckPlant && !truckEngine && !(grasshopper && heliPlant) && small !== plant.startsWith("cycle")) errors.push("The power plant does not match the vehicle family.");
  if(!splitAxles(layout)&&(rearTires?.tire||(!smallTrailer&&!semiTrailer&&wheelTires.length)))errors.push("Separate axle choices require a four- or six-wheel car.");
  for(const spec of [...(rearTires?.tire?[rearTires]:[]),...wheelTires]) {
    const refusal=tireOptionRefusal(spec);
    if(refusal)errors.push(refusal);
  }
  if (radial && offroad) errors.push("Radial and off-road tire options cannot be combined.");
  if (slick && (radial || offroad)) errors.push(SLICK_ALONE);
  if (slick && snowTire) errors.push(SNOW_NOT_SLICK);
  if (tire === PLASTIC_CORE && (steelbelt || radial || offroad)) errors.push(PLASTIC_CORE_PLAIN);
  if (carTrailer ? crew !== gunners : crew - gunners !== 1) errors.push(smallTrailer ? "A car trailer has no driver; count crew inside a trailer as gunners." : semiTrailer ? "A 40-foot trailer has no driver; count crew inside a trailer as gunners." : "Allocate one driver and count each gunner among the crew.");
  if (!semiTrailer && weight > effectiveLoad * loadMultiplier) errors.push("Maximum chassis load exceeded.");
  const cargoOverflow = (truck && bed === "open") || isSemiFlatbed(body) ? 0 : Math.max(0,cargoUsed - Math.max(cargoSpaces, bedFixed));
  if (truck && bedSums.spaces && bedFixed > cargoSpaces) errors.push("Load bed space exceeded by what is mounted on the bed.");
  if (usedSpaces + cargoOverflow > usableSpaces) errors.push("Interior space exceeded.");
  if (budget && cost > budget) errors.push("Budget exceeded.");
  // The third is of the space the body really has. `mountedSpaces` is what a built vehicle already carries on each
  // facing: one built before a reversed trike's lost space was counted keeps those weapons, and gets no more.
  // A place on a truck's bed takes up to a third of the bed's spaces.
  const facingLimit = face => truck && isBedFacing(face) ? Math.floor(cargoSpaces/3) : Math.max(Math.floor(usableSpaces/3), Math.min(Math.floor(spaces/3), mountedSpaces[face] ?? 0));
  if (!cycle && bodyFacings(body).some(face => mountSpaces[face] > facingLimit(face))) errors.push("Weapon space on a facing exceeds one third of body space.");
  if (cycle && FACINGS.slice(2).some(face => (armor[face] ?? 0) || (metal[face] ?? 0) || mountSpaces[face])) errors.push("Cycles use front and rear armor and weapon mounts only.");
  if ((body === "pickup" || body === "van") && chassis === "extraHeavy" && wheels !== 6) errors.push("This chassis requires six wheels.");
  // A bus takes a turret of up to four spaces (Compendium 1990 p. 82). Car trailers use their p. 59 size caps.
  const turretCapacity = smallTrailer ? trailerTurretCapacity(body, trailerConversion) : semiTrailer ? semiTurretCapacity(body) : bodyTurretCapacity(body);
  errors.push(...coatErrors({body,windShell,bed},items));
  const receivers=new Set();
  for(const item of items) {
    const part=item.system??item;
    if(part.kind!=="laserReceiver"||part.location==="cargo")continue;
    if(!bodyFacings(body).includes(part.mount)||part.onSidecar||receivers.has(part.mount)||(part.quantity??1)!==1)
      errors.push("Fit one communications receiver per vehicle armor facing.");
    receivers.add(part.mount);
  }
  const sideMounts=new Map();
  for(const item of items) {
    const part=item.system??item;
    if(part.kind!=="sponson"||part.location==="cargo")continue;
    if(!SIDE_POSITIONS.includes(part.mount)||part.onSidecar||part.universal||part.popUp||part.manned)
      errors.push("A side turret goes on the left, right or rear, with ordinary elevation.");
    if(sideMounts.has(part.mount)||(part.quantity??1)!==1)errors.push("Fit only one side turret per facing.");
    if(!Number.isInteger(part.capacity)||part.capacity<1||part.capacity>turretCapacity)errors.push("Side turret too large for this body.");
    sideMounts.set(part.mount,part.capacity);
  }
  for(const [face,load] of sponsonLoad)if(!sideMounts.has(face)||load>sideMounts.get(face))errors.push("Fit a side turret with room for the weapons on the "+face+".");
  errors.push(...sunroofErrors(items,body));
  errors.push(...convertibleErrors(items,{body,top:armor.top,metal:metal.top}));
  // A solar panel goes on any vehicle that can carry a turret (Compendium 1990 p. 91).
  errors.push(...cargoDoorErrors(items,body));
  errors.push(...ejectionSeatErrors(items,body));
  errors.push(...panelErrors(items,{turret:turretCapacity>0}));
  const turrets=items.filter(item=>(item.system??item).kind==="turret"&&(item.system??item).location!=="cargo");
  for(const item of items) {
    const data=item.system??item;
    if(data.kind!=="fakeWeapon"||data.location==="cargo")continue;
    const mount=data.mount??"front";
    if(!data.portClass)errors.push("Choose a port class for the fake weapon.");
    if(isTurretMount(mount)) {
      if(!turrets.some(turret=>turretPlace(turret)===mount&&Boolean((turret.system??turret).onSidecar)===Boolean(data.onSidecar)))errors.push("A fake weapon on a turret needs that turret installed.");
    } else if(!FACINGS.includes(mount)||cycle&&!data.onSidecar&&!["front","rear"].includes(mount))errors.push("Choose a valid facing for the fake weapon.");
  }
  // One turret, or two on a bus (except single-turret minibus in Deluxe 1985), truck, or 20'+ box trailer: one toward the front of its top and one toward the back (pp. 59, 64).
  const dualTurret = (bus && (!deluxe || deluxeBusMaxTurrets(body) > 1)) || truck || (smallTrailer && trailerMaxTurrets(body, trailerConversion) > 1) || (semiTrailer && semiMaxTurrets(body) > 1);
  const zeroTurrets = (smallTrailer && trailerMaxTurrets(body, trailerConversion) === 0) || (semiTrailer && semiMaxTurrets(body) === 0);
  const turretCount=turrets.reduce((count,item)=>count+((item.system??item).quantity??1),0);
  if(turretCount>(dualTurret?TURRET_MOUNTS.length:zeroTurrets?0:1))errors.push(bus&&dualTurret?"A bus carries at most two turrets.":bus?"A minibus can mount at most 1 turret.":truck?"A truck carries at most two turrets: its cab takes one and its bed takes one.":zeroTurrets?"This trailer cannot mount a turret.":semiTrailer&&dualTurret?"A 40-foot trailer carries at most two turrets.":smallTrailer&&dualTurret?"A 20-foot or longer box trailer carries at most two turrets.":"This body profile supports one installed turret.");
  else if((bus||(carTrailer&&dualTurret))&&turretCount===2&&(turrets.length!==2||turretPlace(turrets[0])===turretPlace(turrets[1])))errors.push(carTrailer?"A trailer's two turrets sit one toward the front and one toward the back of its top; set one of them to the back.":"A bus's two turrets sit one toward the front and one toward the back of its top; set one of them to the back.");
  else if(truck&&turretCount===2&&(turrets.length!==2||turretPlace(turrets[0])===turretPlace(turrets[1])))errors.push("A truck's cab takes one turret and its bed the other; set one of them to the back.");
  if(!dualTurret&&(turrets.some(item=>turretPlace(item)===BACK_TURRET)||fitted.some(data=>data.mount===BACK_TURRET)))errors.push("Only a bus has a second turret toward the back of its top.");
  // A truck's back turret stands on its bed: a box, chilled or tank bed takes one, an open or a tipping bed has no
  // top for it (pp. 61-62).
  if(truck&&(bed===""||bed==="open"||bed==="tipper")&&turrets.some(item=>turretPlace(item)===BACK_TURRET))errors.push(bed===""?"A turret on the bed needs a load bed.":bed==="open"?"An open bed cannot carry a turret.":"A tipping bed has no top to carry a turret.");
  if(items.some(item=>(item.system??item).universal===true&&(item.system??item).kind!=="turret"&&(item.system??item).location!=="cargo"))errors.push("Only a turret can be built as a universal turret.");
  if(turrets.filter(item=>(item.system??item).manned===true).length>1)errors.push("Only one of a vehicle's turrets can be a gunner's turret.");
  for(const place of TURRET_MOUNTS) {
    const turret = turrets.find(item=>turretPlace(item)===place), manned = turret && (turret.system ?? turret).manned === true ? (turret.system ?? turret) : null;
    const installedTurret = turret ? nonnegative((turret.system ?? turret).capacity ?? 0, "Turret capacity") : 0;
    const say = message => errors.push(place===BACK_TURRET ? `Back turret: ${message}` : message);
    // A rocket platform (Compendium 1990 pp. 82, 84) follows its own row of the table and holds single rockets only.
    const platform = Boolean(turret) && rocketPlatform(turret.system ?? turret);
    if (platform) {
      if (deluxe) {
        const platCheck = deluxeRocketPlatformAllowed(body, {capacity: installedTurret, oversized: oversized || semiTrailer});
        if (!platCheck.allowed) say(platCheck.error);
        else if (mountSpaces[place] > installedTurret) say("Rocket platform capacity exceeded for this body.");
      } else if (installedTurret > bodyPlatformCapacity(body) || mountSpaces[place] > installedTurret) say("Rocket platform capacity exceeded for this body.");
      if (items.some(item => item.type === "weapon" && (item.system ?? item).mount === place && (item.system ?? item).location !== "cargo" && !platformRocket(item))) say("A rocket platform holds only rockets that are fired once.");
      if ((turret.system ?? turret).popUp) say("A rocket platform cannot be a pop-up turret.");
    }
    else if (installedTurret > turretCapacity || mountSpaces[place] > installedTurret - (manned ? GUNNER_TURRET.gunnerSpaces : 0)) say(manned && installedTurret <= turretCapacity ? "Turret capacity exceeded: the gunner takes two of the turret's spaces." : "Turret capacity exceeded or no suitable turret is installed.");
    if (manned && (rocketPlatform(manned) || installedTurret < GUNNER_TURRET.least)) say("A gunner's turret is a turret of three spaces or more.");
    if (!deluxe && manned && manned.universal === true) say("A gunner's turret cannot be built as a universal turret.");
  }
  const totalWeight = weight + (sidecarAttached ? (sidecarResult?.weight ?? 0) : 0);
  // Compendium 1990 p. 16: a trailer's weight counts in the towing vehicle's acceleration & top speed, not its chassis load limit.
  const perfWeight = totalWeight + (carTrailer ? 0 : towedWeight);
  // A combustion engine's top speed uses its own formula (p. 55). A supercharger's acceleration always applies;
  // a plain turbocharger's waits for turbo lag in play and is not part of the design's figure.
  // A bus's top speed comes from its plant's rated load, and it gains 2.5 mph a turn from a stand (p. 61). A plant
  // asked to move more than its rated load moves nothing.
  const stats = carTrailer
    ? {acceleration: 0, topSpeed: 0}
    : oversized
      ? {acceleration: perfWeight > plantLoad ? 0 : oversizedAcceleration(0), topSpeed: plantLoad ? oversizedTopSpeed(plantLoad, perfWeight, {ruleset}) : 0}
      : deluxe && grasshopper && heliPlant && grasshopperResult?.groundTopSpeed !== undefined
        ? {acceleration: grasshopperResult.groundAcceleration, topSpeed: grasshopperResult.groundTopSpeed}
        : gas
          ? gasPerformance(power, perfWeight)
          : performance(power, perfWeight);
  if (deluxe && !carTrailer && !oversized && !gas && !(grasshopper && heliPlant) && stats.acceleration > 0) {
    const listedTop = deluxePlantTopSpeed(secondPlantRunning || plant);
    if (listedTop !== null) stats.topSpeed = listedTop;
  }
  // Compendium 1990 p. 75: a lift-body drag racer or rail dragster whose power factors exceed twice its weight gets 20 mph/turn base acceleration.
  if (!carTrailer && !oversized && !geared) stats.acceleration = dragRacerAcceleration(body, power, perfWeight, stats.acceleration);
  // A heavy-duty transmission (p. 89) lets the plant move twice the load, at a truck's fixed acceleration. The top
  // speed is still worked out from the plant's own power factors.
  if (!carTrailer && geared) stats.acceleration = transmissionAcceleration(power, perfWeight);
  // With a second plant running, the design is still judged by its own: the vehicle must move when that one runs again.
  const ownPower = boostedPower(barePower, boosters), moves = second ? geared ? transmissionAcceleration(ownPower, perfWeight) : performance(ownPower, perfWeight).acceleration : stats.acceleration;
  if (!carTrailer && !moves) errors.push("Insufficient power to move the loaded vehicle.");
  else if (engine) { if (!geared) stats.acceleration += engine.acceleration; stats.topSpeed += engine.topSpeed; }
  // High-output cells add 50 mph to the plant's top speed, before streamlining or pods change it.
  if (stats.acceleration) stats.topSpeed += highOutput.topSpeed;
  // On a combustion engine they do nothing, as the other plant options do: a cycle built with them and later given
  // an engine keeps working. A first build with an engine is refused where it is built.
  if (highOutputCells && !small) errors.push(HIGH_OUTPUT_FAMILY);
  // Streamlining adds a tenth to the top speed (p. 51), kept to the 2.5 mph steps top speeds use.
  if (!carTrailer && streamlined) stats.topSpeed = streamlinedTopSpeed(stats.topSpeed);
  if (windShellClosed(shellDesign)) stats.topSpeed = streamlinedTopSpeed(stats.topSpeed);
  // Any pod costs a tenth of the top speed (p. 83), kept to the 2.5 mph steps top speeds use.
  if (!carTrailer && workingPods(items).length) stats.topSpeed = podTopSpeed(stats.topSpeed);
  // A car-top carrier takes a tenth off as well (Compendium 1990 p. 88).
  if (!carTrailer && fittedCarrier(items)) stats.topSpeed = carrierTopSpeed(stats.topSpeed);
  // Tire chains take 10 mph off the top speed (Catalog from Hell p. 89).
  if (!carTrailer && slowTireChainsFitted(items)) stats.topSpeed = chainedTopSpeed(stats.topSpeed);
  const batteries=mainItems.filter(item=>(item.system??item).kind==="laserBattery"&&(item.system??item).location!=="cargo").reduce((total,item)=>total+((item.system??item).quantity??1),0);
  const fullTrailer = semiTrailer && Number(trailerFrontWheels ?? 0) > 0;
  return { weight: Math.round(totalWeight), cycleWeight: Math.round(weight), sidecar: sidecarResult, ...(converted?{camperShellCost}:{}), cost: Math.round(cost), fittedGearCost, maxLoad: semiTrailer ? 0 : Math.floor(effectiveLoad * loadMultiplier), spaces: usableSpaces, usedSpaces, cargoSpaces, cargoUsed, handlingClass, wheelProfiles, tireMismatch, tireDP, tireCost, tireWeight, wheels, plantDP: second ? second[3] : plantDP, plantOwnDP, capacitors, power, ...(smallTrailer?{tongueDP:trailerTongueDP(body,chassis),trailerTireMismatch:tireMismatch}:{}), ...(!carTrailer&&!tractor&&hitch?{hitch:hitchSums}:{}), ...(oversized?{plantLoad}:{}), ...(tractor?{fifthWheelDP:FIFTH_WHEEL_DP,fifthWheelGuard:guardSums.points,windjammer:Boolean(windjammer),windjammerArmor:windjammer?windjammerArmor:0}:{}), ...(semiTrailer?{kingpin:kingpinSums.kingpin,fullTrailer,trailerFrontWheels:Number(trailerFrontWheels??0),landingLegDP:fullTrailer?0:LANDING_LEG_DP,emergencyPlate:Boolean(emergencyPlate),...(isSemiFlatbed(body)?{flatbedOverload:Math.max(0,usedSpaces+cargoUsed-usableSpaces)}:{})}:{}), ...(truck?{bedSpaces:cargoSpaces,bedFixed,bedOverload:bed==="open"?Math.max(0,cargoUsed-cargoSpaces):0}:{}), ...(grasshopperResult?{grasshopper:grasshopperResult}:{}), powerCapacity: carTrailer || gas ? batteries * LASER_BATTERY.powerUnits : deluxe ? DELUXE_POWER_UNITS : grasshopper && heliPlant ? HELI_BATTERY_UNITS : second ? plantUnits(secondPlantRunning, second) : cellsCapacity(small ? ownPlantDP * 25 : ownPlantSpaces * 50, boosters), ...(engine?{engine:{mods:engine.mods,mpg:engine.mpg,laggedAcceleration:engine.laggedAcceleration,tankGallons}}:{}), ...stats, errors, valid: errors.length === 0 };
}

// Boats and personal watercraft construction integration (Compendium 1990 pp. 65-68; gated behind BOATS_OFFERED).
function waterConstruction({
  body, plant = "boatMedium", engineMods = [], boatTop = "none", boatDeck = false, propellers = null, jetDrive = false,
  hydrofoils = false, metalHydrofoils = false, twinHull = false, externalKeel = false, weightedKeel = false, oars = 0,
  grasshopper = false, cacr = false, extraMainBlades = 0, extraTailBlades = 0, retractableLandingGear = false,
  armor = {}, armorType = "plastic", metal = {}, metalFinish = "plain", crew = 1, gunners = 0, passengers = 0,
  items = [], budget = 0, streamlined = false, sloped = false
}) {
  const watercraft = isWatercraftFrame(body);
  const boat = isBoatHull(body);
  [crew, gunners, passengers].forEach(value => finite(value, "Crew count", {min: 0, integer: true}));
  nonnegative(budget, "Budget");
  const errors = cornerErrors(items,body);
  if (crew - gunners !== 1) errors.push("Allocate one pilot and count each gunner among the crew.");
  if (watercraft && passengers > 0) errors.push("Personal watercraft carry only the rider.");
  if (grasshopper && !helicoptersAvailable()) errors.push("Convertible helicopters are not enabled yet.");

  let itemCost = 0, itemWeight = 0, itemSpaces = 0, cargoUsed = 0, fittedGearCost = 0, spoiler = false, oarItems = 0;
  let tankGallons = 0, tanks = 0, batteries = 0;
  const equipmentKinds = [];
  const mountSpaces = {};
  const turrets = [];

  for (const item of items) {
    const data = item.system ?? item;
    if (data.onSidecar) { errors.push("Watercraft do not mount sidecars."); continue; }
    const count = finite(data.quantity ?? 1, "Quantity", {min: 1, integer: true});
    if (data.kind && data.location !== "cargo") equipmentKinds.push(data.kind);
    if (data.kind === "spoiler" && data.location !== "cargo") {
      if (watercraft) errors.push("Personal watercraft cannot mount a spoiler.");
      else spoiler = true;
      continue;
    }
    if (data.kind === "oars" && data.location !== "cargo") {
      if (watercraft) errors.push("Oars can only be carried on rowboats and dinghies.");
      else oarItems += count;
      continue;
    }
    if (fuelTankItem(item)) {
      const record = data.gas;
      if (!record || typeof record !== "object" || !Object.hasOwn(FUEL_TANKS, record.tank) || !Number.isSafeInteger(record.gallons) || record.gallons < 1) {
        errors.push("A fuel tank needs a type and a whole number of gallons."); continue;
      }
      const tank = fuelTank(record.tank, record.gallons);
      itemWeight += tank.weight + tank.fuelWeight;
      itemCost += tank.cost + tank.fuelCost;
      if (data.location === "cargo") errors.push("Install a fuel tank in the hull, not in cargo.");
      else { tankGallons += record.gallons; tanks++; }
      continue;
    }
    if (data.kind === "laserBattery" && data.location !== "cargo") batteries += count;
    const ammo = finite(data.ammunition?.max ?? 0, "Loaded ammunition", {min: 0, integer: true});
    nonnegative(data.ammoWeight ?? 0, "Ammunition weight");
    nonnegative(data.ammoCost ?? 0, "Ammunition cost");
    const primaryLoad = roundsPrice(data, data.rounds, ammo);
    let extraMagCost = 0, extraMagWeight = 0, extraMagSpaces = 0;
    for (const mag of data.magazines ?? []) {
      const rounds = finite(mag.ammunition?.max ?? 0, "Extra magazine capacity", {min: 0, integer: true});
      const load = roundsPrice(data, mag.rounds, rounds);
      extraMagWeight += (15 + load.weight) * count;
      extraMagCost += (50 + load.cost) * count;
      extraMagSpaces += count;
    }
    if (data.magazineSwitch) extraMagCost += 250 * count;
    itemWeight += (nonnegative(data.weight ?? 0, "Equipment weight") + primaryLoad.weight + frozenBodyWeight(item)) * count + extraMagWeight;
    itemCost += (nonnegative(data.cost ?? 0, "Equipment cost") + primaryLoad.cost) * count + extraMagCost;
    const patch = item.type === "weapon" ? installedPatch(data) : {cost: 0, weight: 0};
    itemWeight += patch.weight * count; itemCost += patch.cost * count; fittedGearCost += patch.cost * count;
    const space = nonnegative(data.spaces ?? 0, "Equipment space") * count;
    if (data.location === "cargo") {
      if(data.ammoEjector||data.stabilized||data.protectedAmmo) {
        const gear=retainedFittings(data);
        itemCost+=gear.cost*count; fittedGearCost+=gear.cost*count; itemWeight+=gear.weight*count;
      }
      cargoUsed += space + extraMagSpaces;
    } else {
      if (data.kind === "turret") turrets.push(item);
      if (!(item.type === "weapon" && isTurretMount(data.mount)) && !podded(item)) itemSpaces += space;
      itemSpaces += extraMagSpaces;
      if (item.type === "weapon" && !podded(item)) {
        const mount = data.mount ?? "front";
        mountSpaces[mount] = (mountSpaces[mount] ?? 0) + space;
        if (!grasshopper && (data.kind === "bomb" || data.kind === "clusterBomb")) errors.push("Bombs and cluster bombs can only be carried by aircraft.");
        const mountErr = boatWeaponMountError(body, data.kind, mount);
        if (mountErr) errors.push(mountErr);
        const mountRefusal = restrictedMountRefusal(data, body);
        if (mountRefusal) errors.push(mountRefusal);
        if (watercraft && !["front", "rear"].includes(mount)) errors.push("Personal watercraft weapons mount only on front or rear.");
      }
    }
  }
  itemSpaces += tankSpaces(tankGallons);
  itemCost += new Set(items.filter(item => item.type === "weapon" && (item.system ?? item).link).map(item => (item.system ?? item).link)).size * 50;

  const gas = isGasEngine(plant) && !isTruckEngine(plant);
  if (gas && !tanks) errors.push("A combustion engine needs an installed fuel tank.");

  // Turret checks (pp. 67-68).
  const turretCapacity = BOAT_TURRET_CAPACITY[body] ?? 0;
  const maxTurrets = body === "yacht" && boatTop === "full" ? 2 : turretCapacity > 0 && boatTop !== "none" ? 1 : 0;
  if (grasshopper && turrets.some(item => !(item.system ?? item).popUp || turretPlace(item) === BACK_TURRET)) {
    errors.push("A convertible helicopter can only mount an underbody pop-up turret.");
  }
  if (turrets.length > maxTurrets) {
    errors.push(boat && boatTop === "none" ? "Mounting a turret on a boat requires a full or half boat top." : `This ${boat ? "boat" : "watercraft"} supports at most ${maxTurrets} turret(s).`);
  }
  for (const turret of turrets) {
    const cap = nonnegative((turret.system ?? turret).capacity ?? 0, "Turret capacity");
    const place = turretPlace(turret);
    if (cap > turretCapacity || (mountSpaces[place] ?? 0) > cap) errors.push("Turret capacity exceeded for this boat.");
  }

  if (grasshopper) {
    itemCost += GRASSHOPPER_SPEC.cost;
    itemSpaces += GRASSHOPPER_SPEC.extraPlantSpaces;
  }

  const totalOars = finite(oars ?? 0, "Oars", {min: 0, integer: true}) + oarItems;
  const result = watercraft
    ? watercraftDesign({
        body, plant, engineMods, hydrofoils, metalHydrofoils, streamlined, sloped,
        armor, metal, armorType, metalFinish, riderWeight: crew * 150,
        used: itemSpaces, otherWeight: itemWeight, otherCost: itemCost,
        hasTurret: turrets.length > 0, equipmentKinds
      })
    : boatDesign({
        body, plant, engineMods, propellers: propellers || null, jetDrive,
        top: boatTop, deck: boatDeck, hydrofoils, metalHydrofoils, twinHull, externalKeel, weightedKeel,
        oars: totalOars, spoiler, streamlined, sloped, armor, metal, armorType, metalFinish,
        crew, passengers, used: itemSpaces, cargoUsed, otherWeight: itemWeight, otherCost: itemCost,
        grasshopper, equipmentKinds
      });

  const grasshopperResult = grasshopper
    ? grasshopperSpec({body, plant, weight: result.weight, cacr, extraMainBlades, extraTailBlades, retractableLandingGear})
    : null;
  if (grasshopperResult) errors.push(...grasshopperResult.errors);

  // Boats observe the 1/3 hull space per facing rule; personal watercraft are exempt (p. 68).
  if (boat) {
    const facingLimit = Math.floor(result.spaces / 3);
    for (const [face, usedFace] of Object.entries(mountSpaces)) {
      if (!isTurretMount(face) && usedFace > facingLimit) {
        errors.push("Weapon space on a facing exceeds one third of boat space.");
        break;
      }
    }
  }
  if (budget && result.cost > budget) errors.push("Budget exceeded.");

  const allErrors = [...errors, ...result.errors];
  const power = gas ? gasEngine(plant, engineMods).power : isBoatPlant(plant) ? BOAT_PLANTS[plant][4] : grasshopper && isHelicopterPlant(plant) ? HELICOPTER_PLANTS[plant][4] : 0;
  return {
    weight: result.weight,
    cycleWeight: result.weight,
    sidecar: null,
    cost: result.cost,
    fittedGearCost,
    maxLoad: result.maxLoad,
    spaces: result.spaces,
    usedSpaces: result.usedSpaces,
    cargoSpaces: result.cargoSpaces ?? 0,
    cargoUsed: result.cargoUsed ?? 0,
    handlingClass: result.handlingClass,
    foilHandlingClass: result.foilHandlingClass,
    wheelProfiles: [],
    tireMismatch: false,
    tireDP: 0,
    tireCost: 0,
    tireWeight: 0,
    wheels: 0,
    plantDP: result.plantDP,
    plantOwnDP: result.plantDP,
    capacitors: 0,
    power,
    powerCapacity: gas ? batteries * LASER_BATTERY.powerUnits : result.powerUnits ?? 0,
    acceleration: result.acceleration,
    topSpeed: result.topSpeed,
    topSpeedFoils: result.topSpeedFoils,
    draft: result.draft,
    ...(boat ? {propellers: result.propellers, propellerDP: result.propellerDP, jetDrive: result.jetDrive} : {}),
    hydrofoilDP: result.hydrofoilDP,
    ...(grasshopperResult ? {grasshopper: grasshopperResult} : {}),
    ...(gas ? {engine: {mods: engineMods, mpg: result.mpg, laggedAcceleration: gasEngine(plant, engineMods).laggedAcceleration, tankGallons}} : {}),
    errors: allErrors,
    valid: allErrors.length === 0
  };
}

// Hovercraft construction integration (Compendium 1990 pp. 69-71; gated behind HOVERCRAFT_OFFERED).
function hoverConstruction({
  body, plant = "boatLarge", engineMods = [], thrustFans = 3, turbofans = false, skirtType = "standard",
  skirts = null, skirtFireproof = false, skirtGuards = [], fanArmor = [], fanArmorType = "plastic",
  verticalStabilizer = false, grasshopper = false, cacr = false, extraMainBlades = 0, extraTailBlades = 0, retractableLandingGear = false,
  armor = {}, armorType = "plastic", metal = {}, metalFinish = "plain",
  crew = 1, gunners = 0, passengers = 0, items = [], budget = 0, streamlined = false, sloped = false
}) {
  const oversized = isOversizedHover(body);
  [crew, gunners, passengers].forEach(value => finite(value, "Crew count", {min: 0, integer: true}));
  nonnegative(budget, "Budget");
  const errors = [];
  if (crew - gunners !== 1) errors.push("Allocate one pilot and count each gunner among the crew.");
  if (grasshopper && !helicoptersAvailable()) errors.push("Convertible helicopters are not enabled yet.");

  let itemCost = 0, itemWeight = 0, itemSpaces = 0, cargoUsed = 0, fittedGearCost = 0;
  let tankGallons = 0, tanks = 0, batteries = 0;
  let hasStabilizer = Boolean(verticalStabilizer);
  const equipmentKinds = [];
  const mountSpaces = {};
  const turrets = [];
  const gas = isGasEngine(plant) && !isTruckEngine(plant);
  const plantSpaces = gas ? gasEngine(plant, engineMods).spaces : isBoatPlant(plant) ? BOAT_PLANTS[plant][2] : grasshopper && isHelicopterPlant(plant) ? HELICOPTER_PLANTS[plant][2] : 0;
  const plantAttached = items.map(item => item.system ?? item).filter(data => data.location !== "cargo" && (data.kind === "laserBattery" || data.requiresPlant)).reduce((total, data) => total + (Number(data.spaces) || 0) * (data.quantity ?? 1), 0);

  for (const item of items) {
    const data = item.system ?? item;
    if (data.onSidecar) { errors.push("Hovercraft do not mount sidecars."); continue; }
    const count = finite(data.quantity ?? 1, "Quantity", {min: 1, integer: true});
    if (data.kind && data.location !== "cargo") equipmentKinds.push(data.kind);
    if (data.kind === "verticalStabilizer" && data.location !== "cargo") {
      hasStabilizer = true;
      continue;
    }
    if (fuelTankItem(item)) {
      const record = data.gas;
      if (!record || typeof record !== "object" || !Object.hasOwn(FUEL_TANKS, record.tank) || !Number.isSafeInteger(record.gallons) || record.gallons < 1) {
        errors.push("A fuel tank needs a type and a whole number of gallons."); continue;
      }
      if (count !== 1) { errors.push("Record each fuel tank as a separate item."); continue; }
      const tank = fuelTank(record.tank, record.gallons);
      itemWeight += tank.weight + tank.fuelWeight;
      itemCost += tank.cost + tank.fuelCost;
      if (data.location === "cargo") errors.push("Install a fuel tank in the hull, not in cargo.");
      else { tankGallons += record.gallons; tanks++; }
      continue;
    }
    if (data.kind === "laserBattery" && data.location !== "cargo") batteries += count;
    let podExtra = {weight: 0, cost: 0};
    if (data.kind === POD_KIND && data.location !== "cargo") {
      try { podExtra = podConstruction(data); } catch { /* reported by podErrors below */ }
    }
    const ammo = finite(data.ammunition?.max ?? 0, "Loaded ammunition", {min: 0, integer: true});
    nonnegative(data.ammoWeight ?? 0, "Ammunition weight");
    nonnegative(data.ammoCost ?? 0, "Ammunition cost");
    const primaryLoad = roundsPrice(data, data.rounds, ammo);
    let extraMagCost = 0, extraMagWeight = 0, extraMagSpaces = 0;
    for (const mag of data.magazines ?? []) {
      const rounds = finite(mag.ammunition?.max ?? 0, "Extra magazine capacity", {min: 0, integer: true});
      const load = roundsPrice(data, mag.rounds, rounds);
      extraMagWeight += (15 + load.weight) * count;
      extraMagCost += (50 + load.cost) * count;
      extraMagSpaces += count;
    }
    if (data.magazineSwitch) extraMagCost += 250 * count;
    itemWeight += (nonnegative(data.weight ?? 0, "Equipment weight") + podExtra.weight + primaryLoad.weight + frozenBodyWeight(item)) * count + extraMagWeight;
    itemCost += (nonnegative(data.cost ?? 0, "Equipment cost") + podExtra.cost + primaryLoad.cost) * count + extraMagCost;
    const patch = item.type === "weapon" ? installedPatch(data) : {cost: 0, weight: 0};
    itemWeight += patch.weight * count; itemCost += patch.cost * count; fittedGearCost += patch.cost * count;
    const space = nonnegative(data.spaces ?? 0, "Equipment space") * count;
    if (data.location === "cargo") {
      cargoUsed += space + extraMagSpaces;
    } else {
      if (data.kind === "turret") turrets.push(item);
      if (!(item.type === "weapon" && isTurretMount(data.mount)) && !podded(item)) itemSpaces += space;
      itemSpaces += extraMagSpaces;
      if (item.type === "weapon" && !podded(item)) {
        const mount = data.mount ?? "front";
        mountSpaces[mount] = (mountSpaces[mount] ?? 0) + space;
        if (!grasshopper && (data.kind === "bomb" || data.kind === "clusterBomb")) errors.push("Bombs and cluster bombs can only be carried by aircraft.");
        if (!oversized && isBackHalf(mount)) errors.push("Only an oversized hovercraft has a back half to mount a weapon on.");
        const mountErr = hoverWeaponMountError(body, data.kind, mount);
        if (mountErr) errors.push(mountErr);
      }
      if (item.type === "weapon") {
        const mountRefusal = restrictedMountRefusal(data, body);
        if (mountRefusal) errors.push(mountRefusal);
      }
      if (componentArmorFitted(data)) {
        const set = componentArmorShared(items, item), own = entry => nonnegative((entry.system ?? entry).spaces ?? 0, "Equipment space") + ((entry.system ?? entry).magazines ?? []).length;
        if (!set || (set[0].id ?? set[0]._id) === (item.id ?? item._id)) {
          const shell = componentArmorBuild(componentArmorFitted(data), data.kind === "plant" ? plantSpaces + plantAttached : set ? set.reduce((total, entry) => total + own(entry), 0) : own(item));
          itemWeight += shell.weight; itemCost += shell.cost; fittedGearCost += shell.cost;
          if (item.type === "weapon" && isTurretMount(data.mount)) mountSpaces[data.mount] = (mountSpaces[data.mount] ?? 0) + shell.space;
          else itemSpaces += shell.space;
        }
      }
      if (fireInsulated(data)) {
        const jacket = fireInsulationBuild(fireInsulationCovered(item, {plantSpaces}));
        itemWeight += jacket.weight; itemCost += jacket.cost; fittedGearCost += jacket.cost;
        if (item.type === "weapon" && isTurretMount(data.mount)) mountSpaces[data.mount] = (mountSpaces[data.mount] ?? 0) + jacket.space;
        else itemSpaces += jacket.space;
      }
    }
  }
  itemSpaces += tankSpaces(tankGallons);
  itemCost += new Set(items.filter(item => item.type === "weapon" && (item.system ?? item).link).map(item => (item.system ?? item).link)).size * 50;

  if (gas && !tanks) errors.push("A combustion engine needs an installed fuel tank.");
  errors.push(...podErrors(items, body));
  errors.push(...componentArmorErrors(items, {plantSpaces}));
  errors.push(...fireInsulationErrors(items, {plantSpaces}));

  // Turret, rocket platform and vertical stabilizer compatibility checks (p. 71).
  const turretCapacity = HOVER_TURRET_CAPACITY[body] ?? 0;
  const maxTurrets = oversized ? (hasStabilizer ? 1 : 2) : (hasStabilizer ? 0 : 1);
  const turretCount = turrets.reduce((sum, item) => sum + ((item.system ?? item).quantity ?? 1), 0);
  if (turretCount > maxTurrets) {
    errors.push(hasStabilizer && !oversized
      ? "A non-oversized hovercraft with a vertical stabilizer cannot mount a turret or rocket platform."
      : `This hovercraft supports at most ${maxTurrets} top mount(s).`);
  }
  if (turrets.filter(item => (item.system ?? item).manned === true).length > 1) {
    errors.push("Only one of a vehicle's turrets can be a gunner's turret.");
  }
  if (!oversized && hasStabilizer && items.some(item => (item.system ?? item).kind === POD_KIND && (item.system ?? item).mount === "top" && (item.system ?? item).location !== "cargo")) {
    errors.push("A non-oversized hovercraft with a vertical stabilizer cannot mount a top weapon pod.");
  }
  if (!oversized && turrets.some(item => turretPlace(item) === BACK_TURRET)) {
    errors.push("Only an oversized hovercraft can mount a back turret.");
  }
  if (oversized && hasStabilizer && turrets.some(item => turretPlace(item) === BACK_TURRET)) {
    errors.push("A vertical stabilizer occupies the top back on an oversized hovercraft; mount the turret at the front top.");
  }
  if (oversized && turretCount === 2 && (turrets.length !== 2 || turretPlace(turrets[0]) === turretPlace(turrets[1]))) {
    errors.push("An oversized hovercraft's two turrets sit one at the front top and one at the back top.");
  }
  for (const place of TURRET_MOUNTS) {
    const turret = turrets.find(item => turretPlace(item) === place);
    const data = turret ? (turret.system ?? turret) : null;
    const manned = data?.manned === true ? data : null;
    const cap = data ? nonnegative(data.capacity ?? 0, "Turret capacity") : 0;
    const usedOnMount = mountSpaces[place] ?? 0;
    const say = message => errors.push(place === BACK_TURRET ? `Back turret: ${message}` : message);
    if (!turret) {
      if (usedOnMount > 0) say("Turret capacity exceeded or no suitable turret is installed.");
      continue;
    }
    if (rocketPlatform(data)) {
      if (cap > bodyPlatformCapacity(body) || usedOnMount > cap) say("Rocket platform capacity exceeded for this hovercraft.");
      if (items.some(item => item.type === "weapon" && (item.system ?? item).mount === place && (item.system ?? item).location !== "cargo" && !podded(item) && !platformRocket(item))) {
        say("A rocket platform holds only rockets that are fired once.");
      }
      if (data.popUp) say("A rocket platform cannot be a pop-up turret.");
    } else if (cap > turretCapacity || usedOnMount > cap - (manned ? GUNNER_TURRET.gunnerSpaces : 0)) {
      say(manned && cap <= turretCapacity ? "Turret capacity exceeded: the gunner takes two of the turret's spaces." : "Turret capacity exceeded or no suitable turret is installed.");
    }
    if (manned && (rocketPlatform(manned) || cap < GUNNER_TURRET.least)) say("A gunner's turret is a turret of three spaces or more.");
    if (manned && manned.universal === true) say("A gunner's turret cannot be built as a universal turret.");
  }

  const mannedTurret = turrets.some(item => (item.system ?? item).manned === true);
  if (grasshopper) {
    itemCost += GRASSHOPPER_SPEC.cost;
    itemSpaces += GRASSHOPPER_SPEC.extraPlantSpaces;
    if (turrets.some(item => !(item.system ?? item).popUp || turretPlace(item) === BACK_TURRET)) {
      errors.push("A convertible helicopter can only mount an underbody pop-up turret.");
    }
  }
  const result = hoverDesign({
    body, plant, engineMods, thrustFans, turbofans, skirtType, skirts, skirtFireproof, skirtGuards, fanArmor, fanArmorType,
    verticalStabilizer: hasStabilizer, streamlined, sloped, armor, metal, armorType, metalFinish,
    crew, turretGunner: mannedTurret && gunners > 0, passengers, used: itemSpaces, cargoUsed, otherWeight: itemWeight, otherCost: itemCost, grasshopper, equipmentKinds
  });
  const grasshopperResult = grasshopper
    ? grasshopperSpec({body, plant, weight: result.weight, cacr, extraMainBlades, extraTailBlades, retractableLandingGear})
    : null;
  if (grasshopperResult) errors.push(...grasshopperResult.errors);

  // 1/3 hull spaces per side limitation (p. 71).
  const facingLimit = result.spaces / 3;
  for (const [face, usedFace] of Object.entries(mountSpaces)) {
    if (!isTurretMount(face) && usedFace > facingLimit + 1e-9) {
      errors.push("Weapon space on a facing exceeds one third of hovercraft space.");
      break;
    }
  }
  if (budget && result.cost > budget) errors.push("Budget exceeded.");

  const allErrors = [...errors, ...result.errors];
  const power = gas ? gasEngine(plant, engineMods).power : isBoatPlant(plant) ? BOAT_PLANTS[plant][4] : grasshopper && isHelicopterPlant(plant) ? HELICOPTER_PLANTS[plant][4] : 0;
  const topSpeed = workingPods(items).length ? podTopSpeed(result.topSpeed) : result.topSpeed;
  const handlingClass = result.handlingClass - podHandlingLoss(items);
  return {
    weight: result.weight,
    cycleWeight: result.weight,
    sidecar: null,
    cost: result.cost,
    fittedGearCost,
    maxLoad: result.maxLoad,
    spaces: result.spaces,
    usedSpaces: result.usedSpaces,
    cargoSpaces: result.cargoSpaces,
    cargoUsed: result.cargoUsed,
    handlingClass,
    wheelProfiles: [],
    tireMismatch: false,
    tireDP: 0,
    tireCost: 0,
    tireWeight: 0,
    wheels: 0,
    plantDP: result.plantDP,
    plantOwnDP: result.plantDP,
    fanDP: result.fanDP,
    thrustFans: result.thrustFans,
    turbofans: result.turbofans,
    verticalStabilizer: result.verticalStabilizer,
    skirtDPs: result.skirtDPs,
    rearTurretBlocked: result.rearTurretBlocked,
    capacitors: 0,
    power,
    powerCapacity: gas ? batteries * LASER_BATTERY.powerUnits : result.powerUnits ?? 0,
    acceleration: result.acceleration,
    topSpeed,
    ...(grasshopperResult ? {grasshopper: grasshopperResult} : {}),
    ...(gas ? {engine: {mods: engineMods, mpg: result.mpg, laggedAcceleration: gasEngine(plant, engineMods).laggedAcceleration, tankGallons}} : {}),
    errors: allErrors,
    valid: allErrors.length === 0
  };
}

// Helicopter construction integration (Compendium 1990 pp. 72-74; Deluxe 1985 pp. 48-52).
function helicopterConstruction({
  ruleset = CLASSIC_RULESET,
  body, plant = "heliSmall", stowaway = false, cacr = false, extraMainBlades = 0, extraTailBlades = 0,
  improvedTail = false, weaponWingSize = 0, wingArmor = 0, maneuverFoils = 0, pontoons = false, retractableLandingGear = false,
  mainRotorArmor = 0, tailRotorArmor = 0, armor = {}, armorType = "plastic", metal = {}, metalFinish = "plain",
  crew = 1, gunners = 0, passengers = 0, items = [], budget = 0
}) {
  const deluxe = isDeluxeRuleset(ruleset);
  [crew, gunners, passengers].forEach(value => finite(value, "Crew count", {min: 0, integer: true}));
  nonnegative(budget, "Budget");
  const errors = [];
  if (crew - gunners !== 1) errors.push("Allocate one pilot and count each gunner among the crew.");

  let itemCost = 0, itemWeight = 0, itemSpaces = 0, cargoUsed = 0, fittedGearCost = 0;
  const wingLoads=[];
  let wings;
  try {wings=wingPair(body,weaponWingSize,wingArmor);} catch(error){errors.push(error.message);}
  itemCost+=wings?.cost??0; itemWeight+=wings?.weight??0;
  const rack=bombLoad(body,items).capacity;
  let backWeaponSpaces = 0, sideBottomCargoSpaces = 0, stretcherSeats = 0, batteries = 0;
  const equipmentKinds = [];
  const mountSpaces = {};
  const turrets = [];
  const plantSpaces = isHelicopterPlant(plant) ? HELICOPTER_PLANTS[plant][2] : 0;
  const plantAttached = items.map(item => item.system ?? item).filter(data => data.location !== "cargo" && (data.kind === "laserBattery" || data.requiresPlant)).reduce((total, data) => total + (Number(data.spaces) || 0) * (data.quantity ?? 1), 0);

  for (const item of items) {
    const data = item.system ?? item;
    if (data.onSidecar) { errors.push("Helicopters do not mount sidecars."); continue; }
    const count = finite(data.quantity ?? 1, "Quantity", {min: 1, integer: true});
    if (data.kind && data.location !== "cargo") equipmentKinds.push(data.kind);
    if (data.kind === "laserBattery" && data.location !== "cargo") batteries += count;
    if (data.kind === "skidStretcher" && data.location !== "cargo") stretcherSeats += count;
    let podExtra = {weight: 0, cost: 0};
    if (data.kind === POD_KIND && data.location !== "cargo") {
      try { podExtra = podConstruction(data); } catch { /* reported by podErrors below */ }
    }
    const ammo = finite(data.ammunition?.max ?? 0, "Loaded ammunition", {min: 0, integer: true});
    nonnegative(data.ammoWeight ?? 0, "Ammunition weight");
    nonnegative(data.ammoCost ?? 0, "Ammunition cost");
    const primaryLoad = roundsPrice(data, data.rounds, ammo);
    let extraMagCost = 0, extraMagWeight = 0, extraMagSpaces = 0;
    for (const mag of data.magazines ?? []) {
      const rounds = finite(mag.ammunition?.max ?? 0, "Extra magazine capacity", {min: 0, integer: true});
      const load = roundsPrice(data, mag.rounds, rounds);
      extraMagWeight += (15 + load.weight) * count;
      extraMagCost += (50 + load.cost) * count;
      extraMagSpaces += count;
    }
    if (data.magazineSwitch) extraMagCost += 250 * count;
    const weightBefore = itemWeight;
    itemWeight += (nonnegative(data.weight ?? 0, "Equipment weight") + podExtra.weight + primaryLoad.weight + frozenBodyWeight(item)) * count + extraMagWeight;
    itemCost += (nonnegative(data.cost ?? 0, "Equipment cost") + podExtra.cost + primaryLoad.cost) * count + extraMagCost;
    const patch = item.type === "weapon" ? installedPatch(data) : {cost: 0, weight: 0};
    itemWeight += patch.weight * count; itemCost += patch.cost * count; fittedGearCost += patch.cost * count;
    const space = nonnegative(data.spaces ?? 0, "Equipment space") * count;
    if (data.location === "cargo") {
      if(data.ammoEjector||data.stabilized||data.protectedAmmo) {
        const gear=retainedFittings(data);
        itemCost+=gear.cost*count; fittedGearCost+=gear.cost*count; itemWeight+=gear.weight*count;
      }
      cargoUsed += space + extraMagSpaces;
    } else {
      if (data.kind === "turret") turrets.push(item);
      const inWing=data.wingSide&&!podded(item)&&data.kind!==POD_KIND;
      if (data.kind === "rotorCamera") {
        try { rotorCamera(data.naval, items); } catch (error) { errors.push(error.message); }
      }
      if (data.ammoEjector || data.stabilized) {
        try {
          const gear = accessoryPrice(data);
          itemCost += gear.cost; fittedGearCost += gear.cost; itemWeight += gear.weight;
        } catch (error) { errors.push(error.message); }
      }
      if (data.protectedAmmo) {
        const storage = storageWeight(data);
        if (inWing || storage === null) errors.push("Protected storage requires an internal volatile weapon with separately weighed ammunition.");
        else {
          itemCost += PROTECTED_STORAGE.cost; fittedGearCost += PROTECTED_STORAGE.cost; itemWeight += storage;
          if (data.mount === "rear") backWeaponSpaces++;
          else itemSpaces++;
          const face = data.mount ?? "front";
          if (!isTurretMount(face)) mountSpaces[face] = (mountSpaces[face] ?? 0) + 1;
        }
      }
      if (item.type === "weapon" && !podded(item)) {
        const mount = data.mount ?? "front";
        if(rack&&isBomb(data))continue; // External load already counted in weight and price.
        const mountErr = helicopterWeaponMountError(body, data.kind, mount);
        if (mountErr) errors.push(mountErr);
        if (isBackHalf(mount)) errors.push("Helicopters have six standard armor facings and no back-half weapon mounts.");
        if (!inWing) mountSpaces[mount] = (mountSpaces[mount] ?? 0) + space;
        if (!inWing && mount === "rear") {
          backWeaponSpaces += space + extraMagSpaces;
        } else if (!inWing) {
          itemSpaces += (isTurretMount(mount)?0:space) + extraMagSpaces;
        }
      } else if (!inWing) {
        itemSpaces += (podded(item)?0:space) + extraMagSpaces;
      }
      if (item.type === "weapon") {
        const mountRefusal = restrictedMountRefusal(data, body);
        if (mountRefusal) errors.push(mountRefusal);
      }
      if (componentArmorFitted(data)) {
        const set = componentArmorShared(items, item), own = entry => nonnegative((entry.system ?? entry).spaces ?? 0, "Equipment space") + ((entry.system ?? entry).magazines ?? []).length;
        if (!set || (set[0].id ?? set[0]._id) === (item.id ?? item._id)) {
          const shell = componentArmorBuild(componentArmorFitted(data), data.kind === "plant" ? plantSpaces + plantAttached : set ? set.reduce((total, entry) => total + own(entry), 0) : own(item));
          itemWeight += shell.weight; itemCost += shell.cost; fittedGearCost += shell.cost;
          if (item.type === "weapon" && isTurretMount(data.mount)) mountSpaces[data.mount] = (mountSpaces[data.mount] ?? 0) + shell.space;
          else itemSpaces += shell.space;
        }
      }
      if (fireInsulated(data)) {
        const jacket = fireInsulationBuild(fireInsulationCovered(item, {plantSpaces}));
        itemWeight += jacket.weight; itemCost += jacket.cost; fittedGearCost += jacket.cost;
        if (item.type === "weapon" && isTurretMount(data.mount)) mountSpaces[data.mount] = (mountSpaces[data.mount] ?? 0) + jacket.space;
        else itemSpaces += jacket.space;
      }
      // Balance the complete installed load, including its ammunition, fittings and protection.
      wingLoads.push({data, space: space + extraMagSpaces, weight: itemWeight - weightBefore});
    }
  }
  itemCost += new Set(items.filter(item => item.type === "weapon" && (item.system ?? item).link).map(item => (item.system ?? item).link)).size * 50;

  if(wings)errors.push(...wingFitErrors({body,weaponWingSize,wingArmor,maneuverFoils},wingLoads));
  errors.push(...podErrors(items, body));
  errors.push(...componentArmorErrors(items, {plantSpaces}));
  errors.push(...fireInsulationErrors(items, {plantSpaces}));
  if (items.some(item => (item.system ?? item).kind === POD_KIND && (item.system ?? item).mount === "top" && (item.system ?? item).location !== "cargo")) {
    errors.push("Helicopters cannot mount a top weapon pod due to the main rotor.");
  }

  // Turret checks (p. 72): single bottom-mounted turret only (no turretBack).
  const turretCapacity = HELICOPTER_TURRET_CAPACITY[body] ?? 0;
  const turretCount = turrets.reduce((sum, item) => sum + ((item.system ?? item).quantity ?? 1), 0);
  if (turretCount > 1) errors.push("A helicopter carries at most one bottom-mounted turret.");
  if (turrets.some(item => turretPlace(item) === BACK_TURRET)) errors.push("Helicopters cannot mount a back turret.");
  for (const place of TURRET_MOUNTS) {
    const turret = turrets.find(item => turretPlace(item) === place);
    const data = turret ? (turret.system ?? turret) : null;
    const manned = data?.manned === true ? data : null;
    const cap = data ? nonnegative(data.capacity ?? 0, "Turret capacity") : 0;
    const usedOnMount = mountSpaces[place] ?? 0;
    if (!turret) {
      if (usedOnMount > 0) errors.push("Turret capacity exceeded or no suitable turret is installed.");
      continue;
    }
    if (rocketPlatform(data)) {
      if (cap > bodyPlatformCapacity(body, {ruleset}) || usedOnMount > cap) errors.push("Rocket platform capacity exceeded for this helicopter.");
      if (items.some(item => item.type === "weapon" && (item.system ?? item).mount === place && (item.system ?? item).location !== "cargo" && !podded(item) && !platformRocket(item))) {
        errors.push("A rocket platform holds only rockets that are fired once.");
      }
      if (data.popUp) errors.push("A rocket platform cannot be a pop-up turret.");
    } else if (cap > turretCapacity || usedOnMount > cap - (manned ? GUNNER_TURRET.gunnerSpaces : 0)) {
      errors.push(manned && cap <= turretCapacity ? "Turret capacity exceeded: the gunner takes two of the turret's spaces." : "Turret capacity exceeded or no suitable turret is installed.");
    }
    if (manned && (rocketPlatform(manned) || cap < GUNNER_TURRET.least)) errors.push("A gunner's turret is a turret of three spaces or more.");
    if (!deluxe && manned && manned.universal === true) errors.push("A gunner's turret cannot be built as a universal turret.");
  }

  const mannedTurret = turrets.some(item => (item.system ?? item).manned === true);
  // Skid stretchers each carry 1 extra passenger outside internal space (p. 73); only usable when skids are present.
  const activeStretchers = retractableLandingGear ? 0 : stretcherSeats;
  const cabinPassengers = Math.max(0, passengers - activeStretchers);
  const stretcherPassengerWeight = Math.min(passengers, activeStretchers) * 150;
  const result = helicopterDesign({
    ruleset, body, plant, stowaway, cacr, extraMainBlades, extraTailBlades, improvedTail, maneuverFoils,
    pontoons, retractableLandingGear, mainRotorArmor, tailRotorArmor, weaponWingSize, wingArmor, armor, metal, armorType, metalFinish,
    crew, turretGunner: mannedTurret && gunners > 0, passengers: cabinPassengers,
    used: itemSpaces, cargoUsed, backWeaponSpaces, sideBottomCargoSpaces,
    otherWeight: itemWeight + stretcherPassengerWeight, otherCost: itemCost, equipmentKinds
  });

  // 1/3 hull spaces per facing limitation (p. 72).
  const facingLimit = result.spaces / 3;
  for (const [face, usedFace] of Object.entries(mountSpaces)) {
    if (!isTurretMount(face) && usedFace > facingLimit + 1e-9) {
      errors.push("Weapon space on a facing exceeds one third of helicopter space.");
      break;
    }
  }
  if (budget && result.cost > budget) errors.push("Budget exceeded.");

  const allErrors = [...errors, ...result.errors];
  const power = isHelicopterPlant(plant) ? HELICOPTER_PLANTS[plant][4] : 0;
  const topSpeed = workingPods(items).length ? podTopSpeed(result.topSpeed) : result.topSpeed;
  const handlingClass = result.handlingClass - podHandlingLoss(items);
  return {
    weight: result.weight,
    cycleWeight: result.weight,
    sidecar: null,
    cost: result.cost,
    fittedGearCost,
    maxLoad: result.maxLoad,
    spaces: result.spaces,
    usedSpaces: result.usedSpaces,
    cargoSpaces: result.cargoSpaces,
    cargoUsed: result.cargoUsed,
    handlingClass,
    foilHandlingClass: weaponWingSize ? handlingClass+1 : result.foilHandlingClass,
    foilManeuverReduction: weaponWingSize && maneuverFoils ? 1 : result.foilManeuverReduction,
    ...(weaponWingSize?{wings}:{}),
    wheelProfiles: retractableLandingGear ? Array.from({length: 3}, () => ({cost: 0, weight: 0, dp: 6})) : [],
    tireMismatch: false,
    tireDP: retractableLandingGear ? 6 : 0,
    tireCost: 0,
    tireWeight: 0,
    wheels: retractableLandingGear ? 3 : 0,
    plantDP: result.plantDP,
    plantOwnDP: result.plantDP,
    mainRotorDP: result.mainRotorDP,
    tailRotorDP: result.tailRotorDP,
    skidDP: result.skidDP,
    cacr: result.cacr,
    improvedTail: result.improvedTail,
    maneuverFoils: result.maneuverFoils,
    pontoons: result.pontoons,
    retractableLandingGear: result.retractableLandingGear,
    capacitors: 0,
    power,
    powerCapacity: result.powerUnits,
    acceleration: result.acceleration,
    topSpeed,
    topSpeedRetracted: result.topSpeedRetracted,
    errors: allErrors,
    valid: allErrors.length === 0
  };
}
