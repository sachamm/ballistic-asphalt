// SPDX-License-Identifier: GPL-3.0-only
import {counterCorners,counterPoint,normalizeAngle} from "./geometry.mjs";
import {crashResult} from "./handling.mjs";
import {movementSchedule} from "./movement.mjs";
import {detachedSidecarStep} from "./cycles-trikes.mjs";
import {ramDice} from "./collision.mjs";
import {vaultQuarters} from "./crash-endings.mjs";

export const SIDECAR_SIZE=0.5;
export function releasePose({pose,width},side) {
  return {...counterPoint(pose,0,(side==="left"?-1:1)*(width+SIDECAR_SIZE)/2),rotation:pose.rotation};
}

// Classic pp. 22-23, 53. The moving obstacle uses the same contact rules
// as a fallen wheel. Its passenger and equipment stay with the frame.
export function sidecarObstacles(state,scene,position,scale) {
  return (state.detachedSidecars??[]).flatMap(entry=>{
    if(!entry.pose||entry.scene!==scene||entry.level!=null&&entry.level!==position.level||entry.elevation!==(position.elevation??0)||entry.crash?.kind==="vault"&&entry.crash.started)return [];
    const points=counterCorners(entry.pose,SIDECAR_SIZE,SIDECAR_SIZE).flatMap(p=>[p.x*scale,p.y*scale]);
    return [{id:entry.marker,name:"Loose sidecar",terrain:{kind:"obstacle",immovable:true},shapes:[{type:"polygon",points}]}];
  });
}

// Resolve the movement just finished. Release is a firing action, after
// movement. A new crash starts on the next phase that actually has travel.
export function sidecarTravel(entry,{turn,phase}) {
  const next={...entry},effects=[];
  const distance=entry.released===turn+":"+phase?0:movementSchedule(entry.speed)[phase-1];
  if(distance) {
    next.pose={...counterPoint({...entry.pose,rotation:entry.heading},distance),rotation:entry.pose.rotation};
    const crash=entry.crash;
    if(crash) {
      const {kind,direction}=crash;
      if(!crash.started&&crash.tireDamage!=="0"&&crash.tireDamage)effects.push({tire:crash.tireDamage});
      if(kind==="skid") {
        next.speed=Math.max(0,next.speed-crash.deceleration);
        next.crash=next.speed&&crash.followup?{...crash,started:true,distance:crash.followup,followup:0,deceleration:crash.followupDeceleration}:null;
      } else {
        next.crash={...crash,started:true};
        for(let inch=0;inch<distance;inch++) {
          const current=next.crash;
          if(current.kind==="spin"||current.kind==="roll"&&!crash.started&&!inch)next.pose.rotation=normalizeAngle(next.pose.rotation+90*direction);
          if(current.kind==="roll") {
            if(current.ignition&&!crash.started&&!inch)effects.push({ignition:true});
            const faces=direction>0?["right","top","left","underbody"]:["left","top","right","underbody"];
            const side=faces[(next.quarters??0)%4];
            effects.push(side==="underbody"?{tire:"1d6"}:{side,damage:"1d6"});
            next.quarters=(next.quarters??0)+1;
          } else if(current.kind==="vault") {
            current.remaining-=Math.min(1,distance-inch);
            if(current.remaining<=0) {
              const {count,modifier}=ramDice(current.launchSpeed);
              next.quarters=vaultQuarters(current.inches);
              effects.push({landing:count+"d6"+(modifier||""),side:next.quarters%4?"top":"wheels"});
              next.crash={kind:"roll",direction,total:current.total,firePenalty:null,started:true};
            }
          }
        }
      }
    }
  }
  return {next,effects,distance};
}

export function sidecarTurn(entry,dice,direction=1,inches=1) {
  const rolling=["roll","spin"].includes(entry.crash?.kind);
  const speed=rolling?Math.max(0,entry.speed-20):detachedSidecarStep(entry.speed).nextSpeed;
  const result=crashResult({table:1,dice,speed:entry.speed,difficulty:3});
  const crash=entry.crash&&entry.crash.total>result.total?entry.crash:{
    ...result,direction,...(result.kind==="vault"?{inches,remaining:inches,launchSpeed:entry.speed}:{})
  };
  return {result,next:{...entry,speed,crash:speed?crash:null,turn:entry.turn+1}};
}

export const looseSeat=(person,state)=>state.detachedSidecars?.find(entry=>entry.passenger===person.id&&entry.pose&&(!person.system.seatedVehicle||person.system.seatedVehicle===entry.cycleUuid));
