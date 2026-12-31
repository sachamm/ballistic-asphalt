// SPDX-License-Identifier: GPL-3.0-only
import {SURFACES,WEATHER,BANKS} from "../rules/conditions.mjs";
import {isDeluxeRuleset} from "../rules/ruleset.mjs";
import {FIRING_WEATHER} from "../rules/shot-conditions.mjs";
import {MAX_CHECKPOINTS} from "../rules/race-laps.mjs";
import {SENSORS,workingSensors} from "../rules/vehicle-sensors.mjs";
import {isPhaseEndBlockingAction,ENCOUNTER_GATE_KEY} from "./tactical-bar-state.mjs";

const number=(key,label,value="",min=0,step=1)=>({key,label,value,min,step});
const checkbox=(key,label,value=false)=>({key,label,checkbox:true,value});
const select=(key,label,values,current)=>({key,label,options:(Array.isArray(values)?values:
  Object.entries(values).map(([value,label])=>({value,label}))).map(o=>({...o,selected:current===undefined?o.selected:o.value===current}))});

function records({departure:d},add) {
  if(!d)return;
  const {uuid,name,mass,units,plant,transfers,items}=d;
  const record=(id,label,payload={},fields=[],command=id)=>add(id,name+" · "+label,payload,fields,uuid,command);
  if(d.canWeigh)record("recordTripMass","Record departure mass",{},[number("mass","Weight (lb)",mass,1)]);
  if(d.canTravel)record("recordTrip","Record trip",{operation:"trip"},[
    number("miles","Miles","","0.01","any"),number("speed","Speed (mph)","",1),
    ...workingSensors(items).map(kind=>checkbox("sensor."+kind,SENSORS[kind].label))],"service");
  for(const unit of units) {
    if(unit.body)record("thawBody","Remove "+unit.body+" from "+unit.name,{itemId:unit.id});
    else if(unit.people.length)record("freezeBody","Store body in "+unit.name,{itemId:unit.id},[select("person","Deceased",unit.people)]);
  }
  if(plant)record("feedElectronics","Power electronics from "+(plant.feeds?"running":"idle")+" plant",{on:!plant.feeds});
  for(const entry of transfers)record("clearStuckTransfer","Clear stalled transfer of "+entry.name,{target:"stock:"+entry.inventoryId});
}

function scenario({state:s,actor,raceLines=[],correction},add) {
  add("setNightCombat",s.nightCombat?"End night combat":"Start night combat",{enabled:!s.nightCombat});
  add("setBuildingScenario",s.buildingScenario?"Disable building scenario":"Enable building scenario",{enabled:!s.buildingScenario});
  const weather=isDeluxeRuleset(s.rules?.ruleset)?{...FIRING_WEATHER,heavyRain:"Heavy rain (-3)",fog:"Fog (-3)"}:FIRING_WEATHER;
  add("setFiringWeather","Apply firing weather",{},[select("weather","Visibility",weather,s.firingWeather??"clear")]);
  if(actor?.type==="vehicle") {
    const c=actor.system?.conditions??{};
    add("conditions","Set road conditions for "+actor.name,{},[select("surface","Surface",SURFACES,c.surface),
      select("weather","Weather",WEATHER,c.weather),select("bank","Bank",BANKS,c.bank)],actor.uuid);
  }
  if(s.race) {
    if(correction?.vehicles?.length)add("correctRace","Correct laps",{},[select("vehicle","Entrant",correction.vehicles),select("standing","Standing",correction.standings)]);
    add("endRace","End race");
  } else if(raceLines.length) {
    add("startRace","Start race",{},[select("regionId","Finish line",raceLines),number("laps","Laps",1,1),
      number("heading","Heading (degrees)",0),checkbox("tieBreak","Break ties"),
      ...Array.from({length:raceLines.length>1?MAX_CHECKPOINTS:0},(_,i)=>
        select("checkpoint."+i,"Checkpoint "+(i+1),[{value:"",label:"None"},...raceLines]))]);
  }
}

// Descriptors are rebuilt from the current snapshot on click. DOM values may
// select an offered option but cannot supply commands, actors or fixed payloads.
export function specializedRows(input) {
  const {state,user,hasActiveGM,gmViewingOtherScene,commandGate,phaseDebrisStatusValue}=input;
  if(!user?.isGM||!hasActiveGM||gmViewingOtherScene||!state)return [];
  const rows=[];
  function add(id,label,payload={},fields=[],actorUuid="",command=id) {
    if(isPhaseEndBlockingAction(phaseDebrisStatusValue,command))return;
    const key=JSON.stringify([state.id,state.turn,state.phase,actorUuid,id,payload]);
    const disabled=Boolean(commandGate?.isLocked?.(actorUuid||ENCOUNTER_GATE_KEY));
    rows.push({id,key,label,command,payload,fields,actorUuid,disabled});
  }
  if(state.active)scenario(input,add);
  else records(input,add);
  return rows;
}

export function specializedRequest(rows,target) {
  const row=rows.find(r=>r.key===target.dataset.specialKey);
  if(!row||row.disabled)return null;
  const group=target.closest("[data-special-row]");
  const {command,actorUuid}=row,payload={...row.payload};
  for(const field of row.fields) {
    const control=group?.querySelector('[data-special-field="'+field.key+'"]');
    if(!control)return null;
    let value=control.value;
    if(field.checkbox)value=control.checked;
    else if(field.options) {
      const selected=field.options.find(o=>String(o.value)===value);
      if(!selected)return null;
      value=selected.value;
    } else {
      if(!value.trim()||!Number.isFinite(Number(value))||Number(value)<Number(field.min)||
        (field.step===1&&!Number.isSafeInteger(Number(value))))return null;
      value=Number(value);
    }
    if(field.key.startsWith("checkpoint.")) {
      if(value)(payload.checkpoints??=[]).push(value);
    } else if(field.key.startsWith("sensor.")) {
      if(value)(payload.sensors??=[]).push(field.key.slice(7));
    } else payload[field.key]=value;
  }
  if(payload.checkpoints?.some((id,i,list)=>id===payload.regionId||id===list[i-1]))return null;
  return {command,actorUuid,payload};
}
