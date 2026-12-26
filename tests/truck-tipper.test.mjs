// SPDX-License-Identifier: GPL-3.0-only
// Ten-wheel truck tipping bed in play (issue #28; Compendium 1990 p. 61):
// seven turns to raise, five to lower, controls in the cab and on either side
// of the bed, loose cargo spilling from 2s to completely empty at 10s, and
// obstacle counter placement behind the truck (#593).
import test,{after} from "node:test";
import assert from "node:assert/strict";
import {BODIES} from "../module/rules/construction.mjs";
import {truckCabRow} from "../module/rules/oversized.mjs";
import {TRUCK_FACINGS} from "../module/rules/armor-locations.mjs";
import {TIPPER_MAX,TIPPER_RAISE_TURNS,TIPPER_LOWER_TURNS,TIPPER_SPILL_START_TURNS,TIPPER_EMPTY_TURNS,advanceTipperTurn,besideTipperBed,readTipper,tipperCommand,tipperTurnsLeft} from "../module/rules/tipping-bed.mjs";
import {execute,designFor} from "../module/services/gameplay.mjs";
import {resetGameplay,driver,vehicle,token,command,scene,saved,owner,phases} from "./support/gameplay-fixture.mjs";

BODIES.cabOverEngine=truckCabRow("cabOverEngine");
after(()=>{delete BODIES.cabOverEngine;});

const crate=(name,spaces,weight=50)=>({name,type:"component",system:{kind:"carriedGear",location:"cargo",spaces,weight,cost:10,quantity:1,durability:{value:4,max:4}}});
const rearGun=()=>({name:"Bed MG",type:"weapon",system:{kind:"projectile",location:"rear",mount:"rear",weight:150,cost:1000,spaces:1,quantity:1,durability:{value:3,max:3},ammunition:{value:20,max:20},toHit:7,damage:"1d6"}});

async function dumper({loads=[["Gravel A",5],["Gravel B",5],["Gravel C",5],["Gravel D",5]],bed="tipper",speed=0,withGun=false,bystander=false}={}) {
  resetGameplay();canvas.scene=scene;
  const trucker=driver("Trucker"),truck=vehicle("Dumper",trucker);
  Object.assign(truck.system.design,{body:"cabOverEngine",bed,plant:"truckRegular",tire:"standard",wheels:10});
  const unarmored=bed==="tipper"?["topBack"]:[];
  truck.system.armor=Object.fromEntries(TRUCK_FACINGS.map(place=>[place,unarmored.includes(place)?{value:0,max:0,metal:0,metalMax:0}:{value:10,max:10,metal:0,metalMax:0}]));
  game.actors.push(trucker,truck);
  const truckToken=token(truck,1000,1000,0);truckToken.height=1.5;truckToken.width=0.5;
  for(const [name,spaces,weight=50] of loads)await truck.createEmbeddedDocuments("Item",[crate(name,spaces,weight)]);
  if(withGun)await truck.createEmbeddedDocuments("Item",[rearGun()]);
  let walker=null,walkerToken=null;
  if(bystander) {
    walker=driver("Loader");walker.system.onFoot=true;walker.system.seatedVehicle="";
    game.actors.push(walker);
    // Truck center (1000, 1000) -> 10", 10", facing north (rotation 0).
    // Length 1.5" (y from 9.25" to 10.75"), cab front third is y 9.25..9.75", bed rear 2/3 is y 9.75..10.75".
    // Right side of bed: x = 10.25 + 0.125 = 10.375" (1037.5 px), y = 10.25" (1025 px).
    walkerToken=token(walker,1037.5,1025,0);walkerToken.width=0.25;walkerToken.height=0.25;
  }
  await command("build",truck);await command("start");
  truck.system.speed=speed;
  return {trucker,truck,truckToken,walker,walkerToken};
}

const dropped=record=>record.items.contents.filter(item=>item.system.dropped).map(item=>item.name);

