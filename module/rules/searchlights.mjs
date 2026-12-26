// SPDX-License-Identifier: GPL-3.0-only
// Classic p. 59 searchlights, with the p. 27 to-hit list entries that name them.
// A light only matters at night. Its operator rolls like a to-hit roll: 3 or
// more tracks the target, which then draws no darkness penalty from attackers;
// 6 or more on a blinding attempt also blinds the target vehicle's occupants,
// whose own fire takes -10 for as long as the light stays on them.
import {attackResult} from "./combat.mjs";
import {choice,finite} from "./validation.mjs";
import {flareNight} from "./flares.mjs";

export const SEARCHLIGHT_KIND="searchlight";
export const PERSONAL_SEARCHLIGHT_KIND="personalSearchlight";
export const PERSONAL_SEARCHLIGHT_SOURCE=Object.freeze({publication:"compendium-2e-1990",page:47});
export const PORTABLE_SEARCHLIGHT_REQUIRED=7;
export const PORTABLE_SEARCHLIGHT_CHARGES=4;
export const PORTABLE_SEARCHLIGHT_RECHARGE_COST=5;
export const SEARCHLIGHT_MODES=Object.freeze(["track","blind"]);
export const SEARCHLIGHT_REQUIRED=Object.freeze({track:3,blind:6});
// Specific-target entry for shooting at the light itself.
export const SEARCHLIGHT_TARGET_MODIFIER=-3;
// "Firer blinded by searchlight" visibility entry.
export const SEARCHLIGHT_BLINDED_PENALTY=-10;
// p. 59: a blinded character's maneuvers are "at +D3". This is difficulty
// notation, like the p. 8 controlled skid's "+D3 difficulty", not a die roll.
export const SEARCHLIGHT_BLINDED_MANEUVER=3;

// Extra difficulty for one move by a blinded driver. Straight movement and
// hazards are not maneuvers, so only an actual maneuver takes it.
export function blindedManeuverDifficulty({blinded=false,maneuver=false}={}) {
  return blinded===true&&maneuver===true?SEARCHLIGHT_BLINDED_MANEUVER:0;
}

const system=item=>item?.system??item??{};

// An installed vehicle light or an unstored portable searchlight that still has DP. Packed spares do nothing.
export function workingSearchlight(item) {
  const data=system(item);
  if(data.kind===PERSONAL_SEARCHLIGHT_KIND)return Boolean(data.personal)&&!data.storedIn&&(data.durability?.value??0)>0;
  return data.kind===SEARCHLIGHT_KIND&&data.location!=="cargo"&&(data.durability?.value??0)>0;
}

// Resolve one operator roll. `modifiers` must already exclude darkness: the
// caller builds them like any other to-hit roll without the night entry.
// Portable searchlights (Compendium 1990, p. 47) use a to-hit of 7.
export function searchlightAttempt({mode,dice,modifiers={},night=false,smokeBetween=false,portable=false}={}) {
  choice(mode,SEARCHLIGHT_MODES,"searchlight use");
  finite(dice,"Searchlight roll",{min:2,max:12,integer:true});
  if(night!==true)throw new Error("Searchlights have no effect in daylight; enable night combat first.");
  if(mode==="blind"&&smokeBetween)throw new Error("A searchlight cannot blind through smoke.");
  const toHit=portable?PORTABLE_SEARCHLIGHT_REQUIRED:SEARCHLIGHT_REQUIRED[mode];
  const result=attackResult({dice,toHit,modifiers});
  // A missed blinding attempt records nothing; the source gives it no lesser effect.
  return {mode,dice,modifiers:result.modifiers,total:result.total,required:result.required,success:result.hit,tracked:result.hit,blinded:mode==="blind"&&result.hit,...(portable?{portable:true}:{})};
}

// The written fields of the per-turn record. The digest binds them together,
// so a save that a hook changed is invalid for effects, for the once-per-turn
// limit and for the command's report alike. Unrelated extra fields are ignored.
export const SEARCHLIGHT_RECORD_FIELDS=Object.freeze(["turn","mode","operatorId","targetActorUuid","targetName","dice","total","required","tracked","blinded"]);
// `runs` (tinted windows, below) and `portable` join the digest only when present, so older records keep their digest.
const digestOf=record=>JSON.stringify([...SEARCHLIGHT_RECORD_FIELDS.map(key=>record[key]??null),...(record.runs===undefined?[]:[record.runs]),...(record.portable===true?[true]:[])]);

