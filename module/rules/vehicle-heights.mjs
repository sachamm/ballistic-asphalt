// SPDX-License-Identifier: GPL-3.0-only
// How tall each vehicle is, by body (#37; Sacha, 2026-12-25: use the Catalog From Hell's heights everywhere, lines of
// fire included). Uncle Albert's Catalog From Hell (1992), p. 154, read from the page image, in feet at 15 ft to the
// inch. Sacha's rulings of the same day set the heights the page does not give, where a weapon fires from, where a
// shot is aimed, and added the page's rule for firing over a shorter vehicle. Pure: a height is worked out from the
// body whenever it is needed, and no record stores one.
import {finite} from "./validation.mjs";

export const VEHICLE_HEIGHT_SOURCE=Object.freeze({publication:"catalog-from-hell-1992",page:154});
export const LOW_HEIGHT_FT=3.75;
export const MIDDLE_HEIGHT_FT=5.625;
export const TALL_HEIGHT_FT=7.5;
export const TRUCK_HEIGHT_FT=11.25;
export const RIG_HEIGHT_FT=15;
export const PERSON_HEIGHT_FT=5;
// The page's classes: cycles, trikes, subcompacts and compacts; mid-size cars, sedans, luxury cars and station
// wagons; pickups, campers and vans; ten-wheelers. Sacha's ruling: the three racing bodies with the lowest class (a
// sidecar is as tall as its cycle), the minibus with the vans, the 30 ft and 40 ft buses with the ten-wheelers.
// The page's 15 ft for an 18-wheeler applies to tractors and enclosed/tanker/dumper 40-foot trailers.
const BODY_HEIGHTS=Object.freeze({
  subcompact:LOW_HEIGHT_FT,compact:LOW_HEIGHT_FT,formulaOne:LOW_HEIGHT_FT,canAm:LOW_HEIGHT_FT,sprint:LOW_HEIGHT_FT,funnyCar:LOW_HEIGHT_FT,dragster:LOW_HEIGHT_FT,
  trailerMini:LOW_HEIGHT_FT,trailer6Flatbed:LOW_HEIGHT_FT,trailer10Flatbed:LOW_HEIGHT_FT,trailer15Flatbed:LOW_HEIGHT_FT,trailer20Flatbed:LOW_HEIGHT_FT,trailer25Flatbed:LOW_HEIGHT_FT,trailer30Flatbed:LOW_HEIGHT_FT,semiFlatbed:LOW_HEIGHT_FT,
  midsize:MIDDLE_HEIGHT_FT,sedan:MIDDLE_HEIGHT_FT,luxury:MIDDLE_HEIGHT_FT,wagon:MIDDLE_HEIGHT_FT,
  pickup:TALL_HEIGHT_FT,camper:TALL_HEIGHT_FT,van:TALL_HEIGHT_FT,minibus:TALL_HEIGHT_FT,trailer6Van:TALL_HEIGHT_FT,trailer10Van:TALL_HEIGHT_FT,trailer15Van:TALL_HEIGHT_FT,semiDualFlatbed:TALL_HEIGHT_FT,
  cabOverEngine:TRUCK_HEIGHT_FT,cabLongHood:TRUCK_HEIGHT_FT,bus30:TRUCK_HEIGHT_FT,bus40:TRUCK_HEIGHT_FT,trailer20Van:TRUCK_HEIGHT_FT,trailer25Van:TRUCK_HEIGHT_FT,trailer30Van:TRUCK_HEIGHT_FT,
  tractorCabover:RIG_HEIGHT_FT,tractorLongnose:RIG_HEIGHT_FT,tractorSleeperCabover:RIG_HEIGHT_FT,tractorSleeperLongnose:RIG_HEIGHT_FT,semiVan:RIG_HEIGHT_FT,semiReefer:RIG_HEIGHT_FT,semiTanker:RIG_HEIGHT_FT,semiDumper:RIG_HEIGHT_FT,
  rowboat:LOW_HEIGHT_FT,watercraftLight:LOW_HEIGHT_FT,watercraftMedium:LOW_HEIGHT_FT,watercraftHeavy:LOW_HEIGHT_FT,
  dinghy:MIDDLE_HEIGHT_FT,speedboat:MIDDLE_HEIGHT_FT,cruiser:TALL_HEIGHT_FT,yacht:TRUCK_HEIGHT_FT,
  hoverOneMan:LOW_HEIGHT_FT,hoverSmall:LOW_HEIGHT_FT,hoverStandard:MIDDLE_HEIGHT_FT,hoverLarge:TALL_HEIGHT_FT,
  hoverSmallCargo:TRUCK_HEIGHT_FT,hoverCargo:TRUCK_HEIGHT_FT,
  heliOneMan:TALL_HEIGHT_FT,heliSmall:TALL_HEIGHT_FT,heliStandard:TRUCK_HEIGHT_FT,heliTransport:TRUCK_HEIGHT_FT
});
/** Whether a body has a height of its own here. Every cycle and trike body does. */
export const bodyHasHeight=body=>typeof body==="string"&&(Object.hasOwn(BODY_HEIGHTS,body)||body.startsWith("cycle")||body.startsWith("trike"));
/**
 * Feet from the ground to the roof of a vehicle with this body. A body with no height recorded here (a custom or
 * newer one, or a record with none) counts as the lowest class, so it still has one.
 */
