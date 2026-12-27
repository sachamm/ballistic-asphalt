// SPDX-License-Identifier: GPL-3.0-only
import {choice, finite} from "./validation.mjs";
import {isLinkKind} from "./equipment.mjs";
import {CLASSIC_RULESET, isDeluxeRuleset} from "./ruleset.mjs";
import {DELUXE_ARMOR_REPAIR_MULTIPLIERS, deluxeArmorRepairMultiplier} from "./deluxe/construction-light.mjs";

// Dedicated repair procedure, Classic (2014), p. 41. Rows run from untrained to +3.
const TARGETS = [[2,11,null,null,null],[1,9,11,12,null],[1,7,9,11,14],[1,5,7,9,11],[1,3,5,7,11]];
const DIFFICULTIES = ["trivial","easy","medium","hard","veryHard"];
const TOOLS = {improvised:-2,mini:-1,basic:0,portable:1,garage:2};
// Classic p. 48 repair multipliers differ from construction prices.
// Radar-proof armor (Compendium 1990 p. 50) has no printed repair price: it doubles the armor it is made from, as its
// construction price does.
export const ARMOR_REPAIR_MULTIPLIERS={plastic:1,fireproof:2,reflective:2,reflectiveFireproof:4,radarproof:2,fireproofRadarproof:4};

export function armorRepairMultiplier(armorType="plastic",{ruleset=CLASSIC_RULESET}={}) {
  if(isDeluxeRuleset(ruleset)&&Object.hasOwn(DELUXE_ARMOR_REPAIR_MULTIPLIERS,armorType)) {
    return deluxeArmorRepairMultiplier(armorType);
  }
  return ARMOR_REPAIR_MULTIPLIERS[choice(armorType,Object.keys(ARMOR_REPAIR_MULTIPLIERS),"armor type")];
}

// Classic p. 52, in our words: a repair's printed price covers parts and labor. The vehicle's own mechanic saves a
// third of it; a shop charges all of it and mends the whole loss at once.
export const OWN_WORK_SHARE=2/3;
export const SHOP_SHARE=1;
// A shop's bay hired for the owner's own work: $50 an hour (p. 52), charged for the job's recorded time.
export const BAY_HOURLY_FEE=50;
export const SERVICE_VENUES=Object.freeze(["own","bay","shop"]);
export const bayFee=minutes=>Math.round(finite(minutes,"Job time",{min:0})*BAY_HOURLY_FEE/60*100)/100;
// Where a service job is done: "own" (the vehicle's mechanic with the chosen tools), "bay" (that mechanic in a hired
// shop bay, with the shop's garage tools) or "shop" (the shop repairs it, with no roll by the owner's mechanic).
const VENUE_ACTIONS={own:null,bay:["repair","juryRig","salvage","reload","replaceDisposable"],shop:["repair"]};
export function serviceVenue(venue,action) {
  venue=choice(venue||"own",SERVICE_VENUES,"place of work");
  const allowed=VENUE_ACTIONS[venue];
  if(allowed&&!allowed.includes(action))throw new Error(venue==="shop"
    ?"A shop's paid repair covers repairing damage only; have your own mechanic do other work."
    :"A hired bay covers repairs, jury-rigging, salvage, reloads and launcher replacement; do other work with your own tools.");
  return venue;
}

// `shop`: the shop's price for restoring every missing point; otherwise one roll's work (1 DP, or 3 armor points)
// at the do-it-yourself price.
export function repairPartsCost({value,max,armor=false,armorMultiplier=null,armorType="plastic",originalCost=0,shop=false,ruleset=CLASSIC_RULESET}) {
  finite(value,"Current durability",{min:0,integer:true});finite(max,"Installed durability",{min:1,integer:true});
  finite(originalCost,"Original component price",{min:0});
  const resolvedMultiplier=armorMultiplier??(armor?armorRepairMultiplier(armorType,{ruleset}):1);
  finite(resolvedMultiplier,"Armor price multiplier",{min:Number.EPSILON});
  if(value>max)throw new Error("Current durability exceeds its installed value.");
  if(!armor&&originalCost===0)throw new Error("Record the original component price before repairing it.");
  const missing=max-value,restored=shop?missing:Math.min(missing,armor?3:1),share=shop?SHOP_SHARE:OWN_WORK_SHARE;
  const quote=damage=>Math.round((armor?damage*50*resolvedMultiplier:(damage?2*damage-1:0)*originalCost/10)*share*100);
  return {restored,cost:(quote(missing)-quote(missing-restored))/100};
}

