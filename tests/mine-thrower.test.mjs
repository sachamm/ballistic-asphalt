// SPDX-License-Identifier: GPL-3.0-only
// Mine thrower (Compendium, second edition, 1990, p. 77; issue #27). Numbers were read from the page image.
// The fixture's dice always show 3, so 2d6 is 6 and the thrower's 5 to hit is made unless a modifier says otherwise.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {PRESETS,INSTALLABLE_PRESETS,searchEquipment} from "../module/data/equipment.mjs";
import {weaponType} from "../module/rules/equipment.mjs";
import {weaponDeclarationClass} from "../module/rules/weapon-declaration.mjs";
import {publicationSettingKey,sourceOf,withdrawalOf,presetAllowed,requireAllowedPreset,allowedPublications,OPTIONAL_PUBLICATIONS} from "../module/rules/publications.mjs";
import {MINE_AT_VEHICLE_TO_HIT,mineGoesOff,thrownAtVehicle,MINE_THROWER_SOURCE,MINE_THROWER_REACH,THROWN_MINE_SIZE,THROWN_MINES,thrownMine,mineThrowRefusal,mineThrowRangeModifier} from "../module/rules/mine-thrower.mjs";
import {resetGameplay,scene,driver,vehicle,token,command,phases} from "./support/gameplay-fixture.mjs";
import {encounter} from "../module/services/gameplay.mjs";
beforeEach(resetGameplay);

const BOOK="compendium-2e-1990";
const allow=()=>{const get=game.settings.get;game.settings.get=(scope,key)=>key===publicationSettingKey(BOOK)?true:get(scope,key);};

test("the mine thrower carries its entry's numbers, for ordinary and for reinforced mines",()=>{
  assert.deepEqual(MINE_THROWER_SOURCE,{publication:BOOK,page:77});
  for(const [key,field,damage,perShot,perShotWeight] of [["mineThrower","mine","2d6",50,5],["mineThrowerImproved","improvedMine","2d6+3",100,10]]) {
    const data=PRESETS[key].system;
    assert.deepEqual([data.toHit,data.damage,data.durability.max,data.cost,data.weight,data.spaces,data.ammunition.max,data.ammoCost,data.ammoWeight],[5,damage,3,2250,275,3,5,perShot,perShotWeight],key);
    assert.equal(thrownMine(data),field);assert.equal(data.maxRange,MINE_THROWER_REACH);
    assert.deepEqual(sourceOf(PRESETS[key]),MINE_THROWER_SOURCE);
    assert.equal(weaponDeclarationClass(data),"largeBore",key);
    assert.ok(INSTALLABLE_PRESETS[key],key);
  }
  assert.notEqual(weaponType(PRESETS.mineThrower.system),weaponType(PRESETS.mineThrowerImproved.system),"each is its own weapon type");
  assert.deepEqual(Object.keys(PRESETS).filter(key=>thrownMine(PRESETS[key].system)).sort(),["mineThrower","mineThrowerImproved","mineThrowerImprovedNapalmMines","mineThrowerNapalmMines"]);
});

test("it reaches 2 inches, throws only the two plain mines, and point-blank range gives it nothing",()=>{
  assert.equal(MINE_THROWER_REACH,2);assert.equal(THROWN_MINE_SIZE,0.5);assert.deepEqual([...THROWN_MINES],["mine","improvedMine"]);
  assert.deepEqual([mineThrowRefusal(0),mineThrowRefusal(2)],["",""]);
  assert.match(mineThrowRefusal(2.01),/reaches 2 inches; that square is 2\.01 inches away/);
  assert.match(mineThrowRefusal(2.004),/that square is 2\.01 inches away/,"rounded up, never shown as 2");
  assert.match(mineThrowRefusal(NaN),/unknown number/);
  assert.deepEqual([mineThrowRangeModifier(4),mineThrowRangeModifier(0),mineThrowRangeModifier(-3)],[0,0,-3]);
  assert.deepEqual([thrownMine({thrownField:"spikes"}),thrownMine({}),thrownMine(undefined),thrownMine({kind:"mine"})],["","","",""]);
});

