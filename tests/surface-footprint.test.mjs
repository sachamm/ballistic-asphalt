// SPDX-License-Identifier: GPL-3.0-only
// Road surface under the whole counter (#245, Sacha's house rule of 2026-12-23): the worst surface under any part
// of the counter, +D1 to maneuvers when the wheels straddle surfaces, and the scene's setting for unmarked ground.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {footprintSurface,surfaceAlong,wheelPoint,wheelPoints,straddleDifficulty,surfaceRulesApply,worstSurface} from "../module/rules/surface-footprint.mjs";
import {conditionDifficulty} from "../module/rules/conditions.mjs";
import {unmarkedGroundFieldsetHTML} from "../module/sheets/scene-surface-config.mjs";
import {phaseKey} from "../module/services/gameplay.mjs";
import {resetGameplay,driver,vehicle,token,command,scene,saved,RegionDocument,mergePath} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);

// Rule regions in inches; a car counter 1 in long and 0.5 in wide, centred at the origin, facing north (-y).
const box=(id,kind,x,y,w,h)=>({id,name:id,kind,points:[{x,y},{x:x+w,y},{x:x+w,y:y+h},{x,y:y+h}]});
const CAR={length:1,width:0.5,body:"midsize"},AT={x:0,y:0,rotation:0};
const round=points=>points.map(({x,y})=>({x:Math.round(x*1000)/1000+0,y:Math.round(y*1000)/1000+0}));

test("a counter partly on a field is off-road, and its wheels straddle road and field",()=>{
  const result=footprintSurface([box("field","offroad",0.1,-5,10,10)],AT,CAR);
  assert.equal(result.surface,"offroad");assert.equal(result.straddling,true);assert.deepEqual(result.wheels,["paved","offroad","paved","offroad"]);
  assert.deepEqual(result.regions,[{id:"field",name:"field",kind:"offroad"}]);assert.equal(result.uncovered,true);
  // A field that only meets the counter's edge does not count.
  const edge=footprintSurface([box("field","offroad",0.25,-5,10,10)],AT,CAR);
  assert.equal(edge.surface,"paved");assert.equal(edge.straddling,false);
  // A field under part of the body but no wheel still makes the vehicle off-road, without straddling.
  const middle=footprintSurface([box("strip","offroad",-5,-0.1,10,0.2)],AT,CAR);
  assert.equal(middle.surface,"offroad");assert.equal(middle.straddling,false);
});

test("the worst surface wins: off-road over gravel over shoulder over paved, wherever Regions overlap",()=>{
  assert.equal(worstSurface(["paved","offroad","gravel","shoulder"]),"offroad");
  assert.equal(worstSurface(["paved","gravel","shoulder"]),"gravel");
  assert.equal(worstSurface(["paved","shoulder"]),"shoulder");
  const result=footprintSurface([box("lot","gravel",-5,-5,10,10),box("strip","shoulder",-5,-5,10,10),box("road","paved",-5,-5,10,10)],AT,CAR);
  assert.equal(result.surface,"gravel");assert.equal(result.straddling,false);
  const verge=footprintSurface([box("strip","shoulder",-5,-5,10,10),box("road","paved",-5,-5,10,10)],AT,CAR);
  assert.equal(verge.surface,"shoulder");assert.equal(verge.straddling,false);
  const straddle=footprintSurface([box("strip","shoulder",0.1,-5,10,10)],AT,CAR);
  assert.equal(straddle.surface,"shoulder");assert.equal(straddle.straddling,true);
});

test("straddling adds exactly +D1 to maneuvers however many surfaces, and nothing to straight moves or hazards",()=>{
  // Front-left on gravel, front-right off-road, the rear on road: three surfaces under the wheels.
  const result=footprintSurface([box("lot","gravel",-1,-1,0.9,0.95),box("field","offroad",0.1,-1,1,0.95)],AT,CAR);
  assert.deepEqual(new Set(result.wheels),new Set(["gravel","offroad","paved"]));assert.equal(result.straddling,true);
  for(const kind of ["bend","swerve","drift","bootlegger"])assert.equal(straddleDifficulty(kind,true),1,kind);
  assert.equal(straddleDifficulty("straight",true),0);assert.equal(straddleDifficulty("hazard",true),0);assert.equal(straddleDifficulty("bend",false),0);
  // A hazard's difficulty comes only from the conditions; off-road adds nothing to it (p. 23).
  assert.equal(conditionDifficulty({surface:"offroad"},{kind:"hazard"}),0);
});

