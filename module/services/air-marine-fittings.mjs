// SPDX-License-Identifier: GPL-3.0-only
import {CATALOG,wingDP,wingPair,rotorCamera,marineNoise,mastSight} from "../rules/air-marine-fittings.mjs";
import {blueGreenLaserCost,isBoatHull} from "../rules/boats.mjs";
import {isHelicopterBody} from "../rules/helicopters.mjs";
import {catalogueKey} from "../rules/mixed-loads.mjs";
import {choice} from "../rules/validation.mjs";
import {requireAllowedSource} from "../rules/publications.mjs";
import {chargeBlast,catalogTorpedo,depthCharge,marineFlags,roundPosition} from "../rules/naval-ordnance.mjs";

const installed=item=>item.system.location!=="cargo";
const working=item=>installed(item)&&item.system.durability.value>0;
export const tuningLaser=item=>item?.type==="weapon"&&item.system.kind==="laser"&&working(item)&&
  item.system.naval?.blueGreen&&item.system.naval?.underwater;
const facingLaser=item=>item?.type==="weapon"&&item.system.kind==="laser"&&!item.system.personal&&installed(item)&&
  !item.system.naval?.blueGreen&&["front","rear","left","right"].includes(item.system.mount);
const xrayLaser=data=>/xray/i.test(catalogueKey(data)??"");
const component=(name,page,system)=>({type:"component",name,flags:marineFlags(page),system});
const COMPENDIUM="compendium-2e-1990";
const marineKinds=["propSilencer","depthCharge","rotorCamera"];
export const craftFitted=actor=>actor.system.design.externalKeel||actor.system.design.weaponWingSize||
  actor.items.some(item=>marineKinds.includes(item.system.kind)||item.system.naval?.type&&!item.system.naval.compendium);

export function craftView(actor,state,allowed,gm) {
  const design=actor.system.design,boat=isBoatHull(design.body),heli=isHelicopterBody(design.body);
  if(!boat&&!heli)return null;
  const edit=!actor.system.initialized&&!state.active&&allowed.has(CATALOG);
  const items=actor.items.filter(installed);
  const navalEdit=boat&&!actor.system.initialized&&!state.active&&allowed.has(COMPENDIUM);
  const view={boat,heli,edit,navalEdit,design,gm,items,lasers:items.filter(tuningLaser),
    tunable:items.filter(item=>facingLaser(item)&&!item.system.infrared&&!xrayLaser(item.system)),
    wingDP:wingDP(design.weaponWingSize),
    camera:items.find(item=>item.system.kind==="rotorCamera"&&working(item)),
    silencer:items.some(item=>item.system.kind==="propSilencer"&&working(item)),
    ready:state.active?items.filter(item=>item.type==="weapon"&&working(item)&&item.system.ammunition.value&&
      (item.system.naval?.size||item.system.kind==="torpedo"&&item.system.naval?.type)):[],
    counters:state.active?(state.navalRounds??[]).filter(round=>round.source===actor.uuid).map(round=>({...round,position:roundPosition(round)})):[]};
  return edit||navalEdit||view.ready.length||craftFitted(actor)||view.counters.length?view:null;
}

