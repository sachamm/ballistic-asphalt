// SPDX-License-Identifier: GPL-3.0-only
import {choice,finite,die} from "./validation.mjs";
export function boardingDuration(action,{seat=false,harness=false}={}) {
  choice(action,["door","enter","exit","start"],"boarding action");
  return action==="start"?15:seat&&harness?action==="enter"?25:action==="exit"?15:5:5;
}
export function besideDoor(person,vehicle,side,length=1,width=0.5) {
  choice(side,["left","right"],"door side");const radians=vehicle.rotation*Math.PI/180,dx=person.x-vehicle.x,dy=person.y-vehicle.y;
  const right=dx*Math.cos(radians)+dy*Math.sin(radians),forward=dx*Math.sin(radians)-dy*Math.cos(radians),sign=side==="left"?-1:1;
  return Math.abs(forward)<=length/2+0.125+1e-8&&right*sign>=width/2-1e-8&&right*sign<=width/2+0.25+1e-8;
}
export function openDoorDamage(amount,{open=false,area=false,dice=6}={}) {
  finite(amount,"Damage",{min:0,integer:true});
  if(!open)return {armor:amount,direct:0};
  if(area)return {armor:Math.floor(amount/2),direct:Math.ceil(amount/2)};
  die(dice);return dice<=3?{armor:0,direct:amount}:{armor:amount,direct:0};
}
