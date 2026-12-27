// SPDX-License-Identifier: GPL-3.0-only
import assert from "node:assert/strict";
import test from "node:test";
import {attackNumberGroup,attackNumberKeys,attackNumberError,grenadeActionLabels} from "../module/sheets/attack-inputs.mjs";

for(const [action,options,expected]of [
  ["attack",{targetType:"body"},["modifier"]],
  ["attack",{targetType:"turret"},["modifier"]],
  ["attack",{targetType:"tire"},["modifier","tire"]],
  ["attack",{targetType:"searchlight"},["modifier","searchlightNumber"]],
  ["operateSearchlight",{},["modifier"]],
  ["attack",{targetType:"ground"},["modifier","groundX","groundY"]],
  ["attack",{targetType:"ground",hasAim:false},[]],
  ["attack",{targetType:"tire",hasAim:false},[]],
  ["personalAttack",{targetType:"body"},["personalModifier"]],
  ["personalAttack",{targetType:"tire"},["personalModifier","personalTire"]],
  ["personalAttack",{targetType:"searchlight"},["personalModifier","personalSearchlight"]],
  ["personalAttack",{targetType:"turret"},["personalModifier"]],
  ["automatic",{targetType:"ground"},[]],
  ["move",{targetType:"tire"},["distance"]]
])test(`numeric input scope for ${action} ${JSON.stringify(options)}`,()=>assert.deepEqual(attackNumberKeys(action,options),expected));

const input=(value,validity={valid:true,badInput:false})=>({value,validity,validationMessage:"Value is outside the allowed range.",matches:()=>false});

test("hazard consumes its own required difficulty regardless of aiming options",()=>{
  assert.deepEqual(attackNumberGroup("hazard"),["difficulty"]);assert.deepEqual(attackNumberKeys("hazard",{hasAim:false,targetType:"ground"}),["difficulty"]);
  assert.match(attackNumberError(input(""),"difficulty"),/enter a value/);assert.match(attackNumberError(input(""),"difficulty",{incomplete:true}),/previous entry was incomplete/);assert.match(attackNumberError(input("",{valid:false,badInput:true}),"difficulty"),/enter a number/);
  for(const value of ["0","1","20"])assert.equal(attackNumberError(input(value),"difficulty"),null);
  for(const value of ["-1","0.5","21"])assert.match(attackNumberError(input(value,{valid:false,badInput:false}),"difficulty"),/outside the allowed range/);
});

for(const pace of ["run","sprint","stationary","crawl","rest"])test(`driver pace ${pace} consumes only its relevant numeric entry`,()=>{
  assert.deepEqual(attackNumberGroup("pedestrianPace"),["pedestrianSpeed"]);
  assert.deepEqual(attackNumberKeys("pedestrianPace",{pace}),pace==="run"?["pedestrianSpeed"]:[]);
});
test("only explicit disembark coordinates consume the pair",()=>{
  assert.deepEqual(attackNumberGroup("disembark"),["exitSquareX","exitSquareY"]);
  assert.deepEqual(attackNumberKeys("disembark",{exitAutomatic:true}),[]);
  assert.deepEqual(attackNumberKeys("disembark"),["exitSquareX","exitSquareY"]);
  assert.deepEqual(attackNumberGroup("jumpFromVehicle"),["exitSquareX","exitSquareY"]);
  assert.deepEqual(attackNumberKeys("jumpFromVehicle",{exitAutomatic:true}),[]);
  assert.deepEqual(attackNumberKeys("jumpFromVehicle"),["exitSquareX","exitSquareY"]);
  for(const action of ["door","board","startVehicle","stopVehicle"])assert.deepEqual(attackNumberKeys(action),[]);
});
for(const key of ["pedestrianSpeed","exitSquareX","exitSquareY"])test(`${key} never coerces a required blank or incomplete entry`,()=>{
  assert.match(attackNumberError(input(""),key),/enter a value/);
  assert.match(attackNumberError(input("",{valid:false,badInput:true}),key),/enter a number/);
  assert.match(attackNumberError(input(""),key,{incomplete:true}),/previous entry was incomplete/);
  assert.match(attackNumberError(input("0",{valid:false,badInput:false}),key),/outside/);
});

test("speed has its own required numeric group without attack/aiming dependence",()=>{
  assert.deepEqual(attackNumberGroup("speed"),["speed"]);assert.deepEqual(attackNumberKeys("speed",{hasAim:false,targetType:"ground"}),["speed"]);assert.match(attackNumberError(input(""),"speed"),/enter a value/);assert.match(attackNumberError(input(""),"speed",{incomplete:true}),/previous entry was incomplete/);
  for(const value of ["0","2.5","-2.5","300","-300"])assert.equal(attackNumberError(input(value),"speed"),null);
  for(const value of ["302.5","-302.5","1"])assert.match(attackNumberError(input(value,{valid:false,badInput:false}),"speed"),/Value is outside/);
});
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
  assert.equal(attackNumberError(input("invalid",{valid:false,badInput:true}),"unrelatedNumber"),null);
});

