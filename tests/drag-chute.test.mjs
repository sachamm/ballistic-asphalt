// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,driver,vehicle,command,scene,token,saved,phases,gun} from "./support/gameplay-fixture.mjs";
import {chuteBraking,chuteErrors,chuteSpace,openChute} from "../module/rules/drag-chute.mjs";
import {turnChute} from "../module/services/drag-chute.mjs";
import {zoneEffect} from "../module/rules/hazards.mjs";
import {PRESETS} from "../module/data/equipment.mjs";

beforeEach(()=>{
  resetGameplay();
  const get=game.settings.get;
  game.settings.get=(s,k)=>k==="publication-catalog-2036-1986"||get(s,k);
});
function fixed(value) {
  globalThis.Roll=class extends Roll {
    async evaluate() {
      await super.evaluate();
      this.total=0;
      for(const die of this.dice)for(const entry of die.results){entry.result=value;this.total+=value;}
      return this;
    }
  };
}
async function setup({proof=false,block=false}={}) {
  const p=driver("Crew"),a=vehicle("Car",p),q=driver("Other"),b=vehicle("Second",q);
  game.actors.push(a,p,b,q);p.system.mechanic=3;
  const source=token(a,500,400,0),target=token(b,500,block?560:950,0);
  canvas.scene=scene;
  await command("preset",a,{preset:proof?"fireproofChute":"dragChute"});
  const chute=a.items.at(-1);await gun(a);
  const rear=a.items.at(-1),weapon=await gun(b);
  rear.system.mount="rear";weapon.system.toHit=2;
  for(const car of [a,b])await command("build",car);
  await command("start");
  const operate=(release=false,checkPacking=false)=>command("operateChute",a,{itemId:chute.id,person:p.id,release,checkPacking});
  const hit=(fields={})=>saved.pending.push({actorUuid:a.uuid,side:"rear",weapon:true,amount:2,travelHeading:0,...fields});
  const shoot=()=>command("attack",b,{itemId:weapon.id,person:q.id,targetType:"chute",targetUuid:source.uuid});
  return {p,a,b,q,source,target,weapon,chute,rear,operate,hit,shoot};
}

test("only a single rear chute on a suitable body, with both speed boundaries inclusive",()=>{
  const items=[PRESETS.dragChute],errors=changes=>chuteErrors({items,...changes});
  assert.deepEqual([95,100,150,155].map(chuteBraking),[0,40,40,60]);
  assert.deepEqual(errors({body:"trikeHeavy"}),[]);
  for(const invalid of [{body:"cycleHeavy"},{body:"bus30"},{body:"trikeHeavy",reversed:true},
    {items:[...items,PRESETS.fireproofChute]},{items:[{...items[0].system,mount:"front"}]}])assert.ok(errors(invalid).length);
  assert.equal(chuteSpace({pose:{x:4,y:3,rotation:90},length:1,width:0.5}).at.x,1.5);
});
test("deployment spends an action and turn braking is idempotent",async()=>{
  const {a,operate}=await setup();await operate();
  assert.equal(openChute(a.items.contents),true);
  await assert.rejects(operate(true),/acted/);
  a.system.speed=160;await turnChute(a,saved);await turnChute(a,saved);assert.equal(a.system.speed,100);
  await turnChute(a,{...saved,turn:2});assert.equal(a.system.speed,60);
});
test("cut loose leaves a D1 blinding counter for 25 phases, followed by a five-minute repack",async()=>{
  const {a,p,chute,operate}=await setup();await operate();await phases(5);await operate(true);
  const [d]=scene.drawings,kind=d.getFlag("ballistic-asphalt","hazard").kind;
  assert.equal(d.y+d.shape.height/2,700);assert.equal(zoneEffect(kind).hazard,1);assert.equal(zoneEffect(kind).painted,true);
  await phases(24);assert.equal(scene.drawings.length,1);await phases(1);assert.equal(scene.drawings.length,0);
  await command("end");a.system.service={minutes:0,funds:0,log:[]};
  await command("refitGear",a,{job:"repackChute",itemId:chute.id,person:p.id,tools:"basic"});
  assert.equal(chute.system.chuteState,"packed");assert.equal(a.system.service.minutes,5);
});
test("beginning the next turn applies chute braking before the speed snapshot",async()=>{
  const {a,operate}=await setup();await operate();await phases(4);
  a.system.speed=150;await command("skipMovement",a);
  await phases(1);assert.equal(a.system.speed,110);assert.equal(a.system.turnState.turnStartSpeed,110);
});
test("a bend with a chute out forces Crash Table 1 even at high handling",async()=>{
  const {a,operate,source}=await setup();await operate();
  a.system.speed=50;a.system.handling=6;
  const result=await command("move",a,{tokenUuid:source.uuid,kind:"bend",distance:1,angle:15});
  assert.match(result,/open chute/);
});
test("a blocking vehicle tears the chute away and suffers the paint penalty",async()=>{
  const {chute,b,operate}=await setup({block:true});await operate();
  assert.equal(chute.system.durability.value,0);assert.equal(b.system.turnState.paintedUntil,4);
});
test("packing failure requires explicit agreement",async()=>{
  const {chute,operate}=await setup();fixed(1);await operate(false,true);assert.equal(chute.system.chuteState,"failed");
});
for(const die of [2,3])test("packed rear interception on "+die,async()=>{
  const {chute,a,hit}=await setup();fixed(die);hit();await phases(1);
  assert.equal(chute.system.durability.value,die===2?0:1);assert.equal(a.system.armor.rear.value,die===2?19:18);
});
test("a personal attack can target a packed chute at turret difficulty",async()=>{
  const p=driver("Walker"),q=driver("Driver"),b=vehicle("Car",q);
  p.system.pedestrian={pace:"stationary"};game.actors.push(p,q,b);
  token(p,0,400,0);const target=token(b,0,0,180);canvas.scene=scene;
  await command("setupPersonal",p,{preset:"antiVehicleRifle"});
  await command("preset",b,{preset:"dragChute"});const unit=b.items.at(-1);
  await command("start");
  const report=await command("personalAttack",p,{itemId:p.items.at(-1).id,targetUuid:target.uuid,targetType:"chute",modifier:10});
  assert.match(report,/"location":-2/);assert.equal(saved.pending[0].chute,unit.id);
  await phases(1);assert.equal(unit.system.durability.value,0);
});
test("a direct gun hit cannot tear an open chute, an area hit can",async()=>{
  const {chute,operate,shoot,hit}=await setup();await operate();await shoot();
  assert.equal(saved.pending[0].chute,chute.id);
  await phases(1);assert.equal(chute.system.durability.value,1);
  hit({chute:chute.id,chuteArea:true});await phases(1);assert.equal(chute.system.durability.value,0);
});
test("a fireproof chute survives even area flame damage",async()=>{
  const {chute,operate,hit}=await setup({proof:true});await operate();
  hit({chute:chute.id,chuteArea:true,flamethrower:true});await phases(1);
  assert.equal(chute.system.durability.value,1);
});
test("firing a rear gun tears the deployed chute",async()=>{
  const {a,p,chute,operate,target,rear}=await setup();await operate();await phases(5);
  await command("attack",a,{itemId:rear.id,person:p.id,targetUuid:target.uuid});
  assert.equal(chute.system.durability.value,0);
});
