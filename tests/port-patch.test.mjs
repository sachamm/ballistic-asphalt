// SPDX-License-Identifier: GPL-3.0-only
// The cover over a firing port (Compendium, second edition, 1990, p. 82; issue #27). Numbers were read from the page
// image. The fixture's dice show 3.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {scene,driver,vehicle,token,command,resetGameplay,gun,owner} from "./support/gameplay-fixture.mjs";
import {execute} from "../module/services/gameplay.mjs";
import {construction} from "../module/rules/construction.mjs";
import {catalogFittings} from "../module/rules/catalog-refits.mjs";
import {gearRefitPlan} from "../module/rules/gear-refit.mjs";
import {patchCandidate,PORT_PATCH_SOURCE} from "../module/rules/port-patch.mjs";
import {declaredWeaponPorts,knownWeapons} from "../module/rules/weapon-declaration.mjs";
import {publicationSettingKey} from "../module/rules/publications.mjs";
import {PRESETS} from "../module/data/equipment.mjs";

beforeEach(resetGameplay);
const BOOKS=new Set([PORT_PATCH_SOURCE.publication]);
const allow=()=>{const get=game.settings.get;game.settings.get=(scope,key)=>key===publicationSettingKey(PORT_PATCH_SOURCE.publication)?true:get(scope,key);};
const weapon=(fields={},key="gun")=>({id:"w",type:"weapon",name:"Gun",system:{...structuredClone(PRESETS[key].system),mount:"front",location:"equipment",...fields}});
const load=fields=>{const {cost,weight,usedSpaces}=construction({body:"luxury",items:[weapon(fields)]});return [cost,weight,usedSpaces];};

test("a cover is $100 and 10 lb and takes no space; a blown one still counts, as fired ammunition does",()=>{
  const [cost,weight,space]=load({});
  assert.deepEqual(load({portPatch:"whole"}),[cost+100,weight+10,space]);
  assert.deepEqual(load({portPatch:"blown"}),[cost+100,weight+10,space]);
  assert.deepEqual(load({portPatch:"whole",location:"cargo"}),load({location:"cargo"}));
  assert.equal(patchCandidate(weapon()),true);
  for(const fields of [{pintle:true},{personal:true},{location:"cargo"},{quantity:2},{kind:"bomb"}])assert.equal(patchCandidate(weapon(fields)),false);
});

for(const body of ["speedboat","hoverStandard","heliSmall"])test(`a cover counts in the price and weight of a ${body} too`,()=>{
  const sums=fields=>{const {cost,weight,usedSpaces,fittedGearCost}=construction({body,items:[weapon(fields)]});return {cost,weight,usedSpaces,fittedGearCost};},bare=sums({});
  for(const portPatch of ["whole","blown"])assert.deepEqual(sums({portPatch}),{...bare,cost:bare.cost+100,weight:bare.weight+10,fittedGearCost:bare.fittedGearCost+100});
  assert.deepEqual(sums({portPatch:"whole",location:"cargo"}),sums({location:"cargo"}));
});

test("a covered port is not declared to other players until the cover is gone",()=>{
  assert.equal(declaredWeaponPorts([weapon({portPatch:"whole"})])[0],null);
  // A jammed missile launch stamps the weapon and leaves the cover on: nothing came out of the port.
  const known=portPatch=>knownWeapons([weapon({portPatch,lastFired:"e:1"})],{active:true,id:"e"}).length;
  assert.deepEqual([known("whole"),known("blown"),known("")],[0,1,1]);
  assert.ok(declaredWeaponPorts([weapon({portPatch:"blown"})])[0]);
});

const setup=async()=>{
  const p=driver("Driver"),q=driver("Other"),a=vehicle("Car",p),b=vehicle("Mark",q);game.actors.push(p,q,a,b);
  const fired=await gun(a),source=token(a,400,1200,0),target=token(b,400,800,180);canvas.scene=scene;
  const fit=(job="fitPortPatch")=>command("refitGear",a,{itemId:fired.id,job});
  return {p,a,b,fired,source,target,fit,shoot:()=>command("attack",a,{itemId:fired.id,tokenUuid:source.uuid,targetUuid:target.uuid,person:p.id,side:"front"})};
};

