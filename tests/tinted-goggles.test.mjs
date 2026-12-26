// SPDX-License-Identifier: GPL-3.0-only
// Tinted goggles (Compendium, second edition, 1990, p. 47; issue #27). Numbers were read from the page image. They
// protect the wearer against searchlights as tinted windows do (p. 92; tests/tinted-windows.test.mjs).
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {PERSONAL_PRESETS} from "../module/data/personal-equipment.mjs";
import {personalVision,visionConflict,visionFeatures,wearsTintedGoggles} from "../module/rules/personal-vision.mjs";
import {publicationSettingKey,sourceOf} from "../module/rules/publications.mjs";
import {TINT_HOLD_TURNS,gogglesPolarized,searchlightRecord,searchlightAttempt} from "../module/rules/searchlights.mjs";
import {crewBlinded,searchlightConditions,grenadeSearchlight,tintedGogglesDark,tintPolarized} from "../module/services/searchlights.mjs";
import {encounter} from "../module/services/gameplay.mjs";
import {resetGameplay,driver,vehicle,token,command,scene} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);

const BOOK="compendium-2e-1990";
const allow=()=>{const get=game.settings.get;game.settings.get=(scope,key)=>key===publicationSettingKey(BOOK)?true:get(scope,key);};
const pair=(key,mode="worn")=>{const item={id:key,...structuredClone(PERSONAL_PRESETS[key])};item.system.wearMode=mode;return item;};
const lamp=(turn,{runs,target="V"}={})=>({kind:"searchlight",durability:{value:1},searchlightState:searchlightRecord({attempt:searchlightAttempt({mode:"blind",dice:9,night:true}),turn:`e:${turn}`,operatorId:"op",targetActorUuid:target,targetName:"Car",...(runs===undefined?{}:{runs})})});

test("the entry carries its numbers: $20, no grenade-equivalents, Compendium p. 47",()=>{
  const preset=PERSONAL_PRESETS.tintedGoggles,data=preset.system;
  assert.deepEqual(sourceOf(preset),{publication:BOOK,page:47});
  assert.deepEqual([preset.name,preset.type,data.personal,data.kind,data.personalVision,data.cost,data.ge,data.wearMode],["Tinted goggles","component",true,"personalVision","tinted",20,0,"carried"]);
  assert.deepEqual(visionFeatures("tinted"),{mask:false,goggles:false,infrared:false,tinted:true});
  assert.equal(visionFeatures("goggles").tinted,false);
});

test("they give no night sight, go over the eyes like any goggles, and can be worn with a gas mask",()=>{
  const person={system:{bodyArmor:{value:0}},items:[pair("tintedGoggles")]};
  assert.deepEqual(personalVision(person,{night:true}),{night:-3,paint:0,gasProtected:false});
  assert.equal(wearsTintedGoggles(person),true);
  for(const other of ["nightGoggles","nightMask","irGoggles"])assert.equal(visionConflict(person,PERSONAL_PRESETS[other]),true,other);
  assert.equal(visionConflict(person,PERSONAL_PRESETS.gasMask),false);
  assert.equal(visionConflict({system:{},items:[pair("nightGoggles")]},PERSONAL_PRESETS.tintedGoggles),true,"not over light-intensifier goggles");
  assert.equal(wearsTintedGoggles({system:{},items:[pair("tintedGoggles","carried")]}),false,"carried, not worn");
  const broken=pair("tintedGoggles");broken.system.durability.value=0;
  assert.deepEqual([wearsTintedGoggles({system:{},items:[broken]}),wearsTintedGoggles({system:{},items:[pair("nightGoggles")]}),wearsTintedGoggles(null),wearsTintedGoggles({system:{}})],[false,false,false,false]);
});

test("the goggles are dark from the turn after the first light on the wearer's vehicle, or on the wearer on foot",()=>{
  const lights=[lamp(3,{runs:[{target:"V",first:3,last:3}]})],car=turn=>gogglesPolarized(lights,{encounter:"e",turn,carrierUuid:"V",wearerUuid:"P"});
  assert.deepEqual([3,4,3+TINT_HOLD_TURNS,4+TINT_HOLD_TURNS].map(car),[false,true,true,false]);
  assert.equal(gogglesPolarized(lights,{encounter:"e",turn:4,wearerUuid:"P"}),false,"on foot, the light on the car is not on the wearer");
  assert.equal(gogglesPolarized(lights,{encounter:"e",turn:4,wearerUuid:"V"}),true,"a light on the wearer on foot");
  assert.equal(gogglesPolarized(lights,{encounter:"e",turn:4,carrierUuid:"W",wearerUuid:"V"}),false,"aboard, only light on the vehicle counts");
  assert.equal(gogglesPolarized(lights,{encounter:"x",turn:4,carrierUuid:"V"}),false);assert.equal(gogglesPolarized(lights,{encounter:"e",turn:4}),false);
});

