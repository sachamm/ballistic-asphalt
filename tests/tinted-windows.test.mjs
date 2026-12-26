// SPDX-License-Identifier: GPL-3.0-only
// Light-reactive tinted windows (Compendium, second edition, 1990, p. 92; issue #27). Numbers were read from the
// page image.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {PRESETS} from "../module/data/equipment.mjs";
import {construction} from "../module/rules/construction.mjs";
import {publicationSettingKey,sourceOf} from "../module/rules/publications.mjs";
import {TINT_KIND,TINT_HOLD_TURNS,TINT_NIGHT_PENALTY,tintedWindowsFitted,lightExposure,lightRuns,runsToRecord,windowsPolarized,searchlightVisibility,searchlightRecord,validSearchlightRecord,searchlightAttempt,SEARCHLIGHT_BLINDED_PENALTY} from "../module/rules/searchlights.mjs";
import {crewBlinded,searchlightConditions,grenadeSearchlight,tintPolarized} from "../module/services/searchlights.mjs";
import {encounter} from "../module/services/gameplay.mjs";
import {resetGameplay,driver,vehicle,token,command,scene} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);

const BOOK="compendium-2e-1990";
const allow=()=>{const get=game.settings.get;game.settings.get=(scope,key)=>key===publicationSettingKey(BOOK)?true:get(scope,key);};
const hit=mode=>searchlightAttempt({mode,dice:9,night:true});
// A light's saved record in `turn` of encounter "e": it reached `target` unless `dice` missed, and carries `runs`.
const lamp=(turn,{runs,mode="blind",target="V",dice=9}={})=>({kind:"searchlight",durability:{value:1},searchlightState:searchlightRecord({attempt:searchlightAttempt({mode,dice,night:true}),turn:`e:${turn}`,operatorId:"op",targetActorUuid:target,targetName:"Car",...(runs===undefined?{}:{runs})})});
const run=(first,last=first,target="V")=>({target,first,last});
const at=turn=>({encounter:"e",turn,targetActorUuid:"V"});
const WINDOWS=[{kind:TINT_KIND,durability:{value:1}}];

test("the entry carries its numbers and takes no weight or space",()=>{
  const preset=PRESETS.tintedWindows,data=preset.system;
  assert.deepEqual(sourceOf(preset),{publication:BOOK,page:92});
  assert.deepEqual([data.kind,data.cost,data.weight,data.spaces],[TINT_KIND,500,0,0]);
  assert.deepEqual([TINT_HOLD_TURNS,TINT_NIGHT_PENALTY],[5,-1]);
  const empty=construction({body:"luxury"}),built=construction({body:"luxury",items:[preset]});
  assert.deepEqual([built.cost-empty.cost,built.weight-empty.weight,built.spaces-empty.spaces],[500,0,0]);
  assert.deepEqual([tintedWindowsFitted(WINDOWS),tintedWindowsFitted([{kind:TINT_KIND,location:"cargo"}]),tintedWindowsFitted([{kind:TINT_KIND,onSidecar:true}]),tintedWindowsFitted([{kind:TINT_KIND,durability:{value:0}}]),tintedWindowsFitted([]),tintedWindowsFitted(undefined)],[true,false,false,false,false,false]);
});

