// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {BODIES,construction} from "../module/rules/construction.mjs";
import {allowedPublications} from "../module/rules/publications.mjs";
import {
  DEFAULT_DESIGN_FIELDS,
  DEFAULT_PRACTICE_DESIGN,
  STOCK_DESIGNS,
  evaluateStockDesign,
  requireAllowedStockDesign,
  stockDesignActorData,
  stockDesignAllowed,
  stockDesignChoices,
  stockDesignItems
} from "../module/data/stock-designs.mjs";
import {execute} from "../module/services/gameplay.mjs";
import {Document,command,driver,gm,observer,owner,resetGameplay,token,vehicle} from "./support/gameplay-fixture.mjs";

// Independent expected figures for every stock design (#533): recomputed from
// construction() below so any drift in construction math or design data fails.
const EXPECTED={
  tinSprocket:{cost:2870,weight:798,maxLoad:800,usedSpaces:4,spaces:4,cargoSpaces:0,acceleration:10,topSpeed:120,handlingClass:2},
  copperRivet:{cost:3912,weight:2295,maxLoad:2300,usedSpaces:7,spaces:7,cargoSpaces:0,acceleration:5,topSpeed:92.5,handlingClass:4},
  flintStrider:{cost:4406,weight:1096,maxLoad:1100,usedSpaces:5,spaces:5,cargoSpaces:0,acceleration:10,topSpeed:125,handlingClass:2},
  shingleRunner:{cost:4824,weight:1445,maxLoad:1600,usedSpaces:6,spaces:8,cargoSpaces:0,acceleration:5,topSpeed:105,handlingClass:2},
  cinderWedge:{cost:5571,weight:2630,maxLoad:2760,usedSpaces:7,spaces:7,cargoSpaces:0,acceleration:10,topSpeed:125,handlingClass:4},
  gravelSkiff:{cost:6074,weight:3413,maxLoad:3700,usedSpaces:10,spaces:10,cargoSpaces:0,acceleration:5,topSpeed:102.5,handlingClass:3},
  tarmacPacer:{cost:8274,weight:4187,maxLoad:4800,usedSpaces:10,spaces:13,cargoSpaces:0,acceleration:5,topSpeed:115,handlingClass:3},
  trestleThree:{cost:8646,weight:2191,maxLoad:2310,usedSpaces:8,spaces:10,cargoSpaces:0,acceleration:5,topSpeed:95,handlingClass:2},
  anvilRig:{cost:9644,weight:1995,maxLoad:1300,usedSpaces:5,spaces:7,cargoSpaces:0,acceleration:10,topSpeed:120,handlingClass:4},
  ironSpindle:{cost:12150,weight:3984,maxLoad:4070,usedSpaces:10,spaces:10,cargoSpaces:0,acceleration:10,topSpeed:120,handlingClass:4},
  shalePlow:{cost:12188,weight:3014,maxLoad:3080,usedSpaces:10,spaces:11,cargoSpaces:0,acceleration:5,topSpeed:102.5,handlingClass:3},
  brickyardDash:{cost:13555,weight:2964,maxLoad:3200,usedSpaces:10,spaces:10,cargoSpaces:0,acceleration:10,topSpeed:145,handlingClass:5},
  brimstoneSaloon:{cost:16253,weight:5212,maxLoad:5610,usedSpaces:13,spaces:16,cargoSpaces:0,acceleration:5,topSpeed:117.5,handlingClass:3},
  redrockFlatbed:{cost:17418,weight:6309,maxLoad:7800,usedSpaces:13,spaces:13,cargoSpaces:11,acceleration:5,topSpeed:105,handlingClass:2},
  turnpikeCarryall:{cost:18030,weight:5710,maxLoad:6050,usedSpaces:14,spaces:14,cargoSpaces:7,acceleration:5,topSpeed:112.5,handlingClass:2},
  kilnBastion:{cost:19141,weight:3446,maxLoad:4200,usedSpaces:10,spaces:13,cargoSpaces:0,acceleration:5,topSpeed:92.5,handlingClass:3},
  basaltSled:{cost:19614,weight:5257,maxLoad:5760,usedSpaces:13,spaces:13,cargoSpaces:0,acceleration:5,topSpeed:117.5,handlingClass:3},
  meridianFormula:{cost:27420,weight:3776,maxLoad:4400,usedSpaces:10,spaces:15,cargoSpaces:0,acceleration:10,topSpeed:157.5,handlingClass:8},
  velvetTouring:{cost:27724,weight:6572,maxLoad:6600,usedSpaces:16,spaces:19,cargoSpaces:0,acceleration:5,topSpeed:112.5,handlingClass:3},
  mesaCaravan:{cost:31345,weight:7358,maxLoad:7800,usedSpaces:17,spaces:17,cargoSpaces:7,acceleration:5,topSpeed:102.5,handlingClass:3},
  quarryEscort:{cost:32566,weight:5813,maxLoad:6120,usedSpaces:12,spaces:16,cargoSpaces:0,acceleration:10,topSpeed:122.5,handlingClass:4},
  solsticeTrack:{cost:33060,weight:4935,maxLoad:4950,usedSpaces:14,spaces:18,cargoSpaces:0,acceleration:10,topSpeed:135,handlingClass:7},
  gantryVault:{cost:33550,weight:6915,maxLoad:7200,usedSpaces:18,spaces:24,cargoSpaces:6,acceleration:5,topSpeed:107.5,handlingClass:2},
  depotShuttle:{cost:23258,weight:9241,maxLoad:12000,usedSpaces:16,spaces:35,cargoSpaces:0,acceleration:2.5,topSpeed:122.5,handlingClass:1},
  causewayCoach:{cost:47770,weight:13229,maxLoad:17600,usedSpaces:19,spaces:45,cargoSpaces:0,acceleration:2.5,topSpeed:150,handlingClass:1},
  viaductLiner:{cost:59648,weight:16767,maxLoad:23100,usedSpaces:24,spaces:60,cargoSpaces:0,acceleration:2.5,topSpeed:155,handlingClass:1},
  overlandTourer:{cost:40100,weight:12615,maxLoad:17600,usedSpaces:26,spaces:45,cargoSpaces:0,acceleration:2.5,topSpeed:150,handlingClass:1}
};

