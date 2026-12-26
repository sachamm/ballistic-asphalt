// SPDX-License-Identifier: GPL-3.0-only
// Combustion engines, fuel tanks and engine modifications (issue #28). Source: Compendium, second edition (1990),
// pp. 32, 52-53, 55 and 83; our readings of unclear passages are in docs/rules-sources.md. Classic (2014) has no
// combustion engines, so nothing here changes a Classic value. Names and descriptions are our own.
// These are pure rules. Nothing in the designer, the sheets or play uses them yet.
import {choice,die,finite,nonnegative} from "./validation.mjs";

// [price $, weight lb, spaces, DP, power factors, base miles per gallon], keyed by displacement in cubic inches (p. 52).
export const GAS_ENGINES=Object.freeze({
  gas10:[400,60,1,1,300,80],gas30:[750,115,1,2,500,70],gas50:[1250,150,1,3,700,60],
  gas100:[2500,265,2,6,1300,50],gas150:[4000,375,3,9,1900,45],gas200:[5500,480,4,12,2500,35],
  gas250:[6500,715,5,14,3200,28],gas300:[7800,825,6,16,4000,22],gas350:[9500,975,7,19,5000,18],
  gas400:[10500,1050,8,22,6300,15],gas450:[11700,1125,9,24,7800,13],gas500:[13000,1200,10,26,9500,12],
  gas700:[19000,1275,14,30,13000,10]
});
// Truck combustion engines (p. 61), for ten-wheel trucks, tractors and buses: [price $, weight lb, spaces, DP,
// heaviest vehicle moved in lb, base miles per gallon]. They have no power factors: like a truck's electric plant,
// each is rated by the heaviest vehicle it moves.
export const TRUCK_GAS_ENGINES=Object.freeze({truckGasSmall:[12000,1500,6,18,18000,12],truckGasMedium:[18000,3000,8,24,25000,10],truckGasLarge:[27500,4000,12,32,60000,8],truckGasSuper:[35000,6500,14,38,90000,5]});
export const TRUCK_ENGINE_SOURCE=Object.freeze({publication:"compendium-2e-1990",page:61});
export const TRUCK_ENGINE_NAMES=Object.freeze({truckGasSmall:"truck engine, small",truckGasMedium:"truck engine, medium",truckGasLarge:"truck engine, large",truckGasSuper:"truck engine, super"});
export const isTruckEngine=key=>Object.hasOwn(TRUCK_GAS_ENGINES,key);
export const isCarEngine=key=>Object.hasOwn(GAS_ENGINES,key);
// Any combustion engine: fuel, tanks, faults and fire treat a truck's as they treat a car's.
export const isGasEngine=key=>isCarEngine(key)||isTruckEngine(key);
export const gasEngineSize=key=>Number(choice(key,Object.keys(GAS_ENGINES),"combustion engine").slice(3));
// Our name for an engine: a car's by its size, a truck's by its row.
export const gasEngineName=key=>isTruckEngine(key)?TRUCK_ENGINE_NAMES[key]:`combustion engine, ${gasEngineSize(key)} cu in`;
// Where an engine is printed.
export const gasEngineSource=key=>isTruckEngine(key)?TRUCK_ENGINE_SOURCE:GAS_SOURCE;

// [DP, weight lb per gallon of capacity, price $ per gallon of capacity, share of capacity lost per pip of the leak
// die] (p. 52). The two baffled kinds lose a quarter as much fuel when breached.
export const FUEL_TANKS=Object.freeze({light:[2,1,2,20],reinforced:[4,2,5,20],baffled:[4,5,10,5],armored:[8,10,25,5]});
export const FUEL_WEIGHT=6;
export const FUEL_PRICE=40;

