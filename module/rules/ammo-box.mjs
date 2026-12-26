// SPDX-License-Identifier: GPL-3.0-only
// Bulk ammunition box (Compendium 1990, p. 88; issue #27): a cargo box of $50, 10 lb and 1 space that carries up to
// two full loads of rounds for one vehicle weapon, OR up to 12 grenade-equivalents of extra hand-weapon magazines.
// The rounds' or magazines' own price and weight are added to the box's. The box has 5 damage points and is fireproof,
// like the armored cargo boxes of pp. 85-86. Destroyed, its contents are scattered and cannot be used. A mechanic
// moves vehicle rounds from the box to a magazine as a trivial job; hand-weapon magazines are taken out by a character
// aboard the vehicle. Pure helpers only.
//
// Storage: `ammoStore` on the box is either:
// - empty / vehicle weapon: {box: true, weapon, rounds} where `weapon` is the catalogue key of the vehicle weapon
//   ("" until first filled), and `rounds` lists {key, count} (./mixed-loads.mjs); or
// - hand-weapon magazines: {box: true, mode: "hand", weapon: "", rounds: [], magazines} where `magazines` lists
//   {profile, clipType, count}, each a clip-fed personal weapon profile and "standard" or "extended".
import {PRESETS} from "../data/equipment.mjs";
import {PERSONAL_PRESETS} from "../data/personal-equipment.mjs";
import {catalogueKey,loadableRounds,roundWeapon,roundLabel,roundName,mixRefusal,loadRoundFeed} from "./mixed-loads.mjs";
import {magazineFeeds} from "./ammunition.mjs";
import {isNapalmField} from "./napalm-mines.mjs";
import {EXTENDED_CLIPS,personalClip} from "./personal-equipment.mjs";
import {baseProfile} from "./personal-rounds.mjs";
import {presetAllowed} from "./publications.mjs";
import {finite} from "./validation.mjs";

export const AMMO_BOX_SOURCE=Object.freeze({publication:"compendium-2e-1990",page:88});
export const AMMO_BOX=Object.freeze({cost:50,weight:10,spaces:1,dp:5,loads:2});
export const AMMO_BOX_MAGAZINE_GE=12;
export const AMMO_BOX_MAGAZINE_KIND="ammoBoxMagazine";
export const EMPTY_AMMO_STORE=Object.freeze({box:true,weapon:"",rounds:Object.freeze([])});

// Base hand-weapon weights in pounds from Compendium 1990 p. 49: a standard clip weighs 20% of the weapon's weight
// and an extended clip 30%, so magazines packed into a vehicle box count against the vehicle's maximum load.
export const PERSONAL_WEAPON_WEIGHTS=Object.freeze({
  lightPistol:1,heavyPistol:3,machinePistol:5,gaussPistol:2,derringer:0.5,
  smg:9,rifle:10,assaultRifle:12,antiVehicleRifle:25,heavyAntiVehicleRifle:30,gaussRifle:9,shotgun:8,doubleShotgun:12
});
const round2=value=>Math.round(value*100)/100;
export const clipWeight=(profile,clipType="standard")=>{
  const base=PERSONAL_WEAPON_WEIGHTS[baseProfile(profile)]??0;
  return round2(base*(clipType==="extended"?0.3:0.2));
};

const data=item=>item?.system??item??{};
export const isAmmoBox=item=>item?.type==="component"&&data(item).ammoStore?.box===true;
// Specification of one extra hand-weapon magazine that can be stored in a bulk ammunition box.
export function boxMagazineSpec(profile,clipType="standard") {
  if(typeof profile!=="string"||!Object.hasOwn(PERSONAL_PRESETS,profile))throw new Error("Choose a hand weapon that uses ammunition magazines.");
  if(profile==="grenadeLauncher")throw new Error("A bulk ammunition box holds hand-weapon magazines; pack grenades in a cargo box of 12 grenades instead.");
  if(profile==="bazooka")throw new Error("A bulk ammunition box holds hand-weapon magazines, not single bazooka shells.");
  if(profile==="speargun")throw new Error("A bulk ammunition box holds hand-weapon magazines, not single spears.");
  const clip=personalClip(profile,clipType);
  if(clip.system.kind!=="personalClip")throw new Error("A bulk ammunition box holds hand-weapon magazines only.");
  return {profile,clipType,ge:clip.system.ge,cost:clip.system.cost,weight:clipWeight(profile,clipType),label:clip.name,clip};
}
const safeMagazineSpec=(profile,clipType)=>{try{return boxMagazineSpec(profile,clipType);}catch{return null;}};
export function eligibleBoxMagazines(publications=null) {
  return Object.entries(PERSONAL_PRESETS)
    .filter(([key,preset])=>(!publications||presetAllowed(preset,publications))&&Boolean(safeMagazineSpec(key,"standard")))
    .map(([key,preset])=>({value:key,label:preset.name,extended:EXTENDED_CLIPS.includes(baseProfile(key))}));
}

