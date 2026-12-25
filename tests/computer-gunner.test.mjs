// SPDX-License-Identifier: GPL-3.0-only
// Compendium, second edition (1990), p. 88: the computer gunner (#27 step 10). Numbers were read from the page image.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {scene,driver,vehicle,token,gun,command,phases,resetGameplay,owner} from "./support/gameplay-fixture.mjs";
import {execute} from "../module/services/gameplay.mjs";
import {PRESETS} from "../module/data/equipment.mjs";
import {COMPUTER_GUNNER,COMPUTER_GUNNER_SOURCE,computerGunners,gunnerWeapons,joinRefusal,gunnerOrder,gunnerFireRefusal,sharedSetRefusal} from "../module/rules/computer-gunner.mjs";
import {GUNNER_AFTER_BUILD} from "../module/services/computer-gunner.mjs";
import {equipmentGateFor} from "../module/rules/equipment-gating.mjs";
import {publicationSettingKey} from "../module/rules/publications.mjs";

const BOOK="compendium-2e-1990";
const allow=()=>{const get=game.settings.get;game.settings.get=(scope,key)=>key===publicationSettingKey(BOOK)?true:get(scope,key);};
beforeEach(resetGameplay);
const modifiers=report=>JSON.parse(String(report).match(/modifiers (\{[^}]*\})/)[1]);
const part=(id,system)=>({id,type:"component",system:{location:"equipment",durability:{value:1,max:1},...system}});
const weapon=(id,extra={})=>({id,type:"weapon",system:{...structuredClone(PRESETS.gun.system),location:"equipment",mount:"front",...extra}});

test("the computer gunner as printed",()=>{
  assert.deepEqual(COMPUTER_GUNNER_SOURCE,{publication:BOOK,page:88});
  assert.deepEqual(COMPUTER_GUNNER,{cost:6000,weight:10,spaces:0,link:50,skill:0});
  const {kind,cost,weight,spaces,requiresPlant}=PRESETS.computerGunner.system;
  assert.deepEqual([kind,cost,weight,spaces,requiresPlant,PRESETS.computerGunner.flags["ballistic-asphalt"].source.page],["computerGunner",6000,10,0,true,88]);
  assert.deepEqual(equipmentGateFor("computerGunner").readyActions,["computerGunner"]);
});

test("what a computer gunner fires: its weapon, or the whole working link that holds it",()=>{
  const gunner=part("c",{kind:"computerGunner",assignedWeapon:"a"}),a=weapon("a"),b=weapon("b"),other=weapon("x");
  assert.deepEqual(gunnerWeapons([gunner,a,b],gunner).map(item=>item.id),["a"]);
  const link=part("l",{kind:"weaponLink",linkMembers:["b","a"]});
  assert.deepEqual(gunnerWeapons([gunner,a,b,other,link],gunner).map(item=>item.id),["b","a"]);
  link.system.durability.value=0;
  assert.deepEqual(gunnerWeapons([gunner,a,b,link],gunner).map(item=>item.id),["a"]);
  link.system.durability.value=1;link.system.linkBroken=true;
  assert.deepEqual(gunnerWeapons([gunner,a,b,link],gunner).map(item=>item.id),["a"]);
  assert.deepEqual(gunnerWeapons([gunner,b],gunner),[],"its weapon is gone");
  assert.deepEqual(computerGunners([gunner,part("d",{kind:"computerGunner",durability:{value:0,max:1}}),part("e",{kind:"computerGunner",location:"cargo"})]).map(item=>item.id),["c"]);
  assert.equal(joinRefusal([gunner,a,b],gunner,b),"");
  assert.match(joinRefusal([gunner,a,part("d",{kind:"computerGunner",assignedWeapon:"b"}),b],gunner,b),/Another computer gunner/);
  assert.match(joinRefusal([gunner,a,b,part("d",{kind:"computerGunner",assignedWeapon:"a"}),part("l",{kind:"weaponLink",linkMembers:["a","b"]})],gunner,b),/Another computer gunner/,"one linked set, one gunner");
  // A link made after both were joined: neither stands alone.
  const late=[gunner,a,b,part("d",{kind:"computerGunner",assignedWeapon:"b"})];
  assert.equal(sharedSetRefusal(late,gunner),"");
  assert.match(sharedSetRefusal([...late,part("l",{kind:"weaponLink",linkMembers:["a","b"]})],gunner),/same linked set/);
  assert.match(joinRefusal([part("c",{kind:"computerGunner"}),a,b,part("d",{kind:"computerGunner",assignedWeapon:"b"}),part("l",{kind:"weaponLink",linkMembers:["a","b"]})],gunner,a),/Another computer gunner/);
  assert.match(joinRefusal([gunner,a],gunner,weapon("p",{personal:true})),/installed vehicle weapon/);
  assert.match(joinRefusal([gunner,a],a,a),/installed computer gunner/);
});