// Where the engines, tanks and modifications are printed, for the publication a world may hide (#27).
export const GAS_SOURCE=Object.freeze({publication:"compendium-2e-1990",page:52});
// Our own names for the four tank types and the engine modifications.
export const FUEL_TANK_NAMES=Object.freeze({light:"Light",reinforced:"Reinforced",baffled:"Baffled",armored:"Armored"});
export const ENGINE_MOD_NAMES=Object.freeze({carburetor:"Single carburetor",multibarrel:"Multi-barrel carburetor",headers:"Tuned exhaust",blueprinting:"Hand-balanced build",truckTurbo:"Truck turbocharger",turbo:"Turbocharger",variableTurbo:"Variable turbocharger",supercharger:"Supercharger",turboSupercharger:"Combined turbocharger and supercharger"});
// A new, full tank's item data.
export function fuelTankPart(type,gallons) {
  const tank=fuelTank(type,gallons);
  return {name:`${FUEL_TANK_NAMES[type]} fuel tank, ${gallons} gal`,type:"component",flags:{"ballistic-asphalt":{source:{...GAS_SOURCE}}},
    system:{kind:"fuelTank",location:"equipment",cost:0,weight:0,spaces:0,durability:{value:tank.dp,max:tank.dp},gas:{tank:type,gallons,fuel:gallons,breached:false}}};
}
// An installed tank's own price, empty: what its repair is priced from. Its item carries no price of its own,
// because the design prices it from its type and size.
export const fuelTankPrice=item=>fuelTank(dataOf(item).gas?.tank,dataOf(item).gas?.gallons).cost;
// The battery a combustion-engined vehicle needs for beam weapons (p. 83), as a new item.
export const beamBatteryPart=()=>({name:"Laser battery",type:"component",flags:{"ballistic-asphalt":{source:{publication:GAS_SOURCE.publication,page:83}}},
  system:{kind:"laserBattery",location:"equipment",cost:LASER_BATTERY.cost,weight:LASER_BATTERY.weight,spaces:LASER_BATTERY.spaces,durability:{value:LASER_BATTERY.dp,max:LASER_BATTERY.dp}}});

// Spaces for all of a vehicle's tanks together: none up to 5 gallons, then one for each 10 gallons or part (p. 52).
export function tankSpaces(gallons) {
  finite(gallons,"Tank capacity",{min:0,integer:true});
  return gallons<=5?0:Math.ceil((gallons-5)/10);
}
// One tank's DP, empty weight and price, and what a fill of `fuel` gallons adds.
export function fuelTank(type,gallons,fuel=gallons) {
  const [dp,weight,price]=FUEL_TANKS[choice(type,Object.keys(FUEL_TANKS),"fuel tank")];
  finite(gallons,"Tank capacity",{min:1,integer:true});finite(fuel,"Fuel",{min:0,max:gallons});
  return {dp,weight:weight*gallons,cost:price*gallons,fuelWeight:FUEL_WEIGHT*fuel,fuelCost:FUEL_PRICE*fuel};
}

// Engine modifications (pp. 52-53). `power` is the change in power factors as a percentage of the unmodified engine;
// all of an engine's changes are added together and applied once. `price` is a share of the engine's price, `flat`
// a fixed price, and `perFactor` dollars for each power factor the part adds. `mpg` changes the base mileage.
export const ENGINE_MODS=Object.freeze({
  carburetor:{power:-15,price:-0.25,mpg:-2},
  multibarrel:{power:-10,price:-0.15,mpg:-1},
  headers:{power:5,price:0.2},
  blueprinting:{power:10,price:0.5},
  turbo:{power:25,flat:1000,perFactor:1,acceleration:5,lag:true},
  variableTurbo:{power:25,flat:2000,perFactor:1},
  supercharger:{power:40,flat:3000,perFactor:1,acceleration:5,mpg:-1,engineWeight:0.2,spaces:1,minimumSize:150},
  // 2036 Catalog Update (1986), p. 37: one unit doing both jobs. It adds no power factors: 5 mph of acceleration at
  // any speed, 5 more from 40 mph, and 20 mph of top speed. It replaces the other three, and has its own publication.
  turboSupercharger:{power:0,flat:3500,acceleration:5,fastAcceleration:5,fastFrom:40,topSpeed:20,engineWeight:0.25,spaces:2,source:Object.freeze({publication:"catalog-2036-1986",page:37})},
  // The truck turbocharger (p. 61): a truck engine's only acceleration part. It adds no rated load; in play it
  // changes the speeds at which a truck's acceleration steps up (TRUCK_TURBO_STEPS).
  truckTurbo:{power:0,flat:2000,weight:50,spaces:1}
});
// What a truck engine takes (p. 61): either carburetor, the tuned exhaust, the hand-balanced build, and its own
// turbocharger. A car engine takes everything else.
export const TRUCK_ENGINE_MODS=Object.freeze(["carburetor","multibarrel","headers","blueprinting","truckTurbo"]);
export const engineTakesMod=(key,mod)=>isTruckEngine(key)?TRUCK_ENGINE_MODS.includes(mod):mod!=="truckTurbo";
// A truck's acceleration by speed (p. 61): [below this speed, mph a turn]. Plain: 2.5 until 25 mph, then 5. With the
// truck turbocharger: 2.5 until 10 mph, 5 until 40 mph, then 10.
export const TRUCK_STEPS=Object.freeze([[25,2.5],[Infinity,5]]);
export const TRUCK_TURBO_STEPS=Object.freeze([[10,2.5],[40,5],[Infinity,10]]);
// The publication a modification needs besides the engine's own, or null.
export const engineModSource=mod=>ENGINE_MODS[mod]?.source??null;
// The boost bottle: a separate one-space part, not a change to the engine (p. 53).
export const NITROUS=Object.freeze({cost:500,weight:20,spaces:1,acceleration:10,topSpeedFactor:1.5,turns:5,fuel:1,faultModifier:-3,slowing:10});
// A gasoline vehicle needs this to fire beam weapons or run power-hungry electronics (p. 83).
export const LASER_BATTERY=Object.freeze({cost:500,weight:100,spaces:1,dp:1,powerUnits:100,rechargeCost:10,rechargeSeconds:120});

