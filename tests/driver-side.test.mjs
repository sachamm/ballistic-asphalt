// SPDX-License-Identifier: GPL-3.0-only
// Classic p. 51: the builder says whether the driver sits on the left or the right (Sacha's ruling, 2026-12-25, #34).
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {builtDriverSide,construction,originalConstruction,DRIVER_SIDE_LOCKED} from "../module/rules/construction.mjs";
import {resetGameplay,driver,vehicle,token,command,scene} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);

const locked=error=>error.message===DRIVER_SIDE_LOCKED;
function car(side) {
  const p=driver("Pilot"),a=vehicle("Car",p);game.actors.push(p,a);
  if(side)a.system.design.driverSide=side;
  return a;
}

test("a design with no side is left-seated, and a cycle has no side",()=>{
  assert.equal(builtDriverSide({body:"midsize"}),"left");
  for(const body of ["midsize","van","trikeHeavy","bus40"])assert.equal(builtDriverSide({body,driverSide:"right"}),"right",body);
  assert.equal(builtDriverSide({body:"cycleHeavy",driverSide:"right"}),"");
});

test("the side changes nothing in the design's figures",()=>{
  const design={body:"midsize",armor:{front:10}};
  assert.deepEqual(construction({...design,driverSide:"right"}),construction({...design,driverSide:"left"}));
});

test("the first build records the chosen side, and a rebuild, an encounter and a purchase then refuse another",async()=>{
  const a=car("right");
  await command("build",a);
  assert.deepEqual([a.system.originalConstruction.driverSideRecorded,a.system.originalConstruction.driverSide],[true,"right"]);
  token(a,200,500,0);canvas.scene=scene;
  a.system.design.driverSide="left";
  await assert.rejects(command("build",a),locked);await assert.rejects(command("start",a),locked);
  await assert.rejects(command("purchaseAccessory",a,{preset:"extinguisher",person:a.system.crew[0].actorId,tools:"basic"}),locked);
  a.system.design.driverSide="right";
  await command("build",a);await command("start",a);
});

test("a vehicle built before the choice loads and plays left-seated, and cannot be given another side",async()=>{
  // As saved before the choice: no side in the design or in the build record; the oldest have no build record at all.
  for(const oldest of [false,true]) {
    resetGameplay();
    const a=car();await command("build",a);
    delete a.system.design.driverSide;
    if(oldest)a.system.originalConstruction={};
    else {delete a.system.originalConstruction.driverSide;delete a.system.originalConstruction.driverSideRecorded;}
    const armor=structuredClone(a.system.armor);
    token(a,200,500,0);canvas.scene=scene;
    a.system.design.driverSide="right";
    await assert.rejects(command("build",a),locked);await assert.rejects(command("start",a),locked);
    delete a.system.design.driverSide;
    await command("start",a);
    assert.deepEqual([a.system.originalConstruction.driverSideRecorded,a.system.originalConstruction.driverSide],[true,"left"]);
    assert.deepEqual(a.system.armor,armor);
  }
});

test("a cycle's build leaves no side recorded, even one left from a car design",async()=>{
  const a=car("right");
  Object.assign(a.system.design,{body:"cycleHeavy",plant:"cycle3",tire:"standard",wheels:2});
  for(const face of ["left","right","top","underbody"])a.system.armor[face]={value:0,max:0,metal:0,metalMax:0};
  await command("build",a);
  assert.deepEqual([a.system.design.driverSide,a.system.originalConstruction.driverSide],["",""]);
  await command("build",a);
});
