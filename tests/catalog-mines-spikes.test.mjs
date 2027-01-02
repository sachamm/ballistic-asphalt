// SPDX-License-Identifier: GPL-3.0-only
// Catalog from Hell (1992): heavy mine dropper (p. 15; text, not slipped p. 204 table), antipersonnel mines (p. 34),
// chemical mines (p. 35) and incendiary tire spikes (p. 35). Issue #27 Pack V2.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {PRESETS} from "../module/data/equipment.mjs";
import {zoneEffect,zoneProximity,FIELD_LOADS,CHEMICAL_MINE_LOADS} from "../module/rules/hazards.mjs";
import {loadableRounds,roundName} from "../module/rules/mixed-loads.mjs";
import {remoteMineFields} from "../module/sheets/remote-mine-fields.mjs";
import {militaryOf,presetListLabel,publicationSettingKey,sourceOf} from "../module/rules/publications.mjs";
import {resetGameplay,scene,driver,vehicle,token,command,roadDrawing,phases} from "./support/gameplay-fixture.mjs";

const BOOK="catalog-from-hell-1992",ID="ballistic-asphalt";
const allow=()=>{const get=game.settings.get;game.settings.get=(scope,key)=>key===publicationSettingKey(BOOK)?true:get(scope,key);};
const forceDie=value=>{const BaseRoll=Roll;globalThis.Roll=class extends BaseRoll{async evaluate(){await super.evaluate();const m=/^(\d+)d6([+-]\d+)?$/.exec(this.formula);if(m){const dice=Array(Number(m[1])).fill(value);this.total=dice.reduce((a,b)=>a+b,0)+Number(m[2]??0);this.dice=[{results:dice.map(r=>({result:r,active:true}))}];}return this;}};};
const hazard=data=>({[ID]:{hazard:{checked:[],...data}}});
beforeEach(resetGameplay);

test("heavy mine dropper uses p. 15 text values (not slipped p. 204), carries military flag, and supports remote, dual, wide-trigger and proximity fuse loads",()=>{
  const hmd=PRESETS.heavyMine.system;
  assert.deepEqual(sourceOf(PRESETS.heavyMine),{publication:BOOK,page:15});
  assert.equal(militaryOf(PRESETS.heavyMine),true);
  assert.equal(presetListLabel(PRESETS.heavyMine),"Heavy mine dropper · Military · Catalog from Hell p. 15");
  assert.deepEqual([hmd.kind,hmd.cost,hmd.weight,hmd.spaces,hmd.durability.max,hmd.ammunition.max,hmd.ammoCost,hmd.ammoWeight,hmd.damage],
    ["heavyMine",1500,250,4,3,10,200,20,"3d6"]);
  assert.equal(hmd.cost+hmd.ammunition.max*hmd.ammoCost,3500,"loaded cost");
  assert.equal(hmd.weight+hmd.ammunition.max*hmd.ammoWeight,450,"loaded weight");

  assert.equal(PRESETS.remoteHeavyMine.system.mineTrigger,"remote");
  assert.equal(PRESETS.remoteHeavyMine.system.ammoCost,200);
  assert.equal(militaryOf(PRESETS.remoteHeavyMine),true);
  assert.equal(PRESETS.dualHeavyMine.system.mineTrigger,"dual");
  assert.equal(PRESETS.dualHeavyMine.system.ammoCost,400);
  assert.equal(militaryOf(PRESETS.dualHeavyMine),true);

  const spider=PRESETS.heavyMineWideTriggerMines.system;
  assert.deepEqual([spider.ammoCost,spider.ammoWeight,spider.damage,spider.fieldLoad],[300,20,"2d6+1","wideTrigger"]);
  assert.equal(militaryOf(PRESETS.heavyMineWideTriggerMines),true);
  assert.equal(zoneProximity("heavyMine","wideTrigger"),0.5);
  assert.equal(zoneProximity("heavyMine",""),0.25);

  const fused=PRESETS.heavyMineProximityFuse.system;
  assert.deepEqual([fused.proximityFuse,fused.ammoCost,fused.ammoWeight],[true,300,20]);
  assert.deepEqual(sourceOf(PRESETS.heavyMineProximityFuse),{publication:BOOK,page:38});
  assert.equal(militaryOf(PRESETS.heavyMineProximityFuse),true);

  assert.deepEqual(loadableRounds(hmd).map(roundName),["plain","wideTriggerMines","heavyMineProximityFuse"]);
});

