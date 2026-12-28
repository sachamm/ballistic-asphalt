// SPDX-License-Identifier: GPL-3.0-only
import {afloat} from "../rules/amphibious.mjs";
import {planSecondDriver} from "../rules/second-driver.mjs";
import {readEncounter} from "./encounter-store.mjs";
import {blockedByOthers} from "./radio-blocker.mjs";
import {ownRadarJammed} from "../rules/vehicle-sensors.mjs";
import {pilotDriving,pilotPenalty} from "../rules/autopilot.mjs";
import {fittedFeed,sharedLosses} from "../rules/shared-magazine.mjs";
import {atadSensors} from "../rules/automatic-targeting.mjs";
import {lostWebs} from "../rules/laser-web.mjs";
import {surgeLosses,surgeRestorations} from "../rules/surge-protector.mjs";
import {LINK_KINDS,brokenLink,BROKEN_LINK_MESSAGE,dependentDestructions,plantDependentLosses,facingDependentLosses,installedWorking,equipmentHandling,aerodynamicDamage,planAimingAssignment,planSeatAssignment} from "../rules/equipment.mjs";
import {cycleSidecarLinkAllowed} from "../rules/cycles-trikes.mjs";
import {planTurretGunner,isTurretMount} from "../rules/turrets.mjs";
import {inspectEquipmentLink} from "../rules/linked-deployments.mjs";
import {brokenAncestorLinks,defaultLinkAim} from "../rules/link-validation.mjs";
import {vehicleFamily} from "../rules/vehicles.mjs";
import {tireCondition} from "../rules/tires.mjs";
import {wheelguardConstruction,DECOY_GUARD,guardPositionRefusal,seatedGuardSlot} from "../rules/wheelguards.mjs";
import {ARMOR} from "../rules/armor-types.mjs";
import {finite} from "../rules/validation.mjs";
import {COMPONENT_ARMOR_MAX,COMPONENT_ARMOR_SOURCE,componentArmorErrors,componentArmorFitted,componentArmorFits,componentArmorLeft,componentArmorSet} from "../rules/component-armor.mjs";
import {FIRE_INSULATION_SOURCE,fireInsulated,fireInsulationErrors,fireInsulationFits} from "../rules/fire-insulation.mjs";
import {HUB_KIND,HUB_SOURCE,hubArmor,hubConstruction,installedHubs,isMetalHub} from "../rules/armored-hubs.mjs";
import {POD_KIND,POD_SOURCE,POD_SIDES,POD_TOP,POD_MOUNTS,POD_ARMOR_MAX,bodyPodCapacity,installedPods,podWorking,workingPodOn,podOn,podWeapons,podded,podErrors} from "../rules/weapon-pods.mjs";
import {GUIDANCE_SOURCE,canGuide,canBeGuided,guidancePrice,guidancePriceField,guidingLaser,guidedRocket} from "../rules/laser-guidance.mjs";
import {requireAllowedSource} from "../rules/publications.mjs";
import {worldPublications} from "./publications.mjs";
import {activeRuleset,worldRuleset} from "./ruleset.mjs";

import {brokenBumpers} from "../rules/bumper-trigger.mjs";

export function operationalItems(actor) {
  const detachedSidecar = !actor.system.design?.sidecar || actor.system.sidecar?.attached === false;
  return detachedSidecar ? actor.items.contents.filter(item => !item.system.onSidecar) : actor.items.contents;
}

