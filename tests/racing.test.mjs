// SPDX-License-Identifier: GPL-3.0-only
// Pit stops, pit crews and race awards (issue #28; Dueltrack 1986 pp. 29-30).
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,driver,vehicle,token,command,phases,scene} from "./support/gameplay-fixture.mjs";
import {fundsBalance} from "../module/rules/funds-ledger.mjs";
import {pitView,pitCrewCost,pitCrewOf,pitSecondsLeft,pitStopPlan,pitStopSeconds,raceAward,racePrizes,refuelSeconds,seasonPoints,taskSaving,tireChangeCrew,tireChangeSeconds} from "../module/rules/racing.mjs";
beforeEach(resetGameplay);

const allow=(...ids)=>{const get=game.settings.get;game.settings.get=(scope,key)=>key.startsWith("publication-")?ids.includes(key.slice(12)):get(scope,key);};
const DUELTRACK="dueltrack-1986";
function dice(script) {
  const BaseRoll=Roll,queues=Object.fromEntries(Object.entries(script).map(([formula,values])=>[formula,[...values]]));
  globalThis.Roll=class extends BaseRoll{async evaluate(){await super.evaluate();const next=queues[this.formula]?.shift();if(next!==undefined){this.total=next;this.dice=[{results:[{result:next,active:true}]}];}return this;}};
}

test("refuelling and tire changes take the printed times",()=>{
  // The page's own examples: 8 and 15 gallons take the minimum, 20 take 7 seconds, 45 take 15.
  assert.deepEqual([8,15,18,20,45].map(refuelSeconds),[6,6,6,7,15]);
  assert.deepEqual([1,2,3,4].map(tireChangeSeconds),[8,8,12,12]);
  assert.deepEqual([1,2,4].map(tireChangeCrew),[2,3,5]);
  assert.deepEqual([[4,0],[5,0],[6,0],[4,1],[5,1],[1,2],[3,3]].map(([roll,bonus])=>taskSaving(roll,bonus)),[0,1,2,1,2,0,2]);
});

test("a full crew works every task at once; a short one works them in turn",()=>{
  // Fuel and two tires need 1 + 3 hands.
  const full=pitStopPlan({gallons:27,tires:2,crew:[0,1,2,0]});
  assert.equal(full.together,true);assert.equal(full.crewNeeded,4);
  // The best mechanic is on the jack, so both tires roll with +2; the next best takes the fuel.
  assert.deepEqual(full.tasks,[{kind:"tire",stage:0,seconds:8,bonus:2},{kind:"tire",stage:0,seconds:8,bonus:2},{kind:"refuel",stage:0,seconds:9,bonus:1}]);
  // The page's example: refuel 9 less 1, a tire 8 less 2, a tire 8 less 0: the stop takes 8 seconds.
  assert.equal(pitStopSeconds([{kind:"refuel",stage:0,seconds:9,bonus:0},{kind:"tire",stage:0,seconds:8,bonus:1},{kind:"tire",stage:0,seconds:8,bonus:2}],[5,5,1]).seconds,8);
  // Three hands: the fuel first, then both tires.
  const short=pitStopPlan({gallons:27,tires:2,crew:[0,0,0]});
  assert.equal(short.together,false);
  assert.deepEqual(short.tasks.map(task=>[task.kind,task.stage,task.seconds]),[["refuel",0,9],["tire",1,8],["tire",1,8]]);
  assert.equal(pitStopSeconds(short.tasks,[1,1,1]).seconds,17);
  // Two hands change four tires one at a time.
  assert.deepEqual(pitStopPlan({tires:4,crew:[0,0]}).tasks.map(task=>[task.stage,task.seconds]),[[0,8],[1,8],[2,8],[3,8]]);
  assert.deepEqual(pitStopPlan({tires:4,crew:[0,0,0,0,0]}).tasks.map(task=>[task.stage,task.seconds]),[[0,12],[0,12],[0,12],[0,12]]);
  assert.throws(()=>pitStopPlan({tires:1,crew:[3]}),/at least two crew/);
  assert.throws(()=>pitStopPlan({gallons:5,crew:[]}),/needs a pit crew/);
  assert.throws(()=>pitStopPlan({crew:[0]}),/Choose fuel/);
  assert.throws(()=>pitStopSeconds(short.tasks,[1]),/one die for each/);
});

