// SPDX-License-Identifier: GPL-3.0-only
// Pure rules for exact arc-boundary collision classification handoffs (Classic pp. 18-20;
// UI/UX Workbench Spec v10.1 §§2.3, 3.3, UX5-B6, UX6-B3). Zero Foundry globals.
import {AUTOMATIC,COLLISION_TYPES} from "./collision-contact.mjs";
import {choice,finite} from "./validation.mjs";

export const BOUNDARY_DECISION_FIELDS=Object.freeze([
  "encounterId","phase","contact","tokenAUuid","tokenBUuid","defenderId","geometryRevision","selectedType"
]);

const nonEmptyText=(value,label)=>{
  if(typeof value!=="string"||!value.trim())throw new RangeError(`${label} must be a non-empty string.`);
  return value.trim();
};

const round6=value=>{
  const n=Number(value);
  return Number.isFinite(n)?Math.round(n*1e6)/1e6:null;
};

const canonicalShape=shape=>{
  if(!shape||typeof shape!=="object")return null;
  const pose=shape.pose??shape;
  return {
    x:round6(finite(pose?.x,"Counter x")),
    y:round6(finite(pose?.y,"Counter y")),
    rotation:round6(finite(pose?.rotation,"Counter rotation")),
    length:round6(finite(shape.length,"Counter length",{min:Number.EPSILON})),
    width:round6(finite(shape.width,"Counter width",{min:Number.EPSILON}))
  };
};

const canonicalLong=value=>{
  if(!value)return false;
  if(value===true)return true;
  if(typeof value==="object")return {
    length:round6(value.length),
    width:round6(value.width),
    split:round6(value.split??value.cabLength??0),
    bed:typeof value.bed==="string"?value.bed:null
  };
  return Boolean(value);
};

// Deterministic 64-bit hex digest (two independent 32-bit FNV-1a lanes) over canonical JSON.
// Pure JS with zero Node/browser platform dependencies.
function digestCanonical(text) {
  let h1=0x811c9dc5,h2=0x01000193;
  for(let i=0;i<text.length;i++) {
    const code=text.charCodeAt(i);
    h1^=code;h1=Math.imul(h1,0x01000193)>>>0;
    h2^=(code+i)&0xffff;h2=Math.imul(h2,0x85ebca6b)>>>0;
  }
  return `bg1:${h1.toString(16).padStart(8,"0")}${h2.toString(16).padStart(8,"0")}`;
}

/**
 * Deterministic fingerprint of the live boundary collision geometry for an ordered
 * pair of tokens. Any change to token identities/order, positions, rotations,
 * dimensions, speeds, long-vehicle layouts, or classified geometry yields a new revision.
 */
export function computeBoundaryGeometryRevision({
  tokenAUuid,
  tokenBUuid,
  shapeA,
  shapeB,
  speedA=0,
  speedB=0,
  longA=false,
  longB=false,
  geometry=null
}={}) {
  const payload={
    v:1,
    tokenAUuid:nonEmptyText(tokenAUuid,"First token UUID"),
    tokenBUuid:nonEmptyText(tokenBUuid,"Second token UUID"),
    shapeA:canonicalShape(shapeA),
    shapeB:canonicalShape(shapeB),
    speedA:round6(finite(speedA,"First vehicle speed")),
    speedB:round6(finite(speedB,"Second vehicle speed")),
    longA:canonicalLong(longA),
    longB:canonicalLong(longB),
    geometry:geometry?{
      border:geometry.border===true,
      type:geometry.type??null,
      faceA:geometry.faceA??null,
      faceB:geometry.faceB??null,
      rammer:geometry.rammer??null,
      opposite:Boolean(geometry.opposite)
    }:null
  };
  return digestCanonical(JSON.stringify(payload));
}

/**
 * Build and validate a defender boundary collision decision record.
 */
export function createBoundaryDecision({
  encounterId,
  phase,
  contact,
  tokenAUuid,
  tokenBUuid,
  defenderId,
  geometryRevision,
  selectedType
}={},permittedTypes=COLLISION_TYPES) {
  const allowed=Array.isArray(permittedTypes)&&permittedTypes.length?permittedTypes:COLLISION_TYPES;
  const record={
    encounterId:nonEmptyText(encounterId,"Encounter ID"),
    phase:nonEmptyText(phase,"Encounter phase"),
    contact:nonEmptyText(contact,"Collision contact key"),
    tokenAUuid:nonEmptyText(tokenAUuid,"First token UUID"),
    tokenBUuid:nonEmptyText(tokenBUuid,"Second token UUID"),
    defenderId:nonEmptyText(defenderId,"Defender ID"),
    geometryRevision:nonEmptyText(geometryRevision,"Geometry revision"),
    selectedType:choice(selectedType,allowed,"boundary collision type")
  };
  if(record.tokenAUuid===record.tokenBUuid)throw new RangeError("Boundary collision tokens must be distinct.");
  return Object.freeze(record);
}