export async function refreshHandlingEquipment(actor) {
  const fields=handlingEquipmentFields(actor,operationalItems(actor));
  if(fields&&await actor.update(fields)===undefined)throw new Error(`${actor.name}: the handling refresh was cancelled before it saved (a hook or the server refused the update); advance again to retry.`);
}
// The handling refresh for these items (a planned change applied), as update fields; null when nothing changes.
export function handlingEquipmentFields(actor,items,options) {
  const encounterState=readEncounter(),ruleset=encounterState.active?activeRuleset(encounterState):worldRuleset();
  const active=installedWorking(items,"activeSuspension"),bonus=equipmentHandling(items,actor.system.conditions,actor.system.speed,actor.system.design,{ruleset});
  const tires=actor.system.tires,family=vehicleFamily(actor.system.design.body);
  // Like an untrained driver's penalty, keep this separate from the car's built class.
  const prior=actor.system.turnState?.driverPenalty??0;
  // A workshop refresh may still see the last encounter's switch. A projected
  // switch update supplies its own jamming state before the vehicle write. Another vehicle's radio blocker jams too.
  if(!options&&actor.system.autopilot?.engaged) {
    const state=encounterState,encounterId=state.active?state.id:null;
    options={encounterId,jamming:ownRadarJammed(actor.system,items,encounterId)||blockedByOthers(actor,state)};
  }
  const penalty=actor.system.autopilot?.engaged?(pilotDriving(actor.system,items,options)?pilotPenalty(items):0):prior;
  const landChange=bonus-(actor.system.equipmentHandling??0)+tireCondition(tires,{family,activeSuspension:actor.system.activeSuspension??false}).penalty-tireCondition(tires,{family,activeSuspension:active}).penalty;
  // Keep equipment records current in water. Retraction recomputes the land class.
  const change=prior-penalty+(afloat(actor.system)?0:landChange);
  const bentDrift=actor.system.rocketFrameBent&&(actor.system.handlingClass!==-6||actor.system.handling!==-6);
  return bentDrift||change||prior!==penalty||active!==Boolean(actor.system.activeSuspension)||bonus!==(actor.system.equipmentHandling??0)?{...(prior!==penalty?{"system.turnState.driverPenalty":penalty}:{}),"system.equipmentHandling":bonus,"system.activeSuspension":active,"system.handlingClass":actor.system.rocketFrameBent?-6:actor.system.handlingClass+change,"system.handling":actor.system.rocketFrameBent?-6:Math.max(-6,actor.system.handling+change)}:null;
}

export async function configureWheelguard(actor,payload,state) {
  if(state.active)throw new Error("Configure wheel guard construction between encounters.");
  const item=actor.items.get(payload.itemId);
  if(!item||item.system.kind!=="wheelguard"||item.system.location==="cargo")throw new Error("Choose an installed wheel guard.");
  // A decoy shroud (Compendium 1990 p. 86) carries no armor and keeps its own material: only its wheel is chosen.
  const decoy=item.system.guardFake===true;
  const plastic=decoy?1:finite(payload.plastic,"Wheel guard armor",{min:0,integer:true}),metal=decoy?0:finite(payload.metal,"Wheel guard metal",{min:0,integer:true});
  const proposed={...item.system,guardCorner:payload.corner,armorType:decoy?item.system.armorType:actor.system.design.armorType,guardArmor:{max:plastic},guardMetal:{max:metal}};
  wheelguardConstruction(actor.system.design,proposed,ARMOR[actor.system.design.armorType],{ruleset:activeRuleset(state)});
  if(metal&&!Object.values(actor.system.armor).some(face=>face.metalMax>0))throw new Error("Metal wheel guards require metal armor on the vehicle.");
  {const refusal=guardPositionRefusal(actor.system.design,actor.items.contents,payload.corner,item.id);if(refusal)throw new Error(refusal);}
  // A guard keeps its pair of wheels where the corner has it free; otherwise it takes the first free pair there.
  const slot=seatedGuardSlot(actor.system.design,actor.items.contents,item,payload.corner);
  await item.update({"system.guardCorner":payload.corner,"system.guardSlot":slot,"system.armorType":proposed.armorType,"system.guardConfigured":true,"system.guardArmor":{value:item.system.guardConfigured?Math.min(item.system.guardArmor.value,plastic):plastic,max:plastic},"system.guardMetal":{value:item.system.guardConfigured?Math.min(item.system.guardMetal.value,metal):metal,max:metal}});
  await refreshHandlingEquipment(actor);
  return decoy?`${item.name}: assigned to ${payload.corner}; it stops no damage.`:`${item.name}: assigned to ${payload.corner}; ${plastic} armor and ${metal} metal points installed.`;
}