test("a crossing move uses the surface it crosses onto, and straddles on the way",()=>{
  const field=box("field","offroad",-5,-5,10,4.6);   // everything north of y = -0.4
  const path=[0,-0.25,-0.5,-0.75,-1].map(y=>({x:0,y,rotation:0}));
  assert.deepEqual(surfaceAlong([field],path,CAR),{surface:"offroad",straddling:true,regions:[{id:"field",name:"field",kind:"offroad"}]});
  // A move staying wholly on the road does not.
  assert.deepEqual(surfaceAlong([field],[{x:0,y:2,rotation:0},{x:0,y:1.5,rotation:0}],CAR),{surface:"paved",straddling:false,regions:[]});
});

test("wheel points: four corners for a car or six-wheeler, three for a trike (reversed too), two for a cycle",()=>{
  const at=points=>round(points);
  assert.deepEqual(at(wheelPoints(AT,CAR)),[{x:-0.25,y:-0.5},{x:0.25,y:-0.5},{x:-0.25,y:0.5},{x:0.25,y:0.5}]);
  // A trike: its single wheel at the front centre, the pair at the rear corners.
  assert.deepEqual(at(wheelPoints(AT,{...CAR,body:"trikeMedium"})),[{x:0,y:-0.5},{x:-0.25,y:0.5},{x:0.25,y:0.5}]);
  // A reversed trike: the pair at the front corners, the single wheel at the rear centre.
  assert.deepEqual(at(wheelPoints(AT,{...CAR,body:"trikeMedium",reversed:true})),[{x:-0.25,y:-0.5},{x:0.25,y:-0.5},{x:0,y:0.5}]);
  assert.deepEqual(at(wheelPoints(AT,{...CAR,body:"cycleMedium"})),[{x:0,y:-0.5},{x:0,y:0.5}]);
  // Rotated a quarter turn clockwise, the cycle's front faces east.
  assert.deepEqual(at(wheelPoints({x:0,y:0,rotation:90},{...CAR,body:"cycleMedium"})),[{x:0.5,y:0},{x:-0.5,y:0}]);
  // A cycle with a field under its right side only: one surface under both wheels, no straddle, but off-road.
  const side=footprintSurface([box("verge","offroad",0.1,-5,10,10)],AT,{...CAR,body:"cycleMedium"});
  assert.equal(side.surface,"offroad");assert.equal(side.straddling,false);
  // The single trike wheel on a field and the pair on the road straddle.
  assert.equal(footprintSurface([box("field","offroad",-5,-5,10,4.7)],AT,{...CAR,body:"trikeMedium"}).straddling,true);
});

test("the scene setting decides unmarked ground, road by default; a scene with neither keeps the recorded surface",()=>{
  assert.equal(surfaceRulesApply([],null),false);assert.equal(surfaceAlong([],[AT],CAR,null),null);
  assert.equal(surfaceRulesApply([],"offroad"),true);
  assert.equal(footprintSurface([],AT,CAR,"offroad").surface,"offroad");
  assert.equal(footprintSurface([box("pond","water",-5,-5,10,10)],AT,CAR,null).surface,"paved");
  assert.throws(()=>footprintSurface([],AT,CAR,"mud"),/unmarked ground setting/);
  assert.match(unmarkedGroundFieldsetHTML("offroad"),/name="flags\.ballistic-asphalt\.unmarkedGround"/);
  assert.match(unmarkedGroundFieldsetHTML("offroad"),/<option value="offroad" selected>Off-road<\/option>/);
  assert.match(unmarkedGroundFieldsetHTML(undefined),/<option value="" selected>/);
  assert.match(unmarkedGroundFieldsetHTML("mud"),/<option value="" selected>/);
});

// Scene moves. The car's counter starts at x 150-200 px, y 500-600 px (100 px per inch) and a 1 in straight move
// ends it at y 400-500.
const rect=(x,y,width,height)=>({type:"rectangle",x,y,width,height,anchorX:0,anchorY:0,rotation:0,gridBased:false,hole:false});
function terrainRegion(name,terrain,shapes) {
  const region=new RegionDocument();
  region.name=name;region.documentName="Region";
  Object.assign(region.source,{name,shapes,flags:{"ballistic-asphalt":{terrain}}});
  region.update=async update=>{for(const [path,value]of Object.entries(update))mergePath(region.source,path,value);return region;};
  scene.regions.push(region);return region;
}
async function moving({speed=10,surface="paved",handlingClass=3}={}) {
  const pilot=driver("Pilot"),car=vehicle("Car",pilot);game.actors.push(pilot,car);car.system.speed=speed;
  car.system.conditions={surface,weather:"dry",bank:"flat"};car.system.handlingClass=handlingClass;car.system.handling=handlingClass;
  const counter=token(car,150,500,0);canvas.scene=scene;await command("start");
  return {car,counter,move:(payload={})=>command("move",car,{kind:"straight",distance:1,tokenUuid:counter.uuid,phase:phaseKey(saved),...payload})};
}

