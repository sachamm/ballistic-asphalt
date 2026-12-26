// SPDX-License-Identifier: GPL-3.0-only
import {electronicsPower} from "./laser-reserve.mjs";
import {looseSeat} from "./loose-sidecar.mjs";
// Read-side explanations for a character's personal combat commands. These run
// the same checks as the personal fire, reload and skill-check services, in
// the same order, for everything that depends only on the character, its
// carried items, the encounter and the recorded vehicle seats. The target,
// range, arc, line of fire, chosen power pack, chosen spare, chosen skill and
// unfinished movement are checked when the command is sent. The services stay
// authoritative; this never permits or blocks a command.
import {conscious,controlsAvailable} from "./personal-effects.mjs";
import {spendShot,rocketPodSize} from "./combat.mjs";
import {tripodItem,tripodMagazineItem,tripodGearItem,tripodMembers,tripodPower,tripodLauncherItem,tripodMagazineMatches,chargedTripodBatteries,TRIPOD_LAUNCHER_FIRE} from "./personal-tripods.mjs";
import {takingOffBattery,batteryBackSwap} from "./personal-gear.mjs";
import {beamPowerWorking} from "./equipment.mjs";
import {personalLoad,personalClip,spareForProfile} from "./personal-equipment.mjs";
import {personalLauncherItem,personalLauncherRounds} from "./personal-grenade-launcher.mjs";
import {personalCarryLimit} from "./personal-armor.mjs";
import {representedOnFoot,resting} from "./pedestrians.mjs";
import {phaseStamp} from "./hazards.mjs";
import {weaponUseRefusal} from "./weapon-use.mjs";
import {carryingObstacle} from "./obstacle-carrying.mjs";
import {isAvCrossbow,singleShotReloadSpec} from "./dueltrack-weapons.mjs";

// One personal firing action per character per turn is keyed to the encounter and turn.
export const personalTurnKey=state=>`${state.id}:${state.turn}`;

// The encounter vehicles a seated character can fire a hand weapon from: a
// crew seat or an attached sidecar's passenger seat, limited to the recorded
// seated vehicle when there is one. `actors` is the world's actor list.
export function personalFiringVehicles(person,state,actors) {
  const inSidecar=other=>Boolean(other.system.design?.sidecar&&other.system.sidecar?.attached&&other.system.sidecar?.passengerId===person.id);
  return actors.filter(other=>other.type==="vehicle"&&state.participants.includes(other.uuid)&&(other.system.crew.some(member=>member.actorId===person.id)||inSidecar(other))&&(!person.system.seatedVehicle||person.system.seatedVehicle===other.uuid));
}

// The encounter vehicles a seated character can reload in: crew seats only.
export function personalReloadVehicles(person,state,actors) {
  return actors.filter(actor=>actor.type==="vehicle"&&state.participants.includes(actor.uuid)&&actor.system.crew.some(member=>member.actorId===person.id)&&(!person.system.seatedVehicle||person.system.seatedVehicle===actor.uuid));
}

const blocker=(reason,remedy="")=>({reason,remedy});
const busy=(system,state)=>{const ped=system.pedestrian??{};return {ped,boarding:Boolean(system.boarding?.encounter),standing:ped.standingUntil>phaseStamp(state),resting:resting(ped)};};
const seatRemedy="Ask the GM to record this character's seat in exactly one encounter vehicle.";

