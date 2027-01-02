// SPDX-License-Identifier: GPL-3.0-only
import {disarmed} from "./combat-accessories.mjs";
import {requireOpenCover} from "./weapon-covers.mjs";
import {attachedTurret,isLaserTurret,sidecarGun} from "./sidecar-turrets.mjs";
import {cornerMounts} from "./corner-mounts.mjs";
import {isBusBody,isOversizedBody,isTruckCab,TRUCKS_OFFERED} from "./oversized.mjs";
import {isLongBody,purchaseMounts,tallBed} from "./armor-locations.mjs";
import {isDragster,dragsterTurretBlockedEnd,dragsterTurretBlockedMessage} from "./drag-racing.mjs";
import {isCarTrailer,isLongCarTrailer,isVanTrailer,trailerTurretCapacity} from "./car-trailers.mjs";
import {isTractorBody,isSemiTrailer,semiMaxTurrets,semiTurretCapacity,windjammerBlocksFrontTurret} from "./big-rigs.mjs";
import {HOVER_TURRET_CAPACITY,isHoverBody,isOversizedHover,hoverTurretRearBlocked} from "./hovercraft.mjs";
import {HELICOPTER_TURRET_CAPACITY,isHelicopterBody} from "./helicopters.mjs";
import {isRacingBody,vehicleFamily} from "./vehicles.mjs";
import {CLASSIC_RULESET,isDeluxeRuleset} from "./ruleset.mjs";
import {deluxeRocketPlatformAllowed} from "./deluxe/construction-light.mjs";
export function turretCapacity(body,conversion="") {
  if(isCarTrailer(body))return trailerTurretCapacity(body,conversion);
  if(isSemiTrailer(body))return semiTurretCapacity(body);
  if(isHoverBody(body))return HOVER_TURRET_CAPACITY[body];
  if(isHelicopterBody(body))return HELICOPTER_TURRET_CAPACITY[body];
  if(!body||body.startsWith("cycle")||["subcompact","trikeLight"].includes(body))return 0;
  if(isBusBody(body)||isTruckCab(body)||isTractorBody(body))return 4;
  return body==="van"?3:["compact","trikeMedium"].includes(body)?1:2;
}
// A bus may carry two turrets (Compendium 1990 p. 64; Sacha, 2026-12-25): one toward the front of its top and one
// toward the back. A weapon in the back one is mounted on "turretBack", and the back turret's own item names that
// mount too. Every other turret, and every turret in a world saved before this, is the front one: "turret".
export const BACK_TURRET="turretBack";
export const TURRET_MOUNTS=Object.freeze(["turret",BACK_TURRET]);
export const isTurretMount=mount=>TURRET_MOUNTS.includes(mount);
export const turretPlace=item=>(item?.system??item)?.mount===BACK_TURRET?BACK_TURRET:"turret";
// Two turrets on a bus (Compendium 1990 p. 64; Sacha's ruling, 2026-12-25): one is set higher than the other, the
// front one unless the design says the back. The lower one cannot fire into the bus's own end arc that lies beyond
// the higher: the front arc when the front turret is the higher, the back arc otherwise. A lowered concealed
// turret is out of the way. Returns "front", "rear" or "" for a weapon on `mount`.
export const higherTurret=design=>design?.higherTurret===BACK_TURRET?BACK_TURRET:"turret";
export const TURRET_BLOCKED="The bus's higher turret stands in the way: the lower turret cannot fire into that end's arc.";
// A ten-wheel truck (p. 61): the turret on its cab cannot fire back past a bed that stands taller than the cab, which
// is every bed but an open one. The answer is then "cabBack", the cab's own back arc. The turret on the bed fires all
// round, forward over the cab included (p. 62).
export const CAB_TURRET_BLOCKED="The bed stands in the way: the cab's turret cannot fire to the back.";
export const HOVER_TURRET_BLOCKED="A hovercraft with three or four thrust fans cannot fire top-mounted weapons into its rear arc.";
export const HOVER_HIGHER_TURRET_BLOCKED="The hovercraft's higher turret stands in the way: the lower turret cannot fire into that end's arc.";
export const HOVER_OVERSIZED_TURRET_BLOCKED="Top-mounted weapons on this hovercraft cannot fire into the rear arc past three or four thrust fans, and a lower turret cannot fire past a higher turret.";
export const TRACTOR_WINDJAMMER_BLOCKED="The tractor's raised cab air deflector stands in the way: the turret cannot fire into the front arc.";
export const turretBlockedMessage=design=>isTruckCab(design?.body)?CAB_TURRET_BLOCKED:isTractorBody(design?.body)?TRACTOR_WINDJAMMER_BLOCKED:isDragster(design?.body)?dragsterTurretBlockedMessage(design):isLongCarTrailer(design?.body)||isSemiTrailer(design?.body)?"The trailer's higher turret stands in the way: the lower turret cannot fire into that end's arc.":isHoverBody(design?.body)?(hoverTurretRearBlocked(Number(design?.thrustFans??3))?(isOversizedHover(design?.body)?HOVER_OVERSIZED_TURRET_BLOCKED:HOVER_TURRET_BLOCKED):HOVER_HIGHER_TURRET_BLOCKED):TURRET_BLOCKED;
export function turretBlockedEnd(items,design,mount) {
  if(isTruckCab(design?.body))return mount==="turret"&&tallBed(design.bed)?"cabBack":"";
  if(isTractorBody(design?.body))return mount==="turret"&&windjammerBlocksFrontTurret(design)?"front":"";
  if(isDragster(design?.body)&&mount==="turret")return dragsterTurretBlockedEnd(design);
  const hoverRear=isHoverBody(design?.body)&&isTurretMount(mount)&&hoverTurretRearBlocked(Number(design?.thrustFans??3));
  let higherBlocked="";
  if(isTurretMount(mount)&&(isBusBody(design?.body)||isOversizedHover(design?.body)||(isLongCarTrailer(design?.body)&&isVanTrailer(design?.body))||semiMaxTurrets(design?.body)>1)) {
    const high=higherTurret(design);
    if(mount!==high) {
      if(exposedTurret([...items],high))higherBlocked=high==="turret"?"front":"rear";
    }
  }
  if(hoverRear&&higherBlocked&&higherBlocked!=="rear")return Object.freeze([higherBlocked,"rear"]);
  return higherBlocked||(hoverRear?"rear":"");
}
// Where a bought weapon may go: the body's own mounts, and the back turret on a bus, oversized hovercraft or dual-turret trailer.
// A truck's cab also takes a weapon on its back when no tall bed stands behind it (`bed` is the design's bed).
// A 40-foot trailer cannot mount fixed front-firing weapons (Compendium 1990 p. 64).
export const vehiclePurchaseMounts=(body,bed="",{ruleset=CLASSIC_RULESET}={})=>[...purchaseMounts(body).filter(mount=>mount!=="turret"&&!(isSemiTrailer(body)&&mount==="front")),...(isTruckCab(body)&&!tallBed(bed)?["cabBack"]:[]),"turret",...((isBusBody(body)&&!(isDeluxeRuleset(ruleset)&&body==="minibus"))||isTruckCab(body)||isOversizedHover(body)||(isLongCarTrailer(body)&&isVanTrailer(body))||semiMaxTurrets(body)>1?[BACK_TURRET]:[]),...(isTruckCab(body)&&!TRUCKS_OFFERED?[]:cornerMounts(body,bed))];
// The armor a shot aimed at a turret must pass: the top, and on a long body or oversized hovercraft the half of the top the turret sits on.
export const turretFace=(body,place)=>isHelicopterBody(body)?"underbody":place===BACK_TURRET&&(isLongBody(body)||isOversizedHover(body))?"topBack":"top";
// A space on the roof can be occupied without supplying a working mount.
export const occupiesTurretPosition=item=>{
  const part=item.system??item;
  return (part.kind==="turret"||part.kind==="fakeTurret")&&part.location!=="cargo";
};
export const installedTurrets=items=>items.filter(item=>item.system.kind==="turret"&&item.system.location!=="cargo"&&!item.system.onSidecar);
// The turret at a place, the front one unless the back is asked for.
export const installedTurret=(items,place="turret")=>installedTurrets(items).find(item=>turretPlace(item)===place);
const raised=turret=>!turret.system.popUp||turret.system.turretRaised;
// Compendium (1990), p. 83. A decoy can be aimed at, but never provides
// the working mount checked by requireWeaponMount.
export function decoyTurret(items,place="turret") {
  return items.find(item=>item.system.kind==="fakeTurret"&&item.system.location!=="cargo"&&turretPlace(item)===place);
}
export const visibleDecoy=(items,place)=>decoyTurret(items,place)?.system.durability?.value>0;

