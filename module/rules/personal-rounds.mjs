// SPDX-License-Identifier: GPL-3.0-only
// Hand weapons sold loaded with another round (Compendium 1990, p. 80; #27 step 3).
// Each weapon and round pair is its own catalogue entry with its own profile key,
// so its clips and refills carry the round's price and never mix with plain ones.
// Rules that go by the weapon itself (holster, clip size, bayonet) read the base profile.
export const ANTIPERSONNEL_HAND_WEAPONS=Object.freeze(["lightPistol","heavyPistol","machinePistol","smg","rifle"]);
const SUFFIX="Antipersonnel";
export const antipersonnelProfile=key=>`${key}${SUFFIX}`;
export function baseProfile(profile) {
  const text=String(profile??"");
  if(!text.endsWith(SUFFIX))return profile;
  const base=text.slice(0,-SUFFIX.length);
  return ANTIPERSONNEL_HAND_WEAPONS.includes(base)?base:profile;
}
