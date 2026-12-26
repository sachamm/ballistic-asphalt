// SPDX-License-Identifier: GPL-3.0-only
// A falling vehicle cannot accelerate, decelerate or maneuver, and its weapon
// fire takes -2 (Classic p. 16). The vehicle's owner acts here the way the
// live game does: the sheet's own button handler, its request card, the
// createChatMessage hook and the GM's resolver (#37, found live on #186).
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {registerGameplay,phaseKey} from "../module/services/gameplay.mjs";
import {fallStartRecord,readFalling} from "../module/rules/falls.mjs";
import {phaseStamp} from "../module/rules/hazards.mjs";
import {maneuverRecord,evenOutRefusal} from "../module/services/evening-out.mjs";
import {airborneFireModifier,airborneDropWasted} from "../module/rules/airborne.mjs";
import {firingSurface} from "../module/services/shot-conditions.mjs";
import {fallingSummary} from "../module/sheets/airborne-status.mjs";
import {resetGameplay,driver,vehicle,token,command,gun,scene,saved,hooks,owner,Collection,RegionDocument} from "./support/gameplay-fixture.mjs";

class BaseSheet {
  constructor(){this.rendered=true;this.isEditable=true;this.form={};}
  async submit(){}
}
resetGameplay();
foundry.applications={api:{HandlebarsApplicationMixin:Base=>Base},sheets:{ActorSheetV2:BaseSheet,ItemSheetV2:BaseSheet}};
const {BallisticActorSheet}=await import("../module/sheets/record-sheet.mjs");

let walls=0;
beforeEach(()=>{resetGameplay();walls=0;scene.walls=new Collection();});
function edgeWall(c,{dir=2,height=1}={}) {
  const source={_id:`w${++walls}`,c,dir,levels:[],move:0,sight:0,light:0,sound:0,flags:{"ballistic-asphalt":{edge:height}}};
  scene.walls.push({id:source._id,toObject:()=>structuredClone(source)});
}
const CORNERS=["front-left","front-right","rear-left","rear-right"];
// A 1" by 0.5" counter centred at (0.25", 8.5") facing north.
async function rig({speed=50}={}) {
  const pilot=driver("Pilot"),car=vehicle("Faller",pilot);
  car.system.tires=CORNERS.map((corner,index)=>({label:`Tire ${index+1}`,corner,value:9,max:9,missing:false,wheelLost:false}));
  await car.createEmbeddedDocuments("Item",[{name:"Power unit",type:"component",system:{kind:"plant",durability:{value:10,max:10}}}]);
  game.actors.push(pilot,car);const counter=token(car,0,800,0);canvas.scene=scene;await command("start");
  Object.assign(car.system,{speed,handling:3});
  return {car,pilot,counter};
}

// The owner presses a button on the sheet. Only what a browser supplies is
// stubbed: input values, the submitted form and the canvas selection.
async function press(car,button,values={},{target=null,event=null,element=null}={}) {
  registerGameplay();
  const gm=game.user,cards=[];
  const input=value=>({value:String(value),validity:{valid:true,badInput:false},matches:()=>false,addEventListener(){},removeAttribute(){},setAttribute(){}});
  const sheet=new BallisticActorSheet();sheet.document=car;
  sheet.element={querySelector:selector=>{const key=/^\[data-input="(.+)"\]$/.exec(selector)?.[1];return key in values?input(values[key]):null;},querySelectorAll:()=>[]};
  const counter=scene.tokens.find(entry=>entry.actor===car);
  sheet._requireSourceCounter=()=>counter.uuid;sheet._tokenUuid=()=>counter.uuid;
  const aimed=target&&{document:target,actor:target.actor,isVisible:true},chosen=aimed?[aimed]:[];chosen.first=()=>chosen[0];
  sheet._sceneTargetState=()=>({ready:true,sceneId:scene.id,tokens:chosen,targeted:chosen,isGM:false});
  for(const method of ["_refreshActionFeedback","_refreshAttackErrors","_rememberControls","_rememberRecordDrafts"])sheet[method]=()=>{};
  sheet._permittedRecordNames=()=>new Set();
  let done;const settled=new Promise(resolve=>{done=resolve;});
  globalThis.ChatMessage={create:async data=>{
    const card={id:`card${cards.length+1}`,flags:structuredClone(data.flags),content:data.content,
      getFlag(scope,key){return this.flags[scope]?.[key];},
      async update(patch){for(const [path,value] of Object.entries(patch)){if(path==="content")this.content=value;else this.flags["ballistic-asphalt"][path.split(".").at(-1)]=value;}if(["complete","failed","blocked"].includes(this.getFlag("ballistic-asphalt","status")))done();return this;}};
    cards.push(card);
    // The card is created on the owner's client and resolved on the GM's.
    game.user=gm;hooks.createChatMessage(card,{},owner.id);return card;
  }};
  game.user=Object.assign(Object.create(owner),{targets:chosen});
  const errors=[],report=globalThis.ui;globalThis.ui={notifications:{error:message=>errors.push(message),warn(){},info(){}}};
  try{
    await BallisticActorSheet.DEFAULT_OPTIONS.actions[button].call(sheet,event,element);
    if(!cards.length)throw new Error(`${button} sent no request: ${sheet._lastActionRequest?.error??errors.join("; ")}`);
    await settled;
  }finally{game.user=gm;globalThis.ui=report;}
  return {status:cards[0].getFlag("ballistic-asphalt","status"),text:cards[0].content,command:cards[0].getFlag("ballistic-asphalt","command")};
}
const straight={maneuver:"straight",distance:1},bend={maneuver:"bend",distance:1,angle:15,road:0};
const due=car=>phaseStamp(car.system.turnState.falling.impactAt);
// The GM waives each phase's movement until the impact is due.
async function untilImpact(car){while(phaseStamp(saved)<due(car)){await command("skipMovement",car).catch(()=>{});await command("next");}}