// Returns null when no character- or weapon-level rule blocks Fire personal
// weapon, or {reason, remedy}. `person` is the character actor (plain object
// with `id`, `uuid`, `system`), `items` its embedded items and `actors` the
// world's actors for the occupied-vehicle lookup.
export function personalFireBlocker({person,weapon,items=[],state,actors=[]}) {
  const system=person.system;
  // The dispatcher's shared weapon-use guard refuses these first.
  if(weaponUseRefusal(system))return blocker(weaponUseRefusal(system),carryingObstacle(system)?"Put the obstacle down (one turn) to use weapons again.":"Resolve this before using weapons.");
  if(!controlsAvailable(system))return blocker("This character cannot act.","The character must be conscious and not stunned.");
  if(system.personalOperation?.encounter)return blocker("Finish the pending personal equipment action before firing.","Firing is possible once the pending action completes.");
  const {ped,boarding,standing,resting:rest}=busy(system,state);
  if(boarding||standing||rest)return blocker("Finish boarding, standing or resting before firing.","Firing is possible once that action completes.");
  const limit=personalCarryLimit(system);
  let load;
  try{load=personalLoad(items,limit);}catch(error){return blocker(error.message);}
  if(load>limit)return blocker(`Reduce this loadout to ${limit} GE before firing.`,"Remove or drop carried equipment until the load fits.");
  if(representedOnFoot(system,state.participants.includes(person.uuid))) {
    if(!state.participants.includes(person.uuid))return blocker("Include this pedestrian in the encounter first.","Ask the GM to add this character to the encounter.");
    if(["sprint","crawl"].includes(ped.pace))return blocker("Sprinting or crawling characters cannot fire.","Choose a pace other than sprinting or crawling.");
  } else {
    const seat=looseSeat(person,state);
    const vehicles=seat?actors.filter(actor=>actor.uuid===seat.cycleUuid):personalFiringVehicles(person,state,actors);
    if(vehicles.length!==1)return blocker("Record this character's occupied vehicle before firing a hand weapon from it.",seatRemedy);
    if(seat?.crash?.firePenalty===null)return blocker("The vehicle's current movement prevents aimed fire.");
    if(!seat&&vehicles[0].system.destroyed)return blocker("Resolve escape from the destroyed vehicle first.");
  }
  const data=weapon.system;
  if(data.kind==="tripodWeapon")return blocker("Use the tripod firing action for tripod-mounted weapons.");
  if(data.personalMelee)return blocker("Use the adjacent melee action with this blade.");
  if(data.storedIn)return blocker("Retrieve this weapon from its backpack before firing.","Use Move equipment to carry it ready.");
  if(weapon.type!=="weapon"||!data.personal||data.kind!=="personalWeapon")return blocker("Choose a supported personal weapon.");
  if((data.quantity??1)!==1)return blocker("Use individual weapon records.","Split grouped weapons into one record each.");
  if(!/^(?:\d{1,3}d6(?:[+-]\d{1,3})?|\d{1,4})$/.test(data.damage))return blocker("Use a whole number or Nd6 damage formula.","Correct the weapon's damage on its item sheet.");
  // Power depends on the chosen pack. Only explain when no choice could supply
  // a shot, using the service's own pack eligibility.
  const energy=data.powerPerShot>0;
  const packs=energy?items.filter(pack=>pack.system.personal&&pack.system.kind==="personalPowerPack"&&pack.system.durability.value>0&&(pack.system.quantity??1)===1):[];
  const packShots=Math.max(0,...packs.map(pack=>Math.floor(pack.system.power.value/data.powerPerShot)));
  const recharge="Carry a weapon power pack with enough charge and choose it under Personal weapon power, or record a recharge between encounters.";
  if(energy&&!data.personalBeam&&!packs.length)return blocker("This Gauss weapon requires a carried power pack as well as ammunition.","Carry a charged weapon power pack and choose it under Personal weapon power.");
  if(energy&&!data.personalBeam&&packShots<1)return blocker("Insufficient personal weapon power.",recharge);
  if(energy&&data.personalBeam&&(data.personalPower?.value??0)<1&&packShots<1)return blocker("Insufficient personal weapon power.",recharge);
  // A one-shot beam tube (Compendium p. 48) has only its internal shot.
  if(!energy&&data.personalBeam&&(data.personalPower?.value??0)<1)return blocker("Insufficient personal weapon power.","This one-shot tube is spent. Replace it between encounters.");
  try{
    spendShot({ammunition:data.personalBeam?1:data.ammunition.value,lastFired:data.lastFired,crewLastFired:system.lastFired,turnKey:personalTurnKey(state),durability:data.durability.value});
  }catch(error){return blocker(error.message,shotRemedy(error.message,data));}
  return null;
}

function shotRemedy(message,data) {
  if(/destroyed/.test(message))return "Repair or replace it between encounters.";
  if(/empty/.test(message))return data.disposable?"A spent disposable weapon cannot fire again.":"Start a reload with a loaded spare.";
  if(/weapon has already fired/.test(message))return "It can fire again next turn.";
  if(/crew member has already fired/.test(message))return "Each character has one firing action per turn. Fire again next turn.";
  return "";
}

