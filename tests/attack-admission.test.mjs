// SPDX-License-Identifier: GPL-3.0-only
// Existing-alpha admission ordering/characterization, not source-rule oracles.
import assert from "node:assert/strict";
import {test,beforeEach} from "node:test";
import {documents,saved,scene,driver,vehicle,token,gun,command,roadDrawing,resetGameplay} from "./support/gameplay-fixture.mjs";

beforeEach(resetGameplay);
async function fixture(mode="single") {
  const pilot=driver("Original admission pilot"),otherPilot=driver("Original target pilot"),car=vehicle("Original admission car",pilot),other=vehicle("Original admission target",otherPilot);
  game.actors.push(pilot,otherPilot,car,other);
  const first=await gun(car);let second,link;
  if(mode!=="single") {
    await gun(car);second=car.items.at(-1);
    if(mode==="mixed"){second.system.damage="2d6";second.system.mount="rear";}
    if(mode==="drops"){first.system.kind="mine";second.system.kind="oil";first.system.mount=second.system.mount="rear";}
    if(mode==="legacy"){first.system.link=second.system.link="original-pair";}
    else{await car.createEmbeddedDocuments("Item",[{name:"Original admission link",type:"component",system:{kind:"smartLink",location:"equipment",durability:{value:1,max:1},linkMembers:[first.id,second.id],linkAimedWeapon:first.id}}]);link=car.items.at(-1);}
  }
  const source=token(car,0,400,0),target=token(other,0,0,180);canvas.scene=scene;await command("start");
  Object.assign(car.system,{equipmentHandling:-1,handlingClass:3,handling:3});
  const payload={itemId:link?.id??first.id,tokenUuid:source.uuid,targetUuid:target.uuid,person:pilot.id,side:"front",modifier:10};
  return {pilot,otherPilot,car,other,first,second,link,source,target,payload};
}
function snapshot() {
  return JSON.stringify({actors:game.actors.map(actor=>({...actor.toObject(),items:actor.items.map(item=>item.toObject())})),tokens:scene.tokens.map(token=>({uuid:token.uuid,...token.toObject(true)})),drawings:scene.drawings,state:saved});
}
function trace() {
  const writes=[],rolls=[],restore=[];
  for(const document of new Set(documents.values()))for(const method of ["update","createEmbeddedDocuments","updateEmbeddedDocuments","deleteEmbeddedDocuments"]) {
    if(typeof document[method]!=="function")continue;
    const original=document[method];document[method]=async function(...args){writes.push({type:this.documentName==="Token"?"Token":["weapon","component"].includes(this.type)?"Item":"Actor",id:this.id,method,keys:method==="update"?Object.keys(args[0]):[]});return original.apply(this,args);};restore.push(()=>{document[method]=original;});
  }
  for(const [object,method,type]of [[game.settings,"set","Setting"],[scene,"createEmbeddedDocuments","Drawing"],[scene,"deleteEmbeddedDocuments","Drawing"]]) {
    const original=object[method];object[method]=async function(...args){writes.push({type,method});return original.apply(this,args);};restore.push(()=>{object[method]=original;});
  }
  const original=Roll.prototype.evaluate;Roll.prototype.evaluate=async function(...args){rolls.push(this.formula);return original.apply(this,args);};restore.push(()=>{Roll.prototype.evaluate=original;});
  return {writes,rolls,stop:()=>restore.reverse().forEach(fn=>fn())};
}