// An engine with its modifications: price, weight, spaces, DP, power factors and base mileage, plus the acceleration
// bonuses. `acceleration` is the bonus that always applies (supercharger); `laggedAcceleration` is the plain
// turbocharger's, which applies only after a full turn at maximum acceleration.
export function gasEngine(key,mods=[]) {
  const truck=isTruckEngine(key);
  // A truck engine's fifth column is its rated load. Its changes of power are taken as changes of that load.
  const [cost,weight,spaces,dp,rating,mpg]=truck?TRUCK_GAS_ENGINES[key]:GAS_ENGINES[choice(key,Object.keys(GAS_ENGINES),"combustion engine")],power=truck?0:rating;
  if(!Array.isArray(mods)||new Set(mods).size!==mods.length)throw new RangeError("List each engine modification once.");
  mods.forEach(mod=>choice(mod,Object.keys(ENGINE_MODS),"engine modification"));
  const errors=[];
  if(mods.includes("carburetor")&&mods.includes("multibarrel"))errors.push("Fit one carburetor system, not both.");
  if(mods.includes("turbo")&&mods.includes("variableTurbo"))errors.push("Fit only one turbocharger system.");
  const unfit=mods.filter(mod=>!engineTakesMod(key,mod));
  if(unfit.length)errors.push(truck?`A truck engine takes a carburetor, the tuned exhaust, the hand-balanced build and the truck turbocharger only, not: ${unfit.map(mod=>ENGINE_MOD_NAMES[mod].toLowerCase()).join(", ")}.`:"The truck turbocharger fits only a truck engine.");
  if(!truck&&mods.includes("supercharger")&&gasEngineSize(key)<ENGINE_MODS.supercharger.minimumSize)errors.push("A supercharger needs an engine of at least 150 cubic inches.");
  if(mods.includes("turboSupercharger")&&["turbo","variableTurbo","supercharger"].some(mod=>mods.includes(mod)))errors.push("The combined turbocharger and supercharger replaces a turbocharger or a supercharger; fit it alone.");
  let percent=0,price=cost,extraWeight=0,extraSpaces=0,mileage=mpg,acceleration=0,laggedAcceleration=0,topSpeed=0;
  for(const mod of mods) {
    const part=ENGINE_MODS[mod];
    percent+=part.power;
    price+=cost*(part.price??0)+(part.flat??0)+(part.perFactor??0)*power*Math.max(0,part.power)/100;
    extraWeight+=weight*(part.engineWeight??0)+(part.weight??0);extraSpaces+=part.spaces??0;
    // The single carburetor costs only 1 mpg on an engine whose base mileage is under 10 (p. 52).
    mileage+=mod==="carburetor"&&mpg<10?-1:part.mpg??0;
    if(part.lag)laggedAcceleration+=part.acceleration;else acceleration+=part.acceleration??0;
    topSpeed+=part.topSpeed??0;
  }
  return {key,mods:[...mods],cost:price,weight:weight+extraWeight,spaces:spaces+extraSpaces,dp,basePower:power,power:power*(100+percent)/100,...(truck?{load:rating*(100+percent)/100}:{}),
    mpg:Math.max(0,mileage),acceleration,laggedAcceleration,topSpeed,errors};
}

