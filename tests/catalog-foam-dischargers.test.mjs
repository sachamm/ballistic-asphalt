// SPDX-License-Identifier: GPL-3.0-only
// Catalog from Hell (1992): foam rockets (pp. 31-32) and chaff/fake/foam/hot-smoke/sand dischargers (p. 54). Issue #27 Pack V2.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {PRESETS} from "../module/data/equipment.mjs";
import {FOAM_KIND,FOAM_SIZES,FOAM_MAX_THRESHOLD,foamSizeForDice,foamFieldSize,isFoamRocket,isFakeDischarger,foamExtinguishThreshold,foamExtinguishRoll} from "../module/rules/foam-and-dischargers.mjs";
import {isDischarger,dischargerErrors} from "../module/rules/dischargers.mjs";
import {droppedFieldSize,weaponType} from "../module/rules/equipment.mjs";
import {weaponDeclarationClass} from "../module/rules/weapon-declaration.mjs";
import {eligiblePedestrianDischargers} from "../module/rules/pedestrian-dischargers.mjs";
import {isHotSmokeField} from "../module/rules/sand-and-hot-smoke.mjs";
import {militaryOf,publicationSettingKey,sourceOf} from "../module/rules/publications.mjs";
import {resetGameplay,scene,driver,vehicle,token,command,roadDrawing,phases,saved} from "./support/gameplay-fixture.mjs";

const HELL="catalog-from-hell-1992",COMP="compendium-2e-1990",ID="ballistic-asphalt";
const allow=()=>{const get=game.settings.get;game.settings.get=(scope,key)=>[publicationSettingKey(HELL),publicationSettingKey(COMP)].includes(key)?true:get(scope,key);};
const hazard=data=>({[ID]:{hazard:{checked:[],...data}}});
const fixedDice=(d6,d2=12)=>{globalThis.Roll=class{constructor(formula){this.formula=formula;}async evaluate(){this.total=this.formula==="2d6"?d2:/^\d+$/.test(this.formula)?Number(this.formula):this.formula==="1d6"?d6:1;this.dice=/d/.test(this.formula)?[{results:[{result:this.total,active:true}]}]:[];return this;}};};
beforeEach(resetGameplay);

test("foam rocket rules and presets match CfH pp. 31-32 pricing, counter sizes, and cumulative extinguish cap",()=>{
  assert.equal(foamSizeForDice(1),"small");
  assert.equal(foamSizeForDice(2),"medium");
  assert.equal(foamSizeForDice(3),"large");
  assert.equal(foamSizeForDice(9),"large");
  assert.deepEqual([foamExtinguishThreshold(0),foamExtinguishThreshold(1),foamExtinguishThreshold(4),foamExtinguishThreshold(9)],[1,2,5,FOAM_MAX_THRESHOLD]);
  assert.equal(foamExtinguishRoll({roll:1,priorHits:0}).extinguished,true);
  assert.equal(foamExtinguishRoll({roll:2,priorHits:0}).extinguished,false);
  assert.equal(foamExtinguishRoll({roll:2,priorHits:1}).extinguished,true);
  assert.equal(foamExtinguishRoll({roll:6,priorHits:10}).extinguished,false,"cap is 1-5 on 1d6");

  const expected={
    miniRocketFoamRocket:["small",25,0],
    lightRocketFoamRocket:["small",37.5,0],
    rocketPodFoamRocket:["small",225,0],
    microLauncherFoamRocket:["small",750,10],
    variablePodFoamRocket:["small",2000,17.5],
    mediumRocketFoamRocket:["medium",70,0],
    launcherFoamRocket:["medium",1000,17.5],
    rocketFoamRocket:["large",100,0],
    superRocketFoamRocket:["large",7500,0],
    wireMissileFoamRocket:["large",1000,0],
    radarMissileFoamRocket:["large",1500,0]
  };
  for(const [key,[size,cost,ammoCost]] of Object.entries(expected)) {
    const p=PRESETS[key],d=p.system;
    assert.deepEqual(sourceOf(p),{publication:HELL,page:31},key);
    assert.equal(isFoamRocket(d),true,key);
    assert.deepEqual([d.foamSize,foamFieldSize(d),d.cost,d.ammoCost,d.damage,d.burst],[size,FOAM_SIZES[size],cost,ammoCost,"0",false],key);
  }
  assert.equal(militaryOf(PRESETS.superRocketFoamRocket),true,"super rocket foam retains military flag");
  assert.notEqual(weaponType(PRESETS.miniRocketFoamRocket.system),weaponType(PRESETS.miniRocketTraining.system),"foam rocket stays distinct from training rocket");
});

