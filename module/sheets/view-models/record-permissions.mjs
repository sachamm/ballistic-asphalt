// SPDX-License-Identifier: GPL-3.0-only
// Which saved fields a viewer may edit on a record sheet (issue #820; docs/planning/ui-ux-plan.md sections 3.4 and
// 6.1). One deterministic answer from the record, the field's path, the user and the sheet's state, so a sheet
// rendered in parts can decide which drafts to save without reading which controls happen to be in the page.
//
// The answer follows the locks that guard the save itself (module/rules/record-locks.mjs; issue #23): the fields
// the build calculates are read-only for everyone, a built vehicle's stats, armor and parts change only through
// the game and the campaign services unless the GM corrects them, and service money, ledger and stock are the
// GM's to edit by hand before the first build as after it. Pure functions; no Foundry global.
import {CALCULATED_VEHICLE_FIELDS,LAND_WHEELS_MIN,itemPresenceRefusal,itemUpdateRefusal,vehicleUpdateRefusal} from "../../rules/record-locks.mjs";

const record=value=>value!==null&&typeof value==="object";
const under=(path,field)=>path===field||path.startsWith(`${field}.`);
const readPath=(source,path)=>path.split(".").reduce((value,key)=>record(value)?value[key]:undefined,source);
const isGM=user=>user?.isGM===true;
const owns=(document,user)=>Boolean(user)&&(isGM(user)||document?.testUserPermission?.(user,"OWNER")===true);
const builtVehicle=actor=>actor?.type==="vehicle"&&actor.system?.initialized===true;

// Whether the sheet is editable at all for this user. `state.editable` is the sheet's own answer (Foundry's
// `isEditable`, which also knows about locked compendiums); without it, ownership decides.
function editable(document,user,state) {
  if(state?.rulesSupported===false||state?.concealed===true)return false;
  return typeof state?.editable==="boolean"?state.editable:owns(document,user);
}

// A field's path as the locks name it: without the leading "system.". Null for a field outside `system`.
const systemPath=path=>typeof path!=="string"?null:path==="system"?"":path.startsWith("system.")?path.slice(7):null;

// Whether `user` may edit the field at `path` ("system.speed", "name") on `document` (an Actor or an Item).
// `state` is {editable, rulesSupported, concealed, encounterActive}; every part of it may be left out.
export function recordFieldPermitted(document,path,user,state={}) {
  if(!document||typeof path!=="string"||path===""||!editable(document,user,state))return false;
  const field=systemPath(path),gm=isGM(user),active=state?.encounterActive===true;
  // The name, the picture and the like: open to whoever may edit the record.
  if(field===null)return true;
  // The whole of `system` at once is a correction only the GM makes.
  if(field==="")return gm;
  const item=document.documentName==="Item"||document.documentName!=="Actor"&&["weapon","component"].includes(document.type);
  if(!item&&document.type==="vehicle") {
    // Calculated by the build and the refresh: nobody types these in.
    if(CALCULATED_VEHICLE_FIELDS.some(name=>under(field,name)||under(name,field)))return false;
    const current=readPath(document.system,field),refusal=vehicleUpdateRefusal(document,{[`system.${field}`]:current===undefined?null:current},user);
    // The wheel-count floor is a check of the value typed, not of who may type it.
    if(refusal!==null&&refusal!==LAND_WHEELS_MIN)return false;
  } else if(!item&&document.type==="driver") {
    // What the token stands for is fixed while an encounter runs, for the GM too.
    if(active&&under(field,"onFoot"))return false;
  } else if(itemUpdateRefusal(document,{[`system.${field}`]:readPath(document.system,field)??null},user)!==null)return false;
  // While an encounter runs the game keeps the record: a player's hand edits wait, apart from the notes.
  if(active&&!gm&&!under(field,"notes"))return false;
  return true;
}

// Whether parts may be added to or taken off a vehicle outright: freely before the first build, and afterwards by
// the GM alone, as a correction that costs nothing (Sacha's rulings on #236 and #23). Players buy and refit through
// the paid services instead.
export const equipmentAddPermitted=(vehicle,user)=>!builtVehicle(vehicle)||isGM(user);
export const equipmentRemovePermitted=equipmentAddPermitted;
// The same question for one installed part.
export const itemPresencePermitted=(item,user)=>itemPresenceRefusal(item,user)===null;

// The answers a sheet needs in one place.
export function recordPermissions(document,user,state={}) {
  const canEdit=editable(document,user,state),gm=isGM(user),vehicle=document?.type==="vehicle"&&document?.documentName!=="Item";
  // While an encounter runs a player changes nothing by hand, parts included; the GM still corrects.
  const outright=canEdit&&vehicle&&(state?.encounterActive!==true||gm);
  return {editable:canEdit,gm,built:vehicle?builtVehicle(document):builtVehicle(document?.parent),
    addAllowed:outright&&equipmentAddPermitted(document,user),removeAllowed:outright&&equipmentRemovePermitted(document,user),
    // Service funds, ledger and stock: typed in by the GM only; everyone else goes through refit work.
    serviceEditable:canEdit&&vehicle&&gm,
    field:path=>recordFieldPermitted(document,path,user,state)};
}
