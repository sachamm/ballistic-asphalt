// SPDX-License-Identifier: GPL-3.0-only
// Pure zero-Foundry state machines and validators for the Tactical Bar:
// CommandGate, SalvoComposer, KeyboardPointPicker, 6-level scoped mode priority,
// physical-occupant vs. remote-operator projection, phase-end recovery controls,
// 5-field blankZero validator, and OverrideLedger (Spec v10.1 §§2.4–2.5, 3.2–3.4, #866).
import {actionFeedbackText,actionReportView} from "./action-feedback.mjs";
import {controllerId} from "../rules/substitute-driver.mjs";
import {representedOnFoot} from "../rules/pedestrians.mjs";
import {CLASSIC_RULESET,phasesPerTurn} from "../rules/ruleset.mjs";

export const ENCOUNTER_GATE_KEY="__encounter__";
export const COMMAND_GATE_TIMEOUT_MS=15_000;
export const TERMINAL_REPORT_STATUSES=Object.freeze(["complete","partial","failed","blocked","unsupported"]);
export const ACTIVE_GATE_STATUSES=Object.freeze(["checking","saving","submitting","pending","running"]);

export const ENCOUNTER_WIDE_ACTIONS=Object.freeze([
  "start","next","skipEmptyPhases","revealSpeeds","togglePriorityPause","end","practice","restorePractice","confirmPhaseEnd","discardPhaseDebris",
  "acknowledgeReconciliation","discardPendingHit","recordFightAwards","dropFightReport",
  "setBuildingScenario","setFiringWeather","setNightCombat",
  "startRace","endRace","correctRace","atlasRoadSection","reinforcementClock","eventScoreboard"
]);

export const PERSONAL_GATE_ACTIONS=Object.freeze([
  "movePedestrian","finishPedestrianMove","walkCycle","pedestrianPace",
  "personalAttack","fireTripod","meleeAttack",
  "throwGrenade","throwOutGrenade","pickUpGrenade","firePersonalGrenadeLauncher","setGrenadeTimer",
  "jumpFromVehicle","disembark","board","door","changeDriver","stopPickUp",
  "injurePerson","usePortableExtinguisher"
]);

export const PHASE_END_PREREQUISITE_ACTIONS=Object.freeze([
  "move","skipMovement","movePedestrian","finishPedestrianMove","selectSweepCasualties"
]);

export const MODE_PRIORITY_ORDER=Object.freeze([
  "gm-recovery","forced-state","pending-push","on-foot","fire","move"
]);

export const REMOTE_GUIDANCE_CONTROL_REFUSAL="Disconnect remote guidance before changing controls.";
export const REMOTE_OPERATOR_PHYSICAL_REFUSAL="Remote operators remain aboard the sending vehicle.";
export const REMOTE_REFUSED_CONTROL_ACTIONS=Object.freeze(["takeControl","switchDriver","programAutopilot"]);
export const REMOTE_REFUSED_PHYSICAL_ACTIONS=Object.freeze([
  "jumpFromVehicle","disembark","board","door","changeDriver","injurePerson"
]);

export const BLANK_ZERO_FIELDS=Object.freeze(["modifier","personalModifier","grenadeModifier","throwOffset","road"]);
export const REQUIRED_NUMERIC_FIELDS=Object.freeze([
  "speed","distance","angle","drift","skid","difficulty","injuryAmount",
  "groundX","groundY","grenadeX","grenadeY","grenadeDelay","setupGrenadeDelay",
  "tire","personalTire","searchlightNumber","personalSearchlight","pedestrianSpeed","tripMass","atadRange"
]);
export const PAIRED_OPTIONAL_EXIT_FIELDS=Object.freeze(["exitSquareX","exitSquareY"]);

export const POINT_PICKER_STEPS=Object.freeze([0.25,0.5,1]);
export const MAP_CHANGED_REVALIDATING_NOTICE="Map changed since opened — revalidating";
const lastPhaseWarning=phase=>`Phase ${phase} warning: previously applied end-of-turn fire, deceleration, speed losses, and end-of-turn effects must be manually reversed before rerunning.`;
export const PHASE5_DISCARD_WARNING=lastPhaseWarning(5);

const ENCOUNTER_WIDE_SET=new Set(ENCOUNTER_WIDE_ACTIONS);
const PERSONAL_ACTION_SET=new Set(PERSONAL_GATE_ACTIONS);
const TERMINAL_STATUS_SET=new Set(TERMINAL_REPORT_STATUSES);
const ACTIVE_STATUS_SET=new Set(ACTIVE_GATE_STATUSES);
const LOCKING_STATUS_SET=new Set([...ACTIVE_GATE_STATUSES,"unconfirmed","outcome-unknown"]);
const BLANK_ZERO_SET=new Set(BLANK_ZERO_FIELDS);
const REMOTE_CONTROL_SET=new Set(REMOTE_REFUSED_CONTROL_ACTIONS);
const REMOTE_PHYSICAL_SET=new Set(REMOTE_REFUSED_PHYSICAL_ACTIONS);
const PREREQUISITE_SET=new Set(PHASE_END_PREREQUISITE_ACTIONS);
const NUDGE_DELTAS=Object.freeze({
  ArrowRight:[1,0],right:[1,0],ArrowLeft:[-1,0],left:[-1,0],ArrowDown:[0,1],down:[0,1],ArrowUp:[0,-1],up:[0,-1]
});

const round4=v=>Math.round(Number(v)*10000)/10000;
const clonePlain=v=>v===undefined?undefined:JSON.parse(JSON.stringify(v));

/** Resolves CommandGate key: `__encounter__` for encounter-wide, driverUuid for personal, vehicleUuid (incl. `conditions`) for vehicle. */
export function commandGateKey({action,actorUuid="",vehicleUuid="",driverUuid=""}={}) {
  if(ENCOUNTER_WIDE_SET.has(action))return ENCOUNTER_GATE_KEY;
  if(PERSONAL_ACTION_SET.has(action))return String(driverUuid||actorUuid||"");
  return String(vehicleUuid||actorUuid||"");
}

