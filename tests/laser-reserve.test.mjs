// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {driver,vehicle,token,scene,command,resetGameplay,phases,owner,saved} from "./support/gameplay-fixture.mjs";
import {PRESETS} from "../module/data/equipment.mjs";
import {publicationSettingKey} from "../module/rules/publications.mjs";
import {reservePower,workingReserves,electronicsDrain,electronicsPower} from "../module/rules/laser-reserve.mjs";
import {fundsBalance} from "../module/rules/funds-ledger.mjs";
import {itemUpdateRefusal} from "../module/rules/record-locks.mjs";
import {designFor} from "../module/services/gameplay.mjs";
import {tripPower} from "../module/rules/power-supply.mjs";
import {vehicleWeaponFireBlocker} from "../module/rules/weapon-readiness.mjs";
import {fireLinkBlocker} from "../module/rules/link-readiness.mjs";
import {areaSweepBlocker} from "../module/rules/crew-weapon-readiness.mjs";
import {settleDependents} from "../module/services/equipment.mjs";
import {settleJammer,jammerPowered} from "../module/services/radar-jammer.mjs";

const battery="electricLaserBattery";
beforeEach(()=>{
  resetGameplay();canvas.scene=scene;
  const get=game.settings.get;
  game.settings.get=(scope,key)=>key===publicationSettingKey("compendium-2e-1990")?true:get(scope,key);
});
async function fit(car,preset){
  await command("preset",car,{preset});
  return car.items.at(-1);
}
async function setup(...parts){
  const p=driver("Driver"),q=driver("Opponent"),a=vehicle("Car",p),b=vehicle("Target",q);
  if(parts.includes("weaponLink"))a.system.design.chassis="extraHeavy";
  game.actors.push(p,a,q,b);
  const source=token(a,0,400,0),target=token(b,0,0,180);
  const cell=await fit(a,battery),gear=[];
  for(const preset of parts)gear.push(await fit(a,preset));
  await command("build",a);
  const plant=a.items.find(item=>item.system.kind==="plant");
  const shoot=(item=gear[0])=>command("attack",a,{itemId:item.id,person:p.id,tokenUuid:source.uuid,targetUuid:target.uuid,side:"front",modifier:20});
  const recharge=(item=cell)=>command("service",a,{operation:"rechargeReserve",target:item.id});
  return {a,b,p,source,target,plant,cell,gear,shoot,recharge};
}

test("the reserve is priced separately, adds no traction power and remains attached to the plant",async()=>{
  const {a,cell,plant}=await setup();
  const data=PRESETS[battery].system;
  assert.deepEqual([data.cost,data.weight,data.spaces,data.durability.value,data.power],[500,100,1,1,{value:100,max:100}]);
  const other=vehicle("Plain",driver("Other"));
  game.actors.push(other);await command("build",other);
  assert.deepEqual(a.system.power,other.system.power);
  const total=()=>reservePower(a.system,a.items.contents);
  assert.equal(total(),100);
  cell.system.power.value=37;await command("build",a);
  assert.equal(total(),37);
  for(const property of ["value","max"])assert.ok(itemUpdateRefusal({parent:a,system:cell.system},{["system.power."+property]:200},owner));
  for(const [key,value] of [["location","cargo"],["onSidecar",true],["quantity",2]]){
    const previous=cell.system[key];cell.system[key]=value;
    assert.equal(total(),0);cell.system[key]=previous;
  }
  plant.system.durability.value=0;
  assert.equal(total(),0);await settleDependents(a);assert.equal(cell.system.durability.value,0);
});

test("trailers refuse a reserve before installation",async()=>{
  const p=driver("Pilot"),a=vehicle("Trailer",p);
  game.actors.push(p,a);
  for(const body of ["trailerMini","semiFlatbed"]){
    a.system.design.body=body;
    await assert.rejects(fit(a,battery),/trailer cannot fit/i);
    assert.equal(a.items.length,0);
  }
});