// The thrower's car at x 400, y 1200 px (100 px an inch) faces up the scene; a second car ahead of it faces it.
async function range(preset="mineThrower",targetY=900) {
  allow();
  const p=driver("Gunner"),q=driver("Target pilot"),a=vehicle("Shooter",p),b=vehicle("Target",q);game.actors.push(p,q,a,b);
  const [weapon]=await a.createEmbeddedDocuments("Item",[structuredClone(PRESETS[preset])]);
  const source=token(a,400,1200,0),target=token(b,400,targetY,180);canvas.scene=scene;await command("start");
  const countersOf=()=>[...scene.drawings].map(drawing=>({hazard:drawing.getFlag("ballistic-asphalt","hazard"),box:[drawing.x,drawing.y,drawing.shape.width,drawing.shape.height]})).filter(counter=>counter.hazard?.kind);
  // Whoever laid a counter is kept with it (issue #590).
  const by={vehicle:a.uuid,person:p.uuid,skill:"gunnery",hand:false};
  return {a,b,p,weapon,target,countersOf,by,
    ground:(modifier,y=11,x=4.25)=>command("attack",a,{itemId:weapon.id,tokenUuid:source.uuid,person:p.id,targetType:"ground",groundX:x,groundY:y,modifier}),
    car:(modifier=0,extra={})=>command("attack",a,{itemId:weapon.id,tokenUuid:source.uuid,targetUuid:target.uuid,person:p.id,side:"front",modifier,...extra})};
}

test("in play a hit lays a half-inch mine counter centred on the square; a miss lays nothing and still spends the shot",async()=>{
  for(const [preset,kind,name] of [["mineThrower","mine","mine"],["mineThrowerImproved","improvedMine","improved mine"]]) {
    resetGameplay();
    const f=await range(preset);
    assert.match(String(await f.ground(-20)),/vs 5: miss.*the mines scatter too thinly to do anything; no counter placed/);
    assert.deepEqual(f.countersOf(),[],preset);assert.equal(f.weapon.system.ammunition.value,4);
    await phases(5);
    assert.match(String(await f.ground(0)),new RegExp(`vs 5: hit.*; ${name} counter placed`));
    assert.deepEqual(f.countersOf(),[{hazard:{kind,created:2,checked:[],by:f.by},box:[400,1075,50,50]}],preset);
    assert.equal(f.weapon.system.ammunition.value,3);
  }
});

test("in play a square more than 2 inches away is refused before any roll, and point-blank range adds nothing",async()=>{
  const f=await range();
  await assert.rejects(f.ground(0,9),/A mine thrower reaches 2 inches/);
  assert.equal(f.weapon.system.ammunition.value,5,"nothing was spent");assert.deepEqual(f.countersOf(),[]);
  // Three quarters of an inch away: any other weapon would have +4 for point-blank range here.
  const report=String(await f.ground(0,11.75));
  assert.match(report,/"range":0,/);assert.match(report,/total 12 vs 5: hit/,"the ground square's +4 and the two standing-still +1s, and no +4 for range");
});

test("at a vehicle it needs 9, the mines go off on a 1 or 2, and they do the mine's damage to a body or a tire",()=>{
  assert.equal(MINE_AT_VEHICLE_TO_HIT,9);
  assert.deepEqual([1,2,3,4,5,6].map(mineGoesOff),[true,true,false,false,false,false]);
  const pick=(key,options)=>{const {toHit,damage,burst,fireModifier,burnDuration,napalm}=thrownAtVehicle(PRESETS[key].system,options);return [toHit,damage,burst,fireModifier,burnDuration,napalm];};
  assert.deepEqual(pick("mineThrower"),[9,"2d6",true,0,0,false]);
  assert.deepEqual(pick("mineThrower",{tire:true}),[9,"1d6",true,0,0,false]);
  assert.deepEqual(pick("mineThrowerNapalmMines"),[9,"1d6",true,4,3,true]);
  assert.equal(PRESETS.mineThrower.system.toHit,5,"the catalogue entry is unchanged");
});

// The to-hit dice, then the die that says whether the mines go off, then the damage.
function dice(mine) {const Base=globalThis.Roll;globalThis.Roll=class extends Base {async evaluate(){await super.evaluate();if(this.formula==="1d6"&&mine.length){this.total=mine.shift();this.dice=[{results:[{result:this.total,active:true}]}];}return this;}};}
test("in play mines thrown at a vehicle that go off damage the facing struck; those that do not are a miss",async()=>{
  const f=await range("mineThrower",1090),before=f.b.system.armor.front.value;
  dice([3]);
  const dud=String(await f.car(5));
  assert.match(dud,/vs 9: hit, mines 1d6 3: they do not go off, a miss/);
  assert.equal(f.weapon.system.ammunition.value,4,"the shot is spent");
  await phases(5);assert.equal(f.b.system.armor.front.value,before);assert.deepEqual(f.countersOf(),[]);
  dice([2]);
  const blast=String(await f.car(5));
  assert.match(blast,/vs 9: hit, mines 1d6 2: they go off/);
  assert.match(blast,/"range":4/,"point-blank range counts at a vehicle");
  await phases(5);assert.equal(f.b.system.armor.front.value,before-6);
});

