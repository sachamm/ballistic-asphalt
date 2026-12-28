// SPDX-License-Identifier: GPL-3.0-only
// Compendium, second edition (1990), pp. 46-47 and 89-90: limpet mine,
// plastique, shaped plastique, detonators, plunger and contact wire.
import {
  LIMPET_MINE_KIND,PLASTIQUE_KIND,EMPLACE_MAX_REACH,
  limpetMineItem,limpetProfile,plastiqueItem,personalExplosiveItem,
  plastiqueQuarters,plastiqueShaped,plastiqueBlastPoints,
  plastiqueBlastRadius,blastDiceCount,plastiqueTargetDamage,
  cutPlastiquePlan,validateExplosiveDelay,
  availableDetonator,availablePlunger,spendWirePlan,
  explosivePhaseStatus
} from "../rules/personal-explosives.mjs";
import {GRENADE_BLASTS,grenadeBlastDamage} from "../rules/grenade-payloads.mjs";
import {grenadeFirstImpact} from "../rules/grenades.mjs";
import {cycleRiderBlastPlan} from "../rules/grenade-interactions.mjs";
import {controlsAvailable} from "../rules/personal-effects.mjs";
import {bodyFacings,facingSurface,mountLayout} from "../rules/armor-locations.mjs";
import {firingPoint} from "../rules/line-of-fire.mjs";
import {componentArmorShield,componentArmorSplit} from "../rules/component-armor.mjs";
import {fireTakes} from "../rules/combat.mjs";
import {phaseStamp,zoneDistance,tirePoint} from "../rules/hazards.mjs";
import {phasesPerTurn} from "../rules/ruleset.mjs";
import {activeRuleset} from "./ruleset.mjs";
import {counterCorners,targetBearing} from "../rules/geometry.mjs";
import {travelHeadingOf} from "../rules/collision-geometry.mjs";
import {fieldReachesLevel,blastLevels,levelsMeet} from "../rules/field-levels.mjs";
import {FEET_PER_INCH} from "../rules/jumping.mjs";
import {choice,finite} from "../rules/validation.mjs";
import {characterSkill,skillCheck} from "../rules/characters.mjs";
import {compendiumSkillSource,explosivesMishap} from "../rules/compendium-skills.mjs";
import {carriedRadio,RADIO_SOURCE} from "../rules/radio-control.mjs";
import {requireAllowedSource} from "../rules/publications.mjs";
import {worldPublications} from "./publications.mjs";
import {personalEquipmentContext} from "./personal-storage.mjs";
import {aboardUuids,cycleRiders,levelRecord} from "./grenades.mjs";
import {counterElevation} from "./cloud-lines.mjs";
import {climbedFeet,reachTo} from "./climb-height.mjs";
import {levelOf} from "./evening-out.mjs";
import {arenaWallSegments,lowWallShields} from "./scene-walls.mjs";
import {blastFixedObstacles,recordedBlastRoll,recordedBlastCover} from "./grenade-obstacles.mjs";
import {collapseHits,scatterCollapse} from "./building-collapse.mjs";
import {savePerson,itemPatch} from "./person-update.mjs";
import {confirmedWrite} from "./evening-out.mjs";
import {isCount,stepDone,stepResult,stepUpdate,itemChange,stepBase} from "./component-hits.mjs";
import {reasonedError} from "./gm-notice.mjs";
import {noteQueued} from "./fight-record.mjs";

export function walls(scene,levels=[],breachLimits=null) {
  const segments=[],scale=scene.grid.size*15/scene.grid.distance;
  for(const wall of scene.walls?.contents??[]) {
    if(wall.move===0||wall.door&&wall.ds===1||!levelsMeet(levels,wall.levels))continue;
    const c=wall.c;segments.push({id:wall.id,a:{x:c[0]/scale,y:c[1]/scale},b:{x:c[2]/scale,y:c[3]/scale}});
  }
  return [...segments,...arenaWallSegments({scene,levels,breachLimits},scale)];
}

function obstacles(scene,tokenPose,excludeActorUuid=null,levels=[],breachLimits=null) {
  const segments=walls(scene,levels,breachLimits);
  for(const token of scene.tokens.contents.filter(t=>t.actor?.type==="vehicle"&&t.actor.uuid!==excludeActorUuid&&fieldReachesLevel(levels,levelOf(t)))) {
    const shape=tokenPose(token),corners=counterCorners(shape.pose,shape.length,shape.width);
    for(let i=0;i<corners.length;i++)segments.push({id:token.uuid,a:corners[i],b:corners[(i+1)%corners.length]});
  }
  return segments;
}

function poolDice(pool,expected) {
  const values=Array.isArray(pool.dice)?pool.dice.map(Number).filter(Number.isFinite):[];
  if(values.length>=expected)return values.slice(0,expected);
  const each=expected>0?Math.max(1,Math.round(pool.total/expected)):0;
  return Array(expected).fill(each);
}

const sumFirst=(dice,count)=>dice.slice(0,count).reduce((sum,value)=>sum+value,0);

