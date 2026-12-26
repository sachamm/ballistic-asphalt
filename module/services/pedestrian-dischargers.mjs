// SPDX-License-Identifier: GPL-3.0-only
// Catalog from Hell (1992), p. 141: pedestrian discharger mount service.
import {PRESETS} from "../data/equipment.mjs";
import {
  PEDESTRIAN_DISCHARGER_SOURCE,PEDESTRIAN_DISCHARGER_SETUP_OP,PEDESTRIAN_DISCHARGER_GE,
  PEDESTRIAN_DISCHARGER_SETUP_PHASES,PEDESTRIAN_DISCHARGER_TRIGGERS,
  pedestrianDischargerItem,pedestrianDischargerItemData,pedestrianDischargerBulk,
  remoteDetonatorRoll,remoteDetonatorRetryBlocked
} from "../rules/pedestrian-dischargers.mjs";
import {burstChargeOf} from "../rules/dischargers.mjs";
import {droppedFieldKind,droppedFieldSize} from "../rules/equipment.mjs";
import {fieldLoad,hazardState,hazardTiming,phaseStamp} from "../rules/hazards.mjs";
import {fieldLevelData} from "../rules/field-levels.mjs";
import {WATER_DROPPED_WEAPONS,waterDroppedWeaponEffect} from "../rules/terrain.mjs";
import {availableDetonator,availablePlunger,spendWirePlan} from "../rules/personal-explosives.mjs";
import {personalLoad} from "../rules/personal-equipment.mjs";
import {personalCarryLimit} from "../rules/personal-armor.mjs";
import {conscious,controlsAvailable} from "../rules/personal-effects.mjs";
import {representedOnFoot,resting} from "../rules/pedestrians.mjs";
import {LAY_DOWN_REFUSAL,partWayUp} from "../rules/climbing.mjs";
import {requireAllowedPreset,requireAllowedSource} from "../rules/publications.mjs";
import {choice,finite} from "../rules/validation.mjs";
import {worldPublications} from "./publications.mjs";
import {chargeCampaign} from "./funds.mjs";
import {addPersonItem,itemPatch,savePerson,tryPerson} from "./person-update.mjs";
import {beforeOperation,holdOperation} from "./personal-operations.mjs";
import {checkReach} from "./personal-tripods.mjs";
import {climbPose} from "./climb-height.mjs";
import {levelOf,confirmedWrite} from "./evening-out.mjs";
import {wallsAt} from "./scene-walls.mjs";
import {levelRecord} from "./grenades.mjs";
import {droppedFieldWater} from "./terrain-regions.mjs";
import {reasonedError,gmNotice,failureText} from "./gm-notice.mjs";

const ID="ballistic-asphalt";
const replace=value=>new foundry.data.operators.ForcedReplacement(value);

const FIELD_COLORS={
  smoke:"#737b89",irritant:"#9aa86b",paint:"#c9a34b",oil:"#292535",
  burningOil:"#292535",mine:"#c34843",improvedMine:"#c34843",spikes:"#b9c0c7",
  ice:"#bfe3f2",chaff:"#dfe3e8",flameCloud:"#c9a34b"
};
const FIELD_NAMES={
  smoke:"smoke",irritant:"tear gas",paint:"paint",oil:"oil",
  burningOil:"burning oil",ice:"ice",chaff:"chaff",flameCloud:"flame cloud"
};

function checkCarryLimit(actor,items) {
  const capacity=personalCarryLimit(actor.system);
  if(personalLoad(items,capacity)>capacity)throw new Error(`This loadout exceeds the ${capacity}-GE carrying limit.`);
}

