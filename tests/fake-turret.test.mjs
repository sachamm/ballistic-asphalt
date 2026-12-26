// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {PRESETS} from "../module/data/equipment.mjs";
import {construction} from "../module/rules/construction.mjs";
import {aimedTurretPlace,requireWeaponMount,turretBlockedEnd} from "../module/rules/turrets.mjs";
import {stationErrors} from "../module/rules/earth-station.mjs";
import {podErrors} from "../module/rules/weapon-pods.mjs";
import {sunroofErrors} from "../module/rules/sunroof.mjs";
import {weaponDeclaration} from "../module/rules/weapon-declaration.mjs";
import {concealEquipmentRows,weaponConcealedFrom} from "../module/sheets/weapon-concealment.mjs";
import {reopened} from "./support/data-model.mjs";
import {resetGameplay,driver,vehicle,gun,token,command,saved,scene,phases} from "./support/gameplay-fixture.mjs";

beforeEach(resetGameplay);
function item(key,fields={}) {
  const result=structuredClone(PRESETS[key]);
  Object.assign(result.system,fields);
  return result;
}
const fake=(fields={})=>item("fakeTurret",fields);
const ports=(mount="turret",quantity=1)=>item("fakeWeapon",{mount,quantity});
test("the empty decoy and any number of imitations add weight and price without a space charge",()=>{
  const base=construction({items:[]});
  for(const count of [0,1,7]) {
    const items=[fake(),...(count?[ports("turret",count)]:[])],stats=construction({items});
    assert.deepEqual(stats.errors,[]);
    assert.deepEqual([stats.cost-base.cost,stats.weight-base.weight,stats.usedSpaces-base.usedSpaces],[250+100*count,50+20*count,0]);
    assert.equal(aimedTurretPlace(items),"turret");
    assert.throws(()=>requireWeaponMount(items,{mount:"turret"},{}),/operational/);
  }
});

test("reserve a real roof position without granting weapon capacity",()=>{
  for(const other of [fake(),item("sunroof"),item("turret1"),item("convertibleTop"),item("gun",{mount:"turret"}),item("searchlight",{mount:"turret"})])
    assert.ok(construction({items:[fake(),other]}).errors.length,other.name);
  for(const change of [{mount:"left"},{mount:"turretBack"},{quantity:2},{manned:true},{onSidecar:true},{popUp:true},{universal:true},{capacity:1}])
    assert.equal(construction({items:[fake(change)]}).valid,false,JSON.stringify(change));
  assert.equal(construction({body:"subcompact",items:[fake()]}).valid,false);
  assert.equal(construction({items:[fake({location:"cargo"}),ports()]}).valid,false);
  assert.equal(aimedTurretPlace([fake({location:"cargo"})]),null);
  const items=[item("turret1"),fake({mount:"turretBack"}),ports("turretBack")];
  assert.equal(aimedTurretPlace(items,"turretBack"),"turretBack");
  assert.equal(turretBlockedEnd(items,{body:"bus40",higherTurret:"turretBack"},"turret"),"rear");
  items[1].system.durability.value=0;
  assert.equal(aimedTurretPlace(items,"turretBack"),null);
  assert.equal(aimedTurretPlace(items),"turret");
  assert.equal(turretBlockedEnd(items,{body:"bus40",higherTurret:"turretBack"},"turret"),"");
  assert.deepEqual(weaponDeclaration(items),[]);
});

test("a rear decoy keeps its price and weight beside a bus sunroof",()=>{
  const build=items=>construction({body:"bus40",plant:"truckRegular",tire:"standard",items});
  const base=build([item("sunroof")]),stats=build([item("sunroof"),fake({mount:"turretBack"})]);
  assert.deepEqual(stats.errors,[]);
  assert.deepEqual([stats.cost-base.cost,stats.weight-base.weight,stats.usedSpaces-base.usedSpaces],[250,50,0]);
});

