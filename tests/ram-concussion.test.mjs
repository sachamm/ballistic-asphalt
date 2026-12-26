// SPDX-License-Identifier: GPL-3.0-only
// Classic pp. 21-22, optional: concussion from rams, off unless the world turns it on.
import assert from "node:assert/strict";
import {test,beforeEach} from "node:test";
import {saved,scene,driver,vehicle,token,command,resetGameplay} from "./support/gameplay-fixture.mjs";
import {concussionTarget,concussionBonus,concussionPhases} from "../module/rules/ram-concussion.mjs";
import {registerRamConcussion,rollRamConcussion} from "../module/services/ram-concussion.mjs";

beforeEach(resetGameplay);
const turnOn=(value=true)=>{const get=game.settings.get;game.settings.get=(scope,key)=>key==="ramConcussion"?value:get(scope,key);};
const twoDice=total=>{const Base=globalThis.Roll;globalThis.Roll=class extends Base{async evaluate(){await super.evaluate();const match=/^2d6(?:\+(\d))?$/.exec(this.formula);if(match)this.total=total+Number(match[1]??0);return this;}};};
const stun=person=>person.system.personalEffects?.stunned??0;

test("the target is a tenth of the speed change, rounded up",()=>{
  assert.deepEqual([0,20,25,35,70].map(concussionTarget),[0,2,3,4,7]);
  assert.equal(concussionBonus(),0);assert.equal(concussionBonus({seat:true,armor:true,cage:true}),3);
});

test("a miss stuns for the phases missed by, and at least to the end of the turn",()=>{
  assert.equal(concussionPhases({target:4,total:4,phase:1}),0);
  assert.equal(concussionPhases({target:4,total:3,phase:1}),5);assert.equal(concussionPhases({target:4,total:3,phase:5}),1);
  assert.equal(concussionPhases({target:9,total:2,phase:4}),7);
});

test("the setting is a world setting, off by default",()=>{
  let registered;const {register}=game.settings;game.settings.register=(scope,key,data)=>{registered={key,...data};};
  try{registerRamConcussion();}finally{game.settings.register=register;}
  assert.deepEqual([registered.key,registered.scope,registered.config,registered.type,registered.default],["ramConcussion","world",true,Boolean,false]);
});

// Car A rams Car B; both at `speeds`, touching.
async function ram({type="t-bone",speeds=[60,0],prepare}={}) {
  const people=["A driver","A gunner","B driver"].map(name=>driver(name)),[p,g,q]=people,a=vehicle("Car A",p),b=vehicle("Car B",q);
  a.system.crew.push({actorId:g.id,role:"gunner"});game.actors.push(...people,a,b);
  const source=token(a,0,400,0),target=token(b,0,type==="t-bone"?325:300,type==="t-bone"?90:180);canvas.scene=scene;await prepare?.({p,g,q,a,b});
  await command("start");a.system.speed=speeds[0];b.system.speed=speeds[1];
  const hit=()=>command("collision",a,{tokenUuid:source.uuid,targetUuid:target.uuid,type,sideA:"front",sideB:type==="t-bone"?"left":"front",confirmed:true});
  return {p,g,q,a,b,hit};
}

test("with the setting off a collision rolls and stuns nobody",async()=>{
  twoDice(2);for(const value of [false,saved]){resetGameplay();twoDice(2);turnOn(value);const f=await ram();assert.doesNotMatch(await f.hit(),/Concussion/);assert.deepEqual([f.p,f.g,f.q].map(stun),[0,0,0]);}
});

