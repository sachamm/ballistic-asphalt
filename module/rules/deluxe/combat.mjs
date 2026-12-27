// SPDX-License-Identifier: GPL-3.0-only
// Pure Original (Deluxe 1985) combat, targeting, reflective armor, fire,
// dropped weapons, guided missiles, bomb scatter, blades, tripods, concussion,
// grenades, and campaign rules. Independent of Foundry globals.
import { choice, die, finite, nonnegative } from "../validation.mjs";

// ---------------------------------------------------------------------------
// 1. Targeting & Visibility Modifiers
// ---------------------------------------------------------------------------

export const DELUXE_NIGHT_MODIFIER = -3;
export const DELUXE_WEATHER_MODIFIERS = Object.freeze({
  clear: 0,
  rain: -2,
  heavyRain: -3,
  fog: -3
});
export const DELUXE_CLOUD_COUNTER_PENALTY = -2;
export const DELUXE_FIRING_SURFACE_MODIFIER = -1;
export const DELUXE_BRACED_BONUS = 1;

export const DELUXE_TARGET_MODIFIERS = Object.freeze({
  body: 0,
  tire: -3,
  turret: -2,
  ground: 0,
  pedestrian: -3,
  sidecar: -2,
  missileTarget: -6,
  missileOther: -10,
  hitchUnattached: -5,
  hitchAttached: -7,
  searchlight: -3,
  rider: -3
});

export function deluxeEffectiveTargetSpeed(targetSpeed) {
  return nonnegative(targetSpeed, "Target speed");
}

export function deluxeTargetSpeedPenalty(targetSpeed) {
  const speed = deluxeEffectiveTargetSpeed(targetSpeed);
  if (speed < 30) return 0;
  return -Math.min(6, Math.floor((speed - 20) / 10));
}

export function deluxeFiringSurfaceModifier({ oil = false, gravel = false, badRoad = false, airborne = false } = {}) {
  return !airborne && (Boolean(oil) || Boolean(gravel) || Boolean(badRoad)) ? DELUXE_FIRING_SURFACE_MODIFIER : 0;
}

export function deluxeCloudCounterModifier(count = 0) {
  const counters = finite(count, "Cloud counter count", { min: 0, integer: true });
  return counters === 0 ? 0 : counters * DELUXE_CLOUD_COUNTER_PENALTY;
}

// Night and weather stack in Deluxe 1985 rather than taking only the worse penalty.
export function deluxeSightInWeather(night = 0, weather = "clear") {
  const nightMod = typeof night === "boolean"
    ? (night ? DELUXE_NIGHT_MODIFIER : 0)
    : finite(night, "Night modifier", { max: 0 });
  const key = choice(weather ?? "clear", Object.keys(DELUXE_WEATHER_MODIFIERS), "firing weather");
  return nightMod + DELUXE_WEATHER_MODIFIERS[key];
}

export function deluxeVisibilityModifier({ night = false, weather = "clear", cloudCounters = 0 } = {}) {
  const nightPenalty = night ? DELUXE_NIGHT_MODIFIER : 0;
  const key = choice(weather ?? "clear", Object.keys(DELUXE_WEATHER_MODIFIERS), "firing weather");
  const weatherPenalty = DELUXE_WEATHER_MODIFIERS[key];
  const cloudPenalty = deluxeCloudCounterModifier(cloudCounters);
  return {
    night: nightPenalty,
    weather: weatherPenalty,
    clouds: cloudPenalty,
    total: nightPenalty + weatherPenalty + cloudPenalty
  };
}

export function deluxeMissileTargetModifier({ isTarget = false } = {}) {
  return isTarget ? DELUXE_TARGET_MODIFIERS.missileTarget : DELUXE_TARGET_MODIFIERS.missileOther;
}

export function deluxeHitchTargetModifier({ attached = false } = {}) {
  return attached ? DELUXE_TARGET_MODIFIERS.hitchAttached : DELUXE_TARGET_MODIFIERS.hitchUnattached;
}

