// SPDX-License-Identifier: GPL-3.0-only
// Mixed loads and the choice of round (Compendium 1990, pp. 80-81 and 84; issue #27).
// A magazine may hold rounds of several kinds. They are fired from the top down unless the feed has a round selector
// (the page's rotary magazine), which lets the firer pick any kind in that magazine.
//
// Storage: a feed may carry `rounds`, a list of catalogue keys from the top down, each the key of the weapon sold
// with that round ("gun", "gunIncendiary"). The list describes the top of the feed; whatever lies below it is the
// weapon's own kind. An empty list is a feed of the weapon's own kind only, which is every weapon saved before this.
// Pure helpers only.
import {PRESETS} from "../data/equipment.mjs";
import {weaponType} from "./equipment.mjs";
import {choice} from "./validation.mjs";

const ID="ballistic-asphalt";
export const MIXED_LOAD_SOURCE=Object.freeze({publication:"compendium-2e-1990",page:84});
// The round selector: price and weight for each feed it is fitted to; no space.
export const ROUND_SELECTOR=Object.freeze({cost:500,weight:10});
// What a round may change about its weapon. Everything else belongs to the weapon.
export const ROUND_FIELDS=Object.freeze(["damage","toHit","ammoCost","ammoWeight","burst","burstRadius","fireModifier","burnDuration","fireproofLess","metalLossFrom","antipersonnel","tracer","training","burstCloud","smokeLine","gasLoad","flare","halfBurst","fieldLoad","groundField","fieldGun","foamSize","explosive","proximityFuse"]);
// Entries sold as a weapon with its round that are not in the variant table: [weapon, name of the round].
const OTHER_ROUNDS=Object.freeze({
  oilGunFlaming:["oilGun","flaming oil bags"],
  oilGunIce:["oilGun","ice bags"],
  oilGunSand:["oilGun","sand bags"],
  paintGunGlow:["paintGun","glow paint bags"],
  paintGunSand:["paintGun","sand bags"],
  smokeHotSmoke:["smoke","hot smoke"],
  heavySmokeHotSmoke:["heavySmoke","hot smoke"],
  smokeStreamerHotSmoke:["smokeStreamer","hot smoke"],
  mineProximityFuse:["mine","proximity fuses"],
  improvedMineProximityFuse:["improvedMine","proximity fuses"],
  heavyMineProximityFuse:["heavyMine","proximity fuses"]
});
// Rounds the pages say cannot share a magazine with ordinary rounds (pp. 80-81): sabot shells, glow paint,
// high-temperature fuel, and the twin-die launcher's incendiary rounds.
const ALONE=new Set(["sabot","glowPaint","highTemperature"]),ALONE_KEYS=new Set(["launcherIncendiaryWarhead","paintGunGlow"]);

const variantOf=key=>PRESETS[key]?.flags?.[ID]?.ammunition;
// The weapon a catalogue entry is a round for; a plain weapon is its own.
export const roundWeapon=key=>variantOf(key)?.weapon??OTHER_ROUNDS[key]?.[0]??key;
const rest=system=>JSON.stringify(Object.keys(system).filter(field=>!ROUND_FIELDS.includes(field)).sort().map(field=>[field,system[field]]));
const fed=system=>system.ammoCost>0&&!system.disposable&&!system.rocketMagazine&&system.kind!=="grenadeLauncher"&&system.ammunition?.max>1;

let families=null;
// weapon key -> the keys that may be loaded in it, itself first. A round is offered only when its entry differs
// from the weapon's in nothing but the round's own fields, so firing it needs nothing the weapon lacks.
function roundFamilies() {
  if(families)return families;
  families=new Map();
  for(const [key,preset] of Object.entries(PRESETS)) {
    if(preset.type!=="weapon")continue;
    const weapon=roundWeapon(key),base=PRESETS[weapon];
    if(!base||!fed(base.system)||!fed(preset.system)||rest(base.system)!==rest(preset.system))continue;
    if(!families.has(weapon))families.set(weapon,[weapon]);
    if(key!==weapon)families.get(weapon).push(key);
  }
  for(const [weapon,keys] of families)if(keys.length<2)families.delete(weapon);
  return families;
}
// A fired view (below) answers this with the weapon's own record.
const RAW=Symbol("weapon record");
// The weapon's own record, whether given the record or a view of it firing a round.
export const weaponRecord=data=>data?.[RAW]??data;
let byType=null;
// The catalogue key of a weapon record, found by what it is; null for a custom or altered weapon.
export function catalogueKey(view) {
  const data=weaponRecord(view);
  if(!byType){byType=new Map();for(const [key,preset] of Object.entries(PRESETS))if(preset.type==="weapon")byType.set(weaponType(preset.system),key);}
  return byType.get(weaponType(data))??null;
}
// The keys this weapon's magazines may hold, its own first; empty when it takes no other round.
export function loadableRounds(data) {
  const own=catalogueKey(data),family=own?roundFamilies().get(roundWeapon(own)):null;
  return family?.includes(own)?[own,...family.filter(key=>key!==own)]:[];
}
// A short name for a round: "plain", or the variant's key ("incendiary"), or the entry's key.
export const roundName=key=>key===roundWeapon(key)?"plain":variantOf(key)?.variant??key;
// The round's name as the catalogue prints it after the weapon's.
export function roundLabel(key) {
  const weapon=PRESETS[roundWeapon(key)]?.name,name=PRESETS[key]?.name??key;
  return key===roundWeapon(key)?"plain rounds":weapon&&name.startsWith(`${weapon}, `)?name.slice(weapon.length+2):OTHER_ROUNDS[key]?.[1]??name;
}
const alone=key=>ALONE.has(variantOf(key)?.variant)&&key!=="microLauncherIncendiaryWarhead"||ALONE_KEYS.has(key);
// Why these rounds may not share a magazine; "" when they may.
export function mixRefusal(keys) {
  const kinds=[...new Set(keys)],barred=kinds.find(alone);
  return kinds.length>1&&barred?`${PRESETS[barred]?.name??barred} cannot share a magazine with other rounds.`:"";
}

