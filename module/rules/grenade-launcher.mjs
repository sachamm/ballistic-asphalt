// SPDX-License-Identifier: GPL-3.0-only
import {choice,finite} from "./validation.mjs";
import {magazineFeeds,ammunitionSupply} from "./ammunition.mjs";
import {GRENADE_FLIGHT_PHASES} from "./grenades.mjs";
import {CLASSIC_RULESET,isDeluxeRuleset} from "./ruleset.mjs";
import {DELUXE_GRENADE_FLIGHT_PHASES} from "./deluxe/combat.mjs";

export const GRENADE_LAUNCHER_CAPACITY = 10;
export const GRENADE_LAUNCHER_ROUND_WEIGHT = 4;
export const IMPACT_FUSE_COST = 50;

// Catalog from Hell (1992), pp. 17-18 and 29: automatic grenade launcher
// (military) and high-velocity grenades (military).
export const AUTO_GRENADE_LAUNCHER_SOURCE = Object.freeze({publication: "catalog-from-hell-1992", page: 17});
export const HIGH_VELOCITY_GRENADE_SOURCE = Object.freeze({publication: "catalog-from-hell-1992", page: 29});
export const AUTO_GRENADE_LAUNCHER_CAPACITY = 20;
export const AUTO_GRENADE_LAUNCHER_MAX_SALVO = 3;

export const GRENADE_LAUNCHER_GRADES = Object.freeze({
  gl: Object.freeze({label: "standard", extraCost: 0, weight: 4, aglMaxRange: 60, minRange: 0, speed: 4, aglOnly: false, military: false}),
  agl: Object.freeze({label: "auto-launcher", extraCost: 20, weight: 5, aglMaxRange: 400, minRange: 0, speed: 4, aglOnly: true, military: false}),
  hv: Object.freeze({label: "high-velocity", extraCost: 50, weight: 8, aglMaxRange: 650, minRange: 20, speed: 8, aglOnly: true, military: true})
});

export const isAutoGrenadeLauncher = itemOrData => Boolean((itemOrData?.system ?? itemOrData)?.autoGrenadeLauncher === true);

// Supported payloads match module/services/grenades.mjs and Classic (2014) p. 36.
// Concussion, flash, tear gas and foam are applied automatically (#19; p. 35
// $40, p. 36 $150, $30 and $30).
export const SUPPORTED_LAUNCHER_GRENADES = Object.freeze({
  concussion: 40,
  flash: 150,
  irritant: 30,
  foam: 30,
  smoke: 20,
  paint: 20,
  burningOil: 75,
  inert: 5,
  fragmentation: 25,
  needles: 20,
  thermal: 100,
  smokeFire: 75
});

const GRADES = Object.keys(GRENADE_LAUNCHER_GRADES);
const FUSES = ["timer", "impact"];

export function parseGrenadeRound(entry, {defaultGrade = "gl"} = {}) {
  choice(defaultGrade, GRADES, "default grenade grade");
  if (typeof entry !== "string" || !entry.trim()) throw new Error("Choose a supported grenade payload.");
  const parts = entry.trim().split(":");
  if (parts.length > 3) throw new Error(`Invalid grenade round specification: ${entry}`);
  const type = choice(parts[0], Object.keys(SUPPORTED_LAUNCHER_GRENADES), "grenade payload");
  let fuse = null, grade = null;
  for (const part of parts.slice(1)) {
    if (FUSES.includes(part)) {
      if (fuse !== null) throw new Error(`Duplicate grenade fuse in specification: ${entry}`);
      fuse = part;
    } else if (GRADES.includes(part)) {
      if (grade !== null) throw new Error(`Duplicate grenade grade in specification: ${entry}`);
      grade = part;
    } else {
      throw new Error(`Invalid grenade round modifier: ${part}`);
    }
  }
  fuse ??= "timer";
  grade ??= defaultGrade;
  const spec = GRENADE_LAUNCHER_GRADES[grade];
  const token = grade === "gl"
    ? (fuse === "impact" ? `${type}:impact` : type)
    : (fuse === "impact" ? `${type}:${grade}:impact` : `${type}:${grade}`);
  return {
    type,
    fuse,
    grade,
    military: spec.military,
    cost: SUPPORTED_LAUNCHER_GRENADES[type] + spec.extraCost + (fuse === "impact" ? IMPACT_FUSE_COST : 0),
    weight: spec.weight,
    token
  };
}

