// SPDX-License-Identifier: GPL-3.0-only
// A person on a vehicle is still on foot. A climb at roof height supplies the usual vertical reach,
// while two token ids and the landing point bind just this square to just this vehicle.
import {behindRoof,roofCheck,roofPosition} from "../rules/roof-landing.mjs";
import {counterPoint} from "../rules/geometry.mjs";
import {climbRecord} from "../rules/climbing.mjs";
import {landingDestination} from "../rules/falls.mjs";
import {counterElevation,sceneLevelFloors} from "./cloud-lines.mjs";
import {vehicleBodyHeight} from "./climb-height.mjs";
import {levelOf} from "./evening-out.mjs";
import {encounterScene} from "./encounter-scene.mjs";
import {failureText,gmNotice} from "./gm-notice.mjs";

// Read the landing square again after all dice. Return only plain data, including the vehicle's pose.
export function roofBelow(foot,point,feet,state,tokenPose,{edge=false}={}) {
  if(!foot)return null;
  const scene=foot.parent,from=counterElevation(foot),current=levelOf(foot);
  const {to:ground,level}=edge?landingDestination(sceneLevelFloors(scene),from,current,feet):{to:from,level:current};
  const candidates=[];
  for(const token of scene.tokens) {
    const car=token.actor;
    if(car?.type!=="vehicle"||!state.participants.includes(car.uuid)||car.system.destroyed)continue;
    if(levelOf(token)!==level)continue;
    if(Math.abs(counterElevation(token)-ground)>1e-6)continue;
    const shape=tokenPose(token),position=roofPosition(shape,point);
    if(!position)continue;
    const height=vehicleBodyHeight(token);
    if(height>feet+1e-6)continue;
    const {body,bed}=car.system.design;
    candidates.push({vehicle:token.uuid,foot:foot.uuid,name:car.name,height,body,bed,speed:car.system.speed,
      weather:state.firingWeather,shape,length:shape.length,level:levelOf(token),...position});
  }
  return candidates.sort((a,b)=>b.height-a.height||a.vehicle.localeCompare(b.vehicle))[0]??null;
}

export async function dropOnRoof(target,state,{roll,rollReport}) {
  const dice=await roll("2d6"),check=roofCheck(target,dice.total);
  const notice=check.success&&check.noticeRoll?await roll("1d6"):null;
  const result=`${rollReport("2d6",dice)} less ${check.penalty} against ${check.target}`;
  if(!check.success)return {text:`misses ${target.name} (${result})`,climb:null};
  const {vehicle,foot,forward,right,height,name}=target;
  const climb={encounter:state.id,region:"roof:"+vehicle,name,height,top:height,roof:{vehicle,foot,forward,right}};
  const seen=notice?`, notice ${rollReport("1d6",notice)}${notice.total===1?", unnoticed":", noticed"}`:", noticed";
  return {climb,text:`lands prone on ${name} (${result}${seen})`};
}

// A miss and a jump off a roof both put the person on the road behind the vehicle.
export async function placeBehind(foot,shape,{tokenPose,updatePose},surface) {
  const own=tokenPose(foot),point=behindRoof(shape);
  try {
    await updatePose(foot,{...own.pose,...point},own.scale,surface);
    const now=tokenPose(foot).pose;
    if(Math.hypot(now.x-point.x,now.y-point.y)*own.scale<=1&&
      (!surface||counterElevation(foot)===surface.elevation&&levelOf(foot)===surface.level))return "";
  } catch(error){gmNotice(`Landing square: ${failureText(error)}.`);}
  return "The GM places the counter behind the vehicle.";
}

async function follow(foot,state,{tokenPose,updatePose}) {
  const actor=foot.actor;
  if(actor?.type!=="driver"||actor.system.onFoot===false||!state.participants.includes(actor.uuid))return;
  const roof=climbRecord(actor.system.pedestrian,state)?.roof;
  if(roof?.foot!==foot.uuid)return;
  const vehicle=foot.parent.tokens.find(other=>other.uuid===roof.vehicle);
  if(vehicle?.actor?.type!=="vehicle"||!state.participants.includes(vehicle.actor.uuid))return;
  const shape=tokenPose(vehicle),own=tokenPose(foot);
  if(!Number.isFinite(roof.forward)||!Number.isFinite(roof.right)||Math.abs(roof.forward)>shape.length/2+1e-8||Math.abs(roof.right)>shape.width/2+1e-8)return;
  const point=counterPoint(shape.pose,roof.forward,roof.right),elevation=counterElevation(vehicle),level=levelOf(vehicle);
  const close=()=>{const at=tokenPose(foot).pose;return Math.hypot(at.x-point.x,at.y-point.y)*own.scale<=0.72&&counterElevation(foot)===elevation&&levelOf(foot)===level;};
  if(close())return;
  await updatePose(foot,{...own.pose,...point},own.scale,{elevation,...(level?{level}:{})});
  if(!close())throw new Error("The counter did not follow its vehicle.");
}

// A native token edit can arrive during a command. Serialize and read the latest pose each time.
let pending=Promise.resolve();
export function followRoofs(deps) {
  pending=pending.then(async()=>{
    const state=deps.encounter();
    if(!state.active)return;
    for(const foot of encounterScene(state)?.tokens??[]) {
      if(!foot.actor?.system?.pedestrian?.climb?.roof)continue;
      try{await follow(foot,state,deps);}
      catch(error){gmNotice(`${foot.actor.name}: check their position on the vehicle (${failureText(error)}).`);}
    }
  }).catch(error=>gmNotice(`Checking vehicle roofs: ${failureText(error)}.`));
  return pending;
}
