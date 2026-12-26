// SPDX-License-Identifier: GPL-3.0-only
// Compendium (1990), pp. 89-90. Vehicle contact and the crew command share
// one blast plan. Measure all cover before opening any wall.
import {BOMB_SOURCE,bombBuilding,bombFacing,bombWallHeightGap,bombGroup,bombRoll,bombWallCuts} from "../rules/ramming-bomb.mjs";
import {fireTurnKey} from "../rules/weapon-readiness.mjs";
import {firingPoint} from "../rules/line-of-fire.mjs";
import {mountLayout} from "../rules/armor-locations.mjs";
import {zoneDistance} from "../rules/hazards.mjs";
import {travelHeadingOf} from "../rules/collision-geometry.mjs";
import {counterCorners} from "../rules/geometry.mjs";
import {grenadeFirstImpact} from "../rules/grenades.mjs";
import {sceneTerrainRegions} from "../rules/terrain-scene.mjs";
import {blastLevels,fieldReachesLevel,levelsMeet} from "../rules/field-levels.mjs";
import {requireAllowedSource} from "../rules/publications.mjs";
import {worldPublications} from "./publications.mjs";
import {confirmedWrite,levelOf} from "./evening-out.mjs";
import {aboardUuids,cycleRiders,levelRecord} from "./grenades.mjs";
import {lowWallShields,arenaWallSegments} from "./scene-walls.mjs";
import {flightFeet,reachTo} from "./climb-height.mjs";
import {configureTerrainRegion,terrainRegionSources,terrainTagRecord,sameTerrain} from "./terrain-regions.mjs";
import {planCollapse,collapseHits,scatterCollapse} from "./building-collapse.mjs";
import {startCrewOperation} from "./crew-operation.mjs";
import {gmNotice,failureText} from "./gm-notice.mjs";
import {noteQueued} from "./fight-record.mjs";

function cover(scene,source,levels,scale,tokenPose) {
  const walls=arenaWallSegments({scene,levels},scale);
  for(const wall of scene.walls?.contents??[]) {
    if(wall.move===0||wall.door&&wall.ds===1||!levelsMeet(levels,wall.levels))continue;
    const [x,y,u,v]=wall.c;
    walls.push({id:wall.id,a:{x:x/scale,y:y/scale},b:{x:u/scale,y:v/scale}});
  }
  // Inset the carrier by a hair so lines along the firing face stay clear,
  // but lines through the body are blocked.
  for(const token of scene.tokens.contents) {
    if(token.actor?.type!=="vehicle"||!fieldReachesLevel(levels,levelOf(token)))continue;
    const {pose,length,width}=tokenPose(token),inset=token===source?1e-6:0;
    const points=counterCorners(pose,length-inset,width-inset);
    points.forEach((a,i)=>walls.push({id:token.uuid,a,b:points[(i+1)%4]}));
  }
  return walls;
}

function exposed(scene,source,side,state,plan,tokenPose) {
  const {point,levels,damage,segments}=plan;
  const hits=[],reports=[],seen=new Set(),aboard=aboardUuids(scene,state);
  const add=(actor,band,details)=>{
    if(!band.amount||seen.has(actor.uuid))return;
    seen.add(actor.uuid);
    hits.push({actorUuid:actor.uuid,...band,...details,cause:"ramming bomb"});
    reports.push(actor.name+(details.side?", "+details.side:"")+" "+band.amount);
  };
  for(const token of [source,...scene.tokens.contents]) {
    const actor=token.actor,person=actor?.type==="driver",host=token===source;
    if(!actor||seen.has(actor.uuid)||!fieldReachesLevel(levels,levelOf(token)))continue;
    if(person) {
      if(actor.system.onFoot===false||aboard.has(actor.uuid)||["safe","peeking"].includes(actor.system.pedestrian?.cover))continue;
    } else if(actor.type!=="vehicle"||actor.system.destroyed)continue;
    const shape=tokenPose(token);
    const gap=zoneDistance(point,person?{pose:shape.pose,length:0.25,width:0.25}:shape);
    const band=damage(host?0:reachTo(token,gap,{ground:plan.elevation,feet:plan.feet}));
    if(!band.amount)continue;
    if(!host&&grenadeFirstImpact(point,shape.pose,segments.filter(s=>s.id!==token.uuid)))continue;
    if(person) {
      if(!lowWallShields(scene,levels,point,shape.pose,actor.system,{where:{scene,levels}}))
        add(actor,band,{personalBurst:true});
    } else {
      add(actor,band,{side:host?side:bombFacing(shape,actor.system.design,point),burst:true,controlAmount:band.amount,
        travelHeading:travelHeadingOf(token,actor.system.speed)});
      for(const rider of cycleRiders(actor,token,state))add(rider,band,{personalBurst:true,rider:actor.uuid});
    }
  }
  return {hits,reports};
}

