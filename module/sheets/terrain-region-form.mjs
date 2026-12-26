// SPDX-License-Identifier: GPL-3.0-only
// View logic for the GM terrain-Region form (#13). Pure apart from the small
// DOM helpers at the end, which touch only the form's own elements. Every
// explanation is the text the service refuses with, from the same admission
// (terrainTagAdmission), so the form never accepts a tag the engine ignores.
import {breachCount} from "../rules/buildings.mjs";
import {obstacleRange,sceneTerrainRegions,terrainTagAdmission,terrainTagRefusal} from "../rules/terrain-scene.mjs";
import {TERRAIN_GM_ONLY} from "../services/terrain-regions.mjs";
import {ARENA_WALL_DP,ARENA_WALL_LABELS} from "../rules/arena-walls.mjs";
import {CLIMBING_TASKS,climbGradeText} from "../rules/characters.mjs";
import {OBSTACLE_DMS,DEFAULT_OBSTACLE_DM} from "../rules/terrain.mjs";

const ID="ballistic-asphalt";
export const TERRAIN_KIND_LABELS=Object.freeze({
  "":"No terrain",debris:"Debris",obstacle:"Obstacle",rubble:"Rubble",water:"Water",ditch:"Ditch",
  fixedObstacle:"Fixed obstacle",paved:"Paved surface",shoulder:"Road shoulder surface",gravel:"Gravel surface",offroad:"Open country (off-road surface)",ramp:"Ramp",bunker:"Pedestrian bunker (the notch)",
  curb:"Curb",crashBarrier:"Crash barrier (cannot be broken)",banked:"Banked turn",slope:"Steep road (changes speed)",climb:"Something to climb (no other effect)",
  woods:"Dense wet woods (Road Atlas 3)",brush:"Light brush (Road Atlas 6)",hole:"Road hole (Road Atlas 1)",pit:"Pool or pit edge (Road Atlas 4)",ceiling:"Shootable ceiling (Road Atlas 3)"
});
// The extra inputs each kind reads; every other input is hidden and disabled.
export const TERRAIN_FIELDS=Object.freeze({water:["depthFeet"],ditch:["widthFeet","hasRamp"],obstacle:["immovable"],fixedObstacle:["dp","wall","collapseAt","dm","climb","climbFeet","heightFeet"],crashBarrier:["heightFeet"],ramp:["angle"],banked:["direction","steep"],slope:["downhill","slopeMph","steepSideways"],climb:["climbGrade","climbHeight"],ceiling:["ceilingDp"]});
const checked=value=>value===true||value==="on"||value==="true";

// Form values (input strings, a checkbox boolean) to the data the service
// receives. No kind means removing the tag (null). Empty numbers stay
// undefined so the admission explains them instead of guessing a value.
export function terrainFormData(values={}) {
  const kind=String(values.kind??"");
  if(!kind)return null;
  const number=value=>value===""||value===null||value===undefined?undefined:Number(value);
  const data={kind};
  if(["fixedObstacle","crashBarrier"].includes(kind)&&number(values.heightFeet)!==undefined)data.heightFeet=number(values.heightFeet);
  if(kind==="water")data.depthFeet=number(values.depthFeet);
  if(kind==="ditch"){data.widthFeet=number(values.widthFeet);data.hasRamp=checked(values.hasRamp);}
  if(kind==="obstacle"&&checked(values.immovable))data.immovable=true;
  // An arena wall with no DP entered gets the printed 80 DP (Classic p. 5).
  if(kind==="fixedObstacle"){const wall=String(values.wall??"");
    if(wall==="building"){
      data.wall="heavy";
      data.dp=number(values.dp);
      data.collapseAt=number(values.collapseAt)??data.dp;
    } else {
      data.dp=number(values.dp)??(wall?ARENA_WALL_DP:undefined);
      if(wall)data.wall=wall;
    }
    // The object's damage modifier (Sacha's ruling, 2026-12-25); none chosen, or 1, is the default and saves no value.
    const dm=String(values.dm??"");if(dm&&dm!==DEFAULT_OBSTACLE_DM)data.dm=dm;
    if(values.climb)data.climb=String(values.climb);
    const feet=number(values.climbFeet);if(feet!==undefined)data.climbFeet=feet;}
  if(kind==="climb"){data.climb=String(values.climbGrade??"");const feet=number(values.climbHeight);if(feet!==undefined)data.climbFeet=feet;}
  if(kind==="ramp")data.angle=number(values.angle);
  if(kind==="banked"){data.direction=number(values.direction);data.steep=checked(values.steep);}
  // A steep road with no speed entered gets the printed 5 mph a turn (Dueltrack 1986 p. 35).
  if(kind==="slope"){data.direction=number(values.downhill);const mph=number(values.slopeMph);if(mph!==undefined)data.mph=mph;if(checked(values.steepSideways))data.steepSideways=true;}
  if(kind==="ceiling"){const dp=number(values.ceilingDp);if(dp!==undefined)data.dp=dp;}
  return data;
}

