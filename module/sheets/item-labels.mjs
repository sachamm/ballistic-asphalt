// SPDX-License-Identifier: GPL-3.0-only
// View-only context. Item identity and command routing never use these labels.
export function itemActionLabels(items,{noun="Item",fallback="Unnamed item"}={}) {
  const rows=items.map(item=>({id:item.id,name:String(item.name??"").replace(/\s+/g," ").trim()||fallback}));
  if(rows.some(row=>typeof row.id!=="string"||!row.id)||new Set(rows.map(row=>row.id)).size!==rows.length)throw new TypeError("Item labels require unique nonempty identities.");
  const totals=new Map(),seen=new Map();
  for(const row of rows)totals.set(row.name,(totals.get(row.name)??0)+1);
  let labels=rows.map(row=>{
    const index=(seen.get(row.name)??0)+1;seen.set(row.name,index);
    const ordinal=totals.get(row.name)>1?`${noun} ${index} of ${totals.get(row.name)}`:"";
    return {ordinal,label:ordinal?`${row.name} · ${ordinal}`:row.name};
  });
  // Literal names can themselves contain our suffix. Give EVERY row a distinct
  // collection-wide suffix in that case; retain the visible name at the start.
  if(new Set(labels.map(row=>row.label)).size!==rows.length)labels=rows.map((row,index)=>{
    const ordinal=`${noun} ${index+1} of ${rows.length}`;return {ordinal,label:`${row.name} · ${ordinal}`};
  });
  return new Map(rows.map((row,index)=>[row.id,Object.freeze({name:row.name,...labels[index]})]));
}