// Returns null or {reason, remedy} for Start reload. The chosen spare and
// helper are checked when sent; the sheet already reports a missing spare.
// `spares` are the loaded spares the sheet offers for this weapon.
export function personalReloadBlocker({person,weapon,spares=[],state,actors=[]}) {
  const system=person.system;
  if(!controlsAvailable(system))return blocker("Choose a conscious character.","Reloading needs this character conscious and not stunned.");
  const {boarding,standing,resting:rest}=busy(system,state);
  if(system.personalOperation?.encounter||boarding||standing||rest)return blocker("Finish the pending action, standing or rest before reloading.","Reloading is possible once that action completes.");
  if(system.lastFired===personalTurnKey(state))return blocker("This character has already used this turn's firing action.","Reload next turn.");
  if(!representedOnFoot(system,state.participants.includes(person.uuid))&&personalReloadVehicles(person,state,actors).length!==1)return blocker("Record the occupied vehicle before reloading.",seatRemedy);
  const data=weapon.system;
  if(data.storedIn)return blocker("Retrieve the weapon and spare from their backpacks before reloading.","Use Move equipment to carry it ready.");
  if(weapon.type!=="weapon"||!data.personal||data.durability.value<=0)return blocker("The weapon or loaded spare is unavailable.",data.durability.value<=0?"This weapon is destroyed. Repair or replace it between encounters.":"");
  // A launcher whose load order does not match its count cannot give up its clip.
  if(personalLauncherItem(weapon)){try{personalLauncherRounds(data);}catch(error){return blocker(error.message,"Set its load again between encounters.");}}
  const reloadSpec=singleShotReloadSpec(data.personalProfile);
  if(reloadSpec.requiresDeployed&&data.wearMode!=="laidDown")return blocker("Deploy the tripod weapon before reloading.","Use Deploy tripod first.");
  if(reloadSpec.singleShot&&data.ammunition.value>0&&spares.some(clip=>compatibleSpare(data,clip)))return blocker(`The ${reloadSpec.noun} is already loaded.`, `Fire it before loading another ${data.personalProfile==="bazooka"?"shell":data.personalProfile==="speargun"?"spear":data.personalProfile==="bow"?"arrow":"bolt"}.`);
  return null;
}

// Mirrors the reload service's spare compatibility check for one spare.
function compatibleSpare(data,clip) {
  if(clip.system.storedIn||!clip.system.personal||clip.system.durability.value<=0||!["personalClip","personalShell"].includes(clip.system.kind))return false;
  if(spareForProfile(clip.system.personalProfile)!==data.personalProfile||clip.system.ammunition.value<=0)return false;
  try{return clip.system.ammunition.max===personalClip(data.personalProfile,clip.system.clipType||"standard").system.ammunition.max;}
  catch{return false;}
}

// Returns null or {reason, remedy} for Roll skill check. The skill-specific
// control check for driving and weapon skills is made when the check is sent.
export function personalSkillCheckBlocker({person,state}) {
  const system=person.system;
  if(system.personalOperation?.encounter)return blocker("Finish the pending personal equipment action before a skill check.","Skill checks are possible once the pending action completes.");
  if(system.boarding?.encounter)return blocker("Finish the pending door or boarding action first.","Skill checks are possible once that action completes.");
  const {standing,resting:rest}=busy(system,state);
  if(state.active&&state.participants.includes(person.uuid)&&(rest||standing))return blocker("Finish resting or standing before attempting another action.","Skill checks are possible once that action completes.");
  if(!conscious(system))return blocker("An unconscious character cannot attempt this check.","The character must regain consciousness first.");
  return null;
}

// Tripod-mounted weapons (Classic pp. 46-47). These follow the tripod
// services' checks in order for everything the character, its items, the
// encounter and the recorded seats decide. Reach to a deployed tripod, the
// target, the firing arc and unfinished movement are checked when sent.
const tripodLoadBlocker=(system,items)=>{
  const limit=personalCarryLimit(system);
  let load;
  try{load=personalLoad(items,limit);}catch(error){return blocker(error.message);}
  return load>limit?blocker(`This loadout exceeds the ${limit}-GE carrying limit.`,"Remove or drop carried equipment until the load fits."):null;
};
const itemsOf=actor=>{const items=actor?.items?.contents??actor?.items??[];return Array.isArray(items)?items:[...items];};

