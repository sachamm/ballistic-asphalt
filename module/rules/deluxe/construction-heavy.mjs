// SPDX-License-Identifier: GPL-3.0-only
// Pure Original (Deluxe 1985) heavy construction rules: ten-wheel trucks, buses,
// car trailers, tractors, 40-foot semitrailers, helicopters, and car-only convertible
// helicopters (Deluxe 1985 pp. 37-52). Zero Foundry globals; no barrel re-exports.
import { choice, finite, nonnegative } from "../validation.mjs";
import { BASE_FACINGS, bodyFacings } from "../armor-locations.mjs";
import {
  BED_ARMOR,
  BUS_BODIES,
  BUS_PASSENGER_SPACES,
  BUS_PASSENGER_WEIGHT,
  CREW_SPACES,
  CREW_WEIGHT,
  LUXURY_BUS_PASSENGER_COST,
  LUXURY_BUS_PASSENGER_SPACES,
  LUXURY_BUS_PASSENGER_WEIGHT,
  OVERSIZED_CHASSIS,
  OVERSIZED_HANDLING_CLASS,
  OVERSIZED_WHEELS,
  TANK_MINIMUM_ARMOR,
  TRUCK_BEDS,
  TRUCK_CABS,
  TRUCK_PLANTS
} from "../oversized.mjs";
import {
  CAR_TRAILERS,
  CAR_TRAILER_SPECS,
  HITCH_RELEASES,
  TRAILER_HITCHES,
  isVanTrailer
} from "../car-trailers.mjs";
import {
  FULL_TRAILER_FRONT_OPTIONS,
  KINGPINS,
  SEMI_TRAILERS,
  TRACTOR_BODIES,
  TRACTOR_CHASSIS,
  TRACTOR_WHEELS,
  semiArmorPlaces,
  semiMaxTurrets,
  semiTrailerWheels,
  semiTurretCapacity
} from "../big-rigs.mjs";
import {
  HELICOPTER_ACCESSORIES,
  HELICOPTER_BODIES,
  HELICOPTER_PLANTS,
  HELICOPTER_REFUSED_KINDS,
  HELICOPTER_SKID_DP,
  helicopterAcceleration
} from "../helicopters.mjs";

const freezeRows = table =>
  Object.freeze(Object.fromEntries(Object.entries(table).map(([key, row]) => [key, Object.freeze([...row])])));

// --- Shared Deluxe Plastic Armor Table (4 types only; no metal or radarproof) ---

export const DELUXE_ARMOR_FACTORS = freezeRows({
  plastic: [1, 1],
  fireproof: [2, 1],
  reflective: [1.1, 1.1],
  reflectiveFireproof: [2.5, 1.1]
});

export const DELUXE_ARMOR_TYPES = Object.freeze(Object.keys(DELUXE_ARMOR_FACTORS));
export const isDeluxeArmorType = type => Object.hasOwn(DELUXE_ARMOR_FACTORS, type);

export function deluxeRound(value) {
  finite(value, "Value");
  return Math.round(value);
}

// --- Ten-Wheel Cabs, 15-Foot Load Beds, Truck Tires & Truck Plants (pp. 37-38) ---

export const DELUXE_TRUCK_CABS = freezeRows(TRUCK_CABS);
export const DELUXE_TRUCK_CAB_KEYS = Object.freeze(Object.keys(DELUXE_TRUCK_CABS));
export const isDeluxeTruckCab = body => Object.hasOwn(DELUXE_TRUCK_CABS, body);

export const DELUXE_TRUCK_BEDS = freezeRows(TRUCK_BEDS);
export const DELUXE_TRUCK_BED_KEYS = Object.freeze(Object.keys(DELUXE_TRUCK_BEDS));
export const isDeluxeTruckBed = bed => Object.hasOwn(DELUXE_TRUCK_BEDS, bed);

export const DELUXE_OVERSIZED_CHASSIS = freezeRows(OVERSIZED_CHASSIS);

// Truck tires (p. 37): [cost $, weight lb, DP]. Four discrete types only; solid tires are immune to spikes and debris.
export const DELUXE_TRUCK_TIRES = freezeRows({
  standard: [150, 60, 6],
  reinforced: [300, 80, 9],
  resistant: [600, 100, 14],
  solid: [1500, 150, 18]
});

export const DELUXE_TRUCK_TIRE_KEYS = Object.freeze(Object.keys(DELUXE_TRUCK_TIRES));
export const isDeluxeTruckTire = type => Object.hasOwn(DELUXE_TRUCK_TIRES, type);

export function deluxeTruckTire(
  type,
  { steelbelt = false, fireproof = false, radial = false, offroad = false, slick = false, snowTire = false } = {}
) {
  const [cost, weight, dp] = DELUXE_TRUCK_TIRES[choice(type, DELUXE_TRUCK_TIRE_KEYS, "Deluxe truck tire")];
  const errors = [];
  if (steelbelt) errors.push("Steelbelted truck tires are not available in Original (Deluxe 1985).");
  if (fireproof) errors.push("Fireproof truck tires are not available in Original (Deluxe 1985).");
  if (radial || offroad || slick || snowTire) {
    errors.push("Truck tires are not available as radial, off-road, racing, or snow tires.");
  }
  const solid = type === "solid";
  return { cost, weight, dp, spikeImmune: solid, debrisImmune: solid, errors };
}

// Electric truck plants (p. 37): [cost $, weight lb, spaces, DP, max load lb].
export const DELUXE_TRUCK_PLANTS = freezeRows(TRUCK_PLANTS);
export const DELUXE_TRUCK_PLANT_KEYS = Object.freeze(Object.keys(DELUXE_TRUCK_PLANTS));
export const isDeluxeTruckPlant = plant => Object.hasOwn(DELUXE_TRUCK_PLANTS, plant);

export const DELUXE_TRUCK_TOP_SPEED = 100;
export const DELUXE_TRUCK_POWER_UNITS = 200;
export const DELUXE_TRUCK_RECHARGE_COST = 100;
export const DELUXE_TRUCK_RECHARGE_MINUTES = 10;
export const DELUXE_TRUCK_ACCEL_LOW = 2.5;
export const DELUXE_TRUCK_ACCEL_HIGH = 5;
export const DELUXE_TRUCK_ACCEL_THRESHOLD = 25;

