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

// An installed light that still has DP. Packed spares do nothing.
export function workingSearchlight(item) {
  const data=system(item);
  return data.kind===SEARCHLIGHT_KIND&&data.location!=="cargo"&&(data.durability?.value??0)>0;
}

// Resolve one operator roll. `modifiers` must already exclude darkness: the
// caller builds them like any other to-hit roll without the night entry.
export function searchlightAttempt({mode,dice,modifiers={},night=false,smokeBetween=false}={}) {
  choice(mode,SEARCHLIGHT_MODES,"searchlight use");
  finite(dice,"Searchlight roll",{min:2,max:12,integer:true});
  if(night!==true)throw new Error("Searchlights have no effect in daylight; enable night combat first.");
  if(mode==="blind"&&smokeBetween)throw new Error("A searchlight cannot blind through smoke.");
  const result=attackResult({dice,toHit:SEARCHLIGHT_REQUIRED[mode],modifiers});
  // A missed blinding attempt records nothing; the source gives it no lesser effect.
  return {mode,dice,modifiers:result.modifiers,total:result.total,required:result.required,success:result.hit,tracked:result.hit,blinded:mode==="blind"&&result.hit};
}

// The written fields of the per-turn record. The digest binds them together,
// so a save that a hook changed is invalid for effects, for the once-per-turn
// limit and for the command's report alike. Unrelated extra fields are ignored.
export const SEARCHLIGHT_RECORD_FIELDS=Object.freeze(["turn","mode","operatorId","targetActorUuid","targetName","dice","total","required","tracked","blinded"]);
// `polarizedFrom` (tinted windows, below) joins the digest only when a record carries it, so a record saved before
// it existed keeps its digest.
const digestOf=record=>JSON.stringify([...SEARCHLIGHT_RECORD_FIELDS.map(key=>record[key]??null),...(record.polarizedFrom===undefined?[]:[record.polarizedFrom])]);

// The persisted per-turn record on the light. It lapses when the turn changes.
export function searchlightRecord({attempt,turn,operatorId,targetActorUuid,targetName,polarizedFrom}) {
  if(typeof turn!=="string"||!turn)throw new Error("Searchlight records need the encounter turn.");
  if(typeof targetActorUuid!=="string"||!targetActorUuid)throw new Error("Searchlight records need a target.");
  if(polarizedFrom!==undefined&&(!Number.isSafeInteger(polarizedFrom)||polarizedFrom<0))throw new Error("A searchlight record's first turn of light must be a turn number.");
  const record={turn,mode:attempt.mode,operatorId:String(operatorId??""),targetActorUuid,targetName:String(targetName??""),dice:attempt.dice,total:attempt.total,required:attempt.required,tracked:attempt.tracked,blinded:attempt.blinded,...(polarizedFrom===undefined?{}:{polarizedFrom})};
  return {...record,digest:digestOf(record)};
}

// One validity rule: the record belongs to this turn, its fields match its
// digest, and its outcome is consistent with its roll.
export function validSearchlightRecord(record,turn) {
  if(!record||typeof record!=="object"||record.turn!==turn||!SEARCHLIGHT_MODES.includes(record.mode))return false;
  if(typeof record.digest!=="string"||record.digest!==digestOf(record))return false;
  if(typeof record.targetActorUuid!=="string"||!record.targetActorUuid)return false;
  if(record.required!==SEARCHLIGHT_REQUIRED[record.mode]||!Number.isInteger(record.dice)||record.dice<2||record.dice>12||!Number.isFinite(record.total))return false;
  const success=record.dice!==2&&record.total>=record.required;
  return record.tracked===success&&record.blinded===(record.mode==="blind"&&success);
}

// Sheet label for a light's last saved use, under the same validity rule.
export function searchlightStatus(record,{active=false,turn=""}={}) {
  if(!record?.targetName)return "";
  const status=active&&validSearchlightRecord(record,turn)?"this turn":active&&record.turn===turn?"not recorded":"lapsed";
  return `${record.blinded?"blinded":record.tracked?"lit":"missed"} ${record.targetName} (${status})`;
}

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
const turnParts=key=>{const at=typeof key==="string"?key.lastIndexOf(":"):-1,turn=at>0?Number(key.slice(at+1)):NaN;return Number.isSafeInteger(turn)?{encounter:key.slice(0,at),turn}:null;};
// The run of light on a target that still counts at `turn` of `encounter`: the turn it began and the last turn a
// light fell on the target, read from every light's last saved record, or null when there is none or it ended more
// than five turns ago. A light since destroyed still tells what it did. Each record of a light that reached its
// target carries the turn its run began (`polarizedFrom`); one saved without it starts a run of its own.
export function lightExposure(lights,{encounter,turn,targetActorUuid=""}={}) {
  if(typeof encounter!=="string"||!encounter||!Number.isSafeInteger(turn)||!targetActorUuid)return null;
  let found=null;
  for(const item of lights??[]) {
    const data=system(item),record=data.kind===SEARCHLIGHT_KIND?data.searchlightState:null,at=turnParts(record?.turn);
    if(!at||at.encounter!==encounter||at.turn>turn||record.targetActorUuid!==targetActorUuid||record.tracked!==true||!validSearchlightRecord(record,record.turn))continue;
    const first=Number.isSafeInteger(record.polarizedFrom)&&record.polarizedFrom>=0&&record.polarizedFrom<=at.turn?record.polarizedFrom:at.turn;
    if(!found||at.turn>found.last)found={first,last:at.turn};
    else if(at.turn===found.last)found.first=Math.min(found.first,first);
  }
  return found&&turn<=found.last+TINT_HOLD_TURNS?found:null;
}
// The turn to save in a new record of a light that reaches its target now: the running exposure's, or this turn.
export const exposureStart=(lights,at)=>lightExposure(lights,at)?.first??at.turn;
// Whether a vehicle's tinted windows are dark at `turn`: light fell on it in an earlier turn of a run still counting.
export function windowsPolarized(items,lights,{encounter,turn,vehicleUuid=""}={}) {
  if(!tintedWindowsFitted(items))return false;
  const run=lightExposure(lights,{encounter,turn,targetActorUuid:vehicleUuid});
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
// `polarized`: the firer's own tinted windows are dark (Compendium 1990, p. 92): the blinding light is ignored and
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
