// SPDX-License-Identifier: GPL-3.0-only
// Tires that burn while the vehicle does not (Classic pp. 31, 48-49; #37).
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,driver,vehicle,token,command,scene,saved,setSaved,roadDrawing,gm,owner} from "./support/gameplay-fixture.mjs";
import {execute,phaseKey,encounter} from "../module/services/gameplay.mjs";
import {burningTires,vehicleAlight,tireFireChanges,tiresToCheck,tireFireTurn,tiresAfterFire,firesOut} from "../module/rules/tire-fire.mjs";

beforeEach(resetGameplay);
const four=(...values)=>values.map((value,index)=>({label:`Tire ${index+1}`,corner:"",value,max:9,missing:false,wheelLost:false}));
const system=(armorType,extra={})=>({design:{body:"midsize",wheels:4,tire:"resistant",armorType,...extra},burning:false,tires:four(9,9,9,9),turnState:{}});
const fire={modifier:3,expires:2};

test("fireproof armor leaves the fire on the damaged tires; otherwise it counts against the vehicle",()=>{
  assert.deepEqual(tireFireChanges(system("fireproof"),[1,3],fire),{"system.turnState.tireFireEffects":[{tire:1,...fire},{tire:3,...fire}]});
  assert.deepEqual(tireFireChanges(system("reflectiveFireproof"),[0],fire),{"system.turnState.tireFireEffects":[{tire:0,...fire}]});
  assert.deepEqual(tireFireChanges(system("plastic"),[1,3],fire),{"system.turnState.fireEffects":[fire]});
  // The hit on the body already gave the vehicle its modifier.
  assert.deepEqual(tireFireChanges(system("plastic"),[1],fire,{bodyFire:false}),{});
  for(const armor of ["plastic","fireproof"])assert.deepEqual(tireFireChanges(system(armor,{tireFireproof:true}),[1],fire),{});
  assert.deepEqual(tireFireChanges(system("fireproof"),[],fire),{});
});

test("modifiers on one tire add up, and expired or burned-away ones are dropped",()=>{
  const car=system("fireproof");
  car.turnState.tireFireEffects=[{tire:0,modifier:2,expires:4},{tire:0,modifier:3,expires:5},{tire:1,modifier:9,expires:3},{tire:2,modifier:4,expires:4}];
  car.tires[2].value=0;
  assert.deepEqual(tiresToCheck(car,4),[{index:0,modifier:5}]);
});

test("the extinguisher die puts out every tire, and a vehicle fire takes the only point",()=>{
  const car=system("fireproof");car.tires[3].burning=true;
  const rolls=[{index:0,modifier:5,total:5},{index:1,modifier:5,total:6}];
  assert.deepEqual(tireFireTurn(car,{rolls,extinguisher:3,extinguisherRoll:4}).burning,[0,3]);
  assert.deepEqual(tireFireTurn(car,{rolls,extinguisher:3,extinguisherRoll:3}),{caught:[0],extinguished:true,out:[0,3],burning:[]});
  assert.deepEqual(tireFireTurn(car,{rolls,exploded:true}).burning,[]);
  assert.deepEqual(tiresAfterFire(car.tires,{burning:[3]}).map(tire=>tire.value),[9,9,9,8]);
  assert.deepEqual(tiresAfterFire(car.tires,{burning:[3],vehicleFire:true}).map(tire=>tire.value),[8,8,8,8]);
  const last=tiresAfterFire(four(1),{burning:[0]});
  assert.deepEqual([last[0].value,last[0].burning],[0,false]);
});

test("one change puts out the vehicle and its tires",()=>{
  const car=system("plastic");assert.deepEqual(firesOut(car),{});
  car.tires[2].burning=true;assert.equal(vehicleAlight(car),true);
  const out=firesOut(car);assert.deepEqual(Object.keys(out),["system.tires"]);
  assert.deepEqual(burningTires({...car,tires:out["system.tires"]}),[]);
});

async function play({armorType="fireproof",extinguisher=false,design={}}={}) {
  const p=driver("Driver"),a=vehicle("Car",p);game.actors.push(p,a);Object.assign(a.system.design,{armorType,...design});
  if(extinguisher)await command("preset",a,{preset:"extinguisher"});
  await command("build",a);const counter=token(a,400,400,0);canvas.scene=scene;await command("start");
  const hit=(extra={})=>setSaved({...saved,pending:[...saved.pending,{id:"tire-hit",actorUuid:a.uuid,side:"left",tire:1,amount:2,wheelDamage:true,controlAmount:0,fireModifier:7,burnDuration:1,...extra}]});
  const turn=async()=>{const from=saved.turn;let report="";while(saved.turn===from)report+=`${await command("next")}\n`;return report;};
  return {p,a,counter,hit,turn,alight:()=>burningTires(a.system),values:()=>a.system.tires.map(tire=>tire.value)};
}

