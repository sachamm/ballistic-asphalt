// SPDX-License-Identifier: GPL-3.0-only
import {specializedRows} from "./tactical-bar-specialized.mjs";
// Pure zero-Foundry view-model builder for the Tactical Bar, inactive GM Encounter Launcher,
// contextual Action Tray, docked panel/drawer slot, and space-recovery controls
// (UI/UX Workbench Spec v10.1 §§2.1-2.5, 3.1-3.4, 4.2, 7.2; #888).
import {computeTacticalBarLayout,computeRow1Folding,computeRow2Folding,computeExpandedDockPanel,resolveSpaceRecoveryControls} from "./tactical-bar-layout.mjs";
import {ACTIVE_GATE_STATUSES,COMMAND_GATE_TIMEOUT_MS,ENCOUNTER_GATE_KEY,MAP_CHANGED_REVALIDATING_NOTICE,MODE_PRIORITY_ORDER,PHASE5_DISCARD_WARNING,REMOTE_GUIDANCE_CONTROL_REFUSAL,REMOTE_OPERATOR_PHYSICAL_REFUSAL,commandGateKey,phaseEndRecoveryControls,projectOccupantsAndOperator,remoteReceiverControlRefusal,resolveTacticalMode,serializeCollisionOverridePayload} from "./tactical-bar-state.mjs";
import {actionFeedbackText,actionStatusLabel} from "./action-feedback.mjs";
import {CONTROLLED_SKID_COSTS,HIDDEN_MOVER_NOTICE,brakeLadderFor,encounterActionDescriptors,movementWarnings,projectParticipantMovement,projectPhaseObligations} from "./view-models/encounter-actions.mjs";
import {ammunitionSupply} from "../rules/ammunition.mjs";
import {vehicleWeaponFireBlocker} from "../rules/weapon-readiness.mjs";
import {refitStock} from "../rules/armor-type-change.mjs";
import {DROPPED_KINDS,installedWorking} from "../rules/equipment.mjs";
import {evenOutRefusal} from "../services/evening-out.mjs";
import {pendingHitKey} from "../services/component-hits.mjs";
import {movementSchedule} from "../rules/movement.mjs";
import {endEncounterBlocker,nextPhaseBlocker,outstandingRecovery,startEncounterBlocker} from "../rules/encounter-readiness.mjs";
import {PIVOT_LABELS,pivotChoices} from "../rules/vehicle-impact.mjs";
import {CLASSIC_RULESET,isDeluxeRuleset,phasesPerTurn} from "../rules/ruleset.mjs";
import {buildPhaseChart,projectPedestrianSchedule} from "../rules/phase-chart.mjs";
import {halfMoveChoice} from "./movement-inputs.mjs";
import {damageTiming,rulesetBadge} from "./ruleset-view.mjs";
import {COLLISION_TYPES,contactAdmission} from "../rules/collision-contact.mjs";
import {isOversizedBody} from "../rules/oversized.mjs";
import {helicopterClimbDeduction} from "../rules/helicopters.mjs";
import {aimInputs,collisionInputs,currentErrors,grenadeInputs,moveInputs,paceInputs,previewReadout,rammerTicked,salvoRows,weaponModifier} from "./tactical-bar-inputs.mjs";
import {buildSideElevation} from "./view-models/side-elevation-vm.mjs";
import {phaseTurnState} from "../rules/movement-readiness.mjs";
import {WEAPON_CONCEALMENT_NOTICE} from "./weapon-concealment.mjs";

const EPS=1e-8;
// A bar state without a named edition is an older, Classic one; encounter() names it for every live state.
const editionOf=state=>state?.rules?.ruleset||CLASSIC_RULESET;
export const TACTICAL_BAR_APP_ID="ba-tactical-bar";
export const TACTICAL_BAR_TEMPLATE="systems/ballistic-asphalt/templates/tactical-bar.hbs";
export const TACTICAL_BAR_ROOT_ATTR="data-ba-app-root";
export const BAR_ACTION_PREFIX="bar";
export const BAR_RESERVED_ACTIONS=Object.freeze(["close","tab","toggleControls"]);
export const NO_SCENE_VIEWED_LABEL="No scene viewed — world vehicles only";
export const UNBOUND_SCENE_LABEL="No fixed encounter scene";
export const DEFAULT_DRAWER_ID="ba-participant-drawer";

export const MOVE_SLOT_DEFS=Object.freeze([
  ["straight","Straight"],["bend","Bend"],["drift","Drift"],["swerve","Swerve"],
  ["pivot","Pivot"],["evenOut","Even out"],["holdMovement","Let others go first","barHoldMovement"],
  ["special","Special / Stop"],["skipMovement","Waive movement","barSkipMovement"]
].map(([id,label,action="barSelectMoveSlot"],i)=>Object.freeze({
  slot:i+1,id,label,action,allowsSkid:id==="bend"||id==="swerve",...(id==="skipMovement"?{gmOnly:true}:{})
})));

export const ON_FOOT_COMPASS_CELLS=Object.freeze([
  "north-west","north","north-east","west","","east","south-west","south","south-east"
].map((dir,i)=>{
  const id=dir?dir.split("-").map(d=>d[0]).join(""):"stay";
  const label=dir?id.toUpperCase():"Done";
  const ariaLabel=label+" \u2014 "+(dir?"Step "+dir:"Decline remaining steps");
  return Object.freeze({id,label,ariaLabel,dx:i%3-1,dy:Math.floor(i/3)-1,isCenter:!dir});
}));

export const COLLISION_STAGES=Object.freeze(["contact","boundary","gm-resolution","pending-push"]);

const MODE_SHORT_CODES=Object.freeze({"gm-recovery":"GM","forced-state":"F!","pending-push":"P","on-foot":"FT",fire:"F",move:"M"});
const MODE_LABELS=Object.freeze({"gm-recovery":"GM Recovery","forced-state":"Forced State","pending-push":"Push Pivot","on-foot":"On Foot",fire:"Fire",move:"Move"});
const COLLISION_TYPE_LABELS=Object.freeze({"head-on":"Head-on","rear-end":"Rear-end","t-bone":"T-bone",sideswipe:"Sideswipe"});
const SKID_DISTANCES=Object.freeze([
  Object.freeze({value:0.25,label:'1/4"'}),Object.freeze({value:0.5,label:'1/2"'}),
  Object.freeze({value:0.75,label:'3/4"'}),Object.freeze({value:1,label:'1"'})
]);

const round2=v=>Math.round(Number(v||0)*100)/100;
const formatInches=v=>`${round2(v)}"`;
const shortIdentity=(name,max=20)=>{const full=String(name??"").trim()||"No counter selected";return full.length>max?`${full.slice(0,max-1)}…`:full;};
const sanitizeHiddenRepeat=(reason,hiddenBlocking)=>{const text=String(reason??"");return hiddenBlocking&&text===HIDDEN_MOVER_NOTICE?"Waiting on turn order.":text;};

function statusToneFor(status) {
  if(status==="complete"||status==="ready")return "ok";
  if(["partial","unconfirmed","outcome-unknown","not-sent"].includes(status))return "warn";
  if(["failed","blocked","unsupported"].includes(status))return "crit";
  if(["checking","saving","submitting","pending","running"].includes(status))return "info";
  return "dead";
}

function normalizeTextList(items) {
  return (Array.isArray(items)?items:[]).filter(Boolean).map((entry,index)=>typeof entry==="string"
    ?{id:`item-${index+1}`,text:entry,kind:"note"}
    :{id:String(entry.id??`item-${index+1}`),text:String(entry.text??entry.reason??entry.message??""),remedy:String(entry.remedy??""),kind:String(entry.kind??"note"),code:String(entry.code??""),vehicleUuids:Array.isArray(entry.vehicleUuids)?[...entry.vehicleUuids]:[]}
  ).filter(entry=>entry.text);
}

function analyzeCandidateOccupancy(candidates,actors) {
  const vehicles=(Array.isArray(candidates)?candidates:[]).filter(a=>a?.type==="vehicle"&&!a.system?.destroyed);
  const byId=new Map((Array.isArray(actors)?actors:[]).filter(a=>a?.id).map(a=>[a.id,a]));
  const occupantVehicles=new Map(),reservationVehicles=new Map(),equipmentOwners=new Map();
  const conflicts=[],reservationNotes=[];

  for(const vehicle of vehicles) {
    const projected=projectOccupantsAndOperator({vehicle,actors,state:null});
    for(const person of projected.physicalOccupants) {
      const list=occupantVehicles.get(person.uuid)??[];list.push(vehicle);occupantVehicles.set(person.uuid,list);
    }
    const crewIds=new Set([
      ...(vehicle.system?.crew??[]).map(m=>m?.actorId).filter(Boolean),
      ...(vehicle.system?.sidecar?.attached&&!vehicle.system?.sidecar?.jettisoned&&vehicle.system?.sidecar?.passengerId?[vehicle.system.sidecar.passengerId]:[])
    ]);
    for(const id of crewIds) {
      const person=byId.get(id);if(!person)continue;
      const list=reservationVehicles.get(person.uuid)??[];list.push(vehicle);reservationVehicles.set(person.uuid,list);
    }
    for(const item of vehicle.items??[]) {
      const key=item?.uuid??item?.sourceUuid??"";if(!key)continue;
      const list=equipmentOwners.get(key)??[];list.push({vehicle,item});equipmentOwners.set(key,list);
    }
  }

  for(const [personUuid,list] of occupantVehicles.entries()) {
    if(list.length<2)continue;
    const person=actors.find(a=>a?.uuid===personUuid);
    const names=list.map(v=>v.name||v.uuid).join(" and ");
    conflicts.push({
      id:`occupancy:${personUuid}`,kind:"physical-occupancy",personUuid,personName:String(person?.name??personUuid),
      vehicleUuids:list.map(v=>v.uuid),
      text:`${person?.name??personUuid} is physically occupying multiple candidate vehicles (${names}).`,
      remedy:"Open the occupancy conflict diagnostic or Repair Roster to choose one starting vehicle."
    });
  }
  for(const [itemUuid,entries] of equipmentOwners.entries()) {
    if(entries.length<2)continue;
    const names=entries.map(e=>e.vehicle.name||e.vehicle.uuid).join(" and ");
    conflicts.push({
      id:`equipment:${itemUuid}`,kind:"shared-equipment",itemUuid,vehicleUuids:entries.map(e=>e.vehicle.uuid),
      text:`Shared equipment record (${entries[0].item?.name??itemUuid}) appears on multiple candidate vehicles (${names}).`,
      remedy:"Open the conflict diagnostic to separate the shared equipment record before starting."
    });
  }
  for(const [personUuid,list] of reservationVehicles.entries()) {
    if(list.length<2||(occupantVehicles.get(personUuid)?.length??0)>=2)continue;
    const person=actors.find(a=>a?.uuid===personUuid);
    const occupied=occupantVehicles.get(personUuid)?.[0]??null;
    for(const other of list.filter(v=>!occupied||v.uuid!==occupied.uuid)) {
      reservationNotes.push({
        id:`reservation:${personUuid}:${other.uuid}`,kind:"reservation-note",personUuid,vehicleUuid:other.uuid,
        text:`${person?.name??personUuid} also has a reserved place in ${other.name||other.uuid}.`
      });
    }
  }
  return {conflicts,reservationNotes};
}

