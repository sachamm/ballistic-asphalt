// SPDX-License-Identifier: GPL-3.0-only
import {SIDECAR_SIZE,releasePose,sidecarTravel,sidecarTurn} from "../rules/loose-sidecar.mjs";
import {fieldLevelData} from "../rules/field-levels.mjs";
import {fireInsulated,fireproofCase} from "../rules/fire-insulation.mjs";
import {damageModifier} from "../rules/collision.mjs";
import {isLastPhase} from "../rules/ruleset.mjs";
import {activeRuleset} from "./ruleset.mjs";
import {encounterScene,encounterCounters} from "./encounter-scene.mjs";

const ID="ballistic-asphalt";
function placement(entry,scene) {
  const scale=scene.grid.size*15/scene.grid.distance,size=scale*SIDECAR_SIZE;
  const {x,y,rotation}=entry.pose;
  return {x:Math.round(x*scale-size/2),y:Math.round(y*scale-size/2),rotation};
}
export async function placeSidecar(entry,token,geometry,state) {
  if(token.parent?.id!==encounterScene(state)?.id)throw new Error("Release the sidecar on the encounter scene.");
  const scene=token.parent,source=token.toObject(true);
  Object.assign(entry,{scene:scene.id,level:source.level??null,elevation:source.elevation??0,
    released:state.turn+":"+state.phase,pose:releasePose(geometry,entry.side)});
  await createCounter(entry,scene);
}

async function createCounter(entry,scene) {
  const size=scene.grid.size*15/scene.grid.distance*SIDECAR_SIZE;
  const [drawing]=await scene.createEmbeddedDocuments("Drawing",[{...placement(entry,scene),
    shape:{type:"r",width:size,height:size},fillType:1,fillColor:"#9b4c21",fillAlpha:0.85,strokeColor:"#ffd68c",strokeWidth:2,
    text:"SC",fontSize:Math.max(8,Math.round(size/3)),textColor:"#ffffff",locked:true,...fieldLevelData(entry.level),
    flags:{[ID]:{sidecar:entry.id}}}]);
  if(!drawing?.id)throw new Error("The sidecar counter was not created.");
  entry.marker=drawing.id;
}
export async function removeSidecars(state) {
  const scene=encounterScene(state);
  const ids=(state.detachedSidecars??[]).filter(entry=>entry.marker&&scene?.drawings.get(entry.marker)?.getFlag(ID,"sidecar")===entry.id).map(entry=>entry.marker);
  if(ids.length)await scene.deleteEmbeddedDocuments("Drawing",ids);
}

// The normal shot planner needs a counter's saved rectangle, level and scene.
// No second Actor or linked Token is needed for the passenger's fire.
export function firingCounter(entry,state,actor) {
  const scene=encounterScene(state);
  if(!scene||scene.id!==entry.scene||scene.drawings.get(entry.marker)?.getFlag(ID,"sidecar")!==entry.id)throw new Error("The loose sidecar counter is missing.");
  const width=SIDECAR_SIZE*15/scene.grid.distance;
  const source={...placement(entry,scene),level:entry.level,elevation:entry.elevation,width,height:width};
  return {id:entry.marker,actor,parent:scene,...source,toObject:()=>source};
}

async function applyEffect(effect,cycle,entry,state,{roll,injure,damage},reports) {
  const passenger=entry.passenger?game.actors.get(entry.passenger):null;
  if(effect.ignition) {
    if((await roll("1d6")).total>=4){entry.burning=true;reports.push("The loose sidecar catches fire");}
    return;
  }
  const amount=effect.landing?Math.floor((await roll(effect.landing)).total*damageModifier(entry.weight)):
    effect.damage?(await roll(effect.damage)).total:/^\d+$/.test(effect.tire)?Number(effect.tire):(await roll(effect.tire)).total;
  if(effect.tire||effect.side==="wheels") {
    entry.tire=Math.max(0,entry.tire-amount);
    reports.push("Sidecar tire "+entry.tire+" DP left");
  } else if(amount)reports.push(await damage(cycle,{side:effect.side,amount,collision:true},state,passenger));
  if(passenger&&effect.landing)reports.push(await injure(passenger,1,state,{physicalImpact:true,cause:"sidecar vault landing"}));
}

