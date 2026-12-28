// SPDX-License-Identifier: GPL-3.0-only
// Sunday Drivers (1982) services (#27 Pack V4):
// - dropCarriedHazard: on-foot pedestrian dumps a carried box of mines or spikes (p. 11).
// - resolveStreetScenery: GM resolves street scenery interactions (chains, lamp posts, park trees,
//   overhead walkways, building partitions; pp. 3-5) with persistent encounter state.
import {
  SUNDAY_DRIVERS_SOURCE,CARRIED_HAZARD_SOURCE,CARRIED_HAZARD_WINDOW_RANGE,
  carriedHazardFieldKind,carriedHazardDropCheck,
  chainCollision,lampPostCollision,lampPostWeaponHit,parkTreeCollision,walkwayDamage,walkwayCollapseDamage,partitionDamage
} from "../rules/sunday-drivers.mjs";
import {requireAllowedSource} from "../rules/publications.mjs";
import {choice,finite,nonnegative} from "../rules/validation.mjs";
import {droppedFieldSize} from "../rules/equipment.mjs";
import {hazardState,hazardTiming,phaseStamp} from "../rules/hazards.mjs";
import {fieldLevelData} from "../rules/field-levels.mjs";
import {WATER_DROPPED_WEAPONS,waterDroppedWeaponEffect} from "../rules/terrain.mjs";
import {conscious,controlsAvailable} from "../rules/personal-effects.mjs";
import {representedOnFoot,resting} from "../rules/pedestrians.mjs";
import {worldPublications} from "./publications.mjs";
import {itemPatch,savePerson} from "./person-update.mjs";
import {levelOf,confirmedWrite} from "./evening-out.mjs";
import {droppedFieldWater} from "./terrain-regions.mjs";
import {gmNotice,failureText} from "./gm-notice.mjs";
import {activeRuleset} from "./ruleset.mjs";

const ID="ballistic-asphalt";
const FIELD_COLORS=Object.freeze({mine:"#8c3b3b",spikes:"#6e757d"});

function groundLevelOf(scene,fallbackLevel) {
  const levels=scene?.levels;
  if(!levels||typeof levels.entries!=="function"||levels.size<=1)return fallbackLevel;
  let bestId=fallbackLevel,bestBottom=Infinity;
  for(const [id,level] of levels.entries()) {
    const bottom=Number(level?.elevation?.bottom??0);
    if(bottom<bestBottom){bestBottom=bottom;bestId=id;}
  }
  return bestId;
}

