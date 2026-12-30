// SPDX-License-Identifier: GPL-3.0-only
import {contactPixel,renewedImpact,slideEndpoint,conformToAdvance} from "./vehicle-impact.mjs";
import {maneuverDifficulty,consumeMovement,phaseAllowancePlan} from "./movement.mjs";
import {CLASSIC_RULESET,isDeluxeRuleset,phasesPerTurn} from "./ruleset.mjs";
import {deluxeAeroDifficultyReduction} from "./deluxe/handling.mjs";
import {movementOrderRefusal} from "./movement-order.mjs";
import {movementPreview,sweptPoses} from "./geometry.mjs";
import {SPECIAL_MANEUVERS,specialManeuver,specialPreview,TURN_INTO_SKID,turnIntoSkid,turnIntoSkidPreview} from "./special-movement.mjs";
import {conditionDifficulty,weatherDifficulty} from "./conditions.mjs";
import {slickSlip} from "./racing-slicks.mjs";
import {dragManeuverRefusal} from "./drag-racing.mjs";
import {isHoverBody} from "./hovercraft.mjs";
import {helicopterClimbDeduction,helicopterManeuverLimit,helicopterMoveKind} from "./helicopters.mjs";
import {FEET_PER_INCH} from "./jumping.mjs";
import {isOversizedBody} from "./oversized.mjs";
import {towingManeuverRefusal} from "./trailer-movement.mjs";
import {ICE_DIFFICULTY} from "./ice.mjs";
import {foilDifficulty} from "./oversized-foils.mjs";
import {aerodynamicDifficulty,installedWorking} from "./equipment.mjs";
import {zoneContact,LAID_FLUSH_INSET} from "./hazards.mjs";
import {finite} from "./validation.mjs";
import {projectTokenPosition} from "./token-position.mjs";
import {airborneMove,flightAtSpeed,readAirborne} from "./airborne.mjs";
import {readFalling,requireFallMovement} from "./falls.mjs";
import {jumpTravel,splitTravel,vehicleMet} from "./fall-contact.mjs";
import {blindedManeuverDifficulty} from "./searchlights.mjs";
import {sceneTerrainRegions,waterUnder,waterManeuverRefusal,WATER_MANEUVER_CAP} from "./terrain-scene.mjs";
import {boatManeuverLimit,boatBendPose,isWaterBody} from "./boats.mjs";
import {rubbleEntered,vehicleRubbleRefusal} from "./rubble-vehicles.mjs";
import {woodsUnder,woodsSpeedRefusal,WOODS_MAX_SPEED} from "./atlas-terrain.mjs";
import {surfaceAlong,straddleDifficulty} from "./surface-footprint.mjs";
import {bankAtPoint,BANKED_MANEUVERS} from "./banking.mjs";

// Extracted alpha semantics. Source-conformance oracles remain a separate gate.
// All geometry is in tabletop inches and clockwise degrees around counter centers.
export class MovePlanRejection extends Error {
  constructor(code,message){super(message);this.code=code;}
}
/** Whether a body (as sailingBody gives it) moves as a boat: `heli` is its saved flight, if any. */
export const movesAfloat=(body,heli)=>body==="dinghy"&&!heli?.airborne;
/**
 * Where an ordinary maneuver ends. A bend afloat turns about the stern, and a hovercraft with a vector heading
 * (`vectorHeading`, for a straight move only) goes that way while it keeps its facing.
 */