for(const [name,mode,change,reason]of [
  ["missing weapon","single",f=>{f.payload.itemId="missing";},/Choose a weapon/],
  ["cargo weapon","single",f=>{f.first.system.location="cargo";},/Install/],
  ["empty ammunition","single",f=>{f.first.system.ammunition.value=0;},/empty/],
  ["grouped weapon","single",f=>{f.first.system.quantity=2;},/grouped weapons/],
  ["invalid damage formula","single",f=>{f.first.system.damage="invalid";},/Nd6/],
  ["missing target","single",f=>{f.payload.targetUuid="Scene.missing.Token.missing";},/Target another/],
  ["hidden facing","single",f=>{f.payload.side="rear";},/facing is hidden/],
  ["wrong firing arc","single",f=>{f.first.system.mount="rear";},/firing arc/],
  ["blocked line of fire","single",()=>{CONFIG.Canvas.polygonBackends.sight.testCollision=()=>true;},/wall blocks/],
  ["invalid target tire","single",f=>{f.payload.targetType="tire";f.payload.tire=-1;},/Target tire/],
  ["invalid attack modifier","single",f=>{f.payload.modifier=31;},/Other modifier/],
  ["crew already acted","single",f=>{f.pilot.system.lastFired="duel:1";},/already/],
  ["late empty explicit-link member","same",f=>{f.second.system.ammunition.value=0;},/empty/],
  ["late empty legacy-link member","legacy",f=>{f.second.system.ammunition.value=0;},/empty/],
  ["invalid unaimed rotating mount","mixed",async f=>{f.second.system.mount="turret";await f.car.createEmbeddedDocuments("Item",[{name:"Original mount",type:"component",system:{kind:"turret",durability:{value:1,max:1}}}]);},/rotating mount/],
  ["invalid dropped source Token","drops",f=>{f.payload.tokenUuid="Scene.missing.Token.missing";},/owned scene token/],
  ["invalid turret drop direction","single",async f=>{f.first.system.kind="mine";f.first.system.mount="turret";f.payload.dropMount="unknown";await f.car.createEmbeddedDocuments("Item",[{name:"Original mount",type:"component",system:{kind:"turret",durability:{value:1,max:1}}}]);},/drop direction/],
  ["combined beam power","same",async f=>{for(const gun of [f.first,f.second])Object.assign(gun.system,{kind:"laser",energyCost:100});f.car.system.power.value=150;await f.car.createEmbeddedDocuments("Item",[{name:"Original power unit",type:"component",system:{kind:"plant",durability:{value:10,max:10}}}]);},/Insufficient power for the linked volley/]
])test(`initial ${name} attack rejects before derived handling writes or dice`,async()=>{
  const f=await fixture(mode);await change(f);const before=snapshot(),observed=trace();
  try{await assert.rejects(command("attack",f.car,f.payload),reason);assert.deepEqual(observed.writes,[]);assert.deepEqual(observed.rolls,[]);assert.equal(snapshot(),before);}
  finally{observed.stop();}
});

for(const [mode,dice,pending,ammunition]of [
  ["single",["2d6","1d6"],1,[19]],
  ["same",["2d6","1d6","2d6","1d6"],2,[19,19]],
  ["legacy",["2d6","1d6","2d6","1d6"],2,[19,19]],
  ["mixed",["2d6","1d6"],1,[19,19]],
  ["drops",[],0,[19,19]]
])test(`admitted ${mode} volley retains alpha rolls, resources, crew action and handling refresh`,async()=>{
  const f=await fixture(mode);if(mode==="drops")Object.assign(f.payload,{targetUuid:undefined,modifier:31,targetType:"ground",groundX:0,groundY:0});
  const observed=trace();try {
    const report=await command("attack",f.car,f.payload);
    assert.deepEqual(observed.rolls,dice);assert.deepEqual([f.first,f.second].filter(Boolean).map(item=>item.system.ammunition.value),ammunition);assert.equal(saved.pending.length,pending);assert.equal(f.pilot.system.lastFired,"duel:1");
    assert.equal(f.car.system.equipmentHandling,0);assert.equal(f.car.system.handlingClass,4);assert.equal(f.car.system.handling,4);
    assert.equal(observed.writes.filter(write=>write.id===f.pilot.id&&write.keys.includes("system.lastFired")).length,1);
    if(mode==="mixed")assert.match(report,/unaimed shot spent.*no vehicle/);if(mode==="drops")assert.equal(scene.drawings.length,2);
  }finally{observed.stop();}
});

test("over-range aimed fire remains an admitted miss that expends its shot",async()=>{
  const f=await fixture();f.first.system.maxRange=1;const observed=trace();
  try{const report=await command("attack",f.car,f.payload);assert.match(report,/miss/);assert.equal(f.first.system.ammunition.value,19);assert.equal(f.pilot.system.lastFired,"duel:1");assert.equal(saved.pending.length,0);assert.deepEqual(observed.rolls,["2d6"]);}
  finally{observed.stop();}
});

