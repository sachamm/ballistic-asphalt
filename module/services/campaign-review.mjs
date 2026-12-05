// SPDX-License-Identifier: GPL-3.0-only
// Read-only inspection of public declared data. No producer selection or adoption.
import {decodeUserStore,viewUserStore} from "../data-models/campaign-user-store.mjs";
export const CAMPAIGN_RAW_PREVIEW_LIMIT=4096;
const ID="ballistic-asphalt",FLAGS=Object.freeze({settlement:"campaignUserStoreCandidate",commands:"campaignCommandStoreCandidate"});
export class CampaignReviewRejection extends Error {
  constructor(code,message,field=null){super(message);this.code=code;this.field=field;}
}
const fail=(code,message,field=null)=>{throw new CampaignReviewRejection(code,message,field);};
const identifier=v=>typeof v==="string"&&/^[A-Za-z0-9]{16}$/.test(v);
const canonical=(doc,kind,collection)=>Boolean(doc&&identifier(doc.id)&&doc.uuid===`${kind}.${doc.id}`&&doc.documentName===kind&&collection.get(doc.id)===doc&&(doc.parent===undefined||doc.parent===null)&&(doc.pack===undefined||doc.pack===null));
const gm=(user,game)=>canonical(user,"User",game.users)&&[3,4].includes(user.role)&&user.isGM===true;
export function assertCampaignReviewContext() {
  const game=globalThis.game;
  if(game?.ready!==true||game.system?.id!==ID||typeof game.world?.id!=="string"||!/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(game.world.id)||game.socket?.connected!==true||typeof game.users?.get!=="function"||typeof game.actors?.get!=="function")fail("review-context","Reconnect to the loaded Ballistic Asphalt world to review its records.");
  if(!gm(game.user,game))fail("review-controller","Campaign record review requires the current GM account.");
  return game;
}
function choiceCopy(value) {
  const names=["storageUserUuid","namespaceId"];
  if(value===null||typeof value!=="object"||![Object.prototype,null].includes(Object.getPrototypeOf(value)))fail("review-choice","Choose a storage account and enter the declared namespace.");
  const keys=Reflect.ownKeys(value),out={};if(keys.length!==2||keys.some(k=>typeof k!=="string"||!names.includes(k)))fail("review-choice","Choose only a storage account and declared namespace.");
  for(const name of names){const d=Object.getOwnPropertyDescriptor(value,name);if(!d?.enumerable||!Object.hasOwn(d,"value"))fail("review-choice","Review choices require ordinary saved values.");out[name]=d.value;}
  if(typeof out.storageUserUuid!=="string"||!/^User\.[A-Za-z0-9]{16}$/.test(out.storageUserUuid))fail("review-choice","Choose a storage account.","storageUserUuid");
  if(typeof out.namespaceId!=="string"||!/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(out.namespaceId))fail("review-choice","Enter a namespace of 1 to 64 letters, numbers, underscores or hyphens, beginning with a letter or number.","namespaceId");
  return Object.freeze(out);
}
export function campaignReviewChoices() {
  const game=assertCampaignReviewContext();
  return Object.freeze([...game.users].map(row=>Array.isArray(row)?row[1]:row).filter(user=>gm(user,game)).map(user=>Object.freeze({uuid:user.uuid,label:`${typeof user.name==="string"?user.name:user.id} (${user.id})`})).sort((a,b)=>a.uuid<b.uuid?-1:a.uuid>b.uuid?1:0));
}
export function rawView(text,storageId,prefix="campaign-review") {
  let preview=text.slice(0,CAMPAIGN_RAW_PREVIEW_LIMIT);
  if(preview.length<text.length&&/[\uD800-\uDBFF]$/.test(preview)&&/^[\uDC00-\uDFFF]/.test(text.slice(preview.length)))preview=preview.slice(0,-1);
  const json=!text.isWellFormed();
  return {rawText:text,rawPreview:preview,truncated:preview.length<text.length,download:Object.freeze({text:json?JSON.stringify(text):text,mime:json?"application/json":"text/plain;charset=utf-8",filename:`${prefix}-${storageId}.${json?"json":"txt"}`,format:json?"json-string":"utf8-text"})};
}
// Internal captured source only: no authority token or sender authentication.
export function captureCampaignReviewSource(declaredChoice,recordKind) {
  if(typeof recordKind!=="string"||!Object.hasOwn(FLAGS,recordKind))fail("review-choice","Choose a supported record kind.","recordKind");
  const game=assertCampaignReviewContext(),choice=choiceCopy(declaredChoice),user=game.users.get(choice.storageUserUuid.slice(5));
  if(!gm(user,game))fail("review-storage","The chosen storage account is unavailable or is no longer a GM.","storageUserUuid");
  const controller=game.user,base={worldId:game.world.id,...choice,rawText:null,rawPreview:null,truncated:false,download:null,entries:Object.freeze([])};
  let raw;try{raw=user.getFlag(ID,FLAGS[recordKind]);}catch{fail("review-unavailable","The saved record could not be read. Its stored value has not been changed.");}
  return Object.freeze({game,controller,choice,user,base,raw});
}
// Captured display projection, not ownership or request admission.
export function projectCampaignReviewStore(store,game,context){
  const current=viewUserStore(store,context);
  const entries=Object.freeze(current.entries.map((entry,i)=>{
    const actor=game.actors.get(entry.actorUuid.slice(6)),relationship=!actor?"missing":!canonical(actor,"Actor",game.actors)?"unavailable":actor.type!=="driver"?"nondriver":"driver",saved=store.entries[i].settlement;
    return Object.freeze({...entry,name:typeof actor?.name==="string"?actor.name:entry.actorUuid,relationship,pending:saved.pending,receipts:saved.receipts});
  }));return Object.freeze({current,entries});
}
export function readCampaignReview(declaredChoice) {
  const {game,choice,user,base,raw}=captureCampaignReviewSource(declaredChoice,"settlement");
  if(raw===undefined)return Object.freeze({...base,status:"missing",message:"This account has no declared campaign record. No record was created."});
  if(typeof raw!=="string")return Object.freeze({...base,status:"nontext",message:"The saved value is not text. It remains unchanged and cannot be downloaded from this screen."});
  const captured={...base,...rawView(raw,user.id)};let store;
  try{store=decodeUserStore(raw,{worldId:game.world.id,...choice});}
  catch(error){return Object.freeze({...captured,status:"unsupported",message:`This saved text needs review. ${error.message}`});}
  const {entries}=projectCampaignReviewStore(store,game,{worldId:game.world.id,...choice});
  return Object.freeze({...captured,status:"supported",message:`Reviewed ${entries.length} declared character record${entries.length===1?"":"s"}.`,revision:store.revision,informationMode:store.informationMode,recordStatus:store.status,entries});
}
