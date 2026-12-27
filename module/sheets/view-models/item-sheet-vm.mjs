// SPDX-License-Identifier: GPL-3.0-only
// The weapon and component sheets' view-model (issue #820; docs/planning/ui-ux-plan.md section 4.5): the options of
// the typed selects, the flag checkboxes that stay apart from the mount, and the read-only list an observer gets.
// Pure functions over saved data; no Foundry global.
import {DECLARATION_CLASSES,PORT_CLASSES} from "../../rules/weapon-declaration.mjs";
import {fallbackText} from "./i18n.mjs";

// Every value `system.mount` takes in the rules: the four sides, a long body's back halves, the back of a truck's
// cab, the top and underbody, the two turrets and the four drop corners. Side and rear turrets and sidecar mounts
// are not mounts: they are the `sponson` and `onSidecar` flags beside one of these.
export const MOUNT_VALUES=Object.freeze(["front","rear","left","right","leftBack","rightBack","cabBack","top","underbody","turret","turretBack","frontLeft","frontRight","rearLeft","rearRight"]);
const MOUNT_NAMES=Object.freeze({front:"Front",rear:"Rear",left:"Left",right:"Right",leftBack:"Left, back half",rightBack:"Right, back half",cabBack:"Back of the cab",top:"Top",underbody:"Underbody",
  turret:"Turret",turretBack:"Back turret",frontLeft:"Front left corner",frontRight:"Front right corner",rearLeft:"Rear left corner",rearRight:"Rear right corner"});
export const LOCATION_VALUES=Object.freeze(["equipment","cargo","frontPlant","rearPlant"]);
const LOCATION_NAMES=Object.freeze({equipment:"Installed equipment",cargo:"Cargo",frontPlant:"Power plant, front",rearPlant:"Power plant, rear"});
export const REPAIR_CLASS_VALUES=Object.freeze(["standard","rocket","laser","radio","plant","computer","tire"]);
const REPAIR_CLASS_NAMES=Object.freeze({standard:"Standard",rocket:"Rocket",laser:"Laser",radio:"Radio",plant:"Power plant",computer:"Computer",tire:"Tire"});
// Flags that say where a weapon sits and must never be folded into the mount.
export const PLACEMENT_FLAGS=Object.freeze(["onSidecar","sponson"]);
const WEAPON_FLAGS=Object.freeze(["automatic","explosive","burst","disposable","infrared","rocketPod"]);

const record=value=>value!==null&&typeof value==="object"&&!Array.isArray(value);
export const isSchemaMount=value=>MOUNT_VALUES.includes(value);

// A select's options, with the saved value selected. A saved value the list does not have (a record from before
// the list, or one typed by hand) is kept as an extra option of its own, so opening and saving the sheet never
// changes it.
function options(values,names,saved,key,t,legacyText) {
  const current=typeof saved==="string"?saved:"";
  const out=values.map(value=>({value,label:t(`${key}.${value||"none"}`,names[value]),selected:value===current,legacy:false}));
  if(!values.includes(current))out.push({value:current,label:t(`${key}.legacy`,legacyText,{value:current||"(blank)"}),selected:true,legacy:true});
  return out;
}

export function mountOptions(saved,i18n) {
  return options(MOUNT_VALUES,MOUNT_NAMES,saved===undefined?"front":saved,"BA.Item.Mount",fallbackText(i18n),"Saved value: {value}");
}
export function locationOptions(saved,i18n) {
  return options(LOCATION_VALUES,LOCATION_NAMES,saved===undefined?"equipment":saved,"BA.Item.Location",fallbackText(i18n),"Saved value: {value}");
}
export function repairClassOptions(saved,i18n) {
  return options(REPAIR_CLASS_VALUES,REPAIR_CLASS_NAMES,saved===undefined?"standard":saved,"BA.Item.RepairClass",fallbackText(i18n),"Saved value: {value}");
}
// The port an imitation weapon is made to look like: blank, or one of the declared port classes.
export function portClassOptions(saved,i18n) {
  return options(["",...PORT_CLASSES],{"":"Not chosen",...DECLARATION_CLASSES},saved===undefined?"":saved,"BA.Item.PortClass",fallbackText(i18n),"Saved value: {value}");
}

