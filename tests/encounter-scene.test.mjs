// SPDX-License-Identifier: GPL-3.0-only
// Issue #158 (option B): an encounter records its scene at start, and while it
// runs commands act only through counters on that scene. Through the real commands.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {encounterCandidates,encounterSceneBlocker,gmViewBlocker} from "../module/rules/counter-choice.mjs";
import {resetGameplay,driver,vehicle,token,gun,command,scene,saved,Collection,documents,roadDrawing} from "./support/gameplay-fixture.mjs";
beforeEach(()=>resetGameplay());

const BOUND=/^Error: The encounter is running on another scene, and this counter isn't on it\. Act through this record's counter on the encounter's scene, or end the encounter first\.$/;
function runner(name="Runner") {
  const p=driver(name);p.system.pedestrian={pace:"run",speed:12.5};game.actors.push(p);canvas.scene=scene;
  return p;
}
// A second scene the world lists; `counter` moves onto it.
let other;
function toOtherScene(counter) {
  other??={id:"other",name:"Elsewhere",grid:scene.grid,tokens:new Collection(),drawings:new Collection(),regions:new Collection(),levels:scene.levels};
  scene.tokens.splice(scene.tokens.indexOf(counter),1);other.tokens.push(counter);counter.parent=other;documents.delete(counter.uuid);counter.uuid=`Scene.other.Token.${counter.id}`;documents.set(counter.uuid,counter);
  game.scenes={contents:[scene,other],get:id=>[scene,other].find(candidate=>candidate.id===id)};
  return other;
}
beforeEach(()=>{other=undefined;});
const at=counters=>counters.map(counter=>[counter.x,counter.y]);

test("the rule: candidates on the encounter's scene count first; a counter off it is refused with a remedy",()=>{
  const counters=[{scene:"a"},{scene:"b"}];
  assert.deepEqual(encounterCandidates(counters,"a"),[{scene:"a"}]);
  assert.deepEqual(encounterCandidates(counters,"c"),counters);
  assert.deepEqual(encounterCandidates(counters,null),counters);
  assert.equal(encounterSceneBlocker({encounterScene:null,counterScene:"b"}),null);
  assert.equal(encounterSceneBlocker({encounterScene:"a",counterScene:"a"}),null);
  assert.equal(gmViewBlocker({encounterScene:"a",viewedScene:"a"}),null);assert.equal(gmViewBlocker({encounterScene:null,viewedScene:"b"}),null);
  assert.match(gmViewBlocker({encounterScene:"a",viewedScene:"b",sceneName:"Arena"}).reason,/^The GM isn.t viewing the encounter.s scene \(Arena\)/);
  assert.deepEqual(encounterSceneBlocker({encounterScene:"a",counterScene:"b",sceneName:"Arena"}),{reason:"The encounter is running on another scene (Arena), and this counter isn't on it.",remedy:"Act through this record's counter on the encounter's scene, or end the encounter first."});
});

test("start records the viewed scene as the encounter's scene, and ending clears the binding",async()=>{
  const p=runner(),only=token(p,0,400,0);
  await command("start");
  assert.equal(saved.scene,scene.id);
  await command("end");
  // Once the encounter is over, a counter on another scene is no longer refused for its scene.
  toOtherScene(only);
  const outcome=await command("movePedestrian",p,{dx:1,dy:0,tokenUuid:only.uuid}).then(()=>"",error=>error.message);
  assert.doesNotMatch(outcome,/encounter is running on another scene/);
});

test("a named counter on another scene is refused while the encounter runs, and nothing moves",async()=>{
  const p=runner(),here=token(p,0,400,0),there=token(p,400,400,0);toOtherScene(there);
  await command("start");
  const before=at([here,there]);
  await assert.rejects(command("movePedestrian",p,{dx:1,dy:0,tokenUuid:there.uuid}),BOUND);
  assert.deepEqual(at([here,there]),before);
  await command("movePedestrian",p,{dx:1,dy:0,tokenUuid:here.uuid});
  assert.notDeepEqual(at([here])[0],before[0]);
});

test("an unnamed request acts through the counter on the encounter's scene when another scene has one too",async()=>{
  const p=runner(),here=token(p,0,400,0),there=token(p,400,400,0);toOtherScene(there);
  await command("start");
  const before=at([here,there]);
  await command("movePedestrian",p,{dx:1,dy:0});
  assert.notDeepEqual(at([here])[0],before[0],"the encounter-scene counter moved");assert.deepEqual(at([there])[0],before[1]);
});

