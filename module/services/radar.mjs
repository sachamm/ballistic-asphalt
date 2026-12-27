// SPDX-License-Identifier: GPL-3.0-only
import {radarBlip,radarConnection,radarMiles,radarReport,recordSweep} from "../rules/radar.mjs";
import {RADAR_SOURCE} from "../rules/vehicle-sensors.mjs";
import {RADAR_GUIDED,jammerBlocks} from "../rules/guided-missiles.mjs";
import {atadUnit} from "../rules/automatic-targeting.mjs";
import {requireAllowedSource} from "../rules/publications.mjs";
import {worldPublications} from "./publications.mjs";
import {lowestPoint,vehicleBodyHeight} from "./climb-height.mjs";
import {wallsAt,wallBlocksSight} from "./scene-walls.mjs";
import {solidRegions} from "./terrain-regions.mjs";
import {mutateEncounter} from "./encounter-store.mjs";
import {jammerOn,radarDown} from "./radar-jammer.mjs";
import {radioBlocked} from "./radio-blocker.mjs";
import {coatHides,keepContacts,openLocations,radarContact,radarProofed,radarSearchHides,recordContact} from "../rules/radar-hiding.mjs";
import {longCounterOffset} from "../rules/armor-locations.mjs";
import {encounterCounters} from "./encounter-scene.mjs";
import {confirmedWrite,levelOf} from "./evening-out.mjs";

// What keeps a vehicle hidden from radar on `searcher` (Compendium 1990 pp. 50, 87): "coat" when its radar coats
// cover every side the radar sees, "hidden" or "search" for radar-proof armor that this radar has not found, or "".
// `from` is the radar's place in inches, with `z` its height in feet.
export function radarHiding(searcher,target,state,from,{tokenPose}) {
  const actor=target?.actor;
  if(actor?.type!=="vehicle")return "";
  const items=actor.items.contents,{pose,length,width}=tokenPose(target),{forward,right}=longCounterOffset(pose,from);
  if(coatHides(actor.system,items,{ahead:forward,across:right,length,width,above:(from.z??0)>lowestPoint(target)+vehicleBodyHeight(target)},state))return "coat";
  if(!radarProofed(actor.system,items))return "";
  const contact=radarContact(state.radarContacts,searcher.uuid,actor.uuid,state.turn);
  return contact==="found"?"":contact;
}
// The die of a radar's search for a radar-proof vehicle, and the encounter's contacts with its result.
export const radarSearch=(die,searcher,target,state)=>{
  const open=openLocations(target.system),found=!radarSearchHides(die,open);
  return {found,contacts:recordContact(state.radarContacts,searcher.uuid,target.uuid,state.turn,found),text:`radar search 1d6 ${die}${open?`+${open}`:""}: ${found?"its radar-proof armor is found":"its radar-proof armor hides it"}`};
};
const middleOf=(token,tokenPose)=>({...tokenPose(token).pose,z:lowestPoint(token)+vehicleBodyHeight(token)/2});
const inPixels=(point,scale)=>({x:point.x*scale,y:point.y*scale});
const solidTerrain=(source,scale)=>solidRegions(source,scale,terrain=>terrain.kind==="fixedObstacle"&&terrain.wall!=="low");
// A vehicle keeps hold of what it found while any radar of its own works: its radar set, its automatic targeting's
// radar sensor, or a radar-guided missile's weapon.
const radarWorks=items=>radarMiles(items)>0||atadUnit(items)?.system.sensor==="radar"||
  items.some(item=>item.type==="weapon"&&item.system.missileGuidance===RADAR_GUIDED&&item.system.location!=="cargo"&&item.system.durability.value>0);
// The end of a phase for radar contacts: one is lost once the searcher's radar is out, or its line to the vehicle is
// broken. A missile's or sensor's own radar reaches as far as a radar set does here.
export function settleRadarContacts(state,{tokenPose}) {
  if(!state.radarContacts)return;
  state.radarContacts=keepContacts(state.radarContacts,(from,to)=>{
    const [searcher,target]=[from,to].map(uuid=>foundry.utils.fromUuidSync(uuid));
    if(!searcher||!target||searcher.system.destroyed||target.system.destroyed||radarDown(searcher,state)||!radarWorks(searcher.items.contents))return false;
    const source=encounterCounters(searcher,state)[0],other=encounterCounters(target,state)[0];
    if(!source||!other||levelOf(source)!==levelOf(other))return false;
    const {scale}=tokenPose(source),a=middleOf(source,tokenPose),b=middleOf(other,tokenPose);
    return Boolean(radarBlip(a,b,SEARCH_MILES,solidTerrain(source,scale).solids))&&!wallBlocksSight(wallsAt(source),inPixels(a,scale),inPixels(b,scale),{arena:false});
  });
}

