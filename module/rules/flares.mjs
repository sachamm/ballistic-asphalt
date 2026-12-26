// SPDX-License-Identifier: GPL-3.0-only
// Flare rounds for the twin-die rocket launcher (Compendium 1990, p. 81). Fired for light, a flare lights a
// circle of 20 inches radius for five seconds, centered anywhere within 15 inches of the firer. At night a target
// in the lit circle is fired at with a night entry of -1 where it would be worse. Fired at a target, the round is
// an ordinary weak shot with its own to-hit number, damage and fire modifier.
import {phaseStamp} from "./hazards.mjs";
import {finite} from "./validation.mjs";

export const FLARE_RADIUS=20;
export const FLARE_REACH=15;
// Five one-second turns of five phases each.
export const FLARE_PHASES=25;

// The record a flare leaves on its marker: where it is, in inches, the encounter it was fired in and the phase
// stamp at which it goes out. Phase stamps start again with each encounter, so the encounter is part of the record.
export function flareRecord(point,state) {
  return {x:finite(point.x,"Flare X"),y:finite(point.y,"Flare Y"),radius:FLARE_RADIUS,encounter:state.id??null,expiresPhase:phaseStamp(state)+FLARE_PHASES};
}
// An illumination shell (Compendium 1990, p. 77) lights the whole play area: its record has no radius and no end.
// It lasts for the encounter it was fired in (our reading; see docs/rules-sources.md).
export const AREA_LIGHT_SOURCE=Object.freeze({publication:"compendium-2e-1990",page:77});
export const areaLightShell=data=>data?.areaLight===true;
export function areaLightRecord(point,state) {
  return {x:finite(point.x,"Shell X"),y:finite(point.y,"Shell Y"),whole:true,encounter:state.id??null};
}
const whole=record=>record?.whole===true;
// Whether an illumination shell lights the scene these records come from.
export const areaLit=(records,state)=>(records??[]).some(record=>whole(record)&&flareBurning(record,state));
// Why an illumination launcher cannot be installed as it is, or "": it goes on top, in a turret or not.
export const areaLightMountError=data=>areaLightShell(data)&&!["top","turret","turretBack"].includes(data.mount??"front")?"An illumination launcher is mounted on top, in a turret or beside one.":"";
const valid=record=>Boolean(record)&&[record.x,record.y,record.radius,record.expiresPhase].every(Number.isFinite)&&record.radius>0;
// Whether a flare is still burning: only in the encounter it was fired in, until its last phase.
export const flareBurning=(record,state)=>whole(record)?record.encounter===(state?.id??null):valid(record)&&record.encounter===(state?.id??null)&&phaseStamp(state)<record.expiresPhase;
// Whether a point lies in any burning flare's light.
export function flareLit(records,point,state) {
  return (records??[]).some(record=>!whole(record)&&flareBurning(record,state)&&Math.hypot(point.x-record.x,point.y-record.y)<=record.radius+1e-9);
}
// The night entry for a target in a flare's light: no worse than -1.
export const flareNight=night=>Math.max(finite(night,"Night modifier"),-1);
// A coordinate typed into a sheet field: an empty or unreadable field is not a number, so it is refused, never 0.
export const flareCoordinate=raw=>{const text=typeof raw==="string"?raw.trim():raw;return text===""||text===null||text===undefined?NaN:Number(text);};
// Refuses a center the firer cannot reach.
export function flareCenter(firer,point) {
  const distance=Math.hypot(point.x-firer.x,point.y-firer.y);
  if(distance>FLARE_REACH+1e-9)throw new Error(`A flare's light is centered within ${FLARE_REACH} inches of the firer; that point is ${Number(distance.toFixed(2))} inches away.`);
  return distance;
}
