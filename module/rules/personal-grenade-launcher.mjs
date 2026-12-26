// SPDX-License-Identifier: GPL-3.0-only
// Hand-held grenade launcher: Classic (2014) p. 47 hand-weapon row (2 GE, to hit 7,
// $300, five rounds, grenade cost by type) with pp. 34-36 grenade flight and fuses.
import {choice,finite} from "./validation.mjs";
import {validateGrenadeRounds,grenadeRoundsCost,parseGrenadeRound} from "./grenade-launcher.mjs";
import {FEET_PER_INCH} from "./jumping.mjs";

export const PERSONAL_LAUNCHER_KIND="personalGrenadeLauncher";
export const PERSONAL_LAUNCHER_CAPACITY=5;
// An extended clip holds twice the load (p. 45); Sacha ruled on 2026-12-25 that launchers have them (issue #16, 1A).
export const personalLauncherClipCapacity=type=>PERSONAL_LAUNCHER_CAPACITY*(type==="extended"?2:1);
export const PERSONAL_LAUNCHER_MAX_RANGE=20;

// A spare launcher clip (p. 45): the shared personalClip kind with this profile.
export const personalLauncherClip=item=>Boolean(item?.system?.personal&&item.system.kind==="personalClip"&&item.system.personalProfile==="grenadeLauncher");
export const personalLauncherItem=item=>Boolean(item?.system?.personal&&item.system.kind===PERSONAL_LAUNCHER_KIND);

function launcherCapacity(data) {
  if(data?.kind!==PERSONAL_LAUNCHER_KIND&&!personalLauncherClip({system:data}))throw new Error("Choose a hand-held grenade launcher.");
  if((data.magazines??[]).length)throw new Error("Hand-held grenade launchers use a single load.");
  return finite(data.ammunition?.max,"Launcher capacity",{min:0,max:personalLauncherClipCapacity(data.clipType),integer:true});
}
// The saved round list is the single source of truth; the loaded count must match it.
// p. 45: a clip costs $50, or $80 extended, plus the grenades it holds.
export const personalLauncherClipCost=(rounds,type="standard")=>(type==="extended"?80:50)+grenadeRoundsCost(rounds,personalLauncherClipCapacity(type));
export function personalLauncherRounds(data) {
  const capacity=launcherCapacity(data);
  const rounds=validateGrenadeRounds(data.grenadeRounds??[],capacity);
  if(rounds.length!==data.ammunition.value)throw new Error("Record the exact grenade load order matching the loaded round count before using this launcher.");
  return {capacity,rounds};
}

// Setup may replace (including emptying or repairing a mismatched record) or append;
// purchases always append to a consistent load and charge only the added rounds.
export function planPersonalLauncherLoad(data,{rounds,paid=false,mode="replace"}={}) {
  choice(mode,["replace","append"],"grenade loading mode");
  const append=paid||mode==="append",capacity=launcherCapacity(data);
  const current=append?personalLauncherRounds(data).rounds:[];
  const incoming=validateGrenadeRounds(rounds,capacity);
  if(append&&!incoming.length)throw new Error("Specify at least one grenade round to load.");
  const nextRounds=append?[...current,...incoming]:incoming;
  if(nextRounds.length>capacity)throw new Error(`Loading ${incoming.length} round${incoming.length===1?"":"s"} exceeds the launcher's ${capacity}-round capacity.`);
  return {nextRounds,addedRounds:incoming,addedCost:paid?grenadeRoundsCost(incoming,capacity):0,ammunition:{...data.ammunition,value:nextRounds.length}};
}