test("a run of light begins with the first light and counts until five turns after the last",()=>{
  assert.equal(lightExposure([],at(3)),null);
  const one=[lamp(3,{runs:[run(3)]})];
  assert.deepEqual([3,4,8].map(turn=>lightExposure(one,at(turn))),[{first:3,last:3},{first:3,last:3},{first:3,last:3}]);
  assert.equal(lightExposure(one,at(9)),null,"over after five turns without light");
  assert.equal(lightExposure(one,at(2)),null,"a record of a later turn tells nothing about an earlier one");
  // The next light within the five turns carries the run on; one after them starts a new run.
  const next=turn=>runsToRecord(one,{...at(turn),reached:true});
  assert.deepEqual([next(3),next(8),next(9)],[[run(3)],[run(3,8)],[run(9)]]);
  assert.deepEqual(runsToRecord([],{...at(4),reached:true}),[run(4)]);
  assert.equal(runsToRecord([],{...at(4),reached:false}),undefined,"a miss with nothing to carry saves no runs");
  // A second light joins the run; the records agree however they are merged.
  assert.deepEqual(lightExposure([lamp(3,{runs:[run(3)]}),lamp(6,{runs:[run(3,6)]})],at(7)),{first:3,last:6});
  // A tracking light counts as light on the vehicle; another target and another encounter do not.
  assert.deepEqual(lightExposure([lamp(3,{runs:[run(3)],mode:"track"})],at(4)),{first:3,last:3});
  assert.equal(lightExposure([lamp(3,{runs:[run(3,3,"W")],target:"W"})],at(4)),null);
  assert.equal(lightExposure(one,{encounter:"f",turn:4,targetActorUuid:"V"}),null);
  // A destroyed light still tells what it did.
  assert.deepEqual(lightExposure([{...lamp(3,{runs:[run(3)]}),durability:{value:0}}],at(4)),{first:3,last:3});
  // A changed record is not believed, and neither is a run that ends after its record was written.
  const forged=lamp(5,{runs:[run(5)]});forged.searchlightState.runs=[run(1,5)];
  assert.equal(lightExposure([forged],at(6)),null);
  assert.equal(lightExposure([lamp(5,{runs:[run(5,7)]})],at(7)),null);
  assert.deepEqual([...lightRuns(one,{encounter:"e",turn:4})],[["V",{first:3,last:3}]]);
  assert.equal(lightRuns(one,{encounter:"e",turn:1.5}).size,0);
});

test("a light that misses or turns to another target carries the earlier run in its new record",()=>{
  // Turn 3: the light reaches V. Turn 4: it misses V. Its new record still holds V's run.
  const missed=runsToRecord([lamp(3,{runs:[run(3)]})],{...at(4),reached:false});
  assert.deepEqual(missed,[run(3)]);
  const afterMiss=[lamp(4,{runs:missed,dice:3})];
  assert.equal(afterMiss[0].searchlightState.tracked,false);
  assert.deepEqual(lightExposure(afterMiss,at(5)),{first:3,last:3});
  assert.deepEqual(runsToRecord(afterMiss,{...at(6),reached:true}),[run(3,6)],"light within the five turns carries the run on");
  // Turn 4: it reaches W instead. Both runs are kept, in a fixed order; V's ends after turn 8, W's after turn 9.
  const turned=runsToRecord([lamp(3,{runs:[run(3)]})],{encounter:"e",turn:4,targetActorUuid:"W",reached:true});
  assert.deepEqual(turned,[run(3),run(4,4,"W")]);
  const afterTurn=[lamp(4,{runs:turned,target:"W"})];
  assert.deepEqual([lightExposure(afterTurn,at(8)),lightExposure(afterTurn,at(9)),lightExposure(afterTurn,{encounter:"e",turn:9,targetActorUuid:"W"})],[{first:3,last:3},null,{first:4,last:4}]);
  assert.deepEqual(runsToRecord(afterTurn,{encounter:"e",turn:9,targetActorUuid:"W",reached:false}),[run(4,4,"W")],"a run that has ended is dropped");
});

test("records saved before runs were recorded stay valid, and the runs are covered by the digest",()=>{
  const old=searchlightRecord({attempt:hit("blind"),turn:"e:3",operatorId:"op",targetActorUuid:"V",targetName:"Car"});
  assert.equal(Object.hasOwn(old,"runs"),false);
  assert.equal(old.digest,JSON.stringify(["e:3","blind","op","V","Car",9,old.total,6,true,true]),"the digest of a record without runs is unchanged");
  assert.equal(validSearchlightRecord(old,"e:3"),true);
  // Such records each tell of their own target, and two of them make one run.
  assert.deepEqual(lightExposure([{kind:"searchlight",searchlightState:old}],at(4)),{first:3,last:3});
  assert.deepEqual(lightExposure([lamp(3),lamp(4)],at(5)),{first:3,last:4});
  assert.equal(lightExposure([lamp(3,{dice:3})],at(4)),null,"a miss saved without runs tells nothing");
  const now=searchlightRecord({attempt:hit("blind"),turn:"e:3",operatorId:"op",targetActorUuid:"V",targetName:"Car",runs:[run(2,3)]});
  assert.equal(validSearchlightRecord(now,"e:3"),true);
  assert.equal(validSearchlightRecord({...now,runs:[run(3)]},"e:3"),false);
  for(const bad of [[],[{target:"V",first:3,last:2}],[{target:"",first:1,last:1}],[{target:"V",first:1.5,last:2}],"V"])assert.throws(()=>searchlightRecord({attempt:hit("blind"),turn:"e:3",operatorId:"op",targetActorUuid:"V",targetName:"Car",runs:bad}),/runs of light/);
  // A turn key with no number is not read as turn 0.
  assert.equal(lightExposure([{kind:"searchlight",searchlightState:{...old,turn:"e:"}}],{encounter:"e",turn:0,targetActorUuid:"V"}),null);
});

