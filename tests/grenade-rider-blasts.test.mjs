// SPDX-License-Identifier: GPL-3.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {CYCLE_RIDER_BLAST_PAYLOADS, cycleRiderBlastPlan} from "../module/rules/grenade-interactions.mjs";
import {resolveGrenades} from "../module/services/grenades.mjs";

const RIDERS = ["Actor.a", "Actor.b"];

test("flechette blasts plan full personal damage for every exposed cycle rider within two inches", () => {
  assert.deepEqual(CYCLE_RIDER_BLAST_PAYLOADS, ["needles"]);
  assert.deepEqual(cycleRiderBlastPlan({payload: "needles", family: "cycle", distance: 2, riders: RIDERS, roll: 5}), {
    status: "resolved",
    payload: "needles",
    damage: 5,
    hits: [{rider: "Actor.a", damage: 5}, {rider: "Actor.b", damage: 5}],
    roll: 5
  });
  assert.equal(cycleRiderBlastPlan({payload: "needles", family: "cycle", distance: 2 + 4e-16, riders: RIDERS, roll: 5}).hits.length, 2);
  assert.deepEqual(cycleRiderBlastPlan({payload: "needles", family: "cycle", distance: 2 + 1e-6, riders: RIDERS, roll: 5}).hits, []);
  const beyond = cycleRiderBlastPlan({payload: "needles", family: "cycle", distance: 2.01, riders: RIDERS, roll: 5});
  assert.deepEqual(beyond.hits, []);
  const covered = cycleRiderBlastPlan({payload: "needles", family: "cycle", distance: 0.5, covered: true, riders: RIDERS, roll: 6});
  assert.deepEqual(covered.hits, []);
  assert.deepEqual(cycleRiderBlastPlan({payload: "needles", family: "cycle", distance: 1, riders: RIDERS}), {
    status: "needs-roll",
    payload: "needles",
    formula: "1d6"
  });
});

test("payloads whose text names only pedestrians, gated status payloads and non-cycles queue no rider hits", () => {
  for (const payload of ["fragmentation", "thermal", "smokeFire", "concussion", "flash", "irritant", "foam", "smoke", "paint", "inert"]) {
    const plan = cycleRiderBlastPlan({payload, family: "cycle", distance: 0, riders: RIDERS, roll: 6});
    assert.equal(plan.status, "resolved", payload);
    assert.deepEqual(plan.hits, [], payload);
  }
  for (const family of ["car", "trike"]) {
    assert.deepEqual(cycleRiderBlastPlan({payload: "needles", family, distance: 0, riders: RIDERS, roll: 6}).hits, []);
  }
  assert.deepEqual(cycleRiderBlastPlan({payload: "needles", family: "cycle", distance: 0, riders: [], roll: 6}).hits, []);
});

test("rider blast plans validate every input before returning", () => {
  const base = {payload: "needles", family: "cycle", distance: 1, riders: RIDERS, roll: 3};
  assert.throws(() => cycleRiderBlastPlan({...base, payload: "nuke"}), /grenade payload/);
  assert.throws(() => cycleRiderBlastPlan({...base, family: "boat"}), /vehicle family/);
  assert.throws(() => cycleRiderBlastPlan({...base, distance: -1}), /Cycle distance/);
  assert.throws(() => cycleRiderBlastPlan({...base, covered: "yes"}), /cover flag/);
  assert.throws(() => cycleRiderBlastPlan({...base, riders: "Actor.a"}), /array/);
  assert.throws(() => cycleRiderBlastPlan({...base, riders: ["Actor.a", "Actor.a"]}), /more than once/);
  assert.throws(() => cycleRiderBlastPlan({...base, riders: [""]}), /non-empty/);
  assert.throws(() => cycleRiderBlastPlan({...base, roll: 7}), RangeError);
  // Validation does not depend on whether the payload could reach riders.
  assert.throws(() => cycleRiderBlastPlan({...base, payload: "fragmentation", roll: 0}), RangeError);
});

// ---- Service fixtures -------------------------------------------------------

const SCALE = 300; // grid size 100 px per 5 ft => 300 px per inch

function person(id, system) {
  return {id, uuid: `Actor.${id}`, name: id, type: "driver", system: {onFoot: false, seatedVehicle: "", ...system}};
}

