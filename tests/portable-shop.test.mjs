// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {construction} from "../module/rules/construction.mjs";
import {PRESETS} from "../module/data/equipment.mjs";
import {equipmentGateFor} from "../module/rules/equipment-gating.mjs";
import {STATUS_KINDS} from "../module/rules/equipment.mjs";
import {portableShopCases,portableShopSearch,portableShopNeedsSearch,portableShopReport} from "../module/rules/portable-shop.mjs";
import {resetGameplay,driver,vehicle,gun,command} from "./support/gameplay-fixture.mjs";
import {fundsBalance} from "../module/rules/funds-ledger.mjs";
beforeEach(resetGameplay);

const shopCase=(extra={})=>({type:"component",system:{...structuredClone(PRESETS.portableShopCase.system),...extra}});
const withDp=value=>shopCase({durability:{value,max:2}});
const shopErrors=(design,items)=>construction({...design,items}).errors.filter(error=>/portable shop/.test(error));

// Classic p. 59: each of the four cases is $1,000, 75 lb, one space and 2 DP.
test("each field workshop case adds $1,000, 75 lb and one space, with 2 DP",()=>{
  const preset=PRESETS.portableShopCase;
  assert.equal(preset.flags["ballistic-asphalt"].source.page,59);
  assert.deepEqual(preset.system.durability,{value:2,max:2});
  const design={body:"van",plant:"car5"},bare=construction(design),fitted=construction({...design,items:[shopCase(),shopCase()]});
  assert.deepEqual([fitted.cost-bare.cost,fitted.weight-bare.weight,fitted.usedSpaces-bare.usedSpaces],[2000,150,2]);
  // Stowed as cargo, a case uses a cargo space instead of an interior space.
  const stowed=construction({...design,items:[shopCase({location:"cargo"})]});
  assert.deepEqual([stowed.cost-bare.cost,stowed.weight-bare.weight,stowed.usedSpaces-bare.usedSpaces],[1000,75,0]);
  assert.deepEqual(equipmentGateFor("portableShopCase").readyActions,["passive"]);
  // Real 2-DP cases take ordinary damage; they are not status-only markers.
  assert(!STATUS_KINDS.includes("portableShopCase"));
});

test("construction keeps a shop to four separately recorded cases",()=>{
  const design={body:"van",plant:"car5"};
  assert.deepEqual(shopErrors(design,[shopCase(),shopCase(),shopCase(),shopCase()]),[]);
  assert.deepEqual(shopErrors(design,Array.from({length:5},()=>shopCase())),["A portable shop has only four cases."]);
  assert.deepEqual(shopErrors(design,[shopCase({quantity:2})]),["Record each portable shop case as a separate item."]);
  // Cargo cases still belong to the same four-case shop.
  assert.deepEqual(shopErrors(design,[...Array.from({length:4},()=>shopCase()),shopCase({location:"cargo"})]),["A portable shop has only four cases."]);
});

test("working cases set the part chance; damaged cases still count until destroyed",()=>{
  assert.deepEqual(portableShopCases([withDp(2),withDp(1),withDp(0),withDp(2)]),{intact:3,recorded:4,chance:75});
  assert.deepEqual(portableShopCases([]),{intact:0,recorded:0,chance:0});
  assert.deepEqual(portableShopCases([{system:{kind:"turret"}}]),{intact:0,recorded:0,chance:0});
  // Malformed persisted records are refused rather than counted.
  assert.throws(()=>portableShopCases([shopCase({quantity:4})]),/separate item/);
  assert.throws(()=>portableShopCases([shopCase({durability:{value:3,max:3}})]),/unsupported durability/);
  assert.throws(()=>portableShopCases([shopCase({durability:{value:"2",max:2}})]),/unsupported durability/);
  assert.throws(()=>portableShopCases([shopCase({durability:null})]),/unsupported durability/);
  assert.throws(()=>portableShopCases(Array.from({length:5},()=>shopCase())),/only 4 cases/);
});

test("a complete shop needs no search; a partial shop finds the part at or below its percentage",()=>{
  assert.equal(portableShopNeedsSearch(4),false);assert.equal(portableShopNeedsSearch(0),false);assert.equal(portableShopNeedsSearch(2),true);
  assert.deepEqual(portableShopSearch({intact:4}),{intact:4,chance:100,die:null,available:true});
  assert.deepEqual(portableShopSearch({intact:0}),{intact:0,chance:0,die:null,available:false});
  assert.equal(portableShopSearch({intact:3,die:75}).available,true);
  assert.equal(portableShopSearch({intact:3,die:76}).available,false);
  assert.equal(portableShopSearch({intact:1,die:25}).available,true);
  assert.equal(portableShopSearch({intact:1,die:26}).available,false);
  assert.throws(()=>portableShopSearch({intact:2}),/Percentile part search/);
  assert.throws(()=>portableShopSearch({intact:2,die:0}),/Percentile part search/);
  assert.throws(()=>portableShopSearch({intact:4,die:50}),/needs no part search/);
  assert.match(portableShopReport(portableShopSearch({intact:2,die:51})),/2\/4 cases, 1d100 51 against 50: part missing/);
  assert.equal(portableShopReport(null),"");
});

