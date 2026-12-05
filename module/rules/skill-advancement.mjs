// SPDX-License-Identifier: GPL-3.0-only
// Candidate ordinary settlement planner. No command, model or sheet imports it.
import {SKILLS} from "./characters.mjs";
import {DOLLAR_TEXT_DOMAIN,DollarTextRejection,admitDollarText,subtractDollarText} from "./dollar-text.mjs";
export const ADVANCEMENT_DOMAIN=Object.freeze({version:1,maxMoneyDigits:DOLLAR_TEXT_DOMAIN.maxDigits,maxMoneyDecimals:DOLLAR_TEXT_DOMAIN.maxDecimals,maxMoneyComponent:DOLLAR_TEXT_DOMAIN.maxComponent});
const skills=new Set(Object.keys(SKILLS));
export class AdvancementRejection extends Error {
  constructor(code,message){super(message);this.code=code;}
}
const fail=(code,message)=>{throw new AdvancementRejection(code,message);};
function fields(input,names) {
  if(input===null||typeof input!=="object"||![Object.prototype,null].includes(Object.getPrototypeOf(input)))fail("advancement-data","An ordinary advancement data record is required.");
  const keys=Reflect.ownKeys(input);
  if(keys.length!==names.length||keys.some(key=>typeof key!=="string"||!names.includes(key)))fail("advancement-data","Unsupported advancement fields.");
  const values={};
  for(const key of keys){const descriptor=Object.getOwnPropertyDescriptor(input,key);if(!descriptor?.enumerable||!Object.hasOwn(descriptor,"value"))fail("advancement-data","Advancement fields must be enumerable data.");values[key]=descriptor.value;}
  return values;
}
function count(value,min=0) {
  if(!Number.isSafeInteger(value)||Object.is(value,-0)||value<min)fail("advancement-number","A supported whole-count advancement value is required.");
  return value;
}
function moneyAfter(text,learning) {
  try{admitDollarText(text);return learning?subtractDollarText(text,"1000"):text;}
  catch(error){
    if(!(error instanceof DollarTextRejection))throw error;
    if(error.code==="dollar-text-negative")fail("insufficient-acquisition-funds","New skill acquisition requires an outstanding $1,000 payment.");
    fail("advancement-money",error.message);
  }
}
function trainingCopy(value) {
  if(value===null)return null;
  const record=fields(value,["id","skill","months","status","money","points"]);
  if(typeof record.id!=="string"||!/^[A-Za-z0-9][A-Za-z0-9:._-]{0,127}$/.test(record.id)||typeof record.skill!=="string"||!skills.has(record.skill))fail("advancement-training","Unsupported training identity.");
  count(record.months);
  for(const key of ["status","money","points"])if(typeof record[key]!=="string"||!record[key]||record[key].length>64)fail("advancement-training","Unsupported training state.");
  return Object.freeze({id:record.id,skill:record.skill,months:record.months,status:record.status,money:record.money,points:record.points});
}

export function planPointAdvancement(input) {
  const value=fields(input,["version","skill","level","general","specific","generalSpent","specificSpent","fundsDollars","availableMonths","training"]);
  if(value.version!==1)fail("advancement-version","Unsupported point advancement version.");
  if(typeof value.skill!=="string"||!skills.has(value.skill))fail("advancement-skill","Unsupported skill identity.");
  if(value.skill==="mechanic")fail("mechanic-full-time-learning","Mechanic uses its separate full-time learning operation.");
  for(const key of ["general","specific","generalSpent","specificSpent","availableMonths"])count(value[key]);
  count(value.level,-1);
  const level=value.level+1,points=value.level<0?10:10*(Math.floor(value.level/3)+1);
  if(!Number.isSafeInteger(level)||!Number.isSafeInteger(points))fail("advancement-limit","The level or cost exceeds this planner's whole-count representation.");
  if(value.level<0&&["running","climbing","areaKnowledge"].includes(value.skill))fail("advancement-baseline","Review a missing free starting skill instead of buying it again.");
  const training=trainingCopy(value.training),learning=value.level===-1;
  if(learning) {
    if(!training||training.skill!==value.skill||training.status!=="completed"||training.months<3)fail("training-review-required","Review the completed training for this skill before acquisition.");
    if(training.money!=="outstanding"||training.points!=="outstanding")fail("acquisition-settlement-review","Review earlier acquisition payments before any new deduction.");
  }else if(training!==null)fail("advancement-training","Ordinary improvement does not consume a training completion record.");
  if(value.skill==="running"&&value.specificSpent!==0)fail("running-general-only","Running can spend general points only.");
  if(value.generalSpent>value.general)fail("insufficient-general","The chosen general-point allocation exceeds the balance.");
  if(value.specificSpent>value.specific)fail("insufficient-specific","The chosen matching-point allocation exceeds the balance.");
  // Avoid even a transient unsafe Number sum at the representation boundary.
  if(BigInt(value.generalSpent)+BigInt(value.specificSpent)!==BigInt(points))fail("incorrect-point-total","Choose eligible points equal to this level's cost.");
  const fundsDollars=moneyAfter(value.fundsDollars,learning);
  const before=Object.freeze({level:value.level,general:value.general,specific:value.specific,fundsDollars:value.fundsDollars,availableMonths:value.availableMonths,training});
  const after=Object.freeze({level,general:value.general-value.generalSpent,specific:value.specific-value.specificSpent,fundsDollars,availableMonths:value.availableMonths,training:learning?Object.freeze({...training,status:"consumed",money:"settled",points:"settled"}):null});
  const costs=Object.freeze({general:value.generalSpent,specific:value.specificSpent,points,acquisitionDollars:learning?"1000":"0",completedTrainingMonths:learning?3:0});
  return Object.freeze({version:1,procedureId:"character.skill-advancement",scope:"ordinary-point-settlement-candidate",skill:value.skill,kind:learning?"learn":"improve",before,after,costs,random:Object.freeze([])});
}
