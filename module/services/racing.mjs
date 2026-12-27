// SPDX-License-Identifier: GPL-3.0-only
// Pit crews and pit stops (issue #28; Dueltrack 1986 pp. 29-30). A crew is hired between encounters and kept on the
// vehicle's service record. A pit stop is taken in an encounter by a stopped vehicle: every die is rolled first, the
// vehicle is read again, and the fuel, the new tires, the payment, the service record and the time the stop takes
// are one update through the funds ledger, read back before anything is reported.
import {finite,choice} from "../rules/validation.mjs";
import {RACING_SOURCE,pitCrewCost,pitCrewOf,pitSecondsLeft,pitStopPlan,pitStopSeconds} from "../rules/racing.mjs";
import {requireAllowedSource} from "../rules/publications.mjs";
import {assertRefitRequester} from "../rules/refit-access.mjs";
import {gasEngineOf} from "../rules/gasoline.mjs";
import {usableTanks,refuel} from "../rules/fuel-supply.mjs";
import {chancesWithout} from "../rules/tire-fire.mjs";
import {fundsBalance} from "../rules/funds-ledger.mjs";
import {applyFundsTransaction} from "./funds.mjs";
import {itemPatch} from "./person-update.mjs";
import {worldPublications} from "./publications.mjs";
import {assertSupportedRecord} from "./rule-admission.mjs";

const MOST_CREW=20;
const SKILL_NAMES=["no Mechanic bonus","Mechanic +1","Mechanic +2","Mechanic +3"];
const serviceOf=actor=>{const service=foundry.utils.deepClone(actor.system.service??{minutes:0,log:[],salvaged:[]});service.log??=[];return service;};
const plural=(count,word)=>`${count} ${word}${count===1?"":"s"}`;

// Hiring pit crew for an event, or letting the crew go (p. 30). Between encounters.
export async function pitCrewAction(actor,payload,state,user) {
  if(actor?.type!=="vehicle")throw new Error("A pit crew is hired for a vehicle.");
  assertSupportedRecord(actor);assertRefitRequester(actor,user);
  if(!actor.system.initialized)throw new Error("Build the vehicle before hiring its pit crew.");
  if(state.active)throw new Error("Hire or dismiss a pit crew between encounters.");
  const operation=choice(payload.operation,["hire","dismiss"],"pit crew operation"),crew=pitCrewOf(actor.system.service),service=serviceOf(actor);
  // A crew already aboard can always be let go, even after its publication is hidden.
  if(operation==="hire")requireAllowedSource("A pit crew",{publication:RACING_SOURCE.publication,page:30},worldPublications());
  if(operation==="dismiss") {
    if(!crew.length)throw new Error("This vehicle has no pit crew.");
    service.pitCrew=[];service.log.push({operation:"dismissPitCrew",target:plural(crew.length,"pit crew member"),cost:0,minutes:0,success:true});
    const result=await applyFundsTransaction(actor,{delta:0,kind:"service-pitCrew",label:"pit crew dismissed"},{"system.service":service});
    if(result?.cancelled||pitCrewOf(actor.system.service).length)throw new Error(`${actor.name}: dismissing the pit crew was not confirmed saved.`);
    return `${actor.name}: the pit crew (${crew.length}) is dismissed.`;
  }
  const count=finite(Number(payload.count),"Crew members",{min:1,max:MOST_CREW,integer:true}),mechanic=finite(Number(payload.mechanic??0),"Mechanic bonus",{min:0,max:3,integer:true});
  if(crew.length+count>MOST_CREW)throw new Error(`A vehicle's pit crew is at most ${MOST_CREW} strong.`);
  const cost=pitCrewCost(mechanic,count),label=`${plural(count,"pit crew member")}, ${SKILL_NAMES[mechanic]}`;
  service.pitCrew=[...crew,...Array.from({length:count},()=>mechanic)].map(bonus=>({mechanic:bonus}));
  service.log.push({operation:"hirePitCrew",target:label,cost,minutes:0,success:true});
  const result=await applyFundsTransaction(actor,{delta:-cost,kind:"service-pitCrew",label,insufficient:`Hiring ${label} for one event requires $${cost} from the vehicle's service funds.`},{"system.service":service});
  if(result?.cancelled||pitCrewOf(actor.system.service).length!==crew.length+count)throw new Error(`${actor.name}: hiring the pit crew was not confirmed saved; check its crew and funds before trying again.`);
  return `${actor.name}: hired ${label} for one event, $${cost}. The crew is now ${crew.length+count} strong.`;
}

// Why a vehicle cannot change speed just now, or "": its pit crew is still at work.
export function pitRefusal(actor,state) {
  const left=pitSecondsLeft(actor.system.turnState?.pit,{encounter:state.id,turn:state.turn});
  return left?`The pit crew is still working: ${plural(left,"more turn")} before this vehicle can move.`:"";
}