test("the windows are dark from the turn after the first light; dark windows stop the blinding and cost 1 at night",()=>{
  const lights=[lamp(3,{runs:[run(3)]})],is=turn=>windowsPolarized(WINDOWS,lights,{encounter:"e",turn,vehicleUuid:"V"});
  assert.deepEqual([3,4,8,9].map(is),[false,true,true,false]);
  assert.equal(windowsPolarized([],lights,{encounter:"e",turn:4,vehicleUuid:"V"}),false,"no windows, no effect");
  assert.deepEqual(searchlightVisibility({night:-3,blinded:true}),{night:-3,blinded:SEARCHLIGHT_BLINDED_PENALTY});
  assert.deepEqual(searchlightVisibility({night:-3,blinded:true,polarized:true}),{night:-4,blinded:0});
  assert.deepEqual(searchlightVisibility({night:-1,polarized:true}),{night:-2,blinded:0});
  // Nothing to make worse when the target is lit or the firer has no night penalty; automatic fire is not the crew's.
  assert.deepEqual(searchlightVisibility({night:-3,tracked:true,polarized:true}),{night:0,blinded:0});
  assert.deepEqual(searchlightVisibility({night:0,polarized:true}),{night:0,blinded:0});
  assert.deepEqual(searchlightVisibility({night:-3,blinded:true,polarized:true,automatic:true}),{night:-3,blinded:0});
});

// A lamp car and a dark car three inches apart, at night; the dark car has the windows when `tinted`.
async function lamps(tinted=true,place=null) {
  allow();
  const p=driver("Spotter"),q=driver("Dark driver"),a=vehicle("Lamp car",p),b=vehicle("Dark car",q);
  game.actors.push(p,q,a,b);canvas.scene=scene;
  token(a,0,400,0);const darkToken=token(b,0,0,180),extra=place?.()??null;
  await command("preset",a,{preset:"searchlight"});const light=a.items.at(-1);
  if(tinted)await command("preset",b,{preset:"tintedWindows"});
  await command("setNightCombat",null,{enabled:true});
  await command("start");
  const state=()=>encounter();
  if(extra&&!state().participants.includes(extra.actor.uuid))state().participants.push(extra.actor.uuid);
  return {a,b,p,light,state,extra,
    blind:async(mode="blind")=>String(await command("operateSearchlight",a,{itemId:light.id,mode,person:p.id,targetUuid:darkToken.uuid})),
    turn:async number=>{while(state().turn<number)await command("next");},
    sight:()=>searchlightConditions(state(),{night:-3,firerVehicleUuid:b.uuid})};
}

