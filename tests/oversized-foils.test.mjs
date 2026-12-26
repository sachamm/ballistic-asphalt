// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,driver,vehicle,token,scene,gun,saved,command,phases,observer} from "./support/gameplay-fixture.mjs";
import {execute,designFor} from "../module/services/gameplay.mjs";
import {LONG_FACINGS} from "../module/rules/armor-locations.mjs";
import {foilCount,foilDifficulty,workingFoils,foilErrors,foilJob} from "../module/rules/oversized-foils.mjs";
import {foilPanel} from "../module/services/oversized-foils.mjs";

beforeEach(resetGameplay);
function coach(allowed=true) {
  const get=game.settings.get;
  game.settings.get=(s,k)=>k==="publication-catalog-2039-1989"?allowed:get(s,k);
  const p=driver("Driver"),a=vehicle("Bus",p);p.system.mechanic=3;
  Object.assign(a.system.design,{body:"bus40",plant:"truckRegular",tire:"standard",wheels:10});
  a.system.armor=Object.fromEntries(LONG_FACINGS.map(place=>[place,{value:10,max:10,metal:0,metalMax:0}]));
  game.actors.push(a,p);const counter=token(a,500,500,180);counter.height=8/3;canvas.scene=scene;
  const order={job:"configureAirfoils",points:[0,2,10,0],person:p.id,tools:"basic"};
  const fit=(change={})=>command("refitGear",a,{...order,...change});
  return {a,p,counter,fit,order};
}
test("paired prices, individual armor and removal on a bus draft",async()=>{
  const {a,fit,order}=coach(),before=designFor(a,a.items.contents);
  await assert.rejects(execute({action:"refitGear",actorUuid:a.uuid,payload:order},observer),/own/);
  for(const points of [[0,0],[0,0,0,11],[0,1.5,0,0]])await assert.rejects(fit({points}),/armor|points/);
  await fit();
  const after=designFor(a,a.items.contents);
  assert.equal(after.cost-before.cost,3060);assert.equal(after.weight-before.weight,324);
  assert.equal(after.usedSpaces,before.usedSpaces);assert.equal(a.items.length,4);
  assert.equal(foilPanel(a,new Set()).rows[2].armor,10);
  a.items[1].system.foilArmor.value=1;
  await fit({points:[0,5,10,0]});assert.equal(a.items[1].system.foilArmor.value,4);
  await fit({remove:true});assert.equal(a.items.length,0);
});
test("the publication gate is checked again before saving",async()=>{
  const {fit,a}=coach(false);await assert.rejects(fit(),/allow/);assert.equal(a.items.length,0);
});
test("post-build order checks funds and charges for the whole set",async()=>{
  const {a,fit}=coach();await command("build",a);
  a.system.service={minutes:0,log:[],salvaged:[],replacements:[],funds:3000};
  await assert.rejects(fit(),/funds/);a.system.service.funds=4000;
  await fit();assert.equal(a.system.service.log.at(-1).cost,3366);
  assert.ok(workingFoils("bus40",a.items.contents));
});
test("a personal weapon aims at one numbered foil",async()=>{
  const {a,counter,fit}=coach();await fit();
  const walker=driver("Walker");walker.system.pedestrian={pace:"stationary"};
  game.actors.push(walker);token(walker,500,1200,0);
  await command("setupPersonal",walker,{preset:"antiVehicleRifle"});
  await command("build",a);await command("start");
  const report=await command("personalAttack",walker,{itemId:walker.items.at(-1).id,targetUuid:counter.uuid,targetType:"foil1",modifier:10});
  assert.match(report,/"location":-2/);assert.equal(saved.pending[0].foil,a.items[0].id);
  await phases(1);assert.ok(a.items[0].system.durability.value<4);
});
test("a numbered foil takes its own aimed damage before the handling benefit is lost",async()=>{
  const {a,counter,fit}=coach();await fit();
  const q=driver("Gunner"),b=vehicle("Car",q);game.actors.push(q,b);
  token(b,500,1200,0);const weapon=await gun(b);weapon.system.toHit=2;
  await command("build",a);await command("build",b);await command("start");
  const fire=()=>command("attack",b,{itemId:weapon.id,person:q.id,targetType:"foil2",targetUuid:counter.uuid,modifier:10});
  assert.match(await fire(),/"location":-2/);assert.equal(saved.pending[0].foil,a.items[1].id);
  await phases(5);assert.equal(a.items[1].system.foilArmor.value,0);
  assert.equal(a.items[1].system.durability.value,3);
  assert.equal(foilDifficulty("bus40",a.items.contents,60),-1);
  await fire();await phases(5);assert.equal(a.items[1].system.durability.value,0);
  assert.equal(foilDifficulty("bus40",a.items.contents,60),0);
  await assert.rejects(fire(),/intact airfoil/);
});
test("an armored foil hit applies the oversized vehicle damage hazard once",async()=>{
  const {a,fit}=coach();await fit();await command("build",a);await command("start");
  const foil=a.items[2],before=a.system.handling;
  saved.pending.push({actorUuid:a.uuid,foil:foil.id,side:"front",amount:13,weapon:true,travelHeading:0});
  await phases(1);
  assert.equal(foil.system.foilArmor.value,0);assert.equal(foil.system.durability.value,1);
  assert.equal(a.system.handling,before-2);
});
test("designating an airfoil does not trip a sensor on the bus front",async()=>{
  const {a,counter,fit}=coach();await fit();
  const get=game.settings.get;
  game.settings.get=(scope,key)=>key==="publication-compendium-2e-1990"||get(scope,key);
  const q=driver("Gunner"),b=vehicle("Car",q);game.actors.push(q,b);token(b,500,1200,0);
  await b.createEmbeddedDocuments("Item",[{name:"Plant",type:"component",system:{kind:"plant",location:"frontPlant",durability:{value:8,max:8}}}]);
  const add=async(actor,preset)=>{await command("preset",actor,{preset});return actor.items.at(-1);};
  const beam=await add(b,"targetingLaser"),web=await add(a,"laserWeb"),smoke=await add(a,"smoke");
  smoke.system.mount="front";beam.system.toHit=2;
  await command("configureLaserWeb",a,{itemId:web.id,side:"front",members:[smoke.id]});
  await command("start");
  const before=smoke.system.ammunition.value;
  const fire=targetType=>command("attack",b,{itemId:beam.id,person:q.id,targetType,targetUuid:counter.uuid,modifier:10});
  await fire("foil1");
  assert.equal(saved.pending.length,0);await phases(5);
  assert.equal(smoke.system.ammunition.value,before);
  await fire("body");assert.equal(saved.pending[0].webLocation,"front");
  await phases(1);assert.equal(smoke.system.ammunition.value,before-1);
});
test("a D1 bend becomes D0 from 60 mph",async()=>{
  const {a,fit,counter}=coach();await fit();await command("build",a);await command("start");
  a.system.speed=60;const before=a.system.handling;
  await command("move",a,{kind:"bend",distance:1,angle:15,tokenUuid:counter.uuid});
  assert.equal(a.system.handling,before);
});
test("a coupled tractor needs the trailer's working set too",()=>{
  const make=body=>{
    const units=[];foilJob([],{body},{points:Array(foilCount(body)).fill(0)},{fit:unit=>units.push(unit)});return units;
  };
  const tractor=make("tractorCabover"),trailer=make("semiVan");
  assert.deepEqual([tractor.length,trailer.length,foilCount("cabLongHood"),foilCount("midsize")],[2,4,4,0]);
  assert.ok(foilErrors("bus40",tractor).length);
  assert.equal(foilDifficulty("tractorCabover",tractor,55),0);
  assert.equal(foilDifficulty("tractorCabover",tractor,60),-1);
  const modifier=()=>foilDifficulty("tractorCabover",tractor,60,{towing:true,trailerReady:workingFoils("semiVan",trailer)});
  assert.equal(modifier(),-1);
  trailer[3].system.durability.value=0;assert.equal(modifier(),0);
});