export function deluxeAttackModifiers({
  range = 0,
  firerSpeed = 0,
  targetSpeed = 0,
  skill = 0,
  computer = 0,
  sustained = 0,
  sustainedMax = 2,
  target = "body",
  size = 0,
  night = false,
  weather = "clear",
  cloudCounters = 0,
  oil = false,
  gravel = false,
  badRoad = false,
  airborne = false,
  braced = false,
  visibility = 0,
  other = 0
} = {}) {
  nonnegative(range, "Attack range");
  nonnegative(firerSpeed, "Firer speed");
  nonnegative(targetSpeed, "Target speed");
  for (const value of [skill, computer, sustained, size, visibility, other]) {
    finite(value, "Attack modifier");
  }
  finite(sustainedMax, "Sustained fire limit", { min: 2, max: 3, integer: true });
  choice(target, Object.keys(DELUXE_TARGET_MODIFIERS), "target location");

  const rangeSteps = Math.floor(range / 4);
  const rangeMod = range < 1 ? 4 : rangeSteps === 0 ? 0 : -rangeSteps;
  const vis = deluxeVisibilityModifier({ night, weather, cloudCounters });

  return {
    range: rangeMod,
    stationaryFirer: firerSpeed === 0 ? 1 : 0,
    stationaryTarget: targetSpeed === 0 ? 1 : 0,
    speed: deluxeTargetSpeedPenalty(targetSpeed),
    skill,
    computer,
    maneuver: 0,
    hazard: 0,
    surface: deluxeFiringSurfaceModifier({ oil, gravel, badRoad, airborne }),
    sustained: Math.min(sustainedMax, Math.max(0, sustained)),
    location: DELUXE_TARGET_MODIFIERS[target],
    size,
    braced: braced && firerSpeed === 0 ? DELUXE_BRACED_BONUS : 0,
    visibility: vis.total + visibility,
    other
  };
}

// ---------------------------------------------------------------------------
// 2. Reflective & Fireproof Armor, Thermal Filtering
// ---------------------------------------------------------------------------

export const DELUXE_ARMOR_TYPES = Object.freeze([
  "plastic",
  "fireproof",
  "reflective",
  "reflectiveFireproof"
]);

export function isReflectiveArmor(armorType = "plastic") {
  return armorType === "reflective" || armorType === "reflectiveFireproof";
}

export function isFireproofArmor(armorType = "plastic") {
  return armorType === "fireproof" || armorType === "reflectiveFireproof";
}

export function deluxeReflectiveDamage({ amount, plastic = 0, laser = false, armorType = "plastic" }) {
  finite(amount, "Incoming damage", { min: 0, integer: true });
  finite(plastic, "Plastic armor", { min: 0, integer: true });
  choice(armorType, DELUXE_ARMOR_TYPES, "armor type");

  const reflective = isReflectiveArmor(armorType);
  const fireproof = isFireproofArmor(armorType);
  const reflected = Boolean(laser && reflective && plastic > 0);
  const effective = reflected ? Math.floor(amount / 2) : amount;
  const plasticLoss = Math.min(plastic, effective);
  const remaining = effective - plasticLoss;
  const breached = remaining > 0;

  return {
    effective,
    plastic: plastic - plasticLoss,
    plasticLoss,
    remaining,
    breached,
    reflected,
    absorbedByReflective: Boolean(laser && reflective && plastic > 0 && !breached),
    absorbedByFireproof: Boolean(fireproof && plastic > 0 && !breached)
  };
}

// Whether a hit's fire or thermal effect can ignite or accumulate thermal damage.
// Laser hits absorbed by intact reflective armor and thermal hits absorbed by
// intact fireproof armor are excluded. Breached hits remain eligible.
export function deluxeFireTakes(hit, { armorType = "plastic", breached = false, plasticBefore = 1 } = {}) {
  choice(armorType, DELUXE_ARMOR_TYPES, "armor type");
  finite(plasticBefore, "Armor before hit", { min: 0, integer: true });
  const isLaser = Boolean(hit?.laser);
  const isThermal = isLaser || Boolean(hit?.thermal || hit?.flamethrower || hit?.flamingOil || (hit?.fireModifier ?? 0) > 0);
  if (!isThermal) return false;
  const intactAbsorbed = plasticBefore > 0 && !breached;
  if (intactAbsorbed && isLaser && isReflectiveArmor(armorType)) return false;
  if (intactAbsorbed && isFireproofArmor(armorType)) return false;
  return true;
}

export function deluxeThermalDamageContribution({
  amount,
  laser = false,
  thermal = false,
  armorType = "plastic",
  plasticBefore = 0,
  breached = false
}) {
  finite(amount, "Damage amount", { min: 0, integer: true });
  finite(plasticBefore, "Armor before hit", { min: 0, integer: true });
  choice(armorType, DELUXE_ARMOR_TYPES, "armor type");
  if (!laser && !thermal) return 0;
  if (!deluxeFireTakes({ laser, thermal }, { armorType, breached, plasticBefore })) return 0;
  return laser && isReflectiveArmor(armorType) && plasticBefore > 0 ? Math.floor(amount / 2) : amount;
}

