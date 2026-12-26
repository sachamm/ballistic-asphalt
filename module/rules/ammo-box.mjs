// SPDX-License-Identifier: GPL-3.0-only
// Bulk ammunition box (Compendium 1990, p. 88; issue #27): a cargo box of $50, 10 lb and 1 space that carries up to
// two full loads of rounds for one weapon. The rounds' own price and weight are added to the box's. The box has 5
// damage points and is fireproof, like the armored cargo boxes of pp. 85-86. Destroyed, its rounds are scattered and
// cannot be used. A mechanic moves rounds from the box to a magazine as a trivial job. Pure helpers only.
//
// Storage: `ammoStore` on the box is {box: true, weapon, rounds}. `weapon` is the catalogue key of the weapon the box
// is for ("" until it is first filled), and `rounds` lists what it holds as {key, count}, each key the catalogue
// key of that weapon sold with that round, as in a magazine's list (./mixed-loads.mjs).
import {PRESETS} from "../data/equipment.mjs";
import {catalogueKey,loadableRounds,roundWeapon,roundLabel,roundName,mixRefusal,loadRoundFeed} from "./mixed-loads.mjs";
import {magazineFeeds} from "./ammunition.mjs";
import {isNapalmField} from "./napalm-mines.mjs";
import {finite} from "./validation.mjs";

export const AMMO_BOX_SOURCE=Object.freeze({publication:"compendium-2e-1990",page:88});
export const AMMO_BOX=Object.freeze({cost:50,weight:10,spaces:1,dp:5,loads:2});
export const EMPTY_AMMO_STORE=Object.freeze({box:true,weapon:"",rounds:Object.freeze([])});

const data=item=>item?.system??item??{};
export const isAmmoBox=item=>item?.type==="component"&&data(item).ammoStore?.box===true;
// What a box holds, read defensively: entries that are not a round of the box's weapon are left out.
export function boxStore(item) {
  const saved=data(item).ammoStore??{},weapon=typeof saved.weapon==="string"&&PRESETS[saved.weapon]?.type==="weapon"?saved.weapon:"";
  const rounds=weapon&&Array.isArray(saved.rounds)?saved.rounds.filter(entry=>typeof entry?.key==="string"&&PRESETS[entry.key]?.type==="weapon"&&roundWeapon(entry.key)===weapon&&Number.isSafeInteger(entry.count)&&entry.count>0).map(({key,count})=>({key,count})):[];
  return {box:true,weapon,rounds};
}
export const storedRounds=store=>store.rounds.reduce((sum,entry)=>sum+entry.count,0);
// Two full loads of the weapon as the catalogue sells it; extra magazines are not counted.
export const boxCapacity=weapon=>AMMO_BOX.loads*(PRESETS[weapon]?.system.ammunition?.max??0);
// The box's own price and weight with what it holds.
export function boxFields(store) {
  let cost=AMMO_BOX.cost,weight=AMMO_BOX.weight;
  for(const {key,count} of store.rounds){cost+=count*(PRESETS[key].system.ammoCost??0);weight+=count*(PRESETS[key].system.ammoWeight??0);}
  return {ammoStore:{box:true,weapon:store.weapon,rounds:store.rounds.map(({key,count})=>({key,count}))},cost,weight};
}
// A box that still protects and gives up its rounds: aboard (not dropped from a rack) and not destroyed.
const lost=item=>data(item).dropped===true;
export const usableBox=item=>isAmmoBox(item)&&!lost(item)&&(data(item).durability?.value??0)>0;
// A destroyed box's rounds lie loose in the cargo space. Volatile ones then count as a volatile load in a fire,
// by the same test as a loaded weapon's. A box dropped from a rack is no longer aboard.
const volatileRound=key=>{const round=PRESETS[key].system;return round.explosive===true||isNapalmField({kind:round.kind,load:round.fieldLoad});};
export const scatteredVolatile=items=>(items??[]).some(item=>isAmmoBox(item)&&!lost(item)&&(data(item).durability?.value??0)<=0&&boxStore(item).rounds.some(({key})=>volatileRound(key)));
// One record is one box: a grouped record cannot say which box holds what.
const single=box=>{if((data(box).quantity??1)!==1)throw new Error("Split grouped bulk ammunition boxes into individual records first.");};

// The catalogue weapon a record is a kind of, and the rounds it takes; null for a weapon a box cannot serve.
export function boxWeapon(weapon) {
  const system=data(weapon),own=weapon?.type==="weapon"?catalogueKey(system):null;
  if(!own||!(system.ammoCost>0)||system.disposable||system.rocketMagazine||system.kind==="grenadeLauncher"||system.kind==="laser"||!(system.ammunition?.max>1))return null;
  const takes=loadableRounds(system);
  return {own,weapon:roundWeapon(own),takes:takes.length?takes:[own]};
}
const UNSERVED="A bulk ammunition box holds rounds for a catalogue weapon that is reloaded round by round; this weapon is not one.";
// The round asked for: a catalogue key, a round's short name ("incendiary"), or nothing for the weapon's own kind.
function wantedRound(served,round) {
  if(typeof round==="string")round=round.trim();
  if(round===undefined||round===null||round==="")return served.own;
  const key=served.takes.find(entry=>entry===round||roundName(entry).toLowerCase()===String(round).toLowerCase());
  if(!key)throw new Error(`"${round}" is not a round for this weapon. It takes: ${served.takes.map(roundName).join(", ")}.`);
  return key;
}
const withRounds=(store,key,change)=>{
  const rounds=store.rounds.map(entry=>({...entry})),at=rounds.findIndex(entry=>entry.key===key);
  if(at<0)rounds.push({key,count:change});else rounds[at].count+=change;
  return rounds.filter(entry=>entry.count>0);
};

