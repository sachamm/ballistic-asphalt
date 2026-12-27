// SPDX-License-Identifier: GPL-3.0-only
// Counting laps over a start/finish line (Sacha's ruling of December 25, 2026, issue #28). Dueltrack (1986)
// pp. 28-30 describes the starts and leaves the counting to the referee; this is our own bookkeeping.
//
// The GM marks the line with an area drawn across the track and gives the way the race runs. The line itself is
// the straight line through the middle of that area, square to the racing direction. A counter crosses it when
// the straight path between two of its positions passes over that line inside the area.
//
// Classic (2014) p. 5, in our words: the first to complete the whole course wins, whatever shape its vehicle is in. A
// race may name checkpoints, areas each lap must pass through in order, so a lap that cuts the course is not counted;
// and it may separate vehicles that finish in the same phase by who reached the line first along their phase's path.
import {finite} from "./validation.mjs";
import {pointInPolygon} from "./terrain.mjs";

export const MAX_LAPS=500;
export const MAX_CHECKPOINTS=8;
const SAME_INSTANT=1e-6;
const radians=angle=>angle*Math.PI/180;
// North is zero and angles grow clockwise, as in module/rules/geometry.mjs.
const unit=heading=>({x:Math.sin(radians(heading)),y:-Math.cos(radians(heading))});
const number=value=>Math.round(value*1e6)/1e6;

// A new race record. `points` is the line area's outline in tabletop inches; `checkpoints` are the course's areas in
// the order a lap passes them, each {region, name, points}; `tieBreak` separates finishers of the same phase.
export function newRace({scene,region,name="",points,heading,laps,checkpoints=[],tieBreak=false}) {
  if(typeof scene!=="string"||!scene)throw new RangeError("A race needs a scene.");
  if(typeof region!=="string"||!region)throw new RangeError("Choose the Region that marks the start/finish line.");
  if(!Array.isArray(points)||points.length<3)throw new RangeError("The start/finish line's Region needs an area.");
  const outline=points.flatMap(point=>[number(finite(point.x,"Line x")),number(finite(point.y,"Line y"))]);
  if(!Array.isArray(checkpoints)||checkpoints.length>MAX_CHECKPOINTS)throw new RangeError(`A race has at most ${MAX_CHECKPOINTS} checkpoints.`);
  const course=checkpoints.map((checkpoint,index)=>{
    if(typeof checkpoint?.region!=="string"||!checkpoint.region||!Array.isArray(checkpoint.points)||checkpoint.points.length<3)throw new RangeError(`Checkpoint ${index+1}'s Region needs an area.`);
    if(checkpoint.region===region)throw new RangeError("The start/finish line cannot also be a checkpoint.");
    if(checkpoint.region===checkpoints[index-1]?.region)throw new RangeError("Two checkpoints in a row must be different Regions.");
    return {region:checkpoint.region,name:String(checkpoint.name||`checkpoint ${index+1}`),outline:checkpoint.points.flatMap(point=>[number(finite(point.x,"Checkpoint x")),number(finite(point.y,"Checkpoint y"))])};
  });
  return {...(course.length?{checkpoints:course}:{}),...(tieBreak===true?{tieBreak:true}:{}),scene,region,name:String(name),heading:((finite(heading,"Racing direction")%360)+360)%360,laps:finite(laps,"Laps",{min:1,max:MAX_LAPS,integer:true}),outline,entries:[]};
}
const outlineOf=area=>{const points=[];for(let index=0;index<area.outline.length;index+=2)points.push({x:area.outline[index],y:area.outline[index+1]});return points;};
// The middle of the line's area: the mean of its corners.
function middle(points){return {x:points.reduce((sum,point)=>sum+point.x,0)/points.length,y:points.reduce((sum,point)=>sum+point.y,0)/points.length};}