test("fitting one needs the book, and the first shot blows it away and shows the weapon",async()=>{
  const f=await setup();
  await assert.rejects(f.fit(),/Compendium/);
  allow();
  assert.match(await f.fit(),/fitted/);
  await assert.rejects(f.fit(),/already covered/);
  assert.match(await f.fit("removePortPatch"),/removed/);
  await assert.rejects(f.fit("removePortPatch"),/no cover/);
  await f.fit();
  const state=await command("start");
  await assert.rejects(f.fit("removePortPatch"),/between encounters/);
  assert.equal(declaredWeaponPorts(f.a.items.contents)[f.a.items.contents.indexOf(f.fired)],null);
  const report=String(await f.shoot());
  assert.match(report,/Mark/);
  assert.match(report,/firing-port cover was blown away/);
  assert.equal(f.fired.system.portPatch,"blown");
  assert.ok(state);
  assert.equal(knownWeapons(f.a.items.contents,{active:true,id:f.fired.system.lastFired.split(":")[0]}).length,1);
  for(let i=0;i<5;i++)await command("next");
  assert.doesNotMatch(String(await f.shoot()),/firing-port cover/);
});

test("a shot that is refused leaves the cover on, and a dropped load blows it away",async()=>{
  allow();
  const f=await setup();await f.fit();
  await command("preset",f.a,{preset:"mine"});const dropper=f.a.items.at(-1);dropper.system.mount="rear";
  await command("refitGear",f.a,{itemId:dropper.id,job:"fitPortPatch"});
  await command("start");
  f.fired.system.ammunition.value=0;
  await assert.rejects(f.shoot());
  assert.equal(f.fired.system.portPatch,"whole");
  assert.match(String(await command("attack",f.a,{itemId:dropper.id,tokenUuid:f.source.uuid,person:f.p.id})),/firing-port cover was blown away/);
  assert.equal(dropper.system.portPatch,"blown");
});

test("after the first build it is an Easy paid job, with the retrofit charge only where there was none",()=>{
  const plan=(fields,job="fitPortPatch",publications=BOOKS)=>{
    const items=[weapon(fields)];
    return gearRefitPlan(items,{design:{body:"luxury"},originalGear:null},{job,itemId:"w"},publications,parts=>construction({body:"luxury",items:parts}));
  };
  const row=({base,surcharge,total,difficulty,patches})=>[base,surcharge,total,difficulty,patches[0].system.portPatch];
  assert.deepEqual(row(plan({})),[100,10,110,"easy","whole"]);
  assert.deepEqual(row(plan({portPatch:"blown"})),[100,0,100,"easy","whole"]);
  assert.deepEqual(row(plan({portPatch:"whole"},"removePortPatch",new Set())),[0,0,0,"easy",""]);
  assert.throws(()=>plan({},"fitPortPatch",new Set()),/Compendium/);
});

test("the vehicle's list of fittings offers the job that fits",()=>{
  const rows=(fields,initialized,books=BOOKS)=>catalogFittings({initialized,design:{body:"luxury"}},[weapon(fields)],books).filter(row=>/PortPatch/.test(row.job??"")||/Firing-port/.test(row.note??""));
  assert.deepEqual(rows({},true).map(row=>[row.job,row.action]),[["fitPortPatch","Fit firing-port cover ($100, 10 lb)"]]);
  assert.match(rows({portPatch:"blown"},true)[0].action,/^Replace/);
  assert.equal(rows({portPatch:"whole"},true)[0].job,undefined);
  assert.equal(rows({portPatch:"whole"},false)[0].job,"removePortPatch");
  assert.deepEqual(rows({},true,new Set()),[]);
});