// The form values that show a saved tag.
export function terrainFormValues(terrain) {
  return {kind:terrain?.kind??"",heightFeet:terrain?.heightFeet??"",depthFeet:terrain?.depthFeet??"",widthFeet:terrain?.widthFeet??"",hasRamp:terrain?.hasRamp===true,immovable:terrain?.immovable===true,dp:terrain?.kind==="fixedObstacle"?terrain.dp??"":"",collapseAt:terrain?.collapseAt??"",wall:terrain?.collapseAt?"building":terrain?.wall??"",dm:terrain?.kind==="fixedObstacle"?terrain.dm??DEFAULT_OBSTACLE_DM:DEFAULT_OBSTACLE_DM,angle:terrain?.angle??"",direction:terrain?.kind==="slope"?"":terrain?.direction??"",steep:terrain?.steep===true,downhill:terrain?.kind==="slope"?terrain.direction??"":"",slopeMph:terrain?.kind==="slope"?terrain.mph??"":"",steepSideways:terrain?.kind==="slope"&&terrain.steepSideways===true,climb:terrain?.kind==="fixedObstacle"?terrain.climb??"":"",climbGrade:terrain?.kind==="climb"?terrain.climb??"":"",climbFeet:terrain?.kind==="fixedObstacle"?terrain.climbFeet??"":"",climbHeight:terrain?.kind==="climb"?terrain.climbFeet??"":"",ceilingDp:terrain?.kind==="ceiling"?terrain.dp??"":""};
}

const heightText=terrain=>terrain.climbFeet?`, ${terrain.climbFeet} ft high`:"";
export function describeTerrain(terrain) {
  if(!terrain?.kind)return "no terrain";
  const label=TERRAIN_KIND_LABELS[terrain.kind]??String(terrain.kind);
  if(terrain.kind==="water")return `${label}, ${terrain.depthFeet} ft deep`;
  if(terrain.kind==="ditch")return `${label}, ${terrain.widthFeet} ft wide${terrain.hasRamp?", with a ramp":""}`;
  if(terrain.collapseAt)return `Building, ${terrain.dp} DP, ${breachCount(terrain)} of ${terrain.collapseAt} breaches before collapse`;
  if(terrain.kind==="fixedObstacle")return `${terrain.wall?`Arena ${ARENA_WALL_LABELS[terrain.wall]??terrain.wall}`:label}, ${terrain.dp} DP${terrain.wall&&!terrain.dm?"":`, DM ${terrain.dm??DEFAULT_OBSTACLE_DM}`}${terrain.breaches?.length?`, ${terrain.breaches.length} opening${terrain.breaches.length===1?"":"s"}`:""}${terrain.climb?`, climb grade ${climbGradeText(terrain.climb)}${heightText(terrain)}`:""}`;
  if(terrain.kind==="climb")return `Something to climb, ${climbGradeText(terrain.climb)}${heightText(terrain)}`;
  if(terrain.kind==="ramp")return `${label}, ${terrain.angle} degree incline`;
  if(terrain.kind==="banked")return `${label}${terrain.steep?", steep":""}, inside toward ${terrain.direction} degrees`;
  if(terrain.kind==="slope")return `${label}, downhill toward ${terrain.direction} degrees, ${terrain.mph} mph a turn${terrain.steepSideways?", sideways crash check":""}`;
  if(terrain.kind==="ceiling")return `${label}, ${terrain.dp??5} DP threshold`;
  if(terrain.kind==="obstacle"&&terrain.immovable)return `${label}, cannot be carried`;
  return label;
}

