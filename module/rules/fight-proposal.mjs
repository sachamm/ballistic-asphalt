// SPDX-License-Identifier: GPL-3.0-only
// The awards proposed after a fight, with the GM's corrections (issue #590; Classic 2014 pp. 38-39, 41-43). The proposal
// is worked out from the saved facts each time, so a correction to a fact changes every award that hangs on it.
import {choice,finite} from "./validation.mjs";
import {FIGHT_KINDS,DEATHS,OUT_REASONS,JUDGED_AWARDS,TABLE_PRESTIGE_MAX,WITNESS_CHANCE,witnessed,fightAwards,awardTotals,aceMilestones} from "./fight-awards.mjs";

export const SEEN=Object.freeze({roll:"By the TV crew roll",yes:"Seen",no:"Not seen"});
// How a vehicle, or someone on foot, came out of the fight.
export const VEHICLE_RESULTS=Object.freeze({standing:"Still in the fight",escaped:"Got away",...Object.fromEntries(Object.entries(OUT_REASONS).map(([key,label])=>[key,`Beaten: ${label}`]))});
export const FOOT_RESULTS=Object.freeze({standing:"Still in the fight",left:"Got away",downed:"Downed"});
export const FATES=Object.freeze({alive:"Alive",...Object.fromEntries(Object.entries(DEATHS).map(([key,{label}])=>[key,label]))});

/** A report's facts as the form shows them before any correction. */
export function recordedCorrections(report) {
  // A result already recorded keeps its credit, also when that is nobody's. One the GM adds starts from the last foe to strike.
  const from=by=>by?.vehicle??by?.person??"",credit=entry=>from(entry.out?entry.out.by:entry.foe);
  // Someone who came in a vehicle has its side, whatever that is corrected to, unless theirs is another.
  const sideOf=entry=>report.vehicles.some(vehicle=>vehicle.id===entry.ride&&vehicle.side===entry.side)?"":entry.side;
  return {
    kind:report.kind??"road",seen:Number.isInteger(report.crewDie)?"roll":"no",chance:WITNESS_CHANCE,
    vehicles:report.vehicles.map(entry=>({id:entry.id,side:entry.side,result:entry.out?.reason??"standing",by:credit(entry)})),
    people:report.people.map(entry=>({id:entry.id,side:sideOf(entry),result:entry.out?"downed":"standing",by:credit(entry),fate:entry.dead?"ordinary":"alive"})),
    dropped:[],extra:[]
  };
}

// The attack credited with a result: the recorded one while its source is unchanged, otherwise that vehicle's or person's own.
function credited(entry,by,vehicles,people) {
  if(!by)return null;
  if((entry.out?.by?.vehicle??entry.out?.by?.person)===by)return entry.out.by;
  const vehicle=vehicles.get(by),{aboard:_aboard,...foe}=entry.foe??{},last=(foe.vehicle??foe.person)===by?foe:null;
  if(vehicle)return {vehicle:by,person:vehicle.gunners[0]??vehicle.driver?.person??null,skill:"gunnery",hand:false,...last,driver:vehicle.driver,crew:[...vehicle.crew]};
  if(!people.has(by))throw new Error("Choose who gets the credit from the vehicles and people of this fight.");
  return {vehicle:null,person:by,skill:"handgunner",hand:true,...last,driver:null,crew:[]};
}
const sideText=value=>{const text=String(value??"").trim();if(text.length>60)throw new Error("Shorten the name of a side to 60 characters.");return text;};
const known=(list,label,ids)=>{const map=new Map();for(const entry of list??[]){if(!ids.has(entry.id)||map.has(entry.id))throw new Error(`This list of ${label} does not match the fight.`);map.set(entry.id,entry);}return map;};

/** The facts with the GM's corrections, as fightAwards() takes them. */
export function correctedFacts(report,corrections) {
  const vehicles=new Map(report.vehicles.map(entry=>[entry.id,entry])),people=new Map(report.people.map(entry=>[entry.id,entry]));
  const base=recordedCorrections(report),changes={...base,...corrections};
  const cars=known(changes.vehicles,"vehicles",vehicles),persons=known(changes.people,"people",people);
  const kind=choice(changes.kind,Object.keys(FIGHT_KINDS),"kind of fight"),seen=choice(changes.seen,Object.keys(SEEN),"answer about the TV crew");
  if(kind==="road"&&seen==="roll"&&!Number.isInteger(report.crewDie))throw new Error("No TV crew roll was saved for this fight. Choose whether it was seen.");
  const counts=kind==="arena"||(seen==="roll"?witnessed({kind,die:report.crewDie,chance:changes.chance}):seen==="yes");
  const vehicleFacts=report.vehicles.map(entry=>{
    const change=cars.get(entry.id);if(!change)return entry;
    const result=choice(change.result,Object.keys(VEHICLE_RESULTS),"result of a vehicle"),side=sideText(change.side),beaten=Object.hasOwn(OUT_REASONS,result);
    return {...entry,side,left:result==="escaped",out:beaten?{reason:result,by:credited(entry,change.by,vehicles,people),aboard:entry.out?.aboard??entry.foe?.aboard??entry.aboard}:null,salvageable:beaten&&(entry.out?.reason===result?entry.salvageable:result!=="destroyed")};
  });
  const personFacts=report.people.map(entry=>{
    const change=persons.get(entry.id);if(!change)return entry;
    const result=choice(change.result,Object.keys(FOOT_RESULTS),"result of a person"),fate=choice(change.fate,Object.keys(FATES),"fate of a person"),side=sideText(change.side);
    return {...entry,side,left:result==="left",out:result==="downed"?{by:credited(entry,change.by,vehicles,people)}:null,dead:fate!=="alive",death:fate==="alive"?"ordinary":fate};
  });
  return {kind,counts,vehicles:vehicleFacts,people:personFacts,attacks:report.attacks};
}

