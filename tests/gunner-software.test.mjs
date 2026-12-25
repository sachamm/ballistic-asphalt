// SPDX-License-Identifier: GPL-3.0-only
// Compendium, second edition (1990), p. 88: the computer gunner's software (#27 step 10). Numbers were read from the
// page image. The fixture's dice always show 3 unless a test changes them.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {scene,driver,vehicle,token,gun,command,phases,resetGameplay,owner} from "./support/gameplay-fixture.mjs";
import {execute,encounter} from "../module/services/gameplay.mjs";
import {PRESETS} from "../module/data/equipment.mjs";
import {GUNNER_SOFTWARE,softwareFor,softwareModifier,softwarePackages,softwareScrambles,softwareSurgeDue,softwareFitted,softwareGunner} from "../module/rules/computer-gunner.mjs";
import {equipmentGateFor} from "../module/rules/equipment-gating.mjs";
import {publicationSettingKey} from "../module/rules/publications.mjs";

const BOOK="compendium-2e-1990";
const allow=()=>{const get=game.settings.get;game.settings.get=(scope,key)=>key===publicationSettingKey(BOOK)?true:get(scope,key);};
beforeEach(resetGameplay);
const part=(id,system)=>({id,type:"component",system:{location:"equipment",durability:{value:1,max:1},...system}});
const modifiers=report=>JSON.parse(String(report).match(/modifiers (\{[^}]*\})/)[1]);

test("the package as printed, and which gunner runs it",()=>{
  assert.deepEqual(GUNNER_SOFTWARE,{cost:2500,bonus:1,scrambled:-2,scrambleOn:1});
  const {kind,cost,weight,spaces}=PRESETS.gunnerSoftware.system;
  assert.deepEqual([kind,cost,weight,spaces,PRESETS.gunnerSoftware.flags["ballistic-asphalt"].source],["gunnerSoftware",2500,0,0,{publication:BOOK,page:88}]);
  assert.deepEqual(equipmentGateFor("gunnerSoftware").readyActions,["passive"]);
  const g1=part("g1",{kind:"computerGunner"}),g2=part("g2",{kind:"computerGunner"}),s1=part("s1",{kind:"gunnerSoftware"}),s2=part("s2",{kind:"gunnerSoftware",scrambled:true});
  assert.deepEqual([softwareModifier([g1,g2],g1),softwareModifier([g1,g2,s1],g1),softwareModifier([g1,g2,s1],g2),softwareModifier([g1,g2,s1,s2],g2)],[0,1,0,-2]);
  assert.equal(softwareFor([g1,s1],g1).id,"s1");
  // A destroyed package does not hand the next one to its gunner; a spare serves nobody.
  const dead=part("s0",{kind:"gunnerSoftware",durability:{value:0,max:1}});
  assert.deepEqual([softwareModifier([g1,g2,dead,s2],g1),softwareModifier([g1,g2,dead,s2],g2)],[0,-2]);
  assert.deepEqual([softwareGunner([g1,s1,s2],s1)?.id,softwareGunner([g1,s1,s2],s2)],["g1",null]);
  assert.deepEqual(softwareFitted([g1,dead,s1,part("c",{kind:"gunnerSoftware",location:"cargo"})]).map(item=>item.id),["s0","s1"]);
  assert.equal(softwareFor([g1,part("s",{kind:"gunnerSoftware",location:"cargo"})],g1),null);
  assert.equal(softwarePackages([part("s",{kind:"gunnerSoftware",durability:{value:0,max:1}})]).length,0);
  // One chance in six.
  assert.deepEqual([1,2,3,4,5,6].map(softwareScrambles),[true,false,false,false,false,false]);
  assert.throws(()=>softwareScrambles(0),/Software die/);
  assert.deepEqual([softwareSurgeDue("e:2","e:2"),softwareSurgeDue("e:1","e:2"),softwareSurgeDue(undefined,"e:2"),softwareSurgeDue("","")],[true,false,false,false]);
});

