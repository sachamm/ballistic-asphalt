// SPDX-License-Identifier: GPL-3.0-only
// One field inventory for legacy records and the dedicated Item sheets.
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
