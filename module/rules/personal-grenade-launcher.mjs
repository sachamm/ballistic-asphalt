// SPDX-License-Identifier: GPL-3.0-only
// Hand-held grenade launcher: Classic (2014) p. 47 hand-weapon row (2 GE, to hit 7,
// $300, five rounds, grenade cost by type) with pp. 34-36 grenade flight and fuses.
import {choice,finite} from "./validation.mjs";
import {validateGrenadeRounds,grenadeRoundsCost,parseGrenadeRound} from "./grenade-launcher.mjs";

export const PERSONAL_LAUNCHER_KIND="personalGrenadeLauncher";
export const PERSONAL_LAUNCHER_CAPACITY=5;
export const PERSONAL_LAUNCHER_MAX_RANGE=20;

export const personalLauncherItem=item=>Boolean(item?.system?.personal&&item.system.kind===PERSONAL_LAUNCHER_KIND);

// The saved round list is the single source of truth; the loaded count must match it.
export function personalLauncherRounds(data) {
  if(data?.kind!==PERSONAL_LAUNCHER_KIND)throw new Error("Choose a hand-held grenade launcher.");
  if((data.magazines??[]).length)throw new Error("Hand-held grenade launchers use a single five-round load.");
  const capacity=finite(data.ammunition?.max,"Launcher capacity",{min:0,max:PERSONAL_LAUNCHER_CAPACITY,integer:true});
  const rounds=validateGrenadeRounds(data.grenadeRounds??[],capacity);
  if(rounds.length!==data.ammunition.value)throw new Error("Record the exact grenade load order matching the loaded round count before using this launcher.");
  return {capacity,rounds};
}

// Setup may replace or append; purchases always append and charge only the added rounds.
export function planPersonalLauncherLoad(data,{rounds,paid=false,mode="replace"}={}) {
  const {capacity,rounds:current}=personalLauncherRounds(data);
  choice(mode,["replace","append"],"grenade loading mode");
  const incoming=validateGrenadeRounds(rounds,capacity);
  if(!incoming.length)throw new Error("Specify at least one grenade round to load.");
  const nextRounds=paid||mode==="append"?[...current,...incoming]:incoming;
  if(nextRounds.length>capacity)throw new Error(`Loading ${incoming.length} round${incoming.length===1?"":"s"} exceeds the launcher's ${capacity}-round capacity.`);
  return {nextRounds,addedRounds:incoming,addedCost:paid?grenadeRoundsCost(incoming,capacity):0,ammunition:{...data.ammunition,value:nextRounds.length}};
}

// Pops the next round in load order and builds the landing-roll modifiers. Launched
// grenades activate on firing (p. 34); range penalties follow the hand-weapon table.
export function planPersonalLauncherShot(data,{origin,target,skill=0,visibility=0,other=0,delay=1,fuse}={}) {
  const {rounds}=personalLauncherRounds(data);
  if(!rounds.length)throw new Error("The grenade launcher is empty.");
  const range=Math.hypot(finite(target?.x,"Grenade target X")-finite(origin?.x,"Launcher X"),finite(target?.y,"Grenade target Y")-finite(origin?.y,"Launcher Y"));
  const maxRange=Math.min(PERSONAL_LAUNCHER_MAX_RANGE,data.maxRange??PERSONAL_LAUNCHER_MAX_RANGE);
  if(range>maxRange+1e-9)throw new Error(`Hand weapons have a maximum range of ${maxRange} inches.`);
  const next=parseGrenadeRound(rounds[0]);
  if(fuse!==undefined&&fuse!==next.fuse)throw new Error(`The next loaded grenade uses a ${next.fuse} fuse; load impact-fused rounds explicitly.`);
  const timer=next.fuse==="impact"?1:finite(delay,"Grenade delay",{min:1,max:5,integer:true});
  [skill,visibility,other].forEach(value=>finite(value,"Modifier"));
  return {
    round:next.type,fuse:next.fuse,delay:timer,range,
    remainingRounds:rounds.slice(1),
    ammunition:{...data.ammunition,value:rounds.length-1},
    modifiers:{range:range<1?4:-Math.floor(range/4)||0,skill,visibility,other}
  };
}
