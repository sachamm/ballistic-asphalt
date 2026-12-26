// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {PRESETS} from "../module/data/equipment.mjs";
import {boatBodyRow} from "../module/rules/boats.mjs";
import {BODIES,construction} from "../module/rules/construction.mjs";
import {cornerDrop,cornerErrors,weaponOnFace} from "../module/rules/corner-mounts.mjs";
import {vehiclePurchaseMounts} from "../module/rules/turrets.mjs";
import {weaponDeclaration} from "../module/rules/weapon-declaration.mjs";
import {publicationSettingKey} from "../module/rules/publications.mjs";
import {resetGameplay,scene,saved,driver,vehicle,token,command,phases} from "./support/gameplay-fixture.mjs";

const part=(key,mount,extra={})=>({type:"weapon",system:{...PRESETS[key].system,mount,...extra}});
const mine=part("mine","frontLeft"),spikes=part("spikes","frontLeft");
test("each corner has its own limit, counts grouped items once per copy and ignores cargo",()=>{
  const design=items=>construction({items}).errors.join(" ");
  assert.equal(design([mine,part("mine","frontRight")]),"");
  assert.match(design([mine,spikes]),/front left corner holds at most 2/);
  assert.match(design([part("spikes","frontLeft",{quantity:3})]),/at most 2/);
  assert.equal(design([mine,part("gun","frontLeft",{location:"cargo"})]),"");
  assert.equal(design([part("smokeStreamer","frontLeft"),spikes]),"");
  assert.match(design([part("gun","frontLeft")]),/Only dropped/);
  assert.match(design([part("oil","rearLeft",{discharger:true})]),/Only dropped/);
  assert.match(design([part("spikes","frontLeft",{onSidecar:true})]),/cannot use/);
  assert.match(weaponDeclaration([mine])[0].text,/front left corner/);
});
test("a bus offers two rear corners, each for four spaces. Small frames and boats have none",()=>{
  for(const body of ["bus30","bus40","minibus"]) {
    const mounts=vehiclePurchaseMounts(body);
    assert.ok(!mounts.includes("frontRight")&&mounts.includes("rearRight"),body);
    assert.match(cornerErrors([mine],body).join(),/cannot use/);
    const pair=part("mine","rearLeft",{quantity:2});
    assert.deepEqual(cornerErrors([pair,part("mine","rearRight")],body),[]);
    assert.match(cornerErrors([pair,part("spikes","rearLeft")],body).join(),/at most 4/);
  }
  for(const body of ["cycleLight","trikeMedium","speedboat","yacht"]) {
    assert.ok(!vehiclePurchaseMounts(body).includes("frontLeft"));
    assert.match(cornerErrors([mine],body).join(),/cannot use/);
  }
  assert.ok(vehiclePurchaseMounts("van").includes("frontLeft"));
  assert.equal(weaponOnFace("rearLeft","left","bus40"),false);
  assert.equal(weaponOnFace("rearLeft","leftBack","bus40"),true);
  assert.equal(weaponOnFace("rearLeft","rear","bus40"),true);
});
const close=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-7,`${actual} != ${expected}`);
test("reversing changes the trailing direction, never the physical port or the left/right offset",()=>{
  const counter={pose:{x:0,y:0,rotation:0},length:1,width:0.5},field={length:0.5,width:0.5};
  for(const [speed,front,rear] of [[30,-0.25,0.75],[-30,-0.75,0.25],[0,-0.75,0.75]]) {
    for(const [mount,x,y] of [["frontLeft",-0.5,front],["frontRight",0.5,front],["rearLeft",-0.5,rear],["rearRight",0.5,rear]]) {
      const at=cornerDrop(counter,mount,speed,field);
      close(at.x,x);close(at.y,y);
      const auto=cornerDrop(counter,mount,speed,field,true);
      close(auto.x,0);close(auto.y,speed<0?-0.75:0.75);
    }
  }
});