// What a box holds, read defensively: entries that do not match a valid weapon or magazine are left out.
export function boxStore(item) {
  const saved=data(item).ammoStore??{};
  if(saved.mode==="hand") {
    const magazines=Array.isArray(saved.magazines)
      ?saved.magazines.filter(entry=>typeof entry?.profile==="string"&&typeof entry?.clipType==="string"&&Boolean(safeMagazineSpec(entry.profile,entry.clipType))&&Number.isSafeInteger(entry.count)&&entry.count>0)
        .map(({profile,clipType,count})=>({profile,clipType,count}))
      :[];
    return {box:true,mode:"hand",weapon:"",rounds:[],magazines};
  }
  const weapon=typeof saved.weapon==="string"&&PRESETS[saved.weapon]?.type==="weapon"?saved.weapon:"";
  const rounds=weapon&&Array.isArray(saved.rounds)?saved.rounds.filter(entry=>typeof entry?.key==="string"&&PRESETS[entry.key]?.type==="weapon"&&roundWeapon(entry.key)===weapon&&Number.isSafeInteger(entry.count)&&entry.count>0).map(({key,count})=>({key,count})):[];
  return {box:true,weapon,rounds};
}
export const storedRounds=store=>store.rounds.reduce((sum,entry)=>sum+entry.count,0);
export const storedMagazineGe=store=>store.mode==="hand"?round2((store.magazines??[]).reduce((sum,{profile,clipType,count})=>{const spec=safeMagazineSpec(profile,clipType);return sum+(spec?spec.ge*count:0);},0)):0;
export const storedMagazines=store=>store.mode==="hand"?(store.magazines??[]).reduce((sum,entry)=>sum+entry.count,0):0;
// Two full loads of the weapon as the catalogue sells it; extra magazines are not counted.
export const boxCapacity=weapon=>AMMO_BOX.loads*(PRESETS[weapon]?.system.ammunition?.max??0);
// The box's own price and weight with what it holds.
export function boxFields(store) {
  let cost=AMMO_BOX.cost,weight=AMMO_BOX.weight;
  if(store.mode==="hand") {
    for(const {profile,clipType,count} of store.magazines??[]) {
      const spec=boxMagazineSpec(profile,clipType);
      cost+=count*spec.cost;weight+=count*spec.weight;
    }
    return {ammoStore:{box:true,mode:"hand",weapon:"",rounds:[],magazines:(store.magazines??[]).map(({profile,clipType,count})=>({profile,clipType,count}))},cost,weight:round2(weight)};
  }
  for(const {key,count} of store.rounds){cost+=count*(PRESETS[key].system.ammoCost??0);weight+=count*(PRESETS[key].system.ammoWeight??0);}
  return {ammoStore:{box:true,weapon:store.weapon,rounds:store.rounds.map(({key,count})=>({key,count}))},cost,weight:round2(weight)};
}
// A box that still protects and gives up its contents: aboard (not dropped from a rack) and not destroyed.
const lost=item=>data(item).dropped===true;
const externalBox=item=>lost(item)||data(item).onRack===true||data(item).inCarrier===true;
export const usableBox=item=>isAmmoBox(item)&&!lost(item)&&(data(item).durability?.value??0)>0;
// Intact boxes holding hand-weapon magazines that someone aboard can reach (packed inside the vehicle, not on a rack
// or in a car-top carrier).
export const reachableMagazineBoxes=items=>(items??[]).filter(item=>usableBox(item)&&!externalBox(item)&&(data(item).quantity??1)===1&&boxStore(item).mode==="hand"&&boxStore(item).magazines.length>0);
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
const withMagazines=(store,profile,clipType,change)=>{
  const magazines=(store.magazines??[]).map(entry=>({...entry})),at=magazines.findIndex(entry=>entry.profile===profile&&entry.clipType===clipType);
  if(at<0)magazines.push({profile,clipType,count:change});else magazines[at].count+=change;
  return magazines.filter(entry=>entry.count>0);
};

