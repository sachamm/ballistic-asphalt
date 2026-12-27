// SPDX-License-Identifier: GPL-3.0-only
// Sunday Drivers, second edition (1982) residual rules (#27 Pack V4):
// - pp. 3-5: street scenery (chain across street, lamp post, park tree, overhead walkway, building partitions).
// - p. 11: pedestrian-carried mines and spikes (2 GE, 5 lb, regular price, standing/running/window drop scatter).
// - p. 22: 30-ft RV (on existing 30-ft bus hull gated with BUSES_OFFERED) and Communications Center scrambler radio.
// Pure helpers only: no Foundry globals.
import {choice,die,finite,nonnegative} from "./validation.mjs";
import {BUS_BODIES,BUSES_OFFERED} from "./oversized.mjs";
import {CLASSIC_RULESET,DELUXE_RULESET,isDeluxeRuleset} from "./ruleset.mjs";

export const SUNDAY_DRIVERS_PUBLICATION="sunday-drivers-1982";
export const SUNDAY_DRIVERS_SOURCE=Object.freeze({publication:SUNDAY_DRIVERS_PUBLICATION,page:3});
export const SUNDAY_DRIVERS_DELUXE_SOURCE=Object.freeze({publication:DELUXE_RULESET,page:56});
export const SUNDAY_DRIVERS_SOURCES=Object.freeze([SUNDAY_DRIVERS_SOURCE,SUNDAY_DRIVERS_DELUXE_SOURCE]);
export const CARRIED_HAZARD_SOURCE=Object.freeze({publication:SUNDAY_DRIVERS_PUBLICATION,page:11});
export const RV_30_SOURCE=Object.freeze({publication:SUNDAY_DRIVERS_PUBLICATION,page:22});

export function sundayDriversAllowed(allowed,{ruleset=CLASSIC_RULESET}={}) {
  return isDeluxeRuleset(ruleset)||Boolean(allowed instanceof Set&&SUNDAY_DRIVERS_SOURCES.some(source=>allowed.has(source.publication)));
}

// --- p. 11: Pedestrian-carried mines and spikes ---
export const CARRIED_HAZARD_KINDS=Object.freeze(["personalCarriedMines","personalCarriedSpikes"]);
export const CARRIED_HAZARD_GE=2;
export const CARRIED_HAZARD_WEIGHT=5;
export const CARRIED_HAZARD_SPOT_INCHES=6;
export const CARRIED_HAZARD_WINDOW_RANGE=1;

export function carriedHazardFieldKind(item) {
  const kind=item?.system?.kind;
  if(kind==="personalCarriedMines")return "mine";
  if(kind==="personalCarriedSpikes")return "spikes";
  return null;
}

// Standing drop places cleanly; running drop scatters on 1 (1d6); window throw scatters on 1-3 (1d6, 50/50 regardless of height).
export function carriedHazardDropCheck({mode="standing",roll=null}={}) {
  choice(mode,["standing","running","window"],"drop mode");
  if(mode==="standing")return {mode,rolled:false,roll:null,scattered:false,spotInches:CARRIED_HAZARD_SPOT_INCHES};
  die(roll);
  const scatterMax=mode==="running"?1:3;
  return {mode,rolled:true,roll,scattered:roll<=scatterMax,spotInches:CARRIED_HAZARD_SPOT_INCHES};
}

// --- p. 22: 30-ft RV (uses bus30 hull, gated with BUSES_OFFERED) & Communications Center ---
export const COMMUNICATIONS_CENTER_SPEC=Object.freeze({
  cost:2000,
  weight:0,
  spaces:0,
  dp:1,
  rangeMiles:25,
  autoScrambleOutgoing:true,
  source:RV_30_SOURCE
});

export const RV_30_SPEC=Object.freeze({
  bodyKey:"bus30",
  lengthFeet:30,
  spaces:BUS_BODIES.bus30[3],
  maxLoad:BUS_BODIES.bus30[2],
  extraHeavyMaxLoad:Math.floor(BUS_BODIES.bus30[2]*1.2),
  armorLocations:10,
  armorCost:BUS_BODIES.bus30[4],
  armorWeight:BUS_BODIES.bus30[5],
  source:RV_30_SOURCE
});

export const rv30Offered=()=>Boolean(BUSES_OFFERED);

// --- pp. 3-4: Chain across a street ---
export const CHAIN_SPEC=Object.freeze({
  hazard:3,
  damagePer5Mph:1,
  singleBreak:7,
  cumulativeBreak:14,
  postSnapMin:3,
  breakSpeedLoss:10,
  pedestrianBlocked:false,
  weaponBreakable:false
});

