// SPDX-License-Identifier: GPL-3.0-only
// Deterministic special-action readiness gates for Classic equipment presets.
import {INSTALLABLE_PRESETS, searchEquipment} from "../data/equipment.mjs";
import {PERSONAL_PRESETS} from "../data/personal-equipment.mjs";
import {SUPPORTED_LAUNCHER_GRENADES} from "./grenade-launcher.mjs";
import {choice} from "./validation.mjs";
import {sourceOf,validSource} from "./publications.mjs";

// Grenade payloads with no automatic effect yet, refused everywhere.
// Empty since #19 slice 4: concussion, flash, tear gas and foam are all
// applied automatically. A payload added here is refused everywhere.
export const BLOCKED_STATUS_GRENADES = Object.freeze([]);

export const IMPLEMENTED_SPECIAL_ACTIONS = Object.freeze({
  changeHull: "Extend or retract an amphibious hull",
  torpedoLaunch: "Launch and track a naval round",
  torpedoDecoy: "Place a floating decoy",
  boatBilgePump: "Operate a bilge pump",
  boatSeaAnchor: "Deploy a sea anchor",
  heliSystemToggle: "Open or close a bomb bay",
  bombDrop: "Release an aerial bomb",
  waterGear: "Set the diver sled position and throttle",
  crewAir: "Check environmental shielding and record reserve air use",
  standardFire: "Direct-fire weapon attack resolution",
  dropHazard: "Dropped road-hazard or cloud deployment",
  detonateMines: "Remote detonation of the vehicle's own remote or dual mine field",
  projectSpikes: "Aimed ground or pedestrian projected-spike attack",
  loadGrenadeLauncher: "Exact FIFO mixed grenade loading for supported payloads",
  fireGrenadeLauncher: "Vehicle grenade launcher firing for supported payloads",
  toggleConcealedTurret: "Timed concealed rotating-mount raise/lower action",
  configureWheelguard: "Wheel guard corner and armor configuration",
  toggleWheelguardPair: "Timed retractable wheel guard pair raise/lower action",
  assignAiming: "Aiming hardware crew and weapon assignment",
  connectRadar: "Wire an automatic response to a radar lock",
  scanRadar: "Check range and bearing of radar blips",
  connectGunnerResponse: "Connect a computer gunner to the autopilot for immediate return fire",
  autopilot: "Program the route and speeds for computer driving",
  remoteIgnition: "Pair a transmitter and send remote ignition commands",
  guidance: "Pair a remote driving console and receiver between encounters",
  rammingBomb: "Detonate selected units together or connect them to a bumper trigger",
  rocketBooster: "Set the fixed burn and fire rocket boosters or jump jets",
  operateChute: "Deploy or cut loose a drag chute",
  lossTrigger: "Wire a weapon to component damage or crew loss",
  bumperTrigger: "Wire a bumper trigger and switch it with a firing action",
  antiTheft: "Connect and arm anti-theft dischargers",
  configureLaserWeb: "Set a laser sensor location, weapons and mechanism positions",
  configureLink: "Explicit ordinary or smart weapon link configuration",
  configureSeat: "Safety seat occupant and harness configuration",
  switchPlant: "Changing over to the other power plant, a firing action during an encounter",
  feedElectronics: "Idle power plant set to feed lasers and other electronics",
  freezeBody: "Body put in a body-freezing unit",
  thawBody: "Body taken out of a body-freezing unit",
  configureEjectionSeat: "Ejection seat occupant assignment",
  fireEjectionSeat: "Trigger ejection seat (unabortable 3-phase delay)",
  assignTurretGunner: "Gunner's turret occupant assignment",
  assignSecondDriver: "Second driver position given to a gunner",
  switchDriver: "Controls passed between the driver's seat and a second driver position, as a firing action",
  automaticTargeting: "Weapons connected to automatic targeting fire on what comes inside their critical range",
  setIffCode: "Friend-or-foe identifier password",
  switchJammer: "Radar jammer or radio blocker switched on or off as a firing action",
  computerGunner: "Computer gunner joined to a weapon, given a target by word of mouth, and fired as a gunner of skill 0",
  jettisonSidecar: "Cycle sidecar jettison release",
  operateSearchlight: "Night searchlight tracking or blinding roll by a crew member",
  automatic: "Program a timed firing switch",
  switchStealth: "Switch vehicle stealth on or off",
  switchOverdrive: "Overdrive engaged or disengaged by a crew member as a firing action",
  rechargeReserve: "Recharge a separate electric vehicle laser battery",
  triggerCapacitors: "Acceleration capacitors triggered by a crew member as a firing action",
  deployStation: "Earth station set up in two turns, or stowed, by a crew member",
  moveConvertible: "Raise or lower the convertible top",
  sunroof: "Operate the sunroof or change stance",
  moveCargoDoor: "Open or close a side cargo door",
  deployPanels: "Solar panels put out or taken in, in one turn, by a crew member",
  solarCharge: "Hours of daylight between encounters turned into power units",
  rotateRingMount: "Swing an installed ring mount up to 90 degrees per turn",
  passive: "Passive construction, handling, protection, or turn-end component effect",
  carried: "Bought, carried and damaged like any part; the book gives it no game effect, so its use is the referee's to judge"
});