// The feed's rounds from the top down, one key for each round loaded. Entries past the count are ignored, and
// rounds below the list, or entries that are no longer in the catalogue, are the weapon's own kind.
export function feedRounds(view,feed) {
  const data=weaponRecord(view),own=catalogueKey(data),count=feed.ammunition?.value??0,listed=(feed.rounds??[]).slice(0,count);
  if(!listed.length||!own)return null;
  const allowed=new Set(loadableRounds(data));
  return [...listed.map(key=>allowed.has(key)?key:own),...Array(count-listed.length).fill(own)];
}
// Which round the next shot from this feed is: {key, index}, or null for a feed of the weapon's own kind.
// `wanted` is the firer's choice (a key or a round's short name), which needs the feed's round selector.
export function nextRound(data,feed,wanted="") {
  const rounds=feedRounds(data,feed);
  if(!rounds){if(wanted&&wanted!==catalogueKey(data)&&wanted!==roundName(catalogueKey(data)??""))throw new Error("This magazine holds no such round.");return null;}
  if(!wanted||wanted===rounds[0]||wanted===roundName(rounds[0]))return {key:rounds[0],index:0};
  const index=rounds.findIndex(key=>key===wanted||roundName(key)===wanted);
  if(index<0)throw new Error("This magazine holds no such round.");
  if(rounds.some(key=>PRESETS[key]?.system.burstCloud))throw new Error("A feed with preset-distance rockets fires in loaded order.");
  if(!feed.roundSelector)throw new Error("Rounds are fired from the top of the magazine down; fit a round selector to choose one.");
  return {key:rounds[index],index};
}
// The weapon as it fires this round: a read-only view of the record with the round's own fields laid over it.
// `live` returns the record as it is now, so the view keeps showing the weapon's current state (its count of
// rounds, its damage) after the record is replaced by an update.
export function firedData(view,key,live) {
  const data=weaponRecord(view),own=catalogueKey(data),record=live??(()=>data);
  if(!key||!own||key===own||!loadableRounds(data).includes(key))return data;
  const round=PRESETS[key].system,fields=new Set(ROUND_FIELDS),has=field=>fields.has(field)?field in round:field in record();
  const keys=()=>[...new Set([...Object.keys(record()).filter(field=>!fields.has(field)),...ROUND_FIELDS.filter(field=>field in round)])];
  return new Proxy({},{
    get:(_,field)=>field===RAW?record():fields.has(field)?round[field]:record()[field],
    has:(_,field)=>has(field),
    // Copying or listing the view gives the weapon as it fires this round.
    ownKeys:keys,
    getOwnPropertyDescriptor:(_,field)=>typeof field==="string"&&has(field)?{value:fields.has(field)?round[field]:record()[field],enumerable:true,configurable:true,writable:false}:undefined
  });
}
// The same for a plain copy of the record (a saved snapshot): a new object with the round's fields laid over it.
export function firedRecord(view,key) {
  const system=weaponRecord(view),own=catalogueKey(system);
  if(!key||!own||key===own||!loadableRounds(system).includes(key))return system;
  const round=PRESETS[key].system,fired={...system};
  for(const field of ROUND_FIELDS){if(field in round)fired[field]=structuredClone(round[field]);else delete fired[field];}
  return fired;
}
// A list as it is kept: without the weapon's own kind at its bottom, which needs no listing.
export function keptRounds(data,rounds) {
  const own=catalogueKey(data),kept=[...rounds];
  while(kept.length&&kept.at(-1)===own)kept.pop();
  return kept;
}
// The feed's list with one round taken out of it.
export function withoutRound(data,feed,index) {
  const rounds=feedRounds(data,feed);
  return rounds?keptRounds(data,rounds.filter((_,at)=>at!==index)):[];
}
// Price and weight of `count` rounds in a feed: the listed ones at their own, the rest at the weapon's.
export function roundsPrice(view,rounds,count) {
  const data=weaponRecord(view),listed=(rounds??[]).slice(0,count);
  if(!listed.length)return {cost:count*(data.ammoCost??0),weight:count*(data.ammoWeight??0)};
  const known=new Set(loadableRounds(data)),of=key=>known.has(key)?PRESETS[key].system:data;
  let cost=(count-listed.length)*(data.ammoCost??0),weight=(count-listed.length)*(data.ammoWeight??0);
  for(const key of listed){cost+=of(key).ammoCost??0;weight+=of(key).ammoWeight??0;}
  return {cost,weight};
}