test("a move ending half on a field records off-road and that the vehicle straddles",async()=>{
  const {car,move}=await moving();
  terrainRegion("Field",{kind:"offroad"},[rect(175,380,100,120)]);
  const report=await move();
  assert.match(report,/Car, Field, unmarked ground \(road\): road surface Paved to Open country; handling class 0/);
  assert.match(report,/Car straddles Paved and Open country: its maneuvers take \+D1 while it does/);
  assert.equal(car.system.conditions.surface,"offroad");assert.equal(car.system.straddling,true);
});

test("a maneuver straddling all the way takes exactly one more level than one wholly on the field",async()=>{
  // The car is already off-road. D1 for the bend and D1 off-road, plus D1 only when straddling.
  const whole=await moving({surface:"offroad",handlingClass:6});
  terrainRegion("Field",{kind:"offroad"},[rect(0,200,600,600)]);
  assert.match(await whole.move({kind:"bend",angle:15}),/handling 4;/);
  resetGameplay();
  const half=await moving({surface:"offroad",handlingClass:6});
  terrainRegion("Field",{kind:"offroad"},[rect(175,200,400,600)]);
  assert.match(await half.move({kind:"bend",angle:15}),/handling 3;/);
});

test("the scene setting decides unmarked ground on a scene without surface Regions",async()=>{
  const {car,move}=await moving();
  scene.flags={"ballistic-asphalt":{unmarkedGround:"offroad"}};
  assert.match(await move(),/Car, unmarked ground \(off-road\): road surface Paved to Open country; handling class 0/);
  assert.equal(car.system.conditions.surface,"offroad");assert.ok(!car.system.straddling);
});

test("a move that stays on its recorded surface changes nothing and writes nothing",async()=>{
  const {car,move}=await moving({surface:"gravel"});
  terrainRegion("Lot",{kind:"gravel"},[rect(0,200,600,600)]);
  let writes=0;const update=car.update;car.update=async function(patch,...rest){if(Object.hasOwn(patch,"system.conditions")||Object.hasOwn(patch,"system.straddling"))writes++;return update.call(this,patch,...rest);};
  assert.doesNotMatch(await move(),/road surface|straddles/);
  assert.equal(writes,0);assert.equal(car.system.conditions.surface,"gravel");assert.equal(car.system.handlingClass,3);
});

test("a saved straddle is cleared when the vehicle stops straddling, on a scene without surface rules, and by the GM (pre-review)",async()=>{
  const {car,move}=await moving();
  car.system.straddling=true;
  // No surface Regions and no setting: the system no longer settles the surface, so the old straddle goes.
  await move();assert.equal(car.system.straddling,false);
  resetGameplay();
  const paved=await moving();paved.car.system.straddling=true;
  terrainRegion("Highway",{kind:"paved"},[rect(0,0,600,800)]);
  assert.doesNotMatch(await paved.move(),/straddles/);assert.equal(paved.car.system.straddling,false);
  paved.car.system.straddling=true;
  assert.match(await command("conditions",paved.car,{surface:"gravel",weather:"dry",bank:"flat"}),/gravel/);
  assert.equal(paved.car.system.straddling,false);
});

test("an unsaved surface change records no straddle either (pre-review)",async()=>{
  const {car,move}=await moving();
  terrainRegion("Field",{kind:"offroad"},[rect(175,380,100,120)]);
  const update=car.update;car.update=async function(patch,...rest){return Object.hasOwn(patch,"system.conditions")?undefined:update.call(this,patch,...rest);};
  const report=await move();
  assert.match(report,/road surface not changed to Open country/);assert.doesNotMatch(report,/straddles/);
  assert.ok(!car.system.straddling);
});

