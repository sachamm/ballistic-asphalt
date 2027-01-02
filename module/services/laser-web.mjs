// SPDX-License-Identifier: GPL-3.0-only
import {WEB_SOURCE,laserWeb,webChoice,webCovered,externalWebLocations,lostWebs,wiredContact,webMechanism,webDeployments} from "../rules/laser-web.mjs";
import {requireAllowedSource} from "../rules/publications.mjs";
import {worldPublications} from "./publications.mjs";
import {phaseStamp} from "../rules/hazards.mjs";
import {startLinkedMechanisms} from "./linked-deployments.mjs";
import {confirmedWrite} from "./evening-out.mjs";
import {phasesPerTurn} from "../rules/ruleset.mjs";
import {activeRuleset} from "./ruleset.mjs";

export async function configureLaserWeb(actor,payload,state,allowed) {
  if(state.active)throw new Error("Set up laser sensors between encounters.");
  if(actor.type!=="vehicle"||!allowed)throw new Error("Only the GM can change laser sensors after the first build.");
  requireAllowedSource("A laser sensor",WEB_SOURCE,worldPublications());
  const web=actor.items.get(payload.itemId),{side,members,deployments=web?.system.webDeployments??[]}=payload;
  if(!laserWeb(web)||(web.system.quantity??1)!==1)throw new Error("Choose one installed laser sensor.");
  const external=externalWebLocations(actor.system,actor.items.contents).find(entry=>entry.value===side);
  if(typeof side!=="string"||!external&&!webCovered(actor.system,side))throw new Error("Choose a facing with armor or an intact external location.");
  if(!Array.isArray(members)||new Set(members).size!==members.length||
    members.some(id=>typeof id!=="string"||!webChoice(actor.items.get(id),actor.system,actor.items.contents)))
    throw new Error("Select installed response weapons or computer gunners once each.");
  if(!Array.isArray(deployments)||deployments.some(order=>typeof order?.itemId!=="string"||
    typeof order.raised!=="boolean"||!webMechanism(actor.items.get(order.itemId),actor.system,actor.items.contents))||
    new Set(deployments.map(order=>order.itemId)).size!==deployments.length)
    throw new Error("Choose one position per installed pop-up turret or configured wheel guard pair.");
  const orders=deployments.map(({itemId,raised})=>({itemId,raised}));
  for(const other of actor.items.contents) {
    if(other.id===web.id||!laserWeb(other)||other.system.mount!==side)continue;
    if(orders.some(({itemId,raised})=>other.system.webDeployments?.some(order=>order.itemId===itemId&&order.raised!==raised)))
      throw new Error("Sensors on the same location must agree on each mechanism's position.");
  }
  const result=await confirmedWrite(()=>web.update({"system.mount":side,"system.linkMembers":members,"system.webDeployments":orders}),
    ()=>web.system.mount===side&&JSON.stringify(web.system.linkMembers)===JSON.stringify(members)&&
      web.system.webDeployments?.length===orders.length&&orders.every(({itemId,raised},i)=>
        web.system.webDeployments[i].itemId===itemId&&web.system.webDeployments[i].raised===raised));
  if(!result.saved)throw new Error("The laser sensor setup was not confirmed saved.");
  const names=[...members.map(id=>actor.items.get(id).name),...orders.map(({itemId,raised})=>
    (raised?"raise ":"lower ")+actor.items.get(itemId).name)];
  return web.name+" on "+(external?.label??side+" armor")+": "+(names.join(", ")||"no responses selected")+".";
}

// The sensor supplies the firing action. The normal pending operations
// retain the old positions until their usual phase-end completion checks.
export async function startWebDeployments(actor,location,state) {
  const orders=webDeployments(actor.system,actor.items.contents,location);
  if(!orders.length)return [];
  const ruleset=activeRuleset(state),phases=phasesPerTurn(ruleset);
  const at=phaseStamp(state)+phases;
  const updates=orders.map(({itemId,field,raised})=>({_id:itemId,["system."+field]:{encounter:state.id,at,raised}}));
  const reports=orders.map(({itemId,raised})=>"Laser response: "+actor.items.get(itemId).name+
    (raised?" raising":" lowering")+`, due in ${phases===5?"five":phases} phases.`);
  await startLinkedMechanisms(actor,{updates});
  return reports;
}

// Tire and individually targeted equipment hits skip body damage and its
// dependent losses. Settle broken attachments before retiring these hits.
export async function settleExternalWebs(actor) {
  const ids=lostWebs(actor.system,actor.items.contents).filter(id=>actor.items.get(id)?.system.mount?.includes(":"));
  if(!ids.length)return;
  const result=await confirmedWrite(()=>actor.updateEmbeddedDocuments("Item",ids.map(_id=>({_id,"system.durability.value":0}))),
    ()=>ids.every(id=>actor.items.get(id)?.system.durability.value===0));
  if(!result.saved)throw new Error("The loss of an external laser sensor was not confirmed saved.");
}

// Keep the opening beam ahead of its rockets even if the link lists them
// first. The subsequent sweeps follow all weapons using that initial lock.
export function orderedLaserHits(entries,results) {
  const hits=results.flatMap(result=>result.hits);
  const sweeps=hits.filter(hit=>hit.sweepPath);
  const opening=hits.filter(hit=>!hit.sweepPath);
  for(const [index,{shot}] of entries.entries()) {
    if(!shot.beamPath||shot.automatic)continue;
    const target=shot.target?.actor,items=target?.items?.contents;
    const signal=target?.type==="vehicle"&&items.some(laserWeb)&&results[index].hits.find(hit=>
      hit.actorUuid===target.uuid&&hit.laser&&wiredContact(target.system,items,hit));
    if(!signal&&!sweeps.some(hit=>hit.webLight))continue;
    const id=foundry.utils.randomID(16);
    if(signal) {
      signal.webBeam={id,...shot.beamPath};
      const first=opening.findIndex(hit=>hit.guidedTarget===target.uuid);
      if(first>=0&&first<opening.indexOf(signal)) {
        opening.splice(opening.indexOf(signal),1);
        opening.splice(first,0,signal);
      }
      for(const hit of opening)if(hit.guidedTarget===target.uuid)hit.followBeam=id;
    }
    // A guided salvo has one guiding laser. A later contact can itself
    // be screened by an earlier response, even on a return to this target.
    for(const hit of sweeps) {
      hit.followBeam=id;
      if(hit.webLight)hit.webBeam={id,...hit.sweepPath};
    }
  }
  return opening.some(hit=>hit.webBeam)||sweeps.some(hit=>hit.webBeam)?[...opening,...sweeps]:hits;
}