// Why an ordinary reload, which fills a feed with the weapon's own kind, may not top this feed up; "" when it may.
// A feed still holding rounds that must stay alone takes more of the same, bought and loaded by name.
export function reloadRefusal(view,feed) {
  const data=weaponRecord(view),held=feedRounds(data,feed),own=catalogueKey(data);
  if(!held||feed.ammunition.value>=feed.ammunition.max)return "";
  const refusal=mixRefusal([...held,own]);
  return refusal?`${refusal} Buy and load matching rounds, or empty the magazine first.`:"";
}

// A feed's list after an ordinary reload: the rounds that were there, in order; the new ones are its own kind.
export const reloadedRounds=(view,feed)=>keptRounds(view,feedRounds(view,feed)??[]);
// How many of a weapon's feeds have a round selector.
export const roundSelectors=data=>(data?.roundSelector?1:0)+(data?.magazines??[]).filter(feed=>feed.roundSelector).length;

// "plain x10, incendiary x10" -> keys in firing order. Each entry is a round's short name or catalogue key, with an
// optional count.
export function parseRounds(data,text) {
  const allowed=loadableRounds(data);
  if(allowed.length<2)throw new Error("The catalogue sells no other round for this weapon, so its magazines hold one kind.");
  const keys=[];
  for(const part of String(text??"").split(",").map(entry=>entry.trim()).filter(Boolean)) {
    const match=/^(.+?)(?:\s*[x×*]\s*(\d{1,3}))?$/i.exec(part.replace(/\s+/g," "));
    if(!match)throw new Error("Name each round, with an optional count: incendiary x10.");
    const name=match[1].trim(),count=Number(match[2]??1);
    const key=allowed.find(entry=>entry===name||roundName(entry).toLowerCase()===name.toLowerCase());
    if(!key)throw new Error(`"${name}" is not a round for this weapon. It takes: ${allowed.map(roundName).join(", ")}.`);
    if(count<1)throw new Error("Give each round a count of 1 or more.");
    keys.push(...Array(count).fill(key));
  }
  return keys;
}
// Loading a feed. `replace` (setting up a new vehicle, sold loaded) sets the top of a full magazine; `append` (a
// purchase) puts the rounds under what the magazine holds. Returns the changed fields and what was added.
export function loadRoundFeed(view,{magazineId="",rounds,mode="replace"}={}) {
  choice(mode,["replace","append"],"round loading mode");
  const data=weaponRecord(view);
  const feeds=[{id:"",ammunition:data.ammunition,rounds:data.rounds,roundSelector:data.roundSelector},...(data.magazines??[])],target=feeds.find(feed=>feed.id===magazineId);
  if(!target)throw new Error("Choose an installed magazine.");
  const own=catalogueKey(data),allowed=new Set(loadableRounds(data));
  if(allowed.size<2)throw new Error("The catalogue sells no other round for this weapon, so its magazines hold one kind.");
  if(!Array.isArray(rounds)||rounds.some(key=>!allowed.has(key)))throw new Error("Choose rounds this weapon takes.");
  const capacity=target.ammunition.max,held=mode==="append"?feedRounds(data,target)??Array(target.ammunition.value).fill(own):[];
  const next=[...held,...rounds];
  if(next.length>capacity)throw new Error(`Loading ${rounds.length} round${rounds.length===1?"":"s"} exceeds the magazine's ${mode==="append"?`${capacity-held.length} empty place${capacity-held.length===1?"":"s"}`:`capacity of ${capacity}`}.`);
  const filled=mode==="replace"?[...next,...Array(capacity-next.length).fill(own)]:next,refusal=mixRefusal(filled);
  if(refusal)throw new Error(refusal);
  const list=keptRounds(data,next),value=mode==="replace"?capacity:next.length;
  return {
    feedId:target.id,nextRounds:filled,addedRounds:rounds,addedCost:roundsPrice(data,rounds,rounds.length).cost,
    ammunition:target.id===""?{...data.ammunition,value}:{...data.ammunition},
    rounds:target.id===""?list:[...(data.rounds??[])],
    magazines:(data.magazines??[]).map(feed=>({...feed,ammunition:feed.id===target.id?{...feed.ammunition,value}:{...feed.ammunition},rounds:feed.id===target.id?list:[...(feed.rounds??[])]}))
  };
}
// "2 incendiary rounds, then 18 plain rounds"
export function listedRounds(keys) {
  const groups=[];
  for(const key of keys){const last=groups.at(-1);if(last?.key===key)last.count++;else groups.push({key,count:1});}
  return groups.map(group=>`${group.count} ${roundLabel(group.key)}`).join(", then ");
}
