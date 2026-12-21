// SPDX-License-Identifier: GPL-3.0-only
// Classic p. 32 remote-controlled mines, through the real commands.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {PRESETS} from "../module/data/equipment.mjs";
import {isSpecialActionAllowed} from "../module/rules/equipment-gating.mjs";
import {mineFieldKey} from "../module/rules/hazards.mjs";
import {travelHeadingOf} from "../module/rules/collision-geometry.mjs";
import {resetGameplay,driver,vehicle,token,command,saved,scene,roadDrawing} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);

test("remote-only mines cost the same; mines that also go off when run over cost double",()=>{
  for(const [key,base] of [["Mine","mine"],["ImprovedMine","improvedMine"]]) {
    const remote=PRESETS[`remote${key}`],dual=PRESETS[`dual${key}`],plain=PRESETS[base];
    assert.equal(plain.system.mineTrigger,undefined);
    assert.equal(remote.system.mineTrigger,"remote");assert.equal(dual.system.mineTrigger,"dual");
    assert.equal(remote.system.ammoCost,plain.system.ammoCost);assert.equal(dual.system.ammoCost,plain.system.ammoCost*2);
    for(const variant of [remote,dual]) {
      assert.equal(variant.system.cost,plain.system.cost);assert.equal(variant.system.weight,plain.system.weight);
      assert.equal(variant.flags["ballistic-asphalt"].source.page,32);
    }
  }
  assert.equal(isSpecialActionAllowed("remoteMine","detonateMines").allowed,true);
  assert.equal(isSpecialActionAllowed("mine","detonateMines").allowed,false);
});

// A layer car whose rear drop puts a half-inch mine counter at x 0-50, y 500-550 px.
async function laid(preset="remoteMine") {
  const p=driver("Layer driver"),a=vehicle("Layer",p);game.actors.push(p,a);const t=token(a,0,400,0);canvas.scene=scene;
  await command("build",a);await command("preset",a,{preset});const layer=a.items.find(item=>item.system.mineTrigger==="remote"||item.system.mineTrigger==="dual"||item.system.kind.endsWith("ine"));
  await command("start");
  await command("attack",a,{tokenUuid:t.uuid,itemId:layer.id,person:p.id});
  const drawing=scene.drawings[0];
  return {p,a,t,layer,drawing};
}
const nextTurn=()=>{saved.turn+=1;saved.phase=1;};
const forceTrigger=()=>{const BaseRoll=Roll;globalThis.Roll=class extends BaseRoll{async evaluate(){await super.evaluate();if(this.formula==="1d6"&&this.forceOne!==false){this.total=1;this.dice[0].results[0].result=1;}return this;}};};

test("a remote field records its trigger and layer, and crossing it sets nothing off",async()=>{
  const {a,t,drawing}=await laid();
  t.y=0;
  assert.deepEqual({kind:drawing.getFlag("ballistic-asphalt","hazard").kind,trigger:drawing.getFlag("ballistic-asphalt","hazard").trigger,layer:drawing.getFlag("ballistic-asphalt","hazard").layer},{kind:"mine",trigger:"remote",layer:a.uuid});
  const q=driver("Crosser"),b=vehicle("Crosser car",q);game.actors.push(q,b);const u=token(b,0,600,0);
  saved.participants.push(b.uuid);nextTurn();
  forceTrigger();b.system.speed=10;
  const report=await command("move",b,{tokenUuid:u.uuid,kind:"straight",distance:1});
  assert.doesNotMatch(report,/mines/);
  assert.equal(scene.drawings.length,1);assert.equal(b.system.armor.underbody.value,20);
});

test("the layer's crew sets the field off as a firing action; its damage resolves at phase end",async()=>{
  const {p,a,drawing}=await laid();
  // A second car stands over the mine counter.
  const q=driver("Victim"),b=vehicle("Victim car",q);game.actors.push(q,b);token(b,0,450,0);saved.participants.push(b.uuid);
  nextTurn();
  const underbody=b.system.armor.underbody.value,layerUnderbody=a.system.armor.underbody.value,tire=b.system.tires[0].value;
  const report=await command("detonateMines",a,{fieldId:drawing.id,person:p.id});
  assert.match(report,/Layer driver set off the mines field by remote control/);
  assert.match(report,/Victim car: underbody 2d6 \[3, 3\] = 6/);
  assert.match(report,/Victim car, tire 1: 1d6 \[3\] = 3/);
  // The layer's own counter is not over the mines: only its tires within 1" are hit.
  assert.match(report,/Layer, tire 3: 1d6 \[3\] = 3/);assert.doesNotMatch(report,/Layer: underbody/);
  assert.match(report,/damage resolves at phase end; mine field removed/);
  assert.equal(scene.drawings.length,0);assert.deepEqual(saved.detonatedMines,[mineFieldKey(scene,drawing)]);
  assert.equal(p.system.lastFired,`${saved.id}:${saved.turn}`);
  // Nothing is applied until the phase ends.
  assert.equal(b.system.armor.underbody.value,underbody);
  assert.ok(saved.pending.some(hit=>hit.actorUuid===b.uuid&&hit.side==="underbody"&&hit.amount===6));
  await command("next");
  assert.ok(b.system.armor.underbody.value<underbody);assert.equal(b.system.tires[0].value,tire-3);
  assert.equal(a.system.armor.underbody.value,layerUnderbody);
  assert.equal(saved.pending.length,0);
});