// ---------------------------------------------------------------------------
// 3. Fire Rules (Default Flat 1d6 + Optional Cumulative 2d6 Table + Explosives)
// ---------------------------------------------------------------------------

export const DELUXE_FIRE_TABLE = Object.freeze({
  FT: Object.freeze({ modifier: 4, duration: 3 }),
  HDFT: Object.freeze({ modifier: 5, duration: 3 }),
  LL: Object.freeze({ modifier: 0, duration: 0 }),
  L: Object.freeze({ modifier: 1, duration: 0 }),
  HL: Object.freeze({ modifier: 2, duration: 0 }),
  FOJ: Object.freeze({ modifier: 3, duration: 2 }),
  HDFOJ: Object.freeze({ modifier: 3, duration: 2 }),
  PFT: Object.freeze({ modifier: 3, duration: 2 })
});

export const DELUXE_EXPLOSIVE_WEAPONS = Object.freeze([
  "FT",
  "HDFT",
  "FOJ",
  "HDFOJ",
  "HR",
  "MR",
  "LR",
  "MNR",
  "MFR",
  "RL",
  "MML",
  "RGM",
  "WGM",
  "AT",
  "TG"
]);

export function isDeluxeExplosiveWeapon(code) {
  return DELUXE_EXPLOSIVE_WEAPONS.includes(code);
}

// Default flat 1d6 end-of-turn fire chance:
//   thermalDamage 10..24 -> 2/6, 25+ -> 3/6
//   exposed plant/FT/FOJ hit -> 2/6 ordinary, 4/6 thermal/laser/flame
// Take the maximum single chance and roll once.
export function deluxeFireChance({
  thermalDamage = 0,
  exposedComponentHit = false,
  exposedComponentThermal = false
} = {}) {
  finite(thermalDamage, "Thermal damage", { min: 0, integer: true });
  const thermalChance = thermalDamage >= 25 ? 3 : thermalDamage >= 10 ? 2 : 0;
  const componentChance = exposedComponentHit ? (exposedComponentThermal ? 4 : 2) : 0;
  return {
    chance: Math.max(thermalChance, componentChance),
    thermalChance,
    componentChance
  };
}

export function deluxeFlatFireCheck({
  thermalDamage = 0,
  exposedComponentHit = false,
  exposedComponentThermal = false,
  roll
}) {
  die(roll);
  const { chance, thermalChance, componentChance } = deluxeFireChance({
    thermalDamage,
    exposedComponentHit,
    exposedComponentThermal
  });
  return {
    chance,
    thermalChance,
    componentChance,
    ignited: chance > 0 && roll <= chance
  };
}

export function deluxeFireTableEntry(code) {
  const key = choice(code, Object.keys(DELUXE_FIRE_TABLE), "Deluxe fire table weapon");
  return DELUXE_FIRE_TABLE[key];
}

export function deluxeCumulativeFireCheck({ hits = [], ongoingModifier = 0, roll }) {
  finite(ongoingModifier, "Ongoing fire modifier", { min: 0, integer: true });
  finite(roll, "Cumulative fire roll", { min: 2, max: 12, integer: true });
  let added = 0;
  for (const hit of hits) {
    const entry = deluxeFireTableEntry(hit.code);
    const isLaser = hit.code === "LL" || hit.code === "L" || hit.code === "HL";
    const takes = deluxeFireTakes(
      { laser: isLaser, thermal: true, fireModifier: entry.modifier },
      {
        armorType: hit.armorType ?? "plastic",
        breached: Boolean(hit.breached),
        plasticBefore: hit.plasticBefore ?? (hit.breached ? 0 : 1)
      }
    );
    if (takes) added += entry.modifier;
  }
  const totalModifier = ongoingModifier + added;
  return {
    added,
    totalModifier,
    ignited: totalModifier > 0 && roll <= totalModifier
  };
}

// ---------------------------------------------------------------------------
// 4. Dropped Weapons & 10-Phase Hazard Timing
// ---------------------------------------------------------------------------