/** Pure builder for the Inactive GM Encounter Launcher (Spec §§3.1, 4.2). */
export function buildInactiveLauncherContext({state=null,user={isGM:false},scene=null,candidates=[],actors=[],launcher={}}={}) {
  if(!user?.isGM)return {visible:false,canStart:false,candidates:[],warnings:[],refusals:[]};
  const isGM=Boolean(user?.isGM),hasScene=Boolean(scene&&scene.id);
  const effectiveCandidates=Array.isArray(launcher.candidates)?launcher.candidates:(Array.isArray(candidates)?candidates:[]);
  const eligible=effectiveCandidates.filter(a=>a&&!a.system?.destroyed);
  const vehicleCount=eligible.filter(a=>a.type==="vehicle").length;
  const pedestrianCount=eligible.filter(a=>a.type==="driver").length;
  const sceneSummary=hasScene
    ?`Viewed scene: ${scene.name||scene.id} (${vehicleCount} vehicle${vehicleCount===1?"":"s"}, ${pedestrianCount} pedestrian${pedestrianCount===1?"":"s"})`
    :NO_SCENE_VIEWED_LABEL;

  const startBlock=startEncounterBlocker({user,state:state??{active:false},candidates:effectiveCandidates,scene:hasScene});
  const occupancy=analyzeCandidateOccupancy(effectiveCandidates,actors);
  const allConflicts=[...occupancy.conflicts,...normalizeTextList(launcher.conflicts)];
  const autoPaidArmor=eligible
    .filter(a=>a.type==="vehicle"&&a.system?.initialized&&(a.system.service?.armorStock??[]).filter(refitStock).reduce((n,e)=>n+(e.remainingPoints??0),0))
    .map(a=>({
      id:`paid-armor:${a.uuid||a.name}`,kind:"paid-armor",
      text:`${a.name||a.uuid} has paid but uninstalled armor stock that must be installed or cleared before starting.`,
      remedy:"Install it, or clear the paid armor record, under Campaign service on the vehicle's sheet.",vehicleUuid:a.uuid
    }));
  const paidArmorIssues=launcher.paidArmorIssues?normalizeTextList(launcher.paidArmorIssues):autoPaidArmor;
  const legacyConflicts=normalizeTextList(launcher.legacyConflicts);

  const refusals=[
    ...(startBlock?[{id:"start-blocker",kind:"admission",text:startBlock.reason,remedy:startBlock.remedy||""}]:[]),
    ...allConflicts,
    ...paidArmorIssues.map(item=>({...item,kind:"paid-armor"})),
    ...normalizeTextList(launcher.recordMismatches).map(item=>({...item,kind:"record-mismatch"})),
    ...normalizeTextList(launcher.unsupportedRecords).map(item=>({...item,kind:"unsupported-rules"}))
  ];
  const warnings=[
    ...eligible.filter(a=>a.type==="vehicle"&&a.system?.initialized===false).map(a=>({
      id:`unbuilt:${a.uuid||a.name}`,kind:"unbuilt",text:`${a.name||a.uuid} is unbuilt and will join without a working power unit.`
    })),
    ...occupancy.reservationNotes,
    ...normalizeTextList(launcher.warnings)
  ];
  const hasOccupancyConflict=allConflicts.length>0;
  const hasLegacyReconciliation=Boolean(launcher.showLegacyReconciliation||legacyConflicts.length>0);

  return {
    visible:isGM,isGM,hasScene,isWorldVehiclesOnly:!hasScene,
    sceneId:hasScene?String(scene.id):"",sceneName:hasScene?String(scene.name||scene.id):"",
    sceneSummary,showViewScene:!hasScene,candidateCount:eligible.length,vehicleCount,pedestrianCount,
    candidates:eligible.map(a=>({uuid:String(a.uuid??""),name:String(a.name??""),type:a.type==="driver"?"driver":"vehicle",unbuilt:a.type==="vehicle"&&a.system?.initialized===false})),
    refusals,warnings,hasRefusals:refusals.length>0,hasWarnings:warnings.length>0,
    checklistCount:refusals.length+warnings.length,checklistExpanded:Boolean(launcher.checklistExpanded||refusals.length>0),
    hasOccupancyConflict,conflicts:allConflicts,showConflictDiagnostic:isGM&&hasOccupancyConflict,
    showRepairRoster:isGM&&hasOccupancyConflict,hasLegacyReconciliation,legacyConflicts,
    showLegacyReconciliation:isGM&&hasLegacyReconciliation,canStart:isGM&&refusals.length===0,
    startLabel:"Start scene encounter",startDisabledReason:refusals[0]?.text??""
  };
}

// What the last command said belongs to the phase it was sent in.
const endedReport=(entry,state)=>Boolean(entry?.phase!=null&&state?.active&&entry.phase!==`${state.id}:${state.turn}:${state.phase}`&&["complete","failed","blocked"].includes(entry.status));

/** Pure builder for the compact Row 1 GateBadge (Spec §§3.1-3.2). */
export function buildGateBadgeContext({state=null,mode="move",gateEntry=null,hasActiveGM=true,gmViewingOtherScene=false,boundScene=false,now=null,moveOwed=false}={}) {
  const active=Boolean(state?.active),modeCode=MODE_SHORT_CODES[mode]??"M";
  const clockLabel=active?`T${state.turn}·P${state.phase}${isDeluxeRuleset(editionOf(state))?`/${phasesPerTurn(editionOf(state))}`:""} · ${modeCode}`:"Inactive";
  const rawStatus=gateEntry?.status??(active?"ready":"inactive");
  // A finished command beside a move still owed would read as a finished move, so the badge names the move instead.
  const hasGateStatus=Boolean(gateEntry&&gateEntry.status)&&!endedReport(gateEntry,state)&&!(active&&moveOwed&&mode==="move"&&gateEntry.status==="complete");
  const statusLabel=hasGateStatus?actionStatusLabel(rawStatus):(active?MODE_LABELS[mode]??"Ready":"Inactive");
  const feedbackText=gateEntry?actionFeedbackText({action:gateEntry.action,actorUuid:gateEntry.actorUuid,stage:gateEntry.status,error:gateEntry.error},gateEntry.status,{ruleset:editionOf(state)}):"";
  const timedOut=Boolean(gateEntry&&Number.isFinite(now)&&Number.isFinite(gateEntry.startedAt)&&["checking","saving","submitting","pending","running"].includes(gateEntry.status)&&(now-gateEntry.startedAt>COMMAND_GATE_TIMEOUT_MS));
  const showUnlock=Boolean(gateEntry&&(gateEntry.status==="unconfirmed"||gateEntry.status==="outcome-unknown"||timedOut));
  const showOpenReport=Boolean(gateEntry?.canOpenReport&&gateEntry?.messageId);

  let availabilityNotice="";
  if(active&&!hasActiveGM)availabilityNotice="Waiting for active GM";
  else if(active&&boundScene&&gmViewingOtherScene)availabilityNotice="GM is viewing another scene";
  else if(active&&!boundScene)availabilityNotice=UNBOUND_SCENE_LABEL;

  const tone=hasGateStatus?statusToneFor(rawStatus):(availabilityNotice&&availabilityNotice!==UNBOUND_SCENE_LABEL?"warn":(mode==="gm-recovery"||mode==="forced-state"?"crit":"info"));
  return {
    refusal:hasGateStatus&&["failed","blocked"].includes(rawStatus)?String(gateEntry.refusal??""):"",
    clockLabel,modeCode,modeLabel:MODE_LABELS[mode]??"Move",status:rawStatus,statusLabel,feedbackText,
    tone,badgeClass:`ba-badge--${tone}`,hasGateEntry:Boolean(gateEntry),gateKey:gateEntry?.key??"",
    messageId:gateEntry?.messageId??"",showUnlock,showOpenReport,availabilityNotice,
    hasAvailabilityNotice:Boolean(availabilityNotice),isUnboundScene:active&&!boundScene
  };
}

const takenHalfMove=(turnState,state,ruleset)=>{
  const prefix=`${state.id}:${state.turn}:`,saved=turnState?.halfMovePhase;
  return isDeluxeRuleset(ruleset)&&typeof saved==="string"&&saved.startsWith(prefix)?Number(saved.slice(prefix.length)):null;
};
/** Pure builder for the forecast pip strip, one pip for each phase of the edition's turn (Spec §§2.2, 3.1, 7.2). */
export function buildPhasePipsContext({actor=null,state=null}={}) {
  if(!state?.active||!actor)return {visible:false,caption:"at current speed",caveat:"",summary:"",pips:[]};
  const currentPhase=Number(state.phase)||1,isVehicle=actor.type==="vehicle",towedOrCarried=Boolean(actor.towed||actor.carried);
  const ruleset=editionOf(state),perTurn=phasesPerTurn(ruleset);
  let schedule=Array(perTurn).fill(0),unavailable=false;
  if(isVehicle&&!towedOrCarried) {
    const speed=Number(actor.system?.speed??0);
    // A half move already taken this turn moves the short phase to where it was taken.
    try{schedule=movementSchedule(speed,{ruleset,halfMovePhase:takenHalfMove(actor.system?.turnState,state,ruleset)});}
    catch{try{schedule=movementSchedule(speed,{ruleset});}catch{unavailable=true;}}
  } else if(!isVehicle) {
    schedule=projectPedestrianSchedule(actor,state,{ruleset});
  } else unavailable=true;

  const local=isVehicle?phaseTurnState(actor.system?.turnState,state):null;
  const climbDeduct=isVehicle?helicopterClimbDeduction(actor.system?.turnState?.heli,currentPhase,`${state.id}:${state.turn}`):0;
  const pips=schedule.map((rawInches,index)=>{
    const phase=index+1,isCurrent=phase===currentPhase,inches=isCurrent?Math.max(0,rawInches-climbDeduct):rawInches;
    let pipState="zero";
    if(unavailable)pipState="unavailable";
    else if(phase<currentPhase)pipState=rawInches>EPS?"spent":"zero";
    else if(isCurrent&&local&&Number(local.spent??0)>=inches-EPS&&inches>EPS)pipState="spent";
    else if(inches>EPS)pipState="move";
    const label=unavailable?`Phase ${phase}: unavailable`:`Phase ${phase}: ${formatInches(inches)}${pipState==="spent"?" (spent)":""}`;
    return {phase,inches:round2(inches),inchesText:unavailable?"—":formatInches(inches),state:pipState,isCurrent,dotClass:`ba-phase-pip__dot--${pipState}`,label};
  });
  const caveat=[
    ...(towedOrCarried?["Towed or carried vehicle: forecast unavailable."]:[]),
    ...(climbDeduct>EPS?[`Helicopter climb deduction (-${formatInches(climbDeduct)}) applied this phase.`]:[])
  ].join(" ");
  return {visible:true,caption:"at current speed",caveat,summary:`${pips.map(p=>`P${p.phase} ${p.inchesText}`).join(", ")} at current speed`,pips};
}