export function deluxeTruckPlantSpec(plant) {
  const [cost, weight, spaces, dp, maxLoad] = DELUXE_TRUCK_PLANTS[choice(plant, DELUXE_TRUCK_PLANT_KEYS, "Deluxe truck plant")];
  return {
    plant,
    cost,
    weight,
    spaces,
    dp,
    maxLoad,
    topSpeed: DELUXE_TRUCK_TOP_SPEED,
    powerUnits: DELUXE_TRUCK_POWER_UNITS,
    rechargeCost: DELUXE_TRUCK_RECHARGE_COST,
    rechargeMinutes: DELUXE_TRUCK_RECHARGE_MINUTES
  };
}

export function deluxeTruckTopSpeed(plantLoad, weight) {
  finite(plantLoad, "Plant load", { min: Number.EPSILON });
  finite(weight, "Weight", { min: Number.EPSILON });
  return weight > plantLoad ? 0 : DELUXE_TRUCK_TOP_SPEED;
}

export function deluxeTruckAcceleration(speed) {
  finite(speed, "Speed", { min: 0 });
  return speed < DELUXE_TRUCK_ACCEL_THRESHOLD ? DELUXE_TRUCK_ACCEL_LOW : DELUXE_TRUCK_ACCEL_HIGH;
}

// --- Buses & Luxury Seating (pp. 38, 46) ---

export const DELUXE_BUS_BODIES = freezeRows(BUS_BODIES);
export const DELUXE_BUS_BODY_KEYS = Object.freeze(Object.keys(DELUXE_BUS_BODIES));
export const isDeluxeBusBody = body => Object.hasOwn(DELUXE_BUS_BODIES, body);

export const DELUXE_BUS_MAX_TURRETS = Object.freeze({
  minibus: 1,
  bus30: 2,
  bus40: 2
});

export function deluxeBusMaxTurrets(body) {
  return DELUXE_BUS_MAX_TURRETS[choice(body, DELUXE_BUS_BODY_KEYS, "Deluxe bus body")];
}

// Luxury seating is legal on ALL three bus bodies (minibus p. 38; 30' and 40' buses p. 46).
export const DELUXE_BUS_LUXURY_BODIES = Object.freeze(["minibus", "bus30", "bus40"]);
export const DELUXE_LUXURY_SEATING = Object.freeze({
  spaces: LUXURY_BUS_PASSENGER_SPACES,
  weight: LUXURY_BUS_PASSENGER_WEIGHT,
  cost: LUXURY_BUS_PASSENGER_COST
});

export const deluxeBusLuxurySeatingAllowed = body => DELUXE_BUS_LUXURY_BODIES.includes(body);

export function deluxeLuxurySeatSources(body) {
  if (!isDeluxeBusBody(body)) return [];
  return [Object.freeze({ publication: "deluxe-1985", page: body === "minibus" ? 38 : 46 })];
}

const sumArmorPoints = (armor, places, label) =>
  places.reduce((sum, place) => sum + finite(armor?.[place] ?? 0, label, { min: 0, integer: true }), 0);

