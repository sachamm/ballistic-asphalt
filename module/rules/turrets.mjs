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
// above (30 ft or higher) unless its horizontal distance exceeds the target's
// height. Hand weapons and universal turrets ignore this limit. Lower
// targets carry no elevation restriction. aimHeight below measures an elevated
// firer's targets from the firer's own elevation.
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

// Classic p. 37: firing at a target on a higher level is at -1 for every ten
// feet of height difference; firing down has no penalty.
export function heightModifier(differenceFeet) {
  if(typeof differenceFeet!=="number"||!Number.isFinite(differenceFeet))throw new Error("Height difference must be a number of feet.");
  return differenceFeet>=10?-Math.floor(differenceFeet/10):0;
}

// What height does to one shot (Classic pp. 37, 58): the to-hit modifier, and
// why an ordinary vehicular weapon cannot reach the target, if it cannot. One
// tabletop inch is fifteen feet.
export const FEET_PER_INCH=15;
export const ELEVATION_REFUSAL="The target is above this weapon's elevation limit: move farther away than the target is high, or use a universal turret or hand weapon.";
export function aimHeight({firerFeet=0,targetFeet=0,rangeInches,mount="",universalTurret=false,handWeapon=false}={}) {
  const difference=targetFeet-firerFeet,modifier=heightModifier(difference);
  const {allowed}=streetLevelElevationCheck({targetHeightFeet:Math.max(0,difference),horizontalDistanceFeet:rangeInches*FEET_PER_INCH,mount,universalTurret,handWeapon});
  return {modifier,refusal:allowed?"":ELEVATION_REFUSAL};
}

// A rocket platform (Compendium 1990, pp. 82 and 84; issue #27): a top mount that takes no space, turns like a
// turret and holds only rockets that are fired once.
export const ROCKET_PLATFORM_SOURCE=Object.freeze({publication:"compendium-2e-1990",page:84});
export const rocketPlatform=data=>data?.kind==="turret"&&data.rocketPlatform===true;
// The largest platform a body carries (p. 82's table): none on a cycle; one space on a subcompact or light trike;
// three on a van or camper; two on the other cars, the pickup, the station wagon and the larger trikes. The racing
// bodies are not in the table and carry none.
export function bodyPlatformCapacity(body) {
  if(typeof body!=="string"||body.startsWith("cycle")||["formulaOne","canAm","sprint"].includes(body))return 0;
  if(["subcompact","trikeLight"].includes(body))return 1;
  if(["van","camper"].includes(body))return 3;
  return ["compact","midsize","sedan","luxury","wagon","pickup","trikeMedium","trikeHeavy","trikeXL"].includes(body)?2:0;
}
// A rocket fired once and gone: a single rocket, not a pod of several and not a launcher that is reloaded.
export const platformRocket=item=>{const data=item?.system??item;return item?.type==="weapon"&&data.repairClass==="rocket"&&data.disposable===true&&data.rocketPod!==true;};