test("Catalog from Hell p. 54 dischargers carry printed stats, sizes, declarations and pedestrian eligibility",()=>{
  const rows={
    chaffDischarger:[50,"chaff",{length:1,width:0.5},"droppedSolid"],
    fakeDischarger:[5,"fakeDischarger",{length:1,width:0.5},"droppedSolid"],
    foamDischarger:[25,"foam",{length:0.5,width:0.5},"droppedLiquid"],
    hotSmokeDischarger:[65,"smoke",{length:1,width:0.5},"droppedGas"],
    sandDischarger:[25,"sand",{length:1,width:0.5},"droppedSolid"]
  };
  const pedEligible=eligiblePedestrianDischargers();
  for(const [key,[cost,kind,size,decl]] of Object.entries(rows)) {
    const p=PRESETS[key],d=p.system;
    assert.deepEqual(sourceOf(p),{publication:HELL,page:54},key);
    assert.deepEqual([d.cost,d.weight,d.spaces,d.ammunition.max,d.discharger,d.disposable,d.kind],[cost,5,0,1,true,true,kind],key);
    assert.equal(isDischarger(d),true,key);
    assert.deepEqual(droppedFieldSize(d),size,key);
    assert.equal(weaponDeclarationClass(d),decl,key);
    if(key==="fakeDischarger")assert.equal(pedEligible.includes(key),false,"fake discharger excluded from pedestrian mount");
    else assert.equal(pedEligible.includes(key),true,`${key} eligible for pedestrian mount`);
  }
  assert.equal(isFakeDischarger(PRESETS.fakeDischarger.system),true);
  assert.equal(PRESETS.hotSmokeDischarger.system.fieldLoad,"hotSmoke");
  assert.deepEqual(dischargerErrors([PRESETS.fakeDischarger.system,PRESETS.foamDischarger.system],"midsize"),["The rear holds 1 discharger; 2 are mounted there."],"fake discharger occupies a facing slot");
});

test("in play foam rockets blind vehicles like paint, leave persistent sized counters, and accumulate fire extinguish chances",async()=>{
  allow();
  const p=driver("Gunner"),q=driver("Target"),a=vehicle("Shooter",p),b=vehicle("Burner",q);
  game.actors.push(p,q,a,b);
  a.system.design={body:"van",chassis:"extraHeavy",suspension:"heavy",plant:"car6",tire:"standard",armorType:"plastic",wheels:6,budget:0};
  await a.createEmbeddedDocuments("Item",[structuredClone(PRESETS.launcherFoamRocket),structuredClone(PRESETS.rocketFoamRocket)]);
  const [launcher,hr]=a.items.contents;
  const src=token(a,400,1200,0),tgt=token(b,400,800,180);canvas.scene=scene;
  b.system.burning=true;
  await command("start");

  // 1st foam rocket (2d launcher -> 1"x1" counter) hits burning vehicle: rolls 2 vs 1-1 (burns on), blinds windows through turn 4.
  fixedDice(2,12);
  const hit1=String(await command("attack",a,{itemId:launcher.id,tokenUuid:src.uuid,targetUuid:tgt.uuid,person:p.id,side:"front"}));
  assert.match(hit1,/1 by 1 inch foam counter placed/);
  assert.match(hit1,/windows foamed through turn 4/);
  assert.match(hit1,/1–1 \(burns on\)/);
  const counter1=scene.drawings.at(-1);
  assert.deepEqual([counter1.shape.width,counter1.shape.height,counter1.getFlag(ID,"hazard").kind],[100,100,FOAM_KIND]);
  await command("next");
  assert.equal(b.system.burning,true,"first roll of 2 did not extinguish");
  assert.equal(b.system.turnState.paintedUntil,4,"paint-cloud blinding applied for 3 turns");
  assert.equal(b.system.armor.front.value,20,"foam rocket deals no armor damage");
  assert.equal(saved.foamHits[b.uuid],1,"first hit recorded for cumulative bonus");
  await phases(4);

  // 2nd foam rocket (3d heavy rocket -> 1"x2" counter) rolls 2 vs 1-2 -> extinguishes fire!
  fixedDice(2,12);
  const hit2=String(await command("attack",a,{itemId:hr.id,tokenUuid:src.uuid,targetUuid:tgt.uuid,person:p.id,side:"front"}));
  assert.match(hit2,/1 by 2 inch foam counter placed/);
  assert.match(hit2,/1–2 \(out\)/);
  const counter2=scene.drawings.at(-1);
  assert.deepEqual([counter2.shape.width,counter2.shape.height],[100,200]);
  await phases(5);
  assert.equal(b.system.burning,false,"second foam hit extinguished fire on a 2");
  // Foam counters remain in place once created (p. 32).
  assert.equal(scene.drawings.length,2,"foam counters persist after turns pass");
});