async function range() {
  allow();
  const p=driver("Gunner"),q=driver("Target pilot"),a=vehicle("Shooter",p),b=vehicle("Target",q);game.actors.push(p,q,a,b);
  const weapon=await gun(a),source=token(a,400,1200,0),target=token(b,400,800,0);canvas.scene=scene;
  await command("preset",a,{preset:"computerGunner"});await command("preset",a,{preset:"gunnerSoftware"});
  const gunner=a.items.contents.find(item=>item.system.kind==="computerGunner"),pack=a.items.contents.find(item=>item.system.kind==="gunnerSoftware");
  await command("linkComputerGunner",a,{itemId:gunner.id,weaponId:weapon.id});
  await command("build",a);await command("build",b);
  await command("start");
  await command("orderComputerGunner",a,{itemId:gunner.id,person:p.id,targetUuid:target.uuid});
  return {p,a,b,weapon,gunner,pack,source,target};
}

test("in play the software gives the computer gunner +1 to hit, and -2 once scrambled",async()=>{
  const f=await range();
  const report=String(await command("computerGunnerFire",f.a,{itemId:f.gunner.id}));
  assert.match(report,/^Computer gunner fires \(software \+1\)\./);
  assert.deepEqual([modifiers(report).skill,modifiers(report).computer,modifiers(report).other],[0,0,1]);
  f.pack.system.scrambled=true;
  await phases(5);
  const later=String(await command("computerGunnerFire",f.a,{itemId:f.gunner.id}));
  assert.match(later,/software -2/);assert.equal(modifiers(later).other,-2);
});

test("in play a hit on the power plant rolls for the package at the end of the turn; 1 scrambles it; the GM restores it",async()=>{
  const f=await range();
  // Not hit: no roll.
  assert.doesNotMatch(String(await phases(5)),/power plant was hit/);
  // Hit this turn, die 3: it holds.
  f.a.system.turnState.plantHit=`${encounter().id}:${encounter().turn}`;
  assert.match(String(await phases(5)),/the power plant was hit this turn; Computer gunner software, 1d6 = 3: it holds/);
  assert.equal(f.pack.system.scrambled??false,false);
  // Hit again, die 1: scrambled. Last turn's mark does not roll again.
  assert.doesNotMatch(String(await phases(5)),/power plant was hit/);
  f.a.system.turnState.plantHit=`${encounter().id}:${encounter().turn}`;
  const Dice=globalThis.Roll;
  globalThis.Roll=class extends Dice{async evaluate(){await super.evaluate();if(this.formula==="1d6"){this.total=1;if(this.dice?.[0]?.results)this.dice[0].results=[{result:1,active:true}];}return this;}};
  let report;try{report=String(await phases(5));}finally{globalThis.Roll=Dice;}
  assert.match(report,/Computer gunner software, 1d6 = 1: scrambled, and its \+1 to hit is now -2/);
  assert.equal(f.pack.system.scrambled,true);
  // A scrambled package is not rolled for again.
  f.a.system.turnState.plantHit=`${encounter().id}:${encounter().turn}`;
  assert.doesNotMatch(String(await phases(5)),/power plant was hit/);
  await assert.rejects(command("restoreSoftware",f.a,{itemId:f.pack.id}),/between encounters/);
  await command("end");
  await assert.rejects(execute({action:"restoreSoftware",actorUuid:f.a.uuid,payload:{itemId:f.pack.id}},owner),/Only the GM/);
  assert.match(String(await command("restoreSoftware",f.a,{itemId:f.pack.id})),/restored/);
  assert.equal(f.pack.system.scrambled,false);
});

test("in play damage that reaches the power plant marks the turn for the software's roll",async()=>{
  const f=await range();
  assert.ok(!f.a.system.turnState.plantHit);
  const plant=f.a.items.contents.find(item=>item.system.kind==="plant"),before=plant.system.durability.value;
  await command("damage",f.a,{side:"front",amount:60});
  await phases(1);
  assert.ok(plant.system.durability.value<before,"the plant was damaged");
  assert.equal(f.a.system.turnState.plantHit,`${encounter().id}:1`);
});
