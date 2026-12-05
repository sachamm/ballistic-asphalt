// SPDX-License-Identifier: GPL-3.0-only
// Isolated representation candidate, not a runtime codec or rule precision policy.
export const QUANTITY_UNITS=Object.freeze(["scalar","cent","lb","inch","mph","degree","space","GE"]);
export const MAX_COMPONENT="9223372036854775807";
const maximum=BigInt(MAX_COMPONENT),units=new Set(QUANTITY_UNITS),fields=["version","unit","numerator","denominator"];
export class QuantityRejection extends Error {
  constructor(code,message){super(message);this.code=code;}
}
const reject=(code,message)=>{throw new QuantityRejection(code,message);};
function unitName(unit) {
  if(typeof unit!=="string"||!units.has(unit))reject("quantity-unit","Unsupported quantity unit.");
  return unit;
}
function gcd(first,second) {
  first=first<0n?-first:first;
  while(second){const remainder=first%second;first=second;second=remainder;}
  return first;
}
function result(unit,numerator,denominator) {
  if(denominator===0n)reject("quantity-zero-divisor","A quantity divisor must be nonzero.");
  if(denominator<0n){numerator=-numerator;denominator=-denominator;}
  const common=gcd(numerator,denominator);numerator/=common;denominator/=common;
  if(numerator>maximum||numerator<-maximum||denominator>maximum)reject("quantity-limit","The exact quantity exceeds this representation's bounds.");
  return Object.freeze({version:1,unit,numerator:numerator.toString(),denominator:denominator.toString()});
}
function read(record) {
  if(record===null||typeof record!=="object"||![Object.prototype,null].includes(Object.getPrototypeOf(record)))reject("quantity-shape","An exact quantity must be an ordinary data record.");
  const keys=Reflect.ownKeys(record);
  if(keys.length!==fields.length||keys.some(key=>typeof key!=="string"||!fields.includes(key)))reject("quantity-shape","An exact quantity has unsupported fields.");
  const values={};
  for(const key of keys){const descriptor=Object.getOwnPropertyDescriptor(record,key);if(!descriptor?.enumerable||!Object.hasOwn(descriptor,"value"))reject("quantity-shape","An exact quantity requires enumerable data fields.");values[key]=descriptor.value;}
  if(values.version!==1)reject("quantity-version","Unsupported exact quantity version.");
  const unit=unitName(values.unit),n=values.numerator,d=values.denominator;
  if(typeof n!=="string"||n.length>20||! /^(0|-?[1-9][0-9]*)$/.test(n)||typeof d!=="string"||d.length>19||! /^[1-9][0-9]*$/.test(d))reject("quantity-canonical","An exact quantity requires canonical integer strings.");
  const numerator=BigInt(n),denominator=BigInt(d);
  if(numerator>maximum||numerator<-maximum||denominator>maximum)reject("quantity-limit","The exact quantity exceeds this representation's bounds.");
  if(gcd(numerator,denominator)!==1n)reject("quantity-canonical","An exact quantity must already be reduced.");
  return {unit,numerator,denominator};
}
function rawInteger(text) {
  if(typeof text!=="string"||text.length>39||! /^-?(0|[1-9][0-9]*)$/.test(text)||(text[0]==="-"?text.length-1:text.length)>38)reject("quantity-input","Enter a bounded plain integer string.");
  return BigInt(text);
}
export function quantityFromFraction(unit,numerator,denominator="1") {
  unitName(unit);return result(unit,rawInteger(numerator),rawInteger(denominator));
}
export function quantityFromDecimal(unit,text) {
  unitName(unit);
  if(typeof text!=="string"||text.length>40||! /^-?(0|[1-9][0-9]*)(\.[0-9]+)?$/.test(text))reject("quantity-input","Enter bounded plain decimal text.");
  const negative=text[0]==="-",unsigned=negative?text.slice(1):text,[integer,fraction=""]=unsigned.split(".");
  if(integer.length+fraction.length>38||fraction.length>18)reject("quantity-input","The decimal text exceeds the constructor's precision bounds.");
  return result(unit,(negative?-1n:1n)*BigInt(integer+fraction),10n**BigInt(fraction.length));
}
export function admitQuantity(record) {
  const {unit,numerator,denominator}=read(record);return result(unit,numerator,denominator);
}
function pair(first,second,sameUnit=false) {
  const a=read(first),b=read(second);
  if(sameUnit&&a.unit!==b.unit)reject("quantity-unit-mismatch","These quantity units cannot be combined or ordered.");
  return [a,b];
}
export function equalQuantities(first,second) {
  const [a,b]=pair(first,second);return a.unit===b.unit&&a.numerator===b.numerator&&a.denominator===b.denominator;
}
export function compareQuantities(first,second) {
  const [a,b]=pair(first,second,true),difference=a.numerator*b.denominator-b.numerator*a.denominator;
  return difference<0n?-1:difference>0n?1:0;
}
export function addQuantities(first,second) {
  const [a,b]=pair(first,second,true);return result(a.unit,a.numerator*b.denominator+b.numerator*a.denominator,a.denominator*b.denominator);
}
export function subtractQuantities(first,second) {
  const [a,b]=pair(first,second,true);return result(a.unit,a.numerator*b.denominator-b.numerator*a.denominator,a.denominator*b.denominator);
}
function scalarPair(quantity,scalar) {
  const pairOfValues=pair(quantity,scalar);
  if(pairOfValues[1].unit!=="scalar")reject("quantity-unit-mismatch","Scaling and division require a scalar second operand.");
  return pairOfValues;
}
export function scaleQuantity(quantity,scalar) {
  const [a,b]=scalarPair(quantity,scalar);return result(a.unit,a.numerator*b.numerator,a.denominator*b.denominator);
}
export function divideQuantity(quantity,scalar) {
  const [a,b]=scalarPair(quantity,scalar);return result(a.unit,a.numerator*b.denominator,a.denominator*b.numerator);
}
export function floorQuantity(quantity) {
  const a=read(quantity),integer=a.numerator/a.denominator;
  return result(a.unit,integer-(a.numerator<0n&&a.numerator%a.denominator!==0n?1n:0n),1n);
}
export function ceilQuantity(quantity) {
  const a=read(quantity),integer=a.numerator/a.denominator;
  return result(a.unit,integer+(a.numerator>0n&&a.numerator%a.denominator!==0n?1n:0n),1n);
}
