// SPDX-License-Identifier: GPL-3.0-only
// Compendium (1990), p. 91. A cargo opening removes a whole side's protection.
// The smaller doors used for boarding have a separate clock and damage rule.
import {isOversizedBody} from "./oversized.mjs";
import {facingSurface} from "./armor-locations.mjs";

const part=item=>item.system??item;
const fitted=item=>part(item).kind==="cargoDoor"&&part(item).location!=="cargo";
const sides=["left","right"];
const supported=body=>body==="van"||isOversizedBody(body);

export function cargoDoorErrors(items,body) {
  const doors=items.filter(fitted).map(part);
  if(!doors.length)return [];
  const errors=[];
  if(!supported(body))errors.push("Side cargo doors fit vans and oversized vehicles.");
  if(doors.some(door=>door.onSidecar||!sides.includes(door.mount)))errors.push("Fit each cargo door on the left or right of the main body.");
  if(doors.some(door=>(door.quantity??1)!==1)||new Set(doors.map(door=>door.mount)).size!==doors.length)
    errors.push("Fit at most one cargo door per side.");
  return errors;
}

// A request in turn N completes after all damage for N+1, as N+2 begins.
export function cargoDoorStatus(item,state) {
  const change=part(item).cargoDoorMove;
  if(!state?.active||!change?.encounter||change.encounter!==state.id||!Number.isSafeInteger(change.turn)||typeof change.open!=="boolean")
    return {open:false,moving:false};
  const moving=state.turn<change.turn;
  return {open:moving?!change.open:change.open,moving};
}

export function cargoDoorView(items,body,state) {
  const valid=!cargoDoorErrors(items,body).length;
  return items.filter(fitted).map(item=>{
    const data=part(item),{moving,open}=cargoDoorStatus(item,state);
    const status=moving?`${open?"Closing":"Opening"} at the end of turn ${data.cargoDoorMove.turn-1}`:open?"Open":"Closed";
    return {id:item.id,side:data.mount,status,open,canMove:valid&&!moving&&data.durability?.value>0};
  });
}

// Keep the plate's actual points on the record. Both halves of a long side
// lose their protection together. A separate armored weapon box is unaffected.
export function cargoSideOpen(items,body,face,state) {
  const side=facingSurface(face);
  return supported(body)&&sides.includes(side)&&items.some(item=>fitted(item)&&!part(item).onSidecar&&part(item).mount===side&&cargoDoorStatus(item,state).open);
}
