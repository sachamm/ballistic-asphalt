// SPDX-License-Identifier: GPL-3.0-only
// Beacon mines (Compendium, second edition, 1990, p. 80; issue #27). Numbers were read from the page image.
// The fixture's dice always show 3 unless a test scripts them; 100 px are one inch.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {PRESETS} from "../module/data/equipment.mjs";
import {zoneEffect,fieldLoad} from "../module/rules/hazards.mjs";
import {BEACON_SOURCE,BEACON_REACH,BEACON_DIVERT_ROLL,BEACON_DISPERSAL,isBeaconField,beaconDiverts,beaconApproach,beaconsPassed,beaconTally,beaconLaidOff,beaconSwitchedOff,beaconLive} from "../module/rules/beacon-mines.mjs";
import {publicationSettingKey,sourceOf} from "../module/rules/publications.mjs";
import {encounter} from "../module/services/gameplay.mjs";
import {remoteMineFields} from "../module/sheets/remote-mine-fields.mjs";
import {resetGameplay,scene,driver,vehicle,token,command,phases,roadDrawing} from "./support/gameplay-fixture.mjs";

const BOOK="compendium-2e-1990",ID="ballistic-asphalt";
const allow=()=>{const get=game.settings.get;game.settings.get=(scope,key)=>key===publicationSettingKey(BOOK)?true:get(scope,key);};
// Scripts the next 1d6 and 2d6 results; the rest show the fixture's 3s.
const script=({ones=[],twos=[]}={})=>{const Base=Roll;globalThis.Roll=class extends Base{async evaluate(){await super.evaluate();const list=this.formula==="1d6"?ones:this.formula==="2d6"?twos:null;if(list?.length){const value=list.shift();this.total=value;const results=this.dice[0].results;if(results.length===1)results[0].result=value;else{results[0].result=Math.floor(value/2);results[1].result=Math.ceil(value/2);}}return this;}};};
const beacon=(x,y,extra={})=>roadDrawing({x,y,rotation:0,shape:{width:50,height:50},flags:{[ID]:{hazard:{kind:"mine",load:"beacon",checked:[],...extra}}}});
const beacons=()=>scene.drawings.filter(drawing=>isBeaconField(drawing.getFlag(ID,"hazard")));
const added=async(actor,preset)=>{await command("preset",actor,{preset});return actor.items.at(-1);};
beforeEach(resetGameplay);

test("the load: $200 and 5 lb a mine in the plain mine layer; the field harms nothing",()=>{
  const data=PRESETS.mineBeaconMines.system,plain=PRESETS.mine.system;
  assert.deepEqual(sourceOf(PRESETS.mineBeaconMines),BEACON_SOURCE);assert.deepEqual(BEACON_SOURCE,{publication:BOOK,page:80});
  assert.deepEqual([data.kind,data.fieldLoad,data.ammoCost,data.ammoWeight,data.damage,data.cost,data.weight,data.ammunition.max],[plain.kind,"beacon",200,5,"0",plain.cost,plain.weight,plain.ammunition.max]);
  assert.equal(PRESETS.improvedMineBeaconMines,undefined);
  for(const roll of [1,4,6]){const effect=zoneEffect("mine",{roll,load:"beacon"});assert.deepEqual([effect.tireDamage,effect.underbodyDamage,effect.consumed,effect.burst],["0","0",false,false]);}
  assert.deepEqual([fieldLoad("mine","beacon"),fieldLoad("improvedMine","beacon")],["beacon",""]);
  assert.deepEqual([isBeaconField({kind:"mine",load:"beacon"}),isBeaconField({kind:"mine"}),isBeaconField({kind:"improvedMine",load:"beacon"}),isBeaconField(undefined)],[true,false,false,false]);
});

test("a guided weapon passing within 3 inches is drawn off on a 1 or 2; hits adding up to 5 disperse the field",()=>{
  assert.deepEqual([BEACON_REACH,BEACON_DIVERT_ROLL,BEACON_DISPERSAL],[3,2,5]);
  assert.deepEqual([1,2,3,6].map(beaconDiverts),[true,true,false,false]);assert.throws(()=>beaconDiverts(0));
  const at=(x,y)=>({pose:{x,y,rotation:0},length:0.5,width:0.5}),from={x:0,y:0},to={x:0,y:10};
  // Measured to the nearest part of the counter.
  assert.equal(Number(beaconApproach(from,to,at(3.25,5)).distance.toFixed(3)),3);
  const near=at(2,8),first=at(-3,2),far=at(3.3,5),behind=at(0,-4);
  assert.deepEqual(beaconsPassed(from,to,[near,far,first,behind]),[first,near]);
  assert.deepEqual(beaconsPassed(from,to,[at(0,13.2)]).length,1,"within reach of where the flight ends");
  assert.deepEqual(beaconTally({a:2},[{key:"a",amount:2},{key:"b",amount:5},{key:"a",amount:1}]),{totals:{a:5,b:5},dispersed:["b","a"]});
  assert.deepEqual(beaconTally({a:6},[{key:"a",amount:3}]),{totals:{a:9},dispersed:[]},"already dispersed");
  assert.deepEqual(beaconTally(undefined,[{key:"a",amount:4}]),{totals:{a:4},dispersed:[]});
});

