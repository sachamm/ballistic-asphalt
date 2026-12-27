// SPDX-License-Identifier: GPL-3.0-only
import {sailingBody} from "../rules/amphibious.mjs";
// Drowning out (Classic p. 24; Sacha, 2026-12-23): the power unit's drowned
// state is written by the active GM only: on entering deep water (a move's
// water stop, or the end of a turn in it), on leaving it (the 1d6-hour drying
// roll, saved with its dry-out world time in one write), when the world clock
// reaches that time (updateWorldTime) and when the GM clears it by hand (a GM
// query on the one queue). Each write carries the step that made it (`stamp`)
// and is read back.
import {DRY,drownedState,drownedRecord,dryingRecord,dryingDue} from "../rules/drowning.mjs";
import {waterTravelResult} from "../rules/terrain.mjs";
import {isWaterBody} from "../rules/boats.mjs";
import {gmNotice,failureText} from "./gm-notice.mjs";

const plantOf=actor=>actor?.items?.find(item=>item.system.kind==="plant"&&item.system.location!=="cargo")??null;

// Seconds in an hour of the world's calendar (Foundry's default is 3600).
export function secondsPerHour() {
  const days=globalThis.game?.time?.calendar?.days,minutes=days?.minutesPerHour,seconds=days?.secondsPerMinute;
  return Number.isFinite(minutes)&&Number.isFinite(seconds)&&minutes>0&&seconds>0?minutes*seconds:3600;
}
const worldTime=()=>{const time=globalThis.game?.time?.worldTime;return typeof time==="number"&&Number.isFinite(time)?time:null;};

// Whether the deepest of these water Regions is past the vehicle's depth limit.
export function pastDepthLimit(actor,water) {
  if(!water?.length||isWaterBody(sailingBody(actor?.system)))return false;
  const depthFeet=Math.max(...water.map(region=>region.depthFeet));
  return waterTravelResult({depthFeet,suspension:actor.system.design?.suspension==="offroad"?"offroad":"standard"}).stalled;
}

// Entering (or going back into) deep water. Returns a report line, or ""
// when the unit was already drowned in the water (or there is no unit).
export async function drownPlant(actor,stamp) {
  const plant=plantOf(actor);
  if(!plant)return "";
  const before=drownedState(plant.system);
  if(before?.wet)return "";
  await plant.update({"system.drowned":drownedRecord(stamp)});
  if(drownedState(plant.system)?.wet!==true)return `${actor.name}: the power unit's drowned state was not confirmed saved; GM checks the power unit`;
  return before?`${actor.name}: back in deep water before drying out; the power unit is drowned again and its drying time is discarded`:`${actor.name}: the power unit is drowned (not damaged); no power until it dries out`;
}

// End of turn: a vehicle whose counter is in water past its depth limit is
// drowned; a drowned one that is no longer in it rolls 1d6 hours to dry out
// and saves the roll with the world time it dries out at. `water` is the
// water under its counter (empty in flight, null with no counter); it may throw.
export async function settleDrowning(actor,{water,stamp,roll}) {
  if(actor?.type!=="vehicle"||actor.system.destroyed)return [];
  const plant=plantOf(actor);
  if(!plant)return [];
  try {
    const regions=water();
    if(regions==null)return [];
    if(pastDepthLimit(actor,regions)){const line=await drownPlant(actor,stamp);return line?[line]:[];}
    if(drownedState(plant.system)?.wet!==true)return [];
    return [await startDrying(actor,plant,{stamp,roll})];
  } catch(error) {
    console.warn("ballistic-asphalt | drowning step failed",error);
    gmNotice(`${actor.name}: the drowned power unit was not settled: ${failureText(error)}.`);
    return [`${actor.name}: the drowned power unit was not settled (the GM has the reason); GM checks it`];
  }
}

// Leaving the deep water: roll 1d6 hours and save them with the dry-out world
// time in one write, read back. The caller has checked the unit is wet.
async function startDrying(actor,plant,{stamp,roll}) {
  const now=worldTime();
  if(now===null)return `${actor.name}: left the deep water, but the world clock is unavailable; the power unit stays drowned until the GM clears it`;
  const result=await roll("1d6"),hours=result.total;
  const record=dryingRecord({worldTime:now,hours,secondsPerHour:secondsPerHour(),stamp});
  await plant.update({"system.drowned":record});
  const saved=drownedState(plant.system);
  if(saved?.wet!==false||saved.dryAt!==record.dryAt)return `${actor.name}: left the deep water and rolled ${hours} hours to dry out, but the drying time was not confirmed saved; GM checks the power unit`;
  return `${actor.name}: out of the deep water; the power unit dries out in ${hours} hours (1d6) of world time`;
}

