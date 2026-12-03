// SPDX-License-Identifier: GPL-3.0-only
export const installedTurret=items=>items.find(item=>item.system.kind==="turret"&&item.system.location!=="cargo");
export function exposedTurret(items) {
  const turret=installedTurret(items);return Boolean(turret&&(!turret.system.popUp||turret.system.turretRaised));
}
export function requireWeaponMount(items,data) {
  if(data.mount!=="turret")return;
  const turret=installedTurret(items);
  if(!turret||turret.system.durability.value<=0)throw new Error("Turret fire requires an operational installed mount.");
  if(turret.system.popUp&&!turret.system.turretRaised)throw new Error("Raise the concealed turret before firing its weapons.");
}