// A pit stop (p. 29). `payload.fuel`: "fill", a number of gallons, or nothing; `payload.tires`: tire positions.
// `deps`: roll, designFor and refresh (the handling refresh) from the dispatcher.
export async function pitStop(actor,payload,state,user,{roll,designFor,refresh}) {
  if(actor?.type!=="vehicle")throw new Error("A pit stop is taken by a vehicle.");
  assertSupportedRecord(actor);assertRefitRequester(actor,user);
  requireAllowedSource("A pit stop",RACING_SOURCE,worldPublications());
  const picked=Array.isArray(payload.tires)?payload.tires:payload.tires===undefined||payload.tires===null||payload.tires===""?[]:String(payload.tires).split(",");
  if(picked.some(value=>value===null||value===undefined||String(value).trim()===""))throw new Error("Choose tire positions by number.");
  const wantsFuel=payload.fuel!==undefined&&payload.fuel!==null&&payload.fuel!==""&&payload.fuel!=="none";
  const read=()=>{
    if(actor.system.speed!==0)throw new Error("Stop in the pit before the crew can work.");
    if(actor.system.turnState?.airborne!=null)throw new Error("A vehicle in flight cannot take a pit stop.");
    const waiting=pitRefusal(actor,state);if(waiting)throw new Error(waiting);
    const crew=pitCrewOf(actor.system.service),tires=foundry.utils.deepClone(actor.system.tires),stats=designFor(actor);
    const positions=[...new Set(picked.map(value=>finite(Number(value),"Tire position",{min:0,max:tires.length-1,integer:true})))].sort((a,b)=>a-b);
    for(const index of positions)if(tires[index].wheelLost)throw new Error(`${tires[index].label}: its wheel is gone; a pit crew cannot fit a tire there.`);
    let fuel=null;
    if(wantsFuel) {
      if(!gasEngineOf(actor.items.contents))throw new Error("Only a combustion-engined vehicle takes on fuel in the pit.");
      const tanks=usableTanks(actor.items.contents);
      if(!tanks.length)throw new Error("This vehicle has no usable fuel tank.");
      fuel=refuel(tanks,payload.fuel==="fill"?null:finite(Number(payload.fuel),"Gallons",{min:0.01}));
    }
    const plan=pitStopPlan({gallons:fuel?.gallons??0,tires:positions.length,crew});
    const cost=Math.round(((fuel?.cost??0)+positions.reduce((sum,index)=>sum+stats.wheelProfiles[index].cost,0))*100)/100;
    return {crew,tires,stats,positions,fuel,plan,cost,facts:JSON.stringify([actor.system.tires,usableTanks(actor.items.contents),crew,actor.system.turnState?.pit??null,stats.wheelProfiles])};
  };
  const first=read();
  if(fundsBalance(actor.system.service)<first.cost)throw new Error(`This pit stop's fuel and tires require $${first.cost} from the vehicle's service funds.`);
  // Roll first: one die for each task.
  const dice=[];for(let i=0;i<first.plan.tasks.length;i++)dice.push((await roll("1d6")).total);
  const now=read();
  if(now.facts!==first.facts)throw new Error(`${actor.name}: its tires, fuel or crew changed while the pit stop's dice were rolled; nothing was applied.`);
  const timed=pitStopSeconds(now.plan.tasks,dice),until=state.turn+timed.seconds;
  for(const index of now.positions)Object.assign(now.tires[index],{value:now.stats.wheelProfiles[index].dp,max:now.stats.wheelProfiles[index].dp,missing:false,burning:false});
  const names=now.positions.map(index=>now.tires[index].label),work=[...(now.fuel?[`${now.fuel.gallons} gallons of fuel`]:[]),...(names.length?[`new tires: ${names.join(", ")}`]:[])].join("; ");
  const service=serviceOf(actor);
  service.log.push({operation:"pitStop",target:work,cost:now.cost,seconds:timed.seconds,dice,crew:now.crew.length,minutes:0,success:true});
  const effects={"system.service":service,"system.turnState.pit":{encounter:state.id,until,seconds:timed.seconds},...(now.positions.length?{"system.tires":now.tires,...chancesWithout(actor.system,now.positions)}:{}),...(now.fuel?{items:now.fuel.changes.map(change=>itemPatch(actor.items.get(change.id),{"system.gas.fuel":change.fuel}))}:{})};
  const result=await applyFundsTransaction(actor,{delta:-now.cost,kind:"service-pitStop",label:work,insufficient:`This pit stop's fuel and tires require $${now.cost} from the vehicle's service funds.`},effects);
  const pit=actor.system.turnState?.pit;
  if(result?.cancelled||pit?.encounter!==state.id||pit.until!==until||now.positions.some(index=>actor.system.tires[index].value!==now.stats.wheelProfiles[index].dp||actor.system.tires[index].missing)||(now.fuel?.changes??[]).some(change=>actor.items.get(change.id)?.system.gas?.fuel!==change.fuel))
    throw new Error(`${actor.name}: the pit stop was not confirmed saved; check its tires, fuel and funds before trying again.`);
  // New tires change the handling class.
  if(now.positions.length)await refresh?.(actor);
  const tasks=timed.tasks.map(task=>`${task.kind==="refuel"?"refuelling":"a tire"} ${task.seconds} s, 1d6 ${task.die}${task.bonus?` + ${task.bonus}`:""}${task.saved?`, ${task.saved} s saved`:""}`).join("; ");
  return `${actor.name}: pit stop, ${work}, $${now.cost}. ${plural(now.crew.length,"crew member")}${now.plan.together?" working at once":`, short of the ${now.plan.crewNeeded} needed to work at once, so one task after another`}: ${tasks}. The stop takes ${plural(timed.seconds,"second")}; the vehicle can move again in turn ${until}.`;
}
