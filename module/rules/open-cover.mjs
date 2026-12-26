// SPDX-License-Identifier: GPL-3.0-only
// Looking for cover in open ground, an optional rule (AADA Atlas 4 p. 54; #15). See docs/rules-sources.md.
import {choice} from "./validation.mjs";

/** How carefully someone looks: what it adds to the die, and the share of their running speed they keep to that turn. */
export const LOOK_CARE=Object.freeze({
  quick:Object.freeze({label:"Quick look",bonus:0,share:1}),
  careful:Object.freeze({label:"Careful look, half speed this turn",bonus:1,share:1/2}),
  thorough:Object.freeze({label:"Thorough look, quarter speed this turn",bonus:2,share:1/4})
});
export const lookCare=value=>choice(value,Object.keys(LOOK_CARE),"way of looking for cover");
/** The most a look lets this person move in the turn, in quarter-inch squares; null for no limit. A turn's inches are a tenth of the mph. */
export function lookLimit(care,runningSpeed) {
  const {share}=LOOK_CARE[lookCare(care)];
  return share===1?null:Math.floor(runningSpeed*share/2.5+1e-9);
}
/** What fire at someone takes after this die, bonus included. */
export const coverFound=total=>total<=2?0:total<=4?-1:total===5?-2:-4;
/** Inches this turn's look still allows, or Infinity. `turn` is "encounter:turn". */
export function lookAllows(data,turn) {
  const look=data?.search;
  if(look?.turn!==turn||look.limit==null)return Infinity;
  return Math.max(0,look.limit*0.25-(data.movementTurn===turn?data.turnMoved??0:0));
}
