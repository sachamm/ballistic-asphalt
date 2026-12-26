// SPDX-License-Identifier: GPL-3.0-only
// The computer gunner in play (issue #27; Compendium 1990 p. 88). Joining it to its weapon is done between
// encounters. Giving it a target, or telling it to stop, is a spoken order: no firing action, one update of the
// vehicle, read back. Its shots are fired by the dispatcher, which holds the aiming and commit code.
import {COMPUTER_GUNNER,COMPUTER_GUNNER_SOURCE,ORDER_ENDS,computerGunners,gunnerOrder,gunnerWeapons,isComputerGunner,joinRefusal,joinedWeapon,orderEndText,sharedSetRefusal} from "../rules/computer-gunner.mjs";
import {PILOT_SOURCE} from "../rules/autopilot.mjs";
import {responseConnection} from "../rules/gunner-response.mjs";
import {requireAllowedSource} from "../rules/publications.mjs";
import {worldPublications} from "./publications.mjs";
import {confirmedWrite} from "./evening-out.mjs";

// The separate link pays for this connection. Changing its endpoint does not
// change either computer's price or the gunner's existing weapon assignment.
export async function connectGunnerResponse(actor,{itemId,gunnerId},state) {
  if(state.active)throw new Error("Connect the autopilot between encounters.");
  if(actor.type!=="vehicle")throw new Error("Choose a vehicle.");
  if(gunnerId!=="")requireAllowedSource("Autopilot response link",PILOT_SOURCE,worldPublications());
  const link=actor.items.get(itemId),members=responseConnection(actor.items.contents,link,gunnerId);
  const result=await confirmedWrite(()=>link.update({"system.linkMembers":members}),
    ()=>JSON.stringify(link.system.linkMembers)===JSON.stringify(members));
  if(!result.saved)throw new Error("The response connection was not confirmed saved.");
  return actor.name+(gunnerId?": autopilot connected to "+actor.items.get(gunnerId).name+".":": response link disconnected.");
}

export const GUNNER_AFTER_BUILD="After the vehicle's first build only the GM can join a computer gunner to a weapon or free it.";
// Joins a computer gunner to one weapon for $50, or frees it (weapon ""), between encounters. The $50 goes on the
// gunner's own price and comes off again.
export async function linkComputerGunner(actor,payload,state,{allowed=true}={}) {
  if(state.active)throw new Error("Join a computer gunner to its weapon between encounters.");
  const gunner=actor.items.get(payload.itemId);
  if(!gunner||!isComputerGunner(gunner)||gunner.system.location==="cargo")throw new Error("Choose an installed computer gunner.");
  const wanted=payload.weaponId??"",current=gunner.system.assignedWeapon??"",joined=Boolean(joinedWeapon(actor.items.contents,gunner));
  // Its weapon was removed or stowed: the owner may always strike the dead join and its $50 off.
  if(!allowed&&!(wanted===""&&current!==""&&!joined))throw new Error(GUNNER_AFTER_BUILD);
  if(wanted===current&&(wanted===""||joined))return `${gunner.name}: ${wanted?"already joined to that weapon":"not joined to a weapon"}.`;
  let weapon=null;
  if(wanted) {
    requireAllowedSource("A computer gunner",COMPUTER_GUNNER_SOURCE,worldPublications());
    weapon=actor.items.get(wanted);
    const refusal=joinRefusal(actor.items.contents,gunner,weapon);if(refusal)throw new Error(refusal);
  }
  // The link's $50 is on the price only while the gunner's record names a weapon.
  const paid=current!=="",cost=(gunner.system.cost??COMPUTER_GUNNER.cost)+(wanted&&!paid?COMPUTER_GUNNER.link:!wanted&&paid?-COMPUTER_GUNNER.link:0);
  const saved=await confirmedWrite(()=>gunner.update({"system.assignedWeapon":wanted,"system.cost":cost}),()=>(gunner.system.assignedWeapon??"")===wanted&&gunner.system.cost===cost);
  if(!saved.saved)throw new Error(`${gunner.name}: the change was not saved; check its weapon and its price.`);
  return wanted?`${gunner.name}: joined to ${weapon.name} ($${COMPUTER_GUNNER.link}).`:`${gunner.name}: freed from its weapon.`;
}