test("roof refit checks also see the occupied position on saved items",()=>{
  assert.match(stationErrors([fake(),item("earthStation")]).join(),/turret/);
  assert.match(podErrors([fake(),{kind:"weaponPod",mount:"top",capacity:1}],"midsize").join(),/turret/);
  assert.match(sunroofErrors([fake(),item("sunroof")],"midsize").join(),/turret/);
  assert.deepEqual(sunroofErrors([fake({mount:"turretBack"}),item("sunroof")],"bus40"),[]);
});

test("a public row and inspection permissions match a regular empty turret",()=>{
  const row=part=>{
    const parent={documentName:"Actor",type:"vehicle",testUserPermission:()=>false};
    Object.assign(part,{id:"one",documentName:"Item",parent});
    const rows=[{id:part.id,name:part.name}];
    assert.equal(weaponConcealedFrom(part,{}),true);
    assert.equal(weaponConcealedFrom(part,{isGM:true}),false);
    assert.equal(concealEquipmentRows(rows,[part],{inspector:true}),rows);
    return concealEquipmentRows(rows,[part]);
  };
  assert.deepEqual(row(fake()),row(item("turret1")));
  for(const change of [{onSidecar:true},{location:"cargo"}]) {
    const part=Object.assign(item("turret1",change),{id:"real"}),rows=[{id:part.id,name:part.name}];
    assert.deepEqual(concealEquipmentRows(rows,[part]),rows);
  }
  assert.equal(row(fake())[0].name,"Turret");
  assert.deepEqual(row(fake({durability:{value:0,max:1}})),[]);
  assert.deepEqual(row(fake({location:"cargo"})),[]);
  const items=[fake(),ports("turret",3)];
  assert.equal(weaponDeclaration(items)[0].count,3);
  assert.equal(weaponDeclaration(items,{revealDecoys:true})[0].decoys,3);
});

async function setup(personal="") {
  const pilot=driver("Pilot"),enemy=driver("Enemy"),car=vehicle("Car",pilot),other=vehicle("Other",enemy);
  game.actors.push(pilot,enemy,car,other);
  const a=token(car,400,1200,0),b=token(other,400,800,180),w=await gun(other);
  canvas.scene=scene;
  await assert.rejects(command("preset",car,{preset:"fakeTurret"}),/which this world does not allow/);
  const get=game.settings.get;
  game.settings.get=(s,k)=>k==="publication-compendium-2e-1990"||get(s,k);
  await command("preset",car,{preset:"fakeTurret"});
  await command("preset",car,{preset:"fakeWeapon"});
  const [decoy,port]=car.items.contents;
  await port.update({"system.mount":"turret"});
  assert.equal((await reopened("component",decoy.system)).kind,"fakeTurret");
  const person=driver("Pedestrian");
  if(personal){
    person.system.pedestrian={pace:"stationary"};
    game.actors.push(person);
    token(person,800,1200,270);
    if(personal==="fireTripod")await command("setupTripod",person,{preset:"gun",initialMode:"laidDown"});
    else await command("setupPersonal",person,{preset:"antiVehicleRifle"});
  }
  await command("build",car);
  await command("start");
  const shoot=(aim={targetType:"turret"})=>command("attack",other,{itemId:w.id,person:enemy.id,tokenUuid:b.uuid,targetUuid:a.uuid,modifier:20,...aim});
  const fire=()=>command(personal,person,{itemId:person.items[0].id,targetUuid:a.uuid,targetType:"turret",modifier:20});
  return {car,other,decoy,pilot,shoot,w,fire};
}
test("shots aimed at a turret break the imitation once and never reach top armor",async()=>{
  const {car,decoy,shoot,pilot}=await setup();
  await assert.rejects(command("automatic",car,{person:pilot.id,itemId:decoy.id}),/weapon/);
  const roof=structuredClone(car.system.armor.top);
  await shoot();
  assert.equal(saved.pending[0].fakeTurret,decoy.id);
  saved.pending.push(structuredClone(saved.pending[0]));
  assert.match(await phases(1),/fake turret destroyed/i);
  assert.equal(decoy.system.durability.value,0);
  assert.deepEqual(car.system.armor.top,roof);
  assert.deepEqual(weaponDeclaration(car.items.contents),[]);
  await phases(5);
  await assert.rejects(shoot(),/no exposed/);
});
for(const mode of ["personalAttack","fireTripod"])test(mode+" can target the rotating decoy",async()=>{
  const {car,fire,decoy}=await setup(mode);
  const roof=structuredClone(car.system.armor.top);
  await fire();assert.equal(saved.pending[0].fakeTurret,decoy.id);
  await phases(1);
  assert.equal(decoy.system.durability.value,0);
  assert.deepEqual(car.system.armor.top,roof);
});