test("pure zoneEffect matches CfH numbers for heavy mines, spider heavy mines, antipersonnel mines, chemical mines and incendiary spikes",()=>{
  // Heavy mines (p. 15)
  const heavyHit=zoneEffect("heavyMine",{roll:4});
  assert.deepEqual([heavyHit.underbodyDamage,heavyHit.tireDamage,heavyHit.burst,heavyHit.burstDamage,heavyHit.consumed],["3d6","2d6",true,"2d6",true]);
  const heavySpider=zoneEffect("heavyMine",{roll:2,adjacent:true,load:"wideTrigger"});
  assert.deepEqual([heavySpider.underbodyDamage,heavySpider.tireDamage,heavySpider.burst,heavySpider.burstDamage,heavySpider.consumed],["2d6+1","1d6+1",true,"1d6+1",true]);

  // Anti-pedestrian mines (p. 34)
  const apm=zoneEffect("mine",{roll:3,load:"antipersonnel"});
  assert.deepEqual([apm.underbodyDamage,apm.tireDamage,apm.burst,apm.burstDamage,apm.burstRiders,apm.consumed],["0","1d6",true,"2d6",true,true]);

  // Chemical mines (p. 35)
  assert.deepEqual([...CHEMICAL_MINE_LOADS],["smoke","paint","irritant","hotSmoke"]);
  for(const load of ["smoke","paint","irritant"]) {
    const chem=zoneEffect("mine",{roll:1,load});
    assert.deepEqual([chem.underbodyDamage,chem.tireDamage,chem.burst,chem.consumed,chem.painted],["0","0",false,true,load==="paint"],load);
    assert.deepEqual(chem.cloud,{kind:load},load);
  }

  // Incendiary tire spikes (p. 35)
  const inc=zoneEffect("spikes",{roll:4,load:"incendiary"});
  assert.deepEqual([inc.tireDamage,inc.tireHalf,inc.underbodyDamage,inc.consumed,inc.fireModifier,inc.burnDuration,inc.tireFire],["1d6-1",false,"0",true,2,2,true]);
  const incSolid=zoneEffect("spikes",{roll:4,load:"incendiary",solid:true});
  assert.equal(incSolid.tireHalf,false,"incendiary spikes do not halve against solid car tires");
  const incTruck=zoneEffect("spikes",{roll:4,load:"incendiary",solid:true,truck:true});
  assert.equal(incTruck.tireDamage,"0","solid truck tires stay immune to spikes");
  assert.ok(FIELD_LOADS.spikes.includes("incendiary"));
});

test("in play heavy mines deal 3d6 underbody, 2d6 tires and 2d6 to nearby pedestrians; remote heavy mines detonate by radio",async()=>{
  allow();
  const p=driver("Layer"),q=driver("Target"),w=driver("Bystander");
  w.system.pedestrian={pace:"stationary"};w.system.bodyArmor={value:20,max:20};
  const a=vehicle("Minelayer",p),b=vehicle("Victim",q);
  game.actors.push(p,q,w,a,b);
  a.system.design.body="van";a.system.design.chassis="extraHeavy";a.system.design.plant="car6";
  await command("preset",a,{preset:"remoteHeavyMine"});const layer=a.items.at(-1);
  const ta=token(a,500,500,0);
  // Victim drives over a contact heavy mine at (0, 300), pedestrian stands 0.5" away at (75, 315).
  const tb=token(b,0,400,0);token(w,75,315,0);canvas.scene=scene;
  roadDrawing({x:0,y:300,rotation:0,shape:{width:50,height:50},flags:hazard({kind:"heavyMine"})});
  await command("start");
  b.system.speed=10;b.system.armor.underbody.value=20;b.system.armor.underbody.max=20;
  forceDie(3);
  const moveReport=String(await command("move",b,{tokenUuid:tb.uuid,kind:"straight",distance:1}));
  assert.match(moveReport,/heavy mines: direct contact; trigger 1d6 \[3\] = 3, detonated/);
  assert.equal(b.system.armor.underbody.value,11,"3d6 at 3 each = 9 underbody damage");
  assert.equal(b.system.tires[0].value,3,"2d6 at 3 each = 6 damage on 9-DP tire");
  await command("next");
  assert.equal(w.system.bodyArmor.value,14,"2d6 at 3 each = 6 burst damage to pedestrian within 1 inch");

  // Lay a remote heavy mine and verify remoteMineFields lists it and remote detonation works.
  b.system.speed=0;
  await command("attack",a,{tokenUuid:ta.uuid,itemId:layer.id,person:p.id});
  const fields=remoteMineFields(a,game.settings.get(ID,"encounter"));
  assert.equal(fields.length,1);assert.match(fields[0].label,/Heavy mines, remote only/);
  await phases(5);
  const detReport=String(await command("detonateMines",a,{tokenUuid:ta.uuid,person:p.id,fieldId:fields[0].id}));
  assert.match(detReport,/set off the heavy mines field by remote control/);
  assert.equal(remoteMineFields(a,game.settings.get(ID,"encounter")).length,0);
});