export async function dropCarriedHazard(actor,payload={},state,user,deps) {
  if(actor?.type!=="driver"||!actor.testUserPermission(user,"OWNER"))throw new Error("Own this character to drop mines or spikes.");
  requireAllowedSource("Pedestrian-carried mines and spikes",CARRIED_HAZARD_SOURCE,worldPublications());
  if(!state?.active||!state.participants.includes(actor.uuid))throw new Error("Start an encounter including this pedestrian first.");
  if(payload.phase!==`${state.id}:${state.turn}:${state.phase}`)throw new Error("Use the current encounter phase.");
  if(!representedOnFoot(actor.system,true))throw new Error("Drop carried mines or spikes while on foot.");
  const ped=actor.system.pedestrian??{},ruleset=activeRuleset(state);
  if(!conscious(actor.system)||!controlsAvailable(actor.system,{ruleset})||actor.system.boarding?.encounter||actor.system.personalOperation?.encounter||resting(ped)||ped.standingUntil>phaseStamp(state)||ped.pace==="crawl") {
    throw new Error("Finish the pending action, standing, rest or crawl first.");
  }
  const turnKey=`${state.id}:${state.turn}`;
  if(actor.system.lastFired===turnKey)throw new Error("Already used this turn's firing action.");

  const item=actor.items.get(payload.itemId);
  const fieldKind=carriedHazardFieldKind(item);
  if(!fieldKind||item.system.storedIn||item.system.dropped||(item.system.durability?.value??0)<=0||(item.system.charges?.value??0)<=0) {
    throw new Error("Choose an unstored, unused box of carried mines or spikes.");
  }

  await deps.assertMovementComplete(state);
  const tok=await deps.tokenFor(actor,payload.tokenUuid,user);
  const shape=deps.tokenPose(tok),scene=tok.parent;
  const mode=payload.window?"window":(payload.running||["run","sprint"].includes(ped.pace))?"running":"standing";

  let dropPoint={x:shape.pose.x,y:shape.pose.y};
  if(mode==="window") {
    if(payload.x!==undefined&&payload.y!==undefined) {
      const target={x:finite(payload.x,"Drop target X",{min:0}),y:finite(payload.y,"Drop target Y",{min:0})};
      const dist=Math.hypot(target.x-shape.pose.x,target.y-shape.pose.y);
      if(dist>CARRIED_HAZARD_WINDOW_RANGE+1e-8) {
        throw new Error(`Choose a landing spot within ${CARRIED_HAZARD_WINDOW_RANGE}" of the window.`);
      }
      dropPoint=target;
    }
  }

  const rolled=mode==="standing"?null:await deps.roll("1d6");
  const check=carriedHazardDropCheck({mode,roll:rolled?.total??null});

  await savePerson(actor,{
    "system.lastFired":turnKey,
    ...(mode==="standing"?{"system.pedestrian.pace":"stationary"}:{}),
    items:[itemPatch(item,{"system.charges.value":0,"system.ge":0,"system.dropped":true})]
  },()=>actor.system.lastFired===turnKey&&item.system.charges.value===0,`dropping ${item.name}`);

  const label=fieldKind==="mine"?"mine":"spike";
  if(check.scattered) {
    const why=mode==="window"?"thrown from a window (1–3 on 1d6)":"dropped while running (1 on 1d6)";
    return `${actor.name}: ${item.name} ${why}, rolled ${deps.rollReport("1d6",rolled)} — scattered badly and rendered useless.`;
  }

  const dropLevel=mode==="window"
    ?(typeof payload.level==="string"&&payload.level&&(!scene.levels?.size||scene.levels.has(payload.level))?payload.level:groundLevelOf(scene,levelOf(tok)))
    :levelOf(tok);
  const {length:zL,width:zW}=droppedFieldSize({kind:fieldKind});
  const scale=shape.scale||(scene.grid.size*15/scene.grid.distance);
  const heading=finite(payload.heading??shape.pose.rotation??0,"Heading");
  const waterToken=dropLevel===levelOf(tok)?tok:{...tok,parent:scene,toObject:()=>({...tok.toObject(true),level:dropLevel,elevation:Number(scene.levels?.get?.(dropLevel)?.elevation?.bottom??0)})};
  const water=droppedFieldWater(waterToken,{tokenPose:deps.tokenPose},{x:dropPoint.x,y:dropPoint.y,rotation:heading},{length:zL,width:zW});
  const eff=water.touches&&WATER_DROPPED_WEAPONS.includes(fieldKind)?waterDroppedWeaponEffect(fieldKind,water):null;
  if(eff&&!eff.effective) {
    return `${actor.name}: dropped ${item.name}; the ${label} counter enters water (${water.water.map(r=>r.name).join(", ")}) and has no effect.`;
  }
  const placement=`${state.id}:${item.id}:${state.turn}:${state.phase}`;
  const hazard=hazardState({kind:fieldKind,...hazardTiming(fieldKind,state),created:state.turn,checked:[]},state);
  const drawing={
    ...(eff?.hidden?{hidden:true}:{}),
    x:dropPoint.x*scale-zW*scale/2,
    y:dropPoint.y*scale-zL*scale/2,
    rotation:heading,
    shape:{type:"r",width:zW*scale,height:zL*scale},
    fillType:1,
    fillColor:FIELD_COLORS[fieldKind]??"#737b89",
    fillAlpha:0.4,
    strokeWidth:2,
    ...fieldLevelData(dropLevel),
    flags:{[ID]:{placement,hazard}}
  };
  const created=await confirmedWrite(
    ()=>scene.createEmbeddedDocuments("Drawing",[drawing]),
    ()=>scene.drawings.contents.some(d=>d.getFlag(ID,"placement")===placement)
  );
  if(!created.saved) {
    if(created.error)gmNotice(`${actor.name}: carried ${label} counter placement failed (${failureText(created.error)}).`);
    return `${actor.name}: dropped ${item.name}, but the ${label} counter could not be placed; GM places it by hand.`;
  }
  const rollNote=rolled?` (${deps.rollReport("1d6",rolled)}, held together)`:"";
  return `${actor.name}: dropped ${item.name}${rollNote}; ${label} counter placed at (${Number(dropPoint.x.toFixed(2))}, ${Number(dropPoint.y.toFixed(2))}) (spotted within ${check.spotInches}" unless obscured).`;
}

