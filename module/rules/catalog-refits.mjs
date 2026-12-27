// SPDX-License-Identifier: GPL-3.0-only
// 2035 Catalog pp. 24, 26 and 2036 Update p. 32. The purchased mount's
// extra labor is not part of its value as installed equipment.
import {cellsRefusal,PLANT_BOOSTER_SOURCE} from "./plant-boosters.mjs";
import {patchCandidate,portPatched,PORT_PATCH,PORT_PATCH_SOURCE} from "./port-patch.mjs";
import {accessoryRows} from "./combat-accessories.mjs";
import {MOUNT_BOOK,rotatingGun,storageWeight} from "./vehicle-mounts.mjs";
import {catalogueKey,roundWeapon} from "./mixed-loads.mjs";
import {requireAllowedSource} from "./publications.mjs";
import {SILENCER_SOURCE} from "./silencer.mjs";

const CATALOG="catalog-2035-1985";
const turretSource={publication:CATALOG,page:24};
const camperSource={publication:CATALOG,page:26};
const single=data=>(data.quantity??1)===1&&data.location!=="cargo"&&!data.personal;
const highAngle=item=>item.type==="component"&&item.system.kind==="turret"&&single(item.system)&&!item.system.manned&&!item.system.universal;
const usable=item=>item.system.durability?.value>0;

export function suppressorPrice(data) {
  return ["gun","rotary"].includes(roundWeapon(catalogueKey(data)))?data.cost/2:0;
}
export const suppressedShot=weapon=>weapon?.system?.silencer&&!weapon.system.personal?' Suppressed shot. Sound reaches 1″ and flash reaches ½″.':"";

export function suppressorChange(item,fitted,publications) {
  // A draft can move, group or damage a gun after fitting it. The owner
  // must still be able to undo the fitting, even if its source is now off.
  if(fitted===false&&item?.type==="weapon"&&!item.system.personal&&item.system.silencer)return {silencer:false};
  if(item?.type!=="weapon"||!single(item.system)||!usable(item)||!suppressorPrice(item.system))
    throw new Error("Select one working, installed machine gun or rotary machine gun.");
  if(typeof fitted!=="boolean"||Boolean(item.system.silencer)===fitted)throw new Error("Choose a change to the suppressor.");
  if(fitted)requireAllowedSource("Vehicle suppressor",SILENCER_SOURCE,publications);
  return {silencer:fitted};
}

