// SPDX-License-Identifier: GPL-3.0-only
import {finite} from "./validation.mjs";
import {nextRound,withoutRound,firedData} from "./mixed-loads.mjs";

// Compendium (1990), p. 77. A disposable pod spends one charge even when it launches
// several rockets. Only the reloadable pod lets the firer choose the number to expend.
export function declaredRounds(data,salvo=1) {
  if(!data.variablePod)return 1;
  finite(salvo,"Rockets",{min:1,max:6,integer:true});
  return salvo;
}

// The first count belongs to the ordinary aim controls. Later rows are ordered,
// so the firer can return to a previous target without resetting the penalty.
export function podSalvo(data,{salvo=1,salvoTargets=[]}) {
  if(!Array.isArray(salvoTargets)||salvoTargets.length>5)throw new Error("Choose up to five more targets for this salvo.");
  let total=declaredRounds(data,salvo);
  const groups=[{count:total,offset:0}];
  for(const row of salvoTargets) {
    if(typeof row?.targetUuid!=="string"||!row.targetUuid.trim())throw new Error("Choose a target for every salvo group.");
    const count=finite(row.count,"Rockets",{min:1,max:6,integer:true});
    groups.push({targetUuid:row.targetUuid,count,offset:total});
    total=declaredRounds(data,total+count);
  }
  if(total>ammunitionSupply(data).ammunition.value)throw new Error("Too few rounds in the firing magazine.");
  // Check the same feed and round restrictions that the final single debit uses.
  if(total>1)consumeAmmunition(data,{count:total});
  return {groups,total};
}

export function magazineFeeds(data) {
  const feeds=[{id:"",ammunition:data.ammunition,...(data.burstRanges?.length?{burstRanges:data.burstRanges}:{}),rounds:data.rounds,roundSelector:data.roundSelector},...(data.magazines??[])];
  const ids=new Set();
  for(const feed of feeds) {
    if(typeof feed.id!=="string"||ids.has(feed.id))throw new Error("Magazine identifiers must be unique.");
    ids.add(feed.id);
    finite(feed.ammunition.max,"Magazine capacity",{min:0,integer:true});
    finite(feed.ammunition.value,"Loaded rounds",{min:0,max:feed.ammunition.max,integer:true});
  }
  return feeds;
}

export function ammunitionSupply(data) {
  const feeds=magazineFeeds(data),selected=feeds.find(feed=>feed.id===(data.selectedMagazine??""));
  if(!selected)throw new Error("The selected magazine is missing.");
  const order=data.magazineOrder??[];
  if(new Set(order).size!==order.length||order.some(id=>!feeds.some(feed=>feed.id===id)))throw new Error("The programmed magazine order is invalid.");
  const priority=[...order.map(id=>feeds.find(feed=>feed.id===id)),...feeds.filter(feed=>!order.includes(feed.id))];
  return selected.ammunition.value?selected:priority.find(feed=>feed.ammunition.value)||selected;
}

// The round the next shot takes from the feed in use (Compendium 1990 p. 84): {key, index}, or null when the
// feed holds only the weapon's own kind. `wanted` is the firer's choice, which needs that feed's round selector.
export const roundInUse=(data,wanted="")=>nextRound(data,ammunitionSupply(data),wanted);

// The weapon as it fires its next shot, and that round's key ("" for a feed of its own kind). A weapon that lists
// no rounds is returned as it is.
export function firingRound(data,wanted="",live=()=>data) {
  if(!wanted&&!data.rounds?.length&&!data.magazines?.some(feed=>feed.rounds?.length))return {data,round:""};
  const round=roundInUse(data,wanted);
  return {data:firedData(data,round?.key,live),round:round?.key??""};
}

// `round`: the firer's choice of round, for a feed with a round selector.
export function consumeAmmunition(data,{round="",count=1}={}) {
  const selected=ammunitionSupply(data);
  if(!selected.ammunition.value)throw new Error(data.disposable?"Replace the spent launcher before firing again.":"All magazines are empty.");
  finite(count,"Rounds to spend",{min:1,max:selected.ammunition.value,integer:true});
  // Only a variable pod spends several rounds together. Its feed holds plain rockets only.
  if(count>1&&(count!==declaredRounds(data,count)||selected.rounds?.length||round))throw new Error("A salvo requires a variable pod with plain rockets.");
  // A feed that lists its rounds loses the one fired; other feeds keep their records untouched.
  // Once only the weapon's own kind is left, the list is empty.
  const shifted=selected.burstRanges?.length?{burstRanges:selected.burstRanges.slice(count)}:{};
  const taken=nextRound(data,selected,round),own=taken?withoutRound(data,selected,taken.index):null;
  return {
    ammunition:{...data.ammunition,value:data.ammunition.value-(selected.id===""?count:0)},
    magazines:(data.magazines??[]).map(feed=>({...feed,ammunition:{...feed.ammunition,value:feed.ammunition.value-(feed.id===selected.id?count:0)},...(feed.id===selected.id?shifted:{}),...(own&&feed.id===selected.id?{rounds:own}:{})})),
    selectedMagazine:selected.id,
    ...(selected.id===""?shifted:{}),
    ...(own&&selected.id===""?{rounds:own}:{})
  };
}

// Classic p. 57: a weapon on automatic fires one magazine until it is empty,
// then moves to the feed programmed before combat, so its feed cannot be
// hand-picked during an encounter. Taking it off automatic (p. 31) restores
// the selector.
export function selectMagazine(data,id,{encounterActive=false}={}) {
  const feeds=magazineFeeds(data),selected=feeds.find(feed=>feed.id===id);
  if(!selected)throw new Error("Choose an installed magazine.");
  const current=feeds.find(feed=>feed.id===(data.selectedMagazine??""));
  if(!current)throw new Error("The selected magazine is missing.");
  if(encounterActive&&data.automatic&&id!==current.id)throw new Error("A weapon on automatic keeps its programmed magazine order; take it off automatic to choose a feed.");
  if(id!==current.id&&current.ammunition.value&&!data.magazineSwitch)throw new Error("Install a magazine selector to change a nonempty feed.");
  return id;
}

export function extraMagazine(data,id) {
  if(data.kind==="laser"||data.disposable||data.rocketMagazine)throw new Error("This weapon cannot use an extra ammunition magazine.");
  finite(data.ammunition.max,"Magazine capacity",{min:1,integer:true});
  if(!id||magazineFeeds(data).some(feed=>feed.id===id))throw new Error("Choose a new magazine identifier.");
  return {id,ammunition:{value:0,max:data.ammunition.max},...(data.kind==="grenadeLauncher"?{grenadeRounds:[]}:{})};
}
