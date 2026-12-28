// SPDX-License-Identifier: GPL-3.0-only
// The fields the Tactical Bar's trays show (#950): labels, limits, choices and values, from plain drafts only.
// The dispatcher reads them back by their field name, and the gameplay services decide what they do.
import {movementInputHint,movementInputLimits,movementInputView,movementNumberKeys} from "./movement-inputs.mjs";
import {PEDESTRIAN_PACES} from "../rules/pedestrians.mjs";
import {personalImpairment} from "../rules/personal-effects.mjs";
import {COLLISION_TYPES} from "../rules/collision-contact.mjs";
import {DELUXE_MANEUVERS} from "../rules/deluxe/movement.mjs";

// A refused entry keeps its text, so the field shows what has to be corrected.
function number(field,label,value,{limits={},errors={},key=field,...data}={}) {
  const bad=errors[key];
  return {field,label,value:bad?String(bad.value??""):value===undefined||value===null?"":String(value),
    min:limits.min??"",max:limits.max??"",step:limits.step??"any",hasMin:limits.min!==undefined,hasMax:limits.max!==undefined,
    invalid:Boolean(bad),error:bad?.error??"",...data};
}
const choices=(rows,selected)=>rows.map(([value,label])=>({value,label,selected:value===selected}));
/** Only the refusals of fields the dispatcher still holds back. */
export const currentErrors=(fieldErrors={},invalidFields=null)=>Object.fromEntries(Object.entries(fieldErrors).filter(([key])=>invalidFields?.has?.(key)));

const SPECIALS=[["bootlegger","Bootlegger reversal"],["tStop","Sideways emergency stop"]];
// Deluxe 1985 has set maneuvers rather than free angles: each entry is the amount, the maneuver and its name.
const DELUXE_STEPS={bend:["angle",[[45,"bend"],[90,"tightBend"]]],swerve:["angle",[[15,"swerve"],[30,"hardSwerve"]]],drift:["drift",[[.25,"drift"],[.5,"steepDrift"]]]};
/** The nearest maneuver the edition has, in the direction drafted. Free amounts are kept elsewhere. */
export function deluxeStep(kind,values={}) {
  const [key,steps]=DELUXE_STEPS[kind]??[];
  if(!key)return null;
  const value=Number(values[key]),size=Math.abs(value),[amount,name]=steps.find(([step])=>step===size)??steps[0];
  return {key,kind:name,value:value<0?-amount:amount};
}
function deluxeField(kind,values) {
  const step=deluxeStep(kind,values);
  if(!step)return null;
  const [,steps]=DELUXE_STEPS[kind],unit=step.key==="angle"?"°":'"';
  return {field:step.key,label:step.key==="angle"?"Turn":"Drift",options:choices([-1,1].flatMap(side=>steps.map(([amount,name])=>
    [String(side*amount),`${amount}${unit} ${side<0?"left":"right"} (D${DELUXE_MANEUVERS[name].difficulty})`])),String(step.value))};
}
/** The entries the drafted maneuver takes, and the situational road modifier kept apart. */
export function moveInputs({kind="straight",special="",move={},road,errors={},deluxe=false}={}) {
  const resolved=kind==="special"?special:kind;
  const isSpecial=kind==="special",specials=choices(deluxe?SPECIALS.slice(0,1):SPECIALS,special);
  if(["evenOut","holdMovement","skipMovement"].includes(kind)||isSpecial&&!special)
    return {fields:[],step:null,isSpecial,specials,hint:isSpecial?"Choose a special maneuver.":"",showRoad:false,road:null};
  const limits=movementInputLimits(resolved),view=movementInputView(resolved),keys=movementNumberKeys(resolved);
  const labels={distance:"Distance (inches)",angle:view.angleLabel,drift:"Drift (inches, +right / -left)"};
  return {
    isSpecial,specials,step:deluxe?deluxeField(resolved,move):null,hint:deluxe&&DELUXE_STEPS[resolved]?"This maneuver uses one inch of movement.":movementInputHint(resolved),
    // The attached skid has its own buttons.
    fields:keys.filter(key=>labels[key]&&!(deluxe&&DELUXE_STEPS[resolved]?.[0]===key)).map(key=>number(key,labels[key],move[key],{limits:resolved==="pivot"&&key==="distance"?{min:0,max:.25}:limits[key],errors})),
    showRoad:keys.includes("road"),road:number("road","Additional road modifier",road,{limits:limits.road,errors})
  };
}