// Pure Deluxe 1985 ten-wheel truck / bus design totals and validation.
export function deluxeOversizedDesign({
  body,
  chassis = "standard",
  plant,
  tire = "standard",
  steelbelt = false,
  tireFireproof = false,
  radial = false,
  offroad = false,
  slick = false,
  snowTire = false,
  bed = "",
  armor = {},
  bedArmor = {},
  armorType = "plastic",
  crew = 1,
  passengers = 0,
  luxuryPassengers = 0,
  turrets = 0,
  used = 0,
  bedUsed = 0,
  otherWeight = 0,
  otherCost = 0
} = {}) {
  if (!isDeluxeBusBody(body) && !isDeluxeTruckCab(body)) {
    throw new RangeError(`Invalid Deluxe oversized body: ${body}`);
  }
  const bus = isDeluxeBusBody(body);
  const [bodyCost, bodyWeight, load, spaces, armorCost, armorWeight] = (bus ? DELUXE_BUS_BODIES : DELUXE_TRUCK_CABS)[body];
  const [chassisCost, chassisLoad] = DELUXE_OVERSIZED_CHASSIS[choice(chassis, Object.keys(DELUXE_OVERSIZED_CHASSIS), "chassis")];
  for (const [value, name] of [
    [crew, "Crew"],
    [passengers, "Passengers"],
    [luxuryPassengers, "Luxury passengers"],
    [turrets, "Turrets"]
  ]) {
    finite(value, name, { min: 0, integer: true });
  }
  for (const [value, name] of [
    [used, "Used spaces"],
    [bedUsed, "Used bed spaces"],
    [otherWeight, "Other weight"],
    [otherCost, "Other cost"]
  ]) {
    nonnegative(value, name);
  }

  const errors = [];
  let costFactor = 1;
  let weightFactor = 1;
  if (isDeluxeArmorType(armorType)) {
    [costFactor, weightFactor] = DELUXE_ARMOR_FACTORS[armorType];
  } else {
    errors.push(`Armor type "${armorType}" is not available in Original (Deluxe 1985).`);
  }

  let plantCost = 0;
  let plantWeight = 0;
  let plantSpaces = 0;
  let plantDP = 0;
  let plantLoad = 0;
  if (isDeluxeTruckPlant(plant)) {
    [plantCost, plantWeight, plantSpaces, plantDP, plantLoad] = DELUXE_TRUCK_PLANTS[plant];
  } else {
    errors.push(`Truck power plant "${plant}" is not available in Original (Deluxe 1985).`);
  }

  let wheel = { cost: 0, weight: 0, dp: 0, spikeImmune: false, debrisImmune: false, errors: [] };
  if (isDeluxeTruckTire(tire)) {
    wheel = deluxeTruckTire(tire, { steelbelt, fireproof: tireFireproof, radial, offroad, slick, snowTire });
    errors.push(...wheel.errors);
  } else {
    errors.push(`Truck tire "${tire}" is not available in Original (Deluxe 1985).`);
  }

  if (bus && bed) errors.push("A bus has no load bed.");
  if (bus && turrets > deluxeBusMaxTurrets(body)) {
    errors.push(`A ${body} can mount at most ${deluxeBusMaxTurrets(body)} turret${deluxeBusMaxTurrets(body) === 1 ? "" : "s"}.`);
  }
  const carried = !bus && bed ? DELUXE_TRUCK_BEDS[choice(bed, DELUXE_TRUCK_BED_KEYS, "load bed")] : null;
  const bodyPlaces = bus ? bodyFacings(body) : BASE_FACINGS;
  for (const [place, val] of Object.entries(armor ?? {})) {
    const pts = finite(val ?? 0, `Armor (${place})`, { min: 0, integer: true });
    if (pts > 0 && !bodyPlaces.includes(place)) {
      errors.push(`Armor facing "${place}" is not valid for ${body}.`);
    }
  }
  const bodyPoints = sumArmorPoints(armor, bodyPlaces, "Armor");
  const bedPlaces = !carried
    ? []
    : bed === "open"
      ? ["underbody"]
      : bed === "tipper"
        ? BASE_FACINGS.filter(place => place !== "top")
        : BASE_FACINGS;

  for (const [place, val] of Object.entries(bedArmor ?? {})) {
    const pts = finite(val ?? 0, `Bed armor (${place})`, { min: 0, integer: true });
    if (pts > 0 && !BASE_FACINGS.includes(place)) {
      errors.push(`Bed armor facing "${place}" is not valid.`);
    }
  }
  if (carried && sumArmorPoints(bedArmor, BASE_FACINGS.filter(place => !bedPlaces.includes(place)), "Bed armor") > 0) {
    errors.push(bed === "open" ? "An open bed is armored underneath only." : "A tipping bed has no top to armor.");
  }
  if (!carried && sumArmorPoints(bedArmor, BASE_FACINGS, "Bed armor") > 0) errors.push("Bed armor needs a load bed.");
  if (!carried && bedUsed > 0) errors.push("Bed cargo needs a load bed.");

  const bedPoints = carried ? sumArmorPoints(bedArmor, bedPlaces, "Bed armor") : 0;
  if (bed === "tank" && bedPlaces.some(place => (bedArmor?.[place] ?? 0) < TANK_MINIMUM_ARMOR)) {
    errors.push(`A tank bed needs at least ${TANK_MINIMUM_ARMOR} points of armor in each place.`);
  }
  if (bus && crew < 1) errors.push("A bus needs a driver.");
  if (!bus && crew < 1) errors.push("A truck needs a driver.");
  if (!bus && passengers > 0) errors.push("Count occupants in a truck cab as crew.");
  if (!bus && luxuryPassengers > 0) errors.push("Luxury bus seating fits only a bus.");

  const luxuryCount = bus ? luxuryPassengers : 0;
  const peopleWeight =
    crew * CREW_WEIGHT +
    passengers * BUS_PASSENGER_WEIGHT +
    luxuryCount * DELUXE_LUXURY_SEATING.weight;
  const seatSpaces =
    crew * CREW_SPACES +
    passengers * BUS_PASSENGER_SPACES +
    luxuryCount * DELUXE_LUXURY_SEATING.spaces;

  const rawCost =
    bodyCost * (1 + chassisCost) +
    plantCost +
    OVERSIZED_WHEELS * wheel.cost +
    bodyPoints * armorCost * costFactor +
    (carried ? carried[0] : 0) +
    bedPoints * BED_ARMOR.cost * costFactor +
    luxuryCount * DELUXE_LUXURY_SEATING.cost +
    otherCost;
  const rawWeight =
    bodyWeight +
    plantWeight +
    OVERSIZED_WHEELS * wheel.weight +
    bodyPoints * armorWeight * weightFactor +
    (carried ? carried[1] : 0) +
    bedPoints * BED_ARMOR.weight * weightFactor +
    peopleWeight +
    otherWeight;

  const cost = Math.round(rawCost);
  const weight = Math.round(rawWeight);
  const maxLoad = Math.floor(load * (1 + chassisLoad));
  const usedSpaces = plantSpaces + seatSpaces + used;
  if (weight > maxLoad) errors.push("Maximum chassis load exceeded.");
  if (plantLoad > 0 && weight > plantLoad) errors.push("The power plant cannot move this weight.");
  if (usedSpaces > spaces) errors.push("Interior space exceeded.");
  if (carried && bed !== "open" && bedUsed > carried[2]) errors.push("Load bed space exceeded.");

  const topSpeed = plantLoad > 0 ? deluxeTruckTopSpeed(plantLoad, weight) : 0;
  return {
    cost,
    weight,
    maxLoad,
    plantLoad,
    spaces,
    usedSpaces,
    bedSpaces: carried ? carried[2] : 0,
    bedUsed: carried ? bedUsed : 0,
    handlingClass: OVERSIZED_HANDLING_CLASS,
    wheels: OVERSIZED_WHEELS,
    tireDP: wheel.dp,
    spikeImmuneTires: wheel.spikeImmune,
    debrisImmuneTires: wheel.debrisImmune,
    plantDP,
    powerUnits: DELUXE_TRUCK_POWER_UNITS,
    rechargeCost: DELUXE_TRUCK_RECHARGE_COST,
    topSpeed,
    acceleration: topSpeed > 0 ? deluxeTruckAcceleration(0) : 0,
    maxTurrets: bus ? deluxeBusMaxTurrets(body) : null,
    errors,
    valid: errors.length === 0
  };
}

// --- Car Trailers (13 bodies; Deluxe reefer math; no tanker, dumper, or hitch armor; pp. 40-43) ---

export const DELUXE_CAR_TRAILERS = freezeRows(CAR_TRAILERS);
export const DELUXE_CAR_TRAILER_KEYS = Object.freeze(Object.keys(DELUXE_CAR_TRAILERS));
export const isDeluxeCarTrailer = body => Object.hasOwn(DELUXE_CAR_TRAILERS, body);

