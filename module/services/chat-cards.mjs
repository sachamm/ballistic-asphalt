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

// A report as its parts. A command's report is a plain string, or a list of lines; either is shown whole as the
// summary. A caller that has the parts may give {summary, details, timing, variant} instead. Nothing is read out
// of a report's wording.
function reportParts(result) {
  if(!structured(result))return {summary:Array.isArray(result)?lines(result):[String(result)],details:[],timing:"",variant:""};
  return {summary:lines(result.summary),details:lines(result.details),timing:typeof result.timing==="string"?result.timing:"",variant:typeof result.variant==="string"?result.variant:""};
}

// A request waiting for the GM's client to resolve it.
export const pendingCard=(action,{escape=escapeCardText}={})=>`<div class="ballistic-asphalt ba-card ba-card--pending"><p class="ba-command">${escape(action)}: awaiting GM resolution</p></div>`;

// A finished report. `action` names the command it answers and sorts the card when the report names no variant;
// `variant` sorts a report that answers no command. `timing` is shown on attack cards only.
export function resultCard(result,{action="",variant="",timing="",escape=escapeCardText}={}) {
  const report=reportParts(result);
  const kind=[report.variant,variant].find(name=>CARD_VARIANTS.includes(name))??cardVariant(action);
  const summary=report.summary.length?report.summary:[""],footer=kind==="attack"?report.timing||String(timing??""):"";
  return `<article class="ballistic-asphalt ba-result ba-card ba-card--${kind}"><h3><span class="ba-card__kicker">Ballistic Asphalt</span> · ${CARD_CATEGORIES[kind]}</h3>`
    +paragraphs(summary,escape,' class="ba-card__summary"')
    +(report.details.length?`<details><summary data-keyboard-focus="true">Details</summary>${paragraphs(report.details,escape)}</details>`:"")
    +(footer?`<footer class="ba-card__timing">${escape(footer)}</footer>`:"")
    +"</article>";
}

// A refused or failed request, or one the GM's client stopped resolving partway (services/stranded-commands.mjs).
// The message stays a direct child paragraph of the card's root.
export const refusalCard=(text,{interrupted=false,escape=escapeCardText}={})=>`<div class="ballistic-asphalt ba-card ba-card--${interrupted?"interrupted":"error"}"><p class="ba-error">${escape(text)}</p></div>`;
