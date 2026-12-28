// SPDX-License-Identifier: GPL-3.0-only
import {choice,finite,die} from "./validation.mjs";
import {ramDice} from "./collision.mjs";
import {CLASSIC_RULESET,isDeluxeRuleset,scalePhases} from "./ruleset.mjs";
import {deluxeOffroadBailoutSpeed} from "./deluxe/handling.mjs";
export function boardingDuration(action,{seat=false,harness=false,ruleset=CLASSIC_RULESET}={}) {
  choice(action,["door","enter","exit","start"],"boarding action");
  const base=action==="start"?15:seat&&harness?action==="enter"?25:action==="exit"?15:5:5;
  return scalePhases(base,ruleset);
}
export function besideDoor(person,vehicle,side,length=1,width=0.5) {
  choice(side,["left","right"],"door side");const radians=vehicle.rotation*Math.PI/180,dx=person.x-vehicle.x,dy=person.y-vehicle.y;
  const right=dx*Math.cos(radians)+dy*Math.sin(radians),forward=dx*Math.sin(radians)-dy*Math.cos(radians),sign=side==="left"?-1:1;
  return Math.abs(forward)<=length/2+0.125+1e-8&&right*sign>=width/2-1e-8&&right*sign<=width/2+0.25+1e-8;
}
/** The quarter-inch square nearest the middle of that side's door, or null when a diagonal vehicle leaves none. */
export function doorSquare(vehicle,side,length=1,width=0.5) {
  const radians=vehicle.rotation*Math.PI/180,out=(side==="left"?-1:1)*(width/2+0.125);
  const x=vehicle.x+out*Math.cos(radians),y=vehicle.y+out*Math.sin(radians),snap=value=>Math.round((value-0.125)*4)/4+0.125;
  const near=[];
  for(const dx of [0,-0.25,0.25])for(const dy of [0,-0.25,0.25])near.push({x:snap(x)+dx,y:snap(y)+dy});
  return near.filter(point=>besideDoor(point,vehicle,side,length,width)).sort((a,b)=>Math.hypot(a.x-x,a.y-y)-Math.hypot(b.x-x,b.y-y))[0]??null;
}
export function openDoorDamage(amount,{open=false,area=false,dice=6}={}) {
  finite(amount,"Damage",{min:0,integer:true});
  if(!open)return {armor:amount,direct:0};
  if(area)return {armor:Math.floor(amount/2),direct:Math.ceil(amount/2)};
  die(dice);return dice<=3?{armor:0,direct:amount}:{armor:amount,direct:0};
}
// Classic p. 45: a rider jumping from a moving vehicle is injured as though hit
// by a damage-modifier-1 vehicle travelling 10 mph slower. The ram dice come
// from the shared collision chart; an off-road landing (p. 24) uses a separate
// sideswipe procedure that this profile leaves to GM adjudication.
export function vehicleJumpImpact(speed,{surface="paved",ruleset=CLASSIC_RULESET}={}) {
  finite(speed,"Vehicle speed",{min:-600,max:600});
  if(speed===0)throw new Error("Use the ordinary exit for a stopped vehicle.");
  if(surface==="offroad") {
    if(!isDeluxeRuleset(ruleset))throw new Error("Off-road jumps use a separate sideswipe procedure; the GM records that injury.");
    const collisionSpeed=deluxeOffroadBailoutSpeed(speed),dice=ramDice(collisionSpeed);
    return {collisionSpeed,dice,modifier:1,formula:dice.count?`${dice.count}d6${dice.modifier<0?dice.modifier:dice.modifier>0?`+${dice.modifier}`:""}`:""};
  }
  const collisionSpeed=Math.max(0,Math.abs(speed)-10),dice=ramDice(collisionSpeed);
  return {collisionSpeed,dice,modifier:1,formula:dice.count?`${dice.count}d6${dice.modifier<0?dice.modifier:dice.modifier>0?`+${dice.modifier}`:""}`:""};
}
export function vehicleJumpInjury(impact,total) {
  if(!impact.dice.count)return 0;
  finite(total,"Jump damage roll",{integer:true});
  return Math.max(0,total)*impact.modifier;
}
