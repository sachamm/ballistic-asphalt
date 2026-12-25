// SPDX-License-Identifier: GPL-3.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {prepareRecovery, createRecoveryStore, inspectRecovery, runRecovery} from "../experiments/architecture/recovery-v2.mjs";

const input = {
  scope: {world: "world", authority: "generation", encounter: "one", requester: "user", actionId: "shared"},
  intent: {revision: 7}, initial: {A: 0, B: 0, dependency: true}, random: [{name: "draw", result: 1}],
  effects: [
    {target: "A", before: 0, after: 1},
    {target: "B", before: 0, after: 1},
    {target: "A", before: 1, after: 2}
  ], result: {done: true}
};
const plan = prepareRecovery(input);
const reload = value => JSON.parse(JSON.stringify(value));
function interrupt(event, index, current = plan) {
  const store = createRecoveryStore(current);
  const outcome = runRecovery(store, current, {fault(step, i) {
    if (event === step && index === i) throw new Error("lost-reply");
  }});
  assert.equal(outcome.reason, "lost-reply");
  return reload(store);
}
function conflict(store, current = plan) {
  const before = reload(store);
  assert.equal(runRecovery(store, current, {reconcile: true}).status, "recovery-required");
  assert.deepEqual(store, before);
}

test("closed v2 plan owns its snapshots and rejects lossy data before copying", () => {
  const source = reload(input);
  const frozen = prepareRecovery(source);
  source.effects[0].after = 42;
  assert.equal(frozen.effects[0].after, 1);
  assert.throws(() => frozen.random[0].result = 2, TypeError);
  assert.throws(() => prepareRecovery({...input, version: 1}));
  assert.throws(() => prepareRecovery({...input, random: Array(1)}));
  assert.throws(() => prepareRecovery({...input, result: -0}));
  assert.throws(() => prepareRecovery({...input, effects: input.effects.slice(2)}));
  let called = false;
  assert.throws(() => prepareRecovery({...input, get intent() { called = true; }}));
  assert.equal(called, false);
});

test("A/B/A stops at every boundary and resumes exactly its verified suffix after reload", () => {
  for (const event of ["before-write", "after-write", "before-save"]) {
    for (let i = 0; i < (event === "before-save" ? 4 : 3); i++) {
      const store = interrupt(event, i);
      const count = Math.min(3, i + Number(event !== "before-write"));
      assert.equal(inspectRecovery(store, plan).acknowledged, count);
      const before = reload(store);
      assert.equal(runRecovery(store, plan).status, "recovery-required");
      assert.deepEqual(store, before);
      const writes = [];
      const result = runRecovery(store, reload(plan), {
        reconcile: true, fault(step, index) { if (step === "after-write") writes.push(index); }
      });
      assert.deepEqual(writes, [0, 1, 2].slice(count));
      assert.equal(result.status, "complete");
      assert.deepEqual([store.records.A.value, store.records.B.value], [2, 1]);
      assert.deepEqual(store.plan.random, input.random);
      const complete = reload(store);
      assert.equal(runRecovery(store, plan).status, "complete");
      assert.deepEqual(store, complete);
    }
  }
});

test("the same raw ID cannot reuse another scope or plan's evidence", () => {
  for (const field of Object.keys(input.scope)) {
    const other = prepareRecovery({...input, scope: {...input.scope, [field]: "other"}});
    const store = interrupt("after-write", 0);
    conflict(store, other);
    store.plan = reload(other);
    conflict(store, other);
  }
  const store = interrupt("after-write", 0);
  for (const patch of [{intent: {revision: 8}}, {random: []}, {result: null}]) {
    const other = prepareRecovery({...input, ...patch});
    conflict(store, other);
    conflict({...store, plan: reload(other)}, other);
  }
  const first = prepareRecovery({...input, scope: {...input.scope, world: "a:b", authority: "c"}});
  const second = prepareRecovery({...input, scope: {...input.scope, world: "a", authority: "b:c"}});
  conflict({...interrupt("after-write", 0, first), plan: reload(second)}, second);
});

