// SPDX-License-Identifier: GPL-3.0-only
// Critical hits, a variant rule (Deluxe, 1985, p. 18; issue #27). The rule was read from the page image.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {armorStruck,criticalEffect,criticalHit,criticalRoll,criticalWeapon,handCriticalDamage} from "../module/rules/critical-hits.mjs";
import {PRESETS} from "../module/data/equipment.mjs";
import {criticalOn,sideOpen} from "../module/services/critical-hits.mjs";
import {resetGameplay,scene,driver,vehicle,token,command} from "./support/gameplay-fixture.mjs";

beforeEach(resetGameplay);
const roll=(dice,bonus,required)=>criticalRoll({hit:dice!==2&&dice+bonus>=required,dice,total:dice+bonus,required});

test("a 12 is critical when 3 to 11 is needed, an 11 too when any roll hits, and nothing when 12 is needed",()=>{
  assert.deepEqual([roll(12,0,7),roll(11,0,7),roll(12,0,11),roll(12,4,7)],[true,false,true,true],"3 to 11");
  assert.deepEqual([roll(12,5,7),roll(11,5,7),roll(10,5,7),roll(11,9,7)],[true,true,false,true],"2 or less");
  assert.deepEqual([roll(12,-5,7),roll(12,-1,11)],[false,false],"12 or more");
  assert.equal(criticalRoll({hit:false,dice:12,total:12,required:7}),false,"out of range or arc");
  assert.equal(criticalRoll({hit:true}),false,"an automatic hit has no roll");
});
test("grenade launchers and training rounds have no critical hits",()=>{
  assert.deepEqual(["gun","rocket","laser","grenadeLauncher","gunTraining"].map(key=>criticalWeapon(PRESETS[key].system)),[true,true,true,false,false]);
});
test("armor where the hit lands is ignored; with none the damage is doubled",()=>{
  const system={design:{body:"midsize"},armor:{front:{value:5,metal:0},rear:{value:0,metal:2},left:{value:0,metal:0}}};
  assert.deepEqual(["front","rear","left"].map(side=>criticalEffect(armorStruck(system,[],{side}))),["ignore","ignore","double"]);
  assert.equal(criticalEffect(armorStruck(system,[],{side:"front",tire:0})),"double","a tire has no armor");
  assert.equal(armorStruck({design:{body:"cycleHeavy"},armor:{left:{value:9}}},[],{side:"left"}),0,"a cycle has no side armor");
  const shelled={design:{body:"cycleHeavy",windShell:true,windShellArmor:1},armor:{}};
  assert.deepEqual(["left","top","underbody"].map(side=>armorStruck(shelled,[],{side})),[3,3,3],"a closed wind shell covers these faces");
  assert.equal(armorStruck(shelled,[],{side:"left",pod:true}),3,"and a pod there");
  const parts=[{id:"c",system:{carrierArmor:{front:{value:5},rear:{value:0}}}},{id:"f",system:{foilArmor:{value:2}}},{id:"g",system:{foilArmor:{value:0}}}];
  assert.deepEqual([{carrier:"c",side:"front"},{carrier:"c",side:"rear"},{foil:"f"},{foil:"g"}].map(hit=>criticalEffect(armorStruck(system,parts,hit))),["","double","","double"],"a part with armor of its own is struck as usual");
  assert.equal(criticalEffect(armorStruck(system,[],{side:"front"},side=>side==="front")),"double","armor that protects nothing now is not armor");
  assert.deepEqual(criticalHit({amount:4},"double"),{amount:8,critical:"double"});
  assert.deepEqual(criticalHit({amount:4},"ignore"),{amount:4,ignoresArmor:true,critical:"ignore"});
  assert.deepEqual(criticalHit({amount:4},""),{amount:4});
});
test("a hand weapon does half its roll past armor and its full roll to a part without armor",()=>{
  const damage=(vehicleEffect,effect)=>handCriticalDamage({rolled:5,effect,vehicleEffect});
  assert.deepEqual([damage("none","ignore"),damage("none","double"),damage("half","ignore"),damage("half","double")],[2,5,2,5]);
  assert.deepEqual([damage("full","ignore"),damage("full","double")],[5,10]);
});