test("a named wheel position is a point a hair inside the counter, turned with it",()=>{
  const near=(a,b)=>assert.ok(Math.hypot(a.x-b.x,a.y-b.y)<1e-5,`${JSON.stringify(a)} is not ${JSON.stringify(b)}`);
  const shape={length:1,width:0.5};
  // Facing north: front at y - 0.5, left at x - 0.25.
  near(wheelPoint({x:2,y:2,rotation:0},shape,"front-left"),{x:1.75,y:1.5});
  near(wheelPoint({x:2,y:2,rotation:0},shape,"rear"),{x:2,y:2.5});
  // Facing east: front at x + 0.5, left at y - 0.25.
  near(wheelPoint({x:2,y:2,rotation:90},shape,"front-left"),{x:2.5,y:1.75});
  near(wheelPoint({x:2,y:2,rotation:90},shape,"rear-right"),{x:1.5,y:2.25});
  assert.throws(()=>wheelPoint({x:0,y:0,rotation:0},shape,"middle"),/Unknown wheel position/);
  assert.throws(()=>wheelPoint({x:0,y:0,rotation:0},shape,"constructor"),/Unknown wheel position/);
});

// Hazards met during a move use the worst surface under the car where they happen (#245 reading 4, Sacha's choice
// "option a", 2026-12-24): gravel adds +D1 to a hazard, off-road adds none but brings its handling difference and
// crash modifier, and the straddle +D1 never applies to a hazard.
test("debris on gravel the car has just reached is a hazard one level harder than on the recorded road",async()=>{
  const {car,move}=await moving({handlingClass:3});
  terrainRegion("Lot",{kind:"gravel"},[rect(0,0,600,480)]);
  terrainRegion("Scrap",{kind:"debris"},[rect(160,440,30,10)]);
  // At the debris the front is on the gravel and the rear on the road: D1 debris plus D1 gravel, and no straddle level.
  const report=await move();
  assert.match(report,/Car, Scrap \(debris\): D1 hazard; handling 1; /);
  assert.ok(report.indexOf("Scrap (debris): D1 hazard")<report.indexOf("road surface Paved to Gravel"),report);
  assert.equal(car.system.handling,1);assert.equal(car.system.conditions.surface,"gravel");
});

test("debris on the road after leaving recorded gravel is an ordinary D1 hazard",async()=>{
  const {car,move}=await moving({surface:"gravel",handlingClass:3});
  terrainRegion("Verge",{kind:"gravel"},[rect(0,560,600,100)]);
  terrainRegion("Highway",{kind:"paved"},[rect(0,0,600,560)]);
  terrainRegion("Scrap",{kind:"debris"},[rect(160,440,30,10)]);
  // When the front reaches the debris the whole counter is on the road, though the move began on gravel.
  assert.match(await move(),/Car, Scrap \(debris\): D1 hazard; handling 2; /);
  assert.equal(car.system.handling,2);assert.equal(car.system.conditions.surface,"paved");
});

test("debris off-road adds no level, and the off-road handling difference counts once, with or without off-road suspension",async()=>{
  for(const [suspension,shift] of [["standard",-3],["offroad",0]]) {
    resetGameplay();
    const {car,move}=await moving({surface:"offroad",handlingClass:3});
    car.system.design={...car.system.design,suspension};
    // The recorded class already carries the difference (as the conditions change sets it).
    car.system.handlingClass=3+shift;car.system.handling=3+shift;
    terrainRegion("Field",{kind:"offroad"},[rect(0,0,600,800)]);
    terrainRegion("Scrap",{kind:"debris"},[rect(160,440,30,10)]);
    const report=await move();
    assert.match(report,new RegExp(`Car, Scrap \\(debris\\): D1 hazard; handling ${2+shift}; `),`${suspension}: ${report}`);
    assert.equal(car.system.handling,2+shift,suspension);assert.equal(car.system.handlingClass,3+shift,suspension);
  }
});

test("debris in a field the car has just entered uses the off-road handling difference once, with or without off-road suspension",async()=>{
  for(const [suspension,shift] of [["standard",-3],["offroad",0]]) {
    resetGameplay();
    const {car,move}=await moving({handlingClass:3});
    car.system.design={...car.system.design,suspension};
    terrainRegion("Field",{kind:"offroad"},[rect(0,0,600,480)]);
    terrainRegion("Scrap",{kind:"debris"},[rect(160,440,30,10)]);
    // The check is made at handling 3 + shift; the move's end then moves the class by the same difference.
    const report=await move();
    assert.match(report,new RegExp(`Car, Scrap \\(debris\\): D1 hazard; handling ${2+shift}; `),`${suspension}: ${report}`);
    assert.equal(car.system.handling,2+shift,suspension);assert.equal(car.system.handlingClass,3+shift,suspension);
    assert.equal(car.system.conditions.surface,"offroad");
  }
});