// The checkboxes. `onSidecar` is a field of weapons and components alike and is offered where there is a sidecar to
// mount on (or the flag is already set); `sponson` is a weapon's alone. Both are saved under their own names.
export function itemFlags({type,system,parentHasSidecar=false,i18n}={}) {
  const t=fallbackText(i18n),data=record(system)?system:{},personal=data.personal===true,weapon=type==="weapon";
  const flag=(name,label,placement=false)=>({name,path:`system.${name}`,label:t(`BA.Item.Flag.${name}`,label),checked:data[name]===true,placement});
  const flags=weapon?WEAPON_FLAGS.map(name=>flag(name,name==="rocketPod"?"Rocket pod":name.charAt(0).toLocaleUpperCase()+name.slice(1))):[];
  if(!personal&&(data.onSidecar===true||parentHasSidecar===true))flags.push(flag("onSidecar","Mount on sidecar",true));
  if(weapon&&!personal)flags.push(flag("sponson","Side or rear turret mount",true));
  return flags;
}

// The whole model of a weapon or component sheet's construction part.
export function itemSheetModel({type,system,parentHasSidecar=false,i18n}={}) {
  const data=record(system)?system:{},component=type==="component";
  return {type,mount:{path:"system.mount",options:mountOptions(data.mount,i18n)},
    location:{path:"system.location",options:locationOptions(data.location,i18n)},
    repairClass:{path:"system.repairClass",options:repairClassOptions(data.repairClass,i18n)},
    // Only an imitation weapon declares a port of its choosing.
    portClass:component&&data.kind==="fakeWeapon"?{path:"system.portClass",options:portClassOptions(data.portClass,i18n)}:null,
    flags:itemFlags({type,system:data,parentHasSidecar,i18n})};
}

const selectedLabel=list=>list.find(option=>option.selected)?.label??"";
// What an observer reads in place of the form: terms and values for a `<dl>`. A record concealed from this viewer
// gets no list at all; the sheet shows the concealment notice instead.
export function observerDefinitionList({type,system,concealed=false,i18n}={}) {
  if(concealed)return null;
  const t=fallbackText(i18n),data=record(system)?system:{},rows=[];
  const add=(key,term,value)=>{if(value!==undefined&&value!==null&&value!=="")rows.push({key,term:t(`BA.Item.Term.${key}`,term),value:String(value)});};
  const number=value=>Number.isFinite(value)?value:undefined,yes=t("BA.Common.Yes","Yes");
  add("weight","Weight (lb)",number(data.weight));
  add("cost","Cost ($)",number(data.cost));
  add("spaces","Spaces",number(data.spaces));
  add("quantity","Quantity",number(data.quantity));
  if(data.personal!==true)add("mount","Mount",selectedLabel(mountOptions(data.mount,i18n)));
  add("location","Location",selectedLabel(locationOptions(data.location,i18n)));
  add("repairClass","Repair category",selectedLabel(repairClassOptions(data.repairClass,i18n)));
  if(record(data.durability))add("durability","Damage points",`${data.durability.value??0}/${data.durability.max??0}`);
  if(type==="weapon") {
    add("damage","Damage",typeof data.damage==="string"?data.damage:undefined);
    add("toHit","To hit",number(data.toHit));
    if(record(data.ammunition)&&(data.ammunition.max??0)>0)add("ammunition","Shots",`${data.ammunition.value??0}/${data.ammunition.max}`);
  }
  for(const flag of itemFlags({type,system:data,parentHasSidecar:false,i18n}))if(flag.checked)add(flag.name,flag.label,yes);
  return rows;
}
