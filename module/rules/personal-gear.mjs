// SPDX-License-Identifier: GPL-3.0-only
import {choice} from "./validation.mjs";
export const portableKitBulk=mode=>choice(mode,["carried","worn"],"kit mode")==="worn"?3:5;
export const wornPortableKit=person=>person.items.find(item=>item.system.personal&&item.system.kind==="personalPortableMedikit"&&item.system.wearMode==="worn"&&item.system.durability.value>0);
