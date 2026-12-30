// SPDX-License-Identifier: GPL-3.0-only
// Drivers and vehicles a player creates and places without Foundry's own create permissions (spec §4.2, #965). The active
// GM's client makes the document for the authenticated requester, who becomes its owner. A link to a Driver is a roster
// entry only: it never gives anyone permission on the linked records.
import {userCanViewScene} from "./scene-access.mjs";
import {clearForChange,validOperationId} from "./operation-receipts.mjs";
import {POINTER_REQUIRES_OWNER,validatePointerTarget} from "./driver-pointers.mjs";
import {seatsOf} from "./seat-guard.mjs";

const ID="ballistic-asphalt",OWNER=3;
export const PLAYER_CREATION_SETTING="allowPlayerCreation";
export const CREATION_OFF="The GM has turned off creating and placing records for players.";
export const ASSET_TYPES=Object.freeze(["driver","vehicle"]);

export function registerPlayerCreation(onChange=()=>{}) {
  game.settings.register(ID,PLAYER_CREATION_SETTING,{name:"Players create their own Drivers and vehicles",
    hint:"Players may add Drivers and vehicles they own, and place their own counters on scenes they can view, through a connected GM.",
    scope:"world",config:true,type:Boolean,default:true,onChange});
}
export function playerCreationAllowed() {
  try{return game.settings.get(ID,PLAYER_CREATION_SETTING)!==false;}catch{return true;}
}
export const mayCreate=(user,permission)=>Boolean(user?.isGM||playerCreationAllowed()||user?.can?.(permission));
const assetStamp=document=>document?.flags?.[ID]?.createdBy;

/**
 * payload: {assetType, name, operationId, driverId?}. driverId: the Driver who owns the new vehicle, or employs the new
 * Driver; the requester must own that Driver. A repeated request returns the record already made.
 */
export async function createOwnedDriverAsset(payload,user) {
  if(!mayCreate(user,"ACTOR_CREATE"))throw new Error(CREATION_OFF);
  if(!validOperationId(payload.operationId))throw new Error("This request needs its own operation id.");
  if(!ASSET_TYPES.includes(payload.assetType))throw new Error("Choose a Driver or a vehicle.");
  const name=String(payload.name??"").trim().slice(0,120);
  if(!name)throw new Error("Enter a name for the new record.");
  const earlier=game.actors.find(actor=>assetStamp(actor)?.operationId===payload.operationId&&assetStamp(actor)?.requester===user.id);
  const answer=(actor,text)=>({status:"complete",text,operationId:payload.operationId,actorUuid:actor.uuid});
  if(earlier)return answer(earlier,`${earlier.name} was already created by this request.`);
  const parentId=payload.driverId??"",field=payload.assetType==="vehicle"?"ownerDriverId":"employerId";
  // The requester's own rights count here, not those of the GM whose client creates the record.
  const refusal=validatePointerTarget({type:payload.assetType},parentId,user);
  if(refusal)throw new Error(parentId&&game.actors.get(parentId)?POINTER_REQUIRES_OWNER:refusal);
  const actor=await Actor.create({name,type:payload.assetType,system:parentId?{[field]:parentId}:{},
    ownership:{default:0,...(user.isGM?{}:{[user.id]:OWNER})},flags:{[ID]:{createdBy:{operationId:payload.operationId,requester:user.id}}}});
  if(!actor)throw new Error("The new record was refused; nothing was created.");
  const parent=parentId?game.actors.get(parentId):null;
  return answer(actor,`${actor.name} created for ${user.name}${parent?payload.assetType==="vehicle"?`, owned by ${parent.name}`:`, hired by ${parent.name}`:""}.`);
}

const centre=scene=>{
  const {sceneX=0,sceneY=0,sceneWidth=scene.width??0,sceneHeight=scene.height??0}=scene.dimensions??{};
  return {x:sceneX+sceneWidth/2,y:sceneY+sceneHeight/2};
};
/** Places one linked counter for a character or vehicle the requester owns. payload: {sceneId?, x?, y?, rotation?}. */
export async function deployOwnedToken(actor,payload,state,user) {
  if(!mayCreate(user,"TOKEN_CREATE"))throw new Error(CREATION_OFF);
  if(!ASSET_TYPES.includes(actor?.type)||actor.isToken||game.actors.get(actor.id)!==actor)throw new Error("Choose a Driver or vehicle from the Actors list.");
  if(!actor.testUserPermission(user,"OWNER"))throw new Error(`Requires edit access to ${actor.name}.`);
  await clearForChange(actor);
  // Everyone the vehicle carries comes with it.
  if(actor.type==="vehicle"){const {crew,passengerId}=seatsOf(actor.system);for(const id of new Set([...crew.map(row=>row.slice(0,row.lastIndexOf(":"))),passengerId])){const person=game.actors.get(id);if(person)await clearForChange(person);}}
  if(state.active&&!user.isGM)throw new Error("Place counters between encounters.");
  const scene=payload.sceneId?game.scenes?.get(payload.sceneId):game.scenes?.active;
  if(!scene||!userCanViewScene(scene,user))throw new Error("Choose a scene you can view.");
  if(actor.type==="driver"&&actor.system.onFoot===false&&actor.system.seatedVehicle) {
    const vehicle=foundry.utils.fromUuidSync(actor.system.seatedVehicle);
    throw new Error(`${actor.name} is aboard ${vehicle?.name??"a vehicle"}. Place the vehicle's counter instead.`);
  }
  if(scene.tokens.contents.some(token=>token.actorId===actor.id||token.actor?.uuid===actor.uuid))throw new Error(`${actor.name} already has a counter on this scene.`);
  const middle=centre(scene),at=axis=>{
    if(payload[axis]===undefined||payload[axis]===null)return middle[axis];
    if(!Number.isFinite(payload[axis]))throw new Error("Choose a point on the scene.");
    return payload[axis];
  };
  const x=Math.round(at("x")),y=Math.round(at("y")),{sceneX=0,sceneY=0,sceneWidth=scene.width,sceneHeight=scene.height}=scene.dimensions??{};
  if(x<sceneX||y<sceneY||x>sceneX+sceneWidth||y>sceneY+sceneHeight)throw new Error("Choose a point on the scene.");
  const rotation=payload.rotation??0;
  if(!Number.isFinite(rotation))throw new Error("Choose a heading in degrees.");
  const data=(await actor.getTokenDocument({x,y,rotation,actorLink:true})).toObject();
  const [token]=await scene.createEmbeddedDocuments("Token",[data])??[];
  if(!token)throw new Error(`${actor.name}'s counter was refused; nothing was placed.`);
  return {status:"complete",text:`${actor.name} placed on ${scene.name??"the scene"}.`,tokenUuid:token.uuid,sceneId:scene.id};
}
