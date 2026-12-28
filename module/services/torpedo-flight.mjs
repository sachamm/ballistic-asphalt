// SPDX-License-Identifier: GPL-3.0-only
import {sailingBody} from "../rules/amphibious.mjs";
import {boatDraft,isWaterBody,TORPEDO_RULES} from "../rules/boats.mjs";
import {isHoverBody} from "../rules/hovercraft.mjs";
import {marineNoise} from "../rules/air-marine-fittings.mjs";
import {fieldReachesLevel} from "../rules/field-levels.mjs";
import {phaseStamp} from "../rules/hazards.mjs";
import {navalStep,roundPosition} from "../rules/naval-ordnance.mjs";
import {sonarTargets,decoyEntry,trackDecoy,firstContact,wireCrossings,wireTurn,torpedoDamage} from "../rules/torpedo-flight.mjs";
import {activeRuleset} from "./ruleset.mjs";

const scope="ballistic-asphalt";
function targets(scene,state,round,tokenPose) {
  const boats=[];
  for(const token of scene.tokens.contents??scene.tokens) {
    const actor=token.actor,system=actor?.system,design=system?.design;
    if(!design||!state.participants.includes(actor.uuid)||round.level&&round.level!==token.level)continue;
    const body=sailingBody(system),hover=isHoverBody(body);
    if(system.turnState?.heli?.airborne||!hover&&!isWaterBody(body))continue;
    const foils=Boolean(system.turnState?.boat?.foilsRaised);
    boats.push({...tokenPose(token),actorUuid:actor.uuid,id:token.uuid,name:actor.name,hover,foils,
      draft:hover?0:boatDraft(body,{...design,foilsRaised:foils}),
      audible:!hover&&!system.destroyed&&marineNoise(system,actor.items.contents,0).canHome});
  }
  return boats;
}
function floating(scene,state,level) {
  const fields=[];
  for(const drawing of scene.drawings?.contents??scene.drawings??[]) {
    const data=drawing.getFlag?.(scope,"decoy");
    if(!fieldReachesLevel(drawing.levels,level)||data?.encounter!==state.id||state.spentDecoys?.includes(data.id)||!(data.dp>0))continue;
    const scale=scene.grid.size*15/scene.grid.distance;
    const pose={x:(drawing.x+drawing.shape.width/2)/scale,y:(drawing.y+drawing.shape.height/2)/scale,rotation:drawing.rotation??0};
    fields.push({...data,pose,drawing,dp:state.decoyDamage?.find(d=>d.id===data.id)?.dp??data.dp});
  }
  return fields;
}

async function attract(round,fields,stamp,roll,reports) {
  for(const field of fields) {
    const die=decoyEntry(round,field,stamp)?(await roll("1d6")).total:undefined;
    round=trackDecoy(round,field,stamp,die);
    if(die)reports.push(round.name+" decoy roll "+die+(round.decoyId===field.id?", diverted.":", unaffected."));
  }
  return round;
}

export async function flyTorpedo(start,launcher,beam,state,deps,reports) {
  const {scene,tokenPose,roll,randomIndex,afterSave,facing}=deps;
  let round=start;
  const ruleset=activeRuleset(state),boats=targets(scene,state,round,tokenPose),fields=floating(scene,state,round.level),stamp=phaseStamp(state);
  // Sample the wire on both sides of the move. Keep an uninterrupted foil crossing
  // in the history so neither the second sample nor the next phase rerolls it.
  async function checkWire(current) {
    const source=boats.find(b=>b.id===current.launchToken);
    const crossing=source?wireCrossings(source.pose,current,boats):[];
    let cut=!source||Math.abs(launcher.system.speed)>TORPEDO_RULES.wireMaxLaunchSpeed;
    for(const b of crossing) {
      if(cut)break;
      if(!current.crossing?.includes(b.id))cut=!b.foils||(await roll("1d6")).total<=TORPEDO_RULES.wireCutByHydrofoilChance;
    }
    if(cut)reports.push(current.name+" wire disconnected.");
    return {...current,wireGuided:!cut,crossing:crossing.map(b=>b.id)};
  }
  if(round.wireGuided)round=await checkWire(round);
  if(round.wireGuided)round={...round,bearing:wireTurn(round,round.order??round.bearing)};
  const seeking=round.homing&&!round.wireGuided;
  if(seeking) {
    if(round.decoyId&&!fields.some(f=>f.id===round.decoyId))
      round=trackDecoy(round,{id:round.decoyId,dp:0},stamp);
    round=await attract(round,fields,stamp,roll,reports);
    if(round.decoyId)beam=fields.find(f=>f.id===round.decoyId)?.pose;
    else if(stamp>=(round.straightUntil??0)) {
      const options=sonarTargets(round,boats);
      const lock=options.length>1?options[await randomIndex(options.length)]:options[0];
      round={...round,target:lock?.id??null};
      beam=lock?.pose;
    }
  }
  let next=navalStep(round,{beam:round.wireGuided?null:beam,ruleset});
  if(next.wireGuided)next=await checkWire(next);
  const hit=firstContact(round,next,[...boats,...fields]);
  if(!hit)return seeking?attract(next,fields,stamp,roll,reports):next;
  const damage=await roll(round.damage),amount=torpedoDamage(round,damage.total);
  if(hit.drawing) {
    // Commit the spent id with the movement before removing the scene marker.
    if(amount>=hit.dp) {
      state.spentDecoys=[...(state.spentDecoys??[]),hit.id];
      afterSave.push(async()=>{try{await scene.deleteEmbeddedDocuments("Drawing",[hit.drawing.id]);}
        catch{deps.summaries.push("Remove the spent decoy drawing at "+roundPosition(next)+".");}});
    } else {
      state.decoyDamage=[...(state.decoyDamage??[]).filter(d=>d.id!==hit.id),{id:hit.id,dp:hit.dp-amount}];
    }
    reports.push(round.name+" struck a decoy for "+amount+".");
  } else {
    state.pending.push({actorUuid:hit.actorUuid,attackerUuid:round.source,side:"underbody",weapon:true,
      ...(hit.hover?{skirt:facing(hit.pose,round)}:{}),amount,dice:damage.dice,burst:round.burst,cause:"torpedo"});
    reports.push(round.name+" struck "+hit.name+" for "+amount+" (queued).");
  }
  return null;
}