test("in play antipersonnel mines are triggered by pedestrians on foot and deal 2d6 to pedestrians and exposed cycle riders, 1d6 to tires and 0 to underbody",async()=>{
  allow();
  const walker=driver("Walker"),rider=driver("Biker");
  walker.system.pedestrian={pace:"run"};walker.system.bodyArmor={value:20,max:20};
  rider.system.bodyArmor={value:20,max:20};
  const cycle=vehicle("Bike",rider);
  cycle.system.design={body:"cycleHeavy",chassis:"standard",suspension:"heavy",plant:"cycle4",tire:"standard",armorType:"plastic",wheels:2,budget:0};
  cycle.system.tires=[{corner:"front",value:9,max:9,missing:false},{corner:"rear",value:9,max:9,missing:false}];
  cycle.system.armor.underbody={value:10,max:10,metal:0,metalMax:0};
  game.actors.push(walker,rider,cycle);
  // Walker steps onto APM at (130, 425); cycle sits within 1" at (180, 400).
  token(walker,100,400,0);token(cycle,180,400,0);canvas.scene=scene;
  roadDrawing({x:130,y:425,rotation:0,shape:{width:50,height:50},flags:hazard({kind:"mine",load:"antipersonnel"})});
  await command("start");
  forceDie(3);
  const report=String(await command("movePedestrian",walker,{dx:1,dy:0}));
  assert.match(report,/triggered by Walker/);
  await command("finishPedestrianMove",walker,{});
  await command("next");
  assert.equal(walker.system.bodyArmor.value,14,"2d6 = 6 damage to pedestrian");
  assert.equal(rider.system.bodyArmor.value,14,"2d6 = 6 damage to exposed cycle rider");
  assert.equal(cycle.system.tires[0].value,6,"1d6 = 3 damage to cycle tire within 1 inch");
  assert.equal(cycle.system.armor.underbody.value,10,"0 damage to vehicle underbody");
  assert.equal(scene.drawings.length,0,"antipersonnel mine counter removed");
});

