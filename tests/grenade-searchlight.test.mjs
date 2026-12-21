// SPDX-License-Identifier: GPL-3.0-only
// Classic p. 59 searchlight tracking and blinding applied to grenades, through
// the real throw and launcher commands.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {PRESETS} from "../module/data/equipment.mjs";
import {resetGameplay,driver,vehicle,token,command,saved,scene} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);

// A lamp car at (0.25, 4.5) inches and a dark car whose counter covers
// x 0-0.5, y 0-1, at night. Fixture dice are all 3s, so the light tracks and blinds.
async function night({dark=car=>{},nightCombat=true}={}) {
  const p=driver("Spotter"),q=driver("Dark driver"),a=vehicle("Lamp car",p),b=vehicle("Dark car",q);
  game.actors.push(p,q,a,b);canvas.scene=scene;
  token(a,0,400,0);const darkToken=token(b,0,0,180);
  await command("preset",a,{preset:"searchlight"});
  const lamp=a.items.at(-1);
  await dark({q,b});
  if(nightCombat)await command("setNightCombat",null,{enabled:true});
  return {p,q,a,b,lamp,darkToken};
}
const walker=async(name,x,y,preset="smokeGrenade")=>{
  const w=driver(name);w.system.pedestrian={pace:"stationary"};game.actors.push(w);token(w,x,y,0);
  await command("setupPersonal",w,{preset});return {w,item:w.items.at(-1)};
};
const light=(a,lamp,p,darkToken,mode)=>command("operateSearchlight",a,{itemId:lamp.id,mode,person:p.id,targetUuid:darkToken.uuid});

test("a grenade aimed at a point on a tracked counter takes no night penalty; one aimed beside it does",async()=>{
  const {p,a,lamp,darkToken}=await night();
  const on=await walker("On target",100,300),again=await walker("Second throw",100,340),off=await walker("Beside",100,320);
  await command("start");
  // Before the light tracks anything, the night -3 applies.
  const before=await command("throwGrenade",on.w,{itemId:on.item.id,x:0.25,y:0.5});
  assert.equal(saved.grenades.at(-1).modifiers.visibility,-3);assert.doesNotMatch(before,/searchlight/);
  await light(a,lamp,p,darkToken,"track");
  assert.equal(lamp.system.searchlightState.tracked,true);
  const hit=await command("throwGrenade",again.w,{itemId:again.item.id,x:0.25,y:0.5});
  assert.match(hit,/searchlight-tracked target: no night penalty/);
  assert.equal(saved.grenades.at(-1).modifiers.visibility,0);
  // A point off the counter attacks no tracked object.
  await command("throwGrenade",off.w,{itemId:off.item.id,x:1.25,y:0.5});
  assert.equal(saved.grenades.at(-1).modifiers.visibility,-3);
});

test("a counter edge counts as on the counter; a tracking record from an earlier turn does not",async()=>{
  const {p,a,lamp,darkToken}=await night();
  const edge=await walker("Edge",100,300),late=await walker("Late",100,320);
  await command("start");
  await light(a,lamp,p,darkToken,"track");
  await command("throwGrenade",edge.w,{itemId:edge.item.id,x:0.5,y:0.5});
  assert.equal(saved.grenades.at(-1).modifiers.visibility,0);
  for(let i=0;i<5;i++)await command("next");
  await command("throwGrenade",late.w,{itemId:late.item.id,x:0.25,y:0.5});
  assert.equal(saved.grenades.at(-1).modifiers.visibility,-3);
});

test("a thrower whose vehicle's occupants are blinded takes -10 on top of the night penalty",async()=>{
  const {p,q,a,b,lamp,darkToken}=await night({dark:async({q,b})=>{q.system.onFoot=false;q.system.seatedVehicle=b.uuid;await command("setupPersonal",q,{preset:"smokeGrenade"});}});
  const item=q.items.at(-1);
  await command("start");
  await light(a,lamp,p,darkToken,"blind");
  assert.equal(lamp.system.searchlightState.blinded,true);
  const report=await command("throwGrenade",q,{itemId:item.id,x:1.25,y:0.5,firingSide:"left"});
  assert.match(report,/blinded by searchlight -10/);
  assert.equal(saved.grenades.at(-1).modifiers.visibility,-13);
});

test("in daylight the light cannot be operated and a grenade keeps its ordinary visibility",async()=>{
  const {p,a,lamp,darkToken}=await night({nightCombat:false});
  const w=await walker("Day walker",100,300);
  await command("start");
  await assert.rejects(light(a,lamp,p,darkToken,"track"),/night/i);
  await command("throwGrenade",w.w,{itemId:w.item.id,x:0.25,y:0.5});
  assert.equal(saved.grenades.at(-1).modifiers.visibility,0);
});

test("a vehicle grenade launcher fired from a blinded car takes -10; at a tracked counter it loses the night entry",async()=>{
  const {p,a,b,q,lamp,darkToken}=await night();
  // The lamp car's front launcher fires at the dark car; its own crew is not blinded.
  const launcher=structuredClone(PRESETS.grenadeLauncher);launcher.system.mount="front";
  await a.createEmbeddedDocuments("Item",[launcher]);
  const armed=a.items.find(item=>item.system.kind==="grenadeLauncher");
  await command("loadGrenadeLauncher",a,{itemId:armed.id,rounds:["smoke","smoke"]});
  // The dark car carries its own launcher, aimed back at the lamp car.
  const own=structuredClone(PRESETS.grenadeLauncher);own.system.mount="front";
  await b.createEmbeddedDocuments("Item",[own]);
  const returned=b.items.find(item=>item.system.kind==="grenadeLauncher");
  await command("loadGrenadeLauncher",b,{itemId:returned.id,rounds:["smoke"]});
  await command("start");
  await light(a,lamp,p,darkToken,"blind");
  const tracked=await command("fireGrenadeLauncher",a,{itemId:armed.id,x:0.25,y:0.5});
  assert.match(tracked,/searchlight-tracked target: no night penalty/);
  assert.equal(saved.grenades.at(-1).modifiers.visibility,0);
  const blind=await command("fireGrenadeLauncher",b,{itemId:returned.id,x:0.25,y:4.5});
  assert.match(blind,/blinded by searchlight -10/);
  assert.equal(saved.grenades.at(-1).modifiers.visibility,-13);
});

test("a hand-held launcher fired on foot at a tracked counter takes no night penalty",async()=>{
  const {p,a,lamp,darkToken}=await night();
  const {w,item}=await walker("Launcher walker",100,300,"grenadeLauncher");
  await command("loadPersonalGrenadeLauncher",w,{itemId:item.id,rounds:["smoke:impact"]});
  await command("start");
  await light(a,lamp,p,darkToken,"track");
  const report=await command("firePersonalGrenadeLauncher",w,{itemId:item.id,x:0.25,y:0.5});
  assert.match(report,/launched smoke grenade \(searchlight-tracked target: no night penalty\) \(to hit 7/);
  assert.equal(saved.grenades.at(-1).modifiers.visibility,0);
});