// 2d6 shows `two`; every other die shows 3.
const dice=two=>{globalThis.Roll=class{constructor(formula){this.formula=formula;}async evaluate(){this.total=/^\d+$/.test(this.formula)?Number(this.formula):this.formula==="2d6"?two:3;this.dice=/d/.test(this.formula)?[{results:[{result:this.total,active:true}]}]:[];return this;}};};
async function duel({two=12,on=true,book=true,armor=5,body="midsize",walker=null}={}) {
  const get=game.settings.get;game.settings.get=(scope,key)=>key==="publication-deluxe-1985"?book:key==="criticalHits"?on:get(scope,key);
  const p=driver("Gunner"),q=driver("Target pilot"),a=vehicle("Shooter",p),b=vehicle("Target",q);game.actors.push(p,q,a,b,...(walker?[walker]:[]));
  b.system.design.body=body;
  for(const face of Object.keys(b.system.armor))Object.assign(b.system.armor[face],{value:armor,max:10});
  await command("preset",a,{preset:"gun"});await command("preset",b,{preset:"gun"});const weapon=a.items.at(-1),theirs=b.items.at(-1);
  const source=token(a,400,1200,0),target=token(b,400,800,180);
  if(walker)token(walker,400,1000,0);
  canvas.scene=scene;await command("start");
  dice(two);
  return {b,theirs,fire:(extra={})=>command("attack",a,{itemId:weapon.id,tokenUuid:source.uuid,targetUuid:target.uuid,person:p.id,side:"front",modifier:0,...extra})};
}
const pending=()=>game.settings.get("ballistic-asphalt","encounter").pending.filter(hit=>hit.weapon);

