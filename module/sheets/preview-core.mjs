// SPDX-License-Identifier: GPL-3.0-only
// Viewer-safe preview core (UI/UX Workbench Spec v10.1 §3.5, issue #870).
// Pure and dependency-injected: never invokes raw previewMove for non-GM
// players, filters hidden Tokens/Drawings/zones/obstacles/Regions/participants
// at gather time, formats neutral public errors, coalesces dirty-key rAF
// replans with 150 ms debounce cleanup, provides a client-side non-GM drag and
// rotation accident guard, and computes canonical boundary geometry revisions.
import {planVehicleMove} from "../rules/move-plan.mjs";
import {availableTo} from "../services/obstacle-carrying.mjs";

export const EXPLORATORY_PREVIEW_BADGE="Exploratory preview — not your turn (cannot commit)";
export const HIDDEN_PARTICIPANT_ORDER_MESSAGE="GM is resolving an action first.";
export const PREVIEW_MISMATCH_PUBLIC_MESSAGE="Preview does not match current encounter state. Refresh and try again.";
export const PREVIEW_UNAVAILABLE_PUBLIC_MESSAGE="Movement preview is unavailable. Refresh and try again.";
export const NON_GM_DRAG_GUARD_MESSAGE="Use the Tactical Bar to move or rotate counters during an encounter.";
export const PREVIEW_DEBOUNCE_MS=150;
export const PREVIEW_DIRTY_KEY_FIELDS=Object.freeze([
  "pointerX",
  "pointerY",
  "snapshotRevision",
  "actionInputsKey",
  "actingTokenUuid",
  "phaseKey",
  "viewerEligibility"
]);

const SAFE_PLAN_REJECTION_CODES=new Set([
  "water-maneuver",
  "rubble-entry",
  "woods-speed",
  "helicopter-maneuver",
  "drag-maneuver",
  "towing-maneuver",
  "boat-maneuver"
]);
const MISMATCH_ERROR_CODES=new Set(["gm-mismatch","preview-mismatch","state-mismatch"]);

export const isViewerGm=viewer=>viewer?.isGM===true;

// Gather-time visibility checks for non-GM viewers. Hidden documents are
// excluded completely so zero hidden names, counts, or coordinates survive.
export function isTokenVisibleToViewer(token,viewer) {
  if(!token||typeof token!=="object")return false;
  if(isViewerGm(viewer))return true;
  if(token.hidden===true||token.document?.hidden===true||token.visible===false||token.viewerVisible===false)return false;
  return true;
}

export function filterVisibleTokens(tokens,viewer) {
  if(!Array.isArray(tokens))return [];
  return tokens.filter(token=>isTokenVisibleToViewer(token,viewer));
}

export function isDrawingVisibleToViewer(drawing,viewer) {
  if(!drawing||typeof drawing!=="object")return false;
  if(isViewerGm(viewer))return true;
  if(drawing.hidden===true||drawing.document?.hidden===true||drawing.visible===false||drawing.viewerVisible===false)return false;
  return true;
}

export function filterVisibleDrawings(drawings,viewer) {
  if(!Array.isArray(drawings))return [];
  return drawings.filter(drawing=>isDrawingVisibleToViewer(drawing,viewer));
}

// Honors module/services/obstacle-carrying.mjs availableTo(region, user, gm)
// for Foundry RegionDocuments and applies the same hidden/visibility/ownership
// rules to plain region snapshots.
export function isRegionVisibleToViewer(region,viewer,{availableTo:checkAvailable=availableTo}={}) {
  if(!region||typeof region!=="object")return false;
  if(isViewerGm(viewer))return true;
  if(region.viewerVisible===false)return false;
  const target=region.region&&typeof region.region==="object"?region.region:region;
  if(typeof target.toObject==="function")return Boolean(checkAvailable(target,viewer,false));
  const access=target.ownership?.[viewer?.id];
  if(target.hidden===true||region.hidden===true||target.visibility===1||(typeof access==="number"&&access<=0))return false;
  if(target.visibility===3) {
    if(typeof target.testUserPermission==="function")return Boolean(target.testUserPermission(viewer,"OBSERVER"));
    const level=typeof access==="number"?access:(target.ownership?.default??0);
    return Number.isFinite(level)&&level>=2;
  }
  return true;
}

