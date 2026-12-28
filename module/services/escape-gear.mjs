// SPDX-License-Identifier: GPL-3.0-only
// Compendium, second edition (1990), pp. 85-86: service orchestration for
// ejection seats, parachute descent/landings, and hang glider flight.
import {
  EJECTION_FALL_DAMAGE_FORMULA,
  EJECTION_REPLACEMENT_COST,
  activeEscapeFlight,
  advanceEscapeFlight,
  applyGliderHazard,
  ejectionDue,
  ejectionReplacementCost,
  ejectionSeatItem,
  ejectionSeatMode,
  ejectionSeatTriggerPlan,
  hangGliderLaunch,
  helicopterTurbulenceHazard,
  memoryScanUnreadable,
  parachuteLandingDamage,
  personalHangGliderItem,
  planEjectionSeatAssignment,
  planHangGliderMove,
  startEscapeClimb
} from "../rules/escape-gear.mjs";
import {phaseStamp} from "../rules/hazards.mjs";
import {conscious} from "../rules/personal-effects.mjs";
import {pedestrianSize, representedOnFoot} from "../rules/pedestrians.mjs";
import {climbHeight} from "../rules/climbing.mjs";
import {fundsBalance} from "../rules/funds-ledger.mjs";
import {applyFundsTransaction} from "./funds.mjs";
import {lowestPoint} from "./climb-height.mjs";
import {savePerson, itemPatch} from "./person-update.mjs";
import {confirmedWrite} from "./evening-out.mjs";
import {injurePerson} from "./medical.mjs";
import {activeRuleset} from "./ruleset.mjs";

const replace = value => new foundry.data.operators.ForcedReplacement(value);
const clone = value => foundry.utils.deepClone(value ?? {});

export async function configureEjectionSeat(actor, payload, state) {
  if (state.active) throw new Error("Assign ejection seats between encounters.");
  const {seat, update} = planEjectionSeatAssignment(actor.items.contents, actor.system.crew, actor.system.design, payload);
  await seat.update(update);
  const personName = payload.person ? game.actors.get(payload.person)?.name ?? "assigned occupant" : "no occupant";
  return `${seat.name}: assigned to ${personName}.`;
}

// Firing an ejection seat is a firing action by its assigned occupant.
// Once declared, the 3-phase delay cannot be aborted even if the occupant is
// knocked unconscious or killed before ejection (Compendium p. 85).
export async function fireEjectionSeat(actor, payload, state, person, {turnKey, heading = 0, altitude = 0} = {}) {
  if (!state.active) throw new Error("Fire an ejection seat during an active encounter.");
  if (!person || person.type !== "driver") throw new Error("Choose an assigned occupant to fire the ejection seat.");
  if (!conscious(person.system)) throw new Error(`${person.name} is not conscious and cannot trigger the ejection seat.`);
  if (
    activeEscapeFlight(person.system, state)
    || representedOnFoot(person.system, state.participants.includes(person.uuid))
    || (person.system.seatedVehicle && person.system.seatedVehicle !== actor.uuid)
  ) {
    throw new Error(`${person.name} must be seated in ${actor.name} to fire an ejection seat.`);
  }
  const key = turnKey(state);
  if (person.system.lastFired === key) throw new Error(`${person.name} has already used this turn's firing action.`);
  const seat = payload.itemId
    ? actor.items.get(payload.itemId)
    : actor.items.contents.find(item => ejectionSeatItem(item) && item.system.assignedCrew === person.id);
  if (!seat) throw new Error(`${person.name} does not have an assigned ejection seat in ${actor.name}.`);
  const ruleset = activeRuleset(state);
  const now = phaseStamp(state);
  const nextState = ejectionSeatTriggerPlan(seat, {
    encounter: state.id,
    now,
    personId: person.id,
    heading,
    speed: actor.system.speed ?? 0,
    altitude,
    ruleset
  });
  const priorSeatState = clone(seat.system.ejectionState);
  const seatWrite = await confirmedWrite(
    () => seat.update({"system.ejectionState": replace(nextState)}),
    () => seat.system.ejectionState?.pending?.due === nextState.pending.due
  );
  if (!seatWrite.saved) throw new Error(`${seat.name}: the ejection trigger was not saved; nothing changed.`);
  try {
    await savePerson(person, {"system.lastFired": key}, () => person.system.lastFired === key, `${person.name}'s firing action`);
  } catch (error) {
    await seat.update({"system.ejectionState": replace(priorSeatState)}).catch(() => {});
    throw error;
  }
  return `${actor.name}: ${person.name} triggered ${seat.name}; unabortable ejection in ${nextState.pending.due - now} phases (phase stamp ${nextState.pending.due}).`;
}