test("crew costs, the stop's clock, prizes and awards",()=>{
  assert.deepEqual([0,1,2,3].map(bonus=>pitCrewCost(bonus)),[500,2500,5000,12500]);
  assert.equal(pitCrewCost(1,3),7500);
  assert.deepEqual(pitCrewOf({pitCrew:[{mechanic:2},{mechanic:0}]}),[2,0]);assert.deepEqual(pitCrewOf({}),[]);
  assert.throws(()=>pitCrewOf({pitCrew:[{mechanic:9}]}),/cannot be read/);
  assert.equal(pitSecondsLeft({encounter:"e",until:9},{encounter:"e",turn:4}),5);
  assert.equal(pitSecondsLeft({encounter:"e",until:9},{encounter:"e",turn:9}),0);
  assert.equal(pitSecondsLeft({encounter:"x",until:9},{encounter:"e",turn:4}),0);
  // $200,000 of cars: $20,000, $10,000 and $5,000.
  assert.deepEqual(racePrizes(200000),[20000,10000,5000]);
  assert.deepEqual(raceAward("first",{totalValue:200000,gasEvent:true}),{prize:20000,prestige:4,driver:3,general:3});
  assert.deepEqual(raceAward("second",{totalValue:200000}),{prize:10000,prestige:2,driver:1,general:2});
  assert.deepEqual(raceAward("third",{totalValue:200000}),{prize:5000,prestige:1,driver:1,general:2});
  assert.deepEqual(raceAward("running"),{prize:0,prestige:1,driver:1,general:2});
  assert.deepEqual(raceAward("out",{escapedFire:true}),{prize:0,prestige:1,driver:0,general:0});
  assert.deepEqual([1,2,6,7].map(seasonPoints),[9,6,1,0]);
});

const part=async(car,name,system)=>{await car.createEmbeddedDocuments("Item",[{name,type:"component",system:{quantity:1,...system}}]);return car.items.at(-1);};
// A car with a combustion engine, a 20-gallon tank holding 2 gallons, and $20,000 of service funds.
async function raceCar({funds=20000}={}) {
  const person=driver("Driver"),car=vehicle("Race car",person);game.actors.push(person,car);
  person.system.onFoot=false;person.system.seatedVehicle=car.uuid;car.system.ignition={running:true,operation:{}};
  Object.assign(car.system,{acceleration:10,topSpeed:100,speed:0});
  await part(car,"Engine",{kind:"plant",location:"frontPlant",durability:{value:14,max:14},gas:{engine:"gas250",mods:[],faults:[]}});
  const tank=await part(car,"Fuel tank",{kind:"fuelTank",location:"equipment",durability:{value:8,max:8},gas:{tank:"armored",gallons:20,fuel:2,breached:false}});
  car.system.initialized=true;car.system.service={funds,minutes:0,log:[],salvaged:[],replacements:[]};
  car.system.tires=["Front left","Front right","Back left","Back right"].map(label=>({label,corner:label,value:9,max:9,missing:false,wheelLost:false}));
  token(car,400,400,0);canvas.scene=scene;
  return {person,car,tank};
}

test("a pit crew is hired for the event and dismissed after it",async()=>{
  const {car}=await raceCar();
  await assert.rejects(command("pitCrew",car,{operation:"hire",count:2}),/Dueltrack/);
  allow(DUELTRACK);
  assert.match(await command("pitCrew",car,{operation:"hire",count:3}),/hired 3 pit crew members, no Mechanic bonus for one event, \$1500\. The crew is now 3 strong/);
  assert.match(await command("pitCrew",car,{operation:"hire",count:1,mechanic:2}),/1 pit crew member, Mechanic \+2 for one event, \$5000/);
  assert.equal(fundsBalance(car.system.service),13500);
  assert.deepEqual(pitCrewOf(car.system.service),[0,0,0,2]);
  await assert.rejects(command("pitCrew",car,{operation:"hire",count:2,mechanic:3}),/requires \$25000/);
  // A crew aboard can be let go even once the publication is hidden again.
  allow();
  await assert.rejects(command("pitCrew",car,{operation:"hire",count:1}),/Dueltrack/);
  assert.match(await command("pitCrew",car,{operation:"dismiss"}),/the pit crew \(4\) is dismissed/);
  assert.deepEqual(pitCrewOf(car.system.service),[]);
  await assert.rejects(command("pitCrew",car,{operation:"dismiss"}),/no pit crew/);
});

