// SPDX-License-Identifier: GPL-3.0-only
// The Foundry side of the Tactical Bar's dispatcher (#950): dialogs, navigation and the movement preview it is given.
// Dialogs only collect a choice. The dispatcher checks it again and the gameplay services decide.
import {
  diagnoseEncounterConflicts, encounter, reconcileOccupancyConflict, repairEncounterRoster, viewerMovePreview
} from "../services/gameplay.mjs";
import {clearMovementOverlay} from "./movement-overlay.mjs";
import {sweepCasualtyViews} from "./sweep-casualties.mjs";

export const PREVIEW_ORIGIN="ba-tactical-bar";
const escape=value=>foundry.utils.escapeHTML(String(value??""));
const lines=text=>String(text??"").split("\n").filter(Boolean).map(line=>`<p>${escape(line)}</p>`).join("");
const options=(rows,selected)=>rows.map(([value,label])=>`<option value="${escape(value)}"${value===selected?" selected":""}>${escape(label)}</option>`).join("");
const dialog=()=>foundry.applications.api.DialogV2;
const byUuid=uuid=>{try{return uuid?foundry.utils.fromUuidSync(uuid):null;}catch{return null;}};

/** Ask a yes/no question. Closing the window answers no. */
export async function confirmAction(message) {
  return await dialog().confirm({window:{title:"Confirm action"},content:lines(message),rejectClose:false,modal:true})===true;
}

// One form in a dialog. `read` turns its controls into the answer; closing or cancelling answers null.
async function ask({title,content,label,read}) {
  const answer=await dialog().wait({window:{title},content,rejectClose:false,modal:true,buttons:[
    {action:"accept",label,default:true,callback:(event,button)=>read(button.form)},
    {action:"cancel",label:"Cancel",callback:()=>null}
  ]});
  return answer&&typeof answer==="object"?answer:null;
}

/** The message's own window, as the vehicle sheet opens it. */
export async function openReport(message) {
  await new CONFIG.ChatMessage.popoutClass({message}).render({force:true});
}

/** The counter's placeable on the viewed scene, if this user can see it. */
function counterFor(actorUuid) {
  return globalThis.canvas?.tokens?.placeables?.find(token=>token.actor?.uuid===actorUuid&&token.visible!==false&&(game.user.isGM||!token.document.hidden))??null;
}
function pinCounter(ui,actor) {
  const token=counterFor(actor.uuid);
  delete ui.actingTokenUuid;delete ui.actingActorUuid;
  if(token)ui.actingTokenUuid=token.document.uuid;else ui.actingActorUuid=actor.uuid;
  if(token?.isOwner)token.control({releaseOthers:true});
}
export function focusSender({ui,input}) {
  const sender=byUuid(input.actor?.system.guidance?.senderId?game.actors.get(input.actor.system.guidance.senderId)?.uuid:"");
  if(sender)pinCounter(ui,sender);
}
export function returnToVehicle({ui,input}) {
  const vehicle=byUuid(input.returnVehicle?.uuid);
  if(vehicle)pinCounter(ui,vehicle);
}
export const openVehicleRecord=({input})=>byUuid(input.actor?.uuid)?.sheet?.render({force:true});
/** The vehicle's sheet at Campaign service, where paid armor is installed or cleared until it has a window of its own. */
export async function openPaidArmor({target}) {
  const sheet=byUuid(target.dataset.vehicleUuid)?.sheet;
  await sheet?.render({force:true});
  const heading=sheet?.element?.querySelector('[data-focus-key="campaign-service"]');
  if(!heading)return;
  heading.closest("details").open=true;heading.scrollIntoView({block:"start"});heading.focus();
}
export const viewScene=()=>ui.sidebar?.changeTab?.("scenes","primary");

const collisionLines=conflict=>(conflict.collisionStatus??[]).filter(pair=>pair.status).map(pair=>
  `<li>Collision between them in turn ${escape(pair.turn)}, phase ${escape(pair.phase)}: ${pair.status==="applying"?"interrupted; decide the remaining effects by hand":"already applied"}. It is never run again.</li>`).join("");
