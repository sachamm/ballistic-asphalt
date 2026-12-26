// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {PRESETS} from "../module/data/equipment.mjs";
import {construction} from "../module/rules/construction.mjs";
import {interiorComponents} from "../module/rules/grenade-interior.mjs";
import {responseWeapon} from "../module/rules/laser-web.mjs";
import {vehicleArc} from "../module/rules/vehicles.mjs";
import {reopened} from "./support/data-model.mjs";
import {resetGameplay,driver,vehicle,gun,token,command,saved,scene,phases} from "./support/gameplay-fixture.mjs";

beforeEach(resetGameplay);
const weapon=(change={})=>({type:"weapon",system:{...PRESETS.gun.system,mount:"front",spaces:1,pintle:true,...change}});
test("the standing fitting and optional shield add to the weapon, taking no extra space",()=>{
  for(const spaces of [1,2])for(const shield of [0,10]) {
    const base=construction({items:[PRESETS.sunroof,weapon({spaces,pintle:false})]});
    const stats=construction({items:[PRESETS.sunroof,weapon({spaces,tripodShield:{max:shield}})]});
    assert.deepEqual(stats.errors,base.errors);
    assert.deepEqual([stats.cost-base.cost,stats.weight-base.weight,stats.usedSpaces-base.usedSpaces],[150*spaces+10*shield,20*spaces+4*shield,0]);
  }
  for(const items of [[weapon()],[weapon(),weapon(),PRESETS.sunroof],...[{spaces:3},{quantity:2},{mount:"turret"},{weaponCover:true},{componentArmor:{max:1}},{podSide:"left"},{tripodShield:{max:11}}].map(change=>[PRESETS.sunroof,weapon(change)])])
    assert.match(construction({items}).errors.join(),/standing mount/);
});
test("an interior grenade reaches the body gun but not the exposed standing weapon",()=>{
  const inside=weapon({pintle:false,durability:{value:2}}),outside=weapon({durability:{value:2}});
  assert.deepEqual(interiorComponents([inside,outside]),[inside]);
});
test("the half circle turns with the vehicle and includes both edges",()=>{
  const arc=(x,y,pintle=true)=>vehicleArc({x:0,y:0,rotation:90},{x,y},"right","midsize",{pintle});
  assert.ok(arc(1,0)&&arc(-1,0)&&arc(1,.1)&&!arc(1,-.1)&&!arc(1,.1,false));
});