export async function advanceSidecars(state,deps) {
  const reports=[],scene=encounterScene(state),lastPhase=isLastPhase(state,activeRuleset(state));
  const detached=state.detachedSidecars??[];
  for(let index=0;index<detached.length;index++) {
    const entry=detached[index];
    if(!scene||entry.pose&&entry.scene!==scene.id) {
      reports.push("Loose sidecar skipped because its scene is unavailable");
      continue;
    }
    const cycle=await fromUuid(entry.cycleUuid);
    if(!cycle||cycle.system.sidecar?.attached) {
      await removeSidecars({...state,detachedSidecars:[entry]});
      detached.splice(index--,1);
      await deps.saveEncounter(state);
      reports.push("Removed a loose sidecar record because its cycle is missing or still attached");
      continue;
    }
    if(!entry.pose) {
      // Old encounters saved only speed. Start beside the cycle at its first available position.
      const tokens=encounterCounters(cycle,state),token=tokens.length===1?tokens[0]:null;
      if(!token||token.parent?.id!==scene.id) {
        reports.push("Place the cycle on the encounter scene to resume its loose sidecar");
        continue;
      }
      const geometry=deps.tokenPose(token);
      Object.assign(entry,{heading:geometry.pose.rotation,weight:deps.designFor(cycle).sidecar.weight,tire:deps.designFor(cycle).tireDP});
      await placeSidecar(entry,token,geometry,state);
    }
    if(scene.drawings.get(entry.marker)?.getFlag(ID,"sidecar")!==entry.id)await createCounter(entry,scene);
    const marker=scene.drawings.get(entry.marker);
    const stamp=state.turn+":"+state.phase;
    if(entry.advanced===stamp) {
      if(entry.resolving)reports.push("Sidecar crash resolution was interrupted. Check the sidecar and passenger for outstanding effects. Damage was not repeated");
      continue;
    }
    const travel=sidecarTravel(entry,state);
    let next=travel.next;
    if(lastPhase&&next.speed>0) {
      const dice=(await deps.roll("2d6")).total;
      const {result}=sidecarTurn(next,dice);
      const direction=result.kind==="skid"?1:(await deps.roll("1d6")).total<=3?-1:1;
      const inches=result.kind==="vault"?(await deps.roll("1d6")).total:1;
      next=sidecarTurn(next,dice,direction,inches).next;
      reports.push("Loose sidecar, Crash Table 1: 2d6 "+dice+", adjusted "+result.total+" ("+result.kind+"), "+next.speed+" mph");
    }
    // A cancelled Drawing write has no damage to undo. The position is
    // absolute, so repeating it after a lost reply cannot move twice.
    if(travel.distance) {
      const patch=placement(next,scene);
      await marker.update(patch);
      if(!Object.entries(patch).every(([key,value])=>marker[key]===value))throw new Error("The sidecar counter did not move.");
    }
    next.advanced=stamp;
    // Save a guard before the first irreversible write. On a partially
    // applied crash, a retry reports the interruption instead of replaying it.
    if(travel.effects.length||next.burning&&lastPhase) {
      state.detachedSidecars[index]={...next,resolving:true};
      await deps.saveEncounter(state);
    }
    for(const effect of travel.effects)await applyEffect(effect,cycle,next,state,deps,reports);
    if(next.burning&&lastPhase) {
      const passenger=game.actors.get(next.passenger);
      const losses=Object.fromEntries(Object.entries(cycle.system.sidecarArmor).map(([face,armor])=>["system.sidecarArmor."+face+".value",Math.max(0,armor.value-1)]));
      const items=cycle.items.contents.filter(item=>item.system.onSidecar&&item.system.durability?.value>0&&!fireInsulated(item.system)&&!fireproofCase(item.system))
        .map(item=>({_id:item.id,"system.durability.value":item.system.durability.value-1}));
      await cycle.update({...losses,items});
      next.tire=Math.max(0,next.tire-1);
      if(passenger)reports.push(await deps.injure(passenger,1,state,{vehicleFire:true,cause:"sidecar fire"}));
      reports.push("The loose sidecar burns");
    }
    const recorded=()=>cycle.system.sidecar.detachedSpeed===next.speed&&cycle.system.sidecar.tire===next.tire;
    if(!recorded()) {
      await cycle.update({"system.sidecar.detachedSpeed":next.speed,"system.sidecar.tire":next.tire});
      if(!recorded())
        throw new Error("The loose sidecar's speed or tire was not saved. Check the cycle before continuing.");
    }
    delete next.resolving;
    state.detachedSidecars[index]=next;
    await deps.saveEncounter(state);
  }
  return reports;
}