export const DELUXE_TRAILER_CONVERSIONS = Object.freeze(["", "reefer"]);
export const DELUXE_DISALLOWED_TRAILER_CONVERSIONS = Object.freeze(["tanker", "dumper"]);
export const DELUXE_TRAILER_HITCH_ARMOR_ALLOWED = false;

export const deluxeTrailerConversionAllowed = conversion => DELUXE_TRAILER_CONVERSIONS.includes(conversion);

// Deluxe reefer conversion on enclosed van trailers (p. 40):
// +80% cost (round), -10% spaces (floor reduction), -10% max load (floor reduction), +15% weight (round).
// Tanker and dumper car-trailer conversions do not exist in Deluxe 1985.
export function deluxeTrailerConversionStats(body, conversion = "") {
  const [cost, weight, load, spaces, tongueDP, armorCost, armorWeight] =
    DELUXE_CAR_TRAILERS[choice(body, DELUXE_CAR_TRAILER_KEYS, "Deluxe car trailer")];
  choice(conversion, ["", "reefer", "tanker", "dumper"], "trailer conversion");
  if (!conversion) {
    return { cost, weight, load, spaces, tongueDP, armorCost, armorWeight, errors: [] };
  }
  if (DELUXE_DISALLOWED_TRAILER_CONVERSIONS.includes(conversion)) {
    return {
      cost,
      weight,
      load,
      spaces,
      tongueDP,
      armorCost,
      armorWeight,
      errors: [`Car trailer conversion "${conversion}" is not available in Original (Deluxe 1985).`]
    };
  }
  if (!isVanTrailer(body)) {
    return {
      cost,
      weight,
      load,
      spaces,
      tongueDP,
      armorCost,
      armorWeight,
      errors: ["Only enclosed box trailers can take a chilled conversion."]
    };
  }
  return {
    cost: Math.round(cost * 1.8),
    weight: Math.round(weight * 1.15),
    load: load - Math.floor(load * 0.1),
    spaces: spaces - Math.floor(spaces * 0.1),
    tongueDP,
    armorCost,
    armorWeight,
    errors: []
  };
}

export function deluxeHitchConstruction({ hitch = "", hitchRelease = "", hitchArmor = 0 } = {}) {
  const errors = [];
  finite(hitchArmor, "Hitch armor", { min: 0, integer: true });
  if (hitchArmor > 0) {
    errors.push("Hitch armor is not available in Original (Deluxe 1985).");
  }
  if (!hitch) {
    if (hitchRelease) errors.push("A trailer release mechanism requires a trailer hitch.");
    return { cost: 0, weight: 0, maxLoad: 0, dp: 0, armorCost: 0, armorWeight: 0, errors };
  }
  const [baseCost, baseWeight, maxLoad, dp] = TRAILER_HITCHES[choice(hitch, Object.keys(TRAILER_HITCHES), "trailer hitch")];
  const releaseCost = HITCH_RELEASES[choice(hitchRelease ?? "", Object.keys(HITCH_RELEASES), "hitch release")];
  return {
    cost: Math.round(baseCost + releaseCost),
    weight: Math.round(baseWeight),
    maxLoad,
    dp,
    armorCost: 0,
    armorWeight: 0,
    errors
  };
}

export function deluxeCarTrailerSpec(body) {
  return CAR_TRAILER_SPECS[choice(body, DELUXE_CAR_TRAILER_KEYS, "Deluxe car trailer")];
}

// --- Tractors & 40-Foot Semitrailers (4 tractors, 5 semis; pp. 44-47) ---

export const DELUXE_TRACTOR_BODIES = freezeRows(TRACTOR_BODIES);
export const DELUXE_TRACTOR_BODY_KEYS = Object.freeze(Object.keys(DELUXE_TRACTOR_BODIES));
export const isDeluxeTractorBody = body => Object.hasOwn(DELUXE_TRACTOR_BODIES, body);

export const DELUXE_TRACTOR_PLANTS = Object.freeze(["truckRegular", "truckLarge", "truckSuper"]);
export const isDeluxeTractorPlant = plant => DELUXE_TRACTOR_PLANTS.includes(plant);

export const DELUXE_SEMI_TRAILERS = freezeRows({
  semiFlatbed: SEMI_TRAILERS.semiFlatbed,
  semiVan: SEMI_TRAILERS.semiVan,
  semiReefer: SEMI_TRAILERS.semiReefer,
  semiTanker: SEMI_TRAILERS.semiTanker,
  semiDumper: SEMI_TRAILERS.semiDumper
});
export const DELUXE_SEMI_TRAILER_KEYS = Object.freeze(Object.keys(DELUXE_SEMI_TRAILERS));
export const isDeluxeSemiTrailer = body => Object.hasOwn(DELUXE_SEMI_TRAILERS, body);

export const DELUXE_DISALLOWED_SEMI_BODIES = Object.freeze(["semiDualFlatbed"]);
export const DELUXE_DISALLOWED_RIG_OPTIONS = Object.freeze([
  "semiDualFlatbed",
  "fifthWheelGuard",
  "emergencyPlate",
  "windjammer",
  "windjammerArmor",
  "windjammerRetract"
]);

export const isDeluxeOversizedBody = body =>
  isDeluxeBusBody(body) || isDeluxeTruckCab(body) || isDeluxeTractorBody(body) || isDeluxeSemiTrailer(body);

export function deluxeOversizedTerrain(design) {
  const oversized = isDeluxeOversizedBody(design?.body ?? "");
  const solid = oversized && design?.tire === "solid";
  return { oversized, debrisProofTires: solid, spikeProofTires: solid };
}

export const DELUXE_TRACTOR_DESIGN_FLAGS = Object.freeze([]);
export const DELUXE_SEMI_DESIGN_FLAGS = Object.freeze(["bedBox", "wheelRamps", "assaultRamp"]);

const keepOffered = (offered, current) =>
  current == null || current === "" || offered.includes(current) ? [...offered] : [...offered, current];