export const DELUXE_PHASES_PER_TURN = 10;
export const DELUXE_SMOKE_DURATION_PHASES = 600;
export const DELUXE_FLAMING_OIL_IGNITE_DELAY = 2;
export const DELUXE_FLAMING_OIL_TURNS = 5;

export function deluxePhaseStamp({ turn, phase }) {
  finite(turn, "Turn", { min: 1, integer: true });
  finite(phase, "Phase", { min: 1, max: DELUXE_PHASES_PER_TURN, integer: true });
  return (turn - 1) * DELUXE_PHASES_PER_TURN + (phase - 1);
}

// All solid tires take 0 spike damage in Deluxe 1985.
export function deluxeSpikeDamage({ solid = false, roll = 6, adjacent = false } = {}) {
  die(roll);
  if (solid) return { triggered: false, tireDamage: "0", tireHalf: false };
  const triggered = roll <= (adjacent ? 2 : 4);
  return { triggered, tireDamage: triggered ? "1d6" : "0", tireHalf: false };
}

export function deluxeHazardTiming(kind, state) {
  const stamp = deluxePhaseStamp(state);
  if (kind === "burningOil") {
    const expiresPhase = (state.turn + DELUXE_FLAMING_OIL_TURNS) * DELUXE_PHASES_PER_TURN;
    return {
      sourceKind: "burningOil",
      ignites: stamp + DELUXE_FLAMING_OIL_IGNITE_DELAY,
      expiresPhase,
      lingeringSmoke: false
    };
  }
  if (kind === "smoke" || kind === "irritant") {
    return { expiresPhase: stamp + DELUXE_SMOKE_DURATION_PHASES };
  }
  if (kind === "paint") {
    return { expiresPhase: (state.turn + 1) * DELUXE_PHASES_PER_TURN };
  }
  return {};
}

export function deluxeHazardState(data, state) {
  const stamp = deluxePhaseStamp(state);
  if (data.expiresPhase !== undefined && stamp >= data.expiresPhase) return null;
  if ((data.sourceKind ?? data.kind) === "burningOil" && data.ignites !== undefined) {
    return { ...data, kind: stamp < data.ignites ? "oil" : "burningOil" };
  }
  return { ...data };
}

export function deluxeZoneEffect(kind, { roll = 6, adjacent = false, solid = false } = {}) {
  choice(kind, ["mine", "spikes", "oil", "burningOil", "smoke", "paint", "irritant"], "Deluxe road zone");
  die(roll);
  if (kind === "spikes") {
    const spike = deluxeSpikeDamage({ solid, roll, adjacent });
    return {
      road: 0,
      hazard: 0,
      tireDamage: spike.tireDamage,
      tireHalf: false,
      underbodyDamage: "0",
      consumed: false,
      burst: false,
      fireModifier: 0,
      burnDuration: 0,
      painted: false
    };
  }
  if (kind === "burningOil") {
    return {
      road: 3,
      hazard: 0,
      tireDamage: "1d6-2",
      tireHalf: false,
      underbodyDamage: "1d6-2",
      consumed: false,
      burst: false,
      fireModifier: 3,
      burnDuration: 2,
      painted: false
    };
  }
  if (kind === "oil") {
    return {
      road: 2,
      hazard: 0,
      tireDamage: "0",
      tireHalf: false,
      underbodyDamage: "0",
      consumed: false,
      burst: false,
      fireModifier: 0,
      burnDuration: 0,
      painted: false
    };
  }
  if (kind === "mine") {
    const triggered = roll <= (adjacent ? 2 : 4);
    return {
      road: 0,
      hazard: 0,
      tireDamage: triggered ? "1d6" : "0",
      tireHalf: false,
      underbodyDamage: triggered ? "2d6" : "0",
      consumed: triggered,
      burst: true,
      fireModifier: 0,
      burnDuration: 0,
      painted: false
    };
  }
  return {
    road: 0,
    hazard: 0,
    tireDamage: "0",
    tireHalf: false,
    underbodyDamage: "0",
    consumed: false,
    burst: false,
    fireModifier: 0,
    burnDuration: 0,
    painted: kind === "paint"
  };
}

// ---------------------------------------------------------------------------
// 5. Weapons & Gear: Guided Missiles, Tank Gun, Bombs, Blades, LAW/VLAW,
//    PFT, Tripods, Concussion, Grenades
// ---------------------------------------------------------------------------