export async function connectRadar(actor,{itemId,weaponId},state) {
  if(state.active)throw new Error("Connect radar detector links between encounters.");
  if(actor.type!=="vehicle")throw new Error("Choose a vehicle.");
  if(weaponId!=="")requireAllowedSource("Radar detector link",RADAR_SOURCE,worldPublications());
  const link=actor.items.get(itemId),members=radarConnection(actor.system,actor.items.contents,link,weaponId);
  const result=await confirmedWrite(()=>link.update({"system.linkMembers":members}),
    ()=>JSON.stringify(link.system.linkMembers)===JSON.stringify(members));
  if(!result.saved)throw new Error("The detector link was not confirmed saved.");
  return weaponId?"Radar detector connected to "+actor.items.get(weaponId).name+".":"Radar detector link disconnected.";
}

// How far a radar set reaches to keep hold of a vehicle it has found (p. 90).
const SEARCH_MILES=3;
export async function scanRadar(actor,payload,state,user,{tokenFor,tokenPose,requireEncounter,phaseKey,roll}) {
  requireAllowedSource("Radar",RADAR_SOURCE,worldPublications());
  if(actor.type!=="vehicle"||actor.system.destroyed)throw new Error("Choose an intact vehicle.");
  if(state.active) {
    requireEncounter(actor,state);
    if(payload.phase!==phaseKey(state))throw new Error("Use the current encounter phase.");
    if(jammerOn(actor,state))throw new Error("Switch off the vehicle's own jammer first.");
    if(radioBlocked(actor,state))throw new Error("A radio blocker drowns out this vehicle's radar.");
  }
  const miles=radarMiles(actor.items.contents);
  if(!miles)throw new Error("The vehicle needs a working radar set and power supply.");
  const source=await tokenFor(actor,payload.tokenUuid,user),{scale}=tokenPose(source);
  const position=token=>middleOf(token,tokenPose);
  const from=position(source),walls=wallsAt(source),pixels=point=>inPixels(point,scale);
  const {solids,unsupported}=solidTerrain(source,scale);
  if(unsupported.length)throw new Error("The GM needs to check unreadable solid terrain before scanning.");
  const candidates=[];
  for(const target of source.parent.tokens.contents) {
    if(target.actor?.type!=="vehicle"||target.actor.uuid===actor.uuid||levelOf(target)!==levelOf(source))continue;
    // Hidden reserves can be staged for a later encounter. Only the GM
    // can see those outside play. During play the roster is authoritative.
    if(state.active?!state.participants.includes(target.actor.uuid):target.hidden&&!user.isGM)continue;
    const to=position(target),blip=radarBlip(from,to,miles,solids);
    // Region heights and openings were checked in three dimensions above.
    if(!blip||wallBlocksSight(walls,pixels(from),pixels(to),{arena:false}))continue;
    // Between encounters nothing is remembered: a radar-proof vehicle has its die on every sweep.
    const hiding=radarHiding(actor,target,state.active?state:{turn:0},from,{tokenPose});
    if(hiding==="coat"||hiding==="hidden")continue;
    candidates.push({blip,target:target.actor,search:hiding==="search",jamming:state.active&&jammerOn(target.actor,state)});
  }
  // Check geometry before spending the sweep. Claim it on the GM queue
  // before the dice so even a lost reply cannot grant a second attempt.
  if(state.active)await mutateEncounter(current=>{
    requireEncounter(actor,current);
    if(phaseKey(current)!==payload.phase)throw new Error("Use the current encounter phase.");
    current.radarSweeps=recordSweep(current.radarSweeps,payload.phase,actor.uuid);
  });
  const blips=[],searched=[];
  for(const {blip,target,search,jamming} of candidates) {
    if(jamming&&jammerBlocks((await roll("1d6")).total))continue;
    if(search) {
      const result=radarSearch((await roll("1d6")).total,actor,target,state);
      searched.push([target,result.found]);
      if(!result.found)continue;
    }
    blips.push(blip);
  }
  if(state.active&&searched.length)await mutateEncounter(current=>{
    if(current.id!==state.id)return;
    for(const [target,found] of searched)current.radarContacts=recordContact(current.radarContacts,actor.uuid,target.uuid,current.turn,found);
  });
  return radarReport(miles,blips);
}