test("pure rules: 7 turns to raise, 5 turns to lower, 2s to start spilling and empty at 10s",()=>{
  assert.equal(TIPPER_RAISE_TURNS,7);
  assert.equal(TIPPER_LOWER_TURNS,5);
  assert.equal(TIPPER_SPILL_START_TURNS,2);
  assert.equal(TIPPER_EMPTY_TURNS,10);

  let state=tipperCommand(null,"raise");
  assert.equal(tipperTurnsLeft(state),7);
  const cargo=[{id:"a",spaces:5},{id:"b",spaces:5},{id:"c",spaces:5},{id:"d",spaces:5}];
  let remaining=[...cargo];
  const history=[];
  for(let turn=1;turn<=10;turn++) {
    const step=advanceTipperTurn(state,remaining);
    state=step.next;
    remaining=remaining.filter(row=>!step.fallen.includes(row.id));
    history.push({turn,pos:step.position,mode:step.mode,started:step.startedSpill,fallen:step.fallen,emptied:step.emptied,top:step.reachedTop});
  }
  // Turn 1: 1/7 raised, no spill.
  assert.equal(history[0].pos,5);assert.equal(history[0].started,false);assert.deepEqual(history[0].fallen,[]);
  // Turn 2: 2/7 raised, spill starts (2 seconds elevated), nothing dropped yet.
  assert.equal(history[1].pos,10);assert.equal(history[1].started,true);assert.deepEqual(history[1].fallen,[]);
  // Turn 7: reaches full height (35/35) and becomes idle.
  assert.equal(history[6].pos,TIPPER_MAX);assert.equal(history[6].top,true);assert.equal(history[6].mode,"idle");
  // Turn 10: completely empty!
  assert.equal(history[9].emptied,true);
  assert.deepEqual(remaining,[]);

  // Idle and empty at full height produces no further change.
  assert.equal(advanceTipperTurn(state,[]).changed,false);

  // Lowering from full height takes exactly 5 turns and resets to null.
  state=tipperCommand(state,"lower");
  assert.equal(tipperTurnsLeft(state),5);
  for(let turn=1;turn<=4;turn++) {
    const step=advanceTipperTurn(state,[]);
    assert.equal(step.reachedBottom,false);
    state=step.next;
  }
  const bottom=advanceTipperTurn(state,[]);
  assert.equal(bottom.reachedBottom,true);
  assert.equal(bottom.next,null);
});

test("pure rules: reversing partway keeps proportional height and pauses spilling below 2s",()=>{
  let state=tipperCommand(null,"raise");
  // Raise 3 turns (position 15, spilling=true, spillSteps=1).
  for(let i=0;i<3;i++)state=advanceTipperTurn(state,[{id:"big",spaces:20}]).next;
  assert.equal(state.position,15);assert.equal(state.spilling,true);assert.equal(state.spillSteps,1);
  // Stop and lower 1 turn -> position 8 (< 10), spillSteps does not advance.
  state=tipperCommand(state,"lower");
  const down=advanceTipperTurn(state,[{id:"big",spaces:20}]);
  assert.equal(down.position,8);assert.equal(down.next.spillSteps,1);
  // Two more turns lowering brings it to flat (8 -> 1 -> 0).
  state=advanceTipperTurn(down.next,[{id:"big",spaces:20}]).next;
  assert.equal(state.position,1);
  const flat=advanceTipperTurn(state,[{id:"big",spaces:20}]);
  assert.equal(flat.reachedBottom,true);assert.equal(flat.next,null);
});

test("pure rules: bed-side reach accepts left and right of the bed and rejects cab or far squares",()=>{
  const vehiclePose={x:10,y:10,rotation:0};
  // Bed is y 9.75..10.75", width 0.5" (x 9.75..10.25").
  assert.equal(besideTipperBed({x:10.375,y:10.25},vehiclePose,"right"),true);
  assert.equal(besideTipperBed({x:9.625,y:10.25},vehiclePose,"left"),true);
  // Wrong side.
  assert.equal(besideTipperBed({x:10.375,y:10.25},vehiclePose,"left"),false);
  // Beside the front of the cab (y = 9.375, well ahead of cab/bed join at 9.75 - 0.125 = 9.625).
  assert.equal(besideTipperBed({x:10.375,y:9.375},vehiclePose,"right"),false);
  // Too far away from the side.
  assert.equal(besideTipperBed({x:10.75,y:10.25},vehiclePose,"right"),false);
});