// Fits, changes or removes the component armor around one installed part (Compendium 1990 p. 85), between
// encounters. Its price, weight and space are counted by construction. New armor is whole; armor refitted to fewer
// points keeps no more than it had left. After the vehicle's first build only the GM changes it, as for any other
// part (`allowed`): the GM settles its price and fitting.
export const COMPONENT_ARMOR_AFTER_BUILD="After the vehicle's first build only the GM can fit, change or remove component armor.";
export async function configureComponentArmor(actor,payload,state,{allowed=true}={}) {
  if(state.active)throw new Error("Fit component armor between encounters.");
  if(!allowed)throw new Error(COMPONENT_ARMOR_AFTER_BUILD);
  const item=actor.items.get(payload.itemId);
  if(!item||item.system.location==="cargo"||!componentArmorFits(item))throw new Error("Choose an installed weapon or the power plant.");
  const fitted=finite(payload.points,"Component armor points",{min:0,max:COMPONENT_ARMOR_MAX,integer:true});
  if(fitted)requireAllowedSource("Component armor",COMPONENT_ARMOR_SOURCE,worldPublications());
  // A linked set of identical weapons on one mount shares its armor (p. 85): `linked` armors the whole set, and a
  // change to one weapon of a set already armored is made to the others too, so their points stay the same.
  const mates=componentArmorSet(actor.items.contents,item).slice(1);
  const targets=[item,...mates.filter(other=>payload.linked===true||(fitted>0&&componentArmorFitted(other.system)>0))];
  if(payload.linked===true&&!mates.length)throw new Error("This weapon has no identical weapon linked to it on the same mount.");
  const proposed=actor.items.contents.map(other=>({id:other.id,type:other.type,system:targets.includes(other)?{...other.system,componentArmor:{value:fitted,max:fitted}}:other.system}));
  const errors=componentArmorErrors(proposed,{cycle:vehicleFamily(actor.system.design.body)==="cycle"});
  if(fitted&&targets.some(other=>fireInsulated(other.system)))throw new Error("A part carries fire insulation or component armor, not both.");
  if(fitted&&errors.length)throw new Error(errors[0]);
  const wanted=new Map(targets.map(other=>[other.id,{value:componentArmorFitted(other.system)?Math.min(componentArmorLeft(other.system),fitted):fitted,max:fitted}]));
  const left=wanted.get(item.id).value;
  if(targets.length===1)await item.update({"system.componentArmor":wanted.get(item.id)});
  else {
    await actor.updateEmbeddedDocuments("Item",targets.map(other=>({_id:other.id,"system.componentArmor":wanted.get(other.id)})));
    if(targets.some(other=>componentArmorFitted(other.system)!==fitted||componentArmorLeft(other.system)!==wanted.get(other.id).value))throw new Error(`The component armor of ${item.name} and its linked set was not saved as asked; check each weapon.`);
    return fitted?`${item.name} and ${targets.length-1} linked with it: ${fitted} ${fitted===1?"point":"points"} of component armor each, sharing one space.`:`${item.name} and ${targets.length-1} linked with it: component armor removed.`;
  }
  return fitted?`${item.name}: ${fitted} ${fitted===1?"point":"points"} of component armor fitted${left<fitted?` (${left} left)`:""}.`:`${item.name}: component armor removed.`;
}

export async function settleAerodynamics(actor,side,amount) {
  const updates=aerodynamicUpdates(actor,side,amount);
  if(updates.length)await actor.updateEmbeddedDocuments("Item",updates);
}
export function aerodynamicUpdates(actor,side,amount) {
  const armor=actor.system.armor[side];
  return aerodynamicDamage(actor.items.contents,{side,amount,armorLost:armor.value+armor.metal===0,metalArmor:armor.metalMax>0});
}