// Acceleration uses the same power-to-weight steps as an electric plant; top speed uses 240 in place of 360 (p. 55).
export function gasPerformance(power,weight) {
  nonnegative(power,"Power factors");finite(weight,"Weight",{min:Number.EPSILON});
  return {acceleration:power<weight/3?0:power<weight/2?5:power<weight?10:15,topSpeed:Math.floor((240*power/(power+weight))/2.5)*2.5};
}

// Miles per gallon at a steady speed (p. 52). Base mileage holds at cruising speed, 60% of top speed. Each full
// 10 mph above it takes a tenth of the base off, each full 10 mph below adds a tenth, up to 120% of the base.
export function mileage(baseMpg,topSpeed,speed) {
  nonnegative(baseMpg,"Base mileage");finite(topSpeed,"Top speed",{min:Number.EPSILON});nonnegative(speed,"Speed");
  const cruising=topSpeed*0.6,steps=speed>=cruising?-Math.floor((speed-cruising)/10+1e-9):Math.floor((cruising-speed)/10+1e-9);
  return Math.max(0,Math.floor(baseMpg*(10+Math.min(2,steps))/10+1e-9));
}
export const range=(baseMpg,topSpeed,speed,gallons)=>mileage(baseMpg,topSpeed,speed)*nonnegative(gallons,"Fuel");

// A hit on a tank (p. 52). `state` is {dp, breached, fuel}; a tank at 0 DP after a breach is destroyed. The first
// time its DP run out it is breached and leaks: the die times the tank's share of its capacity. If fuel is left it
// carries on with half its original DP; a second loss of all DP destroys it and the rest of the fuel is gone.
export function tankDamage(type,gallons,state,amount,leakRoll=null) {
  const [dp,,,step]=FUEL_TANKS[choice(type,Object.keys(FUEL_TANKS),"fuel tank")];
  finite(gallons,"Tank capacity",{min:1,integer:true});finite(amount,"Damage",{min:0,integer:true});
  const now={dp:finite(state?.dp,"Tank DP",{min:0,max:dp,integer:true}),breached:Boolean(state?.breached),fuel:finite(state?.fuel,"Fuel",{min:0,max:gallons})};
  const destroyed=now.breached&&now.dp===0;
  if(destroyed||amount===0)return {...now,destroyed,newBreach:false,leaked:0,absorbed:0,needsLeakRoll:false};
  const absorbed=Math.min(now.dp,amount),left=now.dp-absorbed;
  if(left>0)return {...now,dp:left,destroyed:false,newBreach:false,leaked:0,absorbed,needsLeakRoll:false};
  if(now.breached)return {dp:0,breached:true,fuel:0,destroyed:true,newBreach:false,leaked:now.fuel,absorbed,needsLeakRoll:false};
  if(leakRoll===null)throw new RangeError("A breached tank needs its leak die.");
  const leaked=Math.min(now.fuel,gallons*die(leakRoll)*step/100),fuel=now.fuel-leaked,empty=fuel<=0;
  return {dp:empty?0:Math.floor(dp/2),breached:true,fuel,destroyed:empty,newBreach:true,leaked,absorbed,needsLeakRoll:true};
}
// Whether that hit will breach an intact tank, so the caller knows to roll the leak die first.
export function tankBreaches(type,state,amount) {
  choice(type,Object.keys(FUEL_TANKS),"fuel tank");
  return !state?.breached&&amount>0&&amount>=(state?.dp??0);
}