test("in play a pedestrian crossing an antipersonnel mine in multiple steps rolls only once per occupancy",async()=>{
  allow();
  const walker=driver("Walker");
  walker.system.pedestrian={pace:"run"};walker.system.bodyArmor={value:20,max:20};
  game.actors.push(walker);
  token(walker,100,400,0);canvas.scene=scene;
  // Mine sits at x=130..180, y=425..475; walker takes two 0.25" steps across it.
  roadDrawing({x:130,y:425,rotation:0,shape:{width:50,height:50},flags:hazard({kind:"mine",load:"antipersonnel"})});
  await command("start");
  let triggerRolls=0;
  const BaseRoll=Roll;
  globalThis.Roll=class extends BaseRoll{async evaluate(){await super.evaluate();if(this.formula==="1d6"){triggerRolls++;this.total=5;this.dice[0].results[0].result=5;}return this;}};
  const step1=String(await command("movePedestrian",walker,{dx:1,dy:0}));
  assert.match(step1,/antipersonnel mines.*no effect/);
  assert.equal(triggerRolls,1,"first contact rolls once");
  await command("finishPedestrianMove",walker,{});
  await command("next");
  const step2=String(await command("movePedestrian",walker,{dx:1,dy:0}));
  assert.doesNotMatch(step2,/antipersonnel mines/,"staying on the same counter does not re-roll");
  assert.equal(triggerRolls,1,"still only one roll for this crossing");
  // Exit the proximity area (x=2.00 -> 2.25, past 1.80 + 0.25) and immediately reverse back in: exit clears occupancy, so re-entry rolls again.
  await command("finishPedestrianMove",walker,{});await command("next");
  await command("movePedestrian",walker,{dx:1,dy:0});await command("finishPedestrianMove",walker,{});await command("next");
  const exitStep=String(await command("movePedestrian",walker,{dx:1,dy:0}));
  assert.doesNotMatch(exitStep,/antipersonnel mines/);
  assert.deepEqual(scene.drawings.at(0).getFlag(ID,"hazard").checked,[],"exiting proximity clears occupancy immediately");
  await command("finishPedestrianMove",walker,{});await command("next");
  const reenter=String(await command("movePedestrian",walker,{dx:-1,dy:0}));
  assert.match(reenter,/antipersonnel mines.*no effect/);
  assert.equal(triggerRolls,2,"re-entering after exit gets a fresh trigger roll");
});

test("in play an intervening vehicle shields an exposed cycle rider from an antipersonnel mine burst",async()=>{
  allow();
  const walker=driver("Walker"),rider=driver("Biker"),blockerPilot=driver("Blocker");
  walker.system.pedestrian={pace:"run"};walker.system.bodyArmor={value:20,max:20};
  rider.system.bodyArmor={value:20,max:20};
  const cycle=vehicle("Bike",rider),blocker=vehicle("ShieldCar",blockerPilot);
  cycle.system.design={body:"cycleHeavy",chassis:"standard",suspension:"heavy",plant:"cycle4",tire:"standard",armorType:"plastic",wheels:2,budget:0};
  cycle.system.tires=[{corner:"front",value:9,max:9,missing:false},{corner:"rear",value:9,max:9,missing:false}];
  game.actors.push(walker,rider,blockerPilot,cycle,blocker);
  // Mine centered at (1.55, 4.5); blocker car sits directly between mine and cycle (x=1.80..2.30, y=4.0..5.0); cycle at x=2.35..2.85, y=4.0..5.0 (within 1" of mine).
  token(walker,100,400,0);token(blocker,180,400,0);token(cycle,235,400,0);canvas.scene=scene;
  roadDrawing({x:130,y:425,rotation:0,shape:{width:50,height:50},flags:hazard({kind:"mine",load:"antipersonnel"})});
  await command("start");
  forceDie(3);
  await command("movePedestrian",walker,{dx:1,dy:0});
  await command("finishPedestrianMove",walker,{});
  await command("next");
  assert.equal(walker.system.bodyArmor.value,14,"walker still takes 2d6");
  assert.equal(rider.system.bodyArmor.value,20,"shielding vehicle protects exposed cycle rider from the mine burst");
});

