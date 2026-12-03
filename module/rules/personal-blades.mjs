// SPDX-License-Identifier: GPL-3.0-only
export const BAYONET_RIFLES=["rifle","antiVehicleRifle","heavyAntiVehicleRifle","assaultRifle","laserRifle","gaussRifle"];
export function attachedRifle(blade,items) {
  if(!blade.system.attachedTo)return null;
  const rifle=items.find(item=>item.id===blade.system.attachedTo);
  if(!blade.system.personalMelee||!rifle?.system.personal||!BAYONET_RIFLES.includes(rifle.system.personalProfile)||rifle.system.attachedTo)throw new Error("Repair the invalid bayonet attachment before using this loadout.");
  return rifle;
}
export function bladeAvailable(blade,items) {
  const rifle=attachedRifle(blade,items);
  return !blade.system.storedIn&&blade.system.durability.value>0&&(!rifle||!rifle.system.storedIn&&rifle.system.durability.value>0);
}
