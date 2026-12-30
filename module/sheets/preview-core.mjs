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

const isRecordFlagHidden=record=>Boolean(record&&(record.hidden===true||record.visible===false||record.viewerVisible===false));

function isReferencedEntityHidden(ids,viewer,resolver,isVisible,options) {
  if(typeof resolver!=="function")return false;
  for(const id of ids) {
    if(typeof id!=="string"||!id)continue;
    const resolved=resolver(id);
    if(resolved&&!isVisible(resolved,viewer,options))return true;
  }
  return false;
}

// Gather-time visibility checks for non-GM viewers. Hidden documents are
// excluded completely so zero hidden names, counts, or coordinates survive.
export function isTokenVisibleToViewer(token,viewer,{tokenByUuid}={}) {
  if(!token||typeof token!=="object")return false;
  if(isViewerGm(viewer))return true;
  if(isRecordFlagHidden(token)||token.document?.hidden===true||token.document?.visible===false||token.document?.viewerVisible===false)return false;
  if(isReferencedEntityHidden([token.uuid,token.id,token.document?.uuid,token.document?.id],viewer,tokenByUuid,(entry,v)=>isTokenVisibleToViewer(entry,v)))return false;
  return true;
}

export function filterVisibleTokens(tokens,viewer,options={}) {
  if(!Array.isArray(tokens))return [];
  return tokens.filter(token=>isTokenVisibleToViewer(token,viewer,options));
}

export function isDrawingVisibleToViewer(drawing,viewer,{drawingById}={}) {
  if(!drawing||typeof drawing!=="object")return false;
  if(isViewerGm(viewer))return true;
  if(isRecordFlagHidden(drawing)||drawing.document?.hidden===true||drawing.document?.visible===false||drawing.document?.viewerVisible===false)return false;
  if(isReferencedEntityHidden([drawing.uuid,drawing.id,drawing.document?.uuid,drawing.document?.id],viewer,drawingById,(entry,v)=>isDrawingVisibleToViewer(entry,v)))return false;
  return true;
}

export function filterVisibleDrawings(drawings,viewer,options={}) {
  if(!Array.isArray(drawings))return [];
  return drawings.filter(drawing=>isDrawingVisibleToViewer(drawing,viewer,options));
}

// Honors module/services/obstacle-carrying.mjs availableTo(region, user, gm)
// for Foundry RegionDocuments and applies the same hidden/visibility/ownership
// rules to wrapper records and plain region snapshots.
function isRegionRecordAccessible(record,viewer,checkAvailable) {
  if(typeof record.toObject==="function") {
    // In Foundry v14 RegionDocument.visible only tests Observer ownership.
    if(record.hidden===true||record.viewerVisible===false)return false;
    return checkAvailable(record,viewer,false);
  } else {
    if(isRecordFlagHidden(record))return false;
    const access=record.ownership?.[viewer?.id];
    if(record.visibility===1||(typeof access==="number"&&access<=0))return false;
    if(record.visibility===3) {
      if(typeof record.testUserPermission==="function") {
        if(!record.testUserPermission(viewer,"OBSERVER"))return false;
      } else {
        const level=typeof access==="number"?access:(record.ownership?.default??0);
        if(!(Number.isFinite(level)&&level>=2))return false;
      }
    }
  }
  return true;
}

export function isRegionVisibleToViewer(region,viewer,{availableTo:checkAvailable=availableTo,regionById}={}) {
  if(!region||typeof region!=="object")return false;
  if(isViewerGm(viewer))return true;
  if(!isRegionRecordAccessible(region,viewer,checkAvailable))return false;
  const target=region.region&&typeof region.region==="object"?region.region:region;
  if(target!==region&&!isRegionRecordAccessible(target,viewer,checkAvailable))return false;
  if(isReferencedEntityHidden([region.uuid,region.id,target.uuid,target.id],viewer,regionById,(entry,v)=>isRegionVisibleToViewer(entry,v,{availableTo:checkAvailable})))return false;
  return true;
}

export function filterVisibleRegions(regions,viewer,options={}) {
  if(!Array.isArray(regions))return [];
  return regions.filter(region=>isRegionVisibleToViewer(region,viewer,options));
}

