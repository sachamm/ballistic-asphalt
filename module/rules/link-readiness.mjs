// SPDX-License-Identifier: GPL-3.0-only
import {electronicsPower} from "./laser-reserve.mjs";
// Read-side explanations for a configured equipment link's encounter commands:
// Fire link, and Raise/Lower all linked mechanisms, and for a weapon row's
// Fire linked group (its older Linked fire group name). These run the same checks
// and leaf rules as the volley and linked-deployment services, in the same
// order, for checks that depend only on this vehicle, its equipment and the
// current turn. Design-time link problems are reported by link-validation.mjs
// and the deployment link view, so they produce no explanation here. The
// selected Firer, the chosen target, the source counter and unfinished
// movement are checked when the command is sent. The services stay
// authoritative; this never permits or blocks a command.
import {spendShot,rocketPodSize} from "./combat.mjs";
import {sharedVolley} from "./shared-magazine.mjs";
import {ammunitionSupply} from "./ammunition.mjs";
import {requireWeaponMount} from "./turrets.mjs";
import {brokenLink,BROKEN_LINK_MESSAGE,installedWorking,beamPowerWorking,beamPowerRefusal,linkedWeapons} from "./equipment.mjs";
import {planLinkedDeployment} from "./linked-deployments.mjs";
import {phaseStamp} from "./hazards.mjs";
import {fireTurnKey,vehicleWeaponFireBlocker} from "./weapon-readiness.mjs";
import {shotPower} from "./twin-laser.mjs";
import {weaponPower,powerShort,drawRefusal} from "./shot-draw.mjs";

const identity=item=>item.id??item._id;
const blocker=(reason,remedy="",memberId="")=>({reason,remedy,memberId});

// Mirrors the encounter check made before any vehicle encounter command.
const destroyed=vehicle=>vehicle?.destroyed?blocker("This vehicle is destroyed."):null;

const energyShots=(vehicle,data,items)=>Math.floor(electronicsPower(vehicle,items)/Math.max(1,shotPower(data)));
const shotsLeft=(vehicle,data,items)=>data.kind==="laser"?energyShots(vehicle,data,items):ammunitionSupply(data).ammunition.value;

function shotRemedy(message,data) {
  if(/destroyed/.test(message))return "Repair or replace it between encounters.";
  if(/empty/.test(message))return data.kind==="laser"?"The power unit needs enough charge for one shot.":data.disposable?"Replace the spent launcher between encounters.":"Select a loaded magazine, or reload between encounters.";
  if(/already fired/.test(message))return "Each weapon fires once per turn. It can fire again next turn.";
  return "";
}
const mountRemedy=message=>/^(Raise|Reveal|Concealment)/.test(message)?"":"Repair or install a turret between encounters.";

// The volley's first pass over every linked weapon: power unit, mount and one
// shot. The selected Firer's own once-per-turn limit is checked when sent.
function volleyMemberBlocker({weapon,items,vehicle,state}) {
  const data=weapon.system,id=identity(weapon);
  if(data.kind==="laser"&&!beamPowerWorking(items))return blocker(...beamPowerRefusal(items),id);
  {const draw=drawRefusal(items,vehicle,data);if(draw)return blocker(...draw,id);}
  try{requireWeaponMount(items,data,vehicle,state);}
  catch(error){return blocker(error.message,mountRemedy(error.message),id);}
  try{spendShot({ammunition:shotsLeft(vehicle,data,items),lastFired:data.lastFired,turnKey:fireTurnKey(state),automatic:true,durability:data.durability.value});}
  catch(error){return blocker(error.message,shotRemedy(error.message,data),id);}
  return null;
}

// Mirrors the fixed-line shot prepared for a linked direct-fire weapon whose
// type is not the aimed one.
function unaimedMemberBlocker({weapon,items,vehicle,state}) {
  const data=weapon.system,id=identity(weapon);
  if(data.kind==="grenadeLauncher")return blocker("Use the grenade launcher firing action to launch mixed grenade rounds.","",id);
  if(data.onSidecar&&(!vehicle.design?.sidecar||!vehicle.sidecar?.attached))return blocker("A detached sidecar's weapons cannot fire.","Only weapons on an attached sidecar can fire.",id);
  if({front:0,right:90,rear:180,left:270}[data.mount]===undefined)return blocker("A turret cannot fire an unaimed fixed-line shot.","Choose this weapon's type as the aimed weapon, or link it separately between encounters.",id);
  if(data.kind==="laser"&&!beamPowerWorking(items))return blocker(...beamPowerRefusal(items),id);
  {const draw=drawRefusal(items,vehicle,data);if(draw)return blocker(...draw,id);}
  if(data.location==="cargo")return blocker("Install this weapon before firing it.","Install it in a weapon mount between encounters.",id);
  if((data.quantity??1)!==1)return blocker("Split grouped weapons into individual records before firing them.","Each installed weapon needs its own record.",id);
  if(data.rocketPod&&!rocketPodSize(data.durability.value,data.rockets))return blocker("This pod has no live rockets; replace it.","",id);
  try{spendShot({ammunition:shotsLeft(vehicle,data,items),lastFired:data.lastFired,turnKey:fireTurnKey(state),automatic:true,durability:data.durability.value});}
  catch(error){return blocker(error.message,shotRemedy(error.message,data),id);}
  return null;
}

