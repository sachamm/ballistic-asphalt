// SPDX-License-Identifier: GPL-3.0-only
import {tripodItem,tripodMembers,tripodAmmoLoad,tripodAimed,tripodMagazineItem,tripodBatteryItem,tripodLauncherItem,eligibleTripodPresets,tripodWeapon,tripodMagazine,TRIPOD_EXTRA_MAGAZINE_GE,TRIPOD_GUNSHIELD_MAX_POINTS,TRIPOD_GUNSHIELD_COST_PER_POINT,TRIPOD_GUNSHIELD_WEIGHT_PER_POINT,TRIPOD_GUNSHIELD_GE,TWGM_PROFILE,TWGM_RELOAD_GE} from "../rules/personal-tripods.mjs";
import {personalLoadedPrice} from "../rules/personal-equipment.mjs";
import {PRESETS} from "../data/equipment.mjs";
import {buyListOrder} from "../rules/buy-list.mjs";
import {tripodFireBlocker,tripodChangeBlocker,tripodReloadBlocker,tripodReloadMagazines,tripodReloadable} from "../rules/personal-readiness.mjs";

const sentence=({reason,remedy})=>[reason,remedy].filter(Boolean).join(" ");
const position=item=>item.system.wearMode==="laidDown"?"deployed":item.system.wearMode==="worn"?"worn on the back":"carried";

// The view for a tripod weapon's, magazine's or battery's row on a character
// sheet: where it is, the one position change on offer, the magazines that can
// feed it and why each command would be refused now. View only: the buttons
// stay enabled and the services check everything again, with the reach to a
// deployed tripod, the target and unfinished movement, when a command is sent.
// Returns {} for any other item.
// `labels` maps item ids to accessible names that tell same-named items apart.
export function tripodRowContext({sheetId,person,item,items=[],state,actors=[],labels}) {
  const weapon=tripodItem(item),magazine=tripodMagazineItem(item),battery=tripodBatteryItem(item);
  if(!weapon&&!magazine&&!battery)return {};
  const idOf=entry=>entry.id??entry._id,nameOf=entry=>labels?.get(idOf(entry))||entry.name;
  const id=idOf(item),name=nameOf(item),noun=weapon?"tripod":magazine?"tripod magazine":"tripod battery";
  const mode=item.system.wearMode==="laidDown"?"carried":"laidDown";
  const verb=mode==="laidDown"?"Deploy":"Pick up";
  const move=tripodChangeBlocker({person,item,mode,items,state});
  // A battery has a second change: onto the back, or off it into the hands (2035 Catalog p. 33).
  const wearMode=battery?(item.system.wearMode==="worn"?"carried":"worn"):"",wearVerb=wearMode==="worn"?"Wear":"Take off";
  const wear=battery?tripodChangeBlocker({person,item,mode:wearMode,items,state}):null;
  const context={
    tripodLauncher:weapon&&tripodLauncherItem(item),
    tripodWearMode:wearMode,tripodWearText:battery?`${wearVerb} tripod battery`:"",tripodWearLabel:battery?`${wearVerb} tripod battery: ${name}`:"",
    tripodWearUnavailable:wear?sentence(wear):"",tripodWearHelpId:wear?`${sheetId}-tripod-wear-unavailable-${id}`:"",tripodBurning:battery&&item.system.packBurning===true,
    tripod:weapon,tripodMagazine:magazine,tripodBattery:battery,tripodLabel:name,tripodPosition:position(item),
    tripodMoveMode:mode,tripodMoveText:`${verb} ${noun}`,tripodMoveLabel:`${verb} ${noun}: ${name}`,
    tripodMoveUnavailable:move?sentence(move):"",tripodMoveHelpId:move?`${sheetId}-tripod-move-unavailable-${id}`:"",
    tripodFireUnavailable:"",tripodFireHelpId:"",tripodReloads:false,tripodMagazines:[],tripodReloadUnavailable:"",tripodReloadHelpId:""
  };
  if(!weapon)return context;
  // A launcher has its own firing button and explanation (grenadeRowHelp).
  if(state?.active&&!context.tripodLauncher) {
    const fire=tripodFireBlocker({person,weapon:item,items,state,actors});
    if(fire)Object.assign(context,{tripodFireUnavailable:sentence(fire),tripodFireHelpId:`${sheetId}-tripod-fire-unavailable-${id}`});
  }
  const members=tripodMembers(item.system);
  if(members.length>1)context.resource=members.map((data,index)=>{
    const supply=data.energyCost>0?"powered":`${data.ammunition.value} / ${data.ammunition.max} rounds`;
    return `${index+1}. ${PRESETS[data.personalProfile].name} · ${supply} · ${tripodAimed(item.system,data)?"aimed":"unaimed"}`;
  }).join(" · ")+` · Current tripod weight ${item.system.weight+tripodAmmoLoad(members).weight} lb`;
  context.tripodFeeds=members.flatMap((data,index)=>{
    const member={id,system:index?{...data,durability:item.system.durability}:data};
    if(!tripodReloadable(member))return [];
    const suffix=index?`${id}_${index}`:id;
    const label=members.length>1?`${name}, weapon ${index+1} (${PRESETS[data.personalProfile].name})`:name;
    return [{id,member:index,suffix,tripodLabel:label,tripodLauncher:context.tripodLauncher,
      linked:members.length>1,...magazineContext(member,items,person,state,sheetId,suffix,nameOf,idOf)}];
  });
  // Keep the primary weapon's fields for existing sheet consumers.
  if(members.length===1&&context.tripodFeeds.length)Object.assign(context,context.tripodFeeds[0]);
  return context;
}

