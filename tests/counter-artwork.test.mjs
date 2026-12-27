// SPDX-License-Identifier: GPL-3.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {existsSync} from "node:fs";
import {BODIES} from "../module/rules/construction.mjs";
import {TRACTOR_BODIES,SEMI_TRAILERS} from "../module/rules/big-rigs.mjs";
import {CAR_TRAILERS} from "../module/rules/car-trailers.mjs";
import {TRUCK_BODIES} from "../module/rules/armor-locations.mjs";
import {BUS_BODIES} from "../module/rules/oversized.mjs";
import {RACING_BODIES} from "../module/rules/vehicles.mjs";
import {BOAT_HULLS,WATERCRAFT_FRAMES} from "../module/rules/boats.mjs";
import {HOVER_BODIES} from "../module/rules/hovercraft.mjs";
import {HELICOPTER_BODIES} from "../module/rules/helicopters.mjs";
import {SYSTEM_VEHICLE_ART,artwork,initializeActorCounter,resizeVehicleCounters} from "../module/services/counters.mjs";

const path=name=>`systems/ballistic-asphalt/assets/${name}.svg`;
const cars=["subcompact","compact","midsize","sedan","luxury","wagon","pickup","camper","van"];
const expected=new Map([
  ...cars.map(body=>[body,"vehicle"]),
  ...Object.keys(RACING_BODIES).map(body=>[body,"vehicle"]),
  ...["cycleLight","cycleMedium","cycleHeavy"].map(body=>[body,"cycle"]),
  ...["trikeLight","trikeMedium","trikeHeavy","trikeXL"].map(body=>[body,"trike"]),
  ...Object.keys(BUS_BODIES).map(body=>[body,"bus"]),
  ...TRUCK_BODIES.map(body=>[body,"truck"]),
  ...Object.keys(TRACTOR_BODIES).map(body=>[body,"tractor"]),
  ...Object.keys(SEMI_TRAILERS).map(body=>[body,"trailer"]),
  ...Object.keys(CAR_TRAILERS).map(body=>[body,"trailer"]),
  ...Object.keys(BOAT_HULLS).map(body=>[body,"boat"]),
  ...Object.keys(WATERCRAFT_FRAMES).map(body=>[body,"boat"]),
  ...Object.keys(HOVER_BODIES).map(body=>[body,"hovercraft"]),
  ...Object.keys(HELICOPTER_BODIES).map(body=>[body,"helicopter"])
]);

test("every body that can be built has a default counter picture of its own kind",()=>{
  assert.deepEqual(Object.keys(BODIES).filter(body=>!expected.has(body)),[],"a body in the construction table has no expected picture here");
  for(const [body,name]of expected)assert.equal(artwork(body),path(name),body);
  for(const name of ["bus","truck","tractor","trailer","trike","boat","hovercraft","helicopter","cycle","vehicle"])assert(new Set(expected.values()).has(name),`${name} is never used`);
});

test("the system's own pictures are exactly the ones it hands out, and each file exists",()=>{
  assert.deepEqual([...SYSTEM_VEHICLE_ART].sort(),[...new Set([...expected.keys()].map(artwork))].sort());
  for(const src of SYSTEM_VEHICLE_ART) {
    assert.match(src,/^systems\/ballistic-asphalt\/assets\/[a-z]+\.svg$/);
    assert(existsSync(new URL(`../${src.replace("systems/ballistic-asphalt/","")}`,import.meta.url)),`${src} is missing`);
  }
  assert(!SYSTEM_VEHICLE_ART.has(path("pedestrian"))&&!SYSTEM_VEHICLE_ART.has(path("component"))&&!SYSTEM_VEHICLE_ART.has(path("weapon")));
});

test("a new vehicle starts with the picture for its body",()=>{
  for(const [body,name]of [["bus40","bus"],["tractorCabover","tractor"],["semiVan","trailer"],["heliSmall","helicopter"],["trikeHeavy","trike"]]) {
    let update;
    initializeActorCounter({type:"vehicle",system:{design:{body}},updateSource:data=>{update=data;}},{name:"New"});
    assert.equal(update.img,path(name));assert.equal(update.prototypeToken.texture.src,path(name));
  }
});

function rig({body,img,prototype=img,placed=img}) {
  const seen={actor:null,token:null};
  const token={x:0,y:0,width:0.5,height:1,texture:{src:placed},parent:{grid:{size:100,distance:15}},update:async data=>{seen.token=data;}};
  const actor={system:{design:{body}},img,prototypeToken:{texture:{src:prototype}},getActiveTokens:()=>[token],update:async data=>{seen.actor=data;}};
  return {actor,seen};
}

test("changing the body before the build swaps every default picture to the new kind",async()=>{
  for(const [from,body,to]of [["vehicle","cycleLight","cycle"],["vehicle","cabLongHood","truck"],["truck","tractorLongnose","tractor"],["tractor","semiTanker","trailer"],["trailer","trailer10Van","trailer"],["cycle","speedboat","boat"],["boat","hoverSmall","hovercraft"],["hovercraft","heliStandard","helicopter"],["helicopter","minibus","bus"],["bus","trikeLight","trike"],["trike","sedan","vehicle"],["bus","dragster","vehicle"]]) {
    const {actor,seen}=rig({body,img:path(from)});
    await resizeVehicleCounters(actor);
    assert.equal(seen.actor.img,path(to),`${from} to ${body}`);
    assert.equal(seen.actor["prototypeToken.texture.src"],path(to));
    if(from===to&&seen.token===null)continue;
    assert.equal(seen.token["texture.src"],path(to));
  }
});

test("a picture the user chose is never replaced, wherever it sits",async()=>{
  for(const custom of ["worlds/my-world/art/rig.webp","custom.svg","systems/ballistic-asphalt/assets/pedestrian.svg","modules/other/assets/vehicle.svg",""]) {
    const {actor,seen}=rig({body:"tractorCabover",img:custom});
    await resizeVehicleCounters(actor);
    assert(!("img" in seen.actor)&&!("prototypeToken.texture.src" in seen.actor),custom);
    assert(!("texture.src" in seen.token),custom);
    assert.equal(seen.actor["prototypeToken.height"],1.5);
  }
});

test("each picture is judged by itself, so custom and default pictures can be mixed",async()=>{
  const custom="worlds/my-world/art/portrait.webp";
  let {actor,seen}=rig({body:"bus30",img:custom,prototype:path("vehicle"),placed:custom});
  await resizeVehicleCounters(actor);
  assert(!("img" in seen.actor));assert.equal(seen.actor["prototypeToken.texture.src"],path("bus"));assert(!("texture.src" in seen.token));
  ({actor,seen}=rig({body:"bus30",img:path("vehicle"),prototype:custom,placed:path("vehicle")}));
  await resizeVehicleCounters(actor);
  assert.equal(seen.actor.img,path("bus"));assert(!("prototypeToken.texture.src" in seen.actor));assert.equal(seen.token["texture.src"],path("bus"));
});

test("a counter that already matches is not written again",async()=>{
  const {actor,seen}=rig({body:"midsize",img:path("vehicle")});
  await resizeVehicleCounters(actor);
  assert.equal(seen.token,null);
});