export function filterVisibleRoadZones(zones,viewer,{drawingById}={}) {
  if(!Array.isArray(zones))return [];
  if(isViewerGm(viewer))return [...zones];
  return zones.filter(zone=>{
    if(!zone||typeof zone!=="object")return false;
    if(isRecordFlagHidden(zone)||zone.drawingHidden===true)return false;
    if(zone.drawing&&typeof zone.drawing==="object"&&!isDrawingVisibleToViewer(zone.drawing,viewer,{drawingById}))return false;
    if(isReferencedEntityHidden([
      zone.drawingId,
      typeof zone.drawing==="string"?zone.drawing:null,
      zone.drawing?.uuid,
      zone.drawing?.id
    ],viewer,drawingById,(entry,v)=>isDrawingVisibleToViewer(entry,v)))return false;
    return true;
  });
}

export function isObstacleVisibleToViewer(obstacle,viewer,{tokenByUuid,regionById,availableTo:checkAvailable=availableTo}={}) {
  if(!obstacle||typeof obstacle!=="object")return false;
  if(isViewerGm(viewer))return true;
  if(isRecordFlagHidden(obstacle))return false;
  if(obstacle.document&&!isTokenVisibleToViewer(obstacle.document,viewer,{tokenByUuid}))return false;
  if(obstacle.token&&typeof obstacle.token==="object"&&!isTokenVisibleToViewer(obstacle.token,viewer,{tokenByUuid}))return false;
  if(obstacle.region&&typeof obstacle.region==="object"&&!isRegionVisibleToViewer(obstacle.region,viewer,{availableTo:checkAvailable,regionById}))return false;
  if(isReferencedEntityHidden([
    obstacle.tokenUuid,
    obstacle.episode?.token,
    typeof obstacle.token==="string"?obstacle.token:null,
    obstacle.uuid,
    obstacle.tokenId
  ],viewer,tokenByUuid,(entry,v)=>isTokenVisibleToViewer(entry,v)))return false;
  if(isReferencedEntityHidden([
    obstacle.regionId,
    typeof obstacle.region==="string"?obstacle.region:null
  ],viewer,regionById,(entry,v)=>isRegionVisibleToViewer(entry,v,{availableTo:checkAvailable})))return false;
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
    if(isRecordFlagHidden(push))return false;
    if(push.other&&!isTokenVisibleToViewer(push.other,viewer,{tokenByUuid}))return false;
    if(push.token&&typeof push.token==="object"&&!isTokenVisibleToViewer(push.token,viewer,{tokenByUuid}))return false;
    if(isReferencedEntityHidden([
      typeof push.token==="string"?push.token:null,
      push.tokenUuid,
      push.uuid
    ],viewer,tokenByUuid,(entry,v)=>isTokenVisibleToViewer(entry,v)))return false;
    return true;
  });
}

export function isParticipantVisibleToViewer(participant,viewer,{tokenForParticipant,tokenByUuid,isHidden}={}) {
  if(!participant||typeof participant!=="object")return false;
  if(isViewerGm(viewer))return true;
  if(isRecordFlagHidden(participant))return false;
  if(typeof isHidden==="function"&&isHidden(participant))return false;
  if(participant.token&&typeof participant.token==="object"&&!isTokenVisibleToViewer(participant.token,viewer,{tokenByUuid}))return false;
  if(isReferencedEntityHidden([
    participant.tokenUuid,
    typeof participant.token==="string"?participant.token:null
  ],viewer,tokenByUuid,(entry,v)=>isTokenVisibleToViewer(entry,v)))return false;
  if(Array.isArray(participant.tokens)&&participant.tokens.length>0) {
    if(!participant.tokens.some(token=>isTokenVisibleToViewer(token,viewer,{tokenByUuid})))return false;
  }
  if(typeof tokenForParticipant==="function") {
    const resolved=tokenForParticipant(participant);
    if(Array.isArray(resolved)) {
      if(resolved.length>0&&!resolved.some(token=>isTokenVisibleToViewer(token,viewer,{tokenByUuid})))return false;
    } else if(resolved&&!isTokenVisibleToViewer(resolved,viewer,{tokenByUuid}))return false;
  }
  return true;
}

