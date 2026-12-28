// SPDX-License-Identifier: GPL-3.0-only
// Sends a vehicle owner's action the way the live game does: the sheet's own handler, or the Tactical Bar's request for
// speed, movement and crashes, then its request card, the createChatMessage hook and the GM's resolver. Import it after the gameplay fixture is reset.
import {registerGameplay,requestAction,encounter,phaseKey} from "../../module/services/gameplay.mjs";
import {movementInputPayload} from "../../module/sheets/movement-inputs.mjs";
import {resetGameplay,scene,hooks,owner,saveAsFoundry,expandKeys} from "./gameplay-fixture.mjs";

class BaseSheet {
  constructor(){this.rendered=true;this.isEditable=true;this.form={};}
  async submit(){}
}
resetGameplay();
foundry.applications={api:{HandlebarsApplicationMixin:Base=>Base},sheets:{ActorSheetV2:BaseSheet,ItemSheetV2:BaseSheet}};
const {BallisticActorSheet}=await import("../../module/sheets/record-sheet.mjs");

// What the bar sends for the actions the sheet no longer has.
const BAR={speed:values=>({speed:values.speed}),move:({maneuver,...values})=>movementInputPayload(maneuver,values),crash:()=>({})};

// The owner presses a button on the sheet or the bar. Only what a browser supplies is
// stubbed: input values, the submitted form and the canvas selection.
export async function press(car,button,values={},{target=null,event=null,element=null}={}) {
  registerGameplay();
  const gm=game.user,cards=[];
  const input=value=>({value:String(value),validity:{valid:true,badInput:false},matches:()=>false,addEventListener(){},removeAttribute(){},setAttribute(){}});
  const sheet=new BallisticActorSheet();sheet.document=car;
  sheet.element={querySelector:selector=>{const key=/^\[data-input="(.+)"\]$/.exec(selector)?.[1];return key in values?input(values[key]):null;},querySelectorAll:()=>[]};
  const counter=scene.tokens.find(entry=>entry.actor===car);
  sheet._requireSourceCounter=()=>counter.uuid;sheet._tokenUuid=()=>counter.uuid;
  const aimed=target&&{document:target,actor:target.actor,isVisible:true},chosen=aimed?[aimed]:[];chosen.first=()=>chosen[0];
  sheet._sceneTargetState=()=>({ready:true,sceneId:scene.id,tokens:chosen,targeted:chosen,isGM:false});
  for(const method of ["_refreshActionFeedback","_refreshAttackErrors","_rememberControls","_rememberRecordDrafts"])sheet[method]=()=>{};
  sheet._permittedRecordNames=()=>new Set();
  let done;const settled=new Promise(resolve=>{done=resolve;});
  globalThis.ChatMessage={create:async data=>{
    const card={id:`card${cards.length+1}`,flags:structuredClone(expandKeys(data.flags)),content:data.content,
      getFlag(scope,key){return this.flags[scope]?.[key];},
      async update(patch){saveAsFoundry(this,patch);if(["complete","failed","blocked"].includes(this.getFlag("ballistic-asphalt","status")))done();return this;}};
    cards.push(card);
    // The card is created on the owner's client and resolved on the GM's.
    game.user=gm;hooks.createChatMessage(card,{},owner.id);return card;
  }};
  game.user=Object.assign(Object.create(owner),{targets:chosen});
  const errors=[],report=globalThis.ui;globalThis.ui={notifications:{error:message=>errors.push(message),warn(){},info(){}}};
  try{
    if(BAR[button])await requestAction(button,car.uuid,{...BAR[button](values),tokenUuid:counter.uuid,phase:phaseKey(encounter())});
    else await BallisticActorSheet.DEFAULT_OPTIONS.actions[button].call(sheet,event,element);
    if(!cards.length)throw new Error(`${button} sent no request: ${sheet._lastActionRequest?.error??errors.join("; ")}`);
    await settled;
  }finally{game.user=gm;globalThis.ui=report;}
  return {status:cards[0].getFlag("ballistic-asphalt","status"),text:cards[0].content,command:cards[0].getFlag("ballistic-asphalt","command")};
}
