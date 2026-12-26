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

// The entries that answer a search: every word typed must be found in the entry's name, kind or type, or in its other
// terms (module/data/also-called.mjs). A word that is some entry's short form, such as RR, finds only the entries with
// a short form that starts that way or with that whole word, so it is not lost among names that contain its letters.
const shortForms=terms=>terms.flatMap(term=>term.split(/[^A-Za-z0-9]+/)).filter(word=>/[A-Z].*[A-Z]/.test(word)).map(word=>word.toLowerCase());
const wholeWords=values=>values.flatMap(value=>String(value??"").replace(/([a-z0-9])([A-Z])/g,"$1 $2").toLowerCase().split(/[^a-z0-9]+/));
export function buyListSearch(entries,query="",termsOf=()=>[]) {
  const words=String(query).trim().toLowerCase().split(/\s+/).filter(Boolean);
  if(!words.length)return entries;
  const rows=entries.map(entry=>{
    const [key,preset]=entry,terms=termsOf(key,preset),own=[preset.name,preset.system.kind,preset.type];
    return {entry,short:shortForms(terms),whole:new Set(wholeWords([...own,...terms])),text:[...own,...terms].join(" ").toLowerCase()};
  });
  const tests=words.map(word=>rows.some(({short})=>short.includes(word))
    ?({short,whole})=>whole.has(word)||short.some(form=>form.startsWith(word)):({text})=>text.includes(word));
  return rows.filter(row=>tests.every(test=>test(row))).map(({entry})=>entry);
}