async function setup({convertible=false,shield=0,start=true,speed=0}={}) {
  const get=game.settings.get;
  game.settings.get=(s,k)=>k==="publication-compendium-2e-1990"||get(s,k);
  const pilot=driver("Pilot"),person=driver("Gunner"),enemy=driver("Enemy"),car=vehicle("Car",pilot),other=vehicle("Other",enemy);
  car.system.speed=speed;
  car.system.crew.push({actorId:person.id,role:"gunner"});
  game.actors.push(pilot,person,enemy,car,other);
  const w=await gun(car),opponent=await gun(other),a=token(car,400,1200,0),b=token(other,400,800,180);
  canvas.scene=scene;
  await command("preset",car,{preset:convertible?"convertibleTop":"sunroof"});
  const fit=(fitted=true,points=shield)=>command("configurePintle",car,{itemId:w.id,fitted,shield:points});
  const stance=operation=>command("sunroof",car,{operation,person:person.id});
  const fire=(p=person)=>command("attack",car,{itemId:w.id,person:p.id,tokenUuid:a.uuid,targetUuid:b.uuid,modifier:20,side:"front"});
  const incoming=targetType=>command("attack",other,{itemId:opponent.id,person:enemy.id,tokenUuid:b.uuid,targetUuid:a.uuid,modifier:20,targetType});
  if(start){await fit();await command("start");}
  return {pilot,person,car,w,a,b,fit,stance,fire,incoming};
}
test("fitting is saved, removable on a draft and locked in play",async()=>{
  const {fit,w}=await setup({start:false});
  await assert.rejects(fit(true,11),/gunshield/);
  await assert.rejects(fit(true,null),/gunshield/);
  await fit(true,4);
  const data=await reopened("weapon",w.system);
  assert.equal(data.pintle,true);
  assert.deepEqual(data.tripodShield,{value:4,max:4});
  await fit(false);
  assert.equal(w.system.pintle,false);
  await fit();await command("start");
  await assert.rejects(fit(false),/construction/);
});
for(const convertible of [false,true])test("stand to shoot from a "+(convertible?"convertible":"sunroof")+", with a manual firing action",async()=>{
  const {car,pilot,person,w,stance,fire,b}=await setup({convertible});
  await assert.rejects(fire(),/stand/);
  await assert.rejects(command("automatic",car,{itemId:w.id,person:person.id}),/by hand/);
  if(convertible)await command("moveConvertible",car,{person:pilot.id,down:true});
  else await stance("open");
  await phases(convertible?5:1);
  await stance("stand");
  await assert.rejects(fire(),/already/);
  await phases(5);
  await assert.rejects(fire(pilot),/stand/);
  if(convertible)await assert.rejects(command("moveConvertible",car,{person:pilot.id,down:false}),/Sit down/);
  b.y=1500;
  await assert.rejects(fire(),/arc/);
  b.y=800;
  await fire();assert.equal(w.system.ammunition.value,19);
});
test("shield intercepts an aimed hit before weapon DP, leaving the car untouched",async()=>{
  const {w,car,incoming}=await setup({shield:2});
  await incoming("pintle");assert.equal(saved.pending[0].pintle,w.id);
  await phases(1);
  assert.deepEqual([w.system.tripodShield.value,w.system.durability.value,car.system.armor.front.value],[0,2,20]);
});
for(const linkedFirst of [false,true])test("standing weapons and links exclude each other, link first = "+linkedFirst,async()=>{
  const {car,w,fit}=await setup({start:false});
  await gun(car);
  const second=car.items.at(-1);
  await command("preset",car,{preset:"weaponLink"});
  const link=car.items.at(-1),connect=()=>command("configureLink",car,{itemId:link.id,members:[w.id,second.id]});
  if(linkedFirst){
    w.system.link="legacy";
    await assert.rejects(fit(),/unlinked/);
    w.system.link="";
    await connect();
    await assert.rejects(fit(),/unlinked/);
    await command("magazine",car,{itemId:link.id,operation:"fitShared"});
    await assert.rejects(fit(),/unlinked/);
    w.system.pintle=true;
    assert.match(construction({items:car.items.contents}).errors.join(),/unlinked/);
  }else{
    await fit();
    await assert.rejects(connect(),/standing mount/);
  }
});

test("fire insulation is only for internal parts, regardless of which fitting goes on first",async()=>{
  const {car,w,fit}=await setup({start:false});
  const jacket=insulated=>command("configureFireInsulation",car,{itemId:w.id,insulated});
  await jacket(true);
  await assert.rejects(fit(),/exposed/);
  await jacket(false);
  await fit();
  await assert.rejects(jacket(true),/installed weapon/);
  assert.equal(w.system.fireInsulated,false);
  // The GM can still correct a built vehicle saved with both options.
  car.system.initialized=true;
  w.system.fireInsulated=true;
  assert.match(construction({items:car.items.contents}).errors.join(),/Remove the fire insulation/);
  await jacket(false);
  assert.equal(w.system.fireInsulated,false);
  await assert.rejects(jacket(true),/installed weapon/);
});

test("a standing dropper needs the gunner and cannot be triggered remotely",async()=>{
  const {w,car,fire,stance}=await setup();
  Object.assign(w.system,{kind:"smoke",mount:"rear"});
  assert.equal(responseWeapon(w,car.system,car.items.contents),false);
  await assert.rejects(fire(),/stand/);
  await stance("open");await phases(1);await stance("stand");await phases(5);
  await fire();
  assert.equal(scene.drawings.length,1);
});