test("in play a vehicle more than 2 inches away, or a part other than its body or a tire, is refused before any roll",async()=>{
  const far=await range("mineThrower",700);
  await assert.rejects(far.car(),/A mine thrower reaches 2 inches; that vehicle is/);
  resetGameplay();const near=await range("mineThrower",950);
  await assert.rejects(near.car(0,{targetType:"turret"}),/a vehicle's body or tire/);
  const walker=driver("Walker");game.actors.push(walker);
  await assert.rejects(near.car(0,{targetUuid:token(walker,400,950,0).uuid}),/a vehicle's body or tire/,"someone on foot");
  assert.equal(near.weapon.system.ammunition.value,5);
  dice([1]);
  assert.match(String(await near.car(9,{targetType:"tire",tire:0})),/they go off/);
  assert.equal(encounter().pending.find(hit=>hit.wheelDamage)?.tire,0);
});

test("in play napalm mines that go off against a vehicle carry their fire",async()=>{
  const f=await range("mineThrowerNapalmMines",950);dice([1]);
  await f.car(9);
  const hit=encounter().pending.find(hit=>hit.actorUuid===f.b.uuid);
  assert.deepEqual([hit.napalm,hit.fireModifier,hit.burnDuration],[true,4,3]);
});

test("in play napalm mines that go off at a tire set the vehicle alight once, unless its armor and tires are fireproof",async()=>{
  for(const [design,alight] of [[{},true],[{armorType:"fireproof"},true],[{armorType:"fireproof",tireFireproof:true},false]]) {
    resetGameplay();
    const f=await range("mineThrowerNapalmMines",950);Object.assign(f.b.system.design,design);dice([1]);
    const before=f.b.system.tires[0].value;
    await f.car(9,{targetType:"tire",tire:0});
    // The fire's write saves, then its answer is lost: the retry adds nothing.
    const update=f.b.update;let armed=alight;
    f.b.update=async function(patch,...rest) {
      const result=await update.call(this,patch,...rest);
      if(armed&&patch["system.turnState.fireEffects"]){armed=false;throw new Error("answer lost");}
      return result;
    };
    if(alight)await assert.rejects(command("next"),/answer lost/);
    await command("next");
    assert.ok(f.b.system.tires[0].value<before);
    assert.equal(encounter().pending.length,0);
    assert.deepEqual(f.b.system.turnState.fireEffects??[],alight?[{modifier:4,expires:4}]:[]);
  }
});

test("in play thrown mines that miss a vehicle are spent and roll for nothing more",async()=>{
  const f=await range("mineThrower",950);dice([1]);
  const weapon=f.a.items.contents.find(item=>item.system.thrownField),rounds=weapon.system.ammunition.value,report=String(await f.car(0));
  assert.match(report,/miss/i);
  assert.doesNotMatch(report,/go off/);
  assert.equal(weapon.system.ammunition.value,rounds-1);
  assert.equal(encounter().pending.length,0);
  assert.deepEqual(f.countersOf(),[]);
});

test("in play a car that drives over the thrown counter sets the mines off like any other mines",async()=>{
  for(const [preset,underbody] of [["mineThrower",/underbody 2d6 /],["mineThrowerImproved",/underbody 2d6\+3 /]]) {
    resetGameplay();
    const f=await range(preset,950);
    await f.ground(0,10.75);
    assert.equal(f.countersOf().length,1);
    f.b.system.speed=10;
    const report=String(await command("move",f.b,{tokenUuid:f.target.uuid,kind:"straight",distance:1}));
    assert.match(report,/mines: direct contact; trigger 1d6 \[3\] = 3, detonated/,preset);
    assert.match(report,underbody,preset);
    assert.deepEqual(f.countersOf(),[],"the counter is used up");
    assert.ok(f.b.system.armor.underbody.value<20,preset);
    assert.deepEqual(encounter().fight.now.vehicles.find(entry=>entry.key===f.b.uuid).foe,{...f.by,aboard:f.b.system.crew.map(member=>game.actors.get(member.actorId).uuid)},"whoever threw the mines is credited (issue #590)");
  }
});

// The weapon list (p. 34) allows the thrower ordinary or napalm loads; napalm mines are on p. 81.
test("the napalm load costs what a napalm mine costs, and makes the thrower volatile",()=>{
  for(const [key,base,field,cost,weight,damage] of [["mineThrowerNapalmMines","mineThrower","mine",60,5,"1d6"],["mineThrowerImprovedNapalmMines","mineThrowerImproved","improvedMine",150,10,"2d6"]]) {
    const data=PRESETS[key].system,plain=PRESETS[base].system,layer=PRESETS[`${field}NapalmMines`].system;
    assert.deepEqual(sourceOf(PRESETS[key]),{publication:BOOK,page:81},key);
    assert.deepEqual([thrownMine(data),data.fieldLoad,data.ammoCost,data.ammoWeight,data.damage,data.explosive],[field,"napalm",cost,weight,damage,true],key);
    assert.deepEqual([data.ammoCost,data.ammoWeight,data.damage],[layer.ammoCost,layer.ammoWeight,layer.damage],"the same mine as the layer's");
    assert.deepEqual([data.toHit,data.cost,data.weight,data.spaces,data.durability.max,data.ammunition.max,data.maxRange],[plain.toHit,plain.cost,plain.weight,plain.spaces,plain.durability.max,plain.ammunition.max,plain.maxRange],key);
    assert.ok(!plain.explosive,"the thrower with ordinary mines is not volatile");
    assert.equal(weaponDeclarationClass(data),"largeBore",key);
    assert.notEqual(weaponType(data),weaponType(plain));
  }
});

test("in play thrown napalm mines lay a napalm counter, and a car that sets it off is set alight as by any napalm mine",async()=>{
  const f=await range("mineThrowerNapalmMines",950);
  assert.match(String(await f.ground(0,10.75)),/vs 5: hit.*; mine counter placed/);
  assert.deepEqual(f.countersOf().map(counter=>counter.hazard),[{kind:"mine",load:"napalm",created:1,checked:[],by:f.by}]);
  f.b.system.speed=10;
  const report=String(await command("move",f.b,{tokenUuid:f.target.uuid,kind:"straight",distance:1}));
  assert.match(report,/mines: direct contact; trigger 1d6 \[3\] = 3, detonated/);
  assert.match(report,/underbody 1d6 /);
  assert.deepEqual(f.b.system.turnState.fireEffects,[{modifier:4,expires:4}]);
  assert.deepEqual(f.countersOf(),[]);
});

// The page bars the improved mine layer's mines, so the thrower loaded with them is withdrawn from sale.
test("the thrower loaded with improved mines is offered in no list and cannot be bought; the ordinary one still can",async()=>{
  const withdrawn=["mineThrowerImproved","mineThrowerImprovedNapalmMines"],all=allowedPublications(Object.fromEntries(OPTIONAL_PUBLICATIONS.map(id=>[id,true])));
  assert.deepEqual(Object.keys(PRESETS).filter(key=>withdrawalOf(PRESETS[key])).sort(),withdrawn);
  for(const key of withdrawn) {
    assert.match(withdrawalOf(PRESETS[key]),/cannot throw the improved mine layer's mines \(Compendium 1990 p\. 77\)/);
    assert.equal(presetAllowed(PRESETS[key],all),false,key);
    assert.throws(()=>requireAllowedPreset(PRESETS[key],all),/is not sold: a mine thrower cannot throw/,key);
  }
  const listed=searchEquipment("mine thrower","weapon",{allowed:all}).map(entry=>entry.value).sort();
  assert.deepEqual(listed,["mineThrower","mineThrowerNapalmMines"]);
  assert.deepEqual(searchEquipment("Mine-flinger","weapon",{allowed:all}).map(entry=>entry.value).sort(),["mineThrower","mineThrowerNapalmMines"],"the book's term finds only what is sold");
  for(const key of ["mineThrower","mineThrowerNapalmMines"]){assert.equal(withdrawalOf(PRESETS[key]),"");assert.equal(presetAllowed(PRESETS[key],all),true);}
  assert.equal(withdrawalOf({flags:{"ballistic-asphalt":{withdrawn:7}}}),"");assert.equal(withdrawalOf(undefined),"");
  allow();
  const p=driver("Buyer"),a=vehicle("Shopper",p);game.actors.push(p,a);
  await assert.rejects(command("preset",a,{preset:"mineThrowerImproved"}),/Mine thrower, improved mines is not sold/);
  await assert.rejects(command("preset",a,{preset:"mineThrowerImprovedNapalmMines"}),/is not sold/);
  assert.equal(a.items.contents.filter(item=>thrownMine(item.system)).length,0);
  await command("preset",a,{preset:"mineThrower"});
  assert.equal(a.items.contents.filter(item=>thrownMine(item.system)).length,1);
});
