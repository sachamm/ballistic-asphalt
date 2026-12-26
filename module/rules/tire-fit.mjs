// SPDX-License-Identifier: GPL-3.0-only
export const tireSize=body=>["luxury","wagon"].includes(body)?"luxury":["pickup","camper","van"].includes(body)?"pickup":body;
export const carriedTires=stock=>(stock??[]).filter(entry=>entry.system?.kind==="tire"&&entry.carried).map(entry=>({
  name:entry.name??"Spare tire",type:"component",system:{kind:"tire",location:"cargo",spaces:1,weight:entry.system.weight,cost:entry.system.cost}
}));
