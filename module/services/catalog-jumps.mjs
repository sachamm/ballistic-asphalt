// SPDX-License-Identifier: GPL-3.0-only
// Jumps and falls under the optional rule set from Uncle Albert's Catalog From Hell (1992), pp. 150-154 (#37; Sacha,
// 2026-12-25: "make it an optional rule set"). Classic's jump (module/services/jumping.mjs) and fall
// (module/services/falls.mjs) stay the default: these apply only while the GM's world setting is on and the world
// allows the publication. A jump or fall keeps the rules it began under, so one in the air when the setting changes
// finishes as it began. A fall under these rules is saved as a flight with no climb (catalogFall), so it moves,
// meets things and lands as a jump does.
// Takeoff is one write: the flight record and the speed the ramp leaves the vehicle. The landing follows a fall's
// impact (module/services/falls.mjs): its dice are rolled, its damage is queued for phase end and its id is saved
// with the encounter, then one vehicle write applies the control roll's outcome and removes the record. Resolving
// again finds the id and only finishes that write.
import {CATALOG_FLIGHT,flightRuleSet} from "../rules/catalog-flight.mjs";
import {CATALOG_LANDING_SLOPES,MAX_JUMP_DROP,airDifficulty,catalogFall,catalogLanding,catalogLandingDue,catalogTakeoff,isCatalogFall,isCatalogFlight} from "../rules/catalog-airborne.mjs";
import {readAirborne} from "../rules/airborne.mjs";
import {readFalling} from "../rules/falls.mjs";
import {readEdgeWheels} from "../rules/edges.mjs";
import {damageModifier,ramDice} from "../rules/collision.mjs";
import {frameDamage} from "../rules/body-options.mjs";
import {heavyShocksFitted} from "../rules/heavy-shocks.mjs";
import {PUBLICATIONS} from "../rules/publications.mjs";
import {vehicleFamily} from "../rules/vehicles.mjs";
import {phaseStamp} from "../rules/hazards.mjs";
import {choice,finite} from "../rules/validation.mjs";
import {confirmedWrite} from "./evening-out.mjs";
import {sameFacts} from "./component-hits.mjs";
import {gmNotice,failureText} from "./gm-notice.mjs";
import {lowerCounter} from "./falls.mjs";
import {takeoffAngle} from "./jumping.mjs";
import {worldPublications} from "./publications.mjs";
import {isDeluxeRuleset} from "../rules/ruleset.mjs";
import {activeRuleset,worldRuleset} from "./ruleset.mjs";

const ID="ballistic-asphalt",KEY="catalogJumps",KEPT=50,BOOK=PUBLICATIONS[CATALOG_FLIGHT].label;
const inches=value=>`${Math.round(value*1000)/1000}"`;
const diceText=({count,modifier})=>count?`${count}d6${modifier>0?`+${modifier}`:modifier||""}`:null;
const rollText=(formula,rolled)=>`${formula} [${rolled.dice.join(", ")}] = ${rolled.total}`;

// The GM's switch. It is listed in the settings only while the world allows the book, so it is registered again
// whenever that changes (`config` is read when the settings window opens).
export function registerCatalogJumps(onChange) {
  game.settings.register(ID,KEY,{
    name:`Jumps and falls from ${BOOK} (optional rule)`,
    hint:`When on, jumps, falls and drops over an edge follow ${BOOK}, pp. 150-154. A ramp costs speed and gives a climb; a vehicle in the air rises and falls phase by phase; the landing's damage and hazard come from how fast it is coming down and how it is pitched. A vehicle goes over an edge once more than half its wheel positions are off it, with a D6 hazard for each one that goes off before that. When off, jumps use Classic's distances and falls use Classic's fall table. A jump or fall already under way finishes under the rules it began with.`,
    scope:"world",config:!isDeluxeRuleset(worldRuleset())&&worldPublications().has(CATALOG_FLIGHT),type:Boolean,default:false,onChange
  });
}
// A setting that cannot be read counts as off.
const switchedOn=()=>{try{return game.settings.get(ID,KEY)===true;}catch{return false;}};
/** The rules a jump or fall recorded now begins under. */
export const jumpRules=(state=null)=>flightRuleSet({enabled:switchedOn(),allowed:worldPublications(),ruleset:activeRuleset(state)});
export const catalogJumpsOn=(state=null)=>jumpRules(state)===CATALOG_FLIGHT;
/** The saved flight when it is a Catalog one, else null. An unreadable record throws, as everywhere. */
export const catalogFlightOf=actor=>{const record=readAirborne(actor.system.turnState?.airborne);return isCatalogFlight(record)?record:null;};
const refuseDeluxeCatalog=state=>{if(isDeluxeRuleset(activeRuleset(state)))throw new Error("Catalog From Hell jump and fall rules are not used under Original (Deluxe 1985).");};