export async function assignAiming(actor,payload,state) {
  if(state.active)throw new Error("Configure aiming hardware between encounters.");
  const {aid,position,weapon,update}=planAimingAssignment(actor.items.contents,actor.system.crew,payload);
  await aid.update(update);
  return `${aid.name}: assigned to ${position==="driver"?"the driver position":"the selected gunner position"}${weapon?`, ${weapon.name}`:""}.`;
}

// A gunner takes their place in a gunner's turret, or leaves it (Compendium 1990 p. 82).
export async function assignTurretGunner(actor,payload,state) {
  if(state.active)throw new Error("Seat the turret's gunner between encounters.");
  const {turret,person,update}=planTurretGunner(actor.items.contents,actor.system.crew,payload);
  await turret.update(update);
  if((turret.system.assignedCrew??"")!==person)throw new Error(`${turret.name}: the gunner was not saved; nothing changed.`);
  return `${turret.name}: ${person?`${game.actors.get(person)?.name??"the gunner"} is in the turret`:"no gunner is in the turret"}.`;
}

// Whose station has the second set of controls (Compendium 1990 p. 89).
export async function assignSecondDriver(actor,payload,state) {
  if(state.active)throw new Error("Choose the second driver between encounters.");
  const {unit,person,update}=planSecondDriver(actor.items.contents,actor.system.crew,payload);
  await unit.update(update);
  if(unit.system.assignedCrew!==person)throw new Error(`${unit.name}: the gunner was not saved; nothing changed.`);
  return `${unit.name}: at ${game.actors.get(person)?.name??"the gunner"}'s station.`;
}

export async function settleDependents(actor,options) {
  const items=actor.items.contents,lost=dependentDestructions(items,options);
  // Parts lost with the power plant keep their DP on record when a surge protector is fitted (Compendium 1990 p. 92);
  // a part lost with its armor facing is lost either way.
  const facingIds=facingDependentLosses(items,options),ids=[...new Set([...lost,...facingIds,...brokenBumpers(actor.system,items),...lostWebs(actor.system,items)])],plantIds=plantDependentLosses(items).filter(id=>lost.includes(id)&&!facingIds.includes(id));
  const held=new Map(surgeLosses(items,plantIds).map(update=>[update._id,update]));
  if(ids.length)await actor.updateEmbeddedDocuments("Item",ids.map(_id=>held.get(_id)??{_id,"system.durability.value":0,...(actor.items.get(_id)?.system.kind==="bumperTrigger"?{"system.triggerArmed":false}:{}),...((actor.items.get(_id)?.system.surgeHeld??0)>0?{"system.surgeHeld":0}:{})}));
  const feeds=sharedLosses(actor.items.contents);
  if(feeds.length)await actor.updateEmbeddedDocuments("Item",feeds);
  // Saved parts come back when a power plant works again.
  const back=surgeRestorations(actor.items.contents);
  if(back.length)await actor.updateEmbeddedDocuments("Item",back);
}

export async function configureSeat(actor,payload,state) {
  if(state.active)throw new Error("Configure pre-seated crew and harnesses between encounters.");
  const {seat,update}=planSeatAssignment(actor.items.contents,actor.system.crew,actor.system.design,payload);
  await seat.update(update);
  return `${seat.name}: occupant assigned; harness ${payload.harness?"engaged":"disengaged"}.`;
}

