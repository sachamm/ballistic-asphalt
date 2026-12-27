// SPDX-License-Identifier: GPL-3.0-only
// Dueltrack (1986), p. 16: bow, crossbow, anti-vehicle crossbow, pike, bricks, fire bomb.
import {choice,finite,nonnegative} from "./validation.mjs";
import {CLASSIC_RULESET,phasesPerTurn,scalePhases} from "./ruleset.mjs";
import {zoneContact} from "./hazards.mjs";

export const DUELTRACK_WEAPONS_SOURCE=Object.freeze({publication:"dueltrack-1986",page:16});
export const BOW_PROFILE="bow";
export const CROSSBOW_PROFILE="crossbow";
export const AV_CROSSBOW_PROFILE="avCrossbow";
export const PIKE_PROFILE="pike";
export const BRICKS_PROFILE="bricks";
export const FIRE_BOMB_PROFILE="fireBomb";
export const LOW_TECH_SHELL_PROFILES=Object.freeze([BOW_PROFILE,CROSSBOW_PROFILE,AV_CROSSBOW_PROFILE]);
export const AV_CROSSBOW_GE=6;
export const PIKE_REACH_SQUARES=2;
export const PIKE_SET_CHARGE_TO_HIT=7;
export const PIKE_SET_CHARGE_DAMAGE="2d6";
export const PIKE_MOUNTED_CHARGE_TO_HIT=8;
export const PIKE_MAX_CHARGE_DICE=3;
export const PIKE_BREAK_SPEED=50;
export const BRICKS_MAX_RANGE=5;
export const FIRE_BOMB_SQUARE_SIZE=0.75;
export const FIRE_BOMB_HALF_SIZE=FIRE_BOMB_SQUARE_SIZE/2;
export const FIRE_BOMB_ENGINE_TANK_FIRE_MODIFIER=4;
export const FIRE_BOMB_BURN_PHASES=25;
export const fireBombBurnPhases=({ruleset=CLASSIC_RULESET}={})=>5*phasesPerTurn(ruleset);

const profileOf=item=>typeof item==="string"?item:item?.system?.personalProfile??item?.personalProfile??"";
export const isBow=item=>profileOf(item)===BOW_PROFILE;
export const isCrossbow=item=>profileOf(item)===CROSSBOW_PROFILE;
export const isAvCrossbow=item=>profileOf(item)===AV_CROSSBOW_PROFILE;
export const isPike=item=>profileOf(item)===PIKE_PROFILE;
export const isBricks=item=>profileOf(item)===BRICKS_PROFILE;
export const isFireBomb=item=>item?.system?.grenadeType===FIRE_BOMB_PROFILE||profileOf(item)===FIRE_BOMB_PROFILE;

export const LOW_TECH_SPARE_SPECS=Object.freeze({
  [BOW_PROFILE]:Object.freeze({name:"Spare arrow",cost:2,ge:0.1,perGe:10}),
  [CROSSBOW_PROFILE]:Object.freeze({name:"Spare crossbow bolt",cost:2,ge:0.1,perGe:10}),
  [AV_CROSSBOW_PROFILE]:Object.freeze({name:"Spare anti-vehicle crossbow bolt",cost:5,ge:0.2,perGe:5})
});
export const lowTechSpareSpec=profile=>LOW_TECH_SPARE_SPECS[profileOf(profile)]??null;

