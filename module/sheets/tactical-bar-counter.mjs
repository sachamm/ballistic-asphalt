// SPDX-License-Identifier: GPL-3.0-only
// Which counter the Tactical Bar acts for (spec v10.1 §3.3, #950). Selecting one owned counter on the map switches to
// it. With nothing selected the last one is kept, and a user with a choice picks from a list.
const list=value=>value?.contents??(value instanceof Map?[...value.values()]:Array.from(value??[]));
const only=rows=>rows.length===1?rows[0]:null;

export function setActingPin(ui,{tokenUuid,actorUuid}={}) {
  delete ui.actingTokenUuid;delete ui.actingActorUuid;
  if(tokenUuid)ui.actingTokenUuid=tokenUuid;
  else if(actorUuid)ui.actingActorUuid=actorUuid;
}

/** Counters this user may act for: drawn ones by token, and vehicles without a counter here by actor. */
export function actingChoices({state,canvas,user,resolve=uuid=>globalThis.foundry?.utils?.fromUuidSync?.(uuid)}={}) {
  if(!state?.active)return [];
  const usable=actor=>actor&&!actor.system.destroyed&&(actor.type==="vehicle"||actor.type==="driver"&&actor.system.onFoot!==false)&&(user.isGM||actor.isOwner);
  const here=canvas?.ready&&(!state.scene||canvas.scene?.id===state.scene);
  const drawn=here?list(canvas.tokens?.placeables).filter(token=>token.document?.uuid&&!token.isPreview&&(user.isGM||!token.document.hidden)):[];
  return list(state.participants).flatMap(uuid=>{
    let actor;
    try{actor=resolve(uuid);}catch{return [];}
    if(!usable(actor))return [];
    const tokens=drawn.filter(token=>token.actor===actor);
    if(tokens.length)return tokens.map(token=>({value:token.document.uuid,tokenUuid:token.document.uuid,label:token.document.name||actor.name}));
    // A counter the GM has hidden from its owner cannot be acted for until it is shown.
    const hidden=here&&!user.isGM&&list(canvas.tokens?.placeables).some(token=>token.actor===actor&&token.document?.hidden);
    return actor.type==="vehicle"&&!hidden?[{value:uuid,actorUuid:uuid,label:`${actor.name} (no counter in view)`}]:[];
  });
}

export function followActingCounter(ui,{state,canvas,user,resolve}={}) {
  const choices=ui.actingChoices=actingChoices({state,canvas,user,resolve});
  if(!state?.active){setActingPin(ui);return choices;}
  const selected=list(canvas?.tokens?.controlled).map(token=>token.document?.uuid).filter(uuid=>choices.some(row=>row.tokenUuid===uuid));
  const pin=ui.actingTokenUuid??ui.actingActorUuid,kept=choices.some(row=>row.value===pin);
  const picked=only(selected);
  if(picked)setActingPin(ui,{tokenUuid:picked});
  else if(selected.length>1&&!selected.includes(pin))setActingPin(ui);
  // A player with one counter needs no choice. Losing the counter clears the pin first, so its
  // drafts end there; a player left with one other counter then gets that one.
  else if(!kept)setActingPin(ui,!pin&&!user.isGM?only(choices)??{}:{});
  return choices;
}
