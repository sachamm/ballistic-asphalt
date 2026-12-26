// SPDX-License-Identifier: GPL-3.0-only
// Combustion engines and fuel tanks in play (Compendium 1990 pp. 32, 52, 83; issue #28, step 2).
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,driver,vehicle,token,command,phases,scene,saved} from "./support/gameplay-fixture.mjs";
import {fuelAvailable,gasEngineOf,motiveSupply,recordedHits,settleTank,tankState} from "../module/rules/gasoline.mjs";
import {beamPowerRefusal,beamPowerWorking,dependentDestructions} from "../module/rules/equipment.mjs";
import {fireEndTurn} from "../module/rules/combat.mjs";
import {interiorComponents} from "../module/rules/grenade-interior.mjs";
import {ITEM_STAT_FIELDS} from "../module/rules/record-locks.mjs";
beforeEach(resetGameplay);

// Dice by formula, taken in order; a formula with no value left uses the fixture's default.
function dice(script) {
  const BaseRoll=Roll,queues=Object.fromEntries(Object.entries(script).map(([formula,values])=>[formula,[...values]]));
  globalThis.Roll=class extends BaseRoll{async evaluate(){await super.evaluate();const next=queues[this.formula]?.shift();if(next!==undefined){this.total=next;this.dice=[{results:[{result:next,active:true}]}];}return this;}};
  return queues;
}
const part=async(car,name,system)=>{await car.createEmbeddedDocuments("Item",[{name,type:"component",system:{quantity:1,...system}}]);return car.items.at(-1);};
// A car with a 250 cubic inch engine (14 DP) and a 10-gallon armored tank (8 DP), full.
async function gasCar({tank="armored",gallons=10,fuel=gallons}={}) {
  const person=driver("Driver"),car=vehicle("Gas car",person);game.actors.push(person,car);
  person.system.onFoot=false;person.system.seatedVehicle=car.uuid;car.system.power={value:0,max:0};
  const engine=await part(car,"Engine",{kind:"plant",location:"frontPlant",durability:{value:14,max:14},gas:{engine:"gas250"}});
  const dp={light:2,reinforced:4,baffled:4,armored:8}[tank];
  const fuelTank=await part(car,"Fuel tank",{kind:"fuelTank",location:"equipment",durability:{value:dp,max:dp},gas:{tank,gallons,fuel,breached:false}});
  token(car,400,400,0);canvas.scene=scene;
  return {person,car,engine,fuelTank};
}

test("a combustion-engined car runs on its fuel, not on power units",async()=>{
  const {car,fuelTank}=await gasCar();
  assert.equal(gasEngineOf(car.items.contents).name,"Engine");
  assert.equal(fuelAvailable(car.items.contents),10);
  assert.equal(motiveSupply(car.system,car.items.contents),10);
  await command("start");
  // No fuel: no acceleration.
  fuelTank.system.gas.fuel=0;
  await assert.rejects(command("speed",car,{speed:5}),/running operational power unit with fuel remaining/);
  // With fuel it accelerates, though it has never had power units.
  fuelTank.system.gas.fuel=0.5;
  await command("speed",car,{speed:5});
  assert.equal(car.system.speed,5);
});

test("an electric car is unchanged: it still runs on power units",async()=>{
  const person=driver("Driver"),car=vehicle("Electric car",person);game.actors.push(person,car);
  await car.createEmbeddedDocuments("Item",[{name:"Power unit",type:"component",system:{kind:"plant",location:"frontPlant",durability:{value:10,max:10}}}]);
  assert.equal(gasEngineOf(car.items.contents),null);
  assert.equal(motiveSupply(car.system,car.items.contents),250);
  assert.equal(beamPowerWorking(car.items.contents),true);
  assert.deepEqual(beamPowerRefusal(car.items.contents),["Laser fire requires an operational installed power unit.","Repair or install a power unit between encounters."]);
});