function buildSpeedSection({actor,items,state,speedDraft={},canPushPlant=false,descriptors=[],errors={},phaseChart=null,viewerIsGM=false}) {
  const sys=actor?.system??{};
  const currentSpeed=Number(speedDraft.currentSpeed??sys.speed??0);
  const targetSpeed=Number(speedDraft.targetSpeed??currentSpeed);
  const delta=round2(targetSpeed-currentSpeed);
  const speedDesc=descriptors.find(d=>d.id==="speed")??null;
  const ladder=brakeLadderFor(sys,items,state);
  const towing=Boolean(speedDraft.towing??sys.towing?.trailerId??sys.tow?.trailerId);
  const brakeControl=installedWorking(items.filter(i=>i.system?.durability),"brakeControl");
  const deluxe=isDeluxeRuleset(editionOf(state));
  const turnKey=state?.active?`${state.id}:${state.turn}`:"";
  const accRevealed=deluxe&&turnKey&&state?.accStage?.revealedTurn===turnKey;
  const available=Boolean(speedDesc?.available??(!accRevealed&&!state?.movementStarted&&(!deluxe||state?.phase===1)));
  const accBeatOpen=Boolean(phaseChart?.accBeatOpen);
  const ownChartRow=phaseChart?.rows?.find(r=>r.uuid===actor?.uuid)??null;
  const isLocked=Boolean(ownChartRow?.acc?.locked);
  const canLockSpeed=Boolean(deluxe&&accBeatOpen&&available&&actor?.type==="vehicle");
  const canRevealSpeeds=Boolean(viewerIsGM&&deluxe&&accBeatOpen);
  const accSummary=deluxe&&accBeatOpen?`${phaseChart?.accLockedCount??0}/${phaseChart?.accTotalVehicles??0} speed choices locked`:"";
  const ladderRows=(ladder.rows??[]).map(row=>({
    decel:row.decel,label:`-${row.decel} mph`,
    difficulty:row.directCrash?`Crash Table ${row.crashTable??1}`:`D${row.difficulty}`,
    tireDamage:String(row.tireDamage??"0"),
    tireNote:row.tireDamage&&row.tireDamage!=="0"?(brakeControl?"0 (cancelled by brake control)":`${row.tireDamage} tire dmg`):"No tire dmg"
  }));
  const limitNote=deluxe
    ?`Phase 1 before movement only; up to +${sys.acceleration??5} mph/turn, top ${sys.topSpeed??100} mph, reverse max 20 mph (rapid decel >= 20 mph rolls control at pre-decel speed).`
    :`Up to ${sys.acceleration??5} mph faster each turn; top speed ${sys.topSpeed??100} mph.`;
  return {
    available,disabledReason:speedDesc?.availability?.reason??(accRevealed?"Turn speeds have already been revealed for this turn.":deluxe&&state?.phase!==1?"Speed changes are only permitted in Phase 1.":(state?.movementStarted?"Change speed before movement starts in this phase.":"")),
    timing:"before-movement",currentSpeed,targetSpeed,delta,
    deltaLabel:delta===0?"No change":(delta>0?`+${delta} mph`:`${delta} mph`),
    limitNote,isDeluxe:deluxe,accBeatOpen,canLockSpeed,isLocked,canRevealSpeeds,accSummary,
    acceleration:Number(speedDraft.acceleration??sys.acceleration??5),topSpeed:Number(speedDraft.topSpeed??sys.topSpeed??100),
    canPushPlant:Boolean(canPushPlant),pushPlant:Boolean(canPushPlant&&speedDraft.pushPlant),
    pushingPlant:Boolean(state?.id&&sys.turnState?.overwork?.encounter===state.id),
    canDecrement:available,canIncrement:available,entry:errors.speed?String(errors.speed.value??""):String(targetSpeed),error:errors.speed?.error??"",
    brakeLadder:{
      family:ladder.family,note:ladder.note??"",heavyBrakes:Boolean(ladder.heavyBrakes),shift:Number(ladder.shift??0),
      maxFree:ladder.maxFree??null,maxCrashRoll:ladder.maxCrashRoll??null,maxDecel:ladder.maxDecel??null,vectorDecel:Boolean(ladder.vectorDecel),
      towingWarning:towing?"Towing rig: hard braking adds Crash Table 3 roll; braking over 30 mph deals 2d6 tire damage not cancelled by brake control.":"",
      brakeControlNote:brakeControl?"Brake control installed: cancels ordinary braking tire damage (does not cancel towing 2d6 tire damage above 30 mph).":"",
      rows:ladderRows,hasRows:ladderRows.length>0
    }
  };
}

const barHalfMove=(actor,state,elected=false)=>actor?.type==="vehicle"&&!actor.towed&&!actor.carried?halfMoveChoice({elected,state,ruleset:editionOf(state),speed:Number(actor.system?.speed??0),turnState:actor.system?.turnState,
  climbDeduct:helicopterClimbDeduction(actor.system?.turnState?.heli,state?.phase,`${state?.id}:${state?.turn}`)}):null;
/** Movement still owed this phase; with the half move chosen, what is left of the shorter phase. */
function owedDistance(actor,state,{halfMove=false}={}) {
  const {remaining,spent}=projectParticipantMovement(actor,state),choice=halfMove?barHalfMove(actor,state,true):null;
  return choice?.offered?Math.max(0,round2(choice.allowance-spent)):remaining;
}
/** What a straight move starts at: all of the movement owed this phase, up to one inch. */
export function straightDistance(actor,state,options) {
  const owed=actor&&state?.active?owedDistance(actor,state,options):0;
  return owed>EPS?Math.min(1,owed):.25;
}

function buildMoveSection({road,errors={},preview=null,align,actor,state,obligations,moveDraft={},descriptors=[],phaseEndWaiting=false,viewerIsGM=false,hiddenBlocking=false}) {
  const sys=actor?.system??{},body=sys.design?.body??"midsize",speed=Number(sys.speed??0);
  // A tick belongs to the phase it was made in.
  const halfTicked=Boolean(state?.active&&moveDraft.halfMove&&moveDraft.halfMove===`${state.id}:${state.turn}:${state.phase}`);
  const selectedSlot=String(moveDraft.kind??"straight"),distance=Number(moveDraft.distance??(selectedSlot==="straight"?straightDistance(actor,state,{halfMove:halfTicked}):0.25)),skid=Number(moveDraft.skid??0);
  const byId=new Map(descriptors.map(d=>[d.id,d]));
  const moveDesc=byId.get("move"),pivotDesc=byId.get("pivot"),holdDesc=byId.get("holdMovement"),skipDesc=byId.get("skipMovement");
  const mayHold=Boolean(!phaseEndWaiting&&obligations?.mayHold?.(actor?.uuid));
  const deluxe=isDeluxeRuleset(state?.rules?.ruleset),allowsAttachedSkid=!deluxe&&["bend","swerve","controlledSkid","controlledSwerve"].includes(selectedSlot);
  const effectiveKind=allowsAttachedSkid&&skid>0?(selectedSlot==="swerve"||selectedSlot==="controlledSwerve"?"controlledSwerve":"controlledSkid"):selectedSlot;
  const halfMove=barHalfMove(actor,state,halfTicked);
  const warnings=[...movementWarnings({vehicle:sys,state,kind:effectiveKind,distance,skid,halfMove:Boolean(halfMove?.offered&&halfMove.elected)}),...(moveDesc?.warnings??[]).map(w=>({code:w.code,message:w.message}))];

  const slots=MOVE_SLOT_DEFS.filter(def=>!def.gmOnly||viewerIsGM).map(def=>{
    let available=Boolean(moveDesc?.available),disabledReason=moveDesc?.availability?.reason??"";
    if(available&&def.id!=="straight"&&moveDesc.previewSpec?.maneuverAllowed===false) {
      available=false;disabledReason=warnings.find(w=>w.code==="straight-only")?.message;
    }
    if(def.id==="evenOut"){disabledReason=align;available=!align;}
    else if(def.id==="pivot") {
      available=Boolean(pivotDesc?.available);
      disabledReason=pivotDesc?.availability?.reason??(Math.abs(speed)===2.5&&!isOversizedBody(body)?"A 2.5 mph pivot is legal only for oversized bodies.":"");
    } else if(def.id==="holdMovement") {
      available=mayHold&&Boolean(holdDesc?.available??true);
      disabledReason=mayHold?(holdDesc?.availability?.reason??""):"Only available when leading an equal-speed reflex choice before phase end.";
    } else if(def.id==="skipMovement") {
      available=viewerIsGM&&Boolean(skipDesc?.available);
      disabledReason=skipDesc?.availability?.reason??"No remaining movement to waive.";
    }
    return {
      slot:def.slot,id:def.id,label:def.label,action:def.action,allowsSkid:def.allowsSkid,
      selected:selectedSlot===def.id||(def.id==="bend"&&selectedSlot==="controlledSkid")||(def.id==="swerve"&&selectedSlot==="controlledSwerve"),
      available,disabled:!available,disabledReason:sanitizeHiddenRepeat(disabledReason,hiddenBlocking)
    };
  });

  const skidOptions=SKID_DISTANCES.map(opt=>{
    const c=CONTROLLED_SKID_COSTS[opt.value];
    return {
      value:opt.value,label:opt.label,selected:Math.abs(skid-opt.value)<EPS,difficultyAdd:`+D${c.difficulty}`,
      aimSummary:c.aimBarred?"Aimed fire barred for rest of turn":`${c.aimPenalty} aimed fire`,
      speedSummary:`-${c.speedLostNextPhase} mph next phase`,
      tireSummary:c.tireDamage>0?`${c.tireDamage} tire dmg on completion`:"0 tire dmg",note:c.note
    };
  });

  return {
    // Named apart from the draft's own `halfMove`, which the dispatcher lays over this section.
    halfMoveChoice:halfMove,remaining:actor&&state?.active?owedDistance(actor,state,{halfMove:halfTicked}):0,
    selectedSlot,distance,angle:Number(moveDraft.angle??15),drift:Number(moveDraft.drift??0.25),skid,slots,
    allowsAttachedSkid,skidOptions,
    skidNote:"Attached controlled skid is legal only inside Bend or Swerve. Forced skid resolves in the next phase with movement and tire damage applies when the skid completes.",
    showEvenOut:selectedSlot==="evenOut",evenOutX:Number(moveDraft.evenOutX??0),evenOutY:Number(moveDraft.evenOutY??0),
    evenOutAxes:["x","y"].flatMap(axis=>[-1,0,1].map(delta=>({axis,delta,label:`${axis.toUpperCase()} ${delta>0?"+":""}${delta}`,
      selected:Number(moveDraft[axis==="x"?"evenOutX":"evenOutY"]??0)===delta}))),
    inputs:moveInputs({kind:selectedSlot,special:String(moveDraft.special??""),road,errors,deluxe,
      move:{distance,angle:Number(moveDraft.angle??15),drift:Number(moveDraft.drift??0.25)}}),
    canPreview:slots.some(s=>s.selected&&s.available&&s.id!=="evenOut"&&s.action==="barSelectMoveSlot"),preview:previewReadout(preview),
    warnings,hasWarnings:warnings.length>0,canCommit:slots.some(s=>s.selected&&s.available&&s.action==="barSelectMoveSlot")
  };
}

