// SPDX-License-Identifier: GPL-3.0-only
// The chat cards the system posts (issue #818; docs/planning/ui-ux-plan.md, 4.5). Every site that writes a card
// builds its HTML here: a request waiting for the GM, a finished report, and a refusal or interrupted request.
// The builder is pure: it reads no document and no Foundry global, and it escapes every text it is given, with
// its own escaper unless the caller passes the host's as `escape`.
//
// A card shows only what its caller hands over. A finished report is the text the command returned, which every
// player may read. Reasons kept for the GM (services/gm-notice.mjs), reconciliation notes, hidden counters' names
// and concealed weapons are never looked up here, and a caller must not put them in `details`: a collapsed
// section is still sent to, and can be opened by, everyone who sees the card.

const HTML_ESCAPES=Object.freeze({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"});
export const escapeCardText=value=>String(value??"").replace(/[&<>"']/g,character=>HTML_ESCAPES[character]);

// The five kinds of finished report and the heading each carries.
export const CARD_CATEGORIES=Object.freeze({move:"Movement",attack:"Attack",phase:"Phase",collision:"Collision",service:"Service"});
export const CARD_VARIANTS=Object.freeze(Object.keys(CARD_CATEGORIES));

// A command's kind of report, by its action name. Anything not listed is a service report: purchases, fittings,
// crew and equipment changes, and whatever is added later without being sorted here.
const ACTIONS=Object.freeze({
  move:["move","speed","holdMovement","skipMovement","skip","evenOut","continueSpecial","conformPivot","recoverSpin","hazard","crash","climb","walkCycle","hiddenFootMovement",
    "jumpTakeoff","jumpLanding","jumpFromVehicle","boardMovingVehicle","launchHangGlider","maneuverHangGlider","gliderTurbulence","fallStart","fallPerson","edgeCornerClear",
    "edgeLandingClear","roadFork","takeControl","stopPickUp"],
  attack:["attack","personalAttack","meleeAttack","areaSweep","computerGunnerFire","fireArtillery","fireGrenadeLauncher","fireGyroslugger","fireNaval","firePersonalGrenadeLauncher",
    "fireRifleGrenade","fireRockets","fireTripod","throwGrenade","throwOutGrenade","cycleBladePass","tireFire","shootCeiling","detonateBomb","detonateMines",
    "triggerPedestrianDischarger","triggerCapacitors","triggerPlunger","automatic","damage","damageHitch","selectSweepCasualties"],
  phase:["start","next","end","confirmPhaseEnd","acknowledgeReconciliation","discardPendingHit","discardPhaseDebris","fastForwardOutOfContact","startRace","endRace","correctRace",
    "conditions","setNightCombat","setFiringWeather","reinforcementClock"],
  collision:["collision","obstacleCollision","rubbleCollision","navalContact","ditchFall","fallImpact"]
});
const VARIANT_OF=new Map(Object.entries(ACTIONS).flatMap(([variant,actions])=>actions.map(action=>[action,variant])));
export const cardVariant=action=>VARIANT_OF.get(action)??"service";

// When a report was resolved, for an attack card's footer: "" outside an active encounter.
export const cardTiming=state=>state?.active===true&&Number.isFinite(state.turn)&&Number.isFinite(state.phase)?`Turn ${state.turn}, phase ${state.phase}`:"";

// What a failed command shows on its card: its public text when it has one (the full reason stays in the GM's notice).
export const refusalText=failure=>String(failure?.publicMessage??failure?.message??failure);

const lines=value=>(Array.isArray(value)?value:value===undefined||value===null?[]:[value]).map(line=>String(line)).filter(line=>line!=="");
const paragraphs=(texts,escape,attributes="")=>texts.map(text=>`<p${attributes}>${escape(text)}</p>`).join("");
const structured=value=>value!==null&&typeof value==="object"&&!Array.isArray(value)&&Object.hasOwn(value,"summary");
const provenanceField=value=>["string","number","boolean"].includes(typeof value)?String(value).trim():"";

function normalizeProvenance(value) {
  const list=Array.isArray(value)?value:(value&&typeof value==="object"?[value]:[]);
  return list.flatMap(entry=>{
    if(!entry||typeof entry!=="object"||Array.isArray(entry))return [];
    const mapValue=provenanceField(entry.mapValue??entry.mapSaid??entry.map);
    const usedValue=provenanceField(entry.usedValue??entry.used);
    if(!mapValue&&!usedValue)return [];
    const reason=provenanceField(entry.reason)||"Not stated";
    return [{mapValue:mapValue||"None",usedValue:usedValue||"None",reason}];
  });
}

// Public override provenance list (<dl class="ba-card__provenance">) rendered
// on completed encounter cards when a situational override was applied.
// Allowlists only mapValue, usedValue, and reason so private GM diagnostics
// are never rendered, and omits markup completely when empty.
export function provenanceMarkup(provenance,{escape=escapeCardText}={}) {
  const entries=normalizeProvenance(provenance);
  if(!entries.length)return "";
  return entries.map(({mapValue,usedValue,reason})=>
    `<dl class="ba-card__provenance"><dt>Map said</dt><dd>${escape(mapValue)}</dd><dt>Used</dt><dd>${escape(usedValue)}</dd><dt>Reason</dt><dd>${escape(reason)}</dd></dl>`
  ).join("");
}

// A report as its parts. A command's report is a plain string, or a list of lines; either is shown whole as the
// summary. A caller that has the parts may give {summary, details, timing, variant, provenance} instead. Nothing is read out
// of a report's wording.
function reportParts(result) {
  if(!structured(result))return {summary:Array.isArray(result)?lines(result):[String(result)],details:[],timing:"",variant:"",provenance:[]};
  return {
    summary:lines(result.summary),
    details:lines(result.details),
    timing:typeof result.timing==="string"?result.timing:"",
    variant:typeof result.variant==="string"?result.variant:"",
    provenance:normalizeProvenance(result.provenance)
  };
}

// A request waiting for the GM's client to resolve it.
export const pendingCard=(action,{escape=escapeCardText}={})=>`<div class="ballistic-asphalt ba-card ba-card--pending"><p class="ba-command">${escape(action)}: awaiting GM resolution</p></div>`;

// A finished report. `action` names the command it answers and sorts the card when the report names no variant;
// `variant` sorts a report that answers no command. `timing` is shown on attack cards only.
export function resultCard(result,{action="",variant="",timing="",provenance=null,escape=escapeCardText}={}) {
  const report=reportParts(result);
  const kind=[report.variant,variant].find(name=>CARD_VARIANTS.includes(name))??cardVariant(action);
  const summary=report.summary.length?report.summary:[""],footer=kind==="attack"?report.timing||String(timing??""):"";
  const provenanceEntries=report.provenance.length?report.provenance:normalizeProvenance(provenance);
  return `<article class="ballistic-asphalt ba-result ba-card ba-card--${kind}"><h3><span class="ba-card__kicker">Ballistic Asphalt</span> · ${CARD_CATEGORIES[kind]}</h3>`
    +paragraphs(summary,escape,' class="ba-card__summary"')
    +(report.details.length?`<details><summary data-keyboard-focus="true">Details</summary>${paragraphs(report.details,escape)}</details>`:"")
    +provenanceMarkup(provenanceEntries,{escape})
    +(footer?`<footer class="ba-card__timing">${escape(footer)}</footer>`:"")
    +"</article>";
}

// A refused or failed request, or one the GM's client stopped resolving partway (services/stranded-commands.mjs).
// The message stays a direct child paragraph of the card's root.
export const refusalCard=(text,{interrupted=false,escape=escapeCardText}={})=>`<div class="ballistic-asphalt ba-card ba-card--${interrupted?"interrupted":"error"}"><p class="ba-error">${escape(text)}</p></div>`;

export const WORKSHOP_CARD_ACTIONS=Object.freeze({
  workshopSave:"Workshop changes saved",
  workshopResetBuild:"Build reset",
  installCataloguePreset:"Equipment installed"
});

function formatWorkshopTotals(totals) {
  if(totals===undefined||totals===null||totals==="")return [];
  if(typeof totals==="string")return [totals];
  if(Array.isArray(totals))return lines(totals);
  if(typeof totals!=="object")return [];
  const parts=[],finiteNumber=value=>typeof value==="number"&&Number.isFinite(value);
  if(finiteNumber(totals.weight))parts.push(finiteNumber(totals.maxWeight)?`Weight ${totals.weight}/${totals.maxWeight} lb`:`Weight ${totals.weight} lb`);
  if(finiteNumber(totals.cost))parts.push(`Cost $${totals.cost}`);
  if(finiteNumber(totals.spaces))parts.push(finiteNumber(totals.maxSpaces)?`Spaces ${totals.spaces}/${totals.maxSpaces}`:`Spaces ${totals.spaces}`);
  if(finiteNumber(totals.handlingClass))parts.push(`HC ${totals.handlingClass}`);
  if(finiteNumber(totals.topSpeed))parts.push(`Top ${totals.topSpeed} mph`);
  if(finiteNumber(totals.acceleration))parts.push(`Accel ${totals.acceleration} mph`);
  return parts.length?[parts.join(" · ")]:[];
}

// Structured clean-room Workshop final-changes Chat card (spec §4.3, #841). Public visibility, zero private GM diagnostics.
export function workshopChangesCard(entry,{escape=escapeCardText}={}) {
  const data=entry&&typeof entry==="object"&&!Array.isArray(entry)?entry:{};
  const actionKey=typeof data.action==="string"&&Object.hasOwn(WORKSHOP_CARD_ACTIONS,data.action)?data.action:"workshopSave";
  const actionLabel=WORKSHOP_CARD_ACTIONS[actionKey];
  const actor=typeof data.actor==="string"&&data.actor.trim()?data.actor.trim():"Player";
  const vehicle=typeof data.vehicle==="string"&&data.vehicle.trim()?data.vehicle.trim():"Vehicle";
  const changes=lines(data.changes??data.summary);
  const changeList=changes.length?changes:["No changes listed."];
  const totals=formatWorkshopTotals(data.totals);
  const readiness=typeof data.readiness==="string"&&data.readiness.trim()?data.readiness.trim():"";
  return `<article class="ballistic-asphalt ba-result ba-card ba-card--service ba-card--workshop" data-workshop-action="${escape(actionKey)}">`
    +`<h3><span class="ba-card__kicker">Ballistic Asphalt</span> · Workshop</h3>`
    +`<p class="ba-card__summary">${escape(data.status==="partial"?`Recovery required: only part of a change to ${vehicle} by ${actor} was saved.`:`${actionLabel} for ${vehicle} by ${actor}.`)}</p>`
    +`<ul class="ba-card__changes">${changeList.map(item=>`<li>${escape(item)}</li>`).join("")}</ul>`
    +(totals.length?paragraphs(totals,escape,' class="ba-card__totals"'):"")
    +(readiness?`<footer class="ba-card__readiness">${escape(readiness)}</footer>`:"")
    +"</article>";
}

// Non-intrusive Chat summary link posted when a fight ends (spec §1.2 & §7.5, #841).
export function fightSummaryCard(summary,{escape=escapeCardText}={}) {
  const data=typeof summary==="string"?{fightId:summary}:(summary&&typeof summary==="object"&&!Array.isArray(summary)?summary:{});
  const fightId=typeof data.fightId==="string"?data.fightId.trim():"";
  const scene=typeof data.scene==="string"&&data.scene.trim()?data.scene.trim():"";
  const headline=scene?`Fight ended on ${scene}. Awards are ready for GM review.`:"Fight ended. Awards are ready for GM review.";
  const button=`<button type="submit" class="ba-fight-awards-link" data-action="openFightAwards" data-fight-id="${escape(fightId)}">View fight awards (GM)</button>`;
  return `<article class="ballistic-asphalt ba-result ba-card ba-card--phase ba-card--fight-summary">`
    +`<h3><span class="ba-card__kicker">Ballistic Asphalt</span> · Fight summary</h3>`
    +`<p class="ba-card__summary">${escape(headline)}</p>`
    +`<form class="ba-card__actions" data-fight-awards-form>${button}</form>`
    +"</article>";
}
