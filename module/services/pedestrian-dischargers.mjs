// SPDX-License-Identifier: GPL-3.0-only
// Catalog from Hell (1992), p. 141: pedestrian discharger mount service.
import {PRESETS} from "../data/equipment.mjs";
import {PEDESTRIAN_DISCHARGER_SOURCE,PEDESTRIAN_DISCHARGER_SETUP_OP,PEDESTRIAN_DISCHARGER_GE,PEDESTRIAN_DISCHARGER_SETUP_PHASES,PEDESTRIAN_DISCHARGER_TRIGGERS,pedestrianDischargerItem,pedestrianDischargerItemData,pedestrianDischargerBulk,remoteDetonatorRoll,remoteDetonatorRetryBlocked} from "../rules/pedestrian-dischargers.mjs";
import {burstChargeOf} from "../rules/dischargers.mjs";
import {droppedFieldKind,droppedFieldSize} from "../rules/equipment.mjs";
import {fieldLoad,hazardState,hazardTiming,phaseStamp} from "../rules/hazards.mjs";
import {scalePhases} from "../rules/ruleset.mjs";
import {activeRuleset} from "./ruleset.mjs";
import {fieldLevelData} from "../rules/field-levels.mjs";
import {WATER_DROPPED_WEAPONS,waterDroppedWeaponEffect} from "../rules/terrain.mjs";
import {availableDetonator,availablePlunger,spendWirePlan} from "../rules/personal-explosives.mjs";
import {personalLoad} from "../rules/personal-equipment.mjs";
import {personalCarryLimit} from "../rules/personal-armor.mjs";
import {assertCarriedLoadLegal} from "./weight-encumbrance.mjs";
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

const ID="ballistic-asphalt",replace=v=>new foundry.data.operators.ForcedReplacement(v);
const COLORS={smoke:"#737b89",irritant:"#9aa86b",paint:"#c9a34b",oil:"#292535",burningOil:"#292535",chaff:"#dfe3e8",sand:"#d6c598",foam:"#e6eef2",flameCloud:"#c9a34b"};
const NAMES={smoke:"smoke",irritant:"tear gas",paint:"paint",oil:"oil",burningOil:"burning oil",chaff:"chaff",sand:"sand",foam:"foam",flameCloud:"flame cloud"};
const checkCarry=(a,items)=>assertCarriedLoadLegal(a,items,{mode:"addition",geError:c=>`Exceeds ${c}-GE carry limit.`});
const ownDriver=(a,u)=>{if(a?.type!=="driver"||!a.testUserPermission(u,"OWNER"))throw new Error("Own this character first.");};
const scenePose=(a,tp,h)=>{const t=tp&&canvas.scene?a.getActiveTokens(false,true).find(x=>x.parent.id===canvas.scene?.id):null;if(!t)return null;const s=tp(t);return {scene:t.parent.id,level:wallsAt(t).level,x:s.pose.x,y:s.pose.y,scale:s.scale,heading:finite(h??s.pose.rotation??0,"Heading")};};
const requireTurn=(a,p,s,foot,needFoot=false)=>{
  if(p.phase!==`${s.id}:${s.turn}:${s.phase}`)throw new Error("Use the current encounter phase.");
  const ped=a.system.pedestrian??{};
  if(!conscious(a.system)||a.system.boarding?.encounter||a.system.personalOperation?.encounter||resting(ped)||ped.standingUntil>phaseStamp(s)||((needFoot||foot)&&["sprint","crawl"].includes(ped.pace)))throw new Error("Finish the pending action, standing, rest, sprint or crawl first.");
  if(a.system.lastFired===`${s.id}:${s.turn}`)throw new Error("Already used this turn's firing action.");
  if(needFoot&&!foot)throw new Error("Deploy or take down a pedestrian discharger while on foot.");
  if(needFoot&&!s.participants.includes(a.uuid))throw new Error("Include this pedestrian in the encounter.");
};
const deployPatches=(item,pose,trigger,det,wire)=>[itemPatch(item,{"system.wearMode":"laidDown","system.ge":0,"system.storagePose":replace(pose),"system.dischargerTrigger":replace({trigger,...(wire?{wireLength:wire.length}:{}),lastFailedTurn:-99})}),itemPatch(det,{"system.charges.value":0}),...(wire?wire.updates.map(e=>itemPatch(e.item,{"system.charges.value":e.left,"system.ge":e.ge})):[])];

