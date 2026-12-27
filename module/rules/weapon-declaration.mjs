// SPDX-License-Identifier: GPL-3.0-only
// Classic p. 55: when a vehicle is described to other players, each weapon is
// declared only by its firing-port class and location. The exact weapon stays
// unknown until it fires. A multi-fire rocket pod counts as a single rocket.
// The classes are the pp. 55-56 weapon headings.
import {coverClosed} from "./weapon-covers.mjs";
import {portPatched} from "./port-patch.mjs";
import {PRESETS} from "../data/equipment.mjs";
import {weaponType} from "./equipment.mjs";
import {burstChargeOf} from "./dischargers.mjs";
import {CORNERS,cornerLabel,isCorner} from "./corner-mounts.mjs";
import {FACINGS} from "./construction.mjs";

export const DECLARATION_CLASSES=Object.freeze({
  smallBore:"Small-bore projectile",
  largeBore:"Large-bore projectile",
  rocket:"Rocket",
  laser:"Laser",
  flamethrower:"Flamethrower",
  droppedSolid:"Dropped solid",
  droppedLiquid:"Dropped liquid",
  droppedGas:"Dropped gas",
  unclassified:"Unclassified weapon"
});
const CLASS_ORDER=Object.keys(DECLARATION_CLASSES);
export const PORT_CLASSES=Object.freeze(CLASS_ORDER.filter(key=>key!=="unclassified"));
const LOCATION_ORDER=[...FACINGS,...CORNERS,"turret","turretBack"];
const SORT_ORDER=[...LOCATION_ORDER,"unrecorded"];

// Kinds whose pp. 55-56 heading needs no further evidence.
const KIND_CLASSES=Object.freeze({
  laser:"laser",
  flame:"flamethrower",
  grenadeLauncher:"largeBore",
  projectedSpikes:"largeBore",
  mine:"droppedSolid",
  improvedMine:"droppedSolid",
  heavyMine:"droppedSolid",
  spikes:"droppedSolid",
  oil:"droppedLiquid",
  burningOil:"droppedLiquid",
  // Compendium 1990 p. 79 lists the ice dispensers with the dropped liquids.
  ice:"droppedLiquid",
  smoke:"droppedGas",
  paint:"droppedGas",
  // The flame cloud weapons are listed with the dropped gases (Compendium 1990 p. 79).
  flameCloud:"droppedGas",
  // The chaff dispensers are listed with the dropped solids (Compendium 1990 pp. 79-80).
  chaff:"droppedSolid",
  // Sand and dummy dischargers (Catalog from Hell p. 54): dropped solid; foam discharger: dropped liquid.
  sand:"droppedSolid",
  foam:"droppedLiquid",
  fakeDischarger:"droppedSolid"
});
// Plain projectile presets share one kind, so their heading comes from an exact
// catalogue match. Rockets are recognized by their rocket repair class instead.
// The scatter gun and heavy cannon take their Compendium p. 76 headings.
const PROJECTILE_CLASSES=Object.freeze({gun:"smallBore",rotary:"smallBore",cannon:"smallBore",recoilless:"smallBore",antiArmor:"largeBore",scatterGun:"smallBore",dartGun:"smallBore",needleGun:"smallBore",illuminationLauncher:"largeBore",mineThrower:"largeBore",mineThrowerImproved:"largeBore",oilGun:"largeBore",oilGunSand:"largeBore",paintGunGlow:"largeBore",paintGun:"largeBore",paintGunSand:"largeBore",oilGunFlaming:"largeBore",oilGunIce:"largeBore",heavyCannon:"largeBore",tankGun:"largeBore",deluxeTankGun:"largeBore",
  // Catalog from Hell (1992): machine guns are small-bore; its p. 201 table lists the heavy recoilless launcher as large-bore.
  lightGun:"smallBore",heavyGun:"smallBore",heavyRotary:"smallBore",heavyRecoilless:"largeBore",
  // Compendium p. 79 lists the gas streamer with the dropped gases.
  smokeStreamer:"droppedGas",smokeStreamerHotSmoke:"droppedGas",tearGasStreamer:"droppedGas",paintStreamer:"droppedGas",flameStreamer:"droppedGas"});
// A weapon loaded with an ammunition variant is declared as the weapon it is.
const PROJECTILE_SIGNATURES=new Map(Object.entries(PRESETS).flatMap(([key,preset])=>{
  const category=PROJECTILE_CLASSES[preset.flags?.["ballistic-asphalt"]?.ammunition?.weapon??key];
  return category?[[weaponType(preset.system),category]]:[];
}));

const record=value=>value!==null&&typeof value==="object"&&!Array.isArray(value);

export function weaponDeclarationClass(data) {
  if(!record(data))return "unclassified";
  if(typeof data.kind!=="string")return "unclassified";
  // A discharger whose charge bursts where it sits (Compendium 1990 p. 85) lays no cloud: it is declared as a solid.
  if(burstChargeOf(data))return "droppedSolid";
  if(Object.hasOwn(KIND_CLASSES,data.kind))return KIND_CLASSES[data.kind];
  if(data.kind!=="projectile")return "unclassified";
  if(data.repairClass==="rocket"||data.rocketPod===true)return "rocket";
  let signature;
  try{signature=weaponType(data);}catch{return "unclassified";}
  return PROJECTILE_SIGNATURES.get(signature)??"unclassified";
}

