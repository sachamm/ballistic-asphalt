// SPDX-License-Identifier: GPL-3.0-only
// A vehicle falling wheels down (Classic 2014 pp. 15-16; Sacha's decisions of
// 2026-12-23, issue #209). The fall table gives the timing and the damage
// dice; how the damage is placed was settled by Sacha:
// - it is divided equally among the tires still on the vehicle (destroyed or
//   missing tires take no share), with any remainder one point each to tires
//   chosen at random;
// - points beyond a tire's remaining DP carry on to the underbody, and with no
//   tires left the whole amount goes to the underbody;
// - solid tires are exempt: a vehicle on solid tires takes no damage at all;
// - the collision damage modifier does not apply.
import {fallPlan,fallProfile,FALL_HEIGHT_REFUSAL} from "./jumping.mjs";
import {phaseStamp} from "./hazards.mjs";
import {CLASSIC_RULESET,isDeluxeRuleset} from "./ruleset.mjs";
import {finite} from "./validation.mjs";

// The floor at the landing height belongs to the arriving counter. On a tie keep its
// own level if possible, otherwise use scene order. Below every floor there is no transfer.
export function landingLevel(floors,elevation,current) {
  let result=current,best=-Infinity;
  for(const [id,bottom] of floors) {
    if(!Number.isFinite(bottom)||bottom>elevation||bottom<best)continue;
    if(bottom>best||id===current){result=id;best=bottom;}
  }
  return result;
}

// A pedestrian checks for a roof before moving. Use the same ground and level
// for that check and for the eventual counter update. Negative drops are rises.
export function landingDestination(floors,from,current,drop) {
  const ground=Math.round((from-drop)*1e6)/1e6;
  const lowest=floors.size?Math.min(...floors.values()):0;
  const to=drop<0||from<lowest?ground:Math.max(ground,lowest);
  return {ground,to,level:landingLevel(floors,to,current)};
}

const plainObject=value=>Boolean(value)&&typeof value==="object"&&!Array.isArray(value);
// The fall-table row for a height (the next printed row up to 4 inches, the
// scaled formulas above that), refusing heights of 0 or less or over the limit.
export function fallRow(heightInches,{ruleset=CLASSIC_RULESET}={}) {
  try{return fallProfile(heightInches,{ruleset});}
  catch{throw new RangeError(FALL_HEIGHT_REFUSAL);}
}

// The tires that share the damage: still on the vehicle and not destroyed.
export const fallShares=(tires,solid)=>solid===true?[]:tires.map((tire,index)=>({tire,index})).filter(({tire,index})=>!solid?.[index]&&!tire.missing&&!tire.wheelLost&&tire.value>0);

// How many remainder points need a random tire: 0 when the damage divides
// evenly, the vehicle is on solid tires or no tire is left.
export function fallRemainderCount({total,tires,solid=false}) {
  finite(total,"Fall damage",{min:0,integer:true});
  const count=fallShares(tires,solid).length;
  return solid===true||!count?0:total%count;
}

// Places a wheels-down fall's damage. `picks` are the positions (among the
// sharing tires, in tire order) that take a remainder point: distinct, one
// per remainder point. Returns each sharing tire's share, the damage its DP
// takes and the excess, and the underbody's total.
export function fallTireSplit({total,tires,solid=false,picks=[]}) {
  finite(total,"Fall damage",{min:0,integer:true});
  if(!Array.isArray(tires))throw new TypeError("Tires must be a list.");
  if(solid===true||Array.isArray(solid)&&solid.length&&solid.every(Boolean))return {exempt:true,tires:[],underbody:0};
  const shares=fallShares(tires,solid);
  if(!shares.length)return {exempt:false,tires:[],underbody:total};
  const remainder=total%shares.length,base=Math.floor(total/shares.length);
  if(!Array.isArray(picks)||picks.length!==remainder||new Set(picks).size!==picks.length||!picks.every(pick=>Number.isInteger(pick)&&pick>=0&&pick<shares.length))
    throw new RangeError(`The remainder needs ${remainder} distinct tire picks.`);
  const placed=shares.map(({tire,index},position)=>{
    const share=base+(picks.includes(position)?1:0),damage=Math.min(share,tire.value);
    return {index,share,damage,excess:share-damage};
  });
  return {exempt:false,tires:placed,underbody:placed.reduce((sum,entry)=>sum+entry.excess,0)};
}