export async function pedestrianDischargerEquipment(actor,action,payload,state,user,{tokenPose}={}) {
  ownDriver(actor,user);
  if(state.active)throw new Error("Change personal loadouts between encounters.");
  const allowed=worldPublications();
  requireAllowedSource("Pedestrian discharger mount",PEDESTRIAN_DISCHARGER_SOURCE,allowed);
  if(typeof payload.preset==="string"&&Object.hasOwn(PRESETS,payload.preset))requireAllowedPreset(PRESETS[payload.preset],allowed);
  const item=pedestrianDischargerItemData(payload.preset,{wearMode:payload.initialMode??"carried"});
  if(item.system.wearMode==="laidDown"){const p=scenePose(actor,tokenPose);if(!p)throw new Error("Place character on a scene first.");item.system.storagePose=p;}
  checkCarry(actor,[...actor.items.contents,item]);
  const price=item.system.cost,buy=action==="buyPedestrianDischarger";
  if(buy)await chargeCampaign(actor,{cost:price,kind:"personalPurchase",name:item.name,insufficient:`Insufficient funds; ${item.name} costs $${price}.`});
  await addPersonItem(actor,item,buy?price:0);
  return `${actor.name}: ${item.name} added${buy?` for $${price}`:" during loadout setup"}.`;
}

export async function changePedestrianDischarger(actor,payload,state,user,deps) {
  ownDriver(actor,user);
  const item=actor.items.get(payload.itemId);
  if(!pedestrianDischargerItem(item)||(item.system.quantity??1)!==1||(item.system.durability?.value??0)<=0)throw new Error("Choose an available pedestrian discharger.");
  const mode=choice(payload.mode,["carried","laidDown"],"pedestrian discharger position");
  if(item.system.wearMode===mode)throw new Error("Already in that position.");
  if(mode==="laidDown"&&(item.system.ammunition?.value??0)<=0)throw new Error("This discharger has already been fired.");
  let pose={};
  if(!state.active)pose=scenePose(actor,deps.tokenPose,payload.heading)??{};
  else {
    requireTurn(actor,payload,state,representedOnFoot(actor.system,state.participants.includes(actor.uuid)),true);
    await deps.assertMovementComplete(state);
    const tok=await deps.tokenFor(actor,payload.tokenUuid,user),s=deps.tokenPose(tok);
    pose={scene:tok.parent.id,level:wallsAt(tok).level,x:s.pose.x,y:s.pose.y,scale:s.scale,heading:finite(payload.heading??s.pose.rotation??0,"Heading"),...climbPose(tok)};
  }
  const key=`${state.id}:${state.turn}`;
  if(mode==="laidDown") {
    if(!pose.scene)throw new Error("Place character on a scene first.");
    if(state.active&&partWayUp(actor.system.pedestrian,state))throw new Error(LAY_DOWN_REFUSAL);
    const trigger=choice(payload.trigger??"wired",PEDESTRIAN_DISCHARGER_TRIGGERS,"discharger trigger"),det=availableDetonator(actor.items.contents);
    if(!det)throw new Error("Setting up a pedestrian discharger requires an unstored detonator.");
    const wire=trigger==="wired"?spendWirePlan(actor.items.contents,payload.wireLength??20):null,desc=trigger==="wired"?`wired, ${wire.length}" wire`:"remote trigger";
    if(!state.active) {
      await savePerson(actor,{items:deployPatches(item,pose,trigger,det,wire)},()=>item.system.wearMode==="laidDown"&&det.system.charges.value===0,`setting up ${item.name}`);
      return `${actor.name}: ${item.name} set up (${desc}); 2-s setup recorded between encounters.`;
    }
    const ruleset=activeRuleset(state),setupPhases=scalePhases(PEDESTRIAN_DISCHARGER_SETUP_PHASES,ruleset);
    const at=phaseStamp(state)+setupPhases,before=beforeOperation([actor]);
    const op={kind:PEDESTRIAN_DISCHARGER_SETUP_OP,owner:actor.uuid,encounter:state.id,item:item.id,trigger,wireLength:wire?.length??0,pose,at};
    await savePerson(actor,{"system.personalOperation":replace(op),"system.lastFired":key,"system.pedestrian.pace":"stationary"},()=>actor.system.personalOperation?.kind===PEDESTRIAN_DISCHARGER_SETUP_OP&&actor.system.personalOperation.item===item.id&&actor.system.personalOperation.at===at&&actor.system.lastFired===key,`setup of ${item.name}`);
    await holdOperation(before,op,state);
    return `${actor.name}: setting up ${item.name} (${desc}); completes in ${setupPhases} phases (2 seconds).`;
  }
  if(pose.scene)checkReach(item,pose,"pedestrian discharger");
  checkCarry(actor,actor.items.map(e=>e.id===item.id?{id:e.id,type:e.type,system:{...e.system,wearMode:"carried"}}:e));
  const nextGe=pedestrianDischargerBulk({type:item.type,system:{...item.system,wearMode:"carried"}});
  await savePerson(actor,{...(state.active?{"system.lastFired":key,"system.pedestrian.pace":"stationary"}:{}),items:[itemPatch(item,{"system.wearMode":"carried","system.ge":nextGe,"system.storagePose":replace({}),"system.dischargerTrigger":replace({})})]},()=>item.system.wearMode==="carried"&&item.system.ge===nextGe&&(!state.active||actor.system.lastFired===key),`takedown of ${item.name}`);
  return `${actor.name}: took down ${item.name} (${PEDESTRIAN_DISCHARGER_GE} GE carried)${state.active?"; firing action used":""}.`;
}

