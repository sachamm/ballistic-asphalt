// SPDX-License-Identifier: GPL-3.0-only
// Catalog from Hell (1992), pp. 134, 136-137 (issue #27):
// rifle-launched grenade, needle gun & needle pistol, and stun gun.
// Pure rules only; no Foundry globals.
import {choice, die, finite} from "./validation.mjs";
import {CLASSIC_RULESET, isDeluxeRuleset, phasesPerTurn} from "./ruleset.mjs";
import {baseProfile} from "./personal-rounds.mjs";
import {GRENADE_PAYLOADS} from "./grenade-readiness.mjs";
import {effectDurations} from "./personal-effects.mjs";
import {FEET_PER_INCH} from "./jumping.mjs";

export const RIFLE_GRENADE_SOURCE = Object.freeze({publication: "catalog-from-hell-1992", page: 134});
export const NEEDLE_GUN_SOURCE = Object.freeze({publication: "catalog-from-hell-1992", page: 136});
export const NEEDLE_PISTOL_SOURCE = Object.freeze({publication: "catalog-from-hell-1992", page: 137});
export const STUN_GUN_SOURCE = Object.freeze({publication: "catalog-from-hell-1992", page: 137});

export const RIFLE_GRENADE_ELIGIBLE = Object.freeze([
  "rifle", "assaultRifle", "antiVehicleRifle", "heavyAntiVehicleRifle", "gaussRifle", "laserRifle"
]);
export const RIFLE_GRENADE_ADAPTER_COST = 150;
export const RIFLE_GRENADE_SURCHARGE = 5;
export const RIFLE_GRENADE_MAX_RANGE = 15;
export const RIFLE_GRENADE_ATTACH_PHASES = 15; // 3 seconds
export const RIFLE_GRENADE_REMOVE_PHASES = 5;  // 1 second

export const NEEDLE_DRUGS = Object.freeze(["soporific", "neurotoxin"]);
export const NEEDLE_PROFILES = Object.freeze([
  "needleGun", "needleGunNeurotoxin", "needlePistol", "needlePistolNeurotoxin"
]);

export const STUN_GUN_MAX_RANGE = 5;
export const STUN_GUN_RIOT_SHIELD_PENALTY = -2;

// ---- Rifle-Launched Grenade (CfH p. 134) ----

export function canFitRifleGrenadeAdapter(weapon) {
  if (weapon?.type !== "weapon" || !weapon.system?.personal || weapon.system.kind !== "personalWeapon") return false;
  return RIFLE_GRENADE_ELIGIBLE.includes(baseProfile(weapon.system.personalProfile));
}

export const hasRifleGrenadeAdapter = weapon => Boolean((weapon?.system ?? weapon)?.rifleGrenadeAdapter);

export function attachedRifleGrenade(weapon) {
  const rec = (weapon?.system ?? weapon)?.rifleGrenade;
  return rec && typeof rec.type === "string" && rec.type ? rec : null;
}

export const rifleNormalFireBlocked = weapon => Boolean(attachedRifleGrenade(weapon));

export function planRifleGrenadeAdapterFit(weapon) {
  if (!canFitRifleGrenadeAdapter(weapon)) {
    throw new Error("A rifle-launched grenade adapter fits rifles, assault rifles, anti-vehicle rifles, Gauss rifles and laser rifles only.");
  }
  if ((weapon.system.quantity ?? 1) !== 1) throw new Error("Split grouped rifles into individual records first.");
  if (weapon.system.storedIn) throw new Error("Retrieve this rifle before fitting a rifle-grenade adapter.");
  if (hasRifleGrenadeAdapter(weapon)) throw new Error("This rifle already has a rifle-grenade adapter.");
  return {
    addedCost: RIFLE_GRENADE_ADAPTER_COST,
    cost: (weapon.system.cost ?? 0) + RIFLE_GRENADE_ADAPTER_COST
  };
}

