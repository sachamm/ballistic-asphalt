// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {militaryOf} from "../module/rules/publications.mjs";
import {PRESETS} from "../module/data/equipment.mjs";
import {vehicleArc} from "../module/rules/vehicles.mjs";
import {construction,originalConstruction} from "../module/rules/construction.mjs";
import {brushcutterClearsSmallTree} from "../module/rules/equipment.mjs";
import {storageWeight,ventedLoad,mountChange,PROTECTED_STORAGE,ventRoof,ventDamage,ventsOn} from "../module/rules/vehicle-mounts.mjs";
import {command,driver,vehicle,resetGameplay,token,scene,gun,owner,observer,saved} from "./support/gameplay-fixture.mjs";
import {execute} from "../module/services/gameplay.mjs";

let allowed;
beforeEach(()=>{
  resetGameplay();
  allowed=true;
  const get=game.settings.get;
  game.settings.get=(scope,key)=>key==="publication-catalog-from-hell-1992"?allowed:get(scope,key);
});
function car() {
  const p=driver("Driver"),a=vehicle("Pickup",p);
  game.actors.push(p,a);
  const mark=token(a,0,0,0);
  canvas.scene=scene;
  const fit=(job,item=a.items[0],user=owner)=>execute({action:"refitGear",actorUuid:a.uuid,payload:{job,itemId:item?.id}},user);
  return {a,p,mark,fit};
}
const part=(name,extra={})=>({type:PRESETS[name].type,system:{...structuredClone(PRESETS[name].system),...extra}});

test("pickup cab exchanges cargo for seats before chassis and armor rates, then locks",async()=>{
  const design={body:"pickup",chassis:"standard",suspension:"heavy",armor:{front:10}};
  const values=[0,1,2].map(cabExtension=>construction({...design,cabExtension}));
  const ordinary=values[0];
  assert.deepEqual(values.map(v=>[v.spaces,v.cargoSpaces,v.weight-ordinary.weight,v.cost-ordinary.cost]),[[13,11,0,0],[14,10,100,2500],[15,9,260,3770]]);
  assert.match(construction({body:"van",cabExtension:1}).errors.join(),/pickup/);
  const record=originalConstruction({...design,cabExtension:1});
  assert.throws(()=>originalConstruction(design,record),/cab size/);
  const {a,fit}=car();a.system.design.body="pickup";
  await assert.rejects(fit("cabTwo",null,observer),/own/);
  await fit("cabTwo");assert.equal(a.system.design.cabExtension,2);
  allowed=false;
  await assert.rejects(fit("cabOne"),/allowed/);
  await fit("cabStandard");assert.equal(a.system.design.cabExtension,0);
});

test("a retractable blade spends the action, releases only after five phases and can retract",async()=>{
  const {a,p}=car();
  await command("preset",a,{preset:"retractableBlade"});
  const blade=a.items[0];
  assert.deepEqual([blade.system.cost,blade.system.weight,blade.system.spaces],[250,30,1]);
  await command("start");
  const move=raised=>command("deployTurret",a,{itemId:blade.id,raised,person:p.id});
  const extended=()=>brushcutterClearsSmallTree(a.items.contents);
  await move(true);assert.equal(p.system.lastFired,saved.id+":1");
  await assert.rejects(move(true),/already moving/);
  for(let phase=0;phase<5;phase++){assert.equal(extended(),false);await command("next");}
  assert.equal(extended(),true);
  await move(false);
  for(let phase=0;phase<5;phase++)await command("next");
  assert.equal(extended(),false);
});

test("side turret occupies the standard interior space and turns through its own half circle",()=>{
  const mount=part("sponson1"),weapon=part("gun",{mount:"left",sponson:true});
  const base=construction({body:"midsize"}),stats=construction({body:"midsize",items:[mount,weapon,part("turret1")]});
  assert.equal(stats.usedSpaces-base.usedSpaces,2);
  assert.equal(stats.errors.some(e=>/turret/i.test(e)),false);
  const errors=(items,body="midsize")=>construction({body,items}).errors.join();
  assert.match(errors([weapon]),/room/);
  assert.match(errors([mount,mount]),/per facing/);
  assert.match(errors([mount,weapon,weapon]),/room/);
  assert.match(errors([mount],"subcompact"),/too large/);
  assert.match(errors([part("sponson2",{mount:"front"})]),/left, right or rear/);
  const sees=(x,y)=>vehicleArc({x:0,y:0,rotation:0},{x,y},"left","midsize",{sponson:true});
  assert.ok(sees(-1,8)&&sees(0,-8)&&!sees(1,-8));
});