export function attachedSurfacePoint(token,side,tokenPose) {
  const shape=tokenPose(token);
  const edge=firingPoint(shape,side,mountLayout(token.actor?.system?.design?.body));
  const dx=edge.x-shape.pose.x,dy=edge.y-shape.pose.y,len=Math.hypot(dx,dy);
  return {
    point:edge,
    coverOrigin:len>1e-8?{x:edge.x+dx/len*1e-4,y:edge.y+dy/len*1e-4}:edge,
    isEdge:len>1e-8
  };
}

export function vehicleSegments(token,tokenPose) {
  const shape=tokenPose(token),corners=counterCorners(shape.pose,shape.length,shape.width),out=[];
  for(let i=0;i<corners.length;i++)out.push({id:token.uuid,a:corners[i],b:corners[(i+1)%corners.length]});
  return out;
}

function pointToSegmentDistance(point,a,b) {
  const dx=b.x-a.x,dy=b.y-a.y,lenSq=dx*dx+dy*dy;
  if(lenSq<=1e-12)return Math.hypot(point.x-a.x,point.y-a.y);
  const t=Math.max(0,Math.min(1,((point.x-a.x)*dx+(point.y-a.y)*dy)/lenSq));
  return Math.hypot(point.x-(a.x+t*dx),point.y-(a.y+t*dy));
}

// Distance from `origin` to the chosen facing of `token` (exact facing edge for side/end facings, footprint for top/underbody).
export function distanceToFacing(origin,token,side,anchor,tokenPose) {
  const shape=tokenPose(token);
  if(!anchor.isEdge)return zoneDistance(origin,{pose:shape.pose,length:shape.length,width:shape.width});
  const corners=counterCorners(shape.pose,shape.length,shape.width);
  const face=facingSurface(side);
  const edgeIndex=face==="front"?0:face==="right"?1:face==="rear"?2:face==="left"?3:-1;
  if(edgeIndex<0)return Math.hypot(origin.x-anchor.point.x,origin.y-anchor.point.y);
  return pointToSegmentDistance(origin,corners[edgeIndex],corners[(edgeIndex+1)%4]);
}

function activeDirectWeapon(vehicle,itemId) {
  if(!itemId)return null;
  const weapon=vehicle.items.get(itemId);
  return weapon?.type==="weapon"&&weapon.system.location!=="cargo"&&(weapon.system.durability?.value??0)>0?weapon:null;
}

// Direct weapon-port damage (limpet mine or shaped plastique placed on a weapon port, Compendium pp. 46-47).
export async function damageDirectWeapon(actor,hit,progress=null,state=null) {
  const weapon=actor.items.get(hit.directItemId),done=stepDone(actor,progress,"directWeapon");
  if(done!==undefined) {
    const kept=stepResult(progress,"directWeapon");
    if(!isCount(kept?.durability))throw new Error(`The progress record for ${actor.name} is malformed; nothing was applied. The hit stays pending for GM review.`);
    return `${actor.name}: ${weapon?.name??"the weapon"} direct explosive damage was already recorded (DP ${kept.durability}).`;
  }
  if(!weapon||weapon.type!=="weapon"||weapon.system.location==="cargo")throw new Error("The targeted weapon is no longer installed.");
  const amount=finite(hit.amount,"Damage",{min:0,integer:true});
  const beforeDurability=weapon.system.durability?.value??0;
  const beforeArmor=componentArmorShield(weapon.system);
  const beforeRockets=weapon.system.rocketPod?weapon.system.rockets:undefined;
  const total=beforeDurability+beforeArmor;
  const remaining=Math.max(0,total-amount);
  const absorbed=total-remaining;
  const after=componentArmorSplit(beforeDurability,beforeArmor,remaining);
  const dpLost=Math.max(0,beforeDurability-after.durability);
  const patch={"system.durability.value":after.durability};
  if(beforeArmor>0)patch["system.componentArmor.value"]=after.armor;
  if(beforeRockets!==undefined)patch["system.rockets"]=Math.max(0,beforeRockets-2*dpLost);
  const update={...(absorbed>0?{items:[itemChange(weapon.id,patch)]}:{})};
  const design=actor.system.design??{};
  if(fireTakes(hit,{armorType:design.armorType,tireFireproof:design.tireFireproof,breached:true,ruleset:activeRuleset(state)})) {
    const turn=Number.isSafeInteger(state?.turn)?state.turn:1;
    update["system.turnState.fireEffects"]=[...(actor.system.turnState?.fireEffects??[]),{modifier:hit.fireModifier,expires:turn+(hit.burnDuration??0)}];
  }
  await stepUpdate(
    actor,progress,"directWeapon",
    update,
    `${actor.name}: ${weapon.name} direct explosive damage`,
    {id:weapon.id,before:beforeDurability,durability:after.durability,armor:after.armor},
    progress?stepBase(actor,a=>{const now=a.items.get(weapon.id);return [now?.type??null,now?.system.durability?.value??null,componentArmorShield(now?.system??{})];}):null
  );
  const excess=Math.max(0,amount-absorbed);
  return `${actor.name}: ${weapon.name} took ${absorbed} direct explosive damage${beforeArmor?` (component armor ${beforeArmor}->${after.armor})`:""} (DP ${beforeDurability}->${after.durability})${after.durability===0?" and is destroyed":""}${excess?`; ${excess} excess not applied`:""}.`;
}

