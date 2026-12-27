// SPDX-License-Identifier: GPL-3.0-only
// Catalog from Hell (1992) pp. 15, 25–26. The charge row on p. 204 is misaligned.
import {choice,finite} from "./validation.mjs";
import {CLASSIC_RULESET,phasesPerTurn} from "./ruleset.mjs";
import {grenadeLanding} from "./grenades.mjs";
import {torpedoSpec,TORPEDO_TYPES} from "./boats.mjs";
import {CATALOG} from "./air-marine-fittings.mjs";

// Untyped legacy records retain the old attack path.
export const navalLauncher=data=>data.kind==="depthCharge"||data.kind==="torpedo"&&Boolean(data.naval?.type);
export const NAVAL_LAUNCH_ONLY="Use the naval launch controls.";

const bands={
  small:[[1,"3d6"],[2.5,"1d6+3"],[7.5,"concussion"]],
  large:[[1,"10d6"],[2.5,"7d6"],[5,"5d6"],[10,"2d6"],[20,"concussion"]]
};
const chargeSizes={small:[250,100,1,5],large:[500,250,2,8]};
export function chargeBlast(size,distance,{surface=false,directlyOver=false}={}) {
  choice(size,Object.keys(bands),"charge size");
  finite(distance,"Distance from explosion",{min:0});
  if(surface&&!directlyOver)return null;
  return bands[size].find(([limit])=>distance<=limit)?.[1]??null;
}
export const depthSetting=value=>finite(value,"Preset depth in inches",{min:Number.EPSILON});
export const marineFlags=page=>({"ballistic-asphalt":{source:{publication:CATALOG,page}}});
function round(name,page,kind,{cost,weight,spaces,dp,damage},naval) {
  return {name,type:"weapon",flags:marineFlags(page),system:{
    kind,cost,weight,spaces,damage,durability:{value:dp,max:dp},naval,
    ammunition:{value:1,max:1},disposable:true,explosive:true,ammoCost:0,ammoWeight:0
  }};
}
export function depthCharge(size,{depth,proximity=false,floating=false}) {
  const [price,weight,spaces,dp]=chargeSizes[choice(size,Object.keys(chargeSizes),"charge size")];
  if(floating&&!proximity)throw new Error("A floating charge needs the proximity fuse.");
  const cost=price+(proximity?100:0)+(floating?100:0);
  const item=round(size==="large"?"Large depth charge":"Small depth charge",15,"depthCharge",
    {cost,weight,spaces,dp,damage:bands[size][0][1]},{size,depth:depthSetting(depth),proximity,floating});
  item.system.toHit=5;
  return item;
}
export function catalogTorpedo(type,{laserId="",armorPiercing=false,highVelocity=false,homing=false,wireGuided=false,proximity=false,compendium=false}={}) {
  choice(type,Object.keys(TORPEDO_TYPES),"torpedo");
  if(typeof laserId!=="string")throw new Error("Choose a tuning laser.");
  if(compendium&&laserId)throw new Error("Laser guidance requires the Catalog.");
  const options={armorPiercing,highVelocity,homing,wireGuided,proximity,compendium};
  const spec=torpedoSpec(type,{...options,laserGuided:Boolean(laserId)});
  const name={miniTorpedo:"Mini torpedo",standardTorpedo:"Standard torpedo",heavyTorpedo:"Heavy torpedo"}[type];
  const item=round(name+(laserId?" (laser guided)":""),laserId||homing||wireGuided||highVelocity||type==="heavyTorpedo"?26:25,"torpedo",spec,{type,laserId,speed:spec.speed,...options});
  if(compendium)item.flags["ballistic-asphalt"].source={publication:"compendium-2e-1990",page:78};
  Object.assign(item.system,{burst:spec.burst,repairClass:"rocket"});
  return item;
}

const radians=degrees=>degrees*Math.PI/180;
export function advancePoint({x,y},bearing,distance) {
  finite(bearing,"Compass heading",{min:0,max:360});
  return {x:x+Math.sin(radians(bearing))*distance,y:y-Math.cos(radians(bearing))*distance};
}
export function launchRound(data,origin,{bearing,range},offset) {
  const {naval}=data;
  if(data.kind==="depthCharge") {
    finite(range,"Launch range",{min:2,max:6});
    const target=advancePoint(origin,bearing,range);
    return {...naval,kind:data.kind,depth:0,limit:naval.depth,...grenadeLanding(origin,target,offset)};
  }
  choice(data.kind,["torpedo"],"naval weapon");
  finite(bearing,"Compass heading",{min:0,max:360});
  return {...naval,kind:data.kind,x:origin.x,y:origin.y,depth:naval.compendium?0.25:0.5,bearing,damage:data.damage,burst:data.burst};
}
// Coordinates use inches, with zero degrees pointing up the scene. Speed in mph / (10 * P) is inches per phase.
export function navalStep(counter,{beam=null,nearby=null,ruleset=CLASSIC_RULESET}={}) {
  const perTurn=phasesPerTurn(ruleset);
  if(counter.kind==="depthCharge") {
    const depth=Math.min(counter.depth+0.25*(5/perTurn),counter.limit);
    const triggered=counter.proximity&&nearby!=null&&finite(nearby,"Sonar distance",{min:0})<=5;
    return {...counter,depth,detonated:triggered||(!counter.floating&&depth>=counter.limit)};
  }
  let bearing=counter.bearing;
  if(beam) {
    const dx=beam.x-counter.x,dy=beam.y-counter.y;
    if(dx||dy) {
      const maxTurn=15*(5/perTurn);
      const turn=(Math.atan2(dx,-dy)*180/Math.PI-bearing+540)%360-180;
      bearing=(bearing+Math.max(-maxTurn,Math.min(maxTurn,turn))+360)%360;
    }
  }
  return {...counter,...advancePoint(counter,bearing,counter.speed/(10*perTurn)),bearing};
}

export const chargeBands=size=>bands[size].map(([limit,result])=>"through "+limit+"″ "+result).join(", ");
export function roundPosition(counter) {
  const show=n=>Number(n.toFixed(3));
  return "("+show(counter.x)+", "+show(counter.y)+"), depth "+show(counter.depth)+"″"+
    (counter.kind==="torpedo"?", heading "+show(counter.bearing)+"°":"");
}
