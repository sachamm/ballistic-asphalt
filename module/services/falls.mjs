// SPDX-License-Identifier: GPL-3.0-only
// GM-resolved wheels-down falls (Classic 2014 pp. 15-16; Sacha's decisions of
// 2026-12-23, issue #209). The GM records the fall when the vehicle leaves
// support; once the fall table's impact phase arrives, the GM resolves the
// impact. The damage roll and the random remainder picks are made, the split
// is worked out (module/rules/falls.mjs), and the tire and underbody damage is
// queued as hits for phase end, like other damage. The encounter save that
// queues them also records the fall's id, so resolving again never queues a
// fall twice; the vehicle's fall record is then removed.
import {fallImpactDue,fallRemainderCount,fallStartRecord,fallTireSplit,readFalling} from "../rules/falls.mjs";
import {readAirborne} from "../rules/airborne.mjs";
import {finite} from "../rules/validation.mjs";
import {sameFacts} from "./component-hits.mjs";
import {gmNotice,failureText} from "./gm-notice.mjs";

const KEPT_FALLS=50;
const recordOf=actor=>actor.system.turnState?.falling??null;

// One write, read back: the fall record is saved as requested or the command fails.
async function writeFalling(actor,value,message) {
  let error=null;
  try{await actor.update({"system.turnState.falling":value});}catch(caught){error=caught;}
  if(sameFacts(recordOf(actor),value===null?null:JSON.parse(JSON.stringify(value))))return;
  if(error)gmNotice(`${actor.name}: ${message} (${failureText(error)}).`);
  throw new Error(error?`${message} (the GM has the reason)`:message);
}

// Read-only admission for a fall start.
export function planFallStart(actor,payload,state) {
  if(readFalling(recordOf(actor)))throw new Error("A fall is already recorded for this vehicle; resolve its impact first.");
  if(readAirborne(actor.system.turnState?.airborne))throw new Error("This vehicle is in a jump flight; resolve the jump landing first.");
  const heightInches=finite(Number(payload.height),"Fall height",{min:0});
  return fallStartRecord({heightInches,speed:actor.system.speed,at:{turn:state.turn,phase:state.phase},id:foundry.utils.randomID()});
}

export async function recordFallStart(actor,payload,state) {
  const record=planFallStart(actor,payload,state);
  await writeFalling(actor,record,"The fall was not saved; nothing is recorded. Try again.");
  return `${actor.name}: falls ${record.heightInches}" (${record.damage} on impact), landing in turn ${record.landing.turn}, phase ${record.landing.phase}; the GM resolves the impact from turn ${record.impactAt.turn}, phase ${record.impactAt.phase}.`;
}

// Read-only admission for the impact.
export function planFallImpact(actor,payload,state) {
  const record=readFalling(recordOf(actor));
  if(!record)throw new Error("No fall is recorded for this vehicle; record the fall when it leaves support.");
  if(payload.fall!==undefined&&payload.fall!==null&&payload.fall!==record.id)throw new Error("This impact request is for a fall that has already been resolved or replaced; refresh the sheet.");
  if(!fallImpactDue(record,state))throw new Error(`The vehicle is still falling: it lands in turn ${record.landing.turn}, phase ${record.landing.phase}, and the impact is resolved from turn ${record.impactAt.turn}, phase ${record.impactAt.phase}.`);
  return record;
}

// deps: roll, pick (a random index below its length), saveEncounter, encounter (the saved encounter), travelHeading.
export async function resolveFallImpact(actor,payload,state,deps) {
  const record=planFallImpact(actor,payload,state),lines=[];
  const queued=(deps.encounter().falls??[]).includes(record.id);
  if(!queued) {
    const tires=JSON.parse(JSON.stringify(actor.system.tires)),solid=actor.system.design?.tire==="solid";
    const rolled=await deps.roll(record.damage),total=Math.max(0,rolled.total);
    lines.push(`${actor.name}: ${record.heightInches}" fall impact, ${record.damage} [${rolled.dice.join(", ")}] = ${total}${total!==rolled.total?` (${rolled.total}, no damage below 0)`:""}`);
    // One point each to tires chosen at random, without repeats.
    const left=[...Array(solid?0:tires.filter(tire=>!tire.missing&&!tire.wheelLost&&tire.value>0).length).keys()],picks=[],pickRolls=[];
    for(let point=fallRemainderCount({total,tires,solid});point>0;point--){const index=await deps.pick(left.length);pickRolls.push(index+1);picks.push(left.splice(index,1)[0]);}
    const split=fallTireSplit({total,tires,solid,picks});
    if(split.exempt)lines.push("solid tires: no damage from a wheels-down fall");
    for(const entry of split.tires)lines.push(`${tires[entry.index].label??`Tire ${entry.index+1}`}: ${entry.share}${entry.excess?` (${entry.damage} to the tire, ${entry.excess} on to the underbody)`:""}`);
    if(pickRolls.length)lines.push(`remainder tires picked (1dN among those left) ${pickRolls.join(", ")}`);
    if(!split.exempt&&!split.tires.length)lines.push("no tires left: all to the underbody");
    const hit={actorUuid:actor.uuid,dice:rolled.dice,controlAmount:0,travelHeading:deps.travelHeading,cause:"fall",fall:record.id};
    const hits=[...split.tires.filter(entry=>entry.damage>0).map(entry=>({...hit,tire:entry.index,amount:entry.damage})),...(split.underbody>0?[{...hit,side:"underbody",amount:split.underbody}]:[])];
    if(split.underbody>0)lines.push(`underbody ${split.underbody}`);
    // The hits and the fall's id are saved together; the id read back confirms both.
    state.pending.push(...hits);state.falls=[...(state.falls??[]),record.id].slice(-KEPT_FALLS);
    let error=null;
    try{await deps.saveEncounter(state);}catch(caught){error=caught;}
    if(!(deps.encounter().falls??[]).includes(record.id)) {
      state.pending.splice(0,Infinity,...state.pending.filter(entry=>!hits.includes(entry)));state.falls=state.falls.filter(id=>id!==record.id);
      if(error)gmNotice(`${actor.name}: the fall damage could not be queued (${failureText(error)}).`);
      throw new Error(`The fall damage was not queued${error?" (the GM has the reason)":""}; nothing was applied and the fall stays recorded. Resolve the impact again.`);
    }
    lines.push(hits.length?"queued for phase end":"nothing to apply");
  } else lines.push(`${actor.name}: this fall's impact was already queued; only its record remains to be cleared`);
  await writeFalling(actor,null,`${lines.join("; ")}. The fall record could not be removed; resolve the impact again to remove it (its damage is not queued twice)`);
  return `${lines.join("; ")}.`;
}
