// SPDX-License-Identifier: GPL-3.0-only
// The firing arcs of a bus's two turrets (issue #28; Compendium 1990 p. 64; Sacha's ruling, 2026-12-25): the lower
// turret cannot fire into the bus's own end arc that lies beyond the higher one.
import test,{after} from "node:test";
import assert from "node:assert/strict";
import {BODIES} from "../module/rules/construction.mjs";
import {BUS_BODIES,busBodyRow} from "../module/rules/oversized.mjs";
import {LONG_FACINGS} from "../module/rules/armor-locations.mjs";
import {vehicleArc} from "../module/rules/vehicles.mjs";
import {BACK_TURRET,TURRET_BLOCKED,higherTurret,turretBlockedEnd} from "../module/rules/turrets.mjs";
import {resetGameplay,driver,vehicle,token,command} from "./support/gameplay-fixture.mjs";

for(const body of Object.keys(BUS_BODIES))BODIES[body]=busBodyRow(body);
after(()=>{for(const body of Object.keys(BUS_BODIES))delete BODIES[body];});
const mountItem=(mount,extra={})=>({type:"component",system:{kind:"turret",mount,location:"equipment",...extra}});
const both=[mountItem("front"),mountItem(BACK_TURRET)];

test("the lower turret is the one the design does not name, and only it is limited",()=>{
  assert.equal(higherTurret({}),"turret");assert.equal(higherTurret({higherTurret:BACK_TURRET}),BACK_TURRET);
  const bus={body:"bus40"};
  // Front higher (the default): the back turret cannot fire into the front arc.
  assert.equal(turretBlockedEnd(both,bus,BACK_TURRET),"front");assert.equal(turretBlockedEnd(both,bus,"turret"),"");
  // Back higher: the front turret cannot fire into the back arc.
  const backHigh={...bus,higherTurret:BACK_TURRET};
  assert.equal(turretBlockedEnd(both,backHigh,"turret"),"rear");assert.equal(turretBlockedEnd(both,backHigh,BACK_TURRET),"");
  // One turret alone fires all round, wherever it sits.
  assert.equal(turretBlockedEnd([both[1]],bus,BACK_TURRET),"");assert.equal(turretBlockedEnd([both[0]],backHigh,"turret"),"");
  // A lowered concealed turret is out of the way; raised, it is not. A turret in cargo is not installed.
  assert.equal(turretBlockedEnd([mountItem("front",{popUp:true,turretRaised:false}),both[1]],bus,BACK_TURRET),"");
  assert.equal(turretBlockedEnd([mountItem("front",{popUp:true,turretRaised:true}),both[1]],bus,BACK_TURRET),"front");
  assert.equal(turretBlockedEnd([mountItem("front",{location:"cargo"}),both[1]],bus,BACK_TURRET),"");
  // A destroyed higher turret still stands in the way.
  assert.equal(turretBlockedEnd([mountItem("front",{durability:{value:0,max:3}}),both[1]],bus,BACK_TURRET),"front");
  // Other mounts and other vehicles are untouched.
  assert.equal(turretBlockedEnd(both,bus,"left"),"");assert.equal(turretBlockedEnd(both,{body:"van"},BACK_TURRET),"");
});

test("a blocked end takes that arc, and only that arc, from the turret",()=>{
  const pose={x:0,y:0,rotation:0},ahead={x:0,y:-6},behind={x:0,y:6},beside={x:-4,y:0.5},aheadLeft={x:-6,y:-3};
  for(const body of Object.keys(BUS_BODIES)) {
    const arc=(point,mount,blockedEnd)=>vehicleArc(pose,point,mount,body,{blockedEnd});
    assert.equal(arc(ahead,BACK_TURRET,"front"),false,body);assert.equal(arc(behind,BACK_TURRET,"front"),true,body);
    assert.equal(arc(beside,BACK_TURRET,"front"),true,body);assert.equal(arc(aheadLeft,BACK_TURRET,"front"),true,body);
    assert.equal(arc(behind,"turret","rear"),false,body);assert.equal(arc(ahead,"turret","rear"),true,body);
    assert.equal(arc(beside,"turret","rear"),true,body);
    // With nothing blocked a turret fires all round, as before.
    assert.equal(arc(ahead,BACK_TURRET,""),true,body);assert.equal(arc(behind,"turret",""),true,body);
    // A blocked end never touches a fixed mount.
    assert.equal(arc(ahead,"front","front"),true,body);
  }
  assert.equal(vehicleArc(pose,ahead,"turret","van",{blockedEnd:""}),true);
  // On the line between the front arc and a side arc of a long bus both arcs hold the target: it counts as ahead.
  const corner={x:-0.9,y:-2.2};
  assert.equal(vehicleArc(pose,corner,"front","bus40"),true);assert.equal(vehicleArc(pose,corner,"left","bus40"),true);
  assert.equal(vehicleArc(pose,corner,BACK_TURRET,"bus40",{blockedEnd:"front"}),false);
});

test("in play the back turret of a bus cannot fire ahead until the back one is made the higher",async()=>{
  resetGameplay();
  const person=driver("Coach driver"),bus=vehicle("Coach",person),other=driver("Car driver"),car=vehicle("Car",other);
  Object.assign(bus.system.design,{body:"bus40",plant:"truckRegular",tire:"standard",wheels:10});
  bus.system.armor=Object.fromEntries(LONG_FACINGS.map(place=>[place,{value:10,max:10,metal:0,metalMax:0}]));
  game.actors.push(person,bus,other,car);token(bus,1000,1000,0).height=8/3;
  const part=(name,mount,type)=>({name,type,system:{kind:type==="weapon"?"projectile":"turret",mount,location:"equipment",weight:0,cost:0,spaces:type==="weapon"?1:0,quantity:1,durability:{value:3,max:3},...(type==="weapon"?{ammunition:{value:20,max:20},toHit:7,damage:"1d6"}:{capacity:2})}});
  await bus.createEmbeddedDocuments("Item",[part("Front turret","front","component"),part("Back turret",BACK_TURRET,"component"),part("Front gun","turret","weapon"),part("Back gun",BACK_TURRET,"weapon")]);
  await command("build",bus);await command("build",car);
  // The car is straight ahead of the bus, well inside its front arc.
  const target=token(car,1000,200,0);canvas.scene=target.parent;
  await command("start");
  const gun=name=>bus.items.contents.find(item=>item.name===name);
  const shot=name=>command("attack",bus,{itemId:gun(name).id,targetUuid:target.uuid,person:person.id,modifier:0});
  await assert.rejects(shot("Back gun"),new RegExp(TURRET_BLOCKED.slice(0,40)));
  assert.equal(gun("Back gun").system.ammunition.value,20);
  // The refusal spent nothing: the same crew member can still fire this turn.
  bus.system.design.higherTurret=BACK_TURRET;
  await shot("Back gun");assert.equal(gun("Back gun").system.ammunition.value,19);
});