/** Validate and normalize an existing/untrusted boundary decision record. */
export function readBoundaryDecision(decision,permittedTypes=COLLISION_TYPES) {
  if(!decision||typeof decision!=="object"||Array.isArray(decision))throw new RangeError("Boundary collision decision must be an object.");
  return createBoundaryDecision(decision,permittedTypes);
}

/**
 * Validate a recorded boundary decision against live encounter, phase, ordered token
 * identities, defender authority, active boundary geometry, revision, and permitted types.
 */
export function validateBoundaryDecision(decision,live={}) {
  const permittedTypes=Array.isArray(live.permittedTypes)&&live.permittedTypes.length?live.permittedTypes:COLLISION_TYPES;
  let normalized;
  try{normalized=readBoundaryDecision(decision,permittedTypes);}
  catch(error){return {valid:false,code:"invalid-decision",reason:error.message};}
  if(live.encounterId!==normalized.encounterId)return {valid:false,code:"encounter-mismatch",reason:"The encounter changed since this boundary collision choice was recorded."};
  if(live.phase!==normalized.phase)return {valid:false,code:"phase-mismatch",reason:"The encounter phase changed since this boundary collision choice was recorded."};
  if(live.contact!==normalized.contact)return {valid:false,code:"contact-mismatch",reason:"The collision pair does not match the recorded boundary decision."};
  if(live.tokenAUuid!==normalized.tokenAUuid||live.tokenBUuid!==normalized.tokenBUuid)return {valid:false,code:"token-mismatch",reason:"The ordered collision counters changed since this boundary decision was recorded."};
  if(!live.geometry||live.geometry.border!==true)return {valid:false,code:"not-boundary",reason:"The counters are no longer touching on a collision arc boundary; re-evaluate the collision."};
  if(typeof live.geometryRevision!=="string"||!live.geometryRevision||live.geometryRevision!==normalized.geometryRevision)return {valid:false,code:"geometry-changed",reason:"The counter positions, headings, or speeds changed since this boundary collision choice was recorded."};
  if(live.defenderAuthorized===false)return {valid:false,code:"defender-unauthorized",reason:"The user who recorded this boundary collision choice no longer has defender authority."};
  if(Array.isArray(live.authorizedDefenderIds)&&!live.authorizedDefenderIds.includes(normalized.defenderId))return {valid:false,code:"defender-unauthorized",reason:"The user who recorded this boundary collision choice is not an authorized defender for this contact."};
  return {valid:true,code:"ok",reason:"",decision:normalized};
}

/** Throw when a boundary decision fails live validation. */
export function assertBoundaryDecision(decision,live) {
  const checked=validateBoundaryDecision(decision,live);
  if(!checked.valid)throw new Error(`Boundary collision decision invalidated (${checked.code}): ${checked.reason}`);
  return checked.decision;
}

/**
 * Serialize a collision command payload for authoritative GM dispatch.
 * - Accepted boundary decisions serialize explicit `type: selectedType`, retain `"auto"`
 *   for untouched facings (`sideA`/`sideB`), and attach `boundaryDecision` + `geometryRevision`.
 * - Non-boundary collisions serialize explicit `"auto"` for untouched `type`, `sideA`, and `sideB`.
 */
export function serializeCollisionPayload({
  tokenUuid,
  targetUuid,
  phase,
  boundaryDecision=null,
  type=AUTOMATIC,
  sideA=AUTOMATIC,
  sideB=AUTOMATIC,
  opposite,
  rammerConfirmed
}={}) {
  const extra={};
  if(opposite!==undefined)extra.opposite=opposite;
  if(rammerConfirmed!==undefined)extra.rammerConfirmed=rammerConfirmed;
  if(boundaryDecision) {
    const decision=readBoundaryDecision(boundaryDecision);
    return {
      tokenUuid:tokenUuid??decision.tokenAUuid,
      targetUuid:targetUuid??decision.tokenBUuid,
      phase:phase??decision.phase,
      type:decision.selectedType,
      sideA:sideA??AUTOMATIC,
      sideB:sideB??AUTOMATIC,
      boundaryDecision:{...decision},
      geometryRevision:decision.geometryRevision,
      ...extra
    };
  }
  return {
    ...(tokenUuid!==undefined?{tokenUuid}:{}),
    ...(targetUuid!==undefined?{targetUuid}:{}),
    ...(phase!==undefined?{phase}:{}),
    type:type??AUTOMATIC,
    sideA:sideA??AUTOMATIC,
    sideB:sideB??AUTOMATIC,
    ...extra
  };
}

/** Human-readable defender attribution line for the GM resolution queue. */
export function boundaryAttributionLabel(decision,defenderName="") {
  const normalized=readBoundaryDecision(decision);
  const who=typeof defenderName==="string"&&defenderName.trim()?defenderName.trim():normalized.defenderId;
  return `Waiting for GM collision (type: ${normalized.selectedType}, chosen by ${who})`;
}
