// SPDX-License-Identifier: GPL-3.0-only
// Water travel (#13): the D3 maneuver cap and per-turn deceleration of Classic
// (2014) p. 24, with braking as a maneuver per p. 8, as recorded in
// docs/rules-sources.md. Which water applies (deepest; path contact for
// maneuvers; counter at the end of the turn) is this project's interpretation.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {waterUnder,waterManeuverLimit,waterManeuverRefusal,waterTurnDeceleration} from "../module/rules/terrain-scene.mjs";
import {movementAvailabilityContext} from "../module/sheets/movement-availability.mjs";
import {movementSchedule} from "../module/rules/movement.mjs";
import {phaseKey,previewMove,clearPreview,AMBIGUOUS_COUNTER} from "../module/services/gameplay.mjs";
import {resetGameplay,driver,vehicle,token,command,scene,saved,owner,RegionDocument,Collection,gmNotices} from "./support/gameplay-fixture.mjs";

beforeEach(resetGameplay);

const rect=(x,y,width,height)=>({type:"rectangle",x,y,width,height,anchorX:0,anchorY:0,rotation:0,gridBased:false,hole:false});
function terrainRegion(name,terrain,shapes) {
  const region=new RegionDocument();
  region.name=name;region.documentName="Region";
  Object.assign(region.source,{name,shapes,flags:{"ballistic-asphalt":{terrain}}});
  scene.regions.push(region);return region;
}
// The car's centre starts at (1.75, 5.5) in; its counter covers y 5.0-6.0.
async function moving({speed=30,suspension="heavy",body="midsize"}={}) {
  const pilot=driver("Pilot"),car=vehicle("Car",pilot);game.actors.push(pilot,car);car.system.speed=speed;car.system.design.suspension=suspension;
  car.system.design.body=body;
  car.system.handling=10;
  const counter=token(car,150,500,0);canvas.scene=scene;await command("start");
  return {car,counter,move:payload=>command("move",car,{distance:1,tokenUuid:counter.uuid,phase:phaseKey(saved),...payload})};
}
const AROUND=rect(0,300,400,400),AHEAD=rect(0,300,400,180);
const square=(id,depthFeet,x,y,kind="water")=>({id,name:id,kind,depthFeet,points:[{x,y},{x:x+1,y},{x:x+1,y:y+1},{x,y:y+1}]});

test("water under a counter is found by interior overlap, in scene order",()=>{
  const regions=[square("deep",2,0,0),square("lot",null,0,0,"gravel"),square("shallow",0.5,1,0),square("far",1,5,5)];
  const size={length:1,width:0.5};
  assert.deepEqual(waterUnder(regions,[{x:1,y:0.5,rotation:0}],size).map(region=>region.id),["deep","shallow"]);
  assert.deepEqual(waterUnder(regions,[{x:3,y:0.5,rotation:0}],size),[]);
  assert.deepEqual(waterUnder(regions,[{x:3,y:0.5,rotation:0},{x:5.5,y:5.5,rotation:0}],size).map(region=>region.id),["far"]);
  // Touching an edge is not being in the water.
  assert.deepEqual(waterUnder([square("edge",1,0,0)],[{x:1.25,y:0.5,rotation:0}],size),[]);
});

test("per-turn water deceleration follows the depth, the suspension and the deepest water (p. 24)",()=>{
  assert.deepEqual(waterTurnDeceleration({speed:40,depths:[1]}),{depthFeet:1,stalled:false,loss:10,speed:30});
  assert.deepEqual(waterTurnDeceleration({speed:40,depths:[0.5,1.5]}),{depthFeet:1.5,stalled:false,loss:15,speed:25});
  assert.equal(waterTurnDeceleration({speed:10,depths:[1.5]}).speed,0);
  assert.equal(waterTurnDeceleration({speed:-10,depths:[0.5]}).speed,-5);
  assert.deepEqual(waterTurnDeceleration({speed:40,depths:[2.5],suspension:"offroad"}),{depthFeet:2.5,stalled:false,loss:10,speed:30});
  assert.equal(waterTurnDeceleration({speed:40,depths:[1],suspension:"offroad"}).loss,0);
  // Only whole half feet count (Sacha's ruling, 2026-12-24).
  assert.deepEqual(waterTurnDeceleration({speed:40,depths:[0.75]}),{depthFeet:0.75,stalled:false,loss:5,speed:35});
  assert.deepEqual(waterTurnDeceleration({speed:40,depths:[1.2]}),{depthFeet:1.2,stalled:false,loss:10,speed:30});
  assert.deepEqual(waterTurnDeceleration({speed:40,depths:[0.25]}),{depthFeet:0.25,stalled:false,loss:0,speed:40});
  assert.deepEqual(waterTurnDeceleration({speed:40,depths:[2.2],suspension:"offroad"}),{depthFeet:2.2,stalled:false,loss:5,speed:35});
  assert.deepEqual(waterTurnDeceleration({speed:40,depths:[2]}),{depthFeet:2,stalled:true,loss:null,speed:40});
  assert.throws(()=>waterTurnDeceleration({speed:40,depths:[]}),RangeError);
});

