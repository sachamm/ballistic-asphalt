// SPDX-License-Identifier: GPL-3.0-only
// Internal native read mechanics. Trusted adapter constants only; issues no token.
export function createPausedStoreCapture({flag:FLAG,decode:decodeUserStore,view:viewUserStore,entries:entryRows,fail:reject,errorPrefix}) {
const ID="ballistic-asphalt",fail=(code,message,field=null)=>reject(`${errorPrefix}-${code}`,message,field);
const identifier=id=>typeof id==="string"&&/^[A-Za-z0-9]{16}$/.test(id);
function choiceCopy(value) {
  if(value===null||typeof value!=="object"||![Object.prototype,null].includes(Object.getPrototypeOf(value)))fail("data","An explicit GM selection data record is required.");
  const keys=Reflect.ownKeys(value),names=["storageUserUuid","namespaceId"],out={};
  if(keys.length!==names.length||keys.some(key=>typeof key!=="string"||!names.includes(key)))fail("data","Selection requires only storage User and namespace.");
  for(const key of names){const d=Object.getOwnPropertyDescriptor(value,key);if(!d?.enumerable||!Object.hasOwn(d,"value"))fail("data","Selection fields require own enumerable data.",key);out[key]=d.value;}
  if(typeof out.storageUserUuid!=="string"||!/^User\.[A-Za-z0-9]{16}$/.test(out.storageUserUuid))fail("identity","A complete storage User UUID is required.","storageUserUuid");
  if(typeof out.namespaceId!=="string"||!/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(out.namespaceId))fail("identity","An explicit bounded namespace is required.","namespaceId");
  return Object.freeze(out);
}
function canonical(doc,type,id,collection) {
  return Boolean(doc&&identifier(id)&&doc.id===id&&doc.documentName===type&&doc.uuid===`${type}.${id}`&&collection.get(id)===doc&&(doc.parent===null||doc.parent===undefined)&&(doc.pack===null||doc.pack===undefined));
}
function userRow(user,game,code) {
  if(!canonical(user,"User",user?.id,game.users)||!Number.isInteger(user.role)||user.role<0||user.role>4||typeof user.isGM!=="boolean"||user.isGM!==(user.role>=3))fail(code,"A canonical User with supported role metadata is required.");
  return {ref:user,id:user.id,uuid:user.uuid,role:user.role,isGM:user.isGM};
}
function controllerContext() {
  const game=globalThis.game;
  if(game?.ready!==true||game.system?.id!==ID||typeof game.world?.id!=="string"||game.socket?.connected!==true||typeof game.users?.get!=="function"||typeof game.actors?.get!=="function")fail("context","Connected, loaded system context is required.");
  const user=userRow(game.user,game,"controller");
  if(!user.isGM||game.users.activeGM!==user.ref)fail("controller","Only the canonical active GM can select a campaign store.");
  let encounter;try{encounter=game.settings.get(ID,"encounter");}catch{fail("context","The encounter context is unavailable.");}
  if(game.paused!==true||encounter?.active!==false)fail("paused","Pause the world and finish the encounter before selecting this candidate.");
  return {game,controller:user,socket:game.socket,worldId:game.world.id,systemId:game.system.id};
}
function ownershipCopy(value,game,users) {
  if(value===null||typeof value!=="object"||![Object.prototype,null].includes(Object.getPrototypeOf(value)))fail("ownership","An explicit native Actor ownership record is required.");
  const keys=Reflect.ownKeys(value),out={};
  if(keys.some(k=>typeof k!=="string"||(k!=="default"&&!identifier(k))))fail("ownership","Unsupported Actor ownership identity.");
  for(const key of keys.sort()){
    const d=Object.getOwnPropertyDescriptor(value,key);if(!d?.enumerable||!Object.hasOwn(d,"value")||!Number.isInteger(d.value)||Object.is(d.value,-0)||d.value< -1||d.value>3)fail("ownership","Unsupported native Actor ownership level.",key);
    out[key]=d.value;
    if(key!=="default"){
      const owner=game.users.get(key);if(!owner)fail("ownership","An Actor ownership User is unavailable.",key);
      users.set(key,userRow(owner,game,"ownership"));
    }
  }
  return Object.freeze(out);
}
function capture(declaredChoice) {
  const context=controllerContext(),choice=choiceCopy(declaredChoice),{game}=context,storageId=choice.storageUserUuid.slice(5),storage=game.users.get(storageId);
  if(!storage)fail("unavailable","The explicitly selected storage User is unavailable.","storageUserUuid");
  if(!canonical(storage,"User",storageId,game.users))fail("document","The selected storage identity is not a canonical world User.","storageUserUuid");
  const storageRow=userRow(storage,game,"controller");if(!storageRow.isGM)fail("controller","The selected storage User is not a supported GM.","storageUserUuid");
  const text=storage.getFlag(ID,FLAG);if(text===undefined||text===null||text==="")fail("unavailable","The selected store flag is unavailable; no fallback is created.");
  const binding={worldId:context.worldId,namespaceId:choice.namespaceId,storageUserUuid:storage.uuid},store=decodeUserStore(text,binding),users=new Map([[context.controller.id,context.controller],[storageRow.id,storageRow]]),actors=[];
  for(const entry of entryRows(store)){
    const id=entry.actorUuid.slice(6),actor=game.actors.get(id);if(!actor)fail("unavailable","A selected store Actor is unavailable.",entry.actorUuid);
    if(!canonical(actor,"Actor",id,game.actors))fail("document","A selected Actor is not the canonical world identity.",entry.actorUuid);
    if(actor.type!=="driver")fail("actor","Every selected store Actor must be a driver.",entry.actorUuid);
    actors.push({ref:actor,uuid:actor.uuid,type:actor.type,ownership:ownershipCopy(actor.ownership,game,users)});
  }
  const usedUsers=[...users.values()].sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0),signature=JSON.stringify({worldId:context.worldId,systemId:context.systemId,controller:context.controller.uuid,storage:storage.uuid,choice,actors:actors.map(({uuid,type,ownership})=>({uuid,type,ownership})),users:usedUsers.map(({id,uuid,role,isGM})=>({id,uuid,role,isGM}))});
  const selection=Object.freeze({worldId:context.worldId,namespaceId:choice.namespaceId,controllerUserUuid:context.controller.uuid,storageUserUuid:storage.uuid,sourceText:text,store,current:viewUserStore(store,binding)});
  return {selection,snapshot:{choice,game,socket:context.socket,controller:context.controller.ref,storage,actors,users:usedUsers,text,signature}};
}
function equalDependencies(a,b) {
  return a.game===b.game&&a.socket===b.socket&&a.controller===b.controller&&a.storage===b.storage&&a.signature===b.signature&&a.actors.length===b.actors.length&&a.actors.every((row,i)=>row.ref===b.actors[i].ref)&&a.users.length===b.users.length&&a.users.every((row,i)=>row.ref===b.users[i].ref);
}
return Object.freeze({capture,equalDependencies});
}