export async function configureLink(actor,payload,state) {
  if(state.active)throw new Error("Configure weapon links between encounters.");
  const link=actor.items.get(payload.itemId);
  if(!link||!LINK_KINDS.includes(link.system.kind))throw new Error("Choose an installed weapon link.");
  if(brokenLink(link))throw new Error(BROKEN_LINK_MESSAGE);
  if(!Array.isArray(payload.members)||payload.members.some(value=>typeof value!=="string"))throw new Error("Choose installed link members.");
  const members=[...new Set(payload.members)],trike=vehicleFamily(actor.system.design.body)==="trike";
  if(fittedFeed(link)&&(members.length!==2||members.some(id=>!link.system.sharedMagazine.pair.includes(id))))
    throw new Error("Remove the shared magazine before changing the pair.");
  const withMembers=(system)=>actor.items.contents.map(item=>item.id===link.id?{id:item.id,type:item.type,system:{...item.system,...system}}:item);
  // The default keeps a still-valid saved aim; validation then ignores the saved
  // aim so a stale one cannot hide the real reason new members are refused.
  const aimedWeaponId=payload.aimedWeaponId||defaultLinkAim(withMembers({linkMembers:members}),link.id,{trike});
  const proposed=payload.aimedWeaponId?withMembers({linkMembers:members}):withMembers({linkMembers:members,linkAimedWeapon:""});
  const group=inspectEquipmentLink(proposed,link.id,{trike,aimedWeaponId});
  if(group.weapons?.length&&!cycleSidecarLinkAllowed(group.weapons))throw new Error("A cycle weapon cannot be linked to a sidecar weapon unless both are dropped weapons.");
  const savedProposal=proposed.map(item=>item.id===link.id?{...item,system:{...item.system,linkAimedWeapon:group.aimedWeaponId??""}}:item);
  if(actor.system.initialized&&atadSensors(savedProposal)>atadSensors(actor.items.contents))throw new Error("Disconnect the affected weapons from automatic targeting before splitting their shared sensor.");
  const [broken]=brokenAncestorLinks(actor.items.contents,savedProposal,link.id,{trike});
  if(broken)throw new Error(`These members would break ${actor.items.get(broken.id)?.name||"a link that contains this one"}: ${broken.issue} Reconfigure that link first.`);
  await link.update({"system.linkMembers":members,"system.linkAimedWeapon":group.aimedWeaponId??""});
  return `${link.name}: ${link.system.linkMembers.length} members configured.`;
}

// Fits or removes the fire insulation around one installed part (Compendium 1990 p. 86), between encounters. Its
// price, weight and space are counted by construction. After the vehicle's first build only the GM changes it.
export const FIRE_INSULATION_AFTER_BUILD="After the vehicle's first build only the GM can fit or remove fire insulation.";
export async function configureFireInsulation(actor,payload,state,{allowed=true}={}) {
  if(state.active)throw new Error("Fit fire insulation between encounters.");
  if(!allowed)throw new Error(FIRE_INSULATION_AFTER_BUILD);
  const item=actor.items.get(payload.itemId);
  // An older standing mount may still have a jacket. Allow its removal.
  const removing=item?.system.pintle&&fireInsulated(item.system)&&payload.insulated===false;
  if(!item||item.system.location==="cargo"||(!removing&&!fireInsulationFits(item)))throw new Error("Choose an installed weapon, an electric power plant or a fuel tank.");
  if(typeof payload.insulated!=="boolean")throw new Error("Say whether the part is insulated.");
  if(payload.insulated&&!fireInsulated(item.system))requireAllowedSource("Fire insulation",FIRE_INSULATION_SOURCE,worldPublications());
  const proposed=actor.items.contents.map(other=>({type:other.type,system:other.id===item.id?{...other.system,fireInsulated:payload.insulated}:other.system}));
  const errors=fireInsulationErrors(proposed,{cycle:vehicleFamily(actor.system.design.body)==="cycle"});
  if(payload.insulated&&errors.length)throw new Error(errors[0]);
  await item.update({"system.fireInsulated":payload.insulated});
  return payload.insulated?`${item.name}: fire insulation fitted.`:`${item.name}: fire insulation removed.`;
}