test("original stock designs cover the original vehicle lineup with distinct names and multiple price points",()=>{
  const keys=Object.keys(STOCK_DESIGNS);
  assert.deepEqual([...keys].sort(),Object.keys(EXPECTED).sort(),"every stock design has an explicit expected stat row");
  const names=new Set(),bodies=new Set(),costs=[];
  for(const [key,entry] of Object.entries(STOCK_DESIGNS)) {
    assert(typeof entry.name==="string"&&entry.name.trim().length>0,`${key} needs a name`);
    assert(typeof entry.role==="string"&&entry.role.trim().length>0,`${key} needs a role description`);
    assert(!names.has(entry.name),`duplicate stock design name: ${entry.name}`);
    names.add(entry.name);
    bodies.add(entry.design.body);
    costs.push(evaluateStockDesign(entry).cost);
  }
  for(const body of bodies)assert(Object.hasOwn(BODIES,body),"unavailable stock body "+body);
  const original=["subcompact","compact","midsize","sedan","luxury","wagon","pickup","camper","van","formulaOne","canAm","sprint",
    "cycleLight","cycleMedium","cycleHeavy","trikeLight","trikeMedium","trikeHeavy","trikeXL","minibus","bus30","bus40"];
  for(const body of original)assert(bodies.has(body),"missing stock design for "+body);
  assert(costs.some(cost=>cost<5000),"includes budget tier under $5,000");
  assert(costs.some(cost=>cost>=5000&&cost<15000),"includes mid tier ($5,000-$14,999)");
  assert(costs.some(cost=>cost>=15000&&cost<25000),"includes upper-mid tier ($15,000-$24,999)");
  assert(costs.some(cost=>cost>=25000),"includes heavy/elite tier ($25,000+)");
  assert(Object.hasOwn(STOCK_DESIGNS,DEFAULT_PRACTICE_DESIGN),"default practice design exists");
});

