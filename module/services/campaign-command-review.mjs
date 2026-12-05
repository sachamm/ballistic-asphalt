// SPDX-License-Identifier: GPL-3.0-only
// Read-only captured inspection. No writer, adoption or request authentication.
import {readCampaignReview,captureCampaignReviewSource,projectCampaignReviewStore,rawView,assertCampaignReviewContext,CampaignReviewRejection} from "./campaign-review.mjs";
import {decodeCommandStoreData} from "../data-models/campaign-command-store.mjs";
import {admitCommandStore} from "./campaign-command-store.mjs";
export const CAMPAIGN_REVIEW_KINDS=Object.freeze([Object.freeze({id:"settlement",label:"Settlement record"}),Object.freeze({id:"commands",label:"Command history"})]);
const fail=(code,message,field=null)=>{throw new CampaignReviewRejection(code,message,field);};
function choiceCopy(value){
  const names=["recordKind","storageUserUuid","namespaceId"];
  if(value===null||typeof value!=="object"||![Object.prototype,null].includes(Object.getPrototypeOf(value)))fail("review-choice","Choose a record kind, storage account and namespace.");
  const keys=Reflect.ownKeys(value),out={};if(keys.length!==3||keys.some(k=>typeof k!=="string"||!names.includes(k)))fail("review-choice","Choose only record kind, storage account and namespace.");
  for(const name of names){const d=Object.getOwnPropertyDescriptor(value,name);if(!d?.enumerable||!Object.hasOwn(d,"value"))fail("review-choice","Review choices require own enumerable data.",name);out[name]=d.value;}
  if(typeof out.recordKind!=="string"||!CAMPAIGN_REVIEW_KINDS.some(k=>k.id===out.recordKind))fail("review-choice","Choose a record kind.","recordKind");return Object.freeze(out);
}
function assertCapturedAccess(source){
  const game=assertCampaignReviewContext();if(game!==source.game||game.world.id!==source.base.worldId||game.user!==source.controller)fail("review-context","The review context changed. Review again in the current world and GM account.");
}
function requesterName(id,game){
  const user=game.users.get(id);return user&&user.id===id&&user.uuid===`User.${id}`&&user.documentName==="User"&&(user.parent===undefined||user.parent===null)&&(user.pack===undefined||user.pack===null)&&typeof user.name==="string"?user.name:null;
}
async function readCommandReview(choice){
  const source=captureCampaignReviewSource(choice,"commands"),{game,user,base,raw}=source,finish=value=>{assertCapturedAccess(source);return Object.freeze(value);};
  if(raw===undefined)return finish({...base,status:"missing",message:"This account has no saved command history. No record was created."});
  if(typeof raw!=="string")return finish({...base,status:"nontext",message:"The saved value is not text. It remains unchanged and cannot be downloaded from this screen."});
  const captured={...base,...rawView(raw,user.id,"campaign-command-review")},context={worldId:base.worldId,...choice};let data;
  try{data=decodeCommandStoreData(raw,context);}catch(error){return finish({...captured,status:"unsupported",message:`This saved text needs review. ${error.message}`});}
  // Names/relationships describe the same captured review, not later live state.
  const {entries}=projectCampaignReviewStore(data.store,game,context),pending=new Set(data.store.entries.flatMap(e=>e.settlement.pending?[e.settlement.pending.intent.id]:[])),requests=Object.freeze(data.requests.map((row,i)=>Object.freeze({...row,number:i+1,requesterName:requesterName(row.binding.requesterId,game),pending:pending.has(row.binding.request.id)})));
  let verified=false;try{await admitCommandStore(data,context);verified=true;}catch{}
  assertCapturedAccess(source);
  if(!verified)return finish({...captured,status:"unsupported",message:"The saved request checks could not be completed. Keep this text for review."});
  return finish({...captured,status:"supported",message:`Reviewed ${entries.length} declared character record${entries.length===1?"":"s"} and ${requests.length} saved request${requests.length===1?"":"s"}.`,revision:data.store.revision,informationMode:data.store.informationMode,recordStatus:data.store.status,entries,requests});
}
export async function readCampaignRecordReview(declaredChoice){
  const input=choiceCopy(declaredChoice),choice={storageUserUuid:input.storageUserUuid,namespaceId:input.namespaceId},label=CAMPAIGN_REVIEW_KINDS.find(k=>k.id===input.recordKind).label;
  const review=input.recordKind==="settlement"?readCampaignReview(choice):await readCommandReview(choice);
  return Object.freeze({...review,recordKind:input.recordKind,recordLabel:label,message:`${label}: ${review.message}`});
}