export function chainCollision({speed,priorDamage=0,target="chain",postIsLampPost=false}) {
  nonnegative(speed,"Collision speed");
  finite(priorDamage,"Prior chain damage",{min:0,integer:true});
  choice(target,["chain","post"],"chain target");
  const absSpeed=Math.abs(speed);
  const damage=Math.floor(absSpeed/5)*CHAIN_SPEC.damagePer5Mph;
  const totalDamage=priorDamage+damage;
  const chainDestroyed=damage>=CHAIN_SPEC.singleBreak||totalDamage>=CHAIN_SPEC.cumulativeBreak;
  const hazard=target==="post"&&postIsLampPost?CHAIN_SPEC.hazard+LAMP_POST_SPEC.hazard:CHAIN_SPEC.hazard;

  if(target==="chain") {
    return {
      target,
      damage,
      vehicleDamage:damage,
      totalDamage,
      broken:chainDestroyed,
      postSnapped:false,
      chainIntactOnGround:false,
      hazard,
      finalSpeed:chainDestroyed?Math.max(0,absSpeed-CHAIN_SPEC.breakSpeedLoss):0,
      continues:chainDestroyed
    };
  }
  const postDestroyedChain=damage>=CHAIN_SPEC.singleBreak;
  const postSnapped=!postDestroyedChain&&damage>=CHAIN_SPEC.postSnapMin;
  const cleared=postDestroyedChain||postSnapped;
  return {
    target,
    damage,
    vehicleDamage:damage,
    totalDamage:postDestroyedChain?priorDamage+damage:priorDamage,
    broken:postDestroyedChain,
    postSnapped,
    chainIntactOnGround:postSnapped,
    hazard,
    finalSpeed:cleared?Math.max(0,absSpeed-CHAIN_SPEC.breakSpeedLoss):0,
    continues:cleared
  };
}

// --- p. 4: Lamp post ---
export const LAMP_POST_SPEC=Object.freeze({
  hazard:3,
  damagePer5Mph:1,
  singleBreak:3,
  breakSpeedLoss:10,
  fireModifier:-6
});

export function lampPostCollision({speed}) {
  nonnegative(speed,"Collision speed");
  const absSpeed=Math.abs(speed);
  const damage=Math.floor(absSpeed/5)*LAMP_POST_SPEC.damagePer5Mph;
  const knockedDown=damage>=LAMP_POST_SPEC.singleBreak;
  return {
    damage,
    vehicleDamage:damage,
    knockedDown,
    hazard:LAMP_POST_SPEC.hazard,
    finalSpeed:knockedDown?Math.max(0,absSpeed-LAMP_POST_SPEC.breakSpeedLoss):0,
    continues:knockedDown
  };
}

export function lampPostWeaponHit({handWeapon=false,hit=true}={}) {
  return {
    toHitModifier:LAMP_POST_SPEC.fireModifier,
    destroyed:!handWeapon&&Boolean(hit)
  };
}

// --- p. 4: Park tree & grass ---
export const PARK_TREE_SPEC=Object.freeze({
  hazard:4,
  dp:20,
  grassManeuverPenalty:1,
  curbPlusGrassPenalty:2
});

export function parkTreeCollision({damageGiven,priorDamage=0}) {
  nonnegative(damageGiven,"Collision damage");
  finite(priorDamage,"Prior tree damage",{min:0,integer:true});
  const totalDamage=priorDamage+damageGiven;
  const broken=totalDamage>=PARK_TREE_SPEC.dp;
  return {
    damageGiven,
    totalDamage,
    remainingDp:Math.max(0,PARK_TREE_SPEC.dp-totalDamage),
    broken,
    hazard:PARK_TREE_SPEC.hazard
  };
}

// Leaves do not impede ground-to-ground fire or movement, but act as smoke between ground (floor 0) and upper building floors (> 0).
export function parkTreeCanopyEffect({fromFloor=0,toFloor=0}={}) {
  finite(fromFloor,"Origin floor",{min:0,integer:true});
  finite(toFloor,"Target floor",{min:0,integer:true});
  const actsAsSmoke=(fromFloor===0&&toFloor>0)||(fromFloor>0&&toFloor===0);
  return {actsAsSmoke,impedesMovement:false};
}

export function parkGrassManeuverPenalty({crossedCurb=false}={}) {
  return crossedCurb?PARK_TREE_SPEC.curbPlusGrassPenalty:PARK_TREE_SPEC.grassManeuverPenalty;
}

// --- p. 4: Overhead walkway / crosswalk ---
export const WALKWAY_SPEC=Object.freeze({
  dp:10,
  centerWidthInches:1,
  centerFloor:2,
  impedesRoad:false,
  grantsCover:false
});

export function walkwayDamage({damage,priorDamage=0}) {
  nonnegative(damage,"Walkway damage");
  finite(priorDamage,"Prior walkway damage",{min:0,integer:true});
  const totalDamage=priorDamage+damage;
  const collapsed=totalDamage>=WALKWAY_SPEC.dp;
  return {
    damage,
    totalDamage,
    remainingDp:Math.max(0,WALKWAY_SPEC.dp-totalDamage),
    collapsed,
    leavesRubble:collapsed
  };
}

export function walkwayCollapseDamage({position,roll}) {
  choice(position,["center","side","under"],"walkway victim position");
  die(roll);
  if(position==="center")return {position,damage:roll,ignoresBodyArmor:false};
  if(position==="side")return {position,damage:Math.max(0,roll-4),ignoresBodyArmor:false};
  return {position,damage:roll,ignoresBodyArmor:true};
}

// --- pp. 4-5: Building partitions ---
export const PARTITION_SPEC=Object.freeze({
  breachDp:3,
  absorbsDamage:false,
  countsTowardCollapse:false
});

export function partitionDamage({damage=0,grenade=false}={}) {
  nonnegative(damage,"Partition damage");
  const breached=Boolean(grenade)||damage>=PARTITION_SPEC.breachDp;
  return {
    breached,
    absorbsDamage:false,
    countsTowardCollapse:false,
    blocksSight:!breached,
    blocksPedestrians:!breached
  };
}
