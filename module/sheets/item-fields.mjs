// SPDX-License-Identifier: GPL-3.0-only
// One field inventory for legacy records and the dedicated Item sheets.
import {hubArmor,hubPositions,installedHubs,isMetalHub,HUB_KIND} from "../rules/armored-hubs.mjs";
import {ATAD,atadConnected,IFF_KIND,iffPassword} from "../rules/automatic-targeting.mjs";
import {RACK_BODIES,rackLoadRefusal} from "../rules/cargo-racks.mjs";
import {carrierLoadRefusal} from "../rules/car-top-carrier.mjs";
import {COMPONENT_ARMOR_MAX,componentArmorFits,componentArmorFitted,componentArmorSet} from "../rules/component-armor.mjs";
import {distanceRows} from "../rules/distance-rockets.mjs";
import {fireInsulated,fireInsulationFits} from "../rules/fire-insulation.mjs";
import {SUPPORTED_LAUNCHER_GRENADES,loadGrenadeFeed} from "../rules/grenade-launcher.mjs";
import {canGuide,canBeGuided,guidedRocket,guidingLaser} from "../rules/laser-guidance.mjs";
import {loadableRounds,roundName,parseRounds,loadRoundFeed} from "../rules/mixed-loads.mjs";
import {canSeekRadar,seekingRocket} from "../rules/radar-seeking.mjs";
import {booster,boosterMounts,rocketDesign} from "../rules/rocket-boosters.mjs";
import {vehicleFamily,wheelPositions} from "../rules/vehicles.mjs";
import {coverCandidate,coverFamily} from "../rules/weapon-covers.mjs";
import {POD_KIND,POD_TOP,POD_MOUNTS,POD_ARMOR_MAX} from "../rules/weapon-pods.mjs";
import {STATUS_KINDS} from "../rules/equipment.mjs";

export const resourceRows = path => [
  [`${path}.value`, "BA.Current", "number", 0, 1],
  [`${path}.max`, "BA.Maximum", "number", 0, 1]
];
const equipmentGroups = [
  { label: "BA.Construction", rows: [
    ["weight", "BA.Weight", "number", 0, "any"],
    ["cost", "BA.Cost", "number", 0, "any"],
    ["spaces", "BA.Spaces", "number", 0, "any"],
    ["quantity", "BA.Item.Field.quantity", "number", 1, 1],
    ["mount", "BA.Item.Legacy.mount", "text"],
    ["location", "BA.Item.Legacy.location", "text"],
    ["kind", "BA.Item.Field.kind", "text"],
    ["repairClass", "BA.Item.Legacy.repairClass", "text"],
    ["capacity", "BA.Item.Field.capacity", "number", 0, 1]
  ] },
  { label: "BA.Durability", rows: resourceRows("durability") }
];
export const itemGroups = {
  weapon: [
    ...equipmentGroups,
    { label: "BA.Weapon", rows: [
      ["damage", "BA.Damage", "text"], ["toHit","BA.Item.Field.toHit","number",2,1],
      ["maxRange","BA.Item.Field.maxRange","number",0,"any"],
      ["ammoCost","BA.Item.Field.ammoCost","number",0,"any"],
      ["ammoWeight","BA.Item.Field.ammoWeight","number",0,"any"],
      ["energyCost","BA.Item.Field.energyCost","number",0,1],
      ["shotDraw","BA.Item.Field.shotDraw","number",0,0.5],
      ["burstRadius","BA.Item.Field.burstRadius","number",0,"any"],
      ["rockets","BA.Item.Field.rockets","number",0,1],
      ["fireModifier","BA.Item.Field.fireModifier","number",0,0.5],
      ["burnDuration","BA.Item.Field.burnDuration","number",0,1],
      ["fireproofLess","BA.Item.Field.fireproofLess","number",0,1],
      ["metalLossFrom","BA.Item.Field.metalLossFrom","number",0,1],
      ["link","BA.Item.Field.link","text"]
    ] },
    { label: "BA.Ammunition", rows: resourceRows("ammunition") }
  ],
  component: equipmentGroups
};

