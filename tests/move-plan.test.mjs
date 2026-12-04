// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {planVehicleMove} from "../module/rules/move-plan.mjs";
import {movementFixture} from "../experiments/architecture/movement-fixture.mjs";
import {prepareVehicleMove,previewMove,clearPreview,movementPreviewFeedback,registerGameplay,phaseKey} from "../module/services/gameplay.mjs";
import {resetGameplay,driver,vehicle,token,command,scene,saved,hooks,gm,owner,observer,documents} from "./support/gameplay-fixture.mjs";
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

const rejectedMoves=[
  ["budget",f=>({...f.payload,distance:2}),/insufficient movement/],
  ["unknown maneuver",f=>({...f.payload,kind:"future-move"}),/maneuver/],
  ["zero bend",f=>({...f.payload,kind:"bend",angle:0}),/Bends require/],
  ["unowned token",f=>{f.counter.testUserPermission=()=>false;return f.payload;},/owned scene token/],
  ["movement order",f=>{const p=driver("Other pilot"),other=vehicle("Other car",p);game.actors.push(p,other);other.system.speed=20;saved.participants.push(other.uuid);token(other,800,800,0);return f.payload;},/movement to resolve first/],
  ["contact",f=>{const p=driver("Other pilot"),other=vehicle("Other car",p);game.actors.push(p,other);token(other,0,300,0);return f.payload;},/contacts/],
  ["unavailable driver",f=>{game.actors.find(a=>a.type==="driver").system.health.value=1;return {...f.payload,kind:"bend",angle:15};},/driverless/],
  ["missing wheels",f=>{f.car.system.tires=["front-left","front-right"].map(corner=>({corner,value:0,max:9,wheelLost:true,missing:true}));return {...f.payload,kind:"bend",angle:15};},/Missing wheels/],
  ["pending special",f=>{Object.assign(f.car.system.turnState,{phase:phaseKey(saved),spent:0,special:{kind:"t-stop"}});return f.payload;},/pending special maneuver/],
  ["pending crash",f=>{Object.assign(f.car.system.turnState,{phase:phaseKey(saved),spent:0,crash:{kind:"roll"}});return f.payload;},/pending crash/],
  ["maneuver slot",f=>{Object.assign(f.car.system.turnState,{phase:phaseKey(saved),spent:0,maneuvered:true});return {...f.payload,kind:"bend",angle:15};},/one maneuver/]
];
for(const [label,prepare,pattern]of rejectedMoves)test(`rejected ${label} move cannot refresh stale handling or spend dice/resources`,async()=>{
  const f=await fixture(),payload=prepare(f);f.car.system.equipmentHandling=-1;
  const before=worldSnapshot(),BaseRoll=Roll;let attempts=0,rolls=0;
  for(const d of new Set(documents.values()))d.update=async()=>{attempts++;throw Error("Unexpected movement update");};
  game.settings.set=async()=>{attempts++;throw Error("Unexpected setting update");};globalThis.Roll=class{constructor(){rolls++;throw Error("Unexpected movement die");}};
  try{await assert.rejects(command("move",f.car,payload),pattern);assert.equal(attempts,0);assert.equal(rolls,0);assert.deepEqual(worldSnapshot(),before);}finally{globalThis.Roll=BaseRoll;}
});

test("an admitted move still refreshes stale handling and commits the shared plan",async()=>{
  const {car,counter,payload}=await fixture();car.system.equipmentHandling=-1;const oldClass=car.system.handlingClass,plan=await prepareVehicleMove(car,payload,gm);
  await command("move",car,payload);assert.equal(car.system.equipmentHandling,0);assert.equal(car.system.handlingClass,oldClass+1);assert.equal(counter.x,plan.preview.x*100-counter.width*50);assert.equal(counter.y,plan.preview.y*100-counter.height*50);assert.equal(car.system.turnState.spent,plan.spent.spent);
});

