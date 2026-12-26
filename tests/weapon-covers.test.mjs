// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {construction,weaponSpacesByFacing} from "../module/rules/construction.mjs";
import {sidecarConstruction} from "../module/rules/cycles-trikes.mjs";
import {coverChange,coverQuote,coverClosed,COVER_SOURCE} from "../module/rules/weapon-covers.mjs";
import {declaredWeaponPorts,knownWeapons,weaponDeclaration} from "../module/rules/weapon-declaration.mjs";
import {vehicleWeaponFireBlocker,vehicleWeaponAutomaticBlocker} from "../module/rules/weapon-readiness.mjs";
import {publicationSettingKey} from "../module/rules/publications.mjs";
import {PRESETS} from "../module/data/equipment.mjs";
import {execute} from "../module/services/gameplay.mjs";
import {scene,driver,vehicle,token,command,resetGameplay,gun,phases,saved,owner,observer} from "./support/gameplay-fixture.mjs";

beforeEach(resetGameplay);
function enable(){
  const get=game.settings.get;
  game.settings.get=(s,k)=>k===publicationSettingKey(COVER_SOURCE.publication)?true:get(s,k);
}
function item(fields={}){
  const w=structuredClone(PRESETS.gun);
  Object.assign(w.system,{spaces:1,mount:"front",weaponCover:true,coverClosed:true},fields);
  return w;
}
async function setup({start=true,automatic=false}={}){
  const p=driver("Driver"),q=driver("Mate"),r=driver("Other"),a=vehicle("Car",p),b=vehicle("Other car",r);
  a.system.crew.push({role:"gunner",actorId:q.id});
  game.actors.push(p,q,r,a,b);
  const w=await gun(a),source=token(a,400,1200,0),target=token(b,400,800,180);
  canvas.scene=scene;
  const fit=fitted=>command("configureWeaponCover",a,{itemId:w.id,fitted});
  const change=(closed,person=p)=>command("moveWeaponCover",a,{itemId:w.id,closed,person:person.id});
  const shoot=(person=q)=>command("attack",a,{itemId:w.id,tokenUuid:source.uuid,targetUuid:target.uuid,person:person.id,side:"front",modifier:0});
  if(start){
    enable();
    await fit(true);
    w.system.automatic=automatic;
    await command("start");
  }
  return {a,b,p,q,w,fit,change,shoot};
}

test("concealment covers the weapon, all magazines and protective fittings",()=>{
  assert.deepEqual(coverQuote({spaces:1}),{covered:1,cost:250,weight:50,space:0});
  assert.deepEqual(coverQuote({spaces:2}),{covered:2,cost:500,weight:100,space:0});
  for(const extra of [{componentArmor:{max:2,value:0}},{fireInsulated:true}]){
    assert.deepEqual(coverQuote({spaces:1,magazines:[{}],...extra}),{covered:3,cost:750,weight:150,space:1});
  }
  assert.deepEqual(coverQuote({spaces:2,magazines:[{},{}]}),{covered:4,cost:1000,weight:200,space:1});
});

test("the extra space counts on the facing as well as inside, regardless of position",()=>{
  const plain=construction({items:[item({spaces:3,weaponCover:false})]});
  for(const closed of [false,true]){
    const weapon=item({spaces:3,coverClosed:closed}),stats=construction({items:[weapon]});
    assert.deepEqual([stats.cost-plain.cost,stats.weight-plain.weight,stats.usedSpaces-plain.usedSpaces],[750,150,1]);
    assert.deepEqual(weaponSpacesByFacing([weapon]),{front:4});
    const bad=construction({body:"compact",items:[weapon]});
    assert.match(bad.errors.join(),/one third/);
  }
});

test("sidecars pay once and turret capacity counts the cover space",()=>{
  const sc=weapon=>sidecarConstruction({body:"cycleHeavy",frame:"heavySidecar",side:"right",items:[weapon]});
  const a=sc(item({onSidecar:true,weaponCover:false})),b=sc(item({onSidecar:true}));
  assert.deepEqual([b.cost-a.cost,b.weight-a.weight,b.usedSpaces-a.usedSpaces],[250,50,0]);
  const total=weaponCover=>construction({body:"cycleHeavy",wheels:2,plant:"cycle3",sidecar:"heavySidecar",items:[item({onSidecar:true,weaponCover})]});
  assert.deepEqual([total(true).cost-total(false).cost,total(true).weight-total(false).weight],[250,50]);
  const turret={type:"component",system:{kind:"turret",spaces:3,capacity:3,mount:"top"}};
  assert.match(construction({body:"van",items:[turret,item({mount:"turret",spaces:3})]}).errors.join(),/Turret capacity/);
});

test("concealed ports stay out of public groups and combine with pop-up concealment",()=>{
  const visible=item({weaponCover:false}),hidden=item(),turret=item({mount:"turret",coverClosed:false});
  assert.deepEqual(declaredWeaponPorts([hidden]),[null]);
  assert.equal(weaponDeclaration([visible,hidden])[0].count,1);
  assert.deepEqual(weaponDeclaration([turret,{type:"component",system:{kind:"turret",popUp:true,turretRaised:false}}]),[]);
});

