// SPDX-License-Identifier: GPL-3.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {applyCraftDesigner,setCraftWheels} from "../module/sheets/craft-designer.mjs";
import {boatDesignerChoices,watercraftDesignerChoices} from "../module/rules/boats.mjs";
import {helicopterDesignerChoices} from "../module/rules/helicopters.mjs";
import {hoverDesignerChoices} from "../module/rules/hovercraft.mjs";

function context(design,choices={},initialized=false) {
  const ctx={
    designChoices:[
      {name:"body",options:["midsize","hoverCargo","heliSmall","rowboat","watercraftMedium"].map(value=>({value}))},
      {name:"plant",options:[{value:"car3"}]},{name:"tire"},{name:"hitch"}
    ],
    designFlags:[],...choices
  };
  applyCraftDesigner(ctx,{design,initialized},{gasAllowed:false,publications:new Set()});
  return ctx;
}

test("craft sheets keep the saved power unit, show fixed wheels and lock built fittings",()=>{
  for(const [body,plant,name,choices,field] of [
    ["speedboat","boatMedium","waterChoices",boatDesignerChoices,"propellers"],
    ["rowboat","none","waterChoices",boatDesignerChoices,"boatTop"],
    ["watercraftMedium","boatMini","waterChoices",watercraftDesignerChoices,"hydrofoils"],
    ["hoverCargo","boatHeavyDuty","hoverChoices",hoverDesignerChoices,"thrustFans"],
    ["heliSmall","heliSmall","helicopterChoices",helicopterDesignerChoices,"retractableLandingGear"]
  ])for(const initialized of [false,true]) {
    const design={body,plant,retractableLandingGear:body==="heliSmall"};
    const ctx=context(design,{[name]:choices(design)},initialized);
    assert.equal(ctx.fixedCraftWheels,true);
    assert.equal(ctx.craftWheels,body==="heliSmall"?3:0);
    assert.equal(ctx.designChoices.some(c=>["tire","hitch"].includes(c.name)),false);
    const control=[...ctx.designChoices,...ctx.designFlags,...ctx.craftNumbers??[]].find(c=>c.name===field);
    assert.equal(control.locked,initialized);
    assert.deepEqual(ctx.designChoices.find(c=>c.name==="plant").options.filter(o=>o.selected).map(o=>o.value),[plant]);
  }
});

test("publication off hides craft except the current body and retains the current plant",()=>{
  const ctx=context({body:"hoverCargo",plant:"boatHeavyDuty"},{hoverChoices:hoverDesignerChoices({body:"hoverCargo"})});
  assert.deepEqual(ctx.designChoices[0].options.map(o=>o.value),["midsize","hoverCargo"]);
  for(const grasshopper of [true,false]) {
    const car=context({body:"midsize",plant:"heliMini",grasshopper});
    assert.deepEqual(car.designChoices[0].options.map(o=>o.value),["midsize"]);
    assert.equal(car.designChoices[1].options.find(o=>o.selected).value,"heliMini");
    assert.equal(car.designFlags.some(f=>f.name==="grasshopper"),grasshopper);
  }
});

test("the draft body and gear edit includes its new wheel count without touching unrelated saves",()=>{
  for(const [body,patch,wheels] of [
    ["midsize",{body:"speedboat"},0],["midsize",{body:"hoverCargo"},0],
    ["midsize",{body:"heliStandard",retractableLandingGear:true},3],
    ["heliStandard",{retractableLandingGear:false},0],["speedboat",{body:"midsize"},4],
    ["speedboat",{body:"cycleLight"},2],["heliSmall",{body:"trikeMedium"},3],
    ["hoverCargo",{body:"bus30"},10],["rowboat",{body:"trailerMini"},2],
    ["watercraftMedium",{body:"semiVan",trailerFrontWheels:4},12],
    ["speedboat",{body:"midsize",wheels:6},6],["midsize",{budget:1000},undefined]
  ]) {
    setCraftWheels({body},patch);
    assert.equal(patch.wheels,wheels);
  }
});