test("replacement-sanitized incomplete modifiers cannot become intentional blank zero",()=>{
  assert.match(attackNumberError(input(""),"modifier",{incomplete:true}),/previous entry was incomplete.*including 0/);
  assert.equal(attackNumberError(input("0"),"modifier",{incomplete:true}),null);
  assert.equal(attackNumberError(input(""),"modifier",{incomplete:false}),null);
});

for(const [action,expected]of [["throwGrenade",["grenadeX","grenadeY","throwOffset","grenadeModifier"]],["setGrenadeTimer",["grenadeDelay"]]])test(`${action} consumes only its own grenade input group`,()=>{
  assert.deepEqual(attackNumberKeys(action,{hasAim:false,targetType:"tire"}),expected);assert.deepEqual(attackNumberGroup(action),expected);
});
test("vehicle, personal and grenade error groups stay separate and callers cannot change the registry",()=>{
  assert.deepEqual(attackNumberGroup("attack"),["modifier","tire","searchlightNumber","groundX","groundY"]);assert.deepEqual(attackNumberGroup("personalAttack"),["personalModifier","personalTire","personalSearchlight"]);assert.deepEqual(attackNumberGroup("setupPersonal"),[]);assert.deepEqual(attackNumberGroup("buyPersonal"),[]);const group=attackNumberGroup("throwGrenade");group.length=0;assert.equal(attackNumberGroup("throwGrenade").length,4);
});
for(const key of ["grenadeX","grenadeY","grenadeDelay"])test(`${key} requires a value and rejects incomplete/native-invalid entries`,()=>{
  assert.match(attackNumberError(input(""),key),/enter a value/);assert.match(attackNumberError(input("",{valid:false,badInput:true}),key),/enter a number/);assert.match(attackNumberError(input(""),key,{incomplete:true}),/previous entry was incomplete/);assert.match(attackNumberError(input("0",{valid:false,badInput:false}),key),/Value is outside/);
});
test("grenade modifier preserves intentional blank zero, zero and fractions while retaining incomplete intent",()=>{
  for(const value of ["","0","0.5","-0.5","30","-30"])assert.equal(attackNumberError(input(value),"grenadeModifier"),null);assert.match(attackNumberError(input(""),"grenadeModifier",{incomplete:true}),/including 0/);assert.match(attackNumberError(input("",{valid:false,badInput:true}),"grenadeModifier"),/enter a number/);
});
test("native valid zero/fractional coordinates and timer endpoints remain accepted UI values",()=>{
  for(const key of ["grenadeX","grenadeY"])for(const value of ["0","0.125","12.5"])assert.equal(attackNumberError(input(value),key),null);for(const value of ["1","5"])assert.equal(attackNumberError(input(value),"grenadeDelay"),null);
  for(const value of ["0","6","1.5","Infinity"])assert.match(attackNumberError(input(value,{valid:false,badInput:false}),"grenadeDelay"),/Value is outside/);
});
test("repeated grenade names receive visible unique ordinals in the same row order",()=>{
  const item=(id,name,kind="personalGrenade")=>({id,name,system:{kind}}),rows=[item("a","Smoke"),item("other","Smoke","personalClip"),item("b","Smoke"),item("c","Paint")],before=JSON.stringify(rows),labels=grenadeActionLabels(rows);assert.equal(labels.size,3);assert.deepEqual(labels.get("a"),{ordinal:"Grenade 1 of 2",label:"Smoke · Grenade 1 of 2"});assert.deepEqual(labels.get("b"),{ordinal:"Grenade 2 of 2",label:"Smoke · Grenade 2 of 2"});assert.deepEqual(labels.get("c"),{ordinal:"",label:"Paint"});assert.equal(JSON.stringify(rows),before);
});
test("grenade names normalize displayed whitespace and retain literal markup as text",()=>{
  const rows=[{id:"a",name:" Smoke   capsule ",system:{kind:"personalGrenade"}},{id:"b",name:"Smoke capsule",system:{kind:"personalGrenade"}},{id:"c",name:'<b>Original</b> & "name"',system:{kind:"personalGrenade"}}],labels=grenadeActionLabels(rows);assert.match(labels.get("a").label,/Grenade 1 of 2/);assert.match(labels.get("b").label,/Grenade 2 of 2/);assert.equal(labels.get("c").label,rows[2].name);
});
