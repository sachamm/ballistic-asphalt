// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {documents,scene,saved,driver,vehicle,token,command,resetGameplay} from "./support/gameplay-fixture.mjs";
import {encounter} from "../module/services/gameplay.mjs";
import {sidecarTurn,sidecarTravel,releasePose} from "../module/rules/loose-sidecar.mjs";
import {CYCLE_ACCESSORIES} from "../module/data/equipment.mjs";

beforeEach(resetGameplay);
const loose=()=>encounter().detachedSidecars[0];
async function rig(speed=0) {
  const person=driver("Driver"),passenger=driver("Passenger"),cycle=vehicle("Cycle",person);
  cycle.system.design={body:"cycleHeavy",chassis:"standard",suspension:"heavy",plant:"cycle3",tire:"standard",armorType:"plastic",wheels:2,budget:0,sidecar:"heavySidecar",sidecarSide:"right",sidecarSuspension:"light",sidecarArmorType:"plastic"};
  for(const face of Object.values(cycle.system.armor))face.value=face.max=0;
  game.actors.push(person,passenger,cycle);
  await command("crew",cycle,{person:passenger.id,role:"sidecarPassenger"});
  await cycle.createEmbeddedDocuments("Item",[structuredClone(CYCLE_ACCESSORIES.jettisonJoining)]);
  await command("build",cycle);
  cycle.system.speed=speed;
  const counter=token(cycle,200,500,0);
  counter.height=0.5;
  canvas.scene=scene;
  return {cycle,passenger,counter};
}
test("loose counter travels independently, rolls with speed, resolves the skid and cleans up",async()=>{
  const {cycle,counter}=await rig(40);
  await command("start");
  await command("move",cycle,{kind:"straight",distance:1});
  await command("jettisonSidecar",cycle);
  const start=loose().pose,marker=scene.drawings.get(loose().marker);
  assert.equal(marker.shape.width,50);
  assert.equal(marker.x,counter.x+50);
  await counter.update({rotation:90});
  await cycle.update({"system.speed":0,"system.turnState.crash":null});
  await command("next");
  assert.deepEqual(loose().pose,start);
  for(let i=0;i<3;i++)await command("next");
  assert.equal(loose().pose.y,start.y-2);
  assert.equal(marker.x,250);
  assert.match(await command("next"),/Crash Table 1.*skid/);
  assert.equal(loose().speed,35);
  await command("next");
  assert.equal(loose().speed,25);
  assert.equal(loose().tire,3);
  assert.equal(cycle.system.sidecar.tire,3);
  await command("end");
  assert.equal(scene.drawings.get(marker.id),undefined);
});
test("passenger fires from a stopped loose counter after the cycle has left",async()=>{
  const {cycle,counter,passenger}=await rig();
  const target=driver("Pedestrian");target.system.onFoot=true;game.actors.push(target);
  const ped=token(target,550,500,0);
  await passenger.createEmbeddedDocuments("Item",[{name:"Handgun",type:"weapon",system:{kind:"personalWeapon",personal:true,ge:1,damage:"1d6",toHit:7,maxRange:20,vehicleEffect:"none",durability:{value:1,max:1},ammunition:{value:4,max:4}}}]);
  const gun=passenger.items[0];
  await command("start");
  await command("finishPedestrianMove",target);
  await command("jettisonSidecar",cycle);
  assert.equal(loose().passenger,passenger.id);
  await scene.deleteEmbeddedDocuments("Drawing",[loose().marker]);
  await command("next");
  assert.ok(scene.drawings.get(loose().marker));
  await command("finishPedestrianMove",target);
  await counter.update({x:4000});
  const shot={itemId:gun.id,targetUuid:ped.uuid,firingSide:"right",modifier:10};
  await assert.rejects(command("personalAttack",passenger,{...shot,firingSide:"left"}),/side arc/);
  assert.match(await command("personalAttack",passenger,shot),/damage queued/);
  assert.equal(gun.system.ammunition.value,3);
  await assert.rejects(command("personalAttack",passenger,shot));
});
test("another vehicle running over the counter gets normal obstacle contact",async()=>{
  const {cycle}=await rig();
  const p=driver("Other"),car=vehicle("Car",p);
  game.actors.push(p,car);await command("build",car);
  const other=token(car,260,625,0);
  await command("start");await command("jettisonSidecar",cycle);
  await command("next");
  car.system.speed=50;
  const report=await command("move",car,{tokenUuid:other.uuid,kind:"straight",distance:1});
  assert.match(report,/Loose sidecar.*obstacle/);
  assert.match(report,/D3/);
});
test("speed modifies the crash, spin keeps travel direction, rolls and vaults apply their effects",()=>{
  const entry={pose:releasePose({pose:{x:2,y:3,rotation:90},width:0.5},"left"),turn:1,heading:90,speed:60};
  const spin=sidecarTurn(entry,8,-1).next;
  assert.equal(spin.crash.kind,"spin");
  const phase={turn:2,phase:1},move=sidecarTravel(spin,phase);
  assert.equal(move.next.pose.rotation,270);
  assert.equal(move.next.heading,90);
  assert.equal(move.next.pose.x,3.5);
  assert.deepEqual(move.effects,[{tire:"1d6"}]);
  const roll=sidecarTravel(sidecarTurn(entry,10,1).next,phase);
  assert.equal(roll.effects[0].side,"right");
  const vault=sidecarTravel(sidecarTurn({...entry,speed:120},12,1,1).next,phase);
  assert.equal(vault.next.crash.kind,"roll");
  assert.ok(vault.effects.some(effect=>effect.landing));
});