// Cut a plastique brick into 2 halves or 4 quarters (or a half into 2 quarters) between encounters (Compendium p. 47).
export async function cutPlastique(actor,payload,state,user) {
  if(actor?.type!=="driver"||!actor.testUserPermission(user,"OWNER"))throw new Error("Own this character to cut plastique.");
  if(state.active)throw new Error("Cut plastique bricks between encounters.");
  const item=actor.items.get(payload.itemId);
  const plan=cutPlastiquePlan(item,payload.pieces);
  await savePerson(actor,{items:[itemPatch(item,plan.patch)]},()=>plastiqueQuarters(item)===plan.quarters&&item.name===plan.name,`cutting ${item.name}`);
  const extras=Array.from({length:plan.count-1},()=>plan.extraPiece());
  const before=new Set(actor.items.map(entry=>entry.id));
  const created=await confirmedWrite(
    ()=>actor.createEmbeddedDocuments("Item",extras),
    ()=>actor.items.filter(entry=>!before.has(entry.id)).length===extras.length
  );
  if(!created.saved) {
    throw Object.assign(new Error(`${actor.name}: ${item.name} was resized to ${plan.name}, but the remaining ${extras.length} piece${extras.length===1?"":"s"} could not be created; the GM adds them by hand.`),{committed:true});
  }
  return `${actor.name}: cut plastique into ${plan.count} pieces (${plan.name}, ${plan.bp} BP each).`;
}