export function filterVisibleRegions(regions,viewer,options={}) {
  if(!Array.isArray(regions))return [];
  return regions.filter(region=>isRegionVisibleToViewer(region,viewer,options));
}

export function filterVisibleRoadZones(zones,viewer) {
  if(!Array.isArray(zones))return [];
  if(isViewerGm(viewer))return [...zones];
  return zones.filter(zone=>{
    if(!zone||typeof zone!=="object")return false;
    if(zone.hidden===true||zone.drawingHidden===true||zone.visible===false||zone.viewerVisible===false)return false;
    if(zone.drawing&&!isDrawingVisibleToViewer(zone.drawing,viewer))return false;
    return true;
  });
}

export function isObstacleVisibleToViewer(obstacle,viewer,{tokenByUuid,availableTo:checkAvailable=availableTo}={}) {
  if(!obstacle||typeof obstacle!=="object")return false;
  if(isViewerGm(viewer))return true;
  if(obstacle.hidden===true||obstacle.visible===false||obstacle.viewerVisible===false)return false;
  if(obstacle.document&&!isTokenVisibleToViewer(obstacle.document,viewer))return false;
  if(obstacle.token&&typeof obstacle.token==="object"&&!isTokenVisibleToViewer(obstacle.token,viewer))return false;
  if(obstacle.region&&!isRegionVisibleToViewer(obstacle.region,viewer,{availableTo:checkAvailable}))return false;
  if(typeof tokenByUuid==="function") {
    const id=obstacle.tokenUuid??obstacle.episode?.token??(typeof obstacle.token==="string"?obstacle.token:null)??obstacle.uuid??null;
    if(id) {
      const resolved=tokenByUuid(id);
      if(resolved&&!isTokenVisibleToViewer(resolved,viewer))return false;
    }
  }
  return true;
}

export function filterVisibleMovementObstacles(obstacles,viewer,options={}) {
  if(!Array.isArray(obstacles))return [];
  return obstacles.filter(obstacle=>isObstacleVisibleToViewer(obstacle,viewer,options));
}

export function filterVisiblePushes(pushes,viewer,{tokenByUuid}={}) {
  if(!Array.isArray(pushes))return [];
  if(isViewerGm(viewer))return [...pushes];
  return pushes.filter(push=>{
    if(!push||typeof push!=="object")return false;
    if(push.hidden===true||push.viewerVisible===false)return false;
    if(push.other&&!isTokenVisibleToViewer(push.other,viewer))return false;
    if(push.token&&typeof push.token==="object"&&!isTokenVisibleToViewer(push.token,viewer))return false;
    if(typeof push.token==="string"&&typeof tokenByUuid==="function") {
      const resolved=tokenByUuid(push.token);
      if(resolved&&!isTokenVisibleToViewer(resolved,viewer))return false;
    }
    return true;
  });
}

export function isParticipantVisibleToViewer(participant,viewer,{tokenForParticipant,isHidden}={}) {
  if(!participant||typeof participant!=="object")return false;
  if(isViewerGm(viewer))return true;
  if(participant.hidden===true||participant.visible===false||participant.viewerVisible===false)return false;
  if(typeof isHidden==="function"&&isHidden(participant))return false;
  if(participant.token&&typeof participant.token==="object"&&!isTokenVisibleToViewer(participant.token,viewer))return false;
  if(Array.isArray(participant.tokens)&&participant.tokens.length>0) {
    if(!participant.tokens.some(token=>isTokenVisibleToViewer(token,viewer)))return false;
  }
  if(typeof tokenForParticipant==="function") {
    const resolved=tokenForParticipant(participant);
    if(Array.isArray(resolved)) {
      if(resolved.length>0&&!resolved.some(token=>isTokenVisibleToViewer(token,viewer)))return false;
    } else if(resolved&&!isTokenVisibleToViewer(resolved,viewer))return false;
  }
  return true;
}

export function filterVisibleParticipants(participants,viewer,options={}) {
  if(!Array.isArray(participants))return [];
  return participants.filter(participant=>isParticipantVisibleToViewer(participant,viewer,options));
}

