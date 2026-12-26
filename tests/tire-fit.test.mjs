// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,driver,vehicle,command,observer} from "./support/gameplay-fixture.mjs";
import {construction} from "../module/rules/construction.mjs";
import {designFor,resolveGmQuery} from "../module/services/gameplay.mjs";
import {wheelSpec} from "../module/rules/tire-fit.mjs";
import {fundsBalance} from "../module/rules/funds-ledger.mjs";
import {fallTireSplit} from "../module/rules/falls.mjs";
import {fitStoredTire,removedTireEntry,rearTireOffer} from "../module/rules/tire-change.mjs";
import {tireCondition} from "../module/rules/tires.mjs";

beforeEach(resetGameplay);
test("matching axles can differ, dual rears use all four positions and two odd pairs cost just one class",()=>{
  const design={tire:"standard",wheels:6,body:"pickup"};
  const plain=construction(design),mixed=construction({...design,rearTires:{tire:"reinforced",steelbelt:true}});
  assert.equal(mixed.cost-plain.cost,400);
  assert.equal(mixed.weight-plain.weight,120);
  assert.deepEqual(mixed.wheelProfiles.map(w=>w.dp),[4,4,7,7,7,7]);
  assert.equal(mixed.handlingClass,plain.handlingClass);
  const odd=construction({...design,wheelTires:[{index:0,tire:"reinforced"},{index:5,tire:"standard",radial:true}]});
  assert.equal(odd.handlingClass,plain.handlingClass-1);
});
test("rear refit stores old tires, a carried spare fits once and the next matching tire restores handling",async()=>{
  const p=driver("Mechanic"),a=vehicle("Car",p);p.system.mechanic=3;game.actors.push(p,a);
  a.system.design.tire="standard";a.system.design.rearTires={tire:"reinforced"};
  await command("build",a);
  assert.deepEqual(a.system.tires.map(t=>t.max),[4,4,6,6]);
  a.system.service={funds:5000,minutes:0,log:[],salvaged:[],replacements:[]};
  a.system.tires[2].value=3;
  const work={person:p.id,tools:"basic"};
  await command("changeTireType",a,{...work,axle:"rear",tire:"solid"});
  assert.deepEqual(a.system.tires.map(t=>t.max),[4,4,12,12]);
  const [first,second]=a.system.service.salvaged,base=designFor(a);
  assert.equal(first.tireSpec.tire,"reinforced");
  const carry={stock:first.inventoryId,carry:true};
  await assert.rejects(resolveGmQuery({action:"carrySpare",actorUuid:a.uuid,payload:carry},{user:observer}));
  await command("carrySpare",a,carry);
  assert.equal(designFor(a).cargoUsed,base.cargoUsed+1);
  assert.equal(designFor(a).weight,base.weight+40);
  await assert.rejects(command("sellInventory",a,{target:"stock:"+first.inventoryId}),/Unload/);
  const install=async(index,part)=>{
    await command("service",a,{...work,operation:"salvageTire",target:"tire:"+index});
    await command("service",a,{...work,operation:"installPart",target:"stock:"+part.inventoryId,tire:index});
  };
  await install(0,first);
  assert.equal(designFor(a).cargoUsed,base.cargoUsed);
  assert.equal(a.system.tires[0].value,3);
  assert.equal(a.system.handlingClass,base.handlingClass-1);
  await command("build",a);
  assert.equal(wheelSpec(a.system.design,0).tire,"reinforced");
  assert.equal(a.system.tires[0].value,3);
  await install(1,second);
  assert.equal(a.system.handlingClass,base.handlingClass);
  await command("changeTireType",a,{...work,tire:"standard"});
  await command("build",a);
  assert.ok(a.system.tires.every(t=>t.max===4));
  a.system.design.rearTires.tire="solid";
  await assert.rejects(command("build",a),/paid tire/);
});