// Add or purchase a pedestrian tripod-mounted discharger between encounters (Catalog from Hell p. 141).
export async function pedestrianDischargerEquipment(actor,action,payload,state,user,{tokenPose}={}) {
  if(actor?.type!=="driver"||!actor.testUserPermission(user,"OWNER"))throw new Error("Own this character to change pedestrian discharger equipment.");
  if(state.active)throw new Error("Change personal loadouts between encounters.");
  const allowed=worldPublications();
  requireAllowedSource("Pedestrian discharger mount",PEDESTRIAN_DISCHARGER_SOURCE,allowed);
  if(typeof payload.preset==="string"&&Object.hasOwn(PRESETS,payload.preset))requireAllowedPreset(PRESETS[payload.preset],allowed);
  const item=pedestrianDischargerItemData(payload.preset,{wearMode:payload.initialMode??"carried"});
  if(item.system.wearMode==="laidDown") {
    const tok=tokenPose&&canvas.scene?actor.getActiveTokens(false,true).find(t=>t.parent.id===canvas.scene?.id):null;
    if(!tok)throw new Error("Place this character on a scene before deploying a pedestrian discharger.");
    const shape=tokenPose(tok);
    item.system.storagePose={scene:tok.parent.id,level:wallsAt(tok).level,x:shape.pose.x,y:shape.pose.y,scale:shape.scale,heading:shape.pose.rotation??0};
  }
  checkCarryLimit(actor,[...actor.items.contents,item]);
  const price=item.system.cost;
  if(action==="buyPedestrianDischarger") {
    await chargeCampaign(actor,{cost:price,kind:"personalPurchase",name:item.name,insufficient:`Insufficient campaign funds; ${item.name} costs $${price}.`});
  }
  await addPersonItem(actor,item,action==="buyPedestrianDischarger"?price:0);
  return `${actor.name}: ${item.name} added${action==="buyPedestrianDischarger"?` for $${price}`:" during loadout setup"}.`;
}

