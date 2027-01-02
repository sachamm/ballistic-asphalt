// SPDX-License-Identifier: GPL-3.0-only
import {BOAT_BODY_NAMES,BOAT_PLANT_NAMES,BOAT_SOURCE,BOATS_OFFERED,WATERCRAFT_BODY_NAMES,isBoatHull,isWaterBody} from "../rules/boats.mjs";
import {HOVER_BODY_NAMES,HOVERCRAFT_OFFERED,isHoverBody} from "../rules/hovercraft.mjs";
import {GRASSHOPPER_SPEC,HELICOPTER_BODY_NAMES,HELICOPTERS_OFFERED,isGrasshopperEligibleBody,isHelicopterBody} from "../rules/helicopters.mjs";
import {gasEngineName,isGasEngine} from "../rules/gasoline.mjs";
import {builtBody} from "../rules/construction.mjs";
import {isCarTrailer,trailerWheels} from "../rules/car-trailers.mjs";
import {vehicleFamily} from "../rules/vehicles.mjs";

const names={...BOAT_BODY_NAMES,...WATERCRAFT_BODY_NAMES,...HOVER_BODY_NAMES,...HELICOPTER_BODY_NAMES};
const offered=body=>isWaterBody(body)?BOATS_OFFERED:isHoverBody(body)?HOVERCRAFT_OFFERED:HELICOPTERS_OFFERED;
const craft=body=>isWaterBody(body)||isHoverBody(body)||isHelicopterBody(body);
const words=key=>String(key).replace(/([a-z])([A-Z])/g,"$1 $2").toLowerCase();
const plantName=key=>key==="none"?"No power unit":BOAT_PLANT_NAMES[key]??(isGasEngine(key)?gasEngineName(key):words(key));

// Save derived wheels with the edit that changes them. A draft returning to
// land needs a legal starting count before the land wheel input reappears.
export function setCraftWheels(design,patch) {
  if(!patch||(!Object.hasOwn(patch,"body")&&!Object.hasOwn(patch,"retractableLandingGear")))return;
  const body=patch.body??design.body;
  if(craft(body)||(craft(design.body)&&patch.wheels==null)) {
    patch.wheels=isCarTrailer(body)?trailerWheels(body):builtBody({...design,...patch,wheels:undefined}).wheels;
  }
}

// `deluxeFamilies` are the vehicle families a Deluxe world allows; null in Classic, where the publication decides.
export function applyCraftDesigner(ctx,system,{gasAllowed,publications,deluxeFamilies=null}) {
  const d=system.design,body=d.body,locked=Boolean(system.initialized||system.originalConstruction?.chassis);
  const allowed=publications.has(BOAT_SOURCE.publication);
  const bodies=ctx.designChoices?.find(c=>c.name==="body");
  if(!bodies)return;
  bodies.options=bodies.options.filter(o=>o.value===body||!craft(o.value)||((deluxeFamilies?deluxeFamilies.has(vehicleFamily(o.value)):allowed)&&offered(o.value)))
    .map(o=>Object.hasOwn(names,o.value)?{...o,label:names[o.value]}:o);
  const flag=(name,label)=>ctx.designFlags.push({name,label,locked,checked:Boolean(d[name])});
  const select=(name,label,values)=>ctx.designChoices.push({name,label,locked,options:values.map(value=>({value,label:words(value),selected:value===d[name]}))});
  const number=(name,label,max)=> (ctx.craftNumbers??=[]).push({name,label,max,locked,value:d[name]??0});
  const choices=ctx.waterChoices??ctx.hoverChoices??ctx.helicopterChoices;
  if(choices) {
    ctx.craftWheels=choices.wheels;
    ctx.fixedCraftWheels=true;
    ctx.designChoices=ctx.designChoices.filter(c=>!["tire","hitch","hitchRelease"].includes(c.name));
    ctx.designFlags=ctx.designFlags.filter(f=>choices.flag(f.name));
  }
  if(d.grasshopper||(allowed&&HELICOPTERS_OFFERED&&isGrasshopperEligibleBody(body)))flag("grasshopper","Convertible helicopter");
  const plant=ctx.designChoices.find(c=>c.name==="plant");
  if(!choices&&!d.grasshopper) {
    // Switching back to land leaves the previous power unit until the owner
    // chooses a replacement. Keep it visible even when it cannot be built.
    if(plant&&d.plant&&!plant.options.some(o=>o.value===d.plant))
      plant.options.push({value:d.plant,label:plantName(d.plant)+" (choose a replacement)",selected:true});
    return;
  }
  if(plant) {
    const keys=new Set(d.grasshopper?GRASSHOPPER_SPEC.allowedPlants:choices.plant);
    if(d.plant)keys.add(d.plant);
    plant.options=[...keys].filter(k=>gasAllowed||!isGasEngine(k)||k===d.plant)
      .map(value=>({value,label:plantName(value),selected:value===d.plant}));
  }
  if(ctx.waterChoices) {
    if(isBoatHull(body)) {
      select("boatTop","Boat top",choices.boatTop);
      number("propellers","Propellers",2);
      for(const k of ["boatDeck","jetDrive","twinHull","weightedKeel"])flag(k,words(k));
    }
    flag("hydrofoils","Hydrofoils");
    flag("metalHydrofoils","Metal hydrofoils");
  }
  if(ctx.hoverChoices) {
    select("thrustFans","Thrust fans",choices.thrustFans);
    select("skirtType","Skirt type",choices.skirtType);
    for(const k of ["turbofans","skirtFireproof","verticalStabilizer"])flag(k,words(k));
  }
  if(ctx.helicopterChoices) {
    flag("cacr","Coaxial counter-rotating rotors");
    flag("stowaway","collapsible kit");
    for(const k of ["improvedTail","pontoons","retractableLandingGear"])flag(k,words(k));
    number("extraMainBlades","Extra main blades",3);
    number("extraTailBlades","Extra tail blades",3);
    number("maneuverFoils","Maneuver foils");
    number("mainRotorArmor","Main rotor armor",10);
    number("tailRotorArmor","Tail rotor armor",10);
  }
}