test("combustion engines retain their existing store and cannot fit the electric accessory",async()=>{
  const {a,plant}=await setup(battery);
  a.system.design.plant="gas200";plant.system.gas={engine:"gas200"};
  assert.equal(electronicsPower(a.system,a.items.contents),a.system.power.value);
  await assert.rejects(fit(a,battery),/combustion/);
  assert.equal(designFor(a).errors.filter(reason=>reason.includes("The electric laser reserve requires")).length,1);
});

test("a laser fires with no traction charge, then draws the balance from the plant",async()=>{
  const {a,cell,gear:[laser],shoot}=await setup("laser");
  cell.system.power.value=3;a.system.power.value=0;
  await command("start");
  const ready=()=>vehicleWeaponFireBlocker({weapon:laser,items:a.items.contents,vehicle:a.system,state:saved});
  assert.equal(ready(),null);
  assert.equal(areaSweepBlocker({weapon:laser,items:a.items.contents,system:a.system,state:saved}),null);
  await shoot();assert.deepEqual([a.system.power.value,cell.system.power.value],[0,1]);
  await phases(5);
  assert.ok(ready());await assert.rejects(shoot(),/empty|power|ammunition/i);
  assert.equal(cell.system.power.value,1);
  a.system.power.value=1;
  await shoot();assert.deepEqual([a.system.power.value,cell.system.power.value],[0,0]);
});

test("two batteries supply one linked volley, with no partial debit when short",async()=>{
  const {a,gear:[,first,second,link],shoot}=await setup(battery,"laser","laser","weaponLink");
  await command("configureLink",a,{itemId:link.id,members:[first.id,second.id]});
  const cells=workingReserves(a.system,a.items.contents);
  assert.deepEqual(workingReserves(a.system,[...a.items.contents].reverse()),cells);
  cells[0].system.power.value=2;cells[1].system.power.value=1;
  a.system.power.value=0;
  await command("start");
  const gate=()=>fireLinkBlocker({link,items:a.items.contents,vehicle:a.system,state:saved});
  assert.match(gate().reason,/power/);await assert.rejects(shoot(link),/power/i);
  assert.deepEqual(cells.map(item=>item.system.power.value),[2,1]);
  a.system.power.value=1;assert.equal(gate(),null);
  await shoot(link);
  assert.deepEqual(cells.map(item=>item.system.power.value),[0,0]);assert.equal(a.system.power.value,0);
});

test("a timed beam stops when the combined supply cannot pay for another shot",async()=>{
  const {a,p,cell,gear:[weapon]}=await setup("laser","weaponTimer");
  a.system.power.value=0;cell.system.power.value=4;
  await command("start");
  await command("automatic",a,{person:p.id,itemId:weapon.id,timer:{mode:"absolute",turn:1,phase:1,shots:"empty"}});
  await phases(5);
  assert.equal(cell.system.power.value,2);assert.equal(weapon.system.automatic,true);
  await phases(5);
  assert.equal(cell.system.power.value,0);assert.equal(weapon.system.automatic,false);
});

test("a fractional weapon keeps its half unit across a reserve draw",async()=>{
  const {a,cell,shoot}=await setup("needleGun");
  a.system.power.value=0;cell.system.power.value=1;
  await command("start");await shoot();
  assert.deepEqual([a.system.power.value,a.system.powerCredit,cell.system.power.value],[0,0.5,0]);
  await phases(5);await shoot();
  assert.deepEqual([a.system.power.value,a.system.powerCredit,cell.system.power.value],[0,0,0]);
});

