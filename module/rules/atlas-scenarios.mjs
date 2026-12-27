// SPDX-License-Identifier: GPL-3.0-only
// Optional scenario tools from the road atlases (issue #311; off by default behind the Road Atlases world setting):
// - Endless road & oncoming traffic generator (Road Atlas 2, p. 27)
// - Reinforcement clock (Road Atlas 6, p. 46; custom cadence parameters also support p. 47)
// - Uncontrolled / bystander drivers (Road Atlas 4, p. 53; 2d6 for the 2-12 table)
// - Optional event scoreboard: Jousting (Road Atlas 1, p. 21) and Tag (Road Atlas 3, p. 46)
// Pure helpers only: no Foundry globals.
import {ROAD_ATLAS_PUBLICATION} from "./atlas-terrain.mjs";
import {choice,finite,nonnegative} from "./validation.mjs";
import {CLASSIC_RULESET,isDeluxeRuleset} from "./ruleset.mjs";
import {DELUXE_REVERSE_LIMIT} from "./deluxe/movement.mjs";

export const ENDLESS_ROAD_SOURCE=Object.freeze({publication:ROAD_ATLAS_PUBLICATION,page:27});
export const REINFORCEMENT_SOURCE=Object.freeze({publication:ROAD_ATLAS_PUBLICATION,page:46});
export const BYSTANDER_SOURCE=Object.freeze({publication:ROAD_ATLAS_PUBLICATION,page:53});
export const JOUST_SOURCE=Object.freeze({publication:ROAD_ATLAS_PUBLICATION,page:21});
export const TAG_SOURCE=Object.freeze({publication:ROAD_ATLAS_PUBLICATION,page:46});

// --- Endless road & oncoming traffic (Road Atlas 2, p. 27) ---

export const ROAD_SECTIONS=Object.freeze({
  sharpRight:Object.freeze({key:"sharpRight",label:"Sharp right",turnDegrees:90,tile:"systems/ballistic-asphalt/assets/road-sharp-right.svg"}),
  right:Object.freeze({key:"right",label:"Right",turnDegrees:45,tile:"systems/ballistic-asphalt/assets/road-right.svg"}),
  straight:Object.freeze({key:"straight",label:"Straight",turnDegrees:0,tile:"systems/ballistic-asphalt/assets/road-straight.svg"}),
  left:Object.freeze({key:"left",label:"Left",turnDegrees:-45,tile:"systems/ballistic-asphalt/assets/road-left.svg"}),
  sharpLeft:Object.freeze({key:"sharpLeft",label:"Sharp left",turnDegrees:-90,tile:"systems/ballistic-asphalt/assets/road-sharp-left.svg"})
});

export function rollRoadSection(dice2d6) {
  const total=finite(dice2d6,"Road section roll",{min:2,max:12,integer:true});
  if(total<=3)return ROAD_SECTIONS.sharpRight;
  if(total<=5)return ROAD_SECTIONS.right;
  if(total<=8)return ROAD_SECTIONS.straight;
  if(total<=10)return ROAD_SECTIONS.left;
  return ROAD_SECTIONS.sharpLeft;
}

export function oncomingTrafficCount(dice2d6) {
  const total=finite(dice2d6,"Oncoming traffic roll",{min:2,max:12,integer:true});
  if(total<=9)return 0;
  return total-9;
}