const dropOf=payload=>payload.drop===undefined||payload.drop===null||payload.drop===""?0:finite(Number(payload.drop),"Landing ground below the takeoff",{min:-MAX_JUMP_DROP,max:MAX_JUMP_DROP});
// Read-only takeoff admission.
export function planCatalogTakeoff(actor,payload,local,state,ramp=null) {
  refuseDeluxeCatalog(state);
  if(readAirborne(actor.system.turnState?.airborne))throw new Error("This vehicle is already in flight; it cannot start another jump.");
  if(readFalling(actor.system.turnState?.falling))throw new Error("This vehicle is falling; resolve the fall impact before recording a takeoff.");
  if(local.special||local.crash)throw new Error("Resolve the pending special maneuver or crash before recording a takeoff.");
  const {angle}=takeoffAngle(payload,ramp);
  return catalogTakeoff({speed:actor.system.speed,angle,at:{turn:state.turn,phase:state.phase},drop:dropOf(payload)});
}

// Read-only admission for a fall the GM records: the vehicle leaves its support now, `payload.height` inches up.
export function planCatalogFall(actor,payload,state) {
  refuseDeluxeCatalog(state);
  if(readFalling(actor.system.turnState?.falling))throw new Error("A fall is already recorded for this vehicle; resolve its impact first.");
  if(readAirborne(actor.system.turnState?.airborne))throw new Error("This vehicle is already in the air; resolve its landing first.");
  // One with wheel positions recorded over an edge (stuck there, say) falls from that edge.
  let wheels=null;try{wheels=readEdgeWheels(actor.system.turnState?.edgeWheels);}catch{}
  return catalogFall({speed:actor.system.speed,at:{turn:state.turn,phase:state.phase},height:Number(payload.height),...(wheels?{edges:[...new Set(wheels.off.map(entry=>entry.edge))]}:{})});
}
const fallText=record=>`falls ${inches(record.drop)} under the ${BOOK} rules, coming down at the end of turn ${record.expectedLanding.turn}, phase ${record.expectedLanding.phase}, after its movement in that phase, at ${inches(record.downward)} a phase`;
/**
 * Saves a new fall: one write, read back. `record` is catalogFall's; `also` are other paths written with it.
 * Returns the saved record's text, or throws with nothing saved to act on.
 */
export async function saveCatalogFall(actor,record,counter=null,also={}) {
  const saved={...record,id:foundry.utils.randomID(),...(counter?{counter}:{})},expected=JSON.parse(JSON.stringify(saved)),readPath=path=>path.split(".").reduce((value,key)=>value?.[key],actor);
  const result=await confirmedWrite(()=>actor.update({"system.turnState.airborne":saved,...also}),()=>sameFacts(actor.system.turnState?.airborne??null,expected)&&Object.entries(also).every(([path,value])=>sameFacts(readPath(path)??null,value??null)));
  if(!result.saved) {
    if(result.error)gmNotice(`${actor.name}: the fall was not saved (${failureText(result.error)}).`);
    throw new Error(`The fall was not saved${result.error?" (the GM has the reason)":""}; the GM reviews this vehicle's flight record before it moves.`);
  }
  return fallText(saved);
}
export async function recordCatalogFall(actor,payload,state,counter=null) {
  // The record of wheel positions over an edge ends with the fall, as when the vehicle goes over by itself.
  const text=await saveCatalogFall(actor,planCatalogFall(actor,payload,state),counter,actor.system.turnState?.edgeWheels!=null?{"system.turnState.edgeWheels":null}:{});
  return `${actor.name}: ${text}. Until the GM resolves the landing it moves only straight, cannot change speed, and its weapon fire takes -2.`;
}

