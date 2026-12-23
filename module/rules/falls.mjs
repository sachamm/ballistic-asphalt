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
import {fallPlan,fallProfile} from "./jumping.mjs";
import {phaseStamp} from "./hazards.mjs";
import {finite} from "./validation.mjs";

const plainObject=value=>Boolean(value)&&typeof value==="object"&&!Array.isArray(value);
const OUTSIDE_TABLE="Fall heights must be one of the 16 printed rows, 0.25 to 4 inches in quarter-inch steps; the GM resolves any other fall.";

// The fall-table row for a height, refusing heights outside the 16 rows.
export function fallRow(heightInches) {
  try{return fallProfile(heightInches);}
  catch{throw new RangeError(OUTSIDE_TABLE);}
}

// The tires that share the damage: still on the vehicle and not destroyed.
const sharing=tires=>tires.map((tire,index)=>({tire,index})).filter(({tire})=>!tire.missing&&!tire.wheelLost&&tire.value>0);

// How many remainder points need a random tire: 0 when the damage divides
// evenly, the vehicle is on solid tires or no tire is left.
export function fallRemainderCount({total,tires,solid=false}) {
  finite(total,"Fall damage",{min:0,integer:true});
  const count=sharing(tires).length;
  return solid||!count?0:total%count;
}

// Places a wheels-down fall's damage. `picks` are the positions (among the
// sharing tires, in tire order) that take a remainder point: distinct, one
// per remainder point. Returns each sharing tire's share, the damage its DP
// takes and the excess, and the underbody's total.
export function fallTireSplit({total,tires,solid=false,picks=[]}) {
  finite(total,"Fall damage",{min:0,integer:true});
  if(!Array.isArray(tires))throw new TypeError("Tires must be a list.");
  if(solid)return {exempt:true,tires:[],underbody:0};
  const shares=sharing(tires);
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
export function fallStartRecord({heightInches,speed,at,id,drop}) {
  const row=fallRow(heightInches);
  const plan=fallPlan({heightInches,speed:Math.abs(finite(speed,"Speed",{min:-300,max:300})),departure:at});
  if(typeof id!=="string"||!id)throw new TypeError("Fall id");
  return {kind:"fall",id,heightInches,speed:plan.speed,damage:row.damage,departure:{turn:at.turn,phase:at.phase},landing:plan.landing,impactAt:plan.impactAssessment,...(drop!=null?{drop:readDrop(drop)}:{})};
}

// Admits a saved fall record (null when none). A record whose timing does not
// match its height and speed is refused rather than guessed at.
export function readFalling(value) {
  if(value===undefined||value===null)return null;
  const invalid=()=>new Error("The saved fall record is unsupported; the GM reviews this vehicle's turn state before resolving the fall.");
  if(!plainObject(value)||value.kind!=="fall")throw invalid();
  let expected;
  try{expected=fallStartRecord({heightInches:value.heightInches,speed:value.speed,at:value.departure??{},id:value.id,drop:value.drop});}
  catch{throw invalid();}
  if(JSON.stringify(expected)!==JSON.stringify({kind:value.kind,id:value.id,heightInches:value.heightInches,speed:value.speed,damage:value.damage,departure:value.departure,landing:value.landing,impactAt:value.impactAt,...(value.drop!=null?{drop:value.drop}:{})}))throw invalid();
  return expected;
}

// Whether the impact can be assessed at `now` ({turn, phase}).
export const fallImpactDue=(record,now)=>phaseStamp(now)>=phaseStamp(record.impactAt);