test("a destroyed tank's fuel is out of reach, and a stowed tank feeds nothing",async()=>{
  const {car,fuelTank}=await gasCar();
  await part(car,"Spare tank",{kind:"fuelTank",location:"cargo",durability:{value:2,max:2},gas:{tank:"light",gallons:5,fuel:5,breached:false}});
  assert.equal(fuelAvailable(car.items.contents),10);
  Object.assign(fuelTank.system.gas,{breached:true,fuel:3});fuelTank.system.durability.value=4;
  assert.equal(fuelAvailable(car.items.contents),3);
  fuelTank.system.durability.value=0;
  assert.equal(fuelAvailable(car.items.contents),0);
  fuelTank.system.gas.tank="steel";
  assert.throws(()=>fuelAvailable(car.items.contents),/fuel tank/);
});

test("a hit on the engine is recorded with its damage, then settled at the phase end",async()=>{
  const {car,engine}=await gasCar();
  await command("start");
  car.system.armor.front.value=0;
  await command("damage",car,{side:"front",amount:3});
  assert.equal(engine.system.durability.value,11);
  assert.deepEqual(recordedHits(engine),[{amount:3,hot:false,encounter:"duel"}]);
  await command("damage",car,{side:"front",amount:2,laser:true});
  assert.deepEqual(recordedHits(engine),[{amount:3,hot:false,encounter:"duel"},{amount:2,hot:true,encounter:"duel"}]);
  const report=await command("next");
  assert.match(report,/Engine hit \(3, 2 damage\); fire modifier \+2 this turn for each hit/);
  assert.deepEqual(recordedHits(engine),[]);
  assert.deepEqual(car.system.turnState.fireEffects.filter(effect=>effect.modifier===2),[{modifier:2,expires:1},{modifier:2,expires:1}]);
  assert.deepEqual(car.system.turnState.gasFire,{encounter:"duel",turn:1,engine:{damage:5,hot:true},chances:[]});
  // Settled once: another phase end adds nothing.
  await command("next");
  assert.equal(car.system.turnState.fireEffects.length,2);
  assert.equal(car.system.turnState.gasFire.engine.damage,5);
});

test("five points to the engine in a turn give a 1 in 6 fire check at the end of the turn, 2 in 6 when hot",async()=>{
  for(const [laser,die,burns] of [[false,1,true],[false,2,false],[true,2,true],[true,3,false]]) {
    resetGameplay();
    const {car}=await gasCar();
    await command("start");
    car.system.armor.front.value=0;
    await command("damage",car,{side:"front",amount:5,laser});
    // The fault table roll is a 2 (3 with the hit's +1: a slow wear fault). The 2d6 ignition roll is 12, so only
    // the engine's own check can start the fire.
    dice({"1d6":[die],"2d6":[2,12]});
    const report=await phases(5);
    assert.match(report,new RegExp(`Engine took 5 damage this turn; fire check 1d6 ${die} against ${laser?2:1}: ${burns?"fire":"no fire"}`));
    assert.equal(car.system.burning,burns);
    assert.deepEqual(car.system.turnState.gasFire,{encounter:"duel",turn:1,engine:{damage:0,hot:false},chances:[]});
  }
});

test("more than half the engine's DP in a turn gives 2 in 6, and four points give no check",async()=>{
  let {car}=await gasCar();
  await command("start");car.system.armor.front.value=0;
  await command("damage",car,{side:"front",amount:8});
  dice({"1d6":[2],"2d6":[2,12]});
  assert.match(await phases(5),/fire check 1d6 2 against 2: fire/);
  resetGameplay();
  ({car}=await gasCar());
  await command("start");car.system.armor.front.value=0;
  await command("damage",car,{side:"front",amount:4});
  dice({"2d6":[2,12]});
  assert.doesNotMatch(await phases(5),/fire check/);
  assert.equal(car.system.burning,false);
});

test("the +2 for an engine hit is a fire modifier for that turn only",async()=>{
  const {car}=await gasCar();
  await command("start");car.system.armor.front.value=0;
  await command("damage",car,{side:"front",amount:1});
  // The fault table roll is a 2 (smoke). Ignition 2d6 of 2 against a modifier of 2 starts the fire.
  dice({"2d6":[2,2]});
  await phases(5);
  assert.equal(car.system.burning,true);
  assert.deepEqual(car.system.turnState.fireEffects,[]);
});

