// SPDX-License-Identifier: GPL-3.0-only
// Counting laps over a start/finish line (Sacha's ruling of December 25, 2026, issue #28). Dueltrack (1986)
// pp. 28-30 describes the starts and leaves the counting to the referee; this is our own bookkeeping.
//
// The GM marks the line with an area drawn across the track and gives the way the race runs. The line itself is
// the straight line through the middle of that area, square to the racing direction. A counter crosses it when
// the straight path between two of its positions passes over that line inside the area.
import {finite} from "./validation.mjs";
import {pointInPolygon} from "./terrain.mjs";

export const MAX_LAPS=500;
const radians=angle=>angle*Math.PI/180;
// North is zero and angles grow clockwise, as in module/rules/geometry.mjs.
const unit=heading=>({x:Math.sin(radians(heading)),y:-Math.cos(radians(heading))});
const number=value=>Math.round(value*1e6)/1e6;

// A new race record. `points` is the line area's outline in tabletop inches.
export function newRace({scene,region,name="",points,heading,laps}) {
  if(typeof scene!=="string"||!scene)throw new RangeError("A race needs a scene.");
  if(typeof region!=="string"||!region)throw new RangeError("Choose the Region that marks the start/finish line.");
  if(!Array.isArray(points)||points.length<3)throw new RangeError("The start/finish line's Region needs an area.");
  const outline=points.flatMap(point=>[number(finite(point.x,"Line x")),number(finite(point.y,"Line y"))]);
  return {scene,region,name:String(name),heading:((finite(heading,"Racing direction")%360)+360)%360,laps:finite(laps,"Laps",{min:1,max:MAX_LAPS,integer:true}),outline,entries:[]};
}
const outlineOf=race=>{const points=[];for(let index=0;index<race.outline.length;index+=2)points.push({x:race.outline[index],y:race.outline[index+1]});return points;};
// The middle of the line's area: the mean of its corners.
function middle(points){return {x:points.reduce((sum,point)=>sum+point.x,0)/points.length,y:points.reduce((sum,point)=>sum+point.y,0)/points.length};}

// +1 for a crossing in the racing direction, -1 for one against it, 0 for none.
export function lineCrossing(race,from,to) {
  const points=outlineOf(race),centre=middle(points),way=unit(race.heading);
  const ahead=point=>(point.x-centre.x)*way.x+(point.y-centre.y)*way.y,before=ahead(from),after=ahead(to);
  const sign=before<0&&after>=0?1:before>=0&&after<0?-1:0;
  if(!sign)return 0;
  const part=before/(before-after),at={x:from.x+(to.x-from.x)*part,y:from.y+(to.y-from.y)*part};
  return pointInPolygon(at,points)?sign:0;
}

// A vehicle's first crossing starts its first lap; each later one completes a lap.
export const lapsDone=entry=>Math.max(0,(entry?.crossings??0)-1);
export const ordinal=place=>`${place}${place%100>=11&&place%100<=13?"th":["th","st","nd","rd"][place%10]??"th"}`;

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
    const crossed=entry.place==null?lineCrossing(next,entry.at,at):0;
    entry.at=at;entry.name=String(position.name??entry.name);
    if(!crossed)continue;
    entry.crossings+=crossed;
    const done=lapsDone(entry);
    if(crossed<0){reports.push(`${entry.name} crosses the line the wrong way`);continue;}
    if(entry.crossings<1)continue;
    if(entry.crossings===1){reports.push(`${entry.name} starts lap 1 of ${next.laps}`);continue;}
    if(done>=next.laps){finishers.push(entry);continue;}
    reports.push(`${entry.name} completes lap ${done} and starts lap ${done+1} of ${next.laps}${done+1===next.laps?", the final lap":""}`);
  }
  // Vehicles finishing in the same phase are level; the GM separates them.
  for(const entry of finishers)Object.assign(entry,{place:placed+1,turn,phase});
  if(finishers.length===1)reports.push(`${finishers[0].name} finishes ${ordinal(placed+1)}`);
  else if(finishers.length)reports.push(`${finishers.map(entry=>entry.name).join(" and ")} finish level in ${ordinal(placed+1)} place in the same phase; the GM separates them`);
  return {race:next,reports};
}

// The GM puts one vehicle's count right by hand. `standing` is "none" (not yet over the line), a number of laps
// completed from 0 to one short of the race, or "finished". A vehicle taken out of the finishers gives its place
// back: everyone placed after it moves up, unless another vehicle shares that place. A vehicle finished by hand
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
    if(!next.entries.some(item=>item.place===left))for(const item of next.entries)if(item.place!=null&&item.place>left)item.place-=1;
  }
  if(finished) {
    if(entry.place==null)Object.assign(entry,{place:next.entries.filter(item=>item.place!=null).length+1,turn,phase});
    entry.crossings=next.laps+1;
  } else entry.crossings=none?0:laps+1;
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
    label:entry.place!=null?`finished ${ordinal(entry.place)}`:entry.crossings>=1?`lap ${Math.min(lapsDone(entry)+1,race.laps)} of ${race.laps}`:"not yet over the line"}));
}