// An absent mount is the schema's front default. Any other unknown value is
// reported as unrecorded rather than guessed.
function declaredLocation(data) {
  const mount=data.mount===undefined?"front":LOCATION_ORDER.includes(data.mount)?data.mount:"unrecorded";
  return {mount,sidecar:data.onSidecar===true};
}

const portLocation=({mount,sidecar})=>`${sidecar?"sidecar ":""}${isCorner(mount)?cornerLabel(mount):mount==="unrecorded"?"unrecorded location":mount==="turretBack"?"back turret":mount}`;

// The declared port of each record, aligned with the input: null for a record
// that is not declared. Personal and packed weapons are not vehicle weapons.
// Weapons in a concealed (lowered) pop-up turret are omitted because that
// turret is hidden inside the vehicle (p. 58).
export function declaredWeaponPorts(items,{revealDecoys=false}={}) {
  if(!Array.isArray(items))throw new Error("Choose the vehicle's installed items.");
  const entries=items.map(item=>record(item)?{type:item.type,data:"system" in item?item.system:item}:null).map(entry=>entry&&record(entry.data)?entry:null);
  const systems=entries.filter(Boolean);
  // Turret weapons are hidden only when every installed turret on their hull
  // (main vehicle or sidecar) is a lowered pop-up turret, whatever the item order.
  // A bus's back turret hides only its own weapons, and its front turret only its own.
  const turretHidden=(sidecar,place)=>{
    if(!sidecar&&systems.some(({data})=>data.kind==="fakeTurret"&&data.location!=="cargo"&&
      (data.mount==="turretBack")===(place==="turretBack")&&data.durability?.value<=0))return true;
    const turrets=systems.filter(({type,data})=>type!=="weapon"&&data.kind==="turret"&&data.location!=="cargo"&&(data.onSidecar===true)===sidecar&&(data.mount==="turretBack")===(place==="turretBack"));
    return turrets.length>0&&turrets.every(({data})=>data.popUp===true&&data.turretRaised!==true);
  };
  return entries.map(entry=>{
    if(!entry)return null;
    const {type,data}=entry;
    const decoy=type==="component"&&data.kind==="fakeWeapon";
    if((type!=="weapon"&&!decoy)||data.location==="cargo"||data.personal===true)return null;
    if(!decoy&&(coverClosed(data)||portPatched(data)))return null;
    if(decoy&&data.durability?.value<=0)return null;
    // An explicit zero (or negative) quantity records no weapon.
    if(Number.isInteger(data.quantity)&&data.quantity<=0)return null;
    const {mount,sidecar}=declaredLocation(data);
    if((mount==="turret"||mount==="turretBack")&&turretHidden(sidecar,mount))return null;
    const category=decoy?(PORT_CLASSES.includes(data.portClass)?data.portClass:"unclassified"):weaponDeclarationClass(data);
    // A pod is one launcher item however many rockets it releases.
    const count=Number.isInteger(data.quantity)?data.quantity:1;
    return {category,label:DECLARATION_CLASSES[category],mount,sidecar,count,location:portLocation({mount,sidecar}),...(decoy&&revealDecoys?{decoy:true}:{})};
  });
}

// Weapons everyone knows exactly: those fired in this encounter (Classic p. 55), for the rest of it (Sacha,
// 2026-12-25). Read from the encounter id that every shot stamps on its weapon, so nothing more is saved and a new
// encounter forgets it. A weapon in a turret lowered since stays known. One whose firing-port cover
// is whole has launched nothing: a jammed launch stamps the weapon without firing it. `items` need `name`, `type` and `system`.
export function knownWeapons(items,state) {
  if(!state?.active||!state.id||!Array.isArray(items))return [];
  return items.filter(item=>record(item)&&item.type==="weapon"&&record(item.system)&&item.system.personal!==true&&item.system.location!=="cargo"&&!portPatched(item.system)&&String(item.system.lastFired??"").startsWith(`${state.id}:`))
    .map(item=>{
      const location=declaredLocation(item.system),name=item.name??"";
      return {name,mount:location.mount,sidecar:location.sidecar,text:`${name}, ${portLocation(location)}`};
    });
}

// Lists the public declaration of a vehicle's installed weapons, counting
// weapons of one class at one location together.
export function weaponDeclaration(items,options) {
  const groups=new Map();
  for(const port of declaredWeaponPorts(items,options)) {
    if(!port)continue;
    const key=`${port.category}|${port.sidecar}|${port.mount}`;
    const group=groups.get(key)??{category:port.category,label:port.label,mount:port.mount,sidecar:port.sidecar,count:0};
    group.count+=port.count;
    if(port.decoy)group.decoys=(group.decoys??0)+port.count;
    groups.set(key,group);
  }
  return [...groups.values()].sort((a,b)=>CLASS_ORDER.indexOf(a.category)-CLASS_ORDER.indexOf(b.category)||Number(a.sidecar)-Number(b.sidecar)||SORT_ORDER.indexOf(a.mount)-SORT_ORDER.indexOf(b.mount))
    .map(group=>({...group,text:`${group.count>1?`${group.count} × `:""}${group.label.toLocaleLowerCase()}, ${portLocation(group)}${group.decoys?` (${group.decoys} fake)`:""}`}));
}
