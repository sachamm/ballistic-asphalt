// SPDX-License-Identifier: GPL-3.0-only
import assert from "node:assert/strict";
import {test,beforeEach} from "node:test";
import {resetGameplay,driver,vehicle,token,scene,command,saved,owner} from "./support/gameplay-fixture.mjs";
import {execute,designFor} from "../module/services/gameplay.mjs";
import {serviceDifficulty} from "../module/rules/maintenance.mjs";
import {inventorySaleQuote} from "../module/rules/inventory-sale.mjs";
import {construction} from "../module/rules/construction.mjs";
import {PRESETS} from "../module/data/equipment.mjs";
import {accessoryPrice,firingManeuver,communicationReport,disarmed} from "../module/rules/combat-accessories.mjs";
import {requireWeaponMount} from "../module/rules/turrets.mjs";
import {reopened} from "./support/data-model.mjs";

let allow;
beforeEach(()=>{
  resetGameplay();allow=true;
  const get=game.settings.get;
  game.settings.get=(scope,key)=>key==="publication-catalog-from-hell-1992"?allow:get(scope,key);
});
function setup() {
  const p=driver("Pilot"),a=vehicle("Carrier",p),q=driver("Other pilot"),b=vehicle("Receiver",q);
  game.actors.push(p,a,q,b);token(a,0,500,0);const mark=token(b,0,0,180);canvas.scene=scene;
  const add=async(actor,preset)=>{await command("preset",actor,{preset});return actor.items.at(-1);};
  const fit=(item,job)=>command("refitGear",a,{itemId:item.id,job});
  const fire=item=>command("attack",a,{person:p.id,itemId:item.id,targetUuid:mark.uuid,targetType:"body",modifier:8});
  return {p,a,b,add,fit,fire};
}
async function nextTurn() {for(let i=0;i<5;i++)await command("next");}

test("ejector includes extra ammunition weight, stabilizer uses loaded price basis and unloaded mass",async()=>{
  const {a,add,fit}=setup(),gun=await add(a,"launcher");
  gun.system.magazines=[{id:"spare",ammunition:{value:4,max:10}}];
  const before=designFor(a);
  await fit(gun,"addEjector");await fit(gun,"addStabilizer");
  const after=designFor(a);
  assert.deepEqual(accessoryPrice(gun.system),{cost:1750,weight:30});
  assert.deepEqual([after.cost-before.cost,after.weight-before.weight,after.usedSpaces-before.usedSpaces],[1750,30,0]);
  const data=await reopened("weapon",gun.system);
  assert.equal(data.ammoEjector,true);assert.equal(data.stabilized,true);
  assert.deepEqual([0,1,3,6].map(d=>firingManeuver(data,d)),[0,1,2,3]);
  allow=false;
  await fit(gun,"removeStabilizer");
  assert.equal(firingManeuver(gun.system,5),5);
  await assert.rejects(fit(gun,"addStabilizer"),/eligible/);
});

test("stored launchers retain purchased fittings and mass without an installed mount",()=>{
  const cargo=structuredClone(PRESETS.launcher);
  cargo.system.location="cargo";
  const bare=construction({items:[cargo]});
  Object.assign(cargo.system,{ammoEjector:true,stabilized:true});
  const stowed=construction({items:[cargo]});
  assert.deepEqual([stowed.cost-bare.cost,stowed.weight-bare.weight,stowed.usedSpaces-bare.usedSpaces],[1750,25,0]);
  cargo.system.protectedAmmo=true;
  const protectedLoad=construction({items:[cargo]});
  assert.equal(protectedLoad.cost-stowed.cost,300);
  assert.equal(protectedLoad.weight-stowed.weight,25);
});

test("laser communications computer uses the computer maintenance rules",()=>{
  const difficulty=action=>serviceDifficulty({...PRESETS.laserCodec.system,action});
  assert.equal(difficulty("salvage"),"medium");
  for(const action of ["repair","juryRig"])assert.throws(()=>difficulty(action),/cannot be repaired/);
});

test("campaign resale and repair include retained fittings on a launcher",async()=>{
  const {a,add,fit}=setup(),gun=await add(a,"launcher");
  await fit(gun,"protectAmmo");
  const sale=()=>inventorySaleQuote({type:"weapon",system:{...gun.system,location:"cargo"}},a.system);
  assert.equal(sale().price,650);
  await fit(gun,"addEjector");await fit(gun,"addStabilizer");
  assert.equal(sale().listPrice,3050);
  a.system.initialized=true;
  a.system.service={funds:2000,minutes:0,log:[],salvaged:[],replacements:[]};
  gun.system.durability.value--;
  assert.equal(sale().repairCost,305);
  await command("service",a,{operation:"repair",target:gun.id,venue:"shop"});
  assert.equal(a.system.service.log.at(-1).cost,305);
});

test("the odd maneuver penalty is rounded in a vehicle attack",async()=>{
  const {a,add,fit,fire}=setup(),item=await add(a,"gun");
  await fit(item,"addStabilizer");
  await command("start");
  a.system.turnState.maneuver=3;
  a.system.turnState.phase=[saved.id,saved.turn,saved.phase].join(":");
  assert.match(await fire(item),/maneuver.*-2/i);
});