test("in play chemical mines deal no damage, remove the mine counter, and create a 1 by 1 inch cloud of the matching chemical",async()=>{
  allow();
  // Verify catalogue prices: $25 + 2x chemical shot cost, 5 lb each.
  assert.deepEqual(
    ["mineSmokeMines","minePaintMines","mineTearGasMines"].map(k=>[PRESETS[k].system.ammoCost,PRESETS[k].system.ammoWeight]),
    [[45,5],[45,5],[125,5]]
  );
  // Paint mine triggered by vehicle: 0 damage, coats vehicle, places 1"x1" paint cloud.
  const p=driver("Pilot"),a=vehicle("Car",p);game.actors.push(p,a);
  const t=token(a,0,400,0);canvas.scene=scene;
  roadDrawing({x:0,y:300,rotation:0,shape:{width:50,height:50},flags:hazard({kind:"mine",load:"paint"})});
  await command("start");
  a.system.speed=10;forceDie(2);
  const report=String(await command("move",a,{tokenUuid:t.uuid,kind:"straight",distance:1}));
  assert.match(report,/1 by 1 inch paint cloud placed/);
  assert.match(report,/paint coating recorded/);
  assert.equal(a.system.armor.underbody.value,a.system.armor.underbody.max,"no underbody damage");
  assert.equal(a.system.tires[0].value,a.system.tires[0].max,"no tire damage");
  assert.equal(a.system.turnState.paintedUntil,4,"paint coating lasts 3 turns");
  assert.equal(scene.drawings.length,1);
  const cloud=scene.drawings.at(0);
  assert.deepEqual([cloud.shape.width,cloud.shape.height,cloud.getFlag(ID,"hazard").kind],[100,100,"paint"]);

  // Tear gas mine triggered by vehicle: spawns 1"x1" irritant cloud.
  resetGameplay();allow();
  const p2=driver("Pilot2"),a2=vehicle("Car2",p2);game.actors.push(p2,a2);
  const t2=token(a2,0,400,0);canvas.scene=scene;
  roadDrawing({x:0,y:300,rotation:0,shape:{width:50,height:50},flags:hazard({kind:"mine",load:"irritant"})});
  await command("start");
  a2.system.speed=10;forceDie(2);
  const report2=String(await command("move",a2,{tokenUuid:t2.uuid,kind:"straight",distance:1}));
  assert.match(report2,/1 by 1 inch tear gas cloud placed/);
  assert.equal(scene.drawings.at(0).getFlag(ID,"hazard").kind,"irritant");
});

test("in play incendiary tire spikes detonate like mines, deal 1d6-1 to all tires, remove counter, and apply fire modifier 2 for 2 turns unless tires are fireproof",async()=>{
  allow();
  const sp=PRESETS.spikesIncendiarySpikes.system;
  assert.deepEqual([sp.ammoCost,sp.ammoWeight,sp.damage,sp.fieldLoad],[50,5,"1d6-1","incendiary"]);
  assert.equal(sp.cost+sp.ammunition.max*sp.ammoCost,600,"loaded dropper $600");
  assert.equal(sp.weight+sp.ammunition.max*sp.ammoWeight,75,"loaded dropper 75 lb");

  const runOver=async(tireFireproof,armorType="plastic")=>{
    resetGameplay();allow();
    const p=driver("Pilot"),a=vehicle("Runner",p);Object.assign(a.system.design,{tireFireproof,armorType});
    game.actors.push(p,a);const t=token(a,0,400,0);canvas.scene=scene;
    roadDrawing({x:0,y:300,rotation:0,shape:{width:50,height:50},flags:hazard({kind:"spikes",load:"incendiary"})});
    await command("start");
    a.system.speed=10;forceDie(3);
    const report=String(await command("move",a,{tokenUuid:t.uuid,kind:"straight",distance:1}));
    return {a,report};
  };
  const normal=await runOver(false);
  assert.match(normal.report,/incendiary spikes fire modifier \+2 through turn 3/);
  assert.equal(normal.a.system.tires[0].value,7,"1d6-1 at 3 = 2 damage to 9-DP tire");
  assert.deepEqual(normal.a.system.turnState.fireEffects,[{modifier:2,expires:3}]);
  assert.equal(scene.drawings.length,0,"incendiary spike counter removed on detonation");
  // End turn 1 with a 2d6 fire roll of 2 (<= modifier 2): vehicle catches fire from the incendiary spike modifier!
  normal.a.system.speed=0;
  forceDie(1);
  await phases(5);
  assert.equal(normal.a.system.burning,true,"incendiary spike fire modifier ignites vehicle at turn end");

  const proof=await runOver(true);
  assert.match(proof.report,/fireproof tires stop fire from incendiary spikes/);
  assert.equal(proof.a.system.tires[0].value,7,"tires still take 1d6-1 physical damage");
  assert.deepEqual(proof.a.system.turnState.fireEffects??[],[],"no fire effect on fireproof tires");
  // Fireproof armor over ordinary tires: the tires burn and the vehicle does not (Classic pp. 31, 48-49).
  const armored=await runOver(false,"fireproof");
  assert.match(armored.report,/fire modifier \+2 on the damaged tires through turn 3/);
  armored.a.system.speed=0;forceDie(1);await phases(5);
  assert.equal(armored.a.system.burning,false);
  assert.ok(armored.a.system.tires.every(tire=>tire.burning&&tire.value===6));
});