export const bodyHeightFeet=body=>typeof body==="string"&&Object.hasOwn(BODY_HEIGHTS,body)?BODY_HEIGHTS[body]:LOW_HEIGHT_FT;

/**
 * Feet above its counter that a weapon fires from: the roof for a turret weapon, half the vehicle's height for any
 * other mount (and for a hand weapon or tripod fired from inside), 5 ft for a person on foot.
 */
export function firingHeightFeet({pedestrian=false,mount="",body}={}) {
  if(pedestrian)return PERSON_HEIGHT_FT;
  const height=bodyHeightFeet(body);
  return mount==="turret"||mount==="turretBack"||mount==="sunroof"?height:height/2;
}
/**
 * Feet above its counter of the point a shot is aimed at: the roof when a vehicle's turret is the target, half the
 * vehicle's height for any other part, 5 ft on a person, and the ground itself for a ground square.
 */
export function aimHeightFeet({pedestrian=false,part="body",ground=false,body}={}) {
  if(ground)return 0;
  if(pedestrian)return PERSON_HEIGHT_FT;
  const height=bodyHeightFeet(body);
  return part==="turret"||part==="sunroof"||part==="pintle"?height:height/2;
}

export const SHOOT_OVER_MODIFIER=-2;
/**
 * Firing over a vehicle in the line (p. 154): only a turret weapon may, from a vehicle whose roof is higher than the
 * one in between, at a target whose top is higher than it too, at -2. `firer`, `between` and `target` are the tops
 * in feet, each counted from the same zero (the counter's elevation plus its height).
 */
export function canShootOver({turret=false,firer,between,target}) {
  for(const [name,value] of [["Firer's height",firer],["Height of the vehicle in between",between],["Target's height",target]])finite(value,name);
  return turret===true&&firer>between+1e-9&&target>between+1e-9;
}

// Which side is up (Sacha, 2026-12-25: "a vaulting vehicle changes height depending on which side is up"). On its
// wheels or roof a vehicle is as high as its body; on its side, as high as its counter is wide; on its nose or tail in
// an end-over-end vault, as high as its counter is long.
// Our reading of when: Classic p. 18 turns a vault half over for each inch it flies, so it is on its wheels for the
// first half inch and makes a quarter turn every half inch after that. A roll counts its own quarter turns.
export const vaultQuartersFlown=flown=>Math.floor(2*finite(flown,"Vault distance",{min:0})+1e-9);
/**
 * The quarter turns a vehicle's saved turn state puts it at, and whether it turns end over end: a vault under way
 * (by the inches flown), a roll under way, or where a finished roll left it. None for any other vehicle, and for a
 * vault saved before its inches were kept.
 */
export function tumbleOf(turnState) {
  const crash=turnState?.crash,whole=value=>Number.isSafeInteger(value)&&value>0?value:0;
  if(crash?.kind==="vault"&&crash.started&&Number.isFinite(crash.inches)&&Number.isFinite(crash.remaining))return {quarters:vaultQuartersFlown(Math.max(0,crash.inches-crash.remaining)),endOverEnd:Boolean(crash.flip)};
  if(crash?.kind==="roll")return {quarters:whole(turnState.rollSide),endOverEnd:false};
  return {quarters:/side$/.test(String(turnState?.rolledTo?.side??""))?1:0,endOverEnd:false};
}
/** Feet from the ground to the top of a vehicle turned that many quarters; the counter's length and width in feet. */
export function turnedHeightFeet({body,lengthFeet,widthFeet,quarters=0,endOverEnd=false}) {
  if(finite(quarters,"Quarter turns",{min:0,integer:true})%2===0)return bodyHeightFeet(body);
  return finite(endOverEnd?lengthFeet:widthFeet,endOverEnd?"Counter length":"Counter width",{min:0});
}
