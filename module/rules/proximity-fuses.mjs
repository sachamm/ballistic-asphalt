// SPDX-License-Identifier: GPL-3.0-only
// Proximity fuses for mines (Compendium, second edition, 1990, p. 81; issue #27). Pure helpers only.
import {CLASSIC_RULESET,phasesPerTurn,scalePhases} from "./ruleset.mjs";
import {finite} from "./validation.mjs";

function stampFor(state,ruleset=CLASSIC_RULESET) {
  const perTurn=phasesPerTurn(ruleset);
  finite(state.turn,"Turn",{min:1,integer:true});
  finite(state.phase,"Phase",{min:1,max:perTurn,integer:true});
  return (state.turn-1)*perTurn+state.phase-1;
}

export const FUSE_SOURCE=Object.freeze({publication:"compendium-2e-1990",page:81});
// What a fuse adds to the price of each mine. It has no weight and takes no space.
export const FUSE_COST=100;
// Phases after laying before the fuse arms (the page's usual setting).
export const FUSE_ARMING_PHASES=2;
// The time can be changed between fights (Sacha, 2026-12-25: build it). The page sets no bounds. Ours: a whole
// number of phases, at least 1, so the mines never arm in the phase they are laid; 99 is only the form's limit.
export const FUSE_ARMING_LIMITS=Object.freeze({min:1,max:99});
// The arming time a layer's fused mines are set to. A layer with none recorded, as every layer saved before this,
// has the usual one (scaled to the active ruleset's phase clock).
export const fuseArmingPhases=(data,{ruleset=CLASSIC_RULESET}={})=>Number.isInteger(data?.fuseArming)&&data.fuseArming>=FUSE_ARMING_LIMITS.min&&data.fuseArming<=FUSE_ARMING_LIMITS.max?data.fuseArming:scalePhases(FUSE_ARMING_PHASES,ruleset);
// With a vehicle within a quarter inch and not touching, the mines go off on this roll of one die or less.
export const FUSE_NEAR_ROLL=4;
export const FUSE_NEAR_INCHES=0.25;
const MINES=["mine","improvedMine","heavyMine"];
export const fusedLayer=data=>MINES.includes(data?.kind)&&data.proximityFuse===true;
// What a fused layer adds to the field it lays: the phase its fuse arms.
export const fuseRecord=(data,state,{ruleset=CLASSIC_RULESET}={})=>{
  if(!fusedLayer(data))return {};
  return {fuse:{armsAt:stampFor(state,ruleset)+fuseArmingPhases(data,{ruleset})}};
};
// A mine layer that holds fused mines: sold with them, or with some listed in one of its magazines (mixed loads).
// `fusedRound` says whether a magazine's catalogue key is a fused mine.
export const holdsFusedMines=(data,fusedRound=()=>false)=>MINES.includes(data?.kind)&&(data.proximityFuse===true||[data.rounds,...(data.magazines??[]).map(magazine=>magazine?.rounds)].some(list=>(list??[]).some(fusedRound)));
// Why this layer's arming time cannot be set to `phases`; null when it can.
export function fuseArmingRefusal(data,phases,fusedRound,{ruleset=CLASSIC_RULESET}={}) {
  if(!holdsFusedMines(data,fusedRound))return "Choose a mine dropper that holds fused mines.";
  if(data.location==="cargo")return "Fit the mine dropper before setting its fuses.";
  if((data.durability?.value??1)<=0)return "The mine dropper is destroyed.";
  if(!Number.isInteger(phases)||phases<FUSE_ARMING_LIMITS.min||phases>FUSE_ARMING_LIMITS.max)return `Choose an arming time of ${FUSE_ARMING_LIMITS.min} to ${FUSE_ARMING_LIMITS.max} whole phases.`;
  if(phases===fuseArmingPhases(data,{ruleset}))return `Its fused mines already arm ${phases} phase${phases===1?"":"s"} after they are laid.`;
  return null;
}
export const fusedField=data=>MINES.includes(data?.kind)&&Number.isInteger(data.fuse?.armsAt);
// A fused field that has not armed yet is inert to every touch.
export const fuseArmed=(data,state,{ruleset=CLASSIC_RULESET}={})=>fusedField(data)&&stampFor(state,ruleset)>=data.fuse.armsAt;
