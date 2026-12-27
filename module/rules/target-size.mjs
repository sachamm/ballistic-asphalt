// SPDX-License-Identifier: GPL-3.0-only
// What a vehicle's size adds to a roll to hit it (Classic p. 27, "Vehicle Targets"; p. 26 for the trike's top).
// Every attack that rolls to hit a vehicle reads this one table. A new body needs only a row here: what is added
// at its front, at its rear or at a side, and `top` for the extra on a shot at its top.
import {facingSurface} from "./armor-locations.mjs";
import {BUSES_OFFERED,TRUCKS_OFFERED} from "./oversized.mjs";
import {DRAG_RACERS_OFFERED} from "./drag-racing.mjs";
import {TRAILERS_OFFERED} from "./car-trailers.mjs";
import {RIGS_OFFERED} from "./big-rigs.mjs";
import {BOATS_OFFERED,BOAT_TARGET_SIZES} from "./boats.mjs";
import {HOVERCRAFT_OFFERED,HOVER_TARGET_SIZES} from "./hovercraft.mjs";
import {HELICOPTERS_OFFERED,HELICOPTER_TARGET_SIZES,isHelicopterBody} from "./helicopters.mjs";
import {CLASSIC_RULESET,isDeluxeRuleset} from "./ruleset.mjs";
import {DELUXE_TARGET_MODIFIERS} from "./deluxe/combat.mjs";

const row=(front,rear,side,top=0,bedFront=0)=>Object.freeze({front,rear,side,top,bedFront});

// Sacha, 2026-12-26 (#293): the two car lines add up, so a compact from the front is -2, and pickups, campers and
// vans are cars. The racing bodies are cars too (Compendium 1990 p. 75).
const CAR=row(-1,-1,0),SMALL_CAR=row(-2,-2,-1),CYCLE=row(-3,-3,-2);

// Buses (Compendium 1990 p. 29): a minibus is +1 from the side, a longer bus +2. The page gives them nothing from
// the front or rear. They join TARGET_SIZES when offered (BUSES_OFFERED).
export const BUS_TARGET_SIZES=Object.freeze({minibus:row(0,0,1),bus30:row(0,0,2),bus40:row(0,0,2)});
// Drag racers (Compendium 1990 p. 75): lift-body drag racer uses the car row; rail dragster is +1 from sides and -1 from front or back.
export const DRAG_TARGET_SIZES=Object.freeze({funnyCar:CAR,dragster:row(-1,-1,1)});
// Car trailers (Compendium 1990 p. 29): 20'+ trailers use Trailer/Bus (+2 from side); 6'-15' use Car; mini uses Small Car.
const LONG_TRAILER=row(0,0,2);
export const CAR_TRAILER_TARGET_SIZES=Object.freeze({
  trailerMini:SMALL_CAR,
  trailer6Van:CAR,trailer6Flatbed:CAR,trailer10Van:CAR,trailer10Flatbed:CAR,trailer15Van:CAR,trailer15Flatbed:CAR,
  trailer20Van:LONG_TRAILER,trailer20Flatbed:LONG_TRAILER,trailer25Van:LONG_TRAILER,trailer25Flatbed:LONG_TRAILER,trailer30Van:LONG_TRAILER,trailer30Flatbed:LONG_TRAILER
});
// Tractors and 40-foot trailers (Compendium 1990 p. 29): Mini-Bus or Tractor +1 from side; Trailer or Bus +2 from side.
const TRACTOR_SIZE=row(0,0,1);
export const TRACTOR_TARGET_SIZES=Object.freeze({
  tractorCabover:TRACTOR_SIZE,tractorLongnose:TRACTOR_SIZE,tractorSleeperCabover:TRACTOR_SIZE,tractorSleeperLongnose:TRACTOR_SIZE
});
export const SEMI_TRAILER_TARGET_SIZES=Object.freeze({
  semiFlatbed:LONG_TRAILER,semiDualFlatbed:LONG_TRAILER,semiVan:LONG_TRAILER,semiReefer:LONG_TRAILER,semiTanker:LONG_TRAILER,semiDumper:LONG_TRAILER
});
// Ten-wheel trucks (the same page): the cab or the bed is +1 from the side, and the bed is -2 from the front, where
// only the part that stands above the cab can be seen. Nothing is given for the cab's front or the bed's back.
const TRUCK=row(0,0,1,0,-2);
export const TRUCK_TARGET_SIZES=Object.freeze({cabOverEngine:TRUCK,cabLongHood:TRUCK});
export const TARGET_SIZES=Object.freeze({
  subcompact:SMALL_CAR,compact:SMALL_CAR,
  midsize:CAR,sedan:CAR,luxury:CAR,wagon:CAR,pickup:CAR,camper:CAR,van:CAR,
  formulaOne:CAR,canAm:CAR,sprint:CAR,
  cycleLight:CYCLE,cycleMedium:CYCLE,cycleHeavy:CYCLE,
  trikeLight:row(-3,-3,-2,-2),trikeMedium:row(-2,-2,-1,-2),trikeHeavy:row(-1,-1,-1,-2),trikeXL:row(-1,-1,0,-2),
  ...(BUSES_OFFERED?BUS_TARGET_SIZES:{}),
  ...(TRUCKS_OFFERED?TRUCK_TARGET_SIZES:{}),
  ...(DRAG_RACERS_OFFERED?DRAG_TARGET_SIZES:{}),
  ...(TRAILERS_OFFERED?CAR_TRAILER_TARGET_SIZES:{}),
  ...(RIGS_OFFERED?{...TRACTOR_TARGET_SIZES,...SEMI_TRAILER_TARGET_SIZES}:{}),
  ...(BOATS_OFFERED?BOAT_TARGET_SIZES:{}),
  ...(HOVERCRAFT_OFFERED?HOVER_TARGET_SIZES:{}),
  ...(HELICOPTERS_OFFERED?HELICOPTER_TARGET_SIZES:{})
});
export const SIDECAR_SIZE=CYCLE;