test("every stock design is legal under construction() and matches its recomputed price, weight, spaces, acceleration, top speed and handling class",()=>{
  for(const [key,entry] of Object.entries(STOCK_DESIGNS)) {
    const items=stockDesignItems(entry);
    const recomputed=construction({
      ...DEFAULT_DESIGN_FIELDS,
      ...entry.design,
      crew:entry.crew??1,
      gunners:entry.gunners??0,
      passengers:entry.passengers??0,
      sidecarPassenger:Boolean(entry.sidecarPassenger),
      armor:entry.armor??{},
      metal:entry.metal??{},
      sidecarArmor:entry.sidecarArmor??{},
      sidecarMetal:entry.sidecarMetal??{},
      sidecarAttached:Boolean(entry.design.sidecar),
      items
    });
    assert.deepEqual(recomputed.errors,[],`${key} (${entry.name}) must have zero construction errors`);
    assert.equal(recomputed.valid,true,`${key} (${entry.name}) must be legal`);
    const summary={
      cost:recomputed.cost,
      weight:recomputed.weight,
      maxLoad:recomputed.maxLoad,
      usedSpaces:recomputed.usedSpaces,
      spaces:recomputed.spaces,
      cargoSpaces:recomputed.cargoSpaces,
      acceleration:recomputed.acceleration,
      topSpeed:recomputed.topSpeed,
      handlingClass:recomputed.handlingClass
    };
    assert.deepEqual(summary,EXPECTED[key],`${key} (${entry.name}) recomputed construction figures`);
    // Also verify evaluateStockDesign agrees identically.
    const helper=evaluateStockDesign(entry);
    assert.equal(helper.cost,recomputed.cost);
    assert.equal(helper.weight,recomputed.weight);
    assert.equal(helper.topSpeed,recomputed.topSpeed);
  }
});

test("publication filtering hides Compendium racing and bus designs until allowed and sorts choices by price",()=>{
  const classicOnly=stockDesignChoices({allowed:allowedPublications()});
  assert.equal(classicOnly.length,20);
  for(const key of ["brickyardDash","meridianFormula","solsticeTrack","depotShuttle","causewayCoach","viaductLiner"]) {
    assert.equal(stockDesignAllowed(STOCK_DESIGNS[key],allowedPublications()),false);
    assert.throws(()=>requireAllowedStockDesign(STOCK_DESIGNS[key],allowedPublications()),/Compendium/);
  }
  const withCompendium=stockDesignChoices({allowed:allowedPublications({"compendium-2e-1990":true})});
  assert.equal(withCompendium.length,Object.keys(STOCK_DESIGNS).length-1);
  assert.equal(stockDesignAllowed(STOCK_DESIGNS.overlandTourer,allowedPublications({"compendium-2e-1990":true})),false);
  const withSundayDrivers=stockDesignChoices({allowed:allowedPublications({"compendium-2e-1990":true,"sunday-drivers-1982":true})});
  assert.equal(withSundayDrivers.length,Object.keys(STOCK_DESIGNS).length);
  for(let i=1;i<withCompendium.length;i++) {
    assert(withCompendium[i-1].cost<=withCompendium[i].cost,"choices are sorted ascending by price");
  }
});