test("a tank left at 0 DP is breached at the phase end: it leaks, halves its DP and earns a fire check",async()=>{
  const {car,fuelTank}=await gasCar();
  await command("start");
  car.system.armor.rear.value=0;
  await command("damage",car,{side:"rear",amount:8});
  assert.equal(fuelTank.system.durability.value,0);
  assert.deepEqual(recordedHits(fuelTank),[{amount:8,hot:false,encounter:"duel"}]);
  assert.equal(fuelTank.system.gas.breached,false);
  dice({"1d6":[4]});
  const report=await command("next");
  assert.match(report,/Fuel tank breached; leak 1d6 4: 2 of 10 gallons lost, 8 left; it carries on with 4 DP; fire modifier \+3 this turn and a 2 in 6 fire check/);
  assert.deepEqual(tankState(fuelTank),{type:"armored",gallons:10,dp:4,breached:true,fuel:8});
  assert.deepEqual(recordedHits(fuelTank),[]);
  assert.deepEqual(car.system.turnState.gasFire.chances,[{chance:2,cause:"Fuel tank breached"}]);
  assert.deepEqual(car.system.turnState.fireEffects,[{modifier:3,expires:1}]);
  assert.equal(fuelAvailable(car.items.contents),8);
  // The check is rolled at the end of the turn.
  dice({"1d6":[2],"2d6":[12]});
  assert.match(await phases(4),/Fuel tank breached; fire check 1d6 2 against 2: fire/);
  assert.equal(car.system.burning,true);
});

test("a plain tank leaks 20% a pip and has a 3 in 6 check, 4 in 6 from a hot hit",async()=>{
  const {car,fuelTank}=await gasCar({tank:"light"});
  await command("start");car.system.armor.rear.value=0;
  await command("damage",car,{side:"rear",amount:2,fireModifier:3,burnDuration:0});
  dice({"1d6":[3]});
  assert.match(await command("next"),/leak 1d6 3: 6 of 10 gallons lost, 4 left; it carries on with 1 DP; fire modifier \+3 this turn and a 4 in 6 fire check/);
  assert.equal(fuelTank.system.gas.fuel,4);
});

test("a leak of the whole capacity finishes the tank, and the car loses its fuel",async()=>{
  const {car,fuelTank}=await gasCar({tank:"reinforced"});
  await command("start");car.system.armor.rear.value=0;
  await command("damage",car,{side:"rear",amount:4});
  dice({"1d6":[5]});
  assert.match(await command("next"),/10 of 10 gallons lost, 0 left; the tank is empty and finished/);
  assert.deepEqual(tankState(fuelTank),{type:"reinforced",gallons:10,dp:0,breached:true,fuel:0});
  assert.equal(motiveSupply(car.system,car.items.contents),0);
  // Nothing more to settle on later phase ends.
  assert.doesNotMatch(await command("next"),/Fuel tank/);
});

test("a second loss of all DP destroys a breached tank and its remaining fuel",async()=>{
  const {car,fuelTank}=await gasCar();
  await command("start");car.system.armor.rear.value=0;
  await command("damage",car,{side:"rear",amount:8});
  dice({"1d6":[1]});
  await command("next");
  assert.deepEqual(tankState(fuelTank),{type:"armored",gallons:10,dp:4,breached:true,fuel:9.5});
  await command("damage",car,{side:"rear",amount:4});
  const chances=car.system.turnState.gasFire.chances.length;
  assert.match(await command("next"),/Fuel tank destroyed; its last 9.5 gallons are lost/);
  assert.deepEqual(tankState(fuelTank),{type:"armored",gallons:10,dp:0,breached:true,fuel:0});
  // The page gives a fire check for a breach only.
  assert.equal(car.system.turnState.gasFire.chances.length,chances);
});

test("a settlement the server refuses applies nothing and is retried whole",async()=>{
  const {car,fuelTank}=await gasCar();
  await command("start");car.system.armor.rear.value=0;
  await command("damage",car,{side:"rear",amount:8});
  const update=car.update;let refused=0;
  car.update=async function(change){if("system.turnState.gasFire" in change&&!refused){refused++;return undefined;}return update.call(this,change);};
  dice({"1d6":[6,2]});
  await assert.rejects(command("next"),/settling its engine and fuel tank damage was cancelled before it saved/);
  assert.equal(fuelTank.system.gas.breached,false);assert.equal(fuelTank.system.gas.fuel,10);assert.deepEqual(recordedHits(fuelTank),[{amount:8,hot:false,encounter:"duel"}]);
  assert.equal(saved.phase,1);
  assert.match(await command("next"),/leak 1d6 2: 1 of 10 gallons lost, 9 left/);
  assert.equal(saved.phase,2);
});

