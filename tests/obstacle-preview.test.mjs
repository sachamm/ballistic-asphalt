// SPDX-License-Identifier: GPL-3.0-only
// The GM's live preview for the fixed-obstacle and ditch-fall controls (#36)
// runs the commands' own planning, so its refusal is the command's refusal
// for the same selection, and nothing is rolled or written.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {obstacleDmMismatch,SIDESWIPE_SIDE_REQUIRED,NO_FIXED_OBSTACLE} from "../module/rules/fixed-obstacle-collision.mjs";
import {phaseKey,fixedObstaclePreview} from "../module/services/gameplay.mjs";
import {resetGameplay,driver,vehicle,token,command,scene,saved,RegionDocument,mergePath} from "./support/gameplay-fixture.mjs";

beforeEach(resetGameplay);

const rect=(x,y,width,height)=>({type:"rectangle",x,y,width,height,anchorX:0,anchorY:0,rotation:0,gridBased:false,hole:false});
function region(name,terrain,shape) {
  const document=new RegionDocument();
  document.name=name;document.documentName="Region";document.uuid=`Scene.scene.Region.${document.id}`;
  Object.assign(document.source,{name,shapes:[shape],flags:{"ballistic-asphalt":{terrain}}});
  document.update=async update=>{for(const [path,value]of Object.entries(update))mergePath(document.source,path,value);return document;};
  document.unsetFlag=async(scope,key)=>{delete document.source.flags?.[scope]?.[key];return document;};
  scene.regions.push(document);return document;
}
// The counter's front edge is at y = 500 px; the Region lies flush against it.
async function setup({mode="obstacle",speed=mode==="ditch"?10:40,terrain=mode==="ditch"?{kind:"ditch",widthFeet:3,hasRamp:false}:{kind:"fixedObstacle",dp:40},shape=rect(160,480,30,20)}={}) {
  const pilot=driver("Pilot"),car=vehicle("Car",pilot);game.actors.push(pilot,car);
  const counter=token(car,150,500,0),target=region(mode==="ditch"?"Trench":"Tree",terrain,shape);
  canvas.scene=scene;await command("start");car.system.speed=speed;car.system.handling=6;
  const selection=payload=>({regionId:target.id,...payload});
  const preview=payload=>fixedObstaclePreview(car,{tokenUuid:counter.uuid,mode,...selection(payload)});
  const run=payload=>command(mode==="ditch"?"ditchFall":"obstacleCollision",car,{tokenUuid:counter.uuid,phase:phaseKey(saved),...selection(payload)});
  return {car,counter,target,preview,run};
}
// The preview ends the refusal with one full stop; otherwise it is the same text.
async function sameRefusal(f,payload,label,pattern) {
  const shown=f.preview(payload);
  assert.equal(shown.ready,false,`${label}: not ready`);
  if(pattern)assert.match(shown.text,pattern,label);
  const snapshot=()=>JSON.stringify([f.car.system,saved,f.target.source,f.counter.x,f.counter.y]),before=snapshot();
  await assert.rejects(f.run(payload),error=>{assert.equal(shown.text,`${error.message.replace(/\.$/,"")}.`,label);return true;});
  assert.equal(snapshot(),before,`${label}: the refused command wrote nothing`);
}

