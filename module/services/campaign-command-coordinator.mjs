// SPDX-License-Identifier: GPL-3.0-only
// Unregistered local composition only. Trusted hook provenance, administrative
// origin and exclusion of other writers remain the caller's responsibilities.
import {createPausedCommandStoreWriter,assertCommandStoreWriterSelectionCurrent} from "./campaign-command-writer.mjs";
import {assertCommandStoreSelectionCurrent} from "./campaign-command-selection.mjs";
import {admitPausedCampaignRequest} from "./campaign-request-admission.mjs";
const coordinators=new WeakMap();
export class CampaignCommandCoordinatorRejection extends Error {
  constructor(code,message){super(message);this.code=code;}
}
const fail=(code,message)=>{throw new CampaignCommandCoordinatorRejection(code,message);};
export function createPausedCampaignCommandCoordinator(selected){
  // The writer retains known opaque aliases and validates new selections. Keying
  // by its physical session preserves one busy/closed wrapper across aliases.
  const writer=createPausedCommandStoreWriter(selected),existing=coordinators.get(writer);
  if(existing)return existing;
  assertCommandStoreWriterSelectionCurrent(writer,selected);
  let selection=selected,busy=false,closed=false,inFlight,drained;
  const isClosed=()=>closed||writer.snapshot().admission!=="open";
  const snapshot=()=>Object.freeze({version:1,admission:isClosed()?"closed":"open",busy,writer:writer.snapshot()});
  function drain(){
    closed=true;
    // Invoke the writer closure synchronously, then join the complete resolve
    // lifetime (including admission hashing), not only native write callbacks.
    if(!drained)drained=Promise.all([writer.drain(),inFlight]).then(snapshot);
    return drained;
  }
  async function resolve(request,hookUserId){
    if(isClosed())fail("campaign-coordinator-closed","Local command admission is closed; inspect before reconciliation.");
    if(busy)fail("campaign-coordinator-busy","A complete campaign request is already in flight.");
    busy=true;let finish,prepared=false;
    // Register before invoking admission: even a reentrant crypto implementation
    // can close and retain drain without observing an unregistered operation.
    inFlight=new Promise(done=>{finish=done;});
    try{
      assertCommandStoreSelectionCurrent(selection);
      const admission=await admitPausedCampaignRequest(selection,request,hookUserId);
      if(isClosed())fail("campaign-coordinator-closed","Local admission closed before preparing the request.");
      const pending=await writer.prepareEligible(admission);
      selection=pending.selection;prepared=true;
      if(isClosed())fail("campaign-coordinator-closed","Local admission closed after preparation; inspect retained data.");
      const result=await writer.commitEligible(pending.admission);
      selection=result.selection;
      // An already-started native commit can verify while drain waits. Its
      // confirmed result does not reopen this coordinator's admission.
      return result;
    }catch(error){
      let close=prepared||writer.snapshot().admission!=="open";
      if(!close)try{assertCommandStoreSelectionCurrent(selection);}catch{close=true;}
      if(close)drain();
      // Keep even falsy rejection values; a freshness check must not mask them.
      throw error;
    }finally{busy=false;inFlight=undefined;finish();}
  }
  const coordinator=Object.freeze({resolve,snapshot,drain});
  coordinators.set(writer,coordinator);return coordinator;
}