test("a maneuver over D3 whose path is in water is refused with the shared explanation, and nothing is written",async()=>{
  const {car,counter,move}=await moving();
  terrainRegion("Creek",{kind:"water",depthFeet:1},[AROUND]);
  const before=JSON.stringify(car.system);
  await assert.rejects(move({kind:"bend",angle:60}),error=>error.message===waterManeuverRefusal(["Creek"],"maneuver",4));
  await assert.rejects(move({kind:"bootlegger",angle:15}),error=>error.message===waterManeuverRefusal(["Creek"],"bootlegger reversal",7));
  assert.equal(JSON.stringify(car.system),before);assert.equal(counter.y,500);
});

test("the preview refuses the same maneuver with the same text",async()=>{
  const {car,counter}=await moving();
  terrainRegion("Creek",{kind:"water",depthFeet:1},[AROUND]);
  globalThis.PIXI={Graphics:class{}};canvas.controls={addChild(){throw Error("Unexpected graphic");}};
  try{await assert.rejects(previewMove(car,{kind:"bend",angle:60,distance:1,tokenUuid:counter.uuid,phase:phaseKey(saved)},owner),error=>error.message===waterManeuverRefusal(["Creek"],"maneuver",4));}
  finally{clearPreview();}
});

test("a D3 maneuver in water is allowed, and so is a D4 maneuver nowhere near water",async()=>{
  const first=await moving();
  terrainRegion("Creek",{kind:"water",depthFeet:1},[AROUND]);
  assert.match(await first.move({kind:"bend",angle:45}),/Car: moved 1 inches/);
  resetGameplay();
  const second=await moving();
  terrainRegion("Pond",{kind:"water",depthFeet:1},[rect(2000,2000,100,100)]);
  assert.match(await second.move({kind:"bend",angle:60}),/Car: moved 1 inches/);
});

test("a maneuver that only enters the water along its path is still refused",async()=>{
  const {move}=await moving();
  terrainRegion("Creek",{kind:"water",depthFeet:1},[AHEAD]);
  await assert.rejects(move({kind:"bend",angle:60}),/In water \(Creek\), no maneuver whose base difficulty is over D3 can be made, including braking harder than D3\. This maneuver is D4\./);
});

test("reversing and road modifiers do not count toward the cap's original difficulty",async()=>{
  const {move}=await moving({speed:-10});
  terrainRegion("Creek",{kind:"water",depthFeet:1},[AROUND]);
  assert.match(await move({kind:"bend",angle:45}),/Car: moved 1 inches/);
});

test("braking harder than D3 is refused in water; braking up to D3 is not (pp. 8, 24)",async()=>{
  const {car}=await moving({speed:40});
  terrainRegion("Creek",{kind:"water",depthFeet:1},[AROUND]);
  await assert.rejects(command("speed",car,{speed:10}),error=>error.message===waterManeuverRefusal(["Creek"],"braking",5));
  assert.equal(car.system.speed,40);
  assert.match(await command("speed",car,{speed:15}),/Car: speed 15 mph/);
});

test("braking out of the water is not limited",async()=>{
  const {car}=await moving({speed:40});
  terrainRegion("Pond",{kind:"water",depthFeet:1},[rect(2000,2000,100,100)]);
  assert.match(await command("speed",car,{speed:10}),/Car: speed 10 mph/);
});

// The fixture car has no power unit, so the existing engine-out rule takes
// 5 mph first at the end of each turn; the water loss follows it.
async function endTurn(car) {
  let report="";
  for(let phase=1;phase<=5;phase++){await command("skipMovement",car);report=await command("next");}
  return report;
}

test("a vehicle in water at the end of the turn loses 5 mph per half foot, once per turn",async()=>{
  const {car}=await moving({speed:40});
  terrainRegion("Creek",{kind:"water",depthFeet:1},[AROUND]);
  const report=await endTurn(car);
  assert.match(report,/Car, Creek: 1 ft of water, speed 35 to 25 mph/);
  assert.equal(car.system.speed,25);assert.equal(car.system.turnState.turnStartSpeed,25);
});

test("off-road suspension counts only water over 1.5 ft, and only whole half feet count",async()=>{
  const first=await moving({speed:40,suspension:"offroad"});
  terrainRegion("Ford",{kind:"water",depthFeet:2},[AROUND]);
  assert.match(await endTurn(first.car),/Car, Ford: 2 ft of water, speed 35 to 30 mph/);
  resetGameplay();
  const second=await moving({speed:40});
  terrainRegion("Puddle",{kind:"water",depthFeet:0.75},[AROUND]);
  assert.match(await endTurn(second.car),/Car, Puddle: 0.75 ft of water, speed 35 to 30 mph/);
  assert.equal(second.car.system.speed,30);
  resetGameplay();
  const third=await moving({speed:40,suspension:"offroad"});
  terrainRegion("Ford",{kind:"water",depthFeet:2.2},[AROUND]);
  assert.match(await endTurn(third.car),/Car, Ford: 2.2 ft of water, speed 35 to 30 mph/);
  resetGameplay();
  // Less than one whole half foot costs nothing and is not reported.
  const fourth=await moving({speed:40});
  terrainRegion("Puddle",{kind:"water",depthFeet:0.25},[AROUND]);
  assert.doesNotMatch(await endTurn(fourth.car),/Puddle/);
  assert.equal(fourth.car.system.speed,35);
});

