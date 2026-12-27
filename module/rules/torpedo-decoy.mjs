// SPDX-License-Identifier: GPL-3.0-only
// 2039 Update p. 9. Coordinates are counter centers in map inches.
import {counterPoint} from "./geometry.mjs";
import {CLASSIC_RULESET,phasesPerTurn} from "./ruleset.mjs";
import {die,finite} from "./validation.mjs";

export const DECOY_KIND="torpedoDecoy";
export const DECOY_PRESET=Object.freeze({
  name:"Floating torpedo decoy",type:"weapon",img:"systems/ballistic-asphalt/assets/weapon.svg",
  flags:{"ballistic-asphalt":{source:{publication:"catalog-2039-1989",page:9}}},
  system:{kind:DECOY_KIND,mount:"rear",cost:500,weight:50,spaces:0.5,durability:{value:2,max:2},
    ammunition:{value:1,max:1},ammoCost:0,ammoWeight:0,disposable:true,toHit:7,damage:"0"}
});
export const DECOY_SIZE=0.5;
export const DECOY_RANGE=20;
export function launchDecoy({pose,length},unit,id) {
  const data=unit?.system;
  if(data?.kind!==DECOY_KIND||data.mount!=="rear"||data.location==="cargo"||data.onSidecar||
    (data.quantity??1)!==1||data.ammunition.value!==1||data.durability.value<=0)
    throw new Error("Choose a loaded, working stern decoy.");
  return {id,pose:{...counterPoint(pose,-(length+DECOY_SIZE)/2),rotation:pose.rotation},
    width:DECOY_SIZE,length:DECOY_SIZE,dp:data.durability.value};
}

// The naval movement caller supplies a die only on entry. Track proximity
// separately from the lock so a failed attraction does not reroll every phase.
export function decoyStep(torpedo,decoy,stamp,roll,{ruleset=CLASSIC_RULESET}={}) {
  if(!torpedo.homing)return torpedo;
  finite(stamp,"Phase number",{integer:true,min:0});
  const perTurn=phasesPerTurn(ruleset);
  const locked=torpedo.decoyId===decoy.id,near=new Set(torpedo.nearDecoys??[]);
  if(decoy.dp<=0) {
    near.delete(decoy.id);
    return locked?{...torpedo,target:null,decoyId:null,nearDecoys:[...near],straightUntil:stamp+perTurn}:
      {...torpedo,nearDecoys:[...near]};
  }
  if(stamp<(torpedo.straightUntil??0))return {...torpedo,target:null};
  const distance=Math.hypot(torpedo.pose.x-decoy.pose.x,torpedo.pose.y-decoy.pose.y);
  if(distance>DECOY_RANGE)near.delete(decoy.id);
  else if(!near.has(decoy.id)&&!locked) {
    near.add(decoy.id);
    if(die(roll)<=4)return {...torpedo,target:decoy.id,decoyId:decoy.id,nearDecoys:[...near]};
  }
  return {...torpedo,nearDecoys:[...near]};
}

export function damageDecoy(decoy,amount,torpedoes,stamp,options) {
  const dp=Math.max(0,decoy.dp-finite(amount,"Decoy damage",{min:0,integer:true}));
  const next={...decoy,dp};
  return {decoy:next,torpedoes:dp?torpedoes:torpedoes.map(t=>decoyStep(t,next,stamp,undefined,options))};
}
