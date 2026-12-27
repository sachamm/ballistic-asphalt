// SPDX-License-Identifier: GPL-3.0-only
// Campaign jobs for external fittings (#592). Only positive changes to a
// particular part are billable. Removing a part cannot pay for new armor.
import {FOIL_KIND,foilJob,fittedFoils} from "./oversized-foils.mjs";
import {ARMOR} from "./armor-types.mjs";
import {HUB_KIND,HUB_SOURCE,hubArmor,hubConstruction,hubPositions,installedHubs,isMetalHub} from "./armored-hubs.mjs";
import {DECOY_GUARD} from "./wheelguards.mjs";
import {POD_KIND,POD_SOURCE,POD_SIDES,POD_TOP,POD_MOUNTS,POD_ARMOR_MAX,POD_ARMOR_COST,POD_EJECTOR_COST,
  podConstruction,podWorking,podOn,podWeapons,installedPods,workingPodOn} from "./weapon-pods.mjs";
import {CARRIER_KIND,CARRIER_SOURCE,CARRIER_FACES,CARRIER_SIZES,carrierCargo,carrierArmorMax,fittedCarrier} from "./car-top-carrier.mjs";
import {isTurretMount} from "./turrets.mjs";
import {vehicleFamily} from "./vehicles.mjs";
import {installationProcedure} from "./purchases.mjs";
import {requireAllowedSource} from "./publications.mjs";
import {choice,finite} from "./validation.mjs";

const id=item=>item.id??item._id;
const money=n=>Math.round(n*100)/100;
const increase=(now,was=0)=>Math.max(0,now-was);
const layer=(max,old)=>({max,value:Math.min(max,(old?.value??0)+increase(max,old?.max))});
const hubs=items=>installedHubs(items).filter(item=>!item.system.onSidecar);
const slot=data=>{
  if(data.kind===FOIL_KIND)return [data.kind,data.foilNumber,data.foilArmor.max];
  if(data.kind===HUB_KIND)return [data.kind,data.guardCorner,Boolean(data.guardFake),...(isMetalHub(data)?["metal",data.guardMetal.max]:[data.armorType,data.guardArmor.max])];
  if(data.kind===POD_KIND)return [data.kind,data.mount,data.capacity,Boolean(data.rocketOnly),Boolean(data.ejector),data.guardArmor?.max??0];
  return [data.kind,data.capacity,...CARRIER_FACES.map(face=>carrierArmorMax(data,face))];
};
// Use positions and the installed specification, never wear or generated ids.
export function externalSlots(items) {
  return [...fittedFoils(items),...hubs(items),...installedPods(items),fittedCarrier(items)].filter(Boolean).map(item=>JSON.stringify(slot(item.system)));
}

function fitting(old,name,system,source) {
  const flags={"ballistic-asphalt":{source:{...source}}};
  return old?{_id:id(old),name,flags,system}:{name,type:"component",flags,system:{
    location:"equipment",weight:0,cost:0,spaces:0,quantity:1,durability:{value:1,max:1},...system}};
}

function hubJob(items,design,order,job) {
  const corner=choice(order.corner,hubPositions(design),"wheel position"),decoy=order.decoy===true,metal=!decoy&&order.metal===true;
  const points=decoy?1:finite(order.points,"Hub armor points",{min:0,integer:true});
  const find=position=>hubs(items).find(hub=>hub.system.guardCorner===position);
  // A cycle needs both sides. Buy a matching pair initially, then adjust each independently.
  const cycle=vehicleFamily(design.body)==="cycle";
  const pair=cycle?hubPositions(design).filter(position=>position.split("-")[0]===corner.split("-")[0]):[corner];
  const positions=cycle&&(!points||!pair.some(find))?pair:[corner];
  job.label=positions.length===2?`Cycle hubs on the ${corner.split("-")[0]} wheel`:`Wheel hub · ${corner}`;
  for(const position of positions) {
    const old=find(position),prior=old?.system;
    if(!points){if(old)job.remove(old);continue;}
    // Plastic changed for metal, or the reverse, is a new hub and whole.
    const kept=prior&&Boolean(prior.guardFake)===decoy&&isMetalHub(prior)===metal&&(!decoy||prior.guardArmor.value>0);
    if(kept&&hubArmor(prior).max===points)continue;
    const source=decoy?DECOY_GUARD.source:HUB_SOURCE;
    const fresh=layer(points,kept?hubArmor(prior):null),none={value:0,max:0};
    const data={kind:HUB_KIND,guardCorner:position,armorType:design.armorType,guardConfigured:true,guardFake:decoy,
      guardArmor:metal?none:fresh,...(metal||prior&&isMetalHub(prior)?{guardMetal:metal?fresh:none}:{}),durability:{value:fresh.value?1:0,max:1}};
    const price=value=>hubConstruction(design,value,ARMOR[design.armorType]).cost;
    const name=`${decoy?"Decoy":metal?"Metal":"Armored"} hub (${position})`;
    job.fit(fitting(old,name,data,source),increase(price(data),kept?price(prior):0),source);
  }
}