// A lamp car and a dark car three inches apart, at night; the dark car's driver wears the goggles when `worn`.
async function lamps(worn=true) {
  allow();
  const p=driver("Spotter"),q=driver("Dark driver"),r=driver("Dark gunner"),a=vehicle("Lamp car",p),b=vehicle("Dark car",q);
  game.actors.push(p,q,r,a,b);canvas.scene=scene;
  token(a,0,400,0);const darkToken=token(b,0,0,180);
  await command("crew",b,{person:r.id,role:"gunner"});
  await command("preset",a,{preset:"searchlight"});const light=a.items.at(-1);
  if(worn)await q.createEmbeddedDocuments("Item",[pair("tintedGoggles")]);
  await command("setNightCombat",null,{enabled:true});
  await command("start");
  const state=()=>encounter();
  return {a,b,p,q,r,light,state,darkToken,
    blind:async(mode="blind")=>String(await command("operateSearchlight",a,{itemId:light.id,mode,person:p.id,targetUuid:darkToken.uuid})),
    turn:async number=>{while(state().turn<number)await command("next");},
    sight:firer=>searchlightConditions(state(),{night:-3,firerVehicleUuid:b.uuid,firer})};
}

test("in play the first turn of light blinds the wearer in full; from the next turn only the wearer ignores it",async()=>{
  const f=await lamps(),first=f.state().turn;
  assert.match(await f.blind(),/occupants are blinded and lit for attackers this turn; tinted goggles darken \(Dark driver\): from next turn the light is ignored\./);
  assert.deepEqual([crewBlinded(f.state(),f.b.uuid,f.q),crewBlinded(f.state(),f.b.uuid,f.r),tintedGogglesDark(f.state(),f.q,f.b.uuid)],[true,true,false]);
  assert.deepEqual([f.sight(f.q).night,f.sight(f.q).blinded],[-3,-10]);
  await f.turn(first+1);
  // No light yet this turn: the goggles are still dark, and firing costs the wearer 1 more.
  assert.deepEqual([tintedGogglesDark(f.state(),f.q,f.b.uuid),tintedGogglesDark(f.state(),f.r,f.b.uuid),tintPolarized(f.state(),f.b.uuid)],[true,false,false]);
  assert.deepEqual([f.sight(f.q).night,f.sight(f.q).blinded,f.sight(f.q).polarized],[-4,0,true]);
  assert.deepEqual([f.sight(f.r).night,f.sight(f.r).blinded,f.sight(f.r).polarized],[-3,0,false]);
  assert.match(await f.blind(),/occupants are blinded and lit for attackers this turn; tinted goggles are dark \(Dark driver\): not blinded\./);
  // The wearer is spared; the gunner beside them, and anyone asked about without a name, is not.
  assert.deepEqual([crewBlinded(f.state(),f.b.uuid,f.q),crewBlinded(f.state(),f.b.uuid,f.r),crewBlinded(f.state(),f.b.uuid)],[false,true,true]);
  assert.deepEqual([f.sight(f.q).blinded,f.sight(f.q).night],[0,-4]);
  assert.deepEqual([f.sight(f.r).blinded,f.sight(f.r).night],[-10,-3]);
  assert.deepEqual([f.sight(null).blinded,f.sight(null).night],[-10,-3],"automatic fire and unnamed firers get nothing from the goggles");
  // A grenade thrown from the car by the wearer reads the same goggles.
  const pose=()=>({pose:{x:0,y:0,rotation:0},length:1,width:0.5});
  const thrown=grenadeSearchlight(f.state(),{scene,point:{x:20,y:20},night:-3,firerVehicleUuid:f.b.uuid,tokenPose:pose,firer:f.q});
  assert.deepEqual([thrown.night,thrown.blinded,thrown.polarized],[-4,0,true]);
  const other=grenadeSearchlight(f.state(),{scene,point:{x:20,y:20},night:-3,firerVehicleUuid:f.b.uuid,tokenPose:pose,firer:f.r});
  assert.deepEqual([other.night,other.blinded,other.polarized],[-3,-10,false]);
});

test("in play the goggles clear five turns after the last light, and the next light blinds again",async()=>{
  const f=await lamps(),first=f.state().turn;
  await f.blind();
  await f.turn(first+TINT_HOLD_TURNS);
  assert.equal(tintedGogglesDark(f.state(),f.q,f.b.uuid),true);
  await f.turn(first+TINT_HOLD_TURNS+1);
  assert.deepEqual([tintedGogglesDark(f.state(),f.q,f.b.uuid),f.sight(f.q).night],[false,-3]);
  assert.match(await f.blind(),/tinted goggles darken \(Dark driver\)/);
  assert.equal(crewBlinded(f.state(),f.b.uuid,f.q),true);
});

