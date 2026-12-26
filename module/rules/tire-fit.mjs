// SPDX-License-Identifier: GPL-3.0-only
import {isOversizedBody} from "./oversized.mjs";
import {isDragster} from "./drag-racing.mjs";
import {isCarTrailer,isMiniTrailer,trailerWheels} from "./car-trailers.mjs";
import {isSemiTrailer,semiTrailerWheels} from "./big-rigs.mjs";

// Classic p. 50. Wheel order follows wheelPositions: two front, then all rear.
export const TIRE_FLAGS=["steelbelt","radial","offroad","tireFireproof","slick","snowTire"];
export const tireType=spec=>({tire:spec?.tire??"",...Object.fromEntries(TIRE_FLAGS.map(key=>[key,Boolean(spec?.[key])]))});
export const tireSize=(body,index=null)=>isOversizedBody(body)?"truck":isMiniTrailer(body)||(isDragster(body)&&index!==null&&index<2)?"cycle":["luxury","wagon"].includes(body)?"luxury":["pickup","camper","van"].includes(body)?"pickup":body;
export const splitAxles=design=>[4,6].includes(design.wheels??4)&&!isOversizedBody(design.body)&&!isCarTrailer(design.body)&&!/^(cycle|trike)/.test(design.body);
export function wheelSpec(design,index) {
  if(!splitAxles(design))return (isCarTrailer(design.body)||isSemiTrailer(design.body))?(design.wheelTires?.find(entry=>entry.index===index)??design):design;
  return design.wheelTires?.find(entry=>entry.index===index)??(index>=2&&design.rearTires?.tire?design.rearTires:design);
}
export function wheelSpecs(design) {
  const length=isCarTrailer(design.body)?trailerWheels(design.body):isSemiTrailer(design.body)?semiTrailerWheels(design.trailerFrontWheels??0):isOversizedBody(design.body)?10:/^cycle/.test(design.body)?2:/^trike/.test(design.body)?3:
    [2,3,4,6,8,10,12].includes(design.wheels)?design.wheels:4;
  return Array.from({length},(_,index)=>wheelSpec(design,index));
}
// Uniform sets retain the scalar facts recorded in older pending landings.
export function tireFact(design,read) {
  const values=wheelSpecs(design).map(read);
  return values.every(value=>value===values[0])?values[0]:values;
}
export const allTires=(design,key)=>wheelSpecs(design).every(spec=>spec[key]);
export const sameType=(a,b)=>a.tire===b.tire&&TIRE_FLAGS.every(key=>Boolean(a[key])===Boolean(b[key]));
export const mismatchedAxle=specs=>[specs.slice(0,2),specs.slice(2)].some(group=>group.some(spec=>!sameType(spec,group[0])));

// Keep the original flat fields as the front (and default rear) specification.
// An individual replacement is sparse and stays in effect through rebuilds.
export function tireLayout(design) {
  const rearTires=design.rearTires?.tire?tireType(design.rearTires):null;
  const wheelTires=(design.wheelTires??[]).map(spec=>({index:spec.index,...tireType(spec)}));
  return {...tireType(design),...(rearTires?{rearTires}:{}),...(wheelTires.length?{wheelTires}:{})};
}
export function refitLayout(design,axle,spec) {
  const front=axle==="rear"?tireType(design):spec;
  const rear=axle==="front"?tireType(design.rearTires?.tire?design.rearTires:design):spec;
  const wheelTires=(design.wheelTires??[]).filter(({index})=>axle==="front"?index>=2:axle==="rear"&&index<2);
  return {...front,rearTires:tireType(sameType(front,rear)?null:rear),wheelTires};
}
export const carriedTires=stock=>(stock??[]).filter(entry=>entry.system?.kind==="tire"&&entry.carried).map(entry=>({
  name:entry.name??"Spare tire",type:"component",system:{kind:"tire",location:"cargo",spaces:1,weight:entry.system.weight,cost:entry.system.cost}
}));