// Original everyday civilian traffic vehicle specs (authored from scratch for #311; no publisher designs).
export const CIVILIAN_TRAFFIC_PRESETS=Object.freeze({
  compact:Object.freeze({
    key:"compact",label:"Town Commuter",bodyLabel:"Compact",buildable:true,cruisingMph:50,
    design:Object.freeze({body:"compact",chassis:"standard",suspension:"light",plant:"car2",tire:"standard",wheels:4}),
    crew:1,armor:Object.freeze({front:5,rear:4,left:3,right:3,top:1,underbody:1}),items:Object.freeze([])
  }),
  midsize:Object.freeze({
    key:"midsize",label:"Suburban Sedan",bodyLabel:"Midsize",buildable:true,cruisingMph:55,
    design:Object.freeze({body:"midsize",chassis:"standard",suspension:"standard",plant:"car3",tire:"standard",wheels:4}),
    crew:1,armor:Object.freeze({front:6,rear:5,left:4,right:4,top:1,underbody:1}),items:Object.freeze([])
  }),
  luxury:Object.freeze({
    key:"luxury",label:"Touring Saloon",bodyLabel:"Luxury",buildable:true,cruisingMph:60,
    design:Object.freeze({body:"luxury",chassis:"standard",suspension:"standard",plant:"car4",tire:"standard",wheels:4}),
    crew:1,armor:Object.freeze({front:8,rear:6,left:5,right:5,top:2,underbody:2}),items:Object.freeze([])
  }),
  van:Object.freeze({
    key:"van",label:"Delivery Van",bodyLabel:"Van",buildable:true,cruisingMph:50,
    design:Object.freeze({body:"van",chassis:"standard",suspension:"standard",plant:"car4",tire:"reinforced",wheels:4}),
    crew:1,armor:Object.freeze({front:6,rear:5,left:5,right:5,top:2,underbody:1}),items:Object.freeze([])
  }),
  pickup:Object.freeze({
    key:"pickup",label:"Utility Pickup",bodyLabel:"Pickup",buildable:true,cruisingMph:55,
    design:Object.freeze({body:"pickup",chassis:"standard",suspension:"standard",plant:"car4",tire:"reinforced",wheels:4}),
    crew:1,armor:Object.freeze({front:6,rear:5,left:4,right:4,top:1,underbody:1}),items:Object.freeze([])
  }),
  tractorTrailer:Object.freeze({
    key:"tractorTrailer",label:"Highway Freight Rig",bodyLabel:"Tractor-trailer rig",buildable:false,cruisingMph:50,
    note:"Unarmed civilian tractor-trailer rig (place as an oversized highway rig)."
  })
});

const TRAFFIC_TABLE=Object.freeze(["compact","midsize","luxury","van","pickup","tractorTrailer"]);

export function trafficVehicleType(die1d6) {
  const roll=finite(die1d6,"Traffic vehicle type roll",{min:1,max:6,integer:true});
  return CIVILIAN_TRAFFIC_PRESETS[TRAFFIC_TABLE[roll-1]];
}

export function generateRoadSection({sectionRoll,trafficCountRoll=null,vehicleRolls=[]}) {
  const section=rollRoadSection(sectionRoll);
  if(trafficCountRoll===null||trafficCountRoll===undefined) {
    return {section,trafficCount:0,traffic:[]};
  }
  const trafficCount=oncomingTrafficCount(trafficCountRoll);
  if(vehicleRolls.length<trafficCount)throw new RangeError(`Expected ${trafficCount} traffic vehicle type rolls.`);
  const traffic=[];
  for(let i=0;i<trafficCount;i++)traffic.push(trafficVehicleType(vehicleRolls[i]));
  return {section,trafficCount,traffic};
}

// --- Reinforcement clock (Road Atlas 6, p. 46; custom cadence also covers p. 47) ---

export function newReinforcementClock({
  startTurn,label="Reinforcements",delayTurns=30,intervalTurns=10,bonusStepTurns=10,target=15
}) {
  finite(startTurn,"Start turn",{min:1,integer:true});
  finite(delayTurns,"Initial delay (turns)",{min:1,max:600,integer:true});
  finite(intervalTurns,"Check interval (turns)",{min:1,max:600,integer:true});
  finite(bonusStepTurns,"Bonus step (turns)",{min:1,max:600,integer:true});
  finite(target,"Arrival target",{min:2,max:60,integer:true});
  const text=String(label??"Reinforcements").trim()||"Reinforcements";
  return {
    active:true,label:text,startTurn,delayTurns,intervalTurns,bonusStepTurns,target,
    lastCheckedTurn:null,arrived:false,arrivedTurn:null
  };
}

export function reinforcementBonus(clock,turn) {
  finite(turn,"Turn",{min:1,integer:true});
  const elapsed=turn-clock.startTurn;
  if(elapsed<0)return 0;
  return Math.floor(elapsed/clock.bonusStepTurns);
}

export function reinforcementCheckDue(clock,turn) {
  if(!clock?.active||clock.arrived)return false;
  finite(turn,"Turn",{min:1,integer:true});
  const elapsed=turn-clock.startTurn;
  if(elapsed<clock.delayTurns)return false;
  if((elapsed-clock.delayTurns)%clock.intervalTurns!==0)return false;
  return clock.lastCheckedTurn!==turn;
}

