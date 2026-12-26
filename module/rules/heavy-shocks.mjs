// SPDX-License-Identifier: GPL-3.0-only
// Heavy-duty shock absorbers (Compendium, second edition, 1990, p. 86; issue #27). Bought for every tire, with no
// space. A hazard's difficulty is one lower, and a hazard brought down to D0 calls for no control roll. Maneuvers
// are not hazards. Our readings are in docs/rules-sources.md. Pure rules.
import {finite} from "./validation.mjs";

export const HEAVY_SHOCKS_KIND="heavyShocks";
export const HEAVY_SHOCKS_SOURCE=Object.freeze({publication:"compendium-2e-1990",page:86});
export const HEAVY_SHOCKS_PER_TIRE=400;
export const HEAVY_SHOCKS_WEIGHT_PER_TIRE=5;
// How much easier each hazard is.
export const HEAVY_SHOCKS_EASE=1;
const tires=wheels=>finite(wheels,"Wheels",{min:2,max:10,integer:true});
export const heavyShocksCost=wheels=>HEAVY_SHOCKS_PER_TIRE*tires(wheels);
export const heavyShocksWeight=wheels=>HEAVY_SHOCKS_WEIGHT_PER_TIRE*tires(wheels);
const dataOf=item=>item?.system??item;
export const heavyShocksItem=item=>dataOf(item)?.kind===HEAVY_SHOCKS_KIND;
// Fitted and working: not packed as cargo, not on a sidecar, not destroyed.
export const heavyShocksFitted=items=>items.some(item=>heavyShocksItem(item)&&dataOf(item).location!=="cargo"&&!dataOf(item).onSidecar&&(dataOf(item).durability?.value??1)>0);
// A hazard's difficulty with the shocks fitted. `eased` tells the report that they took something off.
export function shockedHazard(difficulty,fitted) {
  const hazard=finite(difficulty,"Hazard difficulty",{min:0});
  if(!fitted||hazard<=0)return {difficulty:hazard,eased:false};
  return {difficulty:Math.max(0,hazard-HEAVY_SHOCKS_EASE),eased:true};
}