// One write, read back: the flight record and the speed the ramp leaves. A write that saved only part is undone.
export async function recordCatalogTakeoff(actor,payload,local,state,counter=null,ramp=null) {
  const marker=takeoffAngle(payload,ramp).ramp,before=actor.system.speed;
  const record={...planCatalogTakeoff(actor,payload,local,state,ramp),id:foundry.utils.randomID(),...(counter?{counter}:{})},expected=JSON.parse(JSON.stringify(record));
  const speed=record.speed?Math.sign(before)*record.speed:0,flying=()=>actor.system.turnState?.airborne??null;
  const result=await confirmedWrite(()=>actor.update({"system.turnState.airborne":record,"system.speed":speed}),()=>sameFacts(flying(),expected)&&actor.system.speed===speed);
  if(!result.saved) {
    const reason=result.error?` (${failureText(result.error)})`:"",untouched=()=>flying()===null&&actor.system.speed===before;
    if(untouched())throw new Error(`The takeoff was not saved; the vehicle is not in flight. Try again.${reason}`);
    try{await actor.update({"system.turnState.airborne":null,"system.speed":before});}catch{}
    if(untouched())throw new Error(`The takeoff was only partly saved and has been undone; the vehicle is not in flight. Try again.${reason}`);
    throw new Error(`The takeoff was only partly saved and could not be undone${reason}; the GM reviews this vehicle's flight record and its speed (${before} mph before the ramp) before anything moves.`);
  }
  if(result.error)console.warn("ballistic-asphalt | takeoff saved with an error",result.error);
  const {expectedLanding:landing,drop}=record,ground=drop>0?`, onto ground ${inches(drop)} below the ramp top`:drop<0?`, onto ground ${inches(-drop)} above the ramp top`:"";
  return `${actor.name}: takes off from a ${record.angle} degree ramp${marker?` (ramp marker ${marker})`:""} at ${record.launchSpeed} mph under the ${BOOK} jump rules. The ramp leaves it ${record.speed} mph and a climb of ${inches(record.climb)} a phase, pitched up ${record.angle} degrees. It comes down${ground} at the end of turn ${landing.turn}, phase ${landing.phase}, falling ${inches(record.downward)} a phase. Until the GM resolves the landing it moves only straight, cannot change speed or jump again, and its weapon fire takes -2.`;
}

// Read-only landing admission. `moved`: the vehicle has finished this phase's movement.
export function planCatalogLanding(actor,payload,state,moved) {
  refuseDeluxeCatalog(state);
  const record=catalogFlightOf(actor);
  if(!record)throw new Error(`With the ${BOOK} jump rules on, a landing is worked out from its flight: record the takeoff or the fall first.`);
  // The landing is marked done by the flight's id.
  if(typeof record.id!=="string"||!record.id)throw new Error("The saved flight record has no id; the GM reviews this vehicle's turn state before the landing is resolved.");
  if(payload.flight!==undefined&&payload.flight!==null&&payload.flight!==record.id)throw new Error("This landing request is for a flight that has already landed or been replaced; refresh the sheet.");
  const landing=record.expectedLanding;
  if(!catalogLandingDue(record,{stamp:phaseStamp(state),moved}))throw new Error(`The vehicle is still in flight: it comes down at the end of turn ${landing.turn}, phase ${landing.phase}, after its movement in that phase.`);
  const entered=payload.landingSlope===undefined||payload.landingSlope===null||payload.landingSlope===""?0:Number(payload.landingSlope);
  return {record,slope:choice(entered,CATALOG_LANDING_SLOPES,"landing slope")};
}