// Fits, changes or removes the armored hub on one wheel (Compendium 1990 p. 85), between encounters. Its price and
// weight are counted by construction. A new hub is whole; a hub refitted keeps no more armor than it had left.
// After the first build owners use refitGear. Direct changes are GM corrections.
export const HUB_AFTER_BUILD="Order an armored hub refit. Only the GM can change hubs without a service order.";
export async function configureWheelHub(actor,payload,state,{allowed=true}={}) {
  if(state.active)throw new Error("Fit armored hubs between encounters.");
  if(!allowed)throw new Error(HUB_AFTER_BUILD);
  // A decoy hub (Compendium 1990 p. 86) carries no armor: one marker point, whatever number was entered.
  const decoy=payload.decoy===true,metal=!decoy&&payload.metal===true;
  const design=actor.system.design,corner=payload.corner,points=decoy?1:finite(payload.points,"Hub armor points",{min:0,integer:true});
  const hub=installedHubs(actor.items.contents).find(item=>item.system.guardCorner===corner&&!item.system.onSidecar);
  if(!points) {
    if(!hub)throw new Error("This wheel has no armored hub.");
    await actor.deleteEmbeddedDocuments("Item",[hub.id]);
    if(actor.items.get(hub.id))throw new Error(`${hub.name} could not be removed from ${actor.name}; nothing changed.`);
    return `${actor.name}: ${hub.system.guardFake?"decoy":"armored"} hub removed from ${corner}.`;
  }
  const was=Boolean(hub?.system.guardFake);
  if(!hub||decoy!==was)requireAllowedSource(decoy?"A decoy hub":"An armored hub",decoy?DECOY_GUARD.source:HUB_SOURCE,worldPublications());
  // A hub changed between real and decoy, or between plastic and metal, is a new fitting, and whole.
  const same=Boolean(hub)&&decoy===was&&isMetalHub(hub)===metal,fresh={value:same?Math.min(hubArmor(hub).value,points):points,max:points},none={value:0,max:0};
  const system={kind:HUB_KIND,location:"equipment",guardCorner:corner,armorType:decoy&&hub?hub.system.armorType:design.armorType,guardConfigured:true,guardFake:decoy,guardArmor:metal?none:fresh,guardMetal:metal?fresh:none};
  hubConstruction(design,system,ARMOR[design.armorType]);
  const label=`${decoy?"Decoy hub":metal?"Metal hub":"Armored hub"} (${corner})`;
  if(hub)await hub.update({name:label,"flags.ballistic-asphalt.source":{...(decoy?DECOY_GUARD.source:HUB_SOURCE)},"system.guardFake":decoy,"system.armorType":system.armorType,"system.guardArmor":system.guardArmor,...(metal||isMetalHub(hub)?{"system.guardMetal":system.guardMetal}:{}),"system.durability.value":fresh.value>0?1:0});
  else await actor.createEmbeddedDocuments("Item",[{name:label,type:"component",flags:{"ballistic-asphalt":{source:{...(decoy?DECOY_GUARD.source:HUB_SOURCE)}}},system:{...system,weight:0,cost:0,spaces:0,quantity:1,durability:{value:1,max:1}}}]);
  if(decoy)return `${actor.name}: decoy hub on ${corner}; it stops no damage${system.guardArmor.value?"":" (destroyed)"}.`;
  return `${actor.name}: ${metal?"metal":"armored"} hub on ${corner}, ${points} ${points===1?"point":"points"}${fresh.value<points?` (${fresh.value} left)`:""}.`;
}