test("in play ground-aimed foam rocket extinguishes burning oil, and paint-proof windshield prevents foam blinding",async()=>{
  allow();
  const p=driver("Gunner"),q=driver("Target"),a=vehicle("Shooter",p),b=vehicle("Shielded",q);
  game.actors.push(p,q,a,b);
  await b.createEmbeddedDocuments("Item",[structuredClone(PRESETS.paintWindshield)]);
  await a.createEmbeddedDocuments("Item",[structuredClone(PRESETS.microLauncherFoamRocket)]);
  const mml=a.items.at(-1);
  const src=token(a,400,1200,0),tgt=token(b,400,800,180);canvas.scene=scene;
  // Place burning oil within the 1"x0.5" car's ±26.565° front diagonal arc (issue #839).
  const burn=roadDrawing({x:300,y:900,rotation:0,shape:{width:50,height:50},flags:hazard({kind:"burningOil",sourceKind:"burningOil",ignites:0,burnsOut:25,expiresPhase:325})});
  await command("start");

  // Direct hit on vehicle with paint-proof windshield: no blinding.
  fixedDice(1,12);
  const shieldReport=String(await command("attack",a,{itemId:mml.id,tokenUuid:src.uuid,targetUuid:tgt.uuid,person:p.id,side:"front"}));
  assert.match(shieldReport,/0\.5 by 0\.5 inch foam counter placed/);
  assert.match(shieldReport,/paint-proof windshield prevents blinding/);
  await phases(5);
  assert.equal(b.system.turnState.paintedUntil??0,0);

  // Ground-aimed foam rocket onto burning oil at (3.25, 9.25): rolls 1 -> extinguishes burning oil!
  fixedDice(1,12);
  const gndReport=String(await command("attack",a,{itemId:mml.id,tokenUuid:src.uuid,person:p.id,targetType:"ground",groundX:3.25,groundY:9.25}));
  assert.match(gndReport,/0\.5 by 0\.5 inch foam counter placed/);
  assert.match(gndReport,/Foam extinguished burning oil/);
  assert.ok(burn.getFlag(ID,"hazard").burnsOut<=10,"burning oil extinguished immediately");
});

