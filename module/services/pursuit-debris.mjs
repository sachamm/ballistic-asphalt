// SPDX-License-Identifier: GPL-3.0-only
// The highway chase of Classic (2014) pp. 5-6, run by the GM from the lead car's sheet: the die for a road fork and the
// six debris counters a pursuer drops ahead of it. The rules are in module/rules/pursuit.mjs. The counters are debris
// Regions like an exploding car's, made in one call, so either all of them are asked for or none is.
import {forkResult,forkRolls,pursuitScatter,PURSUIT_AHEAD} from "../rules/pursuit.mjs";
import {SCATTER_MAX_DROPS} from "../rules/debris-scatter.mjs";
import {finite} from "../rules/validation.mjs";
import {boardInches,scatterRequest,tableCounters,uniformDraw} from "./debris-production.mjs";

const WAYS={right:"takes the road to the right",left:"takes the road to the left",choice:"may take either road"};

export async function roadForkCommand(lead,payload,{roll}) {
  if(lead?.type!=="vehicle")throw new Error("Roll for a fork from the lead vehicle's sheet.");
  const angle=finite(Number(payload.angle),"Fork angle",{min:1,max:180});
  if(!forkRolls(angle))return `${lead.name} comes to a fork of ${angle} degrees: no roll, it takes the straighter road.`;
  const total=(await roll("1d6")).total,{way,debris}=forkResult(total);
  return `${lead.name} comes to a fork of ${angle} degrees and rolls ${total}: it ${WAYS[way]}. The others follow or lose it.${debris?" On a 6 the pursuer may drop six debris counters ahead of it (Drop pursuit debris).":""}`;
}

export async function dropPursuitDebris(lead,payload,state,{counter,tokenPose,uniform=uniformDraw}) {
  if(lead?.type!=="vehicle")throw new Error("Drop pursuit debris from the lead vehicle's sheet.");
  const token=counter(lead);
  if(!token)throw new Error(`${lead.name} needs one counter on a scene before debris can be dropped ahead of it.`);
  const {scene,shape,blockers,level,elevation,unread}=tableCounters(token,tokenPose);
  // Ahead is the way it is going: a car in reverse leads with its rear.
  const pose=lead.system.speed<0?{...shape.pose,rotation:shape.pose.rotation+180}:shape.pose;
  const {placed}=pursuitScatter({lead:{pose,length:shape.length,width:shape.width},ahead:finite(Number(payload.ahead??PURSUIT_AHEAD),"Distance ahead"),bounds:boardInches(scene,shape.scale),blockers,uniform});
  const drop=foundry.utils.randomID(),found=placed.filter(Boolean);
  const requests=found.map((at,index)=>scatterRequest({scale:shape.scale,level,elevation},at,{state,source:`${state.id}:pursuit:${drop}:${index}`,label:`Pursuit debris ahead of ${lead.name} (turn ${state.turn})`,placement:"pursuit"}));
  if(!requests.length)throw new Error(`No debris counter could be placed ahead of ${lead.name} in ${SCATTER_MAX_DROPS} drops each. Aim nearer or farther, or place them by hand.`);
  await scene.createEmbeddedDocuments("Region",requests,{keepId:true});
  const saved=requests.filter(request=>scene.regions.get(request._id)).length;
  if(saved!==requests.length)throw new Error(`${saved} of ${requests.length} debris counters were confirmed on ${scene.name??"the scene"}. Check the scene before dropping any more.`);
  const missing=placed.length-found.length;
  return `${saved} debris counter${saved===1?"":"s"} dropped ahead of ${lead.name}, none closer than 6 inches.${missing?` ${missing} could not be placed after ${SCATTER_MAX_DROPS} drops each: place ${missing===1?"it":"them"} by hand.`:""}${unread?` ${unread} debris or obstacle Region${unread===1?"":"s"} could not be read and ${unread===1?"was":"were"} not avoided.`:""}`;
}
