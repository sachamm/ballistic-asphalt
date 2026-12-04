// SPDX-License-Identifier: GPL-3.0-only
import assert from "node:assert/strict";
import test from "node:test";
import {attackNumberKeys,attackNumberError} from "../module/sheets/attack-inputs.mjs";

for(const [action,options,expected]of [
  ["attack",{targetType:"body"},["modifier"]],
  ["attack",{targetType:"turret"},["modifier"]],
  ["attack",{targetType:"tire"},["modifier","tire"]],
  ["attack",{targetType:"ground"},["modifier","groundX","groundY"]],
  ["attack",{targetType:"ground",hasAim:false},[]],
  ["attack",{targetType:"tire",hasAim:false},[]],
  ["personalAttack",{targetType:"body"},["personalModifier"]],
  ["personalAttack",{targetType:"tire"},["personalModifier","personalTire"]],
  ["automatic",{targetType:"ground"},[]],
  ["move",{targetType:"tire"},[]]
])test(`numeric input scope for ${action} ${JSON.stringify(options)}`,()=>assert.deepEqual(attackNumberKeys(action,options),expected));

const input=(value,validity={valid:true,badInput:false})=>({value,validity,validationMessage:"Value is outside the allowed range.",matches:()=>false});
test("an intentionally empty modifier remains zero while native badInput is rejected",()=>{
  for(const key of ["modifier","personalModifier"]) {
    assert.equal(attackNumberError(input(""),key),null);
    assert.equal(attackNumberError(input("0.5"),key),null);
    assert.match(attackNumberError(input("",{valid:false,badInput:true}),key),/enter a number/);
  }
});
test("relevant coordinates and tire numbers need values and preserve native constraint explanations",()=>{
  for(const key of ["groundX","groundY","tire","personalTire"]) {
    assert.match(attackNumberError(input(""),key),/enter a value/);
    assert.match(attackNumberError(input("0",{valid:false,badInput:false}),key),/Value is outside the allowed range/);
  }
});
test("disabled or absent controls and unrelated keys do not add action constraints",()=>{
  const disabled=input("0",{valid:false,badInput:false});disabled.matches=()=>true;
  assert.equal(attackNumberError(disabled,"tire"),null);
  assert.equal(attackNumberError(null,"tire"),null);
  assert.equal(attackNumberError(input("invalid",{valid:false,badInput:true}),"distance"),null);
});

test("replacement-sanitized incomplete modifiers cannot become intentional blank zero",()=>{
  assert.match(attackNumberError(input(""),"modifier",{incomplete:true}),/previous entry was incomplete.*including 0/);
  assert.equal(attackNumberError(input("0"),"modifier",{incomplete:true}),null);
  assert.equal(attackNumberError(input(""),"modifier",{incomplete:false}),null);
});
