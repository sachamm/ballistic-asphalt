// SPDX-License-Identifier: GPL-3.0-only
import assert from "node:assert/strict";
import test from "node:test";
import {ACTION_REPORT_STATUSES,ACTION_STATUS_LABELS,actionFeedbackText,actionReportView,actionStatusLabel} from "../module/sheets/action-feedback.mjs";

const request={action:"attack",actorUuid:"Actor.car",authorId:"owner",messageId:"report"};
function report() {
  return {id:"report",author:{id:"owner"},visible:true,isContentVisible:true,
    command:{version:1,actorUuid:"Actor.car",action:"attack"},status:"pending",
    getFlag(scope,key){assert.equal(scope,"ballistic-asphalt");return this[key];},
    get content(){throw new Error("Never copy report content into local feedback");}};
}

test("local action feedback distinguishes creation uncertainty, partial effects, neutral statuses and phase timing",()=>{
  assert.match(actionFeedbackText(null),/Existing reports remain in Chat/);
  assert.match(actionFeedbackText({...request,stage:"saving"}),/before sending/);
  assert.match(actionFeedbackText({...request,stage:"submitting"}),/not yet confirmed/);
  assert.match(actionFeedbackText({...request,stage:"not-sent",error:"Choose a target."}),/not sent.*Choose a target.*may already have been saved/);
  for(const stage of ["unconfirmed","outcome-unknown"]) {
    const text=actionFeedbackText({...request,stage,error:"private server details"});
    assert.match(text,/Unconfirmed — check Chat/);
    assert.match(text,/could not be confirmed/);
    assert.doesNotMatch(text,/private server details/);
  }
  const partial=actionFeedbackText({...request,action:"workshopSave",stage:"partial",error:"private server details"});
  assert.match(partial,/Last request: Save Workshop changes\./);
  assert.match(partial,/Recovery required/);
  assert.doesNotMatch(partial,/private server details/);
  for(const stage of ["failed","blocked"])assert.match(actionFeedbackText({...request,stage}),/Some changes may have been saved/);
  for(const action of ["attack","personalAttack"])assert.match(actionFeedbackText({...request,action,stage:"complete"}),/Any queued attack damage takes effect at phase end/);
  assert.doesNotMatch(actionFeedbackText({...request,action:"move",stage:"complete"}),/attack damage/);
  const unsupported=actionFeedbackText({...request,stage:"unsupported"});
  assert.match(unsupported,/Unsupported report status/);
  assert.doesNotMatch(unsupported,/Unsupported rules/);
  const unavailable=actionFeedbackText({...request,stage:"unavailable"});
  assert.match(unavailable,/Report unavailable — check Chat/);
  assert.doesNotMatch(unavailable,/No active GM/);
  assert.equal(actionStatusLabel("partial"),"Recovery required");
  assert.equal(actionStatusLabel("unsupported"),"Unsupported report status");
  assert.equal(actionStatusLabel("unavailable"),"Report unavailable — check Chat");
  assert.equal(actionStatusLabel("outcome-unknown"),ACTION_STATUS_LABELS.unconfirmed);
  assert.equal(actionStatusLabel("something-else"),"Report unavailable — check Chat");
  for(const protoKey of ["toString","constructor","__proto__","valueOf",null,undefined]) {
    assert.equal(actionStatusLabel(protoKey),ACTION_STATUS_LABELS.unavailable);
  }
});

test("only supported actual report statuses produce tracked status without reading rich content",()=>{
  const message=report();
  assert.deepEqual(ACTION_REPORT_STATUSES,["pending","running","complete","partial","failed","blocked"]);
  for(const status of ["pending","running","complete","partial","failed","blocked"]){message.status=status;assert.deepEqual(actionReportView(message,request),{status,canOpen:true});}
  for(const status of [undefined,null,"success",2]){message.status=status;assert.deepEqual(actionReportView(message,request),{status:"unsupported",canOpen:true});}
  assert.deepEqual(actionReportView(null,request),{status:"unavailable",canOpen:false});
  assert.deepEqual(actionReportView(message,null),{status:"unavailable",canOpen:false});
});

for(const [name,change] of [
  ["different message",m=>m.id="older"],
  ["different author",m=>m.author.id="other"],
  ["different record",m=>m.command.actorUuid="Actor.other"],
  ["different action",m=>m.command.action="move"],
  ["unsupported version",m=>m.command.version=2],
  ["missing command",m=>m.command=null],
  ["invisible message",m=>m.visible=false],
  ["hidden content",m=>m.isContentVisible=false]
])test(`local report feedback refuses ${name}`,()=>{
  const message=report();change(message);message.status="complete";
  assert.deepEqual(actionReportView(message,request),{status:"unavailable",canOpen:false});
});