test("debris on the road after a field at handling -6 still costs its level once the surface settles (pre-review)",async()=>{
  // Recorded off-road (class 3 - 3 = 0) at handling -6, its rear on the field; the debris is on the road.
  const {car,move}=await moving({surface:"offroad",handlingClass:0});
  car.system.handling=-6;
  terrainRegion("Field",{kind:"offroad"},[rect(0,598,600,200)]);
  terrainRegion("Highway",{kind:"paved"},[rect(0,0,600,598)]);
  terrainRegion("Scrap",{kind:"debris"},[rect(160,440,30,10)]);
  // The record moves to the road at the debris (-6 + 3 = -3), and the D1 debris leaves -4; ending on the road keeps it.
  const report=await move();
  assert.match(report,/Car, Scrap \(debris\): D1 hazard; road surface Open country to Paved here, handling class 3; handling -4; /,report);
  assert.equal(car.system.conditions.surface,"paved");assert.equal(car.system.handlingClass,3);assert.equal(car.system.handling,-4);
});

test("a hazard on a road strip between two fields never leaves handling below -6 (pre-review)",async()=>{
  // The car starts with its rear on the near field and ends with its front on the far field; the debris is on the road.
  const {car,move}=await moving({surface:"offroad",handlingClass:0});
  car.system.handling=-6;
  terrainRegion("Near field",{kind:"offroad"},[rect(0,598,600,200)]);
  terrainRegion("Far field",{kind:"offroad"},[rect(0,0,600,420)]);
  terrainRegion("Highway",{kind:"paved"},[rect(0,420,600,178)]);
  terrainRegion("Scrap",{kind:"debris"},[rect(160,440,30,10)]);
  const seen=[];const update=car.update;car.update=async function(patch,...rest){const result=await update.call(this,patch,...rest);seen.push(car.system.handling);return result;};
  const report=await move();
  assert.match(report,/D1 hazard; road surface Open country to Paved here, handling class 3; handling -4; /,report);
  assert.match(report,/road surface Paved to Open country; handling class 0/,report);
  // -4 on the road, less the off-road difference, floored at -6 once back on the field.
  assert.equal(car.system.conditions.surface,"offroad");assert.equal(car.system.handling,-6);assert.equal(car.system.handlingClass,0);
  assert.ok(seen.every(value=>value>=-6),JSON.stringify(seen));
});

test("a road shoulder Region adds D1 to maneuvers and rapid braking, but not to hazards or firing (#583)",async()=>{
  const {car,move}=await moving({speed:40,handlingClass:5});
  terrainRegion("Shoulder",{kind:"shoulder"},[rect(0,0,600,800)]);
  // Bend (D1) on shoulder (+D1) = D2 -> handling 5 - 2 = 3; no handling-class drop.
  assert.match(await move({kind:"bend",angle:15}),/handling 3; .*road surface Paved to Road shoulder; handling class 5/);
  assert.equal(car.system.conditions.surface,"shoulder");assert.equal(car.system.handlingClass,5);assert.equal(car.system.handling,3);
  // A hazard on shoulder adds nothing: D1 debris lowers handling from 3 to 2 (not 1 as gravel would).
  await command("next");
  terrainRegion("Scrap",{kind:"debris"},[rect(160,340,30,10)]);
  const debrisReport=await move({kind:"straight"});
  assert.match(debrisReport,/Car, Scrap \(debris\): D1 hazard; handling 2; /);
  // Rapid braking is a maneuver (Classic p. 8): 15 mph braking (D1) on shoulder (+D1) = D2; with light rain (+D1)
  // and ABS fitted, ABS eases only the rain D1 while the shoulder D1 still applies (total D2 -> handling 3).
  // Off-road rapid braking likewise adds +D1 (not eased by ABS).
  for(const [surface,weather,expectedHandling] of [["shoulder","dry",3],["shoulder","lightRain",3],["offroad","dry",3]]) {
    resetGameplay();
    const absCar=await moving({speed:40,handlingClass:5});
    await command("end");await command("preset",absCar.car,{preset:"brakeControl"});await command("build",absCar.car);
    absCar.car.system.conditions={surface,weather,bank:"flat"};absCar.car.system.speed=40;
    await command("start");absCar.car.system.handling=5;
    await command("speed",absCar.car,{speed:25});
    assert.equal(absCar.car.system.handling,expectedHandling,`${surface}/${weather}`);
  }
});
