// SPDX-License-Identifier: GPL-3.0-only
// Explicit candidate attachment only; never imported by normal startup. Native
// hook provenance assumes trusted core dispatch in the supported resolver client.
import {createPausedCampaignCommandCoordinator} from "./campaign-command-coordinator.mjs";
import {assertCommandStoreSelectionCurrent} from "./campaign-command-selection.mjs";
export const CAMPAIGN_BRIDGE_REQUEST_FLAG="campaignCommandRequestCandidate";
export const CAMPAIGN_BRIDGE_LIMITS=Object.freeze({attempts:1024,diagnosticCodeLength:64});
const ID="ballistic-asphalt",EVENT="createChatMessage",bridges=new WeakMap();
const diagnosticCodes=new Set([
  "campaign-request-data","campaign-request-version","campaign-request-identity","campaign-request-number","campaign-request-text","campaign-request-canonical","campaign-request-reuse",
  "request-admission-subject","request-admission-scope","request-admission-permission","request-admission-stale","request-admission-token",
  "campaign-coordinator-busy","campaign-coordinator-closed","command-writer-result","command-writer-selection","command-writer-closed","command-selection-stale","command-store-digest"
]);
export class CampaignCommandBridgeRejection extends Error {
  constructor(code,message){super(message);this.code=code;}
}
const fail=(code,message)=>{throw new CampaignCommandBridgeRejection(code,message);};
function diagnosticCode(error){
  try{const d=Object.getOwnPropertyDescriptor(error,"code"),code=d&&Object.hasOwn(d,"value")?d.value:null;return typeof code==="string"&&/^[a-z][a-z0-9-]{0,63}$/.test(code)&&diagnosticCodes.has(code)?code:null;}catch{return null;}
}
export function attachPausedCampaignCommandBridge(selected){
  const coordinator=createPausedCampaignCommandCoordinator(selected),retained=bridges.get(coordinator);
  if(retained){retained.observe();return retained.bridge;}
  assertCommandStoreSelectionCurrent(selected);
  if(coordinator.snapshot().admission!=="open")fail("campaign-bridge-closed","A closed coordinator cannot attach a new bridge.");
  const game=globalThis.game,hooks=globalThis.Hooks,on=hooks?.on,off=hooks?.off;
  if(typeof on!=="function"||typeof off!=="function")fail("campaign-bridge-hooks","Native hook registration and teardown are required.");
  let closed=false,attached=false,hookId,attempts=0,settled=0,refused=0,capacityReached=false,lastCompleted=null,drained;
  const pending=new Set();
  const snapshot=()=>Object.freeze({version:1,admission:closed||coordinator.snapshot().admission!=="open"?"closed":"open",attached,attempts,pending:pending.size,settled,refused,capacityReached,lastCompleted,coordinator:coordinator.snapshot()});
  function drain(){
    closed=true;
    if(!drained){
      // Publish before calling teardown: even Hooks.off can reenter drain.
      let resolveDrain,rejectDrain;
      drained=new Promise((resolve,reject)=>{resolveDrain=resolve;rejectDrain=reject;});
      drained.catch(()=>{});
      let detachFailed=false,detachError;
      try{if(attached){off.call(hooks,EVENT,hookId);attached=false;}}catch(error){detachFailed=true;detachError=error;}
      Promise.all([coordinator.drain(),...pending]).then(()=>{if(detachFailed)throw detachError;return snapshot();}).then(resolveDrain,rejectDrain);
      // Native hook dispatch does not await jobs or automatic teardown. Preserve
      // the rejecting promise for an explicit caller while handling it locally.
    }
    return drained;
  }
  function observe(){
    if(globalThis.game!==game||coordinator.snapshot().admission!=="open")drain();
    return !closed;
  }
  function receive(message,options,userId){
    if(!observe())return;
    const id=message?.id;
    if(typeof id!=="string"||!/^[A-Za-z0-9]{16}$/.test(id)||message.documentName!=="ChatMessage"||message.uuid!==`ChatMessage.${id}`||game.messages?.get(id)!==message||!(message.parent===null||message.parent===undefined)||!(message.pack===null||message.pack===undefined)||typeof message.getFlag!=="function")return;
    const request=message.getFlag(ID,CAMPAIGN_BRIDGE_REQUEST_FLAG);
    if(request===undefined)return;
    if(attempts===CAMPAIGN_BRIDGE_LIMITS.attempts){capacityReached=true;drain();return;}
    attempts++;let finish;
    const lifetime=new Promise(done=>{finish=done;});pending.add(lifetime);
    // Invoke immediately after registration. Deferring this call to a promise
    // callback would let message data change before strict request copying.
    return (async()=>{
      let outcome;
      try{
        await coordinator.resolve(request,userId);
        outcome=Object.freeze({messageUuid:`ChatMessage.${id}`,disposition:"settled",code:null,failureType:null});
      }catch(error){
        outcome=Object.freeze({messageUuid:`ChatMessage.${id}`,disposition:"refused",code:diagnosticCode(error),failureType:typeof error});
      }finally{
        if(coordinator.snapshot().admission!=="open")drain();
        // Reflection and teardown can reenter snapshot/drain. Keep this job
        // pending until those calls finish, then publish completion atomically.
        pending.delete(lifetime);if(outcome.disposition==="settled")settled++;else refused++;
        lastCompleted=outcome;finish();
      }
    })();
  }
  const bridge=Object.freeze({snapshot,drain});
  hookId=on.call(hooks,EVENT,receive);attached=true;
  bridges.set(coordinator,{bridge,observe});return bridge;
}