test("everyone in both vehicles rolls against the rammer's speed change in a T-bone",async()=>{
  turnOn();twoDice(2);const f=await ram(),report=await f.hit(),change=60-f.a.system.speed,target=Math.ceil(change/10);
  assert.ok(target>2);assert.equal((report.match(/2d6 \[/g)??[]).length,3);assert.match(report,new RegExp(`B driver 2d6 .* against ${target}, stunned for 5 phases`));
  assert.deepEqual([f.p,f.g,f.q].map(stun),[5,5,5]);
  // They can act again when the next turn starts.
  await assert.rejects(command("speed",f.b,{speed:5}),/cannot act|movement/);
});

test("an even roll is safe, and each protection adds one",async()=>{
  turnOn();twoDice(3);
  const f=await ram({type:"head-on",speeds:[40,40],prepare:async({p,a})=>{
    p.system.bodyArmorType="impact";p.system.bodyArmor={value:20,max:20};
    await a.createEmbeddedDocuments("Item",[{name:"Seat",type:"component",system:{kind:"safetySeat",location:"body",assignedCrew:p.id,seatHarness:true,durability:{value:1,max:1}}}]);
  }});
  const report=await f.hit();assert.match(report,/A driver 2d6\+2 .* = 5 against 4, unaffected/);assert.match(report,/A gunner 2d6 .* = 3 against 4, stunned/);
  assert.deepEqual([f.p,f.g,f.q].map(stun),[0,5,5]);
});

test("a stunned driver makes the control hazard D2 harder; a stunned gunner doesn't",async()=>{
  const lost=async(total,armored)=>{resetGameplay();turnOn();twoDice(total);const f=await ram({prepare:({p})=>{if(armored){p.system.bodyArmorType="impact";p.system.bodyArmor={value:20,max:20};}}});f.a.system.handling=6;f.a.system.armor.front.value=20;const before=f.a.system.handling;await f.hit();return {drop:before-f.a.system.handling,f};};
  const safe=await lost(12),driverOut=await lost(2);
  assert.equal(driverOut.drop,safe.drop+2);
  // Impact armor saves the driver on a 2 against 3; the gunner is stunned.
  const gunnerOut=await lost(2,true);assert.deepEqual([stun(gunnerOut.f.p),stun(gunnerOut.f.g)],[0,5]);assert.equal(gunnerOut.drop,safe.drop);
});

test("a sideswipe changes no speed, so nobody rolls",async()=>{
  turnOn();twoDice(2);const p=driver("P"),q=driver("Q"),a=vehicle("A",p),b=vehicle("B",q);game.actors.push(p,q,a,b);
  const source=token(a,0,400,0),target=token(b,50,400,180);canvas.scene=scene;await command("start");a.system.speed=60;b.system.speed=60;
  const report=await command("collision",a,{tokenUuid:source.uuid,targetUuid:target.uuid,type:"sideswipe",sideA:"right",sideB:"right",opposite:true,confirmed:true});
  assert.match(report,/sideswipe/);assert.doesNotMatch(report,/Concussion/);assert.equal(stun(p),0);
});

test("a stun that doesn't save leaves the collision interrupted, with the roll in the message",async()=>{
  turnOn();twoDice(2);const f=await ram();f.g.update=async()=>{};
  await assert.rejects(f.hit(),error=>/A gunner's stun from the collision \(5 phases\) did not save/.test(error.message)&&/recorded as interrupted/.test(error.message)&&/Concussion: A driver/.test(error.message));
  await assert.rejects(f.hit(),/was interrupted/);
});

test("a roll cage helps the crew but not a sidecar passenger",async()=>{
  turnOn();twoDice(3);const [p,r]=["Rider","Sidecar"].map(name=>driver(name)),vehicleLike={items:{contents:[{system:{kind:"rollCage",location:"body",durability:{value:1,max:1}}}]}};
  const {entries,hazard}=await rollRamConcussion({vehicle:vehicleLike,people:[p,r],driverId:p.id,sidecarRider:r.id,change:40,phase:3,roll:async formula=>{const bonus=Number(/\+(\d)/.exec(formula)?.[1]??0);return {total:3+bonus,dice:[1,2]};}});
  assert.deepEqual(entries.map(entry=>entry.phases),[0,3]);assert.equal(hazard,0);
});
