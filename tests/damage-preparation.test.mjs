// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,driver,vehicle,token,gun,command,scene,documents,hooks,gm,mergePath} from "./support/gameplay-fixture.mjs";
import {worldSnapshot} from "./support/architecture-capture.mjs";
import {registerGameplay,encounter,phaseKey} from "../module/services/gameplay.mjs";
beforeEach(resetGameplay);
async function collisionFixture({barrier,sharedCrew=false,alias=false}={}) {
  const p=driver("Pilot A"),q=sharedCrew?p:driver("Pilot B"),a=vehicle("Vehicle A",p),b=alias?a:vehicle("Vehicle B",q);
  game.actors.push(...new Set([p,q,a,b]));
  for(const actor of new Set([a,b]))await actor.createEmbeddedDocuments("Item",[{name:"Original ballast",type:"component",system:{kind:"cargo",location:"cargo",weight:500,cost:0,spaces:1,durability:{value:1,max:1}}}]);
  const ta=token(a,0,400,0),tb=token(b,0,400,180);canvas.scene=scene;
  if(barrier) {
    const actor=barrier==="a"?a:b;await gun(actor);await gun(actor);const weapons=actor.items.filter(item=>item.type==="weapon");weapons[0].system.durability.value=1;actor.system.armor.front.value=0;
  }
  await command("start");a.system.speed=20;b.system.speed=0;a.system.equipmentHandling=1;
  return {a,b,ta,tb,payload:{tokenUuid:ta.uuid,targetUuid:tb.uuid,type:"head-on"}};
}
function instrument() {
  const BaseRoll=Roll,formulas=[];globalThis.Roll=class extends BaseRoll {constructor(formula){super(formula);formulas.push(formula);}async evaluate(){await super.evaluate();if(this.formula==="1d6"){this.total=4;this.dice=[{results:[{result:4,active:true}]}];}return this;}};
  return formulas;
}
function rejectWrites() {
  let writes=0;
  for(const record of new Set(documents.values()))record.update=async()=>{writes++;throw new Error("Unexpected write before collision decision");};
  game.settings.set=async()=>{writes++;throw new Error("Unexpected setting write before collision decision");};
  return ()=>writes;
}
for(const barrier of ["a","b"])test(`collision participant ${barrier.toUpperCase()} exterior excess blocks both plans before any gameplay write`,async()=>{
  const {a,b,payload}=await collisionFixture({barrier}),before=worldSnapshot(),formulas=instrument(),writes=rejectWrites();
  await assert.rejects(command("collision",a,payload),error=>error.code==="collision-exterior-excess"&&error.details.actorUuid===(barrier==="a"?a:b).uuid&&/planned damage 4\/4/.test(error.message)&&/Neither vehicle/.test(error.message)&&/do not repeat/.test(error.message));
  assert.deepEqual(formulas,["1d6"]);assert.equal(writes(),0);assert.deepEqual(worldSnapshot(),before);
});
for(const [options,message]of [[{alias:true},/distinct vehicle records/],[{sharedCrew:true},/share crew or equipment/]])test(`collision identity preflight rejects ${options.alias?"linked Actor aliases":"shared crew"} before dice or writes`,async()=>{
  const {a,payload}=await collisionFixture(options),before=worldSnapshot(),formulas=instrument(),writes=rejectWrites();
  await assert.rejects(command("collision",a,payload),message);assert.deepEqual(formulas,[]);assert.equal(writes(),0);assert.deepEqual(worldSnapshot(),before);
});
test("collision facing admission rejects the second invalid facing before dice or writes",async()=>{
  const {a,payload}=await collisionFixture(),before=worldSnapshot(),formulas=instrument(),writes=rejectWrites();
  await assert.rejects(command("collision",a,{...payload,sideB:"invalid"}),/Second collision facing/);assert.deepEqual(formulas,[]);assert.equal(writes(),0);assert.deepEqual(worldSnapshot(),before);
});
test("blocked collision chat preserves actual impact dice and decision details without changing participants",async()=>{
  const {a,payload}=await collisionFixture({barrier:"b"}),before=worldSnapshot(),formulas=instrument(),writes=rejectWrites();registerGameplay();
  const message={id:"decision-message",flags:{"ballistic-asphalt":{status:"pending",command:{version:1,action:"collision",actorUuid:a.uuid,payload:{...payload,phase:phaseKey(encounter())}}}},getFlag(scope,key){return this.flags[scope]?.[key];},async setFlag(scope,key,value){this.flags[scope][key]=value;},async update(changes){for(const [path,value]of Object.entries(changes))mergePath(this,path,value);return this;}};
  hooks.createChatMessage(message,{},gm.id);
  for(let i=0;i<100&&["pending","running"].includes(message.getFlag("ballistic-asphalt","status"));i++)await new Promise(resolve=>setImmediate(resolve));
  assert.equal(message.getFlag("ballistic-asphalt","status"),"blocked");
  const decision=message.getFlag("ballistic-asphalt","decision");assert.equal(decision.version,1);assert.equal(decision.code,"collision-exterior-excess");assert.equal(decision.excess,1);
  assert.deepEqual([decision.impact.formula,decision.impact.total,decision.impact.dice,decision.impact.damageA,decision.impact.damageB],["1d6",4,[4],4,4]);
  assert.match(message.content,/do not repeat/);assert.deepEqual(formulas,["1d6"]);assert.equal(writes(),0);assert.deepEqual(worldSnapshot(),before);
});
test("an admitted collision uses no component/location selection dice and applies both prepared effects",async()=>{
  const {a,b,payload}=await collisionFixture();await gun(b);await gun(b);const formulas=instrument();
  const report=await command("collision",a,payload);assert.match(report,/4\/4 damage/);assert.deepEqual(formulas,["1d6"]);
  assert.equal(a.system.armor.front.value,16);assert.equal(b.system.armor.front.value,16);assert.equal(a.system.speed,10);assert.equal(b.system.speed,0);
});
for(const [plastic,expected]of [[10,7],[0,0]])test(`layered laser damage persists plain metal before ${plastic} reflective nonmetal points`,async()=>{
  const p=driver("Pilot"),car=vehicle("Layered armor",p);game.actors.push(p,car);car.system.design.armorType="reflective";
  car.system.armor.front={value:plastic,max:plastic,metal:4,metalMax:4};
  // A sufficiently strong internal receiver isolates the front layer's result.
  await car.createEmbeddedDocuments("Item",[{name:"Original receiver",type:"component",system:{kind:"plant",location:"frontPlant",durability:{value:20,max:20}}}]);
  await command("damage",car,{side:"front",amount:11,laser:true,dice:[5,6]});
  assert.equal(car.system.armor.front.value,expected);assert.equal(car.system.armor.front.metal,3);
  assert.equal(car.items[0].system.durability.value,plastic?20:13);
});
for(const [cause,plant]of [["ram",5],["roll",8]])test(`saved ${cause} damage leaves exposed weapons outside roll-cage protection`,async()=>{
  const p=driver("Pilot"),car=vehicle("Cage stage",p);game.actors.push(p,car);car.system.armor.front.value=0;
  await gun(car);
  await car.createEmbeddedDocuments("Item",[
    {name:"Original receiver",type:"component",system:{kind:"plant",location:"frontPlant",durability:{value:8,max:8}}},
    {name:"Working cage marker",type:"component",system:{kind:"rollCage",location:"equipment",durability:{value:1,max:1}}}
  ]);
  await command("damage",car,{side:"front",amount:9,collision:true,cause});
  assert.equal(car.items.find(item=>item.type==="weapon").system.durability.value,0);
  assert.equal(car.items.find(item=>item.system.kind==="plant").system.durability.value,plant);
});
