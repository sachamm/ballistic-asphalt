// SPDX-License-Identifier: GPL-3.0-only
import {choosePace,halvedPedestrianSpeed,normalRunningSpeed,pedestrianActionRefusal,stepExhausted,NO_STEP_LEFT,pedestrianAllowance,pedestrianCanMove,pedestrianSpent,pedestrianPhase,pedestrianSpeed,pedestrianStep,tickPedestrian} from "../rules/pedestrians.mjs";
import {rubbleUnder,rubbleStepRefusal} from "../rules/pedestrian-rubble.mjs";
import {sledItem} from "../rules/personal-storage.mjs";
import {deployedSled} from "../rules/aquatic-gear.mjs";

function towSpeed({system,items}) {
  const water=system.waterExposure;
  return water?.sledSpeed>0&&["surface","diving"].includes(water.mode)&&deployedSled(items.contents)?water.sledSpeed:0;
}
export function footSpeed(actor,state=null) {
  const ruleset=activeRuleset(state),weightPenaltyMph=weightSpeedPenaltyMph(actor);
  const speed=pedestrianSpeed(actor.system,state,{weightPenaltyMph,ruleset});
  return speed>0&&actor.system.pedestrian?.pace!=="crawl"&&towSpeed(actor)||(carriesPortableFlamethrower(actor.items.contents)?halvedPedestrianSpeed(speed):speed);
}
// The fastest this person can choose to run, with what they carry.
export const runningLimit=(actor,state)=>normalRunningSpeed(actor.system,{weightPenaltyMph:weightSpeedPenaltyMph(actor),ruleset:activeRuleset(state)});
export function footAllowance(actor,state) {
  const ruleset=activeRuleset(state),swimSpeed=towSpeed(actor),weightPenaltyMph=weightSpeedPenaltyMph(actor);
  return pedestrianAllowance(actor.system,state,swimSpeed?{towing:true,swimSpeed,weightPenaltyMph,ruleset}:{halved:carriesPortableFlamethrower(actor.items.contents),weightPenaltyMph,ruleset});
}
import {pedestrianTerrainAt,waterStepEffect,ditchesLeft,ditchStepRefusal,climbStartRefusal,NO_HALF_STEP_LEFT,NO_SWIM_STEP_LEFT,NO_SKILL_SWIM_STEP_LEFT,HALF_SPEED_NOTE,SWIM_FINS_NOTE,SWIM_SKILL_NOTE,ditchClimbPhases} from "../rules/pedestrian-water.mjs";
import {wornTank} from "../rules/aquatic-gear.mjs";
import {wearsSwimFins,SWIM_FINS_SPEED} from "../rules/swim-fins.mjs";
import {COMPENDIUM_PUBLICATION,swimTurnAllowed} from "../rules/compendium-skills.mjs";
import {characterSwimProfile} from "./aquatic-gear.mjs";
import {characterUsesWeightEncumbrance,characterWeightLoadout,weightSpeedPenaltyMph} from "./weight-encumbrance.mjs";
import {worldPublications} from "./publications.mjs";
import {carriesPortableFlamethrower,PFT_HALF_SPEED_NOTE} from "../rules/anti-aircraft-pft.mjs";
import {pedestrianWoodsAt,WOODS_HALF_SPEED_NOTE} from "../rules/atlas-terrain.mjs";
import {atlasTerrainAllowed} from "./atlas-terrain.mjs";
import {sceneTerrainRegions} from "../rules/terrain-scene.mjs";
import {polygonsOverlapInterior} from "../rules/terrain.mjs";
import {heavyWallStepRefusal} from "../rules/arena-walls.mjs";
import {besideClimb,pedestrianInRubble,terrainRegionSources} from "./terrain-regions.mjs";
import {settleStairs} from "../rules/pedestrian-stairs.mjs";
import {phaseStamp} from "../rules/hazards.mjs";
import {phasesPerTurn} from "../rules/ruleset.mjs";
import {activeRuleset} from "./ruleset.mjs";
import {runningStep} from "../rules/foot-collision.mjs";
import {climbRecord,climbText,offGroundRefusal} from "../rules/climbing.mjs";
import {heightsTouch} from "./climb-height.mjs";
import {canBeRunInto,runInto} from "./foot-collision.mjs";
import {fallRecord,lowerFallen,queueFall,rollFall,steppedEdge} from "./personal-falls.mjs";
import {lookForCover} from "./open-cover.mjs";
import {counterCorners,overlaps,sweptPoses} from "../rules/geometry.mjs";
import {resizePedestrianCounters} from "./counters.mjs";
import {projectPhaseObligations} from "../rules/movement-obligations.mjs";
import {towingActorOf} from "./trailers.mjs";
import {carriedByActor} from "./rigs.mjs";
import {encounterCounters} from "./encounter-scene.mjs";
import {choice} from "../rules/validation.mjs";
import {levelOf} from "./evening-out.mjs";
import {edgeCrossing} from "../rules/edges.mjs";
import {levelEdges} from "./edges.mjs";
import {roofBelow,dropOnRoof,placeBehind} from "./roof-landing.mjs";
import {moveOnGround} from "./ground-move.mjs";
import {savedPositionTolerance} from "../rules/fixed-obstacle-collision.mjs";
import {amendError} from "./gm-notice.mjs";
const replace=value=>new foundry.data.operators.ForcedReplacement(value);