// Single-shot reload phases (1 turn = P phases): bow 1s, crossbow 2s, AV crossbow 4s solo / 2s helper, bazooka 2s / 1s, speargun 2s.
export function singleShotReloadSpec(profile,{helper=false,ruleset=CLASSIC_RULESET}={}) {
  const key=profileOf(profile),scale=n=>scalePhases(n,ruleset);
  if(key===BOW_PROFILE)return {singleShot:true,helperAllowed:false,phases:scale(5),noun:"bow"};
  if(key===CROSSBOW_PROFILE)return {singleShot:true,helperAllowed:false,phases:scale(10),noun:"crossbow"};
  if(key===AV_CROSSBOW_PROFILE)return {singleShot:true,helperAllowed:true,phases:scale(helper?10:20),noun:"anti-vehicle crossbow",requiresDeployed:true};
  if(key==="bazooka")return {singleShot:true,helperAllowed:true,phases:scale(helper?5:10),noun:"bazooka"};
  if(key==="speargun")return {singleShot:true,helperAllowed:false,phases:scale(10),noun:"speargun"};
  return {singleShot:false,helperAllowed:false,phases:scale(5),noun:"weapon"};
}

export function avCrossbowCarryBulk({wearMode="carried",carriers=1}={}) {
  choice(wearMode,["carried","laidDown"],"anti-vehicle crossbow position");
  finite(carriers,"Carriers",{min:1,max:2,integer:true});
  return wearMode==="laidDown"?0:carriers===2?AV_CROSSBOW_GE/2:AV_CROSSBOW_GE;
}

// Shifted range bands: 0"-4" PB (+4), 4"-8" normal (0), 8"-12" (-1), etc.
export function avCrossbowRangeModifier(range) {
  nonnegative(range,"Range");
  return range<4?4:1-Math.floor(range/4);
}

export function pikeAttackProfile({mode="standard",collisionSpeed=0}={}) {
  choice(mode,["standard","setCharge","charge"],"pike mode");
  if(mode==="standard")return {mode,toHit:8,damage:"1d6-3",reachSquares:PIKE_REACH_SQUARES,breaksOnHit:false,mounted:false};
  if(mode==="setCharge")return {mode,toHit:PIKE_SET_CHARGE_TO_HIT,damage:PIKE_SET_CHARGE_DAMAGE,reachSquares:PIKE_REACH_SQUARES,breaksOnHit:false,mounted:false};
  const speed=finite(collisionSpeed,"Collision speed",{min:0,max:600});
  if(speed<=0)throw new Error("A mounted pike charge requires positive collision speed.");
  const dice=Math.min(PIKE_MAX_CHARGE_DICE,Math.floor(speed/25));
  return {mode,toHit:PIKE_MOUNTED_CHARGE_TO_HIT,damage:dice>0?`${dice}d6`:"1d6-3",dice,collisionSpeed:speed,reachSquares:PIKE_REACH_SQUARES,breaksOnHit:speed>PIKE_BREAK_SPEED,mounted:true};
}

export function pikeCollisionSpeed({attackerSpeed=0,targetSpeed=0,approaching=false,overtaking=false}={}) {
  const a=Math.abs(finite(attackerSpeed,"Attacker speed")),t=Math.abs(finite(targetSpeed,"Target speed"));
  return t===0?a:approaching?a+t:overtaking?Math.max(0,a-t):a;
}

export function fireBombInArea(origin,targetPose,{length=0.25,width=0.25,heightDiffInches=0}={}) {
  finite(origin?.x,"Origin X");finite(origin?.y,"Origin Y");
  finite(targetPose?.x,"Target X");finite(targetPose?.y,"Target Y");
  if(Math.abs(finite(heightDiffInches,"Height difference"))>FIRE_BOMB_HALF_SIZE+1e-8)return false;
  const pose={x:targetPose.x,y:targetPose.y,rotation:targetPose.rotation??0};
  return zoneContact([pose],Math.max(1e-6,length-1e-8),Math.max(1e-6,width-1e-8),{pose:{x:origin.x,y:origin.y,rotation:0},length:FIRE_BOMB_SQUARE_SIZE,width:FIRE_BOMB_SQUARE_SIZE});
}

export function fireBombDamage(roll,target="person") {
  finite(roll,"Damage roll",{min:1,max:6,integer:true});
  choice(target,["person","vehicle","tire"],"fire bomb target");
  return target==="person"?roll:Math.floor(roll/2);
}
