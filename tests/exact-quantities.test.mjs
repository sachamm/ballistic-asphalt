// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {QUANTITY_UNITS,MAX_COMPONENT,quantityFromFraction as fraction,quantityFromDecimal as decimal,admitQuantity as admit,equalQuantities as equal,compareQuantities as compare,addQuantities as add,subtractQuantities as subtract,scaleQuantity as scale,divideQuantity as divide,floorQuantity as floor,ceilQuantity as ceil} from "../experiments/architecture/exact-quantities.mjs";
import {EXACT_QUANTITY_EXAMPLE} from "./fixtures/classic-2014-exact-quantity-example.mjs";
// Literal expected records never use the candidate to calculate their values.
const q=(numerator,denominator="1",unit="scalar")=>Object.freeze({version:1,unit,numerator,denominator});
const reason=code=>error=>error.code===code;
test("candidate unit names and symmetric representation bound are explicit",()=>{
  assert.deepEqual(QUANTITY_UNITS,["scalar","cent","lb","inch","mph","degree","space","GE"]);assert(Object.isFrozen(QUANTITY_UNITS));assert.equal(MAX_COMPONENT,"9223372036854775807");
});
test("canonical JSON round trips in fixed field order without retaining an input alias",()=>{
  const input={denominator:"3",numerator:"2",unit:"lb",version:1},result=admit(input);
  assert.notEqual(result,input);assert(Object.isFrozen(result));assert.equal(Object.getPrototypeOf(result),Object.prototype);
  assert.equal(JSON.stringify(result),'{"version":1,"unit":"lb","numerator":"2","denominator":"3"}');assert.deepEqual(admit(JSON.parse(JSON.stringify(result))),q("2","3","lb"));
  input.numerator="1";assert.deepEqual(result,q("2","3","lb"));assert.deepEqual(admit(result),result);
});
test("null-prototype and frozen enumerable data records are admitted",()=>{
  const record=Object.create(null);for(const [key,value]of Object.entries(q("-2","3","inch")))Object.defineProperty(record,key,{value,enumerable:true});
  assert.deepEqual(admit(Object.freeze(record)),q("-2","3","inch"));
});
for(const [n,d,expectedN,expectedD]of [
  ["2","4","1","2"],["-2","4","-1","2"],["2","-4","-1","2"],["-2","-4","1","2"],
  ["0","7","0","1"],["-0","-7","0","1"],["92233720368547758070","10","9223372036854775807","1"],
  ["-9223372036854775808","2","-4611686018427387904","1"],
  ["99999999999999999999999999999999999999","99999999999999999999999999999999999999","1","1"]
])test(`fraction constructor ${n}/${d} reduces before output bounds`,()=>assert.deepEqual(fraction("scalar",n,d),q(expectedN,expectedD)));
for(const [text,n,d]of [
  ["0","0","1"],["-0.000","0","1"],["1.00","1","1"],["0.29","29","100"],
  ["-1.25","-5","4"],["0.000000000000000001","1","1000000000000000000"],
  ["0.123456789012345678","61728394506172839","500000000000000000"],
  ["9223372036854775807.000000000000000000","9223372036854775807","1"]
])test(`decimal text ${text} has exact mathematical meaning`,()=>assert.deepEqual(decimal("cent",text),q(n,d,"cent")));
for(const text of ["", "+1","01","-01",".5","1.","1e2"," 1","1 ","1,000","NaN","Infinity","--1","1_000","0.0000000000000000001","1".repeat(39),"1".repeat(100000)])test(`decimal constructor rejects malformed or bounded-out input ${text.length>40?`length ${text.length}`:JSON.stringify(text)}`,()=>assert.throws(()=>decimal("lb",text),reason("quantity-input")));
for(const text of ["", "+1","01","-01",".5","1.","1e2"," 1","1,000","1".repeat(39),"1".repeat(100000)])test(`fraction constructor rejects invalid integer ${text.length>40?`length ${text.length}`:JSON.stringify(text)}`,()=>{
  assert.throws(()=>fraction("lb",text,"1"),reason("quantity-input"));assert.throws(()=>fraction("lb","1",text),reason("quantity-input"));
});
test("constructor decimal total digit and fractional limits are separate",()=>{
  assert.throws(()=>decimal("scalar","123456789012345678901.000000000000000000"),reason("quantity-input"));
  assert.throws(()=>decimal("scalar","1.0000000000000000000"),reason("quantity-input"));
});
test("primitive constructor inputs are checked before coercion callbacks",()=>{
  let calls=0;const value={toString(){calls++;return "1";},valueOf(){calls++;return 1;}};
  for(const input of [value,new String("1"),1,1n,null,undefined,Symbol("1")]){assert.throws(()=>fraction("scalar",input),reason("quantity-input"));assert.throws(()=>decimal("scalar",input),reason("quantity-input"));}
  assert.throws(()=>fraction(value,"1"),reason("quantity-unit"));assert.equal(calls,0);
});
test("oversized lexical inputs reject before BigInt conversion",()=>{
  const native=globalThis.BigInt;let conversions=0;globalThis.BigInt=value=>{conversions++;return native(value);};
  try{assert.throws(()=>fraction("scalar","1".repeat(100000)),reason("quantity-input"));assert.throws(()=>decimal("scalar","1".repeat(100000)),reason("quantity-input"));assert.throws(()=>admit(q("1".repeat(100000))),reason("quantity-canonical"));assert.equal(conversions,0);}
  finally{globalThis.BigInt=native;}
});
test("literal arithmetic expectations cover exact addition subtraction and scalar operations",()=>{
  assert.deepEqual(add(q("1","10","cent"),q("1","5","cent")),q("3","10","cent"));
  assert.deepEqual(subtract(q("1","3","inch"),q("2","3","inch")),q("-1","3","inch"));
  assert.deepEqual(scale(q("1","3","lb"),q("3")),q("1","1","lb"));
  assert.deepEqual(divide(q("1","3","mph"),q("2","3")),q("1","2","mph"));
  assert.deepEqual(scale(q("-2","3","space"),q("-3","4")),q("1","2","space"));
  assert.deepEqual(divide(q("-2","3","GE"),q("-4","3")),q("1","2","GE"));
  assert.deepEqual(subtract(q("2","3"),q("2","3")),q("0"));
});
test("equality and ordering distinguish exact near-one values despite Number collapse",()=>{
  const greater=q("9223372036854775807","9223372036854775806");
  assert.equal(Number(greater.numerator)/Number(greater.denominator),1);assert.equal(equal(greater,q("1")),false);assert.equal(compare(greater,q("1")),1);assert.equal(compare(q("1"),greater),-1);assert.equal(compare(q("-1","3"),q("-1","3")),0);
  assert.equal(equal(q("1","1","lb"),q("1","1","inch")),false);
});
for(const [n,d,down,up]of [["1","3","0","1"],["-1","3","-1","0"],["4","3","1","2"],["-4","3","-2","-1"],["0","1","0","0"],["-2","1","-2","-2"]])test(`explicit floor/ceiling ${n}/${d} preserve units`,()=>{
  assert.deepEqual(floor(q(n,d,"inch")),q(down,"1","inch"));assert.deepEqual(ceil(q(n,d,"inch")),q(up,"1","inch"));
});
test("cancellation precedes output bounds even when intermediate cross-products exceed them",()=>{
  const M=MAX_COMPONENT;
  assert.deepEqual(add(q("9223372036854775806",M),q("1",M)),q("1"));
  assert.deepEqual(add(q(M,"9223372036854775806"),q("1","9223372036854775806")),q("4611686018427387904","4611686018427387903"));
  assert.deepEqual(scale(q(M,"2","lb"),q("2",M)),q("1","1","lb"));
  assert.deepEqual(divide(q(M,"2","lb"),q(M,"2")),q("1","1","lb"));
  assert.deepEqual(add(q(M),q("-9223372036854775807")),q("0"));
});
test("both positive and negative magnitude extremes and maximum denominator round trip",()=>{
  for(const input of [q(MAX_COMPONENT),q("-9223372036854775807"),q("1",MAX_COMPONENT)])assert.deepEqual(admit(JSON.parse(JSON.stringify(input))),input);
  assert.throws(()=>admit(q("-9223372036854775808")),reason("quantity-limit"));
  assert.throws(()=>fraction("scalar","-9223372036854775808"),reason("quantity-limit"));
  assert.throws(()=>fraction("scalar","1","9223372036854775808"),reason("quantity-limit"));
});
test("unrepresentable arithmetic results and zero divisors stop without changing operands",()=>{
  const maximum=q(MAX_COMPONENT),tiny=q("1",MAX_COMPONENT),before=JSON.stringify([maximum,tiny]);
  for(const operation of [()=>add(maximum,q("1")),()=>subtract(q("-9223372036854775807"),q("1")),()=>scale(maximum,q("2")),()=>divide(tiny,maximum)])assert.throws(operation,reason("quantity-limit"));
  for(const operation of [()=>fraction("scalar","1","0"),()=>fraction("scalar","0","-0"),()=>divide(q("0"),q("0"))])assert.throws(operation,reason("quantity-zero-divisor"));
  assert.equal(JSON.stringify([maximum,tiny]),before);
});
test("arithmetic and ordering reject differing units and dimensional scale factors",()=>{
  for(const operation of [add,subtract,compare])assert.throws(()=>operation(q("0","1","lb"),q("0","1","inch")),reason("quantity-unit-mismatch"));
  for(const operation of [scale,divide])assert.throws(()=>operation(q("0","1","lb"),q("1","1","inch")),reason("quantity-unit-mismatch"));
});
for(const [field,value,code]of [
  ["version",2,"quantity-version"],["version","1","quantity-version"],["unit","constructor","quantity-unit"],["unit","__proto__","quantity-unit"],
  ["numerator",1,"quantity-canonical"],["numerator","-0","quantity-canonical"],["numerator","01","quantity-canonical"],["numerator","+1","quantity-canonical"],
  ["numerator","1.0","quantity-canonical"],["numerator","1e1","quantity-canonical"],["numerator","1".repeat(100000),"quantity-canonical"],
  ["denominator","0","quantity-canonical"],["denominator","-1","quantity-canonical"],["denominator","01","quantity-canonical"],["denominator","2","quantity-canonical"]
])test(`canonical import rejects ${field} ${String(value).length>40?`length ${value.length}`:JSON.stringify(value)}`,()=>assert.throws(()=>admit({...q("0"),[field]:value}),reason(code)));
test("canonical import rejects unreduced nonzero fractions",()=>assert.throws(()=>admit(q("2","4")),reason("quantity-canonical")));
test("unsupported record shapes reject without invoking getters or custom callbacks",()=>{
  let calls=0;const getter=()=>{calls++;return "1";};
  const accessor={...q("1")};Object.defineProperty(accessor,"numerator",{enumerable:true,get:getter});
  const hidden={...q("1")};Object.defineProperty(hidden,"numerator",{value:"1",enumerable:false});
  const extra={...q("1"),toJSON:getter},symbol={...q("1"),[Symbol("hidden")]:1},custom=Object.assign(Object.create({toString:getter}),q("1"));
  for(const input of [null,undefined,1,"1",[],new Date(),accessor,hidden,extra,symbol,custom,{...q("1"),extension:1},{version:1,unit:"scalar",numerator:"1"}])assert.throws(()=>admit(input),reason("quantity-shape"));
  assert.equal(calls,0);
});
test("invalid same-object or second operands are admitted before equality and zero shortcuts",()=>{
  let calls=0;const invalid={...q("1")};Object.defineProperty(invalid,"numerator",{enumerable:true,get(){calls++;return "1";}});
  assert.throws(()=>equal(invalid,invalid),reason("quantity-shape"));
  for(const operation of [equal,compare,add,subtract,scale,divide])assert.throws(()=>operation(q("0"),invalid),reason("quantity-shape"));
  assert.throws(()=>equal(q("1","1","lb"),{...q("1","1","inch"),denominator:"0"}),reason("quantity-canonical"));assert.equal(calls,0);
});
test("every operation leaves frozen canonical input records unchanged",()=>{
  const first=q("2","3","lb"),second=q("1","3","lb"),factor=q("3","2"),before=JSON.stringify([first,second,factor]);
  add(first,second);subtract(first,second);compare(first,second);equal(first,second);scale(first,factor);divide(first,factor);floor(first);ceil(first);admit(first);
  assert.equal(JSON.stringify([first,second,factor]),before);
});
test("decimal arithmetic characterizations differ from binary Numbers without implying a gameplay defect",()=>{
  assert.equal(Math.floor(.29*100),28);assert.deepEqual(scale(decimal("cent","0.29"),q("100")),q("29","1","cent"));
  assert.equal(.1+.2===.3,false);assert.deepEqual(add(decimal("scalar","0.1"),decimal("scalar","0.2")),q("3","10"));
});
test("the independently checked positive Classic example uses explicit scalar floor only",()=>{
  const {input,expected}=EXACT_QUANTITY_EXAMPLE,value=scale(fraction("scalar",input.base),fraction("scalar",input.factorNumerator,input.factorDenominator));
  assert.deepEqual(value,q(expected.numerator,expected.denominator));assert.deepEqual(floor(value),q(expected.floor));
});