// Actions that are not offered. A blocker names the issue that would build one;
// null means Classic has no rule for it, so nothing is waiting to be built.
export const GATED_SPECIAL_ACTIONS = Object.freeze({
  utilityComputerAutopilot: Object.freeze({
    blocker: null,
    reason: "Classic (p. 58) leaves a vehicle computer's other programs to the referee, so only its targeting bonus is automated."
  }),
  communications: Object.freeze({
    blocker: null,
    reason: "Classic lists no vehicle radio to buy and no rule for using one, so none is offered."
  }),
  ejectionSeat: Object.freeze({
    blocker: null,
    reason: "Classic has no ejection seat, so none is offered."
  }),
  sensorScan: Object.freeze({
    blocker: null,
    reason: "Classic has no radar or sensor equipment, so none is offered."
  })
});

const DROPPED_WEAPON_KINDS = new Set(["mine", "improvedMine", "heavyMine", "spikes", "oil", "burningOil", "smoke", "paint", "ice", "flameCloud", "chaff", "sand", "foam", "fakeDischarger"]);
const DIRECT_WEAPON_KINDS = new Set(["projectile", "laser", "flame"]);
const PASSIVE_COMPONENT_KINDS = new Set([
  "rollCage",
  "brakeControl",
  "heavyBrakes",
  "heavyShocks",
  "tireChains",
  "lightTireChains",
  "cargoRack",
  "heavyTransmission",
  "irSight",
  "radarDetector",
  "paintWindshield",
  "tintedWindows",
  "gunnerSoftware",
  "navigationUnit", "mapCard", "autopilotSoftware",
  "surgeProtector",
  "activeSuspension",
  "spoiler",
  "airdam",
  "extinguisher",
  "ramplate",
  "decoyRamplate",
  "bumperSpikes",
  "radarCoat",
  "laserCodec","laserReceiver","hazardDetector",
  "sponson",
  "brushcutter",
  "portableShopCase",
  "cycleBlades",
  "bodyBlades",
  "airBottle",
  "fakeTurret",
  "fakeWeapon",
  "fakeBlades",
  "articulatedMount",
  "communicationsCenter"
]);

