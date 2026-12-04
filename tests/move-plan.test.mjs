// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {planVehicleMove} from "../module/rules/move-plan.mjs";
import {movementFixture} from "../experiments/architecture/movement-fixture.mjs";
import {prepareVehicleMove,previewMove,clearPreview,registerGameplay,phaseKey} from "../module/services/gameplay.mjs";
import {resetGameplay,driver,vehicle,token,command,scene,saved,hooks,gm,owner,observer} from "./support/gameplay-fixture.mjs";
import {worldSnapshot} from "./support/architecture-capture.mjs";
beforeEach(resetGameplay);
const freeze=value=>{if(value&&typeof value==="object"){for(const entry of Object.values(value))freeze(entry);Object.freeze(value);}return value;};
test("extracted movement planning replays frozen public geometry without mutating input",()=>{
  const fixture=freeze(movementFixture()),before=JSON.stringify(fixture);
  const first=planVehicleMove(fixture.snapshot,fixture.payload);assert.deepEqual(planVehicleMove(fixture.snapshot,fixture.payload),first);
  assert.equal(JSON.stringify(fixture),before);assert.equal(first.spent.spent,1);assert.equal(first.spent.allowance,2);assert.equal(first.preview.rotation,15);assert.equal(first.profile,"legacy-alpha-unverified");
});
test("shared planner rejects movement order, spent budgets and counter contacts",()=>{
  const {snapshot,payload}=movementFixture();
  assert.throws(()=>planVehicleMove({...snapshot,participants:[{name:"Faster car",speed:65,remaining:1}]},payload),/Faster car has movement/);
  assert.throws(()=>planVehicleMove({...snapshot,local:{...snapshot.local,spent:2}},payload),/insufficient movement/);
  assert.throws(()=>planVehicleMove({...snapshot,obstacles:[{name:"Contact",...snapshot.geometry}]},payload),/contacts Contact/);
});
async function fixture() {
  const pilot=driver("Pilot"),car=vehicle("Car",pilot);game.actors.push(pilot,car);car.system.speed=10;const counter=token(car,0,400,0);canvas.scene=scene;await command("start");
  return {car,counter,payload:{tokenUuid:counter.uuid,phase:phaseKey(saved),kind:"straight",distance:1}};
}
test("the live adapter's shared plan predicts exactly the committed pose and budget",async()=>{
  const {car,counter,payload}=await fixture(),before=worldSnapshot(),plan=await prepareVehicleMove(car,payload,gm);
  assert.deepEqual(worldSnapshot(),before);await command("move",car,payload);
  assert.equal(counter.x,plan.preview.x*100-counter.width*50);assert.equal(counter.y,plan.preview.y*100-counter.height*50);assert.equal(car.system.turnState.spent,plan.spent.spent);
});

test("owner preparation admits the shared move while an observer rejects before Token lookup or writes",async()=>{
  const {car,payload}=await fixture(),before=worldSnapshot(),resolveUuid=fromUuid;
  const accepted=await prepareVehicleMove(car,payload,owner);assert.equal(accepted.spent.spent,1);
  let lookups=0;globalThis.fromUuid=async uuid=>{lookups++;return resolveUuid(uuid);};
  await assert.rejects(prepareVehicleMove(car,payload,observer),/permission|own|control/i);
  assert.equal(lookups,0);assert.deepEqual(worldSnapshot(),before);
});
test("an illegal or stale preview rejects without drawing or mutating documents",async()=>{
  const {car,payload}=await fixture(),before=worldSnapshot();let drawn=0;
  globalThis.PIXI={Graphics:class{constructor(){drawn++;}}};
  await assert.rejects(previewMove(car,{...payload,distance:2}),/insufficient movement/);
  await assert.rejects(previewMove(car,{...payload,phase:"old"}),/earlier phase/);assert.equal(drawn,0);assert.deepEqual(worldSnapshot(),before);
});
test("document and phase changes invalidate a canvas preview",async()=>{
  registerGameplay();let destroyed=0;game.ballisticAsphalt.preview={destroy:()=>destroyed++};hooks.updateToken();assert.equal(destroyed,1);assert.equal(game.ballisticAsphalt.preview,null);
});
test("concurrent preview calls leave only the latest graphic and no unreachable outline",async()=>{
  const {car,payload}=await fixture(),graphics=[];
  globalThis.PIXI={Graphics:class{constructor(){this.destroyed=false;graphics.push(this);}lineStyle(){}beginFill(){}drawPolygon(){}endFill(){}destroy(){this.destroyed=true;}}};canvas.controls={addChild:()=>{}};
  const outcomes=await Promise.allSettled([previewMove(car,payload),previewMove(car,payload)]);
  assert.equal(outcomes.filter(value=>value.status==="fulfilled").length,1);assert.equal(graphics.length,1);clearPreview();assert(graphics.every(value=>value.destroyed));
});
test("an invalidation while preview preparation is waiting prevents a late stale drawing",async()=>{
  const {car,counter,payload}=await fixture();registerGameplay();let release,started;const ready=new Promise(resolve=>{started=resolve;}),gate=new Promise(resolve=>{release=resolve;}),resolveUuid=fromUuid;
  globalThis.fromUuid=async uuid=>{if(uuid===counter.uuid){started();await gate;}return resolveUuid(uuid);};
  let drawn=0;globalThis.PIXI={Graphics:class{constructor(){drawn++;}}};const pending=previewMove(car,payload);await ready;hooks.updateToken();release();
  await assert.rejects(pending,/superseded|scene changed/);assert.equal(drawn,0);
});
