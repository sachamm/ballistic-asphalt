// SPDX-License-Identifier: GPL-3.0-only
// Falls and drops over an edge in play under the optional rule set from Uncle Albert's Catalog From Hell, pp. 150-152
// (#37). Classic's fall table and edge drops stay the default; a fall keeps the rules it began under.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {catalogAltitude,catalogFall,catalogLanding,isCatalogFall,readCatalogFlight} from "../module/rules/catalog-airborne.mjs";
import {readAirborne} from "../module/rules/airborne.mjs";
import {edgeFallsAt} from "../module/rules/catalog-flight.mjs";
import {positionsOverEdges,readEdgeWheels,traceWheelPositions} from "../module/rules/edges.mjs";
import {splitTravel} from "../module/rules/fall-contact.mjs";
import {airborneSummary} from "../module/sheets/airborne-status.mjs";
import {edgeWheelsSummary} from "../module/sheets/edge-status.mjs";
import {resetGameplay,driver,vehicle,token,command,scene,saved,Collection,RegionDocument,mergePath} from "./support/gameplay-fixture.mjs";

const CATALOG="catalog-from-hell-1992",CARS=["front-left","front-right","rear-left","rear-right"],at={turn:1,phase:1};
let walls=0;
beforeEach(()=>{resetGameplay();walls=0;scene.walls=new Collection();});
const rules=({allowed=true,on=true}={})=>{const get=game.settings.get;game.settings.get=(scope,key)=>key===`publication-${CATALOG}`?allowed:key==="catalogJumps"?on:get(scope,key);};
function edgeWall(c,{dir=2,height=1,levels=[]}={}) {
  const source={_id:`w${++walls}`,c,dir,levels,move:0,sight:0,light:0,sound:0,flags:{"ballistic-asphalt":{edge:height}}};
  scene.walls.push({id:source._id,toObject:()=>structuredClone(source)});
}
// A 1" by 0.5" counter centred at (0.25", 8.5") facing north (or where `y` puts its top edge, in pixels).
async function rig({body="midsize",corners=CARS,speed=40,handling=3,y=800}={}) {
  const pilot=driver("Pilot"),car=vehicle("Drop",pilot);
  car.system.design={...car.system.design,body,wheels:corners.length};
  car.system.tires=corners.map((corner,index)=>({label:`Tire ${index+1}`,corner,value:9,max:9,missing:false,wheelLost:false}));
  game.actors.push(pilot,car);const counter=token(car,0,y,0);canvas.scene=scene;await command("start");
  Object.assign(car.system,{speed,handling});
  return {car,counter};
}
const move=(counter,extra={})=>({tokenUuid:counter.uuid,kind:"straight",distance:1,...extra});
// Each roll shows the next scripted total; the formulas asked for are kept.
function scriptDice(values) {
  const formulas=[],queue=[...values];
  globalThis.Roll=class{constructor(formula){this.formula=formula;formulas.push(formula);}async evaluate(){if(!queue.length)throw Error(`Unscripted roll ${this.formula}`);const value=queue.shift();this.total=value;const count=Number(/^(\d+)d6/.exec(this.formula)?.[1]??1),each=Math.floor(value/count);this.dice=[{results:Array.from({length:count},(_,index)=>({result:each+(index<value-each*count?1:0),active:true}))}];return this;}};
  return {formulas,remaining:()=>queue.length};
}
const pose=y=>({x:0.25,y,rotation:0});


test("a fall record follows the page's worked fall: a quarter inch a phase, and a quarter more after every third",()=>{
  const record=catalogFall({speed:50,at,height:2.25});
  assert.deepEqual(record,{kind:"fall",rules:CATALOG,angle:0,launchSpeed:50,speed:50,climb:0,drop:2.25,phases:6,downward:0.5,takeoff:at,expectedLanding:{turn:2,phase:1}});
  // Its height above the ground it lands on while it moves in each phase: it drops after each phase's movement.
  assert.deepEqual(Array.from({length:7},(_,stamp)=>catalogAltitude(record,stamp)),[2.25,2,1.75,1.5,1,0.5,0]);
  assert.equal(catalogAltitude(record,0,true),2);
  // A fall that ends between two phases' heights comes down in the phase that reaches the ground.
  assert.deepEqual([catalogFall({speed:50,at,height:0.25}).phases,catalogFall({speed:50,at,height:1}).phases,catalogFall({speed:50,at,height:4.5}).phases],[1,4,9]);
  assert.equal(catalogFall({speed:50,at,height:4.5}).downward,0.75);
  // Level at the start, nose down 15 degrees after every third phase: half an inch a phase is 20 mph, 10 on the wheels.
  assert.deepEqual(catalogLanding(record),{pitch:-15,slope:0,on:"wheels",difference:15,difficulty:3,collisionSpeed:10,dice:{count:1,modifier:-2}});
  // At 10 mph or less it noses down at once; with no speed it does not turn, and it still falls.
  assert.equal(catalogLanding(catalogFall({speed:10,at,height:2.25})).pitch,-30);
  assert.deepEqual([catalogFall({speed:0,at,height:2.25}).speed,catalogLanding(catalogFall({speed:0,at,height:2.25})).pitch],[0,0]);
  assert.equal(catalogFall({speed:-30,at,height:1}).speed,30);
  assert.throws(()=>catalogFall({speed:50,at,height:0}),/more than 0/);assert.throws(()=>catalogFall({speed:50,at,height:101}),/Fall height/);
});