// The persisted per-turn record on the light. It lapses when the turn changes.
export function searchlightRecord({attempt,turn,operatorId,targetActorUuid,targetName,runs}) {
  if(typeof turn!=="string"||!turn)throw new Error("Searchlight records need the encounter turn.");
  if(typeof targetActorUuid!=="string"||!targetActorUuid)throw new Error("Searchlight records need a target.");
  if(runs!==undefined&&(!Array.isArray(runs)||!runs.length||!runs.every(validRun)))throw new Error("A searchlight record's runs of light must each name a target and its first and last turn.");
  const record={turn,mode:attempt.mode,operatorId:String(operatorId??""),targetActorUuid,targetName:String(targetName??""),dice:attempt.dice,total:attempt.total,required:attempt.required,tracked:attempt.tracked,blinded:attempt.blinded,...(runs===undefined?{}:{runs:runs.map(run=>({target:run.target,first:run.first,last:run.last}))}),...(attempt.portable===true?{portable:true}:{})};
  return {...record,digest:digestOf(record)};
}

// One validity rule: the record belongs to this turn, its fields match its
// digest, and its outcome is consistent with its roll.
export function validSearchlightRecord(record,turn) {
  if(!record||typeof record!=="object"||record.turn!==turn||!SEARCHLIGHT_MODES.includes(record.mode))return false;
  if(typeof record.digest!=="string"||record.digest!==digestOf(record))return false;
  if(typeof record.targetActorUuid!=="string"||!record.targetActorUuid)return false;
  const expectedRequired=record.portable===true?PORTABLE_SEARCHLIGHT_REQUIRED:SEARCHLIGHT_REQUIRED[record.mode];
  if(record.required!==expectedRequired||!Number.isInteger(record.dice)||record.dice<2||record.dice>12||!Number.isFinite(record.total))return false;
  const success=record.dice!==2&&record.total>=record.required;
  return record.tracked===success&&record.blinded===(record.mode==="blind"&&success);
}

// Sheet label for a light's last saved use, under the same validity rule.
export function searchlightStatus(record,{active=false,turn=""}={}) {
  if(!record?.targetName)return "";
  const status=active&&validSearchlightRecord(record,turn)?"this turn":active&&record.turn===turn?"not recorded":"lapsed";
  return `${record.blinded?"blinded":record.tracked?"lit":"missed"} ${record.targetName} (${status})`;
}

// One run of light on one target, as a record keeps it: the turn it began and the last turn a light reached it.
const validRun=run=>Boolean(run)&&typeof run==="object"&&typeof run.target==="string"&&run.target!==""&&Number.isSafeInteger(run.first)&&Number.isSafeInteger(run.last)&&run.first>=0&&run.first<=run.last;

const activeRecord=(item,turn)=>{
  if(!workingSearchlight(item))return null;
  const record=system(item).searchlightState;
  return validSearchlightRecord(record,turn)&&record.tracked===true?record:null;
};

// Read-side: is this target lit, and is this firing vehicle's crew blinded,
// by any working light whose record belongs to the current turn?
export function searchlightEffects(lights,{turn,targetActorUuid="",firerVehicleUuid=""}={}) {
  const records=(lights??[]).map(item=>activeRecord(item,turn)).filter(Boolean);
  return {
    tracked:Boolean(targetActorUuid)&&records.some(record=>record.targetActorUuid===targetActorUuid),
    blinded:Boolean(firerVehicleUuid)&&records.some(record=>record.blinded===true&&record.targetActorUuid===firerVehicleUuid)
  };
}

