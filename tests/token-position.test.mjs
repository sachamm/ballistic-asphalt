// SPDX-License-Identifier: GPL-3.0-only
// Persistence-boundary characterization; no new game-rule source outcomes.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {projectTokenPosition} from "../module/rules/token-position.mjs";
import {planVehicleMove} from "../module/rules/move-plan.mjs";
import {prepareVehicleMove,phaseKey} from "../module/services/gameplay.mjs";
import {resetGameplay,driver,vehicle,token,command,scene,saved,gm} from "./support/gameplay-fixture.mjs";
import {worldSnapshot} from "./support/architecture-capture.mjs";
import {movementFixture} from "../experiments/architecture/movement-fixture.mjs";
beforeEach(resetGameplay);
const projection={version:1,kind:"integer-pixel-position",scale:100,offsetX:0,offsetY:0};
test("a tiny negative angle which rounds up to 360 rejects instead of emitting a patch that cleans differently",()=>{
  assert.throws(()=>projectTokenPosition({x:0,y:0,rotation:-1e-20},projection),/cannot be projected stably/);
});
for(const [pixel,expected]of [[-.5,0],[-1.5,-1],[.5,1],[1.5,2],[-.51,-1],[.49,0]])test(`pixel rounding ${pixel} persists as ${expected}`,()=>{
  const result=projectTokenPosition({x:pixel/100,y:pixel/100,rotation:-31.25},projection);
  assert.deepEqual(result.patch,{x:expected,y:expected,rotation:328.75});
  assert.deepEqual(projectTokenPosition(result.preview,projection).patch,result.patch);
  assert.deepEqual(JSON.parse(JSON.stringify(result.patch)),result.patch);
});
for(const rotation of [-720,-360,-.1,0,.1,359.999,360,721.25])test(`position projection normalizes rotation ${rotation}`,()=>{
  const result=projectTokenPosition({x:1.123,y:-2.456,rotation},projection);
  assert(result.patch.rotation>=0&&result.patch.rotation<360);
  assert.deepEqual(projectTokenPosition(result.preview,projection).patch,result.patch);
});
for(const bad of [{...projection,version:2},{...projection,scale:0},{...projection,offsetX:Infinity},{...projection,scale:1e308}])test(`invalid position policy ${JSON.stringify(bad)} rejects`,()=>{
  assert.throws(()=>projectTokenPosition({x:100,y:0,rotation:0},bad));
});
async function fixture({speed=60,size=100,distance=15,width=.5,height=1}={}) {
  const pilot=driver("Pilot"),car=vehicle("Car",pilot);game.actors.push(pilot,car);car.system.speed=speed;
  Object.assign(scene.grid,{size,distance});const counter=token(car,-101,403,359.9);Object.assign(counter,{width,height});canvas.scene=scene;await command("start");
  return {car,counter,payload:{tokenUuid:counter.uuid,phase:phaseKey(saved),kind:"bend",angle:31.25,distance:1}};
}
const moves=[
  ["fractional bend",{},{}],["fractional dimensions",{size:83,distance:12,width:.37,height:1.13},{}],
  ["reverse bend",{speed:-60},{angle:-31.25}],["fractional drift",{},{kind:"drift",drift:-.1}],
  ["zero pivot",{speed:5},{kind:"pivot",angle:0,distance:.25}],
  ["fractional pivot",{speed:5},{kind:"pivot",angle:31.25,distance:.25}],
  ["fractional straight",{},{kind:"straight",distance:.3}],
  ["controlled swerve",{},{kind:"controlledSwerve",angle:15,skid:.75}],
  ["bootlegger start",{speed:30},{kind:"bootlegger",angle:1000}],
  ["T-stop start",{speed:30},{kind:"tStop",angle:-1000}]
];
for(const [name,options,changes]of moves)test(`${name} plans and commits the same cleaned patch and saved center`,async()=>{
  const {car,counter,payload}=await fixture(options),input={...payload,...changes},before=worldSnapshot();
  const plan=await prepareVehicleMove(car,input,gm);assert.deepEqual(worldSnapshot(),before);assert.equal(plan.version,2);
  assert.deepEqual(plan.path.at(-1),plan.preview);
  const continuous=planVehicleMove({...movementFixture().snapshot,geometry:plan.geometry,speed:car.system.speed,local:{spent:0,maneuvered:false,turnStartSpeed:car.system.speed},obstacles:[],zones:[]},input);
  assert.deepEqual(plan.spent,continuous.spent);assert.equal(plan.difficulty,continuous.difficulty);
  let patch;const update=counter.update.bind(counter);counter.update=async value=>{patch=structuredClone(value);return update(value);};
  await command("move",car,input);assert.deepEqual(patch,plan.tokenPatch);
  const source=counter.toObject(true),scale=scene.grid.size*15/scene.grid.distance;
  assert.deepEqual({x:(source.x+source.width*scene.grid.size/2)/scale,y:(source.y+source.height*scene.grid.size/2)/scale,rotation:source.rotation},plan.preview);
  assert.equal(car.system.turnState.spent,plan.spent.spent);assert.deepEqual(car.system.turnState.trace.at(-1),plan.preview);
});
test("unsupported schemas and divergent scalar cleaning reject before stale handling, writes or dice",async()=>{
  for(const divergent of [false,true]) {
    resetGameplay();const {car,counter,payload}=await fixture();car.system.equipmentHandling=-1;
    const schema=counter.constructor.schema,x=schema.getField("x");
    counter.constructor={schema:{getField:key=>key!=="x"?schema.getField(key):Object.assign(Object.create(Object.getPrototypeOf(x)),x,divergent?{clean:()=>99}:{step:.5})}};
    const before=worldSnapshot();let dice=0;Roll.prototype.evaluate=async()=>{dice++;throw new Error("Unexpected dice");};
    await assert.rejects(command("move",car,payload),divergent?/cleaning changed/:/schema is unsupported/);
    assert.deepEqual(worldSnapshot(),before);assert.equal(dice,0);
  }
});
for(const constraint of [{choices:[0]},{readonly:true},{gmOnly:true},{options:{validate:()=>false}},{validate:()=>({unresolved:true})}])test(`Token field constraint ${Object.keys(constraint)[0]} rejects without updates or dice`,async()=>{
  const {car,counter,payload}=await fixture();car.system.equipmentHandling=-1;
  const schema=counter.constructor.schema,x=schema.getField("x");
  counter.constructor={schema:{getField:key=>key!=="x"?schema.getField(key):Object.assign(Object.create(Object.getPrototypeOf(x)),x,constraint)}};
  const before=worldSnapshot();let updates=0,dice=0;
  car.update=counter.update=async()=>{updates++;throw new Error("Unexpected update");};
  Roll.prototype.evaluate=async()=>{dice++;throw new Error("Unexpected dice");};
  await assert.rejects(command("move",car,payload),/schema is unsupported|position validation failed/);
  assert.deepEqual(worldSnapshot(),before);assert.equal(updates,0);assert.equal(dice,0);
});
for(const [distance,contact]of [[.256,true],[.254,false]])test(`rounding boundary ${distance} checks the persisted swept endpoint`,()=>{
  const {snapshot,payload}=movementFixture();Object.assign(snapshot,{geometry:{pose:{x:0,y:0,rotation:0},length:.01,width:.01},participants:[],obstacles:[],zones:[]});
  const move={...payload,kind:"straight",distance},obstacle={name:"Boundary",pose:{x:0,y:contact?-.264:-.257,rotation:0},length:.001,width:.001};
  const base=structuredClone(snapshot);base.obstacles=[obstacle];
  if(contact)assert.doesNotThrow(()=>planVehicleMove(base,move));else assert.throws(()=>planVehicleMove(base,move),/contacts Boundary/);
  base.positionProjection=projection;
  if(contact)assert.throws(()=>planVehicleMove(base,move),/contacts Boundary/);else assert.doesNotThrow(()=>planVehicleMove(base,move));
});
test("oil difficulty uses the projected path, and retained projected input replays without mutation",()=>{
  const {snapshot,payload}=movementFixture();Object.assign(snapshot,{geometry:{pose:{x:0,y:0,rotation:0},length:.01,width:.01},participants:[],obstacles:[],zones:[]});
  const move={...payload,kind:"drift",drift:.001};
  const continuous=planVehicleMove(snapshot,move);
  snapshot.positionProjection={...projection,offsetY:.51};
  const projected=planVehicleMove(snapshot,move);
  // Tiny endpoint-only oil patch lies beyond the continuous footprint.
  snapshot.zones=[{kind:"oil",pose:{x:projected.preview.x,y:projected.preview.y-.0049,rotation:0},length:.0001,width:.0001}];
  assert.equal(planVehicleMove({...snapshot,positionProjection:undefined},move).difficulty,continuous.difficulty);
  const retained=JSON.stringify({snapshot,payload:move}),result=planVehicleMove(snapshot,move);
  assert.equal(result.difficulty,projected.difficulty+2);assert.equal(JSON.stringify({snapshot,payload:move}),retained);
  const replay=JSON.parse(retained);assert.deepEqual(planVehicleMove(replay.snapshot,replay.payload),result);
});
test("a contact introduced by pixel cleaning rejects the command before resource updates or dice",async()=>{
  const {car,counter,payload}=await fixture({width:.01,height:.01});Object.assign(counter,{x:0,y:0});
  const pilot=driver("Other pilot"),other=vehicle("Boundary",pilot);game.actors.push(pilot,other);
  Object.assign(token(other,0,-26,0),{width:.001,height:.001});car.system.equipmentHandling=-1;
  const before=worldSnapshot();let dice=0;Roll.prototype.evaluate=async()=>{dice++;throw new Error("Unexpected dice");};
  await assert.rejects(command("move",car,{...payload,kind:"straight",distance:.256}),/contacts/);
  assert.deepEqual(worldSnapshot(),before);assert.equal(dice,0);
});