function conflictList(diagnostic) {
  if(!diagnostic.conflicts.length)return "<p>No one is aboard two vehicles, and no equipment record is shared.</p>";
  return `<ul>${diagnostic.conflicts.map(conflict=>`<li><strong>${escape(conflict.personName??conflict.itemName)}</strong> ${conflict.kind==="double-occupancy"?"counts as aboard":"is recorded on"} ${escape(conflict.vehicleNames.join(" and "))}.<ul><li>Record: <code>${escape(conflict.documentUuid)}</code></li><li>Vehicles: ${conflict.vehicleUuids.map(uuid=>`<code>${escape(uuid)}</code>`).join(", ")}</li>${collisionLines(conflict)}</ul></li>`).join("")}</ul>`;
}
const notes=rows=>rows?.length?`<p>Reserved places are allowed and stay as they are:</p><ul>${rows.map(row=>`<li>${escape(row)}</li>`).join("")}</ul>`:"";

/** GM: what is in conflict, without changing anything. */
export async function openConflictDiagnostic() {
  const diagnostic=diagnoseEncounterConflicts();
  await dialog().prompt({window:{title:"Occupancy conflict"},content:`${conflictList(diagnostic)}${notes(diagnostic.reservationNotes)}`,ok:{label:"Close"},rejectClose:false});
}

const choiceFields=conflicts=>conflicts.filter(conflict=>conflict.kind==="double-occupancy").map(conflict=>
  `<label>${escape(conflict.personName)} starts in <select name="person" data-person="${escape(conflict.personUuid)}">${options(conflict.vehicleUuids.map((uuid,index)=>[uuid,conflict.vehicleNames[index]]),conflict.vehicleUuids[0])}</select></label>`).join("");
const readChoices=form=>Object.fromEntries([...form.querySelectorAll("[data-person]")].map(select=>[select.dataset.person,select.value]));

/** GM, between encounters: choose where each doubly seated person starts. */
export async function openRepairRoster({refresh}={}) {
  const {conflicts}=diagnoseEncounterConflicts(),people=conflicts.filter(conflict=>conflict.kind==="double-occupancy");
  if(!people.length)return openConflictDiagnostic();
  const choice=await ask({title:"Repair Roster",label:"Review change",content:`${conflictList({conflicts})}${choiceFields(conflicts)}`,read:form=>({choices:readChoices(form)})});
  if(!choice)return;
  const {preview}=await repairEncounterRoster(choice);
  const summary=preview.remedies.map(remedy=>remedy.kind==="double-occupancy"
    ?`${remedy.personName} starts in ${remedy.chosenVehicleName}. ${remedy.preservedReservations.map(row=>row.note).join("; ")}`
    :`${remedy.itemName} stays shared by ${remedy.vehicleNames.join(" and ")}: remove one copy by hand.`);
  if(!await confirmAction([...summary,"Save these starting places?"].join("\n")))return;
  await repairEncounterRoster({...choice,confirm:true,expectedRevision:preview.revision});
  await refresh?.();
}

/** GM, during an encounter: settle a person or record saved on two vehicles. */
export async function openLegacyReconciliation({refresh}={}) {
  if(!encounter().active)return openRepairRoster({refresh});
  const {conflicts}=diagnoseEncounterConflicts();
  if(!conflicts.length)return openConflictDiagnostic();
  const items=conflicts.filter(conflict=>conflict.kind==="shared-equipment");
  const choice=await ask({title:"Legacy reconciliation",label:"Review change",
    content:`${conflictList({conflicts})}${choiceFields(conflicts)}<label><input type="checkbox" name="reservation"> Also remove their place in the other vehicle</label>${items.map(conflict=>`<label>Remove ${escape(conflict.itemName)} from <select data-shared="${escape(conflict.documentUuid)}">${options([["","Leave as it is"],...conflict.vehicleUuids.map((uuid,index)=>[uuid,conflict.vehicleNames[index]])],"")}</select></label>`).join("")}`,
    read:form=>({choices:readChoices(form),removeConflictingReservation:form.elements.reservation.checked,
      removeSharedEquipmentFrom:Object.fromEntries([...form.querySelectorAll("[data-shared]")].filter(select=>select.value).map(select=>[select.dataset.shared,select.value]))})});
  if(!choice)return;
  const {preview}=await reconcileOccupancyConflict(choice);
  const summary=preview.plans.flatMap(plan=>[plan.kind==="double-occupancy"
    ?`${plan.personName} stays aboard ${plan.retainedAssignment.vehicleName}; ${choice.removeConflictingReservation?"removed from":"no longer aboard"} ${plan.conflictingRemoval.map(row=>row.vehicleName).join(" and ")}.`
    :plan.removeFromVehicleUuid?`${plan.itemName} is deleted from ${plan.vehicleNames[plan.vehicleUuids.indexOf(plan.removeFromVehicleUuid)]}.`:`${plan.itemName} is left as it is.`,
  ...(plan.dependentRecords??[]).filter(row=>row.kind!=="collision-contact").map(row=>`Check afterwards: ${row.itemName??row.operation??row.kind}${row.vehicleName?` on ${row.vehicleName}`:""}.`)]);
  if(!await confirmAction([...summary,...preview.adjudicationEffects.map(effect=>effect.note),"Apply this reconciliation?"].join("\n")))return;
  const result=await reconcileOccupancyConflict({...choice,confirm:true,expectedRevision:preview.revision});
  globalThis.ui?.notifications?.info?.(result.text);
  await refresh?.();
}

