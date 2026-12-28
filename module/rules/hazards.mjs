// SPDX-License-Identifier: GPL-3.0-only
import { counterCorners, counterPoint, overlaps, sweptPoses } from "./geometry.mjs";
import { choice, die, finite } from "./validation.mjs";
import { CLASSIC_RULESET, isDeluxeRuleset, phasesPerTurn, scalePhases } from "./ruleset.mjs";
import {FLAME_CLOUD,FLAME_MIST,FLAME_CLOUD_DAMAGE,FLAME_CLOUD_HAZARD,FLAME_CLOUD_FUSE,FLAME_CLOUD_BURN,FLAME_CLOUD_FIRE} from "./flame-clouds.mjs";

function resolvePerTurn(state, perTurn) {
  if (typeof perTurn === "number") return finite(perTurn, "Phases per turn", { min: 1, integer: true });
  if (typeof perTurn === "string") return phasesPerTurn(perTurn);
  if (perTurn && typeof perTurn === "object" && typeof perTurn.ruleset === "string") return phasesPerTurn(perTurn.ruleset);
  return phasesPerTurn(state?.rules?.ruleset ?? CLASSIC_RULESET);
}

export function phaseStamp(state, perTurn = null) {
  const { turn, phase } = state;
  const P = resolvePerTurn(state, perTurn);
  finite(turn,"Turn",{min:1,integer:true});finite(phase,"Phase",{min:1,max:P,integer:true});
  return (turn-1)*P+phase-1;
}
// What a dropper can be loaded with in place of its plain round (Compendium 1990, pp. 80-81; Catalog from Hell
// 1992, pp. 15, 34-35, 38; #27). The load is kept on the weapon (`fieldLoad`) and on the field it lays (`load`);
// anything else is the plain round.
export const MINE_KINDS=Object.freeze(["mine","improvedMine","heavyMine"]);
export const CHEMICAL_MINE_LOADS=Object.freeze(["smoke","paint","irritant","hotSmoke"]);
export const ANTIPERSONNEL_MINE_WEIGHT_LB=50;
export const FIELD_LOADS=Object.freeze({
  spikes:["explosive","incendiary","plate","fakePlate"],
  mine:["dummy","napalm","beacon","antipersonnel","smoke","paint","irritant","hotSmoke"],
  improvedMine:["wideTrigger","flatCharge","napalm"],
  heavyMine:["wideTrigger"],
  smoke:["hotSmoke"],
  burningOil:["highTemperature"],
  paint:["glow"]
});
export const fieldLoad=(kind,load)=>FIELD_LOADS[kind]?.includes(load)?load:"";
// A spike plate dropped under a vehicle, or its harmless look-alike (Compendium 1990 p. 80). It is kept as a spike
// field with its own load, so it is dropped, declared and hidden by water as spikes are.
export const SPIKE_PLATE_LOADS=Object.freeze(["plate","fakePlate"]);
export const spikePlate=(kind,load)=>kind==="spikes"&&SPIKE_PLATE_LOADS.includes(load);
// How near a tire must come to set a field off without touching it: a quarter inch, or half an inch for wide-trigger mines (p. 81; Catalog from Hell p. 15).
export const zoneProximity=(kind,load)=>spikePlate(kind,load)?0:[...MINE_KINDS,"spikes"].includes(kind)?fieldLoad(kind,load)==="wideTrigger"?0.5:0.25:0;
export function hazardTiming(kind,state,load="",{ruleset=state?.rules?.ruleset??CLASSIC_RULESET}={}) {
  const P=phasesPerTurn(ruleset),stamp=phaseStamp(state,P);
  if(isDeluxeRuleset(ruleset)) {
    // Deluxe 1985 p. 20: flaming oil ignites 2 phases after drop and disappears
    // at the end of turn dropTurn + 5 (no lingering smoke).
    if(kind==="burningOil") {
      const expires=(state.turn+5)*P;
      return {sourceKind:kind,ignites:stamp+2,burnsOut:expires,expiresPhase:expires};
    }
    if(kind===FLAME_CLOUD) {
      const fuse=scalePhases(FLAME_CLOUD_FUSE,ruleset),burn=scalePhases(FLAME_CLOUD_BURN,ruleset);
      return {sourceKind:kind,ignites:stamp+fuse,burnsOut:stamp+fuse+burn,expiresPhase:stamp+fuse+burn+60*P};
    }
    if(kind==="smoke"||kind==="irritant")return {expiresPhase:stamp+60*P};
    if(kind==="paint")return {expiresPhase:(state.turn+1)*P};
    if(kind==="chaff")return {expiresPhase:stamp+P};
    return {};
  }
  // High-temperature fuel burns for two turns, not five (p. 81).
  if(kind==="burningOil"){const burning=fieldLoad(kind,load)==="highTemperature"?10:25;return {sourceKind:kind,ignites:stamp+1,burnsOut:stamp+1+burning,expiresPhase:stamp+301+burning};}
  // A flame cloud lights a phase after it is laid, burns two turns and leaves a standard smoke cloud (Compendium 1990 p. 79).
  if(kind===FLAME_CLOUD)return {sourceKind:kind,ignites:stamp+FLAME_CLOUD_FUSE,burnsOut:stamp+FLAME_CLOUD_FUSE+FLAME_CLOUD_BURN,expiresPhase:stamp+FLAME_CLOUD_FUSE+FLAME_CLOUD_BURN+300};
  // Smoke and tear gas (Classic p. 36) both last one minute.
  if(kind==="smoke"||kind==="irritant")return {expiresPhase:stamp+300};
  if(kind==="paint")return {expiresPhase:(state.turn+1)*5};
  // A chaff cloud lasts one second (Compendium 1990 p. 79).
  if(kind==="chaff")return {expiresPhase:stamp+5};
  return {};
}
export function hazardState(data,state,{ruleset=state?.rules?.ruleset??CLASSIC_RULESET}={}) {
  const stamp=phaseStamp(state,ruleset);
  if(data.expiresPhase!==undefined&&stamp>=data.expiresPhase)return null;
  if(data.expiresPhase===undefined&&data.expires>0&&data.expires<state.turn)return null;
  if((data.sourceKind??data.kind)==="burningOil"&&data.ignites!==undefined) {
    return {...data,kind:stamp<data.ignites?"oil":stamp<data.burnsOut?"burningOil":"smoke"};
  }
  if((data.sourceKind??data.kind)===FLAME_CLOUD&&data.ignites!==undefined) {
    return {...data,kind:stamp<data.ignites?FLAME_MIST:stamp<data.burnsOut?FLAME_CLOUD:"smoke"};
  }
  return {...data};
}