export const DELUXE_GUIDED_MISSILE_SPEED = 2;
export const DELUXE_GUIDED_MISSILE_MAX_RANGE = 72;
export const DELUXE_GUIDED_MISSILE_MAX_PHASES = 36;

export const DELUXE_RGM_SPEC = Object.freeze({
  code: "RGM",
  guidance: "radar",
  shots: 2,
  reloadable: true,
  cost: 5000,
  weight: 200,
  spaces: 2,
  dp: 1,
  ammoCost: 1000,
  ammoWeight: 100,
  speedPerPhase: DELUXE_GUIDED_MISSILE_SPEED,
  maxRange: DELUXE_GUIDED_MISSILE_MAX_RANGE,
  maxPhases: DELUXE_GUIDED_MISSILE_MAX_PHASES,
  uncontrolledFlight: "straight"
});

export const DELUXE_WGM_SPEC = Object.freeze({
  code: "WGM",
  guidance: "wire",
  shots: 2,
  reloadable: true,
  cost: 2500,
  weight: 200,
  spaces: 2,
  dp: 2,
  ammoCost: 400,
  ammoWeight: 15,
  speedPerPhase: DELUXE_GUIDED_MISSILE_SPEED,
  maxRange: DELUXE_GUIDED_MISSILE_MAX_RANGE,
  maxPhases: DELUXE_GUIDED_MISSILE_MAX_PHASES,
  launchSpeedMph: 0,
  flightSpeedMph: 0,
  armingDistance: 12,
  rangePenalty: 0,
  uncontrolledFlight: "straight"
});

export function deluxeWgmLaunchAllowed({ firerSpeed = 0 } = {}) {
  nonnegative(Math.abs(finite(firerSpeed, "Firer speed")), "Firer speed");
  return firerSpeed === 0;
}

export function deluxeWgmArmed(distanceFlown) {
  nonnegative(distanceFlown, "Distance flown");
  return distanceFlown >= DELUXE_WGM_SPEC.armingDistance - 1e-8;
}

export function deluxeWgmModifiers(modifiers = {}) {
  return { ...modifiers, range: 0 };
}

// Step a Deluxe RGM or WGM by one 10-phase tick (2"/ph, 36 phases / 72" max).
// When control is lost (`controlled: false`), the missile continues straight
// along its last heading (degrees clockwise from north, 0 = -Y, 90 = +X).
export function deluxeGuidedMissileStep({
  from,
  to = null,
  heading = 0,
  controlled = true,
  phasesFlown = 0,
  distanceFlown = 0
}) {
  finite(from?.x, "Missile X");
  finite(from?.y, "Missile Y");
  finite(heading, "Missile heading");
  finite(phasesFlown, "Phases flown", { min: 0, integer: true });
  nonnegative(distanceFlown, "Distance flown");

  const nextPhases = phasesFlown + 1;
  const spent = nextPhases >= DELUXE_GUIDED_MISSILE_MAX_PHASES;

  if (controlled && to) {
    finite(to.x, "Target X");
    finite(to.y, "Target Y");
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const distance = Math.hypot(dx, dy);
    if (distance <= DELUXE_GUIDED_MISSILE_SPEED + 1e-8) {
      return {
        arrived: true,
        controlled: true,
        x: to.x,
        y: to.y,
        phasesFlown: nextPhases,
        distanceFlown: distanceFlown + distance,
        spent
      };
    }
    const step = DELUXE_GUIDED_MISSILE_SPEED;
    return {
      arrived: false,
      controlled: true,
      x: from.x + (dx / distance) * step,
      y: from.y + (dy / distance) * step,
      phasesFlown: nextPhases,
      distanceFlown: distanceFlown + step,
      spent
    };
  }

  const rad = (heading * Math.PI) / 180;
  const step = DELUXE_GUIDED_MISSILE_SPEED;
  return {
    arrived: false,
    controlled: false,
    x: from.x + Math.sin(rad) * step,
    y: from.y - Math.cos(rad) * step,
    phasesFlown: nextPhases,
    distanceFlown: distanceFlown + step,
    spent
  };
}

export const DELUXE_TANK_GUN_SPEC = Object.freeze({
  code: "TG",
  damage: "6d6",
  recoilHazard: 2,
  explosive: true
});

export const DELUXE_BOMB_SPEC = Object.freeze({
  damage: "2d6",
  burstRadius: 2
});

