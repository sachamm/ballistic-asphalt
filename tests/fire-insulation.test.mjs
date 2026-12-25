// SPDX-License-Identifier: GPL-3.0-only
// Compendium, second edition (1990), p. 86: fire insulation around one part (#27 step 5). Numbers were read from the page image.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {PRESETS} from "../module/data/equipment.mjs";
import {construction} from "../module/rules/construction.mjs";
import {FIRE_INSULATION_COST,FIRE_INSULATION_WEIGHT,FIRE_INSULATION_SPACE,FIRE_INSULATION_SOURCE,fireInsulated,fireInsulationFits,fireInsulationCovered,fireInsulationBuild,fireInsulationErrors,insulatedValue,insulatedDurability,flameHit} from "../module/rules/fire-insulation.mjs";
import {componentFireChance} from "../module/rules/component-fire.mjs";
import {ITEM_STAT_FIELDS} from "../module/rules/record-locks.mjs";
import {publicationSettingKey} from "../module/rules/publications.mjs";
import {execute} from "../module/services/gameplay.mjs";
import {FIRE_INSULATION_AFTER_BUILD} from "../module/services/equipment.mjs";
import {resetGameplay,scene,driver,vehicle,token,gun,command,owner,gm} from "./support/gameplay-fixture.mjs";

const BOOK="compendium-2e-1990";
const allow=()=>{const get=game.settings.get;game.settings.get=(scope,key)=>key===publicationSettingKey(BOOK)?true:get(scope,key);};
beforeEach(resetGameplay);

const weapon=(extra={})=>({type:"weapon",system:{kind:"projectile",mount:"front",location:"equipment",spaces:2,quantity:1,durability:{value:3,max:3},fireInsulated:true,...extra}});
const plant=(extra={})=>({type:"component",system:{kind:"plant",location:"frontPlant",spaces:0,durability:{value:10,max:10},fireInsulated:true,...extra}});
const tank=gallons=>({type:"component",system:{kind:"fuelTank",location:"equipment",quantity:1,durability:{value:4,max:4},gas:{tank:"economy",gallons},fireInsulated:true}});

test("insulation is $150 and 25 lb for each space of the part, and takes a space",()=>{
  assert.deepEqual([FIRE_INSULATION_COST,FIRE_INSULATION_WEIGHT,FIRE_INSULATION_SPACE],[150,25,1]);
  assert.deepEqual(FIRE_INSULATION_SOURCE,{publication:BOOK,page:86});
  assert.deepEqual(fireInsulationBuild(2),{cost:300,weight:50,space:1,covered:2});
  assert.deepEqual(fireInsulationBuild(0.5),{cost:75,weight:12.5,space:1,covered:0.5});
  assert.deepEqual(fireInsulationBuild(0),{cost:0,weight:0,space:1,covered:0});
  assert.equal(fireInsulationCovered(weapon()),2);
  assert.equal(fireInsulationCovered(weapon({magazines:[{id:"m1"}]})),3,"an extra magazine is insulated with its weapon");
  assert.equal(fireInsulationCovered(plant(),{plantSpaces:5}),5);
  assert.deepEqual([fireInsulationCovered(tank(5)),fireInsulationCovered(tank(15)),fireInsulationCovered(tank(16))],[0,1,2]);
  assert.ok(ITEM_STAT_FIELDS.includes("fireInsulated"));
});

test("a weapon, an electric plant or a fuel tank can be insulated; a combustion engine cannot",()=>{
  assert.deepEqual(fireInsulationErrors([weapon(),plant(),tank(10),weapon({fireInsulated:false})]),[]);
  assert.deepEqual(fireInsulationErrors([plant({gas:{engine:"gas50"}})]),["A combustion engine cannot be insulated."]);
  assert.equal(fireInsulationFits(plant({gas:{engine:"gas50"}})),false);
  assert.deepEqual(fireInsulationErrors([{type:"component",system:{kind:"extinguisher",location:"equipment",fireInsulated:true}}]),["Fire insulation fits an installed weapon, an electric power plant or a fuel tank."]);
  assert.deepEqual(fireInsulationErrors([weapon({discharger:true})]),["Fire insulation fits an installed weapon, an electric power plant or a fuel tank."]);
  assert.deepEqual(fireInsulationErrors([weapon({location:"cargo"})]),["Fire insulation fits an installed part, not one packed as cargo."]);
  assert.deepEqual(fireInsulationErrors([weapon({onSidecar:true})]),["Fire insulation on a sidecar's parts is not supported yet."]);
  assert.deepEqual(fireInsulationErrors([weapon({quantity:2})]),["Record each insulated part as a separate item."]);
  assert.deepEqual(fireInsulationErrors([weapon({componentArmor:{value:2,max:2}})]),["A part carries fire insulation or component armor, not both."]);
  assert.deepEqual(fireInsulationErrors([weapon()],{cycle:true}),["Fire insulation on a cycle is not supported yet."]);
  assert.equal(fireInsulated({fireInsulated:1}),false);assert.equal(fireInsulationFits(weapon({personal:true})),false);
});

