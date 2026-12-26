// SPDX-License-Identifier: GPL-3.0-only
// Racing bodies (Compendium 1990 p. 75; issue #28). The funny car and the dragster are not offered yet.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,driver,vehicle,command} from "./support/gameplay-fixture.mjs";
import {construction,BODIES} from "../module/rules/construction.mjs";
import {RACING_BODIES,RACING_BODY_NAMES,RACING_SOURCE,counterSize,isRacingBody,vehicleFamily,wheelPositions} from "../module/rules/vehicles.mjs";
import {DRAG_RACERS_OFFERED} from "../module/rules/drag-racing.mjs";
import {validSource} from "../module/rules/publications.mjs";
import {PRESETS} from "../module/data/equipment.mjs";
beforeEach(resetGameplay);

const design=(body,extra={})=>({body,chassis:"standard",suspension:"heavy",plant:"car3",tire:"standard",armor:{front:5,rear:5,left:5,right:5,top:2,underbody:2},...extra});
const allow=on=>{const get=game.settings.get;game.settings.get=(scope,key)=>key==="publication-compendium-2e-1990"?on:get(scope,key);};

test("the three racing bodies carry the printed price, weight, load, spaces and armor figures",()=>{
  assert.deepEqual(BODIES.formulaOne,[6500,600,4000,15,0,22,10]);
  assert.deepEqual(BODIES.canAm,[6500,800,4500,18,0,24,12]);
  assert.deepEqual(BODIES.sprint,[5600,300,3200,10,0,15,7]);
  assert.deepEqual(Object.keys(RACING_BODIES),["formulaOne","canAm","sprint","funnyCar","dragster"]);
  assert.deepEqual(Object.keys(RACING_BODY_NAMES),Object.keys(RACING_BODIES));
  // The two drag-racing bodies stay gated out of BODIES until live Foundry v14 verification on #186.
  assert.equal(DRAG_RACERS_OFFERED,false);
  for(const key of ["funnyCar","dragster"]){assert.equal(Object.hasOwn(BODIES,key),false);assert.equal(isRacingBody(key),true);}
  assert.equal(validSource(RACING_SOURCE),true);assert.equal(RACING_SOURCE.page,75);
  // The three circuit racers use a standard car's counter; the rail dragster uses a 1.5" x 0.5" counter.
  for(const key of ["formulaOne","canAm","sprint"]){assert.equal(vehicleFamily(key),"car");assert.deepEqual(counterSize(key),counterSize("midsize"));}
  assert.equal(wheelPositions({body:"sprint"},4).length,4);
});

test("a racing body's suspension is in its price and sets handling class 5, or 6 for the open-wheel racer",()=>{
  const racer=construction(design("sprint"));
  assert.deepEqual(racer.errors,[]);
  // Body 5,600 with nothing added for suspension, plant 2,000, four tires at 50, 24 armor points at 15.
  assert.equal(racer.cost,5600+2000+200+24*15);
  // Body 300, plant 900, tires 120, armor 24 x 7, driver 150.
  assert.equal(racer.weight,300+900+120+168+150);
  assert.equal(racer.maxLoad,3200);assert.equal(racer.spaces,10);
  assert.equal(racer.handlingClass,5);
  assert.equal(construction(design("canAm")).handlingClass,5);
  assert.equal(construction(design("formulaOne")).handlingClass,6);
  // Racing slicks take it to 7 and 8.
  assert.equal(construction(design("sprint",{slick:true})).handlingClass,7);
  assert.equal(construction(design("formulaOne",{slick:true})).handlingClass,8);
  // The chassis still changes the load and the price as on any car.
  assert.equal(construction(design("sprint",{chassis:"heavy"})).maxLoad,Math.floor(3200*1.1));
  assert.equal(construction(design("sprint",{chassis:"heavy"})).cost-racer.cost,5600*0.5);
  for(const suspension of ["light","improved","offroad"])assert.ok(construction(design("sprint",{suspension})).errors.includes("A racing body comes with its own suspension. Leave the suspension choice at heavy; it adds no cost."));
});

test("racing bodies seat the driver alone, or one more in the two-seat sports racer",()=>{
  const errors=(body,extra)=>construction(design(body,extra)).errors;
  for(const body of ["formulaOne","sprint"]) {
    assert.ok(errors(body,{passengers:1}).includes("This racing body seats the driver only."));
    assert.ok(errors(body,{crew:2,gunners:1}).includes("This racing body seats the driver only."));
  }
  assert.deepEqual(errors("canAm",{passengers:1}),[]);
  assert.deepEqual(errors("canAm",{crew:2,gunners:1}),[]);
  assert.ok(errors("canAm",{crew:2,gunners:1,passengers:1}).includes("This racing body seats the driver and one gunner or passenger."));
  assert.ok(errors("sprint",{wheels:6}).includes("This body cannot use six wheels."));
});

test("open-wheel and short-track racers cannot mount wheelguards; the sports racer can",()=>{
  const guard={_id:"g0",type:"component",system:{...structuredClone(PRESETS.wheelguard.system),guardCorner:"front-left",guardConfigured:true}};
  const refused="This racing body cannot mount wheel guards.";
  assert.ok(construction(design("formulaOne",{items:[guard]})).errors.includes(refused));
  assert.ok(construction(design("sprint",{items:[guard]})).errors.includes(refused));
  assert.equal(construction(design("canAm",{items:[guard]})).errors.includes(refused),false);
  // Carried as cargo it is only freight.
  assert.equal(construction(design("sprint",{items:[{...guard,system:{...guard.system,location:"cargo"}}]})).errors.includes(refused),false);
});

test("a racing body is built only where the GM allows the publication",async()=>{
  const person=driver("Pilot"),car=vehicle("Racer",person);game.actors.push(person,car);
  car.system.initialized=false;for(const item of [...car.items])car.items.splice(car.items.indexOf(item),1);
  car.system.design.body="sprint";car.system.design.tire="standard";
  for(const face of Object.values(car.system.armor)){face.max=Math.min(face.max,5);face.value=Math.min(face.value,5);}
  await assert.rejects(command("build",car),/A racing body comes from Compendium, second edition \(1990\), which this world does not allow/);
  allow(true);
  assert.match(await command("build",car),/Initialized Racer/);
  assert.equal(car.system.handlingClass,5);
  allow(false);
  assert.match(await command("build",car),/Recalculated Racer/);
});
