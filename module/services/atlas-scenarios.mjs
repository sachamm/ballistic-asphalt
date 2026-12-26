// SPDX-License-Identifier: GPL-3.0-only
// Service layer for optional road-atlas scenario tools (issue #311):
// endless road & oncoming traffic (Atlas 2, p. 27), reinforcement clock (Atlas 6, p. 46),
// uncontrolled/bystander drivers (Atlas 4, p. 53), and optional Jousting/Tag scoreboard
// (Atlas 1, p. 21; Atlas 3, p. 46). All gated behind the Road Atlases world setting.
import {ROAD_ATLAS_PUBLICATION} from "../rules/atlas-terrain.mjs";
import {
  ENDLESS_ROAD_SOURCE,REINFORCEMENT_SOURCE,BYSTANDER_SOURCE,JOUST_SOURCE,TAG_SOURCE,
  generateRoadSection,newReinforcementClock,reinforcementCheckDue,evaluateReinforcementCheck,
  bystanderDriverAction,nextBystanderSpeed,newScoreboard,recordScoreEvent,markTagParticipant,
  tagDamageTransfer,recordTagExit,scoreboardStandings
} from "../rules/atlas-scenarios.mjs";
import {requireAllowedSource} from "../rules/publications.mjs";
import {worldPublications} from "./publications.mjs";
import {savePerson} from "./person-update.mjs";

const atlasAllowed=()=>worldPublications().has(ROAD_ATLAS_PUBLICATION);
const optionalNumber=(value,label)=>{
  if(value===undefined)return undefined;
  if(value===""||value===null)throw new Error(`${label} must be a number.`);
  return Number(value);
};

// --- Endless road & oncoming traffic (Road Atlas 2, p. 27) ---

export async function atlasRoadSection(state,payload,{roll,rollReport}) {
  requireAllowedSource("The endless road generator",ENDLESS_ROAD_SOURCE,worldPublications());
  const withTraffic=payload?.withTraffic!==false;
  const sectionRoll=await roll("2d6");
  const trafficRoll=withTraffic?await roll("2d6"):null;
  const count=trafficRoll?generateRoadSection({sectionRoll:sectionRoll.total,trafficCountRoll:trafficRoll.total,vehicleRolls:[1,1,1]}).trafficCount:0;
  const typeRolls=[];
  for(let i=0;i<count;i++)typeRolls.push(await roll("1d6"));
  const generated=generateRoadSection({
    sectionRoll:sectionRoll.total,
    trafficCountRoll:trafficRoll?.total??null,
    vehicleRolls:typeRolls.map(entry=>entry.total)
  });
  const history=Array.isArray(state.atlasRoad)?[...state.atlasRoad]:[];
  const number=(history.at(-1)?.number??history.length)+1;
  history.push({
    number,turn:state.turn,phase:state.phase,
    section:generated.section.key,label:generated.section.label,
    turnDegrees:generated.section.turnDegrees,tile:generated.section.tile,
    traffic:generated.traffic.map(entry=>({key:entry.key,label:entry.label,bodyLabel:entry.bodyLabel,cruisingMph:entry.cruisingMph}))
  });
  state.atlasRoad=history.slice(-50);
  const parts=[`Endless road #${number}: ${rollReport("2d6",sectionRoll)} -> ${generated.section.label} (${generated.section.tile})`];
  if(withTraffic) {
    if(!generated.trafficCount)parts.push(`oncoming traffic ${rollReport("2d6",trafficRoll)}: none`);
    else {
      const list=generated.traffic.map((entry,index)=>`${rollReport("1d6",typeRolls[index])} ${entry.label} (${entry.bodyLabel}, ${entry.cruisingMph} mph)`).join("; ");
      parts.push(`oncoming traffic ${rollReport("2d6",trafficRoll)} (${generated.trafficCount}): ${list}`);
    }
  }
  return `${parts.join("; ")}.`;
}

// --- Reinforcement clock (Road Atlas 6, p. 46) ---

