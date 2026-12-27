// SPDX-License-Identifier: GPL-3.0-only
import {choice} from "./validation.mjs";
import {CLASSIC_RULESET,phasesPerTurn} from "./ruleset.mjs";
export const PORTABLE_KIT_CHANGE_PHASES=10;
export const portableKitChangePhases=({ruleset=CLASSIC_RULESET}={})=>2*phasesPerTurn(ruleset);
export const portableKitItem=item=>Boolean(item?.system?.personal&&item.system.kind==="personalPortableMedikit");
export const portableKitBulk=mode=>choice(mode,["carried","worn"],"kit mode")==="worn"?3:5;
// Compendium 1990 p. 47: a field radio is worn like a backpack, and a hit on its wearer strikes it first on a 1,
// exactly as with the worn medical kit. Both are back units, and a person wears one of them at a time. The radio's
// bulk is 3 GE worn or carried.
export const FIELD_RADIO_BULK=3;
export const fieldRadioItem=item=>Boolean(item?.system?.personal&&item.system.kind==="personalFieldRadio");
export const backUnitItem=item=>portableKitItem(item)||fieldRadioItem(item);
// Uncle Albert's 2035 Catalog (1985) p. 33: the tripod laser's battery can be worn as a backpack. A hit on its wearer
// strikes it on a 1 or 2, and a struck battery catches fire on a 1. Alight, it does its wearer 1 damage each turn it
// is on. It is put on and taken off with the tripod position command (rules/personal-tripods.mjs).
export const PACK_BATTERY=Object.freeze({strikeOn:2,fireOn:1,burn:1});
export const packBatteryItem=item=>Boolean(item?.system?.personal&&item.system.kind==="tripodBattery");
export const wornPackBattery=person=>person.items.find(item=>packBatteryItem(item)&&item.system.wearMode==="worn");
// The highest roll of the die on which a hit strikes this worn back unit first.
export const backUnitStrikeOn=item=>packBatteryItem(item)?PACK_BATTERY.strikeOn:1;
// A destroyed battery still on the back can be taken off (to the hands or the ground), though no other destroyed
// tripod gear can be moved.
export const takingOffBattery=(item,mode)=>packBatteryItem(item)&&item.system.wearMode==="worn"&&mode!=="worn";
// The fire checks a battery has waiting for this turn's end. Checks counted in another turn or encounter are stale.
// Moving a battery between the hands and the back touches nothing on the ground, so someone aboard a vehicle can do
// it during an encounter. Setting it down or picking it up is done on foot.
export const batteryBackSwap=(item,mode)=>packBatteryItem(item)&&["worn","carried"].includes(item.system.wearMode??"carried")&&["worn","carried"].includes(mode);
export const batteryFireChecks=(item,turn)=>item.system.fireTurn===turn?item.system.fireChecks??0:0;
export const batteryIgnites=die=>{if(!Number.isSafeInteger(die)||die<1||die>6)throw new Error("Battery fire die must be 1 to 6.");return die<=PACK_BATTERY.fireOn;};
export const backUnitBulk=(item,mode)=>fieldRadioItem(item)?(choice(mode,["carried","worn"],"field radio mode"),FIELD_RADIO_BULK):portableKitBulk(mode);
const noun=item=>fieldRadioItem(item)?"field radio":"portable medical kit";
const ONE_BACK="Only one of a portable medical kit, a field radio and a tripod battery can be worn on the back at a time.";
const ONE_WORN="This profile permits one worn portable medical kit.",ONE_BACK_UNIT="Only one of a portable medical kit and a field radio can be worn on the back at a time.";
// The worn, undestroyed back unit that a hit may strike first.
export const wornPortableKit=person=>person.items.find(item=>(backUnitItem(item)||packBatteryItem(item))&&item.system.wearMode==="worn"&&item.system.durability.value>0);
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
  const wornBatteries=items.filter(item=>packBatteryItem(item)&&item.system.wearMode==="worn").length;
  if(wornBatteries>1)throw new Error("Only one tripod battery can be worn on the back.");
  if(wornBatteries&&(wornKits||wornRadios))throw new Error(ONE_BACK);
}
export function portableKitChange(items,kitId,mode,{ruleset=CLASSIC_RULESET}={}) {
  const kit=items.find(item=>item.id===kitId);
  if(!backUnitItem(kit)){portableKitBulk(mode);throw new Error("Choose an available individual portable medical kit.");}
  const ge=backUnitBulk(kit,mode);
  if(mode==="worn"&&kit.system.durability.value<=0||(kit.system.quantity??1)!==1)throw new Error(`Choose an available individual ${noun(kit)}.`);
  const previous=kit.system.wearMode??"carried";
  if(previous===mode)throw new Error(fieldRadioItem(kit)?"This field radio is already in that mode.":"This kit is already in that mode.");
  if(mode==="worn") {
    const other=items.find(item=>item.id!==kit.id&&backUnitItem(item)&&item.system.wearMode==="worn");
    if(items.some(item=>packBatteryItem(item)&&item.system.wearMode==="worn"))throw new Error(ONE_BACK);
    if(other)throw new Error(fieldRadioItem(other)!==fieldRadioItem(kit)?ONE_BACK_UNIT:fieldRadioItem(kit)?"This profile permits one worn field radio.":ONE_WORN);
  }
  const proposed=items.map(item=>item.id===kit.id?{id:item.id,type:item.type,system:{...item.system,wearMode:mode,ge}}:item);
  validatePortableKits(proposed);
  return {kit,mode,ge,previous,phases:portableKitChangePhases({ruleset}),proposed};
}
