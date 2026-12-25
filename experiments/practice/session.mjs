// SPDX-License-Identifier: GPL-3.0-only
// Inert public practice model. Only movement uses the actual alpha planner.
// The subsequent two receipts are scripted, with no rule or damage simulation.
import {planVehicleMove} from "../../module/rules/move-plan.mjs";
import {movementSchedule} from "../../module/rules/movement.mjs";

const speed=10,allowance=movementSchedule(speed)[0];
const directions={
  move:"Choose a distance and preview the path.",
  preview:"Check the path. Commit once or cancel to change it.",
  stale:"The other counter moved. Preview again before committing.",
  unknown:"Reply missing. Inspect the recorded result before continuing.",
  declare:"Both counters have finished moving. Load the two practice declarations.",
  queued:"Both declarations are queued. Select the GM test view to resolve them at phase end.",
  paused:"Resolution paused after one receipt. The GM must check the remaining step.",
  inspect:"Keep the first receipt. Confirm only the outstanding second step.",
  complete:"Both receipts are accounted for. Review the log or reset the drill."
};
const roles=["driver","gm","observer"];

export function practiceSession() {
  let role="driver",mode="guided",distance=1,stage="move",revision=0;
  let pose={x:2,y:4,rotation:0},otherX=4,spent=0,preview=null;
  let returnStage=null;
  const history=[];
  const actions=()=>{
    if(role==="observer")return [];
    if(["move","stale"].includes(stage))return ["preview"];
    if(stage==="preview")return ["cancel","change","commit","loseReply"];
    if(stage==="unknown")return ["lookup"];
    if(stage==="declare")return ["declare"];
    if(role!=="gm")return [];
    if(stage==="queued")return ["settle","interrupt"];
    if(stage==="paused")return ["inspect"];
    if(stage==="inspect")return ["back","confirm"];
    return [];
  };
  function view(){
    const observer=role==="observer";
    return structuredClone({
      role,mode,stage:observer?"watch":stage,revision,pose,otherX,
      speed:observer?null:speed,spent:observer?null:spent,allowance:observer?null:allowance,
      distance:observer?null:distance,preview:observer?null:preview?.move.preview??null,
      instruction:observer?"Read-only view. Follow public positions and phase progress.":
        stage==="queued" && role==="gm"?"Resolve the two queued declarations together or rehearse an interruption.":directions[stage],
      history:history.filter(row=>row.audience==="all" || !observer && (row.audience==="crew" || role==="gm")).map(row=>row.text),
      actions:actions(),phase:stage==="complete"?2:1
    });
  }
  function record(text,audience="all"){history.push({text,audience});}
  function clearDraft(){
    if(stage==="preview" || stage==="stale")stage="move";
    if(stage==="inspect")stage="paused";
    preview=null;
  }
  function finish(){
    record("Second receipt saved. Both declarations resolved.");
    stage="complete";
    revision++;
  }
  function send(action,value){
    if(action==="role" && roles.includes(value)){
      clearDraft();role=value;
      if(role==="observer")distance=allowance-spent;
    }else if(action==="mode" && ["guided","compact"].includes(value)){
      mode=value;
    }else if(action==="reconnect"){
      // Reopen a view against the same synthetic authority. Never replay a request.
      clearDraft();
    }else if(action==="distance" && role!=="observer" && ["move","stale","preview"].includes(stage)
      && [.25,.5,.75,1].includes(value) && value<=allowance-spent){
      clearDraft();distance=value;
    }else{
      if(!actions().includes(action))throw new Error("This action is no longer available. Inspect the current step.");
      switch(action){
        case "preview":{
          const move=planVehicleMove({speed,phase:1,stamp:0,body:"midsize",local:{spent,maneuvered:false},
            geometry:{length:1,width:.5,pose},positionProjection:{version:1,kind:"integer-pixel-position",scale:100,offsetX:25,offsetY:50},
            obstacles:[{name:"Slate",length:1,width:.5,pose:{x:otherX,y:1,rotation:180}}]}, {kind:"straight",distance});
          preview={revision,move};stage="preview";break;
        }
        case "cancel":clearDraft();break;
        case "change":
          otherX=otherX===4?3.5:4;
          revision++;preview=null;stage="stale";break;
        case "commit":
        case "loseReply":{
          if(preview.revision!==revision)throw new Error("The preview has expired.");
          pose=preview.move.preview;spent=preview.move.spent.spent;
          revision++;preview=null;
          record(`Ember moved north by ${distance}″. Total spent ${spent}″.`,"crew");
          distance=Math.min(distance,allowance-spent);
          stage=spent===allowance?"declare":"move";
          if(action==="loseReply"){returnStage=stage;stage="unknown";}
          break;
        }
        case "lookup":stage=returnStage;returnStage=null;break;
        case "declare":
          record("Two scripted declarations queued. Effects are due at phase end.");
          revision++;stage="queued";break;
        case "settle":
        case "interrupt":
          record("First receipt saved.","gm");revision++;
          if(action==="interrupt"){record("Phase paused for review.");stage="paused";}
          else finish();
          break;
        case "inspect":stage="inspect";break;
        case "back":stage="paused";break;
        case "confirm":finish();break;
      }
    }
    return view();
  }
  return {view,send};
}
