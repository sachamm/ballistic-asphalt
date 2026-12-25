// SPDX-License-Identifier: GPL-3.0-only
import {practiceSession} from "./session.mjs";
let session=practiceSession();
const byId=id=>document.getElementById(id);
const titles={move:"Move Ember",preview:"Review your path",stale:"Preview expired",unknown:"Check the last move",
  declare:"Ready to declare",queued:"Waiting for phase end",paused:"Recovery required",inspect:"Review the receipts",
  complete:"Drill complete",watch:"Watching the track"};
const labels={preview:"Preview movement",cancel:"Cancel preview",change:"Simulate a scene change",commit:"Commit movement",
  loseReply:"Commit with lost reply",lookup:"Inspect status",declare:"Load declarations",settle:"Resolve both",
  interrupt:"Interrupt after first receipt",inspect:"Inspect receipts",back:"Cancel review",confirm:"Confirm second receipt"};
const primary=["preview","commit","lookup","declare","settle","inspect","confirm"];
function paint(view,announce=false){
  const {stage,mode,role,pose,otherX,preview,history,actions}=view;
  const active=document.activeElement;
  const wasAction=byId("actions").contains(active);
  const visible=actions.includes("preview")||actions.includes("commit");
  byId("role").value=role;
  byId("mode").value=mode;
  byId("phase").textContent=`Turn 1 · Phase ${view.phase}`;
  byId("positions").textContent=`01 Ember at (${pose.x}, ${pose.y}), north. 02 Slate at (${otherX}, 1), south.`;
  byId("path").textContent=preview?`Preview north to (${preview.x}, ${preview.y}) · ${view.distance}″ · No known hazards.`:"Track coordinates in inches. North is up.";
  byId("ember").setAttribute("transform",`translate(${pose.x*100} ${pose.y*100})`);
  byId("slate").setAttribute("transform",`translate(${otherX*100} 100)`);
  byId("ghost").style.display=preview?"":"none";
  if(preview)byId("ghost").setAttribute("transform",`translate(${preview.x*100} ${preview.y*100})`);
  else byId("ghost").removeAttribute("transform");
  byId("step").textContent=`${role} view · Public practice`;
  byId("next").textContent=titles[stage];
  byId("explanation").textContent=view.instruction;
  byId("guidance").hidden=mode==="compact";
  byId("choice").hidden=!visible;
  const distance=byId("distance");
  if(visible){
    const remaining=view.allowance-view.spent;
    if(distance.dataset.remaining!==String(remaining)){
      distance.replaceChildren(...[1,.75,.5,.25].filter(d=>d<=remaining).map(d=>new Option(`${d}″ north`,String(d))));
      distance.dataset.remaining=String(remaining);
    }
    distance.value=String(view.distance);
  }else{
    distance.replaceChildren();
    delete distance.dataset.remaining;
  }
  byId("balance").textContent=role==="observer" || view.phase!==1?"":`Phase 1 · ${view.speed} mph · ${view.spent}″ of ${view.allowance}″ spent`;
  const summary=byId("summary");
  summary.hidden=!preview;
  summary.textContent=preview?byId("path").textContent:"";
  byId("actions").replaceChildren(...actions.map(action=>{
    const button=document.createElement("button");
    button.type="button";button.textContent=labels[action];button.dataset.action=action;
    if(primary.includes(action))button.className="primary";
    if(action==="commit" || action==="loseReply")button.setAttribute("aria-describedby","summary");
    return button;
  }));
  byId("entries").replaceChildren(...(history.length?history:["No public entries yet."]).map(text=>{
    const item=document.createElement("li");item.textContent=text;return item;
  }));
  const feedback=byId("feedback");
  feedback.classList.remove("error");
  if(role==="observer" || !announce)feedback.textContent="";
  else if(feedback.textContent!==view.instruction)feedback.textContent=view.instruction;
  if(wasAction || active===distance&&!visible)byId("next").focus();
}
function dispatch(action,value){
  try{
    const prior=session.view(),next=session.send(action,value);
    paint(next,action!=="mode" && (!["distance","reconnect"].includes(action) || prior.stage!==next.stage));
  }
  catch(error){byId("feedback").classList.add("error");byId("feedback").textContent=error.message;}
}
byId("actions").addEventListener("click",event=>{
  const action=event.target.dataset.action;
  if(action)dispatch(action);
});
for(const id of ["mode","role","distance"])byId(id).addEventListener("change",event=>dispatch(id,id==="distance"?Number(event.target.value):event.target.value));
byId("reconnect").addEventListener("click",()=>dispatch("reconnect"));
byId("reset").addEventListener("click",()=>{
  const {role,mode}=session.view();
  session=practiceSession();
  session.send("role",role);
  paint(session.send("mode",mode));
  byId("feedback").textContent="Drill reset.";
});
paint(session.view());
