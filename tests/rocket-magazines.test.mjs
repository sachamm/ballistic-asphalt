// SPDX-License-Identifier: GPL-3.0-only
// Rocket magazines (Compendium 1990, p. 84; issue #27 step 8). Numbers were read from the page image.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {PRESETS} from "../module/data/equipment.mjs";
import {construction} from "../module/rules/construction.mjs";
import {extraMagazine} from "../module/rules/ammunition.mjs";
import {fitMagazineHardware,MAGAZINE_HARDWARE} from "../module/rules/purchases.mjs";
import {platformRocket} from "../module/rules/turrets.mjs";
import {canBeGuided} from "../module/rules/laser-guidance.mjs";
import {ITEM_STAT_FIELDS} from "../module/rules/record-locks.mjs";
import {publicationSettingKey} from "../module/rules/publications.mjs";
import {fundsBalance} from "../module/rules/funds-ledger.mjs";
import {auditEquipmentPresets} from "../module/rules/equipment-gating.mjs";
import {resetGameplay,scene,driver,vehicle,token,command} from "./support/gameplay-fixture.mjs";

const BOOK="compendium-2e-1990";
const allow=()=>{const get=game.settings.get;game.settings.get=(scope,key)=>key===publicationSettingKey(BOOK)?true:get(scope,key);};
beforeEach(resetGameplay);
const part=key=>({type:PRESETS[key].type,system:structuredClone(PRESETS[key].system)});
const onTop=key=>{const item=part(key);item.system.mount="turret";return item;};
const ROCKETS=["rocket","mediumRocket","lightRocket","miniRocket"];

test("a magazine is $50 and 15 lb a space and holds its spaces of one kind of single rocket",()=>{
  // Rockets to a space: one heavy, one medium, two light, three compact.
  const perSpace={rocket:1,mediumRocket:1,lightRocket:2,miniRocket:3};
  for(const key of ROCKETS)for(const size of [1,2,3]) {
    const preset=PRESETS[`${key}Magazine${size}`],data=preset.system,single=PRESETS[key].system;
    assert.deepEqual([data.cost,data.weight,data.spaces,data.ammunition.max,data.ammunition.value],[50*size,15*size,size,perSpace[key]*size,perSpace[key]*size],preset.name);
    assert.deepEqual([data.toHit,data.damage,data.ammoCost,data.ammoWeight,data.burstRadius],[single.toHit,single.damage,single.cost,single.weight,single.burstRadius],preset.name);
    assert.deepEqual([data.rocketMagazine,data.repairClass,data.explosive,data.burst,data.disposable??false],[true,"rocket",true,true,false],preset.name);
    // It is lost when one rocket in it is.
    assert.equal(data.durability.max,single.durability.max,preset.name);
    assert.deepEqual(preset.flags["ballistic-asphalt"].source,{publication:BOOK,page:84});
  }
  assert.ok(ITEM_STAT_FIELDS.includes("rocketMagazine"));
  assert.equal(new Set(ROCKETS.flatMap(key=>[1,2,3].map(size=>PRESETS[`${key}Magazine${size}`].name))).size,12);
});

test("a design pays for the magazine and its rockets and gives it its spaces",()=>{
  const bare=construction({body:"midsize",items:[]});
  for(const [key,cost,weight,spaces] of [["rocketMagazine2",100+2*200,30+2*100,2],["miniRocketMagazine3",150+9*50,45+9*20,3],["lightRocketMagazine1",50+2*75,15+2*25,1]]) {
    const built=construction({body:"midsize",items:[part(key)]});
    assert.deepEqual(built.errors,[],key);
    assert.deepEqual([built.cost-bare.cost,built.weight-bare.weight,built.usedSpaces-bare.usedSpaces],[cost,weight,spaces],key);
  }
});