test("a trip can spend reserve units on its radar but never on movement",async()=>{
  const {a,cell}=await setup("radar"),{topSpeed}=a.system;
  const drive=tripPower({max:a.system.power.max,topSpeed,speed:50,miles:50});
  const trip=()=>command("service",a,{operation:"trip",speed:50,miles:50,sensors:["radar"]});
  a.system.power.value=drive-1;
  await assert.rejects(trip(),/propulsion/);assert.equal(cell.system.power.value,100);
  await assert.rejects(command("service",a,{operation:"trip",speed:50,miles:50}),/about [0-9]+ miles at 50 mph/);
  a.system.power.value=drive;cell.system.power.value=9;
  await assert.rejects(trip(),/sensors need 10 units.*can supply 9/);
  assert.deepEqual([a.system.power.value,cell.system.power.value],[drive,9]);
  cell.system.power.value=100;await trip();
  assert.deepEqual([a.system.power.value,cell.system.power.value],[0,90]);
});

test("a paid recharge fills one cell and saves its time and service entry independently",async()=>{
  const {a,cell,gear:[second],recharge}=await setup(battery);
  a.system.power.value=3;cell.system.power.value=45;second.system.power.value=20;
  await assert.rejects(recharge(),/requires/);
  await command("adjustServiceFunds",a,{amount:100,note:"Reserve"});
  const funds=()=>fundsBalance(a.system.service);
  await recharge();
  assert.deepEqual([a.system.power.value,cell.system.power.value,second.system.power.value],[3,100,20]);
  assert.equal(funds(),90);assert.equal(a.system.service.minutes,2);
  assert.equal(a.system.service.log.at(-1).operation,"rechargeReserve");
  await assert.rejects(recharge(),/fully charged/);
  await command("service",a,{operation:"recharge"});
  assert.equal(second.system.power.value,20);
  await command("start");
  await assert.rejects(recharge(second),/between encounters/);
});

test("the last reserve unit runs a jammer for one minute, and only once",async()=>{
  const {a,cell,p}=await setup("radarJammer");
  a.system.power.value=0;cell.system.power.value=1;
  await command("start");assert.equal(jammerPowered(a),true);
  await command("switchJammer",a,{person:p.id,on:true});
  a.system.turnState.jammerUse={encounter:saved.id,phases:299,through:-1};
  await settleJammer(a,saved);await settleJammer(a,saved);
  assert.equal(cell.system.power.value,0);
  assert.equal(jammerPowered(a),false);assert.equal(a.system.turnState.jammer,null);
});

test("a laser sweep spends its charge only once across both targets",async()=>{
  const {a,p,cell,gear:[laser]}=await setup("laser");
  const targets=["One","Two"].map((name,i)=>{
    const walker=driver(name);
    walker.system.pedestrian={pace:"stationary"};
    walker.system.bodyArmor={value:40,max:40};
    game.actors.push(walker);
    return token(walker,i*40,100,0).uuid;
  });
  a.system.power.value=0;
  await command("start");
  await command("areaSweep",a,{itemId:laser.id,person:p.id,targetUuids:targets,modifier:20});
  assert.deepEqual([cell.system.power.value,a.system.power.value],[98,0]);
});

test("a seated tripod laser draws from the carrier's battery",async()=>{
  const p=driver("Driver"),gunner=driver("Gunner"),foe=driver("Target"),a=vehicle("Van",p);
  a.system.design.body="van";
  a.system.crew.push({actorId:gunner.id,role:"tripodGunner"});
  gunner.system.onFoot=false;gunner.system.seatedVehicle=a.uuid;
  foe.system.pedestrian={pace:"stationary"};
  game.actors.push(p,gunner,foe,a);
  token(a,0,400,0);
  const target=token(foe,400,400,0);
  const cell=await fit(a,battery);
  await command("setupTripod",gunner,{preset:"lightLaser"});
  await command("build",a);
  a.system.power.value=0;
  await command("start");
  await command("fireTripod",gunner,{itemId:gunner.items.at(-1).id,targetUuid:target.uuid,firingSide:"right",modifier:10});
  assert.deepEqual([cell.system.power.value,a.system.power.value],[99,0]);
});

test("electronic loads cannot overdraft the reserve",()=>{
  assert.throws(()=>electronicsDrain({power:{value:0}},[],1),/Insufficient/);
});