export const DELUXE_BOMB_SCATTER_BANDS = Object.freeze([
  Object.freeze({ maxAltitude: 10, dice: 1, bonus: 0, formula: "1d6" }),
  Object.freeze({ maxAltitude: 15, dice: 1, bonus: 3, formula: "1d6+3" }),
  Object.freeze({ maxAltitude: 20, dice: 2, bonus: 3, formula: "2d6+3" }),
  Object.freeze({ maxAltitude: Infinity, dice: 4, bonus: 0, formula: "4d6" })
]);

export function deluxeBombScatterBand(altitude) {
  finite(altitude, "Bomb release altitude", { min: 1 });
  return DELUXE_BOMB_SCATTER_BANDS.find(band => altitude <= band.maxAltitude);
}

// Directions 1..6:
//   1 = L, 2 = R, 3 = Up, 4 = Down,
//   5 = random L/R + Up, 6 = random L/R + Down.
// For 5 and 6, `sideDie` (1..6; 1..3 = L, 4..6 = R) or `side` ("L" | "R") resolves left/right.
export function deluxeBombScatterDirection(directionDie, { sideDie = null, side = null } = {}) {
  die(directionDie);
  if (directionDie === 1) return { across: -1, along: 0, label: "L" };
  if (directionDie === 2) return { across: 1, along: 0, label: "R" };
  if (directionDie === 3) return { across: 0, along: 1, label: "Up" };
  if (directionDie === 4) return { across: 0, along: -1, label: "Down" };

  let across;
  if (side !== null) {
    across = choice(side, ["L", "R"], "diagonal scatter side") === "L" ? -1 : 1;
  } else {
    if (sideDie === null) throw new RangeError("Diagonal bomb scatter requires sideDie (1..6) or side ('L'|'R').");
    across = die(sideDie) <= 3 ? -1 : 1;
  }
  const along = directionDie === 5 ? 1 : -1;
  return {
    across,
    along,
    label: `${across < 0 ? "L" : "R"}+${along > 0 ? "Up" : "Down"}`
  };
}

export function deluxeBombScatter({ altitude, diceRoll, directionDie, sideDie = null, side = null }) {
  const band = deluxeBombScatterBand(altitude);
  finite(diceRoll, "Scatter dice sum", { min: band.dice, max: band.dice * 6, integer: true });
  const rawDistance = diceRoll + band.bonus;
  const distance = Math.min(altitude, rawDistance);
  const dir = deluxeBombScatterDirection(directionDie, { sideDie, side });
  return {
    band,
    rawDistance,
    distance,
    capped: rawDistance > altitude,
    across: dir.across,
    along: dir.along,
    label: dir.label,
    offset: {
      across: dir.across * distance,
      along: dir.along * distance
    }
  };
}

export function deluxeBladeDamage(speed) {
  nonnegative(speed, "Vehicle speed");
  return speed <= 20 ? 1 : Math.ceil(speed / 10) - 1;
}

export function deluxeBladeOutcome({ speed = 0, roll = 6, ram = false } = {}) {
  nonnegative(speed, "Vehicle speed");
  if (ram) return { hit: true, bonusDamage: 2, hazard: 0 };
  die(roll);
  const hit = roll <= 3;
  return { hit, damage: hit ? deluxeBladeDamage(speed) : 0, hazard: hit ? 2 : 0 };
}

export const DELUXE_LAW_SPEC = Object.freeze({
  damage: "1d6",
  burstRadius: 2
});

export const DELUXE_VLAW_SPEC = Object.freeze({
  damage: "ceil(1d6/2)",
  burstRadius: 2
});

export function deluxeVlawBurstDamage(roll) {
  die(roll);
  return Math.ceil(roll / 2);
}

export const DELUXE_PFT_SPEC = Object.freeze({
  vehicleDamage: "full",
  maxSquaresPerTurn: 5,
  maxSpeedMph: 12.5,
  fireModifier: 3,
  burnDuration: 2,
  layFlameSmoke: true
});

export const DELUXE_TRIPOD_COVER_MAX = 3;
export const DELUXE_TRIPOD_RELOAD_PHASES = 20;
export const DELUXE_TRIPOD_DP = 2;

export const DELUXE_TRIPOD_SPECS = Object.freeze({
  TRR: Object.freeze({
    code: "TRR",
    dp: DELUXE_TRIPOD_DP,
    coverChance: DELUXE_TRIPOD_COVER_MAX,
    reloadPhases: DELUXE_TRIPOD_RELOAD_PHASES,
    clipCost: 155
  }),
  TMG: Object.freeze({
    code: "TMG",
    dp: DELUXE_TRIPOD_DP,
    coverChance: DELUXE_TRIPOD_COVER_MAX,
    reloadPhases: DELUXE_TRIPOD_RELOAD_PHASES,
    clipCost: 550
  })
});