export async function resolveStreetScenery(actor,payload={},state,user,{roll,rollReport,saveEncounter,applyHazard=null}) {
  if(!user?.isGM)throw new Error("Only the GM can resolve street scenery.");
  if(!state?.active)throw new Error("Start an encounter before resolving street scenery.");
  requireAllowedSource("Sunday Drivers street scenery",SUNDAY_DRIVERS_SOURCE,worldPublications());

  const kind=choice(payload.sceneryKind,["chain","lampPost","parkTree","walkway","partition"],"street scenery kind");
  const sceneryId=typeof payload.sceneryId==="string"&&payload.sceneryId.trim()?payload.sceneryId.trim():`${kind}-1`;
  const records=Array.isArray(state.streetScenery)?state.streetScenery:[];
  const prior=records.find(entry=>entry.id===sceneryId)??{id:sceneryId,kind,damage:0,broken:false};

  const persist=async next=>{
    state.streetScenery=[...records.filter(entry=>entry.id!==sceneryId),next];
    await saveEncounter(state);
  };

  if(kind==="chain") {
    if(prior.broken||prior.postSnapped)return `Street chain (${sceneryId}): already cleared and has no further effect.`;
    const speed=payload.speed!==undefined?nonnegative(Number(payload.speed),"Speed"):Math.abs(actor?.system?.speed??0);
    const target=payload.target??"chain";
    const postIsLampPost=Boolean(payload.postIsLampPost);
    const out=chainCollision({speed,priorDamage:prior.damage??0,target,postIsLampPost});
    await persist({...prior,kind,damage:out.totalDamage,broken:out.broken,postSnapped:out.postSnapped,chainIntactOnGround:out.chainIntactOnGround});
    if(actor?.type==="vehicle") {
      if(applyHazard&&out.hazard>0)await applyHazard(actor,out.hazard);
      // Preserve any greater speed reduction already imposed by a control crash/roll.
      if(Math.abs(actor.system.speed??0)>out.finalSpeed) {
        const signedSpeed=(Math.sign(actor.system.speed||1)*out.finalSpeed)||0;
        await actor.update({"system.speed":signedSpeed});
      }
    }
    const status=out.broken
      ?`chain broken (${out.damage} single / ${out.totalDamage} cumulative); vehicle slows to ${out.finalSpeed} mph and continues`
      :out.postSnapped
        ?`post snapped (${out.damage} pts) leaving chain intact on the ground; vehicle slows to ${out.finalSpeed} mph and continues`
        :`chain holds (${out.damage} pts, ${out.totalDamage}/14 cumulative); vehicle stops`;
    return `Street chain (${sceneryId}, ${target}): D${out.hazard} hazard, ${out.vehicleDamage} pts collision damage (GM applies to vehicle); ${status}.`;
  }

  if(kind==="lampPost") {
    if(prior.broken)return `Lamp post (${sceneryId}): already knocked down or destroyed.`;
    if(payload.weaponHit) {
      const out=lampPostWeaponHit({handWeapon:Boolean(payload.handWeapon),hit:payload.hit!==false});
      await persist({...prior,kind,broken:prior.broken||out.destroyed});
      return `Lamp post (${sceneryId}): weapon fire at ${out.toHitModifier} to hit; ${out.destroyed?"post destroyed":"post remains standing"}.`;
    }
    const speed=payload.speed!==undefined?nonnegative(Number(payload.speed),"Speed"):Math.abs(actor?.system?.speed??0);
    const out=lampPostCollision({speed});
    await persist({...prior,kind,broken:prior.broken||out.knockedDown});
    if(actor?.type==="vehicle") {
      if(applyHazard&&out.hazard>0)await applyHazard(actor,out.hazard);
      if(Math.abs(actor.system.speed??0)>out.finalSpeed) {
        const signedSpeed=(Math.sign(actor.system.speed||1)*out.finalSpeed)||0;
        await actor.update({"system.speed":signedSpeed});
      }
    }
    return `Lamp post (${sceneryId}): D${out.hazard} hazard, ${out.vehicleDamage} pts damage (GM applies to vehicle); ${out.knockedDown?`knocked down (vehicle slows to ${out.finalSpeed} mph and continues)`:"holds (vehicle stops)"}.`;
  }

  if(kind==="parkTree") {
    if(prior.broken)return `Park tree (${sceneryId}): trunk is already broken.`;
    const damageGiven=nonnegative(Number(payload.damage??0),"Damage");
    const out=parkTreeCollision({damageGiven,priorDamage:prior.damage??0});
    await persist({...prior,kind,damage:out.totalDamage,broken:out.broken});
    if(actor?.type==="vehicle"&&applyHazard&&out.hazard>0)await applyHazard(actor,out.hazard);
    return `Park tree (${sceneryId}): D${out.hazard} hazard, ${damageGiven} pts to trunk (${out.remainingDp}/20 DP left; GM applies normal collision damage to vehicle); ${out.broken?"trunk broken":"tree stands (canopy acts as smoke between ground and upper floors)"}.`;
  }

  if(kind==="walkway") {
    if(prior.broken)return `Overhead walkway (${sceneryId}): already collapsed into rubble.`;
    const victims=Array.isArray(payload.victims)?payload.victims:[];
    for(const v of victims)choice(v?.position,["center","side","under"],"walkway victim position");
    const damage=nonnegative(Number(payload.damage??0),"Walkway damage");
    const out=walkwayDamage({damage,priorDamage:prior.damage??0});
    await persist({...prior,kind,damage:out.totalDamage,broken:out.collapsed,leavesRubble:out.leavesRubble});
    if(!out.collapsed) {
      return `Overhead walkway (${sceneryId}): took ${damage} pts (${out.remainingDp}/10 DP left); still standing.`;
    }
    const lines=[];
    for(const v of victims) {
      const r=await roll("1d6");
      const hit=walkwayCollapseDamage({position:v.position,roll:r.total});
      const targetActor=v.actorUuid?foundry.utils.fromUuidSync(v.actorUuid):null;
      const name=targetActor?.name??v.name??v.position;
      if(targetActor?.type==="driver"&&hit.damage>0) {
        if(hit.ignoresBodyArmor) {
          const nextHp=Math.max(0,(targetActor.system.health?.value??0)-hit.damage);
          await targetActor.update({"system.health.value":nextHp});
        } else {
          const armor=targetActor.system.bodyArmor?.value??0;
          const absorbed=Math.min(armor,hit.damage);
          const through=hit.damage-absorbed;
          const patch={"system.bodyArmor.value":armor-absorbed};
          if(through>0)patch["system.health.value"]=Math.max(0,(targetActor.system.health?.value??0)-through);
          await targetActor.update(patch);
        }
      }
      lines.push(`${name} (${v.position}): ${rollReport("1d6",r)} -> ${hit.damage} dmg${hit.ignoresBodyArmor?" (ignores body armor)":""}`);
    }
    return `Overhead walkway (${sceneryId}): collapsed (${out.totalDamage}/10 DP), leaving rubble.${lines.length?` Victims: ${lines.join("; ")}.`:""}`;
  }

  // partition
  if(prior.broken)return `Building partition (${sceneryId}): already breached.`;
  const out=partitionDamage({damage:Number(payload.damage??0),grenade:Boolean(payload.grenade)});
  await persist({...prior,kind,broken:prior.broken||out.breached});
  return `Building partition (${sceneryId}): ${out.breached?"breached (does not count toward building collapse)":"intact (blocks sight and pedestrian movement; needs 3 pts or a grenade)"}.`;
}
