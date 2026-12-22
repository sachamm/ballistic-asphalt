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
// The active GM's notices (the executing client): where reasons kept out of public reports go.
const gmNotices=()=>{const list=[];ui.notifications.warn=text=>list.push(text);return list;};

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
  const remove=scene.deleteEmbeddedDocuments;scene.deleteEmbeddedDocuments=async()=>{throw new Error("socket lost");};const gm=gmNotices();
  const report=await command("detonateMines",a,{fieldId:drawing.id,person:p.id});
  scene.deleteEmbeddedDocuments=remove;
  assert.match(report,/the mine counter could not be removed; it is recorded as gone off, and the GM removes it \(the GM has the reason\)/);assert.doesNotMatch(report,/socket lost/,"the reason stays out of the public report");assert.ok(gm.some(text=>/could not be removed \(socket lost\)/.test(text)),"the GM's notice has the reason");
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
  assert.equal(scene.drawings.length,1);assert.notEqual(drawing.getFlag("ballistic-asphalt","spentMine"),true,"a detonation that did not save leaves the field live");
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



test("the sheet leaves out a field whose drawing no longer matches its recorded deployment",async()=>{
  const {remoteMineFields}=await import("../module/sheets/remote-mine-fields.mjs");
  const {a,drawing}=await laid();
  assert.equal(remoteMineFields(a,saved).length,1);
  drawing.flags["ballistic-asphalt"].hazard.kind="improvedMine";
  assert.deepEqual(remoteMineFields(a,saved),[]);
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









// Queued remote-mine hits resolve as recorded steps (component-hits.mjs): a cancelled write retries once, never twice.
test("a remote mine's underbody hit whose write is cancelled applies exactly once on the retry",async()=>{
  const {p,a,drawing}=await laid();
  const q=driver("Victim"),b=vehicle("Victim car",q);game.actors.push(q,b);token(b,0,450,0);saved.participants.push(b.uuid);
  nextTurn();const underbody=b.system.armor.underbody.value;
  await command("detonateMines",a,{fieldId:drawing.id,person:p.id});
  const update=b.update.bind(b);let armed=true;b.update=async data=>{if(armed&&"system.armor.underbody.value" in data){armed=false;return undefined;}return update(data);};
  await assert.rejects(command("next"),/cancelled before it saved/);
  assert.equal(b.system.armor.underbody.value,underbody,"nothing applied yet");
  await command("next");
  assert.equal(b.system.armor.underbody.value,underbody-6,"the 6 damage applies once");assert.equal(saved.pending.length,0);
});
test("a remote field whose deployment record is not saved is reported, and cannot be set off by remote control",async()=>{
  const p=driver("Layer driver"),a=vehicle("Layer",p);game.actors.push(p,a);const t=token(a,0,400,0);canvas.scene=scene;
  await command("build",a);await command("preset",a,{preset:"remoteMine"});const layer=a.items.find(item=>item.system.mineTrigger==="remote");
  await command("start");
  const set=game.settings.set,gm=gmNotices();game.settings.set=async(scope,key,value)=>{if(value?.remoteMines?.length)throw new Error("socket lost");return set(scope,key,value);};
  const error=await command("attack",a,{tokenUuid:t.uuid,itemId:layer.id,person:p.id}).then(()=>null,caught=>caught);
  assert.match(error.message,/the remote control of the mines field .* could not be recorded \(the GM has the reason\); it cannot be set off by remote control/);assert.doesNotMatch(error.message,/socket lost/,"the public report keeps the reason out");
  assert.ok(gm.some(text=>/could not be recorded \(socket lost\)/.test(text)));
  game.settings.set=set;
  assert.equal(scene.drawings.length,1,"the field is placed");assert.deepEqual(saved.remoteMines??[],[]);
  nextTurn();
  await assert.rejects(command("detonateMines",a,{fieldId:scene.drawings[0].id,person:p.id}),/no remote-control deployment recorded/);
});
test("a dual field set off by contact is recorded as gone off, with its burst, before any damage",async()=>{
  const run=await laid("dualMine");run.t.y=0;
  const q=driver("Crosser"),b=vehicle("Crosser car",q);game.actors.push(q,b);const u=token(b,0,600,0);saved.participants.push(b.uuid);
  const walker=driver("Walker");walker.system.pedestrian={pace:"stationary"};game.actors.push(walker);token(walker,60,500,0);saved.participants.push(walker.uuid);
  nextTurn();forceTrigger();b.system.speed=10;const tires=JSON.stringify(b.system.tires),underbody=b.system.armor.underbody.value;
  const set=game.settings.set;let failed=false;game.settings.set=async(scope,key,value)=>{if(!failed&&(value?.detonatedMines?.length||value?.pending?.some?.(hit=>hit.personalBurst))){failed=true;throw new Error("socket lost");}return set(scope,key,value);};
  const error=await command("move",b,{tokenUuid:u.uuid,kind:"straight",distance:1}).then(()=>null,caught=>caught);game.settings.set=set;
  assert.match(error.message,/the mines' detonation could not be recorded \(socket lost\); nothing was applied and the field stays live/);
  assert.match(error.publicMessage,/could not be recorded; nothing was applied and the field stays live/);assert.doesNotMatch(error.publicMessage,/socket lost/);
  assert.deepEqual(saved.detonatedMines??[],[],"not recorded as gone off without its burst");assert.ok(!saved.pending.some(hit=>hit.personalBurst));
  assert.equal(scene.drawings.length,1,"the field stays live");
  assert.equal(JSON.stringify(b.system.tires),tires,"no tire damage");assert.equal(b.system.armor.underbody.value,underbody,"no underbody damage");
});
test("a linked volley whose first registration resolves without saving never persists it with the second",async()=>{
  const p=driver("Layer driver"),a=vehicle("Layer",p);game.actors.push(p,a);const t=token(a,0,400,0);canvas.scene=scene;
  await command("build",a);await command("preset",a,{preset:"remoteMine"});await command("preset",a,{preset:"dualMine"});
  const [first,second]=a.items.filter(item=>["remote","dual"].includes(item.system.mineTrigger));
  await a.createEmbeddedDocuments("Item",[{name:"Layer link",type:"component",system:{kind:"smartLink",location:"equipment",durability:{value:1,max:1},linkMembers:[first.id,second.id],linkAimedWeapon:first.id}}]);
  await command("start");
  const set=game.settings.set,gm=gmNotices();let calls=0;game.settings.set=async(scope,key,value)=>{if(value?.remoteMines?.length&&++calls===1)return;return set(scope,key,value);};
  await assert.rejects(command("attack",a,{tokenUuid:t.uuid,itemId:a.items.at(-1).id,person:p.id}),/the remote control of the mines field .* could not be recorded \(the GM has the reason\)/);game.settings.set=set;
  assert.ok(gm.some(text=>/could not be recorded \(The encounter save could not be confirmed/.test(text)));
  // The store retires a state whose save was not confirmed, and the working state drops the entry, so the unconfirmed registration is never saved later.
  assert.equal(scene.drawings.length,2);assert.ok(!(saved.remoteMines??[]).some(entry=>entry.trigger==="remote"),"the unconfirmed registration is never saved");
});
test("a mine tire hit replayed after its tire step saved, on a vehicle with a wheelguard, needs no wheelguard die and applies once",async()=>{
  const q=driver("Victim"),b=vehicle("Victim car",q);game.actors.push(q,b);token(b,0,450,0);
  await command("preset",b,{preset:"wheelguard"});const guard=b.items.at(-1);await command("configureWheelguard",b,{itemId:guard.id,corner:"front-left",plastic:2,metal:0});
  const {p,a,drawing}=await laid();if(!saved.participants.includes(b.uuid))saved.participants.push(b.uuid);
  b.system.tires[0].value=3;nextTurn();
  await command("detonateMines",a,{fieldId:drawing.id,person:p.id});
  // The 3 damage destroys the front-left tire; its tire-loss hazard write then fails once, after the tire step saved.
  const update=b.update.bind(b);let armed=true;b.update=async data=>{if(armed&&"system.handling" in data&&!("system.tires" in data)){armed=false;throw new Error("socket lost");}return update(data);};
  await assert.rejects(command("next"),/socket lost/);
  assert.equal(b.system.tires[0].value,0);const armor=guard.system.guardArmor.value;
  await command("next");
  assert.equal(b.system.tires[0].value,0);assert.equal(guard.system.guardArmor.value,armor,"the shroud is untouched");assert.equal(saved.pending.length,0);
});
// A car crossing a laid field of the given preset, with every 1d6 forced to 1 (the trigger sets it off).
async function crossingRun(preset) {
  const run=await laid(preset);run.t.y=0;
  const q=driver("Crosser"),b=vehicle("Crosser car",q);game.actors.push(q,b);const u=token(b,0,600,0);
  saved.participants.push(b.uuid);nextTurn();forceTrigger();b.system.speed=10;
  return {...run,b,u,move:()=>command("move",b,{tokenUuid:u.uuid,kind:"straight",distance:1})};
}
for(const preset of ["mine","dualMine"])test(`a ${preset} contact detonation interrupted after its first hit applied resumes at phase end, applying each hit once`,async()=>{
  const {b,drawing,move}=await crossingRun(preset),tires=b.system.tires.map(tire=>tire.value),underbody=b.system.armor.underbody.value;
  const update=b.update.bind(b);let armed=true;b.update=async data=>{if(armed&&"system.armor.underbody.value" in data){armed=false;throw new Error("socket lost");}return update(data);};
  const error=await move().then(()=>null,caught=>caught);b.update=update;
  assert.match(error.message,/the mine damage was interrupted \(.*socket lost.*\); the rest of it resolves at phase end, without applying any part twice; mine field removed/);
  assert.match(error.publicMessage,/the mine damage was interrupted; the rest of it resolves at phase end/);assert.doesNotMatch(error.publicMessage,/socket lost/,"the public text stays free of the GM-only reason");
  assert.equal(scene.drawings.length,0,"the gone-off counter is removed despite the interruption");
  assert.deepEqual(saved.detonatedMines,[mineFieldKey(scene,drawing)]);assert.ok(saved.pending.some(hit=>hit.actorUuid===b.uuid&&hit.mine));
  assert.equal(b.system.armor.underbody.value,underbody,"the underbody hit waits");const struck=b.system.tires.filter((tire,index)=>tire.value!==tires[index]).length;assert.ok(struck>0,"the tire hit applied during the move");
  await command("next");
  assert.equal(saved.pending.length,0);
  assert.equal(b.system.tires.filter((tire,index)=>tire.value===tires[index]-1).length,struck,"each struck tire took its 1 damage once");
  assert.equal(b.system.armor.underbody.value,underbody-6,"the underbody took its 6 damage once");
});
test("an ordinary mine whose counter could not be removed never goes off again",async()=>{
  const {u,move}=await crossingRun("mine");
  const remove=scene.deleteEmbeddedDocuments;scene.deleteEmbeddedDocuments=async()=>{throw new Error("socket lost");};const gm=gmNotices();
  const report=await move();scene.deleteEmbeddedDocuments=remove;u.y=-3000;
  assert.match(report,/the mine counter could not be removed; it is recorded as gone off, and the GM removes it \(the GM has the reason\)/);assert.doesNotMatch(report,/socket lost/,"the reason stays out of the public report");assert.ok(gm.some(text=>/could not be removed \(socket lost\)/.test(text)),"the GM's notice has the reason");assert.equal(scene.drawings.length,1);
  const q=driver("Second"),c=vehicle("Second car",q);game.actors.push(q,c);const v=token(c,0,600,0);saved.participants.push(c.uuid);nextTurn();c.system.speed=10;
  const armor=c.system.armor.underbody.value,crossed=await command("move",c,{tokenUuid:v.uuid,kind:"straight",distance:1});
  assert.doesNotMatch(crossed,/mines/);assert.equal(c.system.armor.underbody.value,armor);
});
for(const preset of ["mine","dualMine"])test(`a ${preset} detonation save that lands but is not confirmed removes the counter and resolves the damage once at phase end`,async()=>{
  const {b,drawing,move}=await crossingRun(preset),tires=b.system.tires.map(tire=>tire.value),underbody=b.system.armor.underbody.value;
  // The write lands; its read-back then fails once, so the save is unconfirmed (and the store retires the snapshot).
  const {set,get}=game.settings;let failed=false,unreadable=false;
  game.settings.set=async(scope,key,value)=>{const result=await set(scope,key,value);if(!failed&&value?.detonatedMines?.length){failed=true;unreadable=true;}return result;};
  game.settings.get=(scope,key)=>{if(unreadable&&key!=="carriedObstacles"){unreadable=false;throw new Error("socket lost after the write");}return get(scope,key);};
  const error=await move().then(()=>null,caught=>caught);Object.assign(game.settings,{set,get});
  assert.match(error.message,/the mine damage was interrupted \(.*socket lost after the write.*\); the rest of it resolves at phase end, without applying any part twice; mine field removed/);
  assert.match(error.publicMessage,/the mine damage was interrupted; the rest of it resolves at phase end/);assert.doesNotMatch(error.publicMessage,/socket lost/);
  assert.deepEqual(saved.detonatedMines,[mineFieldKey(scene,drawing)]);assert.equal(scene.drawings.length,0,"the gone-off counter is removed");
  assert.deepEqual(b.system.tires.map(tire=>tire.value),tires,"nothing applied during the move");assert.equal(b.system.armor.underbody.value,underbody);
  await command("next");
  assert.equal(saved.pending.length,0);assert.ok(b.system.tires.some((tire,index)=>tire.value===tires[index]-1));
  assert.ok(b.system.tires.every((tire,index)=>tire.value>=tires[index]-1),"each struck tire took its 1 damage once");
  assert.equal(b.system.armor.underbody.value,underbody-6,"the underbody took its 6 damage once");
});
test("a failed queue-shift save during contact damage keeps its private diagnostic out of the public message",async()=>{
  const {b,move}=await crossingRun("mine");
  const set=game.settings.set;let failed=false;
  game.settings.set=async(scope,key,value)=>{
    if(!failed&&value?.resolvedHits>=1){failed=true;for(const entry of game.journal)entry.update=async()=>{throw new Error("hit store refused for Crew Bob");};/* the stop detail cannot be stored either */throw new Error("shift save lost for Crew Bob");}
    return set(scope,key,value);
  };
  const error=await move().then(()=>null,caught=>caught);game.settings.set=set;
  assert.match(error.message,/shift save lost for Crew Bob/,"the GM's notice keeps the reason");
  assert.ok(error.publicMessage,"a sanitized public message is set");assert.doesNotMatch(error.publicMessage,/Crew Bob|shift save|hit store refused/);
  assert.match(error.publicMessage,/the mine damage was interrupted; the rest of it resolves at phase end\. Hit .* stopped; the GM has the reason/);
  assert.equal(scene.drawings.length,0);assert.ok(saved.pending.some(hit=>hit.actorUuid===b.uuid&&hit.mine));
});
for(const preset of ["mine","dualMine"])test(`a gone-off ${preset} counter whose removal failed stays spent in a new encounter`,async()=>{
  const {u,drawing,move}=await crossingRun(preset);
  const remove=scene.deleteEmbeddedDocuments;scene.deleteEmbeddedDocuments=async()=>{throw new Error("socket lost");};const gm=gmNotices();
  const report=await move();scene.deleteEmbeddedDocuments=remove;u.y=-3000;
  assert.match(report,/the mine counter could not be removed; it is recorded as gone off, and the GM removes it \(the GM has the reason\)/);assert.doesNotMatch(report,/socket lost/,"the reason stays out of the public report");assert.ok(gm.some(text=>/could not be removed \(socket lost\)/.test(text)),"the GM's notice has the reason");
  assert.equal(scene.drawings.length,1);assert.equal(drawing.getFlag("ballistic-asphalt","spentMine"),true,"the counter itself is flagged spent");
  // A new encounter records nothing as gone off; the flag alone keeps the counter spent.
  saved.detonatedMines=[];saved.pending=[];
  const q=driver("Second"),c=vehicle("Second car",q);game.actors.push(q,c);const v=token(c,0,600,0);saved.participants.push(c.uuid);nextTurn();forceTrigger();c.system.speed=10;
  const tires=JSON.stringify(c.system.tires),armor=c.system.armor.underbody.value,crossed=await command("move",c,{tokenUuid:v.uuid,kind:"straight",distance:1});
  assert.doesNotMatch(crossed,/detonated|mines/);assert.equal(c.system.armor.underbody.value,armor);assert.equal(JSON.stringify(c.system.tires),tires);
});
// The detonation's write lands, then every read of the stored encounter fails until released: the save's outcome is unknown.
function unreadableAfterDetonation() {
  const {set,get}=game.settings;let unreadable=false;
  game.settings.set=async(scope,key,value)=>{const result=await set(scope,key,value);if(value?.detonatedMines?.length)unreadable=true;return result;};
  game.settings.get=(scope,key)=>{if(unreadable&&key!=="carriedObstacles")throw new Error("socket lost reading");return get(scope,key);};
  return ()=>Object.assign(game.settings,{set,get});
}
for(const preset of ["mine","dualMine"])test(`a ${preset} contact detonation whose save cannot be read back stays inert until the GM reconciles; no double trigger, no lost damage`,async()=>{
  const {b,u,drawing,move}=await crossingRun(preset),tires=b.system.tires.map(tire=>tire.value),underbody=b.system.armor.underbody.value;
  const release=unreadableAfterDetonation();const error=await move().then(()=>null,caught=>caught);release();
  assert.match(error.message,/the mines' detonation save could not be read back \(.*socket lost reading.*\)\. The counter is marked spent, so it cannot go off again for now/);
  assert.match(error.publicMessage,/whether the mines went off could not be confirmed; the field stays inert until the GM checks it/);assert.doesNotMatch(error.publicMessage,/socket lost/);
  assert.equal(scene.drawings.length,1,"the counter is left for the GM");assert.equal(drawing.getFlag("ballistic-asphalt","spentMine"),true,"never taken as not saved");
  assert.deepEqual(saved.detonatedMines,[mineFieldKey(scene,drawing)],"the record did land");
  // Another vehicle crossing it sets nothing off.
  u.y=-3000;const q=driver("Second"),c=vehicle("Second car",q);game.actors.push(q,c);const v=token(c,0,600,0);saved.participants.push(c.uuid);c.system.speed=10;
  const armor=c.system.armor.underbody.value,crossed=await command("move",c,{tokenUuid:v.uuid,kind:"straight",distance:1});
  assert.doesNotMatch(crossed,/detonated/);assert.equal(c.system.armor.underbody.value,armor);
  // The queued hits resolve once at phase end.
  await command("next");
  assert.equal(saved.pending.length,0);assert.ok(b.system.tires.some((tire,index)=>tire.value===tires[index]-1));
  assert.ok(b.system.tires.every((tire,index)=>tire.value>=tires[index]-1),"each struck tire took its 1 damage once");
  assert.equal(b.system.armor.underbody.value,underbody-6,"the underbody took its 6 damage once");
});
test("a remote detonation whose save cannot be read back stays inert until the GM reconciles; no double trigger, no lost damage",async()=>{
  const {p,a,drawing}=await laid();
  const q=driver("Victim"),b=vehicle("Victim car",q);game.actors.push(q,b);token(b,0,450,0);saved.participants.push(b.uuid);
  nextTurn();const underbody=b.system.armor.underbody.value;
  const release=unreadableAfterDetonation();const error=await command("detonateMines",a,{fieldId:drawing.id,person:p.id}).then(()=>null,caught=>caught);release();
  assert.match(error.message,/The detonation's save could not be read back \(.*socket lost reading.*\); the firing action stays used\. The counter is marked spent/);
  assert.match(error.publicMessage,/Whether the mines went off could not be confirmed/);assert.doesNotMatch(error.publicMessage,/socket lost/);
  assert.equal(scene.drawings.length,1);assert.equal(drawing.getFlag("ballistic-asphalt","spentMine"),true);
  assert.deepEqual(saved.detonatedMines,[mineFieldKey(scene,drawing)]);
  const queued=saved.pending.filter(hit=>hit.actorUuid===b.uuid&&hit.side==="underbody").reduce((sum,hit)=>sum+hit.amount,0);assert.ok(queued>0);
  // A second firing next turn is refused: the field never goes off twice.
  nextTurn();await assert.rejects(command("detonateMines",a,{fieldId:drawing.id,person:p.id}),/already gone off/);
  await command("next");
  assert.equal(saved.pending.length,0);assert.equal(b.system.armor.underbody.value,Math.max(0,underbody-queued),"the queued underbody damage applied once");
});
