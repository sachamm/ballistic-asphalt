// SPDX-License-Identifier: GPL-3.0-only
// Catalog from Hell (1992) pp. 61, 73, 76–77 and 140.
import {electricWorking,installedWorking} from "./equipment.mjs";
import {crewSealView} from "./crew-seal.mjs";
import {magazineFeeds} from "./ammunition.mjs";
import {roundsPrice} from "./mixed-loads.mjs";
import {choice,finite} from "./validation.mjs";

export const ACCESSORY_BOOK="catalog-from-hell-1992";
export const accessoryJobs=["addEjector","removeEjector","addStabilizer","removeStabilizer"];
const single=data=>!data.personal&&!data.onSidecar&&!data.pintle&&!data.discharger&&data.location!=="cargo"&&(data.quantity??1)===1;
const looseAmmo=data=>single(data)&&!data.disposable&&data.kind!=="grenadeLauncher"&&data.ammunition?.max>0&&!data.sharedMagazine;
const aimed=data=>single(data)&&["projectile","flame","laser"].includes(data.kind)&&data.weight>0;
const payload=(data,feed)=>roundsPrice(data,feed.rounds,feed.ammunition.max).weight;
export function accessoryPrice(data,{retained=false}={}) {
  let cost=0,weight=0;
  if(data.ammoEjector) {
    if(!retained&&!looseAmmo(data))throw new Error("Fit the ejector to one installed weapon with its own reloadable ammunition.");
    cost+=500;
    weight+=magazineFeeds(data).reduce((sum,feed)=>sum+payload(data,feed),0)/10;
  }
  if(data.stabilized) {
    if(!retained&&!aimed(data))throw new Error("Fit the stabilizer to one installed aimed weapon.");
    cost+=5*(data.weight+(data.ammunition?.max?payload(data,data):0));
    weight+=data.weight/10;
  }
  return {cost,weight};
}
export function accessoryRows(item,built,enabled) {
  const {system:data,id,name}=item,rows=[];
  if(item.type!=="weapon"||data.personal)return rows;
  for(const [field,label,job,eligible] of [["ammoEjector","ammunition ejector","Ejector",looseAmmo],["stabilized","weapon stabilizer","Stabilizer",aimed]]) {
    if(data[field])rows.push({name,id,note:"Installed "+label,...(!built?{job:"remove"+job,action:"Remove "+label}:{})});
    else if(!built&&enabled&&eligible(data)) {
      const price=accessoryPrice({...data,ammoEjector:false,stabilized:false,[field]:true});
      rows.push({name,id,job:"add"+job,action:"Fit "+label+" ($"+price.cost+", "+price.weight+" lb)"});
    }
  }
  return rows;
}
export const firingManeuver=(data,difficulty)=>data.stabilized?Math.ceil((difficulty??0)/2):(difficulty??0);
export const disarmed=(data,state)=>Boolean(state&&data.ammoEjector&&data.ejectorTurn===state.id+":"+state.turn);
export const ejectorLoaded=item=>item.type==="weapon"&&item.system.ammoEjector&&looseAmmo(item.system)&&
  magazineFeeds(item.system).some(feed=>feed.ammunition.value>0);
export const ejectable=item=>ejectorLoaded(item)&&item.system.durability.value>0;
export function emptyFeeds(data) {
  return {"system.ammunition.value":0,"system.rounds":[],"system.burstRanges":[],
    "system.magazines":(data.magazines??[]).map(feed=>({...feed,ammunition:{...feed.ammunition,value:0},rounds:[],burstRanges:[]}))};
}

const active=(item,kind)=>item.system.kind===kind&&item.system.location!=="cargo"&&item.system.durability.value>0;
export function detectorRange(actor) {
  const personal=actor.type==="driver";
  if(!personal&&(actor.type!=="vehicle"||actor.system.destroyed))return 0;
  return actor.items.some(item=>active(item,personal?"personalDetector":"hazardDetector"))?(personal?5:10):0;
}
export function detectHazard(actor,{distance,hazard,linked},state) {
  const range=detectorRange(actor);
  if(!range)throw new Error("A working environmental detector is required.");
  choice(hazard,["gas","chemical","radiation"],"environmental hazard");
  finite(distance,"Distance in inches",{min:0});
  if(distance>range)return actor.name+" has no detector alert.";
  const report=actor.name+" detects "+hazard+" at "+distance+" inches.";
  if(linked!==true)return report;
  const seal=actor.type==="vehicle"&&crewSealView(actor.system,actor.items.contents,state);
  if(!seal)throw new Error("Link the detector to an installed crew seal.");
  if(seal.failure||!seal.left)return report+" Crew protection unavailable ("+(seal.failure||"empty reserve")+").";
  return report+" Crew protection activated. Record exposure time under Crew air.";
}

export function communicationReport(source,target,face) {
  const powered=actor=>actor?.type==="vehicle"&&!actor.system.destroyed&&electricWorking(actor.items)&&installedWorking(actor.items,"laserCodec");
  if(!powered(source)||!powered(target)||!target.items.some(item=>active(item,"laserReceiver")&&item.system.mount===face))
    return " Laser communication unavailable.";
  return " Laser communication established on the "+face+" facing.";
}
