// SPDX-License-Identifier: GPL-3.0-only
// A bus's second turret (issue #28; Compendium 1990 p. 64; Sacha, 2026-12-25). The designer does not offer a bus
// yet, so these tests put the bodies in the body table for this process only.
import test,{after} from "node:test";
import assert from "node:assert/strict";
import {BODIES,construction} from "../module/rules/construction.mjs";
import {BUS_BODIES,busBodyRow} from "../module/rules/oversized.mjs";
import {LONG_FACINGS} from "../module/rules/armor-locations.mjs";
import {BACK_TURRET,aimedTurretPlace,installedTurret,requireWeaponMount,turretFace,turretPlace,vehiclePurchaseMounts} from "../module/rules/turrets.mjs";
import {resetGameplay,driver,vehicle,token,command,phases} from "./support/gameplay-fixture.mjs";

for(const body of Object.keys(BUS_BODIES))BODIES[body]=busBodyRow(body);
after(()=>{for(const body of Object.keys(BUS_BODIES))delete BODIES[body];});
const gun=(mount,spaces=1)=>({type:"weapon",system:{kind:"projectile",mount,location:"equipment",spaces,weight:0,cost:0,quantity:1}});
const turret=(capacity,extra={})=>({type:"gear",system:{kind:"turret",capacity,spaces:0,weight:0,cost:0,location:"equipment",quantity:1,durability:{value:1,max:1},...extra}});
const build=(body,items)=>construction({body,plant:"truckRegular",tire:"standard",crew:1,items});
const problems=(body,items)=>build(body,items).errors.join(" ");

test("every bus takes a front turret and a back turret, each with its own spaces",()=>{
  for(const body of Object.keys(BUS_BODIES)) {
    assert.deepEqual(build(body,[turret(4),turret(4,{mount:BACK_TURRET}),gun("turret",4),gun(BACK_TURRET,4)]).errors,[],body);
    // The back turret's weapons count against the back turret only.
    assert.match(problems(body,[turret(4),turret(2,{mount:BACK_TURRET}),gun("turret",2),gun(BACK_TURRET,3)]),/Back turret: Turret capacity exceeded/,body);
    assert.match(problems(body,[turret(4),turret(5,{mount:BACK_TURRET})]),/Back turret: Turret capacity exceeded/,body);
  }
  // A back turret alone is allowed; a weapon needs the turret at its own place.
  assert.deepEqual(build("bus30",[turret(2,{mount:BACK_TURRET}),gun(BACK_TURRET,2)]).errors,[]);
  assert.match(problems("bus30",[turret(2,{mount:BACK_TURRET}),gun("turret")]),/Turret capacity exceeded or no suitable turret/);
  assert.match(problems("bus30",[turret(2),gun(BACK_TURRET)]),/Back turret: Turret capacity exceeded or no suitable turret/);
});

test("two turrets must sit at different places, and three are refused",()=>{
  assert.match(problems("bus40",[turret(2),turret(2)]),/one toward the front and one toward the back/);
  assert.match(problems("bus40",[turret(2,{mount:BACK_TURRET}),turret(2,{mount:BACK_TURRET})]),/one toward the front and one toward the back/);
  assert.match(problems("bus40",[turret(2,{quantity:2})]),/one toward the front and one toward the back/);
  assert.match(problems("bus40",[turret(2),turret(2,{mount:BACK_TURRET}),turret(1)]),/at most two turrets/);
});

test("only a bus has a back turret, and only one turret holds a gunner",()=>{
  assert.match(construction({body:"van",items:[turret(2,{mount:BACK_TURRET})]}).errors.join(" "),/Only a bus has a second turret/);
  assert.match(construction({body:"van",items:[turret(2),gun(BACK_TURRET)]}).errors.join(" "),/Only a bus has a second turret/);
  assert.match(construction({body:"van",items:[turret(1),turret(1)]}).errors.join(" "),/one installed turret/);
  assert.match(problems("bus40",[turret(4,{manned:true}),turret(4,{mount:BACK_TURRET,manned:true})]),/Only one of a vehicle's turrets can be a gunner's turret/);
  // The gunner takes two spaces of the turret they sit in, front or back.
  assert.deepEqual(build("bus40",[turret(4),turret(4,{mount:BACK_TURRET,manned:true}),gun("turret",4),gun(BACK_TURRET,2)]).errors,[]);
  assert.match(problems("bus40",[turret(4),turret(4,{mount:BACK_TURRET,manned:true}),gun(BACK_TURRET,3)]),/Back turret: Turret capacity exceeded: the gunner takes two/);
});

test("a turret saved before the second mount existed is the front one",()=>{
  // Components are saved with mount "front"; anything but the back mount's own name is the front turret.
  for(const mount of [undefined,"front","turret",""])assert.equal(turretPlace({system:{mount}}),"turret",String(mount));
  assert.equal(turretPlace({system:{mount:BACK_TURRET}}),BACK_TURRET);
  const items=[turret(2,{mount:"front"}),turret(2,{mount:BACK_TURRET,popUp:true,turretRaised:false})];
  assert.equal(installedTurret(items),items[0]);assert.equal(installedTurret(items,BACK_TURRET),items[1]);
  // A weapon fires through its own turret: the lowered back one refuses, the front one does not.
  assert.doesNotThrow(()=>requireWeaponMount(items,{mount:"turret"}));
  assert.throws(()=>requireWeaponMount(items,{mount:BACK_TURRET}),/Raise the concealed turret/);
  assert.throws(()=>requireWeaponMount([items[0]],{mount:BACK_TURRET}),/operational installed mount/);
  // An aimed shot strikes the turret named, or the first that can be seen.
  assert.equal(aimedTurretPlace(items),"turret");assert.equal(aimedTurretPlace(items,BACK_TURRET),null);
  assert.equal(aimedTurretPlace([items[1]]),null);
  assert.equal(aimedTurretPlace([turret(2,{mount:BACK_TURRET})]),BACK_TURRET);
  // The back turret of a long bus sits on the back half of its top; a minibus has one top.
  assert.equal(turretFace("bus40",BACK_TURRET),"topBack");assert.equal(turretFace("bus40","turret"),"top");assert.equal(turretFace("minibus",BACK_TURRET),"top");
});

