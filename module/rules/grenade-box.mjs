// SPDX-License-Identifier: GPL-3.0-only
// A box of twelve grenades carried as cargo (Classic 2014, p. 34; issue #16). It keeps its full weight and space
// until the last grenade is gone (Sacha, 2026-12-25, #16 3B). The page gives the box no price and no damage points:
// it costs what is in it, and a hit or a fire never decides its fate by itself; the GM is told instead. Pure helpers only.
import {SUPPORTED_LAUNCHER_GRENADES,parseGrenadeRound,validateGrenadeRounds,grenadeRoundsCost} from "./grenade-launcher.mjs";
import {insideCargo,droppedCargo} from "./cargo-racks.mjs";
import {representedOnFoot} from "./pedestrians.mjs";
import {personalFiringVehicles} from "./personal-readiness.mjs";
import {PERSONAL_PRESETS} from "../data/personal-equipment.mjs";
import {grenadeFuseConfig} from "./grenades.mjs";

export const GRENADE_BOX_SOURCE=Object.freeze({publication:"classic-2014",page:34});
export const GRENADE_BOX_KIND="grenadeBox";
export const GRENADE_BOX_SIZE=12;
export const GRENADE_BOX_WEIGHT=50;
export const GRENADE_BOX_SPACES=1;

export const isGrenadeBox=item=>item?.type==="component"&&item.system.kind===GRENADE_BOX_KIND;
export const boxRounds=item=>validateGrenadeRounds([...(item.system.grenadeRounds??[])],GRENADE_BOX_SIZE);
const holding=item=>isGrenadeBox(item)&&(item.system.grenadeRounds??[]).length>0;
// Boxes someone aboard can reach: packed inside the vehicle, not on a rack or in a carrier, and not fallen off.
export const reachableBoxes=items=>items.filter(item=>holding(item)&&insideCargo(item));
export const boxesAboard=items=>items.filter(item=>holding(item)&&item.system.location==="cargo"&&!droppedCargo(item));

// The typed contents: grenade types, each with an optional count in front ("6 smoke", "fragmentation:impact").
export function expandBoxRounds(entries) {
  if(!Array.isArray(entries))throw new Error("List the grenades in the box.");
  const rounds=[];
  for(const entry of entries) {
    const match=/^\s*(?:(\d{1,2})\s+)?(\S+)\s*$/.exec(String(entry));
    if(!match)throw new Error(`Write each grenade as a type with an optional count, such as "6 smoke": ${entry}`);
    const token=parseGrenadeRound(match[2]).token;
    for(let left=match[1]===undefined?1:Number(match[1]);left>0;left--)rounds.push(token);
  }
  if(rounds.length!==GRENADE_BOX_SIZE)throw new Error(`A box holds exactly ${GRENADE_BOX_SIZE} grenades; ${rounds.length} listed.`);
  return rounds;
}
// What the box is with these grenades left in it.
export const boxContents=rounds=>({grenadeRounds:[...rounds],weight:rounds.length?GRENADE_BOX_WEIGHT:0,spaces:rounds.length?GRENADE_BOX_SPACES:0,cost:grenadeRoundsCost(rounds,GRENADE_BOX_SIZE)});
export function grenadeBoxItem(rounds) {
  return {name:`Box of ${GRENADE_BOX_SIZE} grenades`,type:"component",flags:{"ballistic-asphalt":{source:{...GRENADE_BOX_SOURCE}}},
    system:{kind:GRENADE_BOX_KIND,location:"cargo",quantity:1,durability:{value:0,max:0},...boxContents(rounds)}};
}
// The box's grenades without one of this kind.
export function roundsWithout(item,token) {
  const rounds=boxRounds(item),index=rounds.indexOf(parseGrenadeRound(token).token);
  if(index<0)throw new Error("That grenade is no longer in the box.");
  return rounds.toSpliced(index,1);
}
// The hand grenade a box round is once it is out: the ordinary equipment record.
export function boxGrenade(token) {
  const {type,fuse}=parseGrenadeRound(token),preset=structuredClone(Object.values(PERSONAL_PRESETS).find(item=>item.system.kind==="personalGrenade"&&item.system.grenadeType===type));
  const config=grenadeFuseConfig({fuse,baseCost:preset.system.cost});
  Object.assign(preset.system,{grenadeFuse:config.fuse,grenadeDelay:config.delay,cost:config.totalCost});
  return preset;
}
export const roundLabel=token=>{const {type,fuse}=parseGrenadeRound(token);return `${boxGrenade(type).name}${fuse==="impact"?" (impact fuse)":""}`;};
// The distinct grenades in a box, with how many of each. An entry that is no grenade is shown as it is recorded, so
// that a report or a sheet never fails on it; taking from such a box is refused.
export function boxCounts(item) {
  const counts=new Map();for(const token of item.system.grenadeRounds??[])counts.set(token,(counts.get(token)??0)+1);
  return [...counts].map(([token,count])=>{let label=token;try{label=roundLabel(token);}catch{}return {token,count,label};});
}
// The sheet's rows: each box on the vehicle that still holds grenades, or that is empty and can be removed.
const boxNumber=(items,item)=>items.filter(isGrenadeBox).findIndex(other=>other.id===item.id)+1;
const row=(item,items)=>({id:item.id,name:`${item.name}, box ${boxNumber(items,item)}`,left:(item.system.grenadeRounds??[]).length,contents:boxCounts(item).map(({count,label})=>`${count} ${label}`).join(", ")});
export const boxPanel=items=>({boxes:items.filter(isGrenadeBox).map(item=>row(item,items)),types:Object.keys(SUPPORTED_LAUNCHER_GRENADES).join(", ")});
// The vehicles this character is aboard, sidecar seat included. An encounter counts only the vehicles in it.
export function vehiclesAboard(person,state,actors) {
  if(representedOnFoot(person.system,Boolean(state.active)&&state.participants.includes(person.uuid)))return [];
  return personalFiringVehicles(person,state.active?state:{participants:actors.map(actor=>actor.uuid)},actors);
}
// What a character aboard can take: every kind of grenade in every box they can reach.
export const takeRows=vehicles=>vehicles.flatMap(vehicle=>reachableBoxes(vehicle.items.contents).map(item=>({...row(item,vehicle.items.contents),vehicleUuid:vehicle.uuid,vehicle:vehicle.name,rounds:boxCounts(item)})));
// Which boxes a report is about, by their number on the vehicle's sheet and what is left in them: for the GM alone.
export const boxDetails=(items,boxes)=>boxes.map(item=>{const {name,left,contents}=row(item,items);return `${name}: ${left} left (${contents})`;}).join("; ");
// The line that hands a struck or burning box to the GM; nothing about the box is changed.
const ruling="GM: decide what happens; nothing is changed automatically.";
export const struckBoxText=(boxes,place="cargo space")=>boxes.length?`${boxes.length===1?"a box of grenades":`${boxes.length} boxes of grenades`} in the ${place} ${boxes.length===1?"was":"were"} in the way of this damage. ${ruling}`:"";
export const boxSentence=text=>text?` ${text[0].toUpperCase()}${text.slice(1)}`:"";
export const burningBoxText=(name,boxes)=>boxes.length?`${name}: the burning vehicle carries ${boxes.length===1?"a box of grenades":`${boxes.length} boxes of grenades`}. ${ruling}`:"";