test("missing, duplicate, misplaced, reordered or unverifiable evidence stops replay", () => {
  for (const mutate of [
    ({A}) => A.receipts.pop(),
    ({A}) => A.receipts.reverse(),
    ({A}) => A.receipts[1] = A.receipts[0],
    ({A, B}) => [A.receipts[0], B.receipts[0]] = [B.receipts[0], A.receipts[0]],
    ({A}) => A.receipts[0] = "unrecognized",
    ({B}) => { B.receipts = []; B.revision = 0; B.value = 0; },
    rows => delete rows.A,
    ({A}) => A.value = 1
  ]) {
    const store = interrupt("after-write", 2);
    mutate(store.records);
    conflict(store);
  }
  const noop = prepareRecovery({...input, effects: [{target: "A", before: 0, after: 0}]});
  const store = interrupt("after-write", 0, noop);
  store.records.A.receipts = [];
  conflict(store, noop);
});

test("fresh validation covers touched targets, untouched suffix and read-only dependencies", () => {
  for (const target of ["A", "B", "dependency"]) {
    const store = interrupt("after-write", 0);
    const result = runRecovery(store, plan, {reconcile: true, fault(event) {
      if (event === "before-write") store.records[target].value = "edited";
    }});
    assert.equal(result.reason, "state-mismatch");
    assert.equal(store.records.B.revision, 0);
    assert.equal(store.records.A.revision, 1);
    conflict(store);
  }
  const store = createRecoveryStore(plan);
  store.records.dependency.value = false;
  conflict(store);
});

test("repeated checkpoint loss during reconciliation cannot bypass a pending save", () => {
  for (const event of ["after-write", "before-save"]) {
    for (let i = 0; i < 3; i++) {
      const store = interrupt(event, i);
      const before = reload(store);
      const result = runRecovery(store, plan, {reconcile: true, fault(step, index) {
        if (step === "before-save" && index === i) throw null;
      }});
      assert.equal(result.reason, "unknown-fault");
      assert.deepEqual(store, before);
      assert.equal(runRecovery(store, plan, {reconcile: true}).status, "complete");
    }
  }
});

test("invalid options and inconsistent checkpoints do not advance replay", () => {
  const store = createRecoveryStore(plan);
  for (const options of [null, {fault: null}, {reconcile: "yes"}]) {
    assert.equal(runRecovery(store, plan, options).reason, "invalid-options");
    assert.equal(store.status, "prepared");
  }
  const paused = interrupt("after-write", 1);
  for (const patch of [{checkpoint: 0}, {checkpoint: 3}, {status: "prepared"}, {status: "complete"}]) {
    conflict({...paused, ...patch});
  }
  for (const value of [Number.MAX_SAFE_INTEGER + 1, "\ud800", new Date(), JSON.parse('{"__proto__":1}')]) {
    assert.throws(() => prepareRecovery({...input, result: value}));
  }
});

// The rehearsals are lab evidence (docs/recovery-v2.md): installed code must not come to depend on them.
test("runtime modules never import the recovery or reservation rehearsals", async () => {
  const {readdir, readFile} = await import("node:fs/promises");
  const root = new URL("../", import.meta.url);
  const runtime = ["ballistic-asphalt.mjs", ...(await readdir(new URL("module/", root), {recursive: true}))
    .filter(name => name.endsWith(".mjs")).map(name => "module/" + name.replaceAll("\\", "/"))];
  assert.ok(runtime.length > 50);
  for (const file of runtime) {
    assert.doesNotMatch(await readFile(new URL(file, root), "utf8"), /(?:recovery|reservations)-v2/, file);
  }
  const packaged = await readFile(new URL("scripts/package.mjs", root), "utf8");
  assert.doesNotMatch(packaged, /experiments/);
});
