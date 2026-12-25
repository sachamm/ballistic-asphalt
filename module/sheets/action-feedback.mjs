// SPDX-License-Identifier: GPL-3.0-only
import {COMMAND_VERSION} from "../rules/profiles.mjs";

export function actionReportView(message,request) {
  const command=message?.getFlag?.("ballistic-asphalt","command");
  if(!request?.messageId||message?.id!==request.messageId||message.visible!==true||message.isContentVisible!==true
    ||message.author?.id!==request.authorId||command?.version!==COMMAND_VERSION
    ||command.actorUuid!==request.actorUuid||command.action!==request.action)return {status:"unavailable",canOpen:false};
  const status=message.getFlag("ballistic-asphalt","status");
  return ["pending","running","complete","failed","blocked"].includes(status)?{status,canOpen:true}:{status:"unsupported",canOpen:true};
}

export function actionFeedbackText(request,status=request?.stage) {
  if(!request)return "Feedback starts with your next gameplay request. Existing reports remain in Chat.";
  const labels={next:"Resolve damage and advance phase",start:"Start encounter",end:"End encounter",preset:"Add to design",build:"Recalculate design",speed:"Set speed",hazard:"Apply hazard",jumpTakeoff:"Record jump takeoff",jumpLanding:"Resolve jump landing",conditions:"Set road conditions",crew:"Assign crew",attack:"Attack",automatic:"Set automatic fire",wheel:"Change wheel state",magazine:"Service magazine"};
  const words=String(request.action).replace(/([a-z])([A-Z])/g,"$1 $2").toLowerCase();
  const action=labels[request.action]??words.charAt(0).toUpperCase()+words.slice(1);
  const prefix=`Last request: ${action}. `;
  if(status==="checking")return prefix+"Checking the request before saving or sending.";
  if(status==="saving")return prefix+"Saving record changes before sending the gameplay request.";
  if(status==="submitting")return prefix+"Sending request. Submission is not yet confirmed.";
  if(status==="not-sent")return prefix+`Gameplay request not sent. ${request.error||"Review your inputs."} Record changes may already have been saved.`;
  if(status==="unconfirmed")return prefix+"Submission could not be confirmed. Check Chat and current records with the GM before sending another request.";
  if(status==="pending")return prefix+"Report says awaiting GM resolution. Check the report before sending this request again.";
  if(status==="running")return prefix+"Report says processing. Wait and inspect the report before sending this request again.";
  if(status==="complete")return prefix+"Report marked complete. Open the report for the outcome."+(["attack","personalAttack","fireTripod"].includes(request.action)?" Any queued attack damage takes effect at phase end.":"");
  if(status==="failed"||status==="blocked")return prefix+"Report says the request stopped. Some changes may have been saved. Review the report and current records with the GM before sending another request.";
  if(status==="unsupported")return prefix+"Report status is unsupported. Review the report and current records with the GM before sending another request.";
  return prefix+"Report unavailable. Check Chat and current records with the GM before sending another request.";
}
