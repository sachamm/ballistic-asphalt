// SPDX-License-Identifier: GPL-3.0-only
// Truck Stop (1983) residual rules (#27):
// - Sec. 3: luxury bus seating (3 spaces, 200 lb, $500 per passenger seat; constants shared with oversized.mjs).
// - Sec. 7: collision placement, speeds and hazards when one vehicle weighs strictly more than five times the other.
// - Sec. 10: flat recharging prices by vehicle size ($20 cycle, $50 car, $100 oversized; 10 min, max 2 vehicles at once).
// - Sec. 10: fixed artillery piece (10-turn cooldown, 8d6 direct / 3d6 in 3" burst, 30 lb / $150 shell, ~12 mi range,
//   base to-hit 13, spotter +1 per consecutive shot down to 6 stationary or 9 moving at 30 mph or less).
// Pure helpers only: no Foundry globals.
import {choice,finite,nonnegative} from "./validation.mjs";
import {isBusBody,isOversizedBody,LUXURY_BUS_PASSENGER_SPACES,LUXURY_BUS_PASSENGER_WEIGHT,LUXURY_BUS_PASSENGER_COST} from "./oversized.mjs";
import {rechargeMinutes} from "./power-supply.mjs";
import {vehicleFamily} from "./vehicles.mjs";

export const TRUCK_STOP_PUBLICATION="truck-stop-1983";
export const TRUCK_STOP_SOURCE=Object.freeze({publication:TRUCK_STOP_PUBLICATION});
// Deluxe (1985) grants luxury bus seating on all three bus bodies: minibus (p. 38) and 30'/40' buses (p. 46).
export const MINIBUS_LUXURY_SOURCE=Object.freeze({publication:"deluxe-1985",page:38});
export const LONG_BUS_LUXURY_SOURCE=Object.freeze({publication:"deluxe-1985",page:46});
export const luxurySeatSources=body=>!isBusBody(body)?[]:body==="minibus"?[TRUCK_STOP_SOURCE,MINIBUS_LUXURY_SOURCE]:[TRUCK_STOP_SOURCE,LONG_BUS_LUXURY_SOURCE];
export {LUXURY_BUS_PASSENGER_SPACES,LUXURY_BUS_PASSENGER_WEIGHT,LUXURY_BUS_PASSENGER_COST};

// --- Sec. 10: Recharging prices by vehicle size ---
export const TRUCK_STOP_RECHARGE_MINUTES=10;
export const TRUCK_STOP_RECHARGE_MAX_VEHICLES=2;
export const TRUCK_STOP_RECHARGE_PRICES=Object.freeze({cycle:20,car:50,oversized:100});

export function truckStopRechargeClass(body) {
  if(typeof body!=="string"||!body)throw new RangeError("Vehicle body is required.");
  if(isOversizedBody(body))return "oversized";
  const family=vehicleFamily(body);
  if(family==="cycle"||family==="trike")return "cycle";
  return "car";
}

export function truckStopRechargeCost(body,{cells=false,highOutput=false}={}) {
  const vehicleClass=truckStopRechargeClass(body);
  return {vehicleClass,cost:TRUCK_STOP_RECHARGE_PRICES[vehicleClass],minutes:rechargeMinutes(cells,highOutput)};
}

// --- Sec. 7: >5x mass collision placement, speeds and hazards ---
export const MASSIVE_COLLISION_RATIO=5;
export const MASSIVE_DROP_HEIGHT_INCHES=3;
export const MASSIVE_DROP_SPEED_LOSS=50;
export const MASSIVE_TBONE_STOP_SPEED=20;