// Tinted windows (Compendium 1990, p. 92): $500, no weight or space. Light on the vehicle darkens them. The light has
// its full effect in the turn it first falls on the vehicle; from the next turn its occupants ignore it, and the
// windows stay dark until five turns after the last light. While they are dark, the occupants' own night penalty is
// 1 worse. Our readings are in docs/rules-sources.md.
export const TINT_KIND="tintedWindows";
export const TINT_HOLD_TURNS=5;
export const TINT_NIGHT_PENALTY=-1;
// Fitted and working: not packed as cargo, not on a sidecar, not destroyed.
export const tintedWindowsFitted=items=>(items??[]).some(item=>system(item).kind===TINT_KIND&&system(item).location!=="cargo"&&!system(item).onSidecar&&(system(item).durability?.value??1)>0);
// A record's turn key is the encounter's id and the turn number.
const turnParts=key=>{const at=typeof key==="string"?key.lastIndexOf(":"):-1;return at>0&&/^\d+$/.test(key.slice(at+1))&&Number.isSafeInteger(Number(key.slice(at+1)))?{encounter:key.slice(0,at),turn:Number(key.slice(at+1))}:null;};
// The runs of light that still count at `turn` of `encounter`, by target: for each the turn it began and the last
// turn a light reached the target. A run ends when five turns pass without light. They are read from every
// light's last saved record: each record carries the runs that counted when it was written (`runs`), so a light
// that has since missed, turned to another target or been destroyed loses none of them. A record saved without
// runs still tells of its own target.
export function lightRuns(lights,{encounter,turn}={}) {
  const runs=new Map();
  if(typeof encounter!=="string"||!encounter||!Number.isSafeInteger(turn))return runs;
  const join=({target,first,last})=>{
    if(last>turn||turn>last+TINT_HOLD_TURNS)return;
    const had=runs.get(target);
    runs.set(target,had?{first:Math.min(had.first,first),last:Math.max(had.last,last)}:{first,last});
  };
  for(const item of lights??[]) {
    const data=system(item),record=[SEARCHLIGHT_KIND,PERSONAL_SEARCHLIGHT_KIND].includes(data.kind)?data.searchlightState:null,at=turnParts(record?.turn);
    if(!at||at.encounter!==encounter||at.turn>turn||!validSearchlightRecord(record,record.turn))continue;
    if(Array.isArray(record.runs))for(const run of record.runs){if(validRun(run)&&run.last<=at.turn)join(run);}
    else if(record.tracked===true)join({target:record.targetActorUuid,first:at.turn,last:at.turn});
  }
  return runs;
}
// The run of light on one target that still counts, or null.
export const lightExposure=(lights,{encounter,turn,targetActorUuid=""}={})=>targetActorUuid?lightRuns(lights,{encounter,turn}).get(targetActorUuid)??null:null;
// The runs to save in a light's new record at `turn`: those still counting, and the target's own, begun or carried
// on, when the light reaches it (`reached`). Undefined when there is none, so such a record is as it always was.
export function runsToRecord(lights,{encounter,turn,targetActorUuid="",reached=false}={}) {
  const runs=lightRuns(lights,{encounter,turn});
  if(reached&&targetActorUuid)runs.set(targetActorUuid,{first:runs.get(targetActorUuid)?.first??turn,last:turn});
  const list=[...runs].map(([target,run])=>({target,first:run.first,last:run.last})).sort((a,b)=>a.target<b.target?-1:a.target>b.target?1:0);
  return list.length?list:undefined;
}
// Whether a vehicle's tinted windows are dark at `turn`: light fell on it in an earlier turn of a run still counting.
export function windowsPolarized(items,lights,{encounter,turn,vehicleUuid=""}={}) {
  if(!tintedWindowsFitted(items))return false;
  const run=lightExposure(lights,{encounter,turn,targetActorUuid:vehicleUuid});
  return Boolean(run)&&run.first<turn;
}

// Tinted goggles (Compendium 1990, p. 47) protect their wearer as tinted windows protect a vehicle's occupants. They
// are dark at `turn` when light fell, in an earlier turn of a run still counting, on what the wearer is in: the
// vehicle carrying them (`carrierUuid`), or the wearer on foot (`wearerUuid`).
export function gogglesPolarized(lights,{encounter,turn,carrierUuid="",wearerUuid=""}={}) {
  const run=lightExposure(lights,{encounter,turn,targetActorUuid:carrierUuid||wearerUuid});
  return Boolean(run)&&run.first<turn;
}

// Visibility adjustment for one attack. A tracked target removes the night
// entry entirely, including the reduced -1 for night optics. Blindness affects
// a character, so automatic fire (which ignores personal impairment) is exempt.
// `glowing`: the target is coated in glow paint (Compendium 1990, p. 80), which cuts the night entry to -1,
// or to nothing for a firer whose night optics had already reduced it.
export const glowNight=night=>finite(night,"Night modifier")<-1?-1:0;
// `flareLit`: the target is in a burning flare's light (Compendium 1990, p. 81), which cuts the entry to -1.
// `areaLit`: an illumination shell lights the whole play area (Compendium 1990, p. 77), which removes the entry.
// A target with more than one of these takes the mildest entry.
// `polarized`: the firer's own tinted windows or tinted goggles are dark (Compendium 1990, pp. 92 and 47): the blinding light is ignored and
// whatever night entry is left is 1 worse. Like blindness it is the crew's, so automatic fire is exempt.
export function searchlightVisibility({night=0,tracked=false,blinded=false,automatic=false,glowing=false,flareLit=false,areaLit=false,polarized=false}={}) {
  finite(night,"Night modifier");
  const dark=polarized&&!automatic,entry=tracked||areaLit?0:Math.max(glowing?glowNight(night):night,flareLit?flareNight(night):night);
  return {night:dark&&entry<0?entry+TINT_NIGHT_PENALTY:entry,blinded:blinded&&!dark&&!automatic?SEARCHLIGHT_BLINDED_PENALTY:0};
}

// Shooting the light: its DP takes the damage. p. 59 does not route excess
// damage anywhere, so excess beyond the remaining DP is reported, not applied.
export function searchlightDamage({durability,amount}) {
  finite(durability,"Searchlight DP",{min:0,integer:true});
  finite(amount,"Searchlight damage",{min:0,integer:true});
  const value=Math.max(0,durability-amount);
  return {value,absorbed:durability-value,excess:Math.max(0,amount-durability),destroyed:durability>0&&value===0};
}
