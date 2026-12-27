// SPDX-License-Identifier: GPL-3.0-only
// Classic p. 55: other players learn a vehicle's weapons only by firing-port
// class and location. A viewer who may not inspect the vehicle (neither its
// owner nor the GM, the same check as the p. 58 decoy ram face) sees its
// weapons only through the declared-port list, not as exact weapons.
// This is presentation only: Foundry still sends the full Item data to every
// client that may view the Actor. A weapon that has fired is named to everyone in
// its own list for the rest of the encounter (knownWeapons); its record and its
// equipment row, which hold more than what it is, stay closed.
import {canInspectEquipment,CONCEALED_RAM_FACE_NAME,RAM_FACE_KINDS} from "../rules/equipment.mjs";
import {counterGap} from "../rules/explosion-blast.mjs";
import {declaredWeaponPorts} from "../rules/weapon-declaration.mjs";

export const WEAPON_CONCEALMENT_NOTICE="Only this vehicle's owner and the GM can see its exact weapons.";
export const CONCEALED_BLADES_NAME="Body blades";
export const CONCEALED_WHEELGUARD_NAME="Wheel guard";
export const CONCEALED_HUB_NAME="Armored hub";

const vehicleItem=item=>item?.documentName==="Item"&&item.parent?.documentName==="Actor"&&item.parent.type==="vehicle";

// Compendium (1990), p. 86. A visible, owned counter within one inch can tell a
// decoy from a real port. Use saved positions, including the gap in elevation.
// No visible counter or incomplete scene geometry means the ordinary declaration.
export function seesDecoys(actor,{ready,sceneId,tokens=[]},tokenPose) {
  if(!ready||!sceneId||!actor?.uuid)return false;
  const visible=tokens.filter(token=>!token.isPreview&&token.isVisible===true&&token.document?.parent?.id===sceneId&&!token.document.hidden&&!token.document.isSecret);
  const viewers=visible.filter(token=>token.isOwner&&["driver","vehicle"].includes(token.actor?.type)&&token.actor.uuid!==actor.uuid);
  return visible.some(target=>target.actor?.uuid===actor.uuid&&viewers.some(viewer=>{
    try {
      const a=viewer.document.toObject(true),b=target.document.toObject(true);
      if(a.level!==b.level)return false;
      const gap=counterGap(tokenPose(viewer.document),tokenPose(target.document));
      return Math.hypot(gap,((a.elevation??0)-(b.elevation??0))/15)<=1+1e-8;
    } catch {return false;}
  }));
}

const concealable=item=>item.type==="weapon"||item.type==="component"&&item.system?.kind==="fakeWeapon";

// All four real-vs-decoy pairs that must present identically to non-inspectors:
// 1. ramplate / decoyRamplate
// 2. turret / fakeTurret (plain exterior turrets)
// 3. bodyBlades / fakeBlades
// 4. wheelguard / decoyWheelguard & wheelHub (armored / decoy hubs)
const ramFaceItem=item=>item?.type==="component"&&RAM_FACE_KINDS.includes(item.system?.kind);
// Ordinary turrets and imitations have the same public row, even when empty.
// Special mechanisms (pop-up, platform, crewed) keep their own controls.
const plainTurret=item=>item?.type==="component"&&(item.system?.kind==="fakeTurret"||
  item.system?.kind==="turret"&&!item.system.onSidecar&&item.system.location!=="cargo"&&!item.system.manned&&!item.system.rocketPlatform&&!item.system.popUp);
const bladePairItem=item=>item?.type==="component"&&["bodyBlades","fakeBlades"].includes(item.system?.kind);
const wheelGuardItem=item=>item?.type==="component"&&item.system?.kind==="wheelguard";
const wheelHubItem=item=>item?.type==="component"&&item.system?.kind==="wheelHub";
const guardOrHubIntact=item=>(item?.system?.durability?.value??0)>0&&((item?.system?.guardArmor?.value??0)+(item?.system?.guardMetal?.value??0)>0);

// Neutral public name for any of the four decoy-capable equipment pairs when
// viewed by someone who cannot inspect the vehicle.
export function neutralizeDecoyName(item,{inspector=false}={}) {
  if(inspector||!item)return item?.name??"";
  if(ramFaceItem(item))return CONCEALED_RAM_FACE_NAME;
  if(plainTurret(item))return "Turret";
  if(bladePairItem(item))return CONCEALED_BLADES_NAME;
  if(wheelGuardItem(item))return CONCEALED_WHEELGUARD_NAME;
  if(wheelHubItem(item))return item.system?.guardCorner?`${CONCEALED_HUB_NAME} (${item.system.guardCorner})`:CONCEALED_HUB_NAME;
  return item?.name??"";
}

// A weapon or decoy-capable record on a vehicle the user may not inspect does
// not open for them.
export const weaponConcealedFrom=(item,user)=>vehicleItem(item)&&(concealable(item)||ramFaceItem(item)||plainTurret(item)||bladePairItem(item)||wheelGuardItem(item)||wheelHubItem(item))&&!canInspectEquipment(item.parent,user);

const objects=items=>(Array.isArray(items)?items:[]).filter(item=>item!==null&&typeof item==="object");
const identified=items=>objects(items).filter(item=>item.id!==undefined&&item.id!==null);
const portsOf=items=>declaredWeaponPorts(items.map(item=>({type:item.type,system:item.system})));

