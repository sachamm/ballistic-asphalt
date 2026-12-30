// SPDX-License-Identifier: GPL-3.0-only
// Applies the record locks (module/rules/record-locks.mjs) to document saves. Foundry runs no system code on its
// server, so the refusal runs in the system's pre-save hooks on the client making the change, the same trust model as
// the edge Wall checks (docs/architecture.md: hooks and world scripts are trusted). The authoritative checks are the
// GM-side rebuild and encounter start, which refuse armor beyond the record and a changed design. The system's own
// writes (combat, repairs, purchases) run on the active GM and are not affected.
import {SERVICE_CLEARED_ON_CREATE,SERVICE_KEPT_ON_IMPORT,createdVehicleService,itemPresenceRefusal,itemUpdateRefusal,keepServiceOnReplace,towCarried,vehicleUpdateRefusal} from "../rules/record-locks.mjs";

const userOf=userId=>globalThis.game?.users?.get?.(userId)??globalThis.game?.user;
function refuse(reason) {
  if(!reason)return true;
  globalThis.ui?.notifications?.warn(reason);
  return false;
}
export const checkVehicleUpdate=(actor,changes,options,userId)=>refuse(vehicleUpdateRefusal(actor,changes,userOf(userId),options));
export const checkItemUpdate=(item,changes,options,userId)=>refuse(itemUpdateRefusal(item,changes,userOf(userId),options));
export const checkItemPresence=(item,dataOrOptions,optionsOrUserId,userId)=>refuse(itemPresenceRefusal(item,userOf(typeof optionsOrUserId==="string"?optionsOrUserId:userId)));

// VehicleData._preCreate: a non-GM's new vehicle (compendium import, duplicate, Actor.create) starts with an empty
// service record instead of being refused. The GM's creations, and the system's own, which run on the GM, keep theirs.
export function clearCreatedService(actor,user) {
  if(!user?.isGM) {
    const flags=actor?._source?.flags?.["ballistic-asphalt"];
    if(flags&&(Object.hasOwn(flags,"operations")||Object.hasOwn(flags,"workshopOpen"))) {
      const {operations,workshopOpen,...kept}=flags;
      actor.updateSource({"flags.ballistic-asphalt":new foundry.data.operators.ForcedReplacement(kept)});
    }
  }
  const service=createdVehicleService(actor?._source?.system,user);
  if(service) {
    actor.updateSource({"system.service":new foundry.data.operators.ForcedReplacement(service)});
    globalThis.ui?.notifications?.info(SERVICE_CLEARED_ON_CREATE);
  }
  if(!user?.isGM&&towCarried(actor?._source?.system?.tow)) {
    actor.updateSource({"system.tow":new foundry.data.operators.ForcedReplacement({})});
  }
}
// VehicleData._preUpdate: runs on every update, including Import Data, which saves with noHook and so skips the
// preUpdateActor hook. A non-GM's whole-system replacement keeps the vehicle's service; then the locks apply. Foundry
// takes noHook out of the options before calling this, so the locks can't be left to the hook when it is absent. A
// save refused here never reaches the hook, so the reason shows once.
export function checkVehicleSave(actor,changes,options,user) {
  if(keepServiceOnReplace(actor,changes,user,options))globalThis.ui?.notifications?.info(SERVICE_KEPT_ON_IMPORT);
  return refuse(vehicleUpdateRefusal(actor,changes,user,options));
}