function cycleActor(uuid, extra = {}) {
  return {
    uuid,
    name: "Cycle",
    type: "vehicle",
    system: {
      design: {body: "cycleMedium", sidecar: "light"},
      crew: [
        {actorId: "seated", role: "driver"},
        {actorId: "unseated", role: "gunner"},
        {actorId: "walker", role: "gunner"},
        {actorId: "elsewhere", role: "gunner"},
        {actorId: "sidecar", role: "passenger"}
      ],
      sidecar: {attached: true, passengerId: "sidecar"},
      tires: [],
      ...extra
    }
  };
}

function token(uuid, actor, {x, y, length = 0.5, width = 0.25, actorLink = true}) {
  return {uuid, actor, actorLink, rotation: 0, shape: {pose: {x, y, rotation: 0}, length, width, scale: SCALE}};
}

// Foundry resolves with the created documents, or with none when a hook vetoes.
const createdDocuments = async (type, data) => data.map((entry, index) => ({id: `drawing${index}`, documentName: type, ...entry}));

function setup({payload = "needles", tokens, walls = [], createDrawing = createdDocuments, roll = 4}) {
  const people = [
    person("seated", {seatedVehicle: "Actor.cycle"}),
    person("unseated"),
    person("walker", {onFoot: true, pedestrian: {encounter: "e1"}}),
    person("elsewhere", {seatedVehicle: "Actor.otherCar"}),
    person("sidecar", {seatedVehicle: "Actor.cycle"})
  ];
  const scene = {
    id: "s1",
    grid: {size: 100, distance: 5},
    width: 0,
    height: 0,
    walls: {contents: walls},
    tokens: {contents: tokens},
    drawings: [],
    async createEmbeddedDocuments(type, data) {
      const created = await createDrawing(type, data);
      if (Array.isArray(created)) scene.drawings.push(...created);
      return created;
    }
  };
  globalThis.game = {
    scenes: {get: id => (id === scene.id ? scene : undefined)},
    actors: {get: id => people.find(entry => entry.id === id)}
  };
  const grenade = {
    id: "g1",
    actor: "Actor.thrower",
    scene: "s1",
    type: payload,
    fuse: "impact",
    status: "landed",
    landsAt: 0,
    detonatesAt: 0,
    origin: {x: 0, y: 5},
    position: {x: 5, y: 5}
  };
  const state = {id: "e1", active: true, turn: 2, phase: 1, participants: [], pending: [], grenades: [grenade]};
  const deps = {tokenPose: entry => entry.shape, roll: async () => ({total: roll, dice: [roll]})};
  return {scene, state, deps, grenade};
}

test("a flechette blast queues personal damage for seated and linked-unseated cycle riders only", async () => {
  const cycle = cycleActor("Actor.cycle");
  const {state, deps} = setup({tokens: [token("Scene.s1.Token.c", cycle, {x: 6, y: 5})]});
  const reports = await resolveGrenades(state, deps);
  assert.deepEqual(state.pending.map(hit => [hit.actorUuid, hit.amount, hit.personalBurst, hit.rider]), [
    ["Actor.seated", 4, true, "Actor.cycle"],
    ["Actor.unseated", 4, true, "Actor.cycle"]
  ]);
  assert.equal(state.grenades.length, 0);
  assert.equal(state.grenadeHistory.length, 1);
  assert.match(reports[0], /seated \(exposed rider, Cycle\): 4 personal damage queued/);
});

test("an unlinked copy of the cycle token never re-exposes the linked crew", async () => {
  const linked = cycleActor("Actor.cycle");
  const synthetic = cycleActor("Scene.s1.Token.u.Actor.cycle");
  const {state, deps} = setup({tokens: [
    token("Scene.s1.Token.u", synthetic, {x: 5, y: 6, actorLink: false}),
    token("Scene.s1.Token.c", linked, {x: 6, y: 5})
  ]});
  await resolveGrenades(state, deps);
  assert.deepEqual(state.pending.map(hit => hit.actorUuid), ["Actor.seated", "Actor.unseated"]);
  assert.ok(state.pending.every(hit => hit.rider === "Actor.cycle"));

  // People seated in exactly the synthetic vehicle are its riders.
  const own = setup({tokens: [token("Scene.s1.Token.u", synthetic, {x: 5, y: 6, actorLink: false})]});
  game.actors.get("unseated").system.seatedVehicle = synthetic.uuid;
  await resolveGrenades(own.state, own.deps);
  assert.deepEqual(own.state.pending.map(hit => [hit.actorUuid, hit.rider]), [["Actor.unseated", synthetic.uuid]]);

  const alone = setup({tokens: [token("Scene.s1.Token.u", synthetic, {x: 5, y: 6, actorLink: false})]});
  await resolveGrenades(alone.state, alone.deps);
  assert.deepEqual(alone.state.pending, []);
});

