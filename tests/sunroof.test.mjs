// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {PRESETS} from "../module/data/equipment.mjs";
import {construction} from "../module/rules/construction.mjs";
import {sunroofErrors,sunroofStatus,throughSunroof} from "../module/rules/sunroof.mjs";
import {reopened} from "./support/data-model.mjs";
import {resetGameplay,driver,vehicle,gun,token,command,saved,scene,phases} from "./support/gameplay-fixture.mjs";

beforeEach(resetGameplay);
test("the sunroof uses the turret position above the crew, leaving a separate aft position alone",()=>{
  const roof=PRESETS.sunroof,turret={kind:"turret"};
  for(const body of ["compact","trikeMedium","van","cabLongHood","bus30"])assert.deepEqual(sunroofErrors([roof],body),[]);
  for(const body of ["cycleHeavy","trikeLight","subcompact"])assert.ok(construction({body,items:[roof]}).errors.some(error=>error.includes("sunroof")));
  for(const item of [roof,turret,PRESETS.rocketPlatform1,PRESETS.earthStation,{kind:"weaponPod",mount:"top"},{kind:"carTopCarrier"}])
    assert.ok(sunroofErrors([roof,item],"van").length);
  assert.deepEqual(sunroofErrors([roof,{...turret,mount:"turretBack"}],"bus40"),[]);
  assert.deepEqual(sunroofErrors([{...roof.system,location:"cargo"},turret],"subcompact"),[]);
  for(const change of [{quantity:2},{mount:"left"},{onSidecar:true}])assert.ok(sunroofErrors([{...roof.system,...change}],"van").length);
});

async function setup(role="passenger",heading=180) {
  const get=game.settings.get;
  game.settings.get=(scope,key)=>key==="publication-compendium-2e-1990"||get(scope,key);
  const pilot=driver("Pilot"),person=driver("Passenger"),car=vehicle("Car",pilot),enemy=driver("Other"),other=vehicle("Opponent",enemy);
  car.system.crew.push({actorId:person.id,role});
  for(const p of [pilot,person,enemy])Object.assign(p.system,{onFoot:false,seatedVehicle:p===enemy?other.uuid:car.uuid});
  game.actors.push(pilot,person,car,enemy,other);
  const a=token(car,100,400,0),b=token(other,100,0,heading);canvas.scene=scene;
  await command("preset",car,{preset:"sunroof"});
  for(const p of [person,enemy])await command("setupPersonal",p,{preset:"lightPistol"});
  const weapon=await gun(other);
  await command("start");
  const use=(operation,p=person)=>command("sunroof",car,{operation,person:p.id});
  const attack=()=>command("attack",other,{itemId:weapon.id,person:enemy.id,tokenUuid:b.uuid,targetUuid:a.uuid,targetType:"sunroof",modifier:20});
  const fire=(p=person)=>command("personalAttack",p,{itemId:p.items[0].id,targetUuid:p===person?b.uuid:a.uuid,targetType:p===person?"body":"sunroof",modifier:20});
  const hit=(amount=1,extra={})=>saved.pending.push({actorUuid:car.uuid,side:"top",amount,weapon:true,travelHeading:0,...extra});
  return {pilot,person,car,roof:car.items[0],use,hit,attack,fire,enemy};
}

test("one phase across the turn boundary, a firing action per stance and one place to stand",async()=>{
  const {car,roof,pilot,person,use}=await setup();
  const status=()=>sunroofStatus(car.items.contents,saved);
  saved.phase=5;
  await assert.rejects(use("stand"),/Open the sunroof/);
  await use("open",pilot);
  assert.equal(pilot.system.lastFired,"");
  assert.deepEqual(status(),{open:false,moving:true});
  assert.deepEqual((await reopened("component",roof.system)).sunroofMove,{encounter:saved.id,due:5,open:true});
  await assert.rejects(use("stand"),/moving/);
  await phases(1);
  assert.deepEqual(status(),{open:true,moving:false});
  await assert.rejects(use("stand",pilot),/passenger or gunner/);
  saved.movementStarted=true;await assert.rejects(use("stand"),/before movement/);saved.movementStarted=false;
  await use("stand");
  assert.equal(person.system.lastFired,saved.id+":2");
  assert.deepEqual((await reopened("driver",person.system)).sunroofSeat,{encounter:saved.id,vehicle:car.uuid});
  await assert.rejects(use("stand"),/occupied/);
  await assert.rejects(use("close",pilot),/Sit down/);
  await assert.rejects(use("sit"),/already acted/);
  await phases(5);await use("sit");await use("close",pilot);
  assert.deepEqual(status(),{open:true,moving:true});
  await phases(1);assert.deepEqual(status(),{open:false,moving:false});
});

test("the opening affects top shots only, after opening and through the closing phase",async()=>{
  const {car,use,hit}=await setup();
  await use("open");hit(1);await phases(1);
  assert.equal(car.system.armor.top.value,19);
  hit(1,{side:"front"});await phases(1);assert.equal(car.system.armor.front.value,19);
  hit(1,{collision:true});await phases(1);assert.equal(car.system.armor.top.value,18);
  hit(3,{burst:true});assert.match(await phases(1),/open sunroof: area-effect split, 2 direct/);
  assert.equal(car.system.armor.top.value,17);
  await use("close");hit(1);
  assert.match(await phases(1),/open sunroof: .*1 direct/);
  assert.equal(car.system.armor.top.value,17);
});

test("a cancelled top hit uses its original bypass die on retry",async()=>{
  const {car,use,hit}=await setup();
  await use("open");await phases(1);hit();
  const update=car.update;
  car.update=async function(change,...args){
    if("system.armor.top.value" in change)return undefined;
    return update.call(this,change,...args);
  };
  await assert.rejects(phases(1),/cancelled/);
  car.update=update;
  const Roll=globalThis.Roll;
  globalThis.Roll=class extends Roll {
    async evaluate(){await super.evaluate();if(this.formula==="1d6"){this.total=6;this.dice[0].results[0].result=6;}return this;}
  };
  try {
    assert.match(await phases(1),/record.*armor absorbed 0.*1 penetrated/);
    assert.equal(car.system.armor.top.value,20);
  } finally {globalThis.Roll=Roll;}
});

test("a gunner can fire forward from the roof and a vehicle shot targets the person at −5",async()=>{
  const {use,fire,attack,person,car}=await setup("gunner");
  await assert.rejects(fire(),/arc/);
  await use("open");await phases(1);await assert.rejects(attack(),/Nobody/);
  await use("stand");await phases(5);
  assert.equal(throughSunroof(car,person,saved),true);
  await fire();assert.match(await attack(),/location.*-5/);
  assert.equal(saved.pending.at(-1).actorUuid,person.uuid);
  await phases(1);assert.ok(person.system.health.value<3);assert.equal(car.system.armor.front.value,20);
});

test("a hand weapon can aim at an exposed passenger, and a cancelled stance costs no action",async()=>{
  const {person,car,enemy,use,fire}=await setup("passenger",270);
  await use("open");await phases(1);
  const update=person.update;person.update=async()=>undefined;
  await assert.rejects(use("stand"),/saved stance/);person.update=update;
  assert.equal(person.system.lastFired,"");
  await use("stand");
  assert.match(await fire(enemy),/location.*-5/);
  assert.equal(saved.pending.at(-1).actorUuid,person.uuid);
  const next={...saved,id:"another"};
  assert.equal(throughSunroof(car,person,next),false);
  assert.equal(sunroofStatus(car.items.contents,next).open,false);
});