export async function reinforcementClockCommand(state,payload,{roll,rollReport}) {
  requireAllowedSource("The reinforcement clock",REINFORCEMENT_SOURCE,worldPublications());
  const op=String(payload?.operation??"status");
  if(op==="start") {
    if(state.reinforcementClock?.active)throw new Error("A reinforcement clock is already running; stop it first.");
    const clock=newReinforcementClock({
      startTurn:state.turn,
      label:payload?.label,
      ...(payload?.delayTurns!==undefined?{delayTurns:optionalNumber(payload.delayTurns,"Initial delay (turns)")}:{}),
      ...(payload?.intervalTurns!==undefined?{intervalTurns:optionalNumber(payload.intervalTurns,"Check interval (turns)")}:{}),
      ...(payload?.bonusStepTurns!==undefined?{bonusStepTurns:optionalNumber(payload.bonusStepTurns,"Bonus step (turns)")}:{}),
      ...(payload?.target!==undefined?{target:optionalNumber(payload.target,"Arrival target")}:{})
    });
    state.reinforcementClock=clock;
    return `Reinforcement clock started (${clock.label}): alarm on turn ${clock.startTurn}; rolls 2d6 every ${clock.intervalTurns} turns starting after ${clock.delayTurns} turns (+1 per ${clock.bonusStepTurns} turns elapsed, arrives on ${clock.target}+).`;
  }
  if(op==="stop") {
    if(!state.reinforcementClock)throw new Error("No reinforcement clock is recorded.");
    const label=state.reinforcementClock.label;
    delete state.reinforcementClock;
    return `Reinforcement clock stopped (${label}).`;
  }
  if(op==="check") {
    if(!state.reinforcementClock?.active)throw new Error("No reinforcement clock is active.");
    const dice=await roll("2d6");
    const outcome=evaluateReinforcementCheck(state.reinforcementClock,{turn:state.turn,dice2d6:dice.total});
    state.reinforcementClock=outcome.clock;
    return `${outcome.report} (${rollReport("2d6",dice)})`;
  }
  if(op==="status") {
    const clock=state.reinforcementClock;
    if(!clock)return "No reinforcement clock is active.";
    if(clock.arrived)return `${clock.label}: arrived on turn ${clock.arrivedTurn}.`;
    const elapsed=Math.max(0,state.turn-clock.startTurn);
    return `${clock.label}: active since turn ${clock.startTurn} (${elapsed}s elapsed; first check at ${clock.delayTurns}s, every ${clock.intervalTurns}s, arrives on ${clock.target}+).`;
  }
  throw new Error("Choose a reinforcement clock operation: start, stop, check or status.");
}

export async function reinforcementClockOnNewTurn(state,{roll,rollReport}) {
  if(!atlasAllowed()||!state.reinforcementClock?.active)return [];
  if(!reinforcementCheckDue(state.reinforcementClock,state.turn))return [];
  const dice=await roll("2d6");
  const outcome=evaluateReinforcementCheck(state.reinforcementClock,{turn:state.turn,dice2d6:dice.total});
  state.reinforcementClock=outcome.clock;
  return [`${outcome.report} (${rollReport("2d6",dice)})`];
}

// --- Uncontrolled / bystander drivers (Road Atlas 4, p. 53) ---

export async function bystanderDriverCommand(actor,payload,state,{roll,rollReport,topSpeedOf}) {
  requireAllowedSource("Uncontrolled bystander drivers",BYSTANDER_SOURCE,worldPublications());
  if(!actor||actor.type!=="vehicle")throw new Error("Select a vehicle for the bystander driver roll.");
  if(actor.system.destroyed)throw new Error("A destroyed vehicle has no active bystander driver.");
  if(actor.system.turnState?.bystanderAbandoned)throw new Error(`${actor.name}'s crew has already abandoned the vehicle.`);
  const dice=await roll("2d6");
  const result=bystanderDriverAction(dice.total);
  const currentSpeed=Number(actor.system.speed??0);
  if(result.speedDelta!==0) {
    const topSpeed=topSpeedOf?topSpeedOf(actor):Infinity;
    const nextSpeed=nextBystanderSpeed(currentSpeed,result.speedDelta,{topSpeed});
    await savePerson(actor,{"system.speed":nextSpeed},()=>actor.system.speed===nextSpeed,"the bystander driver's speed change");
    return `${actor.name} (bystander driver, ${rollReport("2d6",dice)}): ${result.label}; speed ${currentSpeed} -> ${nextSpeed} mph.`;
  }
  if(result.abandon) {
    await savePerson(actor,{"system.turnState.bystanderAbandoned":true},()=>actor.system.turnState?.bystanderAbandoned===true,"the bystander crew abandonment");
    return `${actor.name} (bystander driver, ${rollReport("2d6",dice)}): ${result.label}. Place crew on foot if applicable; the vehicle coasts uncontrolled.`;
  }
  if(result.swerve) {
    return `${actor.name} (bystander driver, ${rollReport("2d6",dice)}): ${result.label} at ${currentSpeed} mph (resolve swerve during movement).`;
  }
  return `${actor.name} (bystander driver, ${rollReport("2d6",dice)}): ${result.label} at ${currentSpeed} mph.`;
}

