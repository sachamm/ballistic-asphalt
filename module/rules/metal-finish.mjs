// SPDX-License-Identifier: GPL-3.0-only
// Laser-reflective (LR) finish on metal armor (issue #23; Classic p. 49, decisions by Sacha, 2026-12-23).
// In our words: metal armor may be polished and treated to reflect lasers. The finish adds a tenth to the metal's
// price and nothing to its weight. Each section's metal has one finish: the body's (design.metalFinish, also a
// cycle's) and the sidecar's (design.sidecarMetalFinish). Armored accessories of metal take the finish of their
// section, since p. 49 keeps every armored part of a vehicle to one type per layer.
// - Effect: a laser is halved (rounded down) before it meets finished metal. The metal still loses a point for
//   each 6 on the damage dice, as the dice are unchanged.
// - No stacking: finished metal over LR plastic halves a laser once in all.
// - Repair: finished metal repairs at twice plain metal's price, like LR plastic; the metal's own finish decides.
import {choice} from "./validation.mjs";

export const METAL_FINISHES={plain:2.5,reflective:2.75};
export const METAL_WEIGHT_FACTOR=5;
// Plain metal's repair multiplier (the existing reading of p. 52's per-point repair price for metal).
const METAL_REPAIR_MULTIPLIER=2.5;

export const metalFinish=finish=>choice(finish||"plain",Object.keys(METAL_FINISHES),"metal finish");
// [cost factor, weight factor] of a metal armor point against the body's plastic point.
export const metalFactors=finish=>[METAL_FINISHES[metalFinish(finish)],METAL_WEIGHT_FACTOR];
export const reflectiveMetal=finish=>metalFinish(finish)==="reflective";
export const metalRepairMultiplier=finish=>METAL_REPAIR_MULTIPLIER*(reflectiveMetal(finish)?2:1);
const finishKey=section=>section==="sidecar"?"sidecarMetalFinish":"metalFinish";
export const sectionMetalFinish=(design,section)=>metalFinish(design?.[finishKey(section)]);