function normalizeSalvoContext(salvoComposer,salvoInput,weapons=[]) {
  const composer=typeof salvoComposer?.toPayload==="function";
  const rows=composer?salvoComposer.groups:salvoInput?.groups;
  let total=0;
  const groups=(Array.isArray(rows)?rows:[]).map((g,idx,arr)=>{
    const offset=total,count=Number(g.count??g.salvo??1);
    total+=count;
    return {
      index:idx+1,groupId:String(g.groupId??`salvo-${idx+1}`),isPrimary:idx===0||Boolean(g.isPrimary),
      targetUuid:String(g.targetUuid??""),targetType:String(g.targetType??"body"),side:g.side??"",
      count,offset,penaltyLabel:String(-offset),
      canMoveUp:idx>1,canMoveDown:idx>0&&idx<arr.length-1
    };
  });
  if(composer) {
    const v=typeof salvoComposer.validate==="function"?salvoComposer.validate(salvoInput?.validationOptions??{}):{valid:true,errors:[],invalidGroupIds:[],laserGuidanceEnabled:false};
    return {
      enabled:true,groups,totalRockets:salvoComposer.totalRockets,maxRockets:Number(salvoInput?.maxRockets??6),
      armedPick:salvoComposer.armedPick,needsAimReview:Boolean(salvoComposer.needsAimReview),
      valid:Boolean(v.valid),errors:v.errors??[],invalidGroupIds:v.invalidGroupIds??[],
      laserGuidanceEnabled:Boolean(v.laserGuidanceEnabled),laserGuided:Boolean(salvoInput?.laserGuided)
    };
  }
  if(salvoInput?.enabled) {
    return {
      enabled:true,groups,totalRockets:Number(salvoInput.totalRockets??total),
      maxRockets:Number(salvoInput.maxRockets??6),armedPick:salvoInput.armedPick??null,
      needsAimReview:Boolean(salvoInput.needsAimReview),valid:salvoInput.valid!==false&&!(salvoInput.errors?.length),
      errors:Array.isArray(salvoInput.errors)?salvoInput.errors:[],invalidGroupIds:Array.isArray(salvoInput.invalidGroupIds)?salvoInput.invalidGroupIds:[],
      laserGuidanceEnabled:Boolean(salvoInput.laserGuidanceEnabled),laserGuided:Boolean(salvoInput.laserGuided)
    };
  }
  return {enabled:weapons.some(w=>w.isSalvoCapable),groups:[],totalRockets:0,maxRockets:6,armedPick:null,needsAimReview:false,valid:true,errors:[],invalidGroupIds:[],laserGuidanceEnabled:false,laserGuided:false};
}

function normalizeOverrideContext(overrideLedger,overrideState) {
  const snap=overrideLedger&&typeof overrideLedger.snapshot==="function"?overrideLedger.snapshot():(overrideState??null);
  if(!snap)return {hasOverrides:false,dirtyRevalidationRequired:false,notice:"",overrides:[],staleFields:[]};
  const overrides=Array.isArray(snap.overrides)?snap.overrides:[],staleFields=Array.isArray(snap.staleFields)?snap.staleFields:[];
  const dirty=Boolean(snap.dirtyRevalidationRequired||staleFields.length>0);
  return {hasOverrides:overrides.length>0,dirtyRevalidationRequired:dirty,notice:dirty?(snap.notice||MAP_CHANGED_REVALIDATING_NOTICE):"",overrides,staleFields};
}

function buildFireSection({actor,state,items=[],weaponsInput=null,targetSnapshot=null,descriptors=[],salvoComposer=null,salvo=null,overrideLedger=null,overrideState=null,movementComplete=false,fireDraft={},targets=[],errors={},firingArc=null,inspector=true}) {
  // Only the vehicle's owner or the GM sees its weapons, their mounts or an arc. Others get the notice alone.
  const concealed=actor?.type==="vehicle"&&(!inspector||firingArc?.concealed===true);
  if(concealed){items=[];weaponsInput=[];firingArc=null;}
  const attackDesc=descriptors.find(d=>d.id==="attack"||d.id==="personalAttack")??null;
  const sourceWeapons=Array.isArray(weaponsInput)?weaponsInput:items.filter(item=>item?.type==="weapon").map((item,idx)=>{
    const sys=item.system??{};
    let feed,disabledReason="";
    try{
      if(sys.kind!=="laser")feed=ammunitionSupply(sys).ammunition;
      if(actor?.type==="vehicle")disabledReason=vehicleWeaponFireBlocker({weapon:item,items,vehicle:actor.system,state})?.reason??"";
    }catch(e){disabledReason=e.message;}
    return {id:String(item.id??item._id??`weapon-${idx+1}`),name:String(item.name??`Weapon ${idx+1}`),mount:String(sys.mount??"front"),ammo:feed?.value,maxAmmo:feed?.max,toHit:sys.toHit??null,damage:String(sys.damage??""),dropped:DROPPED_KINDS.includes(sys.kind),isSalvoCapable:Boolean(sys.variablePod),inArc:targetSnapshot?.inArc!==false,disabledReason};
  });
  const overrides=normalizeOverrideContext(overrideLedger,overrideState);
  const volley=normalizeSalvoContext(salvoComposer,salvo,sourceWeapons);
  volley.groups=salvoRows(volley.groups,{targets,errors});
  // The composer is for weapons that can split a salvo; other weapons aim at the one map target.
  volley.enabled=volley.enabled&&sourceWeapons.some(w=>w.isSalvoCapable);
  const personal=actor?.type==="driver",aim=aimInputs({fireDraft:fireDraft??{},personal,errors});
  const deluxe=isDeluxeRuleset(editionOf(state));
  const fireTimingOpen=deluxe||movementComplete;
  const weapons=sourceWeapons.map(w=>{
    const outOfAmmo=Number.isFinite(w.ammo)&&w.ammo<=0&&w.maxAmmo>0;
    const reason=w.disabledReason||(personal&&!targetSnapshot&&"Choose one visible scene target.")||((w.inArc??targetSnapshot?.inArc)===false&&"Target outside firing arc.")||overrides.notice||
      (w.isSalvoCapable&&(!volley.valid||volley.needsAimReview)&&"Review salvo targets.")||(outOfAmmo?"Out of ammunition.":(!attackDesc?.available?attackDesc?.availability?.reason??"":""));
    const available=Boolean(!reason&&fireTimingOpen&&(attackDesc?.available??true));
    const arc=firingArc&&firingArc.weaponId===w.id?firingArc:null;
    return {
      ...w,available,disabled:!available,disabledReason:reason,showReason:Boolean(reason),
      modifier:weaponModifier({weaponId:w.id,personal,ledger:overrideLedger,errors}),
      canShowArc:actor?.type==="vehicle",arcPressed:arc!==null,arcText:String(arc?.text??""),
      ammoLabel:Number.isFinite(w.maxAmmo)&&w.maxAmmo>0?`${w.ammo}/${w.maxAmmo}`:"—",
      mapChips:[
        ...(targetSnapshot?.range!==undefined?[`Range ${formatInches(targetSnapshot.range)} (Read from map)`]:[]),
        ...(w.mount&&!personal?[`Mount: ${w.mount}`]:[]),
        ...(targetSnapshot?.facing?[`Target facing: ${targetSnapshot.facing}`]:[])
      ]
    };
  });
  return {
    damageTiming:damageTiming(editionOf(state)).sentence,
    timing:deluxe?"any":"after-movement",movementComplete:Boolean(movementComplete),fireTimingOpen:Boolean(fireTimingOpen),available:Boolean(attackDesc?.available),
    disabledReason:attackDesc?.availability?.reason??(!fireTimingOpen?"Complete all movement for this phase before firing.":""),
    aim,targetLabel:aim.isGround?"Ground square":String(targetSnapshot?.name??"")||"No target. Target a counter on the map, or choose one in Order.",
    targetName:String(targetSnapshot?.name??""),targetUuid:String(targetSnapshot?.uuid??""),
    weapons,hasWeapons:weapons.length>0,salvo:volley,overrides,concealed,concealmentNotice:concealed?WEAPON_CONCEALMENT_NOTICE:""
  };
}