beforeEach(resetGameplay);
async function fit(preset="mine",mount="rearRight") {
  const get=game.settings.get;
  game.settings.get=(scope,key)=>key===publicationSettingKey("compendium-2e-1990")?true:get(scope,key);
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);
  const t=token(a,1000,1000,0);canvas.scene=scene;
  await command("preset",a,{preset});
  const item=a.items.at(-1);item.system.mount=mount;
  return {a,p,t,item,input:{itemId:item.id,tokenUuid:t.uuid,person:p.id}};
}
for(const collision of [false,true])test(`both adjoining faces reach the same weapon in ${collision?"a collision":"gunfire"}`,async()=>{
  const {a,item}=await fit("spikes");
  for(const side of ["right","rear"]) {
    a.system.armor[side].value=0;
    const dp=item.system.durability.value;
    await command("damage",a,{side,amount:1,collision});
    assert.equal(item.system.durability.value,dp-1,side);
  }
  assert.equal(weaponOnFace("rearRight","front","midsize"),false);
  assert.equal(weaponOnFace("rearRight","left","midsize"),false);
});
for(const [speed,x,y] of [[0,1050,1100],[5,1050,1100],[-5,1050,1050]])test(`manual rear right mine at speed ${speed} saves the expected drawing`,async()=>{
  const {a,input}=await fit();await command("start");
  a.system.speed=speed;
  if(speed)await command("skipMovement",a);
  await command("attack",a,input);
  const [drawing]=scene.drawings;close(drawing.x,x);close(drawing.y,y);
});
test("automatic fire lays an oil field behind the stationary car once a turn",async()=>{
  const {item}=await fit("oil","frontLeft");item.system.automatic=true;
  await command("start");await phases(5);
  assert.equal(scene.drawings.length,1);
  close(scene.drawings[0].x,1000);close(scene.drawings[0].y,1100);
  assert.equal(item.system.ammunition.value,24);
});
test("aim from the physical corner and reject a line crossing the body without spending",async()=>{
  const {a,item,input}=await fit("smokeStreamer","frontLeft");await command("start");
  const fire=(x,y)=>command("attack",a,{...input,targetType:"ground",groundX:x,groundY:y});
  await assert.rejects(fire(11,11),/outward/);
  assert.equal(item.system.ammunition.value,2);
  await fire(9,9);
  const first=scene.drawings[0];close(first.rotation,315);
  close(first.x+25,1000-50*Math.SQRT1_2);close(first.y+50,1000-50*Math.SQRT1_2);
});
test("automatic corner streamer fires immediately, then in the activation phase at its new heading",async()=>{
  const {a,t,p,item,input}=await fit("smokeStreamer");await command("start");await phases(2);
  await command("automatic",a,input);
  assert.equal(item.system.streamerPhase,3);assert.equal(item.system.ammunition.value,1);
  assert.ok(p.system.lastFired);assert.equal(scene.drawings.length,5);close(scene.drawings[0].rotation,135);
  await phases(5);
  assert.equal(saved.phase,3);assert.equal(item.system.ammunition.value,1);
  t.rotation=90;await phases(1);
  assert.equal(item.system.ammunition.value,0);assert.equal(scene.drawings.length,10);close(scene.drawings[5].rotation,225);
});
test("a timer or empty streamer cannot consume a crew action on activation",async()=>{
  const {a,p,item,input}=await fit("smokeStreamer");await command("start");
  await assert.rejects(command("automatic",a,{...input,timer:{}}),/timer/);
  item.system.ammunition.value=0;
  await assert.rejects(command("automatic",a,input),/empty/);
  assert.ok(!p.system.lastFired&&!item.system.automatic);assert.equal(scene.drawings.length,0);
});

test("a turret can choose a corner without moving the installed weapon",async()=>{
  const {a,item,input}=await fit("mine","turret");
  await command("preset",a,{preset:"turret2"});await command("start");
  await command("attack",a,{...input,dropMount:"frontLeft"});
  close(scene.drawings[0].x,950);close(scene.drawings[0].y,950);
  assert.equal(item.system.mount,"turret");
});
test("an outward automatic line at the scene edge can be turned off before the next shot",async()=>{
  const {a,t,item,input}=await fit("smokeStreamer","frontLeft");
  t.x=0;t.y=0;await command("start");
  await command("automatic",a,input);
  assert.equal(item.system.ammunition.value,1);
  close(scene.drawings[0].rotation,315);
  await phases(5);
  await command("automatic",a,input);
  await phases(1);
  assert.equal(item.system.automatic,false);assert.equal(item.system.ammunition.value,1);
});
test("watercraft refuse corners during construction",()=>{
  // Exercise the construction path even when this body is absent from the picker.
  const offered=Object.hasOwn(BODIES,"speedboat");
  if(!offered)BODIES.speedboat=boatBodyRow("speedboat");
  try{assert.match(construction({body:"speedboat",items:[mine]}).errors.join(),/cannot use the front left corner/);}
  finally{if(!offered)delete BODIES.speedboat;}
});