test("in play the mine layer lays a beacon field, and a car crosses one unharmed",async()=>{
  allow();
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);const t=token(a,0,400,0);canvas.scene=scene;
  await command("build",a);const layer=await added(a,"mineBeaconMines");
  await command("start");await command("attack",a,{tokenUuid:t.uuid,itemId:layer.id,person:p.id});
  assert.equal(beacons().length,1);
  resetGameplay();
  const q=driver("Other"),b=vehicle("B",q);game.actors.push(q,b);const other=token(b,0,400,0);canvas.scene=scene;beacon(0,300);
  await command("start");b.system.speed=10;
  const report=String(await command("move",b,{tokenUuid:other.uuid,kind:"straight",distance:1}));
  assert.match(report,/no effect/);
  assert.deepEqual([b.system.armor.underbody.value,b.system.tires[0].value,beacons().length],[20,9,1]);
});

// Shooter at x 400-450, y 1200-1300 fires two guided rockets, with their beam, at a target 4 inches ahead.
// The beacon field is 1 inch to the right of their line.
async function volley(field=true,{off=false,walker=false}={}) {
  const p=driver("Gunner"),q=driver("Target pilot"),a=vehicle("Shooter",p),b=vehicle("Target",q);game.actors.push(p,q,a,b);allow();
  await a.createEmbeddedDocuments("Item",[{name:"Plant",type:"component",system:{kind:"plant",location:"frontPlant",durability:{value:10,max:10}}}]);
  const beam=await added(a,"targetingLaser"),first=await added(a,"mediumRocket"),second=await added(a,"mediumRocket"),link=await added(a,"weaponLink");
  for(const item of [beam,first,second])await command("configureLaserGuidance",a,{itemId:item.id,guided:true});
  await command("configureLink",a,{itemId:link.id,members:[first.id,second.id,beam.id]});
  const source=token(a,400,1200,0),target=token(b,400,800,180);canvas.scene=scene;
  if(field)beacon(500,1000,off?{beaconOff:true}:{});
  // Someone on foot beside the field, 1 inch from the rockets' line.
  const w=walker?driver("Walker"):null;if(w){w.system.pedestrian={pace:"stationary"};game.actors.push(w);token(w,560,1000,0);}
  await command("start");
  return {a,b,w,fire:async()=>String(await command("attack",a,{itemId:link.id,tokenUuid:source.uuid,targetUuid:target.uuid,person:p.id,side:"front",modifier:0,aimedWeaponId:beam.id}))};
}

test("in play a guided rocket is drawn off on a 1 or 2 and hits the beacon mines; 5 points disperse them",async()=>{
  const f=await volley();
  // Beam 8; rocket 4, drawn off on a 1, 6 damage to the mines; rocket 4, not drawn off on a 5, its damage 3.
  script({twos:[8,4,6,4,3],ones:[1,5]});
  const report=await f.fire();
  assert.match(report,/guided, 2d6 4 vs 4 with no modifiers: drawn off/);
  assert.match(report,/One rocket is drawn off by beacon mines \(1d6 = 1, 6 damage to them\)\./);assert.match(report,/The beacon field is dispersed\./);
  assert.match(report,/guided, 2d6 4 vs 4 with no modifiers: hit/);
  assert.equal(beacons().length,0);
  assert.deepEqual(Object.values(encounter().beaconDamage),[6]);
  await phases(5);
  assert.equal(f.b.system.armor.front.value,17,"only the second rocket reached the target");
});