export function planRifleGrenadeAttach(weapon, grenade, {ruleset = CLASSIC_RULESET} = {}) {
  if (!hasRifleGrenadeAdapter(weapon)) throw new Error("Fit a rifle-grenade adapter to this rifle first.");
  if ((weapon.system.quantity ?? 1) !== 1 || weapon.system.storedIn || (weapon.system.durability?.value ?? 0) <= 0) {
    throw new Error("Choose an intact retrieved individual rifle.");
  }
  if (attachedRifleGrenade(weapon)) throw new Error("A rifle grenade is already attached to this rifle.");
  const g = grenade?.system;
  if (!g || !g.personal || g.kind !== "personalGrenade" || !GRENADE_PAYLOADS.includes(g.grenadeType)) {
    throw new Error("Choose an available standard hand grenade to attach to the rifle.");
  }
  if (g.storedIn || (g.quantity ?? 1) !== 1 || (g.charges?.value ?? 0) !== 1 || (g.durability?.value ?? 0) <= 0) {
    throw new Error("Choose an intact retrieved individual grenade with an unused charge.");
  }
  return {
    phases: 3 * phasesPerTurn(ruleset),
    surcharge: RIFLE_GRENADE_SURCHARGE,
    grenadeData: {
      grenadeId: grenade.id ?? grenade._id ?? "",
      type: g.grenadeType,
      fuse: g.grenadeFuse ?? "timer",
      delay: g.grenadeDelay ?? 1,
      name: grenade.name,
      profile: g.personalProfile || "",
      cost: g.cost ?? 0,
      ge: g.ge ?? 1
    }
  };
}

export function planRifleGrenadeRemove(weapon, {ruleset = CLASSIC_RULESET} = {}) {
  const attached = attachedRifleGrenade(weapon);
  if (!attached) throw new Error("No rifle grenade is attached to this rifle.");
  if ((weapon.system.quantity ?? 1) !== 1 || weapon.system.storedIn || (weapon.system.durability?.value ?? 0) <= 0) {
    throw new Error("Choose an intact retrieved individual rifle.");
  }
  return {phases: phasesPerTurn(ruleset), grenadeData: attached};
}

export function planRifleGrenadeShot(weapon, {origin, target, climbed = 0, skill = 0, visibility = 0, other = 0, delay, fuse, aboard = {}, ruleset = CLASSIC_RULESET} = {}) {
  const attached = attachedRifleGrenade(weapon);
  if (!attached) throw new Error("Attach a rifle grenade to this rifle before launching.");
  const range = Math.hypot(
    finite(target?.x, "Grenade target X") - finite(origin?.x, "Launcher X"),
    finite(target?.y, "Grenade target Y") - finite(origin?.y, "Launcher Y"),
    finite(climbed, "Climbed height", {min: 0}) / FEET_PER_INCH
  );
  if (range > RIFLE_GRENADE_MAX_RANGE + 1e-9) {
    throw new Error(`Rifle-launched grenades have a maximum range of ${RIFLE_GRENADE_MAX_RANGE} inches.`);
  }
  const required = finite(weapon.system.toHit, "Rifle to-hit number", {min: 2, max: 12, integer: true});
  const activeFuse = fuse ?? attached.fuse ?? "timer";
  choice(activeFuse, ["timer", "impact"], "grenade fuse");
  const minDelay = isDeluxeRuleset(ruleset) ? 0 : 1;
  const timer = activeFuse === "impact" ? 1 : finite(delay ?? attached.delay ?? 1, "Grenade delay", {min: minDelay, max: 5, integer: true});
  [skill, visibility, other].forEach(v => finite(v, "Modifier"));
  return {
    round: attached.type,
    fuse: activeFuse,
    delay: timer,
    range,
    required,
    modifiers: {range: range < 1 ? 4 : -Math.floor(range / 4) || 0, skill, visibility, other, ...aboard}
  };
}

// ---- Needle Gun & Needle Pistol (CfH pp. 136-137) ----

export function isNeedleWeapon(weapon) {
  const data = weapon?.system ?? weapon;
  if (!data?.personal) return false;
  return Boolean(data.needleDrug) || NEEDLE_PROFILES.includes(data.personalProfile);
}

export function needleDrugType(weapon) {
  const data = weapon?.system ?? weapon;
  if (NEEDLE_DRUGS.includes(data?.needleDrug)) return data.needleDrug;
  if (String(data?.personalProfile ?? "").endsWith("Neurotoxin")) return "neurotoxin";
  return "soporific";
}

// CfH p. 136: roll 1d6; if roll is strictly greater than remaining body armor DP,
// the needle penetrates and injects its drug. Otherwise it sticks in armor harmlessly.
export function needlePenetrates({die: roll, armorDP = 0}) {
  die(roll);
  finite(armorDP, "Remaining body armor DP", {min: 0, integer: true});
  return {penetrates: roll > armorDP, die: roll, armorDP};
}