export async function finishPedestrianDischargerSetup(actor,op) {
  let report,patches=null;
  try {
    if(!conscious(actor.system))throw new Error("character incapacitated");
    const item=actor.items.get(op.item);
    if(!pedestrianDischargerItem(item)||item.system.wearMode!=="carried"||(item.system.durability?.value??0)<=0||(item.system.ammunition?.value??0)<=0)throw new Error("discharger no longer available");
    const det=availableDetonator(actor.items.contents);if(!det)throw new Error("no unstored detonator remains");
    const wire=op.trigger==="wired"?spendWirePlan(actor.items.contents,op.wireLength):null;
    patches=deployPatches(item,op.pose,op.trigger,det,wire);
    report=`${actor.name}: ${item.name} setup completed (${op.trigger==="wired"?`wired, ${wire.length}" wire`:"remote trigger"}; 0 GE while deployed).`;
  } catch(error) {report=`${actor.name}: pedestrian discharger setup cancelled; ${error.message}.`;}
  const unsaved=await tryPerson(actor,{"system.personalOperation":replace({}),...(patches?{items:patches}:{})},()=>!actor.system.personalOperation?.encounter&&(!patches||actor.items.get(op.item)?.system.wearMode==="laidDown"));
  return unsaved?{pending:`${actor.name}: end of pedestrian discharger setup ${unsaved}; retries next phase end.`}:report;
}

