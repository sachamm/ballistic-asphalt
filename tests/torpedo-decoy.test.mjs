// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {BOATS_OFFERED,BOAT_PRESETS,boatBodyRow,torpedoSpec} from "../module/rules/boats.mjs";
import {BODIES,construction} from "../module/rules/construction.mjs";
import {INSTALLABLE_PRESETS} from "../module/data/equipment.mjs";
import {launchDecoy,damageDecoy,decoyStep} from "../module/rules/torpedo-decoy.mjs";
import {driver,vehicle,token,command,scene,resetGameplay} from "./support/gameplay-fixture.mjs";

const item=BOAT_PRESETS.torpedoDecoy;
const decoy=launchDecoy({pose:{x:0,y:0,rotation:0},length:1},item,"d1");
const torpedo={...torpedoSpec("miniTorpedo",{homing:true}),pose:{x:20,y:0.75},target:"ship"};
test("a naval dropped weapon only, and cannot be fitted on a land vehicle",()=>{
  assert.equal(BOATS_OFFERED,true);assert.equal(INSTALLABLE_PRESETS.torpedoDecoy,item);
  const {weight,spaces,cost,durability}=item.system;
  assert.deepEqual([weight,spaces,cost,durability.value],[50,0.5,500,2]);
  assert.equal(construction({body:"luxury",items:[item]}).valid,false);
  assert.deepEqual(decoy.pose,{x:0,y:0.75,rotation:0});
  assert.throws(()=>launchDecoy({}, {system:{...item.system,ammunition:{value:0}}},"bad"),/loaded/);
});
test("roll once on entering 20 inches and ignore unguided torpedoes",()=>{
  const miss=decoyStep(torpedo,decoy,1,5);
  assert.equal(miss.target,"ship");assert.equal(decoyStep(miss,decoy,2,1).target,"ship");
  const clear=decoyStep({...miss,pose:{x:21,y:0.75}},decoy,3);
  assert.equal(decoyStep({...clear,pose:torpedo.pose},decoy,4,4).target,"d1");
  assert.equal(decoyStep({...torpedo,homing:false},decoy,1,1).target,"ship");
});
test("destroying the decoy releases every lock for five phases",()=>{
  const lock=decoyStep(torpedo,decoy,2,4),first=damageDecoy(decoy,1,[lock,lock,torpedo],3);
  assert.equal(first.torpedoes[0].target,"d1");
  const next=damageDecoy(first.decoy,1,first.torpedoes,4);
  assert.deepEqual(next.torpedoes.map(t=>t.target),[null,null,"ship"]);
  const replacement={...decoy,id:"d2"};
  assert.equal(decoyStep(next.torpedoes[1],replacement,8,1).target,null);
  assert.equal(decoyStep(next.torpedoes[0],replacement,9,1).target,"d2");
});
test("a launch spends one crew action and round and places a half-inch counter astern",async t=>{
  resetGameplay();
  const get=game.settings.get;
  game.settings.get=(s,k)=>["publication-compendium-2e-1990","publication-catalog-2039-1989"].includes(k)||get(s,k);
  BODIES.speedboat=boatBodyRow("speedboat");t.after(()=>delete BODIES.speedboat);
  const pilot=driver("Pilot"),boat=vehicle("Boat",pilot);game.actors.push(boat,pilot);
  Object.assign(boat.system.design,{body:"speedboat",plant:"boatMedium",wheels:0,propellers:2,boatTop:"full"});
  for(const face of Object.values(boat.system.armor))face.value=face.max=5;
  await boat.createEmbeddedDocuments("Item",[structuredClone(item)]);
  const weapon=boat.items[0];token(boat,400,300,0);canvas.scene=scene;
  await command("build",boat);await command("start");
  weapon.system.mount="front";
  await assert.rejects(command("attack",boat,{itemId:weapon.id,person:pilot.id}),/stern/);
  assert.equal(weapon.system.ammunition.value,1);
  weapon.system.mount="rear";
  await command("attack",boat,{itemId:weapon.id,person:pilot.id});
  const [d]=scene.drawings;
  assert.deepEqual([d.shape.width,d.shape.height,d.x,d.y],[50,50,400,400]);
  assert.equal(d.getFlag("ballistic-asphalt","decoy").dp,2);
  assert.equal(weapon.system.ammunition.value,0);assert.ok(pilot.system.lastFired);
});