// Processes any due ejection seats on a vehicle at phase end. Fires even if
// the occupant was knocked unconscious or killed during the 3-phase delay.
export async function finishEjectionSeats(vehicle, state, {tokenPose, scene, headingOf} = {}) {
  const reports = [];
  if (!state?.active || vehicle?.type !== "vehicle") return reports;
  const ruleset = activeRuleset(state);
  for (const seat of vehicle.items.contents.filter(ejectionSeatItem)) {
    if (!ejectionDue(seat, state, {ruleset})) continue;
    const pending = seat.system.ejectionState.pending;
    const person = game.actors.get(pending.personId);
    const mode = ejectionSeatMode(seat);
    let heading = pending.heading ?? 0;
    let baseAltitude = pending.altitude ?? 0;
    let vehicleToken = null;
    if (scene) {
      vehicleToken = vehicle.isToken
        ? (vehicle.token ?? scene.tokens?.find(t => t.actor === vehicle || (vehicle.token?.id && t.id === vehicle.token.id)) ?? null)
        : (scene.tokens?.find(t => t.actor === vehicle || (t.actorLink !== false && t.actorId === vehicle.id)) ?? null);
      if (vehicleToken) {
        const rawRot = tokenPose ? tokenPose(vehicleToken).pose.rotation : (vehicleToken.rotation ?? heading);
        heading = headingOf ? headingOf(vehicle, rawRot, vehicleToken) : (pending.heading ?? rawRot);
        baseAltitude = Math.max(0, (vehicleToken.elevation ?? 0) / 15);
      }
    }
    const alreadyLaunched = person?.type === "driver"
      && person.system.escapeFlight?.active === true
      && person.system.escapeFlight?.encounter === state.id
      && person.system.escapeFlight?.seatId === seat.id
      && person.system.escapeFlight?.vehicleUuid === vehicle.uuid;
    const stillAboard = !alreadyLaunched
      && person?.type === "driver"
      && !representedOnFoot(person.system, state.participants.includes(person.uuid))
      && (!person.system.seatedVehicle || person.system.seatedVehicle === vehicle.uuid);
    let flight = alreadyLaunched ? person.system.escapeFlight : null;
    if (stillAboard) {
      flight = startEscapeClimb({
        encounter: state.id,
        now: phaseStamp(state),
        escapeMode: mode,
        heading,
        baseAltitude,
        vehicleUuid: vehicle.uuid,
        seatId: seat.id,
        ruleset
      });
      await savePerson(
        person,
        {
          "system.onFoot": true,
          "system.seatedVehicle": "",
          "system.sunroofSeat": replace({}),
          "system.escapeFlight": replace(flight)
        },
        () => person.system.escapeFlight?.active === true && person.system.onFoot === true,
        `${person.name}'s ejection launch`
      );
    }
    const spentState = {pending: null, spent: true};
    const seatWrite = await confirmedWrite(
      () => seat.update({"system.ejectionState": replace(spentState)}),
      () => seat.system.ejectionState?.spent === true && !seat.system.ejectionState?.pending
    );
    if (!seatWrite.saved) {
      reports.push(`${vehicle.name}: ${seat.name} ejection could not be confirmed saved; check the seat record.`);
      continue;
    }
    if (stillAboard || alreadyLaunched) {
      if (!state.participants.includes(person.uuid)) state.participants.push(person.uuid);
      if (scene && vehicleToken && !person.isToken) {
        const existing = scene.tokens?.find(t => t.actorLink && (t.actorId === person.id || t.actor === person));
        const elev = Math.round((flight?.altitude ?? baseAltitude) * 15);
        if (existing) {
          await existing.update?.({x: vehicleToken.x, y: vehicleToken.y, elevation: elev}).catch(() => {});
        } else if (person.getTokenDocument && scene.createEmbeddedDocuments) {
          const size = pedestrianSize(scene.grid?.distance || 15);
          const doc = await person.getTokenDocument({...size, x: vehicleToken.x, y: vehicleToken.y, rotation: heading, elevation: elev, actorLink: true});
          await scene.createEmbeddedDocuments("Token", [doc.toObject?.() ?? doc]).catch(() => {});
        }
      }
      reports.push(`${vehicle.name}: ${seat.name} ejected ${person.name} (${mode === "none" ? "no glider or chute" : mode}); top armor lost except turret; climbing 1"/phase for 10 phases (-6 to hit).`);
    } else {
      reports.push(`${vehicle.name}: ${seat.name} fired empty (occupant already left or missing); top armor lost except turret.`);
    }
  }
  return reports;
}

