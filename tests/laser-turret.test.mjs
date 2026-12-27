// SPDX-License-Identifier: GPL-3.0-only
// The turret for one targeting laser (Compendium, second edition, 1990, p. 85; issue #27). Numbers were read from the
// page image.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {scene,driver,vehicle,token,command,phases,resetGameplay} from "./support/gameplay-fixture.mjs";
import {PRESETS} from "../module/data/equipment.mjs";
import {construction} from "../module/rules/construction.mjs";
import {sidecarConstruction} from "../module/rules/cycles-trikes.mjs";
import {TURRET_FRAMES} from "../module/rules/sidecar-turrets.mjs";
import {exposedTurret,installedTurrets,laserTurretErrors,requireWeaponMount} from "../module/rules/turrets.mjs";
import {accessoryDesignKey,partPurchaseQuote} from "../module/rules/purchases.mjs";
import {publicationSettingKey} from "../module/rules/publications.mjs";

beforeEach(resetGameplay);
const allow=()=>{const get=game.settings.get;game.settings.get=(scope,key)=>key===publicationSettingKey("compendium-2e-1990")?true:get(scope,key);};
const part=(key,extra={})=>({id:key,type:PRESETS[key].type,system:{...structuredClone(PRESETS[key].system),location:"equipment",...extra}});
const laser=(extra={})=>part("targetingLaser",{mount:"turret",...extra});

test("the page's figures, and what the turret holds",()=>{
  assert.deepEqual(["laserTurret","laserPopup"].map(key=>[PRESETS[key].system.cost,PRESETS[key].system.weight,PRESETS[key].system.spaces]),[[750,75,1],[1750,150,1]]);
  // A subcompact takes no other turret.
  for(const body of ["subcompact","luxury"]) {
    const bare=construction({body}),fitted=construction({body,items:[part("laserTurret"),laser()]});
    assert.deepEqual(fitted.errors.filter(error=>/turret/i.test(error)),[],body);
    assert.deepEqual([fitted.cost-bare.cost,fitted.weight-bare.weight,fitted.usedSpaces-bare.usedSpaces],[1750,125,1]);
  }
  const holds=items=>laserTurretErrors([part("laserTurret"),...items],"luxury").join();
  assert.equal(holds([laser()]),"");
  assert.match(holds([laser(),laser()]),/one targeting laser/);
  assert.match(holds([laser({quantity:2})]),/one targeting laser/);
  assert.match(holds([part("laser",{mount:"turret"})]),/one targeting laser/);
  assert.equal(holds([part("laser",{mount:"front"})]),"");
  assert.match(construction({body:"luxury",items:[part("laserTurret"),part("turret1")]}).errors.join(),/turret/);
  assert.match(construction({body:"luxury",items:[part("laserTurret"),part("gun",{mount:"turret"})]}).errors.join(),/targeting laser/);
  for(const body of ["trikeMedium","cycleHeavy","bus30"])assert.match(construction({body,items:[part("laserTurret")]}).errors.join(),/fits only a car or a sidecar/,body);
});

test("it is told apart from other turrets when a vehicle is refitted",()=>{
  const keys=["turret1","popup1","laserTurret","laserPopup"].map(key=>accessoryDesignKey(part(key),{body:"luxury"}));
  assert.equal(new Set(keys).size,4);
});

test("on a sidecar it leaves the laser's place outside, and a turret sidecar takes none",()=>{
  const build=(frame,items)=>sidecarConstruction({frame,armor:{front:1,rear:1,left:1,right:1,underbody:1},items});
  const own=(key,extra={})=>part(key,{onSidecar:true,...extra}),both=[own("laserTurret"),own("targetingLaser",{mount:"turret"})];
  const row=build("lightSidecar",both),bare=build("lightSidecar",[]);
  assert.deepEqual([row.errors,row.usedSpaces-bare.usedSpaces,row.cost-bare.cost],[[],1,1750]);
  assert.match(build("lightSidecar",[own("targetingLaser",{mount:"turret"})]).errors.join(),/can only mount/);
  assert.match(laserTurretErrors(both,"cycleHeavy",{turretSidecar:true}).join(),/one turret/);
  assert.deepEqual(laserTurretErrors(both,"cycleHeavy"),[]);
  assert.deepEqual(installedTurrets(both),[],"it is not the cycle's own turret");
  assert.equal(exposedTurret(both),false);
  const system={design:{body:"cycleHeavy",sidecar:"lightSidecar"},sidecar:{attached:true}},ready=items=>requireWeaponMount(items,both[1].system,system);
  assert.doesNotThrow(()=>ready(both));
  assert.throws(()=>ready([both[1]]),/attached turret/);
  assert.throws(()=>requireWeaponMount(both,both[1].system,{...system,sidecar:{attached:false}}),/attached turret/);
  assert.throws(()=>ready([own("laserTurret",{durability:{value:0,max:1}})]),/operational/);
  assert.throws(()=>ready([own("laserPopup")]),/Raise the pop-up/);
  assert.doesNotThrow(()=>ready([own("laserPopup",{turretRaised:true})]));
});