export function filterVisibleParticipants(participants,viewer,options={}) {
  if(!Array.isArray(participants))return [];
  const gm=isViewerGm(viewer);
  const kept=[];
  for(const participant of participants) {
    if(!isParticipantVisibleToViewer(participant,viewer,options))continue;
    if(!gm&&Array.isArray(participant.tokens)) {
      kept.push({...participant,tokens:filterVisibleTokens(participant.tokens,viewer,options)});
    } else {
      kept.push(participant);
    }
  }
  return kept;
}

function isHazardVisibleToViewer(hazard,viewer,options={}) {
  if(!hazard||typeof hazard!=="object")return false;
  if(isViewerGm(viewer))return true;
  if(isRecordFlagHidden(hazard))return false;
  if(hazard.drawing&&typeof hazard.drawing==="object"&&!isDrawingVisibleToViewer(hazard.drawing,viewer,options))return false;
  if(hazard.token&&typeof hazard.token==="object"&&!isTokenVisibleToViewer(hazard.token,viewer,options))return false;
  if(hazard.pedestrian&&typeof hazard.pedestrian==="object"&&!isTokenVisibleToViewer(hazard.pedestrian,viewer,options))return false;
  if(hazard.region&&typeof hazard.region==="object"&&!isRegionVisibleToViewer(hazard.region,viewer,options))return false;
  if(isReferencedEntityHidden([
    hazard.tokenUuid,
    typeof hazard.token==="string"?hazard.token:null,
    typeof hazard.pedestrian==="string"?hazard.pedestrian:null,
    hazard.uuid
  ],viewer,options.tokenByUuid,(entry,v)=>isTokenVisibleToViewer(entry,v)))return false;
  if(isReferencedEntityHidden([
    hazard.drawingId,
    typeof hazard.drawing==="string"?hazard.drawing:null
  ],viewer,options.drawingById,(entry,v)=>isDrawingVisibleToViewer(entry,v)))return false;
  if(isReferencedEntityHidden([
    hazard.regionId,
    typeof hazard.region==="string"?hazard.region:null
  ],viewer,options.regionById,(entry,v)=>isRegionVisibleToViewer(entry,v,{availableTo:options.availableTo??availableTo})))return false;
  return true;
}

function appendIndexed(map,key,entry) {
  if(typeof key!=="string"||!key)return;
  const list=map.get(key);
  if(list)list.push(entry);
  else map.set(key,[entry]);
}