// A shop's price for mending all of a component's lost DP when its first `discounted` points cost `share` of the usual
// price (a surge capacitor's damage to its plant, Compendium 1990 p. 51). Each point is priced as the step it is in the
// p. 52 scale, so with nothing discounted this is repairPartsCost's shop price.
export function shopRepairCost({value,max,originalCost,discounted=0,share=1}) {
  const whole=current=>repairPartsCost({value:current,max,originalCost,shop:true}).cost;
  if(!discounted)return whole(value);
  let total=0;
  for(let current=value,step=0;current<max;current++,step++)total+=(whole(current)-whole(current+1))*(step<discounted?share:1);
  return Math.round(total*100)/100;
}

// The time of one try, which depends only on the mechanic's level (p. 41).
export const jobMinutes=skill=>skill===3?30:60;

export function maintenanceRequirements({skill=-1,difficulty,tools="basic",wounded=false,bonus=0}) {
  finite(skill,"Mechanic level",{min:-1,max:3,integer:true});
  finite(bonus,"Repair roll bonus",{integer:true});
  choice(difficulty,DIFFICULTIES,"service difficulty");choice(tools,Object.keys(TOOLS),"tools");
  const target=TARGETS[skill+1][DIFFICULTIES.indexOf(difficulty)];
  if(target===null)throw new Error("This job cannot be attempted at this mechanic level.");
  return {threshold:target,modifier:TOOLS[tools]-(wounded?2:0)+bonus,minutes:jobMinutes(skill)};
}

export function maintenanceAttempt({dice,...options}) {
  finite(dice,"Two-die roll",{min:2,max:12,integer:true});
  const {threshold,modifier,minutes}=maintenanceRequirements(options),total=dice+modifier;
  return {success:total>=threshold,threshold,total,minutes};
}

// `tankRepair`: whether the world allows Dueltrack (1986), the only book that gives a fuel tank's repair (p. 9).
export function serviceDifficulty({action,type="component",kind="accessory",repairClass="standard",tankRepair=false}) {
  choice(action,["repair","juryRig","salvage","reload"],"service action");
  if(kind==="reservePlant")kind="plant";
  if(kind==="fuelTank"&&action==="repair") {
    if(!tankRepair)throw new Error("The Compendium gives no repair for a fuel tank. Dueltrack (1986) does; the GM can allow it in the system settings.");
    return "easy";
  }
  if(kind==="radarCoat"&&action!=="salvage")throw new Error("A radar coat is gone once it is struck. Buy another for that side.");
  const category=["laser","plant","radio","computer","tire"].includes(kind)?kind:repairClass;
  if(action==="reload")return "trivial";
  if(action==="salvage")return ["magazine","ammunition","tire"].includes(kind)?"trivial":["radio","plant","computer"].includes(category)?"medium":"easy";
  if(["tire","computer"].includes(category))throw new Error("This component cannot be repaired.");
  if(action==="juryRig")return ["rocket","laser"].includes(category)?"veryHard":"hard";
  if(["rocket","laser","radio","plant"].includes(category))return "hard";
  if(kind==="armor"||type==="weapon")return "medium";
  // A weapon link or smart link is mended by putting in a new one: an Easy job (Classic p. 41).
  if(action==="repair"&&isLinkKind(kind))return "easy";
  throw new Error("This component has no supported repair procedure.");
}

// A weapon link or smart link has a single DP, so its repair is always a replacement (Classic p. 41): the whole price of
// a new link, with no saving for the owner's own labor (p. 52 gives that for repairs) and no retrofit charge, since the
// design does not change. `broken`: a link torn off with a jettisoned sidecar is as broken as one at 0 DP.
export function linkReplacement({value,max,cost,broken=false}) {
  finite(value,"Current durability",{min:0,integer:true});finite(max,"Installed durability",{min:1,integer:true});
  if(value>0&&!broken)throw new Error("This link is undamaged.");
  return {value:max,cost:Math.round(finite(cost,"Link price",{min:Number.EPSILON})*100)/100};
}

// `shop`: a shop's repair, which restores every missing point.
export function restoreDurability({value,max,juryRigged=false,action="repair",armor=false,success,shop=false}) {
  finite(value,"Current durability",{min:0,integer:true});finite(max,"Installed durability",{min:1,integer:true});
  choice(action,["repair","juryRig"],"restoration action");
  if(value>max)throw new Error("Current durability exceeds its installed value.");
  if(juryRigged)throw new Error("A jury-rigged component cannot be restored again.");
  if(action==="juryRig"&&value!==0)throw new Error("Jury-rigging requires a destroyed component.");
  if(action==="repair"&&value===0&&!armor)throw new Error("A destroyed component requires replacement or jury-rigging.");
  if(value===max)throw new Error("This component is undamaged.");
  return {value:success?(action==="juryRig"?1:shop?max:Math.min(max,value+(armor?3:1))):value,juryRigged:juryRigged||(success&&action==="juryRig")};
}