test("in play the laser turns all round on a subcompact, and a pop-up one is raised first",async()=>{
  allow();
  const p=driver("Gunner"),q=driver("Other"),a=vehicle("Small",p),b=vehicle("Mark",q);game.actors.push(p,q,a,b);
  Object.assign(a.system.design,{body:"subcompact",plant:"car1"});
  await command("preset",a,{preset:"laserPopup"});const turret=a.items.at(-1);
  await command("preset",a,{preset:"targetingLaser"});const beam=a.items.at(-1);beam.system.mount="turret";
  await a.createEmbeddedDocuments("Item",[{name:"Plant",type:"component",system:{kind:"plant",location:"frontPlant",durability:{value:10,max:10}}}]);
  // The target is behind the firer.
  const source=token(a,400,400,0),mark=token(b,400,900,0);canvas.scene=scene;await command("start");
  const fire=()=>command("attack",a,{itemId:beam.id,tokenUuid:source.uuid,targetUuid:mark.uuid,person:p.id,side:"front"});
  await assert.rejects(fire(),/Raise the pop-up/);
  await command("deployTurret",a,{itemId:turret.id,raised:true,person:p.id});
  await phases(5);
  assert.equal(turret.system.turretRaised,true);
  assert.match(String(await fire()),/Targeting laser → Mark/);
  assert.equal(exposedTurret(a.items.contents),true,"raised, it can be aimed at");
});

test("one bought later goes only where a design could have it",()=>{
  const quote=(design,extra={})=>partPurchaseQuote({name:"Turret",...part("laserTurret",extra)},{design}).total;
  assert.ok(quote({body:"subcompact"})>=750);
  assert.ok(quote({body:"cycleHeavy",sidecar:"lightSidecar"},{onSidecar:true})>=750);
  for(const body of ["trikeMedium","cycleHeavy","bus30"])assert.throws(()=>quote({body}),/fits only a car or a sidecar/,body);
  assert.throws(()=>quote({body:"cycleHeavy"},{onSidecar:true}),/Attach a sidecar/);
  const [turreted]=Object.keys(TURRET_FRAMES);
  assert.throws(()=>quote({body:"cycleHeavy",sidecar:turreted},{onSidecar:true}),/one turret/);
  assert.match(laserTurretErrors([part("laserTurret",{onSidecar:true}),part("fakeTurret",{onSidecar:true})],"cycleHeavy").join(),/one turret/);
});

test("in play a pop-up one on a sidecar is raised, then the laser turns all round",async()=>{
  allow();
  const p=driver("Rider"),q=driver("Other"),a=vehicle("Rig",p),b=vehicle("Mark",q);game.actors.push(p,q,a,b);
  Object.assign(a.system.design,{body:"cycleHeavy",plant:"cycle3",wheels:2,sidecar:"lightSidecar",sidecarSide:"right",sidecarSuspension:"light"});
  a.system.sidecar={...a.system.sidecar,attached:true,frame:"lightSidecar"};
  await command("preset",a,{preset:"laserPopup"});const turret=a.items.at(-1);turret.system.onSidecar=true;
  await command("preset",a,{preset:"targetingLaser"});const beam=a.items.at(-1);Object.assign(beam.system,{onSidecar:true,mount:"turret"});
  await a.createEmbeddedDocuments("Item",[{name:"Plant",type:"component",system:{kind:"plant",location:"frontPlant",durability:{value:4,max:4}}}]);
  const source=token(a,400,400,0),mark=token(b,400,900,0);canvas.scene=scene;await command("start");
  const fire=()=>command("attack",a,{itemId:beam.id,tokenUuid:source.uuid,targetUuid:mark.uuid,person:p.id,side:"front"});
  await assert.rejects(fire(),/Raise the pop-up/);
  await command("deployTurret",a,{itemId:turret.id,raised:true,person:p.id});
  await phases(5);
  assert.match(String(await fire()),/Targeting laser → Mark/);
});