test("construction adds the insulation's price, weight and one space",()=>{
  const made=(preset,extra={})=>({...structuredClone(preset),system:{...structuredClone(preset.system),location:"equipment",...extra}});
  const bare=construction({body:"midsize",items:[made(PRESETS.flame)]}),jacket=construction({body:"midsize",items:[made(PRESETS.flame,{fireInsulated:true})]});
  assert.deepEqual([jacket.cost-bare.cost,jacket.weight-bare.weight,jacket.usedSpaces-bare.usedSpaces],[300,50,1],"a two-space flame projector");
  const unit=construction({body:"midsize",plant:"car3",items:[plant()]}),none=construction({body:"midsize",plant:"car3"});
  assert.deepEqual([unit.cost-none.cost,unit.weight-none.weight,unit.usedSpaces-none.usedSpaces],[750,125,1],"a five-space plant");
  const full="Turret capacity exceeded or no suitable turret is installed.";
  const turretGun=insulated=>made(PRESETS.gun,{mount:"turret",fireInsulated:insulated});
  const inTurret=construction({body:"midsize",items:[PRESETS.turret2,turretGun(true)]}),plainTurret=construction({body:"midsize",items:[PRESETS.turret2,turretGun(false)]});
  assert.deepEqual([inTurret.cost-plainTurret.cost,inTurret.usedSpaces-plainTurret.usedSpaces,inTurret.errors.includes(full)],[150,0,false]);
  assert.ok(construction({body:"midsize",items:[PRESETS.turret1,turretGun(true)]}).errors.includes(full));
  assert.ok(construction({body:"midsize",items:[made(PRESETS.gun,{fireInsulated:true,componentArmor:{value:2,max:2}})]}).errors.includes("A part carries fire insulation or component armor, not both."));
  assert.deepEqual(jacket.errors,bare.errors);
  // A fuel tank is priced by the space it would take alone.
  const fuel=(gallons,insulated)=>construction({body:"midsize",items:[{...tank(gallons),system:{...tank(gallons).system,fireInsulated:insulated}}]});
  for(const [gallons,cost,weight] of [[5,0,0],[15,150,25],[16,300,50]])assert.deepEqual([fuel(gallons,true).cost-fuel(gallons,false).cost,fuel(gallons,true).weight-fuel(gallons,false).weight,fuel(gallons,true).usedSpaces-fuel(gallons,false).usedSpaces],[cost,weight,1]);
});

test("flame damage to an insulated part is halved, rounded up; an insulated weapon cannot start a fire",()=>{
  assert.equal(insulatedValue(3),6);
  assert.deepEqual([6,5,4,3,2,1,0].map(left=>insulatedDurability(3,left)),[3,2,2,1,1,0,0]);
  assert.deepEqual([flameHit({flamethrower:true}),flameHit({flamingOil:true}),flameHit({laser:true}),flameHit({})],[true,true,false,false]);
  const flame=insulated=>({type:"weapon",system:{kind:"flame",location:"equipment",fireInsulated:insulated}});
  assert.equal(componentFireChance({weapon:true},[flame(false)]),2);
  assert.equal(componentFireChance({weapon:true},[flame(true)]),0);
  assert.equal(componentFireChance({weapon:true,laser:true},[flame(true),flame(false)]),4);
  assert.equal(componentFireChance({weapon:true},[plant()]),2,"an insulated plant can still start a fire: the page names weapons");
});

