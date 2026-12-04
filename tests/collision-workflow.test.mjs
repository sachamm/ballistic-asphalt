// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,driver,vehicle,token,command,scene,saved} from "./support/gameplay-fixture.mjs";
import {designFor} from "../module/services/gameplay.mjs";
beforeEach(resetGameplay);

test("unprinted collision mass factor rejects before dice or participant writes",async()=>{
  const p=driver("Pilot A"),q=driver("Pilot B"),a=vehicle("Car A",p),b=vehicle("Car B",q);
  game.actors.push(p,q,a,b);const source=token(a,0,400,0),target=token(b,0,400,180);canvas.scene=scene;
  await command("start");
  // An external edit models a future/heavy record without inventing truck rules.
  await b.createEmbeddedDocuments("Item",[{type:"component",name:"External heavy cargo",system:{kind:"cargo",location:"cargo",weight:100000,spaces:0,cost:0}}]);
  assert.ok(designFor(b).weight>84000);
  // This stale bonus would provoke a handling write in the generic refresh.
  a.system.equipmentHandling=1;
  const before=JSON.stringify({actors:game.actors.map(actor=>actor.toObject()),state:saved,poses:scene.tokens.map(t=>[t.x,t.y,t.rotation])});
  let dice=0,writes=0;
  globalThis.Roll=class{constructor(){dice++;throw new Error("Unexpected collision die");}};
  for(const record of [...game.actors,...game.actors.flatMap(actor=>actor.items),...scene.tokens])record.update=async()=>{writes++;throw new Error("Unexpected collision write");};
  const settingWrite=game.settings.set;game.settings.set=async(...args)=>{writes++;return settingWrite(...args);};
  await assert.rejects(command("collision",a,{tokenUuid:source.uuid,targetUuid:target.uuid,type:"head-on"}),/printed vehicle damage modifier/);
  assert.equal(dice,0);assert.equal(writes,0);
  assert.equal(JSON.stringify({actors:game.actors.map(actor=>actor.toObject()),state:saved,poses:scene.tokens.map(t=>[t.x,t.y,t.rotation])}),before);
});