test("an order holds for its encounter; the gunner fires in the turn it is told and then as each turn starts",()=>{
  const orders={c:{encounter:"e1",target:"Scene.s.Token.t",turn:2,phase:3}};
  assert.equal(gunnerOrder(orders,"c","e1").turn,2);
  assert.equal(gunnerOrder(orders,"c","e2"),null);assert.equal(gunnerOrder(orders,"d","e1"),null);assert.equal(gunnerOrder(undefined,"c","e1"),null);
  const order=orders.c;
  assert.equal(gunnerFireRefusal({order,turn:2,phase:3}),"");assert.equal(gunnerFireRefusal({order,turn:2,phase:5}),"");
  assert.equal(gunnerFireRefusal({order,turn:3,phase:1}),"");
  assert.match(gunnerFireRefusal({order,turn:3,phase:2}),/phase 1/);
  assert.match(gunnerFireRefusal({order:null,turn:1,phase:1}),/no target/);
});

async function range({build=true}={}) {
  allow();
  const p=driver("Gunner"),q=driver("Target pilot"),a=vehicle("Shooter",p),b=vehicle("Target",q);game.actors.push(p,q,a,b);
  const first=await gun(a),source=token(a,400,1200,0),target=token(b,400,800,0);canvas.scene=scene;
  await command("preset",a,{preset:"computerGunner"});const gunner=a.items.at(-1);
  if(build)await command("build",a);
  return {p,q,a,b,weapon:first,source,target,gunner};
}

test("in play a computer gunner is joined to a weapon for $50 between encounters; after the first build only by the GM",async()=>{
  const f=await range({build:false});
  await assert.rejects(command("linkComputerGunner",f.a,{itemId:f.weapon.id,weaponId:f.weapon.id}),/installed computer gunner/);
  await assert.rejects(command("linkComputerGunner",f.a,{itemId:f.gunner.id,weaponId:f.gunner.id}),/installed vehicle weapon/);
  assert.match(String(await command("linkComputerGunner",f.a,{itemId:f.gunner.id,weaponId:f.weapon.id})),/joined to Test gun \(\$50\)/);
  assert.deepEqual([f.gunner.system.assignedWeapon,f.gunner.system.cost],[f.weapon.id,6050]);
  assert.match(String(await command("linkComputerGunner",f.a,{itemId:f.gunner.id,weaponId:f.weapon.id})),/already joined/);
  assert.equal(f.gunner.system.cost,6050);
  await command("linkComputerGunner",f.a,{itemId:f.gunner.id,weaponId:""});
  assert.deepEqual([f.gunner.system.assignedWeapon,f.gunner.system.cost],["",6000]);
  await command("build",f.a);
  await assert.rejects(execute({action:"linkComputerGunner",actorUuid:f.a.uuid,payload:{itemId:f.gunner.id,weaponId:f.weapon.id}},owner),error=>error.message===GUNNER_AFTER_BUILD);
  await command("linkComputerGunner",f.a,{itemId:f.gunner.id,weaponId:f.weapon.id});
  await command("start");
  await assert.rejects(command("linkComputerGunner",f.a,{itemId:f.gunner.id,weaponId:""}),/between encounters/);
  await command("end");
  // Its weapon is stowed: the owner strikes the dead join and the $50 off, though the vehicle is built.
  await assert.rejects(execute({action:"linkComputerGunner",actorUuid:f.a.uuid,payload:{itemId:f.gunner.id,weaponId:""}},owner),error=>error.message===GUNNER_AFTER_BUILD);
  f.weapon.system.location="cargo";
  await execute({action:"linkComputerGunner",actorUuid:f.a.uuid,payload:{itemId:f.gunner.id,weaponId:""}},owner);
  assert.deepEqual([f.gunner.system.assignedWeapon,f.gunner.system.cost],["",6000]);
});

