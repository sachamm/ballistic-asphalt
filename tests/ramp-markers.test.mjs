// SPDX-License-Identifier: GPL-3.0-only
// GM ramp markers: a Ramp terrain Region supplies the jump takeoff angle
// (Classic pp. 15-16) when the GM enters none.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {terrainRegionData,rampAtPoint,terrainTagAdmission} from "../module/rules/terrain-scene.mjs";
import {terrainFormData,terrainRegionFormView,describeTerrain} from "../module/sheets/terrain-region-form.mjs";
import {jumpAngleValue} from "../module/sheets/jump-angle.mjs";
import {configureTerrainRegion} from "../module/services/terrain-regions.mjs";
import {takeoffMarkerAngle} from "../module/services/gameplay.mjs";
import {LAUNCH_ANGLES,launchAngleProblem} from "../module/rules/jumping.mjs";
import {readFileSync} from "node:fs";
import {resetGameplay,driver,vehicle,token,command,scene,gm,RegionDocument} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);

const rect=(x,y,width,height)=>({type:"rectangle",x,y,width,height,anchorX:0,anchorY:0,rotation:0,gridBased:false,hole:false});
function marker(name,terrain,shape=rect(-100,700,400,300),elevation=null) {
  const region=new RegionDocument();region.name=name;region.documentName="Region";
  Object.assign(region.source,{name,shapes:[shape],flags:{"ballistic-asphalt":{terrain}}});
  if(elevation)region.source.elevation=elevation;
  scene.regions.push(region);return region;
}
async function car(speed=40) {
  const pilot=driver("Pilot"),record=vehicle("Jumper",pilot);
  game.actors.push(pilot,record);const counter=token(record,0,800,0);canvas.scene=scene;await command("start");
  record.system.speed=speed;return {record,counter};
}
const square=[{x:0,y:0},{x:4,y:0},{x:4,y:4},{x:0,y:4}];

test("a ramp tag keeps only its angle, from 0 to 90 degrees",()=>{
  assert.deepEqual(terrainRegionData({kind:"ramp",angle:30,hasRamp:true}),{kind:"ramp",angle:30});
  for(const angle of [undefined,-1,91,"30",Number.NaN])assert.throws(()=>terrainRegionData({kind:"ramp",angle}),/Ramp angle \(degrees\)/);
});

test("the ramp under a point is one angle; ramps of different angles there conflict",()=>{
  const ramp=(id,angle,points=square)=>({id,name:id,kind:"ramp",angle,points});
  assert.deepEqual(rampAtPoint([],{x:1,y:1}),{angle:null,conflict:false,regions:[]});
  assert.equal(rampAtPoint([ramp("A",30)],{x:1,y:1}).angle,30);
  assert.equal(rampAtPoint([ramp("A",30)],{x:9,y:9}).angle,null);
  assert.deepEqual(rampAtPoint([ramp("A",30),ramp("B",30)],{x:1,y:1}),{angle:30,conflict:false,regions:[{id:"A",name:"A",angle:30},{id:"B",name:"B",angle:30}]});
  const conflict=rampAtPoint([ramp("A",30),ramp("B",40)],{x:1,y:1});
  assert.equal(conflict.angle,null);assert.equal(conflict.conflict,true);
  // Other kinds are not ramps.
  assert.equal(rampAtPoint([{id:"W",name:"W",kind:"water",depthFeet:1,points:square}],{x:1,y:1}).angle,null);
});

