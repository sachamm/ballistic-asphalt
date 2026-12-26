// SPDX-License-Identifier: GPL-3.0-only
// A vehicle and the field it has just laid (issue #27; Sacha, December 25, 2026; Compendium, second edition, 1990,
// p. 85). The fixture's dice show 3; 100 px are one inch.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {LAYER_CLEAR_MOUNTS,laidClearRecord,layerSpared} from "../module/rules/hazards.mjs";
import {FLAME_CLOUD} from "../module/rules/flame-clouds.mjs";
import {publicationSettingKey} from "../module/rules/publications.mjs";
import {encounter} from "../module/services/gameplay.mjs";
import {resetGameplay,scene,driver,vehicle,token,command} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);

const ID="ballistic-asphalt",BOOK="compendium-2e-1990";
const allow=()=>{const get=game.settings.get;game.settings.get=(scope,key)=>key===publicationSettingKey(BOOK)?true:get(scope,key);};
const armorOf=a=>Object.values(a.system.armor).map(face=>face.value);
const tiresOf=a=>a.system.tires.map(tire=>tire.value);

test("a field laid from the rear or a side names its layer; one from the front, top or underbody does not",()=>{
  assert.deepEqual(LAYER_CLEAR_MOUNTS,["rear","left","right"]);
  assert.deepEqual(["rear","left","right"].map(mount=>laidClearRecord("flameCloud",mount,"Actor.a")),[{laidBy:"Actor.a"},{laidBy:"Actor.a"},{laidBy:"Actor.a"}]);
  assert.deepEqual(["front","top","underbody","turret",undefined].map(mount=>laidClearRecord("flameCloud",mount,"Actor.a")),[{},{},{},{},{}]);
  // Mines and spikes keep their own record of the layer.
  assert.deepEqual(["mine","improvedMine","spikes"].map(kind=>laidClearRecord(kind,"rear","Actor.a")),[{},{},{}]);
  assert.deepEqual([laidClearRecord("oil","rear",""),laidClearRecord("oil","rear",undefined)],[{},{}]);
  assert.deepEqual([layerSpared({laidBy:"Actor.a"},"Actor.a"),layerSpared({laidBy:"Actor.a"},"Actor.b"),layerSpared({laidBy:""},""),layerSpared({},"Actor.a"),layerSpared(undefined,"Actor.a"),layerSpared({laidBy:"Actor.a"},undefined)],[true,false,false,false,false,false]);
});

// Car A at x 0-50, y 400-500 lays `preset` from `mount`. Car B, when asked for, is parked touching the far end of a
// rear-laid cloud (y 600).
async function laid(preset,{mount=null,other=false}={}) {
  allow();
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);const t=token(a,0,400,0);canvas.scene=scene;
  let b=null;if(other){const q=driver("Other");b=vehicle("B",q);game.actors.push(q,b);token(b,0,600,0);}
  await command("build",a);if(b)await command("build",b);
  await command("preset",a,{preset});const item=a.items.at(-1);if(mount)item.system.mount=mount;
  await command("start");
  if(b&&!encounter().participants.includes(b.uuid))encounter().participants.push(b.uuid);
  const report=String(await command("attack",a,{tokenUuid:t.uuid,itemId:item.id,person:p.id}));
  const drawing=scene.drawings.at(-1);
  return {a,b,t,p,report,drawing,flag:()=>drawing.getFlag(ID,"hazard"),next:async(count=1)=>{let last="";for(let i=0;i<count;i++)last=String(await command("next"));return last;}};
}

test("in play a parked car is not burned by the flame cloud it laid behind itself; a car touching the cloud is",async()=>{
  const f=await laid("flameCloud",{other:true});
  assert.equal(f.flag().laidBy,f.a.uuid);
  const before=[armorOf(f.a),tiresOf(f.a)],others=armorOf(f.b);
  await f.next(6);
  assert.equal(f.flag().kind,FLAME_CLOUD);
  assert.deepEqual([armorOf(f.a),tiresOf(f.a)],before);
  assert.equal(f.flag().laidBy,f.a.uuid,"it has not been clear of the cloud");
  assert.notDeepEqual(armorOf(f.b),others,"the other car burns");
});

test("in play the layer is burned once it has driven clear of its cloud and come back into it",async()=>{
  const f=await laid("flameCloud");
  await f.next();
  f.a.system.speed=100;f.a.system.handling=9;
  await command("move",f.a,{tokenUuid:f.t.uuid,kind:"straight",distance:1});
  assert.equal(f.flag().laidBy,"","clear of the cloud: the protection is over");
  const before=armorOf(f.a);
  // Back where it was, touching the cloud again.
  f.a.system.speed=0;f.t.y=400;
  await f.next();
  assert.notDeepEqual(armorOf(f.a),before);
});

test("in play a cloud dropped under the car burns it: the underbody is no clear mount",async()=>{
  const f=await laid("flameCloudDischarger",{mount:"underbody"});
  assert.equal(f.flag().laidBy,undefined);
  const before=armorOf(f.a);
  await f.next(3);
  assert.notDeepEqual(armorOf(f.a),before);
});