function podJob(items,order,job) {
  const top=choice(order.mount??"sides",["sides",POD_TOP],"pod position")===POD_TOP;
  const capacity=finite(order.size,"Pod size",{min:0,max:4,integer:true});
  job.label=top?"Top weapon pod":"Side weapon pods";
  for(const mount of top?[POD_TOP]:POD_SIDES) {
    const old=podOn(items,mount);
    if(!capacity) {
      if(!old)continue;
      job.remove(old);
      for(const gun of podWeapons(items,mount))job.move(gun,{podSide:""});
      continue;
    }
    const prior=old&&podWorking(old)?old.system:null;
    const points=finite(order.armor??0,"Pod armor points",{min:0,max:POD_ARMOR_MAX,integer:true});
    const rocketOnly=order.rocketOnly===true,ejector=order.ejection===true;
    if(prior&&prior.capacity===capacity&&Boolean(prior.rocketOnly)===rocketOnly&&Boolean(prior.ejector)===ejector&&(prior.guardArmor?.max??0)===points)continue;
    const data={kind:POD_KIND,mount,capacity,rocketOnly,ejector,guardArmor:layer(points,prior?.guardArmor)};
    if(old&&!prior)data.durability={value:Math.max(1,old.system.durability?.max??1)};
    const shell=value=>podConstruction({...value,ejector:false,guardArmor:{max:0}}).cost;
    const price=increase(shell(data),prior?shell(prior):0)+increase(points,prior?.guardArmor?.max)*POD_ARMOR_COST
      +(ejector&&!prior?.ejector?POD_EJECTOR_COST:0);
    job.fit(fitting(old,`${rocketOnly?"Rocket":"Weapon"} pod (${mount})`,data,POD_SOURCE),price,POD_SOURCE);
  }
}

function carrierJob(items,order,job) {
  const old=fittedCarrier(items),capacity=choice(order.size,[0,2,4,6],"carrier size");
  job.label="Car-top carrier";
  if(!capacity) {
    if(!old)return;
    job.remove(old);
    for(const cargo of carrierCargo(items))job.move(cargo,{inCarrier:false});
    return;
  }
  const size=CARRIER_SIZES[capacity],prior=CARRIER_SIZES[old?.system.capacity];
  let price=increase(size.cost,prior?.cost);
  const carrierArmor={};
  for(const face of CARRIER_FACES) {
    const points=finite(order.armor?.[face]??0,"Carrier armor",{min:0,max:999,integer:true});
    const previous=old?.system.carrierArmor?.[face];
    carrierArmor[face]=layer(points,previous);
    const retained=Math.min(points,previous?.max??0);
    price+=(points-retained)*size.armorCost+retained*increase(size.armorCost,prior?.armorCost);
  }
  const data={kind:CARRIER_KIND,capacity,carrierArmor};
  if(old&&JSON.stringify(slot(old.system))===JSON.stringify(slot(data)))return;
  job.fit(fitting(old,`Car-top carrier (${capacity} spaces)`,data,CARRIER_SOURCE),price,CARRIER_SOURCE);
}

function moveWeapon(items,order,job) {
  const item=items.find(entry=>id(entry)===order.itemId),side=choice(order.side,["",...POD_MOUNTS],"pod position");
  if(item?.type!=="weapon"||item.system.location==="cargo"||item.system.onSidecar||item.system.personal||isTurretMount(item.system.mount))
    throw new Error("Choose an installed vehicle weapon outside a turret.");
  if((item.system.podSide??"")===side)return;
  if(side&&!workingPodOn(items,side))throw new Error("Fit a working pod there first.");
  job.label=`${item.name} · ${side?side+" pod":"inside the vehicle"}`;
  job.move(item,{podSide:side});
}

// A removal uses the same proposal for the construction check and the final
// Item list. A pod's weapons or a carrier's cargo move inside in that write.
export function fittedItems(items,patches,removed) {
  const kept=items.filter(item=>!removed.includes(id(item))).map(item=>{
    const patch=patches.find(change=>change._id===id(item));
    return patch?{...item,...patch,system:{...item.system,...patch.system}}:item;
  });
  return [...kept,...patches.filter(change=>!change._id)];
}

export const externalOrder=order=>["configureAirfoils","configureWheelHub","configureWeaponPods","configureCarrier","podWeapon"].includes(order.job);
export function externalRefitPlan(items,system,order,publications,designFor,original) {
  const patches=[],removed=[];
  let base=0,extra=0;
  const job={
    remove(item){removed.push(id(item));},
    move(item,changes){patches.push({_id:id(item),system:changes});},
    fit(patch,price,source){
      requireAllowedSource(patch.name,source,publications);
      patches.push(patch);
      base+=price;
      if(!original.external.includes(JSON.stringify(slot(patch.system))))extra+=price;
    }
  };
  if(order.job==="configureAirfoils")foilJob(items,system.design,order,job);
  else if(order.job==="configureWheelHub")hubJob(items,system.design,order,job);
  else if(order.job==="configureWeaponPods")podJob(items,order,job);
  else if(order.job==="configureCarrier")carrierJob(items,order,job);
  else moveWeapon(items,order,job);
  if(!removed.length&&!patches.length)throw new Error("The fitting is already set that way.");
  if(system.service?.replacements?.some(entry=>removed.includes(entry.itemId)||patches.some(patch=>patch._id&&patch._id===entry.itemId)))
    throw new Error("Finish the pending launcher installation first.");
  const proposed=fittedItems(items,patches,removed);
  const after=designFor(proposed);
  if(!after.valid) {
    const before=designFor(items);
    const faults=after.errors.filter(error=>!removed.length||!before.errors.includes(error));
    if(faults.length||after.usedSpaces>before.usedSpaces||after.cargoUsed>before.cargoUsed)throw new Error((faults.length?faults:after.errors).join(" "));
  }
  const target=order.job==="podWeapon"?items.find(entry=>id(entry)===order.itemId)
    :{type:"component",system:{kind:order.job==="configureAirfoils"?FOIL_KIND:order.job==="configureWheelHub"?"armor":order.job==="configureCarrier"?CARRIER_KIND:POD_KIND}};
  const {difficulty}=installationProcedure(target),surcharge=money(extra*0.1);
  return {patches,removed,label:job.label,base:money(base),surcharge,total:money(base+surcharge),difficulty,original};
}