// Emplace a limpet mine (timer up to 15 min) or plastique/shaped plastique (detonator timer up to 24 h, or wired for plunger).
export async function emplaceExplosive(actor,payload,state,user,deps) {
  const pose=await personalEquipmentContext(actor,payload,state,user,deps);
  if(!state.active||!pose.scene)throw new Error("Emplace explosives from an on-foot participant in the current encounter.");
  const ruleset=activeRuleset(state),perTurn=phasesPerTurn(ruleset);
  if(!controlsAvailable(actor.system,{ruleset}))throw new Error("This character cannot operate weapon controls.");
  const item=actor.items.get(payload.itemId);
  if(!personalExplosiveItem(item)||item.system.storedIn||(item.system.charges?.value??0)!==1||(item.system.durability?.value??0)<=0||(item.system.quantity??1)!==1) {
    throw new Error("Choose an available unstored limpet mine or plastique charge.");
  }
  const token=await deps.tokenFor(actor,payload.tokenUuid,user),scene=token.parent,origin={x:pose.x,y:pose.y},levels=blastLevels(levelOf(token));
  const isLimpet=limpetMineItem(item);
  const trigger=isLimpet?"timer":choice(payload.trigger??"timer",["timer","wired","radio"],"explosive trigger");
  if(trigger==="radio")requireAllowedSource("Radio detonator",RADIO_SOURCE,worldPublications());
  const detonator=isLimpet?null:trigger==="radio"?carriedRadio(actor.items.contents,"radioDetonator"):availableDetonator(actor.items.contents);
  if(!isLimpet&&!detonator)throw new Error("Plastique requires an available unstored detonator to emplace.");

  let delay=null,wirePlan=null;
  if(trigger==="timer")delay=validateExplosiveDelay(item.system.kind,payload.delay??1);
  else if(trigger==="wired")wirePlan=spendWirePlan(actor.items.contents,payload.wireLength??20);

  let targetVehicleUuid=null,side=null,targetItemId=null,targetPoint=null,targetLabel="the ground";
  if(payload.targetVehicleUuid) {
    const vehicleToken=scene.tokens.contents.find(t=>t.actor?.type==="vehicle"&&t.actor.uuid===payload.targetVehicleUuid&&fieldReachesLevel(levels,levelOf(t)));
    if(!vehicleToken)throw new Error("Choose a vehicle token on the same scene and level.");
    const facings=bodyFacings(vehicleToken.actor.system.design?.body);
    side=choice(payload.side??"front",facings,"vehicle facing");
    const anchor=attachedSurfacePoint(vehicleToken,side,deps.tokenPose);
    const distance=reachTo(vehicleToken,distanceToFacing(origin,vehicleToken,side,anchor,deps.tokenPose),{feet:climbedFeet(token),ground:counterElevation(token)});
    if(distance>EMPLACE_MAX_REACH+1e-8)throw new Error(`Move within 1/2 inch of the vehicle's ${side} facing to emplace an explosive by hand.`);
    const blockers=[...walls(scene,levels),...(anchor.isEdge?vehicleSegments(vehicleToken,deps.tokenPose):[])];
    if(grenadeFirstImpact(origin,anchor.coverOrigin,blockers))throw new Error(`The vehicle's ${side} facing is blocked from your position.`);
    if(payload.targetItemId) {
      if(!isLimpet&&!plastiqueShaped(item))throw new Error("Only a limpet mine or shaped plastique can target a vehicle weapon port directly.");
      const weapon=vehicleToken.actor.items.get(payload.targetItemId);
      if(!weapon||weapon.type!=="weapon"||weapon.system.location==="cargo"||(weapon.system.durability?.value??0)<=0)throw new Error("Choose an installed working weapon on that vehicle.");
      if(facingSurface(weapon.system.mount)!==side&&weapon.system.mount!==side)throw new Error(`Choose a weapon mounted on the vehicle's ${side} facing.`);
      targetItemId=weapon.id;
      targetLabel=`${vehicleToken.actor.name}'s ${weapon.name} (${side} weapon port)`;
    } else {
      targetLabel=`${vehicleToken.actor.name}'s ${side} armor`;
    }
    targetVehicleUuid=vehicleToken.actor.uuid;
    targetPoint=anchor.point;
  } else {
    targetPoint={x:finite(payload.x??origin.x,"Explosive X",{min:0}),y:finite(payload.y??origin.y,"Explosive Y",{min:0})};
    if(scene.width&&targetPoint.x*pose.scale>scene.width||scene.height&&targetPoint.y*pose.scale>scene.height)throw new Error("Choose a placement point within the scene.");
    if(Math.hypot(targetPoint.x-origin.x,targetPoint.y-origin.y)>EMPLACE_MAX_REACH+1e-8)throw new Error("Move within 1/2 inch to emplace an explosive by hand.");
    if(grenadeFirstImpact(origin,targetPoint,obstacles(scene,deps.tokenPose,null,levels)))throw new Error("A solid object blocks emplacement at that point.");
  }

  const now=phaseStamp(state),turnKey=`${state.id}:${state.turn}`;
  let mishap=null,explosivesNote="";
  if(payload.explosivesCheck===true) {
    requireAllowedSource("Explosives skill check",compendiumSkillSource("explosives"),worldPublications());
    const level=characterSkill(actor.system,"explosives"),wounded=actor.system.health.value===2?-2:0;
    const mod=finite(payload.explosivesModifier??0,"Explosives modifier",{min:-30,max:30,integer:true});
    const check=skillCheck({dice:(await deps.roll("2d6")).total,level,modifier:mod+wounded});
    if(check.success) {
      explosivesNote=` Explosives check 2d6 ${check.dice}, total ${check.total}: success.`;
    } else {
      mishap=explosivesMishap((await deps.roll("2d6")).total);
      explosivesNote=` Explosives check 2d6 ${check.dice}, total ${check.total}: failed — mishap 2d6 ${mishap.dice}: ${mishap.summary}`;
    }
  }
  const itemPatches=[itemPatch(item,{"system.charges.value":0,"system.ge":0})];
  if(detonator)itemPatches.push(itemPatch(detonator,{"system.charges.value":0}));
  if(wirePlan)for(const entry of wirePlan.updates)itemPatches.push(itemPatch(entry.item,{"system.charges.value":entry.left,"system.ge":entry.ge}));

  await savePerson(
    actor,
    {"system.lastFired":turnKey,"system.pedestrian.pace":"stationary",items:itemPatches},
    ()=>item.system.charges.value===0&&actor.system.lastFired===turnKey&&(!detonator||detonator.system.charges.value===0),
    `emplacement of ${item.name}`
  );

  const lp=isLimpet?limpetProfile(item):null;
  const charge={
    id:`${state.id}:${item.uuid}:${state.turn}:${state.phase}`,
    actor:actor.uuid,
    actorName:actor.name,
    scene:scene.id,
    ...levelRecord(token),
    kind:item.system.kind,
    name:item.name,
    ...(lp?{limpetVariant:lp.variant,directFormula:lp.directFormula,directBonus:lp.directBonus,fireModifier:lp.fireModifier,burnDuration:lp.burnDuration}:{}),
    shaped:isLimpet?false:plastiqueShaped(item),
    bp:isLimpet?0:plastiqueBlastPoints(item),
    trigger,
    ...(delay!==null?{delay,detonatesAt:now+delay*perTurn-1}:wirePlan?{wireLength:wirePlan.length}:{}),
    position:targetPoint,
    ...(targetVehicleUuid?{targetVehicleUuid,side}:{ }),
    ...(targetItemId?{targetItemId}:{}),
    ...(mishap&&!mishap.immediate?{mishap:mishap.code,damageMultiplier:mishap.damageMultiplier,dud:mishap.dud}:{}),
    placedAt:now
  };
  if(mishap?.immediate) {
    const blastReport=await detonateCharge(charge,scene,state,deps);
    state.explosiveHistory=[...(state.explosiveHistory??[]),{...charge,mishap:mishap.code,completedAt:now}].slice(-50);
    try {
      await deps.saveEncounter(state);
    } catch(error) {
      throw Object.assign(reasonedError(error,reason=>`${actor.name}: ${item.name} detonated prematurely while setting it, but the encounter state did not save (${reason}). Do not repeat the action; the GM resolves the detonation by hand.`),{committed:true});
    }
    return `${actor.name}: emplacing ${item.name} on ${targetLabel}.${explosivesNote} ${blastReport}`;
  }
  state.explosives=[...(state.explosives??[]),charge];
  try {
    await deps.saveEncounter(state);
  } catch(error) {
    throw Object.assign(reasonedError(error,reason=>`${actor.name}: ${item.name} was emplaced, but the encounter state did not save (${reason}). Do not repeat the action; the GM tracks this explosive by hand.`),{committed:true});
  }
  const triggerText=trigger==="radio"?"radio receiver":trigger==="timer"?`${delay}-second timer`:`wired for plunger (${wirePlan.length}" wire)`;
  return `${actor.name}: emplaced ${item.name} on ${targetLabel}; ${triggerText}.${explosivesNote}`;
}