// The two ways a fall begins: the GM records it, or the car drives over an edge Wall.
const falls={
  "a fall the GM recorded":async()=>{const f=await rig();await command("fallStart",f.car,{height:5});return f;},
  "a drop over an edge Wall":async()=>{const f=await rig();edgeWall([-100,750,200,750],{height:4});const move=await press(f.car,"move",straight);assert.match(move.text,/went over the edge front end first/);await command("skipMovement",f.car);await command("next");return f;}
};
for(const [name,begin] of Object.entries(falls)) {
  test(`${name}: the owner's speed change is refused from the sheet, up, down or the same`,async()=>{
    const {car}=await begin();
    for(const speed of [45,55,50,0]) {
      const result=await press(car,"speed",{speed});
      assert.equal(result.command.action,"speed");assert.equal(result.status,"failed");
      assert.match(result.text,/A falling vehicle cannot accelerate or decelerate until it lands\./);assert.equal(car.system.speed,50);
    }
  });
  test(`${name}: every maneuver is refused from the sheet, and straight movement goes on`,async()=>{
    const {car,counter}=await begin(),at={x:counter.x,y:counter.y,rotation:counter.rotation};
    for(const values of [bend,{maneuver:"drift",distance:1,drift:0.25,road:0},{maneuver:"swerve",distance:1,angle:15,road:0},{maneuver:"controlledSkid",distance:1,angle:15,skid:0.25,road:0},{maneuver:"controlledSwerve",distance:1,angle:15,skid:0.25,road:0}]) {
      const result=await press(car,"move",values);
      assert.equal(result.status,"failed",values.maneuver);assert.match(result.text,/A falling vehicle cannot maneuver; it continues straight until it lands\./);
      assert.deepEqual({x:counter.x,y:counter.y,rotation:counter.rotation},at);
    }
    const moved=await press(car,"move",straight);
    assert.equal(moved.status,"complete",moved.text);assert.equal(counter.y,at.y-100);assert.equal(counter.rotation,0);
  });
  test(`${name}: a weapon fired from the sheet takes -2`,async()=>{
    const {car,pilot}=await begin();
    const other=driver("Target driver"),targetCar=vehicle("Target car",other);game.actors.push(other,targetCar);
    const target=token(targetCar,0,100,180),weapon=await gun(car).then(()=>car.items.find(item=>item.type==="weapon"));
    await command("skipMovement",car).catch(()=>{});
    const button={dataset:{itemId:weapon.id,single:"false"},closest:()=>({querySelector:()=>null})};
    const result=await press(car,"fire",{firer:pilot.id,targetType:"body",facing:"front",modifier:0},{target,element:button});
    assert.equal(result.status,"complete",result.text);assert.match(result.text,/"other":-2/);
  });
}

test("the same presses work once the fall is over",async()=>{
  const {car}=await rig();await command("fallStart",car,{height:0.25});await untilImpact(car);
  assert.match((await press(car,"speed",{speed:45})).text,/falling vehicle cannot/);
  // It lands at the start of its move, so the impact comes before any movement.
  const early=await press(car,"move",straight);assert.equal(early.status,"failed");assert.match(early.text,/The fall is over; the GM must resolve the impact before this vehicle moves again\./);
  assert.match((await press(car,"move",bend)).text,/The fall is over/);
  await command("fallImpact",car);
  assert.equal((await press(car,"speed",{speed:45})).status,"complete");assert.equal(car.system.speed,45);
  const turned=await press(car,"move",bend);assert.equal(turned.status,"complete",turned.text);
});

