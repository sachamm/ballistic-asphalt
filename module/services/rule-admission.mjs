// SPDX-License-Identifier: GPL-3.0-only
import {validateRulesContext} from "../rules/profiles.mjs";
export function assertSupportedRecord(record) {
  const pending=[record],seen=new Set();
  while(pending.length) {
    const current=pending.pop();if(!current||seen.has(current))continue;seen.add(current);
    validateRulesContext(current.system?.rules);
    pending.push(...(current.items?.contents??[]));
    for(const member of current.system?.crew??[])pending.push(game.actors.get(member.actorId));
  }
}