// Where a straight path first lies inside an area, as a share of the path from `after` on, or null if it never does.
export function areaReached(area,from,to,after=0) {
  const points=outlineOf(area),dx=to.x-from.x,dy=to.y-from.y,cuts=[after,1];
  for(let index=0;index<points.length;index++) {
    const a=points[index],b=points[(index+1)%points.length],ex=b.x-a.x,ey=b.y-a.y,cross=dx*ey-dy*ex;
    if(Math.abs(cross)<1e-12)continue;
    const along=((a.x-from.x)*ey-(a.y-from.y)*ex)/cross,side=((a.x-from.x)*dy-(a.y-from.y)*dx)/cross;
    if(side>=0&&side<=1&&along>=after&&along<=1)cuts.push(along);
  }
  cuts.sort((a,b)=>a-b);
  const inside=share=>pointInPolygon({x:from.x+dx*share,y:from.y+dy*share},points);
  // Between two cuts the path stays on one side of the outline, so its middle tells.
  for(let index=0;index<cuts.length;index++)if(inside(cuts[index])||(index+1<cuts.length&&inside((cuts[index]+cuts[index+1])/2)))return cuts[index];
  return null;
}

// +1 for a crossing in the racing direction, -1 for one against it, 0 for none.
export const lineCrossing=(race,from,to)=>crossingOf(race,from,to).sign;
// The crossing with its share of the path, from 0 to 1.
export function crossingOf(race,from,to) {
  const points=outlineOf(race),centre=middle(points),way=unit(race.heading);
  const ahead=point=>(point.x-centre.x)*way.x+(point.y-centre.y)*way.y,before=ahead(from),after=ahead(to);
  const sign=before<0&&after>=0?1:before>=0&&after<0?-1:0;
  if(!sign)return {sign:0,part:null};
  const part=before/(before-after),at={x:from.x+(to.x-from.x)*part,y:from.y+(to.y-from.y)*part};
  return pointInPolygon(at,points)?{sign,part}:{sign:0,part:null};
}

// A vehicle's first crossing starts its first lap; each later one completes a lap.
export const lapsDone=entry=>Math.max(0,(entry?.crossings??0)-1);
export const ordinal=place=>`${place}${place%100>=11&&place%100<=13?"th":["th","st","nd","rd"][place%10]??"th"}`;

// A counter's path through the checkpoints its lap still has to pass, in order, between two shares of the path.
function passCheckpoints(race,entry,from,to,after,until) {
  const course=race.checkpoints??[];
  let at=after;
  while(entry.crossings>=1&&(entry.passed??0)<course.length) {
    const reached=areaReached(course[entry.passed??0],from,to,at);
    if(reached===null||reached>until)return;
    entry.passed=(entry.passed??0)+1;at=reached;
  }
}

// One phase of a race: `positions` are the vehicle counters on the race's scene, [{key, name, x, y}] in inches.
// Returns the updated record and what happened, in our words. The record is not changed in place.
export function raceStep(race,positions,{turn,phase}) {
  const next=structuredClone(race),reports=[],finishers=[];
  const placed=next.entries.filter(entry=>entry.place!=null).length;
  for(const position of positions) {
    if(typeof position.key!=="string"||!position.key)throw new RangeError("A race entry needs its vehicle.");
    const at={x:number(finite(position.x,"Counter x")),y:number(finite(position.y,"Counter y"))};
    let entry=next.entries.find(item=>item.key===position.key);
    if(!entry){next.entries.push({key:position.key,name:String(position.name??""),at,crossings:0,place:null});continue;}
    const from=entry.at,{sign:crossed,part}=entry.place==null?crossingOf(next,from,at):{sign:0,part:null};
    entry.at=at;entry.name=String(position.name??entry.name);
    const course=next.checkpoints??[];
    if(course.length&&entry.place==null)passCheckpoints(next,entry,from,at,0,part??1);
    if(!crossed)continue;
    if(crossed<0) {
      // Backing over the line undoes the last crossing: first one that did not count, then a counted one, whose lap had
      // passed every checkpoint.
      if((entry.missed??0)>0)entry.missed-=1;
      else {entry.crossings-=1;if(course.length)entry.passed=entry.crossings>=1?course.length:0;}
      // It is on the same lap again, and may reach the next checkpoint before the phase ends.
      passCheckpoints(next,entry,from,at,part,1);
      reports.push(`${entry.name} crosses the line the wrong way`);continue;
    }
    if(entry.crossings>=1&&(entry.passed??0)<course.length) {
      const {name}=course[entry.passed??0];
      entry.missed=(entry.missed??0)+1;
      passCheckpoints(next,entry,from,at,part,1);
      reports.push(`${entry.name} crosses the line without passing ${name}, so the lap does not count yet`);continue;
    }
    entry.crossings+=1;
    if(course.length){entry.passed=0;entry.missed=0;passCheckpoints(next,entry,from,at,part,1);}
    const done=lapsDone(entry);
    if(entry.crossings<1)continue;
    if(entry.crossings===1){reports.push(`${entry.name} starts lap 1 of ${next.laps}`);continue;}
    if(done>=next.laps){finishers.push({entry,part});continue;}
    reports.push(`${entry.name} completes lap ${done} and starts lap ${done+1} of ${next.laps}${done+1===next.laps?", the final lap":""}`);
  }
  // Vehicles finishing in the same phase are level, and the GM separates them, unless the race separates them by how
  // much of its phase's path each had covered at the line. Those at the line together are still level.
  finishers.sort((a,b)=>a.part-b.part);
  const groups=[];
  for(const finisher of finishers) {
    const last=groups.at(-1);
    if(last&&(!next.tieBreak||finisher.part-last[0].part<=SAME_INSTANT))last.push(finisher);else groups.push([finisher]);
  }
  let place=placed+1;
  for(const group of groups) {
    for(const {entry} of group)Object.assign(entry,{place,turn,phase});
    const names=next.entries.filter(entry=>group.some(finisher=>finisher.entry===entry)).map(entry=>entry.name);
    if(names.length===1)reports.push(`${names[0]} finishes ${ordinal(place)}`);
    else reports.push(`${names.join(" and ")} finish level in ${ordinal(place)} place in the same phase; the GM separates them`);
    place+=group.length;
  }
  return {race:next,reports};
}