// Capture the targeted Item before rolling. A second simultaneous hit on
// the same imitation must not spill through to the roof after the first.
export function decoyContact(items,place) {
  if(!isTurretMount(place))return {};
  const decoy=decoyTurret(items,place);
  return decoy?.system.durability?.value>0?{fakeTurret:decoy.id}:{};
}

// Whether a turret can be seen and aimed at: any of them, or the one at `place`.
export function exposedTurret(items,place) {
  return installedTurrets(items).some(turret=>(place===undefined||turretPlace(turret)===place)&&raised(turret))||
    (place===undefined?TURRET_MOUNTS.some(position=>visibleDecoy(items,position)):visibleDecoy(items,place));
}
// The exposed turret a shot aimed at a turret strikes: the one named, or the first that can be seen.
export function aimedTurretPlace(items,place) {
  if(place!==undefined&&place!==null&&place!=="")return exposedTurret(items,place)?place:null;
  return TURRET_MOUNTS.find(mount=>exposedTurret(items,mount))??null;
}
export function requireWeaponMount(items,data,system,state) {
  // The fight record asks about eventual capability without a firing turn.
  if(disarmed(data,state))throw new Error("The ammunition ejector has disarmed this weapon for the turn.");
  if(state)requireOpenCover(data,state);
  if(sidecarGun(data)) {
    if(attachedTurret(system))return;
    const small=items.find(item=>item.system.onSidecar&&isLaserTurret(item)&&item.system.location!=="cargo");
    if(!small||!system.sidecar?.attached)throw new Error("Turret fire requires an attached turret sidecar.");
    if(small.system.durability.value<=0)throw new Error("Turret fire requires an operational installed mount.");
    if(!raised(small))throw new Error("Raise the pop-up turret before firing its weapons.");
    return;
  }
  if(data.sponson&&!items.some(item=>item.system.kind==="sponson"&&item.system.mount===data.mount&&item.system.location!=="cargo"&&item.system.durability.value>0))
    throw new Error("This weapon needs its working side or rear turret.");
  if(!isTurretMount(data.mount))return;
  const turret=installedTurret(items,data.mount);
  if(!turret||turret.system.durability.value<=0)throw new Error("Turret fire requires an operational installed mount.");
  if(turret.system.popUp&&!turret.system.turretRaised)throw new Error("Raise the pop-up turret before firing its weapons.");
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
  if(universalTurret&&!isTurretMount(mount))throw new Error("Only a turret-mounted weapon uses the universal turret exemption.");
  if(targetHeightFeet<ELEVATED_TARGET_FEET)return {allowed:true,reason:"below-restricted-height"};
  if(handWeapon)return {allowed:true,reason:"hand-weapon"};
  if(universalTurret)return {allowed:true,reason:"universal-turret"};
  return horizontalDistanceFeet>targetHeightFeet?{allowed:true,reason:"distance-exceeds-height"}:{allowed:false,reason:"too-steep"};
}