async function detonateLimpet(charge,scene,state,deps,point,coverOrigin,attachedToken,isEdge) {
  const breachLimits=recordedBlastCover(scene,charge);
  const levels=blastLevels(charge.level),segments=obstacles(scene,deps.tokenPose,null,levels,breachLimits),aboard=aboardUuids(scene,state);
  const directFormula=charge.directFormula??"1d6",directBonus=charge.directBonus??1;
  const fireFields=(charge.fireModifier??0)>0?{fireModifier:charge.fireModifier,burnDuration:charge.burnDuration??0}:{};
  const blastRoll=recordedBlastRoll(scene,charge)??await deps.roll("1d6"),directRoll=attachedToken?.actor?await deps.roll(directFormula):null;
  const hits=[],reports=[],struck=new Set(),profile=GRENADE_BLASTS.fragmentation;

  if(attachedToken?.actor) {
    const vehicle=attachedToken.actor,amount=directRoll.total+directBonus;
    struck.add(vehicle.uuid);
    const targetWeapon=activeDirectWeapon(vehicle,charge.targetItemId);
    if(targetWeapon) {
      hits.push({actorUuid:vehicle.uuid,directItemId:targetWeapon.id,side:charge.side,amount,dice:directRoll.dice,burst:true,controlAmount:amount,...fireFields,travelHeading:travelHeadingOf(attachedToken,vehicle.system.speed),cause:"limpet mine on weapon port"});
      reports.push(`${vehicle.name}, ${targetWeapon.name} (direct): ${amount} queued`);
    } else {
      hits.push({actorUuid:vehicle.uuid,side:charge.side,amount,dice:directRoll.dice,burst:true,controlAmount:amount,...fireFields,travelHeading:travelHeadingOf(attachedToken,vehicle.system.speed),cause:"limpet mine"});
      reports.push(`${vehicle.name}, ${charge.side} armor: ${amount} queued`);
    }
  }

  for(const token of scene.tokens.contents) {
    const actor=token.actor;if(!actor||!["driver","vehicle"].includes(actor.type)||!fieldReachesLevel(levels,levelOf(token)))continue;
    const person=actor.type==="driver";
    if(person&&(actor.system.onFoot===false||struck.has(actor.uuid)||aboard.has(actor.uuid)))continue;
    const shape=deps.tokenPose(token),radius=person?profile.personRadius:profile.vehicleRadius,others=segments.filter(s=>s.id!==token.uuid&&(isEdge||!attachedToken||s.id!==attachedToken.uuid));
    if(!person) {
      const riders=cycleRiders(actor,token,state).filter(r=>!struck.has(r.uuid));
      if(riders.length) {
        const plan=cycleRiderBlastPlan({payload:"fragmentation",family:"cycle",distance:reachTo(token,zoneDistance(point,{pose:shape.pose,length:shape.length,width:shape.width}),{ground:charge.elevation??0}),covered:Boolean(grenadeFirstImpact(coverOrigin,shape.pose,others)),riders:riders.map(r=>r.uuid),roll:blastRoll.total});
        for(const hit of plan.hits) {
          const rider=riders.find(r=>r.uuid===hit.rider);struck.add(rider.uuid);
          hits.push({actorUuid:rider.uuid,amount:hit.damage,dice:blastRoll.dice,personalBurst:true,rider:actor.uuid,cause:"limpet mine blast"});
          reports.push(`${rider.name} (exposed rider, ${actor.name}): ${hit.damage} personal damage queued`);
        }
      }
      if(struck.has(actor.uuid))continue;
    }
    if(reachTo(token,zoneDistance(point,{pose:shape.pose,length:person?0.25:shape.length,width:person?0.25:shape.width}),{ground:charge.elevation??0})>radius+1e-8)continue;
    if(person&&["safe","peeking"].includes(actor.system.pedestrian?.cover))continue;
    if(grenadeFirstImpact(coverOrigin,shape.pose,others)||person&&lowWallShields(scene,levels,coverOrigin,shape.pose,actor.system,{where:{scene,levels,breachLimits}}))continue;
    const amount=grenadeBlastDamage("fragmentation",blastRoll.total,person?"person":"vehicle");
    struck.add(actor.uuid);
    if(person) {
      hits.push({actorUuid:actor.uuid,amount,dice:blastRoll.dice,personalBurst:true,cause:"limpet mine blast"});
      reports.push(`${actor.name}: ${amount} personal damage queued`);
    } else {
      const angle=targetBearing(shape.pose,point),side=angle<45||angle>315?"front":angle<135?"right":angle<225?"rear":"left";
      let total=amount;
      for(const [index,tire] of actor.system.tires.entries()) {
        if(tire.missing||Math.hypot(tirePoint(shape.pose,tire.corner,shape.length,shape.width).x-point.x,tirePoint(shape.pose,tire.corner,shape.length,shape.width).y-point.y)>radius+1e-8)continue;
        const tireDamage=grenadeBlastDamage("fragmentation",blastRoll.total,"tire");
        if(!tireDamage)continue;total+=tireDamage;
        hits.push({actorUuid:actor.uuid,side,tire:index,wheelDamage:true,amount:tireDamage,dice:blastRoll.dice,burst:true,controlAmount:0,travelHeading:travelHeadingOf(token,actor.system.speed),cause:"limpet mine blast"});
        reports.push(`${actor.name}, tire ${index+1}: ${tireDamage} queued`);
      }
      hits.push({actorUuid:actor.uuid,side,amount,dice:blastRoll.dice,burst:true,controlAmount:total,...fireFields,travelHeading:travelHeadingOf(token,actor.system.speed),cause:"limpet mine blast"});
      reports.push(`${actor.name}, ${side}: ${amount} queued`);
    }
  }

  const collapses=[];
  const mishapScale=Number.isFinite(charge.damageMultiplier)&&charge.damageMultiplier!==1?charge.damageMultiplier:1;
  if(mishapScale!==1) {
    for(const hit of hits) {
      if(Number.isFinite(hit.amount))hit.amount=Math.floor(hit.amount*mishapScale);
      if(Number.isFinite(hit.controlAmount))hit.controlAmount=Math.floor(hit.controlAmount*mishapScale);
    }
    for(let i=hits.length-1;i>=0;i--) {
      if((hits[i].amount??0)<=0&&(hits[i].controlAmount??0)<=0&&!(hits[i].fireModifier>0))hits.splice(i,1);
    }
  }
  const obstacleReports=await blastFixedObstacles({id:charge.id,position:point,coverOrigin,level:charge.level,type:"fragmentation"},scene,blastRoll.total,{collapses,collapseDeps:deps,dice:blastRoll.dice,segments,scale:scene.grid.size*15/scene.grid.distance,live:new Set((state.explosives??[]).map(e=>e.id)),damageMultiplier:mishapScale});
  reports.push(...obstacleReports);
  for(const {target,collapse} of collapses) {
    const fallen=collapseHits(scene,collapse,{tokenPose:deps.tokenPose,aboard,riders:(actor,token)=>cycleRiders(actor,token,state)});
    const debris=await scatterCollapse(scene,target,collapse,charge.id);
    hits.push(...fallen);
    reports.push(`${target.name}: ${collapse.dice.reduce((a,b)=>a+b,0)} collapse damage queued for ${fallen.length} inside, vehicles hit on top, ${debris}`);
  }
  const directExpr=directBonus?`${directFormula}+${directBonus}`:directFormula;
  const directText=directRoll?`, direct ${directExpr} [${directRoll.dice.join(", ")}] = ${directRoll.total+directBonus}`:"";
  const fireText=(charge.fireModifier??0)>0?` (fire modifier ${charge.fireModifier}, burn duration ${charge.burnDuration??0})`:"";
  return {hits,scaled:mishapScale!==1,report:`${charge.name}: burst 1d6 [${blastRoll.dice.join(", ")}] = ${blastRoll.total}${directText}${fireText}; ${reports.length?reports.join("; "):"no exposed targets in blast reach"}.`};
}

