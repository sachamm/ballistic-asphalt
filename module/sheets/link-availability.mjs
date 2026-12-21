// SPDX-License-Identifier: GPL-3.0-only
import {fireLinkBlocker,linkDeploymentBlocker} from "../rules/link-readiness.mjs";
import {inspectEquipmentLink} from "../rules/linked-deployments.mjs";
import {LINK_KINDS} from "../rules/equipment.mjs";
import {vehicleFamily} from "../rules/vehicles.mjs";

const EMPTY={fireUnavailable:"",fireHelpId:"",raiseUnavailable:"",raiseHelpId:"",lowerUnavailable:"",lowerHelpId:""};

function sentence({reason,remedy,memberId},labels,items) {
  const member=memberId?labels?.get(memberId)?.label||items.find(item=>(item.id??item._id)===memberId)?.name||"Unnamed weapon":"";
  return [reason,member&&`Affected weapon: ${member}.`,remedy].filter(Boolean).join(" ");
}

// View-only explanations for one configured link's encounter commands. The
// commands stay enabled: the services check everything again when one is
// sent, including the selected Firer, the target and unfinished movement.
export function linkAvailabilityContext({sheetId,link,items,vehicle,vehicleUuid,state,labels}) {
  if(!state?.active||!state.participants?.includes(vehicleUuid))return {...EMPTY};
  const context={...EMPTY},id=link.id??link._id;
  const set=(key,result)=>{if(result)Object.assign(context,{[`${key}Unavailable`]:sentence(result,labels,items),[`${key}HelpId`]:`${sheetId}-link-${key}-unavailable-${id}`});};
  try{
    let mode;
    try{mode=inspectEquipmentLink(items,id,{validateWeapons:false,allowMixed:true}).mode;}catch{return context;}
    if(mode==="weapons")set("fire",fireLinkBlocker({link,items,vehicle,state,trike:vehicleFamily(vehicle.design.body)==="trike"}));
    else if(mode==="deployment")for(const [key,raised] of [["raise",true],["lower",false]])set(key,linkDeploymentBlocker({link,items,vehicle,state,raised}));
  }catch{
    // Malformed records are reported by the service when a command is sent.
    return {...EMPTY};
  }
  return context;
}

// Explanations keyed by item id for every installed configured link row.
export function linkCommandHelp({sheetId,items=[],vehicle,vehicleUuid,state,labels}) {
  const help={};
  for(const item of items) {
    if(item?.type!=="component"||!LINK_KINDS.includes(item.system?.kind)||item.system.location==="cargo")continue;
    help[item.id??item._id]=linkAvailabilityContext({sheetId,link:item,items,vehicle,vehicleUuid,state,labels});
  }
  return help;
}