// A field laid from the rear or a side lies clear of the vehicle that laid it, so that vehicle is not touched by it
// until its counter has been clear of the field once or has moved into it; after that the field treats it as any other (Sacha,
// 2026-12-25; Compendium 1990 p. 85 warns only of drops from the front, top or underbody). `laidBy` on the field's
// record names the vehicle while that still holds. Mines and spikes keep their own record of the layer.
export const LAYER_CLEAR_MOUNTS=Object.freeze(["rear","left","right"]);
// A counter lying flush against a field is within this of the field's edge, in inches: overlapping it by less, or
// clear of it by less. One that has moved into the field overlaps it by more; one clear of it is farther off.
export const LAID_FLUSH_INSET=0.02;
export const laidClearRecord=(kind,mount,uuid)=>LAYER_CLEAR_MOUNTS.includes(mount)&&![...MINE_KINDS,"spikes"].includes(kind)&&typeof uuid==="string"&&uuid?{laidBy:uuid}:{};
export const layerSpared=(data,uuid)=>typeof uuid==="string"&&uuid!==""&&data?.laidBy===uuid;
export const ZONE_KINDS=["mine","improvedMine","heavyMine","spikes","oil","burningOil","smoke","paint","irritant","ice","chaff","chute","sand","foam",FLAME_CLOUD,FLAME_MIST];
export function tirePoint(pose,corner,length,width) {
  choice(corner,["front","rear","front-left","front-right","rear-left","rear-right"],"wheel position");
  const forward=(corner.startsWith("front")?1:-1)*length/2;
  const right=corner.endsWith("left")?-width/2:corner.endsWith("right")?width/2:0;
  const angle=pose.rotation*Math.PI/180;
  return {...pose,x:pose.x+Math.sin(angle)*forward+Math.cos(angle)*right,y:pose.y-Math.cos(angle)*forward+Math.sin(angle)*right};
}
export function zoneDistance(point,zone) {
  const angle=zone.pose.rotation*Math.PI/180,dx=point.x-zone.pose.x,dy=point.y-zone.pose.y;
  const x=dx*Math.cos(angle)+dy*Math.sin(angle),y=-dx*Math.sin(angle)+dy*Math.cos(angle);
  return Math.hypot(Math.max(0,Math.abs(x)-zone.width/2),Math.max(0,Math.abs(y)-zone.length/2));
}
// The ground a road field covers: its whole rectangle, or, for an oil or
// burning-oil field dropped partly in water, only its dry cells (Sacha's
// ruling, 2026-12-24: a dropped weapon is affected only where its result
// touches water). The cells are kept in the hazard flag as `dry`, in the
// field's own coordinates ({forward, right, length, width} in inches from its
// centre). Once burning oil has burned out to smoke, the smoke covers the
// whole field. A field saved without `dry` covers its whole rectangle.
// `zone` is a road zone ({pose, length, width, kind} or {..., data}).
export const WATER_LIMITED_ZONES=["oil","burningOil","ice"];
export function zonePolygons(zone,padding=0) {
  const kind=zone.kind??zone.data?.kind,dry=zone.dry??zone.data?.dry;
  if(Array.isArray(dry)&&WATER_LIMITED_ZONES.includes(kind))return dry.map(cell=>counterCorners({...counterPoint(zone.pose,cell.forward,cell.right),rotation:zone.pose.rotation},cell.length+padding*2,cell.width+padding*2));
  return [counterCorners(zone.pose,zone.length+padding*2,zone.width+padding*2)];
}
export function zoneContact(path,length,width,zone,padding=0) {
  const polygons=zonePolygons(zone,padding);
  const samples=path.flatMap((pose,index)=>index?sweptPoses(path[index-1],pose):[pose]);
  return samples.some(pose=>{const corners=counterCorners(pose,length,width);return polygons.some(polygon=>overlaps(corners,polygon));});
}
// `solid`, `plasticCore`: the tires of the vehicle that touched the field.
// `fused`: mines with an armed proximity fuse (p. 81) go off at any touch, and on 1 to 4 from a quarter inch away.
// `truck`: the tires are truck tires. Solid and plastic-core truck tires take nothing from spikes (Compendium 1990
// p. 61), explosive spikes included.
export function zoneEffect(kind,{roll=6,adjacent=false,solid=false,plasticCore=false,load="",fused=false,truck=false,ruleset=CLASSIC_RULESET}={}) {
  const deluxe=isDeluxeRuleset(ruleset);
  if((truck||deluxe)&&kind==="spikes"&&(solid||(truck&&plasticCore)))return {...zoneEffect(kind,{roll,adjacent,solid:false,plasticCore:false,load,fused,truck:false,ruleset}),tireDamage:"0",tireHalf:false};
  choice(kind,ZONE_KINDS,"road zone");die(roll);
  const triggered=fused&&MINE_KINDS.includes(kind)?!adjacent||roll<=4:roll<=(adjacent?2:4),loaded=fieldLoad(kind,load);
  // A spike plate needs no die: every tire of a vehicle that touches it takes two dice, or one die if the tires are
  // solid or plastic-core. It is not used up. The look-alike does nothing (p. 80).
  if(loaded==="plate")return {road:0,hazard:0,tireDamage:solid||plasticCore?"1d6":"2d6",tireHalf:false,underbodyDamage:"0",consumed:false,burst:false,fireModifier:0,burnDuration:0,painted:false};
  if(loaded==="fakePlate")return {road:0,hazard:0,tireDamage:"0",tireHalf:false,underbodyDamage:"0",consumed:false,burst:false,fireModifier:0,burnDuration:0,painted:false};
  // Explosive spikes go off under the vehicle that sets them off and are then gone; no burst (p. 80).
  if(loaded==="explosive")return {road:0,hazard:0,tireDamage:triggered?solid?"1d6-1":"1d6+1":"0",tireHalf:false,underbodyDamage:"0",consumed:triggered,burst:false,fireModifier:0,burnDuration:0,painted:false};
  // Incendiary tire spikes (Catalog from Hell p. 35): detonate like a mine counter and are removed; 1d-1 to all tires,
  // fire modifier 2 and burn duration 2.
  if(loaded==="incendiary")return {road:0,hazard:0,tireDamage:triggered?"1d6-1":"0",tireHalf:false,underbodyDamage:"0",consumed:triggered,burst:false,fireModifier:triggered?2:0,burnDuration:triggered?2:0,tireFire:triggered,painted:false};
  // Dummy mines look like mines and do nothing; beacon mines harm nothing either (p. 80; module/rules/beacon-mines.mjs).
  if(loaded==="dummy"||loaded==="beacon")return {road:0,hazard:0,tireDamage:"0",tireHalf:false,underbodyDamage:"0",consumed:false,burst:false,fireModifier:0,burnDuration:0,painted:false};
  // Anti-pedestrian mines (Catalog from Hell p. 34): 2d6 to pedestrians and exposed cyclists within 1 inch, 1d6 to
  // vehicle tires, nothing to underbody or other vehicle components.
  if(loaded==="antipersonnel")return {road:0,hazard:0,tireDamage:triggered?"1d6":"0",tireHalf:false,underbodyDamage:"0",consumed:triggered,burst:triggered,burstDamage:"2d6",burstRiders:true,fireModifier:0,burnDuration:0,painted:false};
  // Chemical mines (Catalog from Hell p. 35): no blast damage; when triggered, place a 1" by 1" cloud of smoke, paint,
  // tear gas or hot smoke centered on the mine counter.
  if(kind==="mine"&&CHEMICAL_MINE_LOADS.includes(loaded)) {
    const cloudKind=loaded==="hotSmoke"?"smoke":loaded;
    return {road:0,hazard:0,tireDamage:"0",tireHalf:false,underbodyDamage:"0",consumed:triggered,burst:false,fireModifier:0,burnDuration:0,painted:triggered&&cloudKind==="paint",cloud:triggered?{kind:cloudKind,...(loaded==="hotSmoke"?{load:"hotSmoke"}:{})}:null};
  }
  // Heavy mine dropper (Catalog from Hell p. 15): 3d6 underbody, 2d6 to tires and pedestrians within 1"; with
  // wide-trigger (spider) mines, 2d6+1 underbody and 1d6+1 to tires and pedestrians within 1".
  if(kind==="heavyMine") {
    const spider=loaded==="wideTrigger";
    return {road:0,hazard:0,tireDamage:!triggered?"0":spider?"1d6+1":"2d6",tireHalf:false,underbodyDamage:!triggered?"0":spider?"2d6+1":"3d6",consumed:triggered,burst:true,burstDamage:spider?"1d6+1":"2d6",fireModifier:0,burnDuration:0,painted:false};
  }
  // In the reinforced layer: wide-trigger mines do a plain mine's damage; flat-charge mines favor the tires (p. 81).
  if(loaded==="wideTrigger"||loaded==="flatCharge")return {road:0,hazard:0,tireDamage:!triggered?"0":loaded==="flatCharge"?"1d6+3":"1d6",tireHalf:false,underbodyDamage:!triggered?"0":loaded==="flatCharge"?"1d6-2":"2d6",consumed:triggered,burst:true,fireModifier:0,burnDuration:0,painted:false};
  // Napalm mines: 1d to tires; 1d to the underbody from the plain layer, 2d from the reinforced one; fire modifier 4
  // for three turns, which only fireproof armor and fireproof tires together stop (`napalm`; p. 81).
  if(loaded==="napalm")return {road:0,hazard:0,tireDamage:triggered?"1d6":"0",tireHalf:false,underbodyDamage:!triggered?"0":kind==="improvedMine"?"2d6":"1d6",consumed:triggered,burst:true,fireModifier:triggered?4:0,burnDuration:triggered?3:0,napalm:triggered,painted:false};
  // High-temperature fuel: 2 more a die, fire modifier one higher, burn duration 1 (p. 81).
  if(loaded==="highTemperature")return {road:2,hazard:1,tireDamage:"1d6",tireHalf:false,underbodyDamage:"1d6",consumed:false,burst:false,fireModifier:4,burnDuration:1,painted:false};
  // A burning flame cloud (p. 79): a D2 hazard to drive into, and `engulf` damage to every armor facing and tire.
  // Before it lights it only blocks sight.
  if(kind===FLAME_CLOUD)return {road:0,hazard:FLAME_CLOUD_HAZARD,tireDamage:"0",tireHalf:false,underbodyDamage:"0",engulf:FLAME_CLOUD_DAMAGE,consumed:false,burst:false,fireModifier:FLAME_CLOUD_FIRE.modifier,burnDuration:FLAME_CLOUD_FIRE.duration,painted:false};
  return {
    road:deluxe&&kind==="burningOil"?3:["oil","burningOil"].includes(kind)?2:0,
    // Driving onto an ice patch is a D2 hazard (Compendium 1990, p. 79).
    // Driving through a chaff cloud is a D1 hazard (Compendium 1990, p. 79).
    hazard:deluxe&&kind==="burningOil"?0:kind==="burningOil"?1:kind==="ice"?2:["chaff","chute"].includes(kind)?1:0,
    tireDamage:kind==="improvedMine"&&triggered?"1d6-3":kind==="mine"&&triggered?"1d6":kind==="spikes"&&triggered?"1d6":kind==="burningOil"?"1d6-2":"0",
    // Spikes do half damage to solid tires, and to plastic-core tires too (Compendium 1990 p. 33).
    tireHalf:kind==="spikes"&&(solid||plasticCore),
    underbodyDamage:kind==="improvedMine"&&triggered?"2d6+3":kind==="mine"&&triggered?"2d6":kind==="burningOil"?"1d6-2":"0",
    consumed:["mine","improvedMine"].includes(kind)&&triggered,
    burst:["mine","improvedMine"].includes(kind),
    fireModifier:kind==="burningOil"?3:0,burnDuration:kind==="burningOil"?2:0,
    painted:kind==="paint"||kind==="chute",
    // Glow paint also marks the vehicle for the rest of the encounter (p. 80).
    glowing:loaded==="glow"
  };
}