async function detonatePlastique(charge,scene,state,deps,point,coverOrigin,attachedToken,isEdge) {
  const levels=blastLevels(charge.level),segments=obstacles(scene,deps.tokenPose,null,levels),aboard=aboardUuids(scene,state);
  const bp=charge.bp,shaped=Boolean(charge.shaped),radius=plastiqueBlastRadius(bp,{shaped});
  const maxDice=blastDiceCount(bp,0,{shaped});
  const pool=await deps.roll(`${maxDice}d6`),dice=poolDice(pool,maxDice);
  const hits=[],reports=[],struck=new Set(),cause=shaped?"shaped plastique blast":"plastique blast";

  if(attachedToken?.actor) {
    const vehicle=attachedToken.actor,raw=sumFirst(dice,maxDice);
    const amount=plastiqueTargetDamage(raw,{target:"vehicle",shaped,placedOnVehicle:true});
    struck.add(vehicle.uuid);
    const targetWeapon=shaped?activeDirectWeapon(vehicle,charge.targetItemId):null;
    if(targetWeapon) {
      hits.push({actorUuid:vehicle.uuid,directItemId:targetWeapon.id,side:charge.side,amount,dice,burst:true,controlAmount:amount,travelHeading:travelHeadingOf(attachedToken,vehicle.system.speed),cause:"shaped plastique on weapon port"});
      reports.push(`${vehicle.name}, ${targetWeapon.name} (direct): ${amount} queued`);
    } else {
      hits.push({actorUuid:vehicle.uuid,side:charge.side,amount,dice,burst:true,controlAmount:amount,travelHeading:travelHeadingOf(attachedToken,vehicle.system.speed),cause});
      reports.push(`${vehicle.name}, ${charge.side} armor: ${amount} queued`);
    }
  }

  for(const token of scene.tokens.contents) {
    const actor=token.actor;if(!actor||!["driver","vehicle"].includes(actor.type)||!fieldReachesLevel(levels,levelOf(token)))continue;
    const person=actor.type==="driver";
    if(person&&(actor.system.onFoot===false||struck.has(actor.uuid)||aboard.has(actor.uuid)))continue;
    const shape=deps.tokenPose(token),others=segments.filter(s=>s.id!==token.uuid&&(isEdge||!attachedToken||s.id!==attachedToken.uuid));
    const distance=reachTo(token,zoneDistance(point,{pose:shape.pose,length:person?0.25:shape.length,width:person?0.25:shape.width}),{ground:charge.elevation??0});
    const count=blastDiceCount(bp,distance,{shaped});
    if(!count)continue;
    if(!person) {
      const riders=cycleRiders(actor,token,state).filter(r=>!struck.has(r.uuid));
      if(riders.length&&!grenadeFirstImpact(coverOrigin,shape.pose,others)) {
        const riderDamage=plastiqueTargetDamage(sumFirst(dice,count),{target:"person",shaped});
        for(const rider of riders) {
          struck.add(rider.uuid);
          hits.push({actorUuid:rider.uuid,amount:riderDamage,dice:dice.slice(0,count),personalBurst:true,rider:actor.uuid,cause});
          reports.push(`${rider.name} (exposed rider, ${actor.name}): ${riderDamage} personal damage queued`);
        }
      }
      if(struck.has(actor.uuid))continue;
    }
    if(person&&["safe","peeking"].includes(actor.system.pedestrian?.cover))continue;
    if(grenadeFirstImpact(coverOrigin,shape.pose,others)||person&&lowWallShields(scene,levels,coverOrigin,shape.pose,actor.system,{where:{scene,levels}}))continue;
    const bandDice=dice.slice(0,count),raw=sumFirst(dice,count);
    struck.add(actor.uuid);
    if(person) {
      const amount=plastiqueTargetDamage(raw,{target:"person",shaped});
      hits.push({actorUuid:actor.uuid,amount,dice:bandDice,personalBurst:true,cause});
      reports.push(`${actor.name}: ${amount} personal damage queued`);
    } else {
      const angle=targetBearing(shape.pose,point),side=angle<45||angle>315?"front":angle<135?"right":angle<225?"rear":"left";
      const amount=plastiqueTargetDamage(raw,{target:"vehicle",shaped});
      let total=amount;
      for(const [index,tire] of actor.system.tires.entries()) {
        if(tire.missing)continue;
        const tireDist=Math.hypot(tirePoint(shape.pose,tire.corner,shape.length,shape.width).x-point.x,tirePoint(shape.pose,tire.corner,shape.length,shape.width).y-point.y);
        const tireCount=blastDiceCount(bp,tireDist,{shaped});
        if(!tireCount)continue;
        const tireDamage=plastiqueTargetDamage(sumFirst(dice,tireCount),{target:"tire",shaped});
        if(!tireDamage)continue;total+=tireDamage;
        hits.push({actorUuid:actor.uuid,side,tire:index,wheelDamage:true,amount:tireDamage,dice:dice.slice(0,tireCount),burst:true,controlAmount:0,travelHeading:travelHeadingOf(token,actor.system.speed),cause});
        reports.push(`${actor.name}, tire ${index+1}: ${tireDamage} queued`);
      }
      hits.push({actorUuid:actor.uuid,side,amount,dice:bandDice,burst:true,controlAmount:total,travelHeading:travelHeadingOf(token,actor.system.speed),cause});
      reports.push(`${actor.name}, ${side}: ${amount} queued`);
    }
  }

  return {hits,report:`${charge.name} (${bp} BP${shaped?", shaped":""}, ${radius}" radius): ${maxDice}d6 [${dice.join(", ")}] = ${sumFirst(dice,maxDice)}; ${reports.length?reports.join("; "):"no exposed targets in blast reach"}.`};
}