// Collects every duplicate occurrence under both UUID and ID aliases so a
// later partial object can never overwrite an earlier hidden canonical record.
function indexSnapshotEntities(snapshot) {
  const tokenMap=new Map(),drawingMap=new Map(),regionMap=new Map();
  const addToken=token=>{
    if(!token||typeof token!=="object")return;
    appendIndexed(tokenMap,token.uuid,token);
    appendIndexed(tokenMap,token.id,token);
    if(token.document&&typeof token.document==="object") {
      appendIndexed(tokenMap,token.document.uuid,token);
      appendIndexed(tokenMap,token.document.id,token);
    }
  };
  const addDrawing=drawing=>{
    if(!drawing||typeof drawing!=="object")return;
    appendIndexed(drawingMap,drawing.uuid,drawing);
    appendIndexed(drawingMap,drawing.id,drawing);
    if(drawing.document&&typeof drawing.document==="object") {
      appendIndexed(drawingMap,drawing.document.uuid,drawing);
      appendIndexed(drawingMap,drawing.document.id,drawing);
    }
  };
  const addRegion=region=>{
    if(!region||typeof region!=="object")return;
    appendIndexed(regionMap,region.uuid,region);
    appendIndexed(regionMap,region.id,region);
    if(region.region&&typeof region.region==="object") {
      appendIndexed(regionMap,region.region.uuid,region);
      appendIndexed(regionMap,region.region.id,region);
    }
  };
  if(Array.isArray(snapshot.tokens))for(const token of snapshot.tokens)addToken(token);
  if(Array.isArray(snapshot.participants)) {
    for(const participant of snapshot.participants) {
      if(participant?.token&&typeof participant.token==="object")addToken(participant.token);
      if(Array.isArray(participant?.tokens))for(const token of participant.tokens)addToken(token);
    }
  }
  for(const list of [snapshot.obstacles,snapshot.movementObstacles]) {
    if(!Array.isArray(list))continue;
    for(const obstacle of list) {
      if(obstacle?.document)addToken(obstacle.document);
      if(obstacle?.token&&typeof obstacle.token==="object")addToken(obstacle.token);
      if(obstacle?.region&&typeof obstacle.region==="object")addRegion(obstacle.region);
    }
  }
  if(Array.isArray(snapshot.pushes)) {
    for(const push of snapshot.pushes) {
      if(push?.other)addToken(push.other);
      if(push?.token&&typeof push.token==="object")addToken(push.token);
    }
  }
  if(Array.isArray(snapshot.pedestrians)) {
    for(const entry of snapshot.pedestrians) {
      if(entry?.token&&typeof entry.token==="object")addToken(entry.token);
      else if(entry&&typeof entry==="object")addToken(entry);
    }
  }
  if(Array.isArray(snapshot.drawings))for(const drawing of snapshot.drawings)addDrawing(drawing);
  for(const list of [snapshot.zones,snapshot.roadZones]) {
    if(!Array.isArray(list))continue;
    for(const zone of list)if(zone?.drawing&&typeof zone.drawing==="object")addDrawing(zone.drawing);
  }
  for(const list of [snapshot.regions,snapshot.terrainRegions]) {
    if(!Array.isArray(list))continue;
    for(const region of list)addRegion(region);
  }
  if(Array.isArray(snapshot.hazards)) {
    for(const hazard of snapshot.hazards) {
      if(hazard?.drawing&&typeof hazard.drawing==="object")addDrawing(hazard.drawing);
      if(hazard?.token&&typeof hazard.token==="object")addToken(hazard.token);
      if(hazard?.pedestrian&&typeof hazard.pedestrian==="object")addToken(hazard.pedestrian);
      if(hazard?.region&&typeof hazard.region==="object")addRegion(hazard.region);
    }
  }
  return {tokenMap,drawingMap,regionMap};
}

function makeRestrictiveResolver(map,injected,viewer,isVisible) {
  return id=>{
    const entries=map.get(id)??[];
    for(const entry of entries)if(!isVisible(entry,viewer))return entry;
    const fromInjected=typeof injected==="function"?injected(id):null;
    if(fromInjected&&!isVisible(fromInjected,viewer))return fromInjected;
    return fromInjected??entries[0]??null;
  };
}