async function buildings(scene,source,state,plan,deps) {
  const {point,radius,scale,damage,segments}=plan,changes=[],planned=[];
  // Powered flight changes the blast height without moving the token's base.
  // Keep the scene level filter and let the wall's full height determine reach.
  for(const target of terrainRegionSources(scene,source,()=>plan.feet>0)) {
    if(!target.terrain?.collapseAt)continue;
    const region=scene.regions.get(target.id);
    const verticalGap=bombWallHeightGap(plan,region.toObject(true).elevation,target.terrain.heightFeet);
    if(verticalGap>radius+1e-8)continue;
    const {regions,unsupported}=sceneTerrainRegions([target],scale);
    if(unsupported.length) {
      changes.push({target,unreadable:true});
      continue;
    }
    // An impact at the endpoint is the wall being tested. Other runs of
    // this building still screen the far side. Ignore only the tested run.
    const clear=(end,run)=>{
      const blockers=segments.filter(s=>s.region!==target.id);
      for(const other of regions)if(other.run!==run)
        other.points.forEach((a,i)=>blockers.push({a,b:other.points[(i+1)%other.points.length]}));
      const first=grenadeFirstImpact(point,end,blockers);
      return !first||first.fraction>=1-1e-8;
    };
    const cuts=bombWallCuts(regions,point,radius,damage,scale,clear,verticalGap);
    if(!cuts.length)continue;
    const snapshot=terrainTagRecord(region);
    const next=bombBuilding(target.terrain,cuts);
    const collapse=next.kind==="rubble"?await planCollapse(scene,{...target,building:target.terrain},
      levelRecord(source),{roll:deps.roll,tokenPose:deps.tokenPose,scale},planned):null;
    const hits=collapse?collapseHits(scene,collapse,{tokenPose:deps.tokenPose,aboard:aboardUuids(scene,state),
      riders:(actor,token)=>cycleRiders(actor,token,state)}):[];
    changes.push({target,region,snapshot,next,collapse,hits,count:cuts.length});
  }
  return changes;
}

async function openWalls(scene,changes,hits,reports) {
  if(!changes.length)return;
  const key=foundry.utils.randomID();
  for(const {target,region,snapshot,next,collapse,hits:fallen,count,unreadable} of changes) {
    if(unreadable) {
      gmNotice(target.name+": unreadable building footprint. Check blast cover and wall damage manually.");
      continue;
    }
    try {
      const updated=await confirmedWrite(()=>configureTerrainRegion(region,current=>{
        if(!sameTerrain(current,target.terrain))throw new Error("The building changed during detonation.");
        return next;
      },game.user,{damage:true,snapshot}),()=>sameTerrain(region.toObject(true).flags?.["ballistic-asphalt"]?.terrain,next));
      if(!updated.saved)throw updated.error??new Error("The wall update was not saved.");
      if(collapse) {
        hits.push(...fallen);
        reports.push(target.name+" collapsed, "+await scatterCollapse(scene,target,collapse,key));
      } else reports.push(target.name+" opened in "+count+" quarter-inch sections");
    } catch(error) {
      gmNotice(target.name+": "+failureText(error)+" Check "+count+" wall sections and any collapse.");
      reports.push("The GM checks a building affected by the blast.");
    }
  }
}