export async function detonateCharge(charge,scene,state,deps) {
  if(charge.dud)return `${charge.name}: dud (failed Explosives check); fails to detonate.`;
  let point=charge.position,coverOrigin=point,attachedToken=null,isEdge=false;
  if(charge.targetVehicleUuid) {
    attachedToken=scene.tokens.contents.find(t=>t.actor?.uuid===charge.targetVehicleUuid)??null;
    if(attachedToken) {
      const anchor=attachedSurfacePoint(attachedToken,charge.side,deps.tokenPose);
      point=anchor.point;coverOrigin=anchor.coverOrigin;isEdge=anchor.isEdge;
      charge.position={x:point.x,y:point.y};
      Object.assign(charge,levelRecord(attachedToken));
    }
  }
  const planned=charge.kind===LIMPET_MINE_KIND
    ?await detonateLimpet(charge,scene,state,deps,point,coverOrigin,attachedToken,isEdge)
    :await detonatePlastique(charge,scene,state,deps,point,coverOrigin,attachedToken,isEdge);
  const scale=Number.isFinite(charge.damageMultiplier)&&charge.damageMultiplier!==1?charge.damageMultiplier:1;
  if(scale!==1&&!planned.scaled) {
    for(const hit of planned.hits) {
      if(Number.isFinite(hit.amount))hit.amount=Math.floor(hit.amount*scale);
      if(Number.isFinite(hit.controlAmount))hit.controlAmount=Math.floor(hit.controlAmount*scale);
    }
    for(let i=planned.hits.length-1;i>=0;i--) {
      if((planned.hits[i].amount??0)<=0&&(planned.hits[i].controlAmount??0)<=0&&!(planned.hits[i].fireModifier>0))planned.hits.splice(i,1);
    }
  }
  const queued=state.pending.length;
  state.pending.push(...planned.hits);
  noteQueued({person:charge.actor,skill:"handgunner",hand:true},state.pending.slice(queued));
  return scale!==1?`${planned.report} (Explosives mishap: ${scale===0.5?"half":"double"} damage applied.)`:planned.report;
}