// CfH p. 136: until unconscious, a needled target rolls 2d6 each turn (7+ to act
// normally; targets hit by soporific drugs subtract 2 from this roll).
export function needleActCheck({dice, drug = "soporific"}) {
  finite(dice, "Needle act check roll", {min: 2, max: 12, integer: true});
  choice(drug, NEEDLE_DRUGS, "needle drug");
  const penalty = drug === "soporific" ? -2 : 0;
  const total = dice + penalty;
  return {canAct: total >= 7, dice, penalty, total};
}

// CfH p. 136: end-of-turn drug progression (1 drug DP lost per turn, ignoring armor).
// Target passes out at 1 DP; at 0 DP the target sleeps 1d6 x 10 min (soporific) or
// dies (neurotoxin). Soporific tracks remaining consciousness DP separately from lethal
// wound DP so non-lethal sleep never triggers fatal bleeding.
export function advanceNeedleDrug(affliction, {health = 3, sleepDie = 3, ruleset = CLASSIC_RULESET} = {}) {
  if (!affliction?.active) return {affliction: affliction ?? {}, outcome: "inactive"};
  const drug = choice(affliction.drug ?? "soporific", NEEDLE_DRUGS, "needle drug");
  const perTurn = phasesPerTurn(ruleset);
  finite(health, "Current health", {integer: true});
  die(sleepDie);
  if (drug === "neurotoxin") {
    const nextHealth = health - 1;
    if (nextHealth <= 0) {
      return {
        affliction: {...affliction, active: false, remaining: 0, resolved: "dead"},
        outcome: "dead",
        nextHealth,
        dead: true,
        effects: effectDurations()
      };
    }
    const passedOut = nextHealth <= 1;
    return {
      affliction: {...affliction, remaining: nextHealth},
      outcome: passedOut ? "unconscious" : "ongoing",
      nextHealth,
      dead: false,
      effects: passedOut ? effectDurations({unconscious: perTurn}) : effectDurations()
    };
  }
  const currentRemaining = Number.isSafeInteger(affliction.remaining) ? affliction.remaining : Math.max(1, health);
  const nextRemaining = currentRemaining - 1;
  if (nextRemaining <= 0) {
    const minutes = sleepDie * 10;
    return {
      affliction: {...affliction, active: false, remaining: 0, resolved: "asleep", sleepMinutes: minutes},
      outcome: "asleep",
      nextHealth: health,
      dead: false,
      sleepMinutes: minutes,
      effects: effectDurations({unconscious: minutes * 60 * perTurn})
    };
  }
  const passedOut = nextRemaining <= 1;
  return {
    affliction: {...affliction, remaining: nextRemaining},
    outcome: passedOut ? "unconscious" : "ongoing",
    nextHealth: health,
    dead: false,
    effects: passedOut ? effectDurations({unconscious: perTurn}) : effectDurations()
  };
}

// ---- Stun Gun (CfH p. 137) ----

export function isStunGun(weapon) {
  const data = weapon?.system ?? weapon;
  return Boolean(data?.personal && (data.stunGun || data.personalProfile === "stunGun"));
}

// CfH p. 137: roll 1d6, subtracting 1 per DP of remaining body armor.
// <=0: no effect; 1-2: stunned 1 min; 3-4: unconscious 1 min + stunned 1 min after;
// 5: unconscious 5 min; 6: unconscious 10 min.
export function stunGunEffects({die: roll, armorDP = 0, ruleset = CLASSIC_RULESET}) {
  die(roll);
  finite(armorDP, "Remaining body armor DP", {min: 0, integer: true});
  const perTurn = phasesPerTurn(ruleset);
  const net = roll - armorDP;
  if (net <= 0) return {net, effects: effectDurations(), label: "no effect (stopped by body armor)"};
  if (net <= 2) return {net, effects: effectDurations({stunned: 60 * perTurn}), label: "stunned for 1 minute"};
  if (net <= 4) return {net, effects: effectDurations({unconscious: 60 * perTurn, stunned: 120 * perTurn}), label: "unconscious for 1 minute and stunned for 1 additional minute"};
  if (net === 5) return {net, effects: effectDurations({unconscious: 300 * perTurn}), label: "unconscious for 5 minutes"};
  return {net, effects: effectDurations({unconscious: 600 * perTurn}), label: "unconscious for 10 minutes"};
}