function inside(point,polygon) {
  let sign=0;
  for(let i=0;i<polygon.length;i++) {
    const a=polygon[i],b=polygon[(i+1)%polygon.length],cross=(b.x-a.x)*(point.y-a.y)-(b.y-a.y)*(point.x-a.x);
    if(Math.abs(cross)<1e-9)continue;
    if(sign&&Math.sign(cross)!==sign)return false;
    sign=Math.sign(cross);
  }
  return true;
}
// The fractions of the segment start-end (0 at start, 1 at end) inside one convex polygon.
export function polygonIntervals(start,end,polygon) {
  const dx=end.x-start.x,dy=end.y-start.y,points=[0,1],intervals=[];
  for(let i=0;i<polygon.length;i++) {
    const a=polygon[i],b=polygon[(i+1)%polygon.length],ex=b.x-a.x,ey=b.y-a.y,denominator=dx*ey-dy*ex;
    if(Math.abs(denominator)<1e-9)continue;
    const ox=a.x-start.x,oy=a.y-start.y,t=(ox*ey-oy*ex)/denominator,u=(ox*dy-oy*dx)/denominator;
    if(t>=0&&t<=1&&u>=0&&u<=1)points.push(t);
  }
  points.sort((a,b)=>a-b);
  for(let i=1;i<points.length;i++){const mid=(points[i-1]+points[i])/2;if(inside({x:start.x+dx*mid,y:start.y+dy*mid},polygon))intervals.push([points[i-1],points[i]]);}
  return intervals;
}
// The total length of overlapping fractions, each [from, to] within [0, 1].
export function mergedLength(intervals) {
  const sorted=[...intervals].sort((a,b)=>a[0]-b[0]);let total=0,previous=[0,0];
  for(const interval of sorted){if(interval[0]>previous[1]){total+=previous[1]-previous[0];previous=[...interval];}else previous[1]=Math.max(previous[1],interval[1]);}
  return total+previous[1]-previous[0];
}
export function cloudDistance(start,end,polygons) {
  const length=Math.hypot(end.x-start.x,end.y-start.y);
  if(!length)return 0;
  return mergedLength(polygons.flatMap(polygon=>polygonIntervals(start,end,polygon)))*length;
}

