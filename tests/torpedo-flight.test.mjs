// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {flyTorpedo} from "../module/services/torpedo-flight.mjs";
import {BOAT_PRESETS} from "../module/rules/boats.mjs";
import {catalogTorpedo} from "../module/rules/naval-ordnance.mjs";
import {firstContact,sonarTargets,wireCrossings,wireTurn,torpedoDamage} from "../module/rules/torpedo-flight.mjs";
import {resetGameplay,scene,driver,vehicle,token,command,saved,roadDrawing} from "./support/gameplay-fixture.mjs";

beforeEach(()=>{
  resetGameplay();canvas.scene=scene;
  const get=game.settings.get;
  game.settings.get=(s,k)=>k==="publication-compendium-2e-1990"||get(s,k);
});
function boat(name,x,y) {
  const pilot=driver(name+" captain"),a=vehicle(name,pilot);
  Object.assign(a.system.design,{body:"speedboat",plant:"boatMedium",wheels:0,boatTop:"full"});
  game.actors.push(a,pilot);
  const marker=token(a,x,y,0);
  return {a,marker,pilot};
}
async function launch(options) {
  const {a,pilot}=boat("One",0,500);
  await command("craftFitting",a,{job:"torpedo",type:"standardTorpedo",...options});
  const item=a.items.at(-1);
  assert.equal(item.system.naval.compendium,true);
  await command("start");
  await command("fireNaval",a,{person:pilot.id,itemId:item.id,bearing:90});
  return a;
}
test("each preset launches without a laser and tracks its own type",()=>{
  for(const [type,damage] of [["miniTorpedo","2d6"],["standardTorpedo","4d6"],["heavyTorpedo","6d6"]]) {
    assert.equal(BOAT_PRESETS[type].system.naval.type,type);
    assert.equal(catalogTorpedo(type).system.damage,damage);
  }
  const d=catalogTorpedo("standardTorpedo",{highVelocity:true,homing:true,wireGuided:true,proximity:true}).system;
  assert.deepEqual([d.cost,d.weight,d.naval.speed,d.naval.proximity],[1200,120,80,true]);
  assert.throws(()=>catalogTorpedo("heavyTorpedo",{laserId:"pair",homing:true}),/homing/);
});
const target=(id,x,y,length=1)=>({id,actorUuid:id,audible:true,pose:{x,y,rotation:0},length,width:0.5});
test("source-specific sonar priority, retention, range, arc and quiet boats",()=>{
  const r={x:0,y:0,bearing:0},a=target("a",0,-3),b=target("b",0,-12,2);
  const options=[a,b,target("back",0,1,4),target("far",0,-25,5),{...target("quiet",0,-1,6),audible:false}];
  assert.deepEqual(sonarTargets({...r,compendium:true},options),[a]);
  assert.deepEqual(sonarTargets(r,options),[b]);
  assert.deepEqual(sonarTargets({...r,target:"a"},options),[a]);
  assert.deepEqual(sonarTargets({...r,target:"a"},[b]),[b]);
});
test("wire and proximity use the whole path",()=>{
  const a={x:0,y:0},b={x:2,y:0,bearing:90},h={...target("hover",1,0.8),hover:true};
  assert.equal(firstContact(a,b,[h]),null);
  assert.equal(firstContact({...a,proximity:true},b,[h]),h);
  assert.equal(torpedoDamage({proximity:true},7),4);
  assert.equal(wireTurn({bearing:355},45),10);
  const deep={...target("deep",1,0),draft:0.5};
  const shoal={...deep,draft:0.25};
  assert.equal(firstContact({...a,depth:0.5},b,[shoal]),null);
  assert.equal(firstContact({...a,depth:0.5,proximity:true},b,[shoal]),shoal);
  assert.equal(firstContact({...a,depth:0.25},b,[{...shoal,draft:0}]),null);
  assert.deepEqual(wireCrossings(a,b,[deep,{...deep,draft:0.25}]),[deep]);
});
test("the moved wire can hit a hull before the next phase and rolls once across a foil",async()=>{
  const {a,marker}=boat("Launcher",0,0),other=boat("Crossing",110,-350);
  other.a.system.design.body="cruiser";
  const round={source:a.uuid,launchToken:marker.uuid,x:0,y:-5,bearing:90,wireGuided:true,speed:80,depth:0.25};
  const state={participants:[a.uuid,other.a.uuid],phase:1,turn:1,id:"sea"};
  let rolls=0;
  const deps={scene,tokenPose:t=>({pose:{x:t.x/100,y:t.y/100,rotation:0},length:1,width:0.5}),roll:async()=>{rolls++;return {total:6};}};
  const fly=r=>flyTorpedo(r,a,null,state,deps,[]);
  assert.equal((await fly(round)).wireGuided,false);
  other.a.system.turnState.boat={foilsRaised:true};
  const next=await fly(round);
  assert.equal(next.wireGuided,true);
  assert.deepEqual(next.crossing,[other.marker.uuid]);
  await fly(next);
  assert.equal(rolls,1);
});