test("a trike top hit also strikes its exposed imitation",async()=>{
  const {car,decoy,shoot}=await setup();
  Object.assign(car.system.design,{body:"trikeMedium",wheels:3});
  const roof=structuredClone(car.system.armor.top);
  await shoot({side:"top"});
  assert.equal(saved.pending[0].fakeTurret,decoy.id);
  await phases(1);
  assert.equal(decoy.system.durability.value,0);
  assert.deepEqual(car.system.armor.top,roof);
});

test("a hit reduced to zero damage leaves the imitation in place",async()=>{
  const {car,decoy,shoot}=await setup();
  const roof=structuredClone(car.system.armor.top);
  await shoot();
  saved.pending[0].amount=0;
  await phases(1);
  assert.equal(decoy.system.durability.value,1);
  assert.deepEqual(car.system.armor.top,roof);
});

test("a removed target cannot stall the queue or redirect the hit",async()=>{
  const {car,decoy,shoot}=await setup();
  const roof=structuredClone(car.system.armor.top);
  await shoot();
  decoy.system.location="cargo";
  const before=car.system.handling;
  assert.match(await phases(1),/no longer present/);
  assert.equal(car.system.handling,before);
  assert.equal(saved.pending.length,0);
  assert.equal(decoy.system.durability.value,1);
  assert.deepEqual(car.system.armor.top,roof);
});

test("ten points against a fake turret cost D3 even though the roof takes nothing",async()=>{
  const {car,decoy,shoot}=await setup();
  const roof=structuredClone(car.system.armor.top),before=car.system.handling;
  await shoot();
  saved.pending[0].amount=10;
  await phases(1);
  assert.equal(car.system.handling,before-3);
  assert.equal(decoy.system.durability.value,0);
  assert.deepEqual(car.system.armor.top,roof);
});

test("a grouped hit applies the shared hazard once after a cancelled control save",async()=>{
  const {car,decoy,shoot}=await setup();
  const roof=structuredClone(car.system.armor.top),before=car.system.handling;
  await shoot();
  const hit=saved.pending[0];
  Object.assign(hit,{amount:3,controlAmount:0});
  saved.pending.push({...hit,controlAmount:6});
  const update=car.update;
  let losses=0;
  car.update=async function(patch,...args){
    if(patch.items?.some(item=>item._id===decoy.id))losses++;
    if("system.handling" in patch)return undefined;
    return update.call(this,patch,...args);
  };
  await assert.rejects(phases(1),/cancelled/);
  assert.equal(car.system.handling,before);
  assert.equal(decoy.system.durability.value,0);
  assert.equal(saved.pending.length,1);
  car.update=async function(patch,...args){
    if(patch.items?.some(item=>item._id===decoy.id))losses++;
    return update.call(this,patch,...args);
  };
  await phases(1);
  assert.equal(car.system.handling,before-2);
  assert.equal(losses,1);
  assert.deepEqual(car.system.armor.top,roof);
});

test("a refused save leaves the same hit pending and preserves roof armor on retry",async()=>{
  const {car,decoy,shoot}=await setup();
  const roof=structuredClone(car.system.armor.top);
  await shoot();
  const update=car.update;
  car.update=async function(patch,...args){
    if(patch.items?.some(item=>item._id===decoy.id))return undefined;
    return update.call(this,patch,...args);
  };
  await assert.rejects(phases(1),/cancelled/);
  assert.equal(decoy.system.durability.value,1);
  car.update=update;await phases(1);
  assert.equal(decoy.system.durability.value,0);
  assert.deepEqual(car.system.armor.top,roof);
});
