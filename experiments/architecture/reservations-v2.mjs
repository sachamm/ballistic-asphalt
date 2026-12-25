// SPDX-License-Identifier: GPL-3.0-only
// Public, serialized reservation rehearsal. Each reload replaces all old clients.
import {canonical} from "./effect-replay.mjs";
import {validateData} from "./recovery-v2.mjs";

function check(ok, reason) {
  if (!ok) throw new Error(reason);
}
function copy(value) {
  validateData(value);
  return JSON.parse(canonical(value));
}
function fields(object, names) {
  check(object && typeof object === "object" && !Array.isArray(object) &&
    Object.keys(object).length === names.length &&
    names.every(name => Object.hasOwn(object, name)), "invalid-fields");
}
const id = value => typeof value === "string" && value.trim() !== "" && value.length <= 256;
const same = (left, right) => canonical(left) === canonical(right);

// Replay the public event log on reload. A reserved draw without a matching
// result has no repeatable transition, even for the original requester.
function reduce(log) {
  const attempts = [];
  for (const event of log) {
    const {type, requester, actionId} = event;
    const base = ["type", "requester", "actionId"];
    check(id(requester) && id(actionId), "invalid-identity");
    const row = attempts.find(entry => entry.requester === requester && entry.actionId === actionId);
    if (type === "reserve") {
      fields(event, [...base, "obligation"]);
      fields(event.obligation, ["step", "subject", "entitlement"]);
      check(Object.values(event.obligation).every(id), "invalid-obligation");
      check(!row, "duplicate-id");
      check(!attempts.some(item => item.status !== "retired" &&
        same(item.obligation, event.obligation)), "already-reserved");
      attempts.push({requester, actionId, obligation: event.obligation, status: "reserved"});
    } else if (type === "submit") {
      fields(event, [...base, "intent", "initial"]);
      check(row?.status === "reserved", "not-reserved");
      for (const data of [event.intent, event.initial]) {
        check(data && typeof data === "object" && !Array.isArray(data), "invalid-snapshot");
      }
      Object.assign(row, {intent: event.intent, initial: event.initial, status: "submitted"});
    } else if (type === "retire") {
      fields(event, [...base, "reason"]);
      check(id(event.reason) && ["submitted", "reserved"].includes(row?.status), "cannot-retire");
      Object.assign(row, {status: "retired", reason: event.reason});
    } else if (type === "draw") {
      fields(event, [...base, "name", "domain"]);
      check(row?.status === "submitted" && id(event.name) && Array.isArray(event.domain) &&
        event.domain.length && event.domain.every(Number.isSafeInteger) &&
        new Set(event.domain).size === event.domain.length, "cannot-draw");
      Object.assign(row, {status: "draw-unknown", name: event.name, domain: event.domain});
    } else {
      fields(event, [...base, "result"]);
      check(type === "record" && row?.status === "draw-unknown" &&
        row.domain.includes(event.result), "invalid-result");
      Object.assign(row, {status: "draw-known", result: event.result});
    }
  }
  return attempts;
}

export function openReservations(context, authorize, snapshot = {version: 2, context, log: []}) {
  const root = copy(context);
  fields(root, ["world", "authority", "encounter"]);
  check(Object.values(root).every(id) && typeof authorize === "function", "invalid-root");
  const state = copy(snapshot);
  fields(state, ["version", "context", "log"]);
  check(state.version === 2 && same(root, state.context) && Array.isArray(state.log), "stale-ledger");
  let attempts = reduce(state.log);
  let busy = false;

  function append(event) {
    const log = [...state.log, event];
    validateData({...state, log});
    const next = reduce(log);
    state.log = log;
    attempts = next;
  }
  function client(requester) {
    check(id(requester), "invalid-requester");
    let discovered = false;
    function access(callback, discovering = false) {
      check(!busy, "busy");
      busy = true;
      try {
        check(discovering || discovered, "discover-first");
        check(authorize(requester) === true, "unauthorized");
        return callback();
      } catch (error) {
        discovered = false;
        throw error;
      } finally {
        busy = false;
      }
    }
    const own = () => attempts.filter(row => row.requester === requester);
    const find = actionId => own().find(row => row.actionId === actionId);
    return {
      discover: () => access(() => {
        discovered = true;
        return structuredClone(own());
      }, true),
      reserve: (actionId, obligation) => access(() => {
        const event = copy({type: "reserve", requester, actionId, obligation});
        const prior = find(actionId);
        if (!prior) append(event);
        else check(prior.status !== "retired" && same(prior.obligation, event.obligation), "conflicting-id");
        return structuredClone(find(actionId));
      }),
      submit: (actionId, intent, initial) => access(() => {
        const event = copy({type: "submit", requester, actionId, intent, initial});
        const prior = find(actionId);
        if (prior?.status === "reserved") append(event);
        else check(prior?.intent && prior.status !== "retired" && same(prior.intent, event.intent) &&
          same(prior.initial, event.initial), "conflicting-submission");
        return structuredClone(find(actionId));
      }),
      retire: (actionId, reason) => access(() => append(copy({type: "retire", requester, actionId, reason}))),
      // The callback supplies a synthetic observation. Never call it again after
      // the durable draw reservation, including on callback or result-save loss.
      observe: (actionId, name, domain, current, observation) => access(() => {
        const row = find(actionId);
        check(row?.status === "submitted" && same(row.initial, copy(current)), "cannot-draw");
        check(typeof observation === "function", "invalid-observer");
        const draw = copy({type: "draw", requester, actionId, name, domain});
        // Budget both events before allowing a possible draw.
        const sample = {type: "record", requester, actionId, result: 0};
        validateData({...state, log: [...state.log, draw, sample]});
        append(draw);
        const result = observation();
        append(copy({type: "record", requester, actionId, result}));
        check(authorize(requester) === true, "unauthorized");
        return structuredClone(find(actionId));
      }),
      // Feed a known transcript to prepareRecovery only after fresh validation.
      inputs: (actionId, current) => access(() => {
        const row = find(actionId);
        check(row?.status === "draw-known" && same(row.initial, copy(current)), "recovery-required");
        const {intent, initial, name, domain, result} = row;
        return structuredClone({scope: {...root, requester, actionId}, intent, initial,
          random: [{name, domain, result}]});
      })
    };
  }
  return {client, snapshot: () => structuredClone(state)};
}
