// SPDX-License-Identifier: GPL-3.0-only
import {finite} from "./validation.mjs";
export function martialArts(level=-1) {
  finite(level,"Martial arts level",{min:-1,integer:true});
  return level<0?{attacks:1,toHit:0,damage:0}:{attacks:2+Math.floor(level/3),toHit:Math.floor((level+2)/3),damage:Math.floor((level+1)/3)};
}
export function meleeAdjacent(first,second,{length=0.25,width=0.25,squares=1}={}) {
  finite(squares,"Melee reach squares",{min:1,integer:true});
  const angle=(second.rotation??0)*Math.PI/180,dx=first.x-second.x,dy=first.y-second.y;
  const across=Math.abs(dx*Math.cos(angle)+dy*Math.sin(angle)),along=Math.abs(dx*Math.sin(angle)-dy*Math.cos(angle));
  const reach=0.125*(Math.abs(Math.cos(angle))+Math.abs(Math.sin(angle)))+(squares-1)*0.25;
  return Math.hypot(dx,dy)>1e-8&&across<=width/2+reach+1e-8&&along<=length/2+reach+1e-8&&!(across<width/2-1e-8&&along<length/2-1e-8);
}
export function meleeDamage(die,{object=false,vehicle=false,bonus=0}={}) {
  finite(die,"Damage die",{min:1,max:6,integer:true});finite(bonus,"Martial damage",{min:0,integer:true});
  // Keep the fist's explicit possibility of no injury. A held object is a
  // weapon against a person, so the p.45 minimum successful weapon hit applies.
  return vehicle?Math.max(0,die-5):Math.max(object?1:0,die-(object?4:5)+bonus);
}
