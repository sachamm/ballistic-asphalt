// SPDX-License-Identifier: GPL-3.0-only
import {bombRelease,bombDistance,bombEffects,bombImpact,bombScatter,bombScatterBand} from "../rules/aerial-ordnance.mjs";
import {attackResult,attackModifiers} from "../rules/combat.mjs";
import {groundShotDeviation} from "../rules/grenades.mjs";
import {isDeluxeRuleset} from "../rules/ruleset.mjs";
import {finite} from "../rules/validation.mjs";
import {levelOf} from "./evening-out.mjs";
import {activeRuleset} from "./ruleset.mjs";

export function planBomb(actor,source,target,payload,state,{tokenPose,visibility,skill,computer,maneuver,hazard,penalty}) {
  const ruleset=activeRuleset(state);
  const altitude=bombRelease(actor.system,actor.items.contents);
  const origin=tokenPose(source).pose,targets=[];
  for(const token of source.parent.tokens.contents) {
    const victim=token.actor;
    if(!victim||victim===actor||levelOf(token)!==levelOf(source)||!state.participants.includes(victim.uuid))continue;
    const pedestrian=victim.type==="driver";
    if(pedestrian?victim.system.onFoot===false:victim.type!=="vehicle"||victim.system.turnState?.heli?.airborne)continue;
    const {pose,width,length}=tokenPose(token);
    targets.push({id:token.uuid,actor:victim.uuid,name:victim.name,body:victim.system.design?.body,bed:victim.system.design?.bed,pose,width,length,pedestrian,speed:Math.abs(victim.system.speed??0)});
  }
  const ground=payload.targetType==="ground";
  const aimed=ground?null:targets.find(t=>t.id===target?.uuid);
  if(!ground&&(!aimed||bombDistance(origin,aimed)>1e-8||!["body","pedestrian"].includes(payload.targetType??"body")))
    throw new Error("Choose a body or pedestrian directly below the aircraft.");
  // Ground release uses the point below the aircraft, never the generic map aim fields.
  const modifiers=attackModifiers({range:altitude,firerSpeed:Math.abs(actor.system.speed),targetSpeed:aimed?.speed??0,
    target:ground?"ground":aimed.pedestrian?"pedestrian":"body",visibility,skill,computer,maneuver,hazard,
    other:penalty+finite(payload.modifier??0,"Other modifier",{min:-30,max:30}),ruleset});
  return {type:"bomb",source,target:ground?null:target,ground,origin,altitude,aimed:aimed?.id,modifiers,
    bystanders:targets,shotCount:1,ruleset};
}
export async function rollBomb(shot,roll,rollDeviation) {
  const ruleset=shot.ruleset??activeRuleset();
  const {kind,toHit,burst}=shot.key.weapon.system;
  const attack=attackResult({dice:(await roll("2d6")).total,toHit,modifiers:shot.modifiers});
  let scatter=null;
  if(!attack.hit) {
    if(isDeluxeRuleset(ruleset)) {
      const band=bombScatterBand(shot.altitude,{ruleset});
      const distRoll=await roll(`${band.dice}d6`);
      const directionDie=(await roll("1d6")).total;
      const sideDie=directionDie>=5?(await roll("1d6")).total:null;
      const result=bombScatter({altitude:shot.altitude,diceRoll:distRoll.total,directionDie,sideDie,ruleset});
      scatter={offset:result.offset,text:`${result.distance}" (${result.direction})`};
    } else {
      scatter=await rollDeviation(roll,groundShotDeviation(attack));
    }
  }
  const point=bombImpact(shot.origin,shot.altitude,scatter?.offset,{ruleset});
  const hits=[],reports=[];
  for(const effect of bombEffects(kind,point,shot.bystanders,shot.aimed,{ruleset})) {
    const damage=await roll(effect.formula);
    hits.push({actorUuid:effect.actor,weapon:true,side:effect.side??"top",amount:damage.total,dice:damage.dice,
      ...(effect.direct?{burst:Boolean(burst)}:{burst:true,personalBurst:effect.pedestrian}),cause:kind});
    reports.push(effect.name+" "+(effect.direct?"direct":"burst")+" "+damage.total);
  }
  const landing="("+point.x.toFixed(2)+", "+point.y.toFixed(2)+")";
  return {attacks:[attack],hits,report:attack.total+" vs "+attack.required+" from "+shot.altitude+" inches. "+
    (scatter?"Scatter "+scatter.text+". ":"")+"Impact "+landing+". "+(reports.join(", ")||"No contact")};
}