test("in play CfH p. 54 dischargers lay chaff, foam, hot smoke, and sand counters while fake discharger has no effect",async()=>{
  allow();
  const p=driver("Pilot"),q=driver("Target"),a=vehicle("Car",p),b=vehicle("Foe",q);
  game.actors.push(p,q,a,b);
  a.system.design={body:"van",chassis:"extraHeavy",suspension:"heavy",plant:"car6",tire:"standard",armorType:"plastic",wheels:6,budget:0};
  await a.createEmbeddedDocuments("Item",[{...structuredClone(PRESETS.infraredLaser),system:{...structuredClone(PRESETS.infraredLaser.system),mount:"rear"}}]);
  const irLaser=a.items.at(-1);
  await command("build",a);
  await a.createEmbeddedDocuments("Item",[
    structuredClone(PRESETS.chaffDischarger),
    structuredClone(PRESETS.fakeDischarger),
    structuredClone(PRESETS.hotSmokeDischarger),
    structuredClone(PRESETS.sandDischarger),
    {...structuredClone(PRESETS.foamDischarger),system:{...structuredClone(PRESETS.foamDischarger.system),mount:"top"}}
  ]);
  const chaff=a.items.find(i=>i.system.kind==="chaff");
  const fake=a.items.find(i=>i.system.kind==="fakeDischarger");
  const hotSmoke=a.items.find(i=>i.system.kind==="smoke");
  const sand=a.items.find(i=>i.system.kind==="sand");
  const foamTop=a.items.find(i=>i.system.kind==="foam");
  const ta=token(a,400,800,0),tb=token(b,400,1200,0);canvas.scene=scene;
  await command("start");

  // Fake discharger: spends shot, places no drawing, reports no effect.
  const fakeRep=String(await command("attack",a,{itemId:fake.id,tokenUuid:ta.uuid,person:p.id}));
  assert.match(fakeRep,/fake discharger has no effect/);
  assert.equal(fake.system.ammunition.value,0);
  assert.equal(scene.drawings.length,0);
  await phases(5);

  // Top-mounted foam discharger: lays 1/2"x1/2" foam counter and puts out firing vehicle's fire on a 1.
  a.system.burning=true;
  fixedDice(1,12);
  const foamRep=String(await command("attack",a,{itemId:foamTop.id,tokenUuid:ta.uuid,person:p.id}));
  assert.match(foamRep,/placed foam field/);
  assert.match(foamRep,/fire put out/);
  const foamDraw=scene.drawings.at(-1);
  assert.deepEqual([foamDraw.shape.width,foamDraw.shape.height,foamDraw.getFlag(ID,"hazard").kind],[50,50,FOAM_KIND]);
  await phases(5);
  assert.equal(a.system.burning,false,"top-mounted foam discharger extinguished own vehicle fire");

  // Rear chaff discharger: lays 1/2"x1" chaff cloud behind vehicle.
  const chaffRep=String(await command("attack",a,{itemId:chaff.id,tokenUuid:ta.uuid,person:p.id}));
  assert.match(chaffRep,/placed chaff field/);
  const chaffDraw=scene.drawings.at(-1);
  assert.deepEqual([chaffDraw.shape.width,chaffDraw.shape.height,chaffDraw.getFlag(ID,"hazard").kind],[50,100,"chaff"]);
  await phases(5);

  // Rear sand discharger: lays 1/2"x1" sand counter behind vehicle.
  const sandRep=String(await command("attack",a,{itemId:sand.id,tokenUuid:ta.uuid,person:p.id}));
  assert.match(sandRep,/placed sand field/);
  const sandDraw=scene.drawings.at(-1);
  assert.deepEqual([sandDraw.shape.width,sandDraw.shape.height,sandDraw.getFlag(ID,"hazard").kind],[50,100,"sand"]);
  await phases(5);

  // Rear hot smoke discharger: lays 1/2"x1" hot smoke cloud behind vehicle that blocks IR lasers.
  const hsRep=String(await command("attack",a,{itemId:hotSmoke.id,tokenUuid:ta.uuid,person:p.id}));
  assert.match(hsRep,/placed hot smoke field/);
  const hsDraw=scene.drawings.at(-1);
  assert.deepEqual([hsDraw.shape.width,hsDraw.shape.height],[50,100]);
  assert.equal(isHotSmokeField(hsDraw.getFlag(ID,"hazard")),true);
  await phases(5);

  // Point rear IR laser from Car to Foe (behind Car at y=1200) through the rear hot smoke cloud: blocked!
  await assert.rejects(command("attack",a,{itemId:irLaser.id,tokenUuid:ta.uuid,targetUuid:tb.uuid,person:p.id,side:"front"}),/Hot smoke blocks this infrared laser/);
});

