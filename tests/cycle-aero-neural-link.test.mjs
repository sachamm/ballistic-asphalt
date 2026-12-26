// SPDX-License-Identifier: GPL-3.0-only
// Sacha's rulings of 2026-12-25 on #11: a cycle cannot use a spoiler or an airdam, though one already built with
// them keeps them; and in a linked volley the neural interface aids its own weapon only.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {PRESETS} from "../module/data/equipment.mjs";
import {construction} from "../module/rules/construction.mjs";
import {volleyAimingBonuses,weaponType} from "../module/rules/equipment.mjs";
import {saved,driver,vehicle,token,command,resetGameplay,gun} from "./support/gameplay-fixture.mjs";

beforeEach(()=>resetGameplay());

const REFUSED=/Cycles cannot carry aerodynamic stabilizers/;
const KINDS=["spoiler","airdam"];

function bike() {
  const rider=driver("Rider"),cycle=vehicle("Bike",rider);rider.system.mechanic=3;
  cycle.system.design={body:"cycleHeavy",chassis:"standard",suspension:"heavy",plant:"cycle3",tire:"standard",armorType:"plastic",wheels:2,budget:0};
  for(const face of ["left","right","top","underbody"])cycle.system.armor[face]={value:0,max:0,metal:0,metalMax:0};
  for(const face of ["front","rear"])cycle.system.armor[face]={value:10,max:10,metal:0,metalMax:0};
  Object.assign(cycle.system,{speed:0,handling:3,handlingClass:3});
  game.actors.push(rider,cycle);
  return {rider,cycle};
}
const fit=(actor,kind,system={})=>{const item=structuredClone(PRESETS[kind]);Object.assign(item.system,system);return actor.createEmbeddedDocuments("Item",[item]);};
const fitted=actor=>actor.items.contents.filter(item=>KINDS.includes(item.system.kind)).map(item=>item.system.kind);

test("a cycle design refuses either stabilizer beyond those it was built with; trikes and cars are unchanged",()=>{
  const refuses=options=>construction(options).errors.some(error=>REFUSED.test(error));
  for(const kind of KINDS) {
    const items=[PRESETS[kind]],cycle={body:"cycleHeavy",plant:"cycle3",items};
    assert.equal(refuses(cycle),true,kind);
    assert.equal(refuses({...cycle,mountedAero:{[kind]:1}}),false,`${kind} already built`);
    assert.equal(refuses({...cycle,items:[PRESETS.spoiler,PRESETS.airdam],mountedAero:{[kind]:1}}),true,`${kind} does not allow the other`);
    assert.equal(refuses({...cycle,items:[{...PRESETS[kind],system:{...PRESETS[kind].system,location:"cargo"}}]}),false,"cargo is not fitted");
    assert.equal(refuses({items}),false);
    assert.equal(refuses({body:"trikeHeavy",plant:"cycle4",reversed:true,items}),false);
  }
});

test("the equipment list and the first build refuse a stabilizer on a cycle",async()=>{
  for(const kind of KINDS) {
    const {cycle}=bike();
    await assert.rejects(command("preset",cycle,{preset:kind}),REFUSED);
    assert.deepEqual(fitted(cycle),[]);
    await fit(cycle,kind);
    await assert.rejects(command("build",cycle),REFUSED);
    assert.equal(Boolean(cycle.system.initialized),false);
  }
});

test("a built cycle keeps its stabilizers and their effects through a rebuild and an encounter, but gets no more",async()=>{
  const {rider,cycle}=bike();
  await command("build",cycle);
  await fit(cycle,"spoiler");
  await command("build",cycle);
  await assert.rejects(command("preset",cycle,{preset:"airdam"}),REFUSED);
  token(cycle,200,500,0);cycle.system.speed=65;
  await command("start");
  assert.deepEqual(fitted(cycle),["spoiler"]);
  assert.equal(cycle.system.equipmentHandling,1);
  await command("end");
  const stock={...structuredClone(PRESETS.airdam),inventoryId:"dam"};
  cycle.system.speed=0;
  cycle.system.service={funds:5000,minutes:0,log:[],salvaged:[stock],replacements:[]};
  await assert.rejects(command("service",cycle,{operation:"installPart",target:"stock:dam",person:rider.id,tools:"basic"}),REFUSED);
  assert.deepEqual(fitted(cycle),["spoiler"]);
  assert.equal(cycle.system.service.salvaged.length,1);
});

test("linked weapons share a targeting computer; the neural bonus stays with its own weapon",()=>{
  const weapon=id=>({id,system:{kind:"projectile",mount:"front",location:"equipment",damage:"1d6",toHit:7,durability:{value:1}}});
  const aid=(kind,capacity,extra={})=>({id:kind,system:{kind,capacity,aimingPosition:"driver",durability:{value:1},...extra}});
  const weapons=[weapon("one"),weapon("two")];
  const bonuses=(aids,options={})=>[...volleyAimingBonuses({weapons,aimed:weapons,items:[...weapons,...aids],crew:[{actorId:"a",role:"driver"}],personId:"a",...options}).values()];
  const neural=aid("neuralAim",3,{assignedCrew:"a",assignedWeapon:"one"});
  assert.deepEqual(bonuses([neural]),[3,0]);
  assert.deepEqual(bonuses([neural],{legacy:2}),[3,0],"installed hardware still replaces a saved manual bonus");
  assert.deepEqual(bonuses([neural,aid("aimingComputer",2)]),[3,2]);
  assert.deepEqual(bonuses([aid("singleComputer",2,{assignedCrew:"a",aimingWeaponType:weaponType(weapons[0].system),aimingMount:"front"})]),[2,2]);
  assert.deepEqual(bonuses([],{legacy:2}),[2,2]);
});

test("in play, only the weapon the neural interface is assigned to rolls with its bonus",async()=>{
  const p=driver("A"),q=driver("B"),a=vehicle("A",p),b=vehicle("B",q);game.actors.push(p,q,a,b);
  await gun(a);await gun(a);const [first,second]=a.items.contents;
  await command("preset",a,{preset:"weaponLink"});const link=a.items.at(-1);
  await command("configureLink",a,{itemId:link.id,members:[first.id,second.id]});
  await command("preset",a,{preset:"neuralAim"});
  await command("assignAiming",a,{itemId:a.items.at(-1).id,person:p.id,weaponId:second.id});
  const ta=token(a,0,400,0),tb=token(b,0,0,180);await command("start");
  const result=await command("attack",a,{tokenUuid:ta.uuid,targetUuid:tb.uuid,itemId:link.id,person:p.id,side:"front",modifier:10});
  assert.deepEqual([...result.matchAll(/"computer":(\d)/g)].map(match=>match[1]),["0","3"]);
  assert.equal(saved.pending.length,2);
});