test("a ready obstacle selection previews the collision and its impact dice without rolling or writing",async()=>{
  const f=await setup();
  let dice=0;const Previous=globalThis.Roll;globalThis.Roll=class extends Previous{constructor(formula){super(formula);dice++;}};
  const before=JSON.stringify([f.car.system,saved,f.target.source]);
  let shown;try{shown=f.preview({type:"head-on",side:"auto"});}finally{globalThis.Roll=Previous;}
  assert.equal(shown.ready,true);
  assert.match(shown.text,/^Ready: head-on collision with Tree on the front facing at 40 mph, obstacle DM 1; impact damage \d+d6[^,]*, rolled when resolved\.$/);
  assert.equal(dice,0);assert.equal(JSON.stringify([f.car.system,saved,f.target.source]),before);
  // The previewed dice are the ones the command rolls for the same selection.
  const formula=text=>/impact damage (\S+), rolled when resolved/.exec(text)?.[1];
  const rolled=report=>/impact (\S+) \[/.exec(report)?.[1];
  assert.equal(formula(shown.text),rolled(await f.run({type:"head-on"})),"head-on dice");
  resetGameplay();let g=await setup();
  const swipe=g.preview({type:"sideswipe",side:"left"});
  assert.match(swipe.text,/^Ready: sideswipe collision with Tree on the left facing at 40 mph/);
  assert.equal(formula(swipe.text),rolled(await g.run({type:"sideswipe",side:"left"})),"sideswipe dice");
  assert.notEqual(formula(swipe.text),formula(shown.text),"a sideswipe rolls for its swipe speed, not the full speed");
  // A reversing vehicle strikes with its rear (the Region lies behind it).
  resetGameplay();g=await setup({speed:-10,shape:rect(160,580,30,20)});
  const reverse=g.preview({type:"head-on",side:"auto"});
  assert.match(reverse.text,/^Ready: head-on collision with Tree on the rear facing at 10 mph/);
  assert.equal(formula(reverse.text),rolled(await g.run({type:"head-on"})),"reverse dice");
});

test("obstacle refusals match the command's: DM, sideswipe facing, contact, stationary, missing Region",async()=>{
  for(const [label,payload,pattern,prepare] of [
    ["obstacle DM",{type:"head-on",obstacleDm:"3"},new RegExp(obstacleDmMismatch("3","1").replace(/[.*+?^${}()|[\]\\]/g,"\\$&"))],
    ["sideswipe facing",{type:"sideswipe"},new RegExp(SIDESWIPE_SIDE_REQUIRED.replace(/[.*+?^${}()|[\]\\]/g,"\\$&"))],
    ["unknown Region",{type:"head-on",obstacleDm:"1",regionId:"missing"},/Choose a fixed-obstacle Region/],
    ["no contact",{type:"head-on",obstacleDm:"1"},/Position the counter at actual contact with Tree/,f=>{f.target.source.shapes=[rect(160,300,30,20)];}],
    ["stationary",{type:"head-on",obstacleDm:"1"},/stationary vehicle/,f=>{f.car.system.speed=0;}],
    ["no tagged Region",{type:"head-on",obstacleDm:"1"},null,f=>{f.target.source.flags={};}]
  ]) {
    resetGameplay();const f=await setup();prepare?.(f);
    await sameRefusal(f,payload,label,pattern);
    if(label==="no tagged Region")assert.equal(f.preview(payload).text,`${NO_FIXED_OBSTACLE.replace(/\.$/,"")}.`);
  }
});

test("a front ramplate is previewed for a front head-on only; the obstacle's own DM is shown",async()=>{
  const f=await setup({terrain:{kind:"fixedObstacle",dp:40,dm:"3"}});
  assert.equal(f.preview({type:"head-on"}).text,"Ready: head-on collision with Tree on the front facing at 40 mph, obstacle DM 3; impact damage 3d6, rolled when resolved.");
  await f.car.createEmbeddedDocuments("Item",[{type:"equipment",name:"Ramplate",system:{kind:"ramplate",mount:"front",durability:{value:1,max:1}}}]);
  assert.equal(f.preview({type:"head-on"}).text,"Ready: head-on collision with Tree on the front facing at 40 mph, obstacle DM 3; impact damage 3d6, rolled when resolved; the front ram plate doubles the damage to the obstacle and halves the vehicle's.");
  assert.doesNotMatch(f.preview({type:"sideswipe",side:"left"}).text,/ram ?plate/,"a sideswipe has no ram plate effect");
});

test("a crash barrier's preview, with and without a front ramplate",async()=>{
  const f=await setup({terrain:{kind:"crashBarrier"}});
  assert.equal(f.preview({type:"head-on"}).text,"Ready: head-on collision with Tree (crash barrier, does not break) on the front facing at 40 mph; impact damage 3d6, rolled when resolved, halved.");
  await f.car.createEmbeddedDocuments("Item",[{type:"equipment",name:"Ramplate",system:{kind:"ramplate",mount:"front",durability:{value:1,max:1}}}]);
  assert.equal(f.preview({type:"head-on"}).text,"Ready: head-on collision with Tree (crash barrier, does not break) on the front facing at 40 mph; impact damage 3d6, rolled when resolved, halved; the front ram plate halves the vehicle's damage again.");
});

test("earlier contact: continued and interrupted collisions are previewed with the command's refusal",async()=>{
  let f=await setup();
  await f.run({type:"head-on"});f.car.system.speed=40;
  await sameRefusal(f,{type:"head-on",obstacleDm:"1"},"continued",/has stayed in contact with Tree since their collision in turn 1, phase 1/);
  resetGameplay();f=await setup();
  f.target.update=async()=>{throw new Error("Region save failed.");};
  await assert.rejects(f.run({type:"head-on"}),/Region save failed/);
  await sameRefusal(f,{type:"head-on",obstacleDm:"1"},"interrupted",/was interrupted and may be partly applied/);
});

test("a ready ditch previews the fall into the far wall, and speed and width that make no fall are refused as the command refuses them",async()=>{
  let f=await setup({mode:"ditch"});
  const shown=f.preview();
  assert.equal(shown.ready,true);
  assert.match(shown.text,/^Ready: falls into Trench \(3 ft\) and hits the far wall head-on with the front facing at 10 mph; impact damage 1d6-2, rolled when resolved\.$/);
  for(const [speed,widthFeet,hasRamp,pattern] of [[30,3,false,/30 mph this 3 ft ditch is not a fall/],[10,1,false,/1 ft ditch is not a fall/],[0,3,false,/stationary vehicle does not fall into a ditch/],[10,6,true,/it has a ramp, so the crossing is a jump/],[42,3,false,/42 mph this 3 ft ditch is not a fall: it is crossed/]]) {
    resetGameplay();f=await setup({mode:"ditch",speed,terrain:{kind:"ditch",widthFeet,hasRamp}});
    await sameRefusal(f,{},`${speed} mph, ${widthFeet} ft`,pattern);
  }
  // Sacha's ruling (2026-12-24): a ditch over 4 ft without a ramp is a fall at any speed.
  resetGameplay();f=await setup({mode:"ditch",speed:50,terrain:{kind:"ditch",widthFeet:6,hasRamp:false}});
  assert.match(f.preview().text,/^Ready: falls into Trench \(6 ft\) and hits the far wall head-on with the front facing at 50 mph;/);
  resetGameplay();f=await setup({mode:"ditch"});
  await f.run({});f.car.system.speed=10;
  await sameRefusal(f,{},"ditch continued",/has stayed in contact with Trench/);
});

test("without the vehicle's own counter, or outside an encounter, the preview says what is missing",async()=>{
  const f=await setup();
  assert.deepEqual(fixedObstaclePreview(f.car,{regionId:f.target.id,type:"head-on",obstacleDm:"1"}),{ready:false,text:"Choose your counter on this scene to preview a collision."});
  const other=vehicle("Other",driver("Other pilot"));game.actors.push(other);const stranger=token(other,800,800,0);
  assert.equal(fixedObstaclePreview(f.car,{tokenUuid:stranger.uuid,mode:"ditch",regionId:f.target.id}).text,"Choose your counter on this scene to preview a ditch fall.");
  saved.active=false;
  assert.equal(f.preview({type:"head-on",obstacleDm:"1"}).ready,false);
});

test("the sheet shows each preview beside its button and describes the button with it",()=>{
  const template=readFileSync(new URL("../templates/record-sheet.hbs",import.meta.url),"utf8");
  assert.match(template,/aria-describedby="\{\{fixedObstacles\.statusId\}\} \{\{fixedObstacles\.previewId\}\} \{\{fixedObstacles\.helpId\}\}"/);
  assert.match(template,/<p id="\{\{fixedObstacles\.previewId\}\}" data-obstacle-preview aria-live="polite"><\/p>/);
  assert.match(template,/aria-describedby="\{\{ditchFalls\.statusId\}\} \{\{ditchFalls\.previewId\}\} \{\{ditchFalls\.helpId\}\}"/);
  assert.match(template,/<p id="\{\{ditchFalls\.previewId\}\}" data-ditch-preview aria-live="polite"><\/p>/);
});

test("the sheet's preview paragraphs follow the chosen Region and selection, and stay empty until one is chosen",async()=>{
  foundry.applications??={api:{HandlebarsApplicationMixin:Base=>Base},sheets:{ActorSheetV2:class{},ItemSheetV2:class{}}};
  const {BallisticActorSheet}=await import("../module/sheets/record-sheet.mjs");
  const f=await setup();
  const inputs={obstacleRegion:{value:""},obstacleType:{value:"head-on"},obstacleSide:{value:""},ditchRegion:{value:""}};
  const previews={obstacle:{textContent:""},ditch:{textContent:""}};
  const sheet=new BallisticActorSheet();sheet.document=f.car;sheet._tokenUuid=()=>f.counter.uuid;
  sheet.element={querySelector:selector=>{
    const input=/\[data-input="(\w+)"\]/.exec(selector);if(input)return inputs[input[1]];
    if(selector==="[data-obstacle-group] [data-obstacle-preview]")return previews.obstacle;
    if(selector==="[data-ditch-group] [data-ditch-preview]")return previews.ditch;
    return null;
  }};
  sheet._refreshObstaclePreviews();
  assert.deepEqual([previews.obstacle.textContent,previews.ditch.textContent],["",""],"nothing chosen, nothing previewed");
  inputs.obstacleRegion.value=f.target.id;sheet._refreshObstaclePreviews();
  assert.equal(previews.obstacle.textContent,f.preview({type:"head-on",side:"auto"}).text);
  // No DM is asked for: the obstacle's own (1 here) is used.
  assert.match(previews.obstacle.textContent,/^Ready: head-on collision with Tree on the front facing at 40 mph, obstacle DM 1;/);
  assert.deepEqual(sheet._obstacleSelection(),{regionId:f.target.id,type:"head-on",side:"auto"},"the command sends the same selection");
});