// Evaluates Truck Stop sec. 7 outcomes when one vehicle strictly exceeds 5x the other's mass.
// `rammer` identifies the striking vehicle in rear-end and t-bone impacts (always "A" in collide()).
// `mover` identifies the vehicle moving into contact in sideswipes.
export function massiveCollisionOutcome({type,mover="A",rammer="A",weightA,weightB,speedA,speedB}) {
  choice(type,["head-on","rear-end","t-bone","sideswipe"],"collision type");
  choice(mover,["A","B"],"moving vehicle");
  choice(rammer,["A","B"],"ramming vehicle");
  for(const value of [weightA,weightB,speedA,speedB])nonnegative(value,"Collision input");
  let heavy=null,light=null;
  if(weightA>MASSIVE_COLLISION_RATIO*weightB&&weightB>0){heavy="A";light="B";}
  else if(weightB>MASSIVE_COLLISION_RATIO*weightA&&weightA>0){heavy="B";light="A";}
  else return {applies:false};

  const speedH=heavy==="A"?speedA:speedB,speedL=light==="A"?speedA:speedB;
  let finalH=speedH,finalL=speedL,hazardH=0,hazardL=0;
  let dropHeightInches=0,placement="",mayRunOver=false,heavyFinishes=false,push=false;

  if(type==="head-on") {
    hazardH=4;hazardL=4;
    finalL=Math.max(0,speedL-MASSIVE_DROP_SPEED_LOSS);
    dropHeightInches=MASSIVE_DROP_HEIGHT_INCHES;
    placement="dropped-in-front";
    mayRunOver=true;
    heavyFinishes=speedH>0;
  } else if(type==="rear-end") {
    if(rammer===light) {
      // Lighter vehicle runs into rear of heavier vehicle.
      hazardH=2;hazardL=4;
      finalL=speedH;
      placement="stopped-behind";
      heavyFinishes=false;
    } else {
      // Heavier vehicle runs into rear of lighter vehicle, pushing it ahead.
      hazardH=2;hazardL=4;
      finalL=speedH;
      placement="pushed-ahead";
      mayRunOver=true;
      heavyFinishes=speedH>0;
      push=speedH>0;
    }
  } else if(type==="sideswipe") {
    hazardH=1;hazardL=4;
    if(mover===heavy) {
      placement="pushed-aside";
      heavyFinishes=speedH>0;
    } else {
      placement="lateral-stop";
      heavyFinishes=false;
    }
  } else if(type==="t-bone") {
    if(rammer===heavy) {
      // Heavy vehicle T-bones light vehicle: same as head-on.
      hazardH=4;hazardL=4;
      finalL=Math.max(0,speedL-MASSIVE_DROP_SPEED_LOSS);
      dropHeightInches=MASSIVE_DROP_HEIGHT_INCHES;
      placement="dropped-in-front";
      mayRunOver=true;
      heavyFinishes=speedH>0;
    } else {
      // Light vehicle T-bones heavy vehicle: treat heavy vehicle as a solid obstacle.
      hazardH=0;
      if(speedL<=MASSIVE_TBONE_STOP_SPEED) {
        finalL=0;
        hazardL=Math.max(1,Math.ceil(speedL/10));
        placement="stopped-against-heavy";
      } else {
        finalL=Math.max(0,speedL-MASSIVE_DROP_SPEED_LOSS);
        hazardL=4;
        dropHeightInches=MASSIVE_DROP_HEIGHT_INCHES;
        placement="dropped-from-height";
      }
      heavyFinishes=false;
    }
  }

  return {
    applies:true,
    heavy,
    light,
    speedA:heavy==="A"?finalH:finalL,
    speedB:heavy==="B"?finalH:finalL,
    hazardA:heavy==="A"?hazardH:hazardL,
    hazardB:heavy==="B"?hazardH:hazardL,
    dropHeightInches,
    placement,
    mayRunOver,
    heavyFinishes,
    push
  };
}

