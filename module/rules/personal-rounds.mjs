// SPDX-License-Identifier: GPL-3.0-only
// Hand weapons sold loaded with another round (Compendium 1990, pp. 46 and 80;
// 2036 Catalog Update, 1986, p. 17; #27). Each weapon and round pair is its own
// catalogue entry with its own profile key, so its clips and refills carry the
// round's price and never mix with plain ones.
// Rules that go by the weapon itself (holster, clip size, bayonet, folding stock, silencer) read the base profile.
export const ANTIPERSONNEL_HAND_WEAPONS=Object.freeze(["lightPistol","heavyPistol","machinePistol","smg","rifle"]);
export const HOLLOW_POINT_HAND_WEAPONS=Object.freeze(["lightPistol","heavyPistol","smg","rifle","assaultRifle"]);
export const ANTI_VEHICULAR_HAND_WEAPONS=Object.freeze(["lightPistol","heavyPistol","machinePistol","smg","rifle"]);
const ANTIPERSONNEL_SUFFIX="Antipersonnel",HOLLOW_POINT_SUFFIX="HollowPoint",ANTI_VEHICULAR_SUFFIX="AntiVehicular";
export const antipersonnelProfile=key=>`${key}${ANTIPERSONNEL_SUFFIX}`;
export const hollowPointProfile=key=>`${key}${HOLLOW_POINT_SUFFIX}`;
export const antiVehicularProfile=key=>`${key}${ANTI_VEHICULAR_SUFFIX}`;
export function baseProfile(profile) {
  const text=String(profile??"");
  if(text.endsWith(ANTIPERSONNEL_SUFFIX)) {
    const base=text.slice(0,-ANTIPERSONNEL_SUFFIX.length);
    if(ANTIPERSONNEL_HAND_WEAPONS.includes(base))return base;
  }
  if(text.endsWith(HOLLOW_POINT_SUFFIX)) {
    const base=text.slice(0,-HOLLOW_POINT_SUFFIX.length);
    if(HOLLOW_POINT_HAND_WEAPONS.includes(base))return base;
  }
  if(text.endsWith(ANTI_VEHICULAR_SUFFIX)) {
    const base=text.slice(0,-ANTI_VEHICULAR_SUFFIX.length);
    if(ANTI_VEHICULAR_HAND_WEAPONS.includes(base))return base;
  }
  return profile;
}