test("a front-only change on a legacy car keeps the rear tires and their damage",async()=>{
  const person=driver("Mechanic"),a=vehicle("Legacy",person);person.system.mechanic=3;game.actors.push(person,a);
  a.system.design.tire="standard";
  await command("build",a);
  a.system.service={funds:5000,minutes:0,log:[],salvaged:[],replacements:[]};
  a.system.tires[3].value=2;
  const work={person:person.id,tools:"basic"};
  await command("changeTireType",a,{...work,axle:"front",tire:"reinforced",steelbelt:true});
  assert.equal(fundsBalance(a.system.service),4700);
  assert.deepEqual(a.system.tires.map(tire=>tire.max),[7,7,4,4]);
  assert.deepEqual(a.system.service.salvaged.map(part=>part.tireSpec.tire),["standard","standard"]);
  await command("build",a);
  assert.equal(a.system.tires[3].value,2);
  assert.equal(wheelSpec(a.system.design,3).tire,"standard");
  await command("service",a,{...work,operation:"salvageTire",target:"tire:3"});
  assert.equal(a.system.service.salvaged.at(-1).system.cost,50);
  await command("service",a,{...work,operation:"replaceTire",target:"tire:3"});
  assert.equal(fundsBalance(a.system.service),4650);
  assert.equal(a.system.tires[3].value,4);
});

test("options count within each pair, and a stripped tire only counts on a plastic core",()=>{
  const car={body:"midsize",tire:"standard",wheels:4};
  const rearTires={tire:"standard",radial:true};
  const mixed=construction({...car,rearTires});
  assert.equal(mixed.handlingClass,construction(car).handlingClass);
  const odd={index:2,tire:"standard"};
  assert.equal(construction({...car,rearTires,wheelTires:[odd]}).handlingClass,mixed.handlingClass-1);
  assert.throws(()=>construction({...car,wheelTires:[odd,odd]}),/different wheel/);
  const tires=[{corner:"front-left",value:4,max:9},{corner:"rear-left",value:24,max:25}];
  assert.equal(tireCondition(tires,{plasticCore:[false,true]}).penalty,0);
  tires[1].value=20;
  assert.equal(tireCondition(tires,{plasticCore:[false,true]}).penalty,1);
});

test("a fall distributes points only among non-solid wheels",()=>{
  const tires=Array.from({length:4},()=>({value:10}));
  const split=fallTireSplit({total:5,tires,solid:[true,true,false,false],picks:[1]});
  assert.deepEqual(split.tires.map(t=>[t.index,t.damage]),[[2,2],[3,3]]);
});

test("odd installations respect family and source restrictions",()=>{
  const car={body:"midsize",tire:"standard",wheels:4},slick={...car,slick:true};
  const stock=removedTireEntry({label:"Spare",value:5,max:5},slick,"slick");
  assert.throws(()=>fitStoredTire(car,stock,1,new Set()),/does not allow/);
  assert.deepEqual(fitStoredTire(slick,stock,1,new Set()),[]);
  const cycle={body:"cycleHeavy",wheels:2,tire:"standard"};
  const spare=removedTireEntry({label:"Spare",value:5,max:6},{...cycle,tire:"reinforced"},"spare");
  assert.throws(()=>fitStoredTire(cycle,spare,0),/must match/);
});

test("switching to a trike keeps a stale rear choice reachable until it is cleared",()=>{
  const design={body:"midsize",wheels:4,tire:"standard",rearTires:{tire:"reinforced"}};
  assert.equal(wheelSpec(design,2).tire,"reinforced");
  Object.assign(design,{body:"trikeMedium",wheels:3});
  assert.ok(rearTireOffer(design).types.some(option=>option.selected&&option.value==="reinforced"));
  assert.equal(wheelSpec(design,2).tire,"standard");
  assert.ok(construction(design).errors.some(error=>error.includes("Separate axle")));
  design.rearTires.tire="";
  assert.equal(rearTireOffer(design),null);
  assert.ok(!construction(design).errors.some(error=>error.includes("Separate axle")));
});
