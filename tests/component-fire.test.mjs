// SPDX-License-Identifier: GPL-3.0-only
// Classic pp. 30-31: a damaged power plant, flamethrower or flaming oil jet can set the vehicle on fire.
import assert from "node:assert/strict";
import {test,beforeEach} from "node:test";
import {saved,scene,driver,vehicle,token,gun,command,phases,roadDrawing,resetGameplay} from "./support/gameplay-fixture.mjs";
import {componentFireChance,componentFireMark,componentFireDue} from "../module/rules/component-fire.mjs";
import {PRESETS} from "../module/data/equipment.mjs";

beforeEach(resetGameplay);
const plant={type:"component",system:{kind:"plant"}},flame={type:"weapon",system:{kind:"flame"}},jet={type:"weapon",system:{kind:"burningOil"}},other={type:"weapon",system:{kind:"projectile"}};

test("the chance needs enemy fire and a fire-prone component, and heat raises it",()=>{
  const hit={weapon:true};
  assert.deepEqual([plant,flame,jet,other].map(item=>componentFireChance(hit,[item])),[2,2,2,0]);
  for(const hot of [{laser:true},{flamethrower:true}])assert.equal(componentFireChance({...hit,...hot},[plant]),4);
  assert.equal(componentFireChance({flamingOil:true},[plant]),4);
  assert.equal(componentFireChance({...hit,collision:true},[plant]),0);assert.equal(componentFireChance({mine:true},[plant]),0);assert.equal(componentFireChance(hit,[]),0);
  assert.equal(componentFireChance(hit,[{system:{kind:"flame",location:"cargo"}}]),0);
});

test("a turn keeps its highest chance, and the next turn starts again",()=>{
  const hot=componentFireMark({weapon:true,laser:true},[plant],{turn:"e:1"});assert.deepEqual(hot,{turn:"e:1",chance:4});
  assert.deepEqual(componentFireMark({weapon:true},[plant],{turn:"e:1",previous:hot}),hot);
  assert.deepEqual(componentFireMark({weapon:true},[plant],{turn:"e:2",previous:hot}),{turn:"e:2",chance:2});
  assert.equal(componentFireDue(hot,"e:1"),4);assert.equal(componentFireDue(hot,"e:2"),0);assert.equal(componentFireDue(undefined,"e:1"),0);
});

// The gunner's car shoots the front of a car 4 inches away whose front armor is gone; its power plant is next.
async function range({armor=0,laser=false,armorType="plastic",extinguisher=0,setup=()=>{}}={}) {
  const p=driver("Gunner"),q=driver("Target pilot"),a=vehicle("Shooter",p),b=vehicle("Target",q);game.actors.push(p,q,a,b);
  let weapon=await gun(a);await a.createEmbeddedDocuments("Item",[{name:"Own plant",type:"component",system:{kind:"plant",location:"frontPlant",durability:{value:10,max:10}}}]);if(laser){await a.createEmbeddedDocuments("Item",[structuredClone(PRESETS.laser)]);weapon=a.items.at(-1);}weapon.system.damage="2";
  b.system.armor.front.value=armor;b.system.design.armorType=armorType;
  await b.createEmbeddedDocuments("Item",[{name:"Plant",type:"component",system:{kind:"plant",location:"frontPlant",durability:{value:10,max:10}}},...(extinguisher?[{name:"Extinguisher",type:"component",system:{kind:"extinguisher",location:"equipment",capacity:extinguisher,durability:{value:1,max:1}}}]:[])]);
  const source=token(a,400,1200,0),target=token(b,400,800,180);canvas.scene=scene;const f={p,q,a,b,weapon,plant:b.items[0]};await setup(f);await command("start");
  return {...f,fire:()=>command("attack",a,{itemId:weapon.id,tokenUuid:source.uuid,targetUuid:target.uuid,person:p.id,side:"front",modifier:5})};
}
// Every d6 shows `one`; 2d6 always hits and never lights a weapon's own fire; a pick among several takes the first.
const dice=(one,pair=12)=>{globalThis.Roll=class{constructor(formula){this.formula=formula;}async evaluate(){this.total=this.formula==="2d6"?pair:/^\d+$/.test(this.formula)?Number(this.formula):this.formula==="1d6"?one:this.formula==="1d6-2"?2:1;this.dice=/d/.test(this.formula)?[{results:[{result:this.total,active:true}]}]:[];return this;}};};

for(const [name,options,one,burning,report] of [
  ["a damaged plant burns on a 2",{},2,true,/fire on 2 or less: it catches fire/],
  ["a damaged plant does not burn on a 3",{},3,false,/fire on 2 or less: no fire/],
  ["a laser makes that a 4",{laser:true},4,true,/fire on 4 or less: it catches fire/],
  ["armor that stops the shot leaves nothing to check",{armor:20},1,false,null],
  ["fireproof armor that let the damage in does not help",{armorType:"fireproof"},2,true,/it catches fire/],
  ["an extinguisher can put it out at once",{extinguisher:3},2,false,/the extinguisher puts it out/]
])test(name,async()=>{
  const f=await range(options);dice(one);await f.fire();
  const text=await phases(5);assert.equal(f.b.system.burning,burning);
  if(report)assert.match(text,report);else assert.doesNotMatch(text,/fire check/);
  assert.equal(f.plant.system.durability.value<10,options.armor!==20);
});

test("the check is made once, in the turn of the hit",async()=>{
  const f=await range();dice(6);await f.fire();assert.match(await phases(5),/fire check/);
  dice(1);assert.doesNotMatch(await phases(5),/fire check/);assert.equal(f.b.system.burning,false);
});

test("burning oil that reaches the plant from below gives 4 in 6",async()=>{
  const p=driver("Pilot"),a=vehicle("Car",p);game.actors.push(p,a);a.system.speed=20;a.system.armor.underbody.value=0;
  await a.createEmbeddedDocuments("Item",[{name:"Plant",type:"component",system:{kind:"plant",location:"frontPlant",durability:{value:10,max:10}}}]);
  const counter=token(a,400,400,0);canvas.scene=scene;await command("start");
  roadDrawing({x:400,y:350,rotation:0,shape:{width:50,height:50},flags:{"ballistic-asphalt":{hazard:{kind:"burningOil",created:1,checked:[]}}}});
  dice(4);
  await command("move",a,{tokenUuid:counter.uuid,kind:"straight",distance:1});
  assert.equal(a.items[0].system.durability.value,8);assert.deepEqual(a.system.turnState.componentFire,{turn:`${saved.id}:1`,chance:4});
});

test("a cycle's plant hit from the side is checked too",async()=>{
  const f=await range({setup:f=>{f.b.system.design.body="cycleMedium";f.b.system.design.wheels=2;f.b.system.tires=["front","rear"].map(corner=>({label:corner,corner,value:9,max:9}));}});scene.tokens.contents.at(-1).rotation=90;
  dice(2,7);await command("attack",f.a,{itemId:f.weapon.id,tokenUuid:scene.tokens.contents[0].uuid,targetUuid:scene.tokens.contents[1].uuid,person:f.p.id,side:"right",modifier:15});
  assert.match(await phases(5),/fire on 2 or less: it catches fire/);assert.equal(f.b.system.burning,true);
});
