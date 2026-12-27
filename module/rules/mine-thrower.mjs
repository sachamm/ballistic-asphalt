// SPDX-License-Identifier: GPL-3.0-only
// Mine thrower (Compendium, second edition, 1990, p. 77; issue #27): an aimed weapon that throws a mine counter onto
// a ground square up to 2 inches away. A hit lays the counter there; a miss scatters the mines too thinly to do
// anything, so it lays nothing. Point-blank range gives no bonus. Thrown at a vehicle it needs 9 to hit, point-blank
// range counts, and mines that hit go off only on a 1 or 2. Our readings are in docs/rules-sources.md.
// Pure rules.
import {zoneEffect} from "./hazards.mjs";

export const MINE_THROWER_SOURCE=Object.freeze({publication:"compendium-2e-1990",page:77});
export const THROWN_MINES=Object.freeze(["mine","improvedMine"]);
// What the weapon throws; "" for any other weapon.
export const thrownMine=data=>THROWN_MINES.includes(data?.thrownField)?data.thrownField:"";
// How far it throws, and the side of the square counter it lays, in inches.
export const MINE_THROWER_REACH=2;
export const THROWN_MINE_SIZE=0.5;
// Why a throw at `range` inches is refused, or "". The distance is rounded up, so it never reads as 2.
export const mineThrowRefusal=(range,what="square")=>Number.isFinite(range)&&range<=MINE_THROWER_REACH+1e-9?"":`A mine thrower reaches ${MINE_THROWER_REACH} inches; that ${what} is ${Number.isFinite(range)?Math.ceil(range*100-1e-7)/100:"an unknown number of"} inches away.`;
// The range entry of the to-hit roll: point-blank range gives the thrower nothing at a ground square.
export const mineThrowRangeModifier=modifier=>Math.min(0,modifier);
export const MINE_AT_VEHICLE_TO_HIT=9;
export const mineGoesOff=die=>die===1||die===2;
// The thrower's numbers for a throw at a vehicle: the mine's damage to a body, or to a tire when one is aimed at, with
// the burst and fire of a mine that goes off.
export function thrownAtVehicle(data,{tire=false}={}) {
  const effect=zoneEffect(thrownMine(data),{roll:1,load:data.fieldLoad??""});
  return {...data,toHit:MINE_AT_VEHICLE_TO_HIT,damage:tire?effect.tireDamage:effect.underbodyDamage,burst:effect.burst,
    fireModifier:effect.fireModifier,burnDuration:effect.burnDuration,napalm:Boolean(effect.napalm)};
}
