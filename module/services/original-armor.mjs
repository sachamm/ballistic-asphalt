// SPDX-License-Identifier: GPL-3.0-only
import {confirmedWrite} from "./evening-out.mjs";
import {sameFacts} from "./component-hits.mjs";

// Whether a stored value holds every intended one: objects merge on update,
// so extra or reordered keys are allowed; arrays are replaced on update, so
// they must match whole (every element exactly, nothing added).
export function storedHolds(stored,intended) {
  if(intended===null||typeof intended!=="object")return stored===intended;
  if(Array.isArray(intended))return Array.isArray(stored)&&sameFacts(stored,intended);
  return Boolean(stored)&&typeof stored==="object"&&!Array.isArray(stored)&&Object.keys(intended).every(key=>storedHolds(stored[key],intended[key]));
}

// After a write that may have touched it, a recorded original armor profile
// other than the one intended is marked unrecorded (and read back), so nothing
// trusts it; the next build, encounter start or purchase records a labelled
// legacy snapshot. Returns a note for the report, empty when nothing differed.
export async function distrustOriginalArmor(actor,intended) {
  if(!actor.system.originalArmor?.recorded||storedHolds(actor.system.originalArmor,intended))return "";
  const {saved}=await confirmedWrite(()=>actor.update({"system.originalArmor.recorded":false}),()=>!actor.system.originalArmor?.recorded);
  return saved?" The stored original armor profile differed from the one intended, so it was marked unrecorded.":" The stored original armor profile differs from the one intended and could not be marked unrecorded; check it before buying armor.";
}