test("a tank changed while its leak die is rolled stops the settlement",async()=>{
  const {car,fuelTank}=await gasCar();
  await command("start");car.system.armor.rear.value=0;
  await command("damage",car,{side:"rear",amount:8});
  const BaseRoll=Roll;globalThis.Roll=class extends BaseRoll{async evaluate(){await super.evaluate();if(this.formula==="1d6")fuelTank.system.gas.fuel=5;return this;}};
  await assert.rejects(command("next"),/changed while its damage was being settled; nothing was applied/);
  assert.equal(fuelTank.system.gas.breached,false);
});

test("a fitted suppressant works on one less in six against a combustion engine's fire",async()=>{
  for(const [gas,puts] of [[true,false],[false,true]]) {
    resetGameplay();
    const person=driver("Driver"),car=vehicle("Car",person);game.actors.push(person,car);token(car,400,400,0);canvas.scene=scene;
    await part(car,"Engine",{kind:"plant",location:"frontPlant",durability:{value:14,max:14},...(gas?{gas:{engine:"gas250"}}:{})});
    if(gas)await part(car,"Fuel tank",{kind:"fuelTank",location:"equipment",durability:{value:8,max:8},gas:{tank:"armored",gallons:10,fuel:10,breached:false}});
    await part(car,"Fire extinguisher",{kind:"extinguisher",location:"equipment",capacity:3,durability:{value:1,max:1}});
    await command("start");car.system.burning=true;
    // Ignition 2d6, then suppressant 3, then explosion 6.
    dice({"2d6":[12],"1d6":[3,6]});
    await phases(5);
    assert.equal(car.system.burning,!puts,gas?"3 fails against 2":"3 succeeds against 3");
  }
});

test("a burning combustion-engined car explodes on a 1, or on a 1-2 with volatile weapons aboard",async()=>{
  for(const [volatile,die,explodes] of [[false,1,true],[false,2,false],[true,2,true],[true,3,false]]) {
    resetGameplay();
    const {car}=await gasCar();
    if(volatile)await car.createEmbeddedDocuments("Item",[{name:"Rockets",type:"weapon",system:{kind:"rocket",mount:"front",location:"equipment",quantity:1,explosive:true,durability:{value:2,max:2},ammunition:{value:1,max:1}}}]);
    await command("start");car.system.burning=true;
    // Ignition 2d6, then suppressant die (none fitted), then the explosion die.
    dice({"2d6":[12],"1d6":[6,die]});
    await phases(5);
    assert.equal(car.system.destroyed,explodes,`volatile ${volatile}, die ${die}`);
  }
});

test("the end-of-turn fire rule: another cause can start it, and the explosion die has a chance",()=>{
  assert.equal(fireEndTurn({burning:false,ignited:true}).burning,true);
  assert.equal(fireEndTurn({burning:false,ignited:true,fireproof:true}).burning,true);
  assert.equal(fireEndTurn({burning:false}).burning,false);
  assert.equal(fireEndTurn({burning:true,explosive:true,explosionRoll:2}).exploded,false);
  assert.equal(fireEndTurn({burning:true,explosive:true,explosionRoll:2,explosionChance:2}).exploded,true);
  assert.equal(fireEndTurn({burning:true,explosive:true,explosionRoll:3,explosionChance:2}).exploded,false);
  assert.throws(()=>fireEndTurn({burning:true,explosionChance:0}),/Explosion chance/);
});

test("beam weapons on a combustion-engined car need a working beam battery, which is lost with the engine",async()=>{
  const {car,engine}=await gasCar();
  assert.equal(beamPowerWorking(car.items.contents),false);
  assert.deepEqual(beamPowerRefusal(car.items.contents),["Laser fire on a combustion-engined vehicle requires a working laser battery.","Repair or install a laser battery between encounters."]);
  const battery=await part(car,"Laser battery",{kind:"laserBattery",location:"equipment",durability:{value:1,max:1}});
  assert.equal(beamPowerWorking(car.items.contents),true);
  assert.deepEqual(dependentDestructions(car.items.contents),[]);
  engine.system.durability.value=0;
  assert.equal(beamPowerWorking(car.items.contents),false);
  assert.deepEqual(beamPowerRefusal(car.items.contents)[0],"Laser fire requires an operational installed power unit.");
  assert.equal(dependentDestructions(car.items.contents).length,1);
  battery.system.durability.value=0;engine.system.durability.value=14;
  assert.equal(beamPowerWorking(car.items.contents),false);
});

