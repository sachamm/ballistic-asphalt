// SPDX-License-Identifier: GPL-3.0-only
import {choice,finite} from "./validation.mjs";
import {magazineFeeds,ammunitionSupply} from "./ammunition.mjs";

export const GRENADE_LAUNCHER_CAPACITY = 10;
export const GRENADE_LAUNCHER_ROUND_WEIGHT = 4;

// Supported payloads match module/services/grenades.mjs and Classic (2014) p. 36.
// Unimplemented status grenades (concussion/flash/irritant/foam) stay excluded.
export const SUPPORTED_LAUNCHER_GRENADES = Object.freeze({
  smoke: 20,
  paint: 20,
  burningOil: 75,
  inert: 5,
  fragmentation: 25,
  needles: 20,
  thermal: 100,
  smokeFire: 75
});

export function validateGrenadeRounds(rounds, max = GRENADE_LAUNCHER_CAPACITY) {
  finite(max, "Grenade magazine capacity", {min: 0, integer: true});
  if (!Array.isArray(rounds)) throw new Error("Provide an explicit ordered list of grenade types.");
  if (rounds.length > max) throw new Error(`A grenade magazine holds at most ${max} rounds.`);
  const allowed = Object.keys(SUPPORTED_LAUNCHER_GRENADES);
  return rounds.map(type => choice(type, allowed, "grenade payload"));
}

export function grenadeRoundsCost(rounds, max = GRENADE_LAUNCHER_CAPACITY) {
  return validateGrenadeRounds(rounds, max).reduce((sum, type) => sum + SUPPORTED_LAUNCHER_GRENADES[type], 0);
}

export function grenadeRoundsWeight(rounds, max = GRENADE_LAUNCHER_CAPACITY) {
  return validateGrenadeRounds(rounds, max).length * GRENADE_LAUNCHER_ROUND_WEIGHT;
}

export function grenadeLauncherFeeds(data) {
  const feeds = magazineFeeds(data);
  const rawMagazines = data.magazines ?? [];
  return feeds.map(feed => {
    const raw = feed.id === "" ? data : rawMagazines.find(entry => entry.id === feed.id);
    const rounds = validateGrenadeRounds(raw?.grenadeRounds ?? [], feed.ammunition.max);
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
  return {
    feedId: active.id,
    round: active.rounds[0],
    remainingRounds: active.rounds.slice(1)
  };
}

export function consumeGrenadeRound(data) {
  const {feedId, round, remainingRounds} = nextGrenadeRound(data);
  return {
    round,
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

export function loadGrenadeFeed(data, {magazineId = "", rounds, mode = "replace"} = {}) {
  choice(mode, ["replace", "append"], "grenade loading mode");
  const feeds = grenadeLauncherFeeds(data);
  const target = feeds.find(feed => feed.id === magazineId);
  if (!target) throw new Error("Choose an installed grenade launcher magazine.");
  const incoming = validateGrenadeRounds(rounds, target.capacity);
  const nextRounds = mode === "append" ? [...target.rounds, ...incoming] : incoming;
  if (nextRounds.length > target.capacity) {
    throw new Error(`Loading ${incoming.length} round${incoming.length === 1 ? "" : "s"} exceeds the magazine capacity of ${target.capacity}.`);
  }
  const addedRounds = mode === "append" ? incoming : nextRounds;
  const addedCost = grenadeRoundsCost(addedRounds, target.capacity);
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
