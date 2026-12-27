// SPDX-License-Identifier: GPL-3.0-only
// The order of power plant, crew and cargo, chosen in the design (Classic p. 29; #37).
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,driver,vehicle,token,command,scene,saved,setSaved} from "./support/gameplay-fixture.mjs";
import {INTERIOR_ORDERS,interiorOrder,interiorOrderLabel,interiorOrderOffered,interiorGroups} from "../module/rules/interior-layout.mjs";
import {vehicleUpdateRefusal} from "../module/rules/record-locks.mjs";

beforeEach(resetGameplay);

test("a design names one of six orders, and one that names none keeps the usual order",()=>{
  assert.equal(new Set(INTERIOR_ORDERS).size,6);
  assert.deepEqual(interiorOrder({body:"midsize"}),["powerPlant","crew","cargo"]);
  assert.deepEqual(interiorOrder({body:"midsize",interiorOrder:"cargo-crew-powerPlant"}),["cargo","crew","powerPlant"]);
  assert.deepEqual(interiorOrder({body:"midsize",interiorOrder:"crew-crew-cargo"}),["powerPlant","crew","cargo"]);
  assert.equal(interiorOrderLabel("cargo-crew-powerPlant"),"Cargo, then crew, then power plant");
  // A cycle has its own hit locations, so an order saved on it is not read.
  assert.equal(interiorOrderOffered({body:"cycleMedium"}),false);
  assert.deepEqual(interiorOrder({body:"cycleMedium",interiorOrder:"cargo-crew-powerPlant"}),["powerPlant","crew","cargo"]);
});

test("empty groups are skipped and a rear power plant stays last",()=>{
  const groups={powerPlant:["p"],crew:["c"],cargo:[],rearPlant:["r"]};
  assert.deepEqual(interiorGroups({body:"midsize",interiorOrder:"crew-cargo-powerPlant"},groups),[["c"],["p"],["r"]]);
});

async function struck(order,side,amount) {
  const p=driver("Driver"),a=vehicle("Car",p);game.actors.push(p,a);
  if(order)a.system.design.interiorOrder=order;
  await command("build",a);token(a,400,400,0);canvas.scene=scene;await command("start");
  for(const face of ["front","rear"])a.system.armor[face].value=0;
  const plant=a.items.find(item=>item.system.kind==="plant"),before=plant.system.durability.value;
  setSaved({...saved,pending:[{id:"hit",actorUuid:a.uuid,side,amount,controlAmount:0}]});
  await command("next");
  return {plant:before-plant.system.durability.value,driver:3-p.system.health.value};
}
test("a frontal hit meets the first location of the chosen order, a rear hit the last",async()=>{
  assert.deepEqual(await struck("","front",2),{plant:2,driver:0});
  resetGameplay();assert.deepEqual(await struck("crew-powerPlant-cargo","front",2),{plant:0,driver:2});
  resetGameplay();assert.deepEqual(await struck("cargo-powerPlant-crew","rear",2),{plant:0,driver:2});
  resetGameplay();assert.deepEqual(await struck("cargo-crew-powerPlant","rear",2),{plant:2,driver:0});
});

test("only the GM changes the order on a built vehicle",()=>{
  const actor={type:"vehicle",system:{initialized:true,design:{body:"midsize",interiorOrder:""}}};
  const change={"system.design.interiorOrder":"crew-cargo-powerPlant"};
  assert.ok(vehicleUpdateRefusal(actor,change,{isGM:false}));
  assert.equal(vehicleUpdateRefusal(actor,change,{isGM:true}),null);
  assert.equal(vehicleUpdateRefusal({...actor,system:{...actor.system,initialized:false}},change,{isGM:false}),null);
});