// Fits, changes or removes the pair of weapon pods on the vehicle's sides (Compendium 1990 p. 83), between
// encounters. Size 0 takes both off; their weapons come back inside. A new pod's armor is whole; a pod refitted
// keeps the damage its armor has taken, and points added to it are whole. Post-build orders go through refitGear.
export const POD_AFTER_BUILD="Order a weapon pod refit. Only the GM can change pods without a service order.";
export async function configureWeaponPods(actor,payload,state,{allowed=true}={}) {
  if(state.active)throw new Error("Fit weapon pods between encounters.");
  if(!allowed)throw new Error(POD_AFTER_BUILD);
  const size=finite(payload.size,"Pod size",{min:0,max:4,integer:true});
  // The pair on the sides, or the one pod on top in place of a turret.
  if(![undefined,"sides",POD_TOP].includes(payload.mount))throw new Error("Fit weapon pods on the sides or on top.");
  const top=payload.mount===POD_TOP,mounts=top?[POD_TOP]:POD_SIDES,mine=pod=>mounts.includes(pod.system.mount),carried=item=>podded(item)&&mounts.includes(item.system.podSide);
  const pods=installedPods(actor.items.contents).filter(mine);
  if(!size) {
    if(!pods.length)throw new Error(top?"This vehicle has no weapon pod on top.":"This vehicle has no weapon pods.");
    const inside=actor.items.contents.filter(carried);
    if(inside.length)await actor.updateEmbeddedDocuments("Item",inside.map(item=>({_id:item.id,"system.podSide":""})));
    if(actor.items.contents.some(carried))throw new Error(`The pod weapons of ${actor.name} could not be brought inside; nothing was removed.`);
    await actor.deleteEmbeddedDocuments("Item",pods.map(pod=>pod.id));
    if(installedPods(actor.items.contents).some(mine))throw new Error(`The weapon ${top?"pod":"pods"} could not be removed from ${actor.name}.`);
    return `${actor.name}: ${top?"top weapon pod":"weapon pods"} removed.`;
  }
  const armor=finite(payload.armor??0,"Pod armor points",{min:0,max:POD_ARMOR_MAX,integer:true}),rocketOnly=payload.rocketOnly===true,ejector=payload.ejection===true;
  if(!pods.length)requireAllowedSource("A weapon pod",POD_SOURCE,worldPublications());
  if(size>bodyPodCapacity(actor.system.design.body))throw new Error(bodyPodCapacity(actor.system.design.body)?"Weapon pod size exceeded for this body.":"This body cannot carry weapon pods.");
  if(rocketOnly&&armor)throw new Error("A rocket pod carries no armor.");
  // A pod torn off or ejected is replaced by a new one: whole, with whole armor.
  const system=side=>{const kept=podOn(actor.items.contents,side),old=kept&&podWorking(kept)?kept:null;return {kind:POD_KIND,location:"equipment",mount:side,capacity:size,rocketOnly,ejector,guardArmor:{value:old?Math.min(armor,(old.system.guardArmor?.value??0)+Math.max(0,armor-(old.system.guardArmor?.max??0))):armor,max:armor}};};
  const named=side=>`${rocketOnly?"Rocket pod":"Weapon pod"} (${side})`;
  // The pair as it would be, with the weapons already in it.
  const proposed=[...actor.items.contents.filter(item=>!pods.includes(item)).map(item=>({type:item.type,system:item.system})),...mounts.map(side=>({type:"component",system:{...system(side),quantity:1}}))];
  const errors=podErrors(proposed,actor.system.design.body,{sidecar:actor.system.design.sidecar});
  if(errors.length)throw new Error(errors[0]);
  for(const side of mounts) {
    const old=podOn(actor.items.contents,side),next=system(side);
    if(old)await old.update({name:named(side),"system.capacity":next.capacity,"system.rocketOnly":next.rocketOnly,"system.ejector":next.ejector,"system.guardArmor":next.guardArmor,...(podWorking(old)?{}:{"system.durability.value":Math.max(1,old.system.durability?.max??1)})});
    else await actor.createEmbeddedDocuments("Item",[{name:named(side),type:"component",flags:{"ballistic-asphalt":{source:{...POD_SOURCE}}},system:{...next,weight:0,cost:0,spaces:0,quantity:1,durability:{value:1,max:1}}}]);
  }
  const fitted=installedPods(actor.items.contents).filter(mine);
  if(fitted.length!==mounts.length||fitted.some(pod=>pod.system.capacity!==size||Boolean(pod.system.rocketOnly)!==rocketOnly||Boolean(pod.system.ejector)!==ejector||!podWorking(pod)||(pod.system.guardArmor?.max??0)!==armor))throw new Error(`The weapon pods of ${actor.name} were not saved as asked; check ${top?"the top pod":"both pods"}.`);
  if(top)return `${actor.name}: a ${size}-space ${rocketOnly?"rocket pod":"weapon pod"} on top${armor?`, ${armor} ${armor===1?"point":"points"} of armor`:""}${ejector?", with an ejection system":""}.`;
  return `${actor.name}: a pair of ${size}-space ${rocketOnly?"rocket pods":"weapon pods"}${armor?`, ${armor} ${armor===1?"point":"points"} of armor each`:""}${ejector?", each with an ejection system":""}.`;
}
// Puts one installed weapon in the pod on a side, or brings it back inside (side ""), between encounters.
export async function podWeapon(actor,payload,state,{allowed=true}={}) {
  if(state.active)throw new Error("Move weapons into or out of a pod between encounters.");
  if(!allowed)throw new Error(POD_AFTER_BUILD);
  const item=actor.items.get(payload.itemId),side=payload.side??"";
  if(item?.type!=="weapon"||item.system.location==="cargo"||item.system.onSidecar||item.system.personal)throw new Error("Choose an installed vehicle weapon.");
  if(side!==""&&!POD_MOUNTS.includes(side))throw new Error("Choose the left pod, the right pod, the top pod or the inside of the vehicle.");
  if(side&&!podOn(actor.items.contents,side))throw new Error(`This vehicle has no pod on the ${side}.`);
  if(side&&!workingPodOn(actor.items.contents,side))throw new Error(`The pod on the ${side} is off the vehicle; refit it first.`);
  if(side&&item.system.pintle)throw new Error("Remove the standing mount before fitting a weapon pod.");
  if(side&&isTurretMount(item.system.mount))throw new Error("A turret weapon cannot go in a pod.");
  const proposed=actor.items.contents.map(other=>({type:other.type,system:other.id===item.id?{...other.system,podSide:side}:other.system}));
  const errors=podErrors(proposed,actor.system.design.body,{sidecar:actor.system.design.sidecar});
  if(side&&errors.length)throw new Error(errors[0]);
  await item.update({"system.podSide":side});
  if((item.system.podSide??"")!==side)throw new Error(`${item.name} could not be moved; nothing changed.`);
  return side?`${item.name}: in the ${side} pod (${podWeapons(actor.items.contents,side).length} there).`:`${item.name}: back inside the vehicle.`;
}

