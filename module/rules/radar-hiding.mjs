// SPDX-License-Identifier: GPL-3.0-only
// Two ways to hide a vehicle from radar (Compendium 1990 pp. 50 and 87; issue #27). Pure helpers only; our readings
// are in docs/rules-sources.md.
// - Radar-proof armor (p. 50): while all of a vehicle's outside armor is radar-proof, a searching vehicle's radar
//   misses it on 1 to 5 on one die, one added to the die for each armor location with nothing left on it. It searches
//   once in ten turns, and again after its radar loses the vehicle.
// - The radar coat (p. 87): one more point on an armor location, gone with the first hit there. Radar gets no hold on
//   the vehicle unless it can see a side without one, or something outside that no armor covers.
import {radarProofType} from "./armor-types.mjs";
import {bodyFacings,isBedFacing,isTruckBody,facingSurface} from "./armor-locations.mjs";
import {truckArmorRate} from "./oversized.mjs";
import {isHelicopterBody} from "./helicopters.mjs";
import {isWaterBody} from "./boats.mjs";
import {isHoverBody} from "./hovercraft.mjs";
import {vehicleFamily} from "./vehicles.mjs";
import {windShellClosed} from "./wind-shell.mjs";
import {isFlatbedTrailer} from "./car-trailers.mjs";
import {isSemiFlatbed} from "./big-rigs.mjs";
import {insideCargo,onRack} from "./cargo-racks.mjs";
import {stationStatus} from "./earth-station.mjs";

export const COAT_SOURCE=Object.freeze({publication:"compendium-2e-1990",page:87});
export const COAT_KIND="radarCoat";
// Its price is this many points of the body's plastic armor; its weight is one point's.
export const COAT_COST_POINTS=10;
// On this or less on one die a radar-proof vehicle is not found.
export const RADAR_PROOF_HIDDEN_ON=5;
export const RADAR_SEARCH_TURNS=10;

const data=item=>item.system??item;
const working=item=>(data(item).durability?.value??0)>0;
const outside=item=>data(item).location!=="cargo";
const points=place=>(place?.value??0)+(place?.metal??0);
// The armor locations a vehicle has: a truck with no load bed has none behind its cab.
const locations=design=>bodyFacings(design.body).filter(face=>!(isTruckBody(design.body)&&!design.bed&&isBedFacing(face)));

// Whether all of the vehicle's outside armor is radar-proof: body, sidecar, fans, and armored parts outside it.
export function radarProofed(system,items=[]) {
  const design=system.design??{};
  if(!radarProofType(design.armorType))return false;
  const faces=locations(design),steel=block=>Object.values(block??{}).some(place=>(place?.metalMax??0)>0);
  if(!faces.some(face=>(system.armor?.[face]?.max??0)>0)||steel(system.armor))return false;
  if(design.bedBox&&steel(system.bedBoxArmor))return false;
  if(design.sidecar&&system.sidecar?.attached!==false&&(!radarProofType(design.sidecarArmorType)||steel(system.sidecarArmor)))return false;
  // Skirt guards are of the hull's own armor type, or of metal.
  if((design.skirtGuards??[]).some(guard=>(guard?.metal??0)>0))return false;
  if((design.fanArmor??[]).some(value=>value>0)&&!radarProofType(design.fanArmorType))return false;
  return !items.filter(item=>outside(item)&&working(item)).map(data).some(part=>{
    if(["spoiler","airdam"].includes(part.kind))return part.aeroMetal===true||!radarProofType(part.armorType);
    if((part.guardMetal?.max??0)>0)return true;
    // A shroud and a hub are made of an armor of their own; a pod's armor comes in no radar-proof kind.
    if((part.guardArmor?.max??0)>0)return part.kind==="weaponPod"||!radarProofType(part.armorType);
    return Object.values(part.carrierArmor??{}).some(place=>(place?.max??0)>0);
  });
}
// How many of a radar-proof vehicle's armor locations have nothing on them.
export const openLocations=system=>locations(system.design??{}).filter(face=>points(system.armor?.[face])<=0).length;
export const radarSearchHides=(die,open)=>die+open<=RADAR_PROOF_HIDDEN_ON;

