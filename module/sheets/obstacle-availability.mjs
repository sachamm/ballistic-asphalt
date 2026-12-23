// SPDX-License-Identifier: GPL-3.0-only
import {carryingObstacle,obstacleHandlingRefusal,CARRYING_WEAPON_REFUSAL,NO_CARRIED_RECORD} from "../rules/obstacle-carrying.mjs";
import {controlsAvailable} from "../rules/personal-effects.mjs";
import {NO_OBSTACLE_IN_REACH,OFF_ENCOUNTER_SCENE,RESUME_ON_OTHER_SCENE} from "../services/obstacle-carrying.mjs";

// The service's own refusals, in its order, for the sheet's obstacle controls.
// The token check matches the dispatcher's token lookup.
export const NO_OBSTACLE_TOKEN="Select this character's owned scene token first.";
export const RESUME_UNAVAILABLE="This obstacle can't be picked up again from here (out of reach, immovable or changed); the GM can cancel the interrupted pick-up.";

// Each item's visible label: its name, or, when another item in the list has
// the same name, the name with its scene, grid square (for the GM's stored
// copies, the inch at their pick-up scale) and (for those) a short record id,
// so the GM never picks the wrong one.
export function labelled(items) {
  const count=new Map();for(const item of items)count.set(item.name,(count.get(item.name)??0)+1);
  const located=items.map(item=>{
    if(count.get(item.name)<2)return {...item,label:item.name};
    const where=[item.scene,item.square?`square ${item.square.x}, ${item.square.y}`:item.inches?`inch ${item.inches.x}, ${item.inches.y}`:"",item.record?`record ${item.record}`:""].filter(Boolean).join(", ");
    return {...item,label:where?`${item.name} (${where})`:item.name};
  });
  // Obstacles in one grid square (smaller than a square, or a coarse grid)
  // can still match: those add their Region or record id in full.
  const seen=new Map();for(const item of located)seen.set(item.label,(seen.get(item.label)??0)+1);
  return located.map(item=>seen.get(item.label)<2?item:{...item,label:`${item.label.replace(/\)$/,"")}${item.label.endsWith(")")?", ":" ("}id ${item.entryId??item.id})`});
}

// View-only context for the Movable obstacles controls. `choices` lists the
// movable obstacles within reach of the character's counter ([] when none),
// or is null when the character has no counter. `entry` is the GM's stored
// copy of what the character carries (the authority over the actor's own
// record) and `placed` says a put-down already placed it. The commands stay
// enabled:
// the service checks everything again when one is sent.
// `offScene`: the counter is off the encounter's scene (offEncounterScene).
// The GM's record of a pending obstacle operation for the running encounter
// counts, whatever the character's own mirror says (missing, another
// encounter's, or without its kind), as the service decides on it.
export function withPendingObstacle(document,{pending="",state}={}) {
  const mirror=document.system.personalOperation;
  return pending&&state?.active&&pending===state.id&&!(mirror?.kind==="obstacleCarry"&&mirror.encounter===pending)?{...document,uuid:document.uuid,system:{...document.system,personalOperation:{kind:"obstacleCarry",encounter:pending}}}:document;
}
export function obstacleCarryContext({sheetId,person:document,state,choices,entry=null,placed=false,resume=null,corrections=[],pending="",gm=false,sceneId,offScene=false}) {
  const person=withPendingObstacle(document,{pending,state});
  // GM corrections by stored entry id: cancel an interrupted pick-up (the
  // obstacle stays in place) or take over an orphaned carried obstacle.
  const fixes=labelled(gm?corrections:[]);
  choices=choices&&labelled(choices);
  const withCancel=context=>(context.obstacleCarry&&Object.assign(context.obstacleCarry,{cancellable:fixes.filter(fix=>fix.mode==="cancel"),adoptable:fixes.filter(fix=>fix.mode==="adopt"),reconcilable:fixes.filter(fix=>fix.mode==="reconcile")}),context);
  // An interrupted pick-up (`resume`: its source Region) is finished by
  // picking that Region up again, so the pick-up controls are shown for it.
  if(resume)return withCancel(resumeContext({sheetId,person,state,choices,resume,sceneId,offScene}));
  return withCancel(carryContext({sheetId,person,state,choices,entry,placed,gm,corrections:fixes,offScene}));
}
// A choice resumes the pick-up only on the source Region's own scene: another
// scene may hold a Region with the same id. From another scene the sheet
// gives the command's own refusal, naming where to finish it.
function resumeContext({sheetId,person,state,choices,resume,sceneId,offScene}) {
  const participant=Boolean(state?.active&&state.participants?.includes(person.uuid));
  return {obstacleCarry:{carrying:"",weaponRefusal:CARRYING_WEAPON_REFUSAL,choices:labelled([{...resume,sceneId:resume.scene??""}]),resuming:true,resumeName:resume.name,
    pickUpUnavailable:obstacleHandlingRefusal({system:{...person.system,carriedObstacle:{}},state,participant,action:"pickUp"})??(offScene?OFF_ENCOUNTER_SCENE:choices===null?NO_OBSTACLE_TOKEN:sceneId!==undefined&&resume.scene!==undefined&&sceneId!==resume.scene?RESUME_ON_OTHER_SCENE:choices.some(choice=>choice.id===resume.id)&&(sceneId===undefined||resume.scene===undefined||sceneId===resume.scene)?"":RESUME_UNAVAILABLE),
    pickUpHelpId:`${sheetId}-obstacle-pick-up-unavailable`,putDownUnavailable:"",putDownHelpId:`${sheetId}-obstacle-put-down-unavailable`,release:false}};
}
function carryContext({sheetId,person,state,choices,entry,placed,gm,corrections=[],offScene}) {
  const system=entry?{...person.system,carriedObstacle:{id:entry.id,name:entry.name}}:person.system,carrying=carryingObstacle(system);
  // A seated character with nothing to handle shows no controls, unless the
  // GM has corrections to make from this sheet.
  if(system.onFoot===false&&!carrying&&!corrections.length)return {obstacleCarry:null};
  const participant=Boolean(state?.active&&state.participants?.includes(person.uuid));
  const pick=obstacleHandlingRefusal({system,state,participant,action:"pickUp"})??(offScene?OFF_ENCOUNTER_SCENE:choices===null?NO_OBSTACLE_TOKEN:choices.length?"":NO_OBSTACLE_IN_REACH);
  const drop=obstacleHandlingRefusal({system,state,participant,action:"putDown"})??(offScene?OFF_ENCOUNTER_SCENE:choices===null?NO_OBSTACLE_TOKEN:entry||placed?"":NO_CARRIED_RECORD);
  return {obstacleCarry:{
    carrying:carrying?system.carriedObstacle.name||"an obstacle":"",
    weaponRefusal:CARRYING_WEAPON_REFUSAL,
    choices:choices??[],
    pickUpUnavailable:carrying?"":pick,pickUpHelpId:`${sheetId}-obstacle-pick-up-unavailable`,
    putDownUnavailable:carrying?drop:"",putDownHelpId:`${sheetId}-obstacle-put-down-unavailable`,
    // The GM release: a carrier on foot who can't act, or lies prone.
    release:gm&&carrying&&system.onFoot!==false&&(!controlsAvailable(system)||Boolean(system.pedestrian?.prone))
  }};
}
