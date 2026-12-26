// SPDX-License-Identifier: GPL-3.0-only
import {fittedFeed,newSharedMagazine,requireSharedReady,SHARED_SOURCE} from "../rules/shared-magazine.mjs";
import {mechanismWrite} from "./crew-operation.mjs";
import {choice} from "../rules/validation.mjs";
import {extraMagazine,selectMagazine,magazineFeeds} from "../rules/ammunition.mjs";
import {MIXED_LOAD_SOURCE,loadableRounds} from "../rules/mixed-loads.mjs";
import {requireAllowedSource} from "../rules/publications.mjs";
import {worldPublications} from "./publications.mjs";

export async function configureShared(actor,payload,state,{allowed,designFor,refresh}) {
  const link=actor.items.get(payload.itemId),op=payload.operation;
  if(link?.type!=="component")throw new Error("Choose a weapon link.");
  const before=link.system.sharedMagazine;
  let next;
  if(op==="useShared"||op==="usePrivate"){
    if(!fittedFeed(link)||before.lost)throw new Error("The shared magazine is unavailable.");
    if(op==="useShared")requireSharedReady(actor.items.contents,link);
    next={...before,selected:op==="useShared"};
  }else{
    if(state.active)throw new Error("Fit a shared magazine between encounters.");
    if(!allowed)throw new Error("Only the GM can correct a built vehicle's fittings.");
    if(op==="fitShared"&&!fittedFeed(link)){
      requireAllowedSource("A shared magazine",SHARED_SOURCE,worldPublications());
      next=newSharedMagazine(actor.items.contents,link);
      if(actor.system.initialized){
        const proposed=actor.items.contents.map(item=>item.toObject());
        proposed.find(item=>(item.id??item._id)===link.id).system.sharedMagazine=next;
        const stats=designFor(actor,proposed);
        if(!stats.valid)throw new Error(stats.errors.join(" "));
      }
    }else if(op==="removeShared"&&fittedFeed(link)){
      next={max:0,value:0,pair:[],selected:false,lost:false};
    }else throw new Error("Check the shared magazine fitting.");
  }
  const problem=await mechanismWrite("Shared magazine",()=>link.update({"system.sharedMagazine":next}),()=>{
    const saved=link.system.sharedMagazine;
    return saved?.max===next.max&&saved.value===next.value&&saved.selected===next.selected&&saved.lost===next.lost;
  });
  if(problem)throw new Error(`Shared magazine ${problem}.`);
  if(actor.system.initialized&&(op==="fitShared"||op==="removeShared")){
    try{await refresh(actor);}catch{return "Magazine fitting saved. GM, refresh acceleration and top speed before play.";}
  }
  return next.max?`Shared magazine: ${next.value} of ${next.max} rounds. ${next.selected?"Shared feed selected.":"Private feeds first."}`:"Shared magazine removed.";
}

export async function configureMagazines(actor,payload,state) {
  const weapon=actor.items.get(payload.itemId);
  if(weapon?.type!=="weapon")throw new Error("Choose an installed weapon.");
  const data=weapon.system;
  if(data.durability.value<=0)throw new Error("The weapon is destroyed.");
  if(data.kind==="laser"||data.disposable||data.rocketMagazine)throw new Error("This weapon does not support magazine hardware.");
  const operation=choice(payload.operation,["add","selector","select","queue","roundSelector"],"magazine operation");
  if(operation==="select") {
    const id=selectMagazine(data,payload.magazineId,{encounterActive:Boolean(state.active)});
    await weapon.update({"system.selectedMagazine":id});
    return `${weapon.name}: magazine selected without a firing action.`;
  }
  if(state.active)throw new Error("Install magazine hardware between encounters.");
  if(operation==="queue") {
    if(!magazineFeeds(data).some(feed=>feed.id===payload.magazineId))throw new Error("Choose an installed magazine.");
    await weapon.update({"system.magazineOrder":[payload.magazineId,...(data.magazineOrder??[]).filter(id=>id!==payload.magazineId)]});
    return `${weapon.name}: next feed programmed for use after the current magazine empties.`;
  }
  if(data.juryRigged)throw new Error("Replace the jury-rigged weapon before adding hardware.");
  if((data.quantity??1)!==1)throw new Error("Split grouped weapons into individual records first.");
  if(operation==="roundSelector") {
    // The round selector (Compendium 1990 p. 84): $500 and 10 lb for one feed, no space; it lets the firer pick any
    // round in that feed. Fitted while the vehicle is designed, so its price is part of the design.
    requireAllowedSource("The round selector",MIXED_LOAD_SOURCE,worldPublications());
    if(actor.system.initialized)throw new Error("A round selector is fitted while the vehicle is being designed.");
    if(loadableRounds(data).length<2)throw new Error("The catalogue sells no other round for this weapon, so a round selector would have nothing to choose.");
    const feed=magazineFeeds(data).find(entry=>entry.id===(payload.magazineId??""));
    if(!feed)throw new Error("Choose an installed magazine.");
    if(feed.roundSelector)throw new Error("This magazine already has a round selector.");
    await weapon.update(feed.id===""?{"system.roundSelector":true}:{"system.magazines":foundry.utils.deepClone(data.magazines).map(entry=>entry.id===feed.id?{...entry,roundSelector:true}:entry)});
    return `${weapon.name}: round selector fitted to ${feed.id===""?"its built-in magazine":"that magazine"}; its cost is included in the design.`;
  }
  if(operation==="selector") {
    if(data.magazineSwitch)throw new Error("A magazine selector is already installed.");
    await weapon.update({"system.magazineSwitch":true});
  } else {
    const feed=extraMagazine(data,foundry.utils.randomID());
    await weapon.update({"system.magazines":[...foundry.utils.deepClone(data.magazines??[]),feed],"system.durability.value":data.durability.value+1,"system.durability.max":data.durability.max+1});
  }
  return `${weapon.name}: ${operation==="add"?"empty magazine":"magazine selector"} installed; its cost is included in the design.`;
}