test("in play pedestrian-mounted foam and sand dischargers extinguish burning oil and negate oil",async()=>{
  allow();
  const p=driver("Sapper"),q=driver("Pilot"),c=vehicle("Car",q);
  p.system.pedestrian={pace:"stationary"};
  game.actors.push(p,q,c);
  const tp=token(p,400,800,0);tp.width=0.25;tp.height=0.25;
  const tc=token(c,400,900,0);canvas.scene=scene;
  // Place burning oil right at sapper's spot (4.125, 8.125) and give sapper detonator + plunger + wire + pedestrian foam & sand dischargers.
  const burn=roadDrawing({x:387.5,y:787.5,rotation:0,shape:{width:50,height:50},flags:hazard({kind:"burningOil",sourceKind:"burningOil",ignites:0,burnsOut:25,expiresPhase:325})});
  for(const pr of ["detonator","detonator","plunger","contactWire"])await command("setupPersonal",p,{preset:pr});
  await command("setupPedestrianDischarger",p,{preset:"foamDischarger",initialMode:"carried"});
  const pedFoam=p.items.at(-1);
  await command("changePedestrianDischarger",p,{itemId:pedFoam.id,mode:"laidDown",trigger:"wired",wireLength:10});
  await command("setupPedestrianDischarger",p,{preset:"sandDischarger",initialMode:"carried"});
  const pedSand=p.items.at(-1);
  await command("changePedestrianDischarger",p,{itemId:pedSand.id,mode:"laidDown",trigger:"wired",wireLength:10});
  await command("start");

  fixedDice(1,12);
  const foamRep=String(await command("triggerPedestrianDischarger",p,{itemId:pedFoam.id,tokenUuid:tp.uuid}));
  assert.match(foamRep,/foam field placed/);
  assert.match(foamRep,/Foam extinguished burning oil/);
  assert.ok(burn.getFlag(ID,"hazard").burnsOut<=5,"pedestrian foam discharger extinguished burning oil");

  // Place a fresh burning oil patch at sapper's spot, advance turn, and trigger pedestrian sand discharger.
  await phases(5);
  const burn2=roadDrawing({x:387.5,y:787.5,rotation:0,shape:{width:50,height:50},flags:hazard({kind:"burningOil",sourceKind:"burningOil",ignites:0,burnsOut:40,expiresPhase:340})});
  const sandRep=String(await command("triggerPedestrianDischarger",p,{itemId:pedSand.id,tokenUuid:tp.uuid}));
  assert.match(sandRep,/sand field placed/);
  assert.deepEqual(burn2.getFlag(ID,"hazard").dry,[],"pedestrian sand discharger extinguished covered burning oil");
});