// Advances every participant's active escape flight at phase end.
export async function advanceEscapeFlights(state, {roll, newTurn = false, scene = null} = {}) {
  const reports = [];
  if (!state?.active) return reports;
  const ruleset = activeRuleset(state);
  const now = phaseStamp(state);
  const visited = new Set();
  const syncElevation = async (person, altitude) => {
    if (!scene) return;
    const tok = person.isToken ? person.token : scene.tokens?.find(t => t.actorLink && (t.actorId === person.id || t.actor === person));
    if (tok?.update) await tok.update({elevation: Math.round(Math.max(0, altitude) * 15)}).catch(() => {});
  };
  for (const uuid of [...state.participants]) {
    const person = await fromUuid(uuid);
    if (!person || person.type !== "driver" || visited.has(person.uuid)) continue;
    visited.add(person.uuid);
    const flight = person.system.escapeFlight;
    if (!flight?.active || flight.encounter !== state.id) continue;
    const {flight: next, event} = advanceEscapeFlight(flight, {now, newTurn, ruleset});
    if (event === "freefallImpact") {
      const fallRoll = await roll(EJECTION_FALL_DAMAGE_FORMULA);
      const damage = Math.max(0, fallRoll.total);
      await savePerson(person, {"system.escapeFlight": replace(next)}, () => person.system.escapeFlight?.active === false, `${person.name}'s landing state`);
      await syncElevation(person, 0);
      const injuryReport = await injurePerson(person, damage, state, {physicalImpact: true, cause: "ejection seat fall without glider or parachute"});
      const cloneScanNote = memoryScanUnreadable(person.system.health.value) ? " Body exceeds 10 extra damage points and cannot be scanned for cloning." : "";
      reports.push(`${person.name}: ejection seat without glider or parachute fell (${EJECTION_FALL_DAMAGE_FORMULA} = ${damage}, impact armor only); ${injuryReport}${cloneScanNote}`);
    } else if (event === "parachuteLanding") {
      const prior = person.system.parachuteLandings ?? 0;
      const dieRoll = await roll("1d6");
      const damage = parachuteLandingDamage({die: dieRoll.total, priorLandings: prior});
      let injuryReport = "landed safely (0 damage)";
      if (damage > 0) {
        injuryReport = await injurePerson(person, damage, state, {physicalImpact: true, cause: "parachute landing"});
      }
      const survived = (person.system.health?.value ?? 0) >= 0 && !person.system.medical?.dead;
      const nextLandings = survived ? prior + 1 : prior;
      await savePerson(
        person,
        {"system.escapeFlight": replace(next), "system.parachuteLandings": nextLandings},
        () => person.system.escapeFlight?.active === false && (person.system.parachuteLandings ?? 0) === nextLandings,
        `${person.name}'s parachute landing`
      );
      await syncElevation(person, 0);
      reports.push(`${person.name}: parachute landed (1d6 ${dieRoll.total} - 4${prior ? ` - ${prior} prior` : ""} = ${damage} damage); ${injuryReport}.${survived ? ` Successful landings: ${nextLandings}.` : ""}`);
    } else {
      await savePerson(person, {"system.escapeFlight": replace(next)}, () => person.system.escapeFlight?.lastPhase === now && person.system.escapeFlight?.mode === next.mode, `${person.name}'s escape flight`);
      await syncElevation(person, next.altitude ?? 0);
      if (event === "transitionGlider") {
        reports.push(`${person.name}: ejection climb finished at ${next.altitude}"; transitioned to hang glider at ${next.speed} mph (HC ${next.handling}, heading ${next.heading}°).`);
      } else if (event === "transitionParachute") {
        reports.push(`${person.name}: ejection climb finished at ${next.altitude}"; parachute deployed, descending 1"/turn (-2 to hit).`);
      }
    }
  }
  return reports;
}