function isHazardVisibleToViewer(hazard,viewer,options={}) {
  if(!hazard||typeof hazard!=="object")return false;
  if(isViewerGm(viewer))return true;
  if(hazard.hidden===true||hazard.visible===false||hazard.viewerVisible===false)return false;
  if(hazard.drawing&&!isDrawingVisibleToViewer(hazard.drawing,viewer))return false;
  if(hazard.token&&typeof hazard.token==="object"&&!isTokenVisibleToViewer(hazard.token,viewer))return false;
  if(hazard.pedestrian&&typeof hazard.pedestrian==="object"&&!isTokenVisibleToViewer(hazard.pedestrian,viewer))return false;
  if(hazard.region&&!isRegionVisibleToViewer(hazard.region,viewer,options))return false;
  return true;
}

// Gather-time snapshot filter: returns a shallow clone where every token,
// drawing, road zone, region, obstacle, participant, push, and hazard list
// contains only entries visible to the viewer.
export function filterPreviewSnapshot(snapshot,viewer,options={}) {
  if(!snapshot||typeof snapshot!=="object")return {};
  const next={...snapshot};
  if(Array.isArray(snapshot.tokens))next.tokens=filterVisibleTokens(snapshot.tokens,viewer);
  if(Array.isArray(snapshot.drawings))next.drawings=filterVisibleDrawings(snapshot.drawings,viewer);
  if(Array.isArray(snapshot.zones))next.zones=filterVisibleRoadZones(snapshot.zones,viewer);
  if(Array.isArray(snapshot.roadZones))next.roadZones=filterVisibleRoadZones(snapshot.roadZones,viewer);
  if(Array.isArray(snapshot.terrainRegions))next.terrainRegions=filterVisibleRegions(snapshot.terrainRegions,viewer,options);
  if(Array.isArray(snapshot.regions))next.regions=filterVisibleRegions(snapshot.regions,viewer,options);
  if(Array.isArray(snapshot.obstacles))next.obstacles=filterVisibleMovementObstacles(snapshot.obstacles,viewer,options);
  if(Array.isArray(snapshot.movementObstacles))next.movementObstacles=filterVisibleMovementObstacles(snapshot.movementObstacles,viewer,options);
  if(Array.isArray(snapshot.participants))next.participants=filterVisibleParticipants(snapshot.participants,viewer,options);
  if(Array.isArray(snapshot.pushes))next.pushes=filterVisiblePushes(snapshot.pushes,viewer,options);
  if(Array.isArray(snapshot.hazards))next.hazards=snapshot.hazards.filter(hazard=>isHazardVisibleToViewer(hazard,viewer,options));
  if(Array.isArray(snapshot.pedestrians)) {
    next.pedestrians=snapshot.pedestrians.filter(entry=>typeof entry==="object"&&entry!==null?isTokenVisibleToViewer(entry.token??entry,viewer):true);
  }
  return next;
}

// Neutral public error formatter for GM mismatch and preview errors so private
// GM diagnostics (hidden names, UUIDs, permission failures, stack details)
// never leak to players.
export function formatPreviewPublicMessage(error,{kind=""}={}) {
  const isMismatch=kind==="gm-mismatch"||error?.gmMismatch===true||MISMATCH_ERROR_CODES.has(error?.code);
  if(typeof error?.publicMessage==="string"&&error.publicMessage.trim())return error.publicMessage.trim();
  if(isMismatch)return PREVIEW_MISMATCH_PUBLIC_MESSAGE;
  if(error?.code==="movement-order")return HIDDEN_PARTICIPANT_ORDER_MESSAGE;
  if(error?.code==="movement-choice")return "Another vehicle at this speed chooses first.";
  if(error?.code==="movement-contact")return "Movement contacts another counter. Resolve the collision first.";
  if(SAFE_PLAN_REJECTION_CODES.has(error?.code)&&typeof error?.message==="string"&&error.message.trim())return error.message.trim();
  return PREVIEW_UNAVAILABLE_PUBLIC_MESSAGE;
}

export function isExploratoryPreview({snapshot,exploratory,viewerEligibility}={}) {
  if(exploratory===true||viewerEligibility==="exploratory")return true;
  if(exploratory===false)return false;
  return Array.isArray(snapshot?.participants)&&snapshot.participants.length===0;
}

