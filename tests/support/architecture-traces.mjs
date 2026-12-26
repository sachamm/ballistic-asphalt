// SPDX-License-Identifier: GPL-3.0-only
// Ordered transcripts of the two-car duel through the real command adapter
// (`execute`), for #33 and #95: every lookup, permission check, roll and write
// of a command, and the saved stores after a JSON round trip.
import {driver,vehicle,token,gun,command,scene,saved,setSaved,documents,gm,resetGameplay} from "./gameplay-fixture.mjs";
import {capture,worldSnapshot} from "./architecture-capture.mjs";
import {execute,phaseKey} from "../../module/services/gameplay.mjs";

export async function duel({speed=0}={}) {
  const p=driver("Pilot A"),q=driver("Pilot B"),a=vehicle("A",p),b=vehicle("B",q);
  game.actors.push(p,q,a,b);a.system.speed=speed;
  const ga=await gun(a),gb=await gun(b),ta=token(a,0,400,0),tb=token(b,0,0,180);
  canvas.scene=scene;await command("start");return {p,q,a,b,ga,gb,ta,tb};
}
// Logs the method calls the adapter reads through. Direct field reads and
// collection iteration are not method calls and are not logged.
function observeReads(events) {
  const restore=[];
  function observe(object,method,target,parameters=()=>({})) {
    const original=object[method];
    restore.push(()=>{object[method]=original;});
    object[method]=function(...args) {
      events.push({type:"read",method,target,...parameters(...args)});
      return original.apply(this,args);
    };
  }
  observe(globalThis,"fromUuid","documents",uuid=>({uuid}));
  observe(foundry.utils,"fromUuidSync","documents",uuid=>({uuid}));
  observe(game.settings,"get","settings",(scope,key)=>({key}));
  observe(game.actors,"get","actors",id=>({id}));
  observe(scene.tokens,"get","tokens",id=>({id}));
  for(const doc of new Set(documents.values())) {
    observe(doc,"testUserPermission",doc.uuid,(user,level)=>({user:user.id,level}));
    observe(doc,"toObject",doc.uuid);
    if(doc.items)observe(doc.items,"get",`${doc.uuid}.items`,id=>({id}));
  }
  return ()=>{for(const undo of restore.reverse())undo();};
}
async function step(request,interrupt) {
  const events=[],restore=observeReads(events),entry={...request,events};
  try {
    entry.result=(await capture(request.action,()=>execute(request,gm),{events,interrupt})).plan.result;
  } catch(error) {
    entry.error=error.message;
  } finally {
    restore();
  }
  // Round-trip every saved store through JSON before the next command or
  // retry, as a reload would. Document identities are kept.
  const state=worldSnapshot();
  setSaved(state.Encounter);
  for(const doc of new Set(documents.values()))Object.assign(doc,state[doc.uuid]);
  return {...entry,reloaded:worldSnapshot()};
}

export const cases=["move","invalid","declaration","mutualFire","miss","tokenFailure","lostReply"];
// `interrupt(target,patch)` runs before the case's own fault, which still
// applies to any write it returns nothing for. It may return "failed", "lost"
// or "cancelled" (see capture), or alter the patch to model a faulty writer.
export async function adapterTrace(kind,{interrupt}={}) {
  if(!cases.includes(kind))throw new Error("Unknown adapter trace");
  resetGameplay();
  const moving=["move","invalid","tokenFailure"].includes(kind);
  const f=await duel({speed:moving?10:0});
  const names={pilotA:f.p.uuid,pilotB:f.q.uuid,carA:f.a.uuid,carB:f.b.uuid,gunA:f.ga.uuid,gunB:f.gb.uuid,counterA:f.ta.uuid,counterB:f.tb.uuid,encounter:"Encounter"};
  const context={
    requester:gm.id,resolver:game.users.activeGM.id,names,
    scene:{id:scene.id,grid:scene.grid,regions:scene.regions.length,drawings:scene.drawings.length,levels:[...scene.levels.keys()]},
    tokens:scene.tokens.map(counter=>({uuid:counter.uuid,actorUuid:counter.actor.uuid,source:counter.toObject()})),
    actors:game.actors.map(actor=>({uuid:actor.uuid,name:actor.name,type:actor.type,items:actor.items.map(item=>({uuid:item.uuid,name:item.name,type:item.type}))}))
  };
  const initial=worldSnapshot(),steps=[];
  async function run(action,actor,payload={},fault) {
    steps.push(await step({action,actorUuid:actor?.uuid,payload:{phase:phaseKey(saved),...payload}},(target,patch)=>interrupt?.(target,patch)??fault?.(target,patch)));
  }
  const BaseRoll=Roll;
  try {
    if(moving) {
      const payload={tokenUuid:f.ta.uuid,kind:"straight",distance:kind==="invalid"?2:1};
      await run("move",f.a,payload,target=>kind==="tokenFailure"&&target===f.ta.uuid?"failed":undefined);
      if(kind==="tokenFailure")await run("move",f.a,payload);
    } else {
      // The fixture's dice all show 3. The miss needs a to-hit roll of 1 and 1.
      if(kind==="miss")globalThis.Roll=class extends BaseRoll {
        async evaluate() {
          await super.evaluate();
          if(this.formula==="2d6"){this.total=2;this.dice=[{results:[{result:1,active:true},{result:1,active:true}]}];}
          return this;
        }
      };
      await run("attack",f.a,{tokenUuid:f.ta.uuid,targetUuid:f.tb.uuid,itemId:f.ga.id,side:"front",person:f.p.id,modifier:kind==="miss"?20:1});
      if(kind==="mutualFire"||kind==="lostReply") {
        await run("attack",f.b,{tokenUuid:f.tb.uuid,targetUuid:f.ta.uuid,itemId:f.gb.id,side:"front",person:f.q.id,modifier:1});
        await run("next",null,{},(target,patch)=>kind==="lostReply"&&target===f.b.uuid&&Object.hasOwn(patch,"system.armor.front.value")?"lost":undefined);
        if(kind==="lostReply")await run("next");
      }
    }
    return JSON.parse(JSON.stringify({version:2,kind,context,initial,steps}));
  } finally {
    globalThis.Roll=BaseRoll;
  }
}