// Text for a link's members that names no concealed weapon or decoy fitting: a
// weapon member is given as its declared port. A weapon with no declared port
// (packed, or in a lowered pop-up turret) is left out, so the link does not
// betray it either.
function concealedLinkSummary(item,items,ports) {
  const members=Array.isArray(item?.system?.linkMembers)?item.system.linkMembers:[];
  const byId=new Map(items.map((other,index)=>[other.id,{other,port:ports[index]}]));
  return members.map(id=>{
    const found=byId.get(id);
    if(!found)return "Missing installed item";
    if(ramFaceItem(found.other))return CONCEALED_RAM_FACE_NAME;
    if(plainTurret(found.other))return "Turret";
    if(bladePairItem(found.other))return CONCEALED_BLADES_NAME;
    if(wheelGuardItem(found.other))return CONCEALED_WHEELGUARD_NAME;
    if(wheelHubItem(found.other))return CONCEALED_HUB_NAME;
    if(!concealable(found.other))return String(found.other.name??"").trim()||"Unnamed equipment";
    return found.port?`${found.port.label.toLocaleLowerCase()}, ${found.port.location}`:null;
  }).filter(Boolean).join(", ")||"No declared linked items";
}

// Reduces the vehicle sheet's equipment rows for a viewer who may not inspect
// the vehicle. Weapon rows are removed (the declared-port panel lists them by
// class and location). All four real-vs-decoy pairs (ramplate/decoyRamplate,
// turret/fakeTurret, bodyBlades/fakeBlades, wheelguard/decoyWheelguard +
// armored/decoy hubs) are neutralized to identical public rows. Link and
// aiming-aid rows keep their own name but lose every field that names a weapon.
// An inspector's rows are returned unchanged.
export function concealEquipmentRows(rows,items,{inspector=false}={}) {
  if(inspector)return rows;
  const list=identified(items);
  const ports=portsOf(list);
  const weaponIds=new Set(list.filter(concealable).map(item=>item.id));
  const itemById=new Map(list.map(item=>[item.id,item]));
  return objects(rows).filter(row=>{
    const item=itemById.get(row.id);
    if(plainTurret(item))return item.system.location!=="cargo"&&!(item.system.kind==="fakeTurret"&&item.system.durability?.value<=0);
    return row.weapon!==true&&!weaponIds.has(row.id);
  }).map(row=>{
    const item=itemById.get(row.id);
    if(ramFaceItem(item))return {id:row.id,concealed:true,name:CONCEALED_RAM_FACE_NAME,mount:item.system?.mount??"front",
      statusComponent:true,durability:item.system?.durability?.value>0?1:0};
    if(plainTurret(item))return {id:row.id,concealed:true,name:"Turret",mount:item.system.mount==="turretBack"?"turretBack":"turret",
      statusComponent:true,durability:item.system.durability?.value>0?1:0};
    if(bladePairItem(item))return {id:row.id,concealed:true,name:CONCEALED_BLADES_NAME,mount:item.system?.mount??"front",
      statusComponent:true,durability:item.system?.durability?.value>0?1:0};
    if(wheelGuardItem(item))return {id:row.id,concealed:true,name:CONCEALED_WHEELGUARD_NAME,mount:item.system?.mount??"",
      statusComponent:true,durability:guardOrHubIntact(item)?1:0};
    if(wheelHubItem(item))return {id:row.id,concealed:true,name:neutralizeDecoyName(item,{inspector:false}),mount:item.system?.mount??"",
      statusComponent:true,durability:guardOrHubIntact(item)?1:0};
    let concealed=row;
    if(row.explicitLink)concealed={...concealed,linkSummary:concealedLinkSummary(itemById.get(row.id),list,ports),hasLinkControls:false,linkAimChoices:[],linkChoices:[],linkAimNotes:[],linkIssue:"",weaponLink:false,...(row.mixedLink?{mixedLink:false,deploymentMembers:[]}:{})};
    if(row.aimingAid)concealed={...concealed,aimingWeapons:[],aimingNeedsWeapon:false};
    return concealed;
  });
}

// Neutralizes wheelguard panel rows for non-inspectors so neither decoy status
// (`decoy: true`, `"decoy, whole"`, `"Fake wheel guard"`) nor real armor totals
// distinguish a real wheelguard from a decoy shroud.
export function concealWheelguardRows(rows,items=[],{inspector=false}={}) {
  if(inspector)return rows;
  const itemById=new Map(identified(items).map(item=>[item.id,item]));
  return objects(rows).map(row=>{
    const item=itemById.get(row.id);
    const whole=item?guardOrHubIntact(item):typeof row.remaining==="string"?!row.remaining.includes("destroyed")&&!/^0\s+armor\s*\+\s*0\s+metal/.test(row.remaining):Boolean(row.plastic||row.metal);
    return {
      ...row,
      name:CONCEALED_WHEELGUARD_NAME,
      decoy:false,
      plastic:0,
      metal:0,
      remaining:whole?"whole":"destroyed"
    };
  });
}

// Neutralizes armored-hub panel rows for non-inspectors so real and decoy hubs
// emit identical public fields.
export function concealArmoredHubRows(rows,{inspector=false}={}) {
  if(inspector)return rows;
  return objects(rows).map(row=>{
    const present=Boolean(row.fitted>0||row.decoy);
    const whole=Boolean(row.left>0);
    return {
      corner:row.corner,
      decoy:false,
      fitted:present?1:0,
      left:present&&whole?1:0,
      max:row.max??0,
      metal:false
    };
  });
}

// True when the viewer is shown the declared-port list instead of a vehicle's
// exact weapons. Only declared weapons count, so a vehicle whose weapons are all
// packed or in a lowered pop-up turret looks the same as an unarmed one (p. 58).
export const weaponsConcealed=(items,{inspector=false}={})=>!inspector&&portsOf(objects(items)).some(Boolean);
