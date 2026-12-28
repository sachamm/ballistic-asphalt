// SPDX-License-Identifier: GPL-3.0-only
// Sunday Drivers, second edition (1982), pp. 11-12 GM tools:
// - hiddenFootMovement (p. 12): GM-hidden token concealment in buildings/parks
//   and automated firing/distance detection checks (3" park escape, 6" enemy proximity).
// - fastForwardOutOfContact (p. 11): GM fast-forward advancing phases/turns
//   until first hostile line of sight (contact).
import {
  HIDDEN_FOOT_SOURCE,OUT_OF_CONTACT_SOURCE,HIDDEN_ZONES,
  evaluateHiddenFoot,planOutOfContactFastForward
} from "../rules/sunday-drivers-gm.mjs";
import {requireAllowedSource} from "../rules/publications.mjs";
import {representedOnFoot,resting} from "../rules/pedestrians.mjs";
import {footSpeed} from "./pedestrians.mjs";
import {counterCorners,counterPoint,sweptPoses} from "../rules/geometry.mjs";
import {detectSweptContact} from "../rules/collision-geometry.mjs";
import {sceneTerrainRegions} from "../rules/terrain-scene.mjs";
import {polygonsOverlapInterior} from "../rules/terrain.mjs";
import {terrainRegionSources} from "./terrain-regions.mjs";
import {choice,finite} from "../rules/validation.mjs";
import {worldPublications} from "./publications.mjs";
import {encounterScene} from "./encounter-scene.mjs";
import {wallBlocksSight,wallsAt} from "./scene-walls.mjs";
import {levelOf} from "./evening-out.mjs";
import {confirmedWrite} from "./evening-out.mjs";
import {activeRuleset} from "./ruleset.mjs";

const recordsOf=state=>Array.isArray(state.hiddenFoot)?state.hiddenFoot:[];

function nearestHostileInches(token,scene,tokenPose) {
  const shape=tokenPose(token),ownPose=shape.pose,scale=shape.scale,ownDisp=token.disposition??0,ownLevel=levelOf(token);
  const walls=wallsAt(token);
  let nearest=Infinity;
  for(const other of scene.tokens.contents) {
    if(other.id===token.id||!other.actor||other.hidden)continue;
    if(levelOf(other)!==ownLevel)continue;
    if(other.actor.type==="driver"&&other.actor.system.onFoot===false)continue;
    if(other.actor.system.destroyed)continue;
    const hostile=ownDisp!==0&&(other.disposition??0)!==0?other.disposition!==ownDisp:other.actor.uuid!==token.actor?.uuid;
    if(!hostile)continue;
    const otherPose=tokenPose(other).pose;
    if(wallBlocksSight(walls,{x:ownPose.x*scale,y:ownPose.y*scale},{x:otherPose.x*scale,y:otherPose.y*scale}))continue;
    const dist=Math.hypot(otherPose.x-ownPose.x,otherPose.y-ownPose.y);
    if(dist<nearest)nearest=dist;
  }
  return nearest;
}