// Buying vehicle weapon rounds into a box. Returns the box's new fields and what was bought.
export function planBoxFill(box,weapon,{round,count}={}) {
  if(!isAmmoBox(box))throw new Error("Choose a bulk ammunition box.");
  single(box);
  if(!usableBox(box))throw new Error(lost(box)?"The box was dropped and is no longer aboard.":"The box is destroyed.");
  const served=boxWeapon(weapon);
  if(!served)throw new Error(UNSERVED);
  const store=boxStore(box);
  if(store.mode==="hand")throw new Error("This box is for hand-weapon magazines; a box for hand-weapon magazines cannot hold vehicle weapon rounds.");
  if(store.weapon&&store.weapon!==served.weapon)throw new Error(`This box is for the ${PRESETS[store.weapon].name}; a box for one weapon carries rounds for no other.`);
  const key=wantedRound(served,round),capacity=boxCapacity(served.weapon),held=storedRounds(store),room=capacity-held;
  finite(count,"Rounds to buy",{min:1,integer:true});
  if(count>room)throw new Error(`The box holds two full loads, ${capacity} rounds; it has room for ${room} more.`);
  const next={box:true,weapon:served.weapon,rounds:withRounds(store,key,count)},refusal=mixRefusal(next.rounds.map(entry=>entry.key));
  if(refusal)throw new Error(`${refusal} They cannot share a box either.`);
  const fields=boxFields(next),before=boxFields(store);
  return {fields,key,count,cost:fields.cost-before.cost,weight:round2(fields.weight-before.weight),label:`${count} ${roundLabel(key)} for the ${PRESETS[served.weapon].name}`};
}

// Buying extra hand-weapon magazines into a box (Compendium 1990 p. 88: up to 12 GE).
export function planBoxMagazineFill(box,{profile,clipType="standard",count}={}) {
  if(!isAmmoBox(box))throw new Error("Choose a bulk ammunition box.");
  single(box);
  if(!usableBox(box))throw new Error(lost(box)?"The box was dropped and is no longer aboard.":"The box is destroyed.");
  const store=boxStore(box);
  if(store.weapon)throw new Error(`This box is for the ${PRESETS[store.weapon].name}; a box for one weapon carries rounds for no other.`);
  const spec=boxMagazineSpec(profile,clipType);
  finite(count,"Magazines to buy",{min:1,integer:true});
  const heldGe=storedMagazineGe(store),addedGe=round2(count*spec.ge),roomGe=round2(AMMO_BOX_MAGAZINE_GE-heldGe);
  if(addedGe>roomGe+1e-9)throw new Error(`The box holds ${AMMO_BOX_MAGAZINE_GE} GE of hand-weapon magazines; it has room for ${roomGe} GE more.`);
  const next={box:true,mode:"hand",weapon:"",rounds:[],magazines:withMagazines(store,spec.profile,spec.clipType,count)};
  const fields=boxFields(next),before=boxFields(store);
  return {fields,profile:spec.profile,clipType:spec.clipType,count,ge:addedGe,cost:fields.cost-before.cost,weight:round2(fields.weight-before.weight),spec,label:`${count} × ${spec.label}`};
}