function classifyPreset(presetId, preset) {
  const kind = preset?.system?.kind;
  const page = preset?.flags?.["ballistic-asphalt"]?.source?.page ?? null;
  let readyActions = null;
  let gatedActions = [];
  let supportedPayloads = null;

  const craft={torpedo:"torpedoLaunch",torpedoDecoy:"torpedoDecoy",bilgePump:"boatBilgePump",
    depthFinder:"passive",lifeRaft:"carried",oars:"passive",seaAnchor:"boatSeaAnchor",sonar:"passive",
    amphibiousMod:"changeHull",bomb:"bombDrop",clusterBomb:"bombDrop",sam:"standardFire",bombBay:"heliSystemToggle",
    bombRack:"passive",skidStretcher:"passive",winch:"passive",vehicularParachute:"carried",diverSled:"waterGear"};
  if(Object.hasOwn(craft,kind))readyActions=[craft[kind]];
  else if (preset?.type === "weapon") {
    if (DIRECT_WEAPON_KINDS.has(kind)) {
      readyActions = ["standardFire"];
    } else if (DROPPED_WEAPON_KINDS.has(kind)) {
      readyActions = ["remote", "dual"].includes(preset.system.mineTrigger) ? ["dropHazard", "detonateMines"] : ["dropHazard"];
    } else if (kind === "projectedSpikes") {
      readyActions = ["projectSpikes"];
    } else if (kind === "grenadeLauncher") {
      readyActions = ["loadGrenadeLauncher", "fireGrenadeLauncher"];
      supportedPayloads = Object.freeze(Object.keys(SUPPORTED_LAUNCHER_GRENADES));
    }
  } else if (preset?.type === "component") {
    if(kind==="brushcutter"&&preset.system.retractableBlade) {
      readyActions=["toggleConcealedTurret","passive"];
    } else if (PASSIVE_COMPONENT_KINDS.has(kind)) {
      readyActions = ["passive"];
    } else if (kind === "carriedGear" || kind === "bunk" || kind === "hangGlider") {
      readyActions = ["carried"];
    } else if (kind === "safetySeat") {
      readyActions = ["configureSeat", "passive"];
    } else if (kind === "ejectionSeat") {
      readyActions = ["configureEjectionSeat", "fireEjectionSeat"];
    } else if (kind === "wheelguard") {
      readyActions = ["configureWheelguard", "passive"];
    } else if (kind === "earthStation") {
      readyActions = ["deployStation", "passive"];
    } else if (kind === "convertibleTop") {
      readyActions = ["moveConvertible", "passive"];
    } else if (kind === "sunroof") {
      readyActions = ["sunroof", "passive"];
    } else if (kind === "cargoDoor") {
      readyActions = ["moveCargoDoor"];
    } else if (kind === "crewSeal") {
      readyActions = ["crewAir", "passive"];
    } else if (kind === "solarPanel") {
      readyActions = ["deployPanels", "solarCharge", "passive"];
    } else if (kind === "guardActuator") {
      readyActions = ["toggleWheelguardPair"];
    } else if (kind === "turret") {
      readyActions = [...(preset.system.manned ? ["assignTurretGunner"] : []), ...(preset.system.popUp ? ["toggleConcealedTurret"] : []), "passive"];
    } else if (["aimingComputer", "singleComputer", "neuralAim"].includes(kind)) {
      readyActions = ["assignAiming"];
    } else if (kind === "vehicleComputer") {
      readyActions = ["assignAiming"];
      gatedActions = ["utilityComputerAutopilot", "communications"];
    } else if (["weaponLink", "smartLink"].includes(kind)) {
      readyActions = ["configureLink"];
    } else if (kind === "jettisonJoining") {
      readyActions = ["jettisonSidecar"];
    } else if (kind === "searchlight") {
      readyActions = ["operateSearchlight"];
    } else if (kind === "ignitionReceiver") {
      readyActions = ["remoteIgnition"];
    } else if (kind === "guidanceSender" || kind === "guidanceReceiver") {
      readyActions = ["guidance"];
    } else if (kind === "rammingBomb" || kind === "radioBomb") {
      readyActions = ["rammingBomb"];
    } else if (kind === "rocketBooster") {
      readyActions = ["rocketBooster"];
    } else if (kind === "dragChute" || kind === "fireproofChute") {
      readyActions = ["operateChute"];
    } else if (kind === "damageSensor" || kind === "deadmanSwitch") {
      readyActions = ["lossTrigger"];
    } else if (kind === "bumperTrigger") {
      readyActions = ["bumperTrigger"];
    } else if (kind === "radarLink") {
      readyActions = ["connectRadar"];
    } else if (kind === "radar" || kind === "longRadar") {
      readyActions = ["passive","scanRadar"];
    } else if (kind === "gunnerResponse") {
      readyActions = ["connectGunnerResponse"];
    } else if (kind === "autopilot") {
      readyActions = ["autopilot"];
    } else if (kind === "computerGunner") {
      readyActions = ["computerGunner"];
    } else if (kind === "atad") {
      readyActions = ["automaticTargeting"];
    } else if (kind === "reservePlant") {
      readyActions = ["switchPlant", "feedElectronics"];
    } else if (kind === "bodyFreezer") {
      readyActions = ["freezeBody", "thawBody"];
    } else if (kind === "secondDriver") {
      readyActions = ["assignSecondDriver", "switchDriver"];
    } else if (kind === "iff") {
      readyActions = ["setIffCode"];
    } else if (kind === "antiTheft") {
      readyActions = ["antiTheft"];
    } else if (kind === "laserWeb") {
      readyActions = ["configureLaserWeb"];
    } else if (kind === "radarJammer" || kind === "radioBlocker") {
      readyActions = ["switchJammer"];
    } else if (kind === "weaponTimer") {
      readyActions = ["automatic"];
    } else if (kind === "stealthCar" || kind === "stealthCycle") {
      readyActions = ["switchStealth"];
    } else if (kind === "overdrive") {
      readyActions = ["switchOverdrive"];
    } else if (kind === "electricLaserBattery") {
      readyActions = ["passive","rechargeReserve"];
    } else if (kind === "capacitor") {
      readyActions = ["triggerCapacitors"];
    } else if (kind === "ringMount") {
      readyActions = ["rotateRingMount"];
    }
  }

  if (!readyActions) return null;
  return Object.freeze({
    presetId,
    type: preset.type,
    kind,
    sourcePage: page,
    readyActions: Object.freeze(readyActions),
    gatedActions: Object.freeze(gatedActions),
    supportedPayloads
  });
}