test("a member emptied during handling refresh is rechecked before any volley expenditure",async()=>{
  const f=await fixture("same"),original=f.car.update;f.car.update=async function(patch){const value=await original.call(this,patch);if(Object.hasOwn(patch,"system.equipmentHandling"))await f.second.update({"system.ammunition.value":0});return value;};const observed=trace();
  try{await assert.rejects(command("attack",f.car,f.payload),/empty/);assert.equal(f.car.system.handlingClass,4);assert.equal(f.first.system.ammunition.value,20);assert.equal(f.second.system.ammunition.value,0);assert.equal(f.pilot.system.lastFired,"");assert.equal(saved.pending.length,0);assert.deepEqual(observed.rolls,[]);assert.equal(observed.writes.length,2);}
  finally{observed.stop();}
});

test("automatic fixed-line preparation is rebuilt after a refresh hook moves the target",async()=>{
  const f=await fixture("mixed");f.second.system.mount="front";const original=f.car.update;f.car.update=async function(patch){const value=await original.call(this,patch);if(Object.hasOwn(patch,"system.equipmentHandling"))await f.target.update({x:200});return value;};const observed=trace();
  try{const report=await command("attack",f.car,f.payload);assert.match(report,/unaimed shot spent.*no vehicle/);assert.equal(saved.pending.length,1);assert.equal(f.target.x,200);assert.deepEqual(observed.rolls,["2d6","1d6"]);assert.equal(f.first.system.ammunition.value,19);assert.equal(f.second.system.ammunition.value,19);}
  finally{observed.stop();}
});

test("a blocked unaimed beam remains admitted expenditure rather than a new rejection",async()=>{
  const f=await fixture("mixed");Object.assign(f.second.system,{kind:"laser",mount:"front",energyCost:10});
  await f.car.createEmbeddedDocuments("Item",[{name:"Original power unit",type:"component",system:{kind:"plant",durability:{value:10,max:10}}}]);
  roadDrawing({x:0,y:200,rotation:0,shape:{width:50,height:100},flags:{"ballistic-asphalt":{hazard:{kind:"smoke",created:1,checked:[]}}}});const observed=trace();
  try{const report=await command("attack",f.car,f.payload);assert.match(report,/unaimed shot spent.*cloud blocks/);assert.equal(f.car.system.power.value,240);assert.equal(f.first.system.ammunition.value,19);assert.equal(saved.pending.length,1);assert.equal(f.pilot.system.lastFired,"duel:1");assert.deepEqual(observed.rolls,["2d6","1d6"]);}
  finally{observed.stop();}
});

test("shared aiming computation is rebuilt after a handling-refresh callback changes its input",async()=>{
  const f=await fixture("same"),original=f.car.update;f.car.update=async function(patch){const value=await original.call(this,patch);if(Object.hasOwn(patch,"system.equipmentHandling"))await f.pilot.update({"system.computer":3});return value;};const observed=trace();
  try{const report=await command("attack",f.car,f.payload);assert.equal([...report.matchAll(/"computer":3/g)].length,2);assert.equal(saved.pending.length,2);assert.deepEqual(observed.rolls,["2d6","1d6","2d6","1d6"]);}
  finally{observed.stop();}
});

// Foundry's Document#update resolves undefined when a hook cancels the write.
test("an unaimed shot whose weapon write is cancelled is not spent and says so",async()=>{
  const f=await fixture("mixed"),ammo=f.second.system.ammunition.value;f.second.update=async()=>undefined;
  await assert.rejects(command("attack",f.car,f.payload),/^Error: Original admission car, Test gun: the weapon update was cancelled, so this shot was not fired\. Fired before this: .+\. This firing action is used\.$/s);
  // The aimed shot before it fired, so the crew action is used.
  assert.equal(f.second.system.ammunition.value,ammo);assert.equal(f.pilot.system.lastFired,"duel:1");
});