// The wheel positions the landing's damage is divided among (p. 150): one for each corner the tires name, so two
// tires at one corner share a position. `lost`: no tire there is left.
function wheelPositions(tires) {
  const positions=[];
  tires.forEach((tire,index)=>{
    const id=tire.corner||`tire-${index}`,left=!tire.missing&&!tire.wheelLost&&tire.value>0;
    let position=positions.find(entry=>entry.id===id);
    if(!position)positions.push(position={id,label:tire.corner||tire.label||`Tire ${index+1}`,tires:[],lost:true});
    position.tires.push(index);if(left)position.lost=false;
  });
  return positions;
}
// A wheels-down landing: equal shares to the wheel positions, each point left over to a position picked at random.
// A share goes to the tires at its position in order; what they cannot take, and a lost position's whole share,
// goes on to the underbody.
async function wheelHits(actor,total,deps,hit,lines) {
  const tires=actor.system.tires,positions=wheelPositions(tires);
  if(!positions.length){lines.push(`no wheels: ${total} to the underbody`);return total>0?[{...hit,side:"underbody",amount:total,collision:true}]:[];}
  const share=Math.floor(total/positions.length),taken=positions.map(()=>share),picked=[];
  for(let point=total-share*positions.length;point>0;point--){const index=await deps.pick(positions.length);picked.push(index+1);taken[index]++;}
  const hits=[],parts=[];let underbody=0;
  positions.forEach((position,index)=>{
    let left=taken[index];const before=left;
    for(const tire of position.tires) {
      const dealt=tires[tire].missing||tires[tire].wheelLost?0:Math.min(left,tires[tire].value);
      if(dealt>0){hits.push({...hit,tire,amount:dealt});left-=dealt;}
    }
    underbody+=left;
    parts.push(`${position.label} ${before}${position.lost&&before?" (no wheel left: to the underbody)":left?` (${left} on to the underbody)`:""}`);
  });
  lines.push(`divided among the wheel positions: ${parts.join(", ")}`);
  if(picked.length)lines.push(`odd points to positions picked at random (1d${positions.length}) ${picked.join(", ")}`);
  if(underbody>0){lines.push(`underbody ${underbody}`);hits.push({...hit,side:"underbody",amount:underbody,collision:true});}
  return hits;
}