export function deluxeTractorDesignerChoices(design = {}) {
  if (!isDeluxeTractorBody(design.body)) throw new RangeError(`Not a Deluxe tractor body: ${design.body}`);
  return {
    chassis: keepOffered(TRACTOR_CHASSIS, design.chassis),
    suspension: keepOffered(["heavy"], design.suspension),
    plant: keepOffered(DELUXE_TRACTOR_PLANTS, design.plant),
    tire: keepOffered(DELUXE_TRUCK_TIRE_KEYS, design.tire),
    flag: name => DELUXE_TRACTOR_DESIGN_FLAGS.includes(name) || Boolean(design[name]),
    wheels: TRACTOR_WHEELS
  };
}

function semiTrailerFlagAllowed(body, name) {
  if (name === "bedBox") return body === "semiFlatbed";
  if (name === "wheelRamps") return body === "semiFlatbed" || body === "semiVan" || body === "semiReefer";
  if (name === "assaultRamp") return body === "semiVan" || body === "semiReefer";
  return false;
}

export function deluxeSemiTrailerDesignerChoices(design = {}) {
  if (!isDeluxeSemiTrailer(design.body)) throw new RangeError(`Not a Deluxe 40-foot trailer body: ${design.body}`);
  const front = Number(design.trailerFrontWheels ?? 0);
  return {
    chassis: keepOffered(["standard"], design.chassis),
    suspension: keepOffered(["heavy"], design.suspension),
    kingpin: keepOffered(Object.keys(KINGPINS), design.kingpin || "standard"),
    frontWheels: keepOffered(FULL_TRAILER_FRONT_OPTIONS, front),
    tire: keepOffered(DELUXE_TRUCK_TIRE_KEYS, design.tire),
    flag: name => semiTrailerFlagAllowed(design.body, name) || Boolean(design[name]),
    wheels: semiTrailerWheels(front)
  };
}

export function deluxeTractorValidation({
  body = "",
  chassis = "standard",
  suspension = "heavy",
  plant = "",
  tire = "standard",
  armorType = "plastic",
  fifthWheelGuard = 0,
  windjammer = false,
  windjammerArmor = 0,
  windjammerRetract = false,
  steelbelt = false,
  tireFireproof = false,
  radial = false,
  offroad = false,
  slick = false,
  snowTire = false,
  streamlined = false,
  sloped = false,
  lightFrame = false
} = {}) {
  finite(fifthWheelGuard, "Fifth-wheel guard", { min: 0, integer: true });
  finite(windjammerArmor, "Air deflector armor", { min: 0, integer: true });
  const errors = [];
  if (!isDeluxeTractorBody(body)) {
    errors.push(`Tractor body "${body}" is not available in Original (Deluxe 1985).`);
  }
  if (!TRACTOR_CHASSIS.includes(chassis)) {
    errors.push(`Tractor chassis "${chassis}" is not valid (use standard, heavy, or extraHeavy).`);
  }
  if (suspension !== "heavy") {
    errors.push("A tractor comes with its own suspension; leave suspension at heavy.");
  }
  if (!isDeluxeTractorPlant(plant)) {
    errors.push(`Tractor power plant "${plant}" is not available in Original (Deluxe 1985); use Regular, Large, or Super electric truck plant.`);
  }
  if (!isDeluxeTruckTire(tire)) {
    errors.push(`Truck tire "${tire}" is not available in Original (Deluxe 1985).`);
  } else {
    errors.push(...deluxeTruckTire(tire, { steelbelt, fireproof: tireFireproof, radial, offroad, slick, snowTire }).errors);
  }
  if (!isDeluxeArmorType(armorType)) {
    errors.push(`Armor type "${armorType}" is not available in Original (Deluxe 1985).`);
  }
  if (fifthWheelGuard > 0) errors.push("Fifth-wheel guard armor is not available in Original (Deluxe 1985).");
  if (windjammer || windjammerArmor > 0 || windjammerRetract) {
    errors.push("Cab air deflectors are not available in Original (Deluxe 1985).");
  }
  if (streamlined || sloped || lightFrame) {
    errors.push("Streamlining, sloped armor, and light frames are not available in Original (Deluxe 1985).");
  }
  const topSpeed = isDeluxeTractorPlant(plant) ? DELUXE_TRUCK_TOP_SPEED : 0;
  return {
    valid: errors.length === 0,
    errors,
    topSpeed,
    acceleration: topSpeed > 0 ? deluxeTruckAcceleration(0) : 0,
    powerUnits: DELUXE_TRUCK_POWER_UNITS,
    rechargeCost: DELUXE_TRUCK_RECHARGE_COST
  };
}

export function deluxeSemiTrailerValidation({
  body = "",
  chassis = "standard",
  suspension = "heavy",
  tire = "standard",
  armorType = "plastic",
  bedBox = false,
  wheelRamps = false,
  assaultRamp = false,
  emergencyPlate = false,
  steelbelt = false,
  tireFireproof = false,
  radial = false,
  offroad = false,
  slick = false,
  snowTire = false,
  streamlined = false,
  sloped = false,
  lightFrame = false
} = {}) {
  const errors = [];
  if (!isDeluxeSemiTrailer(body)) {
    errors.push(`40-foot trailer body "${body}" is not available in Original (Deluxe 1985).`);
  }
  if (chassis !== "standard") {
    errors.push("A 40-foot trailer has no chassis upgrade; leave chassis at standard.");
  }
  if (suspension !== "heavy") {
    errors.push("A 40-foot trailer comes with its own suspension; leave suspension at heavy.");
  }
  if (!isDeluxeTruckTire(tire)) {
    errors.push(`Truck tire "${tire}" is not available in Original (Deluxe 1985).`);
  } else {
    errors.push(...deluxeTruckTire(tire, { steelbelt, fireproof: tireFireproof, radial, offroad, slick, snowTire }).errors);
  }
  if (!isDeluxeArmorType(armorType)) {
    errors.push(`Armor type "${armorType}" is not available in Original (Deluxe 1985).`);
  }
  if (isDeluxeSemiTrailer(body)) {
    if (bedBox && !semiTrailerFlagAllowed(body, "bedBox")) {
      errors.push(`A rear armored box cannot be mounted on ${body}.`);
    }
    if (wheelRamps && !semiTrailerFlagAllowed(body, "wheelRamps")) {
      errors.push(`Wheel ramps cannot be installed on ${body}.`);
    }
    if (assaultRamp && !semiTrailerFlagAllowed(body, "assaultRamp")) {
      errors.push(`An assault ramp cannot be installed on ${body}.`);
    }
  }
  if (emergencyPlate) errors.push("Semi-trailer emergency plates are not available in Original (Deluxe 1985).");
  if (streamlined || sloped || lightFrame) {
    errors.push("Streamlining, sloped armor, and light frames are not available in Original (Deluxe 1985).");
  }
  return {
    valid: errors.length === 0,
    errors,
    armorPlaces: isDeluxeSemiTrailer(body) ? semiArmorPlaces(body) : [],
    turretCapacity: isDeluxeSemiTrailer(body) ? semiTurretCapacity(body) : 0,
    maxTurrets: isDeluxeSemiTrailer(body) ? semiMaxTurrets(body) : 0
  };
}

