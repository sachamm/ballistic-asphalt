// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {movementPreviewText,MOVEMENT_PREVIEW_EMPTY} from "../module/sheets/movement-preview.mjs";
test("text preview reports center, heading, difficulty and total expenditure without altering the plan",()=>{
  const feedback={status:"ready",pose:{x:2.123456,y:0.00001,rotation:90},difficulty:2,spent:1.25,allowance:2};
  assert.equal(movementPreviewText(feedback),"Preview available. Center X 2.123, Y 0 inches; facing 90 degrees. Difficulty D2. Phase movement used if committed: 1.25 of 2 inches. No movement committed.");
  assert.equal(feedback.pose.x,2.123456);
});
test("empty, pending, rejected, cleared and invalidated previews remain distinct",()=>{
  assert.equal(movementPreviewText(null),MOVEMENT_PREVIEW_EMPTY);
  assert.equal(movementPreviewText({status:"pending"}),"Checking movement. No movement committed.");
  assert.equal(movementPreviewText({status:"rejected",message:"Another participant must finish moving first."}),"Movement unavailable: Another participant must finish moving first.");
  for(const status of ["cleared","invalidated"])assert.equal(movementPreviewText({status,message:"Preview again."}),"Preview again.");
});
test("malformed preview numbers do not display NaN or throw while rendering",()=>{
  for(const pose of [undefined,{x:NaN,y:1,rotation:0},{x:1,y:Infinity,rotation:0}])assert.equal(movementPreviewText({status:"ready",pose,difficulty:1,spent:1,allowance:1}),"Movement preview is unavailable. Preview again.");
});