export function evaluateReinforcementCheck(clock,{turn,dice2d6}) {
  if(!clock?.active)throw new Error("No reinforcement clock is active.");
  if(clock.arrived)throw new Error(`${clock.label} already arrived on turn ${clock.arrivedTurn}.`);
  finite(turn,"Turn",{min:1,integer:true});
  const dice=finite(dice2d6,"Reinforcement roll",{min:2,max:12,integer:true});
  const elapsed=Math.max(0,turn-clock.startTurn);
  const bonus=reinforcementBonus(clock,turn);
  const total=dice+bonus;
  const arrived=total>=clock.target;
  const next={...clock,lastCheckedTurn:turn,arrived,arrivedTurn:arrived?turn:null,active:!arrived};
  const report=`${clock.label} check (turn ${turn}, ${elapsed}s elapsed): 2d6 = ${dice}${bonus?` + ${bonus}`:""} = ${total} vs ${clock.target}+ — ${arrived?"reinforcements arrive!":"no arrival yet."}`;
  return {clock:next,elapsed,bonus,dice,total,target:clock.target,arrived,report};
}

// --- Uncontrolled / bystander drivers (Road Atlas 4, p. 53) ---
// Printed text says "one die" for a 2-12 table; two dice (2d6) are used.

export const BYSTANDER_ACTIONS=Object.freeze({
  accelerate:Object.freeze({key:"accelerate",label:"Accelerate +2.5 mph (same direction)",speedDelta:2.5,swerve:null,abandon:false}),
  swerveRight:Object.freeze({key:"swerveRight",label:"Swerve right (same speed)",speedDelta:0,swerve:"right",abandon:false}),
  brake:Object.freeze({key:"brake",label:"Brake -10 mph (same direction)",speedDelta:-10,swerve:null,abandon:false}),
  swerveLeft:Object.freeze({key:"swerveLeft",label:"Swerve left (same speed)",speedDelta:0,swerve:"left",abandon:false}),
  continue:Object.freeze({key:"continue",label:"Continue unchanged",speedDelta:0,swerve:null,abandon:false}),
  abandon:Object.freeze({key:"abandon",label:"Crew abandons vehicle",speedDelta:0,swerve:null,abandon:true})
});

export function bystanderDriverAction(dice2d6) {
  const total=finite(dice2d6,"Bystander driver roll",{min:2,max:12,integer:true});
  if(total<=4)return BYSTANDER_ACTIONS.accelerate;
  if(total<=6)return BYSTANDER_ACTIONS.swerveRight;
  if(total===7)return BYSTANDER_ACTIONS.brake;
  if(total<=9)return BYSTANDER_ACTIONS.swerveLeft;
  if(total<=11)return BYSTANDER_ACTIONS.continue;
  return BYSTANDER_ACTIONS.abandon;
}

export function nextBystanderSpeed(currentSpeed,speedDelta,{topSpeed=Infinity,ruleset=CLASSIC_RULESET}={}) {
  finite(currentSpeed,"Current speed");
  finite(speedDelta,"Speed delta");
  if(topSpeed!==Infinity)nonnegative(topSpeed,"Top speed");
  if(speedDelta===0)return currentSpeed;
  const dir=currentSpeed<0?-1:1;
  const currentMag=Math.abs(currentSpeed);
  if(speedDelta<0) {
    const mag=Math.max(0,currentMag+speedDelta);
    return mag===0?0:dir*mag;
  }
  const limit=dir<0?(isDeluxeRuleset(ruleset)?Math.min(topSpeed,DELUXE_REVERSE_LIMIT):(Number.isFinite(topSpeed)?topSpeed/5:topSpeed)):topSpeed;
  const mag=Math.max(currentMag,Math.min(limit,currentMag+speedDelta));
  return mag===0?0:dir*mag;
}

// --- Optional event scoreboard: Jousting (Atlas 1, p. 21) & Tag (Atlas 3, p. 46) ---
// The two-team batting match (Atlas 4, pp. 49-50) is intentionally omitted as too specialized per docs/guide-atlas-audit.md.

export const SCOREBOARD_MODES=Object.freeze(["joust","tag","custom"]);
export const JOUST_POINTS=Object.freeze({
  kill:50,
  surrender:30,
  leaveBounds:-2,
  dividerBreach:-10
});
const JOUST_LABELS=Object.freeze({
  kill:"kill (+50)",
  surrender:"accepted surrender (+30)",
  leaveBounds:"left lane/map boundaries (-2)",
  dividerBreach:"divider breach (-10)"
});

export function newScoreboard({mode="joust",label="",participants=[],marked=null}={}) {
  choice(mode,SCOREBOARD_MODES,"scoreboard mode");
  const title=String(label??"").trim()||(mode==="joust"?"Jousting":mode==="tag"?"Tag":"Event Scoreboard");
  const scores={};
  for(const entry of participants) {
    if(!entry?.participant)continue;
    scores[entry.participant]={participant:entry.participant,name:String(entry.name||entry.participant),points:0};
  }
  const initialMark=mode==="tag"&&marked?.participant?{participant:marked.participant,name:String(marked.name||marked.participant)}:null;
  return {active:true,mode,label:title,scores,marked:initialMark,winner:null,log:[]};
}

