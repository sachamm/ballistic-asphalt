// SPDX-License-Identifier: GPL-3.0-only
// World ruleset settings registration, accessors, and mid-encounter switch guards.
import {
  DEFAULT_RULESET,
  DELUXE_FIRE_TABLE_SETTING,
  DELUXE_RULESET,
  RULESET_CONFIGURED_SETTING,
  RULESET_LABELS,
  RULESET_SETTING,
  resolveRuleset
} from "../rules/ruleset.mjs";

const SYSTEM_ID = "ballistic-asphalt";
const RULESET_FULL_KEY = `${SYSTEM_ID}.${RULESET_SETTING}`;
const DELUXE_FIRE_TABLE_FULL_KEY = `${SYSTEM_ID}.${DELUXE_FIRE_TABLE_SETTING}`;
const ACTIVE_ENCOUNTER_ERROR = "Cannot change the world ruleset while an encounter is active.";

let latestEncounter = null;
let hooksBoundTo = null;
let applyingWorldRuleset = false;

function unwrapSettingValue(value) {
  if (typeof value !== "string") return value;
  if (value.startsWith("\"") && value.endsWith("\"")) {
    try { return JSON.parse(value); } catch { return value; }
  }
  return value;
}

function refreshDeluxeFireTableConfig(ruleset) {
  const entry = globalThis.game?.settings?.settings?.get?.(DELUXE_FIRE_TABLE_FULL_KEY);
  if (entry && typeof entry === "object") {
    entry.config = ruleset === DELUXE_RULESET;
  }
}

function safeWorldRuleset() {
  try { return worldRuleset(); }
  catch { return DEFAULT_RULESET; }
}

export function worldRuleset() {
  const get = globalThis.game?.settings?.get;
  if (typeof get !== "function") return DEFAULT_RULESET;
  let value;
  try { value = get.call(globalThis.game.settings, SYSTEM_ID, RULESET_SETTING); }
  catch { return DEFAULT_RULESET; }
  if (typeof value !== "string") return DEFAULT_RULESET;
  return resolveRuleset(value);
}

export function isRulesetConfigured() {
  const get = globalThis.game?.settings?.get;
  if (typeof get !== "function") return false;
  try { return get.call(globalThis.game.settings, SYSTEM_ID, RULESET_CONFIGURED_SETTING) === true; }
  catch { return false; }
}

export function deluxeFireTableOn() {
  const get = globalThis.game?.settings?.get;
  if (typeof get !== "function") return false;
  try { return get.call(globalThis.game.settings, SYSTEM_ID, DELUXE_FIRE_TABLE_SETTING) === true; }
  catch { return false; }
}

export function activeRuleset(state) {
  const stored = state?.rules?.ruleset;
  if (stored !== undefined && stored !== null && stored !== "") return resolveRuleset(stored);
  return worldRuleset();
}

// The edition in force: the running encounter's own, and the world's between encounters.
export function currentRuleset(state) {
  return state?.active ? activeRuleset(state) : worldRuleset();
}

export function checkRulesetSettingChange(setting, changes, { encounter, creating = false } = {}) {
  const key = changes?.key ?? setting?.key;
  if (key !== RULESET_FULL_KEY) return true;
  const getter = typeof encounter === "function" ? encounter : latestEncounter;
  const state = typeof getter === "function" ? getter() : null;
  if (state?.active !== true) return true;

  const hasChangedValue = Boolean(changes && typeof changes === "object" && Object.hasOwn(changes, "value"));
  const rawNext = hasChangedValue ? changes.value : setting?.value;
  const unwrapped = unwrapSettingValue(rawNext);

  let current;
  if (hasChangedValue && setting && Object.hasOwn(setting, "value") && setting.value !== undefined) {
    try { current = resolveRuleset(unwrapSettingValue(setting.value)); }
    catch { current = safeWorldRuleset(); }
  } else {
    current = safeWorldRuleset();
  }

  let next;
  try { next = resolveRuleset(unwrapped); }
  catch {
    globalThis.ui?.notifications?.error?.(ACTIVE_ENCOUNTER_ERROR);
    return false;
  }

  if (next !== current || creating) {
    globalThis.ui?.notifications?.error?.(ACTIVE_ENCOUNTER_ERROR);
    return false;
  }
  return true;
}

export function registerRulesetSettings({ onChange, encounter } = {}) {
  const register = globalThis.game?.settings?.register;
  if (typeof encounter === "function") latestEncounter = encounter;

  if (typeof register === "function") {
    register.call(globalThis.game.settings, SYSTEM_ID, RULESET_SETTING, {
      name: "Ruleset",
      hint: "Select the rules edition used for new encounters and vehicle construction.",
      scope: "world",
      config: true,
      type: String,
      default: DEFAULT_RULESET,
      choices: { ...RULESET_LABELS },
      onChange: value => {
        const resolved = resolveRuleset(value);
        refreshDeluxeFireTableConfig(resolved);
        const isActiveGM = globalThis.game?.users?.activeGM
          ? globalThis.game.users.activeGM.id === globalThis.game.user?.id
          : globalThis.game?.user?.isGM === true;
        if (!applyingWorldRuleset && isActiveGM && !isRulesetConfigured() && typeof globalThis.game?.settings?.set === "function") {
          void Promise.resolve(globalThis.game.settings.set(SYSTEM_ID, RULESET_CONFIGURED_SETTING, true)).catch(() => {});
        }
        onChange?.(resolved);
      }
    });

    register.call(globalThis.game.settings, SYSTEM_ID, RULESET_CONFIGURED_SETTING, {
      name: "Ruleset Configured",
      scope: "world",
      config: false,
      type: Boolean,
      default: false
    });

    register.call(globalThis.game.settings, SYSTEM_ID, DELUXE_FIRE_TABLE_SETTING, {
      name: "Deluxe Cumulative Fire Table",
      hint: "Use the optional cumulative 2d6 fire table in Original (Deluxe 1985) encounters.",
      scope: "world",
      config: safeWorldRuleset() === DELUXE_RULESET,
      type: Boolean,
      default: false,
      onChange
    });
  }

  if (typeof encounter === "function" && typeof globalThis.Hooks?.on === "function" && hooksBoundTo !== globalThis.Hooks) {
    hooksBoundTo = globalThis.Hooks;
    globalThis.Hooks.on("preCreateSetting", (setting, changes) =>
      checkRulesetSettingChange(setting, changes, { encounter: latestEncounter, creating: true })
    );
    globalThis.Hooks.on("preUpdateSetting", (setting, changes) =>
      checkRulesetSettingChange(setting, changes, { encounter: latestEncounter })
    );
    globalThis.Hooks.on("preDeleteSetting", setting =>
      checkRulesetSettingChange(setting, { value: DEFAULT_RULESET }, { encounter: latestEncounter })
    );
  }
}

export async function applyWorldRuleset(ruleset, { encounter } = {}) {
  const resolved = resolveRuleset(ruleset);
  const getter = typeof encounter === "function" ? encounter : latestEncounter;
  if (typeof getter === "function" && getter()?.active === true) {
    throw new Error(ACTIVE_ENCOUNTER_ERROR);
  }
  applyingWorldRuleset = true;
  try {
    await globalThis.game.settings.set(SYSTEM_ID, RULESET_SETTING, resolved);
  } finally {
    applyingWorldRuleset = false;
  }
  await globalThis.game.settings.set(SYSTEM_ID, RULESET_CONFIGURED_SETTING, true);
  refreshDeluxeFireTableConfig(resolved);
  return resolved;
}
