// SPDX-License-Identifier: GPL-3.0-only
import {finite,choice,die} from "./validation.mjs";
import {phaseStamp} from "./hazards.mjs";
import {characterSkill} from "./characters.mjs";
const point=value=>{finite(value.x,"Point X");finite(value.y,"Point Y");return value;};
export const GRENADE_MAX_THROW_RANGE=5;
export const GRENADE_FLIGHT_PHASES=5;
export const GRENADE_TIMER_SETTING_PHASES=5;
export const GRENADE_IMPACT_FUSE_COST=50;
export function grenadeSkill(system) {
  const level=characterSkill(system,"handgunner");return Math.max(0,level)-(system.health.value===2?2:0);
}
export function grenadeRangeModifier(range,{maxRange=GRENADE_MAX_THROW_RANGE}={}) {
  finite(range,"Grenade range",{min:0});finite(maxRange,"Maximum grenade range",{min:0});
  if(range>maxRange+1e-8)throw new Error(`Thrown grenades reach at most ${maxRange===5?"five":maxRange} inches.`);
  if(range<1)return 4;
  const penalty=Math.floor(range/4);
  return penalty?-penalty:0;
}
export function grenadeFuseConfig({fuse="timer",delay=1,baseCost=0}={}) {
  choice(fuse,["timer","impact"],"grenade fuse");
  finite(delay,"Grenade delay",{min:1,max:5,integer:true});
  finite(baseCost,"Grenade base cost",{min:0});
  const impactFuseCost=fuse==="impact"?GRENADE_IMPACT_FUSE_COST:0;
  return {fuse,delay,impactFuseCost,totalCost:baseCost+impactFuseCost};
}
export function grenadeTimerSetting(state,{fuse="timer",delay=1,currentDelay=1}={}) {
  choice(fuse,["timer","impact"],"grenade fuse");
  finite(delay,"Grenade delay",{min:1,max:5,integer:true});
  finite(currentDelay,"Current grenade delay",{min:1,max:5,integer:true});
  if(fuse==="impact")throw new Error("An impact fuse replaces the timer.");
  const startedAt=phaseStamp(state);
  return {startedAt,completesAt:startedAt+GRENADE_TIMER_SETTING_PHASES,delay,previous:currentDelay,unchanged:delay===currentDelay};
}
export function grenadeSchedule(state,{delay=1,fuse="timer",placed=false}={}) {
  choice(fuse,["timer","impact"],"grenade fuse");finite(delay,"Grenade delay",{min:1,max:5,integer:true});
  const activatedAt=phaseStamp(state),landsAt=activatedAt+(placed?0:GRENADE_FLIGHT_PHASES),stopsAt=activatedAt+delay*5;
  return {activatedAt,landsAt,detonatesAt:fuse==="impact"?landsAt:Math.floor(stopsAt/5)*5+4};
}
export function grenadePhaseStatus(grenade,state,{endPhase=false}={}) {
  choice(grenade.status,["flying","landed","detonated"],"grenade status");
  choice(grenade.fuse,["timer","impact"],"grenade fuse");
  finite(grenade.landsAt,"Grenade landing phase",{min:0,integer:true});
  finite(grenade.detonatesAt,"Grenade detonation phase",{min:0,integer:true});
  const now=phaseStamp(state);
  const shouldLand=grenade.status==="flying"&&grenade.landsAt<=now;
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
  point(impact);point(incoming);point(normal);die(distanceDie);choice(fuse,["timer","impact"],"grenade fuse");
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
