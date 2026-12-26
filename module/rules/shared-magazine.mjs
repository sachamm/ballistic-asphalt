// SPDX-License-Identifier: GPL-3.0-only
import {LINK_KINDS,weaponType,weaponPosition} from "./equipment.mjs";
import {ammunitionSupply} from "./ammunition.mjs";

export const SHARED_SOURCE=Object.freeze({publication:"compendium-2e-1990",page:83});
const id=item=>item.id??item._id;
export const fittedFeed=link=>link?.system?.sharedMagazine?.max>0;

// The feed belongs to a direct pair link. Using a weapon's private magazines
// or firing a different link never gives access to the pair's supply.
export function magazinePair(items,link) {
  const data=link?.system,members=data?.linkMembers??[];
  if(link?.type!=="component"||!LINK_KINDS.includes(data.kind)||data.location==="cargo"||
     (data.quantity??1)!==1||members.length!==2||members[0]===members[1]||data.linkBroken)
    throw new Error("Choose an installed link joining exactly two weapons.");
  const pair=members.map(key=>items.find(item=>id(item)===key));
  for(const item of pair){
    const gun=item?.system;
    if(item?.type!=="weapon"||gun.personal||gun.location==="cargo"||(gun.quantity??1)!==1)
      throw new Error("A shared magazine needs two individually installed weapons.");
    if(gun.pintle||gun.disposable||gun.rocketMagazine||gun.rocketPod||gun.discharger||gun.kind==="laser"||
       gun.kind==="grenadeLauncher"||!Number.isSafeInteger(gun.ammunition?.max)||gun.ammunition.max<2)
      throw new Error("Choose reloadable linked weapons with a standard ammunition feed. Rocket magazines cannot be shared.");
  }
  const [a,b]=pair.map(item=>item.system);
  if(weaponType(a)!==weaponType(b)||weaponPosition(a)!==weaponPosition(b))
    throw new Error("A shared magazine needs identical weapons on the same facing.");
  const feed=data.sharedMagazine;
  if(fittedFeed(link)&&(feed.max!==a.ammunition.max||!Number.isSafeInteger(feed.value)||feed.value<0||feed.value>feed.max||
     feed.pair?.length!==2||!members.every(key=>feed.pair.includes(key))))
    throw new Error("The shared magazine no longer matches this pair. Check its assignment and rounds.");
  return pair;
}

export function newSharedMagazine(items,link) {
  const pair=magazinePair(items,link);
  if(link.system.durability.value<=0||pair.some(item=>item.system.durability.value<=0||item.system.juryRigged))
    throw new Error("The link and both weapons must be working to fit a shared magazine.");
  const max=pair[0].system.ammunition.max;
  return {max,value:max,pair:pair.map(id),lost:false,selected:false};
}

export function sharedQuote(gun) {
  const count=gun.ammunition.max;
  return {cost:150+count*(gun.ammoCost??0),weight:50+count*(gun.ammoWeight??0),spaces:1};
}

// Count a full load once, where the pair is installed. This is a construction
// entry only, never a separate damage location or an extra DP on either gun.
export function sharedHardware(items) {
  const fittings=[],errors=[];
  for(const link of items.filter(fittedFeed)){
    try{
      const [weapon]=magazinePair(items,link),gun=weapon.system;
      fittings.push({type:"component",system:{kind:"sharedMagazine",...sharedQuote(gun),mount:gun.mount,onSidecar:Boolean(gun.onSidecar)}});
    }catch(error){errors.push(error.message);}
  }
  return {fittings,errors};
}

export function sharedLosses(items,destroyed=new Set()) {
  return items.filter(link=>fittedFeed(link)&&!link.system.sharedMagazine.lost&&
    link.system.sharedMagazine.pair.some(key=>destroyed.has(key)||!(items.find(item=>id(item)===key)?.system.durability.value>0)))
    .map(link=>({_id:id(link),"system.sharedMagazine.lost":true,"system.sharedMagazine.value":0,"system.sharedMagazine.selected":false}));
}

// Water entering a drop port can destroy a member during the volley itself.
export function sharedExpenditure(items,feed,results) {
  const broken=new Set(results.filter(result=>result.patch["system.durability.value"]===0).map(result=>result.weapon.id));
  const writes=broken.size?sharedLosses(items,broken):[];
  if(feed&&!writes.some(change=>change._id===feed.id)){
    writes.push({_id:feed.id,"system.sharedMagazine.value":feed.left,...(feed.left<2?{"system.sharedMagazine.selected":false}:{})});
  }
  return writes;
}

export function requireSharedReady(items,link) {
  const pair=magazinePair(items,link);
  if(!fittedFeed(link)||link.system.sharedMagazine.lost||pair.some(item=>item.system.durability.value<=0))
    throw new Error("The shared magazine is missing or destroyed.");
  if(link.system.sharedMagazine.value<2)throw new Error("A shared volley needs two rounds.");
  if(pair.some(({system:gun})=>ammunitionSupply(gun).ammunition.value&&!gun.magazineSwitch))
    throw new Error("Empty the private feeds first or fit a magazine switch to each weapon with rounds left.");
  return pair;
}

export function sharedReload(items,link) {
  const pair=magazinePair(items,link),feed=link.system.sharedMagazine;
  if(!fittedFeed(link)||feed.lost||pair.some(item=>item.system.durability.value<=0))
    throw new Error("The shared magazine was destroyed.");
  if(feed.value===feed.max)throw new Error("The shared magazine is full.");
  const price=pair[0].system.ammoCost;
  if(!Number.isFinite(price)||price<=0)throw new Error("Check the weapon's ammunition unit cost.");
  return (feed.max-feed.value)*price;
}

export function sharedVolley(items,link) {
  if(!fittedFeed(link)||link.system.sharedMagazine.lost)return null;
  const pair=magazinePair(items,link);
  if(!link.system.sharedMagazine.selected&&pair.some(item=>ammunitionSupply(item.system).ammunition.value))return null;
  requireSharedReady(items,link);
  return {id:id(link),left:link.system.sharedMagazine.value-2};
}