export function catalogFittings(system,items,publications) {
  const rows=[],later=[],built=system.initialized,refits=built&&publications.has(CATALOG);
  const cab=system.design.cabExtension??0;
  if(cab)rows.push({name:"Extended pickup cab",note:cab+" cargo spaces converted to interior space."});
  if(!built&&system.design.body==="pickup"&&publications.has("catalog-from-hell-1992")) {
    if(cab!==1)rows.push({name:"Pickup cab",job:"cabOne",action:"Convert one cargo space ($1,000, 100 lb)"});
    if(cab!==2)rows.push({name:"Pickup cab",job:"cabTwo",action:"Convert two cargo spaces ($1,500, 250 lb)",note:"Armor costs $24 and weighs 12 lb per point before modifiers."});
  }
  if(cab&&!built)rows.push({name:"Pickup cab",job:"cabStandard",action:"Restore standard cab"});
  if(refits&&system.design.body==="pickup"&&!cab)rows.push({name:"Pickup",job:"fitCamper",action:"Fit camper shell (17 interior, 7 cargo)",note:"Existing armor keeps its damage and takes camper rates for design value."});
  if(system.originalConstruction?.camperShell)rows.push({name:"Camper shell",note:"Enclosed cargo. Camper armor rates apply."});
  if(built&&publications.has(PLANT_BOOSTER_SOURCE.publication)&&!cellsRefusal(system,items))
    later.push({name:"Power plant",job:"fitExtraCells",action:"Add extra power cells (Very Hard)",note:"A quarter of the plant's price and weight, and a tenth of its spaces, for half as many power units again."});
  for(const item of items) {
    const {id,name,system:data}=item;
    if(refits&&highAngle(item)&&usable(item))rows.push({id,name,job:"raiseElevation",action:"Convert to universal mount ($1,500)"});
    if(item.type==="component"&&data.kind==="turret"&&data.universal&&data.location!=="cargo")
      rows.push({name,note:"Universal mount · 90° elevation"});
    if(item.type!=="weapon"||data.personal)continue;
    rows.push(...accessoryRows(item,built,publications.has(MOUNT_BOOK)));
    if(portPatched(data))later.push({id,name,note:"Firing-port cover: other players do not see this port until its first shot.",...(!built?{job:"removePortPatch",action:"Remove firing-port cover"}:{})});
    else if(publications.has(PORT_PATCH_SOURCE.publication)&&patchCandidate(item))later.push({id,name,job:"fitPortPatch",action:`${data.portPatch?"Replace":"Fit"} firing-port cover ($${PORT_PATCH.cost}, ${PORT_PATCH.weight} lb)`,...(data.portPatch?{note:"Its firing-port cover was blown away."}:{})});
    if(data.sponson)rows.push({id,name,note:"In the "+data.mount+" turret (180°).",...(!built?{job:"unmountSide",action:"Return to fixed mount"}:{})});
    else if(!built&&publications.has(MOUNT_BOOK)&&rotatingGun(data))rows.push({id,name,job:"mountSide",action:"Use "+data.mount+" turret",note:"Fit a side or rear turret on the same facing."});
    if(data.protectedAmmo)rows.push({id,name,note:"Military ammunition protection (+2 DP).",...(!built?{job:"unprotectAmmo",action:"Remove protection"}:{})});
    else if(!built&&publications.has(MOUNT_BOOK)&&storageWeight(data)!==null)rows.push({id,name,job:"protectAmmo",action:"Protect ammunition ($300, 1 space)",note:"Military equipment. Adds 2 DP and "+storageWeight(data)+" lb."});
    if(!single(data)&&(built||!data.silencer))continue;
    if(data.silencer)rows.push({id,name,note:suppressedShot(item),...(!built?{job:"removeSuppressor",action:"Remove suppressor"}:{})});
    else if(publications.has(SILENCER_SOURCE.publication)&&usable(item)&&suppressorPrice(data))
      rows.push({id,name,job:"fitSuppressor",action:`Fit suppressor ($${suppressorPrice(data)} parts)`});
  }
  return [...rows,...later];
}

export function catalogRefit(items,system,order,publications,designFor) {
  if(order.job==="fitCamper") {
    requireAllowedSource("Camper shell",camperSource,publications);
    if(system.design.cabExtension)throw new Error("A camper conversion with an extended cab is not supported.");
    if(system.design.body!=="pickup")throw new Error("The camper shell needs a pickup.");
    const design={body:"camper",camperShell:true};
    const after=designFor(items,{design});
    if(after.errors.length)throw new Error(after.errors.join(" "));
    // Change the locked body and armor profile together. Keep all paid
    // points, existing damage, original wheel count and chassis choices.
    const effects={"system.design.body":"camper","system.originalConstruction.body":"camper",
      "system.originalConstruction.camperShell":true,"system.originalArmor.body":"camper"};
    return {label:"Pickup camper shell",effects,patches:[],base:after.camperShellCost,surcharge:0};
  }
  const item=items.find(other=>(other.id??other._id)===order.itemId);
  if(!item||system.service?.replacements?.some(entry=>entry.itemId===order.itemId))throw new Error("Choose an installed item with no replacement pending.");
  let change,label,base,surcharge;
  if(order.job==="raiseElevation") {
    requireAllowedSource("Universal mount",turretSource,publications);
    if(!highAngle(item)||!usable(item))throw new Error("Choose one working, installed, unmanned turret or rocket platform without a universal mount.");
    change={universal:true,cost:item.system.cost+1000};
    label="universal mount";base=1000;surcharge=500;
  } else {
    change=suppressorChange(item,true,publications);
    label="vehicle suppressor";base=suppressorPrice(item.system);surcharge=base*0.1;
  }
  const after=designFor(items.map(other=>other===item?{...item,system:{...item.system,...change}}:other));
  if(after.errors.length)throw new Error(after.errors.join(" "));
  return {label:`${item.name} · ${label}`,patches:[{_id:order.itemId,system:change}],base,surcharge};
}