test("a weapon is bought for the back turret on a bus only",()=>{
  for(const body of Object.keys(BUS_BODIES))assert.ok(vehiclePurchaseMounts(body).includes(BACK_TURRET),body);
  assert.ok(!vehiclePurchaseMounts("van").includes(BACK_TURRET));assert.ok(vehiclePurchaseMounts("van").includes("turret"));
});

let busToken;
function coach(body="bus40") {
  resetGameplay();
  const person=driver("Coach driver"),bus=vehicle("Coach",person);
  Object.assign(bus.system.design,{body,plant:"truckRegular",tire:"standard",wheels:10});
  bus.system.armor=Object.fromEntries((body==="minibus"?["front","rear","left","right","top","underbody"]:LONG_FACINGS).map(place=>[place,{value:10,max:10,metal:0,metalMax:0}]));
  game.actors.push(person,bus);busToken=token(bus,1000,1000,0);busToken.height=body==="minibus"?4/3:8/3;
  return bus;
}
const part=(name,mount,type="weapon",extra={})=>({name,type,system:{kind:type==="weapon"?"projectile":"turret",mount,location:"equipment",weight:0,cost:0,spaces:type==="weapon"?1:0,quantity:1,durability:{value:3,max:3},...(type==="weapon"?{ammunition:{value:20,max:20}}:{capacity:2}),...extra}});
async function twoTurrets(body,before=null) {
  const bus=coach(body);if(before)await before();
  await bus.createEmbeddedDocuments("Item",[part("Front turret","front","component"),part("Back turret",BACK_TURRET,"component"),part("Front gun","turret"),part("Back gun",BACK_TURRET)]);
  await command("build",bus);await command("start");
  const named=name=>bus.items.contents.find(item=>item.name===name);
  return {bus,front:named("Front gun"),back:named("Back gun")};
}

test("fire through the top of a long bus reaches the turret on that half",async()=>{
  const {bus,front,back}=await twoTurrets("bus40");
  // Ten points of armor stop ten of twelve; two reach the weapon in the turret above that half.
  await command("damage",bus,{side:"topBack",amount:12});
  assert.equal(back.system.durability.value,1);assert.equal(front.system.durability.value,3);
  await command("damage",bus,{side:"top",amount:11});
  assert.equal(front.system.durability.value,2);assert.equal(back.system.durability.value,1);
});

test("a shot aimed at a turret strikes the one named",async()=>{
  const {bus,front,back}=await twoTurrets("bus40");
  await command("damage",bus,{side:"topBack",turret:true,turretPlace:BACK_TURRET,amount:12});
  assert.equal(back.system.durability.value,1);assert.equal(front.system.durability.value,3);
  await command("damage",bus,{side:"top",turret:true,amount:11});
  assert.equal(front.system.durability.value,2);assert.equal(back.system.durability.value,1);
});

test("fire through a minibus's one top reaches the weapons of both turrets as one group",async()=>{
  const {bus,front,back}=await twoTurrets("minibus");
  await command("damage",bus,{side:"top",amount:14});
  // Four points come through; one of the two turret weapons, picked like any weapon on a struck side, is destroyed.
  assert.deepEqual([front.system.durability.value,back.system.durability.value].sort(),[0,3]);
});

test("a rifleman aiming at a bus's back turret strikes the back half of its top",async()=>{
  let p;
  const {bus}=await twoTurrets("bus40",async()=>{
    p=driver("Rifleman");p.system.pedestrian={pace:"stationary"};game.actors.push(p);await command("setupPersonal",p,{preset:"heavyAntiVehicleRifle"});
    token(p,600,1150,0);canvas.scene=busToken.parent;
  });
  const target=busToken,rifle=p.items.at(-1),shot={itemId:rifle.id,targetUuid:target.uuid,modifier:30,targetType:"turret"};
  await assert.rejects(command("personalAttack",p,{...shot,turretPlace:"roof"}),/Invalid turret/);
  await command("personalAttack",p,{...shot,turretPlace:BACK_TURRET});await phases(1);
  assert.ok(bus.system.armor.topBack.value<10,"the back half of the top lost armor");assert.equal(bus.system.armor.top.value,10);
  // With no turret named the shot goes to the front one.
  await phases(4);
  await command("personalAttack",p,shot);await phases(1);
  assert.ok(bus.system.armor.top.value<10,"the front half of the top lost armor");
});

test("a back turret takes the same body space as a front one, and can be a rocket platform",()=>{
  const used=items=>build("bus30",items).usedSpaces;
  assert.equal(used([turret(2,{spaces:2,mount:BACK_TURRET})]),used([turret(2,{spaces:2})]));
  assert.equal(used([turret(2,{spaces:2}),turret(2,{spaces:2,mount:BACK_TURRET})]),used([turret(2,{spaces:2})])+2);
  const platform=turret(3,{mount:BACK_TURRET,rocketPlatform:true}),rocket={type:"weapon",system:{kind:"rocket",repairClass:"rocket",disposable:true,mount:BACK_TURRET,location:"equipment",spaces:1,weight:0,cost:0,quantity:1}};
  assert.deepEqual(build("bus30",[platform,rocket]).errors,[]);
  assert.match(problems("bus30",[platform,gun(BACK_TURRET)]),/Back turret: A rocket platform holds only rockets/);
});