// Fire chances out of six for a gasoline vehicle, checked at the end of the turn (p. 32). The engine's two rows
// do not add: the better one applies. `hot` is damage from beams, flame weapons, incendiary rounds or burning oil.
export function engineFireChance({damageThisTurn=0,dp,hot=false}) {
  finite(damageThisTurn,"Engine damage",{min:0,integer:true});finite(dp,"Engine DP",{min:1,integer:true});
  const base=damageThisTurn*2>dp?2:damageThisTurn>=5?1:0;
  return base?base+(hot?1:0):0;
}
export function tankFireChance(type,{hot=false}={}) {
  const step=FUEL_TANKS[choice(type,Object.keys(FUEL_TANKS),"fuel tank")][3];
  return (step===20?3:2)+(hot?1:0);
}
export const FUEL_FAULT_FIRE_CHANCE=2;
// Added to a weapon's fire modifier on the hit that does it (p. 32).
export const ENGINE_HIT_FIRE_MODIFIER=2;
export const TANK_BREACH_FIRE_MODIFIER=3;
// A fire in a gasoline vehicle is harder to put out: one less in six for a fitted suppressant, and one in six for
// a hand-held one (p. 32).
export const gasExtinguisherChance=(chance,{portable=false}={})=>portable?1:Math.max(0,finite(chance,"Extinguisher chance",{min:0,max:6,integer:true})-1);
// A burning gasoline vehicle can explode: on a 1, or a 1-2 if it also carries volatile weapons (p. 32).
export const gasExplosionChance=(volatileWeapons=false)=>volatileWeapons?2:1;

// The engine fault table (p. 53): two dice, plus one for each full 5 points of that hit, plus any modifier.
// `recheck` faults roll again, at the modifier shown, each time the engine has run that many seconds.
// `repair` is the job's difficulty; "replace" means the engine cannot be repaired.
export const ENGINE_FAULTS=Object.freeze({
  smoke:{},
  wearHour:{recheck:{seconds:3600,modifier:-4},repair:"easy"},
  wearTenMinutes:{recheck:{seconds:600,modifier:-3},repair:"medium"},
  wearTwoMinutes:{recheck:{seconds:120,modifier:-1},repair:"medium"},
  wearHalfMinute:{recheck:{seconds:30,modifier:-2},repair:"medium"},
  // Roll once more, unmodified: under 7 or another 7 does nothing, anything higher applies.
  grinding:{reroll:true},
  // Each turn: 5 mph less acceleration (not below 0) and 10 mph less top speed. Garage work only.
  transmission:{accelerationLoss:5,topSpeedLoss:10,repair:"hard",garage:true},
  // After 10 seconds, each further second the engine runs it seizes on a 6.
  cooling:{graceSeconds:10,seizeOn:6},
  // After 3 seconds, each further second it seizes on a 6 (5-6 with a turbocharger); the gauge warns at 5 seconds.
  // Shut down in time, repair costs a tenth of the engine's price. It drops an oil slick once it seizes or warns.
  oil:{graceSeconds:3,warningSeconds:5,seizeOn:6,seizeOnTurbo:5,repair:"medium",repairShare:0.1,slick:true},
  // The engine stops by itself after one die plus 3 seconds; until then there is a fire chance each turn.
  fuel:{stopsAfter:{dice:1,plus:3},fireChance:FUEL_FAULT_FIRE_CHANCE,burningPatch:true},
  // Slows 15 mph a turn to 20 mph, holds that for 5 seconds, then the engine is gone for good.
  breakdown:{slowing:15,floorSpeed:20,lastSeconds:5,repair:"replace"},
  breakdownFire:{slowing:15,floorSpeed:20,lastSeconds:5,repair:"replace",fire:true}
});
const FAULT_ROWS=[null,null,"smoke","wearHour","wearTenMinutes","wearTwoMinutes","wearHalfMinute","grinding","transmission","cooling","oil","fuel","breakdown"];
export const engineFaultModifier=damage=>Math.floor(finite(damage,"Damage",{min:0,integer:true})/5);
// The fault for a roll of two dice with its modifier. A "grinding" result needs `reroll`, a second unmodified roll.
export function engineFault(roll,{modifier=0,reroll=null}={}) {
  finite(roll,"Fault roll",{min:2,max:12,integer:true});finite(modifier,"Fault modifier",{integer:true});
  const total=roll+modifier,key=total<=2?"smoke":total>=13?"breakdownFire":FAULT_ROWS[total];
  if(key!=="grinding")return {total,key,fault:ENGINE_FAULTS[key]};
  if(reroll===null)return {total,key,fault:ENGINE_FAULTS.grinding,needsReroll:true};
  finite(reroll,"Fault reroll",{min:2,max:12,integer:true});
  if(reroll<=7)return {total,key:"grinding",fault:ENGINE_FAULTS.grinding,reroll,needsReroll:false};
  return {total,key:FAULT_ROWS[reroll],fault:ENGINE_FAULTS[FAULT_ROWS[reroll]],reroll,needsReroll:false,viaGrinding:true};
}
// Whether a running cooling or oil fault seizes the engine this second. `seconds` is how long it has run since
// the fault; no roll is due inside the grace period.
export function seizeCheck(key,{seconds,roll=null,turbo=false}) {
  const fault=ENGINE_FAULTS[choice(key,["cooling","oil"],"seizing fault")];
  finite(seconds,"Seconds run",{min:0,integer:true});
  if(seconds<=fault.graceSeconds)return {due:false,seized:false};
  if(roll===null)return {due:true,seized:false,needsRoll:true};
  return {due:true,seized:die(roll)>=(turbo&&fault.seizeOnTurbo?fault.seizeOnTurbo:fault.seizeOn)};
}
// A transmission fault's running totals after `turns` turns.
export function transmissionLoss({acceleration,topSpeed,turns}) {
  nonnegative(acceleration,"Acceleration");nonnegative(topSpeed,"Top speed");finite(turns,"Turns",{min:0,integer:true});
  return {acceleration:Math.max(0,acceleration-5*turns),topSpeed:Math.max(0,topSpeed-10*turns)};
}