// The GM puts one vehicle's count right by hand. `standing` is "none" (not yet over the line), a number of laps
// completed from 0 to one short of the race, or "finished". A vehicle taken out of the finishers gives its place
// back: everyone placed after it moves up one, and a vehicle level with it keeps the place. A vehicle finished by hand
// takes the place after the finishers so far. Its recorded position is kept, so the next phase counts on from it.
// Returns the updated record and a report. The record is not changed in place.
export function correctLaps(race,key,standing,{turn,phase}) {
  const next=structuredClone(race),entry=next.entries.find(item=>item.key===key);
  if(!entry)throw new RangeError("Choose a vehicle that is entered in the race.");
  const finished=standing==="finished",none=standing==="none";
  const laps=finished||none?null:finite(typeof standing==="number"||(typeof standing==="string"&&standing.trim())?Number(standing):NaN,"Laps completed",{min:0,max:next.laps-1,integer:true});
  if(entry.place!=null&&!finished) {
    const left=entry.place;
    delete entry.turn;delete entry.phase;entry.place=null;
    for(const item of next.entries)if(item.place!=null&&item.place>left)item.place-=1;
  }
  if(finished) {
    if(entry.place==null)Object.assign(entry,{place:next.entries.filter(item=>item.place!=null).length+1,turn,phase});
    entry.crossings=next.laps+1;
  } else entry.crossings=none?0:laps+1;
  // The corrected lap starts afresh: its checkpoints are all still to pass.
  if(next.checkpoints?.length){entry.passed=0;entry.missed=0;}
  const label=finished?`finished ${ordinal(entry.place)}`:none?"not yet over the line":`lap ${laps+1} of ${next.laps}`;
  return {race:next,report:`${entry.name||"The vehicle"}: the GM sets its race count to ${label}.`};
}
// What the GM may set a vehicle's count to.
export function lapChoices(race) {
  return [{value:"none",label:"not yet over the line"},...Array.from({length:race.laps},(_,done)=>({value:String(done),label:`${done} lap${done===1?"":"s"} completed (on lap ${done+1})`})),{value:"finished",label:"finished"}];
}

// The running order: finishers by place, then the rest by laps done.
export function raceStandings(race) {
  return [...race.entries].sort((a,b)=>(a.place??Infinity)-(b.place??Infinity)||b.crossings-a.crossings).map(entry=>({key:entry.key,name:entry.name,place:entry.place,laps:lapsDone(entry),started:entry.crossings>=1,
    label:entry.place!=null?`finished ${ordinal(entry.place)}`:entry.crossings>=1?`lap ${Math.min(lapsDone(entry)+1,race.laps)} of ${race.laps}${race.checkpoints?.length?`, ${entry.passed??0} of ${race.checkpoints.length} checkpoints passed`:""}`:"not yet over the line"}));
}
