// SPDX-License-Identifier: GPL-3.0-only
import {controlsAvailable,personalImpairment} from "../rules/personal-effects.mjs";
import {grenadeSkill,grenadeSchedule,grenadeDeviation,grenadeDirection,grenadeSquares,grenadePlacement,grenadeLanding,grenadeBounce,grenadeFirstImpact} from "../rules/grenades.mjs";
import {GRENADE_BLASTS,grenadeBlastDamage} from "../rules/grenade-payloads.mjs";
import {personalVision} from "../rules/personal-vision.mjs";
import {personalEquipmentContext} from "./personal-storage.mjs";
import {phaseStamp,hazardTiming,hazardState,cloudDistance,zoneDistance,tirePoint} from "../rules/hazards.mjs";
import {counterCorners,targetBearing} from "../rules/geometry.mjs";
import {finite} from "../rules/validation.mjs";
const replace=value=>new foundry.data.operators.ForcedReplacement(value);
const PAYLOADS=["smoke","paint","burningOil","inert",...Object.keys(GRENADE_BLASTS)];
function ready(actor,itemId) {
  const item=actor.items.get(itemId);
  if(item?.system.kind!=="personalGrenade"||!PAYLOADS.includes(item.system.grenadeType)||item.system.storedIn||item.system.charges.value!==1||item.system.durability.value<=0||(item.system.quantity??1)!==1)throw new Error("Choose an available individual retrieved grenade with a supported payload.");
  return item;
}
function obstacles(scene,tokenPose) {
  const segments=[],scale=scene.grid.size*15/scene.grid.distance;
  for(const wall of scene.walls?.contents??[]) {
    if(wall.move===0||wall.door&&wall.ds===1)continue;
    const c=wall.c;segments.push({id:wall.id,a:{x:c[0]/scale,y:c[1]/scale},b:{x:c[2]/scale,y:c[3]/scale}});
  }
  for(const token of scene.tokens.contents.filter(token=>token.actor?.type==="vehicle")) {
    const shape=tokenPose(token),corners=counterCorners(shape.pose,shape.length,shape.width);
    for(let i=0;i<corners.length;i++)segments.push({id:token.uuid,a:corners[i],b:corners[(i+1)%corners.length]});
  }
  return segments;
}
export async function throwGrenade(actor,payload,state,user,deps) {
  const pose=await personalEquipmentContext(actor,payload,state,user,deps);
  if(!state.active||!pose.scene)throw new Error("Throw grenades from an on-foot participant in the current encounter.");
  if(!controlsAvailable(actor.system))throw new Error("This character cannot operate weapon controls.");
  const item=ready(actor,payload.itemId),origin={x:pose.x,y:pose.y},target={x:finite(payload.x,"Grenade target X",{min:0}),y:finite(payload.y,"Grenade target Y",{min:0})};
  const token=await deps.tokenFor(actor,payload.tokenUuid,user),scene=token.parent,range=Math.hypot(target.x-origin.x,target.y-origin.y);
  if(range>5+1e-8)throw new Error("Thrown grenades reach at most five inches.");
  if(scene.width&&target.x*pose.scale>scene.width||scene.height&&target.y*pose.scale>scene.height)throw new Error("Choose a target square within the scene.");
  const placed=grenadePlacement(origin,target),schedule=grenadeSchedule(state,{delay:item.system.grenadeDelay??1,fuse:item.system.grenadeFuse??"timer",placed});
  if(placed&&grenadeFirstImpact(origin,target,obstacles(scene,deps.tokenPose)))throw new Error("A solid object blocks placement into that adjacent square.");
  const clouds=(deps.roadZones?.(scene,pose.scale,state)??[]).filter(zone=>["smoke","paint","burningOil"].includes(zone.data.kind)).map(zone=>counterCorners(zone.pose,zone.length,zone.width));
  const vision=personalVision(actor,{night:state.nightCombat}),modifiers={range:range<1?4:-Math.floor(range/4),skill:grenadeSkill(actor.system),visibility:personalImpairment(actor.system).penalty+vision.night+vision.paint-Math.ceil(cloudDistance(origin,target,clouds)/0.5),other:finite(payload.modifier??0,"Grenade modifier",{min:-30,max:30})};
  const grenade={id:`${state.id}:${item.uuid}:${state.turn}:${state.phase}`,actor:actor.uuid,scene:scene.id,type:item.system.grenadeType,fuse:item.system.grenadeFuse??"timer",origin,target,placed,modifiers,...schedule,status:"flying"};
  await item.update({"system.charges.value":0,"system.ge":0});await actor.update({"system.lastFired":`${state.id}:${state.turn}`,"system.pedestrian.pace":"stationary"});
  state.grenades=[...(state.grenades??[]),grenade];await deps.saveEncounter(state);
  const reports=await resolveGrenades(state,deps);await deps.saveEncounter(state);
  return `${actor.name}: ${item.name} ${placed?"placed without a landing roll":"thrown; landing roll in five phases"}; ${grenade.fuse==="impact"?"impact fuse":`${item.system.grenadeDelay??1}-second timer`}. ${reports.join("; ")}`;
}
export async function setGrenadeTimer(actor,payload,state,user,deps) {
  const pose=await personalEquipmentContext(actor,payload,state,user,deps);if(state.active&&!controlsAvailable(actor.system))throw new Error("This character cannot operate weapon controls.");const item=ready(actor,payload.itemId),delay=finite(payload.delay,"Grenade delay",{min:1,max:5,integer:true});
  if(item.system.grenadeFuse==="impact")throw new Error("An impact fuse replaces the timer.");
  if(!state.active){await item.update({"system.grenadeDelay":delay});return `${actor.name}: grenade timer set to ${delay} seconds; one-second setting action recorded between encounters.`;}
  await actor.update({"system.personalOperation":replace({kind:"grenadeSetting",owner:actor.uuid,encounter:state.id,item:item.id,delay,previous:item.system.grenadeDelay,at:phaseStamp(state)+5}),"system.lastFired":`${state.id}:${state.turn}`,...(pose.scene?{"system.pedestrian.pace":"stationary"}:{})});
  return `${actor.name}: setting grenade timer; completes in five phases without activating it.`;
}
export async function finishGrenadeSetting(actor,state,{reset=false}={}) {
  const operation=actor.system.personalOperation??{};if(operation.kind!=="grenadeSetting")return;
  if(!reset&&operation.encounter===state.id&&operation.at>phaseStamp(state))return;
  let report;
  try {
    if(reset||operation.encounter!==state.id||!controlsAvailable(actor.system))throw new Error("unfinished timer setting interrupted");
    const item=ready(actor,operation.item);if(item.system.grenadeFuse==="impact"||item.system.grenadeDelay!==operation.previous)throw new Error("the grenade fuse changed");
    await item.update({"system.grenadeDelay":operation.delay});report=`${actor.name}: timer now ${operation.delay} seconds; grenade remains inactive.`;
  }catch(error){report=`${actor.name}: timer setting cancelled; ${error.message}.`;}
  await actor.update({"system.personalOperation":replace({})});return report;
}
async function land(grenade,scene,deps) {
  let position=grenade.target,report="placed in the chosen square";
  if(!grenade.placed) {
    const attack=await deps.roll("2d6"),total=attack.total+Object.values(grenade.modifiers).reduce((sum,value)=>sum+value,0),profile=grenadeDeviation({dice:attack.total,total});
    grenade.landingDice=attack.total;grenade.landingTotal=total;
    if(!profile.exact) {
      const directionRoll=await deps.roll("1d6"),longShort=directionRoll.total>=5?(await deps.roll("1d6")).total:2,direction=grenadeDirection(directionRoll.total,longShort),distances={acrossSquares:0,alongSquares:0};
      const rolls=[];for(const [axis,key]of [["across","acrossSquares"],["along","alongSquares"]])if(direction[axis]){const result=await deps.roll(profile.formula);distances[key]=grenadeSquares(profile,result.total);rolls.push(`${axis} ${profile.formula} [${result.dice.join(", ")}] = ${result.total}`);}
      position=grenadeLanding(grenade.origin,grenade.target,{...direction,...distances});report=`landing 2d6 ${attack.total}, total ${total} vs 9; direction ${directionRoll.total}${directionRoll.total>=5?`, long/short die ${longShort}`:""}; ${rolls.join("; ")}`;
    }else report=`landing natural 12, total ${total}; exact square`;
  }
  const impact=grenadeFirstImpact(grenade.origin,position,obstacles(scene,deps.tokenPose));
  if(impact) {
    const bounce=grenade.fuse==="impact"?null:await deps.roll("1d6");position=grenadeBounce(impact.point,{incoming:{x:position.x-grenade.origin.x,y:position.y-grenade.origin.y},normal:impact.normal,distanceDie:bounce?.total??1,fuse:grenade.fuse});
    report+=grenade.fuse==="impact"?`; solid-object impact at ${impact.id}`:`; solid-object bounce die ${bounce.total}, ${bounce.total-1} quarter-inch squares`;
  }
  const flight={x:grenade.target.x-grenade.origin.x,y:grenade.target.y-grenade.origin.y};
  if((position.x-grenade.origin.x)*flight.x+(position.y-grenade.origin.y)*flight.y<0)position={...grenade.origin};
  if(impact&&(grenade.fuse==="impact"||Math.hypot(position.x-impact.point.x,position.y-impact.point.y)<1e-8)){const dx=grenade.origin.x-impact.point.x,dy=grenade.origin.y-impact.point.y,length=Math.hypot(dx,dy)||1;grenade.coverOrigin={x:position.x+dx/length*1e-6,y:position.y+dy/length*1e-6};}
  grenade.position=position;grenade.status="landed";grenade.landingReport=report;
  return `${grenade.type} grenade: ${report}; landed (${position.x.toFixed(3)}, ${position.y.toFixed(3)}).`;
}
async function blast(grenade,scene,state,deps) {
  const profile=GRENADE_BLASTS[grenade.type],damage=await deps.roll("1d6"),point=grenade.position,segments=obstacles(scene,deps.tokenPose),seen=new Set(),reports=[];
  for(const token of scene.tokens.contents) {
    const actor=token.actor;if(!actor||seen.has(actor.uuid)||!["driver","vehicle"].includes(actor.type)||actor.type==="driver"&&actor.system.onFoot===false)continue;seen.add(actor.uuid);
    const person=actor.type==="driver",shape=deps.tokenPose(token),radius=person?profile.personRadius:profile.vehicleRadius;
    if(!radius||zoneDistance(point,{pose:shape.pose,length:person?0.25:shape.length,width:person?0.25:shape.width})>radius+1e-8||person&&["safe","peeking"].includes(actor.system.pedestrian?.cover))continue;
    if(grenadeFirstImpact(grenade.coverOrigin??point,shape.pose,segments.filter(segment=>segment.id!==token.uuid)))continue;
    const amount=grenadeBlastDamage(grenade.type,damage.total,person?"person":"vehicle");
    if(person){state.pending.push({actorUuid:actor.uuid,amount,dice:damage.dice,personalBurst:true,cause:"grenade blast"});reports.push(`${actor.name}: ${amount} personal damage queued`);continue;}
    const angle=targetBearing(shape.pose,point),side=angle<45||angle>315?"front":angle<135?"right":angle<225?"rear":"left";let total=amount;
    for(const [index,tire]of actor.system.tires.entries()) {
      if(tire.missing||Math.hypot(tirePoint(shape.pose,tire.corner,shape.length,shape.width).x-point.x,tirePoint(shape.pose,tire.corner,shape.length,shape.width).y-point.y)>radius+1e-8)continue;
      const tireDamage=grenadeBlastDamage(grenade.type,damage.total,"tire");if(!tireDamage)continue;total+=tireDamage;state.pending.push({actorUuid:actor.uuid,side,tire:index,wheelDamage:true,amount:tireDamage,dice:damage.dice,burst:true,controlAmount:0,travelHeading:token.rotation,cause:"grenade blast"});reports.push(`${actor.name}, tire ${index+1}: ${tireDamage} queued`);
    }
    state.pending.push({actorUuid:actor.uuid,side,amount,dice:damage.dice,burst:true,controlAmount:total,fireModifier:profile.fireModifier??0,burnDuration:profile.burnDuration??0,travelHeading:token.rotation,cause:"grenade blast"});reports.push(`${actor.name}, ${side}: ${amount} queued`);
  }
  grenade.blastRoll=damage.total;return `${grenade.type} grenade: 1d6 [${damage.dice.join(", ")}] = ${damage.total}; ${reports.length?reports.join("; "):"no exposed targets in blast reach"}.`;
}
async function detonate(grenade,scene,state,deps) {
  if(grenade.type==="inert")return "Inert practice device timer ended; no payload effect.";
  const scale=scene.grid.size*15/scene.grid.distance,point=grenade.position,size=grenade.type==="burningOil"?0.5:1,profile=GRENADE_BLASTS[grenade.type];
  if(point.x<0||point.y<0||scene.width&&point.x*scale>scene.width||scene.height&&point.y*scale>scene.height)return `${grenade.type} grenade detonated outside the scene; GM resolves off-scene effects.`;
  const report=profile?await blast(grenade,scene,state,deps):"";
  if(profile&&!profile.cloud)return report;
  const kind=profile?.cloud??grenade.type;
  await scene.createEmbeddedDocuments("Drawing",[{x:(point.x-size/2)*scale,y:(point.y-size/2)*scale,rotation:0,shape:{type:"r",width:size*scale,height:size*scale},fillType:1,fillColor:{smoke:"#737b89",paint:"#c9a34b",burningOil:"#292535"}[kind],fillAlpha:0.4,strokeWidth:2,flags:{"ballistic-asphalt":{hazard:hazardState({kind,...hazardTiming(kind,state),created:state.turn,grenade:grenade.id},state)}}}]);
  return `${report}${report?" ":""}${grenade.type} grenade: ${size}-inch field placed${grenade.type==="burningOil"?"; ignites next phase":""}.`;
}
export async function resolveGrenades(state,deps,{endPhase=false}={}) {
  const reports=[],completed=new Set();
  for(const grenade of state.grenades??[]) {
    const scene=game.scenes?.get(grenade.scene)??(canvas.scene?.id===grenade.scene?canvas.scene:null);
    if(!scene){reports.push("Grenade waiting for its recorded scene to become available.");continue;}
    if(grenade.status==="flying"&&grenade.landsAt<=phaseStamp(state))reports.push(await land(grenade,scene,deps));
    if(grenade.status==="landed"&&(grenade.fuse==="impact"||endPhase&&grenade.detonatesAt<=phaseStamp(state))) {
      reports.push(await detonate(grenade,scene,state,deps));completed.add(grenade.id);state.grenadeHistory=[...(state.grenadeHistory??[]),{...grenade,completedAt:phaseStamp(state)}].slice(-50);
    }
  }
  state.grenades=(state.grenades??[]).filter(grenade=>!completed.has(grenade.id));return reports;
}