const gateEntries = {};
for (const [presetId, preset] of Object.entries(INSTALLABLE_PRESETS)) {
  const classified = classifyPreset(presetId, preset);
  if (classified) gateEntries[presetId] = classified;
}

export const CLASSIC_EQUIPMENT_GATES = Object.freeze(gateEntries);

export function equipmentGateFor(presetId) {
  if (typeof presetId !== "string" || !Object.hasOwn(CLASSIC_EQUIPMENT_GATES, presetId)) return null;
  return CLASSIC_EQUIPMENT_GATES[presetId];
}

export function isSpecialActionAllowed(presetId, actionId) {
  if (typeof actionId !== "string" || !actionId.trim()) {
    return {allowed: false, reason: "Specify a special action identifier.", blocker: "#9"};
  }
  const gate = equipmentGateFor(presetId);
  if (!gate) {
    return {allowed: false, reason: `Equipment preset "${String(presetId)}" has no approved special-action gate.`, blocker: "#9"};
  }
  if (gate.gatedActions.includes(actionId)) {
    const gated = GATED_SPECIAL_ACTIONS[actionId];
    return {allowed: false, reason: gated?.reason ?? `Special action "${actionId}" is gated.`, blocker: gated ? gated.blocker : "#9"};
  }
  if (gate.readyActions.includes(actionId)) {
    return {allowed: true, reason: "", blocker: null};
  }
  if (Object.hasOwn(GATED_SPECIAL_ACTIONS, actionId)) {
    const gated = GATED_SPECIAL_ACTIONS[actionId];
    return {allowed: false, reason: gated.reason, blocker: gated.blocker};
  }
  return {
    allowed: false,
    reason: `Special action "${actionId}" is not enabled for equipment preset "${presetId}".`,
    blocker: "#9"
  };
}

export function assertSpecialActionAllowed(presetId, actionId) {
  const verdict = isSpecialActionAllowed(presetId, actionId);
  if (!verdict.allowed) throw new Error(verdict.reason);
  return verdict;
}

export function isGrenadePayloadExposed(payload, {context = "launcher"} = {}) {
  choice(context, ["launcher", "personal"], "grenade payload context");
  if (typeof payload !== "string" || !payload.trim()) {
    return {exposed: false, reason: "Specify a grenade payload identifier.", blocker: "#9"};
  }
  if (BLOCKED_STATUS_GRENADES.includes(payload)) {
    return {
      exposed: false,
      reason: "This grenade payload is not applied automatically yet.",
      blocker: "#19"
    };
  }
  if (context === "launcher") {
    return Object.hasOwn(SUPPORTED_LAUNCHER_GRENADES, payload)
      ? {exposed: true, reason: "", blocker: null}
      : {exposed: false, reason: `Grenade payload "${payload}" is not supported for the vehicle grenade launcher.`, blocker: "#9"};
  }
  const personalPayloads = new Set(
    Object.values(PERSONAL_PRESETS)
      .filter(preset => preset.system?.kind === "personalGrenade")
      .map(preset => preset.system.grenadeType)
  );
  return personalPayloads.has(payload)
    ? {exposed: true, reason: "", blocker: null}
    : {exposed: false, reason: `Grenade payload "${payload}" is not exposed in personal grenade inventory.`, blocker: "#9"};
}

