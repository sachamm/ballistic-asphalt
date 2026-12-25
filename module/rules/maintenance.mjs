// SPDX-License-Identifier: GPL-3.0-only
import {choice, finite} from "./validation.mjs";

// Dedicated repair procedure, Classic (2014), p. 41. Rows run from untrained to +3.
const TARGETS = [[2,11,null,null,null],[1,9,11,12,null],[1,7,9,11,14],[1,5,7,9,11],[1,3,5,7,11]];
const DIFFICULTIES = ["trivial","easy","medium","hard","veryHard"];
const TOOLS = {improvised:-2,mini:-1,basic:0,portable:1,garage:2};
// Classic p. 48 repair multipliers differ from construction prices.
export const ARMOR_REPAIR_MULTIPLIERS={plastic:1,fireproof:2,reflective:2,reflectiveFireproof:4};

export function repairPartsCost({value,max,armor=false,armorMultiplier=1,originalCost=0}) {
  finite(value,"Current durability",{min:0,integer:true});finite(max,"Installed durability",{min:1,integer:true});
  finite(originalCost,"Original component price",{min:0});finite(armorMultiplier,"Armor price multiplier",{min:Number.EPSILON});
  if(value>max)throw new Error("Current durability exceeds its installed value.");
  if(!armor&&originalCost===0)throw new Error("Record the original component price before repairing it.");
  const missing=max-value,restored=Math.min(missing,armor?3:1);
  const quote=damage=>Math.round((armor?damage*50*armorMultiplier:(damage?2*damage-1:0)*originalCost/10)*2/3*100);
  return {restored,cost:(quote(missing)-quote(missing-restored))/100};
}

export function maintenanceRequirements({skill=-1,difficulty,tools="basic",wounded=false}) {
  finite(skill,"Mechanic level",{min:-1,max:3,integer:true});
  choice(difficulty,DIFFICULTIES,"service difficulty");choice(tools,Object.keys(TOOLS),"tools");
  const target=TARGETS[skill+1][DIFFICULTIES.indexOf(difficulty)];
  if(target===null)throw new Error("This job cannot be attempted at this mechanic level.");
  return {threshold:target,modifier:TOOLS[tools]-(wounded?2:0),minutes:skill===3?30:60};
}

export function maintenanceAttempt({dice,...options}) {
  finite(dice,"Two-die roll",{min:2,max:12,integer:true});
  const {threshold,modifier,minutes}=maintenanceRequirements(options),total=dice+modifier;
  return {success:total>=threshold,threshold,total,minutes};
}

// `tankRepair`: whether the world allows Dueltrack (1986), the only book that gives a fuel tank's repair (p. 9).
export function serviceDifficulty({action,type="component",kind="accessory",repairClass="standard",tankRepair=false}) {
  choice(action,["repair","juryRig","salvage","reload"],"service action");
  if(kind==="fuelTank"&&action==="repair") {
    if(!tankRepair)throw new Error("The Compendium gives no repair for a fuel tank. Dueltrack (1986) does; the GM can allow it in the system settings.");
    return "easy";
  }
  const category=["laser","plant","radio","computer","tire"].includes(kind)?kind:repairClass;
  if(action==="reload")return "trivial";
  if(action==="salvage")return ["magazine","ammunition","tire"].includes(kind)?"trivial":["radio","plant","computer"].includes(category)?"medium":"easy";
  if(["tire","computer"].includes(category))throw new Error("This component cannot be repaired.");
  if(action==="juryRig")return ["rocket","laser"].includes(category)?"veryHard":"hard";
  if(["rocket","laser","radio","plant"].includes(category))return "hard";
  if(kind==="armor"||type==="weapon")return "medium";
  throw new Error("This component has no supported repair procedure.");
}

export function restoreDurability({value,max,juryRigged=false,action="repair",armor=false,success}) {
  finite(value,"Current durability",{min:0,integer:true});finite(max,"Installed durability",{min:1,integer:true});
  choice(action,["repair","juryRig"],"restoration action");
  if(value>max)throw new Error("Current durability exceeds its installed value.");
  if(juryRigged)throw new Error("A jury-rigged component cannot be restored again.");
  if(action==="juryRig"&&value!==0)throw new Error("Jury-rigging requires a destroyed component.");
  if(action==="repair"&&value===0&&!armor)throw new Error("A destroyed component requires replacement or jury-rigging.");
  if(value===max)throw new Error("This component is undamaged.");
  return {value:success?(action==="juryRig"?1:Math.min(max,value+(armor?3:1))):value,juryRigged:juryRigged||(success&&action==="juryRig")};
}