// Returns null or {reason, remedy} for Fire tripod weapon.
export function tripodFireBlocker({person,weapon,items=[],state,actors=[]}) {
  const system=person.system;
  if(weaponUseRefusal(system))return blocker(weaponUseRefusal(system),carryingObstacle(system)?"Put the obstacle down (one turn) to use weapons again.":"Resolve this before using weapons.");
  if(!controlsAvailable(system))return blocker("This character cannot act.","The character must be conscious and not stunned.");
  if(system.personalOperation?.encounter)return blocker("Finish the pending personal equipment action before firing.","Firing is possible once the pending action completes.");
  const {ped,boarding,standing,resting:rest}=busy(system,state);
  if(boarding||standing||rest)return blocker("Finish boarding, standing or resting before firing.","Firing is possible once that action completes.");
  const foot=representedOnFoot(system,state.participants.includes(person.uuid));
  let carrier=null;
  if(foot) {
    if(!state.participants.includes(person.uuid))return blocker("Include this pedestrian in the encounter first.","Ask the GM to add this character to the encounter.");
    if(["sprint","crawl"].includes(ped.pace))return blocker("Sprinting or crawling characters cannot fire.","Choose a pace other than sprinting or crawling.");
    const load=tripodLoadBlocker(system,items);if(load)return load;
  } else {
    const vehicles=personalReloadVehicles(person,state,actors);
    if(vehicles.length!==1)return blocker("Record this character's occupied vehicle before firing a tripod weapon from it.",seatRemedy);
    carrier=vehicles[0];
    if(carrier.system.crew.find(member=>member.actorId===person.id)?.role!=="tripodGunner")return blocker("A normal passenger cannot operate a tripod weapon in a vehicle; assign a dedicated three-space tripod gunner.","Ask the GM to record this character as the vehicle's tripod gunner between encounters.");
    if(carrier.system.destroyed)return blocker("Resolve escape from the destroyed vehicle first.");
  }
  const data=weapon.system;
  if(!tripodItem(weapon))return blocker("Choose a tripod-mounted vehicular weapon.");
  if(tripodLauncherItem(weapon))return blocker(TRIPOD_LAUNCHER_FIRE);
  if((data.quantity??1)!==1)return blocker("Use individual tripod weapon records.","Split grouped weapons into one record each.");
  if(foot&&data.wearMode!=="laidDown")return blocker("Deploy the tripod weapon before firing.","Use Deploy tripod; it takes this turn's firing action.");
  if(!foot&&(data.wearMode!=="carried"||data.storagePose?.scene))return blocker("Pick up this ground-deployed tripod before operating it from a vehicle.","Pick it up on foot, then board.");
  const members=tripodMembers(data),power=tripodPower(members);
  if(power&&foot&&!chargedTripodBatteries(items,power).length)return blocker("Powered tripod weapons require an operational battery with sufficient power.","Carry or deploy a charged tripod battery.");
  if(power&&!foot&&(!beamPowerWorking(itemsOf(carrier))||electronicsPower(carrier.system,itemsOf(carrier))<power))return blocker("Insufficient vehicle power for this tripod laser.","The vehicle needs working laser power with enough charge.");
  for(const member of members) {
    const problem=tripodMemberBlocker(member,system,state);
    if(problem)return problem;
  }
  return null;
}

function tripodMemberBlocker(data,system,state) {
  if(!/^(?:\d{1,3}d6(?:[+-]\d{1,3})?|\d{1,4})$/.test(data.damage))return blocker("Use a whole number or Nd6 damage formula.","Correct the weapon's damage on its item sheet.");
  let supply;
  if(data.energyCost>0)supply=1;
  else if(data.rocketPod) {
    supply=rocketPodSize(data.durability.value,data.rockets);
    if(!supply)return blocker("This pod has no live rockets; replace it.","Replace the pod between encounters.");
  } else supply=data.ammunition.value;
  try{
    spendShot({ammunition:supply,lastFired:data.lastFired,crewLastFired:system.lastFired,turnKey:personalTurnKey(state),durability:data.durability.value});
  }catch(error){return blocker(error.message,/empty/.test(error.message)&&tripodReloadable({system:data})?"Reload it from an external tripod magazine.":shotRemedy(error.message,data));}
  return null;
}

