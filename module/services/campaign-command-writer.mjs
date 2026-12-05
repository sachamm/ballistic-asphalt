// SPDX-License-Identifier: GPL-3.0-only
// Unregistered local writer. Administrative origin/single producer are caller duties.
import {selectPausedCommandStore,assertCommandStoreSelectionCurrent,advanceCommandStoreSelection} from "./campaign-command-selection.mjs";
import {prepareCommandStoreMechanic,commitCommandStoreMechanic,encodeCommandStore} from "./campaign-command-store.mjs";
import {LocalWriteDrain} from "./local-write-drain.mjs";
export const COMMAND_WRITER_SESSION_LIMIT=16;
const registries=new WeakMap(),associations=new WeakMap(),FLAG_PATH="flags.ballistic-asphalt.campaignCommandStoreCandidate";
export class CommandStoreWriterRejection extends Error {
  constructor(code,message){super(message);this.code=code;}
}
const fail=(code,message)=>{throw new CommandStoreWriterRejection(code,message);};
export function createPausedCommandStoreWriter(selected){
  const associated=associations.get(selected);if(associated)return associated;
  assertCommandStoreSelectionCurrent(selected);
  const game=globalThis.game;
  let registry=registries.get(game);if(!registry){registry=new Map();registries.set(game,registry);}
  const retained=registry.get(selected.storageUserUuid);
  if(retained){
    if(retained.worldId!==selected.worldId||retained.namespaceId!==selected.namespaceId)fail("command-writer-alias","The physical User flag already belongs to another local session scope.");
    associations.set(selected,retained.session);return retained.session;
  }
  if(registry.size>=COMMAND_WRITER_SESSION_LIMIT)fail("command-writer-capacity","The local writer registry is full; retained sessions cannot be reset.");
  const choice=Object.freeze({storageUserUuid:selected.storageUserUuid,namespaceId:selected.namespaceId}),drain=new LocalWriteDrain();let selection=selected,busy=false,sequence=0;
  const fresh=()=>{try{return assertCommandStoreSelectionCurrent(selection);}catch(error){drain.drain();throw error;}};
  const result=(transition,current)=>Object.freeze({disposition:transition.disposition,plan:transition.plan,binding:transition.binding,digest:transition.digest,selection:current});
  async function operate(binding,transition){
    if(drain.snapshot().admission!=="open")fail("command-writer-closed","Local write admission is closed; inspect before reconciliation.");
    if(busy)fail("command-writer-busy","A local command-store operation is already in flight.");busy=true;
    try{
      const context={worldId:selection.worldId,namespaceId:selection.namespaceId,storageUserUuid:selection.storageUserUuid};
      // The transition admits/copies caller binding synchronously before yielding.
      const next=await transition(selection.store,binding,context),text=await encodeCommandStore(next.store,context);
      if(drain.snapshot().admission!=="open")fail("command-writer-closed","Local admission closed while verifying the candidate write.");
      fresh();if(text===selection.sourceText)return result(next,selection);
      const user=game.users.get(selection.storageUserUuid.slice(5));fresh();
      const pending=drain.run(`write-${sequence+1}`,async()=>{
        const updated=await user.update({[FLAG_PATH]:text});
        if(updated!==user)fail("command-writer-result","Native completion did not return the exact selected User reference.");
        const advanced=await advanceCommandStoreSelection(selection,text);selection=advanced;associations.set(advanced,session);return result(next,advanced);
      });
      sequence++;return await pending;
    }finally{busy=false;}
  }
  const session=Object.freeze({
    prepare:binding=>operate(binding,prepareCommandStoreMechanic),
    commit:binding=>operate(binding,(store,request,context)=>commitCommandStoreMechanic(store,request,store.store.revision,context)),
    inspect:()=>selectPausedCommandStore(choice),snapshot:()=>drain.snapshot(),drain:()=>drain.drain()
  });
  registry.set(selected.storageUserUuid,{worldId:selected.worldId,namespaceId:selected.namespaceId,session});associations.set(selected,session);return session;
}
