// SPDX-License-Identifier: GPL-3.0-only
import {finite} from "./validation.mjs";
export function fireSuitExposure(turns) {
  finite(turns,"Exposure turns",{min:0,integer:true});const next=turns+1;
  return {turns:next,damage:next>30&&(next-30)%10===0?1:0};
}
export const wornFireSuit=person=>person.items.find(item=>item.id===person.system.wornFireSuit&&item.system.kind==="personalFireSuit"&&item.system.personal&&item.system.durability.value>0);