export function recordScoreEvent(board,{participant,name,event=null,points=null,note="",turn=1,phase=1}) {
  if(!board?.active)throw new Error("No event scoreboard is active.");
  if(!participant)throw new Error("Choose a participant to score.");
  let delta,reason;
  if(board.mode==="joust"&&event) {
    choice(event,Object.keys(JOUST_POINTS),"jousting scoring event");
    delta=JOUST_POINTS[event];
    reason=JOUST_LABELS[event];
  } else {
    finite(points,"Points",{min:-1000,max:1000,integer:true});
    delta=points;
    reason=String(note??"").trim()||(delta>=0?`+${delta}`:`${delta}`);
  }
  const displayName=String(name||board.scores?.[participant]?.name||participant);
  const existing=board.scores?.[participant]??{participant,name:displayName,points:0};
  const nextPoints=existing.points+delta;
  const scores={...(board.scores??{}),[participant]:{participant,name:displayName,points:nextPoints}};
  const entry={turn,phase,participant,name:displayName,event:event??"custom",points:delta,total:nextPoints,reason};
  const next={...board,scores,log:[...(board.log??[]),entry]};
  const sign=delta>0?`+${delta}`:`${delta}`;
  return {board:next,entry,report:`${board.label}: ${displayName} ${sign} (${reason}; total ${nextPoints}).`};
}

export function markTagParticipant(board,{participant,name,reason="marked",turn=1,phase=1}) {
  if(!board?.active||board.mode!=="tag")throw new Error("Tag marking requires an active Tag scoreboard.");
  if(board.winner)throw new Error(`Tag already ended (${board.winner.name} won).`);
  if(!participant)throw new Error("Choose a participant to mark as 'it'.");
  const displayName=String(name||board.scores?.[participant]?.name||participant);
  const scores={...(board.scores??{}),[participant]:board.scores?.[participant]??{participant,name:displayName,points:0}};
  const entry={turn,phase,participant,name:displayName,event:"mark",reason};
  const next={...board,scores,marked:{participant,name:displayName},log:[...(board.log??[]),entry]};
  return {board:next,entry,report:`${board.label}: ${displayName} is now "it" (${reason}).`};
}

export function tagDamageTransfer(board,{attackerUuid,attackerName,targetUuid,damage,turn=1,phase=1}) {
  if(!board?.active||board.mode!=="tag"||board.winner)return {board,transferred:false,report:null};
  if(!board.marked?.participant||board.marked.participant!==targetUuid)return {board,transferred:false,report:null};
  if(!attackerUuid||attackerUuid===targetUuid)return {board,transferred:false,report:null};
  if(!Number.isFinite(damage)||damage<=0)return {board,transferred:false,report:null};
  const {board:next,report}=markTagParticipant(board,{participant:attackerUuid,name:attackerName,reason:`damaged ${board.marked.name}`,turn,phase});
  return {board:next,transferred:true,report};
}

export function recordTagExit(board,{participant,name,turn=1,phase=1}) {
  if(!board?.active||board.mode!=="tag")throw new Error("Tag arena exit requires an active Tag scoreboard.");
  if(board.winner)throw new Error(`Tag already ended (${board.winner.name} won).`);
  if(!participant)throw new Error("Choose the participant exiting the arena.");
  const displayName=String(name||board.scores?.[participant]?.name||participant);
  if(board.marked?.participant!==participant) {
    return {board,won:false,report:`${board.label}: ${displayName} exits the arena, but is not "it" (current "it": ${board.marked?.name??"none"}).`};
  }
  const entry={turn,phase,participant,name:displayName,event:"exitWin",reason:"exited arena while marked"};
  const next={...board,winner:{participant,name:displayName},active:false,log:[...(board.log??[]),entry]};
  return {board:next,won:true,report:`${board.label}: ${displayName} exits the arena while "it" and wins!`};
}

export function scoreboardStandings(board) {
  if(!board)return [];
  const entries=Object.values(board.scores??{});
  if(board.mode==="tag") {
    return entries.map(entry=>({
      ...entry,
      isMarked:board.marked?.participant===entry.participant,
      isWinner:board.winner?.participant===entry.participant
    }));
  }
  return [...entries].sort((a,b)=>b.points-a.points||a.name.localeCompare(b.name));
}