test("in play less than 5 points leaves the field; no beam, no flight to draw off; no field, no die",async()=>{
  let f=await volley();script({twos:[8,4,4,4,3],ones:[2,2]});
  let report=await f.fire();
  // The first rocket does 4; the second is drawn off too and its 3 brings the field to 7.
  assert.match(report,/drawn off by beacon mines \(1d6 = 2, 4 damage to them\)\./);
  assert.match(report,/drawn off by beacon mines \(1d6 = 2, 3 damage to them\)\./);assert.match(report,/The beacon field is dispersed\./);
  assert.equal(beacons().length,0);assert.deepEqual(Object.values(encounter().beaconDamage),[7]);
  await phases(5);assert.equal(f.b.system.armor.front.value,20);
  resetGameplay();
  f=await volley();script({twos:[2],ones:[1,1]});
  report=await f.fire();
  assert.doesNotMatch(report,/drawn off/);assert.equal(beacons().length,1);
  resetGameplay();
  f=await volley(false);script({twos:[8,4,3,4,3],ones:[1,1]});
  report=await f.fire();
  assert.doesNotMatch(report,/drawn off/);
});

// A radar-guided missile fired at a target 25 inches ahead; the beacon field is 2 inches right of its path, 10 inches out.
async function missile() {
  allow();
  const p=driver("Gunner"),q=driver("Target pilot"),a=vehicle("Shooter",p),b=vehicle("Target",q);game.actors.push(p,q,a,b);
  const source=token(a,400,3000,0),target=token(b,400,500,0);canvas.scene=scene;
  const weapon=await added(a,"radarMissile");weapon.system.mount="front";
  await command("build",a);await command("build",b);
  beacon(600,2000);
  await command("start");
  await command("attack",a,{itemId:weapon.id,tokenUuid:source.uuid,targetUuid:target.uuid,person:p.id,side:"rear"});
  return {b};
}

test("in play a radar-guided missile passing the field is drawn off on a 1 or 2, hits it and bursts there",async()=>{
  const f=await missile();
  assert.match(String(await phases(1)),/flies on/);
  script({ones:[2]});
  const report=String(await phases(1));
  assert.match(report,/is drawn off by beacon mines \(1d6 = 2\) and hits them: 3d6 \[3, 3, 3\] = 9; the beacon field is dispersed\. It bursts there/);
  assert.equal(encounter().missiles.length,0);assert.equal(beacons().length,0);
  await phases(8);
  assert.deepEqual(Object.values(f.b.system.armor).map(face=>face.value),[20,20,20,20,20,20]);
});

test("in play a missile the field does not draw off flies on and is not rolled for again",async()=>{
  await missile();
  await phases(2);
  assert.equal(encounter().missiles[0].beacons.length,1);assert.equal(beacons().length,1);
  script({ones:[1,1,1]});
  assert.match(String(await phases(1)),/flies on/);
  assert.equal(encounter().missiles.length,1,"its one die for this field was already rolled");
});

// Sacha, 2026-12-25: a rocket drawn off bursts at the field, and beacon mines can be switched on by radio.
test("in play a rocket drawn off bursts at the beacon mines, on someone on foot beside them",async()=>{
  const f=await volley(true,{walker:true});
  // Beam 8; rocket 4, drawn off on a 1, 2 damage to the mines, its burst 5 on the walker; rocket 4, not drawn off, 3.
  script({twos:[8,4,2,4,3],ones:[1,5,6]});
  const report=await f.fire();
  assert.match(report,/One rocket is drawn off by beacon mines \(1d6 = 1, 2 damage to them\)\./);
  assert.match(report,/at the beacon mines, Walker: burst 1d6 \[5\] = 5/);
  assert.equal(beacons().length,1,"2 points do not disperse it");
  await phases(5);
  assert.equal(f.w.system.health.value,-2,"the walker, at 3, took the 5 points");
  assert.equal(f.b.system.armor.front.value,17,"the second rocket reached the target");
});

test("in play a rocket that is not drawn off does not burst at the field",async()=>{
  const f=await volley(true,{walker:true});
  script({twos:[8,4,3,4,3],ones:[5,6]});
  const report=await f.fire();
  assert.doesNotMatch(report,/drawn off/);assert.doesNotMatch(report,/Walker/);
  await phases(5);assert.equal(f.w.system.health.value,3);
});