// Viewer-safe preview entrypoint. Non-GM viewers NEVER call rawPreviewMove;
// they always run pure/injected planMove over a gather-time filtered snapshot.
// Exploratory mode (participants: [] or exploratory: true) returns the
// explicit non-committable badge.
export function runViewerSafePreview({snapshot,payload,viewer=null,exploratory,viewerEligibility,planMove=planVehicleMove,rawPreviewMove=null,useRawPreviewMove=false,filterOptions={}}={}) {
  const exploratoryMode=isExploratoryPreview({snapshot,exploratory,viewerEligibility});
  const badge=exploratoryMode?EXPLORATORY_PREVIEW_BADGE:"";
  const filtered=filterPreviewSnapshot(snapshot,viewer,filterOptions);
  const safeSnapshot=exploratoryMode?{...filtered,participants:[]}:filtered;
  const gm=isViewerGm(viewer);
  try {
    const plan=gm&&useRawPreviewMove===true&&typeof rawPreviewMove==="function"
      ?rawPreviewMove(safeSnapshot,payload)
      :planMove(safeSnapshot,payload);
    return {
      ok:true,
      status:"ready",
      plan,
      exploratory:exploratoryMode,
      committable:!exploratoryMode,
      badge,
      label:badge,
      snapshot:safeSnapshot
    };
  } catch(error) {
    const publicMessage=formatPreviewPublicMessage(error);
    return {
      ok:false,
      status:"rejected",
      exploratory:exploratoryMode,
      committable:false,
      badge,
      label:badge,
      publicMessage,
      ...(gm?{gmDiagnostic:String(error?.message??error)}:{}),
      snapshot:safeSnapshot
    };
  }
}

function canonicalKeyValue(value) {
  if(value===undefined||value===null)return null;
  if(typeof value==="number") {
    if(!Number.isFinite(value))return "non-finite";
    const normalized=Number(value.toFixed(6));
    return Object.is(normalized,-0)?0:normalized;
  }
  if(typeof value==="string"||typeof value==="boolean")return value;
  if(Array.isArray(value))return value.map(canonicalKeyValue);
  if(typeof value==="object") {
    return Object.fromEntries(Object.keys(value).sort().map(key=>[key,canonicalKeyValue(value[key])]));
  }
  return String(value);
}

// Canonical dirty key across the 7 spec inputs so a stationary pointer still
// triggers a replan whenever snapshotRevision, actionInputsKey, actingTokenUuid,
// phaseKey, or viewerEligibility changes.
export function previewDirtyKey(inputs={}) {
  const source=inputs&&typeof inputs==="object"?inputs:{};
  return JSON.stringify(PREVIEW_DIRTY_KEY_FIELDS.map(field=>canonicalKeyValue(source[field])));
}

export class PreviewScheduler {
  constructor({onReplan,raf,cancelRaf,setTimer,clearTimer,debounceMs=PREVIEW_DEBOUNCE_MS,doc=null}={}) {
    this._onReplan=typeof onReplan==="function"?onReplan:null;
    this._rafApi=raf;
    this._cancelRafApi=cancelRaf;
    this._setTimerApi=setTimer;
    this._clearTimerApi=clearTimer;
    this._debounceMs=Number.isFinite(debounceMs)&&debounceMs>=0?debounceMs:PREVIEW_DEBOUNCE_MS;
    this._doc=doc;
    this._disposed=false;
    this._generation=0;
    this._rafId=null;
    this._timerId=null;
    this._microtaskQueued=false;
    this._lastCommittedKey=null;
    this._pendingInputs=null;
    this._pendingKey=null;
    this._forcePending=false;
  }
  get disposed(){return this._disposed;}
  get pending(){return this._timerId!==null||this._rafId!==null||this._microtaskQueued;}
  get hasTimer(){return this._timerId!==null;}
  get hasRaf(){return this._rafId!==null;}
  get lastKey(){return this._lastCommittedKey;}
  get pendingKey(){return this._pendingKey;}

  _resolveDoc(){return this._doc??globalThis.document??null;}
  _resolveRaf(){return this._rafApi!==undefined?this._rafApi:globalThis.requestAnimationFrame;}
  _resolveCancelRaf(){return this._cancelRafApi!==undefined?this._cancelRafApi:globalThis.cancelAnimationFrame;}
  _resolveSetTimer(){return this._setTimerApi!==undefined?this._setTimerApi:globalThis.setTimeout;}
  _resolveClearTimer(){return this._clearTimerApi!==undefined?this._clearTimerApi:globalThis.clearTimeout;}

