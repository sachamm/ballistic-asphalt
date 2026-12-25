// SPDX-License-Identifier: GPL-3.0-only
import {choice} from "./validation.mjs";
export const PORTABLE_KIT_CHANGE_PHASES=10;
export const portableKitItem=item=>Boolean(item?.system?.personal&&item.system.kind==="personalPortableMedikit");
export const portableKitBulk=mode=>choice(mode,["carried","worn"],"kit mode")==="worn"?3:5;
// Compendium 1990 p. 47: a field radio is worn like a backpack, and a hit on its wearer strikes it first on a 1,
// exactly as with the worn medical kit. Both are back units, and a person wears one of them at a time. The radio's
// bulk is 3 GE worn or carried.
export const FIELD_RADIO_BULK=3;
export const fieldRadioItem=item=>Boolean(item?.system?.personal&&item.system.kind==="personalFieldRadio");
export const backUnitItem=item=>portableKitItem(item)||fieldRadioItem(item);
export const backUnitBulk=(item,mode)=>fieldRadioItem(item)?(choice(mode,["carried","worn"],"field radio mode"),FIELD_RADIO_BULK):portableKitBulk(mode);
const noun=item=>fieldRadioItem(item)?"field radio":"portable medical kit";
const ONE_WORN="This profile permits one worn portable medical kit.",ONE_BACK_UNIT="Only one of a portable medical kit and a field radio can be worn on the back at a time.";
// The worn, undestroyed back unit that a hit may strike first.
export const wornPortableKit=person=>person.items.find(item=>backUnitItem(item)&&item.system.wearMode==="worn"&&item.system.durability.value>0);
export function validatePortableKits(items) {
  let wornKits=0,wornRadios=0;
  for(const unit of items.filter(backUnitItem)) {
    const mode=choice(unit.system.wearMode??"carried",["carried","worn"],fieldRadioItem(unit)?"field radio mode":"kit mode");
    if((unit.system.quantity??1)!==1)throw new Error(fieldRadioItem(unit)?"Track field radios as individual equipment records.":"Track portable medical kits as individual equipment records.");
    if(mode==="worn"){if(fieldRadioItem(unit))wornRadios+=1;else wornKits+=1;}
  }
  if(wornKits>1)throw new Error(ONE_WORN);
  if(wornRadios>1)throw new Error("This profile permits one worn field radio.");
  if(wornKits&&wornRadios)throw new Error(ONE_BACK_UNIT);
}
export function portableKitChange(items,kitId,mode) {
  const kit=items.find(item=>item.id===kitId);
  if(!backUnitItem(kit)){portableKitBulk(mode);throw new Error("Choose an available individual portable medical kit.");}
  const ge=backUnitBulk(kit,mode);
  if(mode==="worn"&&kit.system.durability.value<=0||(kit.system.quantity??1)!==1)throw new Error(`Choose an available individual ${noun(kit)}.`);
  const previous=kit.system.wearMode??"carried";
  if(previous===mode)throw new Error(fieldRadioItem(kit)?"This field radio is already in that mode.":"This kit is already in that mode.");
  if(mode==="worn") {
    const other=items.find(item=>item.id!==kit.id&&backUnitItem(item)&&item.system.wearMode==="worn");
    if(other)throw new Error(fieldRadioItem(other)!==fieldRadioItem(kit)?ONE_BACK_UNIT:fieldRadioItem(kit)?"This profile permits one worn field radio.":ONE_WORN);
  }
  const proposed=items.map(item=>item.id===kit.id?{id:item.id,type:item.type,system:{...item.system,wearMode:mode,ge}}:item);
  validatePortableKits(proposed);
  return {kit,mode,ge,previous,phases:PORTABLE_KIT_CHANGE_PHASES,proposed};
}