// The reason a refused request gives in its own Chat card, as plain text.
const ENTITIES={amp:"&",lt:"<",gt:">",quot:'"',"#39":"'","#x27":"'",nbsp:" "};
function refusalOf(message,status) {
  if(!["failed","blocked"].includes(status))return "";
  return String(message?.content??"").replace(/<[^>]*>/g," ").replace(/&(#?\w+);/g,(all,name)=>ENTITIES[name]??all).replace(/\s+/g," ").trim();
}

/** Per-target CommandGate: single in-flight lock, synchronous post-create terminal check, single `partial` dispatch, active-GM loss & >15s timeout -> `unconfirmed`. */
export class CommandGate {
  constructor({timeoutMs=COMMAND_GATE_TIMEOUT_MS}={}) {
    this._timeoutMs=Math.max(1,Number(timeoutMs)||COMMAND_GATE_TIMEOUT_MS);
    this._entries=new Map();
    this._nextToken=1;
  }
  isLocked(key){const e=this._entries.get(key);return Boolean(e&&LOCKING_STATUS_SET.has(e.status));}
  getEntry(key){const e=this._entries.get(key);return e?{...e}:null;}
  allEntries(){return [...this._entries.values()].map(e=>({...e}));}

  begin({action,actorUuid="",sourceActorUuid="",vehicleUuid="",driverUuid="",authorId="",phase="",stage="submitting",now=Date.now()}={}) {
    const key=commandGateKey({action,actorUuid,vehicleUuid,driverUuid});
    if(!key)return {ok:false,key:"",token:null,reason:"Missing command gate target key.",entry:null};
    const existing=this._entries.get(key);
    if(existing&&LOCKING_STATUS_SET.has(existing.status)) {
      return {ok:false,key,token:null,reason:"Another action is currently in progress for this target.",entry:{...existing}};
    }
    const ts=Number.isFinite(now)?now:Date.now(),token=this._nextToken++;
    const entry={
      key,token,sourceActorUuid,action:String(action??""),actorUuid:String(actorUuid||vehicleUuid||driverUuid||""),authorId:String(authorId??""),
      messageId:null,status:ACTIVE_STATUS_SET.has(stage)?stage:"submitting",startedAt:ts,updatedAt:ts,
      error:"",refusal:"",phase:String(phase??""),partialDispatched:false,canOpenReport:false
    };
    this._entries.set(key,entry);
    return {ok:true,key,token,reason:"",entry:{...entry}};
  }

  markStage(key,stage,{error="",now=Date.now(),token=null}={}) {
    const e=this._entries.get(key);if(!e||(token!==null&&token!==undefined&&e.token!==token))return null;
    e.status=String(stage??"");e.updatedAt=Number.isFinite(now)?now:Date.now();
    if(error)e.error=String(error);
    return {...e};
  }

  _emitPartialOnce(e,onPartial) {
    if(e.status!=="partial"||e.partialDispatched)return null;
    e.partialDispatched=true;
    const detail={
      key:e.key,action:e.action,actorUuid:e.actorUuid,messageId:e.messageId,status:"partial",
      text:actionFeedbackText({action:e.action,actorUuid:e.actorUuid,stage:"partial"},"partial")
    };
    if(typeof onPartial==="function")onPartial(detail);
    return detail;
  }

  attachCreatedMessage(key,message,{request=null,evaluateReport=actionReportView,now=Date.now(),onPartial=null,token=null}={}) {
    const e=this._entries.get(key);if(!e)return null;
    const expected=token??request?.token??null;
    if(expected!==null&&expected!==undefined&&e.token!==expected)return {entry:{...e},ignored:true,released:false,terminal:false,partialEvent:null};
    const ts=Number.isFinite(now)?now:Date.now();
    if(!message?.id){e.status="unconfirmed";e.updatedAt=ts;return {entry:{...e},released:false,terminal:false,partialEvent:null};}
    e.messageId=message.id;
    const req=request??{action:e.action,actorUuid:e.actorUuid,authorId:e.authorId,messageId:message.id};
    const view=evaluateReport(message,req);
    e.status=view.status;e.refusal=view.canOpen?refusalOf(message,view.status):"";e.canOpenReport=Boolean(view.canOpen);e.updatedAt=ts;
    const partialEvent=this._emitPartialOnce(e,onPartial);
    return {entry:{...e},released:!LOCKING_STATUS_SET.has(e.status),terminal:TERMINAL_STATUS_SET.has(e.status),partialEvent};
  }

  resolveGmQuery(key,{status="complete",messageId=null,error="",now=Date.now(),token=null}={},options={}) {
    const e=this._entries.get(key);if(!e)return null;
    const expected=token??options?.token??null;
    if(expected!==null&&expected!==undefined&&e.token!==expected)return {entry:{...e},ignored:true,released:false,terminal:false,partialEvent:null};
    if(messageId)e.messageId=messageId;
    e.status=TERMINAL_STATUS_SET.has(status)||["unconfirmed","outcome-unknown","not-sent"].includes(status)?status:"unsupported";
    e.error=String(error??"");e.updatedAt=Number.isFinite(now)?now:Date.now();
    const partialEvent=this._emitPartialOnce(e,options?.onPartial);
    return {entry:{...e},released:!LOCKING_STATUS_SET.has(e.status),terminal:TERMINAL_STATUS_SET.has(e.status),partialEvent};
  }

  onChatMessageUpdate(message,{evaluateReport=actionReportView,now=Date.now(),onPartial=null}={}) {
    if(!message?.id)return [];
    const updates=[],ts=Number.isFinite(now)?now:Date.now();
    for(const e of this._entries.values()) {
      if(e.messageId!==message.id)continue;
      const view=evaluateReport(message,{action:e.action,actorUuid:e.actorUuid,authorId:e.authorId,messageId:e.messageId});
      e.status=view.status;e.refusal=view.canOpen?refusalOf(message,view.status):"";e.canOpenReport=Boolean(view.canOpen);e.updatedAt=ts;
      updates.push({key:e.key,entry:{...e},released:!LOCKING_STATUS_SET.has(e.status),partialEvent:this._emitPartialOnce(e,onPartial)});
    }
    return updates;
  }

  onChatMessageDelete(messageId,{now=Date.now()}={}) {
    if(!messageId)return [];
    const affected=[],ts=Number.isFinite(now)?now:Date.now();
    for(const e of this._entries.values()) {
      if(e.messageId!==messageId)continue;
      e.status="unavailable";e.canOpenReport=false;e.updatedAt=ts;
      affected.push({key:e.key,entry:{...e},released:true});
    }
    return affected;
  }

  onActiveGmChange({hasActiveGM,now=Date.now()}={}) {
    if(hasActiveGM)return [];
    const out=[],ts=Number.isFinite(now)?now:Date.now();
    for(const e of this._entries.values()) {
      if(!ACTIVE_STATUS_SET.has(e.status))continue;
      e.status="unconfirmed";e.updatedAt=ts;out.push({key:e.key,entry:{...e}});
    }
    return out;
  }

  evaluateTimeouts({now=Date.now(),timeoutMs=this._timeoutMs}={}) {
    const limit=Math.max(1,Number(timeoutMs)||this._timeoutMs),out=[];
    for(const e of this._entries.values()) {
      if(ACTIVE_STATUS_SET.has(e.status)&&now-e.startedAt>limit) {
        e.status="unconfirmed";e.updatedAt=now;out.push({key:e.key,entry:{...e}});
      }
    }
    return out;
  }

  canManualUnlock(key,{now=Date.now(),timeoutMs=this._timeoutMs}={}) {
    const e=this._entries.get(key);if(!e)return false;
    if(e.status==="unconfirmed"||e.status==="outcome-unknown")return true;
    return ACTIVE_STATUS_SET.has(e.status)&&(now-e.startedAt>Math.max(1,Number(timeoutMs)||this._timeoutMs));
  }

  checkChatAndUnlock(key,{now=Date.now(),timeoutMs=this._timeoutMs}={}) {
    const e=this._entries.get(key);
    if(!e)return {unlocked:false,key,previousStatus:null,messageId:null};
    if(!this.canManualUnlock(key,{now,timeoutMs}))return {unlocked:false,key,previousStatus:e.status,messageId:e.messageId};
    this._entries.delete(key);
    return {unlocked:true,key,previousStatus:e.status,messageId:e.messageId};
  }
}

/** Multi-target Variable Rocket Pod Salvo Composer (Spec §3.2). */
export class SalvoComposer {
  constructor({maxGroups=6,maxRockets=6,initialPrimary=null}={}) {
    this._maxGroups=Math.max(1,Math.min(6,Number(maxGroups)||6));
    this._maxRockets=Math.max(1,Math.min(6,Number(maxRockets)||6));
    this._nextId=1;
    this._primary={
      groupId:this._makeId(),targetUuid:String(initialPrimary?.targetUuid??""),
      targetType:String(initialPrimary?.targetType??"body"),side:initialPrimary?.side??"front",
      tire:initialPrimary?.tire??null,salvo:this._clampCount(initialPrimary?.salvo??1)
    };
    this._primaryFollowsMap=true;
    this._secondaries=[];this._armedPick=null;this._suspendedDrawerContext=null;this._needsAimReview=false;
  }

  _makeId(){return `salvo-${this._nextId++}`;}
  _clampCount(v){return Math.max(1,Math.min(this._maxRockets,Math.floor(Number(v)||1)));}
  _reindex(){this._secondaries=this._secondaries.map((g,i)=>({groupId:g.groupId,targetUuid:String(g.targetUuid??""),count:this._clampCount(g.count),offset:i+1,targetType:"body",side:undefined}));}

  get primary(){return {...this._primary};}
  get secondaries(){return this._secondaries.map(g=>({...g}));}
  get groups(){return [{...this._primary,isPrimary:true,count:this._primary.salvo,offset:0},...this._secondaries.map(g=>({...g,isPrimary:false}))];}
  get totalRockets(){return this._primary.salvo+this._secondaries.reduce((s,g)=>s+g.count,0);}
  get armedPick(){return this._armedPick?{...this._armedPick}:null;}
  get hasEdits(){
    return !this._primaryFollowsMap||this._primary.salvo!==1||this._primary.targetType!=="body"||
      this._secondaries.length>0||Boolean(this._armedPick);
  }
  get needsAimReview(){return this._needsAimReview;}

  // The initial target comes from the map. A pick or promotion owns the aim until the composer resets.
  syncMapTarget(targetUuid) {
    if(this._primaryFollowsMap)this._primary.targetUuid=String(targetUuid??"");
  }

  setPrimaryAim({targetUuid,targetType,side,tire,salvo}={}) {
    if(salvo!==undefined&&!this.setGroupCount(this._primary.groupId,salvo).ok)return this.primary;
    if(targetUuid!==undefined)this.setGroupTarget(this._primary.groupId,targetUuid);
    if(targetType!==undefined)this._primary.targetType=String(targetType??"body");
    if(side!==undefined)this._primary.side=side;
    if(tire!==undefined)this._primary.tire=tire;
    this._needsAimReview=false;
    return this.primary;
  }

  addGroup({targetUuid="",count=1}={}) {
    if(1+this._secondaries.length>=this._maxGroups)return {ok:false,reason:`A salvo can target at most ${this._maxGroups} groups.`,group:null};
    const clean=this._clampCount(count);
    if(this.totalRockets+clean>this._maxRockets)return {ok:false,reason:`Total rockets cannot exceed ${this._maxRockets}.`,group:null};
    this._secondaries.push({groupId:this._makeId(),targetUuid:String(targetUuid??""),count:clean,offset:this._secondaries.length+1,targetType:"body",side:undefined});
    this._reindex();
    return {ok:true,reason:"",group:{...this._secondaries.at(-1)}};
  }

  removeGroup(groupId) {
    const idx=this._secondaries.findIndex(g=>g.groupId===groupId);
    if(idx<0)return {ok:false,reason:"Only secondary salvo groups can be removed directly."};
    const [removed]=this._secondaries.splice(idx,1);
    this._reindex();
    return {ok:true,removed:{...removed}};
  }

  setGroupTarget(groupId,targetUuid) {
    const clean=String(targetUuid??"");
    if(this._primary.groupId===groupId){
      this._primaryFollowsMap=false;
      this._primary.targetUuid=clean;
      return {ok:true,group:this.primary};
    }
    const g=this._secondaries.find(x=>x.groupId===groupId);
    if(!g)return {ok:false,group:null};
    g.targetUuid=clean;
    return {ok:true,group:{...g}};
  }

  setGroupCount(groupId,count) {
    const next=this._clampCount(count);
    if(this._primary.groupId===groupId) {
      if(next+this._secondaries.reduce((s,g)=>s+g.count,0)>this._maxRockets)return {ok:false,reason:`Total rockets cannot exceed ${this._maxRockets}.`};
      this._primary.salvo=next;return {ok:true,totalRockets:this.totalRockets};
    }
    const g=this._secondaries.find(x=>x.groupId===groupId);
    if(!g)return {ok:false,reason:"Salvo group not found."};
    if(next+this.totalRockets-g.count>this._maxRockets)return {ok:false,reason:`Total rockets cannot exceed ${this._maxRockets}.`};
    g.count=next;return {ok:true,totalRockets:this.totalRockets};
  }

  _swapSecondary(groupId,delta) {
    const idx=this._secondaries.findIndex(g=>g.groupId===groupId),next=idx+delta;
    if(idx<0||next<0||next>=this._secondaries.length)return {ok:false,moved:false};
    [this._secondaries[idx],this._secondaries[next]]=[this._secondaries[next],this._secondaries[idx]];
    this._reindex();
    return {ok:true,moved:true};
  }
  moveSecondaryUp(groupId){return this._swapSecondary(groupId,-1);}
  moveSecondaryDown(groupId){return this._swapSecondary(groupId,1);}

  setAsPrimary(groupId,{confirmed=false}={}) {
    const idx=this._secondaries.findIndex(g=>g.groupId===groupId);
    if(idx<0)return {ok:false,requiresConfirmation:false,reason:"Secondary salvo group not found."};
    if(!confirmed)return {ok:false,requiresConfirmation:true,prompt:"Set as Primary resets aim to body. Review target part and facing before firing."};
    const promoted=this._secondaries[idx];
    const demoted={groupId:this._primary.groupId,targetUuid:this._primary.targetUuid,count:this._primary.salvo,offset:idx+1,targetType:"body",side:undefined};
    this._primaryFollowsMap=false;
    this._primary={groupId:promoted.groupId,targetUuid:promoted.targetUuid,targetType:"body",side:undefined,tire:null,salvo:promoted.count};
    this._secondaries.splice(idx,1,demoted);
    this._reindex();this._needsAimReview=true;
    return {ok:true,requiresConfirmation:false,needsAimReview:true,primary:this.primary};
  }

  armTargetPick({mode="add",groupId=null,returnFocusSelector=null}={}) {
    const isReplace=mode==="replace";
    const gid=groupId??this._primary.groupId;
    this._armedPick={mode:isReplace?"replace":"add",groupId:gid,returnFocusSelector:returnFocusSelector??(isReplace?`[data-salvo-group="${gid}"]`:null)};
    return this.armedPick;
  }
  cancelTargetPick(){this._armedPick=null;}

  applyPickedTarget(targetUuid) {
    if(!this._armedPick)return {ok:false,reason:"No salvo target slot is armed.",groupId:null,focusReturnTarget:null};
    const pick=this._armedPick;
    let targetGroupId=pick.groupId;
    if(pick.mode==="add") {
      const added=this.addGroup({targetUuid,count:1});
      if(!added.ok)return {ok:false,reason:added.reason,groupId:null,focusReturnTarget:pick.returnFocusSelector||`[data-salvo-group="${pick.groupId}"]`};
      targetGroupId=added.group.groupId;
    } else if(!this.setGroupTarget(pick.groupId,targetUuid).ok) {
      return {ok:false,reason:"Armed salvo group no longer exists.",groupId:null,focusReturnTarget:pick.returnFocusSelector};
    }
    this._armedPick=null;
    return {ok:true,groupId:targetGroupId,focusReturnTarget:pick.returnFocusSelector||`[data-salvo-group="${targetGroupId}"]`};
  }

  suspendForDrawer({focusReturnTarget=null}={}) {
    const groupId=this._armedPick?.groupId??this._primary.groupId;
    this._suspendedDrawerContext={
      groupId,focusReturnTarget:focusReturnTarget??this._armedPick?.returnFocusSelector??`[data-salvo-group="${groupId}"]`,
      preservedGroupCount:1+this._secondaries.length
    };
    return {...this._suspendedDrawerContext};
  }

  resumeFromDrawer({pickedTargetUuid=null}={}) {
    const ctx=this._suspendedDrawerContext;this._suspendedDrawerContext=null;
    const pickResult=pickedTargetUuid&&this._armedPick?this.applyPickedTarget(pickedTargetUuid):null;
    const groupId=pickResult?.groupId??ctx?.groupId??this._primary.groupId;
    return {preserved:true,groupId,focusReturnTarget:pickResult?.focusReturnTarget??ctx?.focusReturnTarget??`[data-salvo-group="${groupId}"]`,groups:this.groups,pickResult};
  }

  projectMarkers({targetPositions={},stackStepPx=14}={}) {
    const all=this.groups,totals=new Map(),seen=new Map();
    for(const g of all)if(g.targetUuid)totals.set(g.targetUuid,(totals.get(g.targetUuid)??0)+1);
    return all.map((g,index)=>{
      const uuid=g.targetUuid,stackTotal=uuid?(totals.get(uuid)??1):1,stackIndex=uuid?(seen.get(uuid)??0):0;
      if(uuid)seen.set(uuid,stackIndex+1);
      const pos=uuid&&targetPositions[uuid]?{x:Number(targetPositions[uuid].x)||0,y:Number(targetPositions[uuid].y)||0}:null;
      return {
        number:index+1,groupId:g.groupId,isPrimary:g.isPrimary,targetUuid:uuid,count:g.count,offset:g.offset,
        stacked:stackTotal>1,stackIndex,stackTotal,position:pos,
        stackOffsetPx:{x:stackIndex*stackStepPx,y:stackIndex===0?0:-stackIndex*stackStepPx}
      };
    });
  }

  validate({availableAmmo=6,commonArcCheck=null,hasTunedLinkedGuidingLaser=false,laserGuided=false}={}) {
    const errors=[],invalid=new Set(),totalRockets=this.totalRockets,all=this.groups;
    if(totalRockets>this._maxRockets)errors.push(`Salvo exceeds maximum ${this._maxRockets} rockets.`);
    if(Number.isFinite(availableAmmo)&&totalRockets>availableAmmo)errors.push(`Selected magazine has ${availableAmmo} rocket${availableAmmo===1?"":"s"}; salvo needs ${totalRockets}.`);
    for(const g of all)if(!g.targetUuid&&!(g.isPrimary&&g.targetType==="ground")){invalid.add(g.groupId);errors.push(`Group ${g.offset+1}: choose a target.`);}
    if(typeof commonArcCheck==="function"&&all.length>1) {
      const arc=commonArcCheck(all);
      if(arc?.ok===false){errors.push(arc.reason||"All salvo groups must lie within one common firing arc.");for(const gid of arc.invalidGroupIds??[])invalid.add(gid);}
    }
    const laserGuidanceEnabled=Boolean(hasTunedLinkedGuidingLaser);
    if(laserGuided&&!laserGuidanceEnabled)errors.push("Laser guidance requires an eligible linked, tuned guiding laser.");
    return {valid:errors.length===0,totalRockets,errors,invalidGroupIds:[...invalid],laserGuidanceEnabled,groups:all};
  }

  toPayload() {
    const salvoTargets=this._secondaries.map(g=>({targetUuid:g.targetUuid,count:g.count}));
    return {
      targetUuid:this._primary.targetUuid,targetType:this._primary.targetType,side:this._primary.side,tire:this._primary.tire,salvo:this._primary.salvo,
      ...(salvoTargets.length?{salvoTargets}:{})
    };
  }
}

/** Snaps a tabletop inch coordinate to `0.125 + n * 0.25"` (boarding.mjs:185). */
export function snapQuarterInchCenter(value,{minCenter=0.125}={}) {
  const num=Number(value);
  return Number.isFinite(num)?round4(Math.max(minCenter,Math.round((num-0.125)*4)/4+0.125)):minCenter;
}

/** Keyboard Point Picker (Spec §3.4): `0.125 + n * 0.25"` exit/jump snap, decimal ground/grenade/flare nudges, refuses `movePedestrian`. */
export class KeyboardPointPicker {
  constructor({mode="ground",x=0,y=0,side="left",step=0.25,auto=false}={}) {
    if(mode==="movePedestrian")throw new Error("movePedestrian uses relative adjacent (dx, dy) steps, not the Keyboard Point Picker.");
    if(!["exit","jump","ground","grenade","flare"].includes(mode))throw new Error(`Unsupported KeyboardPointPicker mode: ${mode}`);
    this._mode=mode;this._isExit=mode==="exit"||mode==="jump";this._side=side==="right"?"right":"left";
    this._step=POINT_PICKER_STEPS.includes(step)?step:0.25;this._auto=Boolean(this._isExit&&auto);
    this._x=this._auto?null:(this._isExit?snapQuarterInchCenter(x):round4(Number(x)||0));
    this._y=this._auto?null:(this._isExit?snapQuarterInchCenter(y):round4(Number(y)||0));
  }
  get mode(){return this._mode;}
  get side(){return this._side;}
  get step(){return this._step;}
  get auto(){return this._auto;}
  get x(){return this._x;}
  get y(){return this._y;}

  setSide(side){if(side!=="left"&&side!=="right")throw new Error("Choose left or right side.");this._side=side;return side;}
  setStep(step){if(!POINT_PICKER_STEPS.includes(step))throw new Error("Step size must be 0.25, 0.5, or 1.0 inches.");this._step=step;return step;}
  setPoint(x,y) {
    const nx=Number(x),ny=Number(y);
    if(!Number.isFinite(nx)||!Number.isFinite(ny))throw new Error("Enter finite tabletop inch coordinates.");
    this._auto=false;this._x=this._isExit?snapQuarterInchCenter(nx):round4(nx);this._y=this._isExit?snapQuarterInchCenter(ny):round4(ny);
    return {x:this._x,y:this._y,auto:false};
  }
  clearToAuto() {
    if(!this._isExit)throw new Error("Automatic placement is only available for exit and jump landing squares.");
    this._auto=true;this._x=null;this._y=null;return {x:null,y:null,auto:true};
  }
  nudge(direction,{step=null,shift=false}={}) {
    const delta=NUDGE_DELTAS[direction];if(!delta)throw new Error(`Unknown nudge direction: ${direction}`);
    const amount=shift?1:(POINT_PICKER_STEPS.includes(step)?step:this._step);
    const nx=(this._x===null?0.125:this._x)+delta[0]*amount,ny=(this._y===null?0.125:this._y)+delta[1]*amount;
    this._auto=false;this._x=this._isExit?snapQuarterInchCenter(nx):round4(nx);this._y=this._isExit?snapQuarterInchCenter(ny):round4(ny);
    return {x:this._x,y:this._y,auto:false};
  }
  formatReadout(){return this._auto?`Auto (${this._side})`:`X ${this._x}", Y ${this._y}"`;}
  toPayload(){return this._isExit?{mode:this._mode,side:this._side,auto:this._auto,...(this._auto?{}:{exitX:this._x,exitY:this._y})}:{mode:this._mode,x:this._x,y:this._y};}
}

/** Pure phase-end recovery controls (Spec §3.3, debris-production.mjs:207–211). Never auto-advances. */
export function phaseEndRecoveryControls(state,user,{phaseDebrisStatusValue="fresh",ledger=null,unreadable=false,affectedRecords=[]}={}) {
  if(!user?.isGM||!state?.active) {
    return {
      debrisRecordDamaged:false,phaseEndUnconfirmed:false,showConfirmPhaseEnd:false,showDiscardAndRerun:false,
      status:phaseDebrisStatusValue,storedStep:null,affectedRecords:[],phase5Warning:"",
      requiresGmAcknowledgment:false,unreadableDetails:false,manualVerificationChecklist:[],permittedPrerequisites:[],autoAdvance:false
    };
  }
  const showConfirmPhaseEnd=phaseDebrisStatusValue==="fireStarted";
  const showDiscardAndRerun=["damaged","fireStarted","discarding"].includes(phaseDebrisStatusValue);
  const lastPhase=phasesPerTurn(state.rules?.ruleset||CLASSIC_RULESET),turnEnds=Number(state.phase)===lastPhase;
  const unreadableDetails=Boolean(unreadable||phaseDebrisStatusValue==="damaged");
  return {
    debrisRecordDamaged:showDiscardAndRerun,phaseEndUnconfirmed:showConfirmPhaseEnd,showConfirmPhaseEnd,showDiscardAndRerun,
    status:phaseDebrisStatusValue,
    storedStep:ledger?.step??(showConfirmPhaseEnd?"fire":phaseDebrisStatusValue==="discarding"?"discard":null),
    affectedRecords:[...(affectedRecords??[])],
    phase5Warning:turnEnds&&showDiscardAndRerun?lastPhaseWarning(lastPhase):"",
    requiresGmAcknowledgment:showDiscardAndRerun,unreadableDetails,
    manualVerificationChecklist:unreadableDetails?[
      "Verify each participating vehicle's current damage and fire state.",
      "Inspect placed debris and obstacle Regions on the encounter scene.",
      ...(turnEnds?[`Manually reverse any Phase ${lastPhase} end-of-turn fire, deceleration, or speed-loss effects before rerunning.`]:[])
    ]:[],
    permittedPrerequisites:["damaged","discarded"].includes(phaseDebrisStatusValue)?[...PHASE_END_PREREQUISITE_ACTIONS]:[],
    autoAdvance:false
  };
}

/** Pure check mirroring `phaseEndInProgress(state, action)` (debris-production.mjs:184–191). */
export function isPhaseEndBlockingAction(phaseDebrisStatusValue,action) {
  if(["damaged","discarded"].includes(phaseDebrisStatusValue)&&PREREQUISITE_SET.has(action))return false;
  return ["use","fireDone","fireStarted","debrisStarted","damaged","discarded","discarding"].includes(phaseDebrisStatusValue);
}

/** Scoped 6-level mode priority (Spec §3.3): gm-recovery > forced-state > pending-push > on-foot > fire > move. */
export function resolveTacticalMode({
  actingToken=null,actingPerson=null,viewerAuthority={isGM:false,isOwner:false},
  blockerScope={hasGmRecovery:false,globalWaitingNotice:""},encounterState=null,
  phaseDebrisStatusValue="fresh",forcedState=null,pendingPush=null,movementComplete=false
}={}) {
  const isGM=Boolean(viewerAuthority?.isGM);
  const gmRec=phaseEndRecoveryControls(encounterState,{isGM:true},{phaseDebrisStatusValue});
  const isDiscardedRec=Boolean(encounterState?.active&&phaseDebrisStatusValue==="discarded");
  const hasGmRec=Boolean(blockerScope?.hasGmRecovery||gmRec.showConfirmPhaseEnd||gmRec.showDiscardAndRerun||isDiscardedRec);
  const notice=!isGM&&(blockerScope?.globalWaitingNotice||hasGmRec)?(blockerScope?.globalWaitingNotice||"Waiting for GM to finish encounter recovery."):"";
  const make=(mode,priorityLevel,extra={})=>({
    mode,priorityLevel,globalStatusNotice:notice,
    permittedPrerequisites:[...gmRec.permittedPrerequisites],prerequisitesActionable:gmRec.permittedPrerequisites.length>0,
    cancelIncompatiblePreviews:false,cancelIncompatibleOverrides:false,pivotStatus:null,
    actingTokenUuid:actingToken?.uuid??null,actingPersonUuid:actingPerson?.uuid??null,...extra
  });
  if(isGM&&hasGmRec)return make("gm-recovery",1,{globalStatusNotice:""});
  if(forcedState?.active)return make("forced-state",2,{forcedKind:forcedState.kind??"forced",cancelIncompatiblePreviews:true,cancelIncompatibleOverrides:true});
  if(pendingPush?.dueThisPhase&&pendingPush?.isStruckDriver)return make("pending-push",3,{pivotStatus:pendingPush.pivotSaved?"Pivot saved — awaiting rammer movement":"Push choice due this phase"});
  // A driver assigned to a vehicle keeps the default onFoot:true; only a person represented on the map is on foot.
  if(actingPerson?.onFoot||actingToken?.actorType==="driver"||(actingPerson?.type==="driver"&&representedOnFoot(actingPerson.system??{},Boolean(encounterState?.participants?.includes(actingPerson.uuid)))))return make("on-foot",4);
  if(movementComplete)return make("fire",5);
  return make("move",6);
}

/** Remote receiver refusal helper (Spec §§2.4, 3.3, gameplay.mjs:4314). */
export function remoteReceiverControlRefusal(vehicle,action,{isRemoteOperated=false}={}) {
  const linked=Boolean(vehicle?.system?.guidance?.senderId);
  if(linked&&REMOTE_CONTROL_SET.has(action))return REMOTE_GUIDANCE_CONTROL_REFUSAL;
  if((linked||isRemoteOperated)&&REMOTE_PHYSICAL_SET.has(action))return REMOTE_OPERATOR_PHYSICAL_REFUSAL;
  return null;
}

/** Separates `physicalOccupants`, `commandOperator`, `operatorVehicleUuid`, and `actingVehicleUuid` (Spec §3.3). */
export function projectOccupantsAndOperator({vehicle=null,actors=[],state=null,isVehicleOwner=false,isSenderOwner=false,radioBlocked=false}={}) {
  if(!vehicle) {
    return {
      actingVehicleUuid:null,operatorVehicleUuid:null,physicalOccupants:[],commandOperator:null,
      isRemoteOperated:false,remoteLinked:false,operatorBanner:"",focusSenderTarget:null,
      receiverPhysicalControlsAllowed:false,authorized:false,sharedFiringActionKey:null
    };
  }
  const byId=new Map(actors.filter(a=>a?.id).map(a=>[a.id,a]));
  const participants=Array.isArray(state?.participants)?state.participants:[];
  const isOutside=p=>representedOnFoot(p?.system??{},Boolean(state?.active&&participants.includes(p.uuid)));
  const sys=vehicle.system??{};
  const sidecarPid=sys.sidecar?.attached&&!sys.sidecar?.jettisoned&&sys.sidecar?.passengerId?sys.sidecar.passengerId:"";

  const seen=new Set(),physicalOccupants=[];
  for(const id of [...(sys.crew??[]).map(m=>m.actorId),...(sidecarPid?[sidecarPid]:[])].filter(Boolean)) {
    const p=byId.get(id);
    if(!p||p.type!=="driver"||isOutside(p)||(p.system?.seatedVehicle&&p.system.seatedVehicle!==vehicle.uuid)||seen.has(p.uuid))continue;
    seen.add(p.uuid);physicalOccupants.push(p);
  }

  const senderId=sys.guidance?.senderId??"";
  if(senderId) {
    const sender=byId.get(senderId)??null,opId=sys.guidance?.operatorId??"";
    const eligible=(sender?.system?.crew??[]).some(m=>m.actorId===opId&&["driver","gunner"].includes(m.role));
    const cand=sender&&eligible?byId.get(opId):null;
    const validLink=Boolean(
      sender&&sender.uuid!==vehicle.uuid&&!sender.system?.guidance?.senderId&&physicalOccupants.length===0&&!sys.autopilot?.engaged&&
      (!state?.active||(participants.includes(vehicle.uuid)&&participants.includes(sender.uuid)))&&!radioBlocked&&
      cand&&cand.type==="driver"&&!isOutside(cand)&&(!cand.system?.seatedVehicle||cand.system.seatedVehicle===sender.uuid)
    );
    const commandOperator=validLink?cand:null;
    return {
      actingVehicleUuid:vehicle.uuid,operatorVehicleUuid:sender?.uuid??null,physicalOccupants,commandOperator,
      isRemoteOperated:Boolean(commandOperator),remoteLinked:true,
      operatorBanner:commandOperator?`Remote operator — aboard ${sender.name}`:(sender?`Remote link inactive — ${sender.name}`:"Remote operator — sender unavailable"),
      focusSenderTarget:sender?.uuid??null,receiverPhysicalControlsAllowed:false,
      authorized:Boolean(isVehicleOwner&&isSenderOwner&&commandOperator),sharedFiringActionKey:commandOperator?.uuid??null
    };
  }

  const activeControllerId=controllerId(sys);
  const commandOperator=(activeControllerId?physicalOccupants.find(p=>p.id===activeControllerId):null)
    ??(sys.autopilot?.engaged?null:physicalOccupants[0]??null);
  return {
    actingVehicleUuid:vehicle.uuid,operatorVehicleUuid:vehicle.uuid,physicalOccupants,commandOperator,
    isRemoteOperated:false,remoteLinked:false,operatorBanner:"",focusSenderTarget:null,
    receiverPhysicalControlsAllowed:true,authorized:Boolean(isVehicleOwner),sharedFiringActionKey:commandOperator?.uuid??null
  };
}

/** Exact 5-field `blankZero` & 20-field required numeric validator (Spec §2.5). */
export function validateNumericField(fieldName,{value="",badInput=false,min=undefined,max=undefined,integer=false}={}) {
  const isBlankZero=BLANK_ZERO_SET.has(fieldName);
  const fail=error=>({valid:false,value:null,blankZero:isBlankZero,omitted:false,error});
  if(badInput===true)return fail(`${fieldName}: enter a valid number.`);
  const raw=String(value??"").trim();
  if(raw==="")return isBlankZero?{valid:true,value:0,blankZero:true,omitted:true,error:null}:fail(`${fieldName}: enter a value.`);
  const num=Number(raw);
  if(!Number.isFinite(num))return fail(`${fieldName}: enter a finite number.`);
  if(integer&&!Number.isInteger(num))return fail(`${fieldName}: enter a whole number.`);
  if(Number.isFinite(min)&&num<min)return fail(`${fieldName}: must be at least ${min}.`);
  if(Number.isFinite(max)&&num>max)return fail(`${fieldName}: must be at most ${max}.`);
  return {valid:true,value:num,blankZero:isBlankZero,omitted:false,error:null};
}

/** Paired-optional `exitSquareX` / `exitSquareY` validator (Spec §2.5). */
export function validatePairedExitSquares({exitSquareX={value:"",badInput:false},exitSquareY={value:"",badInput:false},requireQuarterCenter=true}={}) {
  const fail=error=>({valid:false,auto:false,exitX:undefined,exitY:undefined,error});
  if(exitSquareX?.badInput===true||exitSquareY?.badInput===true)return fail("Exit square coordinates: enter valid numbers.");
  const rawX=String(exitSquareX?.value??"").trim(),rawY=String(exitSquareY?.value??"").trim();
  if(rawX===""&&rawY==="")return {valid:true,auto:true,exitX:undefined,exitY:undefined,error:null};
  if(rawX===""||rawY==="")return fail("Enter both exitSquareX and exitSquareY, or leave both blank for automatic placement.");
  const x=Number(rawX),y=Number(rawY);
  if(!Number.isFinite(x)||!Number.isFinite(y)||x<0.125||y<0.125)return fail("Exit square coordinates must be numbers at least 0.125 inches.");
  if(requireQuarterCenter&&(!Number.isInteger((x-0.125)*4)||!Number.isInteger((y-0.125)*4))) {
    return fail("Exit square coordinates must be quarter-inch centers (0.125 + n * 0.25).");
  }
  return {valid:true,auto:false,exitX:round4(x),exitY:round4(y),error:null};
}

/** Serializes collision override payloads per Spec §2.5 (`"auto"` untouched, explicit boundary `selectedType`, provenance). */
export function serializeCollisionOverridePayload({boundaryDecision=null,overrides={},mapDefaults={type:"auto",sideA:"auto",sideB:"auto"}}={}) {
  const payload={type:boundaryDecision?.selectedType?String(boundaryDecision.selectedType):"auto",sideA:"auto",sideB:"auto"};
  const provenance=[];
  for(const key of ["type","sideA","sideB","direction"]) {
    const entry=overrides?.[key];
    if(!entry||entry.usedValue===undefined)continue;
    payload[key]=entry.usedValue;
    provenance.push({field:key,mapValue:entry.mapValue??mapDefaults[key]??"auto",usedValue:entry.usedValue,reason:String(entry.reason??"")});
  }
  if(boundaryDecision?.selectedType){payload.geometryRevision=boundaryDecision.geometryRevision;payload.defenderId=boundaryDecision.defenderId;}
  return {payload,provenance};
}

const scopeKeyOf=(s={})=>JSON.stringify([s.crewActorUuid,s.weaponId,s.tokenUuid,s.targetUuid,s.command,s.sceneId,s.phaseKey].map(v=>String(v??"")));

/** Override lifecycle & dirty-state map-default revalidation (Spec §2.5). */
export class OverrideLedger {
  constructor(){this._scope=null;this._scopeKey="";this._mapDefaults={};this._overrides=new Map();this._staleFields=new Map();this._revision=0;}
  get scope(){return this._scope?{...this._scope}:null;}
  get dirtyRevalidationRequired(){return this._staleFields.size>0;}
  get notice(){return this._staleFields.size>0?MAP_CHANGED_REVALIDATING_NOTICE:"";}
  get hasOverrides(){return this._overrides.size>0;}
  /** Changes with every edit, reset or change of scope. */
  get revision(){return this._revision;}

  open({scope={},mapDefaults={}}={}) {
    this._scope={
      crewActorUuid:String(scope.crewActorUuid??""),weaponId:String(scope.weaponId??""),tokenUuid:String(scope.tokenUuid??""),
      targetUuid:String(scope.targetUuid??""),command:String(scope.command??""),sceneId:String(scope.sceneId??""),phaseKey:String(scope.phaseKey??"")
    };
    this._scopeKey=scopeKeyOf(this._scope);this._mapDefaults=clonePlain(mapDefaults)??{};
    this._overrides.clear();this._staleFields.clear();this._revision++;
    return this.snapshot();
  }

  setOverride(field,usedValue,{reason=""}={}) {
    const entry={field,mapValue:this._mapDefaults[field],usedValue,reason:String(reason??"")};
    this._overrides.set(field,entry);this._staleFields.delete(field);this._revision++;
    return {...entry};
  }
  getOverride(field){const e=this._overrides.get(field);return e?{...e}:null;}

  updateMapDefaults(nextMapDefaults={}) {
    const next=clonePlain(nextMapDefaults)??{},changedFields=[];
    for(const field of new Set([...Object.keys(this._mapDefaults),...Object.keys(next)])) {
      if(JSON.stringify(this._mapDefaults[field])!==JSON.stringify(next[field])) {
        changedFields.push(field);
        this._staleFields.set(field,{
          field,previousMapValue:this._mapDefaults[field],newMapValue:next[field],
          override:this._overrides.has(field)?{...this._overrides.get(field)}:null
        });
      }
    }
    this._mapDefaults=next;
    return {
      changed:changedFields.length>0,changedFields,dirtyRevalidationRequired:this.dirtyRevalidationRequired,
      notice:this.notice,actions:this.dirtyRevalidationRequired?["Apply new map value","Keep override","Reset to map"]:[]
    };
  }

  applyNewMapValue(field){if(!this._staleFields.has(field))return false;this._overrides.delete(field);this._staleFields.delete(field);return true;}
  keepOverride(field) {
    const stale=this._staleFields.get(field),existing=this._overrides.get(field);
    if(!stale||!existing)return false;
    existing.mapValue=stale.newMapValue;
    this._staleFields.delete(field);return true;
  }
  resetToMap(field=null) {
    this._revision++;
    if(field===null){this._overrides.clear();this._staleFields.clear();return true;}
    const removedOverride=this._overrides.delete(field);
    const removedStale=this._staleFields.delete(field);
    return removedOverride||removedStale;
  }
  canSubmit(){return this.dirtyRevalidationRequired?{ok:false,notice:this.notice,staleFields:[...this._staleFields.keys()]}:{ok:true,notice:"",staleFields:[]};}
  onSubmissionOutcome({status}={}) {
    if(status==="not-sent")return {cleared:false};
    if(status==="confirmed-create"||status==="complete"){this._overrides.clear();this._staleFields.clear();return {cleared:true};}
    return {cleared:false};
  }
  onContextChange(nextScope={},{mapDefaults={}}={}) {
    const merged={...(this._scope??{}),...nextScope},nextKey=scopeKeyOf(merged);
    if(nextKey===this._scopeKey)return {cleared:false};
    this._scope=merged;this._scopeKey=nextKey;this._mapDefaults=clonePlain(mapDefaults)??{};
    this._overrides.clear();this._staleFields.clear();this._revision++;
    return {cleared:true};
  }
  /** Puts back the overrides of a refused request. Map values that changed meanwhile are flagged for review. */
  restore({mapDefaults={},overrides=[]}={}) {
    const current=this._mapDefaults;
    this._mapDefaults=clonePlain(mapDefaults)??{};
    for(const {field,usedValue,reason} of overrides)this.setOverride(field,usedValue,{reason});
    this.updateMapDefaults(current);
  }
  snapshot() {
    return {
      scope:this.scope,mapDefaults:clonePlain(this._mapDefaults),
      overrides:[...this._overrides.values()].map(o=>({...o})),
      staleFields:[...this._staleFields.values()].map(s=>({...s})),
      dirtyRevalidationRequired:this.dirtyRevalidationRequired,notice:this.notice
    };
  }
}