test("a sole counter on another scene is refused, not used",async()=>{
  const p=runner(),only=token(p,0,400,0);await command("start");toOtherScene(only);
  p.getActiveTokens=()=>[];
  const [before]=at([only]);
  await assert.rejects(command("movePedestrian",p,{dx:1,dy:0}),BOUND);
  assert.deepEqual(at([only])[0],before);
});

test("a vehicle's move and attack through a counter on another scene are refused before anything is spent",async()=>{
  const q=driver("Driver"),r=driver("Target driver"),a=vehicle("Car",q),b=vehicle("Target",r);game.actors.push(q,r,a,b);
  const here=token(a,0,400,0),target=token(b,0,0,180),weapon=await gun(a);canvas.scene=scene;
  await command("start");
  const there=token(a,400,400,0);toOtherScene(there);
  await assert.rejects(command("attack",a,{tokenUuid:there.uuid,itemId:weapon.id,targetUuid:target.uuid,person:q.id}),BOUND);
  saved.turn+=1;a.system.speed=10;
  await assert.rejects(command("move",a,{tokenUuid:there.uuid,kind:"straight",distance:1}),BOUND);
  assert.equal(weapon.system.ammunition.value,20);assert.equal(saved.pending.length,0);
  void here;
});

test("phase end processes the encounter's recorded scene even while the GM views another",async()=>{
  const p=runner();p.system.pedestrian={pace:"stationary"};token(p,0,400,0);
  await command("start");
  const gone={kind:"smoke",expiresPhase:1,checked:[]};
  roadDrawing({x:600,y:600,rotation:0,shape:{width:50,height:50},flags:{"ballistic-asphalt":{hazard:gone}}});
  const bystander=runner("Bystander");bystander.system.pedestrian={pace:"stationary"};const elsewhere=toOtherScene(token(bystander,800,800,0));
  elsewhere.drawings.push({id:"far",getFlag:()=>gone});
  canvas.scene=elsewhere;
  await command("next");
  canvas.scene=scene;
  assert.equal(scene.drawings.length,0,"the expired field on the encounter's scene was removed");
  assert.equal(elsewhere.drawings.length,1,"the viewed scene was not processed");
});

test("phase-end road-field contact reaches a vehicle on the recorded scene while the GM views another",async()=>{
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);token(a,0,400,0);canvas.scene=scene;
  roadDrawing({x:0,y:400,rotation:0,shape:{width:50,height:100},flags:{"ballistic-asphalt":{hazard:{kind:"burningOil",checked:[]}}}});
  await command("start");
  // As in Foundry, getActiveTokens sees only the counters on the GM's canvas.
  const all=a.getActiveTokens.bind(a);a.getActiveTokens=(...args)=>all(...args).filter(counter=>counter.parent===canvas.scene);
  const bystander=driver("Bystander");bystander.system.pedestrian={pace:"stationary"};canvas.scene=toOtherScene(token(bystander,800,800,0));
  await command("next");
  assert.equal(a.system.armor.underbody.value,19,"the burning oil under the vehicle burned it");
});

test("burning oil injures a pedestrian on the recorded scene at turn end while the GM views another (#218)",async()=>{
  const p=driver("Walker");p.system.pedestrian={pace:"stationary"};game.actors.push(p);const t=token(p,100,400,0);canvas.scene=scene;await command("start");p.system.bodyArmor.value=2;
  roadDrawing({x:t.x,y:t.y,rotation:0,shape:{width:50,height:50},flags:{"ballistic-asphalt":{hazard:{kind:"burningOil"}}}});
  // As in Foundry, getActiveTokens sees only the counters on the GM's canvas.
  const all=p.getActiveTokens.bind(p);p.getActiveTokens=(...args)=>all(...args).filter(counter=>counter.parent===canvas.scene);
  const bystander=driver("Bystander");canvas.scene=toOtherScene(token(bystander,800,800,0));
  for(let i=0;i<5;i++)await command("next");
  assert.equal(p.system.bodyArmor.value,1,"the burning oil under the pedestrian burned them");
});

test("a command waits while the GM views another scene, with the reason and remedy",async()=>{
  const p=runner(),here=token(p,0,400,0);await command("start");
  const bystander=driver("Bystander");canvas.scene=toOtherScene(token(bystander,800,800,0));
  const [before]=at([here]);
  await assert.rejects(command("movePedestrian",p,{dx:1,dy:0}),/^Error: The GM isn't viewing the encounter's scene, and walls, counters and movement there are checked on the GM's view\. Once the GM views the encounter's scene, send the command again\.$/);
  assert.deepEqual(at([here])[0],before);
  canvas.scene=scene;await command("movePedestrian",p,{dx:1,dy:0});
  assert.notDeepEqual(at([here])[0],before);
});