test("a pit stop fills the tank, fits new tires, charges for them and holds the car for its seconds",async()=>{
  allow(DUELTRACK);
  const {car,tank}=await raceCar();
  car.system.service.pitCrew=[{mechanic:1},{mechanic:0},{mechanic:0},{mechanic:0}];
  car.system.tires[0].value=1;car.system.tires[1].value=0;
  const full=car.system.tires[2].max;
  await command("start");
  // Still rolling at 10 mph, in a phase that speed does not move in.
  await phases(1);car.system.speed=10;
  await assert.rejects(command("pitStop",car,{fuel:"fill",tires:[0,1]}),/Stop in the pit before the crew can work/);
  car.system.speed=0;
  // Two tires at +1 (dice 4 and 5: 1 and 2 seconds saved), then the fuel (18 gallons, 6 seconds; die 6: 2 saved).
  // Flames that scorched the old tires leave with them; the ones on another tire stay.
  const chance=tire=>({tire,modifier:12,expires:9});car.system.tires[0].burning=true;
  car.system.turnState.tireFireEffects=[chance(0),chance(2),chance(1)];
  dice({"1d6":[4,5,6]});
  const funds=fundsBalance(car.system.service);
  const report=await command("pitStop",car,{fuel:"fill",tires:[0,1]});
  assert.match(report,/pit stop, 18 gallons of fuel; new tires: .*4 crew members working at once/);
  assert.match(report,/The stop takes 7 seconds/);
  assert.equal(tank.system.gas.fuel,20);
  assert.deepEqual([car.system.tires[0].value,car.system.tires[1].value],[full,full]);
  assert.equal(car.system.tires[0].burning,false);assert.deepEqual(car.system.turnState.tireFireEffects,[chance(2)]);
  car.system.turnState.tireFireEffects=[];
  // 18 gallons at $40, and two tires at the design's own price.
  const paid=funds-fundsBalance(car.system.service);
  assert.equal(paid>720,true);assert.equal((paid-720)%2,0);
  const entry=car.system.service.log.at(-1);
  assert.deepEqual([entry.operation,entry.seconds,entry.dice,entry.crew],["pitStop",7,[4,5,6],4]);
  // The crew is still working: the car cannot pull away, and cannot stop again.
  await assert.rejects(command("speed",car,{speed:10}),/pit crew is still working: 7 more turns/);
  await assert.rejects(command("pitStop",car,{tires:[2]}),/still working/);
  await phases(35);
  assert.match(await command("speed",car,{speed:5}),/speed 5 mph/);
});

test("a pit stop is refused without a crew, without money, or for fuel on an electric car",async()=>{
  allow(DUELTRACK);
  const {car}=await raceCar({funds:10});
  const other=driver("Other"),electric=vehicle("Electric car",other);game.actors.push(other,electric);
  other.system.onFoot=false;other.system.seatedVehicle=electric.uuid;token(electric,800,400,0);
  electric.system.service={funds:5000,minutes:0,log:[],salvaged:[],replacements:[],pitCrew:[{mechanic:0},{mechanic:0}]};
  await command("start");
  await assert.rejects(command("pitStop",car,{fuel:"fill"}),/needs a pit crew/);
  car.system.service.pitCrew=[{mechanic:0}];
  await assert.rejects(command("pitStop",car,{tires:[0]}),/at least two crew/);
  await assert.rejects(command("pitStop",car,{fuel:"fill"}),/require \$720/);
  await assert.rejects(command("pitStop",car,{}),/Choose fuel/);
  await assert.rejects(command("pitStop",electric,{fuel:"fill"}),/Only a combustion-engined vehicle takes on fuel in the pit/);
  await assert.rejects(command("pitStop",car,{tires:"0,"}),/Choose tire positions by number/);
});

