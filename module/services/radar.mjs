// SPDX-License-Identifier: GPL-3.0-only
import {radarBlip,radarConnection,radarMiles,radarReport,recordSweep} from "../rules/radar.mjs";
import {RADAR_SOURCE} from "../rules/vehicle-sensors.mjs";
import {jammerBlocks} from "../rules/guided-missiles.mjs";
import {requireAllowedSource} from "../rules/publications.mjs";
import {worldPublications} from "./publications.mjs";
import {lowestPoint,vehicleBodyHeight} from "./climb-height.mjs";
import {wallsAt,wallBlocksSight} from "./scene-walls.mjs";
import {solidRegions} from "./terrain-regions.mjs";
import {mutateEncounter} from "./encounter-store.mjs";
import {jammerOn} from "./radar-jammer.mjs";
import {confirmedWrite,levelOf} from "./evening-out.mjs";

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

export async function scanRadar(actor,payload,state,user,{tokenFor,tokenPose,requireEncounter,phaseKey,roll}) {
  requireAllowedSource("Radar",RADAR_SOURCE,worldPublications());
  if(actor.type!=="vehicle"||actor.system.destroyed)throw new Error("Choose an intact vehicle.");
  if(state.active) {
    requireEncounter(actor,state);
    if(payload.phase!==phaseKey(state))throw new Error("Use the current encounter phase.");
    if(jammerOn(actor,state))throw new Error("Switch off the vehicle's own jammer first.");
  }
  const miles=radarMiles(actor.items.contents);
  if(!miles)throw new Error("The vehicle needs a working radar set and power supply.");
  const source=await tokenFor(actor,payload.tokenUuid,user),{scale}=tokenPose(source);
  const position=token=>({...tokenPose(token).pose,z:lowestPoint(token)+vehicleBodyHeight(token)/2});
  const from=position(source),walls=wallsAt(source),pixels=point=>({x:point.x*scale,y:point.y*scale});
  const {solids,unsupported}=solidRegions(source,scale,terrain=>terrain.kind==="fixedObstacle"&&terrain.wall!=="low");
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
    candidates.push({blip,jamming:state.active&&jammerOn(target.actor,state)});
  }
  // Check geometry before spending the sweep. Claim it on the GM queue
  // before the dice so even a lost reply cannot grant a second attempt.
  if(state.active)await mutateEncounter(current=>{
    requireEncounter(actor,current);
    if(phaseKey(current)!==payload.phase)throw new Error("Use the current encounter phase.");
    current.radarSweeps=recordSweep(current.radarSweeps,payload.phase,actor.uuid);
  });
  const blips=[];
  for(const {blip,jamming} of candidates) {
    if(jamming&&jammerBlocks((await roll("1d6")).total))continue;
    blips.push(blip);
  }
  return radarReport(miles,blips);
}