export function ordinaryMoveEnd({pose,length,width},payload,{reverse=false,sailing=false,vectorHeading=null}={}) {
  const move={...payload,length,width,reverse};
  if(sailing&&payload.kind==="bend")return boatBendPose(pose,move);
  if(Number.isFinite(vectorHeading)&&payload.kind==="straight")return {...movementPreview({...pose,rotation:vectorHeading},move),rotation:pose.rotation};
  return movementPreview(pose,move);
}
export function planVehicleMove({speed,body,phase,stamp,local,geometry,positionProjection,conditions,items=[],participants=[],obstacles=[],zones=[],terrainRegions=[],unmarkedGround=null,atlasAllowed=false,support=null,elevation=0,height,reversed=false,slick=false,towing=false,trailerReady=false,hitchArmor=0,fifthWheelGuard=0,driverAvailable=true,driverBusy=false,driverBlinded=false,substituteRefusal=null,substituteDifficulty=0,wheelDisabled=false,reflexes,ruleset=CLASSIC_RULESET},payload) {
  const perTurn=phasesPerTurn(ruleset);
  finite(phase,"Phase",{min:1,max:perTurn,integer:true});
  // Breaking off a forced sideways stop is planned as the bend it is priced as; only its path differs.
  const skid=payload.kind===TURN_INTO_SKID?turnIntoSkid(local.special,geometry.pose.rotation,stamp):null;
  if(skid)payload={kind:"bend",angle:skid.angle,distance:1};
  else if(local.special)throw new Error("Continue the pending special maneuver instead of choosing another move.");
  // Classic pp. 15-16: a vehicle in flight only continues straight, and only
  // as far as the jump distance before the GM resolves its landing.
  const airborne=readAirborne(local.airborne,{ruleset}),flight=airborne?airborneMove(flightAtSpeed(airborne,speed),payload,stamp):null;
  // A falling vehicle goes straight on too, until its impact is due (p. 16).
  const falling=readFalling(local.falling,{ruleset});if(falling)requireFallMovement(falling,{kind:payload.kind,stamp,ruleset});
  if(wheelDisabled&&payload.kind!=="straight")throw new Error("Missing wheels prevent steering.");
  if(local.crash&&(!(local.crash.notBefore>stamp)||payload.kind!=="straight"))throw new Error("Resolve the pending crash before choosing a maneuver; any remaining movement this phase must be straight.");
  if(!driverAvailable&&payload.kind!=="straight")throw new Error("A driverless vehicle continues straight.");
  if(driverBusy&&payload.kind!=="straight")throw new Error("The driver is busy with a door or seat action.");
  if(substituteRefusal&&payload.kind!=="straight")throw new Error(substituteRefusal);
  const early=movementOrderRefusal(participants,{speed:Math.abs(speed),onFoot:false,reflexes});if(early)throw new MovePlanRejection(early.code,early.message);
  const poweredFlight=Boolean(local.heli?.airborne);
  const sailing=movesAfloat(body,local.heli);
  if(sailing) {
    const limit=boatManeuverLimit(body,payload.kind,0);
    if(!limit.allowed)throw new MovePlanRejection("boat-maneuver",limit.reason);
  }
  if(poweredFlight&&SPECIAL_MANEUVERS.includes(payload.kind)) {
    const heliSpecial=helicopterManeuverLimit(payload.kind,0,{speed,reverse:speed<0});
    if(!heliSpecial.allowed)throw new MovePlanRejection("helicopter-maneuver",heliSpecial.reason);
  }
  const special=SPECIAL_MANEUVERS.includes(payload.kind)?specialManeuver({...payload,speed,turnStartSpeed:local.turnStartSpeed,body,ruleset}):null;
  // Both systems provide the same one-step reduction; in Deluxe spoiler and airdam each reduce by D1 at >= 60 mph.
  const air=isDeluxeRuleset(ruleset)
    ?-deluxeAeroDifficultyReduction({speed,spoiler:installedWorking(items,"spoiler"),airdam:installedWorking(items,"airdam")})
    :Math.min(aerodynamicDifficulty(items,speed),foilDifficulty(body,items,speed,{towing,trailerReady}));
  const maneuverBase=(special?.difficulty??skid?.difficulty??maneuverDifficulty({...payload,speed,reverse:speed<0,ruleset}))+(payload.kind==="straight"?0:air);
  // Classic p. 59: a driver blinded by a searchlight makes every maneuver at +D3.
  const blinded=blindedManeuverDifficulty({blinded:driverBlinded,maneuver:payload.kind!=="straight"});
  const phaseParts=typeof local.phase==="string"?local.phase.split(":"):[];
  const climbTurnKey=phaseParts.length>=2?phaseParts.slice(0,2).join(":"):"";
  const climbDeduct=helicopterClimbDeduction(local.heli,phase,climbTurnKey);
  if(poweredFlight&&payload.kind==="pivot"&&Math.abs(speed)>20)throw new MovePlanRejection("helicopter-maneuver","A helicopter can only rotate at 20 mph or less.");
  const stateId=phaseParts.length>=3?phaseParts.slice(0,-2).join(":"):"";
  const turn=Number.isInteger(stamp)&&stamp>=0?Math.floor(stamp/perTurn)+1:(Number(phaseParts.at(-2))||1);
  const allowancePlan=phaseAllowancePlan(speed,{id:stateId,turn,phase,rules:{ruleset}},local,{ruleset,halfMove:Boolean(payload.halfMove),climbDeduct});
  const spent=consumeMovement({allowance:allowancePlan.allowance,spent:local.spent,maneuvered:local.maneuvered},{distance:payload.distance,kind:payload.kind,speed,ultraSlow:isOversizedBody(body)&&Math.abs(speed)===2.5,heliRotate:poweredFlight});
  const continuing=obstacles.filter(other=>other.episode?.finish);
  const sliding=continuing.find(other=>other.episode.type==="sideswipe");
  if(sliding&&payload.kind!=="straight")throw new Error("Finish this sideswipe by sliding straight along the other vehicle.");
  const hoverStraight=isHoverBody(body)&&payload.kind==="straight"&&Number.isFinite(local.hover?.vectorHeading);
  const previewPayload=isDeluxeRuleset(ruleset)
    ?(payload.kind==="swerve"?{...payload,angle:payload.angle??15}
      :payload.kind==="hardSwerve"?{...payload,kind:"swerve",angle:payload.angle??30}
      :payload.kind==="bend"?{...payload,angle:payload.angle??45}
      :payload.kind==="tightBend"?{...payload,kind:"bend",angle:payload.angle??90}
      :payload.kind==="drift"?{...payload,drift:payload.drift??0.25}
      :payload.kind==="steepDrift"?{...payload,kind:"drift",drift:payload.drift??0.5}
      :payload.kind==="eveningOut"?{...payload,kind:"straight"}
      :payload)
    :payload;
  let continuousPreview=special?specialPreview(geometry.pose,{...special,length:geometry.length,width:geometry.width}):skid&&!(sailing&&previewPayload.kind==="bend")?turnIntoSkidPreview(geometry.pose,{...skid,length:geometry.length,width:geometry.width}):ordinaryMoveEnd(geometry,previewPayload,{reverse:speed<0,sailing,vectorHeading:hoverStraight?local.hover.vectorHeading:null});
  if(sliding)continuousPreview=slideEndpoint(geometry.pose,continuousPreview,sliding);
  const projected=positionProjection?projectTokenPosition(continuousPreview,positionProjection):null;
  const preview=projected?.preview??continuousPreview;
  const path=sweptPoses(geometry.pose,preview);
  if(projected){path[0]={...geometry.pose};path[path.length-1]={...preview};}
  // From where the vehicle leaves the ground (a fall under way, or a drop on this move), nothing on the ground
  // touches it and only what its height meets is hit (#37; Sacha's ruling of 2026-12-25).
  // Powered flight (airborne helicopter/grasshopper) stays above ground contacts, terrain, and banked turns.
  const heliAltitudeFeet=poweredFlight?Math.max(0,Number(local.heli?.altitude??0))*FEET_PER_INCH:0;
  const travel=flight?jumpTravel(path,flightAtSpeed(airborne,speed),payload.distance,stamp):poweredFlight?{ground:null,air:path,fall:{dropFeet:0,feetAt:()=>heliAltitudeFeet}}:splitTravel({path,falling,support,stamp,spent:local.spent??0,allowance:spent.allowance,distance:payload.distance,length:geometry.length,width:geometry.width,ruleset});
  const groundPath=poweredFlight?null:(travel?.ground??null);
  // Sacha, 2026-12-23 (#245): the move already uses the surface it crosses onto: the worst surface any part of the
  // counter touches along the path, and +D1 for a maneuver whose wheels are on different surfaces anywhere along
  // it. A counter in flight is off the ground; a scene with no surface Regions and no unmarked-ground setting
  // keeps the recorded surface.
  const sceneRegions=terrainRegions.length?sceneTerrainRegions(terrainRegions,geometry.scale).regions:[];
  const ground=groundPath?surfaceAlong(sceneRegions,groundPath,{length:geometry.length,width:geometry.width,body,reversed},unmarkedGround):null;
  // A banked-turn Region under the counter's centre as the maneuver begins sets the bank for it (#12, p. 15),
  // from the marked direction and the counter's facing. Regions there that disagree are left to the GM: the
  // bank set by hand applies. A counter in flight is on no bank. Only the
  // maneuvers a bank changes read it (conditionDifficulty: bends, swerves, their controlled forms and drifts).
  const bank=flight||poweredFlight||!BANKED_MANEUVERS.includes(payload.kind)||!sceneRegions.length?null:bankAtPoint(sceneRegions,geometry.pose);
  const moveConditions={...conditions,...(ground?{surface:ground.surface}:{}),...(bank?.bank?{bank:bank.bank}:{})};
  let difficulty=Math.max(0,maneuverBase+conditionDifficulty(moveConditions,{...previewPayload,kind:payload.kind})+straddleDifficulty(payload.kind,ground?.straddling))+blinded+(payload.kind==="straight"?0:substituteDifficulty);
  // Classic p. 24: a maneuver whose original, unmodified difficulty is over D3
  // is refused if any part of its path is in water. Reversing (+D1) and road
  // modifiers are modifications, so they are left out of that difficulty.
  const base=special?.difficulty??skid?.difficulty??maneuverDifficulty({...payload,speed,reverse:false,road:0,ruleset});
  // Compendium 1990 p. 26: airborne helicopters and grasshoppers may only perform flight maneuvers up to D3 unmodified.
  if(poweredFlight) {
    const heliCheck=helicopterManeuverLimit(helicopterMoveKind(payload),base,{speed,reverse:speed<0});
    if(!heliCheck.allowed)throw new MovePlanRejection("helicopter-maneuver",heliCheck.reason);
    if(payload.kind!=="straight")difficulty=Math.max(0,heliCheck.difficulty+weatherDifficulty(moveConditions))+blinded+substituteDifficulty;
  }
  // Compendium 1990 p. 75: lift-body drag racers and rail dragsters cap unmodified maneuver difficulty by speed.
  const dragRefusal=dragManeuverRefusal(body,speed,{kind:payload.kind,baseDifficulty:base});
  if(dragRefusal)throw new MovePlanRejection("drag-maneuver",dragRefusal);
  // Compendium 1990 pp. 16, 18, 59, 62: vehicles towing a trailer cannot bootlegger, and hitch armor / fifth wheel guard cap maneuvers at D3.
  const towRefusal=towingManeuverRefusal({towing,hitchArmor,fifthWheelGuard,kind:payload.kind,baseDifficulty:base});
  if(towRefusal)throw new MovePlanRejection("towing-maneuver",towRefusal);
  if(payload.kind!=="straight"&&base>WATER_MANEUVER_CAP&&terrainRegions.length&&!isWaterBody(body)) {
    // A special maneuver's later stages are checked now, along the path its
    // continuation will take (as continueSpecial previews it, on the travel
    // heading beginSpecial saves): a bootlegger's second stage, or the rest of
    // a T-stop's slide after its first 1 in step (20 mph a inch, p. 13).
    const slide=special?.kind==="tStop"?Math.max(0,Math.abs(speed)-20)/20:1;
    const later=special&&slide>0?sweptPoses(preview,specialPreview(preview,{...special,length:geometry.length,width:geometry.width,continuing:true,travelHeading:geometry.pose.rotation,distance:slide})):[];
    const water=waterUnder(sceneRegions,[...path,...later],geometry);
    if(water.length)throw new MovePlanRejection("water-maneuver",waterManeuverRefusal(water.map(region=>region.name),special?special.kind==="bootlegger"?"bootlegger reversal":"T-stop":"maneuver",base));
  }
  // Classic p. 37 with Sacha's 2026-12-23 decision (#13): a planned move whose
  // path would enter rubble is refused before anything is written. A counter
  // in flight passes over it; its landing is resolved by the GM.
  if(groundPath&&terrainRegions.length) {
    const rubble=rubbleEntered(groundPath,geometry,sceneRegions);
    if(rubble.length)throw new MovePlanRejection("rubble-entry",vehicleRubbleRefusal(rubble.map(region=>region.name)));
    // Optional Road Atlas 3 (p. 46) rule (#311): dense wet woods cap vehicle speed at 20 mph.
    if(atlasAllowed&&Math.abs(speed)>WOODS_MAX_SPEED) {
      const woods=woodsUnder(sceneRegions,groundPath,geometry);
      if(woods.length)throw new MovePlanRejection("woods-speed",woodsSpeedRefusal(woods.map(region=>region.name)));
    }
  }
  // A field marked flush is one this vehicle laid and has not been clear of: lying against it is not being on it.
  const under=(poses,zone)=>zoneContact(poses,geometry.length,geometry.width,zone,zone.flush?-LAID_FLUSH_INSET:0);
  const burningOily=payload.kind!=="straight"&&(flight||groundPath)&&zones.some(zone=>zone.kind==="burningOil"&&under(flight?path:groundPath,zone));
  const plainOily=payload.kind!=="straight"&&(flight||groundPath)&&zones.some(zone=>zone.kind==="oil"&&under(flight?path:groundPath,zone));
  const oily=burningOily||plainOily;
  const oilDifficulty=oily?(isDeluxeRuleset(ruleset)&&burningOily?3:2):0;
  if(oilDifficulty)difficulty+=oilDifficulty;
  // A maneuver on an ice patch is D4 harder (Compendium 1990, p. 79). A counter in flight is on no surface.
  const icy=payload.kind!=="straight"&&!flight&&groundPath&&zones.some(zone=>zone.kind==="ice"&&under(groundPath,zone));
  if(icy)difficulty+=ICE_DIFFICULTY;
  // Racing slicks make a maneuver on oil, rain, snow or ice D4 harder in all (Compendium 1990 p. 54). A counter
  // in flight is on no surface.
  if(payload.kind!=="straight"&&!flight&&!poweredFlight)difficulty+=slickSlip(slick,oilDifficulty+(icy?ICE_DIFFICULTY:0)+weatherDifficulty(moveConditions));
  // A counter in flight passes over ground counters; the GM adjudicates a
  // landing on another counter with the collision tools. Likewise a grounded
  // counter passes under a counter in flight until that one lands.
  const pushes=[];
  const blocking=obstacles.filter(other=>{
    if(!other.episode||!groundPath||travel?.air)return true;
    if(other.episode.over)return false;
    // A slide or withdrawal starts in contact but never presses farther in.
    const closes=groundPath.some(pose=>renewedImpact([geometry,other],[{...geometry,pose},other]));
    if(!closes)return false;
    // A push may go on through an ordinary maneuver, not through a special one or a steer into a skid.
    if(!other.episode.push||special||skid)return true;
    const {side,pivot}=other.episode,pushed=conformToAdvance(geometry,other,groundPath,side,pivot);
    pushes.push({token:other.episode.token,end:contactPixel({...geometry,pose:preview},other,pushed.end),path:pushed.path});
    return false;
  });
  const met=travel?vehicleMet(travel,{length:geometry.length,width:geometry.width,elevation,height},blocking):null;
  if(met)throw new MovePlanRejection("movement-contact",`Movement contacts ${met.name}; resolve the collision instead.`);
  return {...(pushes.length?{pushes}:{}),...(sliding?{sliding:sliding.episode.token}:{}),version:projected?2:1,profile:"legacy-alpha-unverified",preview,path,spent,difficulty,special,...(isDeluxeRuleset(ruleset)?{halfMovePhase:allowancePlan.halfMovePhase,phaseAllowance:allowancePlan.phaseAllowance,allowancePlan}:{}),...(skid?{skid}:{}),...(travel?.air?{travel}:{}),...(ground?{ground}:{}),...(bank?{bank}:{}),...(flight?{airborne:flight}:{}),...(projected?{continuousPreview,tokenPatch:projected.patch}:{})};
}
