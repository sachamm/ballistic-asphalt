// SPDX-License-Identifier: GPL-3.0-only
// The gunner's turret (Compendium 1990 p. 82; issue #27 step 8): a turret that carries its gunner. Numbers were
// read from the page image.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,driver,vehicle,token,command,gun,saved,scene as fixtureScene} from "./support/gameplay-fixture.mjs";
import {construction} from "../module/rules/construction.mjs";
import {PRESETS} from "../module/data/equipment.mjs";
import {validSource} from "../module/rules/publications.mjs";
import {GUNNER_TURRET,GUNNER_TURRET_SOURCE,gunnerTurret,planTurretGunner,turretGunnerBonus,turretGunnerId,turretGunnerRefusal} from "../module/rules/turrets.mjs";
import {equipmentGateFor} from "../module/rules/equipment-gating.mjs";
beforeEach(resetGameplay);
const CREW=[{actorId:"d",role:"driver"},{actorId:"g",role:"gunner"}];

const allow=()=>{const get=game.settings.get;game.settings.get=(scope,key)=>key==="publication-compendium-2e-1990"?true:get(scope,key);};
const van={body:"van",chassis:"heavy",suspension:"heavy",plant:"car4",tire:"standard",armor:{front:10,rear:10,left:10,right:10,top:5,underbody:5},crew:2,gunners:1};
const part=(preset,extra={})=>({type:PRESETS[preset].type,system:{...structuredClone(PRESETS[preset].system),...extra}});
const weapon=(spaces,extra={})=>({type:"weapon",system:{kind:"projectile",mount:"turret",location:"equipment",weight:150,cost:1000,spaces,quantity:1,durability:{value:3,max:3},ammunition:{value:20,max:20},ammoCost:25,ammoWeight:2.5,toHit:7,damage:"1d6",...extra}});

test("the page's figures: $3,500, 400 lb and 2 spaces; concealed, $4,500, 600 lb and 5 spaces; a turret of three spaces",()=>{
  assert.deepEqual(GUNNER_TURRET_SOURCE,{publication:"compendium-2e-1990",page:82});
  assert.deepEqual(GUNNER_TURRET,{gunnerSpaces:2,least:3,toHit:1});
  for(const [key,cost,weight,spaces] of [["gunnerTurret3",3500,400,2],["gunnerPopup3",4500,600,5]]) {
    const system=PRESETS[key].system;
    assert.deepEqual([system.kind,system.manned,system.cost,system.weight,system.spaces,system.capacity],["turret",true,cost,weight,spaces,3],key);
    assert.equal(validSource(PRESETS[key].flags["ballistic-asphalt"].source),true);assert.deepEqual(PRESETS[key].flags["ballistic-asphalt"].source,GUNNER_TURRET_SOURCE);
  }
  assert.equal(PRESETS.gunnerPopup3.system.popUp,true);assert.equal(PRESETS.gunnerTurret3.system.popUp,undefined);
});

