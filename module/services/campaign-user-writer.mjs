// SPDX-License-Identifier: GPL-3.0-only
// Unregistered local adapter. Administrative origin/single producer are caller obligations.
import {selectPausedUserStore,assertUserStoreSelectionCurrent,advanceUserStoreSelection} from "./campaign-user-selection.mjs";
import {prepareUserStoreMechanic,commitUserStoreMechanic,encodeUserStore} from "../data-models/campaign-user-store.mjs";
import {LocalWriteDrain} from "./local-write-drain.mjs";
export const USER_WRITER_SESSION_LIMIT=16;
const registries=new WeakMap(),associations=new WeakMap(),FLAG_PATH="flags.ballistic-asphalt.campaignUserStoreCandidate";
export class UserStoreWriterRejection extends Error {
  constructor(code,message){super(message);this.code=code;}
}
const fail=(code,message)=>{throw new UserStoreWriterRejection(code,message);};
export function createPausedUserStoreWriter(selected) {
  // Retrieving a genuine associated handle never refreshes its expected state.
  const associated=associations.get(selected);if(associated)return associated;
  assertUserStoreSelectionCurrent(selected);
  const game=globalThis.game;
  let registry=registries.get(game);if(!registry){registry=new Map();registries.set(game,registry);}
  const retained=registry.get(selected.storageUserUuid);
  if(retained){
    if(retained.worldId!==selected.worldId||retained.namespaceId!==selected.namespaceId)fail("user-writer-alias","The physical User flag already belongs to another local session scope.");
    associations.set(selected,retained.session);return retained.session;
  }
  if(registry.size>=USER_WRITER_SESSION_LIMIT)fail("user-writer-capacity","The local session registry is full; retained sessions cannot be reset.");
  const choice=Object.freeze({storageUserUuid:selected.storageUserUuid,namespaceId:selected.namespaceId}),drain=new LocalWriteDrain();
  let selection=selected,busy=false,sequence=0;
  const fresh=()=>{try{return assertUserStoreSelectionCurrent(selection);}catch(error){drain.drain();throw error;}};
  const result=(transition,current)=>Object.freeze({disposition:transition.disposition,plan:transition.plan,selection:current});
  async function operate(operation,transition) {
    if(drain.snapshot().admission!=="open")fail("user-writer-closed","Local write admission is closed; inspect before reconciliation.");
    if(busy)fail("user-writer-busy","A local operation is already in flight.");
    busy=true;
    try{
      // Derivation admits/copies every caller field synchronously, before await.
      const context={worldId:selection.worldId,namespaceId:selection.namespaceId,storageUserUuid:selection.storageUserUuid};
      const next=transition(selection.store,operation,context),text=encodeUserStore(next.store,context);
      fresh();
      if(text===selection.sourceText)return result(next,selection);
      const user=game.users.get(selection.storageUserUuid.slice(5));
      fresh();
      const pending=drain.run(`write-${sequence+1}`,async()=>{
        const updated=await user.update({[FLAG_PATH]:text});
        if(updated!==user)fail("user-writer-result","Native completion did not return the exact selected User reference.");
        const advanced=advanceUserStoreSelection(selection,text);
        selection=advanced;associations.set(advanced,session);return result(next,advanced);
      });
      // run throws synchronously only before registration; such refusal is not uncertainty.
      sequence++;
      return await pending;
    }finally{busy=false;}
  }
  const session=Object.freeze({
    prepare:operation=>operate(operation,prepareUserStoreMechanic),
    commit:operation=>operate(operation,commitUserStoreMechanic),
    inspect:()=>selectPausedUserStore(choice),
    snapshot:()=>drain.snapshot(),
    drain:()=>drain.drain()
  });
  registry.set(selected.storageUserUuid,{worldId:selected.worldId,namespaceId:selected.namespaceId,session});associations.set(selected,session);return session;
}