test("a flame hit lights one tire of a fireproof car, which burns on while the car does not",async()=>{
  const {a,hit,turn,alight,values}=await play(),full=values();
  hit();const report=await turn();
  assert.match(report,/tire 2: fire check .* against 7: it catches fire/);
  assert.deepEqual([a.system.burning,alight()],[false,[1]]);
  assert.deepEqual(values(),full.map((value,index)=>index===1?value-3:value));
  await turn();assert.deepEqual(values(),full.map((value,index)=>index===1?value-4:value));
  assert.equal(a.system.burning,false);assert.equal(a.system.armor.front.value,a.system.armor.front.max);
});

test("on ordinary armor the same hit counts against the car",async()=>{
  const {a,hit,turn,alight}=await play({armorType:"plastic"});
  hit();await turn();
  assert.deepEqual([a.system.burning,alight()],[true,[]]);
});

test("a fireproof tire takes the damage and no fire",async()=>{
  const {a,hit,turn,alight}=await play({design:{tireFireproof:true}});
  hit();await turn();
  assert.deepEqual([a.system.burning,alight(),a.system.turnState.tireFireEffects??[]],[false,[],[]]);
});

test("the vehicle's extinguisher puts out its burning tires",async()=>{
  const {hit,turn,alight,values}=await play({extinguisher:true}),full=values();
  hit();assert.match(await turn(),/puts out burning tire 2/);
  assert.deepEqual(alight(),[]);assert.equal(values()[1],full[1]-2);
});

test("a tire that burns away stops burning and is lost like any other",async()=>{
  const {a,turn,alight,values}=await play();
  a.system.tires[1].value=1;await command("tireFire",a,{tire:1,burning:true});
  await turn();
  assert.deepEqual([values()[1],a.system.tires[1].burning,alight()],[0,false,[]]);
});

test("foam reaches burning tires, a portable extinguisher does not",async()=>{
  const {a,p,counter,alight}=await play();
  setSaved({...saved,active:false});await command("setupPersonal",p,{preset:"portableExtinguisher"});setSaved({...saved,active:true});
  const item=p.items.at(-1);await command("tireFire",a,{tire:0,burning:true});
  await assert.rejects(command("usePortableExtinguisher",p,{itemId:item.id,targetUuid:counter.uuid,fireType:"standard"}),/cannot put out a tire/);
  setSaved({...saved,pending:[{id:"foam",actorUuid:a.uuid,amount:0,foam:{extinguish:true},cause:"foam"}]});
  assert.match(await command("next"),/fire put out/);
  assert.deepEqual(alight(),[]);
});

for(const kind of ["burningOil","flameCloud"])test(`a ${kind} field lights the tires it scorches under fireproof armor`,async()=>{
  const {a}=await play();
  roadDrawing({x:300,y:300,rotation:0,shape:{width:200,height:200},flags:{"ballistic-asphalt":{hazard:{kind,checked:[]}}}});
  await command("next");
  const hurt=a.system.tires.flatMap((tire,index)=>tire.value<tire.max?[index]:[]);
  assert.ok(hurt.length>0);
  assert.deepEqual((a.system.turnState.tireFireEffects??[]).map(effect=>effect.tire),hurt);
  assert.deepEqual(a.system.turnState.fireEffects??[],[],"the armor keeps the fire off the vehicle");
});

test("a burning tire's replacement is unlit",async()=>{
  const {a,p}=await play();setSaved({...saved,active:false});
  Object.assign(a.system.tires[1],{burning:true,missing:true});
  a.system.service={funds:5000,minutes:0,log:[],salvaged:[]};p.system.mechanic=3;
  await command("service",a,{operation:"replaceTire",target:"tire:1",person:p.id,tools:"garage"});
  assert.deepEqual([a.system.tires[1].missing,a.system.tires[1].burning],[false,false]);
});

test("putting the last fire out by hand forgets the foam that struck it",async()=>{
  const {a}=await play();await command("tireFire",a,{tire:0,burning:true});
  setSaved({...saved,foamHits:{[a.uuid]:2}});
  await command("tireFire",a,{tire:0,burning:false});
  assert.equal(saved.foamHits[a.uuid],undefined);
});

test("only the GM marks a tire fire, and not where there is no tire",async()=>{
  const {a}=await play();
  await assert.rejects(execute({action:"tireFire",actorUuid:a.uuid,payload:{phase:phaseKey(encounter()),tire:0,burning:true}},owner),/Only the GM/);
  a.system.tires[0].missing=true;
  await assert.rejects(execute({action:"tireFire",actorUuid:a.uuid,payload:{phase:phaseKey(encounter()),tire:0,burning:true}},gm),/no tire left/);
});