// Effective firing limits: the record's to-hit number and its range, capped at the 20-inch
// hand-weapon maximum. Firing and the sheet both read these.
export function personalLauncherLimits(data) {
  return {
    toHit:finite(data.toHit,"Launcher to-hit number",{min:2,max:12,integer:true}),
    maxRange:Math.min(PERSONAL_LAUNCHER_MAX_RANGE,finite(data.maxRange??PERSONAL_LAUNCHER_MAX_RANGE,"Launcher maximum range",{min:0}))
  };
}
// Firing from a vehicle: p. 34 takes 3 from the driver of a moving vehicle and 1
// from anyone else aboard, with any hand weapon. The -2 and the natural 2 or 3
// mishap on p. 35 are for thrown grenades. The vehicle's maneuver, crash and
// airborne penalties apply as they do to its other hand weapons.
export function vehicleLauncherModifiers({speed=0,role="passenger",maneuver=0,hazard=0,firePenalty=0,airborne=0}={}) {
  [speed,maneuver,hazard,firePenalty,airborne].forEach(value=>finite(value,"Vehicle firing modifier"));
  return {vehicle:speed===0?0:role==="driver"?-3:-1,maneuver:-maneuver||0,...(hazard?{hazard:-hazard}:{}),...(firePenalty?{crash:firePenalty}:{}),...(airborne?{airborne}:{})};
}
// Pops the next round in load order and builds the landing-roll modifiers. Launched
// grenades activate on firing (p. 34); range penalties follow the hand-weapon table.
export function planPersonalLauncherShot(data,{origin,target,climbed=0,skill=0,visibility=0,other=0,delay=1,fuse,aboard={}}={}) {
  const {rounds}=personalLauncherRounds(data);
  if(!rounds.length)throw new Error("The grenade launcher is empty.");
  const range=Math.hypot(finite(target?.x,"Grenade target X")-finite(origin?.x,"Launcher X"),finite(target?.y,"Grenade target Y")-finite(origin?.y,"Launcher Y"),finite(climbed,"Climbed height",{min:0})/FEET_PER_INCH);
  const {toHit:required,maxRange}=personalLauncherLimits(data);
  if(range>maxRange+1e-9)throw new Error(`Hand weapons have a maximum range of ${maxRange} inches.`);
  const next=parseGrenadeRound(rounds[0]);
  if(fuse!==undefined&&fuse!==next.fuse)throw new Error(next.fuse==="impact"?"The next loaded grenade uses an impact fuse.":"The next loaded grenade uses a timer fuse; load impact-fused rounds explicitly.");
  const timer=next.fuse==="impact"?1:finite(delay,"Grenade delay",{min:1,max:5,integer:true});
  [skill,visibility,other].forEach(value=>finite(value,"Modifier"));
  return {
    round:next.type,fuse:next.fuse,delay:timer,range,required,
    remainingRounds:rounds.slice(1),
    ammunition:{...data.ammunition,value:rounds.length-1},
    modifiers:{range:range<1?4:-Math.floor(range/4)||0,skill,visibility,other,...aboard}
  };
}

// Whether the sheet should offer firing: valid limits and a consistent, nonempty load.
export function personalLauncherFireable(data) {
  try { personalLauncherLimits(data);return personalLauncherRounds(data).rounds.length>0; } catch { return false; }
}
// Whether rounds can be bought: a consistent load with spare capacity on a launcher that
// could fire them.
export function personalLauncherHasRoom(data) {
  try { if(!personalLauncherClip({system:data}))personalLauncherLimits(data);const {capacity,rounds}=personalLauncherRounds(data);return rounds.length<capacity; } catch { return false; }
}
// Fuse of the round that fires next ("impact" or "timer"), or "" when the launcher cannot fire.
export function personalLauncherNextFuse(data) {
  return personalLauncherFireable(data)?parseGrenadeRound(personalLauncherRounds(data).rounds[0]).fuse:"";
}
// Sheet readout: loaded count and the firing order, or why the record cannot fire. Only a
// round list that disagrees with the loaded count can be repaired by a setup replacement;
// an invalid capacity, extra magazines or the wrong kind need the record itself corrected.
export function personalLauncherSummary(data) {
  try { launcherCapacity(data);if(!personalLauncherClip({system:data}))personalLauncherLimits(data); }
  catch(error) { return `Invalid launcher record (${error.message}); correct the item record or replace the launcher`; }
  try {
    const {capacity,rounds}=personalLauncherRounds(data);
    return `${rounds.length} / ${capacity} rounds${rounds.length?`; fires in order: ${rounds.join(", ")}`:"; empty"}`;
  } catch { return "Load order needs repair: replace it during setup"; }
}