export async function triggerPedestrianDischarger(actor,payload,state,user,deps) {
  ownDriver(actor,user);
  if(!state.active)throw new Error("Use the current encounter phase.");
  const ruleset=activeRuleset(state);
  if(!controlsAvailable(actor.system,{ruleset}))throw new Error("Cannot operate weapon controls.");
  const foot=representedOnFoot(actor.system,state.participants.includes(actor.uuid)),key=`${state.id}:${state.turn}`;
  requireTurn(actor,payload,state,foot,false);
  const item=actor.items.get(payload.itemId),where=item?.system.storagePose,trig=item?.system.dischargerTrigger??{};
  if(!pedestrianDischargerItem(item)||item.system.wearMode!=="laidDown"||(item.system.durability?.value??0)<=0||(item.system.ammunition?.value??0)<=0)throw new Error("Choose a deployed, unfired pedestrian discharger.");
  if(!where?.scene||!PEDESTRIAN_DISCHARGER_TRIGGERS.includes(trig.trigger))throw new Error("Discharger has no armed trigger.");
  await deps.assertMovementComplete(state);
  const opTok=foot?await deps.tokenFor(actor,payload.tokenUuid,user):await (async()=>{const vs=game.actors.filter(o=>o.type==="vehicle"&&state.participants.includes(o.uuid)&&o.system.crew.some(m=>m.actorId===actor.id)&&(!actor.system.seatedVehicle||actor.system.seatedVehicle===o.uuid));if(vs.length!==1)throw new Error("Record occupied vehicle before triggering from it.");return deps.tokenFor(vs[0],payload.carrierTokenUuid,user);})();
  const scene=opTok.parent,opPose=deps.tokenPose(opTok).pose;
  if(where.scene!==scene.id)throw new Error("Deployed discharger is on another scene.");
  const dist=Math.hypot(where.x-opPose.x,where.y-opPose.y);
  let note="wired plunger";
  if(trig.trigger==="wired") {
    if(!availablePlunger(actor.items.contents))throw new Error("Carry an unstored plunger for a wired discharger.");
    if(dist>(trig.wireLength??0)+1e-8)throw new Error(`Contact wire does not reach (${dist.toFixed(2)}" away, ${trig.wireLength??0}" wire laid).`);
  } else {
    if(remoteDetonatorRetryBlocked(trig.lastFailedTurn,state.turn))throw new Error("Retry remote trigger every other turn.");
    const check=remoteDetonatorRoll({dice:(await deps.roll("2d6")).total,distance:dist});
    if(!check.detonated) {
      await savePerson(actor,{"system.lastFired":key,...(foot?{"system.pedestrian.pace":"stationary"}:{}),items:[itemPatch(item,{"system.dischargerTrigger":replace({...trig,lastFailedTurn:state.turn})})]},()=>actor.system.lastFired===key&&item.system.dischargerTrigger?.lastFailedTurn===state.turn,`remote trigger on ${item.name}`);
      return `${actor.name}: remote trigger on ${item.name} missed (2d6 ${check.dice} vs ${check.required} at ${Number(dist.toFixed(2))}"); can retry every other turn.`;
    }
    note=`remote trigger (2d6 ${check.dice} vs ${check.required})`;
  }
  await savePerson(actor,{"system.lastFired":key,...(foot?{"system.pedestrian.pace":"stationary"}:{}),items:[itemPatch(item,{"system.ammunition.value":0})]},()=>item.system.ammunition.value===0&&actor.system.lastFired===key,`firing ${item.name}`);
  const base=PRESETS[item.system.personalProfile]?.system??item.system,charge=burstChargeOf(base);
  if(charge) {
    const stamp=phaseStamp(state);
    state.grenades=[...(state.grenades??[]),{id:`${state.id}:${item.uuid}:${state.turn}:${state.phase}:pedDischarger`,actor:actor.uuid,scene:scene.id,...(where.level?{level:where.level}:levelRecord(opTok)),type:charge,fuse:"timer",status:"landed",placed:true,activatedAt:stamp,landsAt:stamp,detonatesAt:stamp,position:{x:where.x,y:where.y},charge:item.id}];
    try{await deps.saveEncounter(state);}catch(error){throw Object.assign(reasonedError(error,r=>`${actor.name}: ${item.name} fired, but encounter state did not save (${r}); GM resolves burst by hand.`),{committed:true});}
    return `${actor.name}: triggered ${item.name} via ${note}; its burst resolves at the end of this phase.`;
  }
  const fKind=droppedFieldKind(base),fName=NAMES[fKind]??fKind,{length:zL,width:zW}=droppedFieldSize(base),scale=where.scale||(scene.grid.size*15/scene.grid.distance),heading=where.heading??0;
  const water=droppedFieldWater(opTok,{tokenPose:deps.tokenPose},{x:where.x,y:where.y,rotation:heading},{length:zL,width:zW});
  const eff=water.touches&&WATER_DROPPED_WEAPONS.includes(base.kind)?waterDroppedWeaponEffect(base.kind,water):null;
  if(eff&&!eff.effective)return `${actor.name}: triggered ${item.name} via ${note}; ${fName} in water (${water.water.map(r=>r.name).join(", ")}) has no effect.`;
  const dry=water.touches&&["oil","burningOil"].includes(base.kind)?water.dry:null,placement=`${state.id}:${item.id}:${state.turn}:${state.phase}`;
  const load=fieldLoad(fKind,base.fieldLoad),fLabel=load==="hotSmoke"?"hot smoke":fName,hazard=hazardState({kind:fKind,...(load?{load}:{}),...hazardTiming(fKind,state,base.fieldLoad),...(eff?.partial&&dry?.length?{dry}:{}),created:state.turn,checked:[]},state);
  const drawing={...(eff?.hidden?{hidden:true}:{}),x:where.x*scale-zW*scale/2,y:where.y*scale-zL*scale/2,rotation:heading,shape:{type:"r",width:zW*scale,height:zL*scale},fillType:1,fillColor:COLORS[fKind]??"#737b89",fillAlpha:0.4,strokeWidth:2,...fieldLevelData(where.level??levelOf(opTok)),flags:{[ID]:{placement,hazard}}};
  const created=await confirmedWrite(()=>scene.createEmbeddedDocuments("Drawing",[drawing]),()=>scene.drawings.contents.some(d=>d.getFlag(ID,"placement")===placement));
  if(!created.saved){if(created.error)gmNotice(`${actor.name}: ${item.name}'s ${fLabel} field failed (${failureText(created.error)}).`);return `${actor.name}: triggered ${item.name} via ${note}, but ${fLabel} field could not be placed; GM places by hand.`;}
  const effectNotes=deps.settlePlacedField?await deps.settlePlacedField(scene,drawing,{x:where.x,y:where.y},state,fKind==="foam"?{cause:"pedestrian foam discharger",count:1}:null):[];
  return `${actor.name}: triggered ${item.name} via ${note}; ${fLabel} field placed at (${Number(where.x.toFixed(2))}, ${Number(where.y.toFixed(2))}).${effectNotes.length?` ${effectNotes.join(" ")}`:""}`;
}