  _clearTimer() {
    if(this._timerId!==null) {
      const clear=this._resolveClearTimer();
      if(typeof clear==="function")clear(this._timerId);
      this._timerId=null;
    }
  }
  _clearRaf() {
    if(this._rafId!==null) {
      const cancel=this._resolveCancelRaf();
      if(typeof cancel==="function")cancel(this._rafId);
      this._rafId=null;
    }
  }
  _enqueueRaf() {
    if(this._disposed||this._rafId!==null||this._microtaskQueued)return;
    const generation=this._generation;
    const raf=this._resolveRaf();
    const useRaf=typeof raf==="function"&&this._resolveDoc()?.hidden!==true;
    if(useRaf) {
      this._rafId=raf(()=>{
        this._rafId=null;
        this._flush(generation);
      });
    } else {
      this._microtaskQueued=true;
      queueMicrotask(()=>{
        this._microtaskQueued=false;
        this._flush(generation);
      });
    }
  }
  _flush(generation) {
    if(this._disposed||generation!==this._generation||this._pendingInputs===null)return;
    const inputs=this._pendingInputs,key=this._pendingKey,forced=this._forcePending;
    this._pendingInputs=null;
    this._pendingKey=null;
    this._forcePending=false;
    if(!forced&&key===this._lastCommittedKey)return;
    this._lastCommittedKey=key;
    this._onReplan?.(inputs,key);
  }

  schedule(inputs,{debounce=false,force=false}={}) {
    if(this._disposed)return false;
    const key=previewDirtyKey(inputs);
    if(!force&&key===this._lastCommittedKey) {
      if(this.pending)this.cancel();
      return false;
    }
    this._pendingInputs={...(inputs&&typeof inputs==="object"?inputs:{})};
    this._pendingKey=key;
    this._forcePending=Boolean(force);
    if(debounce!==false&&debounce!==null&&debounce!==undefined) {
      const delay=typeof debounce==="number"&&Number.isFinite(debounce)&&debounce>=0?debounce:this._debounceMs;
      this._generation++;
      const generation=this._generation;
      this._clearTimer();
      this._clearRaf();
      const setTimer=this._resolveSetTimer();
      if(typeof setTimer==="function") {
        this._timerId=setTimer(()=>{
          this._timerId=null;
          if(this._disposed||generation!==this._generation)return;
          this._enqueueRaf();
        },delay);
      } else {
        this._enqueueRaf();
      }
      return true;
    }
    if(this._timerId!==null) {
      this._generation++;
      this._clearTimer();
    }
    this._enqueueRaf();
    return true;
  }

  scheduleDebounced(inputs,delayMs=this._debounceMs) {
    return this.schedule(inputs,{debounce:delayMs});
  }

  invalidate() {
    this._lastCommittedKey=null;
  }

  cancel() {
    this._generation++;
    this._clearTimer();
    this._clearRaf();
    this._pendingInputs=null;
    this._pendingKey=null;
    this._forcePending=false;
  }

  dispose() {
    if(this._disposed)return;
    this._disposed=true;
    this.cancel();
    this._onReplan=null;
  }
}

export function createPreviewScheduler(options={}) {
  return new PreviewScheduler(options);
}

// Client-side accident guard ONLY (spec §3.5(2)): cancels accidental non-GM
// native token drags (preMoveToken -> false) and native rotations
// (preUpdateToken -> false) during active encounters. Bypassed by `noHook: true`
// and NOT a security boundary; authoritative rules live in GM-serialized services.
export function shouldGuardNonGmTokenDrag({token,state,user,options}={}) {
  if(isViewerGm(user))return false;
  if(state?.active!==true)return false;
  if(options?.noHook===true)return false;
  const tokenSceneId=token?.parent?.id??token?.sceneId??"";
  if(state.scene&&tokenSceneId&&tokenSceneId!==state.scene)return false;
  if(Array.isArray(state.participants)&&state.participants.length>0&&token?.actor?.uuid) {
    return state.participants.includes(token.actor.uuid);
  }
  return true;
}

export function guardPreMoveToken(token,_movement,operation,user,{state,notify}={}) {
  if(!shouldGuardNonGmTokenDrag({token,state,user,options:operation}))return undefined;
  notify?.(NON_GM_DRAG_GUARD_MESSAGE,{hook:"preMoveToken",token});
  return false;
}