test("a live counter homes, then hits a boat's underbody through the phase queue",async()=>{
  const {a}=boat("Two",260,500);
  a.system.armor.underbody={value:25,max:25,metal:0};
  await launch({homing:true});
  await command("next");
  assert.equal(saved.navalRounds[0].depth,0.25);
  assert.equal(saved.navalRounds[0].target,scene.tokens[0].uuid);
  await command("next");await command("next");
  assert.equal(saved.navalRounds.length,0);
  assert.equal(a.system.armor.underbody.value,13);
});
test("queued skirt hits reduce HC, then collapse the plenum and damage the underside",async()=>{
  const {a}=boat("Skimmer",400,400);
  Object.assign(a.system.design,{body:"hoverStandard",plant:"boatSuper"});
  await command("start");
  const initial=a.system.handlingClass,armor=a.system.armor.underbody.value;
  const hit=async skirt=>{
    saved.pending.push({actorUuid:a.uuid,weapon:true,side:"underbody",skirt,amount:30,travelHeading:0,cause:"torpedo"});
    await command("next");
  };
  await hit("front");
  assert.equal(a.system.handlingClass,initial-2);
  assert.equal(a.system.handling,-6);
  await hit("left");
  assert.equal(a.system.turnState.hover.plenumCollapsed,true);
  assert.ok(a.system.armor.underbody.value<armor);
});

test("an active drawing diverts a live round and removing it forces five straight phases",async()=>{
  const {marker}=boat("Two",1500,200);
  await launch({homing:true});
  const field=roadDrawing({x:500,y:530,shape:{width:50,height:50},flags:{"ballistic-asphalt":{decoy:{
    encounter:saved.id,id:"lure",dp:2,length:0.5,width:0.5}}}});
  assert.match(await command("next"),/diverted/);
  assert.equal(saved.navalRounds[0].decoyId,"lure");
  scene.drawings.splice(scene.drawings.indexOf(field),1);
  for(let n=0;n<5;n++){await command("next");assert.equal(saved.navalRounds[0].target,null);}
  await command("next");
  assert.equal(saved.navalRounds[0].target,marker.uuid);
});
test("an order persists and turns a fast wire-guided round only fifteen degrees",async()=>{
  const a=await launch({wireGuided:true,highVelocity:true});
  await command("navalContact",a,{steer:true,id:saved.navalRounds[0].id,bearing:10});
  await command("next");
  assert.equal(saved.navalRounds[0].bearing,75);
  assert.equal(saved.navalRounds[0].speed,80);
});

test("Catalog alone cannot fit a boat launch, and a helicopter cannot take a wire",async()=>{
  const {a}=boat("One",0,500);
  const get=game.settings.get;
  game.settings.get=(s,k)=>k.startsWith("publication-")?k==="publication-catalog-from-hell-1992":get(s,k);
  await assert.rejects(command("craftFitting",a,{job:"torpedo",type:"heavyTorpedo",homing:true}),/does not allow/);
  const {construction}=await import("../module/rules/construction.mjs");
  assert.equal(construction({body:"heliSmall",items:[catalogTorpedo("miniTorpedo",{wireGuided:true})]}).valid,false);
});

test("a torpedo passes beneath a flying boat but hits the same hull on the water",async()=>{
  const {a}=boat("Test launch",100,0);
  a.system.design.grasshopper=true;
  a.system.turnState.heli={airborne:true,altitude:2};
  const state={participants:[a.uuid],phase:1,turn:1,id:"sea",pending:[]};
  const fly=()=>flyTorpedo({x:0,y:0,bearing:90,speed:80,depth:0.25,damage:"4d6"},null,null,state,
    {scene,tokenPose:t=>({pose:{x:t.x/100,y:0,rotation:0},length:1,width:0.5}),roll:async()=>({total:12})},[]);
  assert.ok(await fly());
  assert.equal(state.pending.length,0);
  a.system.turnState.heli.airborne=false;
  assert.equal(await fly(),null);
  assert.equal(state.pending[0].actorUuid,a.uuid);
});
