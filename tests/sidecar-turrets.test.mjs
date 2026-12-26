// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {sidecarConstruction,sidecarArc} from "../module/rules/cycles-trikes.mjs";
import {SIDECAR_PLATES,SIDECAR_TURRET_SOURCE} from "../module/rules/sidecar-turrets.mjs";
import {requireWeaponMount} from "../module/rules/turrets.mjs";
import {shotHeightModifier} from "../module/services/aim-height.mjs";
import {publicationSettingKey} from "../module/rules/publications.mjs";
import {sidecarFrameQuote} from "../module/rules/purchases.mjs";
import {vehicleWeaponFireBlocker} from "../module/rules/weapon-readiness.mjs";
import {designFor} from "../module/services/gameplay.mjs";
import {driver,vehicle,gun,scene,saved,token,command,phases,resetGameplay} from "./support/gameplay-fixture.mjs";

const armor=Object.fromEntries(SIDECAR_PLATES.map(face=>[face,1]));
const weapon=(spaces=1,mount="turret")=>({type:"weapon",system:{onSidecar:true,mount,spaces}});
const design=(frame,extra={})=>sidecarConstruction({frame,armor,...extra});
beforeEach(resetGameplay);
test("both turret frames include one independent body space, the wheel and five plates",()=>{
  for(const [size,cost,weight,maxLoad] of [[1,1500,250,550],[2,2500,450,800]]) {
    const frame="turretSidecar"+size,row=design(frame,{items:[weapon(size),weapon(1,"front")]});
    assert.deepEqual(row.errors,[]);
    assert.equal(row.cost,cost+50+25);
    assert.equal(row.weight,weight+15+5*(size===1?5:6));
    assert.equal(row.maxLoad,maxLoad);assert.equal(row.usedSpaces,size+1);
    assert.equal(design("universalSidecar"+size,{suspension:"heavy"}).cost,cost*3+1000+75);
    assert.match(design(frame,{items:[weapon(size+1)]}).errors.join(),/turret capacity/);
    assert.match(design(frame,{items:[weapon(2,"rear")]}).errors.join(),/one body space/);
    assert.match(design(frame,{passenger:true}).errors.join(),/no passenger/);
    for(const side of SIDECAR_PLATES) {
      const bare={...armor,[side]:0};
      assert.match(design(frame,{armor:bare}).errors.join(),/Armor each/);
      assert.ok(design(frame,{armor:bare,metal:{[side]:1}}).valid);
    }
  }
});
test("the boundary includes straight ahead and behind on either side and rotates with the cycle",()=>{
  for(const side of ["left","right"]) {
    const arc=(x,y)=>sidecarArc({x:0,y:0,rotation:90},{x,y},"turret",side);
    assert.ok(arc(1,0)&&arc(-1,0));assert.equal(arc(1,1),side==="right");assert.equal(arc(-1,-1),side==="left");
  }
  assert.throws(()=>requireWeaponMount([],weapon().system,{design:{sidecar:"lightSidecar"},sidecar:{attached:true}}),/attached turret/);
});
const allow=()=>{const get=game.settings.get;game.settings.get=(scope,key)=>key===publicationSettingKey(SIDECAR_TURRET_SOURCE.publication)?true:get(scope,key);};
async function rig(frame="turretSidecar1",side="right") {
  allow();
  const p=driver("Pilot"),a=vehicle("Cycle",p);
  p.system.mechanic=3;game.actors.push(p,a);
  Object.assign(a.system.design,{body:"cycleHeavy",wheels:2,plant:"cycle3",tire:"standard",sidecar:frame,sidecarSide:side,sidecarSuspension:"light",sidecarArmorType:"plastic"});
  for(const [face,row] of Object.entries(a.system.armor))row.value=row.max=["front","rear"].includes(face)?5:0;
  a.system.sidecarArmor=Object.fromEntries(Object.keys(a.system.armor).map(face=>[face,{max:face==="top"?2:1,value:0,metalMax:0,metal:0}]));
  const t=token(a,1000,1000,0);t.height=0.5;canvas.scene=scene;
  let item;
  if(frame){item=await gun(a);Object.assign(item.system,{onSidecar:true,mount:"turret"});}
  await command("build",a);
  return {p,a,t,item};
}
test("a paid turret sidecar brings the minimum plates, with no passenger seat",async()=>{
  const {a,p}=await rig("");
  a.system.service={funds:5000,minutes:0,log:[],salvaged:[]};
  const frame="universalSidecar2";
  const quote=sidecarFrameQuote({design:a.system.design,frame});
  assert.equal(quote.base,2500+1000+50+25);
  await command("purchaseSidecar",a,{person:p.id,tools:"basic",frame});
  assert.equal(a.system.design.sidecar,frame);
  for(const face of SIDECAR_PLATES)assert.equal(a.system.sidecarArmor[face].value,1);
  assert.equal(a.system.sidecarArmor.top.value,0);
  assert.equal(designFor(a).sidecar.cost,quote.base);
  await assert.rejects(command("crew",a,{person:p.id,role:"sidecarPassenger"}),/no passenger/);
});
test("the built mount fires into its half-plane, with normal turn limits and no automatic mode",async()=>{
  const {a,t,p,item}=await rig();
  const other=driver("Other"),b=vehicle("Target",other);game.actors.push(other,b);const target=token(b,500,1000,0);
  await command("start");
  const payload={itemId:item.id,person:p.id,tokenUuid:t.uuid,targetUuid:target.uuid,modifier:20};
  assert.equal(vehicleWeaponFireBlocker({weapon:item,vehicle:a.system,items:a.items.contents,state:saved}),null);
  await assert.rejects(command("automatic",a,payload),/turret/);
  await assert.rejects(command("attack",a,payload),/arc/);
  assert.equal(item.system.ammunition.value,20);
  target.x=1500;
  await command("attack",a,payload);
  assert.equal(item.system.ammunition.value,19);
  await assert.rejects(command("attack",a,payload),/already/);
});
test("the ordinary turret has the normal height limit, the universal option may fire up",async()=>{
  const {a,t}=await rig();const target={...t,elevation:45};
  const check=()=>shotHeightModifier(t,target,{mount:"turret",range:1,items:a.items.contents});
  assert.throws(check,/height|elevation|higher|high|above/i);
  a.system.design.sidecar="universalSidecar1";assert.throws(check,/height|elevation|higher|high|above/i);
  a.system.sidecar.frame="universalSidecar1";assert.doesNotThrow(check);
});
test("an aimed turret hit from the visible half crosses the sidecar top and reaches its gun",async()=>{
  const {a,t,item}=await rig();
  const other=driver("Other"),b=vehicle("Attacker",other);game.actors.push(other,b);
  const enemy=token(b,500,1000,90),attacker=await gun(b);
  await command("start");
  const payload={itemId:attacker.id,person:other.id,tokenUuid:enemy.uuid,targetUuid:t.uuid,targetType:"turret",modifier:30};
  await assert.rejects(command("attack",b,payload),/hidden/);
  enemy.x=1500;enemy.rotation=270;
  const report=await command("attack",b,payload);
  assert.match(report,/"location":-3/);
  const [hit]=saved.pending;assert.ok(hit.sidecar&&hit.turret);assert.equal(hit.side,"top");
  await phases(1);
  assert.equal(a.system.sidecarArmor.top.value,0);assert.equal(item.system.durability.value,2);
  assert.equal(a.system.sidecarArmor.right.value,1);
});
test("a rifleman cannot target through the cycle, and a side penetration cannot skip the turret roof",async()=>{
  const {a,t,item}=await rig("turretSidecar2","left");
  const p=driver("Rifleman");p.system.pedestrian={pace:"stationary"};game.actors.push(p);
  await command("setupPersonal",p,{preset:"heavyAntiVehicleRifle"});
  const foot=token(p,1500,1000,0);
  await command("damage",a,{side:"left",sidecar:true,amount:3});
  assert.equal(item.system.durability.value,3);
  await command("start");
  const shot={itemId:p.items.at(-1).id,targetUuid:t.uuid,modifier:30,targetType:"turret"};
  await assert.rejects(command("personalAttack",p,shot),/hidden/);
  foot.x=500;
  await command("personalAttack",p,shot);
  assert.ok(saved.pending[0].sidecar);await phases(1);
  assert.ok(a.system.sidecarArmor.top.value<2);
});

