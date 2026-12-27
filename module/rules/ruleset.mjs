// SPDX-License-Identifier: GPL-3.0-only
// Pure ruleset identifiers, phase-clock conversions, and validation helpers.
// Independent of Foundry globals.

export const DELUXE_RULESET = "deluxe-1985";
export const CLASSIC_RULESET = "classic-2014";
export const DEFAULT_RULESET = DELUXE_RULESET;

export const RULESETS = Object.freeze([DELUXE_RULESET, CLASSIC_RULESET]);

export const RULESET_LABELS = Object.freeze({
  [DELUXE_RULESET]: "Original (Deluxe 1985)",
  [CLASSIC_RULESET]: "Classic (2014)"
});

export const RULESET_PHASES = Object.freeze({
  [DELUXE_RULESET]: 10,
  [CLASSIC_RULESET]: 5
});

export const RULESET_SETTING = "ruleset";
export const RULESET_CONFIGURED_SETTING = "rulesetConfigured";
export const DELUXE_FIRE_TABLE_SETTING = "deluxeFireTable";

export function resolveRuleset(value) {
  if (value === undefined || value === null || value === "") return DEFAULT_RULESET;
  if (typeof value === "string" && RULESETS.includes(value)) return value;
  throw new RangeError(`Unknown ruleset: ${String(value)}`);
}

export function isDeluxeRuleset(ruleset) {
  return resolveRuleset(ruleset) === DELUXE_RULESET;
}

export function phasesPerTurn(ruleset) {
  return RULESET_PHASES[resolveRuleset(ruleset)];
}

export function rulesetLabel(ruleset) {
  return RULESET_LABELS[resolveRuleset(ruleset)];
}

export function isLastPhase(state, ruleset) {
  return state?.phase === phasesPerTurn(ruleset ?? state?.rules?.ruleset);
}

export function stampToTurnPhase(stamp, ruleset) {
  if (typeof stamp !== "number" || !Number.isInteger(stamp) || stamp < 0) {
    throw new RangeError(`Phase stamp must be a non-negative integer; received ${String(stamp)}`);
  }
  const perTurn = phasesPerTurn(ruleset);
  return {
    turn: Math.floor(stamp / perTurn) + 1,
    phase: (stamp % perTurn) + 1
  };
}

export function secondsToPhases(seconds, ruleset) {
  if (typeof seconds !== "number" || !Number.isFinite(seconds) || seconds < 0) {
    throw new RangeError(`Seconds must be a non-negative finite number; received ${String(seconds)}`);
  }
  return Math.round(seconds * phasesPerTurn(ruleset));
}

export function phasesToSeconds(phases, ruleset) {
  if (typeof phases !== "number" || !Number.isFinite(phases) || phases < 0) {
    throw new RangeError(`Phases must be a non-negative finite number; received ${String(phases)}`);
  }
  return phases / phasesPerTurn(ruleset);
}

export function scalePhases(classicPhases, ruleset) {
  if (typeof classicPhases !== "number" || !Number.isFinite(classicPhases) || classicPhases < 0) {
    throw new RangeError(`Phase count must be a non-negative finite number; received ${String(classicPhases)}`);
  }
  return Math.round(classicPhases * (phasesPerTurn(ruleset) / 5));
}
