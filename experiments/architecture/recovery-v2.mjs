// SPDX-License-Identifier: GPL-3.0-only
// Node-only, public, single-plan rehearsal. No Foundry registration or adapter.
import {createHash} from "node:crypto";
import {canonical} from "./effect-replay.mjs";

const scopeFields = ["world", "authority", "encounter", "requester", "actionId"];
const inputFields = ["scope", "intent", "initial", "effects", "random", "result"];
const record = value => value !== null && typeof value === "object" && !Array.isArray(value);
const identifier = value => typeof value === "string" && value.trim().length > 0 && value.length <= 256;
function requireState(ok, reason) {
  if (!ok) throw new TypeError(reason);
}
function exact(value, names) {
  requireState(record(value) && Object.keys(value).length === names.length &&
    names.every(name => Object.hasOwn(value, name)), "unexpected-fields");
}

// Validate inert fixture data before canonicalization or cloning. Keep the
// larger store budget separate so an admitted plan always fits with receipts.
export function validateData(root, limit = 20000, maxDepth = 36) {
  function visit(value, depth) {
    requireState(--limit >= 0 && depth <= maxDepth, "fixture-limit");
    if (typeof value === "number") {
      requireState(Number.isFinite(value) && !Object.is(value, -0) &&
        (!Number.isInteger(value) || Number.isSafeInteger(value)), "invalid-number");
    } else if (typeof value === "string") {
      requireState(value.length <= 8192 && value.isWellFormed(), "invalid-string");
    } else if (value !== null && typeof value !== "boolean") {
      requireState(typeof value === "object", "invalid-data");
      const array = Array.isArray(value);
      requireState(Object.getPrototypeOf(value) === (array ? Array.prototype : Object.prototype), "invalid-prototype");
      const keys = Reflect.ownKeys(value);
      requireState(keys.length <= 1024 && (!array || keys.length === value.length + 1), "invalid-size");
      for (const key of keys) {
        if (array && key === "length") continue;
        requireState(identifier(key) && key.isWellFormed() && key !== "__proto__" &&
          (!array || (String(Number(key)) === key && Number.isInteger(Number(key)) &&
            Number(key) >= 0 && Number(key) < value.length)), "invalid-key");
        const descriptor = Object.getOwnPropertyDescriptor(value, key);
        requireState(descriptor.enumerable && Object.hasOwn(descriptor, "value"), "invalid-property");
        visit(descriptor.value, depth + 1);
      }
    }
  }
  visit(root, 0);
}
function freeze(value) {
  if (value !== null && typeof value === "object") {
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
}
function validateInput(input) {
  exact(input, inputFields);
  exact(input.scope, scopeFields);
  requireState(Object.values(input.scope).every(identifier) && record(input.intent) &&
    record(input.initial) && Array.isArray(input.random) && Array.isArray(input.effects) &&
    input.effects.length > 0 && input.effects.length <= 128, "invalid-plan");
  const prior = new Map(Object.entries(input.initial));
  for (const effect of input.effects) {
    exact(effect, ["target", "before", "after"]);
    requireState(prior.has(effect.target) && canonical(prior.get(effect.target)) === canonical(effect.before),
      "broken-continuity");
    prior.set(effect.target, effect.after);
  }
}

export function prepareRecovery(input) {
  validateData(input);
  validateInput(input);
  return freeze({version: 2, ...JSON.parse(canonical(input))});
}

function identify(plan) {
  validateData(plan, 20001);
  exact(plan, ["version", ...inputFields]);
  const {version, ...input} = plan;
  requireState(version === 2, "unsupported-version");
  validateInput(input);
  const bytes = canonical(plan);
  const digest = createHash("sha256").update(bytes).digest("hex");
  function frame(value) {
    return Buffer.byteLength(value) + ":" + value;
  }
  const key = "v2:" + scopeFields.map(field => frame(plan.scope[field])).join("");
  const markers = plan.effects.map(({target}, index) => key + frame(digest) + frame(String(index)) + frame(target));
  return {bytes, markers};
}

export function createRecoveryStore(plan) {
  identify(plan);
  const records = Object.fromEntries(Object.entries(plan.initial).map(([target, value]) =>
    [target, {value: structuredClone(value), receipts: [], revision: 0}]));
  return {plan: structuredClone(plan), records, checkpoint: 0, status: "prepared"};
}

// A checkpoint may lag a single paired write by one. A revision advanced
// without its receipt is ambiguous even when the value is unchanged.
function prefix(store, plan, identity) {
  validateData(store, 60000, 40);
  exact(store, ["plan", "records", "checkpoint", "status"]);
  requireState(canonical(store.plan) === identity.bytes, "plan-mismatch");
  exact(store.records, Object.keys(plan.initial));
  const counts = new Map();
  let acknowledged = 0;
  for (const [target, row] of Object.entries(store.records)) {
    exact(row, ["value", "receipts", "revision"]);
    requireState(Array.isArray(row.receipts) && row.revision === row.receipts.length, "missing-receipt");
    counts.set(target, 0);
    acknowledged += row.revision;
  }
  requireState(acknowledged <= plan.effects.length, "excess-receipts");
  const expected = new Map(Object.entries(plan.initial));
  for (let i = 0; i < acknowledged; i++) {
    const {target, after} = plan.effects[i];
    const offset = counts.get(target);
    requireState(store.records[target].receipts[offset] === identity.markers[i], "invalid-prefix");
    counts.set(target, offset + 1);
    expected.set(target, after);
  }
  for (const [target, value] of expected) {
    requireState(canonical(store.records[target].value) === canonical(value), "state-mismatch");
  }
  const {status, checkpoint} = store;
  requireState(Number.isSafeInteger(checkpoint) && checkpoint >= 0 &&
    (checkpoint === acknowledged || checkpoint + 1 === acknowledged) &&
    (status === "applying" || status === "prepared" && acknowledged === 0 ||
      status === "complete" && checkpoint === plan.effects.length), "invalid-checkpoint");
  return acknowledged;
}

export function inspectRecovery(store, plan) {
  try {
    const acknowledged = prefix(store, plan, identify(plan));
    return {status: store.status, acknowledged, reason: null};
  } catch (error) {
    return {status: "recovery-required", acknowledged: null, reason: error instanceof Error ? error.message : "unknown-fault"};
  }
}

export function runRecovery(store, plan, options = {}) {
  try {
    requireState(record(options), "invalid-options");
    const {reconcile = false, fault = () => {}, persist = () => {}} = options;
    requireState(typeof persist === "function" && typeof fault === "function" && typeof reconcile === "boolean", "invalid-options");
    const identity = identify(plan);
    const saved = JSON.parse(identity.bytes);
    const start = prefix(store, saved, identity);
    if (store.status === "complete") return inspectRecovery(store, saved);
    if (store.status === "applying" && reconcile !== true) {
      return {status: "recovery-required", acknowledged: start, reason: "explicit-reconciliation"};
    }
    // Leave this barrier in place even if saving a subsequent status fails.
    if (store.status === "prepared") {
      store.status = "applying";
      persist(store);
    }

    function boundary(event, index, expected) {
      fault(event, index, store);
      requireState(prefix(store, saved, identity) === expected && store.status === "applying" &&
        store.checkpoint === index, "changed-history");
    }
    if (store.checkpoint < start) {
      boundary("before-save", start - 1, start);
      store.checkpoint = start;
      persist(store);
    }
    for (let i = start; i < saved.effects.length; i++) {
      boundary("before-write", i, i);
      const {target, after} = saved.effects[i];
      const row = store.records[target];
      store.records[target] = {
        value: structuredClone(after), receipts: [...row.receipts, identity.markers[i]], revision: row.revision + 1
      };
      persist(store);
      boundary("after-write", i, i + 1);
      boundary("before-save", i, i + 1);
      store.checkpoint = i + 1;
      persist(store);
    }
    boundary("before-save", saved.effects.length, saved.effects.length);
    store.status = "complete";
    persist(store);
    return inspectRecovery(store, saved);
  } catch (error) {
    return {status: "recovery-required", acknowledged: null, reason: error instanceof Error ? error.message : "unknown-fault"};
  }
}