// Taking one hand-weapon magazine out of an interior bulk ammunition box.
export function planBoxMagazineTake(box,{profile,clipType="standard"}={}) {
  if(!isAmmoBox(box))throw new Error("Choose a bulk ammunition box.");
  single(box);
  if(lost(box))throw new Error("The box was dropped and is no longer aboard.");
  if((data(box).durability?.value??0)<=0)throw new Error("The box is destroyed: its magazines are scattered and cannot be used.");
  if(externalBox(box))throw new Error("Choose a bulk ammunition box packed inside the vehicle.");
  const store=boxStore(box);
  if(store.mode!=="hand")throw new Error(store.weapon?`This box is for the ${PRESETS[store.weapon].name}, not hand-weapon magazines.`:"The box holds no hand-weapon magazines.");
  const spec=boxMagazineSpec(profile,clipType);
  const held=store.magazines.find(entry=>entry.profile===spec.profile&&entry.clipType===spec.clipType)?.count??0;
  if(!held)throw new Error(`The box holds no ${spec.label}.`);
  const next={box:true,mode:"hand",weapon:"",rounds:[],magazines:withMagazines(store,spec.profile,spec.clipType,-1)};
  return {fields:boxFields(next),clip:spec.clip,profile:spec.profile,clipType:spec.clipType,ge:spec.ge,label:spec.label};
}

// Moving vehicle rounds from a box to one of a weapon's feeds. `count` defaults to as many as fit and are there.
// Returns the box's and the weapon's new fields and what moved.
export function planBoxDraw(box,weapon,{round,count,magazineId}={}) {
  if(!isAmmoBox(box))throw new Error("Choose a bulk ammunition box.");
  single(box);
  if(lost(box))throw new Error("The box was dropped and is no longer aboard.");
  if((data(box).durability?.value??0)<=0)throw new Error("The box is destroyed: its rounds are scattered and cannot be used.");
  const served=boxWeapon(weapon),system=data(weapon);
  if(!served)throw new Error(UNSERVED);
  if(system.location==="cargo"||(system.durability?.value??0)<=0)throw new Error("Choose a working installed weapon.");
  const store=boxStore(box);
  if(store.mode==="hand")throw new Error("This box is for hand-weapon magazines, not vehicle weapon rounds.");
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

// What a character aboard can take from interior hand-weapon bulk ammunition boxes.
export function magazineBoxTakeRows(vehicles) {
  return (vehicles??[]).flatMap(vehicle=>{
    const allBoxes=vehicle.items.contents.filter(isAmmoBox);
    return reachableMagazineBoxes(vehicle.items.contents).map(item=>{
      const store=boxStore(item),number=allBoxes.findIndex(other=>other.id===item.id)+1;
      return {
        id:item.id,
        name:`${item.name} ${number}`,
        vehicleUuid:vehicle.uuid,
        vehicle:vehicle.name,
        geHeld:storedMagazineGe(store),
        geCapacity:AMMO_BOX_MAGAZINE_GE,
        magazines:store.magazines.map(({profile,clipType,count})=>{
          const spec=boxMagazineSpec(profile,clipType);
          return {profile,clipType,count,ge:spec.ge,label:spec.label};
        })
      };
    });
  });
}

// The sheet's view; null when the vehicle carries no box.
export function ammoBoxView(items,{publications=null}={}) {
  const boxes=(items??[]).filter(isAmmoBox);
  if(!boxes.length)return null;
  const weapons=(items??[]).filter(item=>item.type==="weapon"&&data(item).location!=="cargo"&&boxWeapon(item)).map(item=>({id:item.id??item._id,name:item.name,mount:data(item).mount??"",rounds:boxWeapon(item).takes.map(roundName).join(", ")}));
  return {weapons,handProfiles:eligibleBoxMagazines(publications),boxes:boxes.map((item,index)=>{
    const store=boxStore(item),hand=store.mode==="hand",held=hand?storedMagazines(store):storedRounds(store),geHeld=hand?storedMagazineGe(store):0,destroyed=(data(item).durability?.value??0)<=0;
    const contents=hand
      ?store.magazines.map(({profile,clipType,count})=>`${count} × ${boxMagazineSpec(profile,clipType).label}`).join(", ")
      :store.rounds.map(({key,count})=>`${count} ${roundLabel(key)}`).join(", ");
    return {id:item.id??item._id,name:`${item.name} ${index+1}`,destroyed,dropped:lost(item),hand,weapon:store.weapon?PRESETS[store.weapon].name:"",held,capacity:store.weapon?boxCapacity(store.weapon):0,geHeld,geCapacity:AMMO_BOX_MAGAZINE_GE,contents};
  })};
}
