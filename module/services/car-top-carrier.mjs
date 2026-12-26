// SPDX-License-Identifier: GPL-3.0-only
// Car-top carrier in play (Compendium 1990, p. 88; issue #27): fitting it between encounters, and the hit that
// damages it. Its armor on the side struck and the cargo inside it are changed in one update of the vehicle.
import {CARRIER_KIND,CARRIER_SOURCE,CARRIER_SIZES,CARRIER_FACES,bodyCarrierCapacity,carrierArmor,carrierArmorMax,carrierAimRefusal,carrierCargo,carrierDamage,carrierErrors,fittedCarrier,fittedCarriers,inCarrier,isCarrier} from "../rules/car-top-carrier.mjs";
import {BODIES} from "../rules/construction.mjs";
import {finite} from "../rules/validation.mjs";
import {requireAllowedSource} from "../rules/publications.mjs";
import {worldPublications} from "./publications.mjs";
import {boxesAboard,boxSentence,struckBoxText} from "../rules/grenade-box.mjs";
import {tellGm} from "./grenade-box.mjs";
import {isCount,stepDone,stepResult,stepUpdate,itemChange,stepBase} from "./component-hits.mjs";

export const CARRIER_AFTER_BUILD="After the vehicle's first build only the GM can fit, change or remove a car-top carrier.";
const bodySpaces=body=>BODIES[body]?.[3]??0;

// The carrier a shot is aimed at and the side it strikes, chosen before any roll or write.
export function targetCarrier(actor,side) {
  const refusal=carrierAimRefusal(actor.items.contents,side);
  if(refusal)throw new Error(refusal);
  return fittedCarrier(actor.items.contents);
}

// Damage past the carrier's armor reaches a box of grenades in it (Classic p. 34; #16): the GM decides what happens.
const boxNote=(actor,through)=>{const boxes=through>0?boxesAboard(actor.items.contents).filter(inCarrier):[];return tellGm(actor,boxes,boxSentence(struckBoxText(boxes,"car-top carrier")));};

// Phase-end damage to the carrier: its armor on the side struck, then the cargo inside, in one update. Nothing
// passes on to the vehicle. `progress` marks a queued hit, as for a searchlight.
export async function damageCarrier(actor,hit,progress=null) {
  const carrier=actor.items.get(hit.carrier),done=stepDone(actor,progress,"carrier");
  if(done!==undefined) {
    const kept=stepResult(progress,"carrier");
    if(!isCount(kept?.armor))throw new Error(`The progress record for ${actor.name} is malformed; nothing was applied. The hit stays pending for GM review.`);
    return `${actor.name}: ${carrier?.name??"the car-top carrier"} damage was already recorded (${kept.side} armor ${kept.armor}).${boxNote(actor,hit.amount-(kept.before-kept.armor))}`;
  }
  if(!carrier||!isCarrier(carrier))throw new Error("The targeted car-top carrier is no longer on the vehicle.");
  // A shot is aimed only at a side in view (targetCarrier); the GM's adjudicated damage may also strike the top.
  if(!CARRIER_FACES.includes(hit.side))throw new Error("A car-top carrier is armored on its front, rear, left, right and top.");
  const side=hit.side,amount=finite(hit.amount,"Damage",{min:0,integer:true}),armor=carrierArmor(carrier,side);
  const cargo=carrierCargo(actor.items.contents).filter(item=>(item.system.durability?.value??0)>0);
  const result=carrierDamage(amount,{armor,cargo:cargo.map(item=>({id:item.id,value:item.system.durability.value}))});
  const changes=[...(result.armorLost?[itemChange(carrier.id,{[`system.carrierArmor.${side}.value`]:armor-result.armorLost})]:[]),...result.changes.map(change=>itemChange(change.id,{"system.durability.value":change.value}))];
  const seen=a=>{const now=a.items.get(carrier.id);return [now?.system.kind??null,now?carrierArmor(now,side):null,carrierCargo(a.items.contents).map(item=>[item.id,item.system.durability?.value??null])];};
  await stepUpdate(actor,progress,"carrier",changes.length?{items:changes}:{},`${actor.name}: ${carrier.name} damage`,{id:carrier.id,side,before:armor,armor:armor-result.armorLost,cargo:result.changes},progress?stepBase(actor,seen):null);
  const names=new Map(cargo.map(item=>[item.id,item.name]));
  const inside=result.changes.length?`; inside it ${result.changes.map(change=>`${names.get(change.id)} takes ${change.from-change.value}${change.value===0?" and is destroyed":""}`).join(", ")}`:"";
  return `${actor.name}: ${carrier.name} struck on its ${side} for ${amount}: its armor takes ${result.armorLost} (${armor-result.armorLost} left)${inside}${result.excess?`; ${result.excess} excess not applied`:""}.${boxNote(actor,amount-result.armorLost)}`;
}

