// SPDX-License-Identifier: GPL-3.0-only
// Vehicle heights by body (#37): Catalog From Hell (1992) p. 154 and Sacha's rulings of 2026-12-25.
import assert from "node:assert/strict";
import {test} from "node:test";
import {bodyHeightFeet,bodyHasHeight,firingHeightFeet,aimHeightFeet,canShootOver,SHOOT_OVER_MODIFIER,PERSON_HEIGHT_FT} from "../module/rules/vehicle-heights.mjs";
import {BODIES} from "../module/rules/construction.mjs";
import {BUS_BODIES,TRUCK_CABS} from "../module/rules/oversized.mjs";

test("the page's heights by body, in feet",()=>{
  for(const body of ["subcompact","compact","cycleLight","cycleMedium","cycleHeavy","trikeLight","trikeMedium","trikeHeavy","trikeXL"])assert.equal(bodyHeightFeet(body),3.75,body);
  for(const body of ["midsize","sedan","luxury","wagon"])assert.equal(bodyHeightFeet(body),5.625,body);
  for(const body of ["pickup","camper","van"])assert.equal(bodyHeightFeet(body),7.5,body);
  for(const body of ["cabOverEngine","cabLongHood"])assert.equal(bodyHeightFeet(body),11.25,body);
});

test("Sacha's heights for bodies the page does not list",()=>{
  for(const body of ["formulaOne","canAm","sprint"])assert.equal(bodyHeightFeet(body),3.75,body);
  assert.equal(bodyHeightFeet("minibus"),7.5);
  assert.equal(bodyHeightFeet("bus30"),11.25);assert.equal(bodyHeightFeet("bus40"),11.25);
  assert.equal(PERSON_HEIGHT_FT,5);
});

test("every body that can be designed has a height of its own",()=>{
  for(const body of [...Object.keys(BODIES),...Object.keys(BUS_BODIES),...Object.keys(TRUCK_CABS)])assert.equal(bodyHasHeight(body),true,body);
});

test("a body with no height recorded counts as the lowest class",()=>{
  for(const body of [undefined,null,"","hoverTank",7,"constructor","toString"]){assert.equal(bodyHeightFeet(body),3.75);assert.equal(bodyHasHeight(body),false);}
});

test("a weapon fires from half the vehicle's height, a turret weapon from the roof",()=>{
  assert.equal(firingHeightFeet({body:"compact",mount:"front"}),1.875);
  assert.equal(firingHeightFeet({body:"compact",mount:"turret"}),3.75);
  assert.equal(firingHeightFeet({body:"midsize",mount:"left"}),2.8125);
  assert.equal(firingHeightFeet({body:"van",mount:""}),3.75);
  assert.equal(firingHeightFeet({body:"van",mount:"turret"}),7.5);
  assert.equal(firingHeightFeet({body:"bus40",mount:"turret"}),11.25);
  assert.equal(firingHeightFeet({pedestrian:true,body:"van",mount:"turret"}),5);
  assert.equal(firingHeightFeet(),1.875);
});

test("a shot is aimed at half the target's height, or its roof for the turret",()=>{
  assert.equal(aimHeightFeet({body:"van",part:"body"}),3.75);
  assert.equal(aimHeightFeet({body:"van",part:"turret"}),7.5);
  assert.equal(aimHeightFeet({body:"sedan",part:"tire"}),2.8125);
  assert.equal(aimHeightFeet({pedestrian:true}),5);
  assert.equal(aimHeightFeet({ground:true,pedestrian:true,body:"van"}),0);
});

test("firing over a vehicle: a turret weapon only, when firer and target are both taller than it",()=>{
  const van=bodyHeightFeet("van"),compact=bodyHeightFeet("compact"),sedan=bodyHeightFeet("sedan");
  assert.equal(SHOOT_OVER_MODIFIER,-2);
  assert.equal(canShootOver({turret:true,firer:van,between:compact,target:van}),true);
  assert.equal(canShootOver({turret:true,firer:van,between:compact,target:sedan}),true);
  assert.equal(canShootOver({turret:false,firer:van,between:compact,target:van}),false);
  // The target is no taller than the vehicle in between.
  assert.equal(canShootOver({turret:true,firer:van,between:sedan,target:compact}),false);
  assert.equal(canShootOver({turret:true,firer:van,between:sedan,target:sedan}),false);
  // The firer is no taller.
  assert.equal(canShootOver({turret:true,firer:compact,between:compact,target:van}),false);
  // Heights count from one zero: a compact on a deck 10 ft up is taller than a van on the road.
  assert.equal(canShootOver({turret:true,firer:10+compact,between:van,target:10+compact}),true);
  assert.throws(()=>canShootOver({turret:true,firer:van,between:Number.NaN,target:van}),/in between/);
});
