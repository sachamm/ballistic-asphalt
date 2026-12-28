// SPDX-License-Identifier: GPL-3.0-only
// Design rules for ten-wheel trucks and buses (issue #28; Compendium 1990 pp. 60-62 and 64, in our words; every
// number read from the page images). Pure: nothing here reads a record, and nothing in play uses it yet.
// - A ten-wheel truck is a cab with a load bed fixed to it. A bus is one body. Both run on ten truck tires, with
//   the one suspension their body price includes, at handling class 1 (pp. 60, 62, 64).
// - Their power plants are rated by the heaviest vehicle they can move, not by power factors (p. 61). Top speed is
//   200 x that weight / (that weight + the vehicle's weight). They gain 2.5 mph a turn below 25 mph and 5 mph a turn
//   from there.
// - A stronger chassis costs half or all of the body price again and carries a tenth or a fifth more (pp. 60, 62).
// - A truck's cab and bed are armored apart, six places each; the bed's armor has its own price (pp. 60-62). A bus
//   of 30 or 40 feet is armored in ten places (p. 64; module/rules/armor-locations.mjs).
import {finite,choice} from "./validation.mjs";
import {metalFactors} from "./metal-finish.mjs";
import {ARMOR as ARMOR_FACTORS} from "./armor-types.mjs";
import {BASE_FACINGS,BED_FACINGS,bodyFacings,isBedFacing} from "./armor-locations.mjs";
import {TRUCK_GAS_ENGINES,TRUCK_STEPS,TRUCK_TURBO_STEPS,gasEngine,isTruckEngine} from "./gasoline.mjs";
import {isTractorBody,isSemiTrailer} from "./big-rigs.mjs";
import {CLASSIC_RULESET,isDeluxeRuleset} from "./ruleset.mjs";

const rows=table=>Object.freeze(Object.fromEntries(Object.entries(table).map(([key,row])=>[key,Object.freeze(row)])));
const DELUXE_TRUCK_TIRES=rows({standard:[150,60,6],reinforced:[300,80,9],resistant:[600,100,14],solid:[1500,150,18]});
const DELUXE_ARMOR_KEYS=Object.freeze(["plastic","fireproof","reflective","reflectiveFireproof"]);
const DELUXE_BUS_MAX_TURRETS=Object.freeze({minibus:1,bus30:2,bus40:2});
export const OVERSIZED_SOURCE=Object.freeze({publication:"compendium-2e-1990",page:60});
// Parts a bus cannot be given, by equipment kind, with the reason the designer shows (issue #28).
// - The pages rule three out: a car-top carrier is for cars (p. 88), active suspension is for cars, cycles and trikes
//   (p. 87), and the braking computer is not for oversized vehicles (p. 87).
// - Overdrive (p. 90) is worked out from power factors, which a truck plant does not have, and the heavy-duty
//   transmission (p. 89) gives a car the acceleration a bus already has. These two are our readings.
export const BUS_REFUSED_KINDS=Object.freeze({carTopCarrier:"A car-top carrier fits only a car.",activeSuspension:"Active suspension is made for cars, cycles and trikes, not for a bus.",brakeControl:"The braking computer cannot be fitted to a bus.",
  overdrive:"Overdrive is worked out from power factors, which a truck plant does not have.",heavyTransmission:"A heavy-duty transmission gives a car a truck's pulling power; a bus already has it."});