test("a speedboat can bend over D3 without road braking or shallow-water speed loss",async()=>{
  const {car,move}=await moving({body:"speedboat"});
  terrainRegion("Shallows",{kind:"water",depthFeet:1},[AROUND]);
  assert.match(await move({kind:"bend",angle:60}),/moved 1 inches/);
  assert.doesNotMatch(await endTurn(car),/Shallows/);
});

for(const body of ["speedboat","watercraftLight"])test(`${body} crosses a deep water Region without a road stall or drowning at turn end`,async()=>{
  const {car,move}=await moving({body});
  await car.createEmbeddedDocuments("Item",[{name:"Power unit",type:"component",system:{kind:"plant",location:"equipment",durability:{value:5,max:5}}}]);
  terrainRegion("Channel",{kind:"water",depthFeet:6},[AHEAD]);
  const report=await move({kind:"straight"});
  assert.match(report,/moved 1 inches/);
  assert.doesNotMatch(report,/drown|depth limit/);
  assert.doesNotMatch(await endTurn(car),/drown|depth limit/);
  assert.equal(car.items[0].system.drowned,undefined);
});

test("water past the depth limit is noted for drowning out, not decelerated",async()=>{
  const {car}=await moving({speed:40});
  terrainRegion("River",{kind:"water",depthFeet:2},[AROUND]);
  assert.match(await endTurn(car),/Car, River: 2 ft of water is past its depth limit; it drowns out, so no water speed loss is applied/);
  assert.equal(car.system.speed,35);
});

