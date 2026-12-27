// SPDX-License-Identifier: GPL-3.0-only
// Compendium 1990 p. 85. A weapon cover is independent of a pop-up turret.
import {patchLoad} from "./port-patch.mjs";
export const COVER_SOURCE=Object.freeze({publication:"compendium-2e-1990",page:85});
export const coverFamily=family=>["car","cycle","trike"].includes(family);
export const coverClosed=data=>data?.weaponCover===true&&data.coverClosed===true;
export const COVER_BLOCK="Reveal this weapon before firing it. It can fire from the next turn.";
export const coverMoved=(data,state)=>Boolean(state&&data?.coverTurn===`${state.id}:${state.turn}`);
export function requireOpenCover(data,state) {
  if(coverClosed(data))throw new Error(COVER_BLOCK);
  if(coverMoved(data,state))throw new Error("Concealment changed this turn. Fire next turn.");
}

export function coverCandidate(item) {
  const data=item?.system??item;
  return item?.type==="weapon"&&!data.pintle&&!data.personal&&data.location!=="cargo"&&(data.quantity??1)===1&&data.spaces>0;
}

// Size the cover over the complete assembly. Component armor and a fire
// jacket each occupy one space. Each extra feed occupies one as well.
export function coverQuote(data) {
  const covered=(data.spaces??0)+(data.magazines?.length??0)+Number(data.componentArmor?.max>0)+Number(data.fireInsulated===true);
  return {covered,cost:250*covered,weight:50*covered,space:covered>2?1:0};
}

// What concealment and a cover over the firing port (module/rules/port-patch.mjs) add to the vehicle.
export function installedCover(data) {
  if(data?.location==="cargo")return {cost:0,weight:0,space:0};
  const cover=data?.weaponCover?coverQuote(data):{cost:0,weight:0,space:0},patch=patchLoad(data);
  return {...cover,cost:cover.cost+patch.cost,weight:cover.weight+patch.weight};
}
export const coveredWeaponSpace=data=>(data.spaces??0)+installedCover(data).space;

export function coverChange(item,closed,key) {
  if(!coverCandidate(item)||!item.system.weaponCover)throw new Error("Choose an installed weapon with concealment.");
  const data=item.system;
  if(data.durability?.value<=0)throw new Error("The weapon is destroyed.");
  if(typeof closed!=="boolean"||closed===coverClosed(data))throw new Error("Choose a different concealment position.");
  // Automatic drops use a phase key, unlike other shots.
  if(data.coverTurn===key||data.lastFired===key||data.lastFired?.startsWith(key+":"))throw new Error("This weapon has already acted this turn.");
  return {coverClosed:closed,coverTurn:key,lastTarget:"",sustained:0};
}