test("a shield hit passes excess to the gunner once, even if injury needs a retry",async()=>{
  const {w,person,stance,incoming}=await setup({shield:1});
  await stance("open");await phases(1);await stance("stand");
  await incoming("sunroof");
  const before=person.system.health.value,amount=saved.pending[0].amount,update=person.update;
  assert.ok(amount>1);
  person.update=async()=>undefined;
  await assert.rejects(phases(1),/cancelled/);
  assert.equal(w.system.tripodShield.value,0);
  person.update=update;
  await phases(1);
  assert.equal(person.system.health.value,before-amount+1);
});

test("shield protects the exposed gunner independently of the weapon",async()=>{
  const {w,person,stance,incoming}=await setup({shield:10});
  await stance("open");await phases(1);await stance("stand");
  await incoming("sunroof");assert.equal(saved.pending[0].gunshield,w.id);
  const before=person.system.health.value;
  await phases(1);
  assert.ok(w.system.tripodShield.value<10);
  assert.equal(person.system.health.value,before);
  assert.equal(w.system.durability.value,3);
});
test("the vehicle sheet sends the selected fitting and shield size",async()=>{
  foundry.applications??={api:{HandlebarsApplicationMixin:Base=>Base},sheets:{ActorSheetV2:class{},ItemSheetV2:class{}}};
  const {BallisticActorSheet}=await import("../module/sheets/record-sheet.mjs");
  const sheet=new BallisticActorSheet();
  sheet._input=(key,numeric)=>key==="pintleShield_gun"&&numeric?5:NaN;
  sheet._command=(action,payload)=>({action,payload});
  const fit=BallisticActorSheet.DEFAULT_OPTIONS.actions.configurePintle;
  for(const fitted of [true,false])assert.deepEqual(fit.call(sheet,null,{dataset:{itemId:"gun",fitted:String(fitted)}}),
    {action:"configurePintle",payload:{itemId:"gun",fitted,shield:fitted?5:0}});
});

test("a cancelled shield save reuses the original die and applies overflow once",async()=>{
  const {car,w,incoming}=await setup({shield:2});
  await incoming("pintle");
  const update=car.update;
  car.update=async function(patch,...args){
    if(patch.items?.some(item=>item._id===w.id))return undefined;
    return update.call(this,patch,...args);
  };
  await assert.rejects(phases(1),/cancelled/);
  assert.equal(w.system.tripodShield.value,2);
  car.update=update;
  const Base=Roll;
  globalThis.Roll=class extends Base{async evaluate(){throw new Error("Unexpected reroll");}};
  await phases(1);
  assert.deepEqual([w.system.tripodShield.value,w.system.durability.value],[0,2]);
});

test("a vault that comes down on the roof loses the mount immediately",async()=>{
  const {car,w,a}=await setup({shield:3,speed:60});
  car.system.turnState.crash={kind:"vault",total:15,distance:"1d6",remaining:1,tireDamage:"3d6",occupantDamage:1,firePenalty:null,direction:1,travelHeading:0,notBefore:0};
  await command("crash",car,{tokenUuid:a.uuid});
  assert.deepEqual([w.system.durability.value,w.system.tripodShield.value],[0,0]);
});

for(const rollSide of [0,1])test("rolling onto the "+(rollSide?"roof removes the weapon":"side leaves it attached"),async()=>{
  const {car,w,a}=await setup({shield:3,speed:60});
  Object.assign(car.system.turnState,{rollSide,crash:{kind:"roll",total:12,damage:"1d6",travelHeading:0,direction:1,started:true,firePenalty:null}});
  await command("crash",car,{tokenUuid:a.uuid});
  assert.deepEqual([w.system.durability.value,w.system.tripodShield.value],rollSide?[0,0]:[3,3]);
});