export function deluxeTripodCover(roll) {
  die(roll);
  return roll <= DELUXE_TRIPOD_COVER_MAX;
}

export const DELUXE_CONCUSSION_INTACT_ARMOR_BONUS = 3;
export const DELUXE_STUNNED_PENALTIES = Object.freeze({
  toHit: -3,
  movementSquares: -2,
  movementMph: -5,
  reflex: 0,
  controlsAvailable: true
});

export function deluxeConcussionExposure({ kind, distance, bonus = 0, shielded = false, armor = "intact" } = {}) {
  choice(kind, ["onFoot", "rider", "occupant", "inside"], "concussion target");
  nonnegative(distance, "Concussion distance");
  choice(bonus, [0, 3, 5], "concussion cover bonus");
  choice(armor, ["intact", "breached", "unknown"], "vehicle armor");
  if (distance > 2 + 1e-8) return { status: "clear", reason: "out of reach" };
  if (kind === "inside") return { status: "exposed", injury: 1, bonus: 0 };
  if (kind === "occupant") {
    if (armor === "unknown") return { status: "gm", reason: "unknown armor" };
    // In Deluxe 1985, intact armor grants +3 to the concussion roll rather than immunity;
    // breached armor grants no armor bonus beyond any supplied cover bonus.
    const effectiveBonus = armor === "intact"
      ? Math.max(DELUXE_CONCUSSION_INTACT_ARMOR_BONUS, bonus)
      : bonus;
    return { status: "exposed", injury: 0, bonus: effectiveBonus };
  }
  return { status: "exposed", injury: !shielded && distance <= 1 + 1e-8 ? 1 : 0, bonus };
}

export function deluxeConcussionEffects(roll, bonus = 0) {
  die(roll);
  choice(bonus, [0, 3, 5], "concussion bonus");
  const total = roll + bonus;
  const seconds = total <= 2
    ? { unconscious: 600, stunned: 0 }
    : total === 3
      ? { unconscious: 60, stunned: 180 }
      : total === 4
        ? { unconscious: 10, stunned: 130 }
        : total === 5
          ? { unconscious: 0, stunned: 30 }
          : total === 6
            ? { unconscious: 0, stunned: 10 }
            : { unconscious: 0, stunned: 0 };
  return {
    unconscious: seconds.unconscious * DELUXE_PHASES_PER_TURN,
    stunned: seconds.stunned * DELUXE_PHASES_PER_TURN
  };
}

export const DELUXE_GRENADE_FLIGHT_PHASES = 10;
export const DELUXE_GRENADE_DELAY_MIN = 0;
export const DELUXE_GRENADE_DELAY_MAX = 5;

export function deluxeGrenadeSchedule(state, { delay = 1, fuse = "timer", placed = false, flightPhases = DELUXE_GRENADE_FLIGHT_PHASES } = {}) {
  choice(fuse, ["timer", "impact", "radio"], "grenade fuse");
  finite(delay, "Grenade delay", { min: DELUXE_GRENADE_DELAY_MIN, max: DELUXE_GRENADE_DELAY_MAX, integer: true });
  finite(flightPhases, "Grenade flight phases", { min: 0, integer: true });
  const activatedAt = deluxePhaseStamp(state);
  const landsAt = activatedAt + (placed ? 0 : flightPhases);
  const stopsAt = activatedAt + delay * DELUXE_PHASES_PER_TURN;
  const detonatesAt = fuse === "radio"
    ? null
    : fuse === "impact"
      ? landsAt
      : Math.floor(stopsAt / DELUXE_PHASES_PER_TURN) * DELUXE_PHASES_PER_TURN + (DELUXE_PHASES_PER_TURN - 1);
  return { activatedAt, landsAt, detonatesAt };
}

// ---------------------------------------------------------------------------
// 6. Campaign: Skills, Advancement, Healing, First Aid, Prestige, Trucker
// ---------------------------------------------------------------------------

export const DELUXE_CORE_SKILLS = Object.freeze([
  "driving",
  "cyclist",
  "trucker",
  "helicopterPilot",
  "gunnery",
  "handgunner",
  "running",
  "martialArts",
  "paramedic",
  "mechanic"
]);