// Parts aimed at with no facing: an attack ignores the chosen facing for them, so it can't decide their size.
const PARTS_WITHOUT_FACING=Object.freeze(["turret","searchlight","rack","station","solarPanel","pintle"]);

// `side`: the facing picked as the target, which decides front, side or rear (Sacha, 2026-12-25, #293). `firerArc`:
// the target's arc the firer is in, which decides where no facing is picked (our reading): the parts above, an attack
// that names no facing, and the top or underbody, which are none of the three. `targetType`: the part aimed at. The
// size counts for a shot at a part as well (the page's tire example; Sacha, 2026-12-26, for turrets and
// searchlights); only a shot at the top armor itself takes the top's extra. A body with no row adds nothing.
export function targetSizeModifier({body="",firerArc="front",side=firerArc,targetType="body",ruleset=CLASSIC_RULESET}={}) {
  if(targetType==="sidecar"&&isDeluxeRuleset(ruleset))return DELUXE_TARGET_MODIFIERS.sidecar;
  const size=targetType==="sidecar"?SIDECAR_SIZE:Object.hasOwn(TARGET_SIZES,body)?TARGET_SIZES[body]:Object.hasOwn(BUS_TARGET_SIZES,body)?BUS_TARGET_SIZES[body]:Object.hasOwn(TRUCK_TARGET_SIZES,body)?TRUCK_TARGET_SIZES[body]:Object.hasOwn(DRAG_TARGET_SIZES,body)?DRAG_TARGET_SIZES[body]:Object.hasOwn(CAR_TRAILER_TARGET_SIZES,body)?CAR_TRAILER_TARGET_SIZES[body]:Object.hasOwn(TRACTOR_TARGET_SIZES,body)?TRACTOR_TARGET_SIZES[body]:Object.hasOwn(SEMI_TRAILER_TARGET_SIZES,body)?SEMI_TRAILER_TARGET_SIZES[body]:Object.hasOwn(BOAT_TARGET_SIZES,body)?BOAT_TARGET_SIZES[body]:Object.hasOwn(HOVER_TARGET_SIZES,body)?HOVER_TARGET_SIZES[body]:Object.hasOwn(HELICOPTER_TARGET_SIZES,body)?HELICOPTER_TARGET_SIZES[body]:null;
  if(!size)return 0;
  // Only a shot at the armor of a truck's bed front takes that place's own figure.
  if(side==="bedFront"&&targetType==="body")return size.bedFront;
  // Helicopters (Compendium 1990 p. 29) have explicit top and underbody size modifiers (+1 or +2).
  if(targetType==="body"&&isHelicopterBody(body)&&size.underbody!==undefined&&(side==="top"||side==="underbody"))return side==="top"?size.top:size.underbody;
  const seen=PARTS_WITHOUT_FACING.includes(targetType)||["top","underbody"].includes(facingSurface(side))?firerArc:side;
  // A truck's bed front is seen from ahead and its cab back from behind: neither is a side.
  return (seen==="front"||seen==="bedFront"?size.front:seen==="rear"||seen==="cabBack"?size.rear:size.side)+(side==="top"&&targetType==="body"?size.top:0);
}