// --- Helicopters (4 bodies, 4 plants, 7 Deluxe accessories + standard skids + hangGlider; pp. 48-52) ---

export const DELUXE_HELICOPTER_BODIES = freezeRows(HELICOPTER_BODIES);
export const DELUXE_HELICOPTER_BODY_KEYS = Object.freeze(Object.keys(DELUXE_HELICOPTER_BODIES));
export const isDeluxeHelicopterBody = body => Object.hasOwn(DELUXE_HELICOPTER_BODIES, body);

export const DELUXE_HELICOPTER_PLANTS = freezeRows(HELICOPTER_PLANTS);
export const DELUXE_HELICOPTER_PLANT_KEYS = Object.freeze(Object.keys(DELUXE_HELICOPTER_PLANTS));
export const isDeluxeHelicopterPlant = plant => Object.hasOwn(DELUXE_HELICOPTER_PLANTS, plant);

// Listed Deluxe helicopter plant top speeds (p. 48).
export const DELUXE_HELICOPTER_TOP_SPEEDS = Object.freeze({
  heliMini: 180,
  heliSmall: 200,
  heliStandard: 200,
  heliSuper: 200
});

export const DELUXE_HELICOPTER_POWER_UNITS = 200;
export const DELUXE_HELICOPTER_RECHARGE_COST = 250;
export const DELUXE_HELICOPTER_RECHARGE_MINUTES = 10;

export const DELUXE_HELICOPTER_ACCESSORY_KEYS = Object.freeze([
  "stowaway",
  "winch",
  "personalParachute",
  "vehicularParachute",
  "skidStretcher",
  "pontoons",
  "bombBay"
]);
export const DELUXE_HELICOPTER_STANDARD_EQUIPMENT = Object.freeze(["skids"]);
export const DELUXE_HELICOPTER_EXTRA_ALLOWED = Object.freeze(["hangGlider"]);
export const DELUXE_HELICOPTER_ALLOWED_ACCESSORIES = Object.freeze([
  ...DELUXE_HELICOPTER_ACCESSORY_KEYS,
  ...DELUXE_HELICOPTER_STANDARD_EQUIPMENT,
  ...DELUXE_HELICOPTER_EXTRA_ALLOWED
]);

export const DELUXE_HELICOPTER_DISALLOWED_ACCESSORIES = Object.freeze([
  "cacr",
  "extraMainBlades",
  "extraTailBlades",
  "improvedTail",
  "maneuverFoils",
  "retractableLandingGear",
  "rotorArmor",
  "mainRotorArmor",
  "tailRotorArmor",
  "bombRack",
  "weaponWings",
  "weaponWingSize",
  "rotorCamera"
]);

export const isDeluxeHelicopterAccessory = key => DELUXE_HELICOPTER_ALLOWED_ACCESSORIES.includes(key);

export function deluxeHelicopterTopSpeed(plant, weight = null) {
  const [, , , , power] = DELUXE_HELICOPTER_PLANTS[choice(plant, DELUXE_HELICOPTER_PLANT_KEYS, "Deluxe helicopter plant")];
  if (weight !== null && weight !== undefined) {
    finite(weight, "Weight", { min: Number.EPSILON });
    if (weight > power) return 0;
  }
  return DELUXE_HELICOPTER_TOP_SPEEDS[plant];
}

export function deluxeHelicopterPerformance(plant, weight) {
  const [, , , , power] = DELUXE_HELICOPTER_PLANTS[choice(plant, DELUXE_HELICOPTER_PLANT_KEYS, "Deluxe helicopter plant")];
  finite(weight, "Weight", { min: Number.EPSILON });
  const acceleration = helicopterAcceleration(power, weight);
  const topSpeed = acceleration === 0 ? 0 : DELUXE_HELICOPTER_TOP_SPEEDS[plant];
  return { acceleration, topSpeed };
}

export const DELUXE_HELICOPTER_DESIGN_FLAGS = Object.freeze(["stowaway", "pontoons"]);

export function deluxeHelicopterDesignerChoices(design = {}) {
  if (!isDeluxeHelicopterBody(design.body)) throw new RangeError(`Not a Deluxe helicopter body: ${design.body}`);
  const flagAllowed = name => {
    if (name === "stowaway") return design.body === "heliOneMan";
    return name === "pontoons";
  };
  return {
    plant: keepOffered(DELUXE_HELICOPTER_PLANT_KEYS, design.plant),
    flag: name => flagAllowed(name) || Boolean(design[name]),
    wheels: 0
  };
}

