// SPDX-License-Identifier: GPL-3.0-only
import {finite} from "./validation.mjs";

// Classic (2014) p. 59: a portable shop is four separate cases of 2 DP each,
// carried on the vehicle. A field mechanic using it gains +1 (p. 41). With
// cases destroyed or missing, the chance the needed part is on hand equals the
// share of the four cases left; otherwise the shop is no use for that attempt.
export const PORTABLE_SHOP_KIND="portableShopCase";
export const PORTABLE_SHOP_CASES=4;
export const PORTABLE_SHOP_CASE_DP=2;

const shopData=item=>item?.system??item;
const isCase=item=>shopData(item)?.kind===PORTABLE_SHOP_KIND;

// Counts the vehicle's working cases. Cases count whether stowed as cargo or
// fitted in the body, because the page treats them as carried tool cases.
// Persisted records that do not match the catalogue shape are refused rather
// than silently counted, so a hand-edited quantity or DP cannot inflate the
// chance of finding a part.
export function portableShopCases(items) {
  if(!Array.isArray(items))throw new Error("Vehicle equipment must be a list.");
  let intact=0,recorded=0;
  for(const item of items.filter(isCase)) {
    const data=shopData(item);
    if((data.quantity??1)!==1)throw new Error("Record each portable shop case as a separate item.");
    const dp=data.durability;
    if(!dp||dp.max!==PORTABLE_SHOP_CASE_DP||!Number.isInteger(dp.value)||dp.value<0||dp.value>dp.max)throw new Error("A portable shop case has unsupported durability; correct the record first.");
    recorded++;
    if(dp.value>0)intact++;
  }
  if(recorded>PORTABLE_SHOP_CASES)throw new Error(`A portable shop has only ${PORTABLE_SHOP_CASES} cases.`);
  return {intact,recorded,chance:intact*100/PORTABLE_SHOP_CASES};
}

// A complete shop needs no search. Otherwise a percentile die at or below the
// chance finds the part. The die must come from an actual roll.
export const portableShopNeedsSearch=intact=>intact>0&&intact<PORTABLE_SHOP_CASES;

export function portableShopSearch({intact,die=null}) {
  finite(intact,"Working portable shop cases",{min:0,max:PORTABLE_SHOP_CASES,integer:true});
  const chance=intact*100/PORTABLE_SHOP_CASES;
  if(!portableShopNeedsSearch(intact)) {
    if(die!==null)throw new Error("This portable shop needs no part search.");
    return {intact,chance,die:null,available:intact>0};
  }
  finite(die,"Percentile part search",{min:1,max:100,integer:true});
  return {intact,chance,die,available:die<=chance};
}

export function portableShopReport(search) {
  if(!search)return "";
  const roll=search.die===null?"":`, 1d100 ${search.die} against ${search.chance}`;
  return `; portable shop ${search.intact}/${PORTABLE_SHOP_CASES} cases${roll}: ${search.available?"part found, +1":"part missing, carried tools used"}`;
}
