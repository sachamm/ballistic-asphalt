// SPDX-License-Identifier: GPL-3.0-only
// Bounded candidate dollar arithmetic, not legacy conversion or global precision.
export const DOLLAR_TEXT_DOMAIN=Object.freeze({version:1,maxDigits:38,maxDecimals:18,maxComponent:"9223372036854775807"});
const maximum=BigInt(DOLLAR_TEXT_DOMAIN.maxComponent);
export class DollarTextRejection extends RangeError {
  constructor(code,message){super(message);this.code=code;}
}
const fail=(code,message)=>{throw new DollarTextRejection(code,message);};
function gcd(a,b){while(b){const remainder=a%b;a=b;b=remainder;}return a;}
function check(coefficient,scale) {
  const common=gcd(coefficient,scale);
  if(coefficient/common>maximum||scale/common>maximum)fail("dollar-text-range","The exact dollar value exceeds the reduced-component bounds.");
}
function read(text) {
  if(typeof text!=="string"||text.length>40||!/^(0|[1-9][0-9]*)(\.[0-9]*[1-9])?$/.test(text))fail("dollar-text-format","Use canonical nonnegative plain dollar text.");
  const [whole,fraction=""]=text.split(".");
  if(whole.length+fraction.length>DOLLAR_TEXT_DOMAIN.maxDigits||fraction.length>DOLLAR_TEXT_DOMAIN.maxDecimals)fail("dollar-text-range","The dollar text exceeds the representation bounds.");
  const coefficient=BigInt(whole+fraction),scale=10n**BigInt(fraction.length);check(coefficient,scale);
  return {coefficient,scale,decimals:fraction.length};
}
function output(coefficient,scale,decimals) {
  if(coefficient<0n)fail("dollar-text-negative","The exact debit exceeds the available dollar balance.");
  check(coefficient,scale);
  if(!decimals)return coefficient.toString();
  const text=coefficient.toString().padStart(decimals+1,"0"),whole=text.slice(0,-decimals),fraction=text.slice(-decimals).replace(/0+$/,"");
  return fraction?`${whole}.${fraction}`:whole;
}
function combine(first,second,subtract) {
  const a=read(first),b=read(second),decimals=Math.max(a.decimals,b.decimals),scale=10n**BigInt(decimals);
  const left=a.coefficient*(scale/a.scale),right=b.coefficient*(scale/b.scale);
  return output(subtract?left-right:left+right,scale,decimals);
}
export function admitDollarText(text){read(text);return text;}
export function addDollarText(first,second){return combine(first,second,false);}
export function subtractDollarText(first,second){return combine(first,second,true);}