test("intact walls shield riders and the two-inch reach is measured to the cycle counter", async () => {
  const wall = {id: "w1", move: 20, c: [5.5 * SCALE, 0, 5.5 * SCALE, 10 * SCALE]};
  const shielded = setup({tokens: [token("Scene.s1.Token.c", cycleActor("Actor.cycle"), {x: 6, y: 5})], walls: [wall]});
  const reports = await resolveGrenades(shielded.state, shielded.deps);
  assert.deepEqual(shielded.state.pending, []);
  assert.match(reports[0], /no exposed targets/);

  // Counter edge exactly 2 inches away (centre 2.125 inches, quarter-inch wide).
  const edge = setup({tokens: [token("Scene.s1.Token.c", cycleActor("Actor.cycle"), {x: 7.125, y: 5})]});
  await resolveGrenades(edge.state, edge.deps);
  assert.equal(edge.state.pending.length, 2);
  const outside = setup({tokens: [token("Scene.s1.Token.c", cycleActor("Actor.cycle"), {x: 7.2, y: 5})]});
  await resolveGrenades(outside.state, outside.deps);
  assert.deepEqual(outside.state.pending, []);
});

test("explosive grenades still damage the cycle itself but are not extended to its riders", async () => {
  const {state, deps} = setup({payload: "fragmentation", tokens: [token("Scene.s1.Token.c", cycleActor("Actor.cycle"), {x: 5.3, y: 5})]});
  await resolveGrenades(state, deps);
  assert.equal(state.pending.length, 1);
  assert.equal(state.pending[0].actorUuid, "Actor.cycle");
  assert.equal(state.pending[0].burst, true);
  assert.equal(state.pending[0].personalBurst, undefined);
});

test("a failure while planning one blast queues nothing and keeps the grenade for retry", async () => {
  // Obstacle collection reads only vehicle poses, so the failing pedestrian is
  // reached after the first pedestrian's hit has already been planned.
  const first = {...person("ped", {onFoot: true}), uuid: "Actor.ped"};
  const second = {...person("ped2", {onFoot: true}), uuid: "Actor.ped2"};
  const broken = token("Scene.s1.Token.x", second, {x: 5.75, y: 5});
  const {state, deps} = setup({tokens: [token("Scene.s1.Token.p", first, {x: 5.5, y: 5}), broken]});
  const tokenPose = deps.tokenPose;
  const planned = [];
  deps.tokenPose = entry => {
    if (entry === broken) throw new Error("pose unavailable");
    planned.push(entry.uuid);
    return tokenPose(entry);
  };
  await assert.rejects(resolveGrenades(state, deps), /pose unavailable/);
  assert.deepEqual(planned, ["Scene.s1.Token.p"]);
  assert.deepEqual(state.pending, []);
  assert.equal(state.grenades.length, 1);
  assert.equal(state.grenadeHistory, undefined);
});

test("a failed cloud write queues no blast hits, and the retry queues each hit exactly once", async () => {
  const pedestrian = {...person("ped", {onFoot: true}), uuid: "Actor.ped"};
  let fail = true;
  const {state, deps, scene, grenade} = setup({
    payload: "smokeFire",
    tokens: [token("Scene.s1.Token.p", pedestrian, {x: 5.25, y: 5})],
    createDrawing: async (type, data) => {
      if (fail) throw new Error("drawing rejected");
      return createdDocuments(type, data);
    }
  });
  await assert.rejects(resolveGrenades(state, deps), /drawing rejected/);
  assert.deepEqual(state.pending, []);
  assert.equal(grenade.blastRoll, undefined);
  assert.equal(state.grenades.length, 1);
  assert.equal(scene.drawings.length, 0);

  fail = false;
  await resolveGrenades(state, deps);
  assert.deepEqual(state.pending.map(hit => [hit.actorUuid, hit.amount]), [["Actor.ped", 4]]);
  assert.equal(grenade.blastRoll, 4);
  assert.equal(scene.drawings.length, 1);
  assert.equal(state.grenades.length, 0);
});