// Counter lengths in feet (p. 64 names the two long buses by their length). The page gives no length for the
// minibus, which keeps a car's counter.
export const BUS_LENGTHS=Object.freeze({bus30:30,bus40:40});
// A ten-wheel truck's counter (p. 61's diagram): a cab of 7.5 feet and the 15 feet of its bed. It is this long with
// no bed too: the frame and the eight back wheels are still there.
export const TRUCK_LENGTH=22.5;
export const OVERSIZED_WHEELS=10;
export const OVERSIZED_HANDLING_CLASS=1;
// Truck tires (p. 61): [price, weight, damage points] for one tire. The five types cars have, under the same names.
export const TRUCK_TIRES=rows({standard:[150,60,8],reinforced:[300,80,12],resistant:[600,100,18],solid:[1500,150,24],plasticCore:[3000,300,40]});
// Electric truck plants (p. 61): [price, weight, spaces, damage points, heaviest vehicle moved].
export const TRUCK_PLANTS=rows({truckSmall:[8000,2500,8,16,15000],truckMedium:[10000,2800,9,18,20000],truckRegular:[15000,3000,10,20,40000],truckLarge:[20000,3500,13,26,60000],truckSuper:[25000,4000,16,32,80000]});
// Truck combustion engines (p. 61): the same columns, then miles to the gallon. The table and the engine's
// modifications are in module/rules/gasoline.mjs, with every other combustion engine.
export const TRUCK_ENGINES=TRUCK_GAS_ENGINES;
// Cabs of ten-wheel trucks (p. 60): [price, weight, heaviest loaded weight, spaces, armor price, armor weight].
export const TRUCK_CABS=rows({cabOverEngine:[10500,3000,15000,17,30,14],cabLongHood:[12500,3200,16500,20,32,15]});
// Load beds, all 15 feet long (p. 61): [price, weight, spaces]. An open bed's spaces are a safe load, not a limit.
export const TRUCK_BEDS=rows({open:[1100,750,20],box:[2300,1150,30],chilled:[3800,1350,25],tank:[6150,1900,25],tipper:[4000,2300,30]});
// A bed's armor costs the same whatever the bed (p. 61): price and weight of one point.
export const BED_ARMOR=Object.freeze({cost:30,weight:14});
// An open bed may fit an armored weapon enclosure at its rear (p. 62): up to six spaces of weapons, armored across
// six faces at $11 and 5 lb a point, adjusted for the cab's armor type.
export const OPEN_BED_BOX_SPACES=6;
export const OPEN_BED_BOX_ARMOR=Object.freeze({cost:11,weight:5});
// An open bed loaded past its safe figure may shed its load (p. 61): at each maneuver or hazard of this difficulty
// or more one die is thrown, and the load falls on a result up to one for each full five spaces over.
export const SPILL_DIFFICULTY=3;
export const SPILL_STEP=5;
export const spillChance=over=>Number.isFinite(over)?Math.min(6,Math.floor(Math.max(0,over)/SPILL_STEP)):0;
// What falls: `die` is the one die and `keep` the two dice of spaces that stay on the bed. `cargo` lists the loose
// items in their order, each {id,spaces}; an item stays whole while it still fits in what is kept, and falls whole
// when it does not.
export function bedSpill({over,die,keep,cargo=[]}) {
  const chance=spillChance(over);
  if(!chance||die>chance)return {chance,falls:false,kept:null,fallen:[]};
  let held=0;const fallen=[];
  for(const row of cargo){if(held+row.spaces<=keep)held+=row.spaces;else fallen.push(row.id);}
  return {chance,falls:true,kept:held,fallen};
}
// Doors in the back of a cab open into the bed (p. 61): a price, with no weight and no space.
export const CAB_DOORS_COST=200;
// A tank bed needs this many points in each of its places (p. 61).
export const TANK_MINIMUM_ARMOR=20;
// A tipping bed keeps all but this many spaces for cargo, and has no top (p. 61).
export const TIPPER_WEAPON_SPACES=5;
// Buses (p. 64): the same columns as cabs.
export const BUS_BODIES=rows({minibus:[4000,3000,12000,35,32,14],bus30:[5000,4000,16000,45,35,17],bus40:[7000,5500,21000,60,40,18]});
// Chassis (pp. 60, 62): [share of the body price added, share of the loaded weight added].
export const OVERSIZED_CHASSIS=rows({standard:[0,0],heavy:[0.5,0.1],extraHeavy:[1,0.2]});
// Each person in the crew takes two spaces and 150 lb; each bus passenger, with luggage and aisle, two spaces and
// 200 lb (pp. 62, 64). Luxury bus seating (Truck Stop sec. 3) takes 3 spaces, 200 lb and $500 per passenger.
export const CREW_SPACES=2;
export const CREW_WEIGHT=150;
export const BUS_PASSENGER_SPACES=2;
export const BUS_PASSENGER_WEIGHT=200;
export const LUXURY_BUS_PASSENGER_SPACES=3;
export const LUXURY_BUS_PASSENGER_WEIGHT=200;
export const LUXURY_BUS_PASSENGER_COST=500;

