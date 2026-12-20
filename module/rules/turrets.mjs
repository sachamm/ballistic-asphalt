// SPDX-License-Identifier: GPL-3.0-only
export const installedTurret=items=>items.find(item=>item.system.kind==="turret"&&item.system.location!=="cargo");
export function exposedTurret(items) {
  const turret=installedTurret(items);return Boolean(turret&&(!turret.system.popUp||turret.system.turretRaised));
}
export function requireWeaponMount(items,data) {
  if(data.mount!=="turret")return;
  const turret=installedTurret(items);
  if(!turret||turret.system.durability.value<=0)throw new Error("Turret fire requires an operational installed mount.");
  if(turret.system.popUp&&!turret.system.turretRaised)throw new Error("Raise the concealed turret before firing its weapons.");
}

// Classic p. 58: ordinary turrets cannot fire above 45 degrees of elevation;
// a universal turret can fire straight up.
export const turretElevationLimit=data=>(data?.system??data)?.universal===true?90:45;

// Classic p. 37: building levels are ten feet high. A street-level vehicle
// weapon cannot hit a target on a third-story rooftop or the fourth floor and
// above (30 ft or higher) unless the vehicle is farther away horizontally than
// the target is high. Universal turrets and hand weapons are exempt. Lower
// targets carry no elevation restriction; elevated firers are outside this rule.
export const ELEVATED_TARGET_FEET=30;
export function streetLevelElevationCheck({targetHeightFeet,horizontalDistanceFeet,mount="",universalTurret=false,handWeapon=false}={}) {
  for(const [label,value]of [["Target height",targetHeightFeet],["Horizontal distance",horizontalDistanceFeet]])
    if(typeof value!=="number"||!Number.isFinite(value)||value<0)throw new Error(`${label} must be a non-negative number of feet.`);
  if(universalTurret&&mount!=="turret")throw new Error("Only a turret-mounted weapon uses the universal turret exemption.");
  if(targetHeightFeet<ELEVATED_TARGET_FEET)return {allowed:true,reason:"below-restricted-height"};
  if(handWeapon)return {allowed:true,reason:"hand-weapon"};
  if(universalTurret)return {allowed:true,reason:"universal-turret"};
  return horizontalDistanceFeet>targetHeightFeet?{allowed:true,reason:"distance-exceeds-height"}:{allowed:false,reason:"too-steep"};
}