test("the printed example: a full inch of movement in each movement phase while falling, then the impact",async()=>{
  // Classic p. 16: a 1" fall takes five phases, and the vehicle keeps going forward at its speed meanwhile.
  const {car,counter}=await rig({speed:50}),start=counter.y;await command("fallStart",car,{height:1});let moved=0;
  while(phaseStamp(saved)<due(car)) {
    const result=await press(car,"move",straight);if(result.status==="complete")moved++;
    await command("skipMovement",car).catch(()=>{});await command("next");
  }
  assert.equal(counter.y,start-100*moved);assert.ok(moved>=4);assert.equal(car.system.speed,50);
});

test("one fall goes over its edge once: the rear crossing it later starts nothing new",async()=>{
  const {car,counter}=await rig();edgeWall([-100,750,200,750],{height:4});
  await press(car,"move",{maneuver:"straight",distance:0.75});
  const record=structuredClone(car.system.turnState.falling),hc=car.system.handlingClass;
  assert.deepEqual(record.edges,["w1"]);assert.deepEqual(record.drop,{kind:"front"});assert.deepEqual(readFalling(record),record);
  await command("skipMovement",car);await command("next");
  const next=await press(car,"move",straight);
  assert.equal(next.status,"complete",next.text);assert.doesNotMatch(next.text,/edge/);
  assert.ok(counter.y+100<=750,"the rear is past the edge");
  assert.deepEqual(car.system.turnState.falling,record);assert.equal(car.system.handlingClass,hc);assert.equal(car.system.handling,3);assert.equal(car.system.turnState.edgeCorner,undefined);
});