// Outside an encounter (the active GM, on the one queue, after a vehicle's
// counter is moved): a drowned unit whose vehicle is now out of the deep water
// starts drying, as at an encounter's end of turn; a drying one moved back
// into deep water is drowned again and its drying time discarded. A unit that
// is not drowned is left alone: entering deep water drowns a unit only through
// an encounter's move or end of turn. `counters` lists the vehicle's counters
// (its own token, or every linked one on every scene); `water(token)` is the
// water under one. The state is read again here, so repeated or stale moves
// roll nothing more once the record has changed. A drying unit whose time
// has passed on the world clock (the clock's hook not yet run) is dried out
// here rather than drowned again. Water that can't be read (null) settles
// nothing, as at an end of turn.
// The drowned state (its stamp) each unit was last noted for, by unit.
const notedCounters=new Map();
export async function settleDrowningOutside(actor,{counters,water,stamp,roll}) {
  if(actor?.type!=="vehicle"||actor.system.destroyed)return [];
  const plant=plantOf(actor),state=plant&&drownedState(plant.system);
  if(!state)return [];
  try {
    const now=worldTime();
    if(!state.wet&&now!==null&&dryingDue(plant.system,now))return [await dryOut(actor,plant,now)];
    const list=counters();
    if(list.length!==1) {
      // Several linked counters: noted once per drowned state, and only while
      // a counter is out of the deep water (so the GM has something to clear).
      // Water that can't be read is not taken as out of the deep water.
      const key=plant.uuid??actor.uuid,outOfDeep=token=>{const regions=water(token);return regions!=null&&!pastDepthLimit(actor,regions);};
      if(!state.wet||notedCounters.get(key)===state.stamp||(list.length&&!list.some(outOfDeep)))return [];
      notedCounters.set(key,state.stamp);
      return [`${actor.name}: moved out of an encounter with ${list.length?"several linked counters":"no counter on any scene"}, so its drowned power unit is not settled from the map; the GM clears it by hand`];
    }
    const regions=water(list[0]);
    if(regions==null)return [];
    const deep=pastDepthLimit(actor,regions);
    if(deep){if(state.wet)return [];const line=await drownPlant(actor,stamp);return line?[line]:[];}
    if(!state.wet)return [];
    return [await startDrying(actor,plant,{stamp,roll})];
  } catch(error) {
    console.warn("ballistic-asphalt | drowning step failed",error);
    gmNotice(`${actor.name}: the drowned power unit was not settled after the move: ${failureText(error)}.`);
    return [`${actor.name}: the drowned power unit was not settled after the move (the GM has the reason); GM checks it`];
  }
}

// The GM's hand clear, at any time. Returns the report.
export async function clearDrowned(actor) {
  const plant=plantOf(actor);
  if(!plant||!drownedState(plant.system))throw new Error("This vehicle's power unit is not drowned.");
  await plant.update({"system.drowned":{...DRY}});
  if(drownedState(plant.system))throw new Error("The cleared drowned state was not confirmed saved; check the power unit.");
  return `${actor.name}: the GM cleared the drowned power unit; it works again.`;
}

// Every vehicle the world holds: world actors and unlinked counters' actors.
function everyVehicle() {
  const seen=new Set(),list=[];
  const add=actor=>{if(actor?.type==="vehicle"&&!seen.has(actor.uuid)){seen.add(actor.uuid);list.push(actor);}};
  for(const actor of globalThis.game?.actors??[])add(actor);
  for(const scene of globalThis.game?.scenes??[])for(const token of scene.tokens??[])if(token.actorLink===false)add(token.actor);
  return list;
}

// The world clock moved (updateWorldTime, active GM): every drying power unit
// whose time has come dries out. Returns the report lines.
// Clears a drying unit whose time has come, read back. Returns the report line.
async function dryOut(actor,plant,time) {
  await plant.update({"system.drowned":{...DRY,stamp:`dried:${time}`}});
  return drownedState(plant.system)?`${actor.name}: the power unit's drying time has passed, but its dry state was not confirmed saved; GM checks it`:`${actor.name}: the power unit has dried out and works again.`;
}
export async function dryOutPlants(time=worldTime()) {
  if(typeof time!=="number"||!Number.isFinite(time))return [];
  const lines=[];
  for(const actor of everyVehicle()) {
    const plant=plantOf(actor);
    if(!plant||!dryingDue(plant.system,time))continue;
    try {
      lines.push(await dryOut(actor,plant,time));
    } catch(error) {
      console.warn("ballistic-asphalt | drying out failed",error);
      gmNotice(`${actor.name}: the power unit's drying time has passed, but it was not cleared: ${failureText(error)}.`);
    }
  }
  return lines;
}