export async function craftFitting(actor,p,state,allowed) {
  const design=actor.system.design,boat=isBoatHull(design.body),heli=isHelicopterBody(design.body);
  if(!boat&&!heli)throw new Error("Choose a boat or helicopter.");
  if(p.job==="blast"&&boat) {
    const result=chargeBlast(p.size,p.distance,{surface:p.surface===true,directlyOver:p.directlyOver===true});
    return result?"Apply "+result+" on the facing toward the blast.":"Outside the blast.";
  }
  if(p.job==="listen"&&boat) {
    const noise=marineNoise(actor.system,actor.items,p.range);
    return !noise.quiet?"Ordinary motor noise and homing rules apply.":"No homing lock. "+(noise.withinHearingLimit?"Within hearing range.":"Outside hearing range.");
  }
  if(p.job==="observe"&&heli) {
    if(!actor.items.some(item=>item.system.kind==="rotorCamera"&&working(item)))throw new Error("Fit a working mast camera.");
    return mastSight(p)?"The mast camera sees past cover.":"Cover blocks the camera.";
  }
  if(actor.system.initialized||state.active)throw new Error("Choose fittings before building and between encounters.");
  const compendium=boat&&(p.job==="tune"||p.job==="torpedo"&&(!allowed.has(CATALOG)||p.compendium===true));
  if(compendium)requireAllowedSource("Naval equipment",{publication:COMPENDIUM,page:78},allowed);
  else requireAllowedSource("Craft fittings",{publication:CATALOG,page:heli?121:126},allowed);
  const item=actor.items.get(p.itemId);
  const save=async(document,fields)=>{
    const patch=Object.fromEntries(Object.entries(fields).map(([key,value])=>["system."+key,value]));
    const saved=()=>Object.entries(fields).every(([key,value])=>key.split(".").reduce((data,part)=>data?.[part],document.system)===value);
    if(!saved())await document.update(patch);
    if(!saved())throw new Error("The fitting did not save.");
    return "Craft fittings updated.";
  };
  const add=async record=>{
    if(["rotorCamera","propSilencer"].includes(record.system.kind)&&actor.items.some(i=>installed(i)&&i.system.kind===record.system.kind))
      throw new Error("That device is already installed.");
    const result=await actor.createEmbeddedDocuments("Item",[record]);
    if(!result?.length)throw new Error("The part did not save.");
    return "Installed "+record.name+".";
  };
  if(heli) {
    if(p.job==="wings") {
      const pair=wingPair(design.body,p.size,p.armor);
      return save(actor,{"design.weaponWingSize":pair.size,"design.wingArmor":pair.armor});
    }
    if(p.job==="assignWing"&&item&&installed(item)) {
      const side=choice(p.side,["","left","right"],"wing");
      if(side&&!design.weaponWingSize)throw new Error("Fit the pair of wings first.");
      return save(item,{wingSide:side});
    }
    if(p.job==="camera")return add(component("Rotor mast camera",121,rotorCamera({
      infrared:p.infrared===true,laser:p.laser===true,intensification:p.intensification===true},actor.items)));
  }
  if(boat) {
    if(p.job==="keel") {
      if(["dinghy","rowboat"].includes(design.body))throw new Error("The hull is too small for an external keel.");
      return save(actor,{"design.externalKeel":!design.externalKeel});
    }
    if(p.job==="silencer")return add(component("Propeller silencer",129,
      {kind:"propSilencer",cost:8000,weight:150,spaces:1,durability:{value:1,max:1}}));
    if(p.job==="charge")return add(depthCharge(p.size,{depth:p.depth,proximity:p.proximity===true,floating:p.floating===true}));
    if(p.job==="tune") {
      if(!facingLaser(item))throw new Error("Choose an untuned facing laser.");
      const d=item.system;
      requireAllowedSource("Underwater laser",{publication:"compendium-2e-1990",page:78},allowed);
      const xray=xrayLaser(d);
      return save(item,{cost:blueGreenLaserCost(d.cost,{infrared:d.infrared,xray}),"naval.blueGreen":true,"naval.underwater":true});
    }
    if(p.job==="torpedo") {
      requireAllowedSource("Boat launch equipment",{publication:COMPENDIUM,page:65},allowed);
      if(p.laserId&&!tuningLaser(actor.items.get(p.laserId)))throw new Error("Choose an underwater blue-green laser.");
      if(p.armorPiercing)requireAllowedSource("Armor piercing",{publication:"compendium-2e-1990",page:80},allowed);
      if(p.proximity)requireAllowedSource("Proximity fuse",{publication:COMPENDIUM,page:81},allowed);
      return add(catalogTorpedo(p.type,{compendium,laserId:p.laserId,armorPiercing:p.armorPiercing===true,
        highVelocity:p.highVelocity===true,homing:p.homing===true,wireGuided:p.wireGuided===true,proximity:p.proximity===true}));
    }
  }
  throw new Error("Choose an available craft fitting.");
}
