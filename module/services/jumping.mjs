// SPDX-License-Identifier: GPL-3.0-only
// GM-adjudicated jump landing (Classic pp. 15-16). The GM positions the
// counter at the landing point; this service applies the sourced landing
// consequences: one 1d6 check per eligible tire, then the landing hazard.
import {jumpLaunch,jumpLanding,LANDING_SLOPES} from "../rules/jumping.mjs";
import {finite,choice} from "../rules/validation.mjs";

// Read-only admission, safe to run before any derived handling refresh.
export function jumpLandingInputs(payload={}) {
  const angle=finite(payload.angle,"Takeoff ramp angle",{min:0,max:90});
  const slope=choice(payload.slope??"level",LANDING_SLOPES,"landing slope");
  return {angle,slope};
}

// The takeoff speed is the vehicle's current speed: an airborne vehicle cannot
// accelerate or decelerate, so it lands at the speed it launched.
export function planJumpLanding(actor,payload) {
  const {angle,slope}=jumpLandingInputs(payload);
  const speed=Math.abs(actor.system.speed);
  const launch=jumpLaunch({speed,angle});
  if(!launch.launches)throw new Error(launch.angleBand==="none"
    ?`A ${angle} degree incline cannot launch a jump; ramps must be 15 to 45 degrees.`
    :`At ${speed} mph the vehicle does not leave the ramp; a jump needs more than 20 mph.`);
  const solid=actor.system.design?.tire==="solid";
  const tires=actor.system.tires.map((tire,index)=>({id:index,corner:tire.corner??null,value:tire.value,solid,wheelLost:Boolean(tire.wheelLost),missing:Boolean(tire.missing)}));
  return {angle,slope,speed,launch,tires};
}

const eligible=tire=>!tire.solid&&!tire.wheelLost&&!tire.missing&&tire.value>0;

export async function resolveJumpLanding(actor,payload,state,{roll,updateTires,applyControl,heading}) {
  const plan=planJumpLanding(actor,payload);
  const rolled=[];
  for(const tire of plan.tires)rolled.push(eligible(tire)?{...tire,roll:(await roll("1d6")).total}:tire);
  const landing=jumpLanding({distanceFeet:plan.launch.feet,slope:plan.slope,tires:rolled});
  const lines=[`${actor.name}: jump landing from a ${plan.angle} degree ramp at ${plan.speed} mph, ${plan.launch.feet} ft (${plan.launch.inches}") of flight, ${plan.slope} landing`];
  const checks=landing.tireChecks.map(check=>{
    const label=actor.system.tires[check.id].label??`Tire ${check.id+1}`;
    return check.eligible?`${label} 1d6 ${check.roll}${check.damage?", 1 damage":", no damage"}`:`${label} exempt (${check.exemptReason})`;
  });
  if(checks.length)lines.push(`tire checks: ${checks.join(", ")}`);
  if(landing.totalTireDamage) {
    const tires=actor.system.tires.map(tire=>({...tire.toObject?.()??tire}));
    for(const check of landing.tireChecks)if(check.damage)tires[check.id].value=Math.max(0,tires[check.id].value-check.damage);
    lines.push(...await updateTires(actor,tires,state,heading));
  }
  // Hazards use Crash Table 2 (Classic p. 10). A slope-reduced D0 landing is
  // still checked like the existing GM hazard command, without adding difficulty.
  lines.push(`landing hazard D${landing.difficulty}: ${await applyControl(actor,landing.difficulty,2,state,heading)}`);
  return lines.join("; ");
}
