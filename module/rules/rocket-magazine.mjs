// SPDX-License-Identifier: GPL-3.0-only
// Rocket magazines (Compendium, second edition, 1990, p. 84; issue #27): what one holds, and the loss of an empty one.
// Pure helpers only; our readings are in docs/rules-sources.md.
export const ROCKET_MAGAZINE_SOURCE=Object.freeze({publication:"compendium-2e-1990",page:84});
export const ROCKET_MAGAZINE_SIZES=Object.freeze([[1,"One"],[2,"Two"],[3,"Three"]].map(Object.freeze));
const SPACE=Object.freeze({cost:50,weight:15});

// The magazine of `size` spaces for this single rocket: the rocket's own numbers, with the rockets as ammunition.
export function rocketMagazineSystem(rocket,size) {
  const {disposable:_single,...system}=structuredClone(rocket),shots=Math.floor(size/rocket.spaces+1e-9);
  return {...system,cost:SPACE.cost*size,weight:SPACE.weight*size,spaces:size,ammunition:{value:shots,max:shots},ammoCost:rocket.cost,ammoWeight:rocket.weight,rocketMagazine:true};
}
// A loaded magazine is lost with one rocket's damage points; an empty one as soon as the armor over it is breached.
export const emptyMagazine=system=>system?.rocketMagazine===true&&!(system.ammunition?.value>0)&&system.durability?.value>0;