export async function detonateBomb(actor,source,ids,side,state,person,deps) {
  requireAllowedSource("Ramming bomb",BOMB_SOURCE,worldPublications());
  const turn=fireTurnKey(state);
  const checkReady=()=>{
    if(actor.type!=="vehicle"||actor.system.destroyed||!actor.system.initialized)throw new Error("Choose a built vehicle still in play.");
    if(person&&person.system.lastFired===turn)throw new Error("This crew member has already acted this turn.");
  };
  checkReady();
  const {bp,count,radius}=bombGroup(actor.items.contents,ids);
  const scene=source.parent,shape=deps.tokenPose(source),{scale}=shape;
  const point=firingPoint(shape,side,mountLayout(actor.system.design.body));
  const {level,elevation=0}=levelRecord(source),levels=blastLevels(level),feet=flightFeet(source);
  const segments=cover(scene,source,levels,scale,deps.tokenPose);
  const {dice}=await deps.roll(count+"d6");
  const plan={point,levels,scale,elevation,feet,segments,radius,damage:bombRoll(bp,dice)};
  const {hits,reports}=exposed(scene,source,side,state,plan,deps.tokenPose);
  const changes=await buildings(scene,source,state,plan,deps);
  const current=levelRecord(source);
  if(!deps.holds(state)||foundry.utils.fromUuidSync(source.uuid)!==source||source.actor!==actor||
    flightFeet(source)!==feet||(current.elevation??0)!==elevation||current.level!==level||
    JSON.stringify(deps.tokenPose(source).pose)!==JSON.stringify(shape.pose))throw new Error("Check the counter and phase before detonation.");
  checkReady();
  const {units}=bombGroup(actor.items.contents,ids);
  const priorUnits=units.map(unit=>({id:unit.id,dp:unit.system.durability.value}));
  const consumed=id=>actor.items.get(id)?.system.bombSpent===true&&actor.items.get(id).system.durability.value===0;
  const spent=()=>units.every(unit=>consumed(unit.id));
  let partial=false;
  const spend=async()=>{
    const result=await confirmedWrite(()=>actor.updateEmbeddedDocuments("Item",units.map(unit=>({_id:unit.id,"system.bombSpent":true,"system.durability.value":0}))),spent);
    if(result.saved)return;
    // A hook can accept only one field. Restore just the values written by
    // this operation, leaving unrelated damage alone.
    const undo=[];
    for(const {id,dp} of priorUnits) {
      const current=actor.items.get(id)?.system;
      if(!current?.bombSpent&&current?.durability.value!==0)continue;
      const patch={_id:id};
      if(current.bombSpent)patch["system.bombSpent"]=false;
      if(current.durability.value===0)patch["system.durability.value"]=dp;
      undo.push(patch);
    }
    if(undo.length)partial=!(await confirmedWrite(()=>actor.updateEmbeddedDocuments("Item",undo),
      ()=>undo.every(change=>{
        const current=actor.items.get(change._id)?.system;
        return current&&!current.bombSpent&&(!("system.durability.value" in change)||current.durability.value===change["system.durability.value"]);
      }))).saved;
    if(result.error)throw result.error;
  };
  try {
    if(person) {
      const prior=person.system.lastFired??"";
      await startCrewOperation({name:"Ramming bomb",start:()=>person.update({"system.lastFired":turn}),started:()=>person.system.lastFired===turn,
        cancel:()=>person.update({"system.lastFired":prior}),idle:()=>person.system.lastFired===prior,spend,spent});
    } else {
      await spend();
      if(!spent())throw new Error("Check the ramming bomb charge before resolving the contact.");
    }
  } catch(error) {
    if(partial)throw Object.assign(new Error("Some charges could not be restored. Check the vehicle and crew action before continuing.",{cause:error}),{committed:true});
    throw error;
  }
  try {
    await openWalls(scene,changes,hits,reports);
    const report=actor.name+": ramming bomb, "+bp+" BP, "+radius+" inches, "+count+"d6 ["+dice.join(", ")+"]. "+reports.join(". ")+".";
    noteQueued({vehicle:actor.uuid,person:person?.id??null,skill:null,hand:false},hits);
    return await deps.queue(actor,[],state,report,hits);
  } catch(error) {
    throw Object.assign(error,{committed:true});
  }
}