// --- Optional event scoreboard: Jousting (Atlas 1, p. 21) & Tag (Atlas 3, p. 46) ---

export async function eventScoreboardCommand(state,payload,{resolveName}) {
  const mode=String(payload?.mode??state.scoreboard?.mode??"joust");
  const source=mode==="tag"?TAG_SOURCE:JOUST_SOURCE;
  requireAllowedSource("The optional event scoreboard",source,worldPublications());
  const op=String(payload?.operation??"status");
  if(op==="start") {
    if(state.scoreboard?.active)throw new Error("An event scoreboard is already active; stop it first.");
    const entries=[];
    for(const uuid of state.participants??[])entries.push({participant:uuid,name:await resolveName(uuid)});
    const marked=payload?.markedUuid?{participant:payload.markedUuid,name:await resolveName(payload.markedUuid)}:null;
    state.scoreboard=newScoreboard({mode:String(payload?.mode??"joust"),label:payload?.label,participants:entries,marked});
    const extra=state.scoreboard.mode==="tag"?(state.scoreboard.marked?` Initial "it": ${state.scoreboard.marked.name}.`:" No one marked \"it\" yet."):"";
    return `Event scoreboard started (${state.scoreboard.label}, mode: ${state.scoreboard.mode}).${extra}`;
  }
  if(op==="stop") {
    if(!state.scoreboard)throw new Error("No event scoreboard is active.");
    const standings=scoreboardStandings(state.scoreboard);
    const label=state.scoreboard.label,boardMode=state.scoreboard.mode;
    delete state.scoreboard;
    if(boardMode==="tag")return `${label} scoreboard stopped.`;
    const summary=standings.length?standings.map(entry=>`${entry.name}: ${entry.points}`).join("; "):"no scores recorded";
    return `${label} scoreboard stopped. Final scores: ${summary}.`;
  }
  if(op==="score") {
    const uuid=String(payload?.participantUuid??"");
    const name=uuid?await resolveName(uuid):"";
    const outcome=recordScoreEvent(state.scoreboard,{
      participant:uuid,name,event:payload?.event??null,
      points:payload?.points!==undefined?optionalNumber(payload.points,"Points"):null,
      note:payload?.note,turn:state.turn,phase:state.phase
    });
    state.scoreboard=outcome.board;
    return outcome.report;
  }
  if(op==="mark") {
    const uuid=String(payload?.participantUuid??"");
    const name=uuid?await resolveName(uuid):"";
    const outcome=markTagParticipant(state.scoreboard,{
      participant:uuid,name,reason:payload?.reason||"marked by GM",turn:state.turn,phase:state.phase
    });
    state.scoreboard=outcome.board;
    return outcome.report;
  }
  if(op==="exit") {
    const uuid=String(payload?.participantUuid??"");
    const name=uuid?await resolveName(uuid):"";
    const outcome=recordTagExit(state.scoreboard,{participant:uuid,name,turn:state.turn,phase:state.phase});
    state.scoreboard=outcome.board;
    return outcome.report;
  }
  if(op==="status") {
    const board=state.scoreboard;
    if(!board)return "No event scoreboard is active.";
    if(board.mode==="tag") {
      if(board.winner)return `${board.label} (tag): won by ${board.winner.name}.`;
      return `${board.label} (tag): current "it" is ${board.marked?.name??"none"}.`;
    }
    const standings=scoreboardStandings(board);
    return `${board.label} (${board.mode}): ${standings.length?standings.map(entry=>`${entry.name}: ${entry.points}`).join("; "):"no scores recorded"}.`;
  }
  throw new Error("Choose a scoreboard operation: start, stop, score, mark, exit or status.");
}

export async function tagOnHitApplied(state,{attackerUuid,targetUuid,damage,resolveName}) {
  if(!atlasAllowed()||!state.scoreboard?.active||state.scoreboard.mode!=="tag")return null;
  if(!attackerUuid||!targetUuid||attackerUuid===targetUuid)return null;
  if(state.scoreboard.marked?.participant!==targetUuid)return null;
  const attackerName=await resolveName(attackerUuid);
  const outcome=tagDamageTransfer(state.scoreboard,{
    attackerUuid,attackerName,targetUuid,damage,turn:state.turn,phase:state.phase
  });
  if(!outcome.transferred)return null;
  state.scoreboard=outcome.board;
  return outcome.report;
}
