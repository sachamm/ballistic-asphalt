// SPDX-License-Identifier: GPL-3.0-only
import {requireCraftFit,fixedCraftMount} from "../rules/craft-equipment.mjs";
// Read-side explanation for the vehicle sheet's campaign weapon and accessory
// purchase buttons. purchaseBlocker runs the checks purchaseWeapon and
// purchaseAccessory make before they debit funds or write anything, in the
// same order and with the same leaf rules, for one preset/mount/corner/
// mechanic/tools selection. It returns the service's own refusal as `reason`.
// A `remedy` is given only where these rules compute it exactly (the funds
// shortfall or the lowest Mechanic level that may attempt the installation);
// otherwise it is generic or empty. The service stays authoritative; this
// never permits or blocks a command. Paid armor purchases are not covered.
// Record admission (rules profiles) is checked by the caller before this.
import {conscious} from "./personal-effects.mjs";
import {mechanicRefusal,refitRefusal} from "./refit-access.mjs";
import {choice} from "./validation.mjs";
import {originalConstruction} from "./construction.mjs";
import {mechanicToolChoice} from "./personal-tools.mjs";
import {installationProcedure,weaponPlan,weaponPurchaseQuote} from "./purchases.mjs";
import {Refusal,refuse,requireFunds,portableShop,mechanicCanAttempt} from "./service-readiness.mjs";
import {campaignPreset,INSTALLABLE_PRESETS} from "../data/equipment.mjs";
import {requireAllowedPreset} from "./publications.mjs";
import {vehiclePurchaseMounts} from "./turrets.mjs";
import {burnedWreckRefusal} from "./burned-wreck.mjs";
import {damagedPurchase} from "./inventory-sale.mjs";
import {DUELTRACK} from "./engine-repair.mjs";

export const PURCHASE_KINDS=Object.freeze(["weapon","accessory"]);
const plain=item=>item?.toObject?.()??item;

// Mirrors purchaseContext.
function contextChecks({vehicle,user,active,system,items,mechanic,tools}) {
  // The vehicle's owner or the GM asks (Sacha, 2026-12-24): the service's own check, so the two can't drift.
  const notOwner=refitRefusal(vehicle,user);if(notOwner)refuse(notOwner);
  if(active)refuse("Purchase and install campaign equipment between encounters.","Purchases resume once the encounter ends.");
  if(!system.initialized)refuse("Complete the original design before purchasing campaign modifications.");
  const wreck=burnedWreckRefusal(system,"refit");if(wreck)refuse(wreck);
  originalConstruction(system.design,system.originalConstruction,true);
  if(mechanic?.type!=="driver"||!conscious(mechanic.system))refuse("Choose a conscious mechanic.");
  const unowned=mechanicRefusal(mechanic,user);if(unowned)refuse(unowned);
  const chosen=mechanicToolChoice(mechanic.items?.contents??mechanic.items??[],tools);
  portableShop(items,chosen);
  return chosen;
}

// Mirrors stockAndInstall up to the debit: design, installation skill, funds.
function stockChecks({part,quote,items,system,mechanic,tools,designFor}) {
  const proposed=designFor([...items.map(plain),part]);
  if(!proposed.valid)refuse(proposed.errors.join(" "));
  mechanicCanAttempt(mechanic,installationProcedure(part).difficulty,tools);
  requireFunds(system.service,quote.total,`Purchase requires $${quote.total} from the vehicle's service funds ($${quote.surcharge} retrofit surcharge).`);
}

function weaponChecks({preset,mount,sidecar,items,system,allowed}) {
  const part=structuredClone(requireAllowedPreset(INSTALLABLE_PRESETS[choice(preset,Object.keys(INSTALLABLE_PRESETS).filter(campaignPreset),"weapon preset")],allowed));
  if(part.type!=="weapon")refuse("Choose a supported weapon preset for campaign installation.");
  part.system.mount=fixedCraftMount(part.system.kind)??choice(mount,vehiclePurchaseMounts(system.design?.body,system.design?.bed),"weapon mount");part.system.location="equipment";
  requireCraftFit(part,system.design,allowed);
  if(sidecar) {
    if(!system.design?.sidecar)refuse("This vehicle has no sidecar.");
    if(system.sidecar?.attached===false)refuse("The sidecar is detached. Reattach it before buying parts.");
    part.system.onSidecar=true;
  }
  const original=system.originalWeapons?.recorded?system.originalWeapons:weaponPlan(items,{legacy:true});
  return {part,quote:weaponPurchaseQuote(part,original,items)};
}

function accessoryChecks({preset,corner,accessoryPart,accessoryQuote,allowed}) {
  const part=requireAllowedPreset(accessoryPart({preset,corner}),allowed);
  const quote=accessoryQuote(part);
  if(!quote.installSupported)refuse("This accessory has no verified installation difficulty; GM adjudication is required.");
  return {part,quote};
}

// Returns null when nothing these checks cover would refuse the selection, or
// {reason, remedy}. `kind` is "weapon" or "accessory". `vehicle` is the vehicle actor, `items` are the
// vehicle's embedded items and `system` its system data. `mechanic` is the
// selected person (actor-like: type, system, items) and `designFor(items)` the
// service's design callback. Accessory parts and quotes come from the
// service's own `accessoryPart(payload)` and `accessoryQuote(part)`, so the
// wheelguard position and accessory plan are prepared exactly as on purchase.
// `allowed` is the world's set of publications; without one only the base publication is allowed.
export function purchaseBlocker({kind,vehicle,user,active,preset,mount,sidecar,corner,dpLost,tools,items=[],system,mechanic,designFor,accessoryPart,accessoryQuote,allowed}) {
  // An unknown kind is a caller bug, not a refusal.
  choice(kind,PURCHASE_KINDS,"purchase kind");
  try{
    tools=contextChecks({vehicle,user,active,system,items,mechanic,tools});
    const asked=kind==="weapon"?weaponChecks({preset,mount,sidecar,items,system,allowed}):accessoryChecks({preset,corner,accessoryPart,accessoryQuote,allowed});
    const {part,quote}=damagedPurchase(asked.part,asked.quote,dpLost,{tankRepair:Boolean(allowed?.has?.(DUELTRACK))});
    stockChecks({part,quote,items,system,mechanic,tools,designFor});
    return null;
  }catch(error){
    if(error instanceof Refusal)return {reason:error.message,remedy:error.remedy};
    // The leaf rules' own refusals (Error or RangeError) are the service's
    // messages too. Anything else is a malformed record, reported on send.
    if(error?.constructor===Error||error?.constructor===RangeError)return {reason:error.message,remedy:""};
    throw error;
  }
}