/** What the last preview said, in words. The drawn counter is the map's. */
export function previewReadout(preview) {
  if(!preview||preview.point)return null;
  const text=String(preview.publicMessage??"");
  if(!preview.ok)return {ok:false,text:text||"This move is not possible.",notes:[]};
  const inches=value=>`${Math.round(Number(value)*100)/100}"`;
  // The words repeat what the map marks: where the counter ends and each thing in its way.
  const round=value=>Number(Number(value).toFixed(3)),at=({x,y})=>[x,y].every(Number.isFinite)?` at X ${round(x)}, Y ${round(y)}`:"";
  const {pose={},hazards=[],pedestrians=[]}=preview,ends=at(pose);
  const people=pedestrians.map(row=>row.name??row).filter(name=>!hazards.some(row=>row.kind==="pedestrian"&&row.name===name));
  return {ok:true,text:[Number.isFinite(preview.difficulty)?`Difficulty D${preview.difficulty}`:"",
    Number.isFinite(preview.spent)&&Number.isFinite(preview.allowance)?`${inches(preview.spent)} of ${inches(preview.allowance)} used this phase`:"",
    ends?`Ends${ends}${Number.isFinite(pose.rotation)?`, facing ${round(pose.rotation)}°`:""}`:""].filter(Boolean).join(" · ")||text,
  notes:[...new Set([...hazards.map(row=>`${row.kind==="pedestrian"?"Person in the path":"In the way"}: ${row.name}${at(row)}`),...people.map(name=>`Person in the path: ${name}`)])]};
}

export const AIM_PARTS=Object.freeze([
  ["body","Body"],["tire","Tire"],["turret","Turret"],["turretBack","Back turret (bus or truck bed)"],["sponson-left","Left side turret"],
  ["sponson-right","Right side turret"],["sponson-rear","Rear-facing turret"],["bedBox","Armored weapon box (open-bed truck)"],["pod","Weapon pod (from its side)"],
  ["searchlight","Searchlight"],["rack","Cargo rack"],["station","Earth station (set up)"],["solarPanel","Solar panel (out)"],["carrier","Car-top carrier"],
  ["rider","Cycle rider (from the side)"],["pintle","Standing weapon"],["sunroof","Person in sunroof"],["convertible","Convertible occupant"],["ground","Ground square"]
]);
const AIM_SIDES=[["auto","From the map"],["front","Front"],["right","Right"],["rear","Rear"],["left","Left"]];
/** The aim part as the attack commands take it: some choices are a turret and its place. */
export function aimPayload(part="body") {
  if(part==="turretBack")return {targetType:"turret",turretPlace:"turretBack"};
  if(String(part).startsWith("sponson-"))return {targetType:"turret",turretPlace:part.slice(8)};
  return {targetType:part};
}
export function aimInputs({fireDraft={},personal=false,errors={}}={}) {
  const part=fireDraft.targetType??"body",whole={min:1,step:1};
  const fields=[
    ...(part==="tire"?[number("tire","Target tire number",fireDraft.tire,{limits:whole,errors})]:[]),
    ...(part==="searchlight"?[number("searchlightNumber","Searchlight number",fireDraft.searchlightNumber,{limits:whole,errors})]:[]),
    ...(part==="convertible"?[number("crewPosition","Occupant number",fireDraft.crewPosition,{limits:whole,errors})]:[]),
    ...(part==="ground"?[number("groundX","Ground X (inches)",fireDraft.groundX,{errors}),number("groundY","Ground Y (inches)",fireDraft.groundY,{errors})]:[])
  ];
  return {parts:choices(AIM_PARTS.filter(([value])=>!personal||value!=="ground"),part),sides:choices(AIM_SIDES,fireDraft.side??"auto"),
    isGround:part==="ground",showSide:part!=="ground",fields};
}

/** A weapon's own situational modifier: the ledger holds one weapon's at a time. */
export function weaponModifier({weaponId="",personal=false,ledger=null,errors={}}={}) {
  const field=personal?"personalModifier":"modifier",mine=ledger?.scope?.weaponId===weaponId;
  return number(field,"Situational modifier to hit",mine?ledger.getOverride?.(field)?.usedValue:"",{limits:{step:1},errors:mine?errors:{},weaponId});
}

