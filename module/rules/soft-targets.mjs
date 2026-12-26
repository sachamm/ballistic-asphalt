// SPDX-License-Identifier: GPL-3.0-only
// The dart-stream gun (Compendium, second edition, 1990, p. 76; issue #27): a weapon whose shot harms people on
// foot and tires as any shot does, and does nothing to vehicle armor or any other part. Fired at a cycle, it does
// its full damage when the cycle's location roll gives the rider or a tire. Our readings are in
// docs/rules-sources.md. Pure rules.
export const SOFT_SOURCE=Object.freeze({publication:"compendium-2e-1990",page:76});
export const softOnly=data=>data?.softOnly===true;
// What a hit from such a weapon can do, from what it was aimed at:
// "full": a person on foot or a tire, harmed as by any shot;
// "cycle": a cycle's body, where the location roll decides;
// "none": armor or any other part, which it cannot harm.
export function softReach({pedestrian=false,tire=false,cycle=false,sidecar=false,part=false}={}) {
  if(pedestrian||tire)return "full";
  if(sidecar||part)return "none";
  return cycle?"cycle":"none";
}
// On a cycle's location tables only the rider and the tires can be harmed.
export const softCycleLocation=kind=>kind==="driver"||kind==="tire";
export const SOFT_NOTHING="the flechettes harm only people and tires";
