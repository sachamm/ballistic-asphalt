// SPDX-License-Identifier: GPL-3.0-only
// Solar panel (Compendium 1990, p. 91; issue #27): a panel stowed under the roof that takes one turn to put out or
// take in. Stowed, it is behind the top armor like any other part. Out, it is a target of its own at -2 with its
// own damage point (a hit is applied as a satellite station's is, module/services/earth-station.mjs), and in daylight it charges the vehicle's power units by the hour. It goes on any vehicle that
// can carry a turret. Pure helpers only.
import {finite,choice} from "./validation.mjs";
import {CLASSIC_RULESET,phasesPerTurn} from "./ruleset.mjs";

function stampFor(state,ruleset=CLASSIC_RULESET) {
  const perTurn=phasesPerTurn(ruleset);
  finite(state.turn,"Turn",{min:1,integer:true});
  finite(state.phase,"Phase",{min:1,max:perTurn,integer:true});
  return (state.turn-1)*perTurn+state.phase-1;
}

export const PANEL_SOURCE=Object.freeze({publication:"compendium-2e-1990",page:91});
export const PANEL_KIND="solarPanel";
// To hit a panel while it is out.
export const PANEL_AIM_MODIFIER=-2;
// One turn (5 phases in Classic, 10 in Deluxe), to put out or to take in.
export const PANEL_MOVE_PHASES=5;
export const panelMovePhases=({ruleset=CLASSIC_RULESET}={})=>phasesPerTurn(ruleset);
// Power units one panel gives in an hour of daylight under a clear sky, and the share of that under each sky.
export const PANEL_UNITS_PER_HOUR=20;
export const PANEL_SKIES=Object.freeze({clear:Object.freeze({label:"clear sky",share:1}),partlyCloudy:Object.freeze({label:"partly cloudy sky",share:0.5})});
// The longest stretch of daylight one entry can record.
export const PANEL_MAX_HOURS=24;

const data=item=>item.system??item;
export const isPanel=item=>data(item).kind===PANEL_KIND;
// Panels installed on the vehicle itself; one packed as cargo is only a spare part.
export const fittedPanels=items=>items.filter(item=>isPanel(item)&&data(item).location!=="cargo"&&!data(item).onSidecar);
export const workingPanels=items=>fittedPanels(items).filter(item=>(data(item).durability?.value??0)>0);

// Where a panel stands in this encounter: "stowed", "deploying", "deployed" or "retracting". A record left from
// another encounter counts for nothing: between encounters a panel is stowed.
export function panelStatus(item,state,{ruleset=CLASSIC_RULESET}={}) {
  const record=data(item).panelDeploy;
  if(!state?.active||!record?.encounter||record.encounter!==state.id||!Number.isSafeInteger(record.at)||typeof record.out!=="boolean")return "stowed";
  const done=stampFor(state,ruleset)>=record.at;
  return record.out?(done?"deployed":"deploying"):(done?"stowed":"retracting");
}
// A panel is outside the top armor from the moment it is fully out until it is fully in again.
export const panelExposed=(item,state,options)=>["deployed","retracting"].includes(panelStatus(item,state,options));
// The phases left before a moving panel is out or in; 0 when it is at rest.
export const panelPhasesLeft=(item,state,options)=>["deploying","retracting"].includes(panelStatus(item,state,options))?data(item).panelDeploy.at-stampFor(state,options?.ruleset):0;
// The record that starts putting a panel out, or taking it in, now.
export function panelMoveRecord(state,out,{ruleset=CLASSIC_RULESET}={}) {
  return {encounter:state.id,at:stampFor(state,ruleset)+phasesPerTurn(ruleset),out};
}
// The panel a shot at "the solar panel" strikes: the first working one that is outside the armor.
export const exposedPanel=(items,state,options)=>workingPanels(items).find(item=>panelExposed(item,state,options))??null;

// What is wrong with a design's panels; an empty list when nothing is. `turret`: whether the body can carry a turret.
export function panelErrors(items,{turret=true}={}) {
  const panels=items.filter(item=>isPanel(item)&&data(item).location!=="cargo"),errors=[];
  if(!panels.length)return errors;
  if(panels.some(item=>(data(item).quantity??1)!==1))errors.push("Record each solar panel as a single item.");
  if(panels.some(item=>data(item).onSidecar))errors.push("A solar panel goes under a vehicle's roof, not on a sidecar.");
  if(!turret)errors.push("A solar panel needs a vehicle that can carry a turret.");
  return errors;
}

// The charge that hours of daylight give: 20 units a panel an hour, half under a partly cloudy sky, in whole units
// rounded down, and never more than the charge that is missing.
export function panelCharge({panels,hours,sky="clear",value,max}) {
  finite(panels,"Solar panels",{min:1,integer:true});
  finite(hours,"Hours of daylight",{min:Number.EPSILON,max:PANEL_MAX_HOURS});
  choice(sky,Object.keys(PANEL_SKIES),"sky");
  finite(value,"Charge",{min:0,integer:true});finite(max,"Full charge",{min:0,integer:true});
  const made=Math.floor(panels*hours*PANEL_UNITS_PER_HOUR*PANEL_SKIES[sky].share+1e-9),units=Math.min(made,Math.max(0,max-value));
  return {made,units,value:value+units,minutes:Math.round(hours*60)};
}

// The sheet's panel; null when the vehicle has no solar panel installed.
export function solarPanelView(items,state,options) {
  const fitted=fittedPanels(items);
  if(!fitted.length)return null;
  const rows=fitted.map(item=>{
    const working=(data(item).durability?.value??0)>0,status=working?panelStatus(item,state,options):"stowed",left=working?panelPhasesLeft(item,state,options):0;
    return {id:item.id??item._id,name:item.name,working,status,phasesLeft:left,text:!working?"destroyed":status==="deployed"?"out":status==="stowed"?"stowed":`${status==="deploying"?"being put out":"being taken in"}, ${left===1?"1 phase":`${left} phases`} left`};
  });
  const working=rows.filter(row=>row.working);
  return {rows,working:working.length,canDeploy:working.some(row=>row.status==="stowed"),canRetract:working.some(row=>row.status==="deployed"),perHour:working.length*PANEL_UNITS_PER_HOUR};
}