test("active fire disarms next turn, then the ejector empties all feeds ahead of an explosion",async()=>{
  const {a,add,fit,fire}=setup(),item=await add(a,"launcher");
  item.system.durability.value=1;
  item.system.burstRanges=[8];
  item.system.magazines=[{id:"spare",ammunition:{value:3,max:10},burstRanges:[6]}];
  await fit(item,"addEjector");
  await command("start");a.system.burning=true;
  assert.equal(disarmed(item.system,saved),false);
  await nextTurn();
  assert.equal(item.system.durability.value,0);
  assert.equal(disarmed(item.system,saved),true);
  assert.equal(item.system.ammunition.value,10);
  assert.throws(()=>requireWeaponMount(a.items.contents,item.system,a.system,saved),/disarmed/);
  item.system.durability.value=1;
  await assert.rejects(fire(item),/disarmed/);
  item.system.durability.value=0;
  const Fixed=globalThis.Roll;
  globalThis.Roll=class extends Fixed{async evaluate(){await super.evaluate();if(this.formula==="1d6")this.total=1;return this;}};
  try{await nextTurn();}finally{globalThis.Roll=Fixed;}
  assert.equal(item.system.ammunition.value,0);
  assert.equal(item.system.magazines[0].ammunition.value,0);
  assert.deepEqual([item.system.burstRanges,item.system.magazines[0].burstRanges],[[],[]]);
  assert.equal(Boolean(a.system.destroyed),false);
});

test("putting the fire out before ejection keeps the rounds",async()=>{
  const {a,add,fit}=setup(),item=await add(a,"gun");await fit(item,"addEjector");
  await command("start");a.system.burning=true;await nextTurn();
  a.system.burning=false;await nextTurn();
  assert.equal(item.system.ammunition.value,20);assert.equal(disarmed(item.system,saved),false);
});

test("manual ejection uses a crew action, and a refused write refunds it",async()=>{
  const {a,p,add,fit}=setup(),item=await add(a,"gun");await fit(item,"addEjector");await command("start");
  const eject=()=>command("ejectAmmunition",a,{person:p.id,itemId:item.id});
  const update=item.update;item.update=async()=>false;
  await assert.rejects(eject(),/restored/);item.update=update;
  assert.equal(item.system.ammunition.value,20);
  await eject();assert.equal(item.system.ammunition.value,0);
  assert.equal(p.system.lastFired,saved.id+":1");
  await assert.rejects(eject(),/loaded weapon/);
});

test("environmental checks use inclusive ten and five inch ranges and require the GM",async()=>{
  const {a,p,add}=setup();const sensor=await add(a,"hazardDetector");
  await command("setupPersonal",p,{preset:"personalDetector"});
  for(const [actor,distance] of [[a,10],[p,5]]) {
    for(const hazard of ["radiation","gas","chemical"]) {
      assert.match(await command("detectHazard",actor,{distance,hazard}),/detects/);
      assert.match(await command("detectHazard",actor,{distance:distance+0.01,hazard}),/no detector alert/);
    }
    await assert.rejects(execute({action:"detectHazard",actorUuid:actor.uuid,payload:{hazard:"gas",distance}},owner));
  }
  await a.createEmbeddedDocuments("Item",[structuredClone(PRESETS.crewSeal)]);
  const seal=a.items.at(-1);
  const check=()=>command("detectHazard",a,{distance:2,hazard:"gas",linked:true});
  assert.match(await check(),/protection activated/);
  seal.system.durability.value=0;
  assert.match(await check(),/protection unavailable/);
  sensor.system.durability.value=0;
  await assert.rejects(command("detectHazard",a,{distance:0,hazard:"gas"}),/working/);
});

test("a shot that exits through the far armor also disables that receiver",async()=>{
  const {a,add}=setup(),receiver=await add(a,"laserReceiver");
  receiver.system.mount="rear";
  await command("start");
  await command("damage",a,{side:"front",amount:100});
  assert.equal(a.system.armor.rear.value,0);
  assert.equal(receiver.system.durability.value,0);
});

test("communications laser reports a link only after a hit on a working receiver, without damage",async()=>{
  const {a,b,add,fire}=setup();
  for(const actor of [a,b]) {
    await actor.createEmbeddedDocuments("Item",[{name:"Plant",type:"component",system:{kind:"plant",location:"rearPlant",durability:{value:10,max:10}}}]);
    await add(actor,"laserCodec");
  }
  const receiver=await add(b,"laserReceiver"),laser=await add(a,"commLaser");
  const plant=b.items.find(item=>item.system.kind==="plant");
  plant.system.drowned={wet:true};
  assert.match(communicationReport(a,b,"front"),/unavailable/);
  plant.system.drowned={wet:false};
  assert.match(communicationReport(a,b,"rear"),/unavailable/);
  await command("start");
  const report=await fire(laser);
  assert.match(report,/communication established/);
  assert.equal(saved.pending.length,0);
  assert.equal(b.system.armor.front.value,20);
  await command("damage",b,{side:"front",amount:21});
  assert.equal(receiver.system.durability.value,0);
  assert.match(communicationReport(a,b,"front"),/unavailable/);
  assert.match(construction({items:[PRESETS.laserReceiver,PRESETS.laserReceiver]}).errors.join(),/one communications receiver/);
});
