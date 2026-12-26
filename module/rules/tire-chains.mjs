// SPDX-License-Identifier: GPL-3.0-only
// Tire chains (Catalog from Hell, 1992, p. 89; issue #27). Bought for every tire, with no space. Snow and ice make
// a maneuver or hazard D3 less hard than they otherwise would; the vehicle is 10 mph slower at the top, one handling
// class lower, and has no handling bonus from radial tires or racing slicks. Our readings are in
// docs/rules-sources.md. Pure rules.
import {finite} from "./validation.mjs";

export const TIRE_CHAINS_KIND="tireChains";
export const TIRE_CHAINS_SOURCE=Object.freeze({publication:"catalog-from-hell-1992",page:89});
export const TIRE_CHAINS_PER_TIRE=25;
export const TIRE_CHAINS_WEIGHT_PER_TIRE=5;
// How much of the difficulty snow or ice adds the chains take off.
export const TIRE_CHAINS_EASE=3;
export const TIRE_CHAINS_SPEED_LOSS=10;
export const TIRE_CHAINS_HANDLING_LOSS=1;
const tires=wheels=>finite(wheels,"Wheels",{min:2,max:10,integer:true});
export const tireChainsCost=wheels=>TIRE_CHAINS_PER_TIRE*tires(wheels);
export const tireChainsWeight=wheels=>TIRE_CHAINS_WEIGHT_PER_TIRE*tires(wheels);
const dataOf=item=>item?.system??item;
export const tireChainsItem=item=>dataOf(item)?.kind===TIRE_CHAINS_KIND;
// Fitted and working: not packed as cargo, not on a sidecar, not destroyed.
export const tireChainsFitted=items=>items.some(item=>tireChainsItem(item)&&dataOf(item).location!=="cargo"&&!dataOf(item).onSidecar&&(dataOf(item).durability?.value??1)>0);
export const chainedTopSpeed=speed=>Math.max(0,finite(speed,"Top speed",{min:0})-TIRE_CHAINS_SPEED_LOSS);
