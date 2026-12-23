// SPDX-License-Identifier: GPL-3.0-only
import {LINK_KINDS,linkedWeapons,deploymentMechanism as mechanismItem} from "./equipment.mjs";
import {wheelguardPair} from "./wheelguards.mjs";
import {finite} from "./validation.mjs";

const identity=item=>item.id??item._id;
// Deep equality of plain data by value, whatever the order of object keys.
export function sameValue(a,b) {
 if(a===b||(Number.isNaN(a)&&Number.isNaN(b)))return true;
 if(!a||!b||typeof a!=="object"||typeof b!=="object"||Array.isArray(a)!==Array.isArray(b))return false;
 const keys=Object.keys(a);
 return keys.length===Object.keys(b).length&&keys.every(key=>Object.hasOwn(b,key)&&sameValue(a[key],b[key]));
}
export const deploymentMechanism=mechanismItem;
// Classic p. 57 lets one link activate any equipment with one firing action:
// a mixed link fires its weapons and starts its mechanisms together, so its
// mechanisms are never moved on their own.
export const MIXED_DEPLOY_MESSAGE="This link also fires weapons, so its mechanisms move only when the link is fired: use Fire link and raise or Fire link and lower.";
export const MIXED_DIRECTION_MESSAGE="Choose raise or lower for the mechanisms this link starts when it is fired.";

// Classify a selected graph without relaxing existing weapon aiming rules.
// Nonweapon nesting, deduplication and supported leaves are bounded app policy.
// A refusal that depends on the link holding mechanisms: no weapon check can
// report it, so callers that classify a link pass it on (isMixedLink).
export function classificationError(message){return Object.assign(new Error(message),{linkClassification:true});}

export function inspectEquipmentLink(items,rootId,options={}) {
 const byId=new Map(items.map(item=>[identity(item),item])),links=[],weapons=[],mechanisms=[],seen=new Set();
 const root=byId.get(rootId);
 if(!root||root.type!=="component"||!LINK_KINDS.includes(root.system.kind))throw new Error("Choose a configured equipment link.");
 const visit=(id,stack=[])=>{
  if(typeof id!=="string"||!id)throw new Error("Link member identities must be nonempty strings.");
  if(stack.includes(id))throw new Error("Equipment links cannot contain a cycle.");
  const item=byId.get(id);if(!item)throw new Error("A linked item is missing; configure the link again.");
  if(item.system.location==="cargo")throw new Error("Install linked equipment before activating it.");
  if(seen.has(id))return;seen.add(id);
  if(item.type==="weapon"){weapons.push(item);return;}
  if(deploymentMechanism(item)){mechanisms.push(item);return;}
  if(item.type!=="component"||!LINK_KINDS.includes(item.system.kind))throw new Error("This link member has no supported deployment action.");
  if(options.operational&&item.system.durability.value<=0)throw new Error("A selected equipment link is disabled.");
  const members=item.system.linkMembers;
  if(!Array.isArray(members)||members.some(member=>typeof member!=="string"||!member))throw new Error("Choose valid link member identities.");
  const distinct=[...new Set(members)];if(distinct.length<2)throw new Error("Choose at least two distinct link members.");
  links.push(item);for(const member of distinct)visit(member,[...stack,id]);
 };
 visit(rootId);
 if(!mechanisms.length)return options.validateWeapons===false?{mode:"weapons",weapons}:{mode:"weapons",...linkedWeapons(items,rootId,options)};
 // Only a smart link that itself starts a mechanism is refused; a weapon-only
 // smart sublink beside a mechanism fires as an ordinary smart link.
 // Memoised per item: links that share sublinks are each read once.
 const starts=new Map(),startsMechanism=item=>{const id=identity(item);if(!starts.has(id))starts.set(id,deploymentMechanism(item)||(item.type==="component"&&LINK_KINDS.includes(item.system.kind)&&item.system.linkMembers.some(member=>startsMechanism(byId.get(member)))));return starts.get(id);};
 if(links.some(item=>item.system.kind!=="weaponLink"&&startsMechanism(item)))throw classificationError("Deployment mechanisms currently require ordinary links; smart mechanism links are unsupported.");
 if([...links,...mechanisms].some(item=>item.system.quantity!==undefined&&item.system.quantity!==1))throw classificationError("Each deployment link and mechanism must represent one piece; split grouped quantities first.");
 // A mixed link's weapons keep every ordinary aiming rule; its mechanisms only add a deployment.
 if(weapons.length)return options.validateWeapons===false?{mode:"mixed",links,weapons,mechanisms}:{mode:"mixed",links,mechanisms,...linkedWeapons(items,rootId,{...options,withMechanisms:true})};
 return {mode:"deployment",links,mechanisms};
}

