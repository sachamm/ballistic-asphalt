// SPDX-License-Identifier: GPL-3.0-only
// Pure paused/public candidate. No authenticated command or native writer.
import {admitCampaignState} from "./campaign-state.mjs";
import {admitWorkRegistry} from "./campaign-work.mjs";
import {planMechanicStage} from "../rules/mechanic-stage.mjs";
export const CAMPAIGN_SETTLEMENT_LIMITS=Object.freeze({version:1,maxReceipts:4,maxTextLength:4194304});
export class CampaignSettlementRejection extends Error {
  constructor(code,message,field=null){super(message);this.code=code;this.field=field;}
}
const fail=(code,message,field=null)=>{throw new CampaignSettlementRejection(code,message,field);};
function fields(value,names,field=null) {
  if(value===null||typeof value!=="object"||![Object.prototype,null].includes(Object.getPrototypeOf(value)))fail("settlement-data","An ordinary settlement data record is required.",field);
  const keys=Reflect.ownKeys(value);
  if(keys.length!==names.length||keys.some(k=>typeof k!=="string"||!names.includes(k)))fail("settlement-data","Unsupported settlement fields.",field);
  const out={};for(const k of keys){const d=Object.getOwnPropertyDescriptor(value,k);if(!d?.enumerable||!Object.hasOwn(d,"value"))fail("settlement-data","Settlement fields require enumerable data.",field);out[k]=d.value;}return out;
}
function integer(value,field){if(!Number.isSafeInteger(value)||Object.is(value,-0)||value<0)fail("settlement-number","A safe nonnegative whole revision is required.",field);}
function identifier(value,field){if(typeof value!=="string"||!/^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/.test(value))fail("settlement-identity","A bounded explicit action or period identifier is required.",field);}
export function admitSettlementIntent(value) {
  const d=fields(value,["id","requesterId","periodId","expectedStateRevision","expectedWorkRevision"],"intent");
  identifier(d.id,"intent.id");identifier(d.periodId,"intent.periodId");
  if(typeof d.requesterId!=="string"||!/^[A-Za-z0-9]{16}$/.test(d.requesterId))fail("settlement-identity","An explicit declared requester identifier is required.","intent.requesterId");
  integer(d.expectedStateRevision,"intent.expectedStateRevision");integer(d.expectedWorkRevision,"intent.expectedWorkRevision");
  return Object.freeze({id:d.id,requesterId:d.requesterId,periodId:d.periodId,expectedStateRevision:d.expectedStateRevision,expectedWorkRevision:d.expectedWorkRevision});
}
function dense(value,field,max) {
  if(!Array.isArray(value)||Object.getPrototypeOf(value)!==Array.prototype||Reflect.ownKeys(value).length!==value.length+1)fail("settlement-data","A dense native data array is required.",field);
  if(value.length>max)fail("settlement-capacity","Retain settlement history at its candidate capacity.",field);
  const rows=[];for(let i=0;i<value.length;i++){const d=Object.getOwnPropertyDescriptor(value,String(i));if(!d?.enumerable||!Object.hasOwn(d,"value"))fail("settlement-data","Array rows require enumerable data.",field);rows.push(d.value);}return rows;
}
// Compare untrusted plans by the recomputed shape, never by serializing them first.
function requirePlan(actual,expected) {
  if(expected===null||typeof expected!=="object"){if(!Object.is(actual,expected))fail("settlement-plan","Recorded plan differs from its fixed-version derivation.","plan");return;}
  if(actual===null||typeof actual!=="object")fail("settlement-plan","Recorded plan requires exact typed data.","plan");
  const array=Array.isArray(expected),proto=Object.getPrototypeOf(actual);
  if(array?!Array.isArray(actual)||proto!==Array.prototype:![Object.prototype,null].includes(proto))fail("settlement-plan","Recorded plan has unsupported data structure.","plan");
  const keys=Object.keys(expected),actualKeys=Reflect.ownKeys(actual);
  if(actualKeys.length!==keys.length+(array?1:0)||actualKeys.some(k=>array&&k==="length"?false:typeof k!=="string"||!keys.includes(k))||(array&&actual.length!==expected.length))fail("settlement-plan","Recorded plan fields differ.","plan");
  for(const key of keys){const d=Object.getOwnPropertyDescriptor(actual,key);if(!d?.enumerable||!Object.hasOwn(d,"value"))fail("settlement-plan","Recorded plan requires own enumerable data.","plan");requirePlan(d.value,expected[key]);}
}
function step(current,intent,context) {
  const {state,work}=current;
  if(intent.expectedStateRevision!==state.revision||intent.expectedWorkRevision!==work.revision)fail("settlement-revision","Intent differs from the derived resource/work revisions.","intent");
  if(state.revision===Number.MAX_SAFE_INTEGER||work.revision===Number.MAX_SAFE_INTEGER)fail("settlement-revision-limit","Both revisions must support one safe increment.","intent");
  const row=work.periods.find(p=>p.id===intent.periodId);
  if(!row)fail("settlement-period","The declared period is absent from retained history.","intent.periodId");
  const resources=state.resources,period={};for(const key of ["id","actorUuid","fromLevel","years","site","work","status","income","levelAward","expenses"])period[key]=row[key];
  const plan=planMechanicStage({version:1,actorUuid:state.binding.actorUuid,level:resources.skills.find(s=>s.key==="mechanic").level,fundsDollars:resources.fundsDollars,general:resources.general,specific:resources.skillPoints.find(s=>s.key==="mechanic").points,availableMonths:resources.availableMonths,prestige:resources.prestige,clock:resources.clock,period});
  const nextState=admitCampaignState({...state,revision:state.revision+1,resources:{...resources,fundsDollars:plan.after.fundsDollars,skills:resources.skills.map(s=>s.key==="mechanic"?{key:s.key,level:plan.after.level}:s)}},context.binding);
  const nextWork=admitWorkRegistry({...work,revision:work.revision+1,periods:work.periods.map(p=>p.id===row.id?{...p,status:plan.after.period.status,income:plan.after.period.income,levelAward:plan.after.period.levelAward,expenses:plan.after.period.expenses}:p)},context);
  return {plan,current:Object.freeze({state:nextState,work:nextWork})};
}
function inspect(input,expectedContext) {
  const context=fields(expectedContext,["binding","calendarId"],"context"),data=fields(input,["version","kind","initial","receipts","pending"]);
  if(data.version!==1||data.kind!=="campaign-settlement-candidate")fail("settlement-version","Unsupported settlement semantics; preserve raw history for review.");
  const initialData=fields(data.initial,["state","work"],"initial"),initial=Object.freeze({state:admitCampaignState(initialData.state,context.binding),work:admitWorkRegistry(initialData.work,context)}),receipts=[],ids=new Set();let current=initial;
  for(const value of dense(data.receipts,"receipts",CAMPAIGN_SETTLEMENT_LIMITS.maxReceipts)){
    const row=fields(value,["intent","plan"],"receipt"),intent=admitSettlementIntent(row.intent);
    if(ids.has(intent.id))fail("settlement-id-reuse","Duplicate action identity in retained history.","intent.id");ids.add(intent.id);
    const derived=step(current,intent,context);requirePlan(row.plan,derived.plan);receipts.push(Object.freeze({intent,plan:derived.plan}));current=derived.current;
  }
  let pending=null;
  if(data.pending!==null){
    const row=fields(data.pending,["intent","plan"],"pending"),intent=admitSettlementIntent(row.intent);
    if(ids.has(intent.id))fail("settlement-id-reuse","A settled action cannot also be pending.","intent.id");
    if(receipts.length===CAMPAIGN_SETTLEMENT_LIMITS.maxReceipts)fail("settlement-capacity","No new intent can be retained at capacity.","pending");
    const derived=step(current,intent,context);requirePlan(row.plan,derived.plan);pending=Object.freeze({intent,plan:derived.plan});
  }
  return {record:Object.freeze({version:1,kind:"campaign-settlement-candidate",initial,receipts:Object.freeze(receipts),pending}),current,context};
}
export function admitSettlementRecord(input,context){return inspect(input,context).record;}
export function createSettlementRecord(state,work,context){return admitSettlementRecord({version:1,kind:"campaign-settlement-candidate",initial:{state,work},receipts:[],pending:null},context);}
export function viewSettlementRecord(input,context){return inspect(input,context).current;}
function matching(record,intent) {
  const receipt=record.receipts.find(row=>row.intent.id===intent.id),row=receipt??(record.pending?.intent.id===intent.id?record.pending:null);
  if(row&&JSON.stringify(row.intent)!==JSON.stringify(intent))fail("settlement-id-reuse","That action identity retains different requester or payload metadata.","intent.id");
  return row?{disposition:receipt?"settled":"pending",record,plan:row.plan}:null;
}
export function prepareMechanicSettlement(input,declaredIntent,context) {
  const admitted=inspect(input,context),intent=admitSettlementIntent(declaredIntent),known=matching(admitted.record,intent);
  if(known)return Object.freeze(known);
  if(admitted.record.pending)fail("settlement-pending","Resolve the retained pending intent before admitting another.","pending");
  if(admitted.record.receipts.length===CAMPAIGN_SETTLEMENT_LIMITS.maxReceipts)fail("settlement-capacity","Preserve retained receipts; this candidate has no pruning.","receipts");
  const {plan}=step(admitted.current,intent,admitted.context),record=Object.freeze({...admitted.record,pending:Object.freeze({intent,plan})});
  return Object.freeze({disposition:"prepared",record,plan});
}
export function commitMechanicSettlement(input,declaredIntent,context) {
  const {record}=inspect(input,context),intent=admitSettlementIntent(declaredIntent),known=matching(record,intent);
  if(!known)fail("settlement-no-pending","Commit requires the exact retained pending action.","intent.id");
  if(known.disposition==="settled")return Object.freeze(known);
  return Object.freeze({disposition:"settled",record:Object.freeze({...record,receipts:Object.freeze([...record.receipts,record.pending]),pending:null}),plan:known.plan});
}
export function encodeSettlementRecord(input,context) {
  const text=JSON.stringify(admitSettlementRecord(input,context));
  if(text.length>CAMPAIGN_SETTLEMENT_LIMITS.maxTextLength)fail("settlement-text","Settlement text exceeds its candidate bound.");return text;
}
export function decodeSettlementRecord(text,context) {
  if(typeof text!=="string"||text.length>CAMPAIGN_SETTLEMENT_LIMITS.maxTextLength)fail("settlement-text","A bounded canonical settlement text is required.");
  let parsed;try{parsed=JSON.parse(text);}catch{fail("settlement-text","Malformed settlement text; preserve it for review.");}
  const record=admitSettlementRecord(parsed,context);
  if(JSON.stringify(record)!==text)fail("settlement-canonical","Noncanonical settlement text, including possible duplicate keys; preserve it for review.");return record;
}