export function participantHidden(entry,state,scene,user) {
  if(entry.hidden)return true;
  const onEncounter=typeof entry.getDependentTokens==="function"||typeof entry.getActiveTokens==="function"?encounterCounters(entry,state):[];
  const tokens=onEncounter.length?onEncounter:(scene?.tokens?.contents??[]).filter(t=>t.actor?.uuid===entry.uuid);
  if(tokens.length)return tokens.every(t=>Boolean(t.hidden||t.isSecret));
  return Boolean(user&&!user.isGM&&typeof entry.testUserPermission==="function"&&!entry.testUserPermission(user,"OBSERVER"));
}

export async function startPedestrian(actor,state) {
  const ruleset=activeRuleset(state),prior=foundry.utils.deepClone(actor.system.pedestrian??{});
  await resizePedestrianCounters(actor);
  await actor.update({"system.pedestrian":replace({...prior,encounter:state.id,phase:pedestrianPhase(state),stamp:phaseStamp(state,ruleset),spent:0,movementTurn:`${state.id}:${state.turn}`,turnMoved:0,turnBudget:0,melee:{},pace:prior.pace??"run",prone:prior.prone??false,standingUntil:null,ditchClimb:null,search:null,trace:[],...(prior.bunker?{bunker:null,cover:"open"}:{})})});
}
export async function advancePedestrian(actor,state) {
  const data=actor.system.pedestrian??{};
  if(data.encounter!==state.id)return;
  const ruleset=activeRuleset(state),now=phaseStamp(state,ruleset);
  const next=settleStairs(tickPedestrian(data,Math.max(0,now-(data.stamp??now)),{ruleset}),state,{ruleset});
  const stood=Boolean(next.standingUntil&&next.standingUntil<=now);
  if(stood)Object.assign(next,{standingUntil:null,prone:false,pace:"stationary"});
  await actor.update({"system.pedestrian":replace({...next,phase:pedestrianPhase(state),stamp:now,spent:0})});
  return stood;
}
export async function pedestrianAction(actor,action,payload,state,user,{tokenFor,tokenPose,updatePose,saveEncounter,afterMove=async()=>[],collisionDeps=null}={}) {
  if(actor?.type!=="driver"||!actor.testUserPermission(user,"OWNER"))throw new Error("Own this pedestrian to perform the action.");
  const participant=Boolean(state.active&&state.participants.includes(actor.uuid));
  if(!participant||actor.system.onFoot===false)throw new Error(pedestrianActionRefusal(actor.system,action,state,{participant}));
  if(payload.phase!==`${state.id}:${state.turn}:${state.phase}`)throw new Error("The phase has changed; refresh before acting.");
  if(action==="personalCover") {
    if(!user.isGM)throw new Error("The GM records scene cover.");
    const cover=choice(payload.cover,["open","rubble","peeking","safe"],"cover");const left=actor.system.pedestrian?.bunker;const found=actor.system.pedestrian?.search;await actor.update({"system.pedestrian.cover":cover,"system.pedestrian.bunker":null,...(found?.modifier?{"system.pedestrian.search":replace({...foundry.utils.deepClone(found),modifier:0})}:{})});return `${actor.name}: ${cover} cover recorded${left?`; back in the event from the pedestrian bunker ${left}`:""}.`;
  }
  const refusal=pedestrianActionRefusal(actor.system,action,state,{participant});
  if(refusal)throw new Error(refusal);
  const ruleset=activeRuleset(state),perTurn=phasesPerTurn(ruleset),now=phaseStamp(state,ruleset);
  const phaseWord=n=>n===5?"five":n===10?"ten":String(n);
  const data=foundry.utils.deepClone(actor.system.pedestrian??{});
  const weightPenaltyMph=weightSpeedPenaltyMph(actor);
  const weightLoad=characterUsesWeightEncumbrance(actor.system)?characterWeightLoadout(actor):null;
  if(action==="pedestrianPace") {
    await actor.update({"system.pedestrian":replace(choosePace(actor.system,payload,state,{weightPenaltyMph,ruleset}))});
    const pft=carriesPortableFlamethrower(actor.items.contents),effective=pft?halvedPedestrianSpeed(pedestrianSpeed(actor.system,null,{weightPenaltyMph,ruleset})):pedestrianSpeed(actor.system,null,{weightPenaltyMph,ruleset});
    return `${actor.name}: ${payload.pace}, ${effective} mph${pft&&effective>0?" (halved by portable flamethrower)":""}${weightPenaltyMph?` (-${weightPenaltyMph} mph weight encumbrance)`:""}.`;
  }
  if(action==="finishPedestrianMove") {
    await actor.update({"system.pedestrian.phase":pedestrianPhase(state),"system.pedestrian.spent":footAllowance(actor,state),"system.pedestrian.declinedTurn":`${state.id}:${state.turn}`});return `${actor.name}: remaining movement declined.`;
  }
  if(action==="dropProne") {
    await actor.update({"system.pedestrian":replace({...data,prone:true,pace:"stationary",standingUntil:null})});return `${actor.name}: prone.`;
  }
  if(action==="standUp") {
    await actor.update({"system.pedestrian":replace({...data,standingUntil:now+perTurn,pace:"stationary"})});return `${actor.name}: standing up; completes in ${phaseWord(perTurn)} phases.`;
  }
  // Sacha's house rule (2026-12-24, #278): climbing out of a ditch 2 ft wide or more takes a full turn. The climb is
  // one turn spent in the ditch without moving, as standing up takes one turn; the next step from this square
  // may then leave the ditch.
  if(action==="climbDitch") {
    const token=await tokenFor(actor,payload.tokenUuid,user),geometry=tokenPose(token);
    const {regions}=sceneTerrainRegions(terrainRegionSources(token.parent,token),geometry.scale);
    const here=pedestrianTerrainAt(regions,geometry.pose),context={encounter:state.id,now,pose:geometry.pose};
    const refusal=climbStartRefusal(here,data.ditchClimb,context);
    if(refusal)throw new Error(refusal);
    const climbPhases=ditchClimbPhases(ruleset);
    await actor.update({"system.pedestrian":replace({...data,ditchClimb:{encounter:state.id,until:now+climbPhases,x:geometry.pose.x,y:geometry.pose.y}})});
    return `${actor.name}: climbing out of ${here.ditches.map(ditch=>ditch.name).join(", ")}; can step out in ${phaseWord(climbPhases)} phases.`;
  }
  if(action==="lookForCover")return lookForCover(actor,await tokenFor(actor,payload.tokenUuid,user),payload,state,{...collisionDeps(),tokenPose,inRubble:pedestrianInRubble});
  if(action!=="movePedestrian")throw new Error("Unknown pedestrian action.");
  const spent=pedestrianSpent(actor.system,state);
  const token=await tokenFor(actor,payload.tokenUuid,user),geometry=tokenPose(token);
  const point=pedestrianStep(geometry.pose,payload.dx,payload.dy),preview={...geometry.pose,...point,rotation:0};
  const path=sweptPoses(geometry.pose,preview);
  const movementTurn=`${state.id}:${state.turn}`,sameTurn=data.movementTurn===movementTurn;
  // Classic p. 37: a step whose destination square is in rubble (entering it,
  // or rubble to rubble) is the pedestrian's one square for the turn, taken in
  // phase 1, in place of the pace schedule. Stepping out of rubble onto open
  // ground is an ordinary step (Sacha's ruling, 2026-12-24).
  // Movement declined earlier this turn rules the step out, through an explicit
  // marker, since a crawler can decline in a phase that allots it nothing.
  // At the top of a climb (#15) nothing on the ground is read, and each step passes over what was climbed, or something
  // joined to it of the same height, and ends on it or at its edge; getting off is climbing down.
  const climb=climbRecord(data,state),fromFeet=token.toObject(true).elevation??0;
  const uphill=levelEdges(token,geometry.scale).edges.filter(edge=>edge.climb&&edgeCrossing(edge,geometry.pose,preview)===-1);
  const ledge=uphill.find(edge=>climb?.region==="edge:"+edge.id&&climb.height===edge.height*15&&climb.height===climb.top);
  if(!climb&&uphill.length)throw new Error("Climb the edge before stepping onto the higher ground.");
  const up=ledge?null:climb,toFeet=ledge?fromFeet+climb.height:fromFeet;
  const destination=ledge?{toObject:()=>({...token.toObject(true),elevation:toFeet})}:token;
  const placed=terrainRegionSources(token.parent,destination),scenery=sceneTerrainRegions(placed,geometry.scale);
  const side=0.25-2*savedPositionTolerance(geometry.scale),passesOver=region=>path.some(pose=>polygonsOverlapInterior(counterCorners(pose,side,side),region.points));
  const beside=up?scenery.regions.filter(region=>(region.id===up.region||region.climb&&region.climbFeet===up.top)&&besideClimb({...geometry,pose:preview},region)):[],footing=beside.filter(passesOver);
  if(up&&!footing.length)throw new Error(beside.length?`That step goes along the outside of ${up.name}. Step onto it first, or climb down.`:`That step leaves ${up.name}. ${offGroundRefusal(up)}`);
  const stood=footing.find(region=>region.id===up.region)??footing[0];
  const sources=up?[]:placed,{regions,unsupported}=up?{regions:[],unsupported:[]}:scenery;
  const rubble=rubbleUnder(regions,[preview]).map(region=>region.name);
  // A rubble Region whose shape cannot be read is named rather than skipped silently.
  const rubbleIds=new Set(sources.filter(source=>source.terrain?.kind==="rubble").map(source=>source.id));
  const notes=unsupported.filter(entry=>rubbleIds.has(entry.id)).map(entry=>`${entry.name}: rubble ignored; ${entry.reason}`);
  // Sacha's house rule for water and ditches (2026-12-24, #278), by the squares the step leaves and enters.
  // When Compendium 1990 is allowed, trained Swimming (p. 42) enables deep-water movement at skill/encumbrance speed.
  const from=pedestrianTerrainAt(regions,geometry.pose),to=pedestrianTerrainAt(regions,preview);
  const sled=deployedSled(actor.items.contents)&&["surface","diving"].includes(actor.system.waterExposure?.mode);
  const towing=sled&&actor.system.waterExposure.sledSpeed>0;
  if(!to.water.length&&actor.items.some(i=>sledItem(i)&&i.system.wearMode==="worn"&&i.system.ge===2))
    throw new Error("Stop and unload the sled, then choose the dry position before going ashore.");
  if(towing&&(!to.water.length||!from.water.length))throw new Error("Stop the sled before leaving the water.");
  const compendium=worldPublications().has(COMPENDIUM_PUBLICATION);
  const inDeepWater=from.depthFeet>3||to.depthFeet>3;
  const hasFins=wearsSwimFins(actor.items.contents)||Boolean(wornTank(actor.items.contents,actor.system));
  const skillSwim=!towing&&compendium&&inDeepWater?characterSwimProfile(actor):null;
  const water=waterStepEffect(from,to,{swimFins:towing||(!compendium&&hasFins),swim:skillSwim});
  if(water.refusal)throw new Error(water.refusal);
  const ditchRefusal=ditchStepRefusal(ditchesLeft(from,to),data.ditchClimb,{encounter:state.id,now,pose:geometry.pose},{ruleset});
  if(ditchRefusal)throw new Error(ditchRefusal);
  // Arena walls and bunkers (Classic p. 5, #12): a heavy wall can't be climbed, or stepped onto from the top
  // of a climb; a low wall is crossed without
  // stopping, and entering a bunker's notch makes the pedestrian safe but out of the event.
  const enters=points=>polygonsOverlapInterior(counterCorners(preview,0.25,0.25),points);
  // Only on entering: a pedestrian already overlapping a heavy wall can step out of it, and one the GM brought
  // back to a bunker may walk on inside the notch or out of it.
  const inside=points=>polygonsOverlapInterior(counterCorners(geometry.pose,0.25,0.25),points);
  const wallRefusal=heavyWallStepRefusal(scenery.regions,enters,inside);
  if(wallRefusal)throw new Error(wallRefusal);
  const bunker=regions.filter(region=>region.kind==="bunker"&&enters(region.points)&&!inside(region.points)).map(region=>region.name);
  const waterOrDitchIds=new Set(sources.filter(source=>["water","ditch"].includes(source.terrain?.kind)).map(source=>source.id));
  notes.push(...unsupported.filter(entry=>waterOrDitchIds.has(entry.id)).map(entry=>`${entry.name}: ignored for pedestrians; ${entry.reason}`));
  // Optional Road Atlas 3 (p. 46) dense wet woods slow pedestrians to half speed (#311).
  const woods=atlasTerrainAllowed()?pedestrianWoodsAt(regions,preview):[];
  // Half speed doesn't apply to rubble's one square a turn, which is its own rate.
  const pft=carriesPortableFlamethrower(actor.items.contents);
  const swimming=(towing||Boolean(water.swimming))&&!rubble.length,swimSpeed=swimming?(towing?actor.system.waterExposure.sledSpeed:(water.swimSpeed??SWIM_FINS_SPEED)):null;
  if(swimming&&!towing&&compendium&&data.lastStep?.swimming&&data.lastStep.encounter===state.id&&(now-(data.lastStep.at??-999))<=perTurn) {
    const prevHeading=Math.atan2(data.lastStep.dx,-data.lastStep.dy)*180/Math.PI;
    const nextHeading=Math.atan2(payload.dx,-payload.dy)*180/Math.PI;
    if(!swimTurnAllowed(prevHeading,nextHeading))throw new Error("Swimmers can change direction up to 90 degrees per move (Compendium p. 42).");
  }
  const halved=(water.halved||woods.length>0||pft)&&!rubble.length&&!swimming;
  if(weightLoad?.overLimit)throw new Error(`Carried weight (${weightLoad.totalWeightLbs} lb) exceeds the solo carrying limit; drop equipment before moving.`);
  if(weightLoad?.restEveryOtherTurn&&data.heavyMovedTurn===`${state.id}:${state.turn-1}`) {
    throw new Error("Carrying 121–200 lb requires resting every other turn (Compendium p. 49); decline movement this turn.");
  }
  const allowance=pedestrianAllowance(actor.system,state,{halved,swimSpeed,towing,weightPenaltyMph,ruleset});
  if(rubble.length) {
    const refusal=rubbleStepRefusal({phase:state.phase,movedThisTurn:Math.max(sameTurn?data.turnMoved??0:0,spent),declined:data.declinedTurn===movementTurn,canMove:pedestrianCanMove(actor.system,state,{ruleset})});
    if(refusal)throw new Error(`${refusal} Rubble: ${rubble.join(", ")}.`);
  } else if(stepExhausted(actor.system,state,{halved,swimSpeed,towing,weightPenaltyMph,ruleset})) {
    if(swimming) {
      const reason=towing?NO_STEP_LEFT:(water.withFins||!water.swimSpeed)?NO_SWIM_STEP_LEFT:NO_SKILL_SWIM_STEP_LEFT(water.swimSpeed);
      throw new Error(`${reason} Water: ${water.water.map(region=>`${region.name} (${region.depthFeet} ft)`).join(", ")}.`);
    }
    throw new Error(halved?(water.halved?`${NO_HALF_STEP_LEFT} Water: ${water.water.map(region=>`${region.name} (${region.depthFeet} ft)`).join(", ")}.`:woods.length?`In dense wet woods a pedestrian moves at half speed (Road Atlas 3, p. 46), and no half-speed step remains this phase. Woods: ${woods.map(region=>region.name).join(", ")}.`:"Carrying a portable flamethrower halves pedestrian speed, and no half-speed step remains this phase."):NO_STEP_LEFT);
  }
  const participants=[];
  for(const uuid of state.participants) {
    const entry=uuid===actor.uuid?actor:await fromUuid(uuid);
    if(!entry||(entry.uuid!==actor.uuid&&entry.system?.destroyed))continue;
    participants.push(entry.type==="driver"
      ?{uuid:entry.uuid,name:entry.name,type:entry.type,system:entry.system,footSpeed:footSpeed(entry,state),footAllowance:footAllowance(entry,state),hidden:entry.uuid!==actor.uuid&&participantHidden(entry,state,token.parent,user)}
      :{uuid:entry.uuid,name:entry.name,type:entry.type,system:entry.system,towed:Boolean(towingActorOf(entry)),carried:Boolean(carriedByActor(entry)),hidden:participantHidden(entry,state,token.parent,user)});
  }
  const orderRefusal=projectPhaseObligations({state,participants,viewerIsGM:Boolean(user?.isGM),ruleset})?.orderRefusalFor(actor.uuid);
  if(orderRefusal)throw new Error(orderRefusal.message);
  const left=preview.x-0.125,top=preview.y-0.125;
  if(left<0||top<0||(token.parent.width&&left+0.25>token.parent.width/geometry.scale)||(token.parent.height&&top+0.25>token.parent.height/geometry.scale))throw new Error("The step leaves the scene.");
  const edge=climb?null:steppedEdge(token,geometry.pose,preview,geometry.scale);
  const landing=()=>edge?roofBelow(token,preview,edge.feet,state,tokenPose,{edge:true}):null;
  const below=landing();
  const met=[],barred=[],runs=runningStep(actor.system)&&!rubble.length;
  for(const other of token.parent.tokens)if(other.id!==token.id&&other.actor&&["vehicle","driver"].includes(other.actor.type)&&other.actor.system.onFoot!==false&&levelOf(other)===levelOf(token)) {
    if(other.uuid===below?.vehicle)continue;
    const shape=tokenPose(other);
    const reached=path.findIndex(pose=>overlaps(counterCorners(pose,0.25-1e-8,0.25-1e-8),counterCorners(shape.pose,shape.length-1e-8,shape.width-1e-8)));
    if(reached<0||!heightsTouch(token,other))continue;
    // Someone already in the same space, such as a climber who fell onto a person or a vehicle, may step clear of it.
    // A step can't always clear a car in one go, so one that heads away from its middle is enough.
    const away=pose=>Math.hypot(pose.x-shape.pose.x,pose.y-shape.pose.y);
    if(reached===0&&(!overlaps(counterCorners(preview,0.25-1e-8,0.25-1e-8),counterCorners(shape.pose,shape.length-1e-8,shape.width-1e-8))||away(preview)>away(geometry.pose)+1e-6))continue;
    (runs&&other.actor.uuid!==actor.uuid&&canBeRunInto(other,state)?met:barred).push({other,reached,shape});
  }
  const first=list=>list.reduce((best,next)=>!best||next.reached<best.reached?next:best,null),struck=first(met),bar=first(barred);
  if(bar&&!(struck?.reached<bar.reached))throw new Error(`The step enters ${bar.other.name??bar.other.actor.name}; use boarding or resolve contact instead.`);
  // A runner's step into someone's square is a collision with the first person it reaches (p. 45; Sacha, 2026-12-25).
  if(struck) {
    const {other,shape}=struck,there=pedestrianTerrainAt(regions,shape.pose),slowed=deep=>speed=>deep?halvedPedestrianSpeed(speed):speed,capped=cap=>base=>base>0?Math.min(cap,base):0;
    const crawling=actor.system.pedestrian?.pace==="crawl",runnerLand=pedestrianSpeed(actor.system,null,{weightPenaltyMph,ruleset});
    const speed=swimming&&!crawling?(towing?swimSpeed:capped(swimSpeed??SWIM_FINS_SPEED)(pedestrianSpeed(actor.system,null,{ruleset}))):slowed(halved)(runnerLand);
    const otherActor=other.actor??other,otherCrawling=otherActor?.system?.pedestrian?.pace==="crawl";
    const otherTowing=otherActor?.items?towSpeed(otherActor):0;
    const otherHasFins=wearsSwimFins(otherActor?.items?.contents??[])||Boolean(wornTank(otherActor?.items?.contents??[],otherActor?.system));
    const otherSkillSwim=!otherTowing&&compendium&&there.depthFeet>3&&otherActor?.type==="driver"?characterSwimProfile(otherActor):null;
    const otherWater=waterStepEffect(there,there,{swimFins:Boolean(otherTowing)||(!compendium&&otherHasFins),swim:otherSkillSwim});
    const otherPft=carriesPortableFlamethrower(otherActor?.items?.contents??[]);
    const otherWeightPenalty=otherActor?.type==="driver"?weightSpeedPenaltyMph(otherActor):0;
    const otherLand=otherActor?.type==="driver"?pedestrianSpeed(otherActor.system,null,{weightPenaltyMph:otherWeightPenalty,ruleset}):null;
    const otherSpeed=(otherTowing||otherWater.swimming)&&!otherCrawling?(otherTowing?()=>otherTowing:capped(otherWater.swimSpeed??SWIM_FINS_SPEED)):base=>slowed(otherWater.halved||otherPft)(otherLand!==null?Math.min(base,otherLand):base);
    const saveRunner=record=>actor.update({"system.pedestrian":replace(foundry.utils.deepClone(record))});
    return runInto(actor,token,other,{dx:payload.dx,dy:payload.dy,speed,otherSpeed},state,{...collisionDeps(),tokenPose,saveRunner,saveEncounter});
  }
  // A step over a scene edge onto its drop side is a fall (#15). At the top of a climb the ground's edges don't count. Its
  // injury is rolled before anything is written.
  let fall=null,drop=null;
  if(edge) {
    const read=()=>JSON.stringify([actor.system.pedestrian,actor.system.health,actor.system.medical,actor.system.onFoot,tokenPose(token).pose,token.elevation,steppedEdge(token,geometry.pose,preview,geometry.scale),landing(),collisionDeps().encounter()]),seen=read();
    if(below)drop=await dropOnRoof(below,state,collisionDeps());
    fall=drop?.climb?{damage:0,text:drop.text}:await rollFall(edge.feet,collisionDeps());
    if(read()!==seen)throw new Error("Something changed while this fall was rolled; nothing was applied. Try again.");
  }
  // A rubble step is the whole turn's movement (p. 37): the turn's budget is
  // recorded as used up, so turn-wide limits such as melee's see a full move.
  const turnMoved=(sameTurn?data.turnMoved??0:0)+0.25;
  // The record and the counter are two documents. Each write is confirmed by reading it back, as for a vehicle's ordinary move (#98, #35): a counter
  // that does not move puts the record back, so nothing is spent and nothing below runs. The counter is compared within the Token's pixel rounding.
  const priorRecord=foundry.utils.deepClone(data),nextRecord={...data,...(up?{climb:{...up,region:stood.id,name:stood.name}}:{}),...(rubble.length?{rubbleTurn:movementTurn}:{}),...(weightLoad?.restEveryOtherTurn?{heavyMovedTurn:movementTurn}:{}),ditchClimb:null,...(bunker.length?{cover:"safe",bunker:bunker.join(", ")}:{}),movedPhase:pedestrianPhase(state),lastStep:{encounter:state.id,turn:state.turn,at:now,dx:payload.dx,dy:payload.dy,...(rubble.length?{rubble:true}:{}),...(swimming&&to.depthFeet>3?{swimming:true}:{})},phase:pedestrianPhase(state),spent:spent+0.25,movementTurn,turnMoved,turnBudget:rubble.length?turnMoved:Math.max(sameTurn?data.turnBudget??0:0,data.pace==="crawl"?0.5:pedestrianSpeed(actor.system,null,{weightPenaltyMph,ruleset})/10),sprintedPhase:data.sprintedPhase||data.pace==="sprint",trace:[...(data.trace??[]),...path],...(fall?{prone:true,pace:"stationary",standingUntil:null,stoppedTurn:movementTurn}:{})};
  if(fall)Object.assign(nextRecord,fallRecord(state,fall.damage,"a fall"));
  if(drop?.climb)nextRecord.climb=drop.climb;
  if(ledge)nextRecord.climb=null;
  const inches=at=>`${Math.round(at.x*1000)/1000} in, ${Math.round(at.y*1000)/1000} in`,near=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)<=savedPositionTolerance(geometry.scale);
  try{await moveOnGround({name:actor.name,subject:"pedestrian",readTurn:()=>actor.system.pedestrian??{},turnState:nextRecord,saveTurn:()=>actor.update({"system.pedestrian":replace(foundry.utils.deepClone(nextRecord))}),restoreTurn:()=>actor.update({"system.pedestrian":replace(foundry.utils.deepClone(priorRecord))}),
    moveToken:()=>updatePose(token,preview,geometry.scale,ledge?{elevation:toFeet}:{}),
    readToken:()=>({...tokenPose(token).pose,elevation:token.toObject(true).elevation??0}),
    original:{...geometry.pose,elevation:fromFeet},intended:{...preview,elevation:toFeet},
    samePosition:(a,b)=>near(a,b)&&a.elevation===b.elevation,where:inches});}
  catch(error) {
    // The counter moved, though not where planned: movement has begun this phase.
    // The record already holds what the intended square gave (cover, a bunker, rubble, a ditch left), so the GM checks that too.
    if(error.adjusted){error=amendError(error,text=>`${text} The pedestrian's cover, rubble and ditch records are those of the intended square: check them as well.`);state.movementStarted=true;try{await saveEncounter(state);}catch{throw amendError(error,text=>`${text} The encounter's record that movement has begun was not saved either.`);}}
    throw error;
  }
  const terrainNotes=[...(swimming?[`${towing?"Towed at "+swimSpeed+" mph":(water.withFins||!water.swimSpeed)?SWIM_FINS_NOTE:SWIM_SKILL_NOTE(water.swimSpeed)}: ${water.water.map(region=>`${region.name} (${region.depthFeet} ft)`).join(", ")}`]:[]),...(water.halved&&!rubble.length?[`${HALF_SPEED_NOTE}: ${water.water.map(region=>`${region.name} (${region.depthFeet} ft)`).join(", ")}`]:[]),...(woods.length&&!rubble.length?[`${WOODS_HALF_SPEED_NOTE}: ${woods.map(region=>region.name).join(", ")}`]:[]),...(pft&&!rubble.length&&!swimming?[PFT_HALF_SPEED_NOTE]:[]),...(ditchesLeft(from,to).length?[`climbed out of ${ditchesLeft(from,to).map(ditch=>ditch.name).join(", ")}`]:[]),...(bunker.length?[`entered the pedestrian bunker ${bunker.join(", ")}: safe, but out of the event until the GM changes their cover`]:[])];
  const above=ledge?[`stepped onto the ledge at ${toFeet} ft elevation`]:up?[`${climbText(up)}, so nothing on the ground is checked, only fire, smoke and gas that reach that high`]:[];
  // The step and the fall are recorded, so the fall's injury comes first: nothing else that fails can lose it.
  const lowered=fall?await lowerFallen(token,edge.feet):"";let fell="",failed=null;
  if(fall) {
    const behind=drop&&!drop.climb?await placeBehind(token,below.shape,{tokenPose,updatePose}):"";
    const result=drop?.climb?drop.text:`${drop?drop.text+", ":""}falls ${edge.feet} ft and lands prone; ${fall.text}`;
    const summary=[`${actor.name}: steps over an edge, ${result}`,lowered,behind].filter(Boolean).join("; ");
    try{fell=fall.damage?await queueFall(actor,fall.damage,summary,state,"a fall",{...collisionDeps(),movement:true}):summary;}
    catch(error){failed=error;}
  }
  // The step can't be taken again, so where they landed still counts; or the GM is told to check it. The encounter is
  // read again, since what this step holds may not match what was saved.
  if(failed) {
    let landing;
    try{const now=collisionDeps().encounter(),found=await afterMove(actor,token,path,now);now.movementStarted=true;await saveEncounter(now);landing=found.length?`Where they landed: ${found.join("; ")}.`:"";}
    catch{landing="What is on the ground where they landed was not all applied: the GM checks fire, spikes, mines, paint, oil and gas there.";}
    throw landing?amendError(failed,text=>`${text} ${landing}`):failed;
  }
  const ground=fall?await afterMove(actor,token,path,state).catch(error=>{throw amendError(error,text=>`${fell}. ${text}`);}):await afterMove(actor,token,path,state);
  const reports=[...terrainNotes,...notes,...above,...ground];
  state.movementStarted=true;await saveEncounter(state);
  const moved=rubble.length?`through rubble (${rubble.join(", ")}); no further movement this turn`:`${spent+0.25}/${allowance} this phase`;
  if(fall)return `${fell}. No further movement this turn.${reports.length?` ${reports.join("; ")}.`:""}`;
  return `${actor.name}: moved one quarter-inch square${rubble.length?" ":"; "}${moved}.${reports.length?` ${reports.join("; ")}.`:""}`;
}