export async function hiddenFootMovement(actor,payload={},state,user,{tokenFor,tokenPose,saveEncounter}) {
  if(!user?.isGM)throw new Error("Only the GM manages hidden on-foot movement.");
  requireAllowedSource("Sunday Drivers hidden movement on foot",HIDDEN_FOOT_SOURCE,worldPublications());
  if(!state?.active)throw new Error("Start an encounter before managing hidden on-foot movement.");
  if(actor?.type!=="driver"||!state.participants.includes(actor.uuid)||!representedOnFoot(actor.system,true)) {
    throw new Error("Choose an on-foot pedestrian participating in the current encounter.");
  }

  const job=choice(payload.job??"check",["setZone","hide","reveal","markFired","check"],"hidden movement action");
  const token=await tokenFor(actor,payload.tokenUuid,user);
  const scene=token.parent,pos=tokenPose(token).pose;
  const list=recordsOf(state);
  const prior=list.find(entry=>entry.actorUuid===actor.uuid)??{actorUuid:actor.uuid,tokenUuid:token.uuid,zone:"open",firedAt:null,hidden:Boolean(token.hidden)};

  let zone=prior.zone,firedAt=prior.firedAt;
  if(job==="setZone")zone=choice(payload.zone,HIDDEN_ZONES,"hidden movement zone");

  if(job==="markFired")firedAt={x:pos.x,y:pos.y};
  if(job==="setZone"&&zone==="open")firedAt=null;

  const nearest=nearestHostileInches(token,scene,tokenPose);
  const check=evaluateHiddenFoot({zone,firedAt,position:pos,movedSinceFiring:payload.movedSinceFiring===true,nearestEnemyInches:nearest});

  let nextHidden=Boolean(token.hidden);
  if(job==="reveal"||job==="markFired")nextHidden=false;
  else if(job==="hide") {
    if(!check.canHide)throw new Error(check.reason);
    nextHidden=true;
    firedAt=null; // successfully re-hid
  } else if(job==="setZone") {
    nextHidden=check.canHide&&payload.hide!==false;
  } else if(job==="check") {
    if(nextHidden&&!check.canHide)nextHidden=false;
  }

  if(Boolean(token.hidden)!==nextHidden) {
    const saved=await confirmedWrite(()=>token.update({hidden:nextHidden}),()=>Boolean(token.hidden)===nextHidden);
    if(!saved.saved)throw new Error(`Could not update token visibility for ${actor.name}.`);
  }

  const nextEntry={actorUuid:actor.uuid,tokenUuid:token.uuid,zone,firedAt,hidden:nextHidden};
  state.hiddenFoot=[...list.filter(entry=>entry.actorUuid!==actor.uuid),nextEntry];
  await saveEncounter(state);

  const vis=nextHidden?"hidden (GM-only token)":"visible";
  return `${actor.name} (${zone}): ${vis}. ${check.reason}`;
}

