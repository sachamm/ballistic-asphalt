// SPDX-License-Identifier: GPL-3.0-only
// Mine thrower (Compendium, second edition, 1990, p. 77; issue #27): an aimed weapon that throws a mine counter onto
// a ground square up to 2 inches away. A hit lays the counter there; a miss scatters the mines too thinly to do
// anything, so it lays nothing. Point-blank range gives no bonus. Our readings are in docs/rules-sources.md.
// Pure rules.
export const MINE_THROWER_SOURCE=Object.freeze({publication:"compendium-2e-1990",page:77});
export const THROWN_MINES=Object.freeze(["mine","improvedMine"]);
// What the weapon throws; "" for any other weapon.
export const thrownMine=data=>THROWN_MINES.includes(data?.thrownField)?data.thrownField:"";
// How far it throws, and the side of the square counter it lays, in inches.
export const MINE_THROWER_REACH=2;
export const THROWN_MINE_SIZE=0.5;
// Why a throw at `range` inches is refused, or "". The distance is rounded up, so it never reads as 2.
export const mineThrowRefusal=range=>Number.isFinite(range)&&range<=MINE_THROWER_REACH+1e-9?"":`A mine thrower reaches ${MINE_THROWER_REACH} inches; that square is ${Number.isFinite(range)?Math.ceil(range*100-1e-7)/100:"an unknown number of"} inches away.`;
// The range entry of the to-hit roll: point-blank range gives the thrower nothing.
export const mineThrowRangeModifier=modifier=>Math.min(0,modifier);
