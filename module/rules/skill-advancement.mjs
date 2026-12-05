// SPDX-License-Identifier: GPL-3.0-only
// Candidate ordinary settlement planner. No command, model or sheet imports it.
import {SKILLS} from "./characters.mjs";
export const ADVANCEMENT_DOMAIN=Object.freeze({version:1,maxMoneyDigits:38,maxMoneyDecimals:18,maxMoneyComponent:"9223372036854775807"});
const maximum=BigInt(ADVANCEMENT_DOMAIN.maxMoneyComponent),skills=new Set(Object.keys(SKILLS));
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
function gcd(a,b){while(b){const remainder=a%b;a=b;b=remainder;}return a;}
function money(text) {
  if(typeof text!=="string"||text.length>40||!/^(0|[1-9][0-9]*)(\.[0-9]*[1-9])?$/.test(text))fail("advancement-money","Use canonical nonnegative plain dollar text.");
  const [whole,fraction=""]=text.split(".");
  if(whole.length+fraction.length>ADVANCEMENT_DOMAIN.maxMoneyDigits||fraction.length>ADVANCEMENT_DOMAIN.maxMoneyDecimals)fail("advancement-money","The dollar text exceeds this planner's representation bounds.");
  const coefficient=BigInt(whole+fraction),scale=10n**BigInt(fraction.length),common=gcd(coefficient,scale);
  if(coefficient/common>maximum||scale/common>maximum)fail("advancement-money","The exact dollar value exceeds this planner's reduced-component bounds.");
  return {coefficient,scale,decimals:fraction.length};
}
function moneyAfter(balance,dollars) {
  const coefficient=balance.coefficient-BigInt(dollars)*balance.scale;
  if(coefficient<0n)fail("insufficient-acquisition-funds","New skill acquisition requires an outstanding $1,000 payment.");
  if(!balance.decimals)return coefficient.toString();
  const text=coefficient.toString().padStart(balance.decimals+1,"0"),whole=text.slice(0,-balance.decimals),fraction=text.slice(-balance.decimals).replace(/0+$/,"");
  return fraction?`${whole}.${fraction}`:whole;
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
  const balance=money(value.fundsDollars),fundsDollars=learning?moneyAfter(balance,1000):value.fundsDollars;
  const before=Object.freeze({level:value.level,general:value.general,specific:value.specific,fundsDollars:value.fundsDollars,availableMonths:value.availableMonths,training});
  const after=Object.freeze({level,general:value.general-value.generalSpent,specific:value.specific-value.specificSpent,fundsDollars,availableMonths:value.availableMonths,training:learning?Object.freeze({...training,status:"consumed",money:"settled",points:"settled"}):null});
  const costs=Object.freeze({general:value.generalSpent,specific:value.specificSpent,points,acquisitionDollars:learning?"1000":"0",completedTrainingMonths:learning?3:0});
  return Object.freeze({version:1,procedureId:"character.skill-advancement",scope:"ordinary-point-settlement-candidate",skill:value.skill,kind:learning?"learn":"improve",before,after,costs,random:Object.freeze([])});
}