export const isBusBody=body=>Object.hasOwn(BUS_BODIES,body);
export const isTruckPlant=plant=>Object.hasOwn(TRUCK_PLANTS,plant);
// Whether the designer offers the bus bodies. All three buses are offered together (Sacha's ruling, 2026-12-25;
// Q175 enabled after live Foundry v14 checks passed on #186 comment 8087688347).
export const BUSES_OFFERED=true;
// Our own names for the bodies and the plants.
export const BUS_BODY_NAMES=Object.freeze({minibus:"minibus",bus30:"30-foot bus",bus40:"40-foot bus"});
export const TRUCK_PLANT_NAMES=Object.freeze({truckSmall:"truck plant, small",truckMedium:"truck plant, medium",truckRegular:"truck plant, regular",truckLarge:"truck plant, large",truckSuper:"truck plant, super"});
// A truck is refused what a bus is, for the same reasons (the pages speak of oversized vehicles).
export const TRUCK_REFUSED_KINDS=Object.freeze({...Object.fromEntries(Object.entries(BUS_REFUSED_KINDS).map(([kind,reason])=>[kind,reason.replaceAll("a bus","a truck")])),carTopCarrier:BUS_REFUSED_KINDS.carTopCarrier});
export const TRUCK_NEEDS_TRUCK_PLANT="A truck takes a truck power plant or a truck engine.";
export const BUS_NEEDS_TRUCK_PLANT="A bus takes a truck power plant or a truck engine.";
export const TRUCK_PLANT_NEEDS_BUS="A truck power plant fits only a bus.";
export const TRUCK_ENGINE_NEEDS_BUS="A truck engine fits only a bus.";
// What the designer offers for a bus (pp. 60-62, 64): no light chassis, the one suspension its price includes,
// the five truck plants, of the tire options only steel belts and fireproofing, and the three options any body may
// have: streamlining, sloped armor and a lightweight frame (pp. 50-51). A choice the record already
// holds stays in its list, so the sheet shows what is saved and the designer's problems say what is wrong with it.
export const BUS_CHASSIS=Object.freeze(["standard","heavy","extraHeavy"]);
export const BUS_DESIGN_FLAGS=Object.freeze(["steelbelt","tireFireproof","streamlined","sloped","lightFrame"]);
const kept=(offered,current)=>current===undefined||current===""||offered.includes(current)?[...offered]:[...offered,current];
export function busDesignerChoices(design={}) {
  if(!isBusBody(design.body))throw new RangeError(`Not a bus body: ${design.body}`);
  return {chassis:kept(BUS_CHASSIS,design.chassis),suspension:kept(["heavy"],design.suspension),plant:kept([...Object.keys(TRUCK_PLANTS),...Object.keys(TRUCK_GAS_ENGINES)],design.plant),
    flag:name=>BUS_DESIGN_FLAGS.includes(name)||Boolean(design[name]),wheels:OVERSIZED_WHEELS};
}
export const TRUCK_DESIGN_FLAGS=Object.freeze([...BUS_DESIGN_FLAGS,"cabDoors","bedBox"]);
export function truckDesignerChoices(design={}) {
  if(!isTruckCab(design.body))throw new RangeError(`Not a truck cab: ${design.body}`);
  return {chassis:kept(BUS_CHASSIS,design.chassis),suspension:kept(["heavy"],design.suspension),plant:kept([...Object.keys(TRUCK_PLANTS),...Object.keys(TRUCK_GAS_ENGINES)],design.plant),
    bed:kept(["",...Object.keys(TRUCK_BEDS)],design.bed??""),
    flag:name=>TRUCK_DESIGN_FLAGS.includes(name)||Boolean(design[name]),wheels:OVERSIZED_WHEELS};
}
export const isTruckCab=body=>Object.hasOwn(TRUCK_CABS,body);
// A ten-wheel truck that loses control braking goes to the second crash table, not the first (p. 18).
export const TRUCK_BRAKING_CRASH_TABLE=2;
export const TRUCKS_OFFERED=true;
// Our own names for the cabs and the beds.
export const TRUCK_CAB_NAMES=Object.freeze({cabOverEngine:"truck cab, flat front",cabLongHood:"truck cab, long hood"});
export const TRUCK_BED_NAMES=Object.freeze({open:"open bed",box:"box bed",chilled:"chilled box bed",tank:"tank bed",tipper:"tipping bed"});
export const isTruckBed=bed=>Object.hasOwn(TRUCK_BEDS,bed);
// A cab as a row of the designer's body table, like busBodyRow below. Its cargo spaces are its bed's, which the
// designer's sums add.
export function truckCabRow(body) {
  const [cost,weight,load,spaces,armorCost,armorWeight]=TRUCK_CABS[choice(body,Object.keys(TRUCK_CABS),"truck cab")];
  return [cost,weight,load,spaces,0,armorCost,armorWeight];
}
// The armor places a bed has (p. 61): all six, only the underbody on an open bed, and no top on a tipping bed.
export function bedArmorPlaces(bed) {
  if(!isTruckBed(bed))return [];
  return bed==="open"?["underbodyBack"]:bed==="tipper"?BED_FACINGS.filter(place=>place!=="topBack"):[...BED_FACINGS];
}
// What a truck's bed adds to the designer's sums, and what is wrong with it. `armor` and `metal` are points by
// place; `factors` the plastic type's price and weight factors and `metalCost` the metal's price factor (plain
// metal's unless given).
// - A bed has its own price and weight and no load of its own (p. 61).
// - Its armor is $30 and 14 lb a point whatever the bed, in the cab's armor type (p. 61; reading 110).
export function truckBedSums({bed="",armor={},metal={}},{factors=[1,1],metalCost=metalFactors("plain")[0]}={}) {
  const errors=[],none={cost:0,weight:0,spaces:0,armorCost:0,armorWeight:0,errors};
  // Every place is checked as a count first, the ones this bed cannot armor included.
  points(armor,BED_FACINGS,"Bed armor");points(metal,BED_FACINGS,"Bed metal armor");
  const on=place=>(armor?.[place]??0)+(metal?.[place]??0);
  if(bed===""){if(BED_FACINGS.some(place=>on(place)>0))errors.push("Bed armor needs a load bed.");return none;}
  if(!isTruckBed(bed)){errors.push(`Unknown load bed: ${bed}`);return none;}
  const [cost,weight,spaces]=TRUCK_BEDS[bed],places=bedArmorPlaces(bed);
  if(BED_FACINGS.some(place=>!places.includes(place)&&on(place)>0))errors.push(bed==="open"?"An open bed is armored underneath only.":"A tipping bed has no top to armor.");
  if(bed==="tank"&&places.some(place=>on(place)<TANK_MINIMUM_ARMOR))errors.push(`A tank bed needs at least ${TANK_MINIMUM_ARMOR} points of armor in each place.`);
  const plastic=points(armor,places,"Bed armor"),steel=points(metal,places,"Bed metal armor");
  return {cost,weight,spaces,armorCost:plastic*BED_ARMOR.cost*factors[0]+steel*BED_ARMOR.cost*metalCost,armorWeight:plastic*BED_ARMOR.weight*factors[1]+steel*BED_ARMOR.weight*5,errors};
}
// What an open bed's armored weapon box adds to the designer's sums (p. 62). The box itself carries no separate
// price or weight; its six armor places are priced at $11 and 5 lb a point in the cab's armor type (reading 179).
export function openBedBoxSums({bed="",bedBox=false,armor={},metal={}}={},{factors=[1,1],metalCost=metalFactors("plain")[0]}={}) {
  const errors=[],none={cost:0,weight:0,armorCost:0,armorWeight:0,errors};
  const plastic=points(armor,BASE_FACINGS,"Armored box armor"),steel=points(metal,BASE_FACINGS,"Armored box metal armor");
  if(!bedBox) {
    if(plastic>0||steel>0)errors.push("Armored box armor requires an armored box on an open bed.");
    return none;
  }
  if(bed!=="open"){errors.push("An armored box can only be mounted on an open bed.");return none;}
  return {cost:0,weight:0,armorCost:plastic*OPEN_BED_BOX_ARMOR.cost*factors[0]+steel*OPEN_BED_BOX_ARMOR.cost*metalCost,armorWeight:plastic*OPEN_BED_BOX_ARMOR.weight*factors[1]+steel*OPEN_BED_BOX_ARMOR.weight*5,errors};
}
export const isOversizedBody=body=>isBusBody(body)||isTruckCab(body)||isTractorBody(body)||isSemiTrailer(body);
// Per-point plastic armor cost and weight for a truck bed facing ($30, 14 lb; p. 61) or an open-bed armored weapon
// box ($11, 5 lb; p. 62); null for any other place, which uses its body or sidecar table.
export function truckArmorRate(body,facing,section="body") {
  if(section==="bedBox")return OPEN_BED_BOX_ARMOR;
  if(isTruckCab(body)&&section==="body"&&isBedFacing(facing))return BED_ARMOR;
  return null;
}

