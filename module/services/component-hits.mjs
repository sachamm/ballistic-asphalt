// SPDX-License-Identifier: GPL-3.0-only
// Retry safety for phase-end component hits (light, tire, turret). Each hit's
// damage write carries a progress marker in the same document update. If a
// later step throws, the hit stays pending; the retry finds the marker, checks
// that the saved values still match it, and skips the write instead of
// applying the damage again. A marker whose values no longer match is not
// treated as applied. A malformed marker stops the hit before any effect.
const ID="ballistic-asphalt",FLAG="componentHit";
export const HIT_MARKER_PATH=`flags.${ID}.${FLAG}`;

export const isCount=value=>Number.isSafeInteger(value)&&value>=0;
export const isText=value=>typeof value==="string";
const plain=value=>Boolean(value)&&typeof value==="object"&&!Array.isArray(value);

// The pending queue head's key: the encounter id and how many hits it has
// resolved. The count is saved with the queue shift, so the key is stable
// across retries and never reused within the encounter. No extra write.
export function pendingHitKey(state) {
  // Only an encounter saved before the count existed lacks it; null is malformed.
  const count=state.resolvedHits===undefined?0:state.resolvedHits;
  if(!isText(state.id)||!state.id||!isCount(count))throw new Error("The encounter's pending-hit progress record is malformed; no damage was applied. The hit stays pending for GM review.");
  return `${state.id}:${count}`;
}

// The stored marker when it belongs to this hit, else null. Fields maps each
// required field to its check.
export function hitMarker(document,key,fields) {
  const raw=document?.flags?.[ID]?.[FLAG];
  if(raw===undefined||raw===null)return null;
  const malformed=()=>new Error(`The progress marker on ${document.name} is malformed; nothing was applied. The hit stays pending for GM review.`);
  if(!plain(raw)||!isText(raw.key))throw malformed();
  if(raw.key!==key)return null;
  for(const [field,check] of Object.entries(fields))if(!check(raw[field]))throw malformed();
  return raw;
}

// The update entry for a marker. It replaces the whole flag, so no field of an
// earlier hit's marker lingers in it.
export const markerUpdate=marker=>({[HIT_MARKER_PATH]:new foundry.data.operators.ForcedReplacement(marker)});
// Whether exactly this marker saved. A write that leaves the values unchanged,
// such as a turret hit on bare armor, is confirmed only by its marker. The
// whole marker is compared, so a same-key marker left by an earlier failed
// attempt does not confirm a cancelled write.
const same=(a,b)=>a===b||(Boolean(a)&&Boolean(b)&&typeof a==="object"&&typeof b==="object"&&Array.isArray(a)===Array.isArray(b)&&Object.keys(a).length===Object.keys(b).length&&Object.keys(b).every(key=>same(a[key],b[key])));
export const markerSaved=(document,marker)=>same(document?.flags?.[ID]?.[FLAG],marker);

// Tire-loss events recorded with a tire hit, so the retry can still run them.
export const isTireEvents=value=>plain(value)&&Number.isSafeInteger(value.classChange)&&typeof value.handlingLost==="boolean"&&typeof value.forcedCrash==="boolean"&&Array.isArray(value.hazards)&&value.hazards.every(hazard=>plain(hazard)&&isText(hazard.corner)&&isCount(hazard.difficulty));
export const isItemValues=value=>Array.isArray(value)&&value.every(entry=>plain(entry)&&isText(entry.id)&&isCount(entry.value));