test("in play burning oil laid behind a parked car does not burn its underbody",async()=>{
  const f=await laid("burningOil");
  assert.equal(f.flag().laidBy,f.a.uuid);
  const before=[armorOf(f.a),tiresOf(f.a)];
  await f.next(6);
  assert.deepEqual([armorOf(f.a),tiresOf(f.a)],before);
});

test("in play mines keep their own record of the layer",async()=>{
  const f=await laid("mine");
  assert.equal(f.flag().laidBy,undefined);
  assert.deepEqual(f.flag().checked,[f.a.uuid]);
});

test("in play the layer of a bursting smoke cloud is spared its burst while it has not been clear of it",async()=>{
  const f=await laid("cloudBomb",{other:true});
  assert.match(f.report,/the charge mixes/);
  assert.equal(f.flag().laidBy,f.a.uuid);
  const before=armorOf(f.a),others=armorOf(f.b);
  await f.next(4);
  assert.deepEqual(armorOf(f.a),before);
  assert.notDeepEqual(armorOf(f.b),others,"the other car is in the burst");
});

test("in play a car found inside its own burning cloud, never having been clear of it, is burned and loses its protection",async()=>{
  const f=await laid("flameCloud");
  await f.next();
  const before=armorOf(f.a);
  // Half a counter's length back into the cloud.
  f.t.y=450;
  await f.next();
  assert.notDeepEqual(armorOf(f.a),before);
  assert.equal(f.flag().laidBy,"");
});

test("in play reversing into its own burning cloud is driving into it: a hazard and the burn, at once",async()=>{
  const f=await laid("flameCloud");
  await f.next();
  const before=armorOf(f.a);
  f.a.system.speed=-15;f.a.system.handling=9;
  let report="";
  for(let tries=0;tries<6&&!report;tries++) {
    try{report=String(await command("move",f.a,{tokenUuid:f.t.uuid,kind:"straight",distance:0.5}));}
    catch(error){if(!/movement/.test(error.message))throw error;await f.next();}
  }
  assert.match(report,/flame cloud: direct contact/);
  assert.notDeepEqual(armorOf(f.a),before);
  assert.equal(f.flag().laidBy,"");
});

test("in play a moving car that lays a cloud from its side runs along the cloud's edge unharmed, then is clear of it",async()=>{
  allow();
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);const t=token(a,300,400,0);canvas.scene=scene;
  await command("build",a);await command("preset",a,{preset:"flameCloud"});const item=a.items.at(-1);item.system.mount="left";
  await command("start");
  a.system.speed=50;a.system.handling=9;
  await command("move",a,{tokenUuid:t.uuid,kind:"straight",distance:1});
  await command("attack",a,{tokenUuid:t.uuid,itemId:item.id,person:p.id});
  const drawing=scene.drawings.at(-1),flag=()=>drawing.getFlag(ID,"hazard"),before=armorOf(a);
  assert.equal(flag().laidBy,a.uuid);
  // Phase by phase along the cloud's edge and past its end; the cloud is alight from the second phase.
  for(let phase=0;phase<3;phase++){await command("next");try{await command("move",a,{tokenUuid:t.uuid,kind:"straight",distance:1});}catch(error){if(!/movement/.test(error.message))throw error;}}
  assert.deepEqual(armorOf(a),before);
  assert.equal(flag().laidBy,"","past the cloud's end: clear of it");
});

test("in play oil laid behind a car does not make its next bend harder while it lies flush against the oil",async()=>{
  const f=await laid("oil");
  assert.equal(f.flag().laidBy,f.a.uuid);
  await f.next();
  f.a.system.speed=50;f.a.system.handling=9;
  let moved=false;
  for(let tries=0;tries<6&&!moved;tries++) {
    try{await command("move",f.a,{tokenUuid:f.t.uuid,kind:"bend",angle:15,distance:1});moved=true;}
    catch(error){if(!/movement/.test(error.message))throw error;await f.next();}
  }
  assert.ok(moved);
  assert.equal(f.a.system.handling,8,"the bend's own difficulty of 1, with nothing added for the oil");
});

test("in play a car in its own burning cloud whose release cannot be saved is burned once, not again each phase",async()=>{
  const f=await laid("flameCloud");
  await f.next();
  // Half a counter's length back into the cloud; the write that ends the protection is refused.
  f.t.y=450;
  const setFlag=f.drawing.setFlag.bind(f.drawing);
  f.drawing.setFlag=async(scope,key,value)=>{if(key==="hazard"&&value?.laidBy==="")throw new Error("refused");return setFlag(scope,key,value);};
  const before=armorOf(f.a);
  await f.next();
  const burned=armorOf(f.a);
  assert.notDeepEqual(burned,before);
  assert.equal(f.flag().laidBy,f.a.uuid,"the release was not saved");
  await f.next(2);
  assert.deepEqual(armorOf(f.a),burned,"inside the five phases of the recorded burn");
});