test("in play: cab controls raise while moving, dump loose cargo without dropping bed weapons, place obstacles and lower in 5 turns",async()=>{
  const {trucker,truck}=await dumper({speed:20,withGun:true});
  await command("skipMovement",truck);
  const startReport=await command("tipBed",truck,{mode:"raise",person:trucker.id});
  assert.match(startReport,/starts raising the tipping bed from the cab \(firing action; 7 turns to full height/);
  // Firing action spent for this turn.
  await assert.rejects(command("tipBed",truck,{mode:"stop",person:trucker.id}),/already used this turn's firing action/);

  // Advance 10 full turns (5 phases per turn, skipping movement each phase).
  const turnReports=[];
  for(let turn=1;turn<=10;turn++) {
    let report="";
    for(let p=0;p<5;p++) {
      if(!(turn===1&&p===0))await command("skipMovement",truck);
      report=await command("next");
    }
    turnReports.push(report);
  }
  assert.match(turnReports[1],/2 seconds elevated: loose load starts to spill out/);
  assert.match(turnReports[6],/tipping bed reaches full height/);
  assert.match(turnReports[9],/dumped cargo:.*\(bed empty\)/);
  assert.deepEqual(dropped(truck),["Gravel A","Gravel B","Gravel C","Gravel D"]);
  // Fixed weapon on the tipping bed is untouched!
  const gun=truck.items.find(item=>item.name==="Bed MG");
  assert.equal(Boolean(gun.system.dropped),false);
  // Dumped cargo obstacle Regions were placed on the scene (#593).
  const obstacles=scene.regions.filter(region=>region.flags?.["ballistic-asphalt"]?.terrain?.kind==="obstacle"&&region.name.startsWith("Dumped cargo from Dumper"));
  assert.ok(obstacles.length>=1,"at least one dumped cargo obstacle Region was placed");

  // Lowering takes 5 turns and returns to null.
  await command("skipMovement",truck);
  const lowerReport=await command("tipBed",truck,{mode:"lower",person:trucker.id});
  assert.match(lowerReport,/starts lowering the tipping bed from the cab \(firing action; 5 turns to flat/);
  let finalReport="";
  for(let turn=1;turn<=5;turn++) {
    for(let p=0;p<5;p++) {
      if(!(turn===1&&p===0))await command("skipMovement",truck);
      finalReport=await command("next");
    }
  }
  assert.match(finalReport,/tipping bed is fully lowered/);
  assert.equal(truck.system.turnState.tipper,null);
});

test("in play: external bed-side controls work for a standing pedestrian beside a stationary truck and refuse moving, prone or out-of-reach operators",async()=>{
  const {truck,truckToken,walker,walkerToken}=await dumper({speed:0,bystander:true});
  await command("finishPedestrianMove",walker);
  // Moving truck refuses bed-side controls (once movement is complete).
  truck.system.speed=10;
  await command("skipMovement",truck);
  await assert.rejects(command("tipBed",walker,{targetUuid:truckToken.uuid,mode:"raise"}),/stationary on the ground/);
  truck.system.speed=0;

  // Prone pedestrian refused.
  walker.system.pedestrian={...(walker.system.pedestrian??{}),prone:true};
  await assert.rejects(command("tipBed",walker,{targetUuid:truckToken.uuid,mode:"raise"}),/Stand up/);
  walker.system.pedestrian.prone=false;

  // Elevated climber refused even when horizontally adjacent to the bed.
  walker.system.pedestrian={...(walker.system.pedestrian??{}),climb:{encounter:saved.id,kind:"ladder",label:"Tower",feet:10,height:20,base:0}};
  await assert.rejects(command("tipBed",walker,{targetUuid:truckToken.uuid,mode:"raise"}),/off the ground|climb|Reach/i);
  delete walker.system.pedestrian.climb;

  // Standing beside the cab front (too far forward) refused.
  walkerToken.y=937.5;
  await assert.rejects(command("tipBed",walker,{targetUuid:truckToken.uuid,mode:"raise"}),/Stand in an adjacent square beside the left or right side of the tipping bed/);

  // Standing beside the right side of the bed succeeds, even when the pedestrian's owner does not own the truck!
  walkerToken.y=1025;
  truck.testUserPermission=user=>user.isGM;
  const report=await execute({action:"tipBed",actorUuid:walker.uuid,payload:{phase:`${saved.id}:${saved.turn}:${saved.phase}`,targetUuid:truckToken.uuid,mode:"raise"}},owner);
  assert.match(report,/Loader starts raising the tipping bed at the right bed control/);
  assert.equal(truck.system.turnState.tipper.mode,"raising");
});

test("in play: non-tipper beds are refused and failed vehicle write restores the firing action",async()=>{
  const {trucker,truck}=await dumper({bed:"box"});
  await assert.rejects(command("tipBed",truck,{mode:"raise",person:trucker.id}),/no tipping bed/);

  const second=await dumper({bed:"tipper"});
  const orig=second.truck.update.bind(second.truck);
  second.truck.update=async()=>undefined;
  await assert.rejects(command("tipBed",second.truck,{mode:"raise",person:second.trucker.id}),/tipping bed change was not saved/);
  assert.equal(second.trucker.system.lastFired,"","firing action was restored on failed vehicle write");
  second.truck.update=orig;
});

test("malformed tipping bed state throws on read",()=>{
  assert.throws(()=>readTipper({position:99,mode:"idle"}),/Tipping bed position/);
  assert.throws(()=>readTipper({position:0,mode:"bogus"}),/tipping bed mode/);
  assert.throws(()=>readTipper("bad"),/malformed/);
  assert.throws(()=>readTipper({position:10,mode:"idle",bedIds:[123]}),/cargo list is malformed/);
});

test("in play: dumping a heavy load refreshes topSpeed and excludes cab overflow cargo",async()=>{
  // 7 crates of 5 spaces (30 in tipping bed + 5 overflow in cab), 600 lb each in the bed (3,600 lb dumped).
  const loads=[["Bed 1",5,600],["Bed 2",5,600],["Bed 3",5,600],["Bed 4",5,600],["Bed 5",5,600],["Bed 6",5,600],["Cab Kit",5,100]];
  const {trucker,truck}=await dumper({loads,speed:0});
  const speedBefore=truck.system.topSpeed;
  assert.equal(speedBefore,designFor(truck).topSpeed);
  await command("tipBed",truck,{mode:"raise",person:trucker.id});
  for(let turn=1;turn<=10;turn++) {
    for(let p=0;p<5;p++)await command("next");
  }
  assert.deepEqual(dropped(truck),["Bed 1","Bed 2","Bed 3","Bed 4","Bed 5","Bed 6"]);
  assert.equal(Boolean(truck.items.find(item=>item.name==="Cab Kit").system.dropped),false,"cab overflow cargo stays aboard");
  assert.equal(truck.system.topSpeed,designFor(truck).topSpeed,"persisted topSpeed refreshed after dumping load");
  assert.ok(truck.system.topSpeed>speedBefore,`topSpeed rose from ${speedBefore} to ${truck.system.topSpeed}`);
});

test("in play: cab controls refuse unconscious, stunned or busy cab crew",async()=>{
  const {trucker,truck}=await dumper({speed:0});
  trucker.system.health={value:1,max:3};
  await assert.rejects(command("tipBed",truck,{mode:"raise",person:trucker.id}),/cannot act/);
  trucker.system.health={value:3,max:3};

  trucker.system.personalEffects={...trucker.system.personalEffects,stunned:5};
  await assert.rejects(command("tipBed",truck,{mode:"raise",person:trucker.id}),/cannot act/);
  trucker.system.personalEffects={...trucker.system.personalEffects,stunned:0};

  trucker.system.boarding={encounter:saved.id,kind:"exit",until:10};
  await assert.rejects(command("tipBed",truck,{mode:"raise",person:trucker.id}),/busy with a door or seat action/);
  trucker.system.boarding=null;
});