// Between encounters: $300 replaces the spent ejection seat rocket and breakaway roof panel.
export async function replaceEjectionSeat(actor, payload) {
  const seat = actor.items.get(payload.target ?? payload.itemId);
  const cost = ejectionReplacementCost(seat);
  if (fundsBalance(actor.system.service) < cost) {
    throw new Error(`Replacing the ejection seat rocket and roof panel costs $${cost} from service funds.`);
  }
  const service = clone(actor.system.service ?? {minutes: 0, log: [], salvaged: []});
  service.log = [...(service.log ?? []), {action: "replaceEjectionSeat", item: seat.name, cost}];
  await applyFundsTransaction(
    actor,
    {
      delta: -cost,
      kind: "replaceEjectionSeat",
      label: `Replace ${seat.name} rocket & roof panel`,
      insufficient: `Replacing the ejection seat rocket and roof panel costs $${cost} from service funds.`
    },
    {
      "system.service.log": service.log,
      items: [itemPatch(seat, {"system.ejectionState": replace({pending: null, spent: false})})]
    }
  );
  return `${actor.name}: replaced ${seat.name} rocket and breakaway roof panel for $${EJECTION_REPLACEMENT_COST}; top armor protection restored.`;
}

// Clears active escape flights and unfinished ejection countdowns when an
// encounter ends or a new encounter starts (keeps `spent: true` on fired seats).
export async function clearEncounterEscapeState(actors, state = null) {
  for (const actor of actors ?? []) {
    if (actor?.type === "driver" && actor.system?.escapeFlight?.active) {
      if (!state?.id || actor.system.escapeFlight.encounter === state.id || !state.active) {
        await actor.update({"system.escapeFlight": replace({...actor.system.escapeFlight, active: false, mode: "ended"})});
      }
    } else if (actor?.type === "vehicle") {
      for (const seat of actor.items.contents.filter(ejectionSeatItem)) {
        const pending = seat.system.ejectionState?.pending;
        if (pending && (!state?.id || pending.encounter === state.id || !state.active)) {
          await seat.update({"system.ejectionState": replace({pending: null, spent: seat.system.ejectionState?.spent === true})});
        }
      }
    }
  }
}

