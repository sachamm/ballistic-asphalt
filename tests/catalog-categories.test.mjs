// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {INSTALLABLE_PRESETS} from "../module/data/equipment.mjs";
import {PERSONAL_PRESETS} from "../module/data/personal-equipment.mjs";
import {allowedPublications,withdrawalOf} from "../module/rules/publications.mjs";
import {DRIVER_CATALOG_TABS,VEHICLE_CATALOG_TABS,catalogTabsFor,classifyCatalogPreset,groupCatalogPresets} from "../module/sheets/view-models/catalog-categories.mjs";

test("withdrawn presets return null from classifyCatalogPreset",()=>{
  const withdrawnKeys=Object.entries(INSTALLABLE_PRESETS).filter(([,p])=>Boolean(withdrawalOf(p))).map(([k])=>k);
  assert.deepEqual(withdrawnKeys.sort(),["mineThrowerImproved","mineThrowerImprovedNapalmMines"]);
  for(const key of withdrawnKeys) {
    assert.equal(classifyCatalogPreset(INSTALLABLE_PRESETS[key],{key,targetType:"vehicle"}),null,key);
  }
  assert.equal(classifyCatalogPreset({name:"Old item",type:"component",flags:{"ballistic-asphalt":{withdrawn:"no longer offered"}},system:{kind:"rollCage"}}),null);
});

test("exhaustive 1-to-1 classification over all 528 active INSTALLABLE_PRESETS across 9 Vehicle tabs",()=>{
  assert.equal(VEHICLE_CATALOG_TABS.length,9);
  assert.equal(VEHICLE_CATALOG_TABS[0].id,"all");
  assert.equal(catalogTabsFor("vehicle"),VEHICLE_CATALOG_TABS);

  const validTabIds=new Set(VEHICLE_CATALOG_TABS.slice(1).map(t=>t.id));
  const active=Object.entries(INSTALLABLE_PRESETS).filter(([,p])=>!withdrawalOf(p));
  assert.equal(active.length,528);

  const counts=Object.fromEntries([...validTabIds].map(id=>[id,0]));
  for(const [key,preset] of active) {
    const info=classifyCatalogPreset(preset,{key,targetType:"vehicle"});
    assert(info!==null,`Unclassified vehicle preset: ${key} (${preset.type}:${preset.system?.kind})`);
    assert(validTabIds.has(info.tabId),`Invalid tab ${info.tabId} for ${key}`);
    assert(typeof info.variantGroupKey==="string"&&info.variantGroupKey.length>0,`Missing variantGroupKey for ${key}`);
    counts[info.tabId]++;
  }
  const total=Object.values(counts).reduce((a,b)=>a+b,0);
  assert.equal(total,528);
  for(const [tabId,count] of Object.entries(counts))assert(count>0,`Empty vehicle tab: ${tabId}`);

  // Dedicated-command tag on reservePlant & fuelTank in Tab 9.
  const second=classifyCatalogPreset(INSTALLABLE_PRESETS.secondPlantCar1,{key:"secondPlantCar1",targetType:"vehicle"});
  assert.equal(second.tabId,"power-drive-craft");
  assert.equal(second.dedicatedCommand,"secondPlant");
  const tank=classifyCatalogPreset({name:"Fuel tank",type:"component",system:{kind:"fuelTank",spaces:1}},{key:"fuelTank",targetType:"vehicle"});
  assert.equal(tank.tabId,"power-drive-craft");
  assert.equal(tank.dedicatedCommand,"fuelTank");

  // Variant folding groups ammunition and magazine variants cleanly.
  const groups=groupCatalogPresets(active,{targetType:"vehicle"});
  assert(groups.length<active.length,"Variant folding should reduce card count");
  assert.equal(groups.reduce((sum,g)=>sum+g.entries.length,0),528);
});

test("exhaustive 1-to-1 classification over all 136 PERSONAL_PRESETS across 9 Driver tabs",()=>{
  assert.equal(DRIVER_CATALOG_TABS.length,9);
  assert.equal(DRIVER_CATALOG_TABS[0].id,"all");
  assert.equal(catalogTabsFor("driver"),DRIVER_CATALOG_TABS);

  const validTabIds=new Set(DRIVER_CATALOG_TABS.slice(1).map(t=>t.id));
  const active=Object.entries(PERSONAL_PRESETS).filter(([,p])=>!withdrawalOf(p));
  assert.equal(active.length,136);

  const counts=Object.fromEntries([...validTabIds].map(id=>[id,0]));
  for(const [key,preset] of active) {
    const info=classifyCatalogPreset(preset,{key,targetType:"driver"});
    assert(info!==null,`Unclassified personal preset: ${key} (${preset.type}:${preset.system?.kind})`);
    assert(validTabIds.has(info.tabId),`Invalid tab ${info.tabId} for ${key}`);
    assert(typeof info.variantGroupKey==="string"&&info.variantGroupKey.length>0,`Missing variantGroupKey for ${key}`);
    counts[info.tabId]++;
  }
  const total=Object.values(counts).reduce((a,b)=>a+b,0);
  assert.equal(total,136);
  for(const [tabId,count] of Object.entries(counts))assert(count>0,`Empty driver tab: ${tabId}`);

  // Publication filtering marks optional-book presets as allowed: false when only Classic is active.
  const classicOnly=allowedPublications({});
  const classicGun=classifyCatalogPreset(INSTALLABLE_PRESETS.gun,{key:"gun",targetType:"vehicle",publications:classicOnly});
  assert.equal(classicGun.allowed,true);
  const compPart=classifyCatalogPreset(INSTALLABLE_PRESETS.decoyWheelguard,{key:"decoyWheelguard",targetType:"vehicle",publications:classicOnly});
  assert.equal(compPart.allowed,false);
});