test("source gate, setup and removal, invalid fittings and encounter lock",async()=>{
  const {a,w,fit}=await setup({start:false});
  await assert.rejects(fit(true),/Weapon concealment/);
  enable();
  for(const [field,value] of [["location","cargo"],["quantity",2],["personal",true]]){
    const before=w.system[field];
    w.system[field]=value;
    await assert.rejects(fit(true),/installed/);
    w.system[field]=before;
  }
  await fit(true);
  assert.equal(coverClosed(w.system),true);
  await fit(false);
  assert.equal(coverClosed(w.system),false);
  await command("start");
  await assert.rejects(fit(true),/between encounters/);
  await assert.rejects(command("moveWeaponCover",a,{itemId:w.id,closed:true}),/with concealment/);
});

test("an invalid draft fitting can be removed without restoring the original weapon first",async()=>{
  const {w,fit}=await setup({start:false});
  enable();
  await fit(true);
  w.system.quantity=2;
  await fit(false);
  assert.equal(w.system.weaponCover,false);
  assert.equal(w.system.coverClosed,false);
  await assert.rejects(fit(true),/installed/);
});

test("reveal uses both actions without naming the gun as fired, and a later shot stays known",async()=>{
  const {a,p,q,w,shoot,change}=await setup();
  const blocker=()=>vehicleWeaponFireBlocker({weapon:w,items:a.items.contents,vehicle:a.system,state:saved});
  assert.match(blocker().reason,/Reveal/);
  await assert.rejects(shoot(),/Reveal/);
  await assert.rejects(command("automatic",a,{itemId:w.id,person:p.id}),/Reveal/);
  assert.equal(p.system.lastFired,"");
  assert.deepEqual(weaponDeclaration([w]),[]);
  await change(false);
  assert.equal(p.system.lastFired,`${saved.id}:1`);
  assert.equal(weaponDeclaration([w]).length,1);
  assert.deepEqual(knownWeapons([w],saved),[]);
  assert.match(blocker().reason,/next turn/);
  assert.match(vehicleWeaponAutomaticBlocker({weapon:w,state:saved}).reason,/next turn/);
  await assert.rejects(shoot(),/next turn/);
  await assert.rejects(change(true,q),/already acted/);
  assert.equal(w.system.ammunition.value,20);
  assert.equal(q.system.lastFired,"");
  await phases(5);
  await shoot();
  assert.equal(w.system.ammunition.value,19);
  await assert.rejects(change(true),/already acted/);
  await phases(5);
  await change(true);
  assert.deepEqual(weaponDeclaration([w]),[]);
  assert.equal(knownWeapons([w],saved)[0].name,w.name);
});

test("an owner can close a built cover before the next declaration without refitting it",async()=>{
  const {a,p,w,change}=await setup();
  const close=user=>execute({action:"setWeaponCover",actorUuid:a.uuid,payload:{itemId:w.id,closed:true}},user);
  await change(false);
  await assert.rejects(close(owner),/between encounters/);
  await command("end");
  a.system.initialized=true;
  const action=p.system.lastFired;
  await assert.rejects(close(observer));
  await assert.rejects(execute({action:"configureWeaponCover",actorUuid:a.uuid,payload:{itemId:w.id,fitted:false}},owner),/GM/);
  assert.equal(weaponDeclaration([w]).length,1);
  await close(owner);
  assert.equal(w.system.weaponCover,true);
  assert.equal(w.system.coverTurn,"");
  assert.equal(p.system.lastFired,action);
  await command("start");
  assert.deepEqual(weaponDeclaration([w]),[]);
});

test("a concealed linked member stops the volley before either gun is spent",async()=>{
  const {a,w,q,shoot}=await setup();
  await gun(a);
  const other=a.items.at(-1);
  for(const weapon of [w,other])weapon.system.link="pair";
  await assert.rejects(shoot(),/Reveal/);
  assert.deepEqual([w.system.ammunition.value,other.system.ammunition.value,q.system.lastFired],[20,20,""]);
});

test("a cancelled crew write restores the closed cover and action",async()=>{
  const {w,p,change}=await setup();
  p.update=async()=>undefined;
  await assert.rejects(change(false),/operation was cancelled/);
  assert.equal(coverClosed(w.system),true);
  assert.equal(w.system.coverTurn,"");
});

test("a phase-stamped automatic shot also spends the gun for concealment",()=>{
  assert.throws(()=>coverChange(item({lastFired:"race:1:2"}),false,"race:1"),/already acted/);
  assert.equal(coverChange(item({lastFired:"race:10:2"}),false,"race:1").coverClosed,false);
});

test("GM corrections on a built vehicle reject a facing overflow and refresh speed",async()=>{
  const {a,w,fit}=await setup({start:false});
  enable();
  a.system.initialized=true;
  a.system.design.body="compact";
  for(const face of Object.values(a.system.armor))face.max=face.value=0;
  w.system.spaces=3;
  await assert.rejects(fit(true),/one third/);
  assert.equal(coverClosed(w.system),false);
  w.system.spaces=1;
  a.system.topSpeed=0;
  await fit(true);
  assert.ok(a.system.topSpeed>0);
});

test("scheduled fire waits for the turn after a reveal",async()=>{
  const {w,change}=await setup({automatic:true});
  await phases(5);
  assert.equal(w.system.ammunition.value,20);
  await change(false);
  await phases(5);
  assert.equal(w.system.ammunition.value,20);
  await phases(5);
  assert.equal(w.system.ammunition.value,19);
});