export function validateGrenadeRounds(rounds, max = GRENADE_LAUNCHER_CAPACITY, {auto = false, defaultGrade = "gl"} = {}) {
  finite(max, "Grenade magazine capacity", {min: 0, integer: true});
  if (!Array.isArray(rounds)) throw new Error("Provide an explicit ordered list of grenade types.");
  if (rounds.length > max) throw new Error(`A grenade magazine holds at most ${max} rounds.`);
  return rounds.map(entry => {
    const parsed = parseGrenadeRound(entry, {defaultGrade});
    if (!auto && GRENADE_LAUNCHER_GRADES[parsed.grade].aglOnly) {
      throw new Error("Automatic grenade launcher rounds and high-velocity grenades can only be loaded into an automatic grenade launcher.");
    }
    return parsed.token;
  });
}

export function grenadeRoundsCost(rounds, max = GRENADE_LAUNCHER_CAPACITY, options = {}) {
  return validateGrenadeRounds(rounds, max, options).reduce((sum, token) => sum + parseGrenadeRound(token).cost, 0);
}

export function grenadeRoundsWeight(rounds, max = GRENADE_LAUNCHER_CAPACITY, options = {}) {
  return validateGrenadeRounds(rounds, max, options).reduce((sum, token) => sum + parseGrenadeRound(token).weight, 0);
}

// Validates range for one round grade and computes its flight duration in phases.
// Classic grenade launchers keep Classic's 5-phase flight; an automatic grenade
// launcher uses Catalog from Hell's speed per phase (4"/phase standard/AGL,
// 8"/phase high-velocity) and enforces each grade's min/max range.
export function grenadeRoundFlight(grade, range, {auto = false, maxRange = 1000, ruleset = CLASSIC_RULESET} = {}) {
  choice(grade, GRADES, "grenade grade");
  finite(range, "Grenade range", {min: 0});
  finite(maxRange, "Maximum grenade range", {min: 0});
  const spec = GRENADE_LAUNCHER_GRADES[grade];
  if (!auto) {
    if (spec.aglOnly) throw new Error("Automatic grenade launcher rounds and high-velocity grenades can only be fired from an automatic grenade launcher.");
    if (range > maxRange + 1e-8) throw new Error(`Target exceeds this grenade launcher's maximum range of ${maxRange} inches.`);
    return {flightPhases: isDeluxeRuleset(ruleset) ? DELUXE_GRENADE_FLIGHT_PHASES : GRENADE_FLIGHT_PHASES, minRange: 0, maxRange};
  }
  if (spec.minRange > 0 && range < spec.minRange - 1e-8) {
    throw new Error(`High-velocity grenades have a minimum range of ${spec.minRange} inches.`);
  }
  if (range > spec.aglMaxRange + 1e-8) {
    const label = grade === "hv" ? "High-velocity grenades" : grade === "gl" ? "Standard grenade launcher rounds fired from an automatic grenade launcher" : "Automatic grenade launcher rounds";
    throw new Error(`${label} reach at most ${spec.aglMaxRange} inches.`);
  }
  return {flightPhases: Math.max(1, Math.ceil(range / spec.speed)), minRange: spec.minRange, maxRange: spec.aglMaxRange};
}