test("in play a critical hit goes past the armor and leaves it whole",async()=>{
  const f=await duel(),weapon=f.theirs,before=weapon.system.durability.value;
  assert.match(String(await f.fire()),/critical hit, armor ignored/);
  assert.equal(pending()[0].ignoresArmor,true);
  const report=String(await command("next"));
  assert.equal(f.b.system.armor.front.value,5,report);
  assert.ok(weapon.system.durability.value<before,"the front weapon takes it");
});
test("in play a critical hit where there is no armor does double damage",async()=>{
  const f=await duel({armor:0});
  assert.match(String(await f.fire()),/critical hit, damage doubled/);
  assert.equal(pending()[0].amount,6);
});
test("in play a critical hit passes a radar coat by, with armor under it or without",async()=>{
  for(const armor of [5,0]) {
    resetGameplay();
    const f=await duel({armor}),coat={name:"Coat",type:"component",system:{...structuredClone(PRESETS.radarCoatFront.system),location:"equipment",mount:"front"}};
    await f.b.createEmbeddedDocuments("Item",[coat]);
    await f.fire();const report=String(await command("next"));
    assert.equal(f.b.items.contents.find(item=>item.system.kind==="radarCoat").system.durability.value,1,report);
    assert.doesNotMatch(report,/radar coat/);
  }
});
test("in play the option is off by default, needs its book, and other rolls are ordinary",async()=>{
  for(const options of [{on:false},{book:false},{two:11}]) {
    resetGameplay();
    const f=await duel(options);
    assert.doesNotMatch(String(await f.fire()),/critical/);
    assert.deepEqual([pending()[0].amount,pending()[0].ignoresArmor],[3,undefined]);
  }
});
test("armor lifted, opened or blown away counts as none for the side it left bare",()=>{
  const state={active:true,id:"race",turn:3};
  const racer={design:{body:"funnyCar"},doors:{shell:"open"}},car={design:{body:"midsize"}};
  assert.deepEqual(["front","left","top"].map(side=>sideOpen(racer,[],side,state)),[true,true,false]);
  const seat={system:{kind:"ejectionSeat",ejectionState:{spent:true}}};
  assert.deepEqual([sideOpen(car,[seat],"top",state,{top:true}),sideOpen(car,[seat],"top",state),sideOpen(car,[],"top",state,{top:true})],[true,false,false]);
});
test("a gunner behind a standing mount's shield is hit as usual",async()=>{
  const p=driver("Gunner");game.actors.push(p);
  assert.equal(await criticalOn({actorUuid:p.uuid},{}),"double");
  assert.equal(await criticalOn({actorUuid:p.uuid,gunshield:"mount"},{}),"");
});
test("in play a cycle hit from the front keeps its armor too",async()=>{
  const f=await duel({body:"cycleHeavy"});await f.fire();dice(8);
  const report=String(await command("next"));
  assert.equal(f.b.system.armor.front.value,5,report);
  assert.match(report,/critical hit, front armor ignored/);
});
test("in play a person's body armor is ignored, and one without armor takes double",async()=>{
  for(const [armor,health,amount] of [[3,0,3],[0,-3,6]]) {
    resetGameplay();
    const w=driver("Walker");
    w.system.pedestrian={pace:"stationary"};w.system.bodyArmor={value:armor,max:3};
    const f=await duel({walker:w});
    await f.fire({targetUuid:scene.tokens.contents.find(entry=>entry.actor===w).uuid,targetType:"pedestrian"});
    assert.equal(pending()[0].amount,amount);
    await command("next");
    assert.deepEqual([w.system.health.value,w.system.bodyArmor.value],[health,armor]);
  }
});
test("in play a weapon that harms only people can score a critical hit on a cycle's rider",async()=>{
  const get=game.settings.get;game.settings.get=(scope,key)=>["publication-deluxe-1985","publication-compendium-2e-1990","criticalHits"].includes(key)?true:get(scope,key);
  const p=driver("Gunner"),r=driver("Rider"),a=vehicle("Shooter",p),c=vehicle("Cycle",r);game.actors.push(p,r,a,c);
  c.system.design.body="cycleHeavy";r.system.bodyArmor={value:3,max:3};
  await command("preset",a,{preset:"dartGun"});const weapon=a.items.at(-1);
  const source=token(a,400,1200,0),target=token(c,400,800,90);canvas.scene=scene;await command("start");dice(12);
  const report=String(await command("attack",a,{itemId:weapon.id,tokenUuid:source.uuid,targetUuid:target.uuid,person:p.id,side:"right",targetType:"rider",modifier:0}));
  assert.match(report,/critical hit, armor ignored/);
  assert.equal(pending()[0].ignoresArmor,true);
});
// A person beside the target with a rifle, which normally does nothing to a vehicle, or with a tripod weapon.
async function onFoot({two=12,armor=5,preset="rifle",part}={}) {
  const get=game.settings.get;game.settings.get=(scope,key)=>key==="publication-deluxe-1985"||key==="criticalHits"?true:get(scope,key);
  const p=driver("Firer"),q=driver("Target pilot"),b=vehicle("Target",q);p.system.pedestrian={pace:"stationary",cover:"open"};
  for(const face of Object.keys(b.system.armor))Object.assign(b.system.armor[face],{value:armor,max:10});
  game.actors.push(p,q,b);token(p,400,1000,0);const target=token(b,400,800,180);canvas.scene=scene;
  await command("setupPersonal",p,{preset});const weapon=p.items.contents?.at(-1)??p.items.at(-1);
  await command("start");dice(two);
  return {b,fire:()=>command("personalAttack",p,{itemId:weapon.id,targetUuid:target.uuid,modifier:0,...(part?{part}:{})})};
}
test("in play a rifle that cannot hurt a vehicle does so on a critical hit",async()=>{
  const plain=await onFoot({two:11});await plain.fire();
  assert.equal(pending().length,0,"no effect without one");
  for(const [armor,amount,ignores] of [[5,1,true],[0,3,undefined]]) {
    resetGameplay();
    const f=await onFoot({armor}),report=String(await f.fire());
    assert.match(report,/critical hit/);
    assert.deepEqual([pending()[0].amount,pending()[0].ignoresArmor],[amount,ignores],report);
    const damage=String(await command("next"));
    if(ignores)assert.equal(f.b.system.armor.front.value,armor,damage);
  }
});
test("in play a tripod weapon's critical hit goes past the armor",async()=>{
  const get=game.settings.get;game.settings.get=(scope,key)=>key==="publication-deluxe-1985"||key==="criticalHits"?true:get(scope,key);
  const p=driver("Tripod gunner"),q=driver("Target pilot"),b=vehicle("Target",q);p.system.pedestrian={pace:"stationary"};game.actors.push(p,q,b);
  Object.assign(b.system.armor.front,{value:5,max:5});
  token(p,400,1200,0);const target=token(b,400,800,180);canvas.scene=scene;
  await command("setupTripod",p,{preset:"gun"});await command("changeTripod",p,{itemId:p.items.at(-1).id,mode:"laidDown"});await command("start");
  dice(12);
  assert.match(String(await command("fireTripod",p,{itemId:p.items.at(-1).id,targetUuid:target.uuid,modifier:0})),/critical hit, armor ignored/);
  assert.equal(pending()[0].ignoresArmor,true);
});