test("the GM form edits a ramp's angle and refuses one out of range",()=>{
  assert.deepEqual(terrainFormData({kind:"ramp",angle:"35",depthFeet:"2"}),{kind:"ramp",angle:35});
  assert.equal(describeTerrain({kind:"ramp",angle:35}),"Ramp, 35 degree incline");
  const source={shapes:[rect(0,0,100,100)],flags:{}};
  const view=terrainRegionFormView({source,isGM:true,values:{kind:"ramp",angle:"35"}});
  assert.equal(view.show.ramp,true);assert.equal(view.show.ditch,false);assert.equal(view.values.angle,"35");assert.equal(view.problem,"");
  assert.match(terrainRegionFormView({source,isGM:true,values:{kind:"ramp",angle:"95"}}).problem,/Terrain was not set: A ramp marker's angle must be 15 to 45 degrees/);
  assert.match(terrainTagAdmission(source,{kind:"ramp"}).problem,/Ramp angle/);
});

test("with no angle entered, the takeoff uses the ramp marker under the counter and names it",async()=>{
  marker("Kicker",{kind:"ramp",angle:30});
  const {record}=await car();
  const report=await command("jumpTakeoff",record,{});
  assert.match(report,/takes off from a 30 degree ramp \(ramp marker Kicker\) at 40 mph for 30 ft \(2"\)/);
  assert.equal(record.system.turnState.airborne.angle,30);
});

test("an entered angle is used as given, even on a ramp marker",async()=>{
  marker("Kicker",{kind:"ramp",angle:30});
  const {record}=await car();
  const report=await command("jumpTakeoff",record,{angle:40});
  assert.doesNotMatch(report,/ramp marker/);
  assert.equal(record.system.turnState.airborne.angle,40);
});

test("without an entered angle or a usable ramp marker, the takeoff is refused and nothing is saved",async()=>{
  marker("Far ramp",{kind:"ramp",angle:30},rect(2000,2000,100,100));
  // On another elevation band, so not under this counter.
  marker("Overpass ramp",{kind:"ramp",angle:30},rect(-100,700,400,300),{bottom:100,top:110,topInclusive:false});
  const {record}=await car();
  await assert.rejects(command("jumpTakeoff",record,{}),/Enter the takeoff ramp angle, or place the counter's centre on a ramp marker/);
  await assert.rejects(command("jumpTakeoff",record,{angle:""}),/Enter the takeoff ramp angle/);
  assert.equal(record.system.turnState.airborne??null,null);
});

test("ramp markers of different angles under the counter need an entered angle; matching ones do not",async()=>{
  marker("North kicker",{kind:"ramp",angle:30});
  const second=marker("South kicker",{kind:"ramp",angle:40});
  const {record}=await car();
  await assert.rejects(command("jumpTakeoff",record,{}),/ramp markers of different angles \(North kicker: 30 degrees, South kicker: 40 degrees\); enter the takeoff angle/);
  assert.equal(record.system.turnState.airborne??null,null);
  second.source.flags["ballistic-asphalt"].terrain.angle=30;
  assert.match(await command("jumpTakeoff",record,{}),/ramp marker North kicker, South kicker/);
});

test("a legacy marker saved too steep to launch is still read, and refused at takeoff (#207)",async()=>{
  marker("Wall",{kind:"ramp",angle:60});
  const {record,counter}=await car();
  assert.equal(takeoffMarkerAngle(counter),60,"the takeoff form shows the legacy angle");
  await assert.rejects(command("jumpTakeoff",record,{}),/60 degree incline cannot launch a jump/);
  // As the prefilled form sends it.
  await assert.rejects(command("jumpTakeoff",record,{angle:60,tokenUuid:counter.uuid}),/60 degree incline cannot launch a jump/);
  assert.equal(record.system.turnState.airborne??null,null);
});

test("driving over a ramp marker has no terrain effect",async()=>{
  marker("Kicker",{kind:"ramp",angle:30},rect(-100,500,400,500));
  const {record,counter}=await car();
  const report=await command("move",record,{tokenUuid:counter.uuid,kind:"straight",distance:1});
  assert.doesNotMatch(report,/Kicker/);
  assert.equal(record.system.turnState.airborne??null,null);
});

test("the sheet's angle field: blank defers to the marker, unparseable text is refused, never read as blank",async()=>{
  assert.equal(jumpAngleValue({value:"",validity:{badInput:false}}),undefined);
  assert.equal(jumpAngleValue({value:"  ",validity:{}}),undefined);
  assert.equal(jumpAngleValue({value:"35",validity:{badInput:false}}),35);
  marker("Kicker",{kind:"ramp",angle:30});
  const {record}=await car();
  // As the command transport carries it.
  const payload=JSON.parse(JSON.stringify({angle:jumpAngleValue({value:"",validity:{badInput:true}})}));
  await assert.rejects(command("jumpTakeoff",record,payload),/Takeoff ramp angle/);
  assert.equal(record.system.turnState.airborne??null,null);
});

test("driving onto a ramp marker from outside has no terrain effect and no automatic takeoff",async()=>{
  // The counter starts below the ramp's lower edge and drives into it.
  marker("Kicker",{kind:"ramp",angle:30},rect(-100,0,400,780));
  const {record,counter}=await car();
  const handling=record.system.handling;
  const report=await command("move",record,{tokenUuid:counter.uuid,kind:"straight",distance:1});
  assert.equal(counter.y,700);
  assert.doesNotMatch(report,/Kicker|hazard/);
  assert.equal(record.system.handling,handling);
  assert.equal(record.system.turnState.airborne??null,null);
});

test("with several counters, the ramp under the chosen counter supplies the angle",async()=>{
  marker("Kicker",{kind:"ramp",angle:30});
  const {record}=await car();
  const other=token(record,2000,2000,0);
  await assert.rejects(command("jumpTakeoff",record,{}),/several counters; choose the one taking off/);
  await assert.rejects(command("jumpTakeoff",record,{tokenUuid:other.uuid}),/Enter the takeoff ramp angle/);
  assert.equal(record.system.turnState.airborne??null,null);
  const onRamp=record.getActiveTokens(false,true).find(entry=>entry!==other);
  assert.match(await command("jumpTakeoff",record,{tokenUuid:onRamp.uuid}),/ramp marker Kicker/);
  assert.equal(record.system.turnState.airborne.counter,onRamp.uuid);
});

// Issue #207 (Sacha, 2026-12-23): a marker must be valid when drawn, and the
// takeoff form starts from the marker's angle.
test("saving a ramp marker refuses an angle outside the launch range, in the form and the tag validation (#207)",async()=>{
  assert.deepEqual(LAUNCH_ANGLES,{min:15,max:45});
  const source={shapes:[rect(0,0,100,100)]};
  for(const angle of [15,20,30,40,45])assert.deepEqual(terrainTagAdmission(source,{kind:"ramp",angle}),{terrain:{kind:"ramp",angle},problem:null},`${angle}`);
  for(const angle of [-5,0,10,14.9,45.1,60,90,100]) {
    assert.equal(terrainTagAdmission(source,{kind:"ramp",angle}).problem,launchAngleProblem(angle),`${angle}`);
    assert.equal(terrainRegionFormView({source,isGM:true,values:{kind:"ramp",angle:String(angle)}}).problem,`Terrain was not set: A ramp marker's angle must be 15 to 45 degrees, the inclines that can launch a jump; ${angle} degrees cannot.`);
  }
  // The configuration service (the form's and macros' write path) refuses
  // before writing anything.
  const region=marker("Draft",{kind:"water",depthFeet:2});let writes=0;region.update=async()=>{writes++;return region;};region.unsetFlag=async()=>{writes++;return region;};
  await assert.rejects(configureTerrainRegion(region,{kind:"ramp",angle:60},gm),{name:"RangeError",message:"Terrain was not set: A ramp marker's angle must be 15 to 45 degrees, the inclines that can launch a jump; 60 degrees cannot."});
  assert.equal(writes,0);assert.deepEqual(region.source.flags["ballistic-asphalt"].terrain,{kind:"water",depthFeet:2});
  // The form's number field carries the same range.
  assert.match(readFileSync(new URL("../templates/terrain-region-config.hbs",import.meta.url),"utf8"),/name="angle" min="15" max="45"/);
});

test("the takeoff form's angle starts with the marker under the counter's centre, and follows it until edited (#207)",async()=>{
  foundry.applications??={api:{HandlebarsApplicationMixin:Base=>Base},sheets:{ActorSheetV2:class{},ItemSheetV2:class{}}};
  const {BallisticActorSheet}=await import("../module/sheets/record-sheet.mjs");
  const kicker=marker("Kicker",{kind:"ramp",angle:30});
  const {record,counter}=await car();
  assert.equal(takeoffMarkerAngle(counter),30);
  const input={value:"30",validity:{badInput:false}};
  const sheet=new BallisticActorSheet();sheet.document=record;sheet._tokenUuid=()=>counter.uuid;
  sheet.element={querySelector:selector=>selector==='[data-input="jumpAngle"]'?input:null};
  assert.equal(sheet._jumpMarkerAngle(),30,"the context value the template renders");
  assert.match(readFileSync(new URL("../templates/record-sheet.hbs",import.meta.url),"utf8"),/value="\{\{jumpMarkerAngle\}\}" placeholder="Degrees" data-input="jumpAngle"/);
  // The marker changes (or the counter moves): an unedited field follows it.
  kicker.source.flags["ballistic-asphalt"].terrain.angle=35;sheet._refreshJumpMarkerAngle();
  assert.equal(input.value,"35");
  let sent;sheet._command=(action,payload)=>{sent={action,payload};};
  await BallisticActorSheet.DEFAULT_OPTIONS.actions.jumpTakeoff.call(sheet);
  assert.deepEqual(sent,{action:"jumpTakeoff",payload:{angle:35,tokenUuid:counter.uuid}},"the shown default is what the takeoff uses");
  // No marker, or markers of different angles: the field is left blank.
  counter.x=2000;counter.y=2000;sheet._refreshJumpMarkerAngle();assert.equal(input.value,"");
  counter.x=0;counter.y=800;marker("Other",{kind:"ramp",angle:40});sheet._refreshJumpMarkerAngle();assert.equal(input.value,"");
});

test("an angle the GM edits is used as entered, still within the launch range (#207)",async()=>{
  foundry.applications??={api:{HandlebarsApplicationMixin:Base=>Base},sheets:{ActorSheetV2:class{},ItemSheetV2:class{}}};
  const {BallisticActorSheet}=await import("../module/sheets/record-sheet.mjs");
  marker("Kicker",{kind:"ramp",angle:30});
  const {record,counter}=await car();
  const input={value:"30",validity:{badInput:false}};
  const sheet=new BallisticActorSheet();sheet.document=record;sheet._tokenUuid=()=>counter.uuid;
  sheet.element={querySelector:selector=>selector==='[data-input="jumpAngle"]'?input:null};
  input.value="40";sheet._jumpAngleEdited=true;
  sheet._refreshJumpMarkerAngle();assert.equal(input.value,"40","an edited angle is not replaced by the marker's");
  let sent;sheet._command=(action,payload)=>{sent=payload;return command(action,record,payload);};
  const report=await BallisticActorSheet.DEFAULT_OPTIONS.actions.jumpTakeoff.call(sheet);
  assert.equal(sent.angle,40);assert.match(report,/takes off from a 40 degree ramp at 40 mph/);
  assert.equal(record.system.turnState.airborne.angle,40);
  // An edited angle outside the launch range is refused like any other.
  resetGameplay();marker("Kicker",{kind:"ramp",angle:30});
  const second=await car();
  await assert.rejects(command("jumpTakeoff",second.record,{angle:50,tokenUuid:second.counter.uuid}),/50 degree incline cannot launch a jump/);
  assert.equal(second.record.system.turnState.airborne??null,null);
});

test("the sheet remembers the takeoff angle as a draft only once the GM types it (#207)",async()=>{
  foundry.applications??={api:{HandlebarsApplicationMixin:Base=>Base},sheets:{ActorSheetV2:class{},ItemSheetV2:class{}}};
  const {BallisticActorSheet}=await import("../module/sheets/record-sheet.mjs");
  const input={value:"30",dataset:{input:"jumpAngle"},matches:()=>false},slope={value:"level",dataset:{input:"jumpSlope"},matches:()=>false};
  const sheet=new BallisticActorSheet();sheet._actionControlsWritable=()=>true;
  sheet.element={querySelectorAll:selector=>selector==="[data-input]"?[input,slope]:[],querySelector:()=>null};
  sheet._rememberControls();
  assert.equal(sheet._controlValues.has("jumpAngle"),false,"the marker default is not a draft, so a re-render shows the current marker");
  assert.equal(sheet._controlValues.get("jumpSlope"),"level");
  sheet._jumpAngleEdited=true;input.value="40";sheet._rememberControls();
  assert.equal(sheet._controlValues.get("jumpAngle"),"40","the GM's value survives a re-render");
});

test("choosing another source counter makes the takeoff angle follow its marker again (#207 pre-review)",async()=>{
  foundry.applications??={api:{HandlebarsApplicationMixin:Base=>Base},sheets:{ActorSheetV2:class{},ItemSheetV2:class{}}};
  const {BallisticActorSheet}=await import("../module/sheets/record-sheet.mjs");
  marker("Kicker",{kind:"ramp",angle:30});
  const {record,counter}=await car();
  const input={value:"40"},select={ownerDocument:{activeElement:null},replaceChildren(){},setAttribute(){},removeAttribute(){}};
  const sheet=new BallisticActorSheet();sheet.document=record;sheet._jumpAngleEdited=true;sheet._controlValues=new Map([["jumpAngle","40"]]);
  let uuid="Scene.scene.Token.other";sheet._tokenUuid=()=>counter.uuid;
  sheet._sourcePresentation=()=>({options:[],disabled:false,value:uuid,invalid:false,status:"",uuid});
  sheet._refreshFixedObstacles=()=>{};sheet._refreshCollisionPreview=()=>{};
  sheet.element={querySelector:selector=>selector==="[data-scene-source]"?select:selector==='[data-input="jumpAngle"]'?input:null};
  sheet._refreshSceneSources();
  assert.equal(input.value,"40","the first view keeps the GM's value");
  uuid=counter.uuid;sheet._refreshSceneSources();
  assert.equal(sheet._jumpAngleEdited,false);assert.equal(sheet._controlValues.has("jumpAngle"),false);
  assert.equal(input.value,"30","the new counter's marker angle");
});