export function personalItemGroups(document) {
  const data=document.system,armor=data.kind==="personalArmor",suit=data.kind==="personalFireSuit",pack=["personalPowerPack","tripodBattery"].includes(data.kind),uses=["personalExtinguisher","personalGrenade"].includes(data.kind),gear=document.type!=="weapon"&&!["personalClip","personalShell"].includes(data.kind);
  const resourceLabel=armor?"BA.Item.Field.bodyArmor":suit?"BA.Item.Field.fireSuitExposure":data.personalBeam?"BA.Item.Field.internalLaserShots":pack?(data.kind==="tripodBattery"?"BA.Item.Field.batteryCharge":"BA.Item.Field.sharedPackCharge"):uses?(data.kind==="personalGrenade"?"BA.Item.Field.unusedGrenade":"BA.Item.Field.extinguisherUses"):gear?"BA.Item.Field.gearCondition":"BA.Ammunition";
  const resourcePath=armor?"durability":data.personalBeam?"personalPower":pack?"power":uses?"charges":gear?"durability":"ammunition";
  return [{label:"BA.Item.Field.personalEquipment",rows:[["cost",document.type==="weapon"?"BA.Item.Field.unloadedPrice":"BA.Item.Field.equipmentPrice","number",0,"any"],...(data.fullLoad?[]:[["ge","BA.Item.Field.ge","number",0,0.5]]),...(document.type==="weapon"?[["damage","BA.Item.Field.damage","text"],["toHit","BA.Item.Field.toHit","number",2,1],["vehicleEffect","BA.Item.Field.vehicleEffect","text"]]:[])]},
    ...(!suit&&!uses&&!data.vestArmored&&gear&&STATUS_KINDS.includes(data.kind)?[]:[{label:resourceLabel,rows:suit?[["thermalExposure.turns","BA.Item.Field.turns","number",0,1]]:resourceRows(resourcePath)}])];
}

// Command inputs have no document paths. Rebuild this allowlist after saving the
// record so a stale button cannot select another item, feed or fitting.
const label=key=>game.i18n.localize("BA.Item.Config."+key);
const number=(key,value,min=0,max=Infinity,decimal=false)=>({key,label:label(key),value,min,max,decimal,numeric:true});
const check=(key,value)=>({key,label:label(key),checked:Boolean(value),checkbox:true});
const select=(key,values,current,describe=label)=>({key,label:label(key),
  options:values.map((value,i)=>({value,label:describe(value,i),selected:value===current}))});

