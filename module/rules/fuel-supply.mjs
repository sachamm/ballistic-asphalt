// SPDX-License-Identifier: GPL-3.0-only
// Between encounters on a combustion engine (issue #28): the fuel a trip burns, a refuel, and a beam battery's
// recharge. Source: Compendium, second edition (1990), pp. 52 and 83; our readings are in docs/rules-sources.md.
// Pure rules.
import {finite} from "./validation.mjs";
import {FUEL_PRICE,LASER_BATTERY,gasEngine,gasEngineItem,gasEngineOf,engineStalled,engineRuined,mileage,fuelTankItem,tankState,transmissionLoss} from "./gasoline.mjs";

// Fuel is kept to a hundredth of a gallon.
const hundredths=value=>Math.round(value*100)/100;
const dataOf=item=>item?.system??item;

// The base mileage of an installed engine with its modifications (p. 52).
export function engineMileage(engine) {
  if(!gasEngineItem(engine))throw new RangeError("This vehicle has no combustion engine.");
  const {engine:key,mods}=dataOf(engine).gas;
  if(mods!==undefined&&mods!==null&&!Array.isArray(mods))throw new RangeError("This engine's modifications cannot be read.");
  return gasEngine(key,mods??[]).mpg;
}
// Miles per gallon at a steady speed, refusing a speed the vehicle cannot hold.
function steadyMileage({mpg,topSpeed,speed}) {
  finite(topSpeed,"Top speed",{min:Number.EPSILON});finite(speed,"Speed",{min:Number.EPSILON});
  if(speed>topSpeed)throw new RangeError("Travel at the vehicle's top speed or slower.");
  const perGallon=mileage(mpg,topSpeed,speed);
  if(!(perGallon>0))throw new RangeError("This engine gets no mileage at that speed.");
  return perGallon;
}
// Gallons a trip burns: its miles over the mileage at that speed, rounded up to a hundredth of a gallon.
export function tripFuel({mpg,topSpeed,speed,miles}) {
  finite(miles,"Miles",{min:Number.EPSILON});
  const perGallon=steadyMileage({mpg,topSpeed,speed});
  return {mpg:perGallon,gallons:Math.max(0.01,Math.ceil(miles/perGallon*100-1e-9)/100)};
}
// A trip is one steady leg. A forced slowdown ends it at that second. A dead engine
// takes precedence over a simultaneous stall, just as it does at the end of a turn.
export function tripFaultOutcome({events,fire,stopped},{speed,acceleration,topSpeed,turns}) {
  const performance=events.transmission?transmissionLoss({acceleration,topSpeed,turns}):null;
  let stop="";
  if(stopped)stop=events.seized?"the engine seized":"the engine broke down";
  else if(events.stalled)stop="the engine stalled";
  else if(fire)stop="the vehicle caught fire";
  else if(events.breakdownSpeed!==null&&events.breakdownSpeed<speed)stop="the engine is breaking down and losing speed";
  else if(performance&&performance.topSpeed<speed)stop="the transmission can no longer hold that speed";
  return {performance,stop};
}
// Whole miles the fuel left lasts at a speed.
export const fuelRange=({fuel,mpg,topSpeed,speed})=>Math.floor(finite(fuel,"Fuel",{min:0})*steadyMileage({mpg,topSpeed,speed})+1e-9);

