// SPDX-License-Identifier: GPL-3.0-only
// The surge protector (Compendium, second edition, 1990, p. 92; issue #27): $250, no weight or space. When the power
// plant is destroyed, the parts that would be lost with it are cut off from it and saved. They do not work without
// power, and need no replacing. p. 88: with a protector, a hit on the power plant does not scramble computer gunner
// software. Our readings are in docs/rules-sources.md. Pure rules.
export const SURGE_KIND="surgeProtector";
export const SURGE_SOURCE=Object.freeze({publication:"compendium-2e-1990",page:92});
const dataOf=item=>item?.system??item;
const idOf=item=>item.id??item._id;
// Fitted and working: not packed as cargo, not destroyed.
export const surgeProtected=items=>items.some(item=>dataOf(item).kind===SURGE_KIND&&dataOf(item).location!=="cargo"&&(dataOf(item).durability?.value??1)>0);
// Whether a protector is working at the moment one hit damages the power plant. `changes` lists the hit's item
// changes in the order it reached them ({id,durability}: the DP each is left with). A protector the hit destroyed
// before it reached the plant no longer protects; one it destroys after still did.
export function surgeProtectedAtHit(items,changes,isPlant=item=>dataOf(item).kind==="plant") {
  const left=new Map();
  for(const change of changes) {
    const item=items.find(entry=>idOf(entry)===change.id);
    if(item&&isPlant(item)&&change.durability<dataOf(item).durability.value)break;
    left.set(change.id,change.durability);
  }
  return items.some(item=>dataOf(item).kind===SURGE_KIND&&dataOf(item).location!=="cargo"&&(left.get(idOf(item))??dataOf(item).durability?.value??1)>0);
}
// A part saved by the protector: without power (its DP read 0), with the DP it had kept in `surgeHeld`.
export const surgeHeld=item=>(dataOf(item).surgeHeld??0)>0&&(dataOf(item).durability?.value??0)<=0&&dataOf(item).location!=="cargo";
// The item updates for parts lost with the power plant (`ids`, from dependentDestructions' plant part). With a
// working protector each keeps the DP it had, to come back with the power.
export function surgeLosses(items,ids) {
  const saved=surgeProtected(items);
  return items.filter(item=>ids.includes(idOf(item))).map(item=>({_id:idOf(item),"system.durability.value":0,...(saved?{"system.surgeHeld":dataOf(item).durability.value}:(dataOf(item).surgeHeld??0)>0?{"system.surgeHeld":0}:{})}));
}
// The item updates that give saved parts their DP back once a fitted power plant works again. A saved part repaired
// in the meantime only loses its mark.
// A saved part packed as cargo is no longer wired in: its mark is dropped and it stays at the DP it shows.
export function surgeRestorations(items) {
  const fitted=items.filter(item=>dataOf(item).location!=="cargo");
  const packed=items.filter(item=>dataOf(item).location==="cargo"&&(dataOf(item).surgeHeld??0)>0).map(item=>({_id:idOf(item),"system.surgeHeld":0}));
  if(!fitted.some(item=>dataOf(item).kind==="plant"&&(dataOf(item).durability?.value??0)>0))return packed;
  return [...packed,...fitted.filter(item=>(dataOf(item).surgeHeld??0)>0).map(item=>({_id:idOf(item),"system.surgeHeld":0,...(dataOf(item).durability.value<=0?{"system.durability.value":Math.min(dataOf(item).surgeHeld,dataOf(item).durability.max??dataOf(item).surgeHeld)}:{})}))];
}
