// SPDX-License-Identifier: GPL-3.0-only
// Compendium, second edition (1990), p. 80: the spike plate dropped under a vehicle, and its harmless look-alike
// (#27). Numbers were read from the page image. The fixture's die always shows 3.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {PRESETS} from "../module/data/equipment.mjs";
import {zoneEffect,zoneProximity,fieldLoad,spikePlate} from "../module/rules/hazards.mjs";
import {construction,SPIKE_PLATE_BODY_REFUSAL,SPIKE_PLATE_MOUNT_REFUSAL} from "../module/rules/construction.mjs";
import {loadableRounds} from "../module/rules/mixed-loads.mjs";
import {publicationSettingKey,sourceOf} from "../module/rules/publications.mjs";
import {resetGameplay,scene,driver,vehicle,token,command,roadDrawing} from "./support/gameplay-fixture.mjs";

const BOOK="compendium-2e-1990";
const allow=()=>{const get=game.settings.get;game.settings.get=(scope,key)=>key===publicationSettingKey(BOOK)?true:get(scope,key);};
const hazard=data=>({"ballistic-asphalt":{hazard:{checked:[],...data}}});
async function ahead(data,{tire="resistant",rearTires}={}) {
  const p=driver("Pilot"),a=vehicle("A",p);a.system.design.tire=tire;game.actors.push(p,a);
  if(rearTires){a.system.design.rearTires=rearTires;await command("build",a);}
  const t=token(a,0,400,0);canvas.scene=scene;
  roadDrawing({x:0,y:300,rotation:0,shape:{width:50,height:50},flags:hazard(data)});
  await command("start");a.system.speed=10;
  return {a,t,go:()=>command("move",a,{tokenUuid:t.uuid,kind:"straight",distance:1})};
}
beforeEach(resetGameplay);

test("the two plates are entered with the page's numbers",()=>{
  const row=key=>{const data=PRESETS[key].system;return [data.cost,data.weight,data.spaces,data.durability.max,data.ammunition.max,data.ammoCost,data.kind,data.mount,data.fieldLoad,data.disposable];};
  assert.deepEqual(row("spikePlate"),[200,50,1,4,1,0,"spikes","underbody","plate",true]);
  assert.deepEqual(row("fakeSpikePlate"),[50,10,1,1,1,0,"spikes","underbody","fakePlate",true]);
  for(const key of ["spikePlate","fakeSpikePlate"])assert.deepEqual(sourceOf(PRESETS[key]),{publication:BOOK,page:80});
});

test("a plate strikes every tire with no die for a hit: two dice, or one for solid and plastic-core tires",()=>{
  for(const roll of [1,6]) {
    const plate=zoneEffect("spikes",{roll,load:"plate"});
    assert.deepEqual([plate.tireDamage,plate.tireHalf,plate.underbodyDamage,plate.consumed,plate.burst],["2d6",false,"0",false,false]);
    assert.equal(zoneEffect("spikes",{roll,load:"plate",solid:true}).tireDamage,"1d6");
    assert.equal(zoneEffect("spikes",{roll,load:"plate",plasticCore:true}).tireDamage,"1d6");
    const fake=zoneEffect("spikes",{roll,load:"fakePlate"});
    assert.deepEqual([fake.tireDamage,fake.underbodyDamage,fake.consumed],["0","0",false]);
  }
  assert.deepEqual([zoneProximity("spikes","plate"),zoneProximity("spikes","fakePlate"),zoneProximity("spikes","")],[0,0,0.25],"only a touch counts");
  assert.deepEqual([spikePlate("spikes","plate"),spikePlate("spikes","fakePlate"),spikePlate("spikes","explosive"),spikePlate("mine","plate")],[true,true,false,false]);
  assert.equal(fieldLoad("mine","plate"),"");
  assert.equal(zoneEffect("spikes",{load:"plate",solid:true,truck:true}).tireDamage,"0","solid truck tires take nothing from spikes");
});

test("a car that touches a plate takes two dice on every tire, and the plate stays",async()=>{
  const {a,go}=await ahead({kind:"spikes",load:"plate"}),before=a.system.tires.map(tire=>tire.value),report=await go();
  assert.match(report,/spike plate: direct contact/);assert.doesNotMatch(report,/trigger/);
  assert.match(report,/tire 1: 2d6 \[3, 3\] = 6/);
  assert.deepEqual(a.system.tires.map((tire,index)=>before[index]-tire.value),before.map(()=>6));
  assert.equal(a.system.armor.underbody.value,20);assert.equal(scene.drawings.length,1);
});