// Fits, changes or removes the carrier (size 0), between encounters. A carrier refitted keeps the damage its armor
// has taken; points added are whole. Its cargo comes back inside when it is removed. After the vehicle's first
// build only the GM changes it.
export async function configureCarrier(actor,payload,state,{allowed=true,designFor}={}) {
  if(actor.type!=="vehicle")throw new Error("Fit a car-top carrier to a vehicle.");
  if(state.active)throw new Error("Fit a car-top carrier between encounters.");
  if(!allowed)throw new Error(CARRIER_AFTER_BUILD);
  const size=finite(payload.size,"Carrier size",{min:0,max:6,integer:true}),old=fittedCarrier(actor.items.contents);
  if(!size) {
    if(!old)throw new Error("This vehicle has no car-top carrier.");
    const inside=carrierCargo(actor.items.contents),gone=new Set(fittedCarriers(actor.items.contents));
    // The cargo has to fit inside: a fault the removal would add to the design refuses it, as bringing one item in does.
    if(inside.length&&designFor) {
      const proposed=actor.items.contents.filter(item=>!gone.has(item)).map(item=>inside.includes(item)?{id:item.id,name:item.name,type:item.type,system:{...item.system,inCarrier:false}}:item);
      const before=designFor(actor,actor.items.contents).errors??[],fault=(designFor(actor,proposed).errors??[]).find(error=>!before.includes(error));
      if(fault)throw new Error(`The carrier cannot be removed with its cargo aboard: ${fault} Unload or sell cargo first.`);
    }
    if(inside.length)await actor.updateEmbeddedDocuments("Item",inside.map(item=>({_id:item.id,"system.inCarrier":false})));
    if(carrierCargo(actor.items.contents).length)throw new Error(`The cargo in the carrier of ${actor.name} could not be brought inside; nothing was removed.`);
    await actor.deleteEmbeddedDocuments("Item",fittedCarriers(actor.items.contents).map(item=>item.id));
    if(fittedCarrier(actor.items.contents))throw new Error(`The car-top carrier could not be removed from ${actor.name}.`);
    return `${actor.name}: car-top carrier removed${inside.length?"; its cargo is inside the vehicle":""}.`;
  }
  if(!Object.hasOwn(CARRIER_SIZES,size))throw new Error("A car-top carrier holds two, four or six spaces.");
  if(!old)requireAllowedSource("A car-top carrier",CARRIER_SOURCE,worldPublications());
  const body=actor.system.design.body,limit=bodyCarrierCapacity(body,bodySpaces(body));
  if(!limit)throw new Error("Only a car carries a car-top carrier.");
  if(size>limit)throw new Error("A car-top carrier holds no more than a third of the body's spaces.");
  const armor=Object.fromEntries(CARRIER_FACES.map(face=>{
    const max=finite(payload.armor?.[face]??0,`Carrier ${face} armor`,{min:0,max:999,integer:true}),had=old?carrierArmorMax(old,face):0,left=old?carrierArmor(old,face):0;
    return [face,{value:old?Math.min(max,left+Math.max(0,max-had)):max,max}];
  }));
  const system={kind:CARRIER_KIND,location:"equipment",capacity:size,carrierArmor:armor};
  const proposed=[...actor.items.contents.filter(item=>item!==old).map(item=>({id:item.id,name:item.name,type:item.type,system:item.system})),{type:"component",system:{...system,quantity:1,weight:0,cost:0,spaces:0,durability:{value:1,max:1}}}];
  const errors=carrierErrors(proposed,{body,spaces:bodySpaces(body),streamlined:Boolean(actor.system.design.streamlined)});
  if(errors.length)throw new Error(errors[0]);
  // Any other fault the carrier would add to the design (its weight over the chassis's load, say) refuses it too.
  if(designFor){const before=designFor(actor,actor.items.contents).errors??[],fault=(designFor(actor,proposed).errors??[]).find(error=>!before.includes(error));if(fault)throw new Error(`The carrier cannot be fitted: ${fault}`);}
  const name=`Car-top carrier (${size} spaces)`;
  if(old)await old.update({name,"system.capacity":size,"system.carrierArmor":armor});
  else await actor.createEmbeddedDocuments("Item",[{name,type:"component",flags:{"ballistic-asphalt":{source:{...CARRIER_SOURCE}}},system:{...system,weight:0,cost:0,spaces:0,quantity:1,durability:{value:1,max:1}}}]);
  const fitted=fittedCarrier(actor.items.contents);
  if(!fitted||fitted.system.capacity!==size||CARRIER_FACES.some(face=>carrierArmorMax(fitted,face)!==armor[face].max||carrierArmor(fitted,face)!==armor[face].value))throw new Error(`The car-top carrier of ${actor.name} was not saved as asked; check it.`);
  const points=CARRIER_FACES.reduce((total,face)=>total+armor[face].max,0);
  return `${actor.name}: a ${size}-space car-top carrier${points?`, ${points} ${points===1?"point":"points"} of armor (${CARRIER_FACES.map(face=>`${face} ${armor[face].max}`).join(", ")})`:", unarmored"}.`;
}
