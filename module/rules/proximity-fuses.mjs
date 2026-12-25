// SPDX-License-Identifier: GPL-3.0-only
// Proximity fuses for mines (Compendium, second edition, 1990, p. 81; issue #27). Pure helpers only.
import {phaseStamp} from "./hazards.mjs";

export const FUSE_SOURCE=Object.freeze({publication:"compendium-2e-1990",page:81});
// What a fuse adds to the price of each mine. It has no weight and takes no space.
export const FUSE_COST=100;
// Phases after laying before the fuse arms (the page's usual setting).
export const FUSE_ARMING_PHASES=2;
// With a vehicle within a quarter inch and not touching, the mines go off on this roll of one die or less.
export const FUSE_NEAR_ROLL=4;
export const FUSE_NEAR_INCHES=0.25;
const MINES=["mine","improvedMine"];
export const fusedLayer=data=>MINES.includes(data?.kind)&&data.proximityFuse===true;
// What a fused layer adds to the field it lays: the phase its fuse arms.
export const fuseRecord=(data,state)=>fusedLayer(data)?{fuse:{armsAt:phaseStamp(state)+FUSE_ARMING_PHASES}}:{};
export const fusedField=data=>MINES.includes(data?.kind)&&Number.isInteger(data.fuse?.armsAt);
// A fused field that has not armed yet is inert to every touch.
export const fuseArmed=(data,state)=>fusedField(data)&&phaseStamp(state)>=data.fuse.armsAt;