const climbOptions=(chosen,none)=>[["",none],...Object.keys(CLIMBING_TASKS).map(key=>[key,climbGradeText(key)])].map(([value,label])=>({value,label,selected:value===String(chosen??"")}));

// The whole form view for one Region's saved source data. `values` is the
// GM's unsaved draft, or null to show the saved tag.
export function terrainRegionFormView({source,isGM,values=null}) {
  const saved=source?.flags?.[ID]?.terrain??null;
  const current={...terrainFormValues(saved),...(values??{})};
  const hasRange=Boolean(obstacleRange(source?.elevation??{}));
  if(hasRange)current.heightFeet="";
  let ignored="";
  if(saved) {
    const {unsupported}=sceneTerrainRegions([{id:"region",name:"Region",shapes:source?.shapes,outline:source?.outline,terrain:saved}],1);
    if(unsupported.length)ignored=`Movement ignores the saved tag: ${unsupported[0].reason}`;
  }
  let problem="";
  if(!isGM)problem=TERRAIN_GM_ONLY;
  else {
    const data=terrainFormData(current);
    if(data!==null){const {problem:reason}=terrainTagAdmission(source,data);if(reason)problem=terrainTagRefusal(reason);}
  }
  const kind=String(current.kind??"");
  // A saved kind this version does not know stays selected, so saving cannot
  // silently turn it into "No terrain"; the admission explains it instead.
  const options=Object.entries(TERRAIN_KIND_LABELS).map(([value,label])=>({value,label,selected:value===kind}));
  if(!Object.hasOwn(TERRAIN_KIND_LABELS,kind))options.push({value:kind,label:`Unrecognised kind: ${kind}`,selected:true});
  return {
    gm:Boolean(isGM),
    needsHeight:["fixedObstacle","crashBarrier"].includes(kind)&&!hasRange,
    saved:saved?`Saved: ${describeTerrain(saved)}.`:"No terrain tag is saved on this Region.",
    ignored,problem,
    options,
    values:{heightFeet:current.heightFeet??"",depthFeet:current.depthFeet??"",widthFeet:current.widthFeet??"",hasRamp:checked(current.hasRamp),immovable:checked(current.immovable),dp:current.dp??"",collapseAt:current.collapseAt??"",wall:String(current.wall??""),wallOptions:[["","Not an arena wall"],["low","Low wall"],["heavy","Heavy wall"],["building","Building footprint"]].map(([value,label])=>({value,label,selected:value===String(current.wall??"")})),dm:String(current.dm||DEFAULT_OBSTACLE_DM),dmOptions:OBSTACLE_DMS.map(value=>({value,label:value===DEFAULT_OBSTACLE_DM?`${value} (default)`:value,selected:value===String(current.dm||DEFAULT_OBSTACLE_DM)})),angle:current.angle??"",direction:current.direction??"",steep:checked(current.steep),downhill:current.downhill??"",slopeMph:current.slopeMph??"",steepSideways:checked(current.steepSideways),climbOptions:climbOptions(current.climb,"Not climbable"),climbGradeOptions:climbOptions(current.climbGrade,"Choose a grade"),climbFeet:current.climbFeet??"",climbHeight:current.climbHeight??"",ceilingDp:current.ceilingDp??""},
    show:{building:kind==="fixedObstacle"&&current.wall==="building",water:kind==="water",ditch:kind==="ditch",obstacle:kind==="obstacle",fixedObstacle:kind==="fixedObstacle",ramp:kind==="ramp",shoulder:kind==="shoulder",curb:kind==="curb",crashBarrier:kind==="crashBarrier",banked:kind==="banked",slope:kind==="slope",climb:kind==="climb",woods:kind==="woods",brush:kind==="brush",hole:kind==="hole",pit:kind==="pit",ceiling:kind==="ceiling"}
  };
}