test("the gunner rides in the turret: two of its three spaces, and none of the body's",()=>{
  const plain=construction(van),ordinary=construction({...van,items:[part("turret3")]}),manned=construction({...van,items:[part("gunnerTurret3")]});
  // The turret takes 2 spaces of the body either way; the gunner's own 2 are given back.
  assert.equal(ordinary.usedSpaces-plain.usedSpaces,2);assert.equal(manned.usedSpaces-plain.usedSpaces,0);
  assert.equal(manned.cost-plain.cost,3500);assert.equal(manned.weight-plain.weight,400);
  // With no gunner aboard there is nobody to give the space back for.
  const solo={...van,crew:1,gunners:0};
  assert.equal(construction({...solo,items:[part("gunnerTurret3")]}).usedSpaces-construction(solo).usedSpaces,2);
  // One space of weapons fits beside the gunner; two do not, though an ordinary three-space turret takes three.
  assert.deepEqual(construction({...van,items:[part("gunnerTurret3"),weapon(1)]}).errors,[]);
  assert.match(construction({...van,items:[part("gunnerTurret3"),weapon(2)]}).errors.join(" "),/the gunner takes two of the turret's spaces/);
  assert.deepEqual(construction({...van,items:[part("turret3"),weapon(3)]}).errors,[]);
  // Only a body that takes a three-space turret takes it.
  assert.match(construction({...van,body:"midsize",items:[part("gunnerTurret3")]}).errors.join(" "),/Turret capacity exceeded or no suitable turret/);
  assert.match(construction({...van,items:[part("turret2",{manned:true})]}).errors.join(" "),/three spaces or more/);
  // The concealed one takes 5 spaces of the body, less the gunner's 2.
  assert.equal(construction({...van,items:[part("gunnerPopup3")]}).usedSpaces-plain.usedSpaces,3);
  // Packed as cargo it is not a turret anybody sits in.
  assert.equal(gunnerTurret([{type:"component",system:{...PRESETS.gunnerTurret3.system,location:"cargo"}}]),null);
});

test("the gunner inside aims the turret's weapons at +1 and fires nothing else unless it is smart-linked to one",()=>{
  const turret={id:"t",type:"component",system:{...structuredClone(PRESETS.gunnerTurret3.system),assignedCrew:"g"}};
  const inTurret={id:"w1",...weapon(1)},front={id:"w2",...weapon(1,{mount:"front"})},side={id:"w3",...weapon(1,{mount:"left"})};
  const link={id:"l",type:"component",system:{kind:"smartLink",location:"equipment",durability:{value:1,max:1},linkMembers:["w1","w2"]}};
  const items=[turret,inTurret,front,side,link];
  assert.equal(turretGunnerId(items,CREW),"g");
  assert.deepEqual([turretGunnerBonus(items,CREW,"g",inTurret),turretGunnerBonus(items,CREW,"g",front),turretGunnerBonus(items,CREW,"d",inTurret),turretGunnerBonus(items,CREW,"",inTurret)],[1,0,0,0]);
  assert.equal(turretGunnerRefusal(items,CREW,"g",inTurret),"");assert.equal(turretGunnerRefusal(items,CREW,"g",front),"");
  assert.match(turretGunnerRefusal(items,CREW,"g",side),/fires only its weapons/);
  assert.equal(turretGunnerRefusal(items,CREW,"d",side),"");
  // A broken link joins nothing; an ordinary link is not a smart link.
  link.system.durability.value=0;assert.match(turretGunnerRefusal(items,CREW,"g",front),/fires only its weapons/);
  link.system.durability.value=1;link.system.kind="weaponLink";assert.match(turretGunnerRefusal(items,CREW,"g",front),/fires only its weapons/);
  // A destroyed turret has nobody aiming from it; an ordinary turret never has.
  turret.system.durability.value=0;assert.equal(turretGunnerId(items,CREW),"");assert.equal(turretGunnerBonus(items,CREW,"g",inTurret),0);
  assert.equal(turretGunnerId([{id:"t",type:"component",system:{...PRESETS.turret3.system,assignedCrew:"g"}}],CREW),"");
  // Seating: one of the vehicle's gunners, or nobody.
  turret.system.durability.value=1;
  const crew=[{actorId:"d",role:"driver"},{actorId:"g",role:"gunner"},{actorId:"p",role:"passenger"}];
  assert.deepEqual(planTurretGunner(items,crew,{itemId:"t",person:"g"}).update,{"system.assignedCrew":"g"});
  assert.deepEqual(planTurretGunner(items,crew,{itemId:"t",person:""}).update,{"system.assignedCrew":""});
  assert.throws(()=>planTurretGunner(items,crew,{itemId:"t",person:"d"}),/one of this vehicle's gunners/);
  assert.throws(()=>planTurretGunner(items,crew,{itemId:"t",person:"p"}),/one of this vehicle's gunners/);
  assert.throws(()=>planTurretGunner(items,crew,{itemId:"w1",person:"g"}),/installed gunner's turret/);
  assert.deepEqual([...equipmentGateFor("gunnerTurret3").readyActions],["assignTurretGunner","passive"]);
  assert.deepEqual([...equipmentGateFor("gunnerPopup3").readyActions],["assignTurretGunner","toggleConcealedTurret","passive"]);
  assert.deepEqual([...equipmentGateFor("turret3").readyActions],["passive"]);
});

// A van with a gunner's turret, a gun in it and a gun in front; a driver and a gunner aboard; a target ahead.
async function scene() {
  allow();
  const p=driver("Driver"),g=driver("Gunner"),q=driver("Other"),a=vehicle("Van",p),b=vehicle("Target",q);game.actors.push(p,g,q,a,b);
  a.system.design.body="van";a.system.crew.push({actorId:g.id,role:"gunner"});
  for(const person of [p,g]){person.system.onFoot=false;person.system.seatedVehicle=a.uuid;}
  token(a,0,400,0);const target=token(b,0,0,180);
  await command("preset",a,{preset:"gunnerTurret3"});const turret=a.items.at(-1);
  await gun(a);const inTurret=a.items.at(-1);inTurret.system.mount="turret";
  await gun(a);const front=a.items.at(-1);
  return {p,g,a,b,target,turret,inTurret,front};
}

test("in play a world needs the Compendium to fit one, and a gunner is seated in it between encounters",async()=>{
  const p=driver("Driver"),a=vehicle("Van",p);game.actors.push(p,a);
  await assert.rejects(command("preset",a,{preset:"gunnerTurret3"}),/Compendium/);
  const {g,a:van,p:pilot,turret}=await scene();
  await assert.rejects(command("assignTurretGunner",van,{itemId:turret.id,person:pilot.id}),/one of this vehicle's gunners/);
  assert.match(await command("assignTurretGunner",van,{itemId:turret.id,person:g.id}),/Gunner is in the turret/);
  assert.equal(turret.system.assignedCrew,g.id);
  assert.match(await command("assignTurretGunner",van,{itemId:turret.id,person:""}),/no gunner is in the turret/);
  assert.equal(turret.system.assignedCrew,"");
  await command("start");
  await assert.rejects(command("assignTurretGunner",van,{itemId:turret.id,person:g.id}),/between encounters/);
});

test("in play the gunner in the turret has +1 with its gun and cannot fire the front gun; the driver has no bonus",async()=>{
  const {p,g,a,target,turret,inTurret,front}=await scene();
  await command("assignTurretGunner",a,{itemId:turret.id,person:g.id});
  await command("start");
  const shot=(weapon,person)=>command("attack",a,{itemId:weapon.id,targetUuid:target.uuid,person:person.id,modifier:0});
  await assert.rejects(shot(front,g),/fires only its weapons/);
  assert.equal(front.system.ammunition.value,20);assert.equal(g.system.lastFired,"");
  assert.match(await shot(inTurret,g),/"gunnerTurret":1/);
  assert.doesNotMatch(await shot(front,p),/gunnerTurret/);
});

test("in play fire through the top armor strikes the turret's gunner before its weapon; other hits treat them as crew",async()=>{
  const {g,p,a,turret,inTurret}=await scene();
  await command("assignTurretGunner",a,{itemId:turret.id,person:g.id});
  await command("build",a);
  a.system.armor.top.value=0;
  // Four points on the turret: the gunner's three hits stop three of them, and one reaches the gun.
  await command("damage",a,{side:"top",turret:true,amount:4});
  assert.ok(g.system.health.value<=0,String(g.system.health.value));assert.equal(inTurret.system.durability.value,2);assert.equal(p.system.health.value,3);
  // With nobody in the turret the gun takes it all.
  g.system.health.value=3;inTurret.system.durability.value=3;
  await command("assignTurretGunner",a,{itemId:turret.id,person:""});
  await command("damage",a,{side:"top",turret:true,amount:2});
  assert.equal(g.system.health.value,3);assert.equal(inTurret.system.durability.value,1);
  // A hit on the top armor itself goes the same way: the gunner, then on into the turret and the van.
  await command("assignTurretGunner",a,{itemId:turret.id,person:g.id});
  await command("damage",a,{side:"top",amount:2});
  assert.equal(g.system.health.value,1);assert.equal(inTurret.system.durability.value,1);assert.equal(p.system.health.value,3);
  // In a collision the gunner is one of the crew, as before.
  g.system.health.value=3;
  await command("damage",a,{side:"top",amount:1,collision:true});
  assert.equal(saved.pending?.length??0,0);
});

test("someone who is no longer one of the vehicle's gunners is not in the turret; a broken smart link joins nothing",()=>{
  const turret={id:"t",type:"component",system:{...structuredClone(PRESETS.gunnerTurret3.system),assignedCrew:"g"}};
  const inTurret={id:"w",type:"weapon",system:{...structuredClone(PRESETS.gun.system),mount:"turret"}},front={id:"f",type:"weapon",system:{...structuredClone(PRESETS.gun.system),mount:"front"}};
  const link={id:"l",type:"component",system:{kind:"smartLink",location:"equipment",durability:{value:1,max:1},linkMembers:["w","f"]}};
  const items=[turret,inTurret,front,link];
  assert.equal(turretGunnerId(items,CREW),"g");
  assert.equal(turretGunnerId(items,[{actorId:"d",role:"driver"},{actorId:"g",role:"driver"}]),"","now a driver");
  assert.equal(turretGunnerId(items,[{actorId:"d",role:"driver"}]),"","no longer aboard");
  assert.equal(turretGunnerId(items,undefined),"");
  assert.equal(turretGunnerRefusal(items,[{actorId:"g",role:"driver"}],"g",front),"");
  assert.equal(turretGunnerBonus(items,[{actorId:"g",role:"driver"}],"g",inTurret),0);
  assert.equal(turretGunnerRefusal(items,CREW,"g",front),"");
  link.system.linkBroken=true;
  assert.match(turretGunnerRefusal(items,CREW,"g",front),/fires only its weapons/);
});

test("a gunner's turret is not built as a universal turret",()=>{
  const turret={type:"component",system:{...structuredClone(PRESETS.gunnerTurret3.system),universal:true}};
  assert.ok(construction({body:"van",items:[turret]}).errors.includes("A gunner's turret cannot be built as a universal turret."));
  turret.system.universal=false;
  assert.ok(!construction({body:"van",items:[turret]}).errors.some(error=>/universal/.test(error)));
});

test("in play the gunner in the turret cannot fire a grenade launcher outside it, and has +1 with one in it",async()=>{
  const {encounter}=await import("../module/services/gameplay.mjs");
  const {g,a,turret,front}=await scene();
  // Room for the launcher's load.
  await a.deleteEmbeddedDocuments("Item",[front.id]);a.system.design.suspension="heavy";a.system.design.chassis="extraHeavy";
  await a.createEmbeddedDocuments("Item",[structuredClone(PRESETS.grenadeLauncher)]);
  const launcher=a.items.find(item=>item.system.kind==="grenadeLauncher");
  canvas.scene=fixtureScene;
  await command("loadGrenadeLauncher",a,{itemId:launcher.id,rounds:["fragmentation","fragmentation"]});
  await command("assignTurretGunner",a,{itemId:turret.id,person:g.id});
  await command("start");
  await assert.rejects(command("fireGrenadeLauncher",a,{itemId:launcher.id,person:g.id,x:0.25,y:2}),/fires only its weapons/);
  launcher.system.mount="turret";
  await command("fireGrenadeLauncher",a,{itemId:launcher.id,person:g.id,x:0.25,y:2});
  assert.equal(encounter().grenades.at(-1).modifiers.gunnerTurret,1);
});

test("in play a gunner moved to another role between encounters fires the front gun with no turret bonus",async()=>{
  const {p,g,a,target,turret,front}=await scene();
  await command("assignTurretGunner",a,{itemId:turret.id,person:g.id});
  // The two swap seats: the turret's record still names the old gunner.
  a.system.crew.find(entry=>entry.actorId===g.id).role="driver";a.system.crew.find(entry=>entry.actorId===p.id).role="gunner";
  await command("start");
  assert.equal(turret.system.assignedCrew,g.id);
  assert.doesNotMatch(String(await command("attack",a,{itemId:front.id,targetUuid:target.uuid,person:g.id,modifier:0})),/gunnerTurret/);
});