// deps: roll, pick (a random index below its length), saveEncounter, encounter (the saved one), counter (the flight's
// counter), travelHeading, weight (the vehicle's, for the collision damage), water and askew (read where it lands),
// moved, refresh, facts (the control roll's facts) and control(seen, difficulty, roll, options) for its outcome
// without writing, replace (wraps a value that must replace the saved one whole), and landed(record): what else is
// written as it lands (the edges still under it).
export async function resolveCatalogLanding(actor,payload,state,deps) {
  const {record,slope}=planCatalogLanding(actor,payload,state,deps.moved());
  const queued=(deps.encounter().falls??[]).includes(record.id);
  let lines=[],after={},items=[];
  if(!queued) {
    await deps.refresh(actor);
    const design=actor.system.design,reverse=actor.system.speed<0,askew=deps.askew(),inAir=airDifficulty(actor.system.turnState?.airDifficulty,record);
    const plan=catalogLanding(record,{slope,cycle:vehicleFamily(design.body)==="cycle",heavyShocks:heavyShocksFitted(actor.items.contents),water:deps.water(),askew,airborne:inAir});
    // The difficulty kept from the air is used up by this landing.
    if(actor.system.turnState?.airDifficulty!=null)after["system.turnState.airDifficulty"]=null;
    const modifier=damageModifier(deps.weight()),leading=reverse?"rear":"front";
    const pitched=plan.pitch===0?"level":`${Math.abs(plan.pitch)} degrees ${plan.pitch>0?"up":"down"}`,ground=slope===0?"level ground":`ground sloping ${Math.abs(slope)} degrees ${slope>0?"up":"down"}`;
    lines.push(`${actor.name}: ${isCatalogFall(record)?`lands its ${inches(record.drop)} fall under the ${BOOK} rules`:`lands its ${BOOK} jump from a ${record.angle} degree ramp`}, falling ${inches(record.downward)} a phase, pitched ${pitched} onto ${ground} (${plan.difference} degrees apart): ${plan.on==="wheels"?"on its wheels":plan.on==="top"?`on its ${leading}, then over onto its top`:`on its ${leading}, then down onto its wheels`}`);
    // The collision's dice, changed by the vehicle's weight as in a collision with something fixed.
    const damage=async(dice,what)=>{
      const formula=diceText(dice);if(!formula){lines.push(`${what}: no damage`);return {total:0,dice:[]};}
      const rolled=await deps.roll(formula),total=Math.floor(Math.max(0,rolled.total)*modifier);
      lines.push(`${what}: ${rollText(formula,rolled)}, x${Math.round(modifier*100)/100} for its weight = ${total}`);
      return {total,dice:rolled.dice};
    };
    const landed=await damage(plan.dice,`landing collision at ${plan.collisionSpeed} mph`);
    const hit={actorUuid:actor.uuid,dice:landed.dice,controlAmount:0,travelHeading:deps.travelHeading,cause:"fall",fall:record.id};
    const hits=[];
    if(plan.on==="wheels")hits.push(...await wheelHits(actor,landed.total,deps,hit,lines));
    else {
      const amount=frameDamage(landed.total,design);
      lines.push(`${leading} ${amount}`);if(amount>0)hits.push({...hit,side:leading,amount,collision:true});
    }
    if(plan.on==="top") {
      // Onto its top: a sideswipe's damage at its speed, and control is lost on crash table 1 (p. 152).
      const speed=Math.abs(actor.system.speed),glance=await damage(ramDice(Math.ceil(speed/20)*5),`sideswipe onto its top at ${speed} mph`),amount=frameDamage(glance.total,design);
      if(amount>0)hits.push({...hit,dice:glance.dice,side:"top",amount,collision:true});
      after["system.turnState.upsideDown"]=true;lines.push(`top ${amount}`,"upside down");
    }
    const control=await deps.control(deps.facts(actor),plan.difficulty,deps.roll,plan.on==="top"?{table:1,lost:true}:{table:2});
    Object.assign(after,control.update,control.update["system.turnState.crash"]!==undefined?{"system.turnState.crash":control.crash}:{});
    const detachedCrash=control.crash?.trailerLoose?control.crash:null;
    const spill=await deps.spill?.(control.difficulty,deps.roll);
    if(spill?.changes?.length)items.push(...spill.changes);
    const parts=[askew?"D3 of it for landing askew":"",inAir?`D${inAir} of it taken in the air`:""].filter(Boolean);
    // Landing askew and keeping control, it now travels the way its counter points (p. 152): the skid or spin that
    // was carrying it another way is over. One that went onto its top has lost control.
    const straightened=askew&&plan.on!=="top"&&control.held===true&&control.update["system.turnState.crash"]===undefined&&actor.system.turnState?.crash!=null;
    if(straightened)after["system.turnState.crash"]=null;
    lines.push(`landing hazard D${plan.difficulty}${parts.length?` (${parts.join(", ")})`:""}: ${control.summary}${spill?.summary??""}`,hits.length?"damage queued for phase end":"no damage to apply");
    if(straightened)lines.push("it kept control, so it now travels the way its counter points: the skid or spin that carried it is over");
    if(plan.on==="top")lines.push("the crash goes on from its top; the GM clears the upside-down mark if the crash rights it");
    // The hits, the flight's id and what the landing changes are saved together; the id read back confirms them.
    const falls=[...(state.falls??[]),record.id].slice(-KEPT);
    state.pending.push(...hits);state.falls=falls;
    state.fallLandings=Object.fromEntries(Object.entries({...(state.fallLandings??{}),[record.id]:{after,...(items.length?{items}:{}),...(detachedCrash?{detachedCrash}:{}),lines}}).filter(([id])=>falls.includes(id)));
    let error=null;
    try{await deps.saveEncounter(state);}catch(caught){error=caught;}
    if(!(deps.encounter().falls??[]).includes(record.id)) {
      state.pending.splice(0,Infinity,...state.pending.filter(entry=>!hits.includes(entry)));state.falls=state.falls.filter(id=>id!==record.id);delete state.fallLandings[record.id];
      if(error)gmNotice(`${actor.name}: the landing damage could not be queued (${failureText(error)}).`);
      throw new Error(`The landing was not queued${error?" (the GM has the reason)":""}; nothing was applied and the vehicle is still in flight. Resolve the landing again.`);
    }
  } else {
    const kept=deps.encounter().fallLandings?.[record.id];
    after=kept?.after??{};
    items=kept?.items??[];
    lines=[`${actor.name}: this landing was already rolled and its damage queued; only its flight record remains to be cleared, with the landing as rolled${kept?.lines?.length>1?` (${kept.lines.slice(1).join("; ")})`:""}`];
  }
  // The counter comes down to the ground it lands on, as after a fall; it is put back if the landing's write fails.
  const lowered=record.drop!==0?await lowerCounter(deps.counter??null,{id:record.id,heightInches:record.drop},actor.name):null;
  after={...after,...(deps.landed?.(record)??{})};
  const expected=JSON.parse(JSON.stringify(after)),readPath=path=>path.split(".").reduce((value,key)=>value?.[key],actor);
  const update={...Object.fromEntries(Object.entries(after).map(([path,value])=>[path,path==="system.turnState.crash"&&value?deps.replace(value):value])),...(items.length?{items:items.map(change=>({...change}))}:{}),"system.turnState.airborne":null};
  const result=await confirmedWrite(()=>actor.update(update),()=>(actor.system.turnState?.airborne??null)===null&&Object.entries(expected).every(([path,value])=>sameFacts(readPath(path)??null,value??null))&&items.every(change=>actor.items.get(change._id)?.system.dropped===true));
  if(!result.saved) {
    let message=`${lines.join("; ")}. The flight record could not be removed and the landing's control result was not applied; resolve the landing again (nothing is rolled or queued twice)`;
    if(result.error)gmNotice(`${actor.name}: ${message} (${failureText(result.error)}).`);
    if(lowered)try{await lowered.undo();}catch(undone){message=`${message}. ${undone.message}`;}
    throw new Error(result.error?`${message} (the GM has the reason).`:`${message}.`);
  }
  if(lowered&&record.drop<0)lines.push(`its counter is raised from ${lowered.from} ft to ${lowered.to} ft elevation, the ground it landed on${lowered.transfer}`);
  else if(lowered)lines.push(`its counter is lowered from ${lowered.from} ft to ${lowered.to} ft elevation${lowered.short>0?`, the lowest floor of the scene; the ${isCatalogFall(record)?"fall":"jump"} ends ${lowered.short} ft lower, so the GM sets the counter's elevation if the ground there is below that floor`:""}${lowered.transfer}`);
  const detachPending=deps.encounter().fallLandings?.[record.id]?.detachedCrash??null;
  if(detachPending&&deps.detachTrailer)lines.push(...await deps.detachTrailer(actor,detachPending,deps.travelHeading));
  try{await deps.refresh(actor);}catch(caught){lines.push(`the landing is saved, but refreshing handling equipment failed (${failureText(caught)}); refresh the vehicle before play`);}
  return lines.join("; ");
}
