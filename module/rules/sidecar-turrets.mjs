// SPDX-License-Identifier: GPL-3.0-only
// Compendium 1990 p. 56. The turret is part of the frame. The space below
// it is separate from the weapon spaces above and has no passenger seat.
import {targetBearing} from "./geometry.mjs";

export const SIDECAR_TURRET_SOURCE=Object.freeze({publication:"compendium-2e-1990",page:56});
export const SIDECAR_PLATES=Object.freeze(["front","rear","left","right","underbody"]);
export const SIDECAR_TURRET="sidecarTurret";
const frame=(capacity,universal=false)=>Object.freeze({
  cost:capacity===1?1500:2500,weight:capacity===1?250:450,maxLoad:capacity===1?550:800,
  spaces:capacity+1,armorCost:5,armorWeight:capacity===1?5:6,capacity,universal
});
export const TURRET_FRAMES=Object.freeze({
  turretSidecar1:frame(1),turretSidecar2:frame(2),
  universalSidecar1:frame(1,true),universalSidecar2:frame(2,true)
});
export const turretFrame=key=>Object.hasOwn(TURRET_FRAMES,key)?TURRET_FRAMES[key]:null;
export const elevationCost=spec=>spec.universal?1000:0;
export function sidecarName(key) {
  const spec=turretFrame(key);
  return spec?`${spec.capacity}-space ${spec.universal?"universal ":""}turret`:key==="heavySidecar"?"heavy":"light";
}
export const sidecarGun=data=>Boolean(data.onSidecar)&&data.mount==="turret";
// The small turret for one targeting laser (p. 85), on a car or on a sidecar that has no turret of its own.
export const isLaserTurret=item=>(item.system??item).kind==="turret"&&(item.system??item).laserTurret===true;
// A draft edit to the design cannot upgrade a sidecar already fitted.
export const fittedTurret=system=>turretFrame(system?.sidecar?.frame||system?.design?.sidecar);
export const attachedTurret=system=>system?.sidecar?.attached&&["cycleMedium","cycleHeavy"].includes(system.design?.body)?fittedTurret(system):null;
export function outwardArc(side,bearing) {
  const angle=side==="left"?270:90;
  return Math.abs((bearing-angle+540)%360-180)<=90+1e-8;
}
// Selection of the ordinary turret target on a cycle means its sidecar's
// turret. Only the exposed half-circle includes the firer, ends included.
export function sidecarAim(system,second,first,place) {
  if(!attachedTurret(system)||place!==undefined&&place!=="turret")return null;
  if(!outwardArc(system.sidecar.side??system.design.sidecarSide??"right",targetBearing(second,first)))
    throw new Error("The sidecar turret is hidden from this side of the cycle.");
  return SIDECAR_TURRET;
}