/** Who an area sweep hits, or the GM's decision about it. */
export async function chooseSweep(id,input) {
  const state=encounter(),sweep=state.pendingSweeps?.find(row=>row.id===id);
  if(!sweep)return null;
  const actorUuid=game.user.isGM?sweep.attackerUuid:input.actor?.uuid;
  const view=sweepCasualtyViews({state,user:game.user,actorUuid,owns:uuid=>Boolean(byUuid(uuid)?.isOwner)}).find(row=>row.id===id);
  if(!view?.choose)return null;
  const buttons=[{action:"accept",label:"Confirm casualties",default:true,callback:(event,button)=>({selectedTargetUuids:[...button.form.querySelectorAll("input:checked")].map(box=>box.value)})}];
  if(view.canAuthorize)buttons.push({action:"authorize",label:"Let the attacker choose",callback:()=>({authorizeContested:true})});
  if(game.user.isGM)buttons.push({action:"cancelSweep",label:"Cancel this sweep",callback:()=>({cancel:true})});
  buttons.push({action:"cancel",label:"Back",callback:()=>null});
  const answer=await dialog().wait({window:{title:"Area sweep casualties"},rejectClose:false,modal:true,buttons,
    content:`<p>${escape(view.summary)}</p><fieldset><legend>${escape(view.legend)}</legend>${view.targets.map(target=>`<label><input type="checkbox" value="${escape(target.id)}"> ${escape(target.name)} (${escape(target.damage)} damage)</label>`).join("")}</fieldset>`});
  return answer&&typeof answer==="object"?answer:null;
}

/** The route and speeds for the computer driver, or its disengagement. */
export async function chooseAutopilot(input) {
  const program=input.actor?.system.autopilot??{};
  if(program.engaged)return await confirmAction(`Autopilot is driving: ${program.route}.\nDisengage it?`)?{engaged:false}:null;
  const speed=(name,label)=>`<label>${label} (mph) <input type="number" name="${name}" min="0" step="2.5" value="${escape(program[name]??0)}"></label>`;
  return ask({title:"Program autopilot",label:"Save route and engage",
    content:`<label>Roads, turns and destination <input type="text" name="route" maxlength="300" value="${escape(program.route)}"></label>${speed("cruise","Cruise")}${speed("turning","Turning")}${speed("passing","Passing")}<label><input type="checkbox" name="positionFix"> Map covers the route and satellite and local signals are available</label>`,
    read:form=>({route:form.elements.route.value,positionFix:form.elements.positionFix.checked,cruise:form.elements.cruise.value,turning:form.elements.turning.value,passing:form.elements.passing.value})});
}

/** Plan the drafted move from what this user can see, and draw it for this client only. */
export function previewTacticalMove({payload,actorUuid}) {
  const actor=byUuid(actorUuid);
  return actor?viewerMovePreview(actor,payload,game.user,{origin:PREVIEW_ORIGIN}):null;
}
/** Mark a drafted point for this user only, and bring it into view. */
export async function showPoint(point,input) {
  const x=point.x??point.exitX,y=point.y??point.exitY,scale=input.actingToken?.scale;
  if(point.auto||![x,y,scale].every(Number.isFinite))return {ok:true,point:true,publicMessage:"The exit square is chosen when the jump resolves."};
  const at={x:x*scale,y:y*scale};
  await canvas.animatePan(at);
  canvas.controls.drawPing(at,{user:game.user});
  return {ok:true,point:true,publicMessage:"Marked on your map."};
}
export const clearTacticalPreview=()=>clearMovementOverlay({origin:PREVIEW_ORIGIN});
