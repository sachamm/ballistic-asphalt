// SPDX-License-Identifier: GPL-3.0-only
// How the sheets word a rules edition (#828): its badge, clock, grenade delays, damage timing, the bodies it
// offers, what a recharge costs, and what a change of edition would touch. Plain values in and out, no Foundry globals.
import {CLASSIC_RULESET,DELUXE_RULESET,RULESETS,isDeluxeRuleset,phasesPerTurn,resolveRuleset,rulesetLabel,scalePhases,stampToTurnPhase} from "../rules/ruleset.mjs";
import {DELUXE_RECHARGE_COSTS,deluxeLightBodyAllowed} from "../rules/deluxe/construction-light.mjs";
import {rulesetCompatibilityReport} from "../rules/ruleset-compatibility.mjs";
import {rechargeCost,rechargeMinutes} from "../rules/power-supply.mjs";
import {builtCells,builtHighOutput} from "../rules/plant-boosters.mjs";
import {constructionFamily,rechargeFamily} from "../rules/vehicles.mjs";
import {CAR_TRAILER_SOURCE} from "../rules/car-trailers.mjs";
import {BIG_RIG_SOURCE} from "../rules/big-rigs.mjs";
import {EJECTION_CLIMB_PHASES,EJECTION_CLIMB_RATE_INCHES,EJECTION_DELAY_PHASES} from "../rules/escape-gear.mjs";

const COUNT_WORDS=Object.freeze({5:"five",10:"ten",15:"fifteen",20:"twenty",30:"thirty"});
const countWord=count=>COUNT_WORDS[count]??String(count);

/** The edition a sheet shows as a badge, with its clock in words. */
export function rulesetBadge(ruleset) {
  const id=resolveRuleset(ruleset),label=rulesetLabel(id),phases=phasesPerTurn(id);
  return {id,label,deluxe:isDeluxeRuleset(id),phases,phasesLabel:`${phases} phases a turn`,title:`Rules: ${label}, ${phases} phases a turn`};
}
/** "Turn 2, phase 3" in Classic; Deluxe adds the length of its turn. */
export function turnPhaseLabel({turn,phase},ruleset) {
  return `Turn ${turn}, phase ${phase}${isDeluxeRuleset(ruleset)?` of ${phasesPerTurn(ruleset)}`:""}`;
}
/** The same for a saved phase stamp, inside a sentence. */
export function stampLabel(stamp,ruleset) {
  const {turn,phase}=stampToTurnPhase(stamp,ruleset);
  return `turn ${turn}, phase ${phase}`;
}
/** Phase counts the sheets put in words: a turn is one second long in both editions. */
export function phaseWords(ruleset) {
  const turn=phasesPerTurn(ruleset);
  return {last:turn,one:countWord(turn),two:countWord(turn*2),three:countWord(turn*3),twoCount:turn*2,threeCount:turn*3,fiveCount:turn*5,
    ejectDelay:scalePhases(EJECTION_DELAY_PHASES,ruleset),ejectClimb:scalePhases(EJECTION_CLIMB_PHASES,ruleset),ejectRate:EJECTION_CLIMB_RATE_INCHES*5/turn};
}

/** The shortest grenade delay in seconds: Deluxe may set one for the end of this same turn. */
export const grenadeDelayMin=ruleset=>isDeluxeRuleset(ruleset)?0:1;

// Both editions roll an attack's damage with the attack and apply it as the phase ends. Deluxe says so in full, since
// that end comes before the next of its ten phases and not at the end of the turn.
const DAMAGE_TIMING=Object.freeze({
  [CLASSIC_RULESET]:Object.freeze({fire:"damage resolves at phase end",feedback:"Any queued attack damage takes effect at phase end."}),
  [DELUXE_RULESET]:Object.freeze({fire:"damage is rolled at once and applied as this phase ends, before the next phase begins",
    feedback:"Attack damage is rolled at once and applied as this phase ends, before the next phase begins."})
});
export function damageTiming(ruleset) {
  const text=DAMAGE_TIMING[resolveRuleset(ruleset)];
  return {...text,sentence:text.fire[0].toUpperCase()+text.fire.slice(1)};
}

/** Everything the shared templates read about the edition in force. */
export const rulesetContext=ruleset=>({ruleset:rulesetBadge(ruleset),grenadeDelayMin:grenadeDelayMin(ruleset),damageTiming:damageTiming(ruleset),phaseWords:phaseWords(ruleset)});

// Families the first build also wants a named book for, whatever the edition.
const FAMILY_BOOKS=Object.freeze({trailer:CAR_TRAILER_SOURCE.publication,tractor:BIG_RIG_SOURCE.publication,semi:BIG_RIG_SOURCE.publication}),DELUXE_REFUSED_BODIES=Object.freeze(["semiDualFlatbed"]);
/**
 * Whether the body list offers this body. Deluxe offers what its first build accepts: an allowed family, and not a body
 * the edition leaves out. Classic has its own source checks beside each family. A saved body always stays in the list.
 */
export function bodyOffered(body,{ruleset,families,publications=new Set(),saved=""}={}) {
  if(body===saved||!isDeluxeRuleset(ruleset))return true;
  const family=constructionFamily(body);
  if(!families?.has(family)||DELUXE_REFUSED_BODIES.includes(body))return false;
  if(Object.hasOwn(FAMILY_BOOKS,family)&&!publications.has(FAMILY_BOOKS[family]))return false;
  return ["bus","truck","trailer","tractor","semi","helicopter"].includes(family)||deluxeLightBodyAllowed(body);
}

/**
 * What the recharge button will charge: the same edition, family and cells as the recharge service. A family the
 * edition has no price for gives the reason in place of a price, so the sheet still opens.
 */