test("a saved fall is admitted only as these rules wrote it",()=>{
  const record={...catalogFall({speed:50,at,height:2.25,edges:["w1"]}),id:"f1",counter:"Scene.s.Token.t"};
  assert.equal(readAirborne(record),record);assert.equal(isCatalogFall(record),true);assert.deepEqual(record.edges,["w1"]);
  assert.throws(()=>readAirborne({...record,phases:5}),/unsupported/);
  assert.throws(()=>readAirborne({...record,edges:[]}),/unsupported/);
  assert.throws(()=>readAirborne({...record,extra:1}),/unsupported/);
  // Classic never saves a fall as a flight.
  const {rules:_,...unmarked}=record;assert.throws(()=>readAirborne(unmarked),/unsupported/);
  assert.throws(()=>readCatalogFlight({...record,angle:30}),/unsupported/);
  assert.match(airborneSummary(record),/^Falling 2\.25" under the Catalog from Hell rules: left its support at 50 mph in turn 1, phase 1\. It comes down at the end of turn 2, phase 1/);
});

test("the edge rule counts wheel positions: a car falls with its third, a trike with its second, a cycle with both",()=>{
  const edge={id:"e",height:1,a:{x:-1,y:7.5},b:{x:2,y:7.5},normal:{x:0,y:-1}};
  const car={length:1,width:0.5,family:"car",edges:[edge],fallsAt:edgeFallsAt("car")};
  assert.deepEqual([edgeFallsAt("car"),edgeFallsAt("trike"),edgeFallsAt("cycle")],[3,2,2]);
  // Square on: both front positions go off together and it drives on; the rear pair then takes it over.
  const first=traceWheelPositions({...car,poses:[pose(8.5),pose(7.5)]});
  assert.deepEqual([first.off,first.went.map(entry=>entry.corner),first.fall],[{"front-left":"e","front-right":"e"},["front-left","front-right"],null]);
  const second=traceWheelPositions({...car,poses:[pose(7.5),pose(7.25),pose(6.5)],off:first.off});
  assert.deepEqual([second.went,second.fall],[[],{index:2,edges:["e"]}]);
  // One long move over it: the front pair are hazards, the fall comes at the step the rear pair cross.
  const whole=traceWheelPositions({...car,poses:[pose(8.5),pose(7.75),pose(6.75)]});
  assert.deepEqual([whole.went.length,whole.fall.index],[2,2]);
  // At an angle the positions go one at a time: the third takes it over, after two hazards.
  const slanted={id:"s",height:1,a:{x:-1,y:7.2},b:{x:2,y:8.2},normal:{x:1/Math.hypot(1,3),y:-3/Math.hypot(1,3)}};
  const steps=Array.from({length:13},(_,index)=>pose(8.5-index*0.125)),angled=traceWheelPositions({...car,edges:[slanted],poses:steps});
  assert.deepEqual([angled.went.map(entry=>entry.corner),Object.keys(angled.fall?angled.off:{}).length],[["front-right","front-left"],3]);
  // Backing off the edge brings them back.
  const back=traceWheelPositions({...car,poses:[pose(7.5),pose(8.5)],off:first.off});
  assert.deepEqual([back.off,back.returned,back.fall],[{},["front-left","front-right"],null]);
  // A trike's single front wheel is one hazard; its second position takes it over. A cycle's front wheel is none.
  const trike=traceWheelPositions({...car,family:"trike",fallsAt:2,poses:[pose(8.5),pose(7.5),pose(6.5)]});
  assert.deepEqual([trike.went.map(entry=>entry.corner),trike.fall.index],[["front"],2]);
  const cycle=traceWheelPositions({...car,family:"cycle",fallsAt:2,poses:[pose(8.5),pose(7.5)]});
  assert.deepEqual([cycle.off,cycle.fall],[{front:"e"},null]);
  // One stuck on the edge with three positions off goes over at the end of a move that leaves them there.
  const stuck={"front-left":"e","front-right":"e","rear-left":"e"};
  assert.deepEqual(traceWheelPositions({...car,poses:[pose(7.4),pose(7.3)],off:stuck}).fall,{index:1,edges:["e"]});
  // What a move not yet made will meet: on the ground to the edge, then level with it for the rest of the move.
  const split=splitTravel({path:[pose(7.5),pose(7.25),pose(6.5)],support:{...car,reversed:false,off:first.off},stamp:0,allowance:1,distance:1,length:1,width:0.5});
  assert.deepEqual([split.ground.length,split.air.length,split.fall.dropFeet,split.fall.feetAt(0),split.fall.feetAt(1)],[3,1,15,15,15]);
  assert.deepEqual(readEdgeWheels({scene:"s",off:[{corner:"front",edge:"e"}],stuck:true}),{scene:"s",off:[{corner:"front",edge:"e"}],stuck:true});
  assert.throws(()=>readEdgeWheels({scene:"s",off:[]}),/unsupported/);assert.equal(readEdgeWheels(null),null);
  assert.match(edgeWheelsSummary({scene:"s",off:[{corner:"front-left",edge:"e"}]}),/front-left \(Wall e\)\. It goes over once more than half/);
});

test("in play a car takes a D6 hazard for each front position, drives on, and goes over with the rear pair",async()=>{
  rules();const {car,counter}=await rig();edgeWall([-100,750,200,750],{height:1});
  const dice=scriptDice([4]);
  const first=await command("move",car,move(counter));
  assert.match(first,/front-left wheel position over edge Wall w1; front-right wheel position over edge Wall w1; D6 hazard for the front-left wheel position: handling -3; no control roll required; D6 hazard for the front-right wheel position: handling -6; 1d6 4, control target 4, retained; 2 of 4 wheel positions off the edge/);
  assert.deepEqual(car.system.turnState.edgeWheels,{scene:"scene",off:[{corner:"front-left",edge:"w1"},{corner:"front-right",edge:"w1"}]});
  // No handling class penalty under this rule, and no Classic corner record or fall.
  assert.deepEqual([car.system.handlingClass,car.system.turnState.edgeCorner??null,car.system.turnState.falling??null,car.system.turnState.airborne??null],[3,null,null,null]);
  assert.equal(dice.remaining(),0);
  await command("next");
  const second=await command("move",car,move(counter));
  assert.match(second,/more than half its wheel positions are off the edge \(Wall w1, 1"\): it goes over and falls 1" under the Catalog from Hell \(1992\) rules, coming down at the end of turn 1, phase 5/);
  const fall=car.system.turnState.airborne;
  assert.deepEqual([fall.kind,fall.rules,fall.drop,fall.phases,fall.edges,fall.counter,fall.takeoff],["fall",CATALOG,1,4,["w1"],counter.uuid,{turn:1,phase:2}]);
  assert.deepEqual([car.system.turnState.edgeWheels??null,car.system.turnState.falling??null],[null,null]);
  // It cannot change speed or maneuver, and the landing waits for the phase it comes down in.
  await assert.rejects(command("speed",car,{change:-5}),/airborne|flight|in the air/i);
  await assert.rejects(command("fallImpact",car,{fall:fall.id,landingSlope:"0"}),/still in flight: it comes down at the end of turn 1, phase 5/);
  await command("next");assert.match(await command("move",car,move(counter)),/falling, 7\.5 ft above the ground it will land on after this phase's drop/);
  await command("next");await command("next");
  assert.match(await command("move",car,move(counter)),/the fall comes down at the end of this phase/);
  await assert.rejects(command("fallImpact",car,{fall:"another",landingSlope:"0"}),/already landed or been replaced/);
  scriptDice([5,1,2,3,6]);
  const landing=await command("fallImpact",car,{fall:fall.id,landingSlope:"0"});
  assert.match(landing,/lands its 1" fall under the Catalog from Hell \(1992\) rules, falling 0\.5" a phase, pitched 15 degrees down onto level ground \(15 degrees apart\): on its wheels; landing collision at 10 mph: 1d6-2 \[5\] = 5, x0\.67 for its weight = 3/);
  assert.match(landing,/landing hazard D3: /);
  assert.equal(car.system.turnState.airborne??null,null);
  assert.equal(saved.pending.filter(hit=>hit.cause==="fall").reduce((sum,hit)=>sum+hit.amount,0),3);
  // Resolving again finds nothing to land.
  await assert.rejects(command("fallImpact",car,{fall:fall.id,landingSlope:"0"}),/No fall is recorded|record the takeoff or the fall first/);
});

test("with the rule set off, or the book not allowed, an edge drop is Classic's",async()=>{
  for(const world of [{on:false},{allowed:false}]) {
    resetGameplay();walls=0;scene.walls=new Collection();rules(world);
    const {car,counter}=await rig();edgeWall([-100,750,200,750],{height:0.5});
    assert.match(await command("move",car,move(counter)),/went over the edge front end first/);
    assert.equal(car.system.turnState.falling.kind,"fall");assert.equal(car.system.turnState.airborne??null,null);
  }
});

test("a corner or a fall recorded under Classic finishes under Classic after the rule set is switched on",async()=>{
  const {car,counter}=await rig();edgeWall([-100,750,20,750]);
  scriptDice([6,6,6]);
  assert.match(await command("move",car,move(counter)),/front-left corner over edge Wall w1/);
  assert.equal(car.system.turnState.edgeCorner.corner,"front-left");
  rules();await command("next");
  // Still the single-corner rule: backing is not needed, it drives on with its corner record and no wheel record.
  await command("move",car,move(counter));
  assert.equal(car.system.turnState.edgeWheels??null,null);
  // A fall recorded before the switch keeps Classic's table and its own impact.
  resetGameplay();walls=0;scene.walls=new Collection();
  const second=await rig();
  await command("fallStart",second.car,{height:1});
  assert.equal(second.car.system.turnState.falling.kind,"fall");
  rules();
  await assert.rejects(command("fallImpact",second.car,{fall:second.car.system.turnState.falling.id}),/still falling: it lands in turn/);
  // And one recorded now is a Catalog fall, which the fall controls land.
  await assert.rejects(command("fallStart",second.car,{height:1}),/already recorded/);
});

test("the GM records a fall under the rule set; it lands by either control, once",async()=>{
  rules();const {car,counter}=await rig({speed:50});
  await assert.rejects(command("fallStart",car,{height:0}),/more than 0/);
  const report=await command("fallStart",car,{height:0.25});
  assert.match(report,/Drop: falls 0\.25" under the Catalog from Hell \(1992\) rules, coming down at the end of turn 1, phase 1, after its movement in that phase, at 0\.25" a phase\. Until the GM resolves the landing/);
  const fall=car.system.turnState.airborne;assert.deepEqual([fall.kind,fall.counter,fall.edges],["fall",counter.uuid,undefined]);
  await assert.rejects(command("fallStart",car,{height:1}),/already in the air/);
  await assert.rejects(command("jumpTakeoff",car,{angle:30}),/already in flight/);
  await assert.rejects(command("jumpLanding",car,{landingSlope:"0",flight:fall.id}),/still in flight/);
  await command("move",car,move(counter));
  scriptDice([6]);
  // A quarter inch a phase is 10 mph, nothing on the wheels: no damage, and a D1 hazard.
  const landing=await command("jumpLanding",car,{landingSlope:"0",flight:fall.id});
  assert.match(landing,/lands its 0\.25" fall .* pitched level onto level ground \(0 degrees apart\): on its wheels; landing collision at 0 mph: no damage; .*landing hazard D1/);
  assert.equal(car.system.turnState.airborne??null,null);
});

test("at 2.5 mph a vehicle that would go over has an even chance of stopping, stuck on the edge",async()=>{
  rules();
  // Its rear wheels a tenth of an inch short of the edge, the front pair already off.
  const {car,counter}=await rig({speed:2.5,y:660});edgeWall([-100,750,200,750],{height:1});
  car.system.turnState.edgeWheels={scene:"scene",off:[{corner:"front-left",edge:"w1"},{corner:"front-right",edge:"w1"}]};
  let report,turns=0;
  scriptDice([3]);
  // 2.5 mph moves a quarter inch in one phase of the turn.
  for(;turns<6;turns++){try{report=await command("move",car,move(counter,{distance:0.25}));break;}catch(error){if(!/movement/i.test(error.message))throw error;await command("skipMovement",car).catch(()=>{});await command("next");}}
  assert.match(report,/more than half its wheel positions are off the edge at 2\.5 mph: 1d6 3, it stops, stuck on the edge \(1-3\); its speed is 0\. A collision with a vehicle or fixed object knocks it over/);
  assert.match(edgeWheelsSummary(car.system.turnState.edgeWheels),/vehicle or fixed object/);
  assert.deepEqual([car.system.speed,car.system.turnState.edgeWheels.stuck,car.system.turnState.edgeWheels.off.length,car.system.turnState.airborne??null],[0,true,4,null]);
});

test("a fall that lands with a wheel still behind the edge it left stays there, and that edge is ignored until it is clear",async()=>{
  rules();const {car,counter}=await rig();edgeWall([-100,720,200,820],{height:0.25});
  scriptDice([6,6,6,6]);
  // The front pair cross the slanting edge on the first move; then the rear right wheel, and it goes over.
  assert.match(await command("move",car,move(counter)),/2 of 4 wheel positions off the edge/);
  await command("next");
  assert.match(await command("move",car,move(counter,{distance:0.375})),/it goes over and falls 0\.25"/);
  const fall=car.system.turnState.airborne;assert.deepEqual(fall.edges,["w1"]);
  await command("skipMovement",car);await command("next");
  const landing=await command("fallImpact",car,{fall:fall.id,landingSlope:"0"});
  assert.match(landing,/part of it is still over the edge it fell from \(Wall w1\)\. It stays where it landed, and that edge is ignored until it has driven clear of it/);
  assert.deepEqual([car.system.turnState.edgesBehind,car.system.turnState.airborne??null],[["w1"],null]);
  // Driving on does not take it over that edge again.
  const on=await command("move",car,move(counter));
  assert.match(on,/clear of the edge it fell from \(Wall w1\)/);
  assert.deepEqual([car.system.turnState.airborne??null,car.system.turnState.edgeWheels??null],[null,null]);
});

test("a vehicle stuck on the edge: backing off drops the mark, and a fall the GM records ends its wheel record",async()=>{
  rules();
  const {car,counter}=await rig({speed:-10,y:600});edgeWall([-100,750,200,750],{height:0.25});
  car.system.turnState.edgeWheels={scene:"scene",off:CARS.map(corner=>({corner,edge:"w1"})),stuck:true};
  // Backing three quarters of an inch brings the rear pair back: two positions off, no longer stuck, nothing unsaved.
  let report;
  for(let turns=0;turns<6;turns++){try{report=await command("move",car,move(counter,{distance:0.75}));break;}catch(error){if(!/movement/i.test(error.message))throw error;await command("skipMovement",car).catch(()=>{});await command("next");}}
  assert.match(report,/rear-left wheel position back over ground; rear-right wheel position back over ground; 2 of 4 wheel positions off the edge/);assert.doesNotMatch(report,/not saved/);
  assert.deepEqual(car.system.turnState.edgeWheels,{scene:"scene",off:[{corner:"front-left",edge:"w1"},{corner:"front-right",edge:"w1"}]});
  // The GM clears a record left by a counter moved by hand.
  assert.match(await command("edgeCornerClear",car),/no wheel position is recorded over an edge any more/);
  assert.equal(car.system.turnState.edgeWheels??null,null);
  // A manual fall still works for an exceptional drop from the same edge.
  car.system.speed=0;car.system.turnState.edgeWheels={scene:"scene",off:CARS.map(corner=>({corner,edge:"w1"})),stuck:true};
  await command("fallStart",car,{height:0.25});
  assert.deepEqual([car.system.turnState.airborne.edges,car.system.turnState.edgeWheels??null],[["w1"],null]);
  await command("next");scriptDice([6,6]);
  await command("fallImpact",car,{fall:car.system.turnState.airborne.id,landingSlope:"0"});
  assert.deepEqual([car.system.turnState.airborne??null,car.system.turnState.edgeWheels??null],[null,null]);
});

test("one that stops on a slanting edge records the wheel positions off where its move ended",()=>{
  const slanted={id:"s",height:1,a:{x:-1,y:7.2},b:{x:2,y:8.2},normal:{x:1/Math.hypot(1,3),y:-3/Math.hypot(1,3)}};
  const input={length:1,width:0.5,family:"car",edges:[slanted],fallsAt:3,off:{"front-left":"s","front-right":"s"},poses:[pose(7.25),pose(7.1),pose(7)]};
  // Rear right crosses on the first step (the fall), rear left on the second.
  assert.deepEqual([traceWheelPositions(input).fall.index,Object.keys(traceWheelPositions(input).off).length],[1,3]);
  const through=traceWheelPositions({...input,stop:false});
  assert.deepEqual([through.fall.index,Object.keys(through.off).length,through.went],[1,4,[]]);
});

// Phases pass, the GM waiving the movement, until the flight's landing phase is behind it.
async function untilDown(car) {
  const {expectedLanding:down}=car.system.turnState.airborne,due=(down.turn-1)*5+down.phase-1;
  while((saved.turn-1)*5+saved.phase-1<=due){await command("skipMovement",car).catch(()=>{});await command("next");}
}

test("a jump that lands on higher ground raises its counter's elevation, once",async()=>{
  rules();const {car,counter}=await rig({speed:120});
  scene.levels.set("deck",{name:"Upper deck",elevation:{bottom:30}});
  await command("jumpTakeoff",car,{angle:45,drop:-2});
  const flight=car.system.turnState.airborne.id;await untilDown(car);
  scriptDice([6,6,6,6,6,6,6,6]);
  const update=car.update.bind(car);
  car.update=async()=>{throw new Error("refused");};
  await assert.rejects(command("jumpLanding",car,{landingSlope:"0",flight}),/flight record could not be removed/);
  assert.deepEqual([counter.level,counter.elevation,car.system.turnState.airborne.id],["defaultLevel0000",0,flight]);
  car.update=update;
  const landing=await command("jumpLanding",car,{landingSlope:"0",flight});
  assert.match(landing,/its counter is raised from 0 ft to 30 ft elevation, the ground it landed on/);assert.doesNotMatch(landing,/the GM raises/);
  assert.deepEqual([counter.elevation,car.system.turnState.airborne??null],[30,null]);
  assert.equal(counter.level,"deck");
  assert.match(landing,/on level Upper deck/);
});

test("only the arrival level's edge catches wheels as the vehicle lands",async()=>{
  rules();const {car,counter}=await rig({speed:40,y:700});
  scene.levels.set("deck",{elevation:{bottom:30}});scene.levels.set("middle",{elevation:{bottom:20}});
  counter.level="deck";counter.elevation=30;
  for(const level of ["deck","middle"])edgeWall([-100,750,200,750],{levels:[level]});
  await command("fallStart",car,{height:0.25});
  const fall=car.system.turnState.airborne.id;await untilDown(car);
  scriptDice([6,6,6]);
  await command("fallImpact",car,{fall,landingSlope:"0"});
  assert.deepEqual([counter.level,counter.elevation],["middle",26.25]);
  assert.deepEqual(car.system.turnState.edgeWheels.off,[{corner:"front-left",edge:"w2"},{corner:"front-right",edge:"w2"}]);
});

test("landing askew and keeping control ends the skid: it travels the way its counter points",async()=>{
  rules();const {car}=await rig({speed:50});
  await command("fallStart",car,{height:0.25});
  const fall=car.system.turnState.airborne.id;await untilDown(car);
  car.system.turnState.crash={kind:"skid",total:0,notBefore:0,distance:0.25,deceleration:0,tireDamage:"0",firePenalty:-1,followup:0,travelHeading:45,direction:1};
  scriptDice([6,6,6]);
  const landing=await command("fallImpact",car,{fall,landingSlope:"0"});
  // D1 for a quarter inch a phase, D3 for landing askew.
  assert.match(landing,/landing hazard D4 \(D3 of it for landing askew\): .*it kept control, so it now travels the way its counter points: the skid or spin that carried it is over/);
  assert.deepEqual([car.system.turnState.crash??null,car.system.turnState.airborne??null],[null,null]);
});

test("a landing with an edge under the counter: fewer than half its wheel positions over it are recorded, more than half take it over",async()=>{
  rules();
  // It comes down with its front pair past an edge that runs under its middle.
  const first=await rig({speed:40,y:700});edgeWall([-100,750,200,750],{height:1});
  await command("fallStart",first.car,{height:0.25});
  let fall=first.car.system.turnState.airborne.id;await untilDown(first.car);
  scriptDice([6,6,6]);
  assert.match(await command("fallImpact",first.car,{fall,landingSlope:"0"}),/it came down with wheel positions over an edge: front-left \(Wall w1\), front-right \(Wall w1\); 2 of 4 off, and it goes over once more than half are/);
  assert.deepEqual([first.car.system.turnState.edgeWheels,first.car.system.turnState.airborne??null],[{scene:"scene",off:[{corner:"front-left",edge:"w1"},{corner:"front-right",edge:"w1"}]},null]);
  // On a slanting edge with three positions past it, it goes straight over: a new fall from that edge.
  resetGameplay();walls=0;scene.walls=new Collection();rules();
  const second=await rig({speed:40,y:660});edgeWall([-100,720,200,820],{height:1});
  await command("fallStart",second.car,{height:0.25});
  fall=second.car.system.turnState.airborne.id;await untilDown(second.car);
  scriptDice([6,6,6]);
  const landing=await command("fallImpact",second.car,{fall,landingSlope:"0"});
  assert.match(landing,/it came down with wheel positions over an edge: front-left \(Wall w1\), front-right \(Wall w1\), rear-right \(Wall w1\); more than half its wheel positions are off the edge \(Wall w1, 1"\): it goes over and falls 1"/);
  const next=second.car.system.turnState.airborne;
  assert.deepEqual([next.kind,next.drop,next.edges,next.takeoff,second.car.system.turnState.edgeWheels??null],["fall",1,["w1"],{turn:saved.turn,phase:saved.phase},null]);
});

test("landing askew and losing control keeps the crash that carried it, also when the new one is milder",async()=>{
  rules();const {car}=await rig({speed:50,handling:-6});
  await command("fallStart",car,{height:0.25});
  const fall=car.system.turnState.airborne.id;await untilDown(car);
  car.system.turnState.crash={kind:"skid",total:99,notBefore:0,distance:0.25,deceleration:0,tireDamage:"0",firePenalty:-1,followup:0,travelHeading:45,direction:1};
  // The control roll fails; the crash rolled is milder than the one under way.
  scriptDice([1,2,2,2]);
  const landing=await command("fallImpact",car,{fall,landingSlope:"0"});
  assert.match(landing,/skid retained over/);assert.doesNotMatch(landing,/it kept control/);
  assert.equal(car.system.turnState.crash?.total,99);
});

test("wheels over an edge at a landing are judged by what lies between them, not by an edge's whole line",()=>{
  const wall=(id,a,b,normal)=>({id,height:1,a,b,normal});
  const wheels=(x,y)=>({"rear-left":{x:x-0.2,y:y-0.2},"rear-right":{x:x+0.2,y:y-0.2},"front-left":{x:x-0.2,y:y+0.2},"front-right":{x:x+0.2,y:y+0.2}});
  // The inner corner of a pit (its west and north rims): one wheel in the pit is one wheel off, not three.
  const pit=[wall("west",{x:1,y:1},{x:1,y:3},{x:1,y:0}),wall("north",{x:1,y:1},{x:3,y:1},{x:0,y:1})];
  assert.deepEqual(positionsOverEdges(pit,wheels(1.03,1.01)).map(entry=>entry.corner),["front-right"]);
  // The outer corner of a ledge (its east and south rims): three wheels hang over it, the far one included.
  const ledge=[wall("east",{x:1,y:0},{x:1,y:1},{x:1,y:0}),wall("south",{x:0,y:1},{x:1,y:1},{x:0,y:1})];
  assert.deepEqual(positionsOverEdges(ledge,wheels(1.03,1.01)),[{corner:"rear-right",edge:"east"},{corner:"front-left",edge:"south"},{corner:"front-right",edge:"east"}]);
  // Past the end of an edge, on the same ground as the rest: nothing is off.
  assert.deepEqual(positionsOverEdges([wall("east",{x:1,y:0},{x:1,y:0.5},{x:1,y:0})],wheels(1,1)),[]);
  // Square across one long edge: the two beyond it.
  assert.deepEqual(positionsOverEdges([wall("east",{x:1,y:-5},{x:1,y:5},{x:1,y:0})],wheels(1,1)).map(entry=>entry.corner),["rear-right","front-right"]);
  // Wholly beyond an edge, or wholly before it: no edge is under it.
  assert.deepEqual(positionsOverEdges([wall("east",{x:1,y:-5},{x:1,y:5},{x:1,y:0})],wheels(3,1)),[]);
});

// Catalog p. 150 (#610). A stopped vehicle may be either participant.
function stuck(car,edge="w1") {
  car.system.turnState.edgeWheels={scene:"scene",off:CARS.map(corner=>({corner,edge})),stuck:true};
}
async function collisionPair({side=false}={}) {
  rules();edgeWall([-100,800,300,800],{height:2.25});
  const p=driver("A pilot"),q=driver("B pilot"),a=vehicle("A",p),b=vehicle("B",q);
  game.actors.push(p,q,a,b);
  const source=token(a,0,800,0),target=token(b,side?50:0,side?800:700,0);
  canvas.scene=scene;await command("start");
  a.system.speed=40;b.system.speed=0;a.system.handling=b.system.handling=6;
  stuck(b);
  return {a,b,source,target,hit:()=>command("collision",a,{tokenUuid:source.uuid,targetUuid:target.uuid,type:"auto",sideA:"auto",sideB:"auto"})};
}

test("a rear-end knocks the stuck target over once, at its new speed and in the same write",async()=>{
  const {b,target,hit}=await collisionPair(),update=b.update.bind(b),writes=[];
  b.update=async patch=>{if("system.speed" in patch||patch["system.turnState.airborne"])writes.push(patch);return update(patch);};
  const report=await hit(),turn=b.system.turnState,fall=readCatalogFlight(turn.airborne);
  assert.match(report,/collision knocks B off the edge.*falls 2\.25"/);
  assert.ok(b.system.speed>0);
  assert.deepEqual([fall.kind,fall.launchSpeed,fall.counter,fall.takeoff,fall.edges],["fall",b.system.speed,target.uuid,at,["w1"]]);
  assert.equal(turn.edgeWheels,null);assert.equal(writes.length,1);
  assert.equal(writes[0]["system.speed"],b.system.speed);
  await assert.rejects(hit(),/not a new collision/);
  assert.equal(writes.length,1);
});

test("a sideswipe knocks a stationary target straight down even without a speed change",async()=>{
  const {b,hit}=await collisionPair({side:true});
  await hit();
  assert.equal(b.system.turnState.airborne.launchSpeed,0);
  assert.equal(b.system.turnState.edgeWheels,null);
});

test("the moving participant saves its fall together with the end of its move",async()=>{
  const {a,b,hit,source}=await collisionPair();stuck(a);
  delete b.system.turnState.edgeWheels.stuck;
  await hit();
  const turn=a.system.turnState;
  assert.equal(turn.spent,1);assert.equal(turn.waivedMovement.distance,1);
  assert.equal(turn.airborne.counter,source.uuid);
  assert.ok(b.system.turnState.edgeWheels);assert.equal(b.system.turnState.airborne??null,null);
});

test("conflicting heights keep the record and report the specific problem",async()=>{
  const {b,hit}=await collisionPair();
  edgeWall([-100,790,300,790],{height:1});
  b.system.turnState.edgeWheels.off[0].edge="w2";
  assert.match(await hit(),/different heights.*GM checks the fall/);
  assert.ok(b.system.turnState.edgeWheels.stuck);assert.equal(b.system.turnState.airborne??null,null);
  assert.equal(saved.collisionContacts[0].status,"applied");
});

test("a cancelled fall write keeps the contact interrupted so the damage will not repeat",async()=>{
  const {b,hit}=await collisionPair({side:true}),update=b.update.bind(b);
  b.update=patch=>patch["system.turnState.airborne"]?undefined:update(patch);
  await assert.rejects(hit(),/fall was not saved.*interrupted/);
  assert.equal(saved.collisionContacts[0].status,"applying");
  await assert.rejects(hit(),/Repeating it would apply effects twice/);
  assert.ok(b.system.turnState.edgeWheels.stuck);
});

for(const type of ["head-on","sideswipe"])test("a fixed-object "+type+" starts a confirmed fall even if the optional setting has changed",async()=>{
  rules({on:false});edgeWall([-100,900,300,900],{height:1.5});
  const {car,counter}=await rig();stuck(car);
  const wall=barrier(780);
  const report=await command("obstacleCollision",car,{tokenUuid:counter.uuid,regionId:wall.id,type,side:type==="head-on"?"auto":"right"});
  assert.match(report,/collision knocks Drop off the edge/);
  assert.doesNotMatch(report,/finishes the phase sliding/);
  const turn=car.system.turnState,fall=readCatalogFlight(turn.airborne);
  assert.deepEqual([turn.edgeWheels,fall.edges,fall.drop,fall.launchSpeed,car.system.speed],[null,["w1"],1.5,type==="head-on"?0:40,type==="head-on"?0:40]);
  assert.equal(saved.collisionContacts[0].status,"applied");
});

function barrier(y) {
  const wall=new RegionDocument();
  wall.name="Rail";wall.documentName="Region";wall.uuid="Scene.scene.Region."+wall.id;
  Object.assign(wall.source,{name:wall.name,shapes:[{type:"rectangle",x:0,y,width:80,height:20,anchorX:0,anchorY:0,rotation:0,gridBased:false,hole:false}],flags:{"ballistic-asphalt":{terrain:{kind:"crashBarrier",heightFeet:5}}}});
  scene.regions.push(wall);return wall;
}

test("an airborne rammer keeps its original flight while a stuck target starts a new fall",async()=>{
  const {a,b,source,target,hit}=await collisionPair();
  a.system.turnState.airborne={...catalogFall({at,height:1,speed:40,edges:["e"]}),id:"older",counter:source.uuid};
  await hit();
  assert.equal(a.system.turnState.airborne.id,"older");
  assert.equal(b.system.turnState.airborne.counter,target.uuid);
  assert.deepEqual(b.system.turnState.airborne.edges,["w1"]);
});

test("a missing edge never substitutes another Wall's height",async()=>{
  const {b,hit}=await collisionPair();stuck(b,"gone");
  assert.match(await hit(),/Wall gone is missing.*GM checks the fall/);
  assert.ok(b.system.turnState.edgeWheels.stuck);
  assert.equal(b.system.turnState.airborne??null,null);
});

test("driving into a barrier while stuck starts one fall and never repeats the low-speed edge check",async()=>{
  rules();edgeWall([-100,910,300,910],{height:2});
  const {car,counter}=await rig({speed:2.5});stuck(car);barrier(770);
  const report=await command("move",car,move(counter,{distance:0.25}));
  assert.match(report,/collision knocks Drop off the edge/);
  assert.doesNotMatch(report,/stuck on the edge|already recorded|collision tools/);
  assert.equal(car.system.turnState.airborne.drop,2);
  assert.equal(car.system.turnState.edgeWheels,null);
});

test("a double breach at a stuck edge saves the opening and starts a fall instead of driving farther",async()=>{
  rules();edgeWall([-100,910,300,910],{height:2});
  const {car,counter}=await rig({speed:40,handling:6});stuck(car);
  const wall=barrier(770);
  wall.source.flags["ballistic-asphalt"].terrain={kind:"fixedObstacle",wall:"heavy",dp:2,heightFeet:5};
  wall.update=async patch=>{for(const [key,value] of Object.entries(patch))mergePath(wall.source,key,value);return wall;};
  const report=await command("move",car,move(counter,{distance:0.25}));
  assert.match(report,/half-inch opening/);
  assert.match(report,/stays at contact.*collision knocks Drop off the edge/);
  assert.doesNotMatch(report,/continues .* through the opening|collision tools/);
  assert.equal(wall.source.flags["ballistic-asphalt"].terrain.breaches[0].width,50);
  assert.equal(car.system.turnState.airborne.drop,2);
  assert.equal(car.system.turnState.edgeWheels,null);
  assert.equal(counter.y,790);
});

test("both stuck participants fall, each with its own counter and drop height",async()=>{
  const {a,b,source,target,hit}=await collisionPair();
  edgeWall([-100,900,300,900],{height:1});stuck(a,"w2");
  // The basic fixture returns the same encounter ID for every no-argument call.
  let sequence=0;foundry.utils.randomID=()=>"record"+(++sequence);
  const report=await hit();
  assert.match(report,/knocks A off the edge.*knocks B off the edge/);
  const first=a.system.turnState.airborne,second=b.system.turnState.airborne;
  assert.deepEqual([first.counter,first.drop,second.counter,second.drop],[source.uuid,1,target.uuid,2.25]);
  assert.notEqual(first.id,second.id);
});

test("a failed second fall keeps the first and blocks another impact",async()=>{
  const {a,b,hit}=await collisionPair();stuck(a);
  const update=b.update.bind(b);
  b.update=patch=>patch["system.turnState.airborne"]?undefined:update(patch);
  await assert.rejects(hit(),/interrupted/);
  const first=a.system.turnState.airborne.id;
  assert.ok(first);assert.ok(b.system.turnState.edgeWheels.stuck);
  await assert.rejects(hit(),/Repeating it would apply effects twice/);
  assert.equal(a.system.turnState.airborne.id,first);
});

test("a wheel record from another scene cannot borrow the height of a local Wall",async()=>{
  const {b,hit}=await collisionPair();
  b.system.turnState.edgeWheels.scene="elsewhere";
  assert.match(await hit(),/another scene.*GM checks the fall/);
  assert.equal(b.system.turnState.airborne??null,null);
  assert.ok(b.system.turnState.edgeWheels.stuck);
});

test("a flight already in progress keeps its own landing information",async()=>{
  const {b,target,hit}=await collisionPair();
  stuck(b,"gone");
  b.system.turnState.airborne={...catalogFall({at,height:1,speed:0,edges:["e"]}),id:"older",counter:target.uuid};
  assert.match(await hit(),/flight is already recorded.*B is still in flight.*comes down/);
  assert.equal(b.system.turnState.airborne.id,"older");
});

test("a reversing rubble scrape starts a fall without reporting a slide or changing direction",async()=>{
  rules();edgeWall([-100,900,300,900],{height:1.5});
  const {car,counter}=await rig({speed:-10});stuck(car);
  const rubble=barrier(780);
  rubble.source.flags["ballistic-asphalt"].terrain={kind:"rubble"};
  const report=await command("rubbleCollision",car,{tokenUuid:counter.uuid,regionId:rubble.id,type:"sideswipe",side:"right"});
  assert.match(report,/stays at contact.*collision knocks Drop off the edge/);
  assert.doesNotMatch(report,/sliding along the rubble/);
  assert.equal(car.system.speed,-10);
  assert.equal(readCatalogFlight(car.system.turnState.airborne).launchSpeed,10);
});