// What the GM adds for one person: {person, type, amount, key, skill?}. Points can go to the living only, and prestige
// only when the fight counted; an adjustment is the GM's own figure and is always taken.
function extraLine(entry,counts,dead) {
  const {key}=entry,amount=finite(entry.amount,"Award",{integer:true});if(!amount)return null;
  if(Object.hasOwn(JUDGED_AWARDS,key)){const {label,min,max}=JUDGED_AWARDS[key];if(dead)throw new Error("Someone who died earns no skill points.");return {type:"general",amount:finite(amount,label,{min,max,integer:true}),key,label};}
  if(key==="table"){if(!counts)throw new Error("Nobody saw this fight, so the table has no prestige to give for it.");return {type:"prestige",amount:finite(amount,"The table's vote",{min:0,max:TABLE_PRESTIGE_MAX,integer:true}),key,label:"The table's vote"};}
  if(key!=="adjust")throw new Error("Unknown award.");
  const type=choice(entry.type,["general","prestige","specific"],"award type");
  return {type,amount,key,label:"GM's adjustment",...(type==="specific"?{skill:entry.skill}:{})};
}

/**
 * The whole proposal: {kind, counts, winner, outnumbered, people:[{id,name,winner,kills,lines,totals}]}. Each line has a
 * `ref` that names it for the GM to leave out, and `kept`. Totals and kills take the kept lines only.
 */
export function proposeAwards(report,corrections={}) {
  const facts=correctedFacts(report,corrections),result=fightAwards({...facts,ruleset:report.ruleset}),{dropped=[],extra=[]}=corrections;
  const rows=new Map(result.people.map(row=>[row.id,row])),people=new Map(facts.people.map(entry=>[entry.id,entry]));
  for(const entry of [...dropped,...extra])if(!people.has(entry.person))throw new Error("Choose the people of this fight.");
  return {...result,kind:facts.kind,counts:facts.counts,people:facts.people.map(entry=>{
    const row=rows.get(entry.id)??{id:entry.id,name:entry.name,winner:false,kills:0,lines:[]},out=new Set(dropped.filter(item=>item.person===entry.id).map(item=>item.ref)),seen=new Map();
    const lines=[...row.lines,...extra.filter(item=>item.person===entry.id).map(item=>extraLine(item,facts.counts,entry.dead)).filter(Boolean)].map(line=>{
      const name=[line.key,line.type,line.skill??"",line.label].join("|"),n=(seen.get(name)??0)+1;seen.set(name,n);
      const ref=`${name}|${n}`;return {...line,ref,kept:!out.has(ref)};
    });
    // Leaving out a kill can take away the ace it made.
    const kills=row.kills-lines.filter(line=>line.key==="kill"&&!line.kept).length,reached=aceMilestones(entry.kills??0,kills).map(line=>line.key);
    const shown=lines.filter(line=>!["ace","doubleAce"].includes(line.key)||reached.includes(line.key));
    return {...row,lines:shown,kills,totals:awardTotals(shown.filter(line=>line.kept))};
  })};
}

/** The form's fields, by name, read back as corrections. Fields of the lists are numbered as the report lists them. */
export function correctionsFrom(report,values) {
  const text=name=>String(values[name]??""),number=(name,label)=>{const raw=text(name).trim();if(raw==="")return 0;const value=Number(raw);if(!Number.isInteger(value))throw new Error(`${label}: enter a whole number.`);return value;};
  const base=recordedCorrections(report),has=name=>Object.hasOwn(values,name),dropped=[],extra=[];
  const read=(prefix,entry,keys)=>({...entry,...Object.fromEntries(keys.filter(key=>has(`${prefix}.${key}`)).map(key=>[key,text(`${prefix}.${key}`)]))});
  report.people.forEach((person,index)=>{
    const start=`keep.${index}.`;
    for(const [name,value] of Object.entries(values))if(name.startsWith(start)&&!value)dropped.push({person:person.id,ref:name.slice(start.length)});
    for(const [key,{label,min,max}] of Object.entries(JUDGED_AWARDS)){const name=`judged.${index}.${key}`,amount=min===max?(values[name]?min:0):number(name,label);if(amount)extra.push({person:person.id,key,amount});}
    const table=number(`table.${index}`,"The table's vote");if(table)extra.push({person:person.id,key:"table",amount:table});
    for(const type of ["prestige","general","specific"]){const amount=number(`adjust.${index}.${type}`,"GM's adjustment");const skill=type==="specific"?text(`adjust.${index}.skill`):"";
      // A skill picked before its amount is typed is kept with 0, which awards nothing.
      if(amount||skill&&skill!=="driving")extra.push({person:person.id,key:"adjust",type,amount,...(type==="specific"?{skill}:{})});}
  });
  return {
    kind:has("kind")?text("kind"):base.kind,seen:has("seen")?text("seen"):base.seen,chance:has("chance")?number("chance","Chance of a TV crew"):base.chance,
    vehicles:base.vehicles.map((entry,index)=>read(`vehicle.${index}`,entry,["side","result","by"])),
    people:base.people.map((entry,index)=>read(`person.${index}`,entry,["side","result","by","fate"])),
    dropped,extra
  };
}