// Launch a carried hang glider from a >=50 ft cliff or building edge.
// Uses the character's token elevation; only a GM can supply a higher override.
export async function launchHangGlider(person, payload, state, user, {tokenFor} = {}) {
  if (person?.type !== "driver" || !person.testUserPermission(user, "OWNER")) {
    throw new Error("Own this character to launch a hang glider.");
  }
  if (!state.active || !state.participants.includes(person.uuid)) {
    throw new Error("This character must be in an active encounter to launch a hang glider.");
  }
  if (person.system.onFoot === false) throw new Error("Leave the vehicle before launching a carried hang glider.");
  if (!conscious(person.system)) throw new Error("This character cannot act.");
  if (activeEscapeFlight(person.system, state)) throw new Error("This character is already in escape flight.");
  const glider = person.items.contents.find(item => personalHangGliderItem(item) && !item.system.storedIn && (item.system.durability?.value ?? 0) > 0);
  if (!glider) throw new Error("Carry an intact hang glider to launch.");
  const hasOverride = payload.altitudeFeet !== undefined && payload.altitudeFeet !== "" && payload.altitudeFeet !== null && Number.isFinite(Number(payload.altitudeFeet));
  let tok = null;
  let altitudeFeet;
  if (hasOverride) {
    if (!user.isGM) {
      throw new Error("Only the GM can override launch elevation; players launch from their token's recorded altitude.");
    }
    altitudeFeet = Number(payload.altitudeFeet);
    if (tokenFor) tok = await tokenFor(person, payload.tokenUuid, user).catch(() => null);
  } else {
    if (tokenFor) tok = await tokenFor(person, payload.tokenUuid, user);
    altitudeFeet = tok ? lowestPoint(tok) : climbHeight(person.system.pedestrian, state);
  }
  const ruleset = activeRuleset(state);
  const flight = hangGliderLaunch({
    altitudeFeet,
    heading: Number(payload.heading ?? 0),
    encounter: state.id,
    now: phaseStamp(state)
  });
  const hadClimb = Boolean(person.system.pedestrian?.climb);
  const patch = {
    "system.escapeFlight": replace(flight),
    ...(hadClimb ? {"system.pedestrian.climb": null} : {})
  };
  await savePerson(
    person,
    patch,
    () => person.system.escapeFlight?.active === true && person.system.escapeFlight?.mode === "glider" && (!hadClimb || !person.system.pedestrian?.climb),
    `${person.name}'s hang glider launch`
  );
  if (tok?.update) {
    await tok.update({elevation: Math.round(flight.altitude * 15)}).catch(() => {});
  }
  return `${person.name}: launched hang glider from ${altitudeFeet} ft (${flight.altitude}") at ${flight.speed} mph (HC ${flight.handling}, heading ${flight.heading}°).`;
}

// Execute a hang glider flight maneuver (Straight, Dive, Veer, Drift; enforces stall & updraft rules)
// and moves the character's scene token horizontally along the glider's heading and vertically to the new altitude.
export async function maneuverHangGlider(person, payload, state, user, {roll, scene = null} = {}) {
  if (person?.type !== "driver" || !person.testUserPermission(user, "OWNER")) {
    throw new Error("Own this character to fly the hang glider.");
  }
  if (!state.active || !state.participants.includes(person.uuid)) {
    throw new Error("This character must be in an active encounter to maneuver.");
  }
  if (!conscious(person.system)) throw new Error("This character cannot act.");
  const requestedUpdraft = Number(payload.updraft ?? 0);
  if (requestedUpdraft > 0 && !user.isGM) {
    throw new Error("Only the GM can declare a hang glider updraft.");
  }
  const ruleset = activeRuleset(state);
  const flight = activeEscapeFlight(person.system, state);
  const plan = planHangGliderMove(flight, {
    maneuver: payload.maneuver ?? "straight",
    difficulty: Number(payload.difficulty ?? 0),
    altitudeChange: Number(payload.altitudeChange ?? 0),
    updraft: user.isGM ? requestedUpdraft : 0,
    forwardDistance: Number(payload.forwardDistance ?? 0),
    headingChange: Number(payload.headingChange ?? 0),
    dive: payload.dive === true,
    now: phaseStamp(state),
    turnKey: `${state.id}:${state.turn}`,
    phase: state.phase,
    ruleset
  });
  let controlNote = "";
  let lostControl = false;
  if (plan.control.rollRequired) {
    if (plan.control.unavoidable) {
      lostControl = true;
      controlNote = " Control lost automatically (handling table 7).";
    } else {
      const dieRoll = await roll("1d6");
      lostControl = dieRoll.total < plan.control.target;
      controlNote = ` Control roll 1d6 ${dieRoll.total} vs ${plan.control.target}: ${lostControl ? "control lost" : "held"}.`;
    }
  }
  if (lostControl && !plan.landed) plan.flight.controlLost = true;
  await savePerson(person, {"system.escapeFlight": replace(plan.flight)}, () => (person.system.escapeFlight?.altitude ?? -1) === plan.flight.altitude && Boolean(person.system.escapeFlight?.active) === Boolean(plan.flight.active), `${person.name}'s hang glider maneuver`);
  if (scene) {
    const tok = person.isToken ? person.token : scene.tokens?.find(t => t.actorLink && (t.actorId === person.id || t.actor === person));
    if (tok?.update) {
      const scale = (scene.grid?.size || 100) * 15 / (scene.grid?.distance || 15);
      const rad = (plan.flight.heading * Math.PI) / 180;
      const moveInches = plan.effectiveForward ?? 0;
      const nextX = Math.round((tok.x ?? 0) + Math.sin(rad) * moveInches * scale);
      const nextY = Math.round((tok.y ?? 0) - Math.cos(rad) * moveInches * scale);
      const nextElev = Math.round(Math.max(0, plan.flight.altitude) * 15);
      await tok.update({x: nextX, y: nextY, rotation: plan.flight.heading, elevation: nextElev}).catch(() => {});
    }
  }
  if (plan.landed) {
    let crashNote = "";
    if (plan.crashLanding || lostControl) {
      const crashRoll = await roll("1d6");
      const dmg = Math.max(1, crashRoll.total);
      crashNote = ` Crash landing (1d6 = ${dmg}, impact armor only): ${await injurePerson(person, dmg, state, {physicalImpact: true, cause: "hang glider crash landing"})}`;
    } else {
      crashNote = " Landed safely.";
    }
    return `${person.name}: hang glider ${payload.maneuver ?? "straight"} to 0".${controlNote}${crashNote}`;
  }
  return `${person.name}: hang glider ${payload.maneuver ?? "straight"}, altitude ${plan.flight.altitude}", speed ${plan.flight.speed} mph, heading ${plan.flight.heading}°, handling ${plan.flight.handling}${plan.flight.stalled ? " (STALLED: must dive next!)" : ""}.${controlNote}`;
}