// Buying rounds into a box. Returns the box's new fields and what was bought.
export function planBoxFill(box,weapon,{round,count}={}) {
  if(!isAmmoBox(box))throw new Error("Choose a bulk ammunition box.");
  single(box);
  if(!usableBox(box))throw new Error(lost(box)?"The box was dropped and is no longer aboard.":"The box is destroyed.");
  const served=boxWeapon(weapon);
  if(!served)throw new Error(UNSERVED);
  const store=boxStore(box);
  if(store.weapon&&store.weapon!==served.weapon)throw new Error(`This box is for the ${PRESETS[store.weapon].name}; a box for one weapon carries rounds for no other.`);
  const key=wantedRound(served,round),capacity=boxCapacity(served.weapon),held=storedRounds(store),room=capacity-held;
  finite(count,"Rounds to buy",{min:1,integer:true});
  if(count>room)throw new Error(`The box holds two full loads, ${capacity} rounds; it has room for ${room} more.`);
  const next={box:true,weapon:served.weapon,rounds:withRounds(store,key,count)},refusal=mixRefusal(next.rounds.map(entry=>entry.key));
  if(refusal)throw new Error(`${refusal} They cannot share a box either.`);
  const fields=boxFields(next),before=boxFields(store);
  return {fields,key,count,cost:fields.cost-before.cost,weight:fields.weight-before.weight,label:`${count} ${roundLabel(key)} for the ${PRESETS[served.weapon].name}`};
}

// Moving rounds from a box to one of a weapon's feeds. `count` defaults to as many as fit and are there. Returns
// the box's and the weapon's new fields and what moved.
export function planBoxDraw(box,weapon,{round,count,magazineId}={}) {
  if(!isAmmoBox(box))throw new Error("Choose a bulk ammunition box.");
  single(box);
  if(lost(box))throw new Error("The box was dropped and is no longer aboard.");
  if((data(box).durability?.value??0)<=0)throw new Error("The box is destroyed: its rounds are scattered and cannot be used.");
  const served=boxWeapon(weapon),system=data(weapon);
  if(!served)throw new Error(UNSERVED);
  if(system.location==="cargo"||(system.durability?.value??0)<=0)throw new Error("Choose a working installed weapon.");
  const store=boxStore(box);
  if(store.weapon!==served.weapon)throw new Error(store.weapon?`This box is for the ${PRESETS[store.weapon].name}.`:"The box is empty.");
  const key=wantedRound(served,round),held=store.rounds.find(entry=>entry.key===key)?.count??0;
  if(!held)throw new Error(`The box holds no ${roundLabel(key)}.`);
  const feed=magazineFeeds(system).find(entry=>entry.id===(magazineId??system.selectedMagazine??""));
  if(!feed)throw new Error("The selected magazine is missing.");
  const missing=feed.ammunition.max-feed.ammunition.value;
  if(!missing)throw new Error("The selected magazine is full.");
  const moved=count===undefined||count===null?Math.min(missing,held):finite(count,"Rounds to move",{min:1,integer:true});
  if(moved>held)throw new Error(`The box holds ${held} ${roundLabel(key)}.`);
  if(moved>missing)throw new Error(`The magazine has ${missing} empty place${missing===1?"":"s"}.`);
  const rounds=Array(moved).fill(key);
  // A weapon that takes several rounds keeps its list; one that takes a single kind only counts.
  const patch=served.takes.length>1?(({ammunition,rounds:list,magazines})=>({"system.ammunition":ammunition,"system.rounds":list,"system.magazines":magazines}))(loadRoundFeed(system,{magazineId:feed.id,rounds,mode:"append"}))
    :feed.id===""?{"system.ammunition":{...system.ammunition,value:feed.ammunition.value+moved}}
    :{"system.magazines":system.magazines.map(magazine=>magazine.id===feed.id?{...magazine,ammunition:{...magazine.ammunition,value:magazine.ammunition.value+moved}}:magazine)};
  return {fields:boxFields({box:true,weapon:store.weapon,rounds:withRounds(store,key,-moved)}),weaponPatch:patch,key,moved,feedId:feed.id,label:`${moved} ${roundLabel(key)}`};
}

// The sheet's view; null when the vehicle carries no box.
export function ammoBoxView(items) {
  const boxes=(items??[]).filter(isAmmoBox);
  if(!boxes.length)return null;
  const weapons=(items??[]).filter(item=>item.type==="weapon"&&data(item).location!=="cargo"&&boxWeapon(item)).map(item=>({id:item.id??item._id,name:item.name,mount:data(item).mount??"",rounds:boxWeapon(item).takes.map(roundName).join(", ")}));
  return {weapons,boxes:boxes.map((item,index)=>{
    const store=boxStore(item),held=storedRounds(store),destroyed=(data(item).durability?.value??0)<=0;
    return {id:item.id??item._id,name:`${item.name} ${index+1}`,destroyed,dropped:lost(item),weapon:store.weapon?PRESETS[store.weapon].name:"",held,capacity:store.weapon?boxCapacity(store.weapon):0,
      contents:store.rounds.map(({key,count})=>`${count} ${roundLabel(key)}`).join(", ")};
  })};
}
