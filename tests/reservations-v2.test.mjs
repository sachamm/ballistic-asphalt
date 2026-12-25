// SPDX-License-Identifier: GPL-3.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {openReservations} from "../experiments/architecture/reservations-v2.mjs";
import {prepareRecovery} from "../experiments/architecture/recovery-v2.mjs";

const context = {world: "world", authority: "gen1", encounter: "one"};
const obligation = {step: "step", subject: "subject", entitlement: "first"};
const intent = {selection: "one"};
const initial = {A: 0, dependency: true};
const permit = () => true;
const reload = store => openReservations(context, permit, JSON.parse(JSON.stringify(store.snapshot())));
function connect(store, requester = "user") {
  const client = store.client(requester);
  client.discover();
  return client;
}
function submitted() {
  const store = openReservations(context, permit);
  const client = connect(store);
  client.reserve("one", obligation);
  client.submit("one", intent, initial);
  return {store, client};
}

test("lost reservation reply leaves a non-executable claim visible across tabs and reload", () => {
  const store = openReservations(context, permit);
  const first = connect(store);
  const second = connect(store);
  first.reserve("one", obligation);
  assert.throws(() => second.reserve("two", obligation), /already-reserved/);
  assert.throws(() => second.submit("one", intent, initial), /discover-first/);
  const fresh = reload(store);
  const tab = fresh.client("user");
  assert.throws(() => tab.reserve("new", obligation), /discover-first/);
  assert.deepEqual(tab.discover().map(row => row.status), ["reserved"]);
  assert.equal(tab.reserve("one", obligation).status, "reserved");
  const other = connect(fresh, "other");
  assert.deepEqual(other.discover(), []);
  assert.throws(() => other.reserve("one", obligation), /already-reserved/);
  assert.equal(fresh.snapshot().log.length, 1);
});

test("duplicates cannot change intent, reuse a retired ID or submit late", () => {
  const {store, client} = submitted();
  const tab = connect(store);
  assert.equal(tab.submit("one", intent, initial).status, "submitted");
  assert.equal(store.snapshot().log.length, 2);
  assert.throws(() => tab.submit("one", {}, initial), /conflicting/);
  client.retire("one", "rejected before draw");
  client.reserve("new", obligation);
  tab.discover();
  assert.throws(() => tab.submit("one", intent, initial), /conflicting/);
  assert.throws(() => connect(reload(store)).reserve("one", obligation), /conflicting/);
});

test("lost or invalid observation never authorizes another draw or equivalent request", () => {
  for (const result of [undefined, 3]) {
    const {store, client} = submitted();
    let calls = 0;
    function observation() {
      calls++;
      assert.equal(reload(store).client("user").discover()[0].status, "draw-unknown");
      if (result === undefined) throw new Error("lost");
      return result;
    }
    assert.throws(() => client.observe("one", "choice", [1, 2], initial, observation), /lost|invalid-result/);
    const fresh = reload(store);
    const later = connect(fresh);
    later.reserve("new", {...obligation, entitlement: "later"});
    later.submit("new", intent, initial);
    later.observe("new", "choice", [1], initial, () => 1);
    assert.deepEqual(later.discover().map(row => row.status), ["draw-unknown", "draw-known"]);
    assert.throws(() => later.observe("one", "choice", [1, 2], initial, observation), /cannot-draw/);
    assert.equal(calls, 1);
    assert.throws(() => connect(fresh).retire("one", "release"), /cannot-retire/);
    assert.throws(() => connect(fresh).reserve("another", obligation), /already-reserved/);
    assert.throws(() => connect(fresh).inputs("one", initial), /recovery-required/);
  }
});

test("known draw survives changed dependencies and composes with the frozen replay plan", () => {
  const {store, client} = submitted();
  const changed = {...initial, dependency: false};
  assert.throws(() => client.observe("one", "choice", [1], changed, () => 1), /cannot-draw/);
  client.discover();
  client.observe("one", "choice", [1], initial, () => 1);
  const tab = connect(reload(store));
  assert.throws(() => tab.inputs("one", changed), /recovery-required/);
  assert.equal(tab.discover()[0].result, 1);
  assert.equal(tab.submit("one", intent, initial).status, "draw-known");
  const plan = prepareRecovery({...tab.inputs("one", initial),
    effects: [{target: "A", before: 0, after: 1}], result: true});
  assert.deepEqual(plan.random, [{name: "choice", domain: [1], result: 1}]);
  assert.throws(() => tab.retire("one", "release"), /cannot-retire/);
});

test("revocation closes access and malformed history or stale authority rejects on restart", () => {
  const {store} = submitted();
  let allowed = true;
  const fresh = openReservations(context, () => allowed, store.snapshot());
  const client = connect(fresh);
  allowed = false;
  assert.throws(() => client.discover(), /unauthorized/);
  allowed = true;
  assert.throws(() => client.retire("one", "release"), /discover-first/);
  assert.throws(() => openReservations({...context, authority: "gen2"}, permit, fresh.snapshot()), /stale/);
  const snapshot = fresh.snapshot();
  snapshot.log.reverse();
  assert.throws(() => openReservations(context, permit, snapshot), /not-reserved/);
});