async function shopRepair({cases=[],kit=null,search=null,payload={},operation="repair",target=null}={}) {
  const p=driver("Field mechanic"),a=vehicle("Shop car",p);p.system.mechanic=1;game.actors.push(p,a);
  const weapon=await gun(a);weapon.system.durability.value=2;a.system.service={funds:1000,minutes:0,log:[],salvaged:[]};
  if(cases.length)await a.createEmbeddedDocuments("Item",cases.map(value=>({name:"Field workshop case",...withDp(value)})));
  if(kit)await command("setupPersonal",p,{preset:kit});
  const BaseRoll=Roll,formulas=[];
  globalThis.Roll=class extends BaseRoll{async evaluate(){await super.evaluate();formulas.push(this.formula);
    if(this.formula==="2d6"){this.total=10;this.dice=[{results:[{result:5,active:true},{result:5,active:true}]}];}
    if(this.formula==="1d100"){this.total=search;this.dice=[{results:[{result:search,active:true}]}];}
    return this;}};
  const run=()=>command("service",a,{operation,target:target??weapon.id,person:p.id,tools:"portable",...payload});
  return {a,weapon,formulas,run};
}

test("a complete shop on the serviced vehicle adds one to the repair roll without a search",async()=>{
  const {a,weapon,formulas,run}=await shopRepair({cases:[2,2,2,1]});
  const report=await run();const entry=a.system.service.log[0];
  assert.equal(entry.total,11);assert.equal(entry.tools,"portable");
  assert.deepEqual(entry.portableShop,{intact:4,chance:100,die:null,available:true});
  assert.deepEqual(formulas.filter(formula=>formula==="1d100"),[]);
  assert.equal(weapon.system.durability.value,3);assert.match(report,/portable shop 4\/4 cases: part found/);
});

for(const [die,found]of [[75,true],[76,false]])test(`a three-case shop with search ${die} ${found?"supplies the part":"falls back to carried tools"}`,async()=>{
  const {a,formulas,run}=await shopRepair({cases:[2,2,1,0],kit:"tools",search:die});
  await run();const entry=a.system.service.log[0];
  // The search precedes the repair roll; a missing part leaves the carried tool kit at +0.
  assert.deepEqual(formulas.filter(formula=>["1d100","2d6"].includes(formula)),["1d100","2d6"]);
  assert.deepEqual(entry.portableShop,{intact:3,chance:75,die,available:found});
  assert.equal(entry.tools,found?"portable":"basic");assert.equal(entry.total,found?11:10);
});

for(const [kit,tools,total]of [[null,"improvised",8],["miniTools","mini",9]])test(`without its part, a mechanic carrying ${kit??"no kit"} works with ${tools} tools`,async()=>{
  const {a,run}=await shopRepair({cases:[2],kit,search:90});
  await run();const entry=a.system.service.log[0];
  assert.equal(entry.tools,tools);assert.equal(entry.total,total);assert.equal(entry.portableShop.available,false);
});

test("inventory service work runs the same part search and reports it",async()=>{
  const {a,formulas,run}=await shopRepair({cases:[2,2],search:40,operation:"salvageTire",target:"tire:0"});
  const report=await run();const entry=a.system.service.log[0];
  assert.equal(entry.operation,"salvageTire");assert.deepEqual(formulas.filter(formula=>["1d100","2d6"].includes(formula)),["1d100","2d6"]);
  assert.deepEqual(entry.portableShop,{intact:2,chance:50,die:40,available:true});assert.equal(entry.tools,"portable");
  assert.match(report,/portable shop 2\/4 cases, 1d100 40 against 50: part found/);
});

test("a vehicle with no working case refuses the shop before rolling or writing",async()=>{
  const {a,weapon,formulas,run}=await shopRepair({cases:[0,0]});
  await assert.rejects(run(),/no working portable shop case/);
  assert.deepEqual(a.system.service.log,[]);assert.equal(a.system.service.minutes,0);assert.equal(weapon.system.durability.value,2);
  assert.deepEqual(formulas,[]);
});

test("a client-supplied search outcome cannot replace the GM client's own roll",async()=>{
  const second=await shopRepair({cases:[2,2],search:99,payload:{portableShop:{intact:4,chance:100,die:null,available:true}}});
  await second.run();
  assert.deepEqual(second.a.system.service.log[0].portableShop,{intact:2,chance:50,die:99,available:false});
});

test("a malformed persisted case blocks the shop rather than inflating the chance",async()=>{
  const {a,run}=await shopRepair({cases:[2]});
  await a.createEmbeddedDocuments("Item",[{name:"Bundled cases",...shopCase({quantity:3})}]);
  await assert.rejects(run(),/separate item/);assert.deepEqual(a.system.service.log,[]);
});

test("a campaign purchase with the shop selected is refused before funds are debited when no case works",async()=>{
  const p=driver("Mechanic"),a=vehicle("Car",p);p.system.mechanic=1;game.actors.push(p,a);await command("build",a);
  a.system.service={funds:100,minutes:0,log:[],salvaged:[]};
  await assert.rejects(command("purchaseAccessory",a,{preset:"weaponLink",person:p.id,tools:"portable"}),/no working portable shop case/);
  assert.equal(fundsBalance(a.system.service),100);assert.deepEqual(a.system.service.log,[]);assert.deepEqual(a.system.service.salvaged,[]);
});