// Classic p. 37: shooting upward costs -1 per full ten feet of height;
// firing down has no penalty.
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

// A turret for one targeting laser (Compendium 1990 p. 85; issue #27): it goes on any car, a subcompact included, or on
// a sidecar, where no other turret is, and has no room for a weapon that takes space.
// Why this vehicle, or its sidecar, takes no such turret, or "".
export function laserTurretPlaceRefusal(body,{sidecar=false,turretSidecar=false}={}) {
  if(sidecar)return turretSidecar?"A sidecar takes one turret.":"";
  return vehicleFamily(body)!=="car"||isOversizedBody(body)||isCarTrailer(body)?"A targeting-laser turret fits only a car or a sidecar.":"";
}
export function laserTurretErrors(items,body,{turretSidecar=false}={}) {
  const errors=[],data=item=>item.system??item,fitted=items.filter(item=>data(item).location!=="cargo"&&!data(item).personal);
  for(const turret of fitted.filter(isLaserTurret)) {
    const sidecar=Boolean(data(turret).onSidecar),guns=fitted.filter(item=>item.type==="weapon"&&Boolean(data(item).onSidecar)===sidecar&&isTurretMount(data(item).mount));
    const refusal=laserTurretPlaceRefusal(body,{sidecar,turretSidecar});
    if(refusal)errors.push(refusal);
    else if(sidecar&&(fitted.some(other=>other!==turret&&occupiesTurretPosition(other)&&data(other).onSidecar)||(data(turret).quantity??1)!==1))errors.push("A sidecar takes one turret.");
    if(data(turret).manned||turretPlace(turret)===BACK_TURRET)errors.push("A targeting-laser turret goes on top and carries no gunner.");
    if(guns.some(item=>data(item).targetingLaser!==true)||guns.reduce((count,item)=>count+(data(item).quantity??1),0)>1)errors.push("A targeting-laser turret holds one targeting laser and nothing else.");
  }
  return errors;
}

