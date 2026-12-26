// SPDX-License-Identifier: GPL-3.0-only
// The oil and paint bag launchers (Compendium, second edition, 1990, p. 77, with the flaming-oil and ice rounds of
// pp. 80-81; issue #27): aimed weapons that do no damage. Aimed at a ground square, a hit lays a 1 by 1 inch field
// centred on it and a miss lays nothing. Aimed at a vehicle, at 2 less to hit, a hit coats it as paint does and
// leaves a field of the usual size under it. Our readings are in docs/rules-sources.md. Pure rules.
export const FIELD_GUN_SOURCE=Object.freeze({publication:"compendium-2e-1990",page:77});
export const GROUND_FIELDS=Object.freeze(["oil","paint","burningOil","ice","sand"]);
// What the weapon's round lays; "" for any other weapon.
export const groundFieldOf=data=>GROUND_FIELDS.includes(data?.groundField)?data.groundField:"";
export const FIELD_GUN_VEHICLE_PENALTY=-2;
// The side of the square field a ground shot lays (1" for oil/paint/ice; 1/2" for sand, Catalog from Hell p. 38),
// and the usual counter left under a vehicle (along, across), in inches.
export const GROUND_FIELD_SIZE=1;
export const groundFieldSize=field=>field==="sand"?0.5:GROUND_FIELD_SIZE;
export const UNDER_FIELD=Object.freeze({length:1,width:0.5});
// Turns a coat of paint or oil spoils the aim of those inside, and the heavier coat of a paint bag on the front.
export const COAT_TURNS=3;
export const HEAVY_COAT_TURNS=10;
// What a hit on a vehicle's facing does to it: {until, double} for the turn its coat lasts through, or null.
// Ice and sand do nothing to the vehicle. A paint bag on the front doubles the penalty and lasts ten turns.
export function coatFor(field,side,turn) {
  if(field==="ice"||field==="sand"||!groundFieldOf({groundField:field}))return null;
  return field==="paint"&&side==="front"?{until:turn+HEAVY_COAT_TURNS,double:true}:{until:turn+COAT_TURNS};
}
// Whether the bag holds glow paint (p. 80): the coat also marks the vehicle as glowing, and the field carries the load.
export const glowBag=data=>groundFieldOf(data)==="paint"&&data?.fieldLoad==="glow";
// The field left under a vehicle that was hit. Flaming oil is too thinly spread to light: it leaves plain oil.
// Sand has no effect when fired directly at a vehicle (Catalog from Hell p. 38).
export const underFieldKind=field=>field==="sand"?"":field==="burningOil"?"oil":groundFieldOf({groundField:field});
// What a coat takes from the fire of those inside (turnState: paintedUntil, paintedDouble).
export const paintPenalty=(local,turn)=>(local?.paintedUntil??0)>0&&local.paintedUntil>=turn?((local?.paintedDouble??0)>=turn?-4:-2):0;
