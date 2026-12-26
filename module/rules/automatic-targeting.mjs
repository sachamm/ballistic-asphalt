// SPDX-License-Identifier: GPL-3.0-only
// Compendium, second edition (1990): automatic targeting (p. 87) and the friend-or-foe identifier (p. 89).
// Issue #27, step 10. Numbers were read from the page images.
//
// One logic unit watches a set distance around each weapon connected to it. When something comes inside that
// distance and into the weapon's arc, the weapon fires at it by itself, as automatic fire. A weapon fires once a
// turn, whoever or whatever fires it. A laser sensor does not see through smoke or paint; a radar sensor does not
// find what a jammer hides. A vehicle that answers the identifier with the right password is not fired on.
import {finite} from "./validation.mjs";
import {interiorPoint} from "./obstacle-carrying.mjs";

export const ATAD_SOURCE=Object.freeze({publication:"compendium-2e-1990",page:87});
export const IFF_SOURCE=Object.freeze({publication:"compendium-2e-1990",page:89});
export const ATAD_KIND="atad";
export const IFF_KIND="iff";
// The logic unit, the sensor for each weapon or linked set, and the widest distance it can watch, in inches.
export const ATAD=Object.freeze({cost:4000,sensor:1000,maxRange:10});
export const IFF=Object.freeze({cost:200});
// A sonar sensor works only in water, between boats; it is not offered.
export const ATAD_SENSORS=Object.freeze(["laser","radar"]);
export const LINK_KINDS=Object.freeze(["weaponLink","smartLink"]);
// A weapon's record when it is not connected.
export const ATAD_OFF=-1;

const data=item=>item.system??item,id=item=>item.id??item._id;
const working=(items,kind)=>items.find(item=>data(item).kind===kind&&data(item).location!=="cargo"&&(data(item).durability?.value??0)>0)??null;
// The vehicle's working logic unit, or null.
export const atadUnit=items=>working(items,ATAD_KIND);
// A weapon the unit can watch for: a fitted vehicle weapon that is aimed, not a missile or a dropped weapon's kind.
export const atadWeapon=item=>item.type==="weapon"&&data(item).location!=="cargo"&&!data(item).personal&&!["radar","wire"].includes(data(item).missileGuidance);
// Whether this weapon is connected, and the distance it watches.
export const atadConnected=item=>atadWeapon(item)&&Number.isFinite(data(item).atadRange)&&data(item).atadRange>=0;
export function atadRange(range) {
  return finite(range,"Critical range",{min:0,max:ATAD.maxRange});
}
// The sensors paid for: one for each connected weapon, or one for a working link's connected weapons together.
export function atadSensors(items) {
  const connected=items.filter(atadConnected),links=items.filter(item=>LINK_KINDS.includes(data(item).kind)&&data(item).location!=="cargo"&&(data(item).durability?.value??0)>0&&data(item).linkBroken!==true);
  const sets=new Set(connected.map((weapon,index)=>{const link=id(weapon)===undefined?null:links.find(entry=>(data(entry).linkMembers??[]).includes(id(weapon)));return link?`link:${id(link)}`:`weapon:${id(weapon)??`#${index}`}`;}));
  return sets.size;
}
// What the sensors add to the unit's own price. Construction works this out from the weapons and links as they are,
// so it follows a link made or broken later and a connected weapon taken out.
export const atadSensorCost=items=>ATAD.sensor*atadSensors(items);
// The unit's price with its sensors.
export const atadCost=items=>ATAD.cost+atadSensorCost(items);
// What the sensor remembers for a weapon: the counters inside when it last looked at this range, or undefined when
// it has not looked at this range since it was set.
export const atadSeen=(entry,range)=>entry&&entry.range===range&&Array.isArray(entry.uuids)?entry.uuids:undefined;
// Compendium p. 87 (#594). Use ten real inches across as the basketball limit, at 15 feet per inch.
// Measure a solid counter, never the area of a cloud, slick, grenade marker or other annotation.
const largeEnough=span=>Number.isFinite(span)&&span>10/(12*15);
export function atadRegionPoint({kind,points,wall,immovable}) {
  if(!["debris","obstacle","rubble","fixedObstacle","crashBarrier","bunker"].includes(kind)||wall||immovable)return null;
  let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
  for(const {x,y} of points) {
    left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
  }
  if(!largeEnough(Math.max(right-left,bottom-top)))return null;
  // Aim at the centre when possible, and inside even a concave obstacle.
  return interiorPoint(points);
}
export const atadSolidField=({data,length,width})=>["mine","improvedMine","heavyMine","spikes"].includes(data.kind)&&largeEnough(Math.max(length,width));
// The counters that have come inside since the unit last looked, nearest first. `inside`: [{uuid,range}] now;
// `before`: the uuids that were inside then, or undefined when it has not looked yet (nothing has "come in").
export function atadEntered(before,inside) {
  if(!Array.isArray(before))return [];
  return inside.filter(entry=>!before.includes(entry.uuid)).sort((a,b)=>a.range-b.range);
}
// Whether this sensor can see along a line with this many inches of cloud on it.
export const atadSees=(sensor,obscured)=>sensor!=="laser"||!(finite(obscured??0,"Cloud distance",{min:0})>0);
// The identifier's password on a vehicle, or "" without a working identifier or with none set.
export const iffCode=items=>{const unit=working(items,IFF_KIND);return unit?String(data(unit).passcode??"").trim():"";};
// Whether the target answers this vehicle's identifier with the right password.
export const iffFriend=(ownItems,targetItems)=>{const own=iffCode(ownItems);return own!==""&&own===iffCode(targetItems);};
export function iffPassword(code) {
  if(typeof code!=="string"||code.length>40)throw new Error("Enter a password of up to 40 characters, or none.");
  return code.trim();
}