export function grenadeLauncherFeeds(data) {
  const auto = isAutoGrenadeLauncher(data);
  const feeds = magazineFeeds(data);
  const rawMagazines = data.magazines ?? [];
  return feeds.map(feed => {
    const raw = feed.id === "" ? data : rawMagazines.find(entry => entry.id === feed.id);
    const rounds = validateGrenadeRounds(raw?.grenadeRounds ?? [], feed.ammunition.max, {auto});
    if (rounds.length !== feed.ammunition.value) {
      throw new Error("Record the exact grenade load order matching the loaded round count before using this launcher.");
    }
    return {id: feed.id, capacity: feed.ammunition.max, rounds};
  });
}

export function nextGrenadeRound(data) {
  const feeds = grenadeLauncherFeeds(data);
  const selected = ammunitionSupply(data);
  if (!selected.ammunition.value) throw new Error("All grenade launcher magazines are empty.");
  const active = feeds.find(feed => feed.id === selected.id);
  const parsed = parseGrenadeRound(active.rounds[0]);
  return {
    feedId: active.id,
    round: parsed.type,
    fuse: parsed.fuse,
    grade: parsed.grade,
    token: parsed.token,
    remainingRounds: active.rounds.slice(1)
  };
}

export function consumeGrenadeRound(data) {
  const {feedId, round, fuse, grade, token, remainingRounds} = nextGrenadeRound(data);
  return {
    round,
    fuse,
    grade,
    token,
    feedId,
    ammunition: {...data.ammunition, value: data.ammunition.value - (feedId === "" ? 1 : 0)},
    grenadeRounds: feedId === "" ? remainingRounds : [...(data.grenadeRounds ?? [])],
    magazines: (data.magazines ?? []).map(feed => ({
      ...feed,
      ammunition: {...feed.ammunition, value: feed.ammunition.value - (feed.id === feedId ? 1 : 0)},
      grenadeRounds: feed.id === feedId ? remainingRounds : [...(feed.grenadeRounds ?? [])]
    })),
    selectedMagazine: feedId
  };
}

