// SPDX-License-Identifier: GPL-3.0-only
// Streamlining and sloped armor (Compendium 1990, pp. 50-51; issue #27): two choices made when a vehicle is
// designed. Pure helpers only.
export const BODY_OPTIONS_SOURCE=Object.freeze({publication:"compendium-2e-1990",page:51});
// Streamlining: this share of the body's price, no weight, and this much more top speed.
export const STREAMLINE_COST=0.5;
export const STREAMLINE_SPEED=1.1;
// Sloped armor: this much more on the price of all armor, and this to be hit.
export const SLOPE_ARMOR_COST=1.1;
export const SLOPE_TO_HIT=-1;
// The share of interior space lost: a tenth for either, fifteen hundredths for both.
export const spaceLossShare=({streamlined=false,sloped=false}={})=>streamlined&&sloped?0.15:streamlined||sloped?0.1:0;
// Space left after the loss, which is rounded up; the cargo area is worked out separately by the same rule.
export const shapedSpaces=(spaces,options)=>spaces-Math.ceil(spaces*spaceLossShare(options)-1e-8);
export const streamlinedTopSpeed=speed=>Math.floor(speed*STREAMLINE_SPEED/2.5+1e-8)*2.5;
// What a shot at a vehicle with sloped armor adds to the roll. Sloping protects the body and a turret; it does not
// protect a tire or other exposed part, and it gives nothing on a facing whose armor is gone.
export function slopeModifier({sloped=false,targetType="body",facingArmor=0}={}) {
  if(!sloped||!["body","turret"].includes(targetType))return 0;
  return facingArmor>0?SLOPE_TO_HIT:0;
}
// A streamlined vehicle goes a tenth farther on its fuel.
export const STREAMLINE_MILEAGE=1.1;
export const shapedMileage=(mpg,streamlined)=>streamlined?Math.round(mpg*STREAMLINE_MILEAGE*100)/100:mpg;
// A lightweight frame (p. 50): four times the body's price, half its weight, the same maximum load; and the
// vehicle takes double damage in every ram, roll and collision.
export const LIGHT_FRAME_SOURCE=Object.freeze({publication:"compendium-2e-1990",page:50});
export const LIGHT_FRAME_COST=4;
export const LIGHT_FRAME_WEIGHT=0.5;
export const LIGHT_FRAME_DAMAGE=2;
export const frameDamage=(amount,design)=>design?.lightFrame?amount*LIGHT_FRAME_DAMAGE:amount;
export const builtFrame=design=>({...(design?.cabExtension?{cabExtension:design.cabExtension}:{}),lightFrame:Boolean(design?.lightFrame)});
export const FRAME_LOCKED="After the first build, a lightweight frame cannot be added to or taken off this vehicle; it is part of the original design.";
export const builtShape=design=>({streamlined:Boolean(design.streamlined),sloped:Boolean(design.sloped)});
export const SHAPE_LOCKED="After the first build, streamlining and sloped armor cannot be added to or taken off this vehicle; they are part of the original design.";
