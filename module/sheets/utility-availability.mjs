// SPDX-License-Identifier: GPL-3.0-only
import {otherFeedBlocker,portableExtinguisherBlocker,occupiedEncounterVehicle,ignitionBlocker} from "../rules/utility-readiness.mjs";

const sentence=({reason,remedy})=>[reason,remedy].filter(Boolean).join(" ");
const empty=()=>({feeds:{},extinguishers:{},ignition:null});

// Malformed records are reported by the service when a command is sent.
function quietly(explain) {
  try{return explain();}catch{return null;}
}

// View-only explanations for a vehicle's Select feed buttons, keyed by weapon
// id, during this vehicle's encounter. The buttons stay enabled: the service
// checks the chosen feed again when the command is sent.
export function feedSelectHelp({sheetId,items=[],vehicle,vehicleUuid,state}) {
  const help={};
  if(!state?.active||!state.participants?.includes(vehicleUuid))return help;
  for(const weapon of items) {
    if(weapon?.type!=="weapon"||!weapon.system||weapon.system.kind==="laser"||weapon.system.disposable||weapon.system.rocketMagazine)continue;
    const id=weapon.id??weapon._id,result=quietly(()=>otherFeedBlocker({weapon,vehicle}));
    if(result)help[id]={selectUnavailable:sentence(result),selectHelpId:`${sheetId}-feed-select-unavailable-${id}`,selectAll:Boolean(result.all)};
  }
  return help;
}

// View-only explanations for a character's Use extinguisher on target
// buttons, keyed by item id. The target and reach are checked when sent.
export function extinguisherHelp({sheetId,person,items=[],state}) {
  const help={};
  if(!state?.active)return help;
  for(const item of items) {
    if(item?.system?.kind!=="personalExtinguisher")continue;
    const id=item.id??item._id,result=quietly(()=>portableExtinguisherBlocker({person,item,state}));
    if(result)help[id]={useUnavailable:sentence(result),useHelpId:`${sheetId}-extinguisher-unavailable-${id}`};
  }
  return help;
}

// View-only explanations for Start / Switch off targeted vehicle, describing
// the one encounter vehicle this seated character occupies, when the viewer
// owns it. Any other target is checked when the command is sent. Returns null
// when there is no such vehicle or nothing to explain.
export function ignitionHelp({sheetId,person,state,actors=[],user}) {
  if(!state?.active)return null;
  const vehicle=quietly(()=>occupiedEncounterVehicle({person,state,actors}));
  if(!vehicle||!vehicle.testUserPermission?.(user,"OWNER"))return null;
  const start=quietly(()=>ignitionBlocker({person,vehicle,state,start:true}));
  const stop=quietly(()=>ignitionBlocker({person,vehicle,state,start:false}));
  if(!start&&!stop)return null;
  return {
    vehicleName:vehicle.name,
    startUnavailable:start?sentence(start):"",startHelpId:start?`${sheetId}-ignition-start-unavailable`:"",
    stopUnavailable:stop?sentence(stop):"",stopHelpId:stop?`${sheetId}-ignition-stop-unavailable`:""
  };
}

// The id of the vehicle the ignition explanations describe, or "".
export function occupiedVehicleId({person,state,actors=[]}) {
  return quietly(()=>occupiedEncounterVehicle({person,state,actors}))?.id??"";
}

// All utility command explanations for one record sheet, under its own key.
export function utilityCommandHelp({sheetId,document,state,actors=[],user,inspector=true}) {
  if(!state?.active||!document)return empty();
  const items=document.items?.contents??document.items??[];
  if(document.type==="vehicle")return {...empty(),feeds:inspector?feedSelectHelp({sheetId,items,vehicle:document.system,vehicleUuid:document.uuid,state}):{}};
  if(document.type==="driver")return {...empty(),extinguishers:extinguisherHelp({sheetId,person:document,items,state}),ignition:ignitionHelp({sheetId,person:document,state,actors,user})};
  return empty();
}