// Top speed (p. 61), kept to the 2.5 mph steps speeds use. Deluxe 1985 uses flat 100 mph when weight <= plantLoad.
export function oversizedTopSpeed(plantLoad,weight,{ruleset=CLASSIC_RULESET}={}) {
  finite(plantLoad,"Plant load",{min:Number.EPSILON});finite(weight,"Weight",{min:Number.EPSILON});
  if(isDeluxeRuleset(ruleset))return weight>plantLoad?0:100;
  return Math.floor(200*plantLoad/(plantLoad+weight)/2.5)*2.5;
}
// Acceleration at a speed (p. 61): 2.5 mph a turn until 25 mph is reached, 5 mph a turn from there. A truck engine
// with the truck turbocharger steps up at 10 mph and again, to 10 mph a turn, at 40 mph.
export function oversizedAcceleration(speed,{turbo=false}={}) {
  finite(speed,"Speed",{min:0});
  return (turbo?TRUCK_TURBO_STEPS:TRUCK_STEPS).find(([below])=>speed<below)[1];
}
// One tire with its options (p. 60): steel belting and fireproofing at the usual prices, never on a plastic-core
// tire; no radial or off-road truck tire is made. Deluxe 1985 uses 6/9/14/18 DP truck tires with no options.
export function truckTire(type,{steelbelt=false,fireproof=false,radial=false,offroad=false,slick=false,snowTire=false,ruleset=CLASSIC_RULESET}={}) {
  if(isDeluxeRuleset(ruleset)) {
    const [cost,weight,dp]=DELUXE_TRUCK_TIRES[choice(type,Object.keys(DELUXE_TRUCK_TIRES),"Deluxe truck tire")];
    const errors=[];
    if(steelbelt)errors.push("Steelbelted truck tires are not available in Original (Deluxe 1985).");
    if(fireproof)errors.push("Fireproof truck tires are not available in Original (Deluxe 1985).");
    if(radial||offroad||slick||snowTire)errors.push("Truck tires are not available as radial, off-road, racing, or snow tires.");
    const solid=type==="solid";
    return {cost,weight,dp,spikeImmune:solid,debrisImmune:solid,errors};
  }
  let [cost,weight,dp]=TRUCK_TIRES[choice(type,Object.keys(TRUCK_TIRES),"truck tire")];
  const errors=[];
  if(type==="plasticCore"&&(steelbelt||fireproof))errors.push("A plastic-core truck tire cannot be steelbelted or fireproofed.");
  if(steelbelt){cost*=1.5;weight*=1.5;dp=Math.floor(dp*1.25);}
  if(fireproof)cost*=2;
  return {cost,weight,dp,errors};
}
const points=(armor,places,name)=>places.reduce((sum,place)=>sum+finite(armor?.[place]??0,name,{min:0,integer:true}),0);