// Set up (2 seconds / 10 phases) or take down (firing action) a pedestrian discharger (Catalog from Hell p. 141).
export async function changePedestrianDischarger(actor,payload,state,user,deps) {
  if(actor?.type!=="driver"||!actor.testUserPermission(user,"OWNER"))throw new Error("Own this character to change pedestrian discharger equipment.");
  const item=actor.items.get(payload.itemId);
  if(!pedestrianDischargerItem(item)||(item.system.quantity??1)!==1||(item.system.durability?.value??0)<=0) {
    throw new Error("Choose an available individual pedestrian discharger.");
  }
  const mode=choice(payload.mode,["carried","laidDown"],"pedestrian discharger position");
  if(item.system.wearMode===mode)throw new Error("This pedestrian discharger is already in that position.");
  if(mode==="laidDown"&&(item.system.ammunition?.value??0)<=0)throw new Error("This pedestrian discharger has already been fired.");

  let pose={};
  if(!state.active) {
    const tok=deps.tokenPose&&canvas.scene?actor.getActiveTokens(false,true).find(t=>t.parent.id===canvas.scene?.id):null;
    if(tok) {
      const shape=deps.tokenPose(tok);
      pose={scene:tok.parent.id,level:wallsAt(tok).level,x:shape.pose.x,y:shape.pose.y,scale:shape.scale,heading:finite(payload.heading??shape.pose.rotation??0,"Heading")};
    }
  } else {
    if(payload.phase!==`${state.id}:${state.turn}:${state.phase}`)throw new Error("Use the current encounter phase.");
    const ped=actor.system.pedestrian??{};
    const foot=representedOnFoot(actor.system,state.participants.includes(actor.uuid));
    if(!conscious(actor.system)||actor.system.boarding?.encounter||actor.system.personalOperation?.encounter||resting(ped)||ped.standingUntil>phaseStamp(state)||["sprint","crawl"].includes(ped.pace)) {
      throw new Error("Finish the pending action, sprint, crawl, standing or rest before changing a pedestrian discharger.");
    }
    if(actor.system.lastFired===`${state.id}:${state.turn}`)throw new Error("This character has already used this turn's firing action.");
    if(!foot)throw new Error("Deploy or pick up a pedestrian discharger while on foot.");
    if(!state.participants.includes(actor.uuid))throw new Error("Include this pedestrian in the encounter.");
    await deps.assertMovementComplete(state);
    const token=await deps.tokenFor(actor,payload.tokenUuid,user),shape=deps.tokenPose(token);
    pose={scene:token.parent.id,level:wallsAt(token).level,x:shape.pose.x,y:shape.pose.y,scale:shape.scale,heading:finite(payload.heading??shape.pose.rotation??0,"Heading"),...climbPose(token)};
  }

  if(mode==="laidDown") {
    if(!pose.scene)throw new Error("Place this character on a scene before deploying a pedestrian discharger.");
    if(state.active&&partWayUp(actor.system.pedestrian,state))throw new Error(LAY_DOWN_REFUSAL);
    const trigger=choice(payload.trigger??"wired",PEDESTRIAN_DISCHARGER_TRIGGERS,"discharger trigger");
    const detonator=availableDetonator(actor.items.contents);
    if(!detonator)throw new Error("Setting up a pedestrian discharger for firing requires an available unstored detonator.");
    const wirePlan=trigger==="wired"?spendWirePlan(actor.items.contents,payload.wireLength??20):null;
    const triggerRecord={trigger,...(wirePlan?{wireLength:wirePlan.length}:{}),lastFailedTurn:-99};

    if(!state.active) {
      const patches=[
        itemPatch(item,{"system.wearMode":"laidDown","system.ge":0,"system.storagePose":replace(pose),"system.dischargerTrigger":replace(triggerRecord)}),
        itemPatch(detonator,{"system.charges.value":0}),
        ...(wirePlan?wirePlan.updates.map(entry=>itemPatch(entry.item,{"system.charges.value":entry.left,"system.ge":entry.ge})):[])
      ];
      await savePerson(actor,{items:patches},()=>item.system.wearMode==="laidDown"&&detonator.system.charges.value===0,`setting up ${item.name}`);
      return `${actor.name}: ${item.name} set up (${trigger==="wired"?`wired, ${wirePlan.length}" wire`:"remote trigger"}); two-second setup recorded between encounters.`;
    }

    const key=`${state.id}:${state.turn}`,at=phaseStamp(state)+PEDESTRIAN_DISCHARGER_SETUP_PHASES;
    const before=beforeOperation([actor]);
    const operation={
      kind:PEDESTRIAN_DISCHARGER_SETUP_OP,
      owner:actor.uuid,
      encounter:state.id,
      item:item.id,
      trigger,
      wireLength:wirePlan?.length??0,
      pose,
      at
    };
    await savePerson(
      actor,
      {"system.personalOperation":replace(operation),"system.lastFired":key,"system.pedestrian.pace":"stationary"},
      ()=>actor.system.personalOperation?.kind===PEDESTRIAN_DISCHARGER_SETUP_OP&&actor.system.personalOperation.item===item.id&&actor.system.personalOperation.at===at&&actor.system.lastFired===key,
      `the setup of ${item.name}`
    );
    await holdOperation(before,operation,state);
    return `${actor.name}: setting up ${item.name} (${trigger==="wired"?`wired, ${wirePlan.length}" wire`:"remote trigger"}); completes in ${PEDESTRIAN_DISCHARGER_SETUP_PHASES} phases (2 seconds).`;
  }

  // Takedown: merely a firing action (Catalog from Hell p. 141).
  if(pose.scene)checkReach(item,pose,"pedestrian discharger");
  const proposed=actor.items.map(entry=>entry.id===item.id?{id:entry.id,type:entry.type,system:{...entry.system,wearMode:"carried"}}:entry);
  checkCarryLimit(actor,proposed);
  const nextGe=pedestrianDischargerBulk({type:item.type,system:{...item.system,wearMode:"carried"}});
  const key=`${state.id}:${state.turn}`;
  await savePerson(
    actor,
    {
      ...(state.active?{"system.lastFired":key,"system.pedestrian.pace":"stationary"}:{}),
      items:[itemPatch(item,{"system.wearMode":"carried","system.ge":nextGe,"system.storagePose":replace({}),"system.dischargerTrigger":replace({})})]
    },
    ()=>item.system.wearMode==="carried"&&item.system.ge===nextGe&&(!state.active||actor.system.lastFired===key),
    `taking down ${item.name}`
  );
  return `${actor.name}: took down ${item.name} (${PEDESTRIAN_DISCHARGER_GE} GE carried)${state.active?"; firing action used":""}.`;
}