export async function fastForwardOutOfContact(actor,payload={},state,user,{tokenPose,updatePose,saveEncounter}) {
  if(!user?.isGM)throw new Error("Only the GM can fast-forward out-of-contact turns.");
  requireAllowedSource("Sunday Drivers faster out-of-contact turns",OUT_OF_CONTACT_SOURCE,worldPublications());
  if(!state?.active)throw new Error("Start an encounter before fast-forwarding out-of-contact turns.");
  if((state.pending?.length??0)>0)throw new Error("Resolve pending damage before fast-forwarding.");
  if(state.movementStarted)throw new Error("Finish the current phase before fast-forwarding out-of-contact turns.");
  if(state.missiles?.length)throw new Error("Play out turns normally while guided missiles are in flight.");
  if((state.explosives?.length??0)>0||(state.grenades?.length??0)>0||(state.fields?.length??0)>0) {
    throw new Error("Play out turns normally while active explosives, grenades, or hazard fields are on the scene.");
  }

  const scene=encounterScene(state);
  if(!scene)throw new Error("An active scene is required to fast-forward out-of-contact turns.");
  const maxTurns=finite(payload.maxTurns??5,"Maximum turns to advance",{min:1,max:20,integer:true});
  const maxRange=finite(payload.sightRange??200,"Contact sight range (inches)",{min:1});

  const units=[];
  const roofRiders=[];
  const tokenMap=new Map();
  for(const tok of scene.tokens.contents) {
    const a=tok.actor;
    if(!a||!state.participants.includes(a.uuid)||a.system.destroyed)continue;
    if(a.type==="driver"&&a.system.onFoot===false)continue;
    if(a.type==="vehicle") {
      if(a.system.fire?.burning||a.system.burning)throw new Error(`Play out turns normally while ${a.name} is on fire.`);
      if(a.system.turnState?.crash?.kind)throw new Error(`Play out turns normally while ${a.name} is in a crash or spin.`);
      if(Number.isFinite(a.system.handling)&&Number.isFinite(a.system.handlingClass)&&a.system.handling<a.system.handlingClass) {
        throw new Error(`Play out turns normally while ${a.name} is recovering handling status.`);
      }
      if(a.system.tow?.tractorUuid||a.system.tow?.trailerUuid) {
        throw new Error(`Play out turns normally while ${a.name} is hitched to a trailer.`);
      }
    }
    if(a.type==="driver") {
      const ped=a.system.pedestrian??{};
      if(ped.pace==="sprint"||resting(ped)||ped.standingUntil||ped.ditchClimb||a.system.boarding?.encounter||a.system.personalOperation?.encounter) {
        throw new Error(`Play out turns normally while ${a.name} has an active timed pedestrian condition.`);
      }
      if(ped.climb?.roof&&ped.climb.encounter===state.id) {
        const rShape=tokenPose(tok);
        roofRiders.push({
          id:tok.uuid,
          actorUuid:a.uuid,
          name:a.name,
          disposition:tok.disposition??0,
          hidden:Boolean(tok.hidden),
          level:levelOf(tok),
          scale:rShape.scale,
          tok,
          vehicleUuid:ped.climb.roof.vehicle,
          forward:ped.climb.roof.forward??0,
          right:ped.climb.roof.right??0
        });
        tokenMap.set(tok.uuid,tok);
        continue;
      }
      if(ped.climb&&ped.climb.encounter===state.id) {
        throw new Error(`Play out turns normally while ${a.name} is climbing.`);
      }
    }
    const shape=tokenPose(tok);
    const speed=a.type==="driver"?footSpeed(a):Number(a.system.speed??0);
    units.push({
      id:tok.uuid,
      actorUuid:a.uuid,
      name:a.name,
      type:a.type,
      disposition:tok.disposition??0,
      hidden:Boolean(tok.hidden),
      level:levelOf(tok),
      scale:shape.scale,
      length:shape.length,
      width:shape.width,
      pose:{...shape.pose},
      speed
    });
    tokenMap.set(tok.uuid,tok);
  }
  if(units.length+roofRiders.length<2)throw new Error("At least two active participants on the scene are required.");

  const obstacleStop=(proposed)=>{
    for(const item of proposed) {
      if(!item.dist)continue;
      const u=item.unit,tok=tokenMap.get(u.id);
      if(scene.width&&(item.nextPose.x<0||item.nextPose.x*u.scale>scene.width))return `${u.name} would leave the scene`;
      if(scene.height&&(item.nextPose.y<0||item.nextPose.y*u.scale>scene.height))return `${u.name} would leave the scene`;
      if(wallBlocksSight(wallsAt(tok),{x:u.pose.x*u.scale,y:u.pose.y*u.scale},{x:item.nextPose.x*u.scale,y:item.nextPose.y*u.scale})) {
        return `${u.name} reaches a wall or obstacle`;
      }
      const {regions}=sceneTerrainRegions(terrainRegionSources(scene,tok),u.scale);
      const blocking=regions.filter(r=>["fixedObstacle","water","ditch"].includes(r.kind));
      if(blocking.length) {
        const path=sweptPoses(u.pose,item.nextPose);
        for(const p of path) {
          const box=counterCorners(p,u.length,u.width);
          const hit=blocking.find(r=>polygonsOverlapInterior(box,r.points));
          if(hit)return `${u.name} reaches ${hit.name}`;
        }
      }
      for(const other of proposed) {
        if(other.unit.id===u.id||other.unit.level!==u.level)continue;
        // Compare positions at the same instant, still allowing counters to touch at their edges.
        const v=other.unit;
        if(detectSweptContact({
          startA:u.pose,endA:item.nextPose,lengthA:u.length-1e-6,widthA:u.width-1e-6,
          startB:v.pose,endB:other.nextPose,lengthB:v.length-1e-6,widthB:v.width-1e-6
        }).hit) {
          return `${u.name} reaches ${other.unit.name}`;
        }
      }
    }
    return null;
  };

  const hostilePair=(a,b)=>{
    if(a.actorUuid===b.actorUuid||a.level!==b.level)return false;
    if(a.hidden||b.hidden)return false;
    if(a.disposition!==0&&b.disposition!==0)return a.disposition!==b.disposition;
    return true;
  };

  const hasContact=currentUnits=>{
    const riderUnits=roofRiders.map(r=>{
      const host=currentUnits.find(u=>u.id===r.vehicleUuid);
      const pt=host?counterPoint(host.pose,r.forward,r.right):tokenPose(r.tok).pose;
      return {id:r.id,actorUuid:r.actorUuid,name:r.name,disposition:r.disposition,hidden:r.hidden,level:r.level,scale:r.scale,pose:pt};
    });
    const allUnits=[...currentUnits,...riderUnits];
    for(let i=0;i<allUnits.length;i++) {
      for(let j=i+1;j<allUnits.length;j++) {
        const a=allUnits[i],b=allUnits[j];
        if(!hostilePair(a,b))continue;
        const dist=Math.hypot(a.pose.x-b.pose.x,a.pose.y-b.pose.y);
        if(dist>maxRange+1e-8)continue;
        const tokA=tokenMap.get(a.id);
        const blocked=wallBlocksSight(
          wallsAt(tokA),
          {x:a.pose.x*a.scale,y:a.pose.y*a.scale},
          {x:b.pose.x*b.scale,y:b.pose.y*b.scale}
        );
        if(!blocked)return {a:a.name,b:b.name,distance:Number(dist.toFixed(2))};
      }
    }
    return null;
  };

  const plan=planOutOfContactFastForward({
    turn:state.turn,
    phase:state.phase,
    maxTurns,
    units,
    hasContact,
    obstacleStop,
    ruleset:activeRuleset(state)
  });
  if(plan.alreadyInContact) {
    throw new Error(`Hostile participants already have line of sight (${plan.contact.a} and ${plan.contact.b} at ${plan.contact.distance}"); play out the turn normally.`);
  }
  if(plan.stoppedBy&&plan.phasesAdvanced===0) {
    throw new Error(`Cannot fast-forward: ${plan.stoppedBy} in Turn ${state.turn}, Phase ${state.phase}. Play out the phase normally.`);
  }

  for(const u of plan.units) {
    if(!(u.moved>0))continue;
    const tok=tokenMap.get(u.id);
    if(tok)await updatePose(tok,u.pose,u.scale);
  }
  for(const rider of roofRiders) {
    const host=plan.units.find(u=>u.id===rider.vehicleUuid);
    if(host&&host.moved>0) {
      const shape=tokenPose(rider.tok);
      const pt=counterPoint(host.pose,rider.forward,rider.right);
      await updatePose(rider.tok,{...shape.pose,x:pt.x,y:pt.y},shape.scale);
    }
  }
  state.turn=plan.endTurn;
  state.phase=plan.endPhase;
  state.movementStarted=false;
  await saveEncounter(state);

  if(plan.contact) {
    return `Fast-forwarded ${plan.phasesAdvanced} phase${plan.phasesAdvanced===1?"":"s"} to Turn ${plan.endTurn}, Phase ${plan.endPhase}: first contact established between ${plan.contact.a} and ${plan.contact.b} at ${plan.contact.distance}". Resume normal play.`;
  }
  if(plan.stoppedBy) {
    return `Fast-forwarded ${plan.phasesAdvanced} phase${plan.phasesAdvanced===1?"":"s"} to Turn ${plan.endTurn}, Phase ${plan.endPhase}: stopped before ${plan.stoppedBy}. Resume normal play.`;
  }
  return `Fast-forwarded ${plan.phasesAdvanced} phases (${maxTurns} turn${maxTurns===1?"":"s"}) to Turn ${plan.endTurn}, Phase ${plan.endPhase}: still no hostile line of sight.`;
}