test("a magazine can feed a turret but not a rocket platform",()=>{
  assert.deepEqual(construction({body:"midsize",items:[part("turret2"),onTop("mediumRocketMagazine2")]}).errors,[]);
  assert.equal(platformRocket(part("mediumRocketMagazine2")),false);
  assert.ok(construction({body:"midsize",items:[part("rocketPlatform2"),onTop("mediumRocketMagazine2")]}).errors.includes("A rocket platform holds only rockets that are fired once."));
});

test("a magazine takes no extra ammunition magazine or magazine hardware; its rockets can be guided",()=>{
  const data=part("lightRocketMagazine2").system;
  assert.throws(()=>extraMagazine(data,"spare"),/cannot use an extra ammunition magazine/);
  assert.throws(()=>fitMagazineHardware({type:"weapon",system:data},Object.keys(MAGAZINE_HARDWARE)[0],"spare"),/does not support magazine hardware/);
  assert.equal(canBeGuided(part("lightRocketMagazine2")),true);
});

const dice=(...twos)=>{let next=0;globalThis.Roll=class{constructor(formula){this.formula=formula;}async evaluate(){this.total=this.formula==="2d6"?twos[Math.min(next++,twos.length-1)]:/^\d+$/.test(this.formula)?Number(this.formula):3;this.dice=/d/.test(this.formula)?[{results:[{result:this.total,active:true}]}]:[];return this;}};};
const turn=async()=>{for(let i=0;i<5;i++)await command("next");};
const added=async(actor,preset)=>{await command("preset",actor,{preset});return actor.items.at(-1);};