export function itemConfigurations(item) {
  const {system:d,parent}=item,items=parent.items.contents,design=parent.system.design;
  const result=[];
  function add(key,fields,defaults={},hint="",command=key) {
    result.push({key,fields,defaults,hint,command,label:label(key)});
  }
  if(d.location==="cargo"){
    const places=["inside"];
    if(RACK_BODIES.includes(design?.body)&&!rackLoadRefusal(items,item))places.push("rack");
    if(!carrierLoadRefusal(items,item))places.push("carrier");
    if(places.length>1||d.onRack||d.inCarrier||d.dropped)
      add("loadRack",[select("to",places,d.onRack?"rack":d.inCarrier?"carrier":"inside")]);
    return result;
  }
  if(d.personal)return result;
  if(componentArmorFits(item)){
    const fields=[number("points",componentArmorFitted(d),0,COMPONENT_ARMOR_MAX)];
    if(componentArmorSet(items,item).length>1)fields.push(check("linked",false));
    add("configureComponentArmor",fields);
  }
  if(fireInsulationFits(item)||d.pintle&&fireInsulated(d))
    add("configureFireInsulation",[check("insulated",fireInsulated(d))]);

  if(item.type==="weapon"){
    if(d.weaponCover||coverCandidate(item)&&design?.body&&coverFamily(vehicleFamily(design.body)))
      add("configureWeaponCover",[check("fitted",d.weaponCover)]);
    if(d.weaponCover&&coverCandidate(item)&&d.durability?.value>0)
      add("setWeaponCover",[check("closed",d.coverClosed)]);
    if(canGuide(item)||canBeGuided(item))
      add("configureLaserGuidance",[check("guided",canGuide(item)?guidingLaser(d):guidedRocket(d))]);
    if(canSeekRadar(item)||seekingRocket(item))
      add("configureRadarSeeking",[check("seeking",seekingRocket(item))]);
    // setAtadRange spends a firing action. Between encounters the connection
    // command updates the distance of an existing sensor.
    if(atadConnected(item)&&items.some(other=>other.system.kind==="atad"&&other.system.location!=="cargo"))
      add("setAtadRange",[number("range",d.atadRange,0,ATAD.maxRange,true)],{connected:true},"","connectAtad");
    if(!parent.system.initialized&&d.durability?.value>0&&(d.quantity??1)===1&&d.ammunition?.max>0){
      const grenade=d.kind==="grenadeLauncher",types=grenade?Object.keys(SUPPORTED_LAUNCHER_GRENADES):loadableRounds(d).map(roundName);
      if(types.length>1){
        const feeds=["",...(d.magazines??[]).map(feed=>feed.id)];
        const feed=select("magazineId",feeds,"",(_,i)=>label("magazineId")+" "+(i+1));
        add(grenade?"loadGrenadeLauncher":"loadRounds",[feed,{key:"rounds",label:label("rounds")}],{},
          label(grenade?"grenades":"mixed")+" "+types.join(", "));
      }
      // A damaged imported feed must not prevent opening the record to fix it.
      let rows;
      try{rows=distanceRows(item);}catch{return result;}
      if(rows.length)add("setRocketRange",[
        select("round",rows.map(row=>JSON.stringify([row.feed,row.index])),"",(_,i)=>rows[i].feedName+" #"+rows[i].position+" ("+rows[i].kind+", "+rows[i].range+" in)"),
        number("range",rows[0].range,1,10,true)
      ],{job:"setRocketRange"},"","refitGear");
    }
    return result;
  }

  if(d.kind===IFF_KIND)add("setIffCode",[{key:"code",value:d.passcode,label:label("code")}]);
  if(booster(item)&&!parent.system.initialized&&!d.rocketSpent&&d.durability?.value===d.durability?.max)
    add("configureRocket",[number("weight",d.weight,10,10000),number("burn",d.rocketBurn,1),
      select("mount",boosterMounts,d.mount),select("podSide",["",...POD_MOUNTS],d.podSide,key=>label(key||"none"))]);
  if(d.kind===POD_KIND&&POD_MOUNTS.includes(d.mount)){
    const mount=d.mount===POD_TOP?POD_TOP:"sides";
    add("configureWeaponPods",[number("size",d.capacity,1,4),number("armor",d.guardArmor?.max??0,0,POD_ARMOR_MAX),
      check("rocketOnly",d.rocketOnly),check("ejection",d.ejector)],{mount},label(mount==="sides"?"pair":"single"));
  }
  if(d.kind===HUB_KIND&&design?.body&&hubPositions(design).includes(d.guardCorner)
    &&installedHubs(items).find(hub=>!hub.system.onSidecar&&hub.system.guardCorner===d.guardCorner)===item)
    add("configureWheelHub",[number("points",hubArmor(item).max,1),check("metal",isMetalHub(item)),check("decoy",d.guardFake)],{corner:d.guardCorner},label(d.guardCorner));
  if(d.kind==="wheelguard"&&design?.body){
    const family=vehicleFamily(design.body),wheels=design.wheels??(family==="cycle"?2:family==="trike"?3:4);
    const corners=[...new Set(wheelPositions(design,wheels))];
    const fields=[select("corner",corners,d.guardCorner)];
    if(!d.guardFake)fields.push(number("plastic",d.guardArmor?.max??0),number("metalPoints",d.guardMetal?.max??0));
    if(corners.length)add("configureWheelguard",fields);
  }
  return result;
}

export function configurationPayload(view,root,data) {
  const payload={...view.defaults};
  for(const field of view.fields){
    const control=root.querySelector('[data-config-field="'+field.key+'"]');
    if(!control)throw new Error(label("stale"));
    const value=control.value;
    if(field.options&&!field.options.some(option=>option.value===value))throw new Error(label("stale"));
    if(field.numeric){
      const n=Number(value);
      if(!value.trim()||!Number.isFinite(n)||!field.decimal&&!Number.isInteger(n)||n<field.min||n>field.max)
        throw new Error(field.label+" - "+label("invalid"));
      payload[field.key==="metalPoints"?"metal":field.key]=n;
    }else payload[field.key]=field.checkbox?control.checked:value;
  }
  if(view.key==="setRocketRange"){
    [payload.feed,payload.index]=JSON.parse(payload.round);
    delete payload.round;
  }
  if(view.key==="loadGrenadeLauncher"){
    payload.rounds=payload.rounds.split(",").map(token=>token.trim()).filter(Boolean);
    loadGrenadeFeed(data,payload);
  }
  if(view.key==="loadRounds"){
    payload.rounds=parseRounds(data,payload.rounds);
    loadRoundFeed(data,payload);
  }
  if(view.key==="setIffCode")payload.code=iffPassword(payload.code);
  if(view.key==="configureRocket")rocketDesign(payload);
  return payload;
}
