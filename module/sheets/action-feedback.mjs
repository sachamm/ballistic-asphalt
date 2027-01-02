// SPDX-License-Identifier: GPL-3.0-only
import {COMMAND_VERSION} from "../rules/profiles.mjs";
import {CLASSIC_RULESET} from "../rules/ruleset.mjs";
import {damageTiming} from "./ruleset-view.mjs";

export const ACTION_REPORT_STATUSES=Object.freeze(["pending","running","complete","partial","failed","blocked"]);
export const ACTION_STATUS_LABELS=Object.freeze({
  checking:"Checking…",
  saving:"Saving…",
  submitting:"Sending…",
  pending:"Waiting for GM",
  running:"GM resolving…",
  complete:"Done",
  partial:"Recovery required",
  failed:"Refused",
  blocked:"Blocked",
  "not-sent":"Not sent (fix input)",
  unconfirmed:"Unconfirmed — check Chat",
  "outcome-unknown":"Unconfirmed — check Chat",
  unsupported:"Unsupported report status",
  unavailable:"Report unavailable — check Chat"
});
export const actionStatusLabel=status=>typeof status==="string"&&Object.hasOwn(ACTION_STATUS_LABELS,status)?ACTION_STATUS_LABELS[status]:ACTION_STATUS_LABELS.unavailable;

export function actionReportView(message,request) {
  const command=message?.getFlag?.("ballistic-asphalt","command");
  if(!request?.messageId||message?.id!==request.messageId||message.visible!==true||message.isContentVisible!==true
    ||message.author?.id!==request.authorId||command?.version!==COMMAND_VERSION
    ||command.actorUuid!==request.actorUuid||command.action!==request.action)return {status:"unavailable",canOpen:false};
  const status=message.getFlag("ballistic-asphalt","status");
  return ACTION_REPORT_STATUSES.includes(status)?{status,canOpen:true}:{status:"unsupported",canOpen:true};
}

const ACTION_DISPLAY_LABELS={
  fireGyroslugger:"Fire rocket-shell gun",
  loadGyroslugger:"Load rocket-shell gun",
  reloadGyroslugger:"Reload rocket-shell gun",
  setupGyroShell:"Add spare rocket shell",
  buyGyroShell:"Buy spare rocket shell",
  toggleWindjammer:"Toggle cab air deflector",
  stockDesign:"Apply ready-made design"
};
export const actionDisplayLabel=(action,fallback=action)=>Object.hasOwn(ACTION_DISPLAY_LABELS,action)?ACTION_DISPLAY_LABELS[action]:fallback;

export function actionFeedbackText(request,status=request?.stage,{ruleset=CLASSIC_RULESET}={}) {
  if(!request)return "Feedback starts with your next gameplay request. Existing reports remain in Chat.";
  const labels={next:"Resolve damage and advance phase",start:"Start encounter",end:"End encounter",preset:"Add to design",build:"Recalculate design",speed:"Set speed",hazard:"Apply hazard",jumpTakeoff:"Record jump takeoff",jumpLanding:"Resolve jump landing",conditions:"Set road conditions",crew:"Assign crew",attack:"Attack",automatic:"Set automatic fire",wheel:"Change wheel state",magazine:"Service magazine",workshopSave:"Save Workshop changes",workshopResetBuild:"Reset build",installCataloguePreset:"Install equipment"};
  const words=String(request.action).replace(/([a-z])([A-Z])/g,"$1 $2").toLowerCase();
  const action=actionDisplayLabel(request.action,labels[request.action]??words.charAt(0).toUpperCase()+words.slice(1));
  const prefix=`Last request: ${action}. `;
  if(status==="checking")return prefix+"Checking the request before saving or sending.";
  if(status==="saving")return prefix+"Saving record changes before sending the gameplay request.";
  if(status==="submitting")return prefix+"Sending request. Submission is not yet confirmed.";
  if(status==="not-sent")return prefix+`Gameplay request not sent. ${request.error||"Review your inputs."} Record changes may already have been saved.`;
  if(status==="unconfirmed"||status==="outcome-unknown")return prefix+"Unconfirmed — check Chat. Submission could not be confirmed. Check Chat and current records with the GM before sending another request.";
  if(status==="pending")return prefix+"Report says awaiting GM resolution. Check the report before sending this request again.";
  if(status==="running")return prefix+"Report says processing. Wait and inspect the report before sending this request again.";
  if(status==="complete")return prefix+"Report marked complete. Open the report for the outcome."+(["attack","personalAttack","fireTripod"].includes(request.action)?` ${damageTiming(ruleset).feedback}`:"");
  if(status==="partial")return prefix+"Recovery required. Only part of the request was saved. Open the report and review current records with the GM before retrying.";
  if(status==="failed"||status==="blocked")return prefix+"Report says the request stopped. Some changes may have been saved. Review the report and current records with the GM before sending another request.";
  if(status==="unsupported")return prefix+"Unsupported report status. Review the report and current records with the GM before sending another request.";
  return prefix+"Report unavailable — check Chat. Check Chat and current records with the GM before sending another request.";
}
