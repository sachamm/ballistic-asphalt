// SPDX-License-Identifier: GPL-3.0-only
import {finite,choice,die} from "./validation.mjs";
import {CLASSIC_RULESET,isDeluxeRuleset,phasesPerTurn} from "./ruleset.mjs";
import {characterSkill} from "./characters.mjs";
import {heightModifier} from "./turrets.mjs";
import {FEET_PER_INCH} from "./jumping.mjs";
import {counterCorners} from "./geometry.mjs";
const point=value=>{finite(value.x,"Point X");finite(value.y,"Point Y");return value;};
function stampFor(state,ruleset=CLASSIC_RULESET) {
  const perTurn=phasesPerTurn(ruleset);
  finite(state.turn,"Turn",{min:1,integer:true});
  finite(state.phase,"Phase",{min:1,max:perTurn,integer:true});
  return (state.turn-1)*perTurn+state.phase-1;
}
const delayBounds=ruleset=>isDeluxeRuleset(ruleset)?{min:0,max:5}:{min:1,max:5};
export const GRENADE_MAX_THROW_RANGE=5;
export const GRENADE_FLIGHT_PHASES=5;
export const GRENADE_TIMER_SETTING_PHASES=5;
export const GRENADE_IMPACT_FUSE_COST=50;
export const GRENADE_RADIO_TRIGGER_COST=50;
export const GRENADE_RADIO_TRIGGER_SOURCE=Object.freeze({publication:"catalog-2039-1989",page:32});
export const GRENADE_FUSES=Object.freeze(["timer","impact","radio"]);
export function grenadeSkill(system) {
  const level=characterSkill(system,"handgunner");return Math.max(0,level)-(system.health.value===2?2:0);
}
// Classic p. 37. Count full ten-foot steps, in either direction.
export function throwHeight(differenceFeet) {
  finite(differenceFeet,"Throw height");
  const height=heightModifier(Math.abs(differenceFeet));
  return height?{height}:{};
}
export function grenadeRangeModifier(range,{maxRange=GRENADE_MAX_THROW_RANGE}={}) {
  finite(range,"Grenade range",{min:0});finite(maxRange,"Maximum grenade range",{min:0});
  if(range>maxRange+1e-8)throw new Error(`Thrown grenades reach at most ${maxRange===5?"five":maxRange} inches.`);
  if(range<1)return 4;
  const penalty=Math.floor(range/4);
  return penalty?-penalty:0;
}
export function grenadeFuseConfig({fuse="timer",delay=1,baseCost=0,ruleset=CLASSIC_RULESET}={}) {
  choice(fuse,GRENADE_FUSES,"grenade fuse");
  const bounds=delayBounds(ruleset);
  finite(delay,"Grenade delay",{...bounds,integer:true});
  finite(baseCost,"Grenade base cost",{min:0});
  const impactFuseCost=fuse==="impact"?GRENADE_IMPACT_FUSE_COST:0;
  const radioTriggerCost=fuse==="radio"?GRENADE_RADIO_TRIGGER_COST:0;
  return {fuse,delay,impactFuseCost,...(fuse==="radio"?{radioTriggerCost}:{}),totalCost:baseCost+impactFuseCost+radioTriggerCost};
}
export function grenadeTimerSetting(state,{fuse="timer",delay=1,currentDelay=1,ruleset=CLASSIC_RULESET}={}) {
  choice(fuse,GRENADE_FUSES,"grenade fuse");
  const bounds=delayBounds(ruleset),perTurn=phasesPerTurn(ruleset);
  finite(delay,"Grenade delay",{...bounds,integer:true});
  finite(currentDelay,"Current grenade delay",{...bounds,integer:true});
  if(fuse==="impact")throw new Error("An impact fuse replaces the timer.");
  if(fuse==="radio")throw new Error("A radio trigger replaces the timer.");
  const startedAt=stampFor(state,ruleset);
  return {startedAt,completesAt:startedAt+perTurn,delay,previous:currentDelay,unchanged:delay===currentDelay};
}
export function grenadeSchedule(state,{delay=1,fuse="timer",placed=false,flightPhases,ruleset=CLASSIC_RULESET}={}) {
  choice(fuse,GRENADE_FUSES,"grenade fuse");
  const bounds=delayBounds(ruleset),perTurn=phasesPerTurn(ruleset);
  finite(delay,"Grenade delay",{...bounds,integer:true});
  const flight=flightPhases??perTurn;
  finite(flight,"Grenade flight phases",{min:0,integer:true});
  const activatedAt=stampFor(state,ruleset),landsAt=activatedAt+(placed?0:flight),stopsAt=activatedAt+delay*perTurn;
  return {activatedAt,landsAt,detonatesAt:fuse==="radio"?null:fuse==="impact"?landsAt:Math.floor(stopsAt/perTurn)*perTurn+(perTurn-1)};
}
export function grenadePhaseStatus(grenade,state,{endPhase=false,ruleset=CLASSIC_RULESET}={}) {
  choice(grenade.status,["flying","landed","detonated"],"grenade status");
  choice(grenade.fuse,GRENADE_FUSES,"grenade fuse");
  finite(grenade.landsAt,"Grenade landing phase",{min:0,integer:true});
  const now=stampFor(state,ruleset);
  if(grenade.fuse==="radio") {
    const shouldLand=grenade.status==="flying"&&grenade.landsAt<=now;
    return {now,shouldLand,shouldDetonate:false,phasesUntilLanding:Math.max(0,grenade.landsAt-now),phasesUntilDetonation:null};
  }
  finite(grenade.detonatesAt,"Grenade detonation phase",{min:0,integer:true});
  // A timer that runs out in flight (a grenade thrown out of a vehicle late in
  // its timer) brings it down at that phase end, where it goes off.
  const shouldLand=grenade.status==="flying"&&(grenade.landsAt<=now||Boolean(endPhase)&&grenade.fuse==="timer"&&grenade.detonatesAt<=now);
  const effectiveStatus=shouldLand?"landed":grenade.status;
  const shouldDetonate=effectiveStatus==="landed"&&(grenade.fuse==="impact"||Boolean(endPhase)&&grenade.detonatesAt<=now);
  return {now,shouldLand,shouldDetonate,phasesUntilLanding:Math.max(0,grenade.landsAt-now),phasesUntilDetonation:Math.max(0,grenade.detonatesAt-now)};
}
export function grenadeDeviation({dice,total,required=9,fromVehicle=false}) {
  finite(dice,"Landing dice",{min:2,max:12,integer:true});finite(total,"Landing total");finite(required,"Landing threshold",{min:2});
  if(fromVehicle&&dice<=3)return {disaster:true,exact:false};
  if(dice===12)return {disaster:false,exact:true};
  const missed=Math.max(0,required-total);
  const [formula,minimum]=missed<=0?["1d6-3",0]:missed<=1?["1d6-1",1]:missed<=2?["1d6+1",0]:missed<=3?["2d6-2",1]:missed<=5?["2d6+3",0]:["3d6",8];
  return {disaster:false,exact:false,formula,minimum};
}
// A shot at the ground that misses strays as a grenade does (Classic p. 27; Sacha's ruling of 2026-12-25, issue #34).
// A roll of 2 always misses, so it strays by the first row for a miss even when its total would have been enough.
export function groundShotDeviation({total,required}) {
  return grenadeDeviation({dice:2,total:Math.min(total,required-1),required});
}
export function grenadeDirection(direction,longShort=2) {
  die(direction);die(longShort);
  return {across:[1,5].includes(direction)?1:[2,6].includes(direction)?-1:0,along:direction===3?-1:direction===4?1:direction>=5?(longShort%2===0?1:-1):0};
}
export function grenadeSquares(profile,rolled) {
  if(profile.exact||profile.disaster)throw new Error("An exact or disastrous landing has no distance roll.");
  finite(rolled,"Deviation distance roll",{min:-2,max:18,integer:true});return Math.max(profile.minimum,rolled);
}
export function grenadePlacement(origin,target,{fromVehicle=false}={}) {
  point(origin);point(target);
  return !fromVehicle&&Math.max(Math.abs(origin.x-target.x),Math.abs(origin.y-target.y))<=0.25+1e-8;
}
export function grenadeLanding(origin,target,{across=0,along=0,acrossSquares=0,alongSquares=0}={}) {
  point(origin);point(target);choice(across,[-1,0,1],"lateral deviation");choice(along,[-1,0,1],"longitudinal deviation");
  finite(acrossSquares,"Lateral distance",{min:0,integer:true});finite(alongSquares,"Longitudinal distance",{min:0,integer:true});
  const dx=target.x-origin.x,dy=target.y-origin.y,range=Math.hypot(dx,dy);
  if(range<1e-8)return {x:origin.x,y:origin.y};
  const cap=range<1?2:Infinity,lateral=across*Math.min(cap,acrossSquares)*0.25,forward=along*Math.min(cap,alongSquares)*0.25;
  if(range+forward<0)return {x:origin.x,y:origin.y};
  return {x:target.x+(dx*forward-dy*lateral)/range,y:target.y+(dy*forward+dx*lateral)/range};
}
export function grenadeBounce(impact,{incoming,normal,distanceDie,fuse="timer"}) {
  point(impact);point(incoming);point(normal);die(distanceDie);choice(fuse,GRENADE_FUSES,"grenade fuse");
  if(fuse==="impact")return {x:impact.x,y:impact.y};
  const magnitude=Math.hypot(incoming.x,incoming.y),size=Math.hypot(normal.x,normal.y);
  if(!magnitude||!size)throw new Error("A bounce needs a flight direction and surface normal.");
  const dx=incoming.x/magnitude,dy=incoming.y/magnitude,nx=normal.x/size,ny=normal.y/size,dot=dx*nx+dy*ny,distance=(distanceDie-1)*0.25;
  return {x:impact.x+(dx-2*dot*nx)*distance,y:impact.y+(dy-2*dot*ny)*distance};
}
export function grenadeClampBehindThrower(origin,target,position) {
  point(origin);point(target);point(position);
  const flight={x:target.x-origin.x,y:target.y-origin.y};
  if((position.x-origin.x)*flight.x+(position.y-origin.y)*flight.y<0)return {x:origin.x,y:origin.y};
  return {x:position.x,y:position.y};
}
export function grenadeFirstImpact(origin,target,segments) {
  point(origin);point(target);const dx=target.x-origin.x,dy=target.y-origin.y;let first=null;
  for(const segment of segments) {
    const a=point(segment.a),b=point(segment.b),ex=b.x-a.x,ey=b.y-a.y,cross=dx*ey-dy*ex;
    if(Math.abs(cross)<1e-10)continue;
    const ax=a.x-origin.x,ay=a.y-origin.y,t=(ax*ey-ay*ex)/cross,u=(ax*dy-ay*dx)/cross;
    if(t<=1e-8||t>1+1e-8||u<0||u>1||first&&t>=first.fraction)continue;
    first={point:{x:origin.x+t*dx,y:origin.y+t*dy},normal:{x:-ey,y:ex},fraction:t,id:segment.id};
  }
  return first;
}
const cleanZero=value=>Math.abs(value)<1e-12?0:value;
// A throw from a vehicle (Classic p. 35): -2 while it moves, no adjacent
// placement. The grenade goes to its target square or object; the speed of the
// thrower's vehicle never moves it (Sacha, 2026-12-25, #17).
export function vehicleGrenadeThrow(origin,target,{speed=0,maxRange=5,differenceFeet=0}={}) {
  point(origin);point(target);finite(speed,"Vehicle speed",{min:-300,max:300});finite(maxRange,"Grenade max range",{min:0});
  const range=Math.hypot(target.x-origin.x,target.y-origin.y,finite(differenceFeet,"Throw height")/FEET_PER_INCH),moving=Math.abs(speed)>0;
  return {moving,range,inRange:range<=maxRange+1e-8,placementAllowed:false,modifiers:{range:range<1-1e-8?4:cleanZero(-Math.floor((range+1e-8)/4)),vehicle:moving?-2:0,...throwHeight(differenceFeet)}};
}
export function grenadeFlightSegment(origin,target,{activatedAt,landsAt},stamp) {
  point(origin);point(target);
  finite(activatedAt,"Activation stamp",{min:0,integer:true});
  finite(landsAt,"Landing stamp",{min:activatedAt,integer:true});
  finite(stamp,"Phase stamp",{min:0,integer:true});
  const duration=landsAt-activatedAt;
  if(duration===0)return stamp===activatedAt?{start:{x:origin.x,y:origin.y},end:{x:target.x,y:target.y},startFraction:0,endFraction:1,active:true}:{start:null,end:null,startFraction:0,endFraction:0,active:false};
  const step=stamp-activatedAt;
  if(step<1||step>duration)return {start:null,end:null,startFraction:0,endFraction:0,active:false};
  const startFraction=(step-1)/duration,endFraction=step/duration;
  return {
    start:{x:origin.x+(target.x-origin.x)*startFraction,y:origin.y+(target.y-origin.y)*startFraction},
    end:{x:origin.x+(target.x-origin.x)*endFraction,y:origin.y+(target.y-origin.y)*endFraction},
    startFraction,
    endFraction,
    active:true
  };
}
export function recordGrenadeFlightObstacles(history,{stamp,origin,target,activatedAt=0,landsAt=5,segments=[],fullPath=false}) {
  if(!Array.isArray(history))throw new Error("Flight obstacle history must be an array.");
  if(!Array.isArray(segments))throw new Error("Obstacle segments must be an array.");
  point(origin);point(target);finite(stamp,"Phase stamp",{min:0,integer:true});
  const seg=fullPath?{start:origin,end:target,startFraction:0,endFraction:1,active:true}:grenadeFlightSegment(origin,target,{activatedAt,landsAt},stamp);
  if(!seg.active)return {history:[...history],recorded:[]};
  const dx=seg.end.x-seg.start.x,dy=seg.end.y-seg.start.y,hits=[];
  for(const segment of segments) {
    const a=point(segment.a),b=point(segment.b),ex=b.x-a.x,ey=b.y-a.y,cross=dx*ey-dy*ex;
    if(Math.abs(cross)<1e-10)continue;
    const ax=a.x-seg.start.x,ay=a.y-seg.start.y,t=(ax*ey-ay*ex)/cross,u=(ax*dy-ay*dx)/cross;
    if(t<=1e-8||t>1+1e-8||u<-1e-8||u>1+1e-8)continue;
    const clampedT=Math.min(1,t);
    const fraction=Math.min(1,seg.startFraction+clampedT*(seg.endFraction-seg.startFraction));
    hits.push({
      id:segment.id,
      kind:segment.kind??"obstacle",
      stamp,
      point:{x:seg.start.x+clampedT*dx,y:seg.start.y+clampedT*dy},
      normal:{x:-ey,y:ex},
      fraction,
      phaseFraction:clampedT
    });
  }
  hits.sort((a,b)=>a.fraction-b.fraction);
  const seen=new Set(),recorded=[];
  for(const hit of hits) {
    if(hit.id!=null) {
      if(seen.has(hit.id))continue;
      seen.add(hit.id);
    }
    recorded.push(hit);
  }
  return {history:[...history,...recorded],recorded};
}
export function resolveGrenadeFlightHistory(origin,target,history,{distanceDie=1,fuse="timer"}={}) {
  point(origin);point(target);die(distanceDie);choice(fuse,GRENADE_FUSES,"grenade fuse");
  if(!Array.isArray(history))throw new Error("Flight obstacle history must be an array.");
  if(!history.length)return {impacted:false,impact:null,position:{x:target.x,y:target.y},bounced:false,crossedIds:[]};
  for(const entry of history) {
    finite(entry?.fraction,"Impact fraction",{min:0,max:1});
    finite(entry?.stamp,"Impact stamp",{min:0,integer:true});
  }
  const ordered=[...history].sort((a,b)=>a.fraction-b.fraction||a.stamp-b.stamp);
  const first=ordered[0];
  const incoming={x:target.x-origin.x,y:target.y-origin.y};
  const position=grenadeClampBehindThrower(origin,target,grenadeBounce(first.point,{incoming,normal:first.normal,distanceDie,fuse}));
  let coverOrigin=null;
  if(fuse==="impact"||Math.hypot(position.x-first.point.x,position.y-first.point.y)<1e-8) {
    const dx=origin.x-first.point.x,dy=origin.y-first.point.y,length=Math.hypot(dx,dy)||1;
    coverOrigin={x:position.x+dx/length*1e-6,y:position.y+dy/length*1e-6};
  }
  return {
    impacted:true,
    impact:first,
    position,
    coverOrigin,
    bounced:fuse!=="impact",
    crossedIds:[...new Set(ordered.map(entry=>entry.id).filter(id=>id!=null))]
  };
}
// Per-phase counter snapshots for a grenade in flight. Step s covers the s-th
// equal share of the flight path and is sampled at the end of phase
// activatedAt+s-1, once that phase's movement is final.
const flightWindow=({activatedAt,landsAt})=>{
  finite(activatedAt,"Activation stamp",{min:0,integer:true});
  return finite(landsAt,"Landing stamp",{min:activatedAt,integer:true})-activatedAt;
};
function flightCounter(entry) {
  if(!entry||typeof entry!=="object"||typeof entry.id!=="string"||!entry.id)throw new Error("Each recorded flight counter needs an identifier.");
  return {id:entry.id,x:finite(entry.x,"Counter X"),y:finite(entry.y,"Counter Y"),rotation:finite(entry.rotation,"Counter rotation"),length:finite(entry.length,"Counter length",{min:1e-6}),width:finite(entry.width,"Counter width",{min:1e-6})};
}
function counterList(value) {
  if(!Array.isArray(value))throw new Error("Flight counters must be an array.");
  const counters=value.map(flightCounter);
  if(new Set(counters.map(counter=>counter.id)).size!==counters.length)throw new Error("A grenade flight snapshot must not repeat a counter.");
  return counters;
}
export function grenadeFlightCounters(value,schedule) {
  const duration=flightWindow(schedule);
  if(value===undefined)return [];
  if(!Array.isArray(value))throw new Error("Grenade flight counter history must be an array.");
  const steps=new Set();
  return value.map(entry=>{
    if(!entry||typeof entry!=="object"||!Array.isArray(entry.counters))throw new Error("Each grenade flight snapshot needs a counter list.");
    const step=finite(entry.step,"Flight step",{min:1,max:duration,integer:true});
    if(steps.has(step))throw new Error("Grenade flight snapshots must not repeat a step.");
    steps.add(step);
    return {step,counters:counterList(entry.counters)};
  }).sort((a,b)=>a.step-b.step);
}
export function grenadeFlightSampleStep(schedule,stamp) {
  const duration=flightWindow(schedule);finite(stamp,"Phase stamp",{min:0,integer:true});
  const step=stamp+1-schedule.activatedAt;
  return step>=1&&step<=duration?step:null;
}
// The first snapshot taken for a step is kept, so repeating an end-of-phase pass
// cannot replace it with later positions.
export function recordGrenadeFlightCounters(value,schedule,stamp,counters) {
  const recorded=grenadeFlightCounters(value,schedule),step=grenadeFlightSampleStep(schedule,stamp);
  if(!Array.isArray(counters))throw new Error("Flight counters must be an array.");
  if(step===null||recorded.some(entry=>entry.step===step))return {snapshots:recorded,step:null};
  return {snapshots:grenadeFlightCounters([...recorded,{step,counters}],schedule),step};
}
const counterSegments=counters=>counters.flatMap(counter=>{
  const corners=counterCorners({x:counter.x,y:counter.y,rotation:counter.rotation},counter.length,counter.width);
  return corners.map((a,index)=>({id:counter.id,kind:"vehicle",a,b:corners[(index+1)%corners.length]}));
});
// Checks each share of the actual path (origin to landing position) against the
// counters recorded for that phase, and static walls against the whole path.
// Steps without a snapshot use the counters at landing and are reported.
export function grenadeFlightImpacts(origin,position,schedule,{snapshots,current=[],walls=[]}={}) {
  point(origin);point(position);
  const duration=flightWindow(schedule),recorded=grenadeFlightCounters(snapshots,schedule),now=counterList(current),missingSteps=[];
  if(!Array.isArray(walls))throw new Error("Wall segments must be an array.");
  const {activatedAt,landsAt}=schedule;
  let history=[];
  if(duration===0)({history}=recordGrenadeFlightObstacles(history,{stamp:landsAt,origin,target:position,segments:counterSegments(now),fullPath:true}));
  for(let step=1;step<=duration;step++) {
    const entry=recorded.find(snapshot=>snapshot.step===step);
    if(!entry)missingSteps.push(step);
    ({history}=recordGrenadeFlightObstacles(history,{stamp:activatedAt+step,origin,target:position,activatedAt,landsAt,segments:counterSegments(entry?.counters??now)}));
  }
  ({history}=recordGrenadeFlightObstacles(history,{stamp:landsAt,origin,target:position,segments:walls,fullPath:true}));
  return {history,missingSteps};
}
export function evaluateGrenadeRetrieval(actorPosition,grenade,state,{onFoot=true,controlsReady=true,firingActionUsed=false,segments=[],reach=0.25,actionPhases=1,carryRemaining=Infinity,requiredGe=1,allowUnsafe=false,ruleset=CLASSIC_RULESET}={}) {
  point(actorPosition);
  const hasPosition=grenade.position!=null;
  if(hasPosition||grenade.status==="landed")point(grenade.position);
  if(!Array.isArray(segments))throw new Error("Obstacle segments must be an array.");
  const fuse=choice(grenade.fuse??"timer",GRENADE_FUSES,"grenade fuse");
  const detonatesAt=fuse==="radio"?null:finite(grenade.detonatesAt,"Grenade detonation stamp",{min:0,integer:true});
  finite(reach,"Retrieval reach",{min:0});
  finite(actionPhases,"Retrieval action phases",{min:1,integer:true});
  finite(requiredGe,"Grenade bulk",{min:0});
  if(carryRemaining!==Infinity)finite(carryRemaining,"Remaining carry capacity");
  const perTurn=phasesPerTurn(ruleset);
  const currentStamp=stampFor(state,ruleset);
  const remainingPhases=fuse==="radio"?Infinity:detonatesAt-currentStamp;
  const reachDistance=hasPosition?Math.max(Math.abs(actorPosition.x-grenade.position.x),Math.abs(actorPosition.y-grenade.position.y)):null;
  const withinReach=hasPosition&&reachDistance<=reach+1e-8;
  const reachTarget=hasPosition?(grenade.coverOrigin?point(grenade.coverOrigin):grenade.position):null;
  const blocker=hasPosition&&segments.length?grenadeFirstImpact(actorPosition,reachTarget,segments):null;
  const inert=grenade.type==="inert";
  const detonatesBeforeCompletion=fuse!=="radio"&&!inert&&remainingPhases<=actionPhases;
  const detonatesThisTurn=fuse!=="radio"&&!inert&&Math.floor(detonatesAt/perTurn)<=Math.floor(currentStamp/perTurn);
  const safe=fuse!=="impact"&&(inert||(!detonatesBeforeCompletion&&!detonatesThisTurn));
  const risk=fuse==="impact"?"impact-fuse":inert?"inert":remainingPhases<=0?"detonated":detonatesBeforeCompletion?"detonates-during-retrieval":detonatesThisTurn?"detonates-before-rethrow":"safe";
  const reasons=[];
  if(!onFoot)reasons.push("Only an on-foot character can retrieve an unexploded grenade.");
  if(!controlsReady)reasons.push("This character cannot operate equipment to retrieve a grenade.");
  if(firingActionUsed)reasons.push("This character has already used this turn's firing action.");
  if(grenade.status!=="landed")reasons.push("Only a landed, unexploded grenade can be retrieved.");
  if(fuse==="impact")reasons.push("An impact-fused grenade detonates on landing and cannot be retrieved.");
  if(!inert&&remainingPhases<=0)reasons.push("The grenade has already reached its detonation phase.");
  if(hasPosition&&!withinReach)reasons.push("Move to the same or an adjacent quarter-inch square to retrieve the grenade.");
  if(blocker)reasons.push("A solid object blocks access to the grenade.");
  if(carryRemaining<requiredGe)reasons.push("Not enough carrying capacity to retrieve the grenade.");
  if(!safe&&!allowUnsafe&&remainingPhases>0&&fuse!=="impact")reasons.push("Remaining fuse time is insufficient to retrieve and rethrow the grenade safely.");
  return {
    allowed:reasons.length===0,
    safe,
    risk,
    reasons,
    reach:{distance:reachDistance,maxReach:reach,withinReach,blockedBy:blocker?.id??null},
    actionCost:{firingAction:true,phases:actionPhases,pace:"stationary",completesAt:currentStamp+actionPhases},
    fuseCheck:{fuse,inert,currentStamp,detonatesAt,remainingPhases,detonatesBeforeCompletion,detonatesThisTurn,safe,risk}
  };
}
