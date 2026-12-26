// SPDX-License-Identifier: GPL-3.0-only
// Paint-proof windshield (Compendium, second edition, 1990, p. 90; issue #27): $1,000, no weight or space. A paint
// cloud does nothing to a vehicle that has one. The same treatment costs $100 on a gas mask or a helmet.
// Sacha, 2026-12-25: the paint of a paint grenade is kept off too. It lies as a paint cloud, so one rule covers both.
// Our readings are in docs/rules-sources.md. Pure rules.
export const PAINT_WINDSHIELD_KIND="paintWindshield";
export const PAINT_PROOF_SOURCE=Object.freeze({publication:"compendium-2e-1990",page:90});
export const PAINT_WINDSHIELD_COST=1000;
export const PAINT_PROOF_GEAR_COST=100;
const dataOf=item=>item?.system??item;
// Fitted and whole: not packed as cargo, not on a sidecar, not destroyed.
export const paintWindshieldFitted=items=>(items??[]).some(item=>dataOf(item)?.kind===PAINT_WINDSHIELD_KIND&&dataOf(item).location!=="cargo"&&!dataOf(item).onSidecar&&(dataOf(item).durability?.value??1)>0);
// A mask or helmet treated the same way: paint does not coat it.
export const paintProofGear=item=>dataOf(item)?.paintProof===true;