// The on-foot checks shared by deploying, picking up and reloading tripod gear during an encounter.
// aboardOk: the change needs no place on the ground (a battery between the hands and the back).
function tripodHandlingBlocker(person,state,aboardOk=false) {
  const system=person.system,{ped,boarding,standing,resting:rest}=busy(system,state);
  if(!conscious(system)||boarding||system.personalOperation?.encounter||rest||standing||["sprint","crawl"].includes(ped.pace))return blocker("Finish the pending action, sprint, crawl, standing or rest before changing tripod equipment.","This is possible once that action completes, at a pace other than sprinting or crawling.");
  if(system.lastFired===personalTurnKey(state))return blocker("This character has already used this turn's firing action.","Handle tripod gear next turn.");
  if(!representedOnFoot(system,state.participants.includes(person.uuid)))return aboardOk?null:blocker("Deploy or pick up tripod gear while on foot; arrange vehicle cargo between encounters.");
  if(!state.participants.includes(person.uuid))return blocker("Include this pedestrian in the encounter.","Ask the GM to add this character to the encounter.");
  return null;
}

// Returns null or {reason, remedy} for moving a tripod weapon, magazine
// or battery to `mode` ("laidDown" deploys it, "carried" picks it up).
export function tripodChangeBlocker({person,item,mode,items=[],state}) {
  const handling=state?.active?tripodHandlingBlocker(person,state,batteryBackSwap(item,mode)):null;
  if(handling)return handling;
  if(!tripodGearItem(item)||(item.system.quantity??1)!==1||(!(item.system.durability?.value>0)&&!takingOffBattery(item,mode)))return blocker("Choose an available individual tripod weapon, magazine or battery.",item.system.durability?.value<=0?"This equipment is destroyed.":"");
  if(item.system.wearMode===mode)return blocker("This tripod equipment is already in that position.");
  if(mode==="worn"&&item.system.kind!=="tripodBattery")return blocker("Only a tripod battery can be worn on the back.");
  const id=item.id??item._id;
  return tripodLoadBlocker(person.system,items.map(entry=>(entry.id??entry._id)===id?{id,type:entry.type,system:{...entry.system,wearMode:mode}}:entry));
}

// The owned external magazines that can feed this tripod weapon.
export const tripodReloadMagazines=(weapon,items)=>items.filter(item=>tripodMagazineItem(item)&&item.system.durability.value>0&&tripodMagazineMatches(weapon.system.personalProfile,item.system.personalProfile)&&(item.system.ammunition?.value??0)>0);

// Whether a tripod weapon takes ammunition from an external magazine at all.
export const tripodReloadable=weapon=>tripodItem(weapon)&&!isAvCrossbow(weapon)&&!weapon.system.disposable&&!((weapon.system.energyCost??0)>0)&&weapon.system.ammunition?.max>0;

// Returns null or {reason, remedy} for Reload tripod weapon. The chosen magazine is checked when sent.
export function tripodReloadBlocker({person,weapon,items=[],state}) {
  const data=weapon.system;
  if(!tripodItem(weapon)||data.durability.value<=0)return blocker("Choose an operational tripod weapon.",tripodItem(weapon)?"This weapon is destroyed. Repair or replace it between encounters.":"");
  if(!tripodReloadable(weapon))return blocker("This tripod weapon cannot be reloaded from an external magazine.");
  if(data.ammunition.max-data.ammunition.value<=0)return blocker("This tripod weapon is already full.");
  if(!tripodReloadMagazines(weapon,items).length)return blocker("Choose an available external tripod magazine.","Carry or deploy a loaded magazine for this weapon.");
  if(!state?.active)return null;
  const handling=tripodHandlingBlocker(person,state);
  if(handling)return handling;
  if(data.wearMode!=="laidDown")return blocker("Deploy the tripod weapon before reloading from an external magazine.","Use Deploy tripod first; each takes a turn's firing action.");
  return null;
}
