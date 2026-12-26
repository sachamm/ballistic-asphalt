// SPDX-License-Identifier: GPL-3.0-only
import {ignitionReceiver,ignitionTransmitter,transmitterReady} from "../rules/remote-ignition.mjs";

export function ignitionRows(person,actors,user,tokens=[]) {
  if(person?.type!=="driver"||!person.testUserPermission?.(user,"OWNER"))return [];
  const units=person.items.contents.filter(ignitionTransmitter);
  if(!units.length)return [];
  // Unlinked counters have their own receivers. Never substitute an item on
  // the base actor for one belonging to a particular scene counter.
  const synthetic=tokens.filter(token=>!token.actorLink&&token.actor?.isToken).map(token=>token.actor);
  const receivers=[...actors,...synthetic].filter(vehicle=>vehicle.type==="vehicle"&&vehicle.testUserPermission(user,"OWNER"))
    .flatMap(vehicle=>vehicle.items.contents.filter(ignitionReceiver).map((item,index)=>{
      const broken=item.system.durability.value<=0;
      const name=vehicle.isToken?vehicle.token.name+" (scene counter)":vehicle.name;
      return {uuid:item.uuid,label:name+" · "+item.name+" "+(index+1)+(broken?" (damaged)":""),broken};
    }));
  return units.map((unit,index)=>{
    const key=unit.system.ignitionReceiver,match=receivers.find(row=>row.uuid===key);
    const choices=receivers.filter(row=>!row.broken||row===match).map(row=>({...row,selected:row===match}));
    if(key&&!match)choices.push({uuid:key,label:"Receiver unavailable",selected:true});
    return {id:unit.id,name:unit.name+" "+(index+1),target:match?.label??(key?"Receiver unavailable":"Disconnected"),
      ready:Boolean(match&&!match.broken&&transmitterReady(unit)),choices};
  });
}