// ---- In play (issue #28, step 2). A combustion engine is the vehicle's power unit item carrying
// system.gas.engine; a tank is a "fuelTank" component carrying system.gas {tank, gallons, fuel, breached}.
// `system` shapes are read defensively: a malformed record reads as absent or throws, never as a default.
const plainObject=value=>Boolean(value)&&typeof value==="object"&&!Array.isArray(value);
const dataOf=item=>item?.system??item;
export const gasEngineItem=item=>dataOf(item)?.kind==="plant"&&plainObject(dataOf(item).gas)&&isGasEngine(dataOf(item).gas.engine);
export const fuelTankItem=item=>dataOf(item)?.kind==="fuelTank";
// Installed in the body: not stowed as cargo and not on a sidecar.
const installed=items=>items.filter(item=>dataOf(item).location!=="cargo"&&!dataOf(item).onSidecar);
// The installed combustion engine, or null on an electric vehicle.
export const gasEngineOf=items=>installed(items).find(gasEngineItem)??null;
// A tank item's state, as tankDamage reads it. Throws on a record it cannot read.
export function tankState(item) {
  const data=dataOf(item),gas=data?.gas;
  if(!fuelTankItem(item)||!plainObject(gas))throw new RangeError("This fuel tank's record cannot be read.");
  const [dp]=FUEL_TANKS[choice(gas.tank,Object.keys(FUEL_TANKS),"fuel tank")];
  const gallons=finite(gas.gallons,"Tank capacity",{min:1,integer:true});
  if(typeof gas.breached!=="boolean")throw new RangeError("This fuel tank's record cannot be read.");
  return {type:gas.tank,gallons,dp:finite(data.durability?.value,"Tank DP",{min:0,max:dp,integer:true}),breached:gas.breached,fuel:finite(gas.fuel,"Fuel",{min:0,max:gallons})};
}
// Gallons the engine can draw: every installed tank that is not destroyed.
export function fuelAvailable(items) {
  return installed(items).filter(fuelTankItem).map(tankState).filter(tank=>!(tank.breached&&tank.dp===0)).reduce((sum,tank)=>sum+tank.fuel,0);
}
// What a vehicle runs on: gallons for a combustion engine, power units otherwise.
// An engine a fault has stopped or ruined draws nothing.
export function motiveSupply(vehicle,items) {
  const engine=gasEngineOf(items);
  if(!engine)return vehicle?.power?.value??0;
  return engineStalled(engine)||engineRuined(engine)?0:fuelAvailable(items);
}
// Why a combustion engine cannot add speed just now, or "": an engine that is breaking down only slows (p. 53).
export function engineAccelerationRefusal(items) {
  const engine=gasEngineOf(items);
  return engine&&breakingDown(engineFaults(engine))?"The engine is breaking down and can no longer accelerate.":"";
}
// A tank found at 0 DP after the damage it took: the first time it is breached and leaks (leak die needed), the
// second time it is destroyed. Returns null when there is nothing to settle.
export function settleTank(state,leakRoll=null) {
  if(state.dp>0)return null;
  if(state.breached)return state.fuel>0?{dp:0,breached:true,fuel:0,destroyed:true,newBreach:false,leaked:state.fuel}:null;
  const full=FUEL_TANKS[state.type][0],{dp,breached,fuel,destroyed,newBreach,leaked}=tankDamage(state.type,state.gallons,{dp:full,breached:false,fuel:state.fuel},full,leakRoll);
  return {dp,breached,fuel,destroyed,newBreach,leaked};
}
// Hits recorded on an engine or tank by the damage that struck it: [{amount, hot, encounter}], amounts of 1 or
// more, each with the id of the encounter it happened in.
export function recordedHits(item) {
  const hits=dataOf(item)?.gas?.hits;
  if(hits===undefined||hits===null)return [];
  if(!Array.isArray(hits)||!hits.every(hit=>plainObject(hit)&&Number.isSafeInteger(hit.amount)&&hit.amount>0&&typeof hit.hot==="boolean"&&typeof hit.encounter==="string"&&hit.encounter))throw new RangeError("This component's recorded hits cannot be read.");
  return hits.map(({amount,hot,encounter})=>({amount,hot,encounter}));
}