test("beacon mines from a layer with remote control only are laid switched off; any other layer lays them working",()=>{
  assert.deepEqual([beaconLaidOff("beacon","remote"),beaconLaidOff("beacon","dual"),beaconLaidOff("beacon","contact"),beaconLaidOff("beacon",undefined),beaconLaidOff("napalm","remote"),beaconLaidOff(undefined,"remote")],[true,false,false,false,false,false]);
  const off={kind:"mine",load:"beacon",beaconOff:true},on={kind:"mine",load:"beacon",beaconOff:false},old={kind:"mine",load:"beacon"};
  assert.deepEqual([off,on,old].map(beaconSwitchedOff),[true,false,false]);
  assert.deepEqual([off,on,old].map(beaconLive),[false,true,true],"a field laid before this, with no mark, is working");
  assert.deepEqual([beaconLive({kind:"mine",beaconOff:true}),beaconSwitchedOff({kind:"mine",beaconOff:true}),beaconLive(undefined)],[false,false,false],"only beacon mines");
  // The layer with remote control is sold holding them at the same price; the dual layer is not.
  const data=PRESETS.remoteMineBeaconMines.system;
  assert.deepEqual(sourceOf(PRESETS.remoteMineBeaconMines),BEACON_SOURCE);
  assert.deepEqual([data.mineTrigger,data.fieldLoad,data.ammoCost,data.ammoWeight,data.cost,data.weight],["remote","beacon",200,5,PRESETS.remoteMine.system.cost,PRESETS.remoteMine.system.weight]);
  assert.equal(PRESETS.dualMineBeaconMines,undefined);
});

test("in play a switched-off beacon field draws nothing",async()=>{
  const f=await volley(true,{off:true});script({twos:[8,4,3,4,3],ones:[1,1]});
  const report=await f.fire();
  assert.doesNotMatch(report,/drawn off/);
  await phases(5);assert.equal(f.b.system.armor.front.value,14,"both rockets reached the target");
});

test("in play the remote layer lays beacon mines switched off, and its vehicle switches them on by radio as a firing action",async()=>{
  allow();
  const p=driver("Layer driver"),a=vehicle("Layer",p);game.actors.push(p,a);const t=token(a,0,400,0);canvas.scene=scene;
  await command("build",a);const layer=await added(a,"remoteMineBeaconMines");
  await command("start");await command("attack",a,{tokenUuid:t.uuid,itemId:layer.id,person:p.id});
  const drawing=beacons()[0],field=()=>drawing.getFlag(ID,"hazard");
  assert.equal(field().beaconOff,true);assert.equal(beaconLive(field()),false);
  assert.deepEqual(remoteMineFields(a,encounter()).map(entry=>[entry.id,/^Beacon mines, switched off, laid turn 1, /.test(entry.label)]),[[drawing.id,true]]);
  // Laying them was this turn's firing action; switching them on waits for the next turn.
  await assert.rejects(command("detonateMines",a,{fieldId:drawing.id,person:p.id}),/already used this turn's firing action/);
  assert.equal(field().beaconOff,true);
  await phases(5);
  const report=String(await command("detonateMines",a,{fieldId:drawing.id,person:p.id}));
  assert.match(report,/switched on the beacon mine field by radio/);
  assert.equal(field().beaconOff,false);assert.equal(beaconLive(field()),true);assert.equal(beacons().length,1,"the counter stays");
  assert.equal(encounter().pending?.length??0,0,"nothing is damaged");
  assert.deepEqual(remoteMineFields(a,encounter()),[],"a working beacon field has nothing left to do");
  await phases(5);
  await assert.rejects(command("detonateMines",a,{fieldId:drawing.id,person:p.id}),/already working/);
});

test("in play another vehicle cannot switch them on, and beacon mines laid working have nothing to switch",async()=>{
  allow();
  const p=driver("Layer driver"),q=driver("Other driver"),a=vehicle("Layer",p),b=vehicle("Other",q);game.actors.push(p,q,a,b);const t=token(a,0,400,0);token(b,300,400,0);canvas.scene=scene;
  await command("build",a);await command("build",b);const layer=await added(a,"remoteMineBeaconMines");
  await command("start");await command("attack",a,{tokenUuid:t.uuid,itemId:layer.id,person:p.id});
  const drawing=beacons()[0];
  await assert.rejects(command("detonateMines",b,{fieldId:drawing.id,person:q.id}),/Only the vehicle that laid/);
  assert.equal(drawing.getFlag(ID,"hazard").beaconOff,true);
  // A field laid working by a remote layer, as one saved before this could be: nothing to switch, nothing removed.
  await drawing.setFlag(ID,"hazard",{...drawing.getFlag(ID,"hazard"),beaconOff:undefined});
  await phases(5);
  await assert.rejects(command("detonateMines",a,{fieldId:drawing.id,person:p.id}),/already working/);
  assert.equal(beacons().length,1);
});

test("a world that has not allowed the Compendium does not sell them",async()=>{
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);token(a,0,400,0);canvas.scene=scene;
  await command("build",a);
  await assert.rejects(command("preset",a,{preset:"mineBeaconMines"}),/./);
});