// Phase-end completion of a 2-second pedestrian discharger setup (called from finishPersonalGear).
export async function finishPedestrianDischargerSetup(actor,operation,state,{tokenPose}={}) {
  let report,patches=null;
  try {
    if(!conscious(actor.system))throw new Error("the character is incapacitated");
    const item=actor.items.get(operation.item);
    if(!pedestrianDischargerItem(item)||item.system.wearMode!=="carried"||(item.system.durability?.value??0)<=0||(item.system.ammunition?.value??0)<=0) {
      throw new Error("the pedestrian discharger is no longer available to deploy");
    }
    const detonator=availableDetonator(actor.items.contents);
    if(!detonator)throw new Error("no available unstored detonator remains");
    const wirePlan=operation.trigger==="wired"?spendWirePlan(actor.items.contents,operation.wireLength):null;
    const triggerRecord={trigger:operation.trigger,...(wirePlan?{wireLength:wirePlan.length}:{}),lastFailedTurn:-99};
    patches=[
      itemPatch(item,{"system.wearMode":"laidDown","system.ge":0,"system.storagePose":replace(operation.pose),"system.dischargerTrigger":replace(triggerRecord)}),
      itemPatch(detonator,{"system.charges.value":0}),
      ...(wirePlan?wirePlan.updates.map(entry=>itemPatch(entry.item,{"system.charges.value":entry.left,"system.ge":entry.ge})):[])
    ];
    report=`${actor.name}: ${item.name} setup completed (${operation.trigger==="wired"?`wired, ${wirePlan.length}" wire`:"remote trigger"}; 0 GE while deployed).`;
  } catch(error) {
    report=`${actor.name}: pedestrian discharger setup cancelled; ${error.message}.`;
  }
  const unsaved=await tryPerson(
    actor,
    {"system.personalOperation":replace({}),...(patches?{items:patches}:{})},
    ()=>!actor.system.personalOperation?.encounter&&(!patches||actor.items.get(operation.item)?.system.wearMode==="laidDown")
  );
  return unsaved?{pending:`${actor.name}: the end of the pedestrian discharger setup ${unsaved}; it stays pending and is tried again at the next phase end.`}:report;
}