// The key a detonated mine field is recorded under in the encounter: the
// drawing's UUID, which stays distinct across scenes that share drawing ids.
export function mineFieldKey(scene,drawing) {
  return drawing?.uuid??`Scene.${scene?.id}.Drawing.${drawing?.id}`;
}

// The flag a gone-off mine counter carries on its drawing, so a counter whose
// removal failed stays spent in any later encounter.
export const SPENT_MINE_FLAG="spentMine";
// Whether a mine field has gone off: its drawing is flagged spent, or this
// encounter records its key as gone off.
export function mineGoneOff(scene,drawing,state={}) {
  return drawing?.getFlag?.("ballistic-asphalt",SPENT_MINE_FLAG)===true||(state?.detonatedMines??[]).includes(mineFieldKey(scene,drawing));
}

// Whether a recorded remote-mine deployment is the given field: same field
// key, laying vehicle, mine kind and trigger. Used by the detonation command
// and the sheet's field list alike.
export function matchesRemoteDeployment(entry,{key,layer,kind,trigger}) {
  return Boolean(entry)&&entry.key===key&&entry.layer===layer&&entry.kind===kind&&entry.trigger===trigger;
}

// A field's record of who it last affected and when: a list of {uuid,kind,stamp}. A list, because Foundry starts a
// nested object at every dot in an object key, and a uuid has dots. A record saved as an object keyed by uuid, from
// before the list, reads here both as it was written and as Foundry split it ({Actor:{id:{kind,stamp}}}).
const contactEntry=value=>value!==null&&typeof value==="object"&&!Array.isArray(value)&&typeof value.kind==="string"&&Number.isFinite(value.stamp);
export function fieldContacts(saved) {
  if(Array.isArray(saved))return saved.filter(entry=>contactEntry(entry)&&typeof entry.uuid==="string"&&entry.uuid).map(({uuid,kind,stamp})=>({uuid,kind,stamp}));
  const found=[];
  const walk=(node,path)=>{
    if(node===null||typeof node!=="object"||Array.isArray(node)||path.length>12)return;
    if(contactEntry(node)){if(path.length)found.push({uuid:path.join("."),kind:node.kind,stamp:node.stamp});return;}
    for(const [key,inner] of Object.entries(node))walk(inner,[...path,key]);
  };
  walk(saved,[]);
  return found;
}
export const fieldContact=(saved,uuid)=>fieldContacts(saved).find(entry=>entry.uuid===uuid);
// The list with this one's entry replaced, or left out when `entry` is null.
export const withFieldContact=(list,uuid,entry=null)=>[...list.filter(item=>item.uuid!==uuid),...(entry?[{uuid,kind:entry.kind,stamp:entry.stamp}]:[])];