test("an aimed side turret hit spends side armor and reaches only its mounted gun",async()=>{
  const {a,p,mark,fit}=car();
  await command("preset",a,{preset:"sponson1"});
  await gun(a);const g=a.items.at(-1);await g.update({"system.mount":"left"});
  await fit("mountSide",g);
  await gun(a);const fixed=a.items.at(-1);await fixed.update({"system.mount":"left"});
  const q=driver("Attacker"),b=vehicle("Other car",q);game.actors.push(q,b);
  token(b,-400,0,90);const shot=await gun(b);shot.system.toHit=2;shot.system.damage="2d6";
  a.system.armor.left.value=a.system.armor.left.max=1;
  await command("start");
  const fire=turretPlace=>command("attack",b,{itemId:shot.id,targetUuid:mark.uuid,person:q.id,modifier:0,targetType:"turret",turretPlace});
  await assert.rejects(fire("right"),/exposed half circle/);
  await fire("left");await command("next");
  assert.equal(a.system.armor.left.value,0);
  assert.equal(a.system.armor.top.value,20);
  assert.equal(g.system.durability.value,0);
  assert.equal(fixed.system.durability.value,fixed.system.durability.max);
});

test("protected storage on the first weapon still counts against a full facing",()=>{
  for(const mount of ["front","right","rear","left"]) {
    const weapon=part("launcher",{mount,protectedAmmo:true});
    const more=part("gun",{mount});
    const errors=items=>construction({body:"compact",items}).errors.join();
    assert.doesNotMatch(errors([weapon]),/one third/);
    assert.match(errors([weapon,more]),/one third/);
    assert.match(errors([more,weapon]),/one third/);
  }
});

test("venting respects engine and exposed risks and uses the local roof section",()=>{
  const gas={explosive:true,explosionChance:1},fire={damage:1,exploded:false};
  assert.equal(ventsOn(fire,gas,false,2),true);
  assert.equal(ventsOn(fire,gas,true,2),false);
  assert.equal(ventsOn({...fire,exploded:true},gas,false,1),false);
  assert.equal(ventsOn({damage:0},gas,false,2),false);
  assert.equal(ventRoof("bus40","leftBack"),"topBack");
  assert.equal(ventRoof("bus40","rear"),"topBack");
  assert.equal(ventRoof("midsize","rear"),"top");
  assert.deepEqual(ventDamage({value:18,metal:6},2),{value:0,metal:3});
  assert.deepEqual(ventDamage({value:0,metal:1},1),{value:0,metal:0});
});

test("military protection prices every feed using base weight and cannot be stacked",async()=>{
  assert.equal(PROTECTED_STORAGE.military,true);
  assert.equal(storageWeight(PRESETS.gun.system),null);
  assert.throws(()=>mountChange(PRESETS.gun,"protectAmmo",true),/eligible/);
  const {a,fit}=car();await command("preset",a,{preset:"launcher"});
  const item=a.items[0],data=item.system,dp=data.durability.max;
  data.magazines=[{id:"spare",ammunition:{value:2,max:10}}];
  const before=construction({items:[item]});
  await fit("protectAmmo");
  assert.equal(militaryOf(item),true);
  assert.equal(data.durability.max,dp+2);
  assert.equal(ventedLoad(data).dice,24);
  await assert.rejects(fit("protectAmmo"),/eligible/);
  const after=construction({items:[item]});
  assert.deepEqual([after.cost-before.cost,after.weight-before.weight,after.usedSpaces-before.usedSpaces],[300,50,1]);
  allowed=false;await fit("unprotectAmmo");assert.equal(data.durability.value,dp);
  assert.equal(militaryOf(item),false);
  await assert.rejects(fit("protectAmmo"),/eligible/);
});