// Gather-time snapshot filter: builds a restrictive visibility index across
// all original snapshot entities (preserving hidden status across duplicates
// and wrapper objects), supplements it with any injected resolvers, and
// returns a shallow clone where every list contains only viewer-visible data.
export function filterPreviewSnapshot(snapshot,viewer,options={}) {
  if(!snapshot||typeof snapshot!=="object")return {};
  const {tokenMap,drawingMap,regionMap}=indexSnapshotEntities(snapshot);
  const checkAvailable=options.availableTo??availableTo;
  const tokenByUuid=makeRestrictiveResolver(tokenMap,options.tokenByUuid,viewer,(entry,v)=>isTokenVisibleToViewer(entry,v));
  const drawingById=makeRestrictiveResolver(drawingMap,options.drawingById,viewer,(entry,v)=>isDrawingVisibleToViewer(entry,v));
  const regionById=makeRestrictiveResolver(regionMap,options.regionById,viewer,(entry,v)=>isRegionVisibleToViewer(entry,v,{availableTo:checkAvailable}));
  const mergedOptions={...options,tokenByUuid,drawingById,regionById};
  const next={...snapshot};
  if(Array.isArray(snapshot.tokens))next.tokens=filterVisibleTokens(snapshot.tokens,viewer,mergedOptions);
  if(Array.isArray(snapshot.drawings))next.drawings=filterVisibleDrawings(snapshot.drawings,viewer,mergedOptions);
  if(Array.isArray(snapshot.zones))next.zones=filterVisibleRoadZones(snapshot.zones,viewer,mergedOptions);
  if(Array.isArray(snapshot.roadZones))next.roadZones=filterVisibleRoadZones(snapshot.roadZones,viewer,mergedOptions);
  if(Array.isArray(snapshot.terrainRegions))next.terrainRegions=filterVisibleRegions(snapshot.terrainRegions,viewer,mergedOptions);
  if(Array.isArray(snapshot.regions))next.regions=filterVisibleRegions(snapshot.regions,viewer,mergedOptions);
  if(Array.isArray(snapshot.obstacles))next.obstacles=filterVisibleMovementObstacles(snapshot.obstacles,viewer,mergedOptions);
  if(Array.isArray(snapshot.movementObstacles))next.movementObstacles=filterVisibleMovementObstacles(snapshot.movementObstacles,viewer,mergedOptions);
  if(Array.isArray(snapshot.participants))next.participants=filterVisibleParticipants(snapshot.participants,viewer,mergedOptions);
  if(Array.isArray(snapshot.pushes))next.pushes=filterVisiblePushes(snapshot.pushes,viewer,mergedOptions);
  if(Array.isArray(snapshot.hazards))next.hazards=snapshot.hazards.filter(hazard=>isHazardVisibleToViewer(hazard,viewer,mergedOptions));
  if(Array.isArray(snapshot.pedestrians)) {
    next.pedestrians=isViewerGm(viewer)?[...snapshot.pedestrians]:snapshot.pedestrians.filter(entry=>{
      if(typeof entry==="string")return !isReferencedEntityHidden([entry],viewer,tokenByUuid,(e,v)=>isTokenVisibleToViewer(e,v));
      if(typeof entry==="object"&&entry!==null) {
        if(isRecordFlagHidden(entry))return false;
        if(entry.token&&typeof entry.token==="object"&&!isTokenVisibleToViewer(entry.token,viewer,mergedOptions))return false;
        if(!isTokenVisibleToViewer(entry,viewer,mergedOptions))return false;
        return !isReferencedEntityHidden([
          entry.tokenUuid,
          typeof entry.token==="string"?entry.token:null,
          entry.uuid,
          entry.id
        ],viewer,tokenByUuid,(e,v)=>isTokenVisibleToViewer(e,v));
      }
      return false;
    });
  }
  return next;
}

// Neutral public error formatter for GM mismatch and preview errors so private
// GM diagnostics (hidden names, UUIDs, permission failures, stack details)
// never leak to players.
export function formatPreviewPublicMessage(error,{kind="",allowPlanRejectionCodes=true}={}) {
  const isMismatch=kind==="gm-mismatch"||error?.gmMismatch===true||MISMATCH_ERROR_CODES.has(error?.code);
  if(typeof error?.publicMessage==="string"&&error.publicMessage.trim())return error.publicMessage.trim();
  if(isMismatch)return PREVIEW_MISMATCH_PUBLIC_MESSAGE;
  if(allowPlanRejectionCodes) {
    if(error?.code==="movement-order")return HIDDEN_PARTICIPANT_ORDER_MESSAGE;
    if(error?.code==="movement-choice")return "Another vehicle at this speed chooses first.";
    if(error?.code==="movement-contact")return "Movement contacts another counter. Resolve the collision first.";
    if(SAFE_PLAN_REJECTION_CODES.has(error?.code)&&typeof error?.message==="string"&&error.message.trim())return error.message.trim();
  }
  return PREVIEW_UNAVAILABLE_PUBLIC_MESSAGE;
}

export function isExploratoryPreview({snapshot,exploratory,viewerEligibility}={}) {
  if(exploratory===true||viewerEligibility==="exploratory")return true;
  if(exploratory===false)return false;
  return Array.isArray(snapshot?.participants)&&snapshot.participants.length===0;
}

