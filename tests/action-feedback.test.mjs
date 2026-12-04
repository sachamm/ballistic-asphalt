// SPDX-License-Identifier: GPL-3.0-only
import assert from "node:assert/strict";
import test from "node:test";
import {actionReportView,actionFeedbackText} from "../module/sheets/action-feedback.mjs";

const request={action:"attack",actorUuid:"Actor.car",authorId:"owner",messageId:"report"};
function report() {
  return {id:"report",author:{id:"owner"},visible:true,isContentVisible:true,
    command:{version:1,actorUuid:"Actor.car",action:"attack"},status:"pending",
    getFlag(scope,key){assert.equal(scope,"ballistic-asphalt");return this[key];},
    get content(){throw new Error("Never copy report content into local feedback");}};
}

test("local action feedback distinguishes creation uncertainty, partial effects and phase timing",()=>{
  assert.match(actionFeedbackText(null),/Existing reports remain in Chat/);
  assert.match(actionFeedbackText({...request,stage:"saving"}),/before sending/);
  assert.match(actionFeedbackText({...request,stage:"submitting"}),/not yet confirmed/);
  assert.match(actionFeedbackText({...request,stage:"not-sent",error:"Choose a target."}),/not sent.*Choose a target.*may already have been saved/);
  assert.match(actionFeedbackText({...request,stage:"unconfirmed",error:"private server details"}),/could not be confirmed/);
  assert.doesNotMatch(actionFeedbackText({...request,stage:"unconfirmed",error:"private server details"}),/private server details/);
  for(const stage of ["failed","blocked"])assert.match(actionFeedbackText({...request,stage}),/Some changes may have been saved/);
  for(const action of ["attack","personalAttack"])assert.match(actionFeedbackText({...request,action,stage:"complete"}),/Any queued attack damage takes effect at phase end/);
  assert.doesNotMatch(actionFeedbackText({...request,action:"move",stage:"complete"}),/attack damage/);
});

test("only supported actual report statuses produce tracked status without reading rich content",()=>{
  const message=report();
  for(const status of ["pending","running","complete","failed","blocked"]){message.status=status;assert.deepEqual(actionReportView(message,request),{status,canOpen:true});}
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
