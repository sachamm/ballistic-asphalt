// SPDX-License-Identifier: GPL-3.0-only
// Tire chains (Catalog from Hell, 1992, p. 89; issue #27). Bought for every tire, with no space. Snow and ice make
// a maneuver or hazard D3 less hard than they otherwise would; the vehicle is 10 mph slower at the top, one handling
// class lower, and has no handling bonus from radial tires or racing slicks. Our readings are in
// docs/rules-sources.md. Pure rules.
// Light tire chains (Deluxe, 1985, p. 32) are a kind of their own: $20 a tire, no weight, the same help on snow and
// ice, and nothing lost in speed or handling.
import {finite} from "./validation.mjs";

export const TIRE_CHAINS_KIND="tireChains";
export const TIRE_CHAINS_SOURCE=Object.freeze({publication:"catalog-from-hell-1992",page:89});
export const LIGHT_TIRE_CHAINS_KIND="lightTireChains";
export const LIGHT_TIRE_CHAINS_SOURCE=Object.freeze({publication:"deluxe-1985",page:32});
export const LIGHT_TIRE_CHAINS_PER_TIRE=20;
export const TIRE_CHAINS_KINDS=Object.freeze([TIRE_CHAINS_KIND,LIGHT_TIRE_CHAINS_KIND]);
export const TIRE_CHAINS_PER_TIRE=25;
export const TIRE_CHAINS_WEIGHT_PER_TIRE=5;
// How much of the difficulty snow or ice adds the chains take off.
export const TIRE_CHAINS_EASE=3;
export const TIRE_CHAINS_SPEED_LOSS=10;
export const TIRE_CHAINS_HANDLING_LOSS=1;
const tires=wheels=>finite(wheels,"Wheels",{min:2,max:10,integer:true});
export const tireChainsCost=(wheels,kind=TIRE_CHAINS_KIND)=>(kind===LIGHT_TIRE_CHAINS_KIND?LIGHT_TIRE_CHAINS_PER_TIRE:TIRE_CHAINS_PER_TIRE)*tires(wheels);
export const tireChainsWeight=(wheels,kind=TIRE_CHAINS_KIND)=>kind===LIGHT_TIRE_CHAINS_KIND?0:TIRE_CHAINS_WEIGHT_PER_TIRE*tires(wheels);
const dataOf=item=>item?.system??item;
export const tireChainsItem=item=>TIRE_CHAINS_KINDS.includes(dataOf(item)?.kind);
// Fitted and working: not packed as cargo, not on a sidecar, not destroyed.
const fitted=item=>tireChainsItem(item)&&dataOf(item).location!=="cargo"&&!dataOf(item).onSidecar&&(dataOf(item).durability?.value??1)>0;
export const tireChainsFitted=items=>items.some(fitted);
// The heavier chains, which cost speed and handling.
export const slowTireChainsFitted=items=>items.some(item=>fitted(item)&&dataOf(item).kind===TIRE_CHAINS_KIND);
export const chainedTopSpeed=speed=>Math.max(0,finite(speed,"Top speed",{min:0})-TIRE_CHAINS_SPEED_LOSS);