function magazineContext(item,items,person,state,sheetId,id,nameOf,idOf) {
  const context={tripodLauncher:tripodLauncherItem(item)};
  const reload=tripodReloadBlocker({person,weapon:item,items,state});
  // What a new magazine costs and weighs on the character, shown before the purchase buttons.
  let tripodMagazineNote="";
  try{const magazine=tripodMagazine(item.system.personalProfile);tripodMagazineNote=context.tripodLauncher?`A magazine holds ${magazine.system.ammunition.max} grenades, costs $${magazine.system.cost} empty and is ${TRIPOD_EXTRA_MAGAZINE_GE} GE while carried. Load it from its own row.`:item.system.personalProfile===TWGM_PROFILE?`A spare missile holds ${magazine.system.ammunition.max} shot, costs $${magazine.system.cost} to buy and is ${TWGM_RELOAD_GE} GE while carried.`:`A loaded magazine holds ${magazine.system.ammunition.max} rounds, costs $${magazine.system.cost} to buy and is ${TRIPOD_EXTRA_MAGAZINE_GE} GE while carried.`;}catch{/* A profile with no magazine: the service refuses when sent. */}
  Object.assign(context,{
    tripodReloads:true,tripodMagazineNote,
    tripodMagazines:tripodReloadMagazines(item,items).map(entry=>({value:idOf(entry),label:`${nameOf(entry)} · ${entry.system.ammunition.value} rounds · ${position(entry)}`})),
    tripodReloadUnavailable:reload?sentence(reload):"",tripodReloadHelpId:reload?`${sheetId}-tripod-reload-unavailable-${id}`:""
  });
  return context;
}

// The choices for adding a tripod weapon between encounters: every eligible
// vehicle weapon the world's publications allow, labelled with the bulk and
// the loaded price the service charges, and the gunshield sizes on offer.
// `allowed(preset)` and `labelOf(preset)` are the sheet's publication helpers.
export function tripodPurchaseContext({allowed=()=>true,labelOf=preset=>preset.name}={}) {
  const offered=eligibleTripodPresets().filter(key=>allowed(PRESETS[key])).map(key=>[key,PRESETS[key]]);
  const tripodPresets=buyListOrder(offered,(_,key)=>personalLoadedPrice(tripodWeapon(key))).map(([key])=>{
    const item=tripodWeapon(key);
    return {value:key,spaces:PRESETS[key].system.spaces===1/3?"1/3":PRESETS[key].system.spaces,label:`${labelOf(PRESETS[key])} · ${item.system.ge} GE · $${personalLoadedPrice(item)}${(PRESETS[key].system.energyCost??0)>0?" · needs a tripod battery on foot":""}${key==="grenadeLauncher"?" · grenades bought separately":""}`};
  });
  const tripodShields=Array.from({length:TRIPOD_GUNSHIELD_MAX_POINTS+1},(_,points)=>({value:points,label:points?`${points} point${points===1?"":"s"} · +$${points*TRIPOD_GUNSHIELD_COST_PER_POINT} · +${points*TRIPOD_GUNSHIELD_WEIGHT_PER_POINT} lb · +${TRIPOD_GUNSHIELD_GE} GE`:"No gunshield"}));
  const spaces=key=>PRESETS[key].system.spaces;
  const tripodOptions=tripodPresets.filter(({value})=>spaces(value)>0&&spaces(value)<2).map(({value})=>({
    value,label:`${labelOf(PRESETS[value])} · ${spaces(value)===1/3?"1/3":spaces(value)} space · +$${personalLoadedPrice(tripodWeapon(value))}`
  }));
  return {tripodPresets,tripodShields,tripodOptions,tripodSlots:LINK_SLOTS};
}

// The smallest firing weapon takes a third of a space (six in all).
const LINK_SLOTS=[2,3,4,5,6];
export function tripodPurchase(sheet) {
  const first=sheet._input("tripodPreset");
  const extra=LINK_SLOTS.map(slot=>sheet._input(`tripodLinked_${slot}`)).filter(Boolean);
  return {preset:extra.length?[first,...extra]:first,gunshieldArmor:sheet._input("tripodGunshield",true)};
}

export function tripodSelection(target) {
  const {itemId,member}=target.dataset;
  return {itemId,...(Number(member)?{member:Number(member)}:{})};
}