test("stockDesign command loads a preset onto an unbuilt vehicle, resets stale fields, and refuses post-build or active-encounter loads",async()=>{
  resetGameplay();
  const pilot=driver("Pilot"),gunner=driver("Gunner");
  const car=vehicle("Test Car",pilot);
  car.system.design.reversed=true;
  car.system.design.steelbelt=true;
  car.system.design.armorType="fireproof";
  game.actors.push(pilot,gunner,car);
  await command("preset",car,{preset:"mine"});
  assert.equal(car.items.length,1);

  // Observer cannot load a stock design.
  await assert.rejects(()=>execute({action:"stockDesign",actorUuid:car.uuid,payload:{design:"ironSpindle"}},observer),/own this vehicle/i);

  // Compendium racing design is refused while Compendium is disabled.
  await assert.rejects(()=>execute({action:"stockDesign",actorUuid:car.uuid,payload:{design:"meridianFormula"}},owner),/Compendium/);

  // Owner loads a Classic design before first build; stale flags and prior items are replaced cleanly.
  const report=await execute({action:"stockDesign",actorUuid:car.uuid,payload:{design:"ironSpindle"}},owner);
  assert.match(report,/Iron Spindle/);
  assert.equal(car.system.design.body,"compact");
  assert.equal(car.system.design.reversed,false);
  assert.equal(car.system.design.steelbelt,false);
  assert.equal(car.system.design.radial,true);
  assert.equal(car.system.design.armorType,"plastic");
  assert.equal(car.system.armor.front.max,36);
  assert.equal(car.items.some(item=>item.system.kind==="mine"),false,"previous items cleared");
  assert.equal(car.items.length,STOCK_DESIGNS.ironSpindle.items.length);

  // Loaded vehicle builds cleanly with exact stock stats.
  await command("build",car);
  assert.equal(car.system.initialized,true);
  assert.equal(car.system.acceleration,EXPECTED.ironSpindle.acceleration);
  assert.equal(car.system.topSpeed,EXPECTED.ironSpindle.topSpeed);
  assert.equal(car.system.handlingClass,EXPECTED.ironSpindle.handlingClass);

  // Refused after the vehicle's first build.
  await assert.rejects(()=>command("stockDesign",car,{design:"copperRivet"}),/before the vehicle's first build/);

  // Refused during an active encounter.
  const fresh=vehicle("Fresh Car",gunner);
  game.actors.push(fresh);
  token(car,0,400,0);
  await command("start");
  await assert.rejects(()=>command("stockDesign",fresh,{design:"copperRivet"}),/between encounters/);
});

test("stockDesign clears unused car facings and stale sidecar keys when loading a cycle, preserves budget, and attaches sidecar designs",async()=>{
  resetGameplay();
  const pilot=driver("Rider");
  const car=vehicle("Converted Car",pilot);
  car.system.design.budget=15000;
  game.actors.push(pilot,car);

  // Load sidecar cycle onto an unbuilt car with existing 6-facing armor and budget.
  await execute({action:"stockDesign",actorUuid:car.uuid,payload:{design:"anvilRig"}},owner);
  assert.equal(car.system.design.budget,15000,"existing budget is preserved");
  assert.equal(car.system.design.body,"cycleHeavy");
  assert.equal(car.system.design.sidecar,"heavySidecar");
  assert.equal(car.system.sidecar.attached,true);
  assert.equal(car.system.armor.left.max,0,"non-cycle facings zeroed");
  assert.equal(car.system.armor.right.max,0);
  assert.equal(car.system.armor.top.max,0);
  assert.equal(car.system.armor.underbody.max,0);

  // Loading a solo cycle afterwards clears stale sidecar keys completely.
  const soloReport=await execute({action:"stockDesign",actorUuid:car.uuid,payload:{design:"tinSprocket"}},owner);
  assert.match(soloReport,/Pewter Pinion/);
  assert.equal(car.system.design.sidecar,"");
  assert.deepEqual(car.system.sidecar,{attached:false});
  assert.equal(car.system.design.budget,15000,"existing budget still preserved");
  await command("build",car);
  assert.equal(car.system.initialized,true);
  assert.equal(car.system.topSpeed,EXPECTED.tinSprocket.topSpeed);

  // Loading Anvil Rig onto a fresh vehicle builds cleanly with sidecar attached and exact stats.
  const rig=vehicle("Rig",pilot);
  game.actors.push(rig);
  await execute({action:"stockDesign",actorUuid:rig.uuid,payload:{design:"anvilRig"}},owner);
  await command("build",rig);
  assert.equal(rig.system.initialized,true);
  assert.equal(rig.system.sidecar.attached,true);
  assert.equal(rig.system.acceleration,EXPECTED.anvilRig.acceleration);
  assert.equal(rig.system.topSpeed,EXPECTED.anvilRig.topSpeed);
  assert.equal(rig.system.handlingClass,EXPECTED.anvilRig.handlingClass);
});

test("practice command supports selecting any two allowed stock designs including cycles, sidecars and two-crew vehicles",async()=>{
  resetGameplay();
  const savedActor=globalThis.Actor,savedScene=globalThis.Scene;
  const createdActors=[];
  let createdTokens=[];
  try {
    globalThis.Actor={
      createDocuments:async records=>{
        const people=records.map(record=>driver(record.name));
        game.actors.push(...people);
        return people;
      },
      create:async data=>{
        const actor=new Document("vehicle",data.name,{
          speed:0,handling:0,handlingClass:0,reflex:0,acceleration:0,topSpeed:0,
          power:{value:0,max:0},tires:[],turnState:{},burning:false,destroyed:false,
          conditions:{surface:"paved",weather:"dry",bank:"flat"},
          ...data.system
        });
        actor.getTokenDocument=async tokenData=>({toObject:()=>tokenData});
        game.actors.push(actor);
        createdActors.push(actor);
        return actor;
      }
    };
    globalThis.Scene={create:async()=>({createEmbeddedDocuments:async(type,records)=>{createdTokens=records;},activate:async()=>{}})};

    // Refuses Compendium design when publication is not enabled.
    await assert.rejects(()=>execute({action:"practice",payload:{first:"meridianFormula",second:"tarmacPacer"}},gm),/Compendium/);

    // Creates a sidecar cycle vs a two-crew heavy van cleanly.
    const report=await execute({action:"practice",payload:{first:"anvilRig",second:"gantryVault"}},gm);
    assert.match(report,/Amber Anvil Rig/);
    assert.match(report,/Slate Gantry Vault/);
    assert.equal(createdActors.length,2);
    const [cycle,van]=createdActors;
    assert.equal(cycle.system.initialized,true);
    assert.equal(cycle.system.design.body,"cycleHeavy");
    assert.equal(cycle.system.sidecar.attached,true,"sidecar is attached in practice creation");
    assert.equal(cycle.system.acceleration,EXPECTED.anvilRig.acceleration);
    assert.equal(cycle.system.topSpeed,EXPECTED.anvilRig.topSpeed);
    assert.equal(cycle.system.handlingClass,EXPECTED.anvilRig.handlingClass);
    assert.equal(cycle.system.crew.length,1);
    assert.equal(van.system.initialized,true);
    assert.equal(van.system.design.body,"van");
    assert.equal(van.system.topSpeed,EXPECTED.gantryVault.topSpeed);
    assert.equal(van.system.crew.length,2);
    assert(van.system.crew.some(member=>member.role==="gunner"),"two-crew stock design gets an assigned gunner");
    assert.equal(createdTokens.length,2);
    assert.equal(createdTokens[0].height,0.5,"cycle uses half-inch counter length");
    assert.equal(createdTokens[1].height,1,"van uses one-inch counter length");
  } finally {
    globalThis.Actor=savedActor;
    globalThis.Scene=savedScene;
  }
});

test("stockDesign loads ten-facing bus armor when Compendium is allowed and zeroes back halves when replaced by a car",async()=>{
  resetGameplay();
  const get=game.settings.get;
  game.settings.get=(scope,key)=>key==="publication-compendium-2e-1990"?true:get(scope,key);
  const pilot=driver("Coach driver"),gunner=driver("Coach gunner");
  const coach=vehicle("Liner",pilot);
  coach.system.crew.push({actorId:gunner.id,role:"gunner"});
  game.actors.push(pilot,gunner,coach);

  await execute({action:"stockDesign",actorUuid:coach.uuid,payload:{design:"viaductLiner"}},owner);
  assert.equal(coach.system.design.body,"bus40");
  assert.equal(coach.system.design.wheels,10);
  assert.equal(coach.system.armor.leftBack.max,28);
  assert.equal(coach.system.armor.underbodyBack.max,10);

  // Loading a six-facing car over an unbuilt long bus clears all back-half facings cleanly.
  await execute({action:"stockDesign",actorUuid:coach.uuid,payload:{design:"tarmacPacer"}},owner);
  assert.equal(coach.system.design.body,"midsize");
  assert.equal(coach.system.armor.leftBack.max,0);
  assert.equal(coach.system.armor.rightBack.max,0);
  assert.equal(coach.system.armor.topBack.max,0);
  assert.equal(coach.system.armor.underbodyBack.max,0);

  // Loading a long bus stock design onto a fresh vehicle builds cleanly with ten tires and exact stats.
  const liner=vehicle("Built Liner",pilot);
  liner.system.crew.push({actorId:gunner.id,role:"gunner"});
  game.actors.push(liner);
  await execute({action:"stockDesign",actorUuid:liner.uuid,payload:{design:"viaductLiner"}},owner);
  await command("build",liner);
  assert.equal(liner.system.initialized,true);
  assert.equal(liner.system.tires.length,10);
  assert.equal(liner.system.topSpeed,EXPECTED.viaductLiner.topSpeed);
  assert.equal(liner.system.handlingClass,EXPECTED.viaductLiner.handlingClass);
});