// A rocket platform (Compendium 1990, pp. 82 and 84; issue #27): a top mount that takes no space, turns like a
// turret and holds only rockets that are fired once.
export const ROCKET_PLATFORM_SOURCE=Object.freeze({publication:"compendium-2e-1990",page:84});
export const rocketPlatform=data=>data?.kind==="turret"&&data.rocketPlatform===true;
// The largest platform a body carries (p. 82's table): none on a cycle; one space on a subcompact or light trike;
// three on a van or camper; two on the other cars, the pickup, the station wagon and the larger trikes. The racing
// bodies are not in the table and carry none.
export function bodyPlatformCapacity(body,{ruleset=CLASSIC_RULESET}={}) {
  if(isDeluxeRuleset(ruleset)) {
    return deluxeRocketPlatformAllowed(body,{oversized:isOversizedBody(body)||isSemiTrailer(body)}).allowed?3:0;
  }
  if(typeof body!=="string"||body.startsWith("cycle")||isRacingBody(body))return 0;
  if(["subcompact","trikeLight","hoverOneMan","heliOneMan"].includes(body))return 1;
  // A bus takes a platform of up to three spaces too (Compendium 1990 p. 82).
  // So do a truck's cab and its bed, tractors, enclosed/tanker semi-trailers, large/cargo hovercraft (p. 71), and standard/transport helicopters (p. 72).
  if(["van","camper","hoverLarge","heliStandard","heliTransport"].includes(body)||isBusBody(body)||isTruckCab(body)||isTractorBody(body)||semiTurretCapacity(body)>0||isOversizedHover(body))return 3;
  return ["compact","midsize","sedan","luxury","wagon","pickup","trikeMedium","trikeHeavy","trikeXL","hoverSmall","hoverStandard","heliSmall"].includes(body)?2:0;
}
// A rocket fired once and gone: a single rocket, not a pod of several and not a launcher that is reloaded.
export const platformRocket=item=>{const data=item?.system??item;return item?.type==="weapon"&&data.repairClass==="rocket"&&data.disposable===true&&data.rocketPod!==true;};

// A gunner's turret (Compendium 1990, p. 82; issue #27): a turret with its gunner inside it. The gunner takes two
// of its spaces, aims its weapons at +1 and fires nothing else, and is struck before its weapons when the top armor
// is broken through. Our readings are in docs/rules-sources.md.
export const GUNNER_TURRET_SOURCE=Object.freeze({publication:"compendium-2e-1990",page:82});
export const GUNNER_TURRET=Object.freeze({gunnerSpaces:2,least:3,toHit:1});
export const gunnerTurret=items=>installedTurrets(items).find(turret=>turret.system.manned===true)??null;
const gunnerPlace=items=>{const turret=gunnerTurret(items);return turret?turretPlace(turret):null;};
// Who is in a working gunner's turret, or "". `crew`: the vehicle's crew list; someone who is no longer one of its
// gunners is not in the turret, whatever the turret's record says.
export function turretGunnerId(items,crew) {
  const turret=gunnerTurret(items);
  const seated=turret&&turret.system.durability.value>0&&typeof turret.system.assignedCrew==="string"?turret.system.assignedCrew:"";
  return seated&&(crew??[]).some(entry=>entry.actorId===seated&&entry.role==="gunner")?seated:"";
}
const id=item=>item.id??item._id;
// The gunner inside aims the turret's weapons at +1.
export const turretGunnerBonus=(items,crew,personId,weapon)=>personId&&turretGunnerId(items,crew)===personId&&(weapon.system??weapon).mount===gunnerPlace(items)?GUNNER_TURRET.toHit:0;
// The gunner inside fires only the turret's weapons, and in Classic a weapon joined to one of them by a smart link.
// In Original (Deluxe 1985), there is no smart-link bypass: the cupola gunner fires cupola weapons only.
export function turretGunnerRefusal(items,crew,personId,weapon,{ruleset=CLASSIC_RULESET}={}) {
  const place=gunnerPlace(items);
  if(!personId||turretGunnerId(items,crew)!==personId||(weapon.system??weapon).mount===place)return "";
  if(isDeluxeRuleset(ruleset))return "The gunner in the turret fires only its weapons.";
  const turretWeapons=new Set(items.filter(item=>item.type==="weapon"&&item.system.mount===place&&item.system.location!=="cargo").map(id));
  const joined=items.some(item=>item.system.kind==="smartLink"&&item.system.location!=="cargo"&&item.system.durability.value>0&&item.system.linkBroken!==true&&(item.system.linkMembers??[]).includes(id(weapon))&&(item.system.linkMembers??[]).some(member=>turretWeapons.has(member)));
  return joined?"":"The gunner in the turret fires only its weapons, or a weapon smart-linked to one of them.";
}
// Putting a gunner in the turret, or taking them out (person ""). Returns the turret and its update.
export function planTurretGunner(items,crew,{itemId,person}={}) {
  const turret=items.find(item=>id(item)===itemId);
  if(!turret||turret.type!=="component"||turret.system.kind!=="turret"||turret.system.manned!==true||turret.system.location==="cargo")throw new Error("Choose an installed gunner's turret.");
  if(person===""||person===undefined||person===null)return {turret,person:"",update:{"system.assignedCrew":""}};
  const member=(crew??[]).find(entry=>entry.actorId===person);
  if(!member||member.role!=="gunner")throw new Error("Choose one of this vehicle's gunners for the turret.");
  return {turret,person,update:{"system.assignedCrew":person}};
}
