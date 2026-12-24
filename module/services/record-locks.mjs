// SPDX-License-Identifier: GPL-3.0-only
// Applies the record locks (module/rules/record-locks.mjs) to document saves. Foundry runs no system code on its
// server, so the refusal runs in the system's pre-save hooks on the client making the change, the same trust model as
// the edge Wall checks (docs/architecture.md: hooks and world scripts are trusted). The authoritative checks are the
// GM-side rebuild and encounter start, which refuse armor beyond the record and a changed design. The system's own
// writes (combat, repairs, purchases) run on the active GM and are not affected.
import {itemPresenceRefusal,itemUpdateRefusal,vehicleUpdateRefusal} from "../rules/record-locks.mjs";

const userOf=userId=>globalThis.game?.users?.get?.(userId)??globalThis.game?.user;
function refuse(reason) {
  if(!reason)return true;
  globalThis.ui?.notifications?.warn(reason);
  return false;
}
export const checkVehicleUpdate=(actor,changes,options,userId)=>refuse(vehicleUpdateRefusal(actor,changes,userOf(userId),options));
export const checkItemUpdate=(item,changes,options,userId)=>refuse(itemUpdateRefusal(item,changes,userOf(userId),options));
export const checkItemPresence=(item,dataOrOptions,optionsOrUserId,userId)=>refuse(itemPresenceRefusal(item,userOf(typeof optionsOrUserId==="string"?optionsOrUserId:userId)));