test("a stale sidecar passenger reference on a cycle without an attached sidecar does not shield that rider", async () => {
  const detached = cycleActor("Actor.cycle", {sidecar: {attached: false, passengerId: "sidecar"}});
  const {state, deps} = setup({tokens: [token("Scene.s1.Token.c", detached, {x: 6, y: 5})]});
  await resolveGrenades(state, deps);
  assert.deepEqual(state.pending.map(hit => hit.actorUuid), ["Actor.seated", "Actor.unseated", "Actor.sidecar"]);

  const noSidecarDesign = cycleActor("Actor.cycle");
  noSidecarDesign.system.design = {body: "cycleMedium"};
  const plain = setup({tokens: [token("Scene.s1.Token.c", noSidecarDesign, {x: 6, y: 5})]});
  await resolveGrenades(plain.state, plain.deps);
  assert.deepEqual(plain.state.pending.map(hit => hit.actorUuid), ["Actor.seated", "Actor.unseated", "Actor.sidecar"]);
});

test("a rotated cycle at the two-inch edge is still within reach", async () => {
  // Rotated 90 degrees: the half-inch length now lies along x, so the edge is 0.25 from the centre.
  const rotated = token("Scene.s1.Token.c", cycleActor("Actor.cycle"), {x: 5.3 + 2.25, y: 5});
  rotated.shape.pose.rotation = 90;
  const {state, deps, grenade} = setup({tokens: [rotated]});
  grenade.position = {x: 5.3, y: 5};
  await resolveGrenades(state, deps);
  assert.equal(state.pending.length, 2);
});

test("a non-dyadic two-inch edge measured through the service still reaches the riders", async () => {
  // Raw subtraction gives 2.0000000000000004; the rule also tolerates 1e-8 past the reach.
  const {state, deps, grenade} = setup({tokens: [token("Scene.s1.Token.c", cycleActor("Actor.cycle"), {x: 7.425, y: 5})]});
  grenade.position = {x: 5.3, y: 5};
  await resolveGrenades(state, deps);
  assert.equal(state.pending.length, 2);
});

test("a hook-vetoed cloud creation is a failed write: nothing is queued and the grenade stays pending", async () => {
  for (const vetoed of [[], undefined, [{id: "a"}, {id: "b"}]]) {
    const pedestrian = {...person("ped", {onFoot: true}), uuid: "Actor.ped"};
    let veto = true;
    const {state, deps, scene, grenade} = setup({
      payload: "smokeFire",
      tokens: [token("Scene.s1.Token.p", pedestrian, {x: 5.25, y: 5})],
      createDrawing: async (type, data) => (veto ? vetoed : createdDocuments(type, data))
    });
    await assert.rejects(resolveGrenades(state, deps), /cloud was not created/);
    assert.deepEqual(state.pending, []);
    assert.equal(grenade.blastRoll, undefined);
    assert.equal(state.grenades.length, 1);
    assert.equal(state.grenadeHistory, undefined);

    veto = false;
    scene.drawings.length = 0;
    await resolveGrenades(state, deps);
    assert.deepEqual(state.pending.map(hit => hit.actorUuid), ["Actor.ped"]);
    assert.equal(scene.drawings.length, 1);
    assert.equal(state.grenades.length, 0);
  }
});