test("in play a spoken order uses no firing action; the gunner fires at skill 0 with no computer, once a turn",async()=>{
  const f=await range();
  await command("linkComputerGunner",f.a,{itemId:f.gunner.id,weaponId:f.weapon.id});
  f.p.system.gunnery=2;
  await command("start");
  await assert.rejects(command("computerGunnerFire",f.a,{itemId:f.gunner.id}),/no target/);
  await assert.rejects(command("orderComputerGunner",f.a,{itemId:f.gunner.id,person:f.p.id,targetUuid:f.source.uuid}),/its own vehicle/);
  assert.match(String(await command("orderComputerGunner",f.a,{itemId:f.gunner.id,person:f.p.id,targetUuid:f.target.uuid})),/tells Computer gunner to fire at/);
  assert.ok(!f.p.system.lastFired,"a spoken order is not a firing action");
  const rounds=f.weapon.system.ammunition.value;
  const report=String(await command("computerGunnerFire",f.a,{itemId:f.gunner.id}));
  assert.match(report,/^Computer gunner fires\./);
  assert.deepEqual([modifiers(report).skill,modifiers(report).computer],[0,0]);
  assert.equal(f.weapon.system.ammunition.value,rounds-1);
  assert.ok(!f.p.system.lastFired,"nobody's firing action is used");
  await assert.rejects(command("computerGunnerFire",f.a,{itemId:f.gunner.id}),/have fired this turn/);
  // The crew member cannot fire the weapon the computer has fired this turn.
  await assert.rejects(command("attack",f.a,{itemId:f.weapon.id,tokenUuid:f.source.uuid,targetUuid:f.target.uuid,person:f.p.id,side:"rear"}),/already fired/);
  // Later turns: only as the turn starts.
  await phases(5);
  assert.match(String(await command("computerGunnerFire",f.a,{itemId:f.gunner.id})),/^Computer gunner fires\./);
  await phases(6);
  await assert.rejects(command("computerGunnerFire",f.a,{itemId:f.gunner.id}),/phase 1/);
  // A click with nothing targeted is refused and leaves the order as it was.
  for(const bad of [{},{targetUuid:""},{targetUuid:"Scene.none.Token.none"}])await assert.rejects(command("orderComputerGunner",f.a,{itemId:f.gunner.id,person:f.p.id,...bad}),/Target a counter/);
  assert.equal(f.a.system.turnState.gunnerOrders[f.gunner.id].target,f.target.uuid);
  assert.match(String(await command("orderComputerGunner",f.a,{itemId:f.gunner.id,person:f.p.id,stop:true})),/to stop firing/);
  await assert.rejects(command("computerGunnerFire",f.a,{itemId:f.gunner.id}),/no target/);
  assert.match(String(await command("orderComputerGunner",f.a,{itemId:f.gunner.id,person:f.p.id,stop:true})),/has no target/);
  await assert.rejects(command("orderComputerGunner",f.a,{itemId:f.gunner.id,person:f.p.id}),/Target a counter/);
});

test("in play a linked set fires together, and an empty weapon in it does not stop the others",async()=>{
  const f=await range({build:false});
  await f.a.createEmbeddedDocuments("Item",[{name:"Second gun",type:"weapon",system:structuredClone(f.weapon.toObject?.().system??f.weapon.system)}]);
  const second=f.a.items.find(item=>item.name==="Second gun");assert.notEqual(second.id,f.weapon.id);
  await f.a.createEmbeddedDocuments("Item",[{name:"Link",type:"component",system:{kind:"weaponLink",location:"equipment",durability:{value:1,max:1},linkMembers:[f.weapon.id,second.id]}}]);
  await command("build",f.a);
  await command("linkComputerGunner",f.a,{itemId:f.gunner.id,weaponId:second.id});
  await command("start");
  await command("orderComputerGunner",f.a,{itemId:f.gunner.id,person:f.p.id,targetUuid:f.target.uuid});
  const before=[f.weapon.system.ammunition.value,second.system.ammunition.value];
  await command("computerGunnerFire",f.a,{itemId:f.gunner.id});
  assert.deepEqual([f.weapon.system.ammunition.value,second.system.ammunition.value],[before[0]-1,before[1]-1]);
  await phases(5);
  f.weapon.system.ammunition.value=0;
  assert.match(String(await command("computerGunnerFire",f.a,{itemId:f.gunner.id})),/^Computer gunner fires\./);
  assert.equal(second.system.ammunition.value,before[1]-2,"the loaded weapon still fires");
  await phases(5);
  second.system.ammunition.value=0;
  await assert.rejects(command("computerGunnerFire",f.a,{itemId:f.gunner.id}),/empty/);
});

test("in play a target out of the weapon's arc is not fired on, and a gunner without power or a weapon does nothing",async()=>{
  const f=await range();
  await command("start");
  await assert.rejects(command("orderComputerGunner",f.a,{itemId:f.gunner.id,person:f.p.id,targetUuid:f.target.uuid}),/not joined to a weapon/);
  f.gunner.system.assignedWeapon=f.weapon.id;
  await command("orderComputerGunner",f.a,{itemId:f.gunner.id,person:f.p.id,targetUuid:f.target.uuid});
  f.target.y=1600;
  const rounds=f.weapon.system.ammunition.value;
  await assert.rejects(command("computerGunnerFire",f.a,{itemId:f.gunner.id}),/firing arc/);
  assert.equal(f.weapon.system.ammunition.value,rounds);
  f.gunner.system.durability.value=0;
  await assert.rejects(command("computerGunnerFire",f.a,{itemId:f.gunner.id}),/working computer gunner/);
});