test("solid tires take one die from a plate, not half of two",async()=>{
  const {a,go}=await ahead({kind:"spikes",load:"plate"},{tire:"solid"}),before=a.system.tires.map(tire=>tire.value);await go();
  assert.deepEqual(a.system.tires.map((tire,index)=>before[index]-tire.value),before.map(()=>3));
});

test("a plate rolls for each axle using that wheel's type",async()=>{
  const {a,go}=await ahead({kind:"spikes",load:"plate"},{tire:"solid",rearTires:{tire:"resistant"}});
  const report=await go();
  assert.match(report,/tire 1: 1d6/);
  assert.match(report,/tire 3: 2d6/);
  assert.deepEqual(a.system.tires.map(tire=>tire.max-tire.value),[3,3,6,6]);
});

test("the look-alike harms nothing and stays",async()=>{
  const {a,go}=await ahead({kind:"spikes",load:"fakePlate"}),before=a.system.tires.map(tire=>tire.value),report=await go();
  assert.match(report,/spike plate: direct contact/);
  assert.deepEqual(a.system.tires.map(tire=>tire.value),before);assert.equal(scene.drawings.length,1);
});

test("a dropped plate lies under the vehicle that dropped it, which drives off unharmed; the next car is struck",async()=>{
  allow();
  const p=driver("Pilot"),q=driver("Other"),a=vehicle("A",p),b=vehicle("B",q);game.actors.push(p,q,a,b);
  const t=token(a,0,400,0),u=token(b,0,520,0);canvas.scene=scene;
  await command("build",a);await command("preset",a,{preset:"spikePlate"});await command("preset",a,{preset:"fakeSpikePlate"});
  const [plate,fake]=a.items.slice(-2);
  await command("start");
  const report=await command("attack",a,{tokenUuid:t.uuid,itemId:plate.id,person:p.id});
  assert.match(report,/placed spike plate field/);
  const drawing=scene.drawings.at(-1),field=drawing.getFlag("ballistic-asphalt","hazard");
  assert.deepEqual([field.kind,field.load,field.checked],["spikes","plate",[a.uuid]]);
  assert.deepEqual([drawing.x+25,drawing.y+25,drawing.shape.width,drawing.shape.height],[t.x+t.width*50,t.y+t.height*50,50,50],"centred under the dropping vehicle");
  assert.equal(plate.system.ammunition.value,0);
  await assert.rejects(command("attack",a,{tokenUuid:t.uuid,itemId:plate.id,person:p.id}),/Replace the spent launcher|already fired|empty/);
  const own=a.system.tires.map(tire=>tire.value);a.system.speed=10;
  await command("move",a,{tokenUuid:t.uuid,kind:"straight",distance:1});
  assert.deepEqual(a.system.tires.map(tire=>tire.value),own,"the dropper's own tires are not struck");
  const other=b.system.tires.map(tire=>tire.value);b.system.speed=10;
  const struck=await command("move",b,{tokenUuid:u.uuid,kind:"straight",distance:1});
  assert.match(struck,/spike plate: direct contact/);
  assert.deepEqual(b.system.tires.map((tire,index)=>other[index]-tire.value),other.map(()=>6));
  assert.equal(scene.drawings.length,1,"the plate is not used up");
  assert.equal(fake.system.fieldLoad,"fakePlate");
});

test("a plate takes no other round, and is refused off the underbody or under a small vehicle",()=>{
  assert.deepEqual(loadableRounds(PRESETS.spikePlate.system),[]);
  const plate=mount=>({system:{...structuredClone(PRESETS.spikePlate.system),mount}}),fake={system:structuredClone(PRESETS.fakeSpikePlate.system)};
  const problems=(body,items,extra={})=>construction({body,items,...extra}).errors.join(" ");
  assert.doesNotMatch(problems("midsize",[plate("underbody"),fake]),/spike plate/i);
  assert.match(problems("midsize",[plate("rear")]),new RegExp(SPIKE_PLATE_MOUNT_REFUSAL));
  for(const body of ["subcompact","cycleLight","trikeLight"])assert.match(problems(body,[plate("underbody")]),new RegExp(SPIKE_PLATE_BODY_REFUSAL),body);
  assert.match(problems("subcompact",[fake]),new RegExp(SPIKE_PLATE_BODY_REFUSAL),"the look-alike fits where the plate fits");
  assert.match(problems("trikeMedium",[plate("underbody")],{reversed:true}),new RegExp(SPIKE_PLATE_BODY_REFUSAL));
  assert.doesNotMatch(problems("trikeMedium",[plate("underbody")]),/spike plate/i);
  assert.match(problems("cycleLight",[{system:{...structuredClone(PRESETS.spikePlate.system),onSidecar:true}}]),new RegExp(SPIKE_PLATE_BODY_REFUSAL),"nor on a sidecar");
});
