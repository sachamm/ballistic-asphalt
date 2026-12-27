// SPDX-License-Identifier: GPL-3.0-only
// Unregistered candidate settlement, not work-history authentication or payroll.
import {DOLLAR_TEXT_DOMAIN,DollarTextRejection,addDollarText} from "./dollar-text.mjs";
import {CLASSIC_RULESET,phasesPerTurn} from "./ruleset.mjs";
export const MECHANIC_STAGE_DOMAIN=Object.freeze({version:1,money:DOLLAR_TEXT_DOMAIN});
export const MECHANIC_STAGE_REQUIREMENTS=Object.freeze([
  {fromLevel:-1,nextLevel:0,years:1,annualNetDollars:"6000",stageNetDollars:"6000"},
  {fromLevel:0,nextLevel:1,years:2,annualNetDollars:"8000",stageNetDollars:"16000"},
  {fromLevel:1,nextLevel:2,years:3,annualNetDollars:"10000",stageNetDollars:"30000"},
  {fromLevel:2,nextLevel:3,years:5,annualNetDollars:"15000",stageNetDollars:"75000"}
].map(Object.freeze));
export class MechanicStageRejection extends Error {
  constructor(code,message,field=null){super(message);this.code=code;this.field=field;}
}
const fail=(code,message,field=null)=>{throw new MechanicStageRejection(code,message,field);};
function fields(input,names,field=null) {
  if(input===null||typeof input!=="object"||![Object.prototype,null].includes(Object.getPrototypeOf(input)))fail("mechanic-data","An ordinary Mechanic settlement data record is required.",field);
  const keys=Reflect.ownKeys(input);
  if(keys.length!==names.length||keys.some(key=>typeof key!=="string"||!names.includes(key)))fail("mechanic-data","Unsupported Mechanic settlement fields.",field);
  const result={};
  for(const key of keys){const descriptor=Object.getOwnPropertyDescriptor(input,key);if(!descriptor?.enumerable||!Object.hasOwn(descriptor,"value"))fail("mechanic-data","Mechanic settlement fields must be enumerable data.",field);result[key]=descriptor.value;}
  return result;
}
function integer(value,field,min=0) {
  if(!Number.isSafeInteger(value)||Object.is(value,-0)||value<min)fail("mechanic-number","A supported whole-count Mechanic value is required.",field);
}
function actorId(value,field) {
  if(typeof value!=="string"||!/^Actor\.[A-Za-z0-9]{16}$/.test(value))fail("mechanic-identity","An explicit world Actor UUID is required.",field);
}
function clockCopy(value,maxPhase=5) {
  const clock=fields(value,["turn","phase"],"clock");integer(clock.turn,"clock.turn",1);integer(clock.phase,"clock.phase",1);
  if(clock.phase>maxPhase)fail("mechanic-clock","Unsupported phase in the retained clock context.","clock.phase");
  return Object.freeze({turn:clock.turn,phase:clock.phase});
}
function periodCopy(value) {
  if(value===null)return null;
  const period=fields(value,["id","actorUuid","fromLevel","years","site","work","status","income","levelAward","expenses"],"period");
  if(typeof period.id!=="string"||!/^[A-Za-z0-9][A-Za-z0-9:._-]{0,127}$/.test(period.id))fail("mechanic-identity","A bounded completed-period ID is required.","period.id");
  actorId(period.actorUuid,"period.actorUuid");integer(period.fromLevel,"period.fromLevel",-1);integer(period.years,"period.years");
  for(const key of ["site","work","status","income","levelAward","expenses"])if(typeof period[key]!=="string"||!period[key]||period[key].length>64)fail("mechanic-data","Unsupported completed-period state.",`period.${key}`);
  return Object.freeze({id:period.id,actorUuid:period.actorUuid,fromLevel:period.fromLevel,years:period.years,site:period.site,work:period.work,status:period.status,income:period.income,levelAward:period.levelAward,expenses:period.expenses});
}
export function planMechanicStage(input,{ruleset=CLASSIC_RULESET}={}) {
  const value=fields(input,["version","actorUuid","level","fundsDollars","general","specific","availableMonths","prestige","clock","period"]);
  if(value.version!==1)fail("mechanic-version","Unsupported Mechanic stage version.");
  actorId(value.actorUuid,"actorUuid");integer(value.level,"level",-1);
  if(value.level>=3)fail("mechanic-maximum-level","Mechanic advancement ends at +3; continuing employment is a separate operation.","level");
  for(const key of ["general","specific","availableMonths"])integer(value[key],key);
  integer(value.prestige,"prestige",-Number.MAX_SAFE_INTEGER);
  const clock=clockCopy(value.clock,phasesPerTurn(ruleset)),period=periodCopy(value.period),stage=MECHANIC_STAGE_REQUIREMENTS.find(stage=>stage.fromLevel===value.level);
  if(!period)fail("mechanic-period-review","Review the completed full-time work period before settlement.","period");
  if(period.actorUuid!==value.actorUuid)fail("mechanic-period-review","The work period belongs to a different character.","period.actorUuid");
  if(period.fromLevel!==value.level)fail("mechanic-period-review","The completed period does not match the current skill stage.","period.fromLevel");
  if(period.years!==stage.years)fail("mechanic-period-review","Review partial or overlong work separately from this complete stage.","period.years");
  if(!["arena","truck-stop","garage"].includes(period.site))fail("mechanic-period-review","Review the full-time workplace for this period.","period.site");
  if(period.work!=="full-time")fail("mechanic-period-review","Review part-time or interrupted work before settlement.","period.work");
  if(period.status!=="completed")fail("mechanic-period-review","Use an unused completed work period.","period.status");
  for(const key of ["income","levelAward","expenses"]){const expected=key==="expenses"?"net-unsettled":"outstanding";if(period[key]!==expected)fail("mechanic-accounting-review","Review previous income, skill awards and net-income accounting before a new credit.",`period.${key}`);}
  let fundsDollars;
  try{fundsDollars=addDollarText(value.fundsDollars,stage.stageNetDollars);}
  catch(error){if(!(error instanceof DollarTextRejection))throw error;fail("mechanic-money",error.message,"fundsDollars");}
  const before=Object.freeze({level:value.level,fundsDollars:value.fundsDollars,general:value.general,specific:value.specific,availableMonths:value.availableMonths,prestige:value.prestige,clock,period});
  const after=Object.freeze({...before,level:stage.nextLevel,fundsDollars,period:Object.freeze({...period,status:"consumed",income:"settled",levelAward:"settled",expenses:"net-settled"})});
  const costs=Object.freeze({general:0,specific:0,ordinaryAcquisitionDollars:"0",completedYears:stage.years});
  const income=Object.freeze({annualNetDollars:stage.annualNetDollars,stageNetDollars:stage.stageNetDollars});
  return Object.freeze({version:1,procedureId:"character.mechanic-skill",scope:"mechanic-full-time-stage-candidate",actorUuid:value.actorUuid,kind:value.level<0?"learn":"improve",before,after,costs,income,random:Object.freeze([])});
}
