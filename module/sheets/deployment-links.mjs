// SPDX-License-Identifier: GPL-3.0-only
import {planLinkedDeployment} from "../rules/linked-deployments.mjs";
import {linkDesignReport} from "../rules/link-validation.mjs";
import {vehicleFamily} from "../rules/vehicles.mjs";
import {phaseStamp} from "../rules/hazards.mjs";

// View-only guidance. The service prepares again against current documents.
export function deploymentLinkContext({sheetId,link,items,design,state,labels}) {
 const context={deploymentLink:false,weaponLink:false,mixedLink:false,linkIssue:"",linkAimNotes:[],deploymentHelpId:`${sheetId}-deployment-link-${link.id}`,deploymentMembers:[]};
 const trike=vehicleFamily(design.body)==="trike",report=linkDesignReport(items,link.id,{trike});
 if(!report.usable){context.linkIssue=report.issue;return context;}
 if(report.mode==="weapons"||report.mode==="mixed") {
  const label=id=>labels.get(id)?.label??items.find(item=>(item.id??item._id)===id)?.name??"Unnamed weapon";
  const linkAimNotes=report.aimOptions.filter(option=>!option.valid).map(option=>`Aiming ${option.typeWeaponIds.map(label).join(", ")} together is unavailable: ${option.issue}`);
  if(report.aimOptions.some(option=>option.trikeFront))linkAimNotes.push("Side weapons aim together, or with front weapons, only at targets in the trike's common front arc.");
  if(report.mode==="weapons")return {...context,weaponLink:true,linkAimNotes};
  // A mixed link (p. 57) is fired, starting its mechanisms in the same firing action.
  Object.assign(context,{mixedLink:true,linkAimNotes,deploymentMembers:members(report.mechanisms,items,labels)});
  for(const [key,raised] of [["FireRaise",true],["FireLower",false]])plan(context,key,{items,link,design,state,raised,withWeapons:true});
  return context;
 }
 context.deploymentLink=true;
 context.deploymentMembers=members(report.mechanisms,items,labels);
 for(const [key,raised] of [["Raise",true],["Lower",false]])plan(context,key,{items,link,design,state,raised});
 return context;
}

// Whether the linked mechanisms can move that way, else why not ("can"+key, key+"Issue").
function plan(context,key,{items,link,design,state,raised,withWeapons=false}) {
 try{planLinkedDeployment(items,link.id,{design,encounterId:state.id||"display-only",stamp:state.active?phaseStamp(state):0,raised,withWeapons});context["can"+key]=true;}
 catch(error){context["can"+key]=false;context[key[0].toLowerCase()+key.slice(1)+"Issue"]=error.message;}
}

function members(mechanisms,items,labels) {
 return mechanisms.map(item=>{
  const data=item.system,guard=data.kind==="guardActuator",operation=data[guard?"guardOperation":"turretOperation"];
  let position;
  if(guard){const flags=(data.guardMembers??[]).map(id=>items.find(other=>(other.id??other._id)===id)?.system.guardRaised);position=flags.length!==2||flags.some(flag=>typeof flag!=="boolean")?"position unrecorded":flags.every(Boolean)?"raised":flags.every(flag=>!flag)?"retracted":"mixed positions";}
  else position=data.turretRaised===true?"raised":data.turretRaised===false?"concealed":"position unrecorded";
  return {id:item.id??item._id,label:labels.get(item.id??item._id)?.label??item.name,position,pending:Boolean(operation?.encounter)};
 });
}
