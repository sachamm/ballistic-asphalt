// SPDX-License-Identifier: GPL-3.0-only
// Existing alpha field/domain characterization, not new source-rule expectations.
import {test} from "node:test";
import assert from "node:assert/strict";
import {movementNumberKeys,movementInputLimits,movementValueError,movementInputPayload,movementInputView} from "../module/sheets/movement-inputs.mjs";
import {planVehicleMove} from "../module/rules/move-plan.mjs";
for(const [kind,fields]of [["straight",[]],["bend",["angle","road"]],["swerve",["angle","road"]],["pivot",["angle","road"]],["drift",["drift","road"]],["controlledSkid",["angle","skid","road"]],["controlledSwerve",["angle","skid","road"]],["bootlegger",["angle"]],["tStop",["angle"]]])test(`${kind} consumes distance and only its declared movement fields`,()=>{
  assert.deepEqual(movementNumberKeys(kind),["distance",...fields]);const fieldsAgain=movementNumberKeys(kind);fieldsAgain.length=0;assert.equal(movementNumberKeys(kind).length,fields.length+1);
});
test("movement limits preserve non-quarter distance/angles/drifts and sign-only special directions",()=>{
  assert.deepEqual(movementInputLimits("straight").distance,{min:.25,max:undefined,step:"any"});assert.deepEqual(movementInputLimits("bend").angle,{min:-90,max:90,step:"any"});assert.deepEqual(movementInputLimits("pivot").angle,{min:-360,max:360,step:"any"});assert.deepEqual(movementInputLimits("bootlegger").angle,{min:undefined,max:undefined,step:"any"});assert.deepEqual(movementInputLimits("drift").drift,{min:-.5,max:.5,step:"any"});assert.deepEqual(movementInputLimits("bend").road,{step:1});assert.deepEqual(movementInputLimits("controlledSkid").skid,{min:.25,max:1,step:.25});
});
test("only pivot allows a zero angle and active drift rejects its existing near-zero domain",()=>{
  assert.equal(movementValueError("pivot","angle",0),null);for(const kind of ["bend","swerve","controlledSkid","controlledSwerve","bootlegger","tStop"])assert.match(movementValueError(kind,"angle",0),/nonzero/);assert.match(movementValueError("drift","drift",0),/nonzero/);assert.match(movementValueError("drift","drift",Number.EPSILON/2),/nonzero/);assert.equal(movementValueError("drift","drift",-.1),null);
});
test("unused raw movement values are not read and receive stable payload defaults",()=>{
  const values={distance:.3};for(const key of ["angle","drift","skid","road"])Object.defineProperty(values,key,{get(){throw Error("Read unused "+key);}});assert.deepEqual(movementInputPayload("straight",values),{kind:"straight",distance:.3,angle:0,skid:.25,road:0});
  const cached={distance:1,angle:1000,drift:NaN,skid:.6,road:1.5},before={...cached};assert.deepEqual(movementInputPayload("bootlegger",cached),{kind:"bootlegger",distance:1,angle:1000,skid:.25,road:0});assert.deepEqual(cached,before);
});
const input=speed=>({speed,body:"midsize",phase:1,stamp:0,local:{spent:0,maneuvered:false,turnStartSpeed:speed},geometry:{pose:{x:5,y:5,rotation:0},length:1,width:.5},conditions:{surface:"paved",weather:"dry",bank:"flat"}});
for(const [kind,speed,values]of [["straight",10,{distance:.3}],["bend",30,{distance:1,angle:31.25,road:0}],["drift",30,{distance:1,drift:.1,road:0}],["pivot",5,{distance:.25,angle:0,road:0}],["bootlegger",30,{distance:1,angle:1000}],["bend",30,{distance:1,angle:15,road:11}]])test(`existing pure planner still accepts consumed ${kind} fractions/direction/domain`,()=>{
  const plan=planVehicleMove(input(speed),movementInputPayload(kind,values));assert.equal(plan.version,1);assert(Number.isFinite(plan.preview.x));
});
test("the Deluxe planner takes the sheet's own straight move, bend and swerve",()=>{
  for(const [kind,values]of [["straight",{distance:1}],["bend",{distance:1,angle:45,road:0}],["swerve",{distance:1,angle:-15,road:0}],["drift",{distance:1,drift:.25,road:0}]])
    assert.doesNotThrow(()=>planVehicleMove({...input(30),phase:3,stamp:2,ruleset:"deluxe-1985"},movementInputPayload(kind,values)),kind);
});
test("sheet normalization leaves direct API incidental validation intact",()=>{
  const raw={kind:"straight",distance:.3,angle:15,drift:.25,road:1.5};assert.throws(()=>planVehicleMove(input(10),raw),/Road modifier/);assert.doesNotThrow(()=>planVehicleMove(input(10),movementInputPayload("straight",raw)));
  const turn={kind:"bend",distance:1,angle:15,drift:NaN,road:0};assert.throws(()=>planVehicleMove(input(30),turn),/Geometry value/);assert.doesNotThrow(()=>planVehicleMove(input(30),movementInputPayload("bend",turn)));
});
test("initial movement presentation includes the same selected kind, long hint, label and bounds",()=>{
  const view=movementInputView("bootlegger");assert.equal(view.kind,"bootlegger");assert.equal(view.options.filter(o=>o.selected).length,1);assert.equal(view.options.find(o=>o.selected).value,"bootlegger");assert.match(view.angleLabel,/direction/);assert.match(view.hint,/only the sign/);assert.equal(view.fields.angle.max,undefined);assert.equal(view.fields.angle.disabled,false);assert.equal(view.fields.drift.disabled,true);
  const unavailable=movementInputView("bootlegger",{writable:false});assert.equal(unavailable.kind,"straight");assert(Object.values(unavailable.fields).every(field=>field.disabled));assert.match(unavailable.hint,/read-only/);assert(!unavailable.hint.includes("sign"));
});
