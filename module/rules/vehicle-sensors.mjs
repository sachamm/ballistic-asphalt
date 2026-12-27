// SPDX-License-Identifier: GPL-3.0-only
import {electronicsPower} from "./laser-reserve.mjs";
// A vehicle's infrared sight and radar (Compendium 1990, pp. 89-90; issue #27 step 10). With the infrared sight the
// vehicle's weapons take no night modifier. Radar takes one off a penalty for bad sight. Both run off the power
// unit and stop with it. Pure helpers only; our readings are in docs/rules-sources.md.
import {finite} from "./validation.mjs";
import {JAMMER_KIND,deviceFitted,jammerRecordOn} from "./guided-missiles.mjs";
import {BLOCKER_DRAIN,BLOCKER_KIND} from "./radio-blocker.mjs";
import {beamPowerWorking} from "./equipment.mjs";

export const IR_SIGHT_SOURCE=Object.freeze({publication:"compendium-2e-1990",page:89});
export const RADAR_SOURCE=Object.freeze({publication:"compendium-2e-1990",page:90});
export const IR_SIGHT_KIND="irSight";
export const RADAR_KIND="radar";
export const LONG_RADAR_KIND="longRadar";
// Power units drawn in an hour of continuous use, and the miles a radar set reaches.
export const SENSORS=Object.freeze({
  [IR_SIGHT_KIND]:Object.freeze({drain:20,label:"infrared sight"}),
  [RADAR_KIND]:Object.freeze({drain:10,miles:3,label:"radar"}),
  [LONG_RADAR_KIND]:Object.freeze({drain:15,miles:15,label:"long-range radar"})
});
export const SENSOR_KINDS=Object.freeze(Object.keys(SENSORS));
// What radar takes off a penalty for bad sight.
export const RADAR_RELIEF=1;

const data=item=>item.system??item;
const fitted=(items,kind)=>items.some(item=>data(item).kind===kind&&data(item).location!=="cargo"&&!data(item).onSidecar&&(data(item).durability?.value??0)>0);
// The kinds of sensor that are fitted and have power: the power unit works, and a combustion engine has its battery.
export const workingSensors=items=>beamPowerWorking(items)?SENSOR_KINDS.filter(kind=>fitted(items,kind)):[];
// Whether a switched device (the radar jammer or the radio blocker) is on, working and powered. `record` is its
// switch in the vehicle's turnState, `drain` the power units it needs for its next minute.
export const deviceRunning=(system,items,encounterId,{record,kind,drain=1})=>Boolean(encounterId&&jammerRecordOn(system.turnState?.[record],encounterId)&&
  deviceFitted(items,kind)&&!system.destroyed&&electronicsPower(system,items)>=drain&&beamPowerWorking(items));
// A vehicle's own jammer blinds its radar, and so does its own radio blocker (p. 87).
export const ownRadarJammed=(system,items,encounterId=system.turnState?.reflexCheck?.encounterId)=>
  deviceRunning(system,items,encounterId,{record:"jammer",kind:JAMMER_KIND})||deviceRunning(system,items,encounterId,{record:"radioBlocker",kind:BLOCKER_KIND,drain:BLOCKER_DRAIN});
// What the vehicle's sensors do for its weapons now.
// `jamming`: the vehicle's own radar jammer is on, and its radar does not work (p. 90).
export function vehicleSensors(items,{jamming=false}={}) {
  const working=workingSensors(items);
  return {infrared:working.includes(IR_SIGHT_KIND),radar:!jamming&&(working.includes(RADAR_KIND)||working.includes(LONG_RADAR_KIND))};
}
// The firer's own night entry: nothing with the infrared sight unless hot smoke blocks infrared (Catalog from Hell p. 38).
export const sensedNight=(night,sensors,{irBlocked=false}={})=>!irBlocked&&sensors?.infrared?0:finite(night,"Night modifier");
// The entry for bad sight (night, fog, heavy rain), one better with radar.
export const radarSight=(entry,sensors)=>sensors?.radar&&finite(entry,"Sight modifier")<0?Math.min(0,entry+RADAR_RELIEF):entry;
// Power units the chosen sensors draw over a trip of `hours`, rounded up to a unit. `kinds` are the ones left on.
export function sensorTripPower(items,kinds,hours) {
  finite(hours,"Hours",{min:0});
  if(!Array.isArray(kinds)||kinds.some(kind=>!SENSOR_KINDS.includes(kind))||new Set(kinds).size!==kinds.length)throw new Error("Choose the vehicle's sensors that stay on for the trip.");
  const working=workingSensors(items),missing=kinds.find(kind=>!working.includes(kind));
  if(missing)throw new Error(`This vehicle has no working ${SENSORS[missing].label}.`);
  return Math.max(0,Math.ceil(sensorDrain(kinds)*hours-1e-9));
}
// Power units an hour for these sensors together.
export const sensorDrain=kinds=>kinds.reduce((total,kind)=>total+SENSORS[kind].drain,0);