test("exposure is evaluated per token: an unexposed token of the same actor never suppresses an exposed one", async () => {
  // Two linked tokens of one cycle: the first is out of reach, the second in reach.
  const cycle = cycleActor("Actor.cycle");
  const far = setup({tokens: [
    token("Scene.s1.Token.far", cycle, {x: 9, y: 5}),
    token("Scene.s1.Token.near", cycle, {x: 6, y: 5})
  ]});
  await resolveGrenades(far.state, far.deps);
  assert.deepEqual(far.state.pending.map(hit => hit.actorUuid), ["Actor.seated", "Actor.unseated"]);

  // Both in reach: each rider is still hit exactly once.
  const both = setup({tokens: [
    token("Scene.s1.Token.a", cycle, {x: 6, y: 5}),
    token("Scene.s1.Token.b", cycle, {x: 5, y: 6})
  ]});
  await resolveGrenades(both.state, both.deps);
  assert.deepEqual(both.state.pending.map(hit => hit.actorUuid), ["Actor.seated", "Actor.unseated"]);

  // The same holds for a linked pedestrian with a covered token met first.
  const walker = {...person("ped", {onFoot: true}), uuid: "Actor.ped"};
  const wall = {id: "w1", move: 20, c: [4.5 * SCALE, 0, 4.5 * SCALE, 10 * SCALE]};
  const covered = setup({walls: [wall], tokens: [
    token("Scene.s1.Token.behind", walker, {x: 4, y: 5}),
    token("Scene.s1.Token.open", walker, {x: 5.5, y: 5}),
    token("Scene.s1.Token.again", walker, {x: 5.6, y: 5})
  ]});
  await resolveGrenades(covered.state, covered.deps);
  assert.deepEqual(covered.state.pending.map(hit => hit.actorUuid), ["Actor.ped"]);

  // And for vehicle damage from an explosive blast.
  const frag = setup({payload: "fragmentation", tokens: [
    token("Scene.s1.Token.far", cycle, {x: 9, y: 5}),
    token("Scene.s1.Token.near", cycle, {x: 5.3, y: 5}),
    token("Scene.s1.Token.dup", cycle, {x: 5, y: 5.3})
  ]});
  await resolveGrenades(frag.state, frag.deps);
  assert.deepEqual(frag.state.pending.map(hit => hit.actorUuid), ["Actor.cycle"]);
});

test("a crew member's own scene token never changes rider damage, whichever token is visited first", async () => {
  // Default onFoot, no pedestrian encounter and not an individual participant:
  // representedOnFoot() is false, so this person rides the linked cycle.
  const run = async (payload, order, strayAt) => {
    const cycle = cycleActor("Actor.cycle");
    cycle.system.crew = [{actorId: "rider", role: "driver"}];
    const cycleToken = token("Scene.s1.Token.c", cycle, {x: 6, y: 5});
    const {state, deps} = setup({payload, tokens: []});
    const rider = {id: "rider", uuid: "Actor.rider", name: "rider", type: "driver", system: {onFoot: true, seatedVehicle: "", pedestrian: {}}};
    const actors = game.actors;
    game.actors = {get: id => (id === "rider" ? rider : actors.get(id))};
    const stray = {...token("Scene.s1.Token.r", rider, strayAt), actorId: "rider"};
    game.scenes.get("s1").tokens.contents = order === "stray-first" ? [stray, cycleToken] : [cycleToken, stray];
    await resolveGrenades(state, deps);
    return state.pending.map(hit => [hit.actorUuid, hit.amount, hit.rider ?? null]);
  };
  for (const strayAt of [{x: 9, y: 9}, {x: 5.25, y: 5}]) {
    const first = await run("needles", "stray-first", strayAt);
    const last = await run("needles", "cycle-first", strayAt);
    assert.deepEqual(first, [["Actor.rider", 4, "Actor.cycle"]]);
    assert.deepEqual(last, first);
    // Explosive blasts name pedestrians only; the seated rider's stray token is not a pedestrian.
    const fragFirst = await run("fragmentation", "stray-first", strayAt);
    const fragLast = await run("fragmentation", "cycle-first", strayAt);
    assert.deepEqual(fragLast, fragFirst);
    assert.ok(fragFirst.every(([uuid]) => uuid !== "Actor.rider"));
  }
});