test("in play a tracking light darkens the goggles too, and goggles taken off or carried do nothing",async()=>{
  const f=await lamps(),first=f.state().turn;
  assert.match(await f.blind("track"),/is lit for attackers this turn; tinted goggles darken \(Dark driver\)/);
  await f.turn(first+1);
  await f.blind();
  assert.equal(crewBlinded(f.state(),f.b.uuid,f.q),false);
  f.q.items.at(-1).system.wearMode="carried";
  assert.deepEqual([crewBlinded(f.state(),f.b.uuid,f.q),tintedGogglesDark(f.state(),f.q,f.b.uuid),f.sight(f.q).night],[true,false,-3]);
});

test("in play a crew without the goggles is blinded every turn, and the report says nothing of goggles",async()=>{
  const f=await lamps(false),first=f.state().turn;
  assert.doesNotMatch(await f.blind(),/goggles/);
  await f.turn(first+1);
  assert.doesNotMatch(await f.blind(),/goggles/);
  assert.equal(crewBlinded(f.state(),f.b.uuid,f.q),true);
});

test("in play dark tinted windows already protect everyone, so the report does not name the goggles",async()=>{
  const f=await lamps();
  await f.b.createEmbeddedDocuments("Item",[{name:"Tinted windows",type:"component",system:{kind:"tintedWindows",location:"equipment",quantity:1,durability:{value:1,max:1}}}]);
  const first=f.state().turn;
  await f.blind();await f.turn(first+1);
  const report=await f.blind();
  assert.match(report,/its tinted windows are dark, so its occupants are not blinded\./);assert.doesNotMatch(report,/goggles/);
  // Windows and goggles together cost 1 at night, not 2.
  assert.deepEqual([f.sight(f.q).night,f.sight(f.q).blinded],[-4,0]);
});

test("in play a light on a wearer on foot darkens the goggles: 1 worse at night from the next turn",async()=>{
  allow();
  const p=driver("Spotter"),w=driver("Walker"),a=vehicle("Lamp car",p);w.system.pedestrian={pace:"stationary"};
  game.actors.push(p,w,a);canvas.scene=scene;
  token(a,0,400,0);const walker=token(w,0,0,180);
  await command("preset",a,{preset:"searchlight"});const light=a.items.at(-1);
  await w.createEmbeddedDocuments("Item",[pair("tintedGoggles")]);
  await command("setNightCombat",null,{enabled:true});await command("start");
  if(!encounter().participants.includes(w.uuid))encounter().participants.push(w.uuid);
  const first=encounter().turn,sight=()=>searchlightConditions(encounter(),{night:-3,firer:w});
  assert.match(String(await command("operateSearchlight",a,{itemId:light.id,mode:"track",person:p.id,targetUuid:walker.uuid,modifier:10})),/is lit for attackers this turn; tinted goggles darken \(Walker\): dark from next turn\./);
  assert.deepEqual([sight().night,sight().polarized],[-3,false]);
  while(encounter().turn<first+1)await command("next");
  assert.deepEqual([sight().night,sight().polarized,tintedGogglesDark(encounter(),w)],[-4,true,true]);
});

test("by day the goggles do nothing, and a world that has not allowed the Compendium does not sell them",async()=>{
  const f=await lamps(),first=f.state().turn;
  await f.blind();await f.turn(first+1);await f.blind();
  assert.deepEqual([tintedGogglesDark(f.state(),f.q,f.b.uuid),crewBlinded(f.state(),f.b.uuid,f.r)],[true,true]);
  f.state().nightCombat=false;
  assert.deepEqual([tintedGogglesDark(f.state(),f.q,f.b.uuid),crewBlinded(f.state(),f.b.uuid,f.q),crewBlinded(f.state(),f.b.uuid,f.r)],[false,false,false]);
  resetGameplay();
  const p=driver("Buyer");p.system.pedestrian={pace:"stationary"};game.actors.push(p);
  await assert.rejects(command("setupPersonal",p,{preset:"tintedGoggles"}),/which this world does not allow/);
  allow();
  await command("setupPersonal",p,{preset:"tintedGoggles"});
  const item=p.items.at(-1);
  assert.deepEqual([item.system.personalVision,item.system.wearMode,wearsTintedGoggles(p)],["tinted","carried",false]);
  await command("wearPersonalVision",p,{itemId:item.id,mode:"worn"});
  assert.equal(wearsTintedGoggles(p),true);
  // Light-intensifier goggles cannot go on over them.
  await command("setupPersonal",p,{preset:"nightGoggles"});
  await assert.rejects(command("wearPersonalVision",p,{itemId:p.items.at(-1).id,mode:"worn"}),/./);
  assert.equal(p.items.at(-1).system.wearMode,"carried");
});