function deluxeProhibitedHelicopterUpgradeErrors({
  cacr = false,
  extraMainBlades = 0,
  extraTailBlades = 0,
  improvedTail = false,
  maneuverFoils = 0,
  retractableLandingGear = false,
  mainRotorArmor = 0,
  tailRotorArmor = 0,
  weaponWingSize = "",
  wingArmor = 0,
  equipmentKinds = []
} = {}) {
  for (const [val, name] of [
    [extraMainBlades, "Extra main rotor blades"],
    [extraTailBlades, "Extra tail rotor blades"],
    [maneuverFoils, "Maneuver foil sets"],
    [mainRotorArmor, "Main rotor armor"],
    [tailRotorArmor, "Tail rotor armor"],
    [wingArmor, "Weapon wing armor"]
  ]) {
    finite(val, name, { min: 0, integer: true });
  }
  const errors = [];
  if (cacr) errors.push("Coaxial counter-rotating rotors are not available in Original (Deluxe 1985).");
  if (extraMainBlades > 0 || extraTailBlades > 0) {
    errors.push("Extra rotor blades are not available in Original (Deluxe 1985).");
  }
  if (improvedTail) errors.push("Improved tail assemblies are not available in Original (Deluxe 1985).");
  if (maneuverFoils > 0) errors.push("Maneuver foils are not available in Original (Deluxe 1985).");
  if (retractableLandingGear) errors.push("Retractable landing gear is not available in Original (Deluxe 1985).");
  if (mainRotorArmor > 0 || tailRotorArmor > 0) {
    errors.push("Rotor armor is not available in Original (Deluxe 1985).");
  }
  if (weaponWingSize || wingArmor > 0) errors.push("Weapon wings are not available in Original (Deluxe 1985).");
  for (const kind of new Set(equipmentKinds ?? [])) {
    if (DELUXE_HELICOPTER_DISALLOWED_ACCESSORIES.includes(kind)) {
      errors.push(`Helicopter accessory "${kind}" is not available in Original (Deluxe 1985).`);
    }
  }
  return errors;
}

// Pure Deluxe 1985 helicopter design totals and validation.
export function deluxeHelicopterDesign({
  body = "heliSmall",
  plant = "heliSmall",
  stowaway = false,
  pontoons = false,
  cacr = false,
  extraMainBlades = 0,
  extraTailBlades = 0,
  improvedTail = false,
  maneuverFoils = 0,
  retractableLandingGear = false,
  mainRotorArmor = 0,
  tailRotorArmor = 0,
  weaponWingSize = "",
  wingArmor = 0,
  armor = {},
  armorType = "plastic",
  crew = 1,
  turretGunner = false,
  passengers = 0,
  used = 0,
  cargoUsed = 0,
  backWeaponSpaces = 0,
  sideBottomCargoSpaces = 0,
  otherWeight = 0,
  otherCost = 0,
  equipmentKinds = []
} = {}) {
  choice(body, DELUXE_HELICOPTER_BODY_KEYS, "Deluxe helicopter body");
  const [baseCost, baseWeight, baseSpaces, baseCargo, baseHC, mainRotorDP, tailRotorDP, armorCost, armorWeight] =
    DELUXE_HELICOPTER_BODIES[body];

  for (const [val, name] of [
    [crew, "Crew"],
    [passengers, "Passengers"]
  ]) {
    finite(val, name, { min: 0, integer: true });
  }
  for (const [val, name] of [
    [used, "Used spaces"],
    [cargoUsed, "Cargo spaces"],
    [backWeaponSpaces, "Back weapon spaces"],
    [sideBottomCargoSpaces, "Side/bottom cargo weapon spaces"],
    [otherWeight, "Other weight"],
    [otherCost, "Other cost"]
  ]) {
    nonnegative(val, name);
  }

  const errors = [];
  if (!isDeluxeHelicopterPlant(plant)) {
    errors.push(`Helicopter power plant "${plant}" is not available in Original (Deluxe 1985).`);
  }
  const [plantCost, plantWeight, plantSpaces, plantDP, power] = isDeluxeHelicopterPlant(plant)
    ? DELUXE_HELICOPTER_PLANTS[plant]
    : [0, 0, 0, 0, 0];

  let costFactor = 1;
  let weightFactor = 1;
  if (isDeluxeArmorType(armorType)) {
    [costFactor, weightFactor] = DELUXE_ARMOR_FACTORS[armorType];
  } else {
    errors.push(`Armor type "${armorType}" is not available in Original (Deluxe 1985).`);
  }

  const equipment = equipmentKinds ?? [];
  const hasStowaway = Boolean(stowaway) || equipment.includes("stowaway");
  const hasPontoons = Boolean(pontoons) || equipment.includes("pontoons");
  if (hasStowaway && body !== "heliOneMan") {
    errors.push("Only a one-seat helicopter can be built with a collapsible kit.");
  }
  errors.push(
    ...deluxeProhibitedHelicopterUpgradeErrors({
      cacr,
      extraMainBlades,
      extraTailBlades,
      improvedTail,
      maneuverFoils,
      retractableLandingGear,
      mainRotorArmor,
      tailRotorArmor,
      weaponWingSize,
      wingArmor,
      equipmentKinds: equipment
    })
  );

  for (const kind of new Set(equipment)) {
    if (!DELUXE_HELICOPTER_DISALLOWED_ACCESSORIES.includes(kind) && Object.hasOwn(HELICOPTER_REFUSED_KINDS, kind)) {
      errors.push(HELICOPTER_REFUSED_KINDS[kind]);
    }
  }

  let plasticPoints = 0;
  for (const [place, val] of Object.entries(armor ?? {})) {
    const pts = finite(val ?? 0, `Armor (${place})`, { min: 0, integer: true });
    if (pts > 0 && !BASE_FACINGS.includes(place)) {
      errors.push(`A helicopter cannot carry armor on ${place}.`);
    } else {
      plasticPoints += pts;
    }
  }

  if (crew < 1) errors.push("A helicopter requires at least one pilot.");
  if (turretGunner && crew < 2) {
    errors.push("A turret gunner requires at least two crew members (a pilot plus a gunner).");
  }
  const crewWeight = (crew + passengers) * 150;
  const stowawayCost = hasStowaway ? HELICOPTER_ACCESSORIES.stowaway.cost : 0;
  const pontoonCost = hasPontoons ? HELICOPTER_ACCESSORIES.pontoons.cost : 0;
  const pontoonWeight = hasPontoons ? HELICOPTER_ACCESSORIES.pontoons.weight : 0;
  const hullArmorCost = plasticPoints * armorCost * costFactor;
  const hullArmorWeight = plasticPoints * armorWeight * weightFactor;

  const forcedCargoBack = baseCargo > 0 ? backWeaponSpaces : 0;
  const mainBack = baseCargo > 0 ? 0 : backWeaponSpaces;
  const totalCargoUsed = cargoUsed + forcedCargoBack + sideBottomCargoSpaces + passengers;
  const cargoOverflow = Math.max(0, totalCargoUsed - baseCargo);
  if (forcedCargoBack + sideBottomCargoSpaces > baseCargo) {
    errors.push("Cargo-mounted helicopter weapons exceed available cargo space.");
  }
  const gunnerSpaceReduction = turretGunner && crew >= 2 ? 2 : 0;
  const usedSpaces = plantSpaces + crew * 2 - gunnerSpaceReduction + used + mainBack + cargoOverflow;

  const weight = Math.round(baseWeight + plantWeight + hullArmorWeight + pontoonWeight + crewWeight + otherWeight);
  const cost = Math.round(baseCost + stowawayCost + plantCost + hullArmorCost + pontoonCost + otherCost);

  const maxLoad = power;
  if (power > 0 && weight > maxLoad) {
    errors.push("Helicopter weight exceeds its power plant's power factors (cannot lift off).");
  }
  if (usedSpaces > baseSpaces) errors.push("Helicopter interior space exceeded.");

  const perf = isDeluxeHelicopterPlant(plant) && weight > 0
    ? deluxeHelicopterPerformance(plant, weight)
    : { acceleration: 0, topSpeed: 0 };

  return {
    body,
    cost,
    weight,
    maxLoad,
    spaces: baseSpaces,
    usedSpaces,
    cargoSpaces: baseCargo,
    cargoUsed: Math.min(baseCargo, totalCargoUsed),
    handlingClass: baseHC,
    plantDP,
    mainRotorDP,
    tailRotorDP,
    skidDP: HELICOPTER_SKID_DP[body],
    pontoons: hasPontoons,
    stowawayCargoSpaces: hasStowaway ? HELICOPTER_ACCESSORIES.stowaway.cargoSpaces : 0,
    acceleration: perf.acceleration,
    topSpeed: perf.topSpeed,
    powerUnits: DELUXE_HELICOPTER_POWER_UNITS,
    rechargeCost: DELUXE_HELICOPTER_RECHARGE_COST,
    validPlaces: [...BASE_FACINGS],
    errors,
    valid: errors.length === 0
  };
}