test("the GM records a race result: prize, prestige and skill points in one entry",async()=>{
  const person=driver("Racer");game.actors.push(person);
  person.system.campaign={general:0,months:0,prestige:1,skillPoints:[],skills:[],log:[],funds:100};
  await assert.rejects(command("raceAward",person,{finish:"first",totalValue:200000}),/Dueltrack/);
  allow(DUELTRACK);
  const before=fundsBalance(person.system.campaign);
  assert.match(await command("raceAward",person,{finish:"first",totalValue:200000,gasEvent:true}),/Racer: first place\. Prize \$20000; prestige \+4; 3 toward the Driving skill; 3 general skill points\./);
  assert.equal(fundsBalance(person.system.campaign),before+20000);
  assert.equal(person.system.campaign.prestige,5);assert.equal(person.system.campaign.general,3);
  assert.deepEqual(person.system.campaign.skillPoints,[{key:"driving",points:3}]);
  const entry=person.system.campaign.log.at(-1);
  assert.deepEqual([entry.action,entry.kind,entry.amount,entry.skill,entry.note],["raceAward","first place",20000,"driving","prestige +4; 3 toward Driving; 3 general points"]);
  assert.match(await command("raceAward",person,{finish:"out",escapedFire:true}),/out of the race\. Prize \$0; prestige \+1; 0 toward the Driving skill; 0 general skill points/);
  assert.equal(person.system.campaign.prestige,6);
  await assert.rejects(command("raceAward",person,{finish:"fourth"}),/finish/);
});

test("the sheet's pit view: hidden without the publication, a crew's summary, and when a stop can be taken",async()=>{
  const {car}=await raceCar();
  assert.equal(pitView(car.system,car.items.contents),null);
  const idle=pitView(car.system,car.items.contents,{allowed:true});
  assert.deepEqual([idle.crewText,idle.cost,idle.inPlay,idle.canStop,idle.gas,idle.tires.length],["none hired",500,false,false,true,4]);
  car.system.service.pitCrew=[{mechanic:2},{mechanic:0},{mechanic:1},{mechanic:1}];car.system.tires[3].wheelLost=true;car.system.tires[2].missing=true;
  const state={active:true,id:"duel",turn:4};
  const ready=pitView(car.system,car.items.contents,{allowed:true,state});
  assert.equal(ready.crewText,"4 aboard (2 at Mechanic +1, 1 at Mechanic +2)");
  assert.deepEqual([ready.inPlay,ready.canStop,ready.left],[true,true,0]);
  assert.deepEqual(ready.tires.map(tire=>[tire.label,tire.disabled]),[["Front left (9/9)",false],["Front right (9/9)",false],["Back left (missing)",false],["Back right (9/9)",true]]);
  // A crew stays visible with the publication hidden, but no stop is offered; nor while one is under way or moving.
  assert.deepEqual([pitView(car.system,car.items.contents,{state}).canStop,pitView(car.system,car.items.contents,{state}).allowed],[false,false]);
  car.system.turnState.pit={encounter:"duel",until:9};
  assert.deepEqual([pitView(car.system,car.items.contents,{allowed:true,state}).left,pitView(car.system,car.items.contents,{allowed:true,state}).canStop],[5,false]);
  car.system.turnState.pit=null;car.system.speed=10;
  assert.equal(pitView(car.system,car.items.contents,{allowed:true,state}).canStop,false);
  car.system.service.pitCrew=[{mechanic:7}];
  assert.deepEqual(pitView(car.system,car.items.contents,{allowed:true,state}),{error:"The saved pit crew cannot be read; the GM must review it.",inPlay:true});
  // An electric car takes no fuel.
  const person=driver("Other"),electric=vehicle("Electric car",person);
  assert.equal(pitView(electric.system,electric.items.contents,{allowed:true}).gas,false);
});
