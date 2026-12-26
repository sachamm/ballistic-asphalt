// SPDX-License-Identifier: GPL-3.0-only
// Heavy-duty brakes (Compendium, second edition, 1990, p. 89; issue #27). Bought for every wheel, with no weight or
// space. They add 5 mph to the deceleration that is safe and to each harder step of the braking table. Our reading
// of the page's own list of steps is in docs/rules-sources.md. Pure rules.
import {finite} from "./validation.mjs";

export const HEAVY_BRAKES_KIND="heavyBrakes";
export const HEAVY_BRAKES_SOURCE=Object.freeze({publication:"compendium-2e-1990",page:89});
export const HEAVY_BRAKES_PER_WHEEL=100;
// How much later each step of the braking table comes.
export const HEAVY_BRAKES_SHIFT=5;
export const heavyBrakesCost=wheels=>HEAVY_BRAKES_PER_WHEEL*finite(wheels,"Wheels",{min:2,max:10,integer:true});
const dataOf=item=>item?.system??item;
export const heavyBrakesItem=item=>dataOf(item)?.kind===HEAVY_BRAKES_KIND;
// Fitted and working: not packed as cargo, not on a sidecar, not destroyed.
export const heavyBrakesFitted=items=>items.some(item=>heavyBrakesItem(item)&&dataOf(item).location!=="cargo"&&!dataOf(item).onSidecar&&(dataOf(item).durability?.value??1)>0);