test("in play the first turn of light blinds in full; from the next turn the occupants ignore it",async()=>{
  const f=await lamps(),first=f.state().turn;
  assert.match(await f.blind(),/occupants are blinded and lit for attackers this turn; its tinted windows darken/);
  assert.deepEqual(f.light.system.searchlightState.runs,[{target:f.b.uuid,first,last:f.state().turn}]);
  assert.deepEqual([crewBlinded(f.state(),f.b.uuid),tintPolarized(f.state(),f.b.uuid)],[true,false]);
  assert.deepEqual([f.sight().night,f.sight().blinded],[-3,-10]);
  await f.turn(first+1);
  // No light yet this turn: the windows are still dark, and firing out costs 1 more.
  assert.deepEqual([crewBlinded(f.state(),f.b.uuid),tintPolarized(f.state(),f.b.uuid)],[false,true]);
  assert.deepEqual([f.sight().night,f.sight().blinded,f.sight().polarized],[-4,0,true]);
  assert.match(await f.blind(),/is lit for attackers this turn; its tinted windows are dark, so its occupants are not blinded/);
  assert.equal(f.light.system.searchlightState.blinded,true,"the light's own record is unchanged");
  assert.deepEqual(f.light.system.searchlightState.runs,[{target:f.b.uuid,first,last:f.state().turn}]);
  assert.deepEqual([crewBlinded(f.state(),f.b.uuid),f.sight().blinded,f.sight().night],[false,0,-4]);
  // A grenade thrown from the car reads the same windows: no blinding, 1 more at night.
  const thrown=grenadeSearchlight(f.state(),{scene,point:{x:20,y:20},night:-3,firerVehicleUuid:f.b.uuid,tokenPose:()=>({pose:{x:0,y:0,rotation:0},length:1,width:0.5})});
  assert.deepEqual([thrown.night,thrown.blinded,thrown.polarized],[-4,0,true]);
  // The lamp car's fire at the lit car still draws no night penalty.
  assert.equal(searchlightConditions(f.state(),{night:-3,targetActorUuid:f.b.uuid,firerVehicleUuid:f.a.uuid}).night,0);
});

test("in play the windows clear five turns after the last light, and the next light blinds again",async()=>{
  const f=await lamps(),first=f.state().turn;
  await f.blind();
  await f.turn(first+TINT_HOLD_TURNS);
  assert.equal(tintPolarized(f.state(),f.b.uuid),true);
  await f.turn(first+TINT_HOLD_TURNS+1);
  assert.deepEqual([tintPolarized(f.state(),f.b.uuid),f.sight().night],[false,-3]);
  assert.match(await f.blind(),/occupants are blinded and lit for attackers this turn; its tinted windows darken/);
  assert.deepEqual(f.light.system.searchlightState.runs,[{target:f.b.uuid,first:first+TINT_HOLD_TURNS+1,last:first+TINT_HOLD_TURNS+1}]);
  assert.equal(crewBlinded(f.state(),f.b.uuid),true);
});

test("in play a tracking light darkens the windows too, so a blinding light the next turn is ignored",async()=>{
  const f=await lamps(),first=f.state().turn;
  assert.doesNotMatch(await f.blind("track"),/tinted/);
  await f.turn(first+1);
  assert.match(await f.blind(),/its occupants are not blinded/);
  assert.equal(crewBlinded(f.state(),f.b.uuid),false);
});

test("in play a light that turns to another car for a turn does not clear the windows",async()=>{
  const r=driver("Third driver"),c=vehicle("Third car",r);
  const f=await lamps(true,()=>{game.actors.push(r,c);return token(c,200,0,180);}),first=f.state().turn;
  await f.blind();
  await f.turn(first+1);
  await command("operateSearchlight",f.a,{itemId:f.light.id,mode:"track",person:f.p.id,targetUuid:f.extra.uuid});
  assert.equal(f.light.system.searchlightState.targetActorUuid,c.uuid);
  assert.deepEqual(f.light.system.searchlightState.runs,[{target:f.b.uuid,first,last:first},{target:c.uuid,first:first+1,last:first+1}].sort((x,y)=>x.target<y.target?-1:1));
  assert.equal(tintPolarized(f.state(),f.b.uuid),true);
  await f.turn(first+2);
  assert.match(await f.blind(),/its occupants are not blinded/);
  assert.equal(crewBlinded(f.state(),f.b.uuid),false);
});

test("in play a car without the windows is blinded every turn the light holds it",async()=>{
  const f=await lamps(false),first=f.state().turn;
  assert.doesNotMatch(await f.blind(),/tinted/);
  await f.turn(first+1);
  assert.deepEqual([tintPolarized(f.state(),f.b.uuid),f.sight().night],[false,-3]);
  assert.doesNotMatch(await f.blind(),/tinted/);
  assert.equal(crewBlinded(f.state(),f.b.uuid),true);
});

test("a world that has not allowed the Compendium does not sell them",async()=>{
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);token(a,0,400,0);canvas.scene=scene;
  await assert.rejects(command("preset",a,{preset:"tintedWindows"}),/./);
});
