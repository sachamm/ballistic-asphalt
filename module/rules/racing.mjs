// SPDX-License-Identifier: GPL-3.0-only
// Racing (issue #28; Dueltrack, 1986, pp. 29-30): pit stops and pit crews, and what a race pays its finishers. Our
// readings are in docs/rules-sources.md. Pure rules.
import {choice,die,finite} from "./validation.mjs";
import {gasEngineOf} from "./gasoline.mjs";

export const RACING_SOURCE=Object.freeze({publication:"dueltrack-1986",page:29});

// ---- Pit stops (p. 29).
// Refuelling takes a second for each three gallons, rounded up, and never less than six.
export function refuelSeconds(gallons) {
  finite(gallons,"Gallons",{min:Number.EPSILON});
  return Math.max(6,Math.ceil(gallons/3-1e-9));
}
// One or two tires take 8 seconds; more take 12. Each tire has one crew member, and one more works the jack.
export function tireChangeSeconds(count) {
  finite(count,"Tires",{min:1,integer:true});
  return count<=2?8:12;
}
export const tireChangeCrew=count=>finite(count,"Tires",{min:1,integer:true})+1;
// Each task rolls one die, plus the best Mechanic bonus among those doing it: a 5 saves a second, 6 or more saves two.
export function taskSaving(roll,bonus=0) {
  const total=die(roll)+finite(bonus,"Mechanic bonus",{min:0,max:3,integer:true});
  return total>=6?2:total===5?1:0;
}

// How a crew works a stop. `crew` is the Mechanic bonus of each member; `gallons` the fuel to take on (0 for none);
// `tires` the number to change. With enough hands every task runs at once and the stop lasts as long as its longest
// task; otherwise the tasks run one after another, in `stage` order. Returns the tasks, each with its base seconds
// and the bonus its die gets. Throws, in plain words, when the crew cannot do the work at all.
export function pitStopPlan({gallons=0,tires=0,crew=[]}) {
  finite(gallons,"Gallons",{min:0});finite(tires,"Tires",{min:0,integer:true});
  if(!Array.isArray(crew))throw new RangeError("List the pit crew.");
  const hands=crew.map(bonus=>finite(bonus,"Mechanic bonus",{min:0,max:3,integer:true})).sort((a,b)=>b-a);
  if(!(gallons>0)&&!tires)throw new RangeError("Choose fuel to take on or tires to change.");
  if(!hands.length)throw new RangeError("A pit stop needs a pit crew.");
  if(tires&&hands.length<2)throw new RangeError("A tire change needs at least two crew: one on the tire and one on the jack.");
  const tasks=[],needed=(gallons>0?1:0)+(tires?tireChangeCrew(tires):0),together=hands.length>=needed;
  let stage=0;
  // The best mechanic works the jack, and so has a hand in every tire of the batch; the next best takes the fuel,
  // and the least skilled take the tires the jack already covers.
  if(together) {
    for(let i=0;i<tires;i++)tasks.push({kind:"tire",stage,seconds:tireChangeSeconds(tires),bonus:hands[0]});
    if(gallons>0)tasks.push({kind:"refuel",stage,seconds:refuelSeconds(gallons),bonus:tires?hands[1]:hands[0]});
    return {tasks,together,crewNeeded:needed};
  }
  if(gallons>0)tasks.push({kind:"refuel",stage:stage++,seconds:refuelSeconds(gallons),bonus:hands[0]});
  for(let left=tires;left>0;) {
    const batch=Math.min(left,hands.length-1);
    for(let i=0;i<batch;i++)tasks.push({kind:"tire",stage,seconds:tireChangeSeconds(batch),bonus:hands[0]});
    left-=batch;stage++;
  }
  return {tasks,together,crewNeeded:needed};
}
// The stop's length with one die for each task, in task order: each stage lasts as long as its longest task.
export function pitStopSeconds(tasks,dice) {
  if(!Array.isArray(dice)||dice.length!==tasks.length)throw new RangeError("Roll one die for each pit task.");
  const stages=new Map(),results=tasks.map((task,index)=>{const saved=taskSaving(dice[index],task.bonus),seconds=Math.max(0,task.seconds-saved);stages.set(task.stage,Math.max(stages.get(task.stage)??0,seconds));return {...task,die:dice[index],saved,taken:seconds};});
  return {seconds:[...stages.values()].reduce((sum,value)=>sum+value,0),tasks:results};
}

