// SPDX-License-Identifier: GPL-3.0-only
// The order of a buy list: weapons before components, hand-to-hand weapons after the others, then by equipment kind,
// price and name. Only the list is sorted; the catalogues, their keys and their values keep their own order.
const text=(a,b)=>a<b?-1:a>b?1:0;
export function buyListOrder(entries,priceOf=preset=>preset.system.cost??0) {
  return entries.map(entry=>{
    const [key,preset]=entry,price=Number(priceOf(preset,key));
    return {entry,key,name:String(preset.name),component:preset.type==="weapon"?0:1,melee:preset.system.personalMelee?1:0,
      kind:String(preset.system.kind??""),price:Number.isFinite(price)?price:0};
  }).sort((a,b)=>a.component-b.component||a.melee-b.melee||text(a.kind,b.kind)||a.price-b.price||text(a.name,b.name)||text(a.key,b.key)).map(({entry})=>entry);
}