// Every d6 shows `one`; 2d6 always hits.
const dice=one=>{globalThis.Roll=class{constructor(formula){this.formula=formula;}async evaluate(){this.total=this.formula==="2d6"?12:/^\d+$/.test(this.formula)?Number(this.formula):this.formula==="1d6"?one:1;this.dice=/d/.test(this.formula)?[{results:[{result:this.total,active:true}]}]:[];return this;}};};
const turn=async()=>{const reports=[];for(let i=0;i<5;i++)reports.push(String(await command("next")));return reports.join("\n");};

test("in play the insulation is fitted between encounters; after the first build only by the GM",async()=>{
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);token(a,0,400,0);canvas.scene=scene;
  const part=await gun(a),as=(user,insulated,itemId=part.id)=>execute({action:"configureFireInsulation",actorUuid:a.uuid,payload:{itemId,insulated}},user);
  await assert.rejects(as(owner,true),/Compendium|publication|allow/i);
  allow();
  assert.match(await as(owner,true),/fire insulation fitted/);
  assert.equal(part.system.fireInsulated,true);
  await assert.rejects(command("configureComponentArmor",a,{itemId:part.id,points:2}),/fire insulation or component armor, not both/);
  assert.match(await as(owner,false),/fire insulation removed/);
  await command("configureComponentArmor",a,{itemId:part.id,points:2});
  await assert.rejects(as(owner,true),/fire insulation or component armor, not both/);
  await command("configureComponentArmor",a,{itemId:part.id,points:0});
  await assert.rejects(as(owner,"yes"),/Say whether/);
  await assert.rejects(as(owner,true,"missing"),/Choose an installed weapon/);
  await command("build",a);
  await assert.rejects(as(owner,true),error=>error.message===FIRE_INSULATION_AFTER_BUILD);
  assert.match(await as(gm,true),/fire insulation fitted/);
  await command("start");
  await assert.rejects(as(gm,false),/between encounters/);
});

// The gunner's car shoots the bare front of a car 4 inches away; its front gun is the first part reached.
async function range({flame,insulated}) {
  const p=driver("Gunner"),q=driver("Target pilot"),a=vehicle("Shooter",p),b=vehicle("Target",q);game.actors.push(p,q,a,b);
  const weapon=await gun(a);weapon.system.damage="3";if(flame)weapon.system.kind="flame";
  b.system.armor.front.value=0;
  const part=await gun(b);part.system.durability={value:4,max:4};if(insulated)part.system.fireInsulated=true;
  const source=token(a,400,1200,0),target=token(b,400,800,180);canvas.scene=scene;await command("start");
  return {b,part,fire:async()=>{await command("attack",a,{itemId:weapon.id,tokenUuid:source.uuid,targetUuid:target.uuid,person:p.id,side:"front",modifier:5});return turn();}};
}

test("in play a flame weapon does half damage to an insulated part",async()=>{
  const f=await range({flame:true,insulated:true});dice(6);
  await f.fire();
  assert.equal(f.part.system.durability.value,2,"3 damage, halved and rounded up");
  await f.fire();
  assert.equal(f.part.system.durability.value,0);
});

test("in play other weapons, and flame on an uninsulated part, do full damage",async()=>{
  let f=await range({flame:false,insulated:true});dice(6);
  await f.fire();
  assert.equal(f.part.system.durability.value,1);
  resetGameplay();
  f=await range({flame:true,insulated:false});dice(6);
  await f.fire();
  assert.equal(f.part.system.durability.value,1);
});

test("in play a vehicle fire does not damage an insulated part, and an insulated weapon cannot make it explode",async()=>{
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);token(a,0,400,0);canvas.scene=scene;
  const first=await gun(a);await gun(a);const second=a.items.filter(item=>item.type==="weapon")[1];
  first.system.fireInsulated=true;first.system.explosive=true;
  await command("start");a.system.burning=true;dice(1);
  await turn();
  assert.deepEqual([first.system.durability.value,second.system.durability.value],[3,2]);
  // Without the insulation the same roll blows the vehicle up.
  first.system.fireInsulated=false;
  await turn();
  assert.deepEqual([first.system.durability.value,second.system.durability.value],[0,0]);
});