// A spoken order from someone in the vehicle: fire at this target, or stop (`stop: true`). An order with neither
// is refused, so a missing target never cancels the order the gunner holds. A target already off the map, out of
// the weapon's arc or out of sight is refused too: such an order would end at once (p. 88).
export async function orderComputerGunner(actor,payload,state,{crewActor,rejectionText,sourceCounter,targetEnd}) {
  if(actor.type!=="vehicle")throw new Error("Give a computer gunner its orders from its vehicle.");
  if(actor.system.destroyed)throw new Error("Resolve escape from the destroyed vehicle first.");
  const gunner=computerGunners(actor.items.contents).find(item=>item.id===payload.itemId);
  if(!gunner)throw new Error("Choose a working computer gunner.");
  const person=crewActor(actor,payload.person,"driver");
  if(!person)throw new Error("Choose who gives the computer gunner its order.");
  const orders={...(actor.system.turnState?.gunnerOrders??{})},held=gunnerOrder(orders,gunner.id,state.id);
  let report;
  if(payload.stop!==true) {
    if(!gunnerWeapons(actor.items.contents,gunner).length)throw new Error(`${gunner.name} is not joined to a weapon.`);
    const shared=sharedSetRefusal(actor.items.contents,gunner);if(shared)throw new Error(shared);
    const target=typeof payload.targetUuid==="string"&&payload.targetUuid?foundry.utils.fromUuidSync(payload.targetUuid):null;
    if(!target||target.documentName!=="Token"||!target.actor)throw new Error("Target a counter on the scene for the computer gunner.");
    if(target.actor.uuid===actor.uuid)throw new Error("The computer gunner is not turned on its own vehicle.");
    const source=sourceCounter(),end=targetEnd(actor,source,gunner,target.uuid);
    if(end)throw new Error(`${target.name||target.actor.name} ${ORDER_ENDS[end]}; ${gunner.name} cannot be ordered to fire at it.`);
    orders[gunner.id]={encounter:state.id,source:source.uuid,target:target.uuid,turn:state.turn,phase:state.phase};
    report=`${actor.name}: ${person.name} tells ${gunner.name} to fire at ${target.name||target.actor.name}. It fires now, and as each later turn starts, until it is told to stop or the target leaves the map, the weapon's arc or its sight.`;
  } else {
    if(!held)return `${gunner.name} has no target.`;
    delete orders[gunner.id];
    report=`${actor.name}: ${person.name} tells ${gunner.name} to stop firing.`;
  }
  const wanted=orders[gunner.id]??null,same=()=>{const saved=actor.system.turnState?.gunnerOrders?.[gunner.id]??null;return wanted===null?saved===null:saved?.encounter===wanted.encounter&&saved.source===wanted.source&&saved.target===wanted.target&&saved.turn===wanted.turn&&saved.phase===wanted.phase;};
  const saved=await confirmedWrite(()=>actor.update({"system.turnState.gunnerOrders":new foundry.data.operators.ForcedReplacement(orders)}),same);
  if(!saved.saved)throw Object.assign(new Error(`${actor.name}: the order to ${gunner.name} was not saved${saved.error?` (${rejectionText(saved.error)})`:""}; nothing changed.`),{publicMessage:`${actor.name}: the order to ${gunner.name} was not saved; nothing changed. The GM has the reason.`});
  return report;
}

// Strikes out a gunner's order because its target has left the map, the weapon's arc or the gunner's line of sight
// (p. 88; issue #597). One update of the vehicle, read back. Returns the report; a lost write throws.
export async function endGunnerOrder(actor,gunner,end,{rejectionText}) {
  const orders={...(actor.system.turnState?.gunnerOrders??{})},order=orders[gunner.id];
  const target=typeof order?.target==="string"&&order.target?foundry.utils.fromUuidSync(order.target):null;
  const report=orderEndText({vehicle:actor.name,gunner:gunner.name,target:target?.name||target?.actor?.name||"",end});
  delete orders[gunner.id];
  const saved=await confirmedWrite(()=>actor.update({"system.turnState.gunnerOrders":new foundry.data.operators.ForcedReplacement(orders)}),()=>!actor.system.turnState?.gunnerOrders?.[gunner.id]);
  if(!saved.saved)throw Object.assign(new Error(`${actor.name}: ${gunner.name}'s order should end (its target ${ORDER_ENDS[end]}), but the change was not saved${saved.error?` (${rejectionText(saved.error)})`:""}. Tell it to stop by hand.`),{publicMessage:`${actor.name}: ${gunner.name}'s order should end (its target ${ORDER_ENDS[end]}), but the change was not saved. Tell it to stop by hand; the GM has the reason.`});
  return report;
}