function buildOnFootSection({actor,state,descriptors=[],operator=null,jumpInfo=null,returnVehicle=null,hiddenBlocking=false,items=[],paceDraft=null,grenadeDraft={},exitDraft={},targetSnapshot=null,overrideLedger=null,errors={}}) {
  const stepDesc=descriptors.find(d=>d.id==="movePedestrian")??null,walkDesc=descriptors.find(d=>d.id==="walkCycle")??null;
  const projected=actor&&state?.active?projectParticipantMovement(actor,state):{remaining:0,allowance:0,spent:0,speed:0};
  // The current descriptor list shares the step gate with Done.
  const finish=descriptors.find(d=>d.id==="finishPedestrianMove")??stepDesc;
  const compass=ON_FOOT_COMPASS_CELLS.map(cell=>{
    const desc=cell.isCenter?finish:stepDesc;
    const done=cell.isCenter&&projected.remaining<=EPS;
    const available=!done&&Boolean(desc?.available);
    return {...cell,action:cell.isCenter?"barFinishPedestrianMove":"barPedestrianStep",available,disabled:!available,
      disabledReason:done?"No remaining steps to decline.":sanitizeHiddenRepeat(desc?.availability?.reason,hiddenBlocking)};
  });
  const jumpDisabledReason=(operator?.remoteLinked||operator?.isRemoteOperated?REMOTE_OPERATOR_PHYSICAL_REFUSAL:"")||String(jumpInfo?.disabledReason??"");
  const jumpAvailable=Boolean(jumpInfo?.offered&&!jumpDisabledReason);
  return {
    remainingInches:formatInches(projected.remaining),allowanceInches:formatInches(projected.allowance),speedMph:round2(projected.speed),
    pace:actor?.type==="driver"?paceInputs({actor,draft:paceDraft,errors}):null,
    compass,usesRelativeStepsOnly:true,isPedestrian:actor?.type==="driver",
    grenade:actor?.type==="driver"?grenadeInputs({items,draft:grenadeDraft??{},target:targetSnapshot,ledger:overrideLedger,descriptor:descriptors.find(d=>d.id==="throwGrenade")??null,errors}):null,
    landing:exitDraft?.exitSquareX!==undefined&&exitDraft?.exitSquareX!==""?`X ${exitDraft.exitSquareX}", Y ${exitDraft.exitSquareY}" (${exitDraft.side??"left"} side)`:`${exitDraft?.side??(jumpInfo?.side==="right"?"right":"left")} side, chosen for you`,
    walkCycle:{available:Boolean(walkDesc?.available),disabled:!walkDesc?.available,disabledReason:sanitizeHiddenRepeat(walkDesc?.availability?.reason??"",hiddenBlocking)},
    jump:{offered:Boolean(jumpInfo?.offered),wrongSquare:Boolean(jumpInfo?.wrongSquare),available:jumpAvailable,disabled:!jumpAvailable,disabledReason:jumpDisabledReason,side:jumpInfo?.side==="right"?"right":"left",landingSquare:String(jumpInfo?.landingSquare??"Auto"),injuryLabel:jumpInfo?.injuryDice?String(jumpInfo.injuryDice):"no injury roll"},
    returnToVehicle:returnVehicle?{uuid:String(returnVehicle.uuid??""),name:String(returnVehicle.name??"Vehicle"),label:`Return to ${returnVehicle.name||"Vehicle"}`}:null
  };
}

function normalizePointPickerContext(pointPicker) {
  if(!pointPicker)return {active:false,mode:"ground",x:null,y:null,side:"left",step:0.25,auto:false,isExitMode:false,readout:""};
  if(typeof pointPicker.toPayload==="function") {
    return {active:true,mode:pointPicker.mode,x:pointPicker.x,y:pointPicker.y,side:pointPicker.side,step:pointPicker.step,auto:pointPicker.auto,isExitMode:pointPicker.mode==="exit"||pointPicker.mode==="jump",readout:pointPicker.formatReadout()};
  }
  const mode=String(pointPicker.mode??"ground"),isExitMode=mode==="exit"||mode==="jump",side=pointPicker.side==="right"?"right":"left",auto=Boolean(isExitMode&&pointPicker.auto);
  return {active:Boolean(pointPicker.active),mode,x:pointPicker.x??null,y:pointPicker.y??null,side,step:Number(pointPicker.step??0.25),auto,isExitMode,readout:String(pointPicker.readout??(auto?`Auto (${side})`:`X ${pointPicker.x??0}", Y ${pointPicker.y??0}"`))};
}

function buildCollisionSection({collision=null,pendingPush=null,pointPicker=null,viewerIsGM=false,overrideLedger=null,rammerConfirmed=false,rammerFor=""}) {
  const pushSource=collision?.pendingPush??pendingPush??null;
  const activeStage=COLLISION_STAGES.includes(collision?.stage)?collision.stage:(pushSource?.dueThisPhase?"pending-push":(collision?.boundaryDecision||collision?.geometry?.border?"boundary":"contact"));
  const admission=contactAdmission(collision?.priorContact??null),boundary=collision?.boundaryDecision??null;
  const serialized=serializeCollisionOverridePayload({boundaryDecision:boundary,overrides:collision?.overrides??{},mapDefaults:collision?.mapDefaults??{type:"auto",sideA:"auto",sideB:"auto"}});
  const boundaryOptions=(Array.isArray(collision?.availableTypes)&&collision.availableTypes.length?collision.availableTypes:COLLISION_TYPES).map(type=>({value:type,label:COLLISION_TYPE_LABELS[type]??type,selected:boundary?.selectedType===type}));
  const rawPivotChoices=pushSource?.dueThisPhase?(Array.isArray(pushSource.choices)&&pushSource.choices.length?pushSource.choices:pivotChoices(pushSource.side??"front",pushSource.type??"rear-end")):[];
  const pushOptions=rawPivotChoices.map(pivot=>({value:pivot,label:PIVOT_LABELS[pivot]??pivot,selected:pushSource?.selectedPivot===pivot}));

  const canGmResolve=Boolean(viewerIsGM&&(!(collision?.geometry?.border||boundary)||boundary?.selectedType));
  const hasPair=Boolean(collision?.tokenAUuid&&collision?.tokenBUuid),apart=collision?.touching===false,derived=collision?.derived;
  const pair={contactKey:String(collision?.contact??pushSource?.contact??""),tokenAUuid:String(collision?.tokenAUuid??""),
    tokenBUuid:String(collision?.tokenBUuid??""),geometryRevision:collision?.geometryRevision??boundary?.geometryRevision??null};
  return {
    hasPair,
    rammerChecked:rammerTicked({rammerConfirmed,rammerContact:rammerFor},{...pair,rammerConfirmed:collision?.rammerConfirmed}),
    // An ordinary contact has nothing to classify: the GM resolves it straight away.
    showGmResolve:activeStage==="gm-resolution"||Boolean(canGmResolve&&hasPair&&!apart&&activeStage==="contact"&&admission==="new"),
    planText:String(collision?.plan?.text??""),overlay:collision?.plan?.overlay??null,
    showWaitingForGm:Boolean(!viewerIsGM&&hasPair&&!apart&&activeStage==="contact"),
    overrideFields:collisionInputs({ledger:overrideLedger,boundary:Boolean(boundary),places:collision?.places}),
    stage:activeStage,isContactStage:activeStage==="contact",isBoundaryStage:activeStage==="boundary",
    isGmResolutionStage:activeStage==="gm-resolution",isPendingPushStage:activeStage==="pending-push",
    admission,admissionLabel:apart?`These counters are not touching. A collision is resolved once they touch${viewerIsGM?"; you can drag a counter to the point of contact":""}.`:admission==="interrupted"?"Interrupted collision recovery":(admission==="continued"?"Continued contact":derived?`New contact: ${COLLISION_TYPE_LABELS[derived.type]??derived.type}, ${derived.faceA} against ${derived.faceB}`:"New contact"),
    contactKey:String(collision?.contact??pushSource?.contact??""),tokenAUuid:String(collision?.tokenAUuid??""),tokenBUuid:String(collision?.tokenBUuid??""),
    geometryRevision:collision?.geometryRevision??boundary?.geometryRevision??null,isBoundary:Boolean(collision?.geometry?.border||boundary),
    isDefender:Boolean(collision?.isDefender),defenderName:String(collision?.defenderName??boundary?.defenderName??""),
    boundaryDecision:boundary?{
      encounterId:String(boundary.encounterId??""),phase:boundary.phase??null,contact:String(boundary.contact??""),
      tokenAUuid:String(boundary.tokenAUuid??""),tokenBUuid:String(boundary.tokenBUuid??""),defenderId:String(boundary.defenderId??""),
      geometryRevision:boundary.geometryRevision??null,selectedType:String(boundary.selectedType??""),
      attribution:boundary.selectedType?`Waiting for GM collision (type: ${boundary.selectedType}, chosen by ${collision?.defenderName??boundary.defenderName??boundary.defenderId})`:"Defender classifying boundary collision"
    }:null,
    boundaryOptions,serializedPayload:serialized.payload,overrideProvenance:serialized.provenance,
    rammerConfirmed:Boolean(collision?.rammerConfirmed),opposite:Boolean(collision?.opposite),
    canGmResolve,
    pendingPush:{
      dueThisPhase:Boolean(pushSource?.dueThisPhase),isStruckDriver:Boolean(pushSource?.isStruckDriver),pivotSaved:Boolean(pushSource?.pivotSaved),
      statusText:pushSource?.dueThisPhase?(pushSource.pivotSaved?"Pivot saved — awaiting rammer movement":"Push choice due this phase"):"",
      options:pushOptions,canChoose:Boolean(pushSource?.dueThisPhase&&pushSource?.isStruckDriver&&!pushSource.pivotSaved&&pushOptions.length>0)
    },
    pointPicker:normalizePointPickerContext(pointPicker)
  };
}

// Name the target and damage, so the GM can tell which hit "Discard hit" drops.
function queuedHitLabel(hit,index,participants) {
  const name=participants.find(p=>p?.uuid&&p.uuid===hit.actorUuid)?.name,side=typeof hit.side==="string"&&hit.side;
  const what=[name&&`on ${name}`,Number.isFinite(hit.amount)&&`${hit.amount} damage${side?`, ${side}`:""}`].filter(Boolean).join(": ");
  return `Queued hit${index<0?"":` ${index+1}`}${what?` ${what}`:""}`;
}