// A whole design's totals and problems. `body` is a bus body or a truck cab; a cab takes a `bed` ("" for none).
// `armor` is the body's or cab's points by place and `bedArmor` the bed's. `used` is the space its other parts
// take in the body or cab, `bedUsed` in the bed, and `otherWeight` and `otherCost` what those parts add.
export function oversizedDesign(options={}) {
  const deluxe=isDeluxeRuleset(options.ruleset??CLASSIC_RULESET);
  const {body,chassis="standard",plant,engineMods=[],tire="standard",steelbelt=false,tireFireproof=false,radial=false,offroad=false,slick=false,snowTire=false,bed="",armor={},bedArmor={},armorType="plastic",crew=1,passengers=0,luxuryPassengers=0,turrets=0,used=0,bedUsed=0,otherWeight=0,otherCost=0}=options;
  if(!isBusBody(body)&&!isTruckCab(body))throw new RangeError(`Invalid oversized body: ${body}`);
  const bus=isBusBody(body),[bodyCost,bodyWeight,load,spaces,armorCost,armorWeight]=(bus?BUS_BODIES:TRUCK_CABS)[body];
  const [chassisCost,chassisLoad]=OVERSIZED_CHASSIS[choice(chassis,Object.keys(OVERSIZED_CHASSIS),"chassis")];
  const [costFactor,weightFactor]=ARMOR_FACTORS[choice(armorType,Object.keys(ARMOR_FACTORS),"armor type")];
  for(const [value,name] of [[crew,"Crew"],[passengers,"Passengers"],[luxuryPassengers,"Luxury passengers"],[turrets,"Turrets"]])finite(value,name,{min:0,integer:true});
  for(const [value,name] of [[used,"Used spaces"],[bedUsed,"Used bed spaces"],[otherWeight,"Other weight"],[otherCost,"Other cost"]])finite(value,name,{min:0});
  const errors=[];
  if(deluxe&&!DELUXE_ARMOR_KEYS.includes(armorType))errors.push(`Armor type "${armorType}" is not available in Original (Deluxe 1985).`);
  if(deluxe&&bus&&turrets>DELUXE_BUS_MAX_TURRETS[body])errors.push(`A ${body} can mount at most ${DELUXE_BUS_MAX_TURRETS[body]} turret${DELUXE_BUS_MAX_TURRETS[body]===1?"":"s"}.`);
  // A truck engine carries its modifications in its own price, weight, spaces and rated load. Its fuel tank is one
  // of the other parts: count its price, weight and space there.
  const engine=!deluxe&&isTruckEngine(plant)?gasEngine(plant,engineMods):null;
  if(engine)errors.push(...engine.errors);
  let plantCost=0,plantWeight=0,plantSpaces=0,plantDP=0,plantLoad=0;
  if(deluxe&&!isTruckPlant(plant))errors.push(`Truck power plant "${plant}" is not available in Original (Deluxe 1985).`);
  else [plantCost,plantWeight,plantSpaces,plantDP,plantLoad]=engine?[engine.cost,engine.weight,engine.spaces,engine.dp,engine.load]:TRUCK_PLANTS[choice(plant,Object.keys(TRUCK_PLANTS),"truck plant")];
  let wheel={cost:0,weight:0,dp:0,errors:[]};
  if(deluxe&&!Object.hasOwn(DELUXE_TRUCK_TIRES,tire))errors.push(`Truck tire "${tire}" is not available in Original (Deluxe 1985).`);
  else wheel=truckTire(tire,{steelbelt,fireproof:tireFireproof,radial,offroad,slick,snowTire,ruleset:options.ruleset??CLASSIC_RULESET});
  errors.push(...wheel.errors);
  if(bus&&bed)errors.push("A bus has no load bed.");
  const carried=!bus&&bed?TRUCK_BEDS[choice(bed,Object.keys(TRUCK_BEDS),"load bed")]:null;
  const bodyPoints=points(armor,bus?bodyFacings(body):BASE_FACINGS,"Armor");
  // An open bed is armored underneath only; a tipping bed has no top (p. 61).
  const bedPlaces=!carried?[]:bed==="open"?["underbody"]:bed==="tipper"?BASE_FACINGS.filter(place=>place!=="top"):BASE_FACINGS;
  if(carried&&points(bedArmor,BASE_FACINGS.filter(place=>!bedPlaces.includes(place)),"Bed armor")>0)errors.push(bed==="open"?"An open bed is armored underneath only.":"A tipping bed has no top to armor.");
  if(!carried&&points(bedArmor,BASE_FACINGS,"Bed armor")>0)errors.push("Bed armor needs a load bed.");
  if(!carried&&bedUsed>0)errors.push("Bed cargo needs a load bed.");
  const bedPoints=carried?points(bedArmor,bedPlaces,"Bed armor"):0;
  if(bed==="tank"&&bedPlaces.some(place=>(bedArmor?.[place]??0)<TANK_MINIMUM_ARMOR))errors.push(`A tank bed needs at least ${TANK_MINIMUM_ARMOR} points of armor in each place.`);
  if(bus&&crew<1)errors.push("A bus needs a driver.");
  if(!bus&&crew<1)errors.push("A truck needs a driver.");
  if(!bus&&passengers>0)errors.push("Truck passengers are not built yet; count everyone in the cab as crew.");
  if(!bus&&luxuryPassengers>0)errors.push("Luxury bus seating fits only a bus.");
  const luxuryCount=bus?luxuryPassengers:0;
  const people=crew*CREW_WEIGHT+passengers*BUS_PASSENGER_WEIGHT+luxuryCount*LUXURY_BUS_PASSENGER_WEIGHT,seats=crew*CREW_SPACES+passengers*BUS_PASSENGER_SPACES+luxuryCount*LUXURY_BUS_PASSENGER_SPACES;
  const cost=bodyCost*(1+chassisCost)+plantCost+OVERSIZED_WHEELS*wheel.cost+bodyPoints*armorCost*costFactor+(carried?carried[0]:0)+bedPoints*BED_ARMOR.cost*costFactor+luxuryCount*LUXURY_BUS_PASSENGER_COST+otherCost;
  // One weight, to the next whole pound, for the report, the limits and the top speed alike.
  const rawWeight=bodyWeight+plantWeight+OVERSIZED_WHEELS*wheel.weight+bodyPoints*armorWeight*weightFactor+(carried?carried[1]:0)+bedPoints*BED_ARMOR.weight*weightFactor+people+otherWeight;
  const weight=deluxe?Math.round(rawWeight):Math.ceil(-1e-9+rawWeight);
  // A bed has no load of its own: the cab's chassis carries it all (p. 61).
  const maxLoad=Math.floor(load*(1+chassisLoad)),usedSpaces=plantSpaces+seats+used;
  if(weight>maxLoad)errors.push("Maximum chassis load exceeded.");
  if(plantLoad>0&&weight>plantLoad)errors.push("The power plant cannot move this weight.");
  if(usedSpaces>spaces)errors.push("Interior space exceeded.");
  if(carried&&bed!=="open"&&bedUsed>carried[2])errors.push("Load bed space exceeded.");
  const topSpeed=plantLoad>0?oversizedTopSpeed(plantLoad,weight,{ruleset:options.ruleset??CLASSIC_RULESET}):0;
  return {cost:Math.round(cost),weight,maxLoad,plantLoad,spaces,usedSpaces,bedSpaces:carried?carried[2]:0,bedUsed:carried?bedUsed:0,handlingClass:OVERSIZED_HANDLING_CLASS,wheels:OVERSIZED_WHEELS,tireDP:wheel.dp,plantDP,...(deluxe?{powerUnits:200,rechargeCost:100,maxTurrets:bus?DELUXE_BUS_MAX_TURRETS[body]:null}:{}),...(engine?{mpg:engine.mpg}:{}),
    topSpeed,acceleration:topSpeed>0||!deluxe?oversizedAcceleration(0):0,errors,valid:errors.length===0};
}
// An open bed loaded past its safe spaces may shed its load (p. 61): on each maneuver or hazard of difficulty 3 or
// more one die is rolled, and the load falls on this number or less. Two dice of spaces stay aboard.
export const OPEN_BED_SAFE_SPACES=20;
export function openBedSpillChance(loaded) {
  finite(loaded,"Loaded spaces",{min:0});
  return Math.min(6,Math.max(0,Math.floor((loaded-OPEN_BED_SAFE_SPACES)/5)));
}
export const openBedSpills=(loaded,die)=>finite(die,"Die",{min:1,max:6,integer:true})<=openBedSpillChance(loaded);
// A bus body as a row of the designer's body table: price, weight, load, spaces, cargo spaces (none), and the
// price and weight of a point of armor.
export function busBodyRow(body) {
  const [cost,weight,load,spaces,armorCost,armorWeight]=BUS_BODIES[choice(body,Object.keys(BUS_BODIES),"bus body")];
  return [cost,weight,load,spaces,0,armorCost,armorWeight];
}
// What the ground rules need to know of a design: whether it is oversized, and whether its truck tires are the solid
// or plastic-core ones that debris cannot damage (p. 61).
export function oversizedTerrain(design,{ruleset=CLASSIC_RULESET}={}) {
  const oversized=isOversizedBody(design?.body??"");
  if(isDeluxeRuleset(ruleset)) {
    const solid=oversized&&design?.tire==="solid";
    return {oversized,debrisProofTires:solid,spikeProofTires:solid};
  }
  return {oversized,debrisProofTires:oversized&&["solid","plasticCore"].includes(design?.tire)};
}