test("an unlinked on-foot copy of a crew actor is an independent pedestrian while the linked crew token stays excluded", async () => {
  const run = async order => {
    const cycle = cycleActor("Actor.cycle");
    cycle.system.crew = [{actorId: "rider", role: "driver"}];
    const {state, deps} = setup({tokens: []});
    // World crew actor: default onFoot, no encounter, not participating => aboard the cycle.
    const rider = {id: "rider", uuid: "Actor.rider", name: "rider", type: "driver", system: {onFoot: true, seatedVehicle: "", pedestrian: {}}};
    // Unlinked synthetic copy that has its own pedestrian encounter and participates individually.
    const copy = {id: "rider", uuid: "Scene.s1.Token.copy.Actor.rider", name: "rider copy", type: "driver", system: {onFoot: true, seatedVehicle: "", pedestrian: {encounter: "e1"}}};
    state.participants = [copy.uuid];
    const actors = game.actors;
    game.actors = {get: id => (id === "rider" ? rider : actors.get(id))};
    const tokens = {
      cycle: token("Scene.s1.Token.c", cycle, {x: 6, y: 5}),
      linked: {...token("Scene.s1.Token.r", rider, {x: 5.25, y: 5}), actorId: "rider"},
      copy: {...token("Scene.s1.Token.copy", copy, {x: 5, y: 5.25, actorLink: false}), actorId: "rider"}
    };
    game.scenes.get("s1").tokens.contents = order.map(key => tokens[key]);
    await resolveGrenades(state, deps);
    return state.pending.map(hit => [hit.actorUuid, hit.amount, hit.rider ?? null]).sort((a, b) => a[0].localeCompare(b[0]));
  };
  const expected = [
    ["Actor.rider", 4, "Actor.cycle"],
    ["Scene.s1.Token.copy.Actor.rider", 4, null]
  ];
  for (const order of [["copy", "linked", "cycle"], ["cycle", "linked", "copy"], ["linked", "copy", "cycle"]]) {
    assert.deepEqual(await run(order), expected, order.join(","));
  }
});

test("an unlinked vehicle token's inherited crew, or a crew entry seated elsewhere, never shields that actor's linked on-foot token", async () => {
  const run = (vehicleToken, seatedVehicle) => {
    const car = {uuid: vehicleToken.actorLink ? "Actor.car" : "Scene.s1.Token.v.Actor.car", name: "Car", type: "vehicle", system: {design: {body: "midsize"}, crew: [{actorId: "crewman", role: "driver"}], tires: []}};
    const {state, deps} = setup({tokens: []});
    // Not participating on foot, so only a vehicle it is actually aboard may treat it as aboard.
    const crewman = {id: "crewman", uuid: "Actor.crewman", name: "crewman", type: "driver", system: {onFoot: true, seatedVehicle, pedestrian: {}}};
    const actors = game.actors;
    game.actors = {get: id => (id === "crewman" ? crewman : actors.get(id))};
    game.scenes.get("s1").tokens.contents = [
      token("Scene.s1.Token.v", car, {x: 40, y: 40, actorLink: vehicleToken.actorLink}),
      token("Scene.s1.Token.p", crewman, {x: 5.25, y: 5})
    ];
    return resolveGrenades(state, deps).then(() => state.pending.map(hit => [hit.actorUuid, hit.amount]));
  };
  // The unlinked copy's crew is inherited from the world vehicle; the person is unseated.
  assert.deepEqual(await run({actorLink: false}, ""), [["Actor.crewman", 4]]);
  // A stale crew entry on the linked vehicle names a person seated in another vehicle.
  assert.deepEqual(await run({actorLink: true}, "Actor.otherCar"), [["Actor.crewman", 4]]);
  // Unseated crew of the linked vehicle is still aboard it.
  assert.deepEqual(await run({actorLink: true}, ""), []);
});

test("a vetoed cloud from a pure cloud payload does not claim blast hits were withheld", async () => {
  const {state, deps} = setup({payload: "smoke", tokens: [], createDrawing: async () => []});
  await assert.rejects(resolveGrenades(state, deps), error => /smoke grenade cloud was not created; the grenade remains pending/.test(error.message) && !/blast hits/.test(error.message));
  await assert.rejects(resolveGrenades(setup({payload: "smokeFire", tokens: [], createDrawing: async () => []}).state, deps), /no blast hits were queued and the grenade remains pending/);
});

test("a flechette blast on one level reaches no exposed riders of a cycle on another (#206)", async () => {
  const cycle = cycleActor("Actor.cycle");
  const upper = Object.assign(token("Scene.s1.Token.c", cycle, {x: 6, y: 5}), {level: "upperLevel000000"});
  const {state, deps, grenade} = setup({tokens: [upper]});
  grenade.level = "defaultLevel0000";
  await resolveGrenades(state, deps);
  assert.deepEqual(state.pending, []);
  // On the blast's level, the same riders are hit.
  const same = setup({tokens: [Object.assign(token("Scene.s1.Token.c", cycleActor("Actor.cycle"), {x: 6, y: 5}), {level: "defaultLevel0000"})]});
  same.grenade.level = "defaultLevel0000";
  await resolveGrenades(same.state, same.deps);
  assert.equal(same.state.pending.length, 2);
});