export function rechargePreview({design={},power={},ruleset}) {
  const cells=builtCells(design).extraCells,highOutput=builtHighOutput(design).highOutputCells,family=rechargeFamily(design.body??""),minutes=rechargeMinutes(cells,highOutput);
  if(isDeluxeRuleset(ruleset)&&!Object.hasOwn(DELUXE_RECHARGE_COSTS,family))return {cost:null,minutes,unavailable:`${rulesetLabel(ruleset)} has no recharge price for a ${family}.`};
  return {cost:rechargeCost({value:power.value,max:power.max,cells,family,ruleset}),minutes,unavailable:""};
}

const FIELD_WORDS=Object.freeze({topSpeed:"Top speed",acceleration:"Acceleration",handlingClass:"Handling class","power.max":"Full power charge",
  sprintPhases:"Sprinting time",restPhases:"Resting time",breathElapsed:"Time under water",airPhases:"Air supply"});
const splitWords=key=>String(key).replace(/([a-z])([A-Z])/g,"$1 $2").toLowerCase();
/** One compatibility finding as a sentence for the GM. */
export function impactText(issue,target) {
  if(issue.code==="derived-stat-drift")return `${FIELD_WORDS[issue.field]??issue.field} is ${issue.current} now. Recalculating the design would make it ${issue.expected}.`;
  if(issue.code==="phase-counter") {
    const name=issue.field.startsWith("personalEffects.")?`Effect "${splitWords(issue.field.slice(16))}"`:FIELD_WORDS[issue.field]??issue.field;
    return `${name}${issue.itemName?` on ${issue.itemName}`:""} is saved as ${issue.value} phase${issue.value===1?"":"s"}. The number stays and will count at ${phasesPerTurn(target)} phases a turn.`;
  }
  return issue.message;
}

// Repeats of the same finding, from the option list and from the design check, are shown once.
function uniqueIssues(issues) {
  const seen=new Set();
  return issues.filter(issue=>{const key=`${issue.code==="phase-counter"?`${issue.field}:${issue.itemId??""}`:issue.message}`;if(seen.has(key))return false;seen.add(key);return true;});
}
/** Only what the other edition changes: a design's standing problems and hand-corrected figures are not its doing. */
export function designImpact(system,now,then) {
  const stats=system?.initialized?["topSpeed","acceleration","handlingClass"].filter(key=>now[key]!==then[key]).map(key=>[key,then[key]]):[];
  const power=system?.initialized&&now.powerCapacity!==then.powerCapacity?then.powerCapacity:system?.power?.max;
  return {errors:(then.errors??[]).filter(error=>!(now.errors??[]).includes(error)),powerCapacity:power,...Object.fromEntries(stats)};
}

/**
 * The impact audit: what a change to `target` would touch, record by record. `records` are {actor, place} rows and
 * `evaluate(actor, items, ruleset)` works a design out under an edition. Reads only; nothing is changed.
 */
export function rulesetImpact(records,target,{evaluate}={}) {
  const other=RULESETS.find(id=>id!==target),rows=[];
  for(const {actor,place=""} of records) {
    let issues;
    const designFor=evaluate&&((record,items)=>designImpact(record.system,evaluate(record,items,other),evaluate(record,items,target)));
    try{issues=rulesetCompatibilityReport(actor,actor.items,target,{designFor}).issues;}
    catch {
      // A design that cannot be worked out still has its options and counters checked.
      try{issues=rulesetCompatibilityReport(actor,actor.items,target).issues;}catch{issues=[];}
      issues=[...issues,{code:"unreadable",severity:"warning",field:"design",message:"This record could not be checked in full. Open it and recalculate its design after the change."}];
    }
    issues=uniqueIssues(issues);
    if(issues.length)rows.push({uuid:actor.uuid??"",name:actor.name??"",type:actor.type??"",place,
      blocked:issues.some(issue=>issue.severity==="error"),
      notices:issues.map(issue=>({code:issue.code,severity:issue.severity,text:impactText(issue,target)}))});
  }
  return {target,rows,checked:records.length,count:rows.reduce((sum,row)=>sum+row.notices.length,0),compatible:!rows.length};
}

/** What the rules-edition window shows. `t` words a key of BA.Ruleset; `running` is the encounter's edition, if one runs. */
export function rulesetSetupView({t,sheetId,first=false,current,target,running=null,legacy=false,impact=null,sending=false,error=""}) {
  const same=!first&&target===current,label=rulesetLabel(target),locked=running!==null;
  return {sheetId,first,locked,error,heading:t(first?"HeadingFirst":"Heading"),intro:t(first?"IntroFirst":"Intro"),
    current:first?"":t("InUse",{label:rulesetLabel(current)}),
    lockedText:locked?t("Locked",{label:rulesetLabel(running)}):"",legacyText:locked&&legacy?t("LegacyEncounter",{label:rulesetLabel(running)}):"",
    choices:RULESETS.map(id=>({...rulesetBadge(id),selected:id===target,summary:t(id===DELUXE_RULESET?"DeluxeSummary":"ClassicSummary")})),
    // Nothing can be changed during an encounter, so nothing is worked out for it.
    audit:locked?null:{heading:t("AuditHeading",{label}),
      summary:same||!impact?t("AuditSame"):impact.compatible?t("AuditClear",{count:impact.checked}):t("AuditCount",{checked:impact.checked,rows:impact.rows.length}),
      rows:same?[]:(impact?.rows??[]).map(row=>({...row,typeLabel:t(row.type==="vehicle"?"RowVehicle":"RowDriver"),verdict:t(row.blocked?"RowBlocked":"RowCheck"),openLabel:t("OpenRecord",{name:row.name})}))},
    applyLabel:t(first?"ApplyFirst":"Apply"),canApply:!locked&&!same&&!sending};
}