const DROP_KINDS=["front","rear","side"],DROP_SIDES=["left","right"];
// Admits a saved drop: {kind:"front"|"rear"} or {kind:"side", side, controlled}.
export function readDrop(value) {
  const invalid=()=>new Error("The saved edge drop is unsupported; the GM reviews this vehicle's turn state.");
  if(!value||typeof value!=="object"||Array.isArray(value)||!DROP_KINDS.includes(value.kind))throw invalid();
  if(value.kind!=="side"){if(Object.keys(value).length!==1)throw invalid();return {kind:value.kind};}
  if(!DROP_SIDES.includes(value.side)||typeof value.controlled!=="boolean"||Object.keys(value).length!==3)throw invalid();
  return {kind:"side",side:value.side,controlled:value.controlled};
}

// A new fall record: the vehicle leaves support now, at `speed`, from
// `heightInches`. Timing is the fall table's (impact assessed at the start of
// the first movement phase at or after landing). `drop` is the side or end
// drop over a scene edge that starts it (module/rules/edge-drops.mjs).
// `edges` are the ids of the edge Walls it went over, if any.
export function fallStartRecord({heightInches,speed,at,id,drop,edges,ruleset=at?.rules?.ruleset??CLASSIC_RULESET}) {
  const row=fallRow(heightInches,{ruleset});
  const maxSpeed=isDeluxeRuleset(ruleset)?400:300;
  const plan=fallPlan({heightInches,speed:Math.abs(finite(speed,"Speed",{min:-maxSpeed,max:maxSpeed})),departure:at,ruleset});
  if(typeof id!=="string"||!id)throw new TypeError("Fall id");
  if(edges!=null&&(!Array.isArray(edges)||!edges.length||!edges.every(edge=>typeof edge==="string"&&edge)))throw new TypeError("Fall edges");
  return {kind:"fall",id,heightInches,speed:plan.speed,damage:row.damage,departure:{turn:at.turn,phase:at.phase},landing:plan.landing,impactAt:plan.impactAssessment,...(drop!=null?{drop:readDrop(drop)}:{}),...(edges!=null?{edges:[...edges]}:{})};
}

// Admits a saved fall record (null when none). A record whose timing does not
// match its height and speed is refused rather than guessed at.
export function readFalling(value,{ruleset=CLASSIC_RULESET}={}) {
  if(value===undefined||value===null)return null;
  const invalid=()=>new Error("The saved fall record is unsupported; the GM reviews this vehicle's turn state before resolving the fall.");
  if(!plainObject(value)||value.kind!=="fall")throw invalid();
  let expected;
  try{expected=fallStartRecord({heightInches:value.heightInches,speed:value.speed,at:value.departure??{},id:value.id,drop:value.drop,edges:value.edges,ruleset});}
  catch{throw invalid();}
  if(JSON.stringify(expected)!==JSON.stringify({kind:value.kind,id:value.id,heightInches:value.heightInches,speed:value.speed,damage:value.damage,departure:value.departure,landing:value.landing,impactAt:value.impactAt,...(expected.drop?{drop:expected.drop}:{}),...(expected.edges?{edges:expected.edges}:{})}))throw invalid();
  return expected;
}

// Whether the impact can be assessed at `now` ({turn, phase}). The impact phase was worked out for the speed the fall
// began at; a vehicle a hit in the air left at another speed may be due to move sooner, and it does not move after
// its landing phase until the impact is resolved, so its impact can be assessed from the landing phase.
export const fallImpactDue=(record,now,speed=record.speed,{ruleset=now?.rules?.ruleset??CLASSIC_RULESET}={})=>phaseStamp(now,ruleset)>=phaseStamp(Math.abs(speed)===Math.abs(record.speed)?record.impactAt:record.landing,ruleset);

// Movement while falling (Classic p. 16): the vehicle goes straight on at its
// original speed, and lands at the start of its move in the impact phase, so
// from then on it does not move until the GM has resolved the impact.
// `stamp` is the current phase stamp.
export function requireFallMovement(record,{kind,stamp,ruleset=CLASSIC_RULESET}) {
  requireStillFalling(record,stamp,{ruleset});
  if(kind!=="straight")throw new Error("A falling vehicle cannot maneuver; it continues straight until it lands.");
}
// It lands in the phase the table gives, whatever speed a hit on the way down left it (Sacha's ruling of 2026-12-25):
// at its original speed no phase between the landing and the impact phase has movement, so this is the same check.
export function requireStillFalling(record,stamp,{ruleset=CLASSIC_RULESET}={}) {
  if(stamp>=phaseStamp(record.landing,ruleset))throw new Error("The fall is over; the GM must resolve the impact before this vehicle moves again.");
}