test("a second, different edge crossed while falling is only reported to the GM",async()=>{
  const {car}=await rig();edgeWall([-100,750,200,750],{height:4});edgeWall([-100,690,20,690],{height:2});
  await press(car,"move",{maneuver:"straight",distance:1});const record=structuredClone(car.system.turnState.falling);
  await command("skipMovement",car);await command("next");
  // The counter's centre stays right of the short edge, so only the long one below it is named.
  edgeWall([-100,660,200,660],{height:3});
  const next=await press(car,"move",{maneuver:"straight",distance:1});
  assert.match(next.text,/crossed edge Wall w3 \(3"\) while falling; no new drop is recorded, and the GM decides whether the landing changes/);
  assert.doesNotMatch(next.text,/w1|HC|hazard/);assert.deepEqual(car.system.turnState.falling,record);
});

test("a fall record names its edge Walls only when it has some",()=>{
  const base={heightInches:1,speed:40,at:{turn:1,phase:1},id:"f"};
  assert.equal("edges" in fallStartRecord(base),false);assert.deepEqual(fallStartRecord({...base,edges:["a","b"]}).edges,["a","b"]);
  for(const edges of [[],"a",[1],[""]])assert.throws(()=>readFalling({...fallStartRecord(base),edges}),/unsupported/);
});

test("nothing slows a falling vehicle: turn end, scheduled deceleration, water and a skid all leave its speed",async()=>{
  const {car,pilot}=await rig();await command("fallStart",car,{height:20});
  const lake=new RegionDocument();lake.name="Lake";lake.documentName="Region";
  Object.assign(lake.source,{name:"Lake",shapes:[{type:"rectangle",x:-5000,y:-5000,width:10000,height:10000,anchorX:0,anchorY:0,rotation:0,gridBased:false,hole:false}],flags:{"ballistic-asphalt":{terrain:{kind:"water",depthFeet:1}}}});
  scene.regions.push(lake);
  car.system.turnState.deceleration={amount:10,at:phaseStamp(saved)+1};
  // Nobody is able to drive, so on the ground it would coast 5 mph slower as well.
  pilot.system.health.value=1;
  const turn=saved.turn;while(saved.turn===turn){await command("skipMovement",car).catch(()=>{});await command("next");}
  assert.equal(car.system.speed,50);assert.ok(car.system.turnState.falling);assert.deepEqual(car.system.turnState.deceleration?.amount,10);
  car.system.turnState.crash={kind:"skid",total:0,distance:1,deceleration:20,tireDamage:"0",firePenalty:-3,followup:0,travelHeading:0,direction:1,controlled:true};
  const skid=await press(car,"crash");assert.equal(skid.status,"complete",skid.text);assert.equal(car.system.speed,50);
});

test("a crash move waits for the impact once the fall is over",async()=>{
  const {car}=await rig();await command("fallStart",car,{height:0.25});await untilImpact(car);
  car.system.turnState.crash={kind:"skid",total:0,distance:1,deceleration:20,tireDamage:"0",firePenalty:-3,followup:0,travelHeading:0,direction:1,controlled:true};
  assert.match((await press(car,"crash")).text,/The fall is over; the GM must resolve the impact/);
  await command("fallImpact",car);assert.equal((await press(car,"crash")).status,"complete");assert.equal(car.system.speed,30);
});

test("special maneuver stages, spin recovery and evening out wait until it lands",async()=>{
  const {car,counter}=await rig();await command("fallStart",car,{height:5});
  car.system.turnState.special={kind:"tStop",direction:1,initialSpeed:50,lost:0,difficulty:5,notBefore:0,travelHeading:0};
  const special=await press(car,"continueSpecial");assert.equal(special.status,"failed");assert.match(special.text,/A falling vehicle cannot continue a special maneuver until it lands/);assert.equal(car.system.speed,50);
  car.system.turnState.special=null;car.system.turnState.crash={kind:"spin",started:true,direction:1,travelHeading:0};
  assert.match((await press(car,"recoverSpin")).text,/A falling vehicle cannot recover from a spinout/);
  const local={...maneuverRecord(phaseKey(saved),counter.uuid,{x:0,y:0}),falling:car.system.turnState.falling};
  assert.match(evenOutRefusal(local,phaseKey(saved)),/A falling vehicle cannot even out/);
  assert.equal(evenOutRefusal({...local,falling:null},phaseKey(saved)),null);
});

test("automatic fire takes -2, a dropped weapon places nothing and gravel no longer counts",async()=>{
  const {car,pilot,counter}=await rig();
  const other=driver("Target driver"),targetCar=vehicle("Target car",other);game.actors.push(other,targetCar);token(targetCar,0,100,180);
  await gun(car);const weapon=car.items.find(item=>item.type==="weapon");weapon.system.automatic=true;
  await command("fallStart",car,{height:20});
  car.system.conditions={surface:"gravel"};
  const options={state:saved,tokenPose:()=>({pose:{x:0,y:0,rotation:0},length:1,width:0.5,scale:100}),roadZones:()=>[]};
  assert.equal(firingSurface(car,counter,options),0);
  const record=car.system.turnState.falling;car.system.turnState.falling=null;assert.equal(firingSurface(car,counter,options),-1);car.system.turnState.falling=record;car.system.conditions={};
  for(let phase=1;phase<5;phase++){await command("skipMovement",car);await command("next");}
  await command("skipMovement",car);assert.match(await command("next"),/"other":-2/);
  weapon.system.automatic=false;await command("skipMovement",car).catch(()=>{});
  await car.createEmbeddedDocuments("Item",[{name:"Oil jet",type:"weapon",system:{...structuredClone(weapon.system),kind:"oil",mount:"rear",automatic:false,lastFired:""}}]);
  const oil=car.items.find(item=>item.name==="Oil jet");
  assert.match(await command("attack",car,{tokenUuid:counter.uuid,itemId:oil.id,person:pilot.id}),/dropped from the airborne vehicle has no effect; no field placed, shot used/);
  assert.equal(scene.drawings.length,0);
});

test("every weapon path reads one -2: a fall counts like a flight, readable or not",()=>{
  // Aimed and automatic fire, area sweeps, launchers, thrown grenades and personal fire from aboard all use this modifier.
  for(const local of [{falling:{kind:"fall"}},{falling:{}},{airborne:{kind:"jump"}},{airborne:{},falling:{}}]){assert.equal(airborneFireModifier(local),-2);assert.equal(airborneDropWasted(local),true);}
  for(const local of [{},{falling:null,airborne:null},undefined]){assert.equal(airborneFireModifier(local),0);assert.equal(airborneDropWasted(local),false);}
});

test("an unreadable fall record stops speed changes and moves, and the sheet states the limits of a readable one",async()=>{
  const {car}=await rig();car.system.turnState.falling={kind:"fall",heightInches:1};
  for(const [button,values] of [["speed",{speed:45}],["move",straight]]) {
    const result=await press(car,button,values);assert.equal(result.status,"failed");assert.match(result.text,/saved fall record is unsupported/);
  }
  assert.match(fallingSummary(fallStartRecord({heightInches:1,speed:40,at:{turn:1,phase:1},id:"f"})),/straight movement only; no speed changes; weapon fire -2, including personal fire from aboard; dropped weapons have no effect\.$/);
});