test("a beam weapon on a combustion-engined car is refused without its battery",async()=>{
  const {car}=await gasCar();
  await car.createEmbeddedDocuments("Item",[{name:"Beam",type:"weapon",system:{kind:"laser",mount:"front",location:"equipment",quantity:1,durability:{value:2,max:2},ammunition:{value:0,max:0},energyCost:2,toHit:6,damage:"3d6",maxRange:100,fireModifier:0,burnDuration:0,automatic:false,burst:false,lastFired:"",lastTarget:"",sustained:0}}]);
  const beam=car.items.at(-1),person=driver("Target driver"),other=vehicle("Target",person);game.actors.push(person,other);const target=token(other,400,100,0);
  car.system.power={value:100,max:100};
  await command("start");
  await assert.rejects(command("attack",car,{itemId:beam.id,person:car.system.crew[0].actorId,targetUuid:target.uuid,side:"rear"}),/requires a working laser battery/);
  assert.equal(car.system.power.value,100);
});

test("a blast inside the body reaches the fuel tank and records the hit",async()=>{
  const {car,engine,fuelTank}=await gasCar();
  assert.deepEqual(interiorComponents(car.items.contents).map(item=>item.name),["Engine","Fuel tank"]);
  await command("start");
  await command("damage",car,{interior:true,amount:3});
  assert.deepEqual(recordedHits(engine),[{amount:3,hot:false,encounter:"duel"}]);
  assert.deepEqual(recordedHits(fuelTank),[{amount:3,hot:false,encounter:"duel"}]);
});

test("a hand-held suppressant always meets the harder fire on a combustion-engined car",async()=>{
  const {person,car}=await gasCar();
  await command("setupPersonal",person,{preset:"portableExtinguisher"});
  const item=person.items[0],target=scene.tokens[0];
  await command("start");car.system.burning=true;
  dice({"1d6":[2]});
  const report=await command("usePortableExtinguisher",person,{itemId:item.id,targetUuid:target.uuid,fireType:"standard"});
  assert.match(report,/gas-burner fire, 1d6 2, still burning/);
  assert.equal(car.system.burning,true);
});

test("unreadable saved records stop instead of reading as defaults",async()=>{
  const {car,engine,fuelTank}=await gasCar();
  engine.system.gas.hits=[{amount:0,hot:false,encounter:"duel"}];
  assert.throws(()=>recordedHits(engine),/recorded hits cannot be read/);
  engine.system.gas.hits="x";
  assert.throws(()=>recordedHits(engine),/recorded hits cannot be read/);
  engine.system.gas.hits=[];
  fuelTank.system.gas.gallons=0;
  assert.throws(()=>tankState(fuelTank),/Tank capacity/);
  fuelTank.system.gas.gallons=10;
  car.system.turnState={gasFire:{encounter:"duel",turn:1,engine:{damage:-1,hot:false},chances:[]}};
  await command("start");car.system.turnState.gasFire={encounter:"duel",turn:1,engine:{damage:-1,hot:false},chances:[]};
  car.system.armor.front.value=0;
  await command("damage",car,{side:"front",amount:1});
  await assert.rejects(command("next"),/saved fuel fire record cannot be read/);
  assert.deepEqual(settleTank({type:"armored",gallons:10,dp:3,breached:false,fuel:10}),null);
});

test("nothing is recorded outside an encounter, and another encounter's hits are dropped unsettled",async()=>{
  const {car,engine,fuelTank}=await gasCar();
  car.system.armor.front.value=0;
  await command("damage",car,{side:"front",amount:3});
  assert.equal(engine.system.durability.value,11);
  assert.deepEqual(recordedHits(engine),[]);
  // Left over from an encounter that ended before its phase end.
  engine.system.gas.hits=[{amount:6,hot:true,encounter:"earlier"}];
  fuelTank.system.gas.hits=[{amount:1,hot:true,encounter:"earlier"}];
  await command("start");
  const report=await command("next");
  assert.doesNotMatch(report,/Engine hit|Fuel tank/);
  assert.deepEqual(recordedHits(engine),[]);assert.deepEqual(recordedHits(fuelTank),[]);
  assert.deepEqual(car.system.turnState.gasFire,{encounter:"duel",turn:1,engine:{damage:0,hot:false},chances:[]});
  assert.deepEqual(car.system.turnState.fireEffects??[],[]);
});