export const DELUXE_FREE_SKILLS = Object.freeze(["running"]);
export const DELUXE_ADVANCEMENT_POINTS = 10;
export const DELUXE_HEALING_DAYS_PER_DP = 7;
export const DELUXE_FIRST_AID_DEADLINE_PHASES = 200;
export const DELUXE_WIN_PRESTIGE_BONUS = 0;

export function deluxeAdvancementPlan({ skill, level, general = 0, specific = 0, funds = 0, months = 0 }) {
  choice(skill, DELUXE_CORE_SKILLS, "Deluxe core skill");
  finite(level, "Skill level", { min: -1, integer: true });
  finite(general, "General points", { min: 0, integer: true });
  finite(specific, "Specific points", { min: 0, integer: true });
  finite(funds, "Funds", { min: 0 });
  finite(months, "Downtime months", { min: 0, integer: true });

  if (skill === "mechanic") {
    if (level >= 3) throw new Error("Mechanic advancement ends at level +3.");
    const years = [1, 2, 3, 5][level + 1];
    const requiredMonths = years * 12;
    if (months < requiredMonths) throw new Error(`Mechanic training requires ${requiredMonths} available downtime months.`);
    return {
      level: level + 1,
      general,
      specific,
      funds: funds + years * [6000, 8000, 10000, 15000][level + 1],
      months: months - requiredMonths,
      monthsUsed: requiredMonths,
      pointsSpent: 0,
      cost: 0
    };
  }

  const points = DELUXE_ADVANCEMENT_POINTS;
  const cost = level < 0 ? 1000 : 0;
  const requiredMonths = level < 0 ? 3 : 0;
  if (general + specific < points) throw new Error(`Improvement requires ${points} eligible skill points.`);
  if (funds < cost) throw new Error(`Learning this skill requires $${cost}.`);
  if (months < requiredMonths) throw new Error(`Learning this skill requires ${requiredMonths} available downtime months.`);
  const usedSpecific = Math.min(specific, points);
  return {
    level: level + 1,
    general: general - (points - usedSpecific),
    specific: specific - usedSpecific,
    funds: funds - cost,
    months: months - requiredMonths,
    monthsUsed: requiredMonths,
    pointsSpent: points,
    cost
  };
}

export function deluxeFirstAidWithinDeadline({ injuryAt, at }) {
  finite(injuryAt, "Injury phase", { min: 0, integer: true });
  finite(at, "Current phase", { min: injuryAt, integer: true });
  return at - injuryAt <= DELUXE_FIRST_AID_DEADLINE_PHASES;
}

export function deluxeRecovery({ health, max = 3, medical = {}, days, carriedDays = 0 }) {
  finite(health, "Health", { integer: true });
  finite(max, "Max health", { min: 1, integer: true });
  finite(days, "Recovery days", { min: 1, integer: true });
  finite(carriedDays, "Carried recovery days", { min: 0, max: DELUXE_HEALING_DAYS_PER_DP - 1, integer: true });
  if (health < 0 || medical.dead) throw new Error("Natural recovery cannot revive a dead character.");
  if (health === 0 && !medical.stable) throw new Error("Stabilize the fatal injury before recording recovery.");
  if (health >= max) throw new Error("This character needs no further recovery.");
  const total = days + carriedDays;
  const next = Math.min(max, health + Math.floor(total / DELUXE_HEALING_DAYS_PER_DP));
  return {
    health: next,
    carriedDays: next === max ? 0 : total % DELUXE_HEALING_DAYS_PER_DP
  };
}

// Famous foe prestige bonus in Deluxe 1985: strictly > 15 (+1) and > 20 (+2).
export function deluxeFamousFoePrestige(highestPrestige) {
  finite(highestPrestige, "Highest opponent prestige", { integer: true });
  if (highestPrestige > 20) return 2;
  if (highestPrestige > 15) return 1;
  return 0;
}

// Untrained Trucker (printed p. 26): -2 with Driving at base or better, -4 without either.
export function deluxeUntrainedTruckerModifier({ truckerLevel = -1, drivingLevel = -1 } = {}) {
  finite(truckerLevel, "Trucker skill level", { min: -1, integer: true });
  finite(drivingLevel, "Driving skill level", { min: -1, integer: true });
  if (truckerLevel >= 0) return truckerLevel;
  return drivingLevel >= 0 ? -2 : -4;
}