function buildGmQueueSection({state=null,user={isGM:false},participants=[],phaseDebrisStatusValue="fresh",phaseDebrisLedger=null,phaseDebrisUnreadable=false,phaseDebrisAffectedRecords=[],gmQueue={}}={}) {
  const isGM=Boolean(user?.isGM),active=Boolean(state?.active);
  const recovery=phaseEndRecoveryControls(state,user,{phaseDebrisStatusValue,ledger:phaseDebrisLedger,unreadable:phaseDebrisUnreadable,affectedRecords:phaseDebrisAffectedRecords});
  const nextBlock=active&&isGM?nextPhaseBlocker({user,state,participants}):null;
  const endBlock=active&&isGM?endEncounterBlocker({user,state}):null;
  const pendingSweeps=isGM?(Array.isArray(gmQueue.pendingSweeps)?gmQueue.pendingSweeps:(state?.pendingSweeps??[])).map((s,i)=>({id:String(s.id??s.sweepId??`sweep-${i+1}`),count:Number(s.count??1),label:`Waiting for casualty choice (${Number(s.count??1)} standing next to each other)`})):[];
  const queue=state?.pending??[];
  const pendingHits=isGM?(Array.isArray(gmQueue.pendingHits)?gmQueue.pendingHits:queue).map(h=>{
    const index=queue.indexOf(h);
    return {key:index===0?pendingHitKey(state):"",label:String(h.label??h.summary??queuedHitLabel(h,index,participants))};
  }):[];
  const reconcileNotes=isGM?(Array.isArray(gmQueue.reconcileNotes)?gmQueue.reconcileNotes:(state?.reconcile??[])).map((r,i)=>({id:String(r.id??`reconcile-${i+1}`),label:String(r.text??r.summary??r.label??"Unreconciled action / hit")})):[];
  const activeLegacyConflicts=isGM?normalizeTextList(gmQueue.activeLegacyConflicts):[];
  const canAdvance=Boolean(isGM&&active&&!nextBlock&&!recovery.showDiscardAndRerun);
  const advanceNotice=canAdvance?"Ready to advance — Resolve damage & next phase":(nextBlock?.reason??(recovery.showConfirmPhaseEnd||recovery.showDiscardAndRerun?`Phase end paused at ${recovery.storedStep||recovery.status}.`:""));
  return {
    visible:isGM,recovery,showConfirmPhaseEnd:recovery.showConfirmPhaseEnd,showDiscardAndRerun:recovery.showDiscardAndRerun,
    phase5Warning:recovery.phase5Warning,hasPhase5Warning:Boolean(recovery.phase5Warning),unreadableDetails:recovery.unreadableDetails,
    manualVerificationChecklist:recovery.manualVerificationChecklist,permittedPrerequisites:recovery.permittedPrerequisites,
    pendingSweeps,pendingHits,reconcileNotes,activeLegacyConflicts,hasActiveLegacyConflicts:activeLegacyConflicts.length>0,
    outstandingRecovery:active&&isGM?outstandingRecovery(state):[],canAdvance,advanceBlocker:nextBlock?.reason??"",advanceNotice,
    canEnd:Boolean(isGM&&active&&!endBlock),endBlocker:endBlock?.reason??"",autoAdvance:false
  };
}

const CHOOSE_CREW="Choose who acts first.";
function buildCrewTabsContext({sheetId=TACTICAL_BAR_APP_ID,actor,state=null,actingCrewId=null,crewSelectionStale=false,operator,row2Folding}) {
  const turnKey=state?.active?`${state.id}:${state.turn}`:"",stations=[];
  if(actor?.type==="driver") {
    stations.push({id:String(actor.id??actor.uuid??"pedestrian"),uuid:String(actor.uuid??""),name:String(actor.name??"Pedestrian"),role:"On foot",fired:Boolean(turnKey&&actor.system?.lastFired===turnKey),isRemote:false});
  } else if(operator?.isRemoteOperated&&operator.commandOperator) {
    const op=operator.commandOperator;
    stations.push({id:String(op.id??op.uuid),uuid:String(op.uuid??""),name:String(op.name??"Remote operator"),role:"Remote operator",fired:Boolean(turnKey&&op.system?.lastFired===turnKey),isRemote:true});
  } else {
    const crewRoles=new Map((actor?.system?.crew??[]).map(m=>[m.actorId,m.role]));
    const sidecarId=actor?.system?.sidecar?.attached&&!actor?.system?.sidecar?.jettisoned?actor?.system?.sidecar?.passengerId:"";
    for(const person of operator?.physicalOccupants??[]) {
      stations.push({id:String(person.id??person.uuid),uuid:String(person.uuid??""),name:String(person.name??"Crew"),role:person.id===sidecarId?"Sidecar":(crewRoles.get(person.id)??"Crew"),fired:Boolean(turnKey&&person.system?.lastFired===turnKey),isRemote:false});
    }
  }
  // When the chosen crew member has gone, nobody is shown as selected until the user picks again.
  const mustChoose=crewSelectionStale&&stations.length>0;
  const notice=!crewSelectionStale?"":mustChoose?"The crew member you were acting for is no longer available. Choose who acts.":"The crew member you were acting for is no longer available, and no other crew member of yours is aboard.";
  const selectedId=mustChoose?"":actingCrewId&&stations.some(s=>s.id===actingCrewId)?actingCrewId:(stations[0]?.id??"");
  const limit=Math.max(1,Number(row2Folding?.visibleCrewTabs??stations.length??1));
  const index=stations.findIndex(s=>s.id===selectedId);
  if(index>=limit)stations.splice(limit-1,0,...stations.splice(index,1));
  const tabs=stations.map((st,i)=>({...st,tabId:`${sheetId}-crew-${st.id}`,selected:st.id===selectedId,tabIndex:st.id===selectedId||(mustChoose&&i===0)?0:-1,visible:i<limit,firedLabel:st.fired?"Fired":""}));
  const visibleTabs=tabs.filter(t=>t.visible),overflowTabs=tabs.filter(t=>!t.visible);
  return {selectedId,mustChoose,notice,tabs,visibleTabs,overflowTabs,overflowCount:overflowTabs.length,showOverflow:overflowTabs.length>0,overflowLabel:overflowTabs.length>0?`+${overflowTabs.length}`:""};
}

function buildRow2Verbs({align,jump,scope,descriptors=[],gmQueue,row2Folding,actor,operator,viewerIsGM=false,pendingPush=null,hiddenBlocking=false,touching=false,state=null}) {
  const byId=new Map(descriptors.map(d=>[d.id,d])),mode=scope.mode,verbs=[];
  const deluxeLaterPhase=Boolean(state?.active&&isDeluxeRuleset(editionOf(state))&&Number(state.phase)>1);
  const pushVerb=(id,label,traySection,action="barOpenTraySection",{available=true,disabledReason="",primary=true,badge=""}={})=>{
    verbs.push({id,label,traySection,action,available,disabled:!available,disabledReason:sanitizeHiddenRepeat(disabledReason,hiddenBlocking),primary,badge});
  };
  const offer=(id,label,sec=id,key=id,primary=true)=>{const d=byId.get(key);pushVerb(id,label,sec,"barOpenTraySection",{available:Boolean(d?.available),disabledReason:d?.availability?.reason??(actor?"":"Choose a counter first."),primary});};
  if(mode==="gm-recovery") {
    if(gmQueue.showConfirmPhaseEnd)pushVerb("confirmPhaseEnd","Confirm phase end","gm-queue","barConfirmPhaseEnd");
    if(gmQueue.showDiscardAndRerun)pushVerb("discardPhaseDebris","Discard & re-run","gm-queue","barDiscardPhaseDebris");
    pushVerb("gmQueue","GM Queue","gm-queue");
    pushVerb("nextPhase","Resolve damage & next phase","gm-queue","barNextPhase",{available:gmQueue.canAdvance,disabledReason:gmQueue.advanceBlocker});
    if(scope.prerequisitesActionable)for(const p of scope.permittedPrerequisites){const d=byId.get(p);if(d)pushVerb(`prereq-${p}`,d.label,p==="movePedestrian"||p==="finishPedestrianMove"?"on-foot":"move","barOpenTraySection",{available:d.available,disabledReason:d.availability.reason,primary:false});}
  } else if(mode==="forced-state") {
    pushVerb("forcedResolve","Resolve forced state","forced");pushVerb("collision","Collision","collision");
  } else if(mode==="pending-push") {
    pushVerb("choosePushPivot",pendingPush?.pivotSaved?"Pivot saved":"Choose push pivot","collision");
    offer("move","Move");
  } else if(mode==="on-foot") {
    for(const [id,label,sec,dId] of [["step","Step","on-foot","movePedestrian"],["fire","Fire","fire","personalAttack"],["grenade","Grenade","on-foot","throwGrenade"],["walkCycle","Walk cycle","on-foot","walkCycle"]]) {
      // Pace and posture are set in this tray, so it opens even when no step is left.
      if(id==="step")pushVerb(id,label,sec);
      else offer(id,label,sec,dId);
    }
  } else if(mode==="fire") {
    offer("fire","Fire","fire","attack");
    pushVerb("collision","Collision","collision");
    offer("speed","Speed","speed","speed",!deluxeLaterPhase);
    if(viewerIsGM)pushVerb("gmQueue","GM Queue","gm-queue");
  } else {
    // A new contact holds up the move, so its button leads the row; the row shows only as many as fit.
    if(touching)pushVerb("collision","Collision","collision");
    if(!deluxeLaterPhase)offer("speed","Speed","speed","speed");
    offer("move","Move","move","move");
    const holdDesc=byId.get("holdMovement"),reclaimDesc=byId.get("reclaimMovement");
    if(reclaimDesc?.available)pushVerb("reclaimMovement","Jump in","move","barReclaimMovement",{available:true});
    else if(holdDesc?.available)pushVerb("holdMovement","Let others go","move","barHoldMovement",{available:true});
    offer("pivot","Pivot","move","pivot");
    offer("fire","Fire","fire","attack");
    if(deluxeLaterPhase)offer("speed","Speed","speed","speed",false);
    if(!touching)pushVerb("collision","Collision","collision","barOpenTraySection",{primary:false});
  }
  if(actor?.type==="vehicle"&&["move","fire"].includes(mode)) {
    for(const [id,label] of [["takeControl","Take control"],["switchDriver","Switch driver"],["programAutopilot","Program autopilot"]]) {
      const remoteRefusal=remoteReceiverControlRefusal(actor,id,{isRemoteOperated:operator?.isRemoteOperated}),desc=byId.get(id);
      const disabledReason=remoteRefusal||(desc&&!desc.available?desc.availability.reason:"");
      pushVerb(id,label,"move","barSelectVerb",{available:!disabledReason&&Boolean(desc?desc.available:!remoteRefusal),disabledReason,primary:false});
    }
    if(!align)pushVerb("evenOut","Even out","move");
    if(jump.offered||operator?.remoteLinked||operator?.isRemoteOperated)pushVerb("jumpFromVehicle","Jump from vehicle","on-foot","barOpenTraySection",{available:jump.available||jump.wrongSquare,disabledReason:jump.wrongSquare?"":jump.disabledReason,primary:false});
  }
  const maxVisible=Math.max(1,Number(row2Folding?.visibleVerbs??verbs.length));
  const visibleVerbs=verbs.filter(v=>v.primary).slice(0,maxVisible),visibleIds=new Set(visibleVerbs.map(v=>v.id));
  const overflowVerbs=verbs.filter(v=>!visibleIds.has(v.id));
  return {visibleVerbs,overflowVerbs,showAllActions:Boolean(row2Folding?.showAllActions||overflowVerbs.length>0)};
}