export function grenadeInputs({items=[],draft={},target=null,ledger=null,descriptor=null,errors={}}={}) {
  const rows=items.filter(item=>item?.system?.kind==="personalGrenade"&&Number(item.system.charges?.value??1)>0).map(item=>({id:String(item.id),name:String(item.name)}));
  const mine=ledger?.scope?.command==="throwGrenade",held=field=>mine?ledger.getOverride?.(field)?.usedValue:"";
  const reason=rows.length?descriptor?.available?"":descriptor?.availability?.reason??"Throwing is not possible now.":"No grenade ready to throw.";
  return {
    items:rows.map(row=>({...row,disabled:Boolean(reason),disabledReason:reason})),hasItems:rows.length>0,available:!reason,disabledReason:reason,
    fields:[number("grenadeX","Lands at X (inches)",draft.x,{errors}),number("grenadeY","Lands at Y (inches)",draft.y,{errors})],
    canUseTarget:Boolean(target?.pose),targetName:String(target?.name??""),
    exact:[number("grenadeModifier","Situational modifier to hit",held("grenadeModifier"),{limits:{step:1},errors}),
      number("throwOffset","Target height above your feet (feet, negative below)",held("throwOffset"),{limits:{step:1},errors})]
  };
}

const PACE_LABELS={run:"Run",sprint:"Sprint",stationary:"Stay still",crawl:"Crawl",rest:"Rest"};
/** Pace and posture for someone on foot. The service checks each change and its refusal is shown. */
export function paceInputs({actor,draft=null,errors={}}={}) {
  const system=actor?.system??{},walk=system.pedestrian??{},limit=Number(actor?.runningLimit??25);
  const offered=PEDESTRIAN_PACES.filter(pace=>!personalImpairment(system).crawlOnly||!["run","sprint"].includes(pace));
  const wanted=draft?.pace??walk.pace??"run",pace=offered.includes(wanted)?wanted:offered[0];
  const speed=draft?.speed??Math.min(walk.speed??limit,limit);
  return {pace,speed,paces:choices(offered.map(value=>[value,PACE_LABELS[value]]),pace),current:PACE_LABELS[walk.pace??"run"],
    prone:Boolean(walk.prone),running:pace==="run"?number("runSpeed","Running speed (mph)",speed,{limits:{min:0,max:limit,step:2.5},errors}):null};
}

/** A sideswipe's direction as the collision command takes it. */
export const oppositeDirections=direction=>direction==="same"?false:direction==="opposite"?true:direction??"auto";
/** The one contact a "this vehicle rammed" answer was given for. */
export const rammerContact=c=>JSON.stringify([c.contactKey,c.tokenAUuid,c.tokenBUuid,c.geometryRevision??null]);
// The box, the preview and the command all read this, so a tick counts only for the contact it was made for.
export const rammerTicked=(ui,c)=>Boolean(c.rammerConfirmed||ui.rammerConfirmed&&ui.rammerContact===rammerContact(c));
const MAP=["auto","From the map"],FACES=[MAP,["front","Front"],["right","Right"],["rear","Rear"],["left","Left"]];
const TYPE_LABELS={"head-on":"Head-on","rear-end":"Rear-end","t-bone":"T-bone",sideswipe:"Sideswipe"};
export function collisionInputs({ledger=null,boundary=false,places={}}={}) {
  // A long vehicle or truck may be struck on more places than the four faces.
  const faces=named=>named?.length?[MAP,...named]:FACES;
  const mine=ledger?.scope?.command==="collision",held=field=>mine?ledger.getOverride?.(field)?.usedValue??"auto":"auto";
  return [
    ...(boundary?[]:[{field:"type",label:"Collision type",options:choices([MAP,...COLLISION_TYPES.map(type=>[type,TYPE_LABELS[type]??type])],held("type"))}]),
    {field:"sideA",label:"Own impact facing",options:choices(faces(places.A),held("sideA"))},
    {field:"sideB",label:"Opponent impact facing",options:choices(faces(places.B),held("sideB"))},
    {field:"direction",label:"Sideswipe direction",options:choices([MAP,["same","Same direction"],["opposite","Opposite direction"]],held("direction"))}
  ];
}

/** Rows for the composer: names rather than document ids, and a rocket count for each target. */
export function salvoRows(groups,{targets=[],errors={}}={}) {
  const names=new Map(targets.map(row=>[row.uuid,row.name]));
  return groups.map(group=>({...group,targetName:group.targetUuid?names.get(group.targetUuid)??"Counter out of view":"No target",
    countField:number("salvoCount","Rockets",group.count,{limits:{min:1,max:6,step:1},errors,key:"salvoCount:"+group.groupId,groupId:group.groupId}),
    targets:group.isPrimary?[]:[{value:"",label:"Choose a target",selected:!group.targetUuid},...targets.map(row=>({value:row.uuid,label:row.name,selected:row.uuid===group.targetUuid}))]}));
}
