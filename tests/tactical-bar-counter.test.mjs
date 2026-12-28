// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {actingChoices,followActingCounter,setActingPin} from "../module/sheets/tactical-bar-counter.mjs";

const player={id:"p",isGM:false},gm={id:"g",isGM:true};
const actor=(id,type="vehicle",extra={})=>({id,uuid:`Actor.${id}`,name:id,type,isOwner:true,system:{},...extra});
const counter=(who,id=who.id,extra={})=>({actor:who,document:{uuid:`Scene.s.Token.${id}`,name:`${id} counter`,hidden:false,...extra}});
function table(actors,tokens,controlled=[]) {
  const byUuid=new Map(actors.map(row=>[row.uuid,row]));
  return {state:{active:true,scene:"s",participants:actors.map(row=>row.uuid)},resolve:uuid=>byUuid.get(uuid),
    canvas:{ready:true,scene:{id:"s"},tokens:{placeables:tokens,controlled}}};
}

test("a player is offered only counters they own and can see, and a vehicle with none by its record",()=>{
  const car=actor("Car"),foe=actor("Foe","vehicle",{isOwner:false}),wreck=actor("Wreck","vehicle",{system:{destroyed:true}}),
    seated=actor("Seated","driver",{system:{onFoot:false}}),walker=actor("Walker","driver",{system:{onFoot:true}}),
    secret=actor("Secret"),parked=actor("Parked");
  const all=table([car,foe,wreck,seated,walker,secret,parked],[counter(car),counter(foe),counter(wreck),counter(walker),counter(secret,"Secret",{hidden:true})]);
  const labels=user=>actingChoices({...all,user}).map(row=>row.label);
  assert.deepEqual(labels(player),["Car counter","Walker counter","Parked (no counter in view)"]);
  assert.deepEqual(labels(gm),["Car counter","Foe counter","Walker counter","Secret counter","Parked (no counter in view)"]);
  assert.deepEqual(actingChoices({...all,user:player,state:{active:false}}),[]);
  // Counters on another scene are not acted for.
  assert.ok(actingChoices({...all,user:player,canvas:{...all.canvas,scene:{id:"other"}}}).every(row=>!row.tokenUuid));
});

test("one selected counter is followed, and deselecting keeps it",()=>{
  const a=actor("A"),b=actor("B"),tokens=[counter(a),counter(b)],ui={},both=table([a,b],tokens);
  followActingCounter(ui,{...both,user:player});
  assert.equal(ui.actingTokenUuid,undefined,"a player with two counters chooses");
  assert.equal(ui.actingChoices.length,2);
  both.canvas.tokens.controlled=[tokens[1]];
  followActingCounter(ui,{...both,user:player});
  assert.equal(ui.actingTokenUuid,tokens[1].document.uuid);
  both.canvas.tokens.controlled=[];
  followActingCounter(ui,{...both,user:player});
  assert.equal(ui.actingTokenUuid,tokens[1].document.uuid);
  // Selecting several keeps the current one only while it is among them.
  both.canvas.tokens.controlled=[...tokens];
  followActingCounter(ui,{...both,user:player});
  assert.equal(ui.actingTokenUuid,tokens[1].document.uuid);
});

test("a player's only counter is chosen for them, a GM's is not, and losing one clears it before the last one left is taken",()=>{
  const a=actor("A"),one=table([a],[counter(a)]),mine={},theirs={};
  followActingCounter(mine,{...one,user:player});
  assert.equal(mine.actingTokenUuid,"Scene.s.Token.A");
  followActingCounter(theirs,{...one,user:gm});
  assert.equal(theirs.actingTokenUuid,undefined);
  setActingPin(mine,{tokenUuid:"Scene.s.Token.gone"});
  followActingCounter(mine,{...one,user:player});
  assert.equal(mine.actingTokenUuid,undefined);
  followActingCounter(mine,{...one,user:player});
  assert.equal(mine.actingTokenUuid,"Scene.s.Token.A");
  setActingPin(mine,{actorUuid:"Actor.A"});
  followActingCounter(mine,{...one,state:{active:false},user:player});
  assert.equal(mine.actingActorUuid,undefined);
});