// ---- Engine faults in play (issue #28, step 3; p. 53). An engine's faults are saved on its item as
// system.gas.faults, one record per kind: wear faults and the cooling and oil faults count the seconds the engine has
// run (`ran`), a transmission fault counts turns, a fuel fault also keeps the second it stops the engine, and a
// breakdown keeps the seconds left once the vehicle is down to 20 mph (null while it is still slowing).
// system.gas.stalled marks an engine a fuel fault has stopped; system.gas.ruined one that seized or broke down.
const FAULT_KINDS=["wearHour","wearTenMinutes","wearTwoMinutes","wearHalfMinute","transmission","cooling","oil","fuel","breakdown"];
const count=value=>Number.isSafeInteger(value)&&value>=0;
function faultRecord(record) {
  if(!plainObject(record)||!FAULT_KINDS.includes(record.key))return null;
  const {key}=record;
  if(key==="transmission")return count(record.turns)?{key,turns:record.turns}:null;
  if(key==="breakdown")return record.last===null||count(record.last)?{key,last:record.last}:null;
  if(!count(record.ran))return null;
  if(key==="oil")return typeof record.slick==="boolean"?{key,ran:record.ran,slick:record.slick}:null;
  if(key==="fuel")return Number.isSafeInteger(record.stopsAfter)&&record.stopsAfter>=4&&record.stopsAfter<=9?{key,ran:record.ran,stopsAfter:record.stopsAfter}:null;
  return {key,ran:record.ran};
}
// An engine item's saved faults. Throws on a record it cannot read, or on two of one kind.
export function engineFaults(item) {
  const saved=dataOf(item)?.gas?.faults;
  if(saved===undefined||saved===null)return [];
  const faults=Array.isArray(saved)?saved.map(faultRecord):[null];
  if(faults.includes(null)||new Set(faults.map(fault=>fault.key)).size!==faults.length)throw new RangeError("This engine's saved faults cannot be read.");
  return faults;
}
export const engineStalled=item=>dataOf(item)?.gas?.stalled===true;
export const engineRuined=item=>dataOf(item)?.gas?.ruined===true;
export const transmissionTurns=faults=>faults.find(fault=>fault.key==="transmission")?.turns??0;
export const breakingDown=faults=>faults.some(fault=>fault.key==="breakdown");
// Adds the fault a table result names. A fault of a kind the engine already has is not added twice: the one running
// carries on. `stopDie` is the die for a fuel fault's stopping time. Returns the new list and what happens at once.
export function addEngineFault(faults,key,{stopDie=null}={}) {
  choice(key,Object.keys(ENGINE_FAULTS),"engine fault");
  const kind=key==="breakdownFire"?"breakdown":key,result={faults:faults.map(fault=>({...fault})),added:false,smoke:key==="smoke",fire:key==="breakdownFire"};
  if(key==="smoke"||key==="grinding"||faults.some(fault=>fault.key===kind))return result;
  if(kind==="fuel"&&stopDie===null)throw new RangeError("A fuel fault needs its stopping die.");
  result.faults.push(kind==="transmission"?{key:kind,turns:0}:kind==="breakdown"?{key:kind,last:null}:kind==="oil"?{key:kind,ran:0,slick:false}:kind==="fuel"?{key:kind,ran:0,stopsAfter:die(stopDie)+ENGINE_FAULTS.fuel.stopsAfter.plus}:{key:kind,ran:0});
  result.added=true;
  return result;
}
// A fuel fault needs a stopping die when the engine has none running.
export const needsStopDie=(faults,key)=>key==="fuel"&&!faults.some(fault=>fault.key==="fuel");
// Between encounters, skip only whole seconds in which nothing can happen. The next second uses
// faultsSecond, including ties in saved order. A new wear fault joins the clocks on the next pass.
export function quietRunningTime(faults,remaining) {
  finite(remaining,"Seconds left",{min:0,integer:true});
  let seconds=remaining;
  for(const fault of faults) {
    const check=ENGINE_FAULTS[fault.key].recheck;
    if(!check)return {seconds:0,faults};
    seconds=Math.min(seconds,Math.max(0,check.seconds-fault.ran-1));
  }
  return {seconds,faults:faults.map(fault=>({...fault,ran:fault.ran+seconds}))};
}
// One second of a running engine's wear, cooling, oil and fuel faults, and one turn of a transmission fault or a
// breakdown. `dice` supplies each die as it is asked for: dice.seize(key), dice.fire(). Returns the new faults and
// the events of the second; rechecks due are returned for the caller to roll on the fault table. A breakdown is
// taken first, whatever its place in the list: once it has killed the engine no engine fault runs on, so one turn never
// ends the engine twice. A vehicle in flight cannot be slowed, so a breakdown that is still slowing waits.
export function faultsSecond(faults,{running,speed,turbo=false,burning=false,airborne=false,dice}) {
  nonnegative(speed,"Speed");
  const next=[],events={rechecks:[],seized:null,stalled:false,fire:false,fireCheck:null,slick:false,breakdownSpeed:null,engineDead:false,transmission:false};
  const breakdown=faults.find(fault=>fault.key==="breakdown");
  let broken=breakdown?{...breakdown}:null;
  if(broken) {
    const table=ENGINE_FAULTS.breakdown;
    if(broken.last===null) {
      if(!airborne) {
        events.breakdownSpeed=speed>table.floorSpeed?Math.max(table.floorSpeed,speed-table.slowing):speed;
        // A turn begun at the floor speed is the first of the last seconds; a turn spent slowing to it is not.
        if(speed<=table.floorSpeed)broken.last=table.lastSeconds-1;
        else if(events.breakdownSpeed<=table.floorSpeed)broken.last=table.lastSeconds;
      }
    } else {
      events.breakdownSpeed=Math.min(speed,table.floorSpeed);
      broken.last=Math.max(0,broken.last-1);
    }
    // The engine is dead: the breakdown is over and its record goes, so it can never count on.
    if(broken.last===0){events.engineDead=true;broken=null;}
  }
  for(const saved of faults) {
    const fault={...saved},table=ENGINE_FAULTS[fault.key];
    if(fault.key==="breakdown"){if(broken)next.push(broken);continue;}
    if(fault.key==="transmission"){fault.turns+=1;events.transmission=true;next.push(fault);continue;}
    if(!running||events.seized||events.engineDead){next.push(fault);continue;}
    fault.ran+=1;
    if(table.recheck){if(fault.ran>=table.recheck.seconds){fault.ran=0;events.rechecks.push({key:fault.key,modifier:table.recheck.modifier});}}
    else if(fault.key==="fuel") {
      if(!burning&&!events.fire){const roll=die(dice.fire());events.fireCheck={roll,chance:table.fireChance};events.fire=roll<=table.fireChance;}
      if(fault.ran>=fault.stopsAfter)events.stalled=true;
    } else {
      if(fault.key==="oil"&&!fault.slick&&fault.ran>=table.warningSeconds){fault.slick=true;events.slick=true;}
      const check=seizeCheck(fault.key,{seconds:fault.ran,roll:fault.ran>table.graceSeconds?dice.seize(fault.key):null,turbo});
      if(check.seized){events.seized=fault.key;if(fault.key==="oil"&&!fault.slick){fault.slick=true;events.slick=true;}}
    }
    next.push(fault);
  }
  return {faults:next,events};
}
