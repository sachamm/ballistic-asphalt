// SPDX-License-Identifier: GPL-3.0-only
// A second power plant (Deluxe, 1985, p. 30; issue #27). Two plants are aboard and one runs. The running one is the
// item of kind "plant", as on any vehicle; the idle one is of kind "reservePlant" and holds its own charge. The second
// plant is always the item with a `plantType`; the vehicle's own plant is the one its design names. Pure helpers
// only; our readings are in docs/rules-sources.md.
import {vehicleFamily} from "./vehicles.mjs";
import {isGasEngine} from "./gasoline.mjs";
import {isOversizedBody} from "./oversized.mjs";
import {isCarTrailer} from "./car-trailers.mjs";
import {plantDrowned} from "./drowning.mjs";
import {CLASSIC_RULESET,isDeluxeRuleset} from "./ruleset.mjs";
import {DELUXE_POWER_UNITS} from "./deluxe/construction-light.mjs";

export const SECOND_PLANT_SOURCE=Object.freeze({publication:"deluxe-1985",page:30});
export const IDLE_PLANT="reservePlant";
// Where a plant in the cargo area is, and what that adds to its price, weight and spaces.
export const CARGO_PLANT="cargoPlant";
export const CARGO_PLANT_EXTRA=Object.freeze({cost:500,weight:200,spaces:4});
const data=item=>item?.system??item;
const idOf=item=>item.id??item._id;
const installed=item=>data(item).location!=="cargo"&&!data(item).onSidecar;
export const plantItem=item=>["plant",IDLE_PLANT].includes(data(item)?.kind);
export const secondPlantItem=item=>plantItem(item)&&Boolean(data(item).plantType);
export const inCargoArea=item=>secondPlantItem(item)&&data(item).location===CARGO_PLANT;
export const secondPlant=items=>items.find(item=>secondPlantItem(item)&&installed(item))??null;
export const idlePlant=items=>items.find(item=>data(item).kind===IDLE_PLANT&&installed(item))??null;
export const runningPlant=items=>items.find(item=>data(item).kind==="plant"&&installed(item))??null;
// Whether the second plant is the one running, and its type if so.
export const runningPlantType=items=>data(runningPlant(items))?.plantType??"";

// What each type stores and gives, from the power plant table: [price, weight, spaces, DP, power factors].
// In Deluxe 1985 all electric plants store 200 PU.
export const plantUnits=(type,[,,spaces,dp],{ruleset=CLASSIC_RULESET}={})=>isDeluxeRuleset(ruleset)?DELUXE_POWER_UNITS:type.startsWith("cycle")?dp*25:spaces*50;
export function secondPlantSystem(type,row,{cargo=false,ruleset=CLASSIC_RULESET}={}) {
  const [cost,weight,spaces,dp]=row,extra=cargo?CARGO_PLANT_EXTRA:{cost:0,weight:0,spaces:0},units=plantUnits(type,row,{ruleset});
  return {kind:IDLE_PLANT,plantType:type,repairClass:"plant",...(cargo?{location:CARGO_PLANT}:{}),cost:cost+extra.cost,weight:weight+extra.weight,spaces:spaces+extra.spaces,power:{value:units,max:units},durability:{value:dp,max:dp}};
}

// The item's price for a repair, whichever of the two it is.
export const plantItemPrice=(item,ownPrice)=>data(item).plantType?data(item).cost:ownPrice;

export function secondPlantErrors(items,{body="midsize",plant="",cargoSpaces=0,extraCells=false,highOutputCells=false,capacitors=0}={}) {
  const units=items.filter(item=>secondPlantItem(item)&&data(item).location!=="cargo");
  if(!units.length)return [];
  const errors=[],family=vehicleFamily(body);
  if(units.reduce((sum,item)=>sum+(data(item).quantity??1),0)>1)errors.push("A vehicle takes one second power plant.");
  if(units.some(item=>data(item).onSidecar))errors.push("A second power plant goes in the vehicle, not on its sidecar.");
  if(!["car","trike"].includes(family)||isOversizedBody(body)||isCarTrailer(body))errors.push("A second power plant fits only a car, pickup, van, camper or trike.");
  else if(units.some(item=>data(item).plantType.startsWith("cycle")!==(family==="trike")))errors.push("The second power plant does not match the vehicle family.");
  if(isGasEngine(plant))errors.push("A second power plant goes with an electric power plant.");
  if(extraCells||highOutputCells||capacitors)errors.push("A second power plant cannot be fitted with extra power cells, high-output cells or acceleration capacitors.");
  if(units.some(inCargoArea)&&!(cargoSpaces>0))errors.push("This body has no cargo area for a power plant.");
  return errors;
}

// The groups of parts a hit can reach: a plant in the cargo area with the cargo, and the two others together.
export function plantGroups(items) {
  const plants=items.filter(plantItem),cargo=plants.filter(inCargoArea),rest=plants.filter(item=>!inCargoArea(item));
  const rear=rest.some(item=>data(item).location==="rearPlant");
  return {front:rear?[]:rest,rear:rear?rest:[],cargo};
}

// The idle plant, while it works: it drowns out and dries with the running one.
const workingIdle=items=>{const idle=idlePlant(items);return idle&&data(idle).durability?.value>0&&!plantDrowned(runningPlant(items))?idle:null;};
// The idle plant when it is set to feed the lasers and other electronics, or null.
export const feedingPlant=items=>data(secondPlant(items))?.feedsElectronics===true?workingIdle(items):null;
// The charge the vehicle would have by changing over to its idle plant.
export const backupCharge=items=>Math.max(0,data(workingIdle(items))?.power?.value??0);

// Changing over: the idle plant runs on its own charge and the other keeps what it had left. `service`: between
// encounters, when the vehicle's own plant can be put back even destroyed, so that it can be replaced.
export function planPlantSwitch(system,items,{service=false}={}) {
  const from=runningPlant(items),to=idlePlant(items),second=secondPlant(items);
  if(!second||!from||!to)throw new Error("This vehicle does not have two power plants.");
  if(data(to).durability.value<1&&!(service&&!secondPlantItem(to)))throw new Error("The other power plant is destroyed.");
  if(plantDrowned(from))throw new Error("Both power plants are drowned out until the vehicle's plant dries.");
  const charge=({value=0,max=0}={})=>({value:Math.max(0,value),max:Math.max(0,max)}),old=charge(system.power),next=charge(data(to).power);
  const side=(running,idle,power,held)=>({power,items:[{_id:idOf(running),system:{kind:"plant"}},{_id:idOf(idle),system:{kind:IDLE_PLANT,power:{...held}}}]});
  return {from,to,after:side(to,from,next,old),before:side(from,to,old,next)};
}
// Taking either plant out or buying one needs the vehicle's own plant running, as its records name that one.
export const SWITCH_BACK="Switch back to the vehicle's own power plant first.";
export const plantServiceRefusal=items=>runningPlantType(items)?SWITCH_BACK:"";