// Returns null when no vehicle-, link- or member-level rule blocks the Fire
// link command for the link's saved aimed choice, or {reason, remedy,
// memberId}: why it would be refused, what would make it legal and, for a
// member's refusal, which linked weapon. `vehicle` is the vehicle's system data
// and `items` its embedded items (plain objects with `system`).
// `mixed`: the link also starts deployment mechanisms, which its volley skips.
export function fireLinkBlocker({link,items=[],vehicle,state,trike=false,mixed=false}) {
  const wrecked=destroyed(vehicle);
  if(wrecked)return wrecked;
  if(link.system.durability.value<=0)return blocker("This weapon link is disabled.",brokenLink(link)?BROKEN_LINK_MESSAGE:"Repair the link between encounters.");
  let group;
  try{group=linkedWeapons(items,identity(link),{trike,operational:true,withMechanisms:mixed});}
  catch(error){
    // A design-time refusal is already shown with the link's configuration.
    try{linkedWeapons(items,identity(link),{trike,withMechanisms:mixed});}catch{return null;}
    return blocker(error.message,"Repair the nested link between encounters.");
  }
  try {
    if(sharedVolley(items,link)){
      // Each weapon will receive one standard round from the common pool.
      const weapons=group.weapons.map(weapon=>({id:identity(weapon),type:weapon.type,system:{...weapon.system,
        magazines:[],magazineOrder:[],selectedMagazine:"",rounds:[],ammunition:{value:1,max:weapon.system.ammunition.max}}}));
      group={...group,weapons};
    }
  }catch(error){return blocker(error.message,"Check the shared feed and its two weapons.");}
  return volleyBlocker({group,items,vehicle,state});
}

// The volley's checks once its weapons and aimed type are known, shared by
// Fire link and Fire linked group.
function volleyBlocker({group,items,vehicle,state}) {
  for(const weapon of group.weapons){const result=volleyMemberBlocker({weapon,items,vehicle,state});if(result)return result;}
  const energy=group.weapons.reduce((sum,weapon)=>sum+weaponPower(weapon.system),0);
  if(powerShort(vehicle,energy,items))return blocker("Insufficient power for the linked volley.","The power unit needs enough charge for one shot from every linked laser and every other linked weapon that draws power.");
  const unaimed=new Set(group.unaimed.map(identity));
  for(const weapon of group.weapons) {
    const result=unaimed.has(identity(weapon))?unaimedMemberBlocker({weapon,items,vehicle,state}):vehicleWeaponFireBlocker({weapon,items,vehicle,state});
    if(result)return {...result,memberId:identity(weapon)};
  }
  return null;
}

// For Fire linked group the volley service gathers every weapon sharing the
// row weapon's Linked fire group name into a temporary ordinary link aimed at
// the row weapon's type. Nothing reports this group's configuration elsewhere,
// so its refusals are explained here, with generic remedies.
const LEGACY_ROOT="legacy-trigger";
function legacyGroupRemedy(message) {
  if(/two distinct/.test(message))return "A linked fire group needs at least two weapons with the same group name. Fire weapon fires this weapon alone.";
  if(/^Install linked/.test(message))return "Install the packed weapon, or clear its linked fire group name, between encounters.";
  if(/aimed weapon that belongs/.test(message))return "A dropped weapon cannot aim the group. Use Fire linked group on a direct-fire weapon in the group.";
  if(/smart link/.test(message))return "Aimed weapons of one type in a linked fire group must share a location. A configured smart link can join different locations.";
  return "";
}

// Returns null when no vehicle-, group- or member-level rule blocks a weapon
// row's Fire linked group command, or {reason, remedy, memberId} as for
// fireLinkBlocker. `weapon` is the row's weapon, whose type is aimed.
export function legacyLinkFireBlocker({weapon,items=[],vehicle,state,trike=false}) {
  if(!weapon?.system?.link)return null;
  const wrecked=destroyed(vehicle);
  if(wrecked)return wrecked;
  const members=items.filter(item=>item.type==="weapon"&&item.system.link===weapon.system.link);
  const root={id:LEGACY_ROOT,type:"component",system:{kind:"weaponLink",durability:{value:1},linkMembers:members.map(identity)}};
  let group;
  try{group=linkedWeapons([...items,root],LEGACY_ROOT,{trike,operational:true,aimedWeaponId:identity(weapon)});}
  catch(error){
    // Only the group rule's own refusals; anything else is a malformed record.
    if(error?.constructor!==Error)throw error;
    const packed=/^Install linked/.test(error.message)?members.find(item=>item.system.location==="cargo"):null;
    return blocker(error.message,legacyGroupRemedy(error.message),packed?identity(packed):"");
  }
  return volleyBlocker({group,items,vehicle,state});
}

// Returns null when no vehicle-level rule blocks raising (raised=true) or
// lowering (raised=false) every mechanism in this deployment link, or
// {reason, remedy}. Mechanism-level refusals from the deployment plan are
// already shown with the link, so they produce no explanation here.
// `withWeapons`: the mechanisms a mixed link starts when it is fired.
export function linkDeploymentBlocker({link,items=[],vehicle,state,raised,withWeapons=false}) {
  const wrecked=destroyed(vehicle);
  if(wrecked)return wrecked;
  let plan;
  try{plan=planLinkedDeployment(items,identity(link),{design:vehicle.design,encounterId:state.id,stamp:phaseStamp(state),raised,withWeapons});}
  catch{return null;}
  const byId=new Map(items.map(item=>[identity(item),item]));
  if((!vehicle.design?.sidecar||!vehicle.sidecar?.attached)&&plan.updates.some(update=>byId.get(update._id)?.system?.onSidecar))
    return blocker("Equipment on a detached sidecar cannot be deployed.","Only equipment on an attached sidecar can be deployed.");
  return null;
}

// Null when nothing blocks firing a mixed link in direction `raised`, else {reason, remedy, memberId}, volley first.
export function mixedLinkBlocker({link,items=[],vehicle,state,trike=false,raised}) {
  return fireLinkBlocker({link,items,vehicle,state,trike,mixed:true})??linkDeploymentBlocker({link,items,vehicle,state,raised,withWeapons:true});
}
