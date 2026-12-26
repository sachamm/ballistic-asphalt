// SPDX-License-Identifier: GPL-3.0-only
// Repairing the armor on parts fitted to a vehicle (issue #592): component armor around a weapon or the power plant
// (Compendium 1990 p. 85), an armored hub's armor (p. 85), a weapon pod's armor (p. 83) and a car-top carrier's armor
// on each of its sides (p. 88). Those pages give no repair of their own, so the armor is patched as any vehicle armor
// is (Classic 2014 pp. 41, 48, 52, in our words): a Medium job restoring up to 3 points a roll, $50 a point times the
// armor's repair multiplier, a third off for the owner's own mechanic.
//
// Readings (2026-12-25, under Sacha's standing instruction to follow our recommendation on edge cases):
// - An armored hub carries the vehicle's armor type (p. 85), so it takes that type's repair multiplier. Component armor,
//   pod armor and carrier armor are priced on their pages as plain armor of their own, so their multiplier is 1.
// - Component armor shared by a linked set of identical weapons (p. 85) is one armor: a repair restores the points on
//   every weapon of the set.
// - A decoy hub carries no armor and a pod torn off the vehicle is not on it, so neither is repaired.
// Targets: "part:<itemId>:component", "part:<itemId>:hub", "part:<itemId>:pod" and "part:<itemId>:carrier:<face>".
// Pure helpers only.
import {ARMOR_REPAIR_MULTIPLIERS} from "./maintenance.mjs";
import {componentArmorFitted,componentArmorLeft,componentArmorShared} from "./component-armor.mjs";
import {HUB_KIND} from "./armored-hubs.mjs";
import {POD_KIND,podWorking} from "./weapon-pods.mjs";
import {CARRIER_FACES,CARRIER_KIND,carrierArmor,carrierArmorMax} from "./car-top-carrier.mjs";

export const PART_ARMOR_KINDS=Object.freeze(["component","hub","pod","carrier"]);
export const isPartArmorTarget=target=>typeof target==="string"&&target.startsWith("part:");
const data=item=>item?.system??item??{};
const idOf=item=>item?.id??item?._id;
const installed=item=>item&&data(item).location!=="cargo";

// The armor on one part, as a repair sees it: {kind, face, resource:{value,max}, multiplier, label, patches(value)}.
// `patches(value)` gives the item updates that set the restored points. Throws a refusal the player can act on.
export function partArmorRepair(items,design,target) {
  const parts=String(target).split(":");
  if(!isPartArmorTarget(target)||parts.length<3)throw new Error("Choose a part's armor.");
  const [,itemId,kind,face]=parts;
  if(!PART_ARMOR_KINDS.includes(kind))throw new Error("Choose a part's armor.");
  const item=items.find(entry=>idOf(entry)===itemId);
  if(!installed(item))throw new Error("Choose a part fitted to the vehicle.");
  const record=data(item),name=item.name??"The part";
  if(kind==="component") {
    const max=componentArmorFitted(record);
    if(!max)throw new Error(`${name} has no component armor.`);
    const set=componentArmorShared(items,item)??[item];
    return {item,kind,resource:{value:componentArmorLeft(record),max},multiplier:1,label:`${name}: component armor`,
      patches:value=>set.map(member=>({_id:idOf(member),"system.componentArmor.value":value}))};
  }
  if(kind==="hub") {
    if(record.kind!==HUB_KIND)throw new Error("Choose an armored hub.");
    if(record.guardFake===true)throw new Error("A decoy hub has no armor to repair; take it off and fit a new one.");
    const max=Number(record.guardArmor?.max)||0;
    if(max<=0)throw new Error(`${name} has no armor.`);
    const multiplier=ARMOR_REPAIR_MULTIPLIERS[record.armorType??design?.armorType??"plastic"];
    if(!multiplier)throw new Error("This armor type has no repair price.");
    return {item,kind,resource:{value:Math.min(max,Number(record.guardArmor?.value)||0),max},multiplier,label:`${name}: armor`,
      patches:value=>[{_id:idOf(item),"system.guardArmor.value":value,"system.durability.value":value>0?1:0}]};
  }
  if(kind==="pod") {
    if(record.kind!==POD_KIND)throw new Error("Choose a weapon pod.");
    if(!podWorking(item))throw new Error(`${name} is off the vehicle; refit it before repairing its armor.`);
    const max=Number(record.guardArmor?.max)||0;
    if(max<=0)throw new Error(`${name} has no armor.`);
    return {item,kind,resource:{value:Math.min(max,Number(record.guardArmor?.value)||0),max},multiplier:1,label:`${name}: armor`,
      patches:value=>[{_id:idOf(item),"system.guardArmor.value":value}]};
  }
  if(record.kind!==CARRIER_KIND||record.onSidecar)throw new Error("Choose a car-top carrier.");
  if(!CARRIER_FACES.includes(face))throw new Error("Choose a side of the car-top carrier.");
  const max=carrierArmorMax(item,face);
  if(max<=0)throw new Error(`${name} has no armor on its ${face}.`);
  return {item,kind,face,resource:{value:Math.min(max,carrierArmor(item,face)),max},multiplier:1,label:`${name}: ${face} armor`,
    patches:value=>[{_id:idOf(item),[`system.carrierArmor.${face}.value`]:value}]};
}

// The part armor the record sheet offers for repair: every fitted part armor with points, one target each. A linked
// set's shared component armor is offered once, on its first weapon.
export function repairablePartArmorTargets(items,design) {
  const targets=[],seen=new Set();
  for(const item of items) {
    if(!installed(item))continue;
    const record=data(item),name=item.name??"Part";
    if(componentArmorFitted(record)&&!seen.has(idOf(item))) {
      for(const member of componentArmorShared(items,item)??[item])seen.add(idOf(member));
      targets.push({value:`part:${idOf(item)}:component`,label:`${name} · component armor`});
    }
    if(record.kind===HUB_KIND&&record.guardFake!==true&&(record.guardArmor?.max??0)>0)targets.push({value:`part:${idOf(item)}:hub`,label:`${name} · hub armor`});
    if(record.kind===POD_KIND&&podWorking(item)&&(record.guardArmor?.max??0)>0)targets.push({value:`part:${idOf(item)}:pod`,label:`${name} · pod armor`});
    if(record.kind===CARRIER_KIND&&!record.onSidecar)for(const face of CARRIER_FACES)if(carrierArmorMax(item,face)>0)targets.push({value:`part:${idOf(item)}:carrier:${face}`,label:`${name} · ${face} armor`});
  }
  return targets;
}