// Reads the draft from the form's own controls.
export function readTerrainForm(root) {
  const field=name=>root.querySelector(`[name="${name}"]`);
  return {kind:field("kind")?.value??"",heightFeet:field("heightFeet")?.disabled?"":field("heightFeet")?.value??"",depthFeet:field("depthFeet")?.value??"",widthFeet:field("widthFeet")?.value??"",hasRamp:field("hasRamp")?.checked===true,immovable:field("immovable")?.checked===true,dp:field("dp")?.value??"",collapseAt:field("collapseAt")?.value??"",wall:field("wall")?.value??"",dm:field("dm")?.value??"",angle:field("angle")?.value??"",direction:field("direction")?.value??"",steep:field("steep")?.checked===true,downhill:field("downhill")?.value??"",slopeMph:field("slopeMph")?.value??"",steepSideways:field("steepSideways")?.checked===true,climb:field("climb")?.value??"",climbGrade:field("climbGrade")?.value??"",climbFeet:field("climbFeet")?.value??"",climbHeight:field("climbHeight")?.value??"",ceilingDp:field("ceilingDp")?.value??""};
}

// Puts a draft back into the form's controls (after a re-render).
export function writeTerrainForm(root,values) {
  const field=name=>root.querySelector(`[name="${name}"]`);
  for(const name of ["kind","heightFeet","depthFeet","widthFeet","dp","wall","collapseAt","angle","direction","downhill","slopeMph","climb","climbGrade","climbFeet","climbHeight","ceilingDp"]){const input=field(name);if(input)input.value=String(values?.[name]??"");}
  {const input=field("dm");if(input)input.value=String(values?.dm||DEFAULT_OBSTACLE_DM);}
  for(const name of ["hasRamp","immovable","steep","steepSideways"]){const input=field(name);if(input)input.checked=values?.[name]===true;}
}

// Updates the explanation and which kind's inputs are present, without a
// re-render, so focus stays where the GM is typing. Inputs of other kinds are
// hidden and disabled, so they are neither focusable nor submitted.
export function applyTerrainFormView(root,view) {
  const problem=root.querySelector("[data-terrain-problem]");
  if(problem&&problem.textContent!==view.problem)problem.textContent=view.problem;
  for(const group of root.querySelectorAll("[data-terrain-field]")) {
    const shown=group.dataset.terrainField==="heightFeet"?view.needsHeight:view.show[group.dataset.terrainField]===true;
    group.hidden=!shown;
    for(const input of group.querySelectorAll("input, select"))input.disabled=!shown;
  }
}

// Shows a pending save at once: the form is marked busy, its controls are
// disabled so the draft cannot change under the write, and the status and
// error are announced. The re-render after the save restores the controls.
export function applyTerrainPending(root,{terrainPending,terrainStatus,terrainError}) {
  if(!root)return;
  const busy=root.querySelector("[data-terrain-busy]");
  if(busy){if(terrainPending)busy.setAttribute("aria-busy","true");else busy.removeAttribute("aria-busy");}
  // Only the form's own controls: the window's header buttons stay usable.
  if(terrainPending&&busy)for(const control of busy.querySelectorAll("select, input, button"))control.disabled=true;
  const status=root.querySelector("[data-terrain-status]"),error=root.querySelector("[data-terrain-error]");
  if(status)status.textContent=terrainStatus;
  if(error)error.textContent=terrainError;
}

// Sends one save or removal, ignoring a second one while the first is pending.
// On success the status names what is saved and the error clears; on failure
// the service's message is the error. Focus returns to the activating control (Save by default)
// only if it was inside the form. `render` refreshes the form afterwards.
export async function runTerrainSave(app,data,{configure,render,control=null}) {
  if(app.terrainPending)return false;
  app.terrainPending=true;app.terrainError="";app.terrainStatus=data===null?"Removing the terrain tag…":"Saving terrain…";
  const root=app.element,doc=root?.ownerDocument;
  const hadFocus=Boolean(doc&&root?.contains?.(doc.activeElement));
  applyTerrainPending(root,app);
  let saved=false;
  try {
    await configure(data,app.terrainSnapshot);
    app.terrainDraft=null;app.terrainStatus=data===null?"Terrain tag removed.":`Terrain saved: ${describeTerrain(data)}.`;saved=true;
  } catch(error) {
    app.terrainStatus="";
    app.terrainError=typeof error?.message==="string"&&error.message.trim()?error.message:"The terrain tag could not be saved.";
  } finally {app.terrainPending=false;}
  await render();
  // Only if focus is still in the form (or fell to the page when the form
  // re-rendered); a GM who moved to another window keeps their place.
  const active=doc?.activeElement;
  if(hadFocus&&(!active||active===doc.body||app.element?.contains?.(active))){const target=app.element?.querySelector(control??'[data-terrain-save]');target?.focus?.();}
  return saved;
}