// ---- Pit crews (p. 30). A crew member is hired for one event at $500; a skilled one costs 5, 10 or 25 times that.
export const PIT_CREW_COST=500;
const CREW_MULTIPLIER=Object.freeze([1,5,10,25]);
export function pitCrewCost(bonus=0,count=1) {
  finite(count,"Crew members",{min:1,max:20,integer:true});
  return PIT_CREW_COST*CREW_MULTIPLIER[finite(bonus,"Mechanic bonus",{min:0,max:3,integer:true})]*count;
}
// A saved crew list: each member's Mechanic bonus. Throws when it cannot be read.
export function pitCrewOf(service) {
  const saved=service?.pitCrew??[];
  if(!Array.isArray(saved)||saved.some(member=>!member||typeof member!=="object"||!Number.isSafeInteger(member.mechanic)||member.mechanic<0||member.mechanic>3))throw new Error("The saved pit crew cannot be read; the GM must review it.");
  return saved.map(member=>member.mechanic);
}
// A pit stop in progress: {encounter, until}. The vehicle stays put until turn `until`.
export function pitSecondsLeft(record,{encounter,turn}) {
  if(!record||typeof record!=="object"||record.encounter!==encounter||!Number.isSafeInteger(record.until))return 0;
  return Math.max(0,record.until-turn);
}

// What the vehicle sheet shows for its pit crew and pit stop: null unless the publication is allowed or a crew is
// aboard; {error} when the saved crew cannot be read. `state` is the encounter.
export function pitView(vehicle,items,{allowed=false,state=null}={}) {
  const inPlay=Boolean(state?.active);
  let crew;try{crew=pitCrewOf(vehicle.service);}catch(error){return {error:error.message,inPlay};}
  if(!crew.length&&!allowed)return null;
  const skilled=[1,2,3].map(bonus=>crew.filter(member=>member===bonus).length).map((count,index)=>count?`${count} at Mechanic +${index+1}`:"").filter(Boolean);
  const left=inPlay?pitSecondsLeft(vehicle.turnState?.pit,{encounter:state.id,turn:state.turn}):0;
  return {crew:crew.length,crewText:crew.length?`${crew.length} aboard${skilled.length?` (${skilled.join(", ")})`:""}`:"none hired",cost:PIT_CREW_COST,allowed,inPlay,left,
    canStop:allowed&&inPlay&&crew.length>0&&vehicle.speed===0&&!left&&vehicle.turnState?.airborne==null,gas:Boolean(gasEngineOf(items)),
    tires:(vehicle.tires??[]).map((tire,index)=>({index,label:`${tire.label} (${tire.missing?"missing":`${tire.value}/${tire.max}`})`,disabled:Boolean(tire.wheelLost)}))};
}

// ---- The end of a race (p. 30).
// First place is a tenth of the entrants' total value, second half of that, third half of second.
export function racePrizes(totalValue) {
  finite(totalValue,"Total value",{min:0});
  const first=Math.round(totalValue*0.1),second=Math.round(first/2),third=Math.round(second/2);
  return [first,second,third];
}
// Prestige for a finish, and the two extras a race can add.
export const RACE_PRESTIGE=Object.freeze({first:3,second:2,running:1,gasEvent:1,escapedFire:1});
// Skill points for a finish: toward the Driver skill, and general points.
export const RACE_SKILL_POINTS=Object.freeze({first:{driver:3,general:3},running:{driver:1,general:2}});
// The book's example season scoring for the first six places.
export const SEASON_POINTS=Object.freeze([9,6,4,3,2,1]);
export const seasonPoints=place=>SEASON_POINTS[finite(place,"Place",{min:1,integer:true})-1]??0;
// What one finisher earns. `finish`: "first", "second", "third", "running" (still running at the end) or "out".
export function raceAward(finish,{totalValue=0,gasEvent=false,escapedFire=false}={}) {
  choice(finish,["first","second","third","running","out"],"finish");
  const [first,second,third]=racePrizes(totalValue),running=finish!=="out";
  const prestige=(finish==="first"?RACE_PRESTIGE.first:finish==="second"?RACE_PRESTIGE.second:running?RACE_PRESTIGE.running:0)+(gasEvent?RACE_PRESTIGE.gasEvent:0)+(escapedFire?RACE_PRESTIGE.escapedFire:0);
  const points=finish==="first"?RACE_SKILL_POINTS.first:running?RACE_SKILL_POINTS.running:{driver:0,general:0};
  return {prize:finish==="first"?first:finish==="second"?second:finish==="third"?third:0,prestige,driver:points.driver,general:points.general};
}
