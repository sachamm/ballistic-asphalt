// SPDX-License-Identifier: GPL-3.0-only
// The practice duel a GM sets up in one step (UI/UX Workbench spec §7.5): two built vehicles, their crews and an arena.
// Everything made carries the request's id, so a repeated request finds the duel already made, and a failed one removes
// what it had made. Runs on the active GM's client.
import {DEFAULT_PRACTICE_DESIGN,STOCK_DESIGNS,requireAllowedStockDesign,stockDesignActorData,stockDesignItems} from "../data/stock-designs.mjs";
import {choice} from "../rules/validation.mjs";
import {counterSize} from "../rules/vehicles.mjs";
import {gmNotice} from "./gm-notice.mjs";
import {validOperationId} from "./operation-receipts.mjs";
import {worldPublications} from "./publications.mjs";

const ID="ballistic-asphalt",OWNER=3,SIDES=Object.freeze(["Amber","Slate"]);
const HINT="Use Start practice encounter in the practice window, or the Tactical Bar, to begin.";
const list=collection=>[...(collection?.contents??collection??[])];
export const practiceStamp=document=>document?.flags?.[ID]?.practice??null;
/** The practice arenas in this world, oldest first. */
export const practiceScenes=(scenes=game.scenes)=>list(scenes).filter(scene=>practiceStamp(scene)).sort((a,b)=>(practiceStamp(a).at??0)-(practiceStamp(b).at??0));
/** One arena's own vehicles and the ones without a counter on it: {vehicles, missing, lost}. lost: records deleted. */
export function practiceState(scene,{actors=game.actors}={}) {
  const stamp=practiceStamp(scene),vehicles=list(actors).filter(actor=>actor.type==="vehicle"&&!actor.isToken&&stamp&&practiceStamp(actor)?.id===stamp.id).sort((a,b)=>practiceStamp(a).side-practiceStamp(b).side);
  const placed=new Set(list(scene.tokens).map(token=>token.actorId??token.actor?.id));
  return {vehicles,missing:vehicles.filter(vehicle=>!placed.has(vehicle.id)),lost:SIDES.length-vehicles.length};
}

async function counterFor(vehicle,side,body) {
  const size=counterSize(body,15);
  return (await vehicle.getTokenDocument({x:750,y:side?200:650,rotation:side?180:0,width:size.width,height:size.height,actorLink:true,name:vehicle.name,texture:{src:"systems/ballistic-asphalt/assets/vehicle.svg",tint:side?"#9ab9d5":"#ffffff"}})).toObject();
}
// Each side's player, who will own its vehicle and crew. "" leaves the side with the GM.
function sideOwners(owners) {
  return SIDES.map((side,index)=>{
    const id=owners?.[index]??"";
    if(!id)return null;
    const player=game.users.get(id);
    if(!player||player.isGM)throw new Error(`Choose a player for the ${side} side.`);
    return player;
  });
}

/** payload: {first?, second?: ready-made design keys, owners?: [userId, userId], operationId?}. `build(actor)` builds a vehicle. */
export async function createPractice(payload,{build,ruleset}) {
  const id=payload?.operationId??foundry.utils.randomID();
  if(payload?.operationId!==undefined&&!validOperationId(id))throw new Error("This request needs its own operation id.");
  const earlier=practiceScenes().find(scene=>practiceStamp(scene).id===id);
  if(earlier)return `${earlier.name} was already created by this request. ${HINT}`;
  const custom=Boolean(payload?.first||payload?.second);
  const entries=[payload?.first,payload?.second].map(key=>requireAllowedStockDesign(STOCK_DESIGNS[choice(key||DEFAULT_PRACTICE_DESIGN,Object.keys(STOCK_DESIGNS),"ready-made design")],worldPublications(),{ruleset}));
  const players=sideOwners(payload?.owners),record=side=>({...(players[side]?{ownership:{default:0,[players[side].id]:OWNER}}:{}),flags:{[ID]:{practice:{id,side}}}});
  const made=[],keep=documents=>{made.push(...documents);return documents;};
  let vehicles,scene;
  try {
    const crews=entries.flatMap((entry,side)=>[{name:`${SIDES[side]} pilot`,type:"driver",...record(side)},...(entry.gunners>0?[{name:`${SIDES[side]} gunner`,type:"driver",...record(side)}]:[])]);
    const people=keep(await Actor.createDocuments(crews)),named=name=>{const person=people.find(entry=>entry.name===name);if(!person)throw new Error(`${name} was not created.`);return person;};
    vehicles=[];
    for(const [side,entry] of entries.entries()) {
      const name=SIDES[side],crew=[{actorId:named(`${name} pilot`).id,role:"driver"},...(entry.gunners>0?[{actorId:named(`${name} gunner`).id,role:"gunner"}]:[])];
      const actor=await Actor.create({name:custom?`${name} ${entry.name}`:`${name} runner`,type:"vehicle",...record(side),system:{crew,ownerDriverId:crew[0].actorId,...stockDesignActorData(entry)}});
      if(!actor)throw new Error(`The ${name} vehicle was not created.`);
      keep([actor]);
      const items=stockDesignItems(entry);
      if(items.length)await actor.createEmbeddedDocuments("Item",items);
      await build(actor);vehicles.push(actor);
    }
    scene=await Scene.create({name:"Practice arena",width:1600,height:1000,padding:0.1,backgroundColor:"#26313b",grid:{type:0,size:100,distance:15,units:"ft"},tokenVision:false,flags:{[ID]:{practice:{id,at:Date.now()}}}});
    if(!scene)throw new Error("The practice arena was not created.");
    keep([scene]);
    const counters=[];
    for(const [side,vehicle] of vehicles.entries())counters.push(await counterFor(vehicle,side,entries[side].design.body));
    await scene.createEmbeddedDocuments("Token",counters);
  } catch(error) {
    const left=[];
    for(const document of made.reverse())try{await document.delete();}catch{left.push(document.name);}
    throw new Error(`The practice duel was not created: ${String(error.message).replace(/[.\s]*$/,"")}. ${left.length?`Delete these records by hand: ${left.join(", ")}.`:"Nothing was left behind."}`);
  }
  let opened=true;
  try{await scene.activate();}catch(error){opened=false;gmNotice(`${scene.name} could not be activated (${error.message}).`);}
  return `Created the practice arena with ${vehicles[0].name} and ${vehicles[1].name}. ${opened?"":"Activate its scene first. "}${HINT}`;
}

/** Puts back the counters missing from a practice arena. payload: {sceneId}. Between encounters. */
export async function restorePractice(payload,state) {
  if(state.active)throw new Error("Restore practice counters between encounters.");
  const scene=game.scenes.get(payload?.sceneId);
  if(!practiceStamp(scene))throw new Error("Choose a practice arena.");
  const {vehicles,missing}=practiceState(scene);
  if(!vehicles.length)throw new Error("This arena's vehicles were deleted. Create a new practice duel.");
  if(!missing.length)return `${scene.name}: every counter is in place.`;
  const counters=[];
  for(const vehicle of missing)counters.push(await counterFor(vehicle,practiceStamp(vehicle).side,vehicle.system.design.body));
  await scene.createEmbeddedDocuments("Token",counters);
  const left=practiceState(scene).missing;
  if(left.length)throw new Error(`${left.map(vehicle=>vehicle.name).join(" and ")} could not be placed.`);
  return `${scene.name}: ${missing.map(vehicle=>vehicle.name).join(" and ")} back in place.`;
}
