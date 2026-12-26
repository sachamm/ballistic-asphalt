// SPDX-License-Identifier: GPL-3.0-only
import {ignitionReceiver,ignitionTransmitter} from "../rules/remote-ignition.mjs";

export function ignitionRows(person,actors,user) {
  if(person?.type!=="driver"||!person.testUserPermission?.(user,"OWNER"))return [];
  const units=person.items.contents.filter(ignitionTransmitter);
  if(!units.length)return [];
  const receivers=actors.filter(vehicle=>vehicle.type==="vehicle"&&vehicle.testUserPermission(user,"OWNER"))
    .flatMap(vehicle=>vehicle.items.contents.filter(ignitionReceiver).map((item,index)=>({
      uuid:item.uuid,label:vehicle.name+" · "+item.name+" "+(index+1),broken:item.system.durability.value<=0
    })));
  return units.map((unit,index)=>{
    const key=unit.system.ignitionReceiver,match=receivers.find(row=>row.uuid===key);
    return {id:unit.id,name:unit.name+" "+(index+1),target:match?.label??(key?"Receiver unavailable":"Disconnected"),
      ready:Boolean(match&&!match.broken&&unit.system.durability.value>0&&!unit.system.storedIn),
      choices:receivers.filter(row=>!row.broken).map(row=>({...row,selected:row.uuid===key}))};
  });
}