export function guardPreUpdateTokenRotation(token,changes,options,_userId,{state,user,notify}={}) {
  if(!changes||typeof changes!=="object"||!Object.hasOwn(changes,"rotation")||changes.rotation===undefined)return undefined;
  const current=Number(token?.rotation),next=Number(changes.rotation);
  if(token?.rotation!==undefined&&Number.isFinite(current)&&Number.isFinite(next)&&current===next)return undefined;
  if(!shouldGuardNonGmTokenDrag({token,state,user,options}))return undefined;
  notify?.(NON_GM_DRAG_GUARD_MESSAGE,{hook:"preUpdateToken",token});
  return false;
}

export function registerNonGmTokenDragGuard({hooks=globalThis.Hooks,getEncounter=()=>null,getUser=()=>globalThis.game?.user??null,notify=null}={}) {
  if(!hooks?.on)return {active:false,dispose(){}};
  let active=true;
  const moveId=hooks.on("preMoveToken",(token,movement,operation,user)=>
    guardPreMoveToken(token,movement,operation,user??getUser(),{state:getEncounter(),notify})
  );
  const updateId=hooks.on("preUpdateToken",(token,changes,options,userId)=>
    guardPreUpdateTokenRotation(token,changes,options,userId,{state:getEncounter(),user:getUser(userId),notify})
  );
  return {
    get active(){return active;},
    dispose() {
      if(!active)return;
      active=false;
      hooks.off?.("preMoveToken",moveId);
      hooks.off?.("preUpdateToken",updateId);
    }
  };
}

function canonicalNumber(value) {
  if(value===undefined||value===null)return null;
  if(typeof value!=="number")return null;
  if(!Number.isFinite(value))return "non-finite";
  const rounded=Number(value.toFixed(6));
  return Object.is(rounded,-0)?0:rounded;
}

function canonicalAngle(value) {
  if(value===undefined||value===null)return null;
  if(typeof value!=="number")return null;
  if(!Number.isFinite(value))return "non-finite";
  const wrapped=((value%360)+360)%360;
  const rounded=Number(wrapped.toFixed(6));
  return rounded===360||Object.is(rounded,-0)?0:rounded;
}

function canonicalLevels(levels) {
  if(!levels)return [];
  const items=Array.isArray(levels)?levels:(typeof levels[Symbol.iterator]==="function"&&typeof levels!=="string"?Array.from(levels):[]);
  return [...new Set(items.filter(entry=>entry!==undefined&&entry!==null&&String(entry)!=="").map(String))].sort();
}

function canonicalPhase(phase) {
  if(phase&&typeof phase==="object"&&!Array.isArray(phase)) {
    const turn=phase.turn??"",step=phase.phase??"";
    return `${turn}:${step}`;
  }
  return String(phase??"");
}

function canonicalBoundaryToken(token) {
  if(!token||typeof token!=="object")return ["",null,null,null,null,null,null,0,"",[]];
  const pose=token.pose&&typeof token.pose==="object"?token.pose:token;
  const dimensions=token.dimensions&&typeof token.dimensions==="object"?token.dimensions:{};
  const uuid=String(token.uuid??token.tokenUuid??token.id??"");
  const x=canonicalNumber(pose.x??token.x);
  const y=canonicalNumber(pose.y??token.y);
  const rotation=canonicalAngle(pose.rotation??token.rotation);
  const length=canonicalNumber(token.length??dimensions.length);
  const width=canonicalNumber(token.width??dimensions.width);
  const height=canonicalNumber(token.height??dimensions.height);
  const elevation=canonicalNumber(token.elevation??pose.elevation??0);
  const level=String(token.level??"");
  const levels=canonicalLevels(token.levels);
  return [uuid,x,y,rotation,length,width,height,elevation,level,levels];
}

// Pure canonical revision fingerprint for exact arc-boundary collision
// decisions: ordered token poses, dimensions, elevations, levels, phase,
// encounterId, and sceneId.
export function computeBoundaryGeometryRevision({encounterId="",sceneId="",phase="",tokenA=null,tokenB=null,tokens=null}={}) {
  const ordered=Array.isArray(tokens)?tokens:[tokenA,tokenB].filter(token=>token!==null&&token!==undefined);
  const resolvedSceneId=sceneId||(ordered[0]?.sceneId??ordered[0]?.parent?.id??"");
  const payload=[
    1,
    String(encounterId??""),
    String(resolvedSceneId??""),
    canonicalPhase(phase),
    ordered.map(canonicalBoundaryToken)
  ];
  return `bgv1:${JSON.stringify(payload)}`;
}