test("an unconfirmed water speed write is reported and the turn still ends",async()=>{
  const {car}=await moving({speed:40});
  terrainRegion("Creek",{kind:"water",depthFeet:1},[AROUND]);
  const update=car.update;
  car.update=async function(patch,...rest){if(Object.keys(patch).length===1&&Object.hasOwn(patch,"system.speed"))return undefined;return update.call(this,patch,...rest);};
  assert.match(await endTurn(car),/Car, Creek: water speed loss of 10 mph was not confirmed saved; GM checks the vehicle's speed/);
  assert.equal(car.system.speed,35);assert.equal(saved.turn,2);
});

test("the sheet's water note is the first sentence of the service refusal",async()=>{
  const {car}=await moving();
  const input={sheetId:"s",vehicle:car.system,vehicleUuid:car.uuid,items:car.items.contents,driver:game.actors.find(actor=>actor.name==="Pilot"),state:saved};
  const view=movementAvailabilityContext({...input,water:["Creek"]});
  assert.equal(view.waterLimit,waterManeuverLimit(["Creek"]));assert.equal(view.waterHelpId,"s-water-limit");
  assert.ok(waterManeuverRefusal(["Creek"],"maneuver",4).startsWith(view.waterLimit));
  assert.equal(movementAvailabilityContext(input).waterLimit,"");
});

test("an adverse road modifier does not count toward the cap's original difficulty (pre-review)",async()=>{
  const {move}=await moving();
  terrainRegion("Creek",{kind:"water",depthFeet:1},[AROUND]);
  assert.match(await move({kind:"bend",angle:45,road:2}),/Car: moved 1 inches/);
});

test("the water checks read the vehicle's linked counter, never an unlinked copy, in either order (pre-review)",async()=>{
  for(const copyFirst of [true,false]) {
    resetGameplay();
    const pilot=driver("Pilot"),car=vehicle("Car",pilot);game.actors.push(pilot,car);car.system.speed=40;car.system.handling=10;
    const place=(x,y,linked)=>{const counter=token(car,x,y,0);counter.actorLink=linked;return counter;};
    // The linked counter is in the water; the unlinked copy is on dry ground.
    if(copyFirst){place(2000,2000,false);place(150,500,true);}else{place(150,500,true);place(2000,2000,false);}
    canvas.scene=scene;await command("start");
    terrainRegion("Creek",{kind:"water",depthFeet:1},[AROUND]);
    await assert.rejects(command("speed",car,{speed:10}),error=>error.message===waterManeuverRefusal(["Creek"],"braking",5));
    assert.match(await endTurn(car),/Car, Creek: 1 ft of water/);
  }
  resetGameplay();
  const pilot=driver("Pilot"),car=vehicle("Car",pilot);game.actors.push(pilot,car);car.system.speed=40;car.system.handling=10;
  const copy=token(car,150,500,0);copy.actorLink=false;token(car,2000,2000,0).actorLink=true;
  canvas.scene=scene;await command("start");
  terrainRegion("Creek",{kind:"water",depthFeet:1},[AROUND]);
  assert.match(await command("speed",car,{speed:10}),/Car: speed 10 mph/);
});

test("two linked counters are ambiguous: braking over D3 is refused and the turn's water step becomes a note (pre-review)",async()=>{
  const pilot=driver("Pilot"),car=vehicle("Car",pilot);game.actors.push(pilot,car);car.system.speed=40;car.system.handling=10;
  token(car,150,500,0);token(car,2000,2000,0);canvas.scene=scene;await command("start");
  terrainRegion("Creek",{kind:"water",depthFeet:1},[AROUND]);
  await assert.rejects(command("speed",car,{speed:10}),error=>error.message===AMBIGUOUS_COUNTER);
  const warn=console.warn;console.warn=()=>{};
  const gm=gmNotices();let report;try{report=await endTurn(car);}finally{console.warn=warn;}
  // The reason goes to the GM's notice, not the public report (issue #190).
  assert.ok(report.includes("Car: water speed loss not settled (the GM has the reason); GM applies it"),report);
  assert.ok(gm.some(text=>text.includes(`Car: water speed loss not settled: ${AMBIGUOUS_COUNTER.replace(/\.$/,"")}.`)),gm.join("\n"));
  assert.equal(saved.turn,2);
});

test("a bootlegger whose second stage would enter water is refused before it starts (pre-review)",async()=>{
  const {car,counter,move}=await moving();
  // The first stage ends with the centre at y 4.25 (counter y 4.0-4.5); only
  // the second stage, on the original heading, reaches y 2.6-3.2.
  terrainRegion("Ditch water",{kind:"water",depthFeet:1},[rect(0,260,400,60)]);
  await assert.rejects(move({kind:"bootlegger",angle:15}),error=>error.message===waterManeuverRefusal(["Ditch water"],"bootlegger reversal",7));
  assert.equal(counter.y,500);assert.equal(car.system.turnState.special??null,null);
});

test("the water checks find the linked counter in the encounter scene while the GM views another scene (pre-review)",async()=>{
  const {car}=await moving({speed:40});
  terrainRegion("Creek",{kind:"water",depthFeet:1},[AROUND]);
  const elsewhere={id:"elsewhere",tokens:new Collection(),drawings:new Collection(),regions:new Collection()};
  const scenes=game.scenes;game.scenes={contents:[elsewhere,scene]};canvas.scene=elsewhere;
  try {
    await assert.rejects(command("speed",car,{speed:10}),error=>error.message===waterManeuverRefusal(["Creek"],"braking",5));
  } finally {game.scenes=scenes;canvas.scene=scene;}
});

test("a counter moved during the water speed write is saved but flagged for the GM (pre-review)",async()=>{
  const {car,counter}=await moving({speed:40});
  terrainRegion("Creek",{kind:"water",depthFeet:1},[AROUND]);
  const update=car.update;
  car.update=async function(patch,...rest){const result=await update.call(this,patch,...rest);if(Object.keys(patch).length===1&&Object.hasOwn(patch,"system.speed"))counter.x+=50;return result;};
  assert.match(await endTurn(car),/Car, Creek: speed 35 to 25 mph saved, but the counter, its water or the suspension changed during the write; GM checks the water speed loss/);
});

test("linked counters in two dry scenes do not block braking over D3 or leave a water note (pre-review)",async()=>{
  const {car}=await builtCar(40);
  const elsewhere={...scene,id:"elsewhere",tokens:new Collection(),drawings:new Collection(),regions:new Collection()};
  const other=token(car,2000,2000,0);scene.tokens.splice(scene.tokens.indexOf(other),1);other.parent=elsewhere;elsewhere.tokens.push(other);
  terrainRegion("Lot",{kind:"gravel"},[rect(2000,2000,100,100)]);
  const scenes=game.scenes;game.scenes={contents:[scene,elsewhere]};
  try {
    assert.match(await command("speed",car,{speed:10}),/Car: speed 10 mph/);
    assert.doesNotMatch(await endTurn(car),/water|counter/i);
  } finally {game.scenes=scenes;}
});

test("linked counters in two scenes are ambiguous whichever scene is viewed (pre-review)",async()=>{
  const {car}=await moving({speed:40});
  terrainRegion("Creek",{kind:"water",depthFeet:1},[AROUND]);
  const elsewhere={id:"elsewhere",tokens:new Collection(),drawings:new Collection(),regions:new Collection()};
  elsewhere.tokens.push({id:"other",documentName:"Token",actorLink:true,actor:car,parent:elsewhere,x:2000,y:2000,rotation:0,width:0.5,height:1,elevation:0});
  const scenes=game.scenes;game.scenes={contents:[scene,elsewhere]};
  try {
    for(const viewed of [scene,elsewhere]){canvas.scene=viewed;await assert.rejects(command("speed",car,{speed:10}),error=>error.message===AMBIGUOUS_COUNTER);}
  } finally {game.scenes=scenes;canvas.scene=scene;}
});

test("a water Region edited during the water speed write is flagged for the GM (pre-review)",async()=>{
  const {car}=await moving({speed:40});
  const creek=terrainRegion("Creek",{kind:"water",depthFeet:1},[AROUND]);
  const update=car.update;
  car.update=async function(patch,...rest){const result=await update.call(this,patch,...rest);if(Object.keys(patch).length===1&&Object.hasOwn(patch,"system.speed"))creek.source.flags["ballistic-asphalt"].terrain.depthFeet=0.5;return result;};
  assert.match(await endTurn(car),/Car, Creek: speed 35 to 25 mph saved, but the counter, its water or the suspension changed during the write/);
});

test("a T-stop whose slide would enter water is refused before it starts, and one stopping short is not (pre-review)",async()=>{
  // At 30 mph the T-stop is D3 and allowed anyway; at 35 mph it is D4.
  const first=await moving({speed:35});first.car.system.turnState.turnStartSpeed=35;
  // The first stage ends with the centre at y 3.75; the rest of the slide
  // ((35 - 20) / 20 = 0.75 in) continues north to y 3.0.
  terrainRegion("Lake",{kind:"water",depthFeet:1},[rect(0,260,400,60)]);
  await assert.rejects(first.move({kind:"tStop",angle:15}),error=>error.message===waterManeuverRefusal(["Lake"],"T-stop",4));
  assert.equal(first.counter.y,500);
  resetGameplay();
  const second=await moving({speed:35});second.car.system.turnState.turnStartSpeed=35;
  terrainRegion("Lake",{kind:"water",depthFeet:1},[rect(0,200,400,50)]);
  assert.match(await second.move({kind:"tStop",angle:15}),/Car: moved/);
});

test("a counter that cannot be read back after a saved water loss reports the saved speed, never asks to apply it again (agent-review)",async()=>{
  const {car}=await moving({speed:40});
  terrainRegion("Creek",{kind:"water",depthFeet:1},[AROUND]);
  const update=car.update,warn=console.warn;console.warn=()=>{};
  // A second linked counter appears during the write, so the counter is ambiguous afterwards.
  car.update=async function(patch,...rest){const result=await update.call(this,patch,...rest);if(Object.keys(patch).length===1&&Object.hasOwn(patch,"system.speed"))token(car,2000,2000,0);return result;};
  const gm=gmNotices();let report;try{report=await endTurn(car);}finally{console.warn=warn;}
  assert.ok(report.includes("Car, Creek: speed 35 to 25 mph saved, but the counter, its water or the suspension changed during the write; GM checks the water speed loss (the vehicle's counter could not be read back; the GM has the reason)"),report);
  assert.ok(gm.some(text=>text.includes(AMBIGUOUS_COUNTER.replace(/\.$/,""))),gm.join("\n"));
  assert.doesNotMatch(report,/GM applies it/);
  assert.equal(car.system.speed,25);
});

test("water touched only between a maneuver's start and end footprints still refuses it (agent-review)",async()=>{
  const {car,counter,move}=await moving({speed:35});car.system.turnState.turnStartSpeed=35;
  // Start footprint y 5.0-6.0; first-stage end footprint y 3.5-4.0; the strip lies between them.
  terrainRegion("Rivulet",{kind:"water",depthFeet:1},[rect(0,430,400,40)]);
  await assert.rejects(move({kind:"tStop",angle:15}),error=>error.message===waterManeuverRefusal(["Rivulet"],"T-stop",4));
  assert.equal(counter.y,500);assert.equal(car.system.turnState.special??null,null);
});

async function builtCar(speed) {
  const pilot=driver("Pilot"),car=vehicle("Car",pilot);game.actors.push(pilot,car);car.system.speed=speed;
  const counter=token(car,150,500,0);canvas.scene=scene;await command("build",car);car.system.handling=10;await command("start");
  return {car,counter};
}

test("a water loss that stops the vehicle records the stop, so it can reverse after a full stationary turn (Codex review)",async()=>{
  const {car}=await builtCar(10);
  terrainRegion("Creek",{kind:"water",depthFeet:1},[AROUND]);
  assert.match(await endTurn(car),/Car, Creek: 1 ft of water, speed 10 to 0 mph/);
  assert.equal(car.system.speed,0);assert.equal(car.system.turnState.stopStamp,9);assert.equal(car.system.turnState.stoppedTurn,false);
  await assert.rejects(command("speed",car,{speed:-5}),/complete turn/);
  await endTurn(car);
  assert.equal(car.system.turnState.stoppedTurn,true);
  assert.match(await command("speed",car,{speed:-5}),/Car: speed -5 mph/);
});

test("a pending T-stop ends when the water loss brings the vehicle to rest, so it is not locked out (Codex review)",async()=>{
  const {car,counter}=await builtCar(30);
  terrainRegion("Creek",{kind:"water",depthFeet:1},[AROUND]);
  for(let phase=1;phase<5;phase++){await command("skipMovement",car);await command("next");}
  // A D3 T-stop is allowed in water; its first step leaves 10 mph and a pending slide.
  await command("move",car,{kind:"tStop",angle:15,distance:1,tokenUuid:counter.uuid,phase:phaseKey(saved)});
  assert.equal(car.system.speed,10);assert.equal(car.system.turnState.special.kind,"tStop");
  const report=await command("next");
  assert.match(report,/Car, Creek: 1 ft of water, speed 10 to 0 mph; the pending T-stop ends with the vehicle at rest/);
  assert.equal(car.system.turnState.special,null);assert.equal(car.system.turnState.specialAimBlocked,false);assert.equal(car.system.turnState.stopStamp,9);
  assert.match(await command("speed",car,{speed:5}),/Car: speed 5 mph/);
});

test("a stop whose stop record is not confirmed says the speed was saved and asks the GM to check the stop (Codex review)",async()=>{
  const {car}=await builtCar(10);
  terrainRegion("Creek",{kind:"water",depthFeet:1},[AROUND]);
  const update=car.update;
  car.update=async function(patch,...rest){if(Object.hasOwn(patch,"system.turnState.stopStamp")){const {"system.turnState.stopStamp":_,...kept}=patch;return update.call(this,kept,...rest);}return update.call(this,patch,...rest);};
  assert.match(await endTurn(car),/Car, Creek: speed 10 to 0 mph saved, but the stop record was not confirmed; GM checks the vehicle's stop time/);
  assert.equal(car.system.speed,0);
});

test("a stop whose speed saves but whose aim restriction does not is reported for review (pre-review)",async()=>{
  const {car,counter}=await builtCar(30);
  terrainRegion("Creek",{kind:"water",depthFeet:1},[AROUND]);
  for(let phase=1;phase<5;phase++){await command("skipMovement",car);await command("next");}
  await command("move",car,{kind:"tStop",angle:15,distance:1,tokenUuid:counter.uuid,phase:phaseKey(saved)});
  const update=car.update;
  car.update=async function(patch,...rest){if(Object.hasOwn(patch,"system.turnState.specialAimBlocked")){const {"system.turnState.specialAimBlocked":_,...kept}=patch;return update.call(this,kept,...rest);}return update.call(this,patch,...rest);};
  assert.match(await command("next"),/Car, Creek: speed 10 to 0 mph saved, but the stop record and the end of the pending maneuver were not confirmed; GM checks the vehicle's stop time and pending maneuver/);
  assert.equal(car.system.speed,0);assert.equal(car.system.turnState.specialAimBlocked,true);
});

test("a stop record that saves without its speed is reported as inconsistent, not as an unsaved loss (pre-review)",async()=>{
  const {car}=await builtCar(10);
  terrainRegion("Creek",{kind:"water",depthFeet:1},[AROUND]);
  const update=car.update;
  car.update=async function(patch,...rest){if(Object.hasOwn(patch,"system.turnState.stopStamp")){const {"system.speed":_,...kept}=patch;return update.call(this,kept,...rest);}return update.call(this,patch,...rest);};
  const report=await endTurn(car);
  assert.match(report,/Car, Creek: water speed loss of 10 mph was not confirmed saved, but part of the stop record \(stopStamp\) was; GM checks the vehicle's speed, stop time and pending maneuver/);
  assert.equal(car.system.speed,10);assert.equal(car.system.turnState.stopStamp,9);
});

// Sacha's ruling, 2026-12-24 (Classic p. 24): water added or moved onto the path of a bootlegger or T-stop under
// way makes the car lose control when it reaches it, rolling on the crash table from that point. The
// coordinator's readings: only for a maneuver over D3; Crash Table 1 with the maneuver's own control
// difficulty and crash modifier; at the water's entry, with no D2 water hazard for that entry.
// After the first stage, a T-stop begun at 35 mph is sideways at 15 mph with its leading edge at y 350 px;
// a bootlegger begun at 30 mph is sideways at 30 mph.
async function pendingSpecial(kind,speed,water) {
  const f=await moving({speed});
  await f.move({kind,angle:15});
  assert.equal(f.car.system.turnState.special.kind,kind);
  terrainRegion("Flood",{kind:"water",depthFeet:1},[water]);
  // On to the next phase in which the vehicle has movement.
  await command("next");
  while(movementSchedule(f.car.system.speed)[saved.phase-1]<=0)await command("next");
  return {...f,stage:()=>command("continueSpecial",f.car,{tokenUuid:f.counter.uuid})};
}

test("a bootlegger whose second stage begins in water added since loses control there at its own speed, once",async()=>{
  const {car,stage}=await pendingSpecial("bootlegger",30,rect(0,0,800,1000));
  const report=await stage();
  assert.match(report,/^Car: reversal ends in a crash; 30 mph\. Car, Flood \(water\): in the water as this stage begins, so the vehicle loses control; control lost; no control die; crash table 1 at D7, 30 mph; next movement: /);
  assert.doesNotMatch(report,/D2 hazard|GM rules/);
  assert.equal(car.system.speed,30);assert.equal(car.system.turnState.special,null);assert.ok(car.system.turnState.crash);
  assert.equal(car.system.turnState.stopStamp,undefined);
  // A retry cannot apply it again: the maneuver is over and the crash is pending.
  const crash=JSON.stringify(car.system.turnState.crash);
  await assert.rejects(stage(),/No special maneuver is pending/);
  assert.equal(JSON.stringify(car.system.turnState.crash),crash);assert.equal(car.system.speed,30);
});

test("a T-stop over D3 that reaches water a quarter inch into its slide crashes at the speed it has there",async()=>{
  // Water up to y 325 px: reached after 0.25 in of the 0.75 in slide, so 15 - 5 = 10 mph.
  const {car,stage}=await pendingSpecial("tStop",35,rect(0,0,800,325));
  const tires=car.system.tires.map(tire=>tire.value);
  const report=await stage();
  assert.match(report,/^Car: sideways stop ends in a crash; 10 mph\. Car, Flood \(water\): reaches the water, so the vehicle loses control; control lost; no control die; crash table 1 at D4, 10 mph; next movement: /);
  assert.match(report,/Car, Flood \(water\): 1 ft of water \(limit 1\.5 ft\)/);
  assert.doesNotMatch(report,/D2 hazard/);
  assert.equal(car.system.speed,10);assert.equal(car.system.turnState.special,null);assert.ok(car.system.turnState.crash);
  // The T-stop's crash modifier (+2 at 35 mph) is the one its failed control roll uses.
  assert.equal(car.system.turnState.crash.total,6);
  assert.equal(car.system.turnState.stopStamp,undefined);assert.deepEqual(car.system.tires.map(tire=>tire.value),tires);
  await assert.rejects(stage(),/No special maneuver is pending/);
  assert.equal(car.system.speed,10);
});

test("a T-stop of D3 or less carries on through water added since, with the usual water hazard",async()=>{
  // Water up to y 340 px, reached 0.1 in into the slide.
  const {car,stage}=await pendingSpecial("tStop",30,rect(0,0,800,340));
  const report=await stage();
  assert.doesNotMatch(report,/loses control/);
  assert.match(report,/Car, Flood \(water\): D2 hazard/);
  assert.equal(car.system.turnState.special,null);
});

test("debris on the bootlegger's second stage that already cost control leaves the water after it untouched",async()=>{
  // The debris (up to y 370 px) is reached before the water (up to y 300 px).
  const {car,stage}=await pendingSpecial("bootlegger",30,rect(0,0,800,300));
  terrainRegion("Junk",{kind:"debris"},[rect(0,0,800,370)]);
  car.system.handling=-6;
  const report=await stage();
  assert.match(report,/Car, Junk \(debris\): D1 hazard; handling -6; 1d6 3, control target 4, lost; next movement: /);
  assert.match(report,/Car, Flood \(water\): also touched after loss of control at Junk; not applied/);
  assert.doesNotMatch(report,/loses control/);
  assert.equal(car.system.speed,30);assert.equal((report.match(/next movement/g)??[]).length,1);
});

test("a bootlegger's second stage that loses control to anything else keeps the speed it began with (Classic p. 13)",async()=>{
  const f=await moving({speed:30});
  await f.move({kind:"bootlegger",angle:15});
  await command("next");await command("next");
  // Debris across the stage: its D1 hazard at 30 mph with handling -6 is lost on the fixture's roll of 3.
  terrainRegion("Junk",{kind:"debris"},[rect(0,0,800,370)]);
  f.car.system.handling=-6;
  const report=await command("continueSpecial",f.car,{tokenUuid:f.counter.uuid});
  assert.match(report,/^Car: reversal ends in a crash; 30 mph\./);
  assert.match(report,/Car, Junk \(debris\): D1 hazard; handling -6; 1d6 3, control target 4, lost; next movement: /);
  assert.equal(f.car.system.speed,30);assert.ok(f.car.system.turnState.crash);assert.equal(f.car.system.turnState.stopStamp,undefined);
});

test("a bootlegger's second stage that keeps control stops as before",async()=>{
  const f=await moving({speed:30});
  await f.move({kind:"bootlegger",angle:15});
  await command("next");await command("next");
  const report=await command("continueSpecial",f.car,{tokenUuid:f.counter.uuid});
  assert.match(report,/^Car: reversal complete; 0 mph\./);
  assert.equal(f.car.system.speed,0);assert.equal(f.car.system.turnState.special,null);assert.equal(typeof f.car.system.turnState.stopStamp,"number");
});

test("the water at a point is every water Region containing it",async()=>{
  const {waterAtPoint}=await import("../module/rules/terrain-scene.mjs");
  const square=(id,kind,depthFeet,x,y)=>({id,name:id,kind,depthFeet,points:[{x,y},{x:x+1,y},{x:x+1,y:y+1},{x,y:y+1}]});
  const regions=[square("pond","water",1,0,0),square("deep","water",2,0.5,0),square("mud","offroad",undefined,0,0)];
  assert.deepEqual(waterAtPoint(regions,{x:0.75,y:0.5}).map(region=>region.id),["pond","deep"]);
  assert.deepEqual(waterAtPoint(regions,{x:0.25,y:0.5}).map(region=>region.id),["pond"]);
  assert.deepEqual(waterAtPoint(regions,{x:3,y:3}),[]);
  assert.throws(()=>waterAtPoint(null,{x:0,y:0}),RangeError);
});

test("the dry cells of a field are the quarter-inch cells with no part in water",async()=>{
  const {dryCells,counterPoint}=await Promise.all([import("../module/rules/terrain-scene.mjs"),import("../module/rules/geometry.mjs")]).then(([scene,geometry])=>({...scene,...geometry}));
  const box=(id,kind,x,y,w,h)=>({id,name:id,kind,depthFeet:1,points:[{x,y},{x:x+w,y},{x:x+w,y:y+h},{x,y:y+h}]});
  const field={x:1,y:1,rotation:0},shape={length:1,width:0.5};
  // Water over the south half (y 1-1.5): the two northern rows of cells stay dry.
  const cells=dryCells([box("pond","water",0,1,2,1)],field,shape);
  assert.equal(cells.length,4);
  for(const cell of cells) {
    assert.equal(cell.length,0.25);assert.equal(cell.width,0.25);
    assert.ok(counterPoint(field,cell.forward,cell.right).y<1);
  }
  // Water only touching the field's edge leaves every cell dry; water reaching into a cell makes it wet.
  assert.equal(dryCells([box("pond","water",0,1.5,2,1)],field,shape).length,8);
  assert.equal(dryCells([box("pond","water",0,1.45,2,1)],field,shape).length,6);
  assert.equal(dryCells([box("mud","offroad",0,0,2,2)],field,shape).length,8);
});

test("a field is submerged only when every cell's corners and centre lie in water",async()=>{
  const {waterSubmerges}=await import("../module/rules/terrain-scene.mjs");
  const box=(id,kind,x,y,w,h)=>({id,name:id,kind,depthFeet:1,points:[{x,y},{x:x+w,y},{x:x+w,y:y+h},{x,y:y+h}]});
  const field={x:1,y:1,rotation:0},shape={length:1,width:0.5};
  assert.equal(waterSubmerges([box("pond","water",0,0,2,2)],field,shape),true);
  // Exactly the field's area, or two touching Regions, still submerge it.
  assert.equal(waterSubmerges([box("pond","water",0.75,0.5,0.5,1)],field,shape),true);
  assert.equal(waterSubmerges([box("west","water",0.75,0.5,0.25,1),box("east","water",1,0.5,0.25,1)],field,shape),true);
  // A thin strip along the centre line touches every cell but submerges none.
  assert.equal(waterSubmerges([box("rill","water",0.95,0,0.1,2)],field,shape),false);
  assert.equal(waterSubmerges([box("west","water",0.75,0.5,0.25,1)],field,shape),false);
  assert.equal(waterSubmerges([box("mud","offroad",0,0,2,2)],field,shape),false);
  // Turned a quarter: the field lies across, x 0.5-1.5.
  assert.equal(waterSubmerges([box("strip","water",0.5,0.75,1,0.5)],{...field,rotation:90},shape),true);
});

// Water on off-road ground (Sacha, 2026-12-24: "both apply"): the water adds no maneuver penalty of its own, but the
// off-road +D1, handling difference and wear still count.
test("a maneuver in water on off-road ground takes the off-road level and nothing for the water, and wear still runs",async()=>{
  const results=[];
  for(const water of [false,true]) {
    resetGameplay();
    const pilot=driver("Pilot"),car=vehicle("Car",pilot);game.actors.push(pilot,car);car.system.speed=30;car.system.design.suspension="heavy";
    await command("conditions",car,{surface:"offroad",weather:"dry",bank:"flat"});
    assert.equal(car.system.handlingClass,0);
    const counter=token(car,150,500,0);canvas.scene=scene;
    terrainRegion("Field",{kind:"offroad"},[rect(0,0,600,800)]);
    if(water)terrainRegion("Creek",{kind:"water",depthFeet:1},[AROUND]);
    assert.match(await command("start"),/Car, off-road wear: 2d6 6: no damage\./);
    // A D1 bend at handling 0: D1 off-road makes it D2 either way.
    const report=await command("move",car,{kind:"bend",angle:15,distance:1,tokenUuid:counter.uuid,phase:phaseKey(saved)});
    assert.match(report,/handling -2; no control roll required/,`water ${water}: ${report}`);
    assert.equal(car.system.handling,-2);assert.equal(car.system.conditions.surface,"offroad");
    results.push(car.system.handling);
  }
  assert.equal(results[0],results[1]);
});
test("a T-stop final stage that would have stopped the car but reaches water keeps neither its stop nor its speed change (pre-review)",async()=>{
  // 35 mph: the first stage leaves 15 mph and the second 5 mph; the third, next turn, would end the slide.
  const {car,stage}=await pendingSpecial("tStop",35,rect(3000,0,10,10));
  await stage();assert.equal(car.system.speed,5);
  const before={stopStamp:car.system.turnState.stopStamp??null,speedChangedTurn:car.system.turnState.speedChangedTurn??null};
  saved.turn+=1;saved.phase=1;
  terrainRegion("Pond",{kind:"water",depthFeet:1},[rect(0,0,800,1000)]);
  const report=await stage();
  assert.match(report,/^Car: sideways stop ends in a crash; 5 mph\. Car, Pond \(water\): in the water as this stage begins, so the vehicle loses control; control lost; no control die; crash table 1 at D4, 5 mph; /);
  assert.equal(car.system.speed,5);assert.ok(car.system.turnState.crash);
  assert.equal(car.system.turnState.stopStamp??null,before.stopStamp);assert.equal(car.system.turnState.speedChangedTurn??null,before.speedChangedTurn);
  assert.equal(car.system.turnState.stoppedTurn??false,false);
});

test("the water loss uses the difficulty the maneuver was begun at, not its base difficulty (#284 review)",async()=>{
  // A bootlegger begun in light rain is D7 + 1; that is the difficulty saved with it and used at the water.
  const f=await moving({speed:30});
  f.car.system.conditions={...f.car.system.conditions,weather:"lightRain"};
  await f.move({kind:"bootlegger",angle:15});
  assert.equal(f.car.system.turnState.special.difficulty,7);assert.equal(f.car.system.turnState.special.controlDifficulty,8);
  terrainRegion("Flood",{kind:"water",depthFeet:1},[rect(0,0,800,1000)]);
  await command("next");
  while(movementSchedule(f.car.system.speed)[saved.phase-1]<=0)await command("next");
  const report=await command("continueSpecial",f.car,{tokenUuid:f.counter.uuid});
  assert.match(report,/in the water as this stage begins, so the vehicle loses control; control lost; no control die; crash table 1 at D8, 30 mph/);
});