// Tunes a laser to guide rockets, or builds a rocket weapon's rockets to be guided, or undoes either (Compendium
// 1990 p. 83), between encounters. The price goes on the item (on each round of a launcher that is reloaded), and
// what was added is kept so that it comes off exactly. After the vehicle's first build only the GM changes it.
export const GUIDANCE_AFTER_BUILD="After the vehicle's first build only the GM can fit or remove laser guidance.";
export async function configureLaserGuidance(actor,payload,state,{allowed=true}={}) {
  if(state.active)throw new Error("Fit laser guidance between encounters.");
  if(!allowed)throw new Error(GUIDANCE_AFTER_BUILD);
  const item=actor.items.get(payload.itemId);
  if(!item||item.system.location==="cargo"||!(canGuide(item)||canBeGuided(item)))throw new Error("Choose an installed laser or rocket weapon.");
  if(typeof payload.guided!=="boolean")throw new Error("Say whether the weapon has laser guidance.");
  const laser=canGuide(item),flag=laser?"guidanceLink":"laserGuided",fitted=laser?guidingLaser(item.system):guidedRocket(item.system);
  if(payload.guided===fitted)return `${item.name}: laser guidance ${fitted?"is already fitted":"is not fitted"}.`;
  if(payload.guided) {
    requireAllowedSource("Laser guidance",GUIDANCE_SOURCE,worldPublications());
    const {field,amount}=guidancePrice(item);
    await item.update({[`system.${flag}`]:true,"system.guidanceCost":amount,[`system.${field}`]:(item.system[field]??0)+amount});
    return laser?`${item.name}: tuned to guide rockets ($${amount}).`:`${item.name}: its rockets are laser-guided ($${amount}${field==="ammoCost"?" a round":""}).`;
  }
  const field=guidancePriceField(item),amount=item.system.guidanceCost??0;
  await item.update({[`system.${flag}`]:false,"system.guidanceCost":0,[`system.${field}`]:Math.max(0,(item.system[field]??0)-amount)});
  return `${item.name}: laser guidance removed.`;
}