// Viewer-safe preview entrypoint. Non-GM viewers NEVER call rawPreviewMove;
// they always run pure/injected planMove over a gather-time filtered snapshot.
// Exploratory mode is derived after filtering (preserving explicit overrides)
// so empty and hidden-only participant lists are indistinguishable and return
// the explicit non-committable badge.
export function runViewerSafePreview({snapshot,payload,viewer=null,exploratory,viewerEligibility,planMove=planVehicleMove,rawPreviewMove=null,useRawPreviewMove=false,filterOptions={}}={}) {
  const gm=isViewerGm(viewer);
  let exploratoryMode=exploratory===true||viewerEligibility==="exploratory";
  let safeSnapshot=null;
  let gathering=true;
  const makeSuccess=plan=>{
    const badge=exploratoryMode?EXPLORATORY_PREVIEW_BADGE:"";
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
  };
  const makeRejection=error=>{
    const badge=exploratoryMode?EXPLORATORY_PREVIEW_BADGE:"";
    const publicMessage=formatPreviewPublicMessage(error,{allowPlanRejectionCodes:!gathering});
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
  };
  try {
    const filtered=filterPreviewSnapshot(snapshot,viewer,filterOptions);
    gathering=false;
    exploratoryMode=isExploratoryPreview({snapshot:filtered,exploratory,viewerEligibility});
    safeSnapshot=exploratoryMode?{...filtered,participants:[]}:filtered;
    const plan=gm&&useRawPreviewMove===true&&typeof rawPreviewMove==="function"
      ?rawPreviewMove(safeSnapshot,payload)
      :planMove(safeSnapshot,payload);
    if(plan!==null&&(typeof plan==="object"||typeof plan==="function")&&typeof plan.then==="function") {
      return Promise.resolve(plan).then(makeSuccess,makeRejection);
    }
    return makeSuccess(plan);
  } catch(error) {
    return makeRejection(error);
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
    this._microtaskGeneration=null;
    this._lastCommittedKey=null;
    this._pendingInputs=null;
    this._pendingKey=null;
    this._forcePending=false;
  }
  get disposed(){return this._disposed;}
  get pending(){return this._timerId!==null||this._rafId!==null||this._microtaskGeneration!==null;}
  get hasTimer(){return this._timerId!==null;}
  get hasRaf(){return this._rafId!==null;}
  get lastKey(){return this._lastCommittedKey;}
  get pendingKey(){return this._pendingKey;}

  _resolveDoc(){return this._doc??globalThis.document??null;}
  _resolveRaf(){return this._rafApi!==undefined?this._rafApi:(typeof globalThis.requestAnimationFrame==="function"?cb=>globalThis.requestAnimationFrame(cb):null);}
  _resolveCancelRaf(){return this._cancelRafApi!==undefined?this._cancelRafApi:(typeof globalThis.cancelAnimationFrame==="function"?id=>globalThis.cancelAnimationFrame(id):null);}
  _resolveSetTimer(){return this._setTimerApi!==undefined?this._setTimerApi:(typeof globalThis.setTimeout==="function"?(cb,delay)=>globalThis.setTimeout(cb,delay):null);}
  _resolveClearTimer(){return this._clearTimerApi!==undefined?this._clearTimerApi:(typeof globalThis.clearTimeout==="function"?id=>globalThis.clearTimeout(id):null);}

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
    if(this._disposed||this._rafId!==null||this._microtaskGeneration===this._generation)return;
    const generation=this._generation;
    const raf=this._resolveRaf();
    const useRaf=typeof raf==="function"&&this._resolveDoc()?.hidden!==true;
    if(useRaf) {
      this._rafId=raf(()=>{
        this._rafId=null;
        this._flush(generation);
      });
    } else {
      this._microtaskGeneration=generation;
      queueMicrotask(()=>{
        if(this._microtaskGeneration===generation)this._microtaskGeneration=null;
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
      this._microtaskGeneration=null;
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
      this._microtaskGeneration=null;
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
    this._microtaskGeneration=null;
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
// When `state.participants` is populated and `token.actor.uuid` is present,
// only participating counters are guarded; otherwise any counter on the active
// encounter scene is guarded conservatively against accidental drag/rotation.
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

export function registerNonGmTokenDragGuard({hooks=globalThis.Hooks,getEncounter=()=>null,getUser=userId=>(userId?globalThis.game?.users?.get?.(userId):null)??globalThis.game?.user??null,notify=null}={}) {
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
