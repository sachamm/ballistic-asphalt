// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,driver,vehicle,command,observer} from "./support/gameplay-fixture.mjs";
import {designFor,resolveGmQuery} from "../module/services/gameplay.mjs";
import {BODIES} from "../module/rules/construction.mjs";
import {truckCabRow} from "../module/rules/oversized.mjs";
import {tireSize} from "../module/rules/tire-fit.mjs";
import {fitStoredTire,removedTireEntry} from "../module/rules/tire-change.mjs";

beforeEach(resetGameplay);
test("fit follows body groups without changing tire price or weight",()=>{
  const design={body:"luxury",tire:"standard"},tire={label:"Front",value:3,max:4};
  const stock=removedTireEntry(tire,design,"spare");
  assert.equal(stock.tireSpec.size,tireSize("wagon"));
  assert.equal(tireSize("pickup"),tireSize("camper"));
  assert.equal(tireSize("pickup"),tireSize("van"));
  fitStoredTire({...design,body:"wagon"},stock);
  for(const body of ["pickup","subcompact","midsize"]) {
    assert.throws(()=>fitStoredTire({...design,body},stock),/wrong size/);
    assert.deepEqual(removedTireEntry(tire,{...design,body},"other").system,stock.system);
  }
});

test("a salvaged truck tire retains its truck price and weight in cargo",t=>{
  // The truck construction fixture enables these bodies only for this test.
  for(const body of ["cabLongHood","cabOverEngine"]) {
    if(!Object.hasOwn(BODIES,body)) {
      BODIES[body]=truckCabRow(body);
      t.after(()=>{delete BODIES[body];});
    }
    const stock=removedTireEntry({label:"Front",value:7,max:8},{body,tire:"standard"},"spare");
    assert.equal(stock.system.cost,150);
    assert.equal(stock.system.weight,60);
    assert.equal(stock.tireSpec.size,"truck");
  }
});

async function garage(body="midsize") {
  const p=driver("Mechanic"),a=vehicle("Car",p);p.system.mechanic=3;game.actors.push(p,a);
  a.system.design.body=body;
  await command("build",a);
  a.system.service={funds:5000,minutes:0,log:[],salvaged:[],replacements:[]};
  a.system.tires[0].value=2;
  const work={person:p.id,tools:"basic"};
  await command("service",a,{...work,operation:"salvageTire",target:"tire:0"});
  const [part]=a.system.service.salvaged,target="stock:"+part.inventoryId;
  return {a,part,carry:{stock:part.inventoryId,carry:true},
    install:{...work,operation:"installPart",target,tire:0},
    transfer:other=>command("service",a,{operation:"transferStock",target,destinationUuid:other.uuid})};
}

test("a spare is one cargo space, has its original weight, and keeps damage when fitted",async()=>{
  const {a,part,carry,install,transfer}=await garage(),{a:other}=await garage();
  const base=designFor(a);
  assert.equal(part.tireSpec.size,a.system.design.body);
  await assert.rejects(resolveGmQuery({action:"carrySpare",actorUuid:a.uuid,payload:carry},{user:observer}));
  await command("carrySpare",a,carry);
  assert.equal(designFor(a).cargoUsed,base.cargoUsed+1);
  assert.equal(designFor(a).weight,base.weight+part.system.weight);
  assert.equal(designFor(a).cost,base.cost+part.system.cost);
  await assert.rejects(command("carrySpare",a,carry),/location changed/);
  await assert.rejects(command("sellInventory",a,{target:install.target}),/Unload/);
  await assert.rejects(transfer(other),/Unload/);
  await command("carrySpare",a,{...carry,carry:false});
  assert.equal(designFor(a).weight,base.weight);
  await command("carrySpare",a,carry);
  await command("service",a,install);
  assert.equal(designFor(a).cargoUsed,base.cargoUsed);
  assert.equal(a.system.tires[0].value,2);
  assert.equal(a.system.service.salvaged.length,0);
});

test("a sized tire keeps its size across transfer and cannot be fitted to another size",async()=>{
  const source=await garage(),destination=await garage("luxury");
  const size=source.part.tireSpec.size;
  await source.transfer(destination.a);
  const {a,install}=destination,received=a.system.service.salvaged.at(-1);
  assert.equal(source.a.system.service.salvaged.length,0);
  assert.equal(received.tireSpec.size,size);
  assert.notEqual(size,tireSize(a.system.design.body));
  await assert.rejects(command("service",a,{...install,target:"stock:"+received.inventoryId}),/wrong size/);
  assert.equal(a.system.tires[0].missing,true);
  assert.equal(a.system.service.salvaged.length,2);
});

test("legacy stock fits at home and gains its source size on transfer",async()=>{
  const {a,part,install}=await garage(),source=await garage();
  delete part.tireSpec.size;
  await command("service",a,install);
  delete source.part.tireSpec.size;
  await source.transfer(a);
  assert.equal(a.system.service.salvaged[0].tireSpec.size,source.a.system.design.body);
});

test("editing the body cannot bypass size checks or stamp old stock for a different body",async()=>{
  const {a,part,carry,install,transfer}=await garage(),{a:other}=await garage();
  part.tireSpec.size="luxury";
  await assert.rejects(command("service",a,install),/wrong size/);
  a.system.design.body="luxury";
  await assert.rejects(command("service",a,install),/first build/);
  delete part.tireSpec.size;
  await assert.rejects(command("carrySpare",a,carry),/first build/);
  await assert.rejects(transfer(other),/first build/);
  assert.equal(part.tireSpec.size,undefined);
  assert.equal(a.system.service.salvaged.length,1);
});

test("spares stay put on an unfinished vehicle or during an encounter",async()=>{
  const {a,carry}=await garage();
  a.system.initialized=false;
  await assert.rejects(command("carrySpare",a,carry),/built vehicle/);
  a.system.initialized=true;
  await command("start");
  await assert.rejects(command("carrySpare",a,carry),/between encounters/);
  assert.equal(a.system.service.salvaged[0].carried,undefined);
});

test("a full vehicle cannot load another spare",async()=>{
  const {a,part,carry}=await garage();
  const {spaces,usedSpaces,cargoSpaces,cargoUsed}=designFor(a);
  const free=spaces-usedSpaces+cargoSpaces-cargoUsed;
  await a.createEmbeddedDocuments("Item",[{name:"Load",type:"component",system:{kind:"cargo",location:"cargo",spaces:free,weight:0,cost:0}}]);
  assert.equal(designFor(a).valid,true);
  await assert.rejects(command("carrySpare",a,carry),/space/i);
  assert.equal(part.carried,undefined);
});