// Trigger an emplaced wired explosive using a carried plunger (Compendium p. 47: always detonates, no roll).
export async function triggerPlunger(actor,payload,state,user,deps) {
  const pose=await personalEquipmentContext(actor,payload,state,user,deps);
  if(!state.active||!pose.scene)throw new Error("Operate a plunger from an on-foot participant in the current encounter.");
  const ruleset=activeRuleset(state);
  if(!controlsAvailable(actor.system,{ruleset}))throw new Error("This character cannot operate weapon controls.");
  if(!availablePlunger(actor.items.contents))throw new Error("Carry an available unstored plunger to trigger a wired explosive.");
  const charge=(state.explosives??[]).find(entry=>entry.id===payload.chargeId&&entry.trigger==="wired");
  if(!charge)throw new Error("Choose an emplaced wired explosive in the current encounter.");
  if(charge.actor!==actor.uuid)throw new Error("Only the character who laid this wired explosive can trigger it with their plunger.");
  const token=await deps.tokenFor(actor,payload.tokenUuid,user),scene=token.parent;
  if(charge.scene!==scene.id)throw new Error("The wired explosive is on another scene.");
  let point=charge.position;
  if(charge.targetVehicleUuid) {
    const vehicleToken=scene.tokens.contents.find(t=>t.actor?.uuid===charge.targetVehicleUuid);
    if(vehicleToken)point=attachedSurfacePoint(vehicleToken,charge.side,deps.tokenPose).point;
  }
  const distance=Math.hypot(point.x-pose.x,point.y-pose.y);
  if(distance>charge.wireLength+1e-8)throw new Error(`The contact wire does not reach the explosive (${distance.toFixed(2)}" away, ${charge.wireLength}" wire laid).`);
  const turnKey=`${state.id}:${state.turn}`;
  await savePerson(actor,{"system.lastFired":turnKey,"system.pedestrian.pace":"stationary"},()=>actor.system.lastFired===turnKey,"triggering the plunger");
  const report=await detonateCharge(charge,scene,state,deps);
  state.explosives=(state.explosives??[]).filter(entry=>entry.id!==charge.id);
  state.explosiveHistory=[...(state.explosiveHistory??[]),{...charge,completedAt:phaseStamp(state)}].slice(-50);
  try {
    await deps.saveEncounter(state);
  } catch(error) {
    throw Object.assign(reasonedError(error,reason=>`${actor.name}: plunger triggered ${charge.name}, but the encounter state did not save (${reason}). Do not repeat the action; the GM resolves the detonation by hand.`),{committed:true});
  }
  return `${actor.name}: triggered plunger — ${report}`;
}

// Resolve timed emplaced explosives at phase end.
export async function resolveExplosives(state,deps,{endPhase=false}={}) {
  const reports=[],completed=new Set(),ruleset=activeRuleset(state);
  for(const charge of state.explosives??[]) {
    if(state.scene&&charge.scene!==state.scene)continue;
    if(!explosivePhaseStatus(charge,state,{endPhase,ruleset}).shouldDetonate)continue;
    const scene=game.scenes?.get(charge.scene)??(canvas.scene?.id===charge.scene?canvas.scene:null);
    if(!scene){reports.push(`${charge.name} waiting for its recorded scene to become available.`);continue;}
    reports.push(await detonateCharge(charge,scene,state,deps));
    completed.add(charge.id);
    state.explosiveHistory=[...(state.explosiveHistory??[]),{...charge,completedAt:phaseStamp(state)}].slice(-50);
  }
  if(completed.size)state.explosives=(state.explosives??[]).filter(entry=>!completed.has(entry.id));
  return reports;
}