// Overhead helicopter turbulence D6 hazard against a hang glider (Compendium p. 86, p. 73).
export async function gliderTurbulence(person, payload, state, user, {roll} = {}) {
  if (!user.isGM) throw new Error("Only the GM applies overhead helicopter turbulence hazards.");
  if (!state.active) throw new Error("Apply turbulence hazards during an active encounter.");
  const flight = activeEscapeFlight(person?.system, state);
  if (!flight || flight.mode !== "glider") throw new Error("Target character is not flying a hang glider.");
  const check = helicopterTurbulenceHazard({
    helicopterBody: payload.helicopterBody,
    heliPos: payload.heliPos ?? {x: 0, y: 0},
    heliAltitude: Number(payload.heliAltitude ?? 0),
    gliderPos: payload.gliderPos ?? {x: 0, y: 0},
    gliderAltitude: Number(payload.gliderAltitude ?? flight.altitude ?? 0)
  });
  if (!check.triggered) {
    return `${person.name}: helicopter (${payload.helicopterBody}) is outside rotor-wash turbulence range; no hazard.`;
  }
  const applied = applyGliderHazard(flight, {difficulty: check.difficulty});
  let controlNote = "";
  let lostControl = false;
  if (applied.control.rollRequired) {
    if (applied.control.unavoidable) {
      lostControl = true;
      controlNote = " Control lost automatically (handling table 7).";
    } else {
      const dieRoll = await roll("1d6");
      lostControl = dieRoll.total < applied.control.target;
      controlNote = ` Control roll 1d6 ${dieRoll.total} vs ${applied.control.target}: ${lostControl ? "control lost" : "held"}.`;
    }
  }
  if (lostControl) applied.flight.controlLost = true;
  await savePerson(person, {"system.escapeFlight": replace(applied.flight)}, () => person.system.escapeFlight?.handling === applied.flight.handling, `${person.name}'s turbulence hazard`);
  return `${person.name}: overhead helicopter turbulence (D${check.difficulty} hazard); handling ${applied.flight.handling}.${controlNote}`;
}