test("in play a magazine fires one rocket a turn and earns sustained fire on the same target",async()=>{
  const p=driver("Gunner"),q=driver("Target pilot"),a=vehicle("Shooter",p),b=vehicle("Target",q);game.actors.push(p,q,a,b);allow();
  const magazine=await added(a,"mediumRocketMagazine3");
  const source=token(a,400,1200,0),target=token(b,400,800,180);canvas.scene=scene;await command("start");
  const fire=async()=>String(await command("attack",a,{itemId:magazine.id,tokenUuid:source.uuid,targetUuid:target.uuid,person:p.id,side:"front",modifier:0}));
  dice(2);
  const first=await fire();
  assert.equal(magazine.system.ammunition.value,2);
  assert.equal(magazine.system.sustained,1);
  await assert.rejects(fire(),/already|fired|this turn/i);
  await turn();
  const second=await fire();
  assert.equal(magazine.system.ammunition.value,1);
  assert.match(second,/sustained["']?:\s*1|sustained 1|sustained: 1/);
  assert.doesNotMatch(first,/sustained["']?:\s*1|sustained 1|sustained: 1/);
});

test("in play the book must be allowed to add a magazine",async()=>{
  const p=driver("Gunner"),a=vehicle("Shooter",p);game.actors.push(p,a);
  await assert.rejects(command("preset",a,{preset:"rocketMagazine1"}),/Compendium|publication|not allowed|enabled/i);
});

test("in play a magazine is reloaded rocket by rocket, a one-rocket magazine too",async()=>{
  const person=driver("Mechanic"),car=vehicle("Car",person);person.system.mechanic=3;game.actors.push(person,car);allow();
  const magazine=await added(car,"rocketMagazine1"),other=await added(car,"lightRocketMagazine2");
  magazine.system.ammunition.value=0;other.system.ammunition.value=1;
  car.system.service={funds:1000,minutes:0,log:[],salvaged:[]};
  await command("service",car,{operation:"reload",target:magazine.id,person:person.id,tools:"basic"});
  assert.equal(magazine.system.ammunition.value,1);
  assert.equal(fundsBalance(car.system.service),800);
  await command("service",car,{operation:"reload",target:other.id,person:person.id,tools:"basic"});
  assert.equal(other.system.ammunition.value,4);
  assert.equal(fundsBalance(car.system.service),800-3*75);
});

test("in play a magazine refuses an extra magazine and a selector",async()=>{
  const p=driver("Gunner"),a=vehicle("Shooter",p);game.actors.push(p,a);allow();
  const magazine=await added(a,"lightRocketMagazine2");
  for(const operation of ["add","selector"])await assert.rejects(command("magazine",a,{itemId:magazine.id,operation}),/does not support magazine hardware/);
  assert.deepEqual(magazine.system.magazines??[],[]);
});

test("a magazine holds any one single rocket: the special warheads, the guided missiles and the large rocket",()=>{
  const LOADS=["ArmorPiercing","IncendiaryWarhead","Training","SmokeRocket","TearGasRocket"];
  const keys=[...ROCKETS.flatMap(key=>LOADS.map(load=>key+load)),"radarMissile","wireMissile","plantShortRocket","superRocket"];
  for(const key of keys)for(const size of [1,2,3]) {
    const preset=PRESETS[`${key}Magazine${size}`],single=PRESETS[key],{cost,weight,spaces,ammunition,ammoCost,ammoWeight,rocketMagazine,...own}=preset.system;
    assert.deepEqual([cost,weight,spaces,rocketMagazine,own.disposable],[50*size,15*size,size,true,undefined],preset.name);
    assert.deepEqual([ammunition.max,ammoCost,ammoWeight],[Math.round(size/single.system.spaces),single.system.cost,single.system.weight],preset.name);
    // What the rocket does is the single rocket's.
    const {cost:_c,weight:_w,spaces:_s,ammunition:_a,ammoCost:_ac,ammoWeight:_aw,disposable:_d,...rocket}=single.system;
    assert.deepEqual(own,rocket,preset.name);
    assert.deepEqual(preset.flags["ballistic-asphalt"].source,key==="superRocket"?{publication:"catalog-from-hell-1992",page:23}:{publication:BOOK,page:84});
  }
  assert.equal(PRESETS.superRocketMagazine1.flags["ballistic-asphalt"].military,true);
  assert.equal(new Set(Object.values(PRESETS).map(preset=>preset.name)).size,Object.keys(PRESETS).length);
  assert.equal(auditEquipmentPresets().ok,true);
});

// A target whose front magazine is empty or not, with little front armor and other weapons beside it.
const struck=async({body="midsize",preset="mediumRocketMagazine1",mount="front",rounds=0,armor=2,amount=3,componentArmor=0,...hit}={})=>{
  const p=driver("Gunner"),q=driver("Target pilot"),a=vehicle("Shooter",p),b=vehicle("Target",q);game.actors.push(p,q,a,b);allow();
  b.system.design.body=body;
  const magazine=await added(b,preset);
  Object.assign(magazine.system,{mount});magazine.system.ammunition.value=rounds;
  if(componentArmor)magazine.system.componentArmor={value:componentArmor,max:componentArmor};
  for(const face of ["front","rear","left","right"])Object.assign(b.system.armor[face],{value:armor,max:10});
  canvas.scene=scene;token(a,400,1200,0);token(b,400,800,180);
  await command("start");
  const report=String(await command("damage",b,{amount,side:"front",weapon:true,...hit}));
  return {magazine,report,b};
};
test("in play an empty magazine is lost when the armor over it is breached, and a loaded one is not",async()=>{
  // One point past the armor: less than the magazine's two.
  const empty=await struck({preset:"mediumRocketArmorPiercingMagazine1"});
  assert.match(empty.report,/empty rocket magazine is lost/);
  assert.equal(empty.magazine.system.durability.value,0,empty.report);
  resetGameplay();
  const loaded=await struck({rounds:1});
  assert.doesNotMatch(loaded.report,/empty rocket magazine/);
  assert.equal(loaded.magazine.system.durability.value,1,loaded.report);
  resetGameplay();
  assert.equal((await struck({amount:2})).magazine.system.durability.value,2,"armor that holds keeps it safe");
  resetGameplay();
  assert.equal((await struck({mount:"left"})).magazine.system.durability.value,2,"another side's armor was breached");
  resetGameplay();
  const cased=await struck({componentArmor:4});
  assert.equal(cased.magazine.system.durability.value,2,"component armor left on it still covers it");
  for(const [amount,left] of [[6,2],[7,0]]) {
    resetGameplay();
    const {magazine,report}=await struck({componentArmor:4,amount});
    assert.equal(/empty rocket magazine is lost/.test(report),left===0,report);
    assert.deepEqual([magazine.system.componentArmor.value,magazine.system.durability.value],[0,left],report);
  }
});
test("in play a cycle and a sidecar lose an empty magazine the same way",async()=>{
  dice(7);
  const cycle=await struck({body:"cycleHeavy",preset:"lightRocketMagazine1"});
  assert.equal(cycle.magazine.system.durability.value,0,cycle.report);
  assert.match(cycle.report,/the empty One-space light rocket magazine is lost/);
  resetGameplay();dice(7);
  assert.equal((await struck({body:"cycleHeavy",preset:"lightRocketMagazine1",rounds:2,mount:"rear"})).report.includes("is lost"),false);
  // A sidecar with two points of front armor, struck for three: one point goes on, less than the magazine's two.
  for(const [rounds,left] of [[0,0],[1,1]]) {
    resetGameplay();
    const p=driver("Rider"),b=vehicle("Cycle",p);game.actors.push(p,b);allow();
    const magazine=await added(b,"mediumRocketMagazine1");
    Object.assign(magazine.system,{mount:"front",onSidecar:true});magazine.system.ammunition.value=rounds;
    Object.assign(b.system,{design:{...b.system.design,body:"cycleHeavy",sidecar:"heavySidecar"},sidecar:{attached:true,passengerId:"",side:"right"},sidecarArmor:{front:{value:2,max:2,metal:0,metalMax:0}}});
    canvas.scene=scene;token(b,400,800,180);await command("start");
    const report=String(await command("damage",b,{amount:3,side:"front",weapon:true,sidecar:true}));
    assert.equal(magazine.system.durability.value,left,report);
  }
});
test("in play an empty magazine in a sidecar's turret is lost when the armor over the turret is breached",async()=>{
  for(const [aim,rounds,amount,left] of [[true,0,3,0],[false,0,3,0],[true,1,3,1],[true,0,2,2]]) {
    resetGameplay();dice(7);
    const p=driver("Rider"),b=vehicle("Cycle",p);game.actors.push(p,b);allow();
    const magazine=await added(b,"mediumRocketMagazine1");
    Object.assign(magazine.system,{mount:"turret",onSidecar:true});magazine.system.ammunition.value=rounds;
    Object.assign(b.system,{design:{...b.system.design,body:"cycleHeavy",sidecar:"turretSidecar2"},sidecar:{attached:true,passengerId:"",side:"right"},sidecarArmor:{top:{value:2,max:2,metal:0,metalMax:0}}});
    canvas.scene=scene;token(b,400,800,180);await command("start");
    const report=String(await command("damage",b,{amount,side:"top",weapon:true,sidecar:true,turret:aim}));
    assert.equal(magazine.system.durability.value,left,report);
  }
});
test("in play a guided missile is launched from a magazine, one a turn",async()=>{
  const p=driver("Gunner"),q=driver("Target pilot"),a=vehicle("Shooter",p),b=vehicle("Target",q);game.actors.push(p,q,a,b);allow();
  const magazine=await added(a,"wireMissileMagazine2");
  const source=token(a,400,1200,0),target=token(b,400,400,180);canvas.scene=scene;await command("start");
  const fire=()=>command("attack",a,{itemId:magazine.id,tokenUuid:source.uuid,targetUuid:target.uuid,person:p.id,side:"front",modifier:0});
  await fire();
  assert.equal(magazine.system.ammunition.value,1);
  await assert.rejects(fire(),/already|fired|this turn/i);
});