export function massiveCollisionNote(outcome,nameA,nameB) {
  if(!outcome?.applies)return "";
  const heavyName=outcome.heavy==="A"?nameA:nameB,lightName=outcome.light==="A"?nameA:nameB;
  const hHaz=outcome.heavy==="A"?outcome.hazardA:outcome.hazardB;
  const lHaz=outcome.light==="A"?outcome.hazardA:outcome.hazardB;
  switch(outcome.placement) {
  case "dropped-in-front":
    return ` Over-5x mass rule (Truck Stop sec. 7): ${heavyName} keeps its speed and course (D${hHaz}); ${lightName} is dropped from ${outcome.dropHeightInches}" ahead of ${heavyName} (-${MASSIVE_DROP_SPEED_LOSS} mph, D${lHaz}) and may be run over.`;
  case "stopped-behind":
    return ` Over-5x mass rule (Truck Stop sec. 7): ${heavyName} keeps its speed and course (D${hHaz}); ${lightName} stays behind it matching speed (D${lHaz}).`;
  case "pushed-ahead":
    return ` Over-5x mass rule (Truck Stop sec. 7): ${heavyName} keeps moving (D${hHaz}), pushing ${lightName} ahead at matched speed (D${lHaz}); matched follow-up contact does no extra damage, and ${lightName} may be run over.`;
  case "pushed-aside":
    return ` Over-5x mass rule (Truck Stop sec. 7): neither speed changes; ${heavyName} passes through ${lightName}'s prior spot pushing it directly aside (D${hHaz} / D${lHaz}).`;
  case "lateral-stop":
    return ` Over-5x mass rule (Truck Stop sec. 7): neither forward speed changes; ${heavyName} holds course (D${hHaz}) while ${lightName} halts lateral motion at contact (D${lHaz}).`;
  case "stopped-against-heavy":
    return ` Over-5x mass rule (Truck Stop sec. 7): ${heavyName} acts as a solid obstacle (unaffected); ${lightName} stops at contact (D${lHaz}).`;
  case "dropped-from-height":
    return ` Over-5x mass rule (Truck Stop sec. 7): ${heavyName} acts as a solid obstacle (unaffected); ${lightName} is lifted and dropped from ${outcome.dropHeightInches}" (-${MASSIVE_DROP_SPEED_LOSS} mph, D${lHaz}).`;
  default:
    return "";
  }
}

// --- Sec. 10: Fixed artillery piece ---
export const FIXED_ARTILLERY=Object.freeze({
  name:"Fixed artillery piece",
  cooldownTurns:10,
  directDamage:"8d6",
  burstDamage:"3d6",
  burstRadiusInches:3,
  shellWeight:30,
  shellCost:150,
  maxRangeMiles:12,
  baseToHit:13,
  spotterMinStationary:6,
  spotterMinMoving:9,
  spotterMaxTargetSpeed:30
});

export function artilleryCooldownReady({lastFiredTurn=null,currentTurn}) {
  finite(currentTurn,"Current turn",{min:1,integer:true});
  if(lastFiredTurn===null||lastFiredTurn===undefined)return {ready:true,nextTurn:currentTurn};
  finite(lastFiredTurn,"Last fired turn",{min:1,integer:true});
  const nextTurn=lastFiredTurn+FIXED_ARTILLERY.cooldownTurns;
  return {ready:currentTurn>=nextTurn,nextTurn};
}

export function artilleryTargetNumber({spotted=false,consecutiveShots=0,targetSpeed=0,rangeMiles=1,otherModifier=0}={}) {
  finite(consecutiveShots,"Consecutive spotted shots",{min:0,integer:true});
  finite(targetSpeed,"Target speed",{min:0});
  finite(rangeMiles,"Range (miles)",{min:0});
  finite(otherModifier,"Other modifier",{min:-30,max:30});
  if(rangeMiles>FIXED_ARTILLERY.maxRangeMiles) {
    throw new RangeError(`Artillery range cannot exceed ${FIXED_ARTILLERY.maxRangeMiles} miles.`);
  }
  const absSpeed=Math.abs(targetSpeed);
  const spottedEffective=Boolean(spotted)&&absSpeed<=FIXED_ARTILLERY.spotterMaxTargetSpeed;
  const floor=spottedEffective?(absSpeed===0?FIXED_ARTILLERY.spotterMinStationary:FIXED_ARTILLERY.spotterMinMoving):FIXED_ARTILLERY.baseToHit;
  const rawBonus=spottedEffective?consecutiveShots:0;
  const adjustedBase=Math.max(floor,FIXED_ARTILLERY.baseToHit-rawBonus);
  const spotterBonus=FIXED_ARTILLERY.baseToHit-adjustedBase;
  const needed=adjustedBase-otherModifier;
  return {
    needed,
    baseToHit:FIXED_ARTILLERY.baseToHit,
    spotterBonus,
    floor,
    spottedEffective,
    directDamage:FIXED_ARTILLERY.directDamage,
    burstDamage:FIXED_ARTILLERY.burstDamage,
    burstRadiusInches:FIXED_ARTILLERY.burstRadiusInches
  };
}