test("in play cumulative foam hits reset after non-foam extinguish, rear foam discharger skips self, and driving across foam causes no hazard",async()=>{
  allow();
  const p=driver("Gunner"),q=driver("Target"),a=vehicle("Shooter",p),b=vehicle("Victim",q);
  game.actors.push(p,q,a,b);
  await a.createEmbeddedDocuments("Item",[structuredClone(PRESETS.launcherFoamRocket)]);
  const launcher=a.items.at(-1);
  await b.createEmbeddedDocuments("Item",[structuredClone(PRESETS.foamDischarger),structuredClone(PRESETS.extinguisher)]);
  const rearFoam=b.items.find(i=>i.system.kind==="foam");
  const src=token(a,400,1200,0),tgt=token(b,400,800,0);canvas.scene=scene;
  b.system.burning=true;
  await command("start");

  // 1st foam rocket misses extinguish roll (roll 2 vs 1-1) -> foamHits becomes 1.
  fixedDice(2,12);
  await command("attack",a,{itemId:launcher.id,tokenUuid:src.uuid,targetUuid:tgt.uuid,person:p.id,side:"rear"});
  await command("next");
  assert.equal(saved.foamHits[b.uuid],1);

  // Rear-mounted foam discharger on Victim skips firing vehicle (p. 54): rolls nothing on Victim.
  fixedDice(1,12);
  const rearRep=String(await command("attack",b,{itemId:rearFoam.id,tokenUuid:tgt.uuid,person:q.id}));
  assert.match(rearRep,/placed foam field/);
  assert.doesNotMatch(rearRep,/fire put out/);

  // Onboard extinguisher puts fire out at turn end (roll 1 <= 3), which resets foamHits.
  fixedDice(1,12);
  await phases(4);
  assert.equal(b.system.burning,false,"onboard extinguisher put out the fire");
  assert.equal(saved.foamHits[b.uuid],undefined,"foamHits cleared after non-foam extinguish");

  // Vehicle reignites later: next foam hit starts back at 1-1 (roll 2 fails).
  b.system.burning=true;
  fixedDice(2,12);
  const reigniteRep=String(await command("attack",a,{itemId:launcher.id,tokenUuid:src.uuid,targetUuid:tgt.uuid,person:p.id,side:"rear"}));
  assert.match(reigniteRep,/1–1 \(burns on\)/,"new fire starts back at threshold 1");

  // Driving through a persistent foam counter succeeds with no hazard or error.
  await phases(5);
  b.system.speed=10;
  const driveRep=String(await command("move",b,{tokenUuid:tgt.uuid,kind:"straight",distance:1}));
  assert.doesNotMatch(driveRep,/hazard|oil|ice|mine/i);
});

test("in play a linked volley of foam launchers accumulates extinguish thresholds within one volley",async()=>{
  allow();
  const p=driver("Gunner"),q=driver("Target"),a=vehicle("LinkedShooter",p),b=vehicle("Burner",q);
  game.actors.push(p,q,a,b);
  a.system.design={body:"van",chassis:"extraHeavy",suspension:"heavy",plant:"car6",tire:"standard",armorType:"plastic",wheels:6,budget:0};
  await a.createEmbeddedDocuments("Item",[
    {...structuredClone(PRESETS.launcherFoamRocket),name:"Foam RL 1"},
    {...structuredClone(PRESETS.launcherFoamRocket),name:"Foam RL 2"}
  ]);
  const [rl1,rl2]=a.items.contents;
  await a.createEmbeddedDocuments("Item",[{name:"Link",type:"component",system:{kind:"weaponLink",cost:50,weight:0,spaces:0,durability:{value:1,max:1},linkMembers:[rl1.id,rl2.id]}}]);
  const link=a.items.find(i=>i.system.kind==="weaponLink");
  const src=token(a,400,1200,0),tgt=token(b,400,800,180);canvas.scene=scene;
  b.system.burning=true;
  await command("start");

  // Linked volley where both rockets roll 3 on 1d6: 1st checks 1-1 (burns on), 2nd checks 1-2 (burns on), saved count is 2!
  fixedDice(3,12);
  const volley1=String(await command("attack",a,{itemId:link.id,tokenUuid:src.uuid,targetUuid:tgt.uuid,person:p.id,side:"front"}));
  assert.match(volley1,/1–1 \(burns on\)/);
  assert.match(volley1,/1–2 \(burns on\)/);
  assert.equal(saved.foamHits[b.uuid],2,"both linked foam hits accumulate in one volley");

  // Next turn linked volley with roll 4: 1st checks 1-3 (burns on), 2nd checks 1-4 (out)!
  await phases(5);
  fixedDice(4,12);
  const volley2=String(await command("attack",a,{itemId:link.id,tokenUuid:src.uuid,targetUuid:tgt.uuid,person:p.id,side:"front"}));
  assert.match(volley2,/1–3 \(burns on\)/);
  assert.match(volley2,/1–4 \(out\)/);
  await command("next");
  assert.equal(b.system.burning,false);
  assert.equal(saved.foamHits[b.uuid],undefined);
});