test("a tank emptied of DP outside an encounter is still breached at the next phase end",async()=>{
  const {car,fuelTank}=await gasCar();
  fuelTank.system.durability.value=0;
  await command("start");
  dice({"1d6":[2]});
  assert.match(await command("next"),/Fuel tank breached; leak 1d6 2: 1 of 10 gallons lost/);
  // With no recorded hit, the breach is not a hot one.
  assert.deepEqual(car.system.turnState.gasFire.chances,[{chance:2,cause:"Fuel tank breached"}]);
});

test("a part's engine and fuel state is locked with its other stats after the first build",()=>{
  assert.ok(ITEM_STAT_FIELDS.includes("gas"));
});

test("a retried end of turn does not breach a tank the fire has just burned to 0 DP",async()=>{
  const {car,fuelTank}=await gasCar();
  await command("start");
  await phases(4);
  // Burning, with the tank on its last point: the end-of-turn fire takes it to 0 DP.
  car.system.burning=true;fuelTank.system.durability.value=1;
  // Ignition 12, no suppressant, explosion die 6; then the turn's save fails once after the fire step is recorded.
  dice({"2d6":[12],"1d6":[6,6]});
  const set=game.settings.set;let failed=false;
  game.settings.set=async(scope,key,value)=>{if(!failed&&value?.turn===2){failed=true;throw new Error("save refused");}return set(scope,key,value);};
  await assert.rejects(command("next"),/save refused/);
  assert.equal(failed,true);
  assert.equal(fuelTank.system.durability.value,0);
  assert.equal(saved.turn,1);assert.equal(saved.phase,5);
  // The retry skips the settlement with the fire step: no breach in turn 1.
  await command("next");
  assert.equal(saved.turn,2);assert.equal(saved.phase,1);
  assert.equal(fuelTank.system.gas.breached,false);
  assert.equal(fuelTank.system.gas.fuel,10);
  // It is breached at the end of turn 2's first phase, and its check and modifier belong to turn 2.
  dice({"1d6":[1]});
  assert.match(await command("next"),/Fuel tank breached; leak 1d6 1/);
  assert.deepEqual(car.system.turnState.gasFire,{encounter:"duel",turn:2,engine:{damage:0,hot:false},chances:[{chance:2,cause:"Fuel tank breached"}]});
  assert.deepEqual(car.system.turnState.fireEffects.filter(effect=>effect.modifier===3),[{modifier:3,expires:2}]);
});

test("a fire record from another encounter or of the wrong shape is never used",async()=>{
  const {car}=await gasCar();
  car.system.turnState={gasFire:{encounter:"earlier",turn:1,engine:{damage:9,hot:true},chances:[{chance:6,cause:"old"}]}};
  await command("start");
  car.system.turnState.gasFire={encounter:"earlier",turn:1,engine:{damage:9,hot:true},chances:[{chance:6,cause:"old"}]};
  dice({"2d6":[12]});
  assert.doesNotMatch(await phases(5),/fire check/);
  assert.equal(car.system.burning,false);
  car.system.turnState.gasFire="bad";
  await phases(4);
  await assert.rejects(command("next"),/saved fuel fire record cannot be read/);
});

test("a damaged combustion engine rolls its own fire chance, not the electric plant's check as well",async()=>{
  const {componentFireChance}=await import("../module/rules/component-fire.mjs");
  const plant={system:{kind:"plant",location:"internal",gas:null}},engine={system:{kind:"plant",location:"internal",gas:{engine:"gas250"}}},flame={system:{kind:"flame",location:"front"}};
  assert.equal(componentFireChance({weapon:true},[plant]),2);
  assert.equal(componentFireChance({weapon:true},[engine]),0);
  assert.equal(componentFireChance({weapon:true,laser:true},[engine,flame]),4);
});