test("a budget change during derived refresh cannot commit the earlier admitted move",async()=>{
  const {car,counter,payload}=await fixture();car.system.equipmentHandling=-1;const update=car.update.bind(car),before={x:counter.x,y:counter.y,rotation:counter.rotation};let refreshes=0;
  car.update=async patch=>{const result=await update(patch);if(Object.hasOwn(patch,"system.equipmentHandling")){refreshes++;Object.assign(car.system.turnState,{phase:phaseKey(saved),spent:1});}return result;};
  await assert.rejects(command("move",car,payload),/insufficient movement/);assert.equal(refreshes,1);assert.equal(car.system.turnState.spent,1);assert.deepEqual({x:counter.x,y:counter.y,rotation:counter.rotation},before);assert.equal(saved.movementStarted,false);
});

test("movement geometry uses saved Token source rather than interpolated display properties",async()=>{
  const {car,counter,payload}=await fixture(),source={x:counter.x,y:counter.y,width:counter.width,height:counter.height,rotation:counter.rotation};counter.toObject=()=>structuredClone(source);
  Object.assign(counter,{x:800,y:800,rotation:90,width:1,height:2});
  const plan=await prepareVehicleMove(car,payload,gm);assert.deepEqual(plan.geometry.pose,{x:0.25,y:4.5,rotation:0});assert.equal(plan.geometry.width,0.5);assert.equal(plan.geometry.length,1);assert.deepEqual(plan.preview,{x:0.25,y:3.5,rotation:0});
  await command("move",car,payload);assert.equal(counter.x,0);assert.equal(counter.y,300);assert.equal(counter.rotation,0);
});