// --- Car-Only Convertible Helicopter ("Grasshopper", p. 52) ---

export const DELUXE_GRASSHOPPER_SPEC = Object.freeze({
  cost: 15000,
  extraPlantSpaces: 1,
  allowedBodies: Object.freeze(["midsize", "luxury"]),
  allowedPlants: Object.freeze(["heliMini", "heliSmall"]),
  allowTurrets: false,
  groundAcceleration: 5,
  airHC: 2,
  mainRotorDP: 5,
  tailRotorDP: 3,
  rotorTargetMod: -6,
  deployTurns: 1,
  warmupTurns: 3
});

export const isDeluxeGrasshopperEligibleBody = body => DELUXE_GRASSHOPPER_SPEC.allowedBodies.includes(body);

export function deluxeGrasshopperSpec({
  body = "",
  plant = "",
  weight = 0,
  turrets = 0,
  cacr = false,
  extraMainBlades = 0,
  extraTailBlades = 0,
  improvedTail = false,
  maneuverFoils = 0,
  retractableLandingGear = false,
  mainRotorArmor = 0,
  tailRotorArmor = 0,
  weaponWingSize = "",
  wingArmor = 0,
  equipmentKinds = []
} = {}) {
  nonnegative(weight, "Weight");
  finite(turrets, "Turrets", { min: 0, integer: true });

  const errors = [];
  if (!isDeluxeGrasshopperEligibleBody(body)) {
    errors.push(`Body "${body}" cannot be converted into a Deluxe convertible helicopter car (midsize or luxury only).`);
  }
  const plantValid = DELUXE_GRASSHOPPER_SPEC.allowedPlants.includes(plant);
  if (!plantValid) {
    errors.push("A Deluxe convertible helicopter car can only use a Mini or Small Helicopter power plant.");
  }
  if (turrets > 0) {
    errors.push("A Deluxe convertible helicopter car cannot mount turrets.");
  }
  errors.push(
    ...deluxeProhibitedHelicopterUpgradeErrors({
      cacr,
      extraMainBlades,
      extraTailBlades,
      improvedTail,
      maneuverFoils,
      retractableLandingGear,
      mainRotorArmor,
      tailRotorArmor,
      weaponWingSize,
      wingArmor,
      equipmentKinds
    })
  );

  const power = plantValid ? DELUXE_HELICOPTER_PLANTS[plant][4] : 0;
  const airPerf = plantValid && weight > 0
    ? deluxeHelicopterPerformance(plant, weight)
    : { acceleration: 0, topSpeed: plantValid ? DELUXE_HELICOPTER_TOP_SPEEDS[plant] : 0 };

  if (weight > 0 && plantValid && airPerf.acceleration === 0) {
    errors.push("Convertible helicopter car weight exceeds its power plant's power factors (cannot fly).");
  }

  const groundTopSpeed = plantValid && (weight === 0 || weight <= power) ? DELUXE_HELICOPTER_TOP_SPEEDS[plant] : 0;

  return {
    cost: DELUXE_GRASSHOPPER_SPEC.cost,
    extraSpaces: DELUXE_GRASSHOPPER_SPEC.extraPlantSpaces,
    allowTurrets: DELUXE_GRASSHOPPER_SPEC.allowTurrets,
    airHC: DELUXE_GRASSHOPPER_SPEC.airHC,
    mainRotorDP: DELUXE_GRASSHOPPER_SPEC.mainRotorDP,
    tailRotorDP: DELUXE_GRASSHOPPER_SPEC.tailRotorDP,
    airAcceleration: airPerf.acceleration,
    airTopSpeed: airPerf.topSpeed,
    groundAcceleration: groundTopSpeed > 0 ? DELUXE_GRASSHOPPER_SPEC.groundAcceleration : 0,
    groundTopSpeed,
    errors,
    valid: errors.length === 0
  };
}