test("a tripod can aim only through the exposed half and queues a sidecar top hit",async()=>{
  const {t}=await rig();
  const p=driver("Tripod operator");p.system.pedestrian={pace:"stationary"};game.actors.push(p);
  token(p,500,1000,0);
  await command("setupTripod",p,{preset:"gun"});const weapon=p.items.at(-1);
  await command("changeTripod",p,{itemId:weapon.id,mode:"laidDown"});
  await command("start");
  const fire=()=>command("fireTripod",p,{itemId:weapon.id,targetUuid:t.uuid,modifier:30,targetType:"turret"});
  await assert.rejects(fire(),/hidden/);
  t.rotation=180;await fire();
  assert.ok(saved.pending[0].sidecar&&saved.pending[0].turret);assert.equal(saved.pending[0].side,"top");
});
test("a detached turret cannot fire or be aimed at through the cycle",async()=>{
  const {a,t,item,p}=await rig();const q=driver("Q"),b=vehicle("B",q);game.actors.push(q,b);
  const target=token(b,1500,1000,270),enemy=await gun(b);
  await command("start");a.system.sidecar.attached=false;
  await assert.rejects(command("attack",a,{itemId:item.id,person:p.id,tokenUuid:t.uuid,targetUuid:target.uuid}),/detached|attached/);
  await assert.rejects(command("attack",b,{itemId:enemy.id,person:q.id,tokenUuid:target.uuid,targetUuid:t.uuid,targetType:"turret"}),/no exposed/);
});

test("a light cycle cannot buy or build either frame",()=>{
  for(const frame of ["turretSidecar1","universalSidecar2"]) {
    assert.match(design(frame,{body:"cycleLight"}).errors.join(),/medium and heavy/);
    assert.throws(()=>sidecarFrameQuote({design:{body:"cycleLight"},frame}),/medium and heavy/);
  }
});
test("an installed turret sidecar can accept a paid weapon, then come off with it",async()=>{
  const {a,p}=await rig("");
  a.system.service={funds:10000,minutes:0,log:[],salvaged:[]};
  const job={person:p.id,tools:"basic"};
  await command("purchaseSidecar",a,{...job,frame:"turretSidecar2"});
  await command("purchaseWeapon",a,{...job,sidecar:true,preset:"gun",mount:"turret"});
  assert.ok(a.items.some(item=>item.system.onSidecar&&item.system.mount==="turret"));
  await command("service",a,{...job,operation:"removeSidecar"});
  assert.equal(a.system.sidecar.frame,"");assert.equal(a.system.sidecar.attached,false);
  assert.throws(()=>requireWeaponMount(a.items.contents,weapon().system,a.system),/attached turret/);
  const stored=a.system.service.salvaged.find(part=>part.system.kind==="sidecarFrame");
  await command("service",a,{...job,operation:"installPart",target:"stock:"+stored.inventoryId});
  assert.equal(a.system.sidecar.frame,"turretSidecar2");
  const gun=a.items.find(item=>item.system.onSidecar&&item.system.mount==="turret");
  assert.doesNotThrow(()=>requireWeaponMount(a.items.contents,gun.system,a.system));
});
