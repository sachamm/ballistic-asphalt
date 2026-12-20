// SPDX-License-Identifier: GPL-3.0-only
import {inspectEquipmentLink,planLinkedDeployment} from "../rules/linked-deployments.mjs";
import {linkDesignReport} from "../rules/link-validation.mjs";
import {vehicleFamily} from "../rules/vehicles.mjs";
import {phaseStamp} from "../rules/hazards.mjs";

// View-only guidance. The service prepares again against current documents.
export function deploymentLinkContext({sheetId,link,items,design,state,labels}) {
 const context={deploymentLink:false,weaponLink:false,linkIssue:"",linkAimNotes:[],deploymentHelpId:`${sheetId}-deployment-link-${link.id}`,deploymentMembers:[]};
 const trike=vehicleFamily(design.body)==="trike",report=linkDesignReport(items,link.id,{trike});
 if(!report.usable){context.linkIssue=report.issue;return context;}
 if(report.mode==="weapons") {
  const label=id=>labels.get(id)?.label??items.find(item=>(item.id??item._id)===id)?.name??"Unnamed weapon";
  const linkAimNotes=report.aimOptions.filter(option=>!option.valid).map(option=>`Aiming ${label(option.weaponId)} is unavailable: ${option.issue}`);
  if(report.aimOptions.some(option=>option.trikeFront))linkAimNotes.push("Side weapons aim together, or with front weapons, only at targets in the trike's common front arc.");
  return {...context,weaponLink:true,linkAimNotes};
 }
 let group;
 try{group=inspectEquipmentLink(items,link.id,{trike,validateWeapons:false});}
 catch(error){context.linkIssue=error.message;return context;}
 context.deploymentLink=true;
 context.deploymentMembers=group.mechanisms.map(item=>{
  const data=item.system,guard=data.kind==="guardActuator",operation=data[guard?"guardOperation":"turretOperation"];
  let position;
  if(guard){const flags=(data.guardMembers??[]).map(id=>items.find(other=>(other.id??other._id)===id)?.system.guardRaised);position=flags.length!==2||flags.some(flag=>typeof flag!=="boolean")?"position unrecorded":flags.every(Boolean)?"raised":flags.every(flag=>!flag)?"retracted":"mixed positions";}
  else position=data.turretRaised===true?"raised":data.turretRaised===false?"concealed":"position unrecorded";
  return {id:item.id??item._id,label:labels.get(item.id??item._id)?.label??item.name,position,pending:Boolean(operation?.encounter)};
 });
 for(const [key,raised] of [["Raise",true],["Lower",false]]){
  try{planLinkedDeployment(items,link.id,{design,encounterId:state.id||"display-only",stamp:state.active?phaseStamp(state):0,raised});context["can"+key]=true;}
  catch(error){context["can"+key]=false;context[key.toLowerCase()+"Issue"]=error.message;}
 }
 return context;
}