// The installed tanks an engine can draw on or a pump can fill, in the vehicle's own order: not stowed as cargo,
// not on a sidecar and not destroyed. A breached tank that still has DP holds fuel (p. 52).
export function usableTanks(items) {
  return items.filter(item=>fuelTankItem(item)&&dataOf(item).location!=="cargo"&&!dataOf(item).onSidecar)
    .map(item=>({id:item.id??item._id,...tankState(item)})).filter(tank=>!(tank.breached&&tank.dp===0));
}
// Takes `gallons` out of the tanks in order. Returns each changed tank's new fuel, or throws when they hold less.
export function drawFuel(tanks,gallons) {
  finite(gallons,"Fuel",{min:0});
  let left=hundredths(gallons);const changes=[];
  for(const tank of tanks) {
    if(left<=0)break;
    const taken=Math.min(tank.fuel,left);
    if(taken<=0)continue;
    left=hundredths(left-taken);changes.push({id:tank.id,fuel:Math.max(0,hundredths(tank.fuel-taken))});
  }
  if(left>0)throw new RangeError("The tanks do not hold that much fuel.");
  return changes;
}
// A refuel (p. 52: $40 a gallon). Fills the tanks in order, all the way or by `gallons` in all. Returns each changed
// tank's new fuel, the gallons bought and their price to the cent.
export function refuel(tanks,gallons=null) {
  // Room is counted tank by tank, to the hundredth, so it is exactly what the tanks below can take.
  const room=hundredths(tanks.reduce((sum,tank)=>sum+Math.max(0,hundredths(tank.gallons-tank.fuel)),0));
  if(room<=0)throw new RangeError("The fuel tanks are full.");
  const wanted=gallons===null||gallons===undefined?room:hundredths(finite(gallons,"Gallons",{min:0.01}));
  if(wanted<=0)throw new RangeError("Buy at least a hundredth of a gallon.");
  if(wanted>room)throw new RangeError(`The tanks have room for ${room} gallons.`);
  let left=wanted;const changes=[];
  for(const tank of tanks) {
    if(left<=0)break;
    const added=Math.min(hundredths(tank.gallons-tank.fuel),left);
    if(added<=0)continue;
    // A tank filled to the top holds its capacity exactly.
    left=hundredths(left-added);changes.push({id:tank.id,fuel:Math.min(tank.gallons,hundredths(tank.fuel+added))});
  }
  return {changes,gallons:wanted,cost:Math.round(wanted*FUEL_PRICE*100)/100};
}
// A beam battery's recharge (p. 83): $10 and two minutes a battery, whatever charge is left.
export function batteryRecharge(batteries) {
  finite(batteries,"Laser batteries",{min:1,integer:true});
  return {cost:batteries*LASER_BATTERY.rechargeCost,minutes:batteries*LASER_BATTERY.rechargeSeconds/60};
}
// Working beam batteries installed in the vehicle.
export const workingBatteries=items=>items.filter(item=>dataOf(item).kind==="laserBattery"&&dataOf(item).location!=="cargo"&&!dataOf(item).onSidecar&&dataOf(item).durability?.value>0)
  .reduce((sum,item)=>sum+(dataOf(item).quantity??1),0);

// What the vehicle sheet shows under Campaign service, or null on a vehicle without a combustion engine. A record
// that cannot be read gives {error} instead of throwing.
export function fuelSupplyView(vehicle,items) {
  const engine=gasEngineOf(items);
  if(!engine)return null;
  try {
    const tanks=usableTanks(items),capacity=tanks.reduce((sum,tank)=>sum+tank.gallons,0),fuel=hundredths(tanks.reduce((sum,tank)=>sum+tank.fuel,0)),room=hundredths(tanks.reduce((sum,tank)=>sum+Math.max(0,hundredths(tank.gallons-tank.fuel)),0));
    const batteries=workingBatteries(items),power=vehicle.power??{},charged=!(power.value<power.max);
    const running=dataOf(engine).durability?.value>0&&!engineStalled(engine)&&!engineRuined(engine);
    return {speed:vehicle.topSpeed,cruising:Math.round(vehicle.topSpeed*0.6*10)/10,mpg:engineMileage(engine),fuel,capacity,room,full:room<=0,tanks:tanks.length,
      refuelCost:Math.round(room*FUEL_PRICE*100)/100,canDrive:running&&tanks.length>0&&vehicle.topSpeed>0,
      battery:batteries&&power.max>0?{full:charged,...batteryRecharge(batteries)}:null};
  } catch(error) {
    return {error:"This vehicle's engine or tank record cannot be read; the GM must review it."};
  }
}