test("an obstacle already saved in the path rejects even while its display position is elsewhere",async()=>{
  const {car,payload}=await fixture(),p=driver("Other pilot"),other=vehicle("Other car",p);game.actors.push(p,other);const obstacle=token(other,800,800,0);
  obstacle.toObject=()=>({x:0,y:300,width:0.5,height:1,rotation:0});const before=worldSnapshot();
  await assert.rejects(prepareVehicleMove(car,payload,gm),/contacts/);assert.deepEqual(worldSnapshot(),before);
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
for(const event of ["updateToken","controlToken"])test(`a ${event} invalidation during preparation prevents a late stale drawing`,async()=>{
  const {car,counter,payload}=await fixture();registerGameplay();let release,started;const ready=new Promise(resolve=>{started=resolve;}),gate=new Promise(resolve=>{release=resolve;}),resolveUuid=fromUuid;
  globalThis.fromUuid=async uuid=>{if(uuid===counter.uuid){started();await gate;}return resolveUuid(uuid);};
  let drawn=0;globalThis.PIXI={Graphics:class{constructor(){drawn++;}}};const pending=previewMove(car,payload);await ready;hooks[event]();release();
  await assert.rejects(pending,/superseded|scene changed/);assert.equal(drawn,0);assert.equal(movementPreviewFeedback(car.uuid).status,"invalidated");
});

function previewGraphics() {
  const graphics=[];
  globalThis.PIXI={Graphics:class{constructor(){this.destroyed=false;graphics.push(this);}lineStyle(){}beginFill(){}drawPolygon(){}endFill(){}destroy(){this.destroyed=true;}}};canvas.controls={addChild:()=>{}};return graphics;
}
test("text feedback shares the exact graphic result, uses no dice or writes, and is scoped to token and origin",async()=>{
  const {car,counter,payload}=await fixture(),before=worldSnapshot();previewGraphics();
  const previousRoll=Roll;globalThis.Roll=class{constructor(){throw new Error("A preview must not roll dice");}};
  try{
    const pose=await previewMove(car,payload,gm,{origin:"sheet-a"}),feedback=movementPreviewFeedback(car.uuid,{tokenUuid:counter.uuid,origin:"sheet-a"});
    assert.deepEqual(feedback.pose,pose);assert.equal(feedback.spent,1);assert.equal(feedback.allowance,1);assert.equal(feedback.difficulty,0);assert.equal(feedback.sceneId,scene.id);assert(Object.isFrozen(feedback));assert(Object.isFrozen(feedback.pose));
    assert.equal(movementPreviewFeedback(car.uuid,{tokenUuid:"other",origin:"sheet-a"}),null);assert.equal(movementPreviewFeedback(car.uuid,{tokenUuid:counter.uuid,origin:"other-sheet"}),null);assert.deepEqual(worldSnapshot(),before);
  }finally{globalThis.Roll=previousRoll;}
});
for(const kind of ["order","contact"])test(`preview ${kind} rejection omits private participant/token names`,async()=>{
  const {car,payload}=await fixture(),p=driver("Secret pilot"),other=vehicle("Private actor name",p);game.actors.push(p,other);token(other,kind==="contact"?0:800,kind==="contact"?300:800,0);saved.participants.push(other.uuid);other.system.speed=kind==="order"?20:0;
  const before=worldSnapshot();previewGraphics();
  await assert.rejects(previewMove(car,payload,gm,{origin:"privacy"}));
  const feedback=movementPreviewFeedback(car.uuid);assert.equal(feedback.status,"rejected");assert.equal(feedback.message,kind==="order"?"Another participant must finish moving first.":"Movement contacts another vehicle. Resolve the collision first.");assert.deepEqual(worldSnapshot(),before);
});
test("clearing or closing an unrelated origin cannot destroy the newest preview",async()=>{
  const {car,payload}=await fixture(),graphics=previewGraphics();await previewMove(car,payload,gm,{origin:"newer-sheet"});
  clearPreview("Closed older sheet",{origin:"older-sheet"});assert.equal(graphics[0].destroyed,false);assert.equal(movementPreviewFeedback(car.uuid).status,"ready");
  clearPreview("Preview cleared.",{origin:"newer-sheet",status:"cleared"});assert.equal(graphics[0].destroyed,true);assert.equal(movementPreviewFeedback(car.uuid).status,"cleared");
});
test("explicit global clear removes a preview regardless of its origin",async()=>{
  const {car,payload}=await fixture(),graphics=previewGraphics();await previewMove(car,payload,gm,{origin:"another-sheet"});
  clearPreview("Preview cleared. No movement committed.",{status:"cleared"});assert.equal(graphics[0].destroyed,true);assert.equal(movementPreviewFeedback(car.uuid).status,"cleared");
});
test("changing the controlled source token invalidates the graphic and ready feedback",async()=>{
  const {car,payload}=await fixture(),graphics=previewGraphics();registerGameplay();await previewMove(car,payload,gm,{origin:"source-sheet"});
  hooks.controlToken();assert.equal(graphics[0].destroyed,true);assert.equal(movementPreviewFeedback(car.uuid).status,"invalidated");assert.equal(movementPreviewFeedback(car.uuid).pose,undefined);
});
test("a late superseded preparation cannot overwrite the newer preview feedback",async()=>{
  const {car,counter,payload}=await fixture(),graphics=previewGraphics();let release,started;const ready=new Promise(resolve=>{started=resolve;}),gate=new Promise(resolve=>{release=resolve;}),resolveUuid=fromUuid;let first=true;
  globalThis.fromUuid=async uuid=>{if(uuid===counter.uuid&&first){first=false;started();await gate;}return resolveUuid(uuid);};
  const old=previewMove(car,payload,gm,{origin:"old"});await ready;await previewMove(car,payload,gm,{origin:"new"});release();await assert.rejects(old,/superseded/);
  assert.equal(graphics.length,1);assert.equal(movementPreviewFeedback(car.uuid).origin,"new");assert.equal(movementPreviewFeedback(car.uuid).status,"ready");
});
for(const change of ["permission","phase","sheet"])test(`a ${change} change during preview preparation rejects before drawing`,async()=>{
  const {car,counter,payload}=await fixture(),graphics=previewGraphics();let release,started;const ready=new Promise(resolve=>{started=resolve;}),gate=new Promise(resolve=>{release=resolve;}),resolveUuid=fromUuid;
  globalThis.fromUuid=async uuid=>{if(uuid===counter.uuid){started();await gate;}return resolveUuid(uuid);};let current=true;
  const pending=previewMove(car,payload,gm,{origin:"pending",isCurrent:()=>current});await ready;
  if(change==="permission")car.testUserPermission=()=>false;
  if(change==="phase")saved.phase=2;
  if(change==="sheet")current=false;
  release();await assert.rejects(pending);assert.equal(graphics.length,0);assert.equal(movementPreviewFeedback(car.uuid).status,"rejected");
});