/** Pure zero-Foundry view-model builder for TacticalBarApp & templates/tactical-bar.hbs. */
export function buildTacticalBarContext(input={}) {
  const {
    sheetId=TACTICAL_BAR_APP_ID,state=null,ruleset=state?.rules?.ruleset||null,user={id:"",name:"",isGM:false},scene=null,hasActiveGM=true,gmViewingOtherScene=false,
    actor=null,items=[],actors=[],participants=[],obligations:providedObligations=null,actingToken=null,targetSnapshot=null,
    actingCrewId=null,crewSelectionStale=false,crewActors=null,isVehicleOwner=false,isSenderOwner=false,radioBlocked=false,
    gateEntry:providedGateEntry=null,commandGate=null,gateAction=null,now=null,layout:providedLayout=null,layoutInput={},
    drawerOpen:requestedDrawer=false,drawerId=DEFAULT_DRAWER_ID,panelOpen=false,activePanel=null,activeTraySection=null,trayOpen=false,
    moreOpen=false,crewOverflowOpen=false,allActionsOpen=false,gmMenuOpen=false,
    phaseDebrisStatusValue="fresh",phaseDebrisLedger=null,phaseDebrisUnreadable=false,phaseDebrisAffectedRecords=[],
    forcedState=null,pendingPush=null,collision=null,salvoComposer=null,salvo=null,pointPicker=null,
    overrideLedger=null,overrideState=null,speedDraft={},moveDraft={},weapons=null,jumpInfo=null,returnVehicle=null,
    launcher={},gmQueue={},candidates=[],globalWaitingNotice="",actingChoices=[],
    preview=null,paceDraft=null,fireDraft=null,exitDraft=null,grenadeDraft=null,rammerConfirmed=false,canPushPlant=false,rammerContact:rammerFor="",invalidFields=null,fieldErrors=null,targets=[],firingArc=null,elevation=null,elevationDismissed=null
  }=input;

  const isGM=Boolean(user?.isGM),active=Boolean(state?.active),boundScene=Boolean(state?.scene);
  const operator=actor?.type==="vehicle"
    ?projectOccupantsAndOperator({vehicle:actor,actors,state,isVehicleOwner,isSenderOwner,radioBlocked})
    :{actingVehicleUuid:null,operatorVehicleUuid:null,physicalOccupants:[],commandOperator:actor?.type==="driver"?actor:null,isRemoteOperated:false,remoteLinked:false,operatorBanner:"",focusSenderTarget:null,receiverPhysicalControlsAllowed:true,authorized:Boolean(isVehicleOwner||isGM),sharedFiringActionKey:actor?.uuid??null};
  const crewList=Array.isArray(crewActors)?crewActors:(operator.isRemoteOperated&&operator.commandOperator?[operator.commandOperator]:operator.physicalOccupants);

  const providedHasHiddenLeak=Boolean(!isGM&&providedObligations?.movers?.some(m=>Boolean(m?.hidden)));
  const obligations=active
    ?(providedObligations&&!providedHasHiddenLeak&&!(!isGM&&providedObligations.hiddenBlocking===undefined&&participants.some(p=>p?.hidden))
      ?providedObligations:projectPhaseObligations({state,participants,viewerIsGM:isGM}))
    :null;
  const hiddenBlocking=Boolean(active&&!isGM&&(obligations?.hiddenBlocking||participants.some(p=>Boolean(p?.hidden)&&!p?.system?.destroyed&&projectParticipantMovement(p,state).remaining>EPS)));
  const hiddenNotice=hiddenBlocking?HIDDEN_MOVER_NOTICE:"";

  const launch=buildInactiveLauncherContext({state,user,scene,candidates,actors,launcher});
  const visible=active||launch.visible;
  const effectivePanel=!visible?null:activePanel||(requestedDrawer?"drawer":(trayOpen?"tray":null));
  const drawerOpen=effectivePanel==="drawer";
  const open=visible&&Boolean(panelOpen||["drawer","tray","gm"].includes(effectivePanel));
  const crewCount=actor?.type==="driver"?1:Math.max(1,crewList.length||1);
  const layout=providedLayout??computeTacticalBarLayout({...layoutInput,isGM,phases:phasesPerTurn(editionOf(state)),crewCount,isPedestrian:actor?.type==="driver",drawerOpen,panelOpen:open});
  const isDocked=layout.mode==="docked",collapsedDockBar=Boolean(visible&&isDocked&&layout.docked?.collapsedDockBar);
  const expandedPanel=isDocked?(layout.docked?.expandedPanel??computeExpandedDockPanel({viewportWidthPx:layoutInput.viewportWidthPx??320,viewportHeightPx:layoutInput.viewportHeightPx??256,rootPx:layoutInput.rootPx??16,cameraDock:layoutInput.cameraDock??null,panelOpen:open})):null;
  const recovery=expandedPanel?.recovery??resolveSpaceRecoveryControls({docked:false,panelOpen:false});

  const gateKey=gateAction?commandGateKey({action:gateAction,actorUuid:actor?.uuid??"",vehicleUuid:actor?.type==="vehicle"?actor.uuid:"",driverUuid:actor?.type==="driver"?actor.uuid:""}):(actor?.uuid||ENCOUNTER_GATE_KEY);
  // A crew request locks the person even while the vehicle stays selected.
  const crewGates=actor?.type==="vehicle"?commandGate?.allEntries?.().filter(entry=>
    entry.sourceActorUuid===actor.uuid&&entry.key!==actor.uuid&&entry.key!==ENCOUNTER_GATE_KEY
  ).sort((a,b)=>b.token-a.token):null;
  const directGate=commandGate?.getEntry?.(gateKey);
  const gateEntry=providedGateEntry??crewGates?.find(entry=>commandGate.isLocked(entry.key))??
    (directGate&&commandGate.isLocked?.(gateKey)?directGate:null)??
    crewGates?.find(entry=>entry.action===gateAction)??directGate??commandGate?.getEntry?.(ENCOUNTER_GATE_KEY)??null;


  const row2Folding=layout.row2??computeRow2Folding({availableWidthPx:layout.localAvailableWidthPx??768,rootPx:layoutInput.rootPx??16,crewCount,isPedestrian:actor?.type==="driver"});
  const crewTabs=buildCrewTabsContext({sheetId,actor,state,actingCrewId,crewSelectionStale,operator,row2Folding});
  const summary=active&&actor
    ?encounterActionDescriptors({state,actor,items,phaseObligations:obligations,crewActors:crewList,actingCrewId:crewTabs.selectedId,targetSnapshot,waterNames:moveDraft.waterNames??[],pendingRequest:gateEntry,gm:isGM,user,participants})
    :{mode:"inactive",actions:[],movementComplete:false,movementStarted:Boolean(state?.movementStarted),status:"inactive"};
  // Waiving movement is the GM's own act, so it needs no crew member.
  if(crewTabs.mustChoose)summary.actions=summary.actions.map(d=>d.id==="skipMovement"?d:{...d,available:false,warnings:[],availability:{...d.availability,available:false,reason:CHOOSE_CREW}});
  const queueVM=buildGmQueueSection({state,user,participants,phaseDebrisStatusValue,phaseDebrisLedger,phaseDebrisUnreadable,phaseDebrisAffectedRecords,gmQueue});

  const scope=active
    ?resolveTacticalMode({
      actingToken,actingPerson:actor?.type==="driver"?actor:operator.commandOperator,
      viewerAuthority:{isGM,isOwner:Boolean(operator.authorized||isVehicleOwner)},
      blockerScope:{hasGmRecovery:Boolean(queueVM.showConfirmPhaseEnd||queueVM.showDiscardAndRerun),globalWaitingNotice},
      encounterState:state,phaseDebrisStatusValue,forcedState,pendingPush:collision?.pendingPush??pendingPush,movementComplete:Boolean(summary.movementComplete)
    })
    :{mode:"inactive",priorityLevel:0,globalStatusNotice:"",permittedPrerequisites:[],prerequisitesActionable:false,cancelIncompatiblePreviews:false,cancelIncompatibleOverrides:false,pivotStatus:null};

  const movement=active&&actor?projectParticipantMovement(actor,state):{speed:0,allowance:0,spent:0,remaining:0};
  const gateBadge=buildGateBadgeContext({state,mode:scope.mode,gateEntry,hasActiveGM,gmViewingOtherScene,boundScene,now,moveOwed:movement.remaining>EPS});
  const row1Folding=layout.row1??computeRow1Folding({availableWidthPx:layout.localAvailableWidthPx??768,rootPx:layoutInput.rootPx??16,isGM,phases:phasesPerTurn(editionOf(state))});
  const shown=new Set(row1Folding.visible??[]),folded=new Set(row1Folding.folded??[]);
  const phasePips=buildPhasePipsContext({actor,state});
  const phaseChart=active?buildPhaseChart({state,participants,obligations,viewerIsGM:isGM,viewerActorUuids:actor?.uuid?new Set([actor.uuid]):new Set(),ruleset:editionOf(state)}):null;
  const ownChartRow=phaseChart?.rows?.find(r=>r.uuid===actor?.uuid)??null;
  const phaseStrip=phaseChart?{
    visible:true,
    isDeluxe:phaseChart.isDeluxe,
    phaseLabel:phaseChart.phaseLabel,
    beats:phaseChart.beats,
    accBeatOpen:phaseChart.accBeatOpen,
    accSummary:phaseChart.accBeatOpen?`ACC ${phaseChart.accLockedCount}/${phaseChart.accTotalVehicles} locked`:"",
    canRevealSpeeds:Boolean(isGM&&phaseChart.accBeatOpen&&phaseChart.accLockedCount>0),
    showGmPlayhead:isGM,
    canNextPhase:queueVM.canAdvance,
    nextPhaseBlocker:queueVM.advanceBlocker,
    canSkipEmpty:Boolean(isGM&&queueVM.canAdvance&&phaseChart.nextActive?.canSkip),
    skipLabel:phaseChart.nextActive?.label||"Skip empty",
    priorityPause:phaseChart.priorityPause,
    priorityPauseLabel:phaseChart.priorityPause?"Priority pause on":"Auto-flow",
    canPinStop:Boolean(actor&&state.participants?.includes(actor.uuid)),
    ownReflexLabel:ownChartRow?.reflex?.label??"",
    ownReflexSummary:ownChartRow?.reflex?.summary??"",
    reflexNotice:ownChartRow?.choosesOver?.length
      ?`Leads reflex choice over ${ownChartRow.choosesOver.join(", ")}`
      :(ownChartRow?.held?"Holding reflex priority — jump in anytime":(ownChartRow?.waitsFor?.length?`Waits for ${ownChartRow.waitsFor.join(", ")}`:"")),
    canHold:Boolean(ownChartRow?.canHold),
    canJumpIn:Boolean(ownChartRow?.canJumpIn)
  }:{visible:false,beats:[]};
  const handlingStatus=actor?.type==="vehicle"?Number(actor.system?.handlingStatus??actor.system?.handling??0):null;
  const statusChipText=actor?.type==="driver"?`${round2(movement.speed)} mph · Rem ${formatInches(movement.remaining)}`:`${round2(movement.speed)} mph · HS ${handlingStatus??0} · Rem ${formatInches(movement.remaining)}`;
  const fullName=String(actingToken?.name??actor?.name??"No counter selected");

  const errors=currentErrors(fieldErrors??{},invalidFields);
  const row1={
    shortName:shortIdentity(fullName,20),fullName,
    // A counter on the map is chosen by selecting it. A vehicle without one can only be reached, or left, through this list.
    counterPicker:{show:Boolean(active&&actingChoices.length&&(!actor||actingChoices.length>1&&actingChoices.some(row=>!row.tokenUuid))),chosen:Boolean(actor),
      options:actingChoices.map(({value,tokenUuid,actorUuid,label})=>({value,tokenUuid,actorUuid,label,selected:Boolean(actor)&&value===(actingToken?.uuid??actor.uuid)}))},
    actorUuid:String(actor?.uuid??""),tokenUuid:String(actingToken?.uuid??""),gateBadge,
    orderButton:{label:"Order",ariaLabel:"Order — Toggle turn order",expanded:drawerOpen,controlsId:drawerOpen?String(drawerId):""},
    showGmTrigger:isGM,gmMenuOpen:Boolean(gmMenuOpen),showPhasePips:phasePips.visible&&shown.has("phasePips"),
    showWireframe:actor?.type==="vehicle"&&shown.has("wireframe"),showStatusChip:Boolean(actor)&&shown.has("statusChip"),
    phasePips,statusChipText,showMore:Boolean(row1Folding.showMore),moreOpen:Boolean(moreOpen&&row1Folding.showMore),
    foldedPhasePips:phasePips.visible&&folded.has("phasePips"),foldedWireframe:actor?.type==="vehicle"&&folded.has("wireframe"),
    foldedStatusChip:Boolean(actor)&&folded.has("statusChip"),folding:row1Folding
  };
  const required=({"gm-recovery":"gm-queue","forced-state":"forced","pending-push":"collision"})[scope.mode];
  const onFoot=buildOnFootSection({items,paceDraft,grenadeDraft,exitDraft,targetSnapshot,overrideLedger,errors,actor,state,descriptors:summary.actions,operator,jumpInfo:required?null:jumpInfo,returnVehicle,hiddenBlocking});
  const locked=[...ACTIVE_GATE_STATUSES,"unconfirmed","outcome-unknown"].includes(gateEntry?.status);
  const align=locked||required||actor?.type!=="vehicle"||summary.status!=="ready"||actor.system.destroyed?"Unavailable":evenOutRefusal(actor.system.turnState??{},summary.phaseKey,actingToken?.uuid);
  const verbs=buildRow2Verbs({align,jump:onFoot.jump,scope,descriptors:summary.actions,gmQueue:queueVM,row2Folding,actor,operator,viewerIsGM:isGM,pendingPush:collision?.pendingPush??pendingPush,hiddenBlocking,state,
    touching:Boolean(collision?.tokenBUuid&&collision.touching!==false&&contactAdmission(collision.priorContact??null)==="new")});
  const row2={crewTabs,crewOverflowOpen:Boolean(crewOverflowOpen&&crewTabs.showOverflow),verbs:verbs.visibleVerbs,overflowVerbs:verbs.overflowVerbs,showAllActions:verbs.showAllActions,allActionsOpen:Boolean(allActionsOpen&&verbs.showAllActions),folding:row2Folding};

  const allowed=[...row2.verbs,...row2.overflowVerbs].some(v=>v.traySection===activeTraySection&&v.action==="barOpenTraySection"&&v.available);
  const requested=(allowed||(isGM&&!required&&activeTraySection==="gm-queue"))&&activeTraySection;
  const section=requested||required||scope.mode;
  const isPanelOpen=isDocked&&open;
  const isDrawerPanel=Boolean(isDocked&&drawerOpen);
  const trayVisible=Boolean(active&&!isDocked&&trayOpen);
  const showPanelContainer=Boolean(isDocked?isPanelOpen:trayVisible);
  const showTraySection=Boolean(active&&(isDocked?(isPanelOpen&&!isDrawerPanel):trayVisible));
  const panelLauncher=Boolean(isDocked&&collapsedDockBar&&!active&&isPanelOpen&&launch.visible);
  const showRestingBarContent=Boolean(!collapsedDockBar&&visible);
  const specialized=specializedRows(input,{summary,operator,locked,mode:scope.mode,hiddenBlocking,
    crew:crewList.find(c=>c.id===crewTabs.selectedId)});
  const specializedGroups=[...new Set(specialized.map(r=>r.group))].map(label=>({label,rows:specialized.filter(r=>r.group===label)}));
  const dockPanelHeading=drawerOpen?"Turn order":(!active?"Encounter Launcher":(section==="gm-queue"?"GM Resolution Queue":`${fullName} — ${MODE_LABELS[scope.mode]??"Actions"}`));

  return {
    ruleset:ruleset?rulesetBadge(ruleset):null,
    specialized,specializedGroups,
    sheetId,hidden:!visible,active,isInactive:!active,isGM,mode:scope.mode,modePriorityLevel:scope.priorityLevel,modePriorityOrder:MODE_PRIORITY_ORDER,
    globalStatusNotice:scope.globalStatusNotice,hasGlobalStatusNotice:Boolean(scope.globalStatusNotice),
    cancelIncompatiblePreviews:Boolean(scope.cancelIncompatiblePreviews),cancelIncompatibleOverrides:Boolean(scope.cancelIncompatibleOverrides),
    density:layout.density,isCompact:layout.density==="compact",isDocked,isDesktop:!isDocked,collapsedDockBar,
    panelOpen:isPanelOpen,activePanel:effectivePanel,isDrawerPanel,trayOpen:trayVisible,
    showPanelContainer,showTraySection,showDockedLauncherInPanel:panelLauncher,showRestingBarContent,
    showPanelRows:panelLauncher||(collapsedDockBar&&active&&isPanelOpen),
    drawerOpen,drawerId:String(drawerId),dockPanelHeading,
    dockRestoreLabel:"Tactical Bar",dockRestoreAriaLabel:isPanelOpen?"Tactical Bar — Collapse panel":"Tactical Bar — Open panel",
    spaceRecovery:{
      insufficientSpace:Boolean(recovery.insufficientSpace),reason:recovery.reason??null,
      canMinimizeCameraDock:Boolean(recovery.canMinimizeCameraDock),canCollapsePanel:Boolean(recovery.canCollapsePanel),
      controls:(recovery.controls??[]).map(ctrl=>({...ctrl,barAction:ctrl.action==="minimizeCameraDock"?"barMinimizeCameraDock":"barCollapseDockPanel"})),
      requiresFocusCollapseForCamera:Boolean(recovery.requiresFocusCollapseForCamera)
    },
    layout,launcher:launch,
    operator:{
      actingVehicleUuid:operator.actingVehicleUuid,operatorVehicleUuid:operator.operatorVehicleUuid,
      physicalOccupants:operator.physicalOccupants.map(p=>({id:String(p.id??""),uuid:String(p.uuid??""),name:String(p.name??"")})),
      commandOperator:operator.commandOperator?{id:String(operator.commandOperator.id??""),uuid:String(operator.commandOperator.uuid??""),name:String(operator.commandOperator.name??"")}:null,
      isRemoteOperated:Boolean(operator.isRemoteOperated),remoteLinked:Boolean(operator.remoteLinked),
      operatorBanner:String(operator.operatorBanner??""),showOperatorBanner:Boolean(operator.remoteLinked||operator.isRemoteOperated),
      focusSenderTarget:operator.focusSenderTarget,showFocusSender:Boolean(operator.focusSenderTarget),
      receiverPhysicalControlsAllowed:Boolean(operator.receiverPhysicalControlsAllowed),authorized:Boolean(operator.authorized),
      sharedFiringActionKey:operator.sharedFiringActionKey
    },
    row1,row2,phaseStrip,
    tray:{
      section,heading:fullName,elevation:section==="gm-queue"?null:buildSideElevation(elevation,{dismissed:elevationDismissed}),
      isSpeed:section==="speed",isMove:section==="move",isFire:section==="fire",
      isOnFoot:section==="on-foot",isCollision:section==="collision",isGmQueue:section==="gm-queue",isForced:section==="forced",
      speed:buildSpeedSection({actor,items,state,speedDraft,canPushPlant,descriptors:summary.actions,errors,phaseChart,viewerIsGM:isGM}),
      move:buildMoveSection({road:overrideLedger?.scope?.command==="move"?overrideLedger.getOverride("road")?.usedValue:undefined,errors,preview,align,actor,state,obligations,moveDraft,descriptors:summary.actions,phaseEndWaiting:Boolean(queueVM.showConfirmPhaseEnd||queueVM.showDiscardAndRerun),viewerIsGM:isGM,hiddenBlocking}),
      fire:buildFireSection({actor,state,items,weaponsInput:weapons,targetSnapshot,descriptors:summary.actions,salvoComposer,salvo,overrideLedger,overrideState,movementComplete:Boolean(summary.movementComplete),fireDraft,targets,errors,firingArc,inspector:Boolean(isGM||isVehicleOwner)}),
      onFoot,
      collision:buildCollisionSection({collision,pendingPush,pointPicker,viewerIsGM:isGM,overrideLedger,rammerConfirmed,rammerFor}),
      gmQueue:queueVM,
      forced:{canCommit:!locked,active:Boolean(forcedState?.active),kind:String(forcedState?.kind??"forced"),label:String(forcedState?.label??"Forced maneuver"),summary:String(forcedState?.summary??"Resolve forced state before ordinary movement or fire.")}
    },
    showHiddenNotice:hiddenBlocking,hiddenNotice
  };
}