export const contactKey=(searcher,target)=>`${searcher}|${target}`;
// What a vehicle's radar has of a radar-proof one now: "found", "hidden" (searched too lately to search again), or
// "search" (a die is due). `record`: {turn, found, lost}.
export function radarContact(contacts,searcher,target,turn) {
  const record=contacts?.[contactKey(searcher,target)];
  if(!record)return "search";
  if(record.found&&!record.lost)return "found";
  return turn>=record.turn+RADAR_SEARCH_TURNS?"search":"hidden";
}
export const recordContact=(contacts,searcher,target,turn,found)=>({...contacts,[contactKey(searcher,target)]:{turn,found}});
// The contacts after a phase: one whose radar no longer reaches its vehicle is lost. `holds(searcher, target)`.
export function keepContacts(contacts,holds) {
  return Object.fromEntries(Object.entries(contacts??{}).map(([key,record])=>{
    if(!record.found||record.lost)return [key,record];
    const [searcher,target]=key.split("|");
    return [key,holds(searcher,target)?record:{...record,lost:true}];
  }));
}

export const isCoat=item=>data(item).kind===COAT_KIND;
export const workingCoats=items=>items.filter(item=>isCoat(item)&&outside(item)&&working(item));
export const coatOn=(items,face)=>workingCoats(items).find(item=>data(item).mount===face)??null;
// One coat's price and weight: from a point of plastic armor of that location (a truck's bed has its own rate).
// One shot away weighs nothing.
export function coatBuild(body,face,{cost,weight},whole=true) {
  const rate=truckArmorRate(body,face)??{cost,weight};
  return {cost:COAT_COST_POINTS*rate.cost,weight:whole?rate.weight:0};
}
// The problems with a design's coats, in words.
export function coatErrors(design,items) {
  const coats=items.filter(item=>isCoat(item)&&outside(item)),errors=[],body=design.body;
  if(!coats.length)return errors;
  if(isHelicopterBody(body))errors.push("A helicopter cannot have a radar coat.");
  else if(isWaterBody(body)||isHoverBody(body))errors.push("Radar coats are not supported on boats and hovercraft.");
  else if(vehicleFamily(body)==="cycle"&&!design.windShell)errors.push("A cycle needs a wind shell to have a radar coat.");
  if(design.bed==="open"||isFlatbedTrailer(body)||isSemiFlatbed(body))errors.push("A truck or trailer that carries its cargo in the open cannot have a radar coat.");
  const faces=locations(design),live=coats.filter(working).map(data);
  if(live.some(coat=>!faces.includes(coat.mount)||coat.onSidecar||(coat.quantity??1)!==1)||new Set(live.map(coat=>coat.mount)).size!==live.length)
    errors.push("Fit one radar coat to each of the vehicle's own armor locations.");
  return errors;
}

// What stands outside the armor for any radar to find: single rockets on a platform, a rocket pod, a raised earth
// station, a cargo rack, a roof carrier with no armor, or cargo in a pickup's open back.
export function exposedToRadar(system,items,state) {
  const body=system.design?.body;
  if(body==="pickup"&&items.some(insideCargo))return true;
  return items.some(item=>{
    if(onRack(item))return true;
    if(!outside(item)||!working(item))return false;
    const part=data(item);
    if(part.rocketPlatform===true||part.rocketPod===true)return true;
    if(part.kind==="carTopCarrier")return !Object.values(part.carrierArmor??{}).some(place=>(place?.value??0)>0);
    return part.kind==="cargoRack"||part.kind==="earthStation"&&stationStatus(item,state)!=="stowed";
  });
}
// The surfaces radar sees of a counter: `ahead` and `across` are the radar's place from the counter's middle, in the
// counter's own directions, and `above` says whether it stands higher than the roof. Ground radar sees no roof unless a
// turret stands on it.
export function surfacesSeen({ahead,across,length,width,above=false,turret=false}) {
  const seen=[];
  if(ahead>length/2)seen.push("front");
  if(ahead<-length/2)seen.push("rear");
  if(across>width/2)seen.push("right");
  if(across<-width/2)seen.push("left");
  if(above||turret||!seen.length)seen.push("top");
  return seen;
}
// Whether coats keep radar from getting hold of the vehicle from there.
export function coatHides(system,items,view,state) {
  // On a cycle they lie over the wind shell, and cover nothing while it is open or gone.
  if(vehicleFamily(system.design?.body??"")==="cycle"&&!windShellClosed(system.design))return false;
  const coats=new Set(workingCoats(items).map(item=>data(item).mount));
  if(!coats.size||exposedToRadar(system,items,state))return false;
  const seen=surfacesSeen({...view,turret:items.some(item=>data(item).kind==="turret"&&outside(item)&&!data(item).onSidecar)});
  // Behind a cab that carries a bed only the bed shows. A cab with none shows its own back, which takes no coat.
  const joined=system.design?.bed?["cabBack","bedFront"]:[],visible=locations(system.design??{}).filter(face=>seen.includes(face==="cabBack"?"rear":face==="bedFront"?"front":facingSurface(face)));
  return visible.length>0&&visible.every(face=>coats.has(face)||joined.includes(face));
}
