// SPDX-License-Identifier: GPL-3.0-only
// The practice duel (UI/UX Workbench spec §7.5, #963): made once, owned by the chosen players, repaired, and removed when it fails.
import {test,beforeEach,afterEach} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {resetGameplay,driver,vehicle,gm,owner} from "./support/gameplay-fixture.mjs";
import {execute} from "../module/services/gameplay.mjs";
import {practiceState} from "../module/services/practice.mjs";
import {practiceArena} from "../module/sheets/view-models/practice-vm.mjs";

const saved={Actor:globalThis.Actor,Scene:globalThis.Scene};let scenes,removed,failAt;
beforeEach(()=>{
  resetGameplay();scenes=[];scenes.get=id=>scenes.find(scene=>scene.id===id);game.scenes=scenes;removed=[];failAt="";
  const track=(document,data)=>{
    Object.assign(document,{flags:data.flags,ownership:data.ownership,delete:async()=>{if(failAt==="cleanup"&&document.name==="Amber pilot")throw new Error("locked");removed.push(document.name);const index=game.actors.indexOf(document);if(index>=0)game.actors.splice(index,1);}});
    game.actors.push(document);return document;
  };
  globalThis.Actor={createDocuments:async rows=>rows.map(data=>track(driver(data.name),data)),
    create:async data=>{
      const car=track(vehicle(data.name,{id:data.system.crew[0].actorId}),data);
      for(const [side,armor] of Object.entries(data.system.armor))Object.assign(car.system.armor[side],armor);
      car.system.ownerDriverId=data.system.ownerDriverId;
      car.getTokenDocument=async row=>({toObject:()=>({...row,actorId:car.id})});return car;
    }};
  globalThis.Scene={create:async data=>{
    const scene={id:`s${scenes.length+1}`,...data,tokens:{contents:[]},active:false,createEmbeddedDocuments:async(type,rows)=>{if(failAt)throw new Error("disk full");scene.tokens.contents.push(...rows);},activate:async()=>{scene.active=true;},delete:async()=>{removed.push(scene.name);scenes.splice(scenes.indexOf(scene),1);}};
    scenes.push(scene);return scene;
  }};
});
afterEach(()=>{for(const [key,value] of Object.entries(saved))if(value===undefined)delete globalThis[key];else globalThis[key]=value;});
const make=(payload={})=>execute({action:"practice",payload},gm);

test("a repeated request finds the duel it made, and a player can own a side",async()=>{
  game.users.get=id=>[gm,owner].find(user=>user.id===id);
  const payload={operationId:"practice-0001",owners:["",owner.id]};
  assert.match(await make(payload),/Created the practice arena/);assert.match(await make(payload),/already created/);
  assert.equal(scenes.length,1);assert.equal(game.actors.length,4);
  for(const car of game.actors.filter(actor=>actor.type==="vehicle"))assert.equal(game.actors.find(actor=>actor.id===car.system.ownerDriverId)?.name,`${car.name.split(" ")[0]} pilot`);
  for(const actor of game.actors)assert.deepEqual(actor.ownership,actor.name.startsWith("Slate")?{default:0,[owner.id]:3}:undefined,actor.name);
  await assert.rejects(make({operationId:"practice-0002",owners:[gm.id,""]}),/Choose a player for the Amber side/);
  await assert.rejects(execute({action:"practice",payload:{}},owner),/GM/);assert.equal(game.actors.length,4);
});

test("a duel that fails part-way removes what it made, or names what it could not",async()=>{
  failAt="tokens";await assert.rejects(make(),/disk full\. Nothing was left behind/);
  assert.equal(game.actors.length,0);assert.equal(scenes.length,0);assert.equal(removed.length,5);
  failAt="cleanup";await assert.rejects(make(),/Delete these records by hand: Amber pilot\./);assert.deepEqual(Array.from(game.actors,actor=>actor.name),["Amber pilot"]);
});

test("a missing counter is put back once; a deleted vehicle is not replaced",async()=>{
  await make();const [scene]=scenes,restore=()=>execute({action:"restorePractice",payload:{sceneId:scene.id}},gm);
  assert.match(await restore(),/every counter is in place/);
  const lost=scene.tokens.contents.pop();assert.deepEqual(practiceState(scene).missing.map(car=>car.id),[lost.actorId]);
  assert.match(await restore(),/Slate runner back in place/);assert.equal(scene.tokens.contents.length,2);assert.equal(scene.tokens.contents[1].y,lost.y);
  await game.actors.find(actor=>actor.name==="Slate runner").delete();assert.equal(practiceState(scene).lost,1);
  await assert.rejects(execute({action:"restorePractice",payload:{sceneId:"none"}},gm),/Choose a practice arena/);
});

test("the arena can start only when it is on view, whole and accepted by the encounter launcher",()=>{
  const strings=JSON.parse(readFileSync(new URL("../lang/en.json",import.meta.url),"utf8"));
  const t=(key,data={})=>key.split(".").reduce((at,part)=>at[part],strings).replace(/\{(\w+)\}/g,(match,name)=>data[name]);
  const base={t,scene:{id:"s",name:"Arena"},viewed:true,launcher:{canStart:true,refusals:[]}},view=extra=>practiceArena({...base,...extra});
  assert.equal(practiceArena({t,scene:null}),null);assert.equal(view().canStart,true);assert.deepEqual(view().notes,[]);
  for(const extra of [{viewed:false,launcher:null},{missing:["Slate"]},{lost:1},{running:true},{launcher:{canStart:false,refusals:[{text:"No."}]}}]){const arena=view(extra);assert.equal(arena.canStart,false);assert.ok(arena.reason);}
  assert.equal(view({missing:["Slate"]}).mayRestore,true);assert.equal(view({missing:["Slate"],running:true}).mayRestore,false);
});

test("the window shares the encounter launcher's checks, so a vehicle that doesn't match its build isn't called ready",async()=>{
  class Base {static DEFAULT_OPTIONS={};rendered=true;}
  const before={foundry:globalThis.foundry,canvas:globalThis.canvas};
  globalThis.foundry={...before.foundry,applications:{api:{ApplicationV2:Base,HandlebarsApplicationMixin:Class=>Class}}};
  try {
    await make();const [scene]=scenes;game.user=gm;game.i18n={localize:key=>key,format:(key,data)=>`${key} ${JSON.stringify(data)}`};
    for(const token of scene.tokens.contents)token.actor=game.actors.find(actor=>actor.id===token.actorId);
    globalThis.canvas={...before.canvas,scene};
    const {PracticeSetup}=await import("../module/sheets/practice-setup.mjs"),app=new PracticeSetup();
    const ready=app._arena();assert.deepEqual(ready.notes,[]);assert.equal(ready.canStart,true);
    const car=scene.tokens.contents[0].actor;car.system.armorTypes={...car.system.armorTypes,body:car.system.armorTypes?.body==="fireproof"?"ablative":"fireproof"};
    const blocked=app._arena();assert.equal(blocked.canStart,false);assert.ok(blocked.notes.some(note=>note.startsWith(car.name)),blocked.notes.join());
  } finally {for(const [key,value] of Object.entries(before))if(value===undefined)delete globalThis[key];else globalThis[key]=value;}
});