test("only the laying vehicle, with a firing action left, can set off its remote or dual mines",async()=>{
  const {p,a,drawing}=await laid();
  // The drop itself used this turn's firing action.
  await assert.rejects(command("detonateMines",a,{fieldId:drawing.id,person:p.id}),/already used this turn's firing action/);
  nextTurn();
  const q=driver("Other"),b=vehicle("Other car",q);game.actors.push(q,b);token(b,300,0,0);saved.participants.push(b.uuid);
  await assert.rejects(command("detonateMines",b,{fieldId:drawing.id,person:q.id}),/Only the vehicle that laid/);
  await assert.rejects(command("detonateMines",a,{fieldId:"missing",person:p.id}),/Choose a mine field/);
  assert.equal(scene.drawings.length,1);assert.equal(p.system.lastFired,`${saved.id}:${saved.turn-1}`);
  await command("detonateMines",a,{fieldId:drawing.id,person:p.id});
  assert.equal(scene.drawings.length,0);
});

test("contact-only mines cannot be set off by remote control",async()=>{
  const {p,a,drawing}=await laid("mine");
  assert.equal(drawing.getFlag("ballistic-asphalt","hazard").trigger,undefined);
  nextTurn();
  await assert.rejects(command("detonateMines",a,{fieldId:drawing.id,person:p.id}),/Only the vehicle that laid remote-controlled mines/);
  assert.equal(scene.drawings.length,1);
});

test("dual-trigger mines still go off when run over",async()=>{
  const {t,drawing}=await laid("dualMine");
  t.y=0;
  assert.equal(drawing.getFlag("ballistic-asphalt","hazard").trigger,"dual");
  const q=driver("Crosser"),b=vehicle("Crosser car",q);game.actors.push(q,b);const u=token(b,0,600,0);
  saved.participants.push(b.uuid);nextTurn();
  forceTrigger();b.system.speed=10;
  const report=await command("move",b,{tokenUuid:u.uuid,kind:"straight",distance:1});
  assert.match(report,/mines: direct contact; trigger 1d6 \[1\] = 1, detonated/);
  assert.equal(scene.drawings.length,0);
});

test("a remote detonation bursts on exposed pedestrians within one inch",async()=>{
  const {p,a,drawing}=await laid();
  const walker=driver("Walker");walker.system.pedestrian={pace:"stationary"};game.actors.push(walker);token(walker,60,500,0);saved.participants.push(walker.uuid);
  nextTurn();
  const report=await command("detonateMines",a,{fieldId:drawing.id,person:p.id});
  assert.match(report,/Walker: burst 1d6 \[3\] = 3/);
  assert.ok(saved.pending.some(hit=>hit.actorUuid===walker.uuid&&hit.personalBurst));
});

test("a failed firing-action write sets nothing off",async()=>{
  const {p,a,drawing}=await laid();
  nextTurn();
  const update=p.update.bind(p);p.update=async()=>p;
  await assert.rejects(command("detonateMines",a,{fieldId:drawing.id,person:p.id}),/firing action was not recorded; the mines did not go off/);
  p.update=update;assert.equal(scene.drawings.length,1);
});

test("a vehicle with two tokens in the blast is hit once",async()=>{
  const {p,a,drawing}=await laid();
  const q=driver("Victim"),b=vehicle("Victim car",q);game.actors.push(q,b);token(b,0,450,0);token(b,0,460,0);saved.participants.push(b.uuid);
  nextTurn();
  const report=await command("detonateMines",a,{fieldId:drawing.id,person:p.id});
  assert.equal((report.match(/Victim car: underbody/g)??[]).length,1);
  assert.equal((report.match(/Victim car, tire 1:/g)??[]).length,1);
  assert.equal(saved.pending.filter(hit=>hit.actorUuid===b.uuid&&hit.side==="underbody").length,1);
});

test("mines recorded as gone off never go off again, even if their counter could not be removed",async()=>{
  const {p,a,t,drawing}=await laid("dualMine");
  nextTurn();
  const remove=scene.deleteEmbeddedDocuments;scene.deleteEmbeddedDocuments=async()=>{throw new Error("socket lost");};
  const report=await command("detonateMines",a,{fieldId:drawing.id,person:p.id});
  scene.deleteEmbeddedDocuments=remove;
  assert.match(report,/the mine counter could not be removed; it is recorded as gone off, and removal is retried at each phase change until the GM removes it/);
  assert.equal(scene.drawings.length,1);
  // The sheet no longer offers the spent field.
  const {remoteMineFields}=await import("../module/sheets/remote-mine-fields.mjs");
  assert.deepEqual(remoteMineFields(a,saved),[]);
  nextTurn();
  await assert.rejects(command("detonateMines",a,{fieldId:drawing.id,person:p.id}),/already gone off/);
  // Crossing the leftover dual counter sets nothing off either.
  t.y=0;const q=driver("Crosser"),b=vehicle("Crosser car",q);game.actors.push(q,b);const u=token(b,0,600,0);saved.participants.push(b.uuid);
  forceTrigger();b.system.speed=10;saved.pending=[];
  const crossing=await command("move",b,{tokenUuid:u.uuid,kind:"straight",distance:1});
  assert.doesNotMatch(crossing,/mines/);assert.equal(b.system.armor.underbody.value,20);
});

test("the sheet lists each of the vehicle's fields by position and counter id",async()=>{
  const {remoteMineFields}=await import("../module/sheets/remote-mine-fields.mjs");
  const {a,t,layer,p}=await laid();
  nextTurn();t.y=200;
  await command("attack",a,{tokenUuid:t.uuid,itemId:layer.id,person:p.id});
  const fields=remoteMineFields(a,saved);
  assert.deepEqual(remoteMineFields(a,{}),[],"only fields this encounter records as deployed are listed");
  assert.equal(fields.length,2);
  assert.notEqual(fields[0].label,fields[1].label);
  assert.match(fields[0].label,/^Mines, remote only, laid turn \d+, at \(\d+\.\d\d, \d+\.\d\d\) in \[\w+\]$/);
});

test("a detonation whose encounter save fails gives the firing action back, and a retry queues the damage once",async()=>{
  const {p,a,drawing}=await laid();
  const q=driver("Victim"),b=vehicle("Victim car",q);game.actors.push(q,b);token(b,0,450,0);saved.participants.push(b.uuid);
  nextTurn();const before=p.system.lastFired;
  const write=game.settings.set;game.settings.set=async()=>{throw new Error("settings unavailable");};
  try{await assert.rejects(command("detonateMines",a,{fieldId:drawing.id,person:p.id}),/could not be saved \(settings unavailable\); the mines did not go off and the firing action is still available/);}
  finally{game.settings.set=write;}
  assert.equal(p.system.lastFired,before);assert.equal(saved.pending.length,0);assert.equal(saved.detonatedMines,undefined);
  assert.equal(scene.drawings.length,1);
  await command("detonateMines",a,{fieldId:drawing.id,person:p.id});
  assert.equal(saved.pending.filter(hit=>hit.actorUuid===b.uuid&&hit.side==="underbody").length,1);
  assert.equal(p.system.lastFired,`${saved.id}:${saved.turn}`);
});

test("a failed damage roll leaves the firing action unspent",async()=>{
  const {p,a,drawing}=await laid();
  nextTurn();const before=p.system.lastFired;
  const BaseRoll=Roll;globalThis.Roll=class extends BaseRoll{async evaluate(){throw new Error("dice unavailable");}};
  try{await assert.rejects(command("detonateMines",a,{fieldId:drawing.id,person:p.id}),/dice unavailable/);}
  finally{globalThis.Roll=BaseRoll;}
  assert.equal(p.system.lastFired,before);assert.equal(scene.drawings.length,1);assert.equal(saved.pending.length,0);
});

test("a vehicle's hits carry the heading of its token in the blast, not of a distant first token",async()=>{
  const {p,a,drawing}=await laid();
  const q=driver("Victim"),b=vehicle("Victim car",q);game.actors.push(q,b);
  const far=token(b,800,0,90),near=token(b,0,450,0);saved.participants.push(b.uuid);
  nextTurn();
  await command("detonateMines",a,{fieldId:drawing.id,person:p.id});
  const hits=saved.pending.filter(hit=>hit.actorUuid===b.uuid);
  assert.ok(hits.length>0);
  const nearHeading=travelHeadingOf({x:0,y:0,rotation:near.rotation},0),farHeading=travelHeadingOf({x:0,y:0,rotation:far.rotation},0);
  assert.notEqual(nearHeading,farHeading);
  for(const hit of hits)assert.equal(hit.travelHeading,nearHeading);
});

test("detonated fields are recorded by scene-qualified key, so a same-id drawing on another scene stays live",()=>{
  const drawing={id:"mine1"};
  assert.notEqual(mineFieldKey({id:"sceneA"},drawing),mineFieldKey({id:"sceneB"},drawing));
  assert.equal(mineFieldKey({id:"sceneA"},{id:"mine1",uuid:"Scene.sceneA.Drawing.mine1"}),"Scene.sceneA.Drawing.mine1");
  assert.equal(mineFieldKey({id:"sceneA"},drawing),"Scene.sceneA.Drawing.mine1");
});

test("laying a remote field records its deployment in the encounter",async()=>{
  const {a,drawing}=await laid("dualMine");
  assert.deepEqual(saved.remoteMines,[{key:mineFieldKey(scene,drawing),layer:a.uuid,kind:"mine",trigger:"dual"}]);
});

test("a drawing carrying remote-mine flags but no recorded deployment cannot be set off",async()=>{
  const {p,a}=await laid();
  // A hand-made drawing claiming to be this vehicle's remote field, under a victim.
  const fake=roadDrawing({x:0,y:450,rotation:0,shape:{width:50,height:50},flags:{"ballistic-asphalt":{hazard:{kind:"mine",trigger:"remote",layer:a.uuid,created:saved.turn,checked:[]}}}});
  const q=driver("Victim"),b=vehicle("Victim car",q);game.actors.push(q,b);token(b,0,450,0);saved.participants.push(b.uuid);
  nextTurn();const before=p.system.lastFired;
  await assert.rejects(command("detonateMines",a,{fieldId:fake.id,person:p.id}),/no remote-control deployment recorded in this encounter for this vehicle/);
  assert.equal(p.system.lastFired,before);assert.equal(saved.pending.length,0);
  const {remoteMineFields}=await import("../module/sheets/remote-mine-fields.mjs");
  assert.ok(remoteMineFields(a,saved).every(field=>field.id!==fake.id));
});

test("a dual field gone off by contact cannot then be set off by remote, even if its counter stays",async()=>{
  const {p,a,t,drawing}=await laid("dualMine");
  t.y=0;
  const q=driver("Crosser"),b=vehicle("Crosser car",q);game.actors.push(q,b);const u=token(b,0,600,0);
  saved.participants.push(b.uuid);nextTurn();forceTrigger();b.system.speed=10;
  const remove=scene.deleteEmbeddedDocuments;scene.deleteEmbeddedDocuments=async()=>{};
  try{await command("move",b,{tokenUuid:u.uuid,kind:"straight",distance:1});}finally{scene.deleteEmbeddedDocuments=remove;}
  assert.equal(scene.drawings.length,1);assert.deepEqual(saved.detonatedMines,[mineFieldKey(scene,drawing)]);
  b.system.speed=0;
  nextTurn();
  await assert.rejects(command("detonateMines",a,{fieldId:drawing.id,person:p.id}),/already gone off/);
});

test("a firing-action write saved before it threw still sets the mines off",async()=>{
  const {p,a,drawing}=await laid();
  const q=driver("Victim"),b=vehicle("Victim car",q);game.actors.push(q,b);token(b,0,450,0);saved.participants.push(b.uuid);
  nextTurn();
  const update=p.update.bind(p);p.update=async(...args)=>{await update(...args);throw new Error("socket timeout");};
  let report;try{report=await command("detonateMines",a,{fieldId:drawing.id,person:p.id});}finally{p.update=update;}
  assert.match(report,/set off the mines field by remote control/);
  assert.equal(p.system.lastFired,`${saved.id}:${saved.turn}`);
  assert.equal(saved.pending.filter(hit=>hit.actorUuid===b.uuid&&hit.side==="underbody").length,1);
});

test("a vehicle over the mine does not shield pedestrians from a remote burst",async()=>{
  const {p,a,drawing}=await laid();
  const q=driver("Victim"),b=vehicle("Victim car",q);game.actors.push(q,b);token(b,0,450,0);saved.participants.push(b.uuid);
  // The walker is beside the mine, past the car standing over it.
  const walker=driver("Walker");walker.system.pedestrian={pace:"stationary"};game.actors.push(walker);token(walker,60,500,0);saved.participants.push(walker.uuid);
  nextTurn();
  const report=await command("detonateMines",a,{fieldId:drawing.id,person:p.id});
  assert.match(report,/Victim car: underbody/);assert.match(report,/Walker: burst 1d6/);
  assert.ok(saved.pending.some(hit=>hit.actorUuid===walker.uuid&&hit.personalBurst));
});

test("a remote mine's tire damage is not stopped by a wheelguard",async()=>{
  // The guard is installed before the encounter starts.
  const q=driver("Victim"),b=vehicle("Victim car",q);game.actors.push(q,b);token(b,0,450,0);
  await command("preset",b,{preset:"wheelguard"});const guard=b.items.at(-1);
  await command("configureWheelguard",b,{itemId:guard.id,corner:"front-left",plastic:5,metal:0});
  const {p,a,drawing}=await laid();
  if(!saved.participants.includes(b.uuid))saved.participants.push(b.uuid);
  nextTurn();
  await command("detonateMines",a,{fieldId:drawing.id,person:p.id});
  const armor=guard.system.guardArmor.value;
  await command("next");
  assert.equal(b.system.tires[0].value,6);assert.equal(guard.system.guardArmor.value,armor);
  assert.equal(saved.pending.filter(hit=>hit.actorUuid===b.uuid).length,0);
});

test("a contact detonation whose encounter save fails applies no damage and leaves the field live",async()=>{
  const {t,drawing}=await laid("dualMine");
  t.y=0;
  const q=driver("Crosser"),b=vehicle("Crosser car",q);game.actors.push(q,b);const u=token(b,0,600,0);
  saved.participants.push(b.uuid);nextTurn();forceTrigger();b.system.speed=10;
  const tires=b.system.tires.map(tire=>tire.value),underbody=b.system.armor.underbody.value;
  const write=game.settings.set;let armed=true;
  game.settings.set=async(...args)=>{if(armed&&args[2]?.detonatedMines?.length){armed=false;throw new Error("settings unavailable");}return write(...args);};
  try{await assert.rejects(command("move",b,{tokenUuid:u.uuid,kind:"straight",distance:1}),/mine detonation could not be recorded \(settings unavailable\); no mine damage was applied and the field stays live/);}
  finally{game.settings.set=write;}
  assert.deepEqual(b.system.tires.map(tire=>tire.value),tires);assert.equal(b.system.armor.underbody.value,underbody);
  assert.equal(scene.drawings.length,1);assert.equal(saved.detonatedMines,undefined);
  assert.ok(drawing);
});

// A remote layer fired in turn 1, with each write of the deployment failing in turn.
async function layer() {
  const p=driver("Layer driver"),a=vehicle("Layer",p);game.actors.push(p,a);const t=token(a,0,400,0);canvas.scene=scene;
  await command("build",a);await command("preset",a,{preset:"remoteMine"});const item=a.items.find(entry=>entry.system.mineTrigger==="remote");
  await command("start");
  const fire=()=>command("attack",a,{tokenUuid:t.uuid,itemId:item.id,person:p.id});
  return {p,a,item,fire,ammo:item.system.ammunition.value};
}
const nothingLeft=({p,item,ammo})=>{assert.equal(scene.drawings.length,0);assert.deepEqual(saved.remoteMines??[],[]);assert.equal(item.system.ammunition.value,ammo);assert.notEqual(p.system.lastFired,`${saved.id}:${saved.turn}`);};

test("a field whose counter is not created is reported and nothing is spent",async()=>{
  const run=await layer();
  const create=scene.createEmbeddedDocuments;scene.createEmbeddedDocuments=async()=>[];
  try{await assert.rejects(run.fire(),/counter was not placed; nothing was spent/);}finally{scene.createEmbeddedDocuments=create;}
  nothingLeft(run);
});

test("a remote field whose registration is not saved is withdrawn and nothing is spent",async()=>{
  const run=await layer();
  const write=game.settings.set;let armed=true;
  game.settings.set=async(...args)=>{if(armed&&args[2]?.remoteMines?.length){armed=false;throw new Error("settings unavailable");}return write(...args);};
  try{await assert.rejects(run.fire(),/remote-control record was not saved \(settings unavailable\); the field was withdrawn and nothing was spent/);}finally{game.settings.set=write;}
  nothingLeft(run);
});

test("a remote field whose ammunition charge fails is withdrawn and unregistered",async()=>{
  const run=await layer();
  const update=run.item.update.bind(run.item);let armed=true;
  run.item.update=async(...args)=>{if(armed){armed=false;throw new Error("item locked");}return update(...args);};
  try{await assert.rejects(run.fire(),/ammunition was not charged \(item locked\); the field was withdrawn and nothing was spent/);}finally{run.item.update=update;}
  nothingLeft(run);
});

test("a remote field whose firing action is not recorded is withdrawn and its ammunition refunded",async()=>{
  const run=await layer();
  const update=run.p.update.bind(run.p);let armed=true;
  run.p.update=async(...args)=>{if(armed&&"system.lastFired" in (args[0]??{})){armed=false;return undefined;}return update(...args);};
  try{await assert.rejects(run.fire(),/firing action was not recorded; the field was withdrawn and nothing was spent/);}finally{run.p.update=update;}
  nothingLeft(run);
  // A retry then lays the field once.
  await run.fire();
  assert.equal(scene.drawings.length,1);assert.equal(saved.remoteMines.length,1);assert.equal(run.item.system.ammunition.value,run.ammo-1);
});

test("the sheet leaves out a field whose drawing no longer matches its recorded deployment",async()=>{
  const {remoteMineFields}=await import("../module/sheets/remote-mine-fields.mjs");
  const {a,drawing}=await laid();
  assert.equal(remoteMineFields(a,saved).length,1);
  drawing.flags["ballistic-asphalt"].hazard.kind="improvedMine";
  assert.deepEqual(remoteMineFields(a,saved),[]);
});

// A crossing car sets off a dual field by contact (all dice 1 trigger it).
async function crossing({remove}={}) {
  const run=await laid("dualMine");run.t.y=0;
  const q=driver("Crosser"),b=vehicle("Crosser car",q);game.actors.push(q,b);const u=token(b,0,600,0);
  saved.participants.push(b.uuid);nextTurn();forceTrigger();b.system.speed=10;
  const original=scene.deleteEmbeddedDocuments;if(remove)scene.deleteEmbeddedDocuments=remove;
  return {...run,b,u,restore:()=>{scene.deleteEmbeddedDocuments=original;},move:()=>command("move",b,{tokenUuid:u.uuid,kind:"straight",distance:1})};
}

test("contact mine damage interrupted mid-plan resumes at phase end without applying anything twice",async()=>{
  const run=await crossing();
  const update=run.b.update.bind(run.b);let armed=true;
  // The underbody write fails once, after the tire damage was applied.
  run.b.update=async(changes,...rest)=>{if(armed&&Object.keys(changes).some(key=>key.startsWith("system.armor"))){armed=false;throw new Error("socket lost");}return update(changes,...rest);};
  await assert.rejects(run.move(),/Mine damage was interrupted \(socket lost\); the rest of it resolves at phase end/);
  run.b.update=update;run.restore();
  // The counter went before any damage, so the interruption leaves none behind.
  assert.equal(scene.drawings.length,0);
  const tires=run.b.system.tires.map(tire=>tire.value);
  assert.equal(saved.mineDamage.length,1);assert.ok(saved.mineDamage[0].hits.some(hit=>hit.side==="underbody"));
  assert.ok(saved.detonatedMines.length===1);
  run.b.system.speed=0;await command("next");
  assert.deepEqual(run.b.system.tires.map(tire=>tire.value),tires,"tire damage is not applied again");
  assert.ok(run.b.system.armor.underbody.value<20,"the underbody damage resumes");
  assert.deepEqual(saved.mineDamage??[],[]);
});

test("a contact mine counter that is not removed is reported for the GM and the move completes",async()=>{
  for(const remove of [async()=>[],async()=>{throw new Error("socket lost");}]) {
    resetGameplay();
    const run=await crossing({remove});
    let report;try{report=await run.move();}finally{run.restore();}
    assert.match(report,/the mine counter could not be removed; it is recorded as gone off, and removal is retried at each phase change until the GM removes it/);
    assert.equal(scene.drawings.length,1);assert.equal(saved.movementStarted,true);
    assert.ok(run.b.system.armor.underbody.value<20);
  }
});

test("a field counter saved before its creation call rejected is found by its deployment id and withdrawn",async()=>{
  const run=await layer();
  const create=scene.createEmbeddedDocuments;scene.createEmbeddedDocuments=async(...args)=>{await create(...args);throw new Error("socket lost");};
  try{await assert.rejects(run.fire(),/counter was not placed \(socket lost\); nothing was spent/);}finally{scene.createEmbeddedDocuments=create;}
  nothingLeft(run);
});

test("a passenger cannot set off the mines",async()=>{
  const {a,drawing}=await laid();
  const rider=driver("Rider");game.actors.push(rider);a.system.crew.push({actorId:rider.id,role:"passenger"});
  nextTurn();
  await assert.rejects(command("detonateMines",a,{fieldId:drawing.id,person:rider.id}),/Passengers cannot use vehicle weapon controls/);
  assert.equal(scene.drawings.length,1);
});

test("mines cannot be set off while movement remains in the phase",async()=>{
  const {p,a,drawing}=await laid();
  nextTurn();a.system.speed=40;
  await assert.rejects(command("detonateMines",a,{fieldId:drawing.id,person:p.id}),/movement to resolve/);
  assert.equal(scene.drawings.length,1);assert.notEqual(p.system.lastFired,`${saved.id}:${saved.turn}`);
});

test("reinforced remote mines use their own damage",async()=>{
  const {p,a,drawing}=await laid("remoteImprovedMine");
  const q=driver("Victim"),b=vehicle("Victim car",q);game.actors.push(q,b);token(b,0,450,0);saved.participants.push(b.uuid);
  nextTurn();
  const report=await command("detonateMines",a,{fieldId:drawing.id,person:p.id});
  assert.match(report,/set off the reinforced mines field/i);
  assert.match(report,/Victim car: underbody 2d6\+3 \[3, 3\] = 9/);assert.match(report,/Victim car, tire 1: 1d6-3 \[3\] = 0/);
});

test("a linked volley of two remote layers lays and registers both fields with one crew action",async()=>{
  const p=driver("Layer driver"),a=vehicle("Layer",p);game.actors.push(p,a);const t=token(a,0,400,0);canvas.scene=scene;
  await command("build",a);await command("preset",a,{preset:"remoteMine"});await command("preset",a,{preset:"dualMine"});
  const [first,second]=a.items.filter(item=>["remote","dual"].includes(item.system.mineTrigger));
  await a.createEmbeddedDocuments("Item",[{name:"Layer link",type:"component",system:{kind:"smartLink",location:"equipment",durability:{value:1,max:1},linkMembers:[first.id,second.id],linkAimedWeapon:first.id}}]);
  const link=a.items.at(-1);
  await command("start");
  const update=p.update.bind(p);let writes=0;p.update=async(changes,...rest)=>{if("system.lastFired" in changes)writes++;return update(changes,...rest);};
  try{await command("attack",a,{tokenUuid:t.uuid,itemId:link.id,person:p.id});}finally{p.update=update;}
  assert.equal(scene.drawings.length,2);
  assert.deepEqual(saved.remoteMines.map(entry=>entry.trigger).sort(),["dual","remote"]);
  assert.equal(writes,1);assert.equal(p.system.lastFired,`${saved.id}:${saved.turn}`);
});

test("a distant first token of the crossing vehicle does not stop its crossing token taking tire damage",async()=>{
  const {t}=await laid("dualMine");t.y=0;
  const q=driver("Crosser"),b=vehicle("Crosser car",q);game.actors.push(q,b);
  token(b,2000,2000,0);const u=token(b,0,600,0);
  saved.participants.push(b.uuid);nextTurn();forceTrigger();b.system.speed=10;
  const report=await command("move",b,{tokenUuid:u.uuid,kind:"straight",distance:1});
  assert.match(report,/Crosser car, tire 1:/);
  assert.ok(b.system.tires[0].value<9,"the crossing token's tire takes the mine damage");
  assert.ok(b.system.armor.underbody.value<20);
});

test("a contact mine counter that could not be removed is retried at the next phase change",async()=>{
  const run=await crossing({remove:async()=>{throw new Error("socket lost");}});
  try{await run.move();}finally{run.restore();}
  assert.equal(scene.drawings.length,1);assert.equal(saved.mineCleanup.length,1);
  run.b.system.speed=0;await command("next");
  assert.equal(scene.drawings.length,0);assert.deepEqual(saved.mineCleanup,[]);
});

test("a remote mine counter that still cannot be removed is reported to the GM at each phase change",async()=>{
  const {p,a,drawing}=await laid();
  nextTurn();
  const remove=scene.deleteEmbeddedDocuments;scene.deleteEmbeddedDocuments=async()=>[];
  try {
    await command("detonateMines",a,{fieldId:drawing.id,person:p.id});
    assert.equal(saved.mineCleanup.length,1);
    assert.match(await command("next"),/a detonated mine counter \(\w+\) still could not be removed; it is recorded as gone off, and the GM removes it/);
  } finally {scene.deleteEmbeddedDocuments=remove;}
  await command("next");
  assert.equal(scene.drawings.length,0);assert.deepEqual(saved.mineCleanup,[]);
});

test("a remote detonation whose encounter save resolves without saving gives the firing action back and leaves the field live",async()=>{
  const {p,a,drawing}=await laid();
  const q=driver("Victim"),b=vehicle("Victim car",q);game.actors.push(q,b);token(b,0,450,0);saved.participants.push(b.uuid);
  nextTurn();const before=p.system.lastFired;
  const write=game.settings.set;game.settings.set=async()=>undefined;
  try{await assert.rejects(command("detonateMines",a,{fieldId:drawing.id,person:p.id}),/The detonation could not be saved \(.*\); the mines did not go off and the firing action is still available/);}
  finally{game.settings.set=write;}
  assert.equal(p.system.lastFired,before);assert.equal(saved.pending.length,0);assert.equal(saved.detonatedMines,undefined);
  assert.equal(scene.drawings.length,1);
  const {remoteMineFields}=await import("../module/sheets/remote-mine-fields.mjs");
  assert.equal(remoteMineFields(a,saved).length,1);
});

test("an underbody mine hit whose armor write saved and then threw is not applied again",async()=>{
  const run=await crossing();
  const update=run.b.update.bind(run.b);let armed=true;
  run.b.update=async(changes,...rest)=>{
    const result=await update(changes,...rest);
    if(armed&&Object.hasOwn(changes,"system.armor.underbody.value")){armed=false;throw new Error("socket lost");}
    return result;
  };
  await assert.rejects(run.move(),/Mine damage was interrupted \(socket lost\)/);
  run.b.update=update;run.restore();
  assert.equal(run.b.system.armor.underbody.value,14);
  run.b.system.speed=0;await command("next");
  assert.equal(run.b.system.armor.underbody.value,14,"no second reduction (20 -> 14, not 8)");
  assert.deepEqual(saved.mineDamage??[],[]);
});

test("the encounter cannot end while interrupted mine damage is outstanding",async()=>{
  const run=await crossing();
  const update=run.b.update.bind(run.b);let armed=true;
  run.b.update=async(changes,...rest)=>{if(armed&&Object.keys(changes).some(key=>key.startsWith("system.armor"))){armed=false;throw new Error("socket lost");}return update(changes,...rest);};
  await assert.rejects(run.move(),/Mine damage was interrupted/);
  run.b.update=update;run.restore();
  assert.equal(saved.mineDamage.length,1);
  await assert.rejects(command("end"),/Resolve the interrupted mine damage before ending the encounter/);
  assert.equal(saved.active,true);assert.equal(saved.mineDamage.length,1);
  run.b.system.speed=0;await command("next");
  assert.equal(await command("end"),"Encounter ended.");
});

test("the encounter cannot end while a detonated mine counter is still on the scene",async()=>{
  const {p,a,drawing}=await laid();
  nextTurn();
  const remove=scene.deleteEmbeddedDocuments;scene.deleteEmbeddedDocuments=async()=>[];
  try {
    await command("detonateMines",a,{fieldId:drawing.id,person:p.id});
    saved.pending=[];
    await assert.rejects(command("end"),/Remove the detonated mine counters still on the scene before ending the encounter/);
    assert.equal(saved.active,true);assert.equal(saved.mineCleanup.length,1);
  } finally {scene.deleteEmbeddedDocuments=remove;}
  // Once the GM removes the counter by hand, ending settles the entry.
  scene.drawings.splice(0,scene.drawings.length);
  assert.equal(await command("end"),"Encounter ended.");
  assert.equal(saved.active,false);assert.deepEqual(saved.mineCleanup,[]);
});

test("a tire-loss hazard that ran is not repeated when the mine plan's progress save fails",async()=>{
  const run=await crossing();
  for(const tire of run.b.system.tires)tire.value=1;
  const write=game.settings.set;let armed=true,total=null;
  game.settings.set=async(...args)=>{
    const plan=args[2]?.mineDamage?.[0];
    if(plan&&total===null)total=plan.hits.length;
    if(armed&&plan&&plan.hits.length===total-1){armed=false;throw new Error("settings unavailable");}
    return write(...args);
  };
  let first;
  try{await assert.rejects(run.move(),error=>{first=error.message;return /settings unavailable/.test(error.message);});}
  finally{game.settings.set=write;run.restore();}
  const handling=run.b.system.handling,hc=run.b.system.handlingClass;
  run.b.system.speed=0;
  const report=await command("next");
  assert.match(report,/the tire-loss hazard already applied|the wheel-loss crash already applied/);
  assert.equal(run.b.system.handlingClass,hc,"the tire loss is not applied again");
  assert.deepEqual(saved.mineDamage??[],[]);
  assert.ok(handling<=3);
});

test("overlapping detonations keep separate progress and resolve in order, so an interrupted first hit is not applied twice",async()=>{
  const run=await crossing();
  const {getFlag,setFlag,update:drawingUpdate,id,...data}=run.drawing;const field=structuredClone(data);
  const update=run.b.update.bind(run.b);let armed=true;
  run.b.update=async(changes,...rest)=>{const result=await update(changes,...rest);if(armed&&Object.hasOwn(changes,"system.armor.underbody.value")){armed=false;throw new Error("socket lost");}return result;};
  await assert.rejects(run.move(),/Mine damage was interrupted \(socket lost\)/);
  run.b.update=update;run.b.system.speed=0;
  assert.equal(run.b.system.armor.underbody.value,14);
  // A third car sets off a second field whose blast reaches the first car.
  const second=roadDrawing({...field,x:run.u.x+55,y:run.u.y});second.flags["ballistic-asphalt"].hazard.checked=[];second.flags["ballistic-asphalt"].hazard.contacts={};
  const r=driver("Third"),c=vehicle("Third car",r);game.actors.push(r,c);const w=token(c,run.u.x+55,run.u.y+100,0);
  saved.participants.push(c.uuid);c.system.speed=10;
  const tires=run.b.system.tires.map(tire=>tire.value);
  // The second blast's hit on the first car waits for its unconfirmed first hit.
  await assert.rejects(command("move",c,{tokenUuid:w.uuid,kind:"straight",distance:1}),/Crosser car: an earlier interrupted hit on it is resolved first; this hit waits for it/);
  assert.deepEqual(run.b.system.tires.map(tire=>tire.value),tires);assert.equal(saved.mineDamage.length,2);
  c.system.speed=0;const report=await command("next");
  assert.match(report,/Crosser car, tire \d:|Crosser car: tire \d took/,"the second blast reaches the first car once the first hit settles");
  assert.notDeepEqual(run.b.system.tires.map(tire=>tire.value),tires);
  assert.equal(run.b.system.armor.underbody.value,14,"the first plan's underbody hit is not applied again");
  assert.deepEqual(saved.mineDamage??[],[]);
});

test("a partly saved ammunition charge is refunded field by field when the field is withdrawn",async()=>{
  // Ammunition saved, lastFired rejected, then a throw.
  const run=await layer();
  const update=run.item.update.bind(run.item);let armed=true;
  run.item.update=async(changes,...rest)=>{
    if(armed&&"system.lastFired" in changes){armed=false;const {"system.lastFired":dropped,...kept}=changes;await update(kept,...rest);throw new Error("hook rejected lastFired");}
    return update(changes,...rest);
  };
  try{await assert.rejects(run.fire(),/ammunition was not charged \(hook rejected lastFired\); the field was withdrawn and nothing was spent/);}finally{run.item.update=update;}
  nothingLeft(run);
  // The reverse, without an error.
  resetGameplay();
  const again=await layer(),write=again.item.update.bind(again.item);let once=true;
  const prior=again.item.system.lastFired;
  again.item.update=async(changes,...rest)=>{
    if(once&&"system.lastFired" in changes){once=false;return write({"system.lastFired":changes["system.lastFired"]},...rest);}
    return write(changes,...rest);
  };
  try{await assert.rejects(again.fire(),/ammunition was not charged; the field was withdrawn and nothing was spent/);}finally{again.item.update=write;}
  nothingLeft(again);assert.equal(again.item.system.lastFired??null,prior??null);
});

test("a saved mine hit resolves before automatic fire: a power unit it destroys fires no automatic laser",async()=>{
  const p=driver("A"),q=driver("B"),a=vehicle("A",p),b=vehicle("B",q);game.actors.push(p,q,a,b);token(a,0,400,0);token(b,0,0,180);
  await command("preset",a,{preset:"lightLaser"});const beam=a.items[0];beam.system.automatic=true;
  await command("build",a);await command("start");
  const plant=a.items.find(item=>item.system.kind==="plant"),dp=plant.system.durability.value,key="duel:mine:field:0";
  // The mine hit was interrupted after its record was planned: its underbody
  // damage reaches the power unit, which it destroys.
  saved.mineDamage=[{id:"duel:mine:field",hits:[{actorUuid:a.uuid,side:"underbody",amount:20+dp,dice:[],travelHeading:0,mine:true,own:true,key}]}];
  saved.hitProgress={[`${a.uuid}|${key}|armor`]:{actor:a.uuid,key,part:"armor",status:"planned",marker:{key,side:"underbody",amount:20+dp,absorbed:20,remaining:dp,from:{plastic:20,metal:0},to:{plastic:0,metal:0},items:[{id:plant.id,from:{durability:dp},to:{durability:0}}],fire:null,far:null,crew:[]}}};
  saved.phase=5;const report=await command("next");
  assert.equal(plant.system.durability.value,0);assert.deepEqual(saved.mineDamage,[]);
  assert.match(report,/A: \d+ damage to underbody was already recorded/);
  assert.equal(beam.system.lastFired,undefined,"no automatic shot without a power unit");assert.equal(b.system.armor.front.value,20);
});

test("a cleanup entry for a deleted scene is settled and does not block ending the encounter",async()=>{
  const {p,a,drawing}=await laid();
  nextTurn();
  const remove=scene.deleteEmbeddedDocuments;scene.deleteEmbeddedDocuments=async()=>[];
  try {
    await command("detonateMines",a,{fieldId:drawing.id,person:p.id});
    saved.pending=[];assert.equal(saved.mineCleanup.length,1);
  } finally {scene.deleteEmbeddedDocuments=remove;}
  const scenes=game.scenes,current=canvas.scene;
  // Without a world scene list, a missing scene is not known to be deleted.
  canvas.scene=null;
  try {
    await assert.rejects(command("end"),/Remove the detonated mine counters/);
    game.scenes={contents:[],get:()=>undefined};
    assert.equal(await command("end"),"Encounter ended.");
  } finally {game.scenes=scenes;canvas.scene=current;}
  assert.deepEqual(saved.mineCleanup,[]);
});