// Consumes 1 round (standard GL, strict FIFO) or 1-3 rounds in any order (AGL,
// rotary magazine built in; Catalog from Hell p. 18).
export function consumeGrenadeSalvo(data, {salvo = 1, rounds = null, roundIndices = null} = {}) {
  const auto = isAutoGrenadeLauncher(data);
  if (!auto) {
    if (rounds !== null || roundIndices !== null) {
      throw new Error("A standard grenade launcher fires its magazine strictly in loaded order.");
    }
    const count = finite(salvo, "Salvo size", {min: 1, integer: true});
    if (count !== 1) throw new Error("Only an automatic grenade launcher can fire more than one grenade in a salvo.");
    const one = consumeGrenadeRound(data);
    return {
      ...one,
      rounds: [{round: one.round, fuse: one.fuse, grade: one.grade, token: one.token}]
    };
  }
  const feeds = grenadeLauncherFeeds(data);
  const selected = ammunitionSupply(data);
  if (!selected.ammunition.value) throw new Error("All grenade launcher magazines are empty.");
  const active = feeds.find(feed => feed.id === selected.id);
  let indices;
  if (roundIndices !== null) {
    if (!Array.isArray(roundIndices) || roundIndices.length < 1 || roundIndices.length > AUTO_GRENADE_LAUNCHER_MAX_SALVO) {
      throw new Error(`An automatic grenade launcher fires between 1 and ${AUTO_GRENADE_LAUNCHER_MAX_SALVO} grenades per salvo.`);
    }
    indices = roundIndices.map(index => finite(index, "Grenade magazine index", {min: 0, max: active.rounds.length - 1, integer: true}));
    if (new Set(indices).size !== indices.length) throw new Error("Choose distinct loaded grenade slots for a salvo.");
  } else if (rounds !== null) {
    if (!Array.isArray(rounds) || rounds.length < 1 || rounds.length > AUTO_GRENADE_LAUNCHER_MAX_SALVO) {
      throw new Error(`An automatic grenade launcher fires between 1 and ${AUTO_GRENADE_LAUNCHER_MAX_SALVO} grenades per salvo.`);
    }
    const used = new Set();
    indices = rounds.map(spec => {
      const explicit = typeof spec === "string" && spec.split(":").some(part => GRADES.includes(part));
      const wanted = parseGrenadeRound(spec, {defaultGrade: explicit ? "gl" : "agl"}).token;
      let match = active.rounds.findIndex((token, idx) => !used.has(idx) && token === wanted);
      if (match < 0 && !explicit) {
        // Also allow selecting a standard GL round loaded in the AGL by its bare name if no AGL round matches.
        const fallback = parseGrenadeRound(spec, {defaultGrade: "gl"}).token;
        match = active.rounds.findIndex((token, idx) => !used.has(idx) && token === fallback);
      }
      if (match < 0) throw new Error(`The selected magazine does not contain an available ${wanted} round.`);
      used.add(match);
      return match;
    });
  } else {
    const count = finite(salvo, "Salvo size", {min: 1, max: AUTO_GRENADE_LAUNCHER_MAX_SALVO, integer: true});
    if (active.rounds.length < count) {
      throw new Error(`The selected magazine holds only ${active.rounds.length} grenade${active.rounds.length === 1 ? "" : "s"}, not ${count}.`);
    }
    indices = Array.from({length: count}, (_, i) => i);
  }
  const removed = new Set(indices);
  const chosen = indices.map(idx => {
    const parsed = parseGrenadeRound(active.rounds[idx]);
    return {round: parsed.type, fuse: parsed.fuse, grade: parsed.grade, token: parsed.token};
  });
  const remainingRounds = active.rounds.filter((_, idx) => !removed.has(idx));
  const spentCount = chosen.length;
  return {
    round: chosen[0].round,
    fuse: chosen[0].fuse,
    grade: chosen[0].grade,
    token: chosen[0].token,
    rounds: chosen,
    feedId: active.id,
    ammunition: {...data.ammunition, value: data.ammunition.value - (active.id === "" ? spentCount : 0)},
    grenadeRounds: active.id === "" ? remainingRounds : [...(data.grenadeRounds ?? [])],
    magazines: (data.magazines ?? []).map(feed => ({
      ...feed,
      ammunition: {...feed.ammunition, value: feed.ammunition.value - (feed.id === active.id ? spentCount : 0)},
      grenadeRounds: feed.id === active.id ? remainingRounds : [...(feed.grenadeRounds ?? [])]
    })),
    selectedMagazine: active.id
  };
}

export function loadGrenadeFeed(data, {magazineId = "", rounds, mode = "replace"} = {}) {
  choice(mode, ["replace", "append"], "grenade loading mode");
  const auto = isAutoGrenadeLauncher(data);
  const defaultGrade = auto ? "agl" : "gl";
  const feeds = grenadeLauncherFeeds(data);
  const target = feeds.find(feed => feed.id === magazineId);
  if (!target) throw new Error("Choose an installed grenade launcher magazine.");
  const incoming = validateGrenadeRounds(rounds, target.capacity, {auto, defaultGrade});
  const nextRounds = mode === "append" ? [...target.rounds, ...incoming] : incoming;
  if (nextRounds.length > target.capacity) {
    throw new Error(`Loading ${incoming.length} round${incoming.length === 1 ? "" : "s"} exceeds the magazine capacity of ${target.capacity}.`);
  }
  const addedRounds = mode === "append" ? incoming : nextRounds;
  const addedCost = grenadeRoundsCost(addedRounds, target.capacity, {auto});
  return {
    feedId: target.id,
    nextRounds,
    addedRounds,
    addedCost,
    ammunition: target.id === "" ? {...data.ammunition, value: nextRounds.length} : {...data.ammunition},
    grenadeRounds: target.id === "" ? nextRounds : [...(data.grenadeRounds ?? [])],
    magazines: (data.magazines ?? []).map(feed => ({
      ...feed,
      ammunition: feed.id === target.id ? {...feed.ammunition, value: nextRounds.length} : {...feed.ammunition},
      grenadeRounds: feed.id === target.id ? nextRounds : [...(feed.grenadeRounds ?? [])]
    }))
  };
}