export function auditEquipmentPresets(presets = INSTALLABLE_PRESETS, personalPresets = PERSONAL_PRESETS) {
  const unclassifiedPresets = [];
  const partiallyGatedPresets = [];
  const invalidGateEntries = [];
  const exposedBlockedGrenades = [];
  const errors = [];

  for (const [presetId, preset] of Object.entries(presets)) {
    const primarySource = sourceOf(preset);
    if (!validSource(primarySource)) {
      invalidGateEntries.push(presetId);
      errors.push(`Preset "${presetId}" is missing a registered publication and page reference.`);
    }
    const rawAlsoIn = preset?.flags?.["ballistic-asphalt"]?.alsoIn;
    if (rawAlsoIn !== undefined) {
      if (!Array.isArray(rawAlsoIn) || rawAlsoIn.some(entry => !validSource(entry))) {
        invalidGateEntries.push(presetId);
        errors.push(`Preset "${presetId}" has an invalid alsoIn publication reference.`);
      } else if (primarySource?.publication !== "classic-2014" && rawAlsoIn.some(entry => entry.publication === "classic-2014")) {
        invalidGateEntries.push(presetId);
        errors.push(`Preset "${presetId}" must not add classic-2014 to a non-Classic preset.`);
      }
    }
    const gate = classifyPreset(presetId, preset);
    if (!gate) {
      unclassifiedPresets.push(presetId);
      errors.push(`Preset "${presetId}" has no explicit special-action readiness classification.`);
      continue;
    }
    for (const actionId of gate.readyActions) {
      if (!Object.hasOwn(IMPLEMENTED_SPECIAL_ACTIONS, actionId)) {
        invalidGateEntries.push(presetId);
        errors.push(`Preset "${presetId}" declares unknown ready action "${actionId}".`);
      }
    }
    for (const actionId of gate.gatedActions) {
      if (!Object.hasOwn(GATED_SPECIAL_ACTIONS, actionId)) {
        invalidGateEntries.push(presetId);
        errors.push(`Preset "${presetId}" declares unknown gated action "${actionId}".`);
      }
      if (gate.readyActions.includes(actionId)) {
        invalidGateEntries.push(presetId);
        errors.push(`Preset "${presetId}" cannot mark "${actionId}" as both ready and gated.`);
      }
    }
    if (gate.gatedActions.length > 0) partiallyGatedPresets.push(presetId);
  }

  for (const blocked of BLOCKED_STATUS_GRENADES) {
    if (Object.hasOwn(SUPPORTED_LAUNCHER_GRENADES, blocked)) {
      exposedBlockedGrenades.push(`launcher:${blocked}`);
      errors.push(`Blocked status grenade "${blocked}" must not be exposed in SUPPORTED_LAUNCHER_GRENADES.`);
    }
  }
  for (const [key, preset] of Object.entries(personalPresets)) {
    const primarySource = sourceOf(preset);
    const rawAlsoIn = preset?.flags?.["ballistic-asphalt"]?.alsoIn;
    if (rawAlsoIn !== undefined) {
      if (!Array.isArray(rawAlsoIn) || rawAlsoIn.some(entry => !validSource(entry))) {
        invalidGateEntries.push(`personal:${key}`);
        errors.push(`Personal preset "${key}" has an invalid alsoIn publication reference.`);
      } else if (primarySource?.publication !== "classic-2014" && rawAlsoIn.some(entry => entry.publication === "classic-2014")) {
        invalidGateEntries.push(`personal:${key}`);
        errors.push(`Personal preset "${key}" must not add classic-2014 to a non-Classic preset.`);
      }
    }
    // A payload with no automatic effect counts as blocked, listed or not.
    // Fire bombs (Dueltrack p. 16) are hand-thrown personal weapons with full automatic effect, not vehicle launcher shells.
    const type = preset?.system?.grenadeType;
    if (preset?.system?.kind === "personalGrenade" && (BLOCKED_STATUS_GRENADES.includes(type) || (!Object.hasOwn(SUPPORTED_LAUNCHER_GRENADES, type) && type !== "fireBomb"))) {
      exposedBlockedGrenades.push(`personal:${key}`);
      errors.push(`Grenade payload "${type}" has no automatic effect and must not be exposed in PERSONAL_PRESETS (${key}).`);
    }
  }

  const totalPresets = Object.keys(presets).length;
  return {
    ok: errors.length === 0,
    totalPresets,
    readyOnlyCount: totalPresets - unclassifiedPresets.length - partiallyGatedPresets.length,
    partiallyGatedPresets: partiallyGatedPresets.sort(),
    unclassifiedPresets: unclassifiedPresets.sort(),
    exposedBlockedGrenades: exposedBlockedGrenades.sort(),
    invalidGateEntries: [...new Set(invalidGateEntries)].sort(),
    errors
  };
}

export function searchReadyEquipment(query = "", type = "", {action = ""} = {}) {
  return searchEquipment(query, type).filter(entry => {
    const gate = equipmentGateFor(entry.value);
    if (!gate) return false;
    return action ? isSpecialActionAllowed(entry.value, action).allowed : true;
  });
}