test("refusing the encounter write leaves the sidecar attached and no counter behind",async()=>{
  const {cycle}=await rig();
  await command("start");
  const set=game.settings.set;
  game.settings.set=async(scope,key,value)=>key==="encounter"&&value.detachedSidecars?.length?undefined:set(scope,key,value);
  await assert.rejects(command("jettisonSidecar",cycle),/save could not be confirmed/);
  assert.equal(cycle.system.sidecar.attached,true);
  assert.equal(scene.drawings.length,0);
  game.settings.set=set;
  await command("jettisonSidecar",cycle);
  assert.equal(encounter().detachedSidecars.length,1);
});

test("a stopped skid clears the follow-up that would block personal fire",()=>{
  const initial={speed:20,heading:0,turn:1,pose:{x:2,y:3,rotation:0}};
  const skid=sidecarTurn(initial,9).next;
  assert.equal(skid.crash.firePenalty,null);
  const {next}=sidecarTravel(skid,{turn:2,phase:1});
  assert.equal(next.speed,0);
  assert.equal(next.crash,null);
});

test("a refused move and a lost effect confirmation never replay rolling damage",async()=>{
  const {cycle}=await rig();
  await command("start");await command("jettisonSidecar",cycle);
  await command("next");
  Object.assign(saved.detachedSidecars[0],{speed:50,crash:{kind:"roll",direction:1,total:11,firePenalty:null}});
  cycle.system.sidecarArmor.right={value:10,max:10,metal:0,metalMax:0};
  const marker=scene.drawings.get(loose().marker),update=marker.update;
  marker.update=async()=>undefined;
  await assert.rejects(command("next"),/did not move/);
  assert.equal(cycle.system.sidecarArmor.right.value,10);
  marker.update=update;
  const set=game.settings.set;
  game.settings.set=async(scope,key,value)=>key==="encounter"&&value.detachedSidecars?.[0]?.advanced==="1:2"&&!value.detachedSidecars[0].resolving?undefined:set(scope,key,value);
  await assert.rejects(command("next"),/save could not be confirmed/);
  assert.equal(cycle.system.sidecarArmor.right.value,7);
  game.settings.set=set;
  assert.match(await command("next"),/not repeated/);
  assert.equal(cycle.system.sidecarArmor.right.value,7);
});

test("ordinary travel skips an unchanged actor write and reads back a changed one",async()=>{
  const {cycle}=await rig();
  await command("start");await command("jettisonSidecar",cycle);
  await command("next");
  const entry=saved.detachedSidecars[0],before=entry.pose.y;
  entry.speed=cycle.system.sidecar.detachedSpeed=50;
  cycle.system.sidecar.tire=entry.tire;
  const write=cycle.update.bind(cycle);
  let writes=0;
  cycle.update=async patch=>{
    if("system.sidecar.detachedSpeed" in patch){
      writes++;
      await write(patch);
      return undefined;
    }
    return write(patch);
  };
  await command("next");
  assert.equal(loose().pose.y,before-1);
  assert.equal(writes,0);
  cycle.system.sidecar.tire=0;
  await command("next");
  assert.equal(writes,1);
  assert.equal(cycle.system.sidecar.tire,loose().tire);
});

test("unavailable scene skips a counter and a missing cycle clears it without blocking the phase",async()=>{
  const {cycle}=await rig();
  await command("start");await command("jettisonSidecar",cycle);
  saved.detachedSidecars[0].scene="elsewhere";
  assert.match(await command("next"),/scene is unavailable/);
  assert.equal(encounter().phase,2);
  saved.detachedSidecars[0].scene=scene.id;
  saved.detachedSidecars[0].cycleUuid="Actor.removed";
  assert.match(await command("next"),/cycle is missing/);
  assert.equal(encounter().phase,3);
  assert.equal(loose(),undefined);
  assert.equal(scene.drawings.length,0);
});

test("a legacy speed record resumes beside the cycle when its token returns",async()=>{
  const {cycle,counter}=await rig();
  await command("start");await command("jettisonSidecar",cycle);
  await scene.deleteEmbeddedDocuments("Drawing",[loose().marker]);
  saved.detachedSidecars=[{id:"old",cycleUuid:cycle.uuid,side:"right",speed:20,turn:1}];
  documents.delete(counter.uuid);
  assert.match(await command("next"),/resume its loose sidecar/);
  documents.set(counter.uuid,counter);
  await command("next");
  assert.equal(scene.drawings.get(loose().marker).x,counter.x+50);
});

test("the releasing cycle can drive straight alongside the loose square",async()=>{
  const {cycle}=await rig();
  await command("start");await command("jettisonSidecar",cycle);
  await command("next");
  cycle.system.speed=50;
  assert.doesNotMatch(await command("move",cycle,{kind:"straight",distance:1}),/Loose sidecar/);
});