function dependency(item,fields=[]) {
 const data=item.system,system={kind:data.kind,location:data.location,quantity:data.quantity,durability:{value:data.durability?.value}};
 for(const field of fields)system[field]=data[field]===undefined?undefined:structuredClone(data[field]);
 return {id:identity(item),type:item.type,system};
}

// Returns plain pending updates and only the inputs used by this plan. No writes.
// `withWeapons`: the mechanisms of a mixed link, started by its firing action.
export function planLinkedDeployment(items,rootId,{design,encounterId,stamp,raised,withWeapons=false}={}) {
 if(typeof raised!=="boolean")throw new Error(withWeapons?MIXED_DIRECTION_MESSAGE:"Choose raise or lower for the linked mechanisms.");
 if(typeof encounterId!=="string"||!encounterId)throw new Error("Choose the current encounter before deploying linked mechanisms.");
 finite(stamp,"Deployment phase stamp",{min:0,max:Number.MAX_SAFE_INTEGER-5,integer:true});
 // The weapons of a mixed link are checked by its volley, with its aimed choice.
 const group=inspectEquipmentLink(items,rootId,{operational:true,validateWeapons:false});
 if(group.mode==="mixed"&&!withWeapons)throw new Error(MIXED_DEPLOY_MESSAGE);
 if(withWeapons&&group.mode!=="mixed")throw new Error("This link no longer joins weapons with mechanisms; refresh and try again.");
 if(group.mode!=="deployment"&&group.mode!=="mixed")throw new Error("Choose an ordinary link containing deployment mechanisms only.");
 const dependencies=group.links.map(item=>dependency(item,["linkMembers"])),guardsById=new Map(),updates=[],at=stamp+5;
 for(const item of group.mechanisms){
  const data=item.system,id=identity(item),guard=data.kind==="guardActuator",field=guard?"guardOperation":"turretOperation",operation=data[field];
  if(data.durability.value<=0)throw new Error("A linked deployment mechanism is disabled.");
  if(operation!==undefined&&(!operation||typeof operation!=="object"||Array.isArray(operation)))throw new Error("A linked mechanism has malformed pending operation data.");
  if(operation?.encounter)throw new Error("A linked mechanism is already moving.");
  dependencies.push(dependency(item,guard?["guardMembers","guardOperation"]:["popUp","turretRaised","turretOperation"]));
  if(guard){
   const guards=wheelguardPair(items,data.guardMembers,design);
   if(guards.some(guard=>guard.system.durability.value<=0))throw new Error("Replace the destroyed wheelguard before operating this link.");
   if(guards.some(guard=>typeof guard.system.guardRaised!=="boolean"))throw new Error("Record both wheelguard positions before operating this link.");
   if(guards.some(guard=>guardsById.has(identity(guard))))throw new Error("Selected actuators cannot share an assigned wheelguard.");
   if(guards.every(guard=>guard.system.guardRaised===raised))throw new Error("A linked guard pair is already in that position.");
   for(const guard of guards)guardsById.set(identity(guard),guard);
  }else{
   if(typeof data.turretRaised!=="boolean")throw new Error("Record the concealed turret position before operating this link.");
   if(data.turretRaised===raised)throw new Error("A linked turret is already in that position.");
  }
  updates.push({_id:id,["system."+field]:{encounter:encounterId,at,raised}});
 }
 for(const guard of guardsById.values()){
  const saved=dependency(guard,["guardConfigured","guardCorner","guardRaised"]);delete saved.system.quantity;dependencies.push(saved);
 }
 return {updates,dependencies,design:{body:design.body,reversed:design.reversed,wheels:design.wheels}};
}