// Detonate a deployed pedestrian discharger via wired plunger or remote trigger (Catalog from Hell p. 141).
export async function triggerPedestrianDischarger(actor,payload,state,user,deps) {
  if(actor?.type!=="driver"||!actor.testUserPermission(user,"OWNER"))throw new Error("Own this character to trigger a pedestrian discharger.");
  if(!state.active||payload.phase!==`${state.id}:${state.turn}:${state.phase}`)throw new Error("Use the current encounter phase.");
  if(!controlsAvailable(actor.system))throw new Error("This character cannot operate weapon controls.");
  const ped=actor.system.pedestrian??{};
  if(actor.system.boarding?.encounter||actor.system.personalOperation?.encounter||resting(ped)||ped.standingUntil>phaseStamp(state)) {
    throw new Error("Finish the pending action, standing or rest before triggering a pedestrian discharger.");
  }
  const foot=representedOnFoot(actor.system,state.participants.includes(actor.uuid));
  if(foot&&["sprint","crawl"].includes(ped.pace))throw new Error("Sprinting or crawling characters cannot trigger a pedestrian discharger.");
  const key=`${state.id}:${state.turn}`;
  if(actor.system.lastFired===key)throw new Error("This character has already used this turn's firing action.");
  const item=actor.items.get(payload.itemId);
  if(!pedestrianDischargerItem(item)||item.system.wearMode!=="laidDown"||(item.system.durability?.value??0)<=0||(item.system.ammunition?.value??0)<=0) {
    throw new Error("Choose a deployed, unfired pedestrian discharger.");
  }
  const where=item.system.storagePose,trig=item.system.dischargerTrigger??{};
  if(!where?.scene)throw new Error("This pedestrian discharger has no recorded deployment position.");
  if(!PEDESTRIAN_DISCHARGER_TRIGGERS.includes(trig.trigger))throw new Error("This pedestrian discharger has no armed detonator trigger.");

  await deps.assertMovementComplete(state);
  let operatorToken=null,operatorPose=null;
  if(foot) {
    operatorToken=await deps.tokenFor(actor,payload.tokenUuid,user);
    operatorPose=deps.tokenPose(operatorToken).pose;
  } else {
    const vehicles=game.actors.filter(other=>other.type==="vehicle"&&state.participants.includes(other.uuid)&&other.system.crew.some(member=>member.actorId===actor.id)&&(!actor.system.seatedVehicle||actor.system.seatedVehicle===other.uuid));
    if(vehicles.length!==1)throw new Error("Record this character's occupied vehicle before triggering a pedestrian discharger from it.");
    operatorToken=await deps.tokenFor(vehicles[0],payload.carrierTokenUuid,user);
    operatorPose=deps.tokenPose(operatorToken).pose;
  }
  const scene=operatorToken.parent;
  if(where.scene!==scene.id)throw new Error("The deployed pedestrian discharger is on another scene.");
  const distance=Math.hypot(where.x-operatorPose.x,where.y-operatorPose.y);

  let triggerNote="";
  if(trig.trigger==="wired") {
    if(!availablePlunger(actor.items.contents))throw new Error("Carry an available unstored plunger to trigger a wired pedestrian discharger.");
    if(distance>(trig.wireLength??0)+1e-8)throw new Error(`The contact wire does not reach the discharger (${distance.toFixed(2)}" away, ${trig.wireLength??0}" wire laid).`);
    triggerNote="wired plunger";
  } else {
    if(remoteDetonatorRetryBlocked(trig.lastFailedTurn,state.turn))throw new Error("A missed remote trigger can be tried again every other turn.");
    const rolled=(await deps.roll("2d6")).total;
    const check=remoteDetonatorRoll({dice:rolled,distance});
    if(!check.detonated) {
      const nextTrig={...trig,lastFailedTurn:state.turn};
      await savePerson(
        actor,
        {"system.lastFired":key,...(foot?{"system.pedestrian.pace":"stationary"}:{}),items:[itemPatch(item,{"system.dischargerTrigger":replace(nextTrig)})]},
        ()=>actor.system.lastFired===key&&item.system.dischargerTrigger?.lastFailedTurn===state.turn,
        `remote trigger attempt on ${item.name}`
      );
      return `${actor.name}: remote trigger on ${item.name} missed (2d6 ${check.dice} vs ${check.required} at ${Number(distance.toFixed(2))}"); can retry every other turn.`;
    }
    triggerNote=`remote trigger (2d6 ${check.dice} vs ${check.required})`;
  }

  // Spend the discharger shot and the character's firing action atomically before placing the burst/field.
  await savePerson(
    actor,
    {"system.lastFired":key,...(foot?{"system.pedestrian.pace":"stationary"}:{}),items:[itemPatch(item,{"system.ammunition.value":0})]},
    ()=>item.system.ammunition.value===0&&actor.system.lastFired===key,
    `firing ${item.name}`
  );

  const base=PRESETS[item.system.personalProfile]?.system??item.system;
  const charge=burstChargeOf(base);
  if(charge) {
    const stamp=phaseStamp(state);
    const grenade={
      id:`${state.id}:${item.uuid}:${state.turn}:${state.phase}:pedDischarger`,
      actor:actor.uuid,
      scene:scene.id,
      ...(where.level?{level:where.level}:levelRecord(operatorToken)),
      type:charge,
      fuse:"timer",
      status:"landed",
      placed:true,
      activatedAt:stamp,
      landsAt:stamp,
      detonatesAt:stamp,
      position:{x:where.x,y:where.y},
      charge:item.id
    };
    state.grenades=[...(state.grenades??[]),grenade];
    try {
      await deps.saveEncounter(state);
    } catch(error) {
      throw Object.assign(reasonedError(error,reason=>`${actor.name}: ${item.name} fired, but the encounter state did not save (${reason}). Do not repeat; the GM resolves its burst by hand.`),{committed:true});
    }
    return `${actor.name}: triggered ${item.name} via ${triggerNote}; its burst resolves at the end of this phase.`;
  }

  const fieldKind=droppedFieldKind(base),fieldName=FIELD_NAMES[fieldKind]??fieldKind;
  const {length:zoneLength,width:zoneWidth}=droppedFieldSize(base);
  const scale=where.scale||(scene.grid.size*15/scene.grid.distance);
  const heading=where.heading??0;
  const waterCheck=droppedFieldWater(operatorToken,{tokenPose:deps.tokenPose},{x:where.x,y:where.y,rotation:heading},{length:zoneLength,width:zoneWidth});
  const inWater=waterCheck.touches,waterNames=waterCheck.water.map(region=>region.name).join(", ");
  const effect=inWater&&WATER_DROPPED_WEAPONS.includes(base.kind)?waterDroppedWeaponEffect(base.kind,{touches:waterCheck.touches,covered:waterCheck.covered}):null;
  if(effect&&!effect.effective) {
    return `${actor.name}: triggered ${item.name} via ${triggerNote}; ${fieldName} released in water (${waterNames}) and has no effect.`;
  }
  const oily=["oil","burningOil"].includes(base.kind),dry=inWater&&oily?waterCheck.dry:null;
  const placement=`${state.id}:${item.id}:${state.turn}:${state.phase}`;
  const drawingData={
    ...(effect?.hidden?{hidden:true}:{}),
    x:where.x*scale-zoneWidth*scale/2,
    y:where.y*scale-zoneLength*scale/2,
    rotation:heading,
    shape:{type:"r",width:zoneWidth*scale,height:zoneLength*scale},
    fillType:1,
    fillColor:FIELD_COLORS[fieldKind]??"#737b89",
    fillAlpha:0.4,
    strokeWidth:2,
    ...fieldLevelData(where.level??levelOf(operatorToken)),
    flags:{[ID]:{placement,hazard:hazardState({kind:fieldKind,...(fieldLoad(fieldKind,base.fieldLoad)?{load:fieldLoad(fieldKind,base.fieldLoad)}:{}),...hazardTiming(fieldKind,state,base.fieldLoad),...(effect?.partial&&dry?.length?{dry}:{}),created:state.turn,checked:[]},state)}}
  };
  const created=await confirmedWrite(
    ()=>scene.createEmbeddedDocuments("Drawing",[drawingData]),
    ()=>scene.drawings.contents.some(d=>d.getFlag(ID,"placement")===placement)
  );
  if(!created.saved) {
    if(created.error)gmNotice(`${actor.name}: ${item.name}'s ${fieldName} field could not be created (${failureText(created.error)}).`);
    return `${actor.name}: triggered ${item.name} via ${triggerNote}, but the ${fieldName} field could not be placed; the GM places it by hand.`;
  }
  return `${actor.name}: triggered ${item.name} via ${triggerNote}; ${fieldName} field placed at (${Number(where.x.toFixed(2))}, ${Number(where.y.toFixed(2))}).`;
}
