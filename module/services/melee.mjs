// SPDX-License-Identifier: GPL-3.0-only
import {controlsAvailable,conscious,personalImpairment} from "../rules/personal-effects.mjs";
import {personalVision} from "../rules/personal-vision.mjs";
import {bladeAvailable,bladeTargetAllowed,bladeSkillModifier,bladeDamage,bladeBreaksOn,bladeReachSquares} from "../rules/personal-blades.mjs";
import {COMPENDIUM_PUBLICATION,compendiumSkillSource,isEdgedWeapon,hasParryBlade,bladeParry} from "../rules/compendium-skills.mjs";
import {requireAllowedSource} from "../rules/publications.mjs";
import {worldPublications} from "./publications.mjs";
import {martialArts,meleeAdjacent,meleeDamage} from "../rules/melee.mjs";
import {isPike,pikeAttackProfile,pikeCollisionSpeed} from "../rules/dueltrack-weapons.mjs";
import {personalFiringVehicles} from "../rules/personal-readiness.mjs";
import {characterSkill} from "../rules/characters.mjs";
import {pedestrianSpeed,representedOnFoot,resting,normalRunningSpeed} from "../rules/pedestrians.mjs";
import {pedestrianPosture} from "./terrain-regions.mjs";
import {attackModifiers,attackResult,headingsApproaching} from "../rules/combat.mjs";
import {phaseStamp,zoneContact} from "../rules/hazards.mjs";
import {targetSizeModifier} from "../rules/target-size.mjs";
import {choice,finite} from "../rules/validation.mjs";
import {inArc,targetBearing} from "../rules/geometry.mjs";
import {hitFromFront} from "../rules/riot-shield.mjs";
import {travelHeadingOf} from "../rules/collision-geometry.mjs";
import {vehicleFamily,counterDimensions} from "../rules/vehicles.mjs";
import {windShellClosed} from "../rules/wind-shell.mjs";
import {handOpening} from "../rules/convertible-top.mjs";
import {searchlightConditions} from "./searchlights.mjs";
import {wallBlocksSight,wallsAt} from "./scene-walls.mjs";
import {reasonedError} from "./gm-notice.mjs";
import {heightsTouch} from "./climb-height.mjs";
import {heliRetractedWheelRefusal} from "./helicopters.mjs";
import {targetRider} from "./cycles-trikes.mjs";
import {activeRuleset} from "./ruleset.mjs";
export async function meleeAttack(actor,payload,state,user,{tokenFor,tokenPose,assertMovementComplete,roll,saveEncounter,occupants}) {
  if(actor?.type!=="driver"||!actor.testUserPermission(user,"OWNER"))throw new Error("Own this pedestrian to make a melee attack.");
  const ruleset=activeRuleset(state);
  const pikeMode=payload.pikeMode?choice(payload.pikeMode,["standard","setCharge","charge"],"pike mode"):"standard";
  const mountedCharge=pikeMode==="charge";
  const key=`${state.id}:${state.turn}`;
  let carrier=null,data=actor.system.pedestrian??{},arts=martialArts(characterSkill(actor.system,"martialArts")),previous=data.melee?.turn===key?data.melee:{turn:key,count:0,vehicles:0};
  if(mountedCharge) {
    if(!state.active||payload.phase!==`${state.id}:${state.turn}:${state.phase}`)throw new Error("Use the current encounter phase.");
    if(representedOnFoot(actor.system,state.participants.includes(actor.uuid)))throw new Error("A mounted pike charge requires a charging cyclist or vehicle occupant.");
    const vehicles=personalFiringVehicles(actor,state,game.actors);
    if(vehicles.length!==1)throw new Error("Record this character's occupied vehicle before making a mounted pike charge.");
    carrier=vehicles[0];
    if(carrier.system.destroyed)throw new Error("Resolve escape from the destroyed vehicle first.");
    if(Math.abs(carrier.system.speed??0)<=0)throw new Error("The charging vehicle must be moving to make a mounted pike charge.");
    if(!controlsAvailable(actor.system)||actor.system.boarding?.encounter||actor.system.personalOperation?.encounter)throw new Error("This character cannot make a melee attack while incapacitated or busy.");
    if(actor.system.lastFired===key)throw new Error("This character has already used this turn's firing action.");
  } else {
    if(!state.active||!state.participants.includes(actor.uuid)||actor.system.onFoot===false||payload.phase!==`${state.id}:${state.turn}:${state.phase}`)throw new Error("Use an on-foot participant in the current encounter phase.");
    if(!controlsAvailable(actor.system,{ruleset})||actor.system.boarding?.encounter||actor.system.personalOperation?.encounter||resting(data)||data.standingUntil>phaseStamp(state))throw new Error("This character cannot make a melee attack while incapacitated or busy.");
    if(["sprint","crawl"].includes(data.pace))throw new Error("Finish sprinting or crawling before melee.");
    if(actor.system.lastFired===key&&!previous.count)throw new Error("This character has already used this turn's firing action.");
    if(previous.count>=arts.attacks)throw new Error("No melee attacks remain this turn.");
    const moved=data.movementTurn===key?data.turnMoved??0:0,budget=data.movementTurn===key?data.turnBudget:normalRunningSpeed(actor.system)/10;
    if(moved>budget/2+1e-8)throw new Error("This character moved more than half the turn's movement allowance.");
  }
  const mode=choice(payload.mode??"fist",["fist","carriedWeapon","object","blade"],"melee object"),held=["carriedWeapon","blade"].includes(mode)?actor.items.get(payload.itemId):null;
  if(held?.system.storedIn)throw new Error("Retrieve this weapon from its backpack before using it.");
  if(held?.system.attachedTo&&!bladeAvailable(held,actor.items.contents))throw new Error("Retrieve the available rifle before using its attached bayonet.");
  if(mode==="carriedWeapon"&&(held?.type!=="weapon"||!held.system.personal))throw new Error("Select a carried hand weapon to use as a club.");
  if(mode==="blade"&&(!held?.system.personalMelee||!bladeAvailable(held,actor.items.contents)))throw new Error("Choose an available retrieved blade or attached bayonet.");
  if(pikeMode!=="standard"&&(mode!=="blade"||!isPike(held)))throw new Error(mountedCharge?"Choose an available retrieved pike for a mounted charge.":"Only a pike can be set against a charge.");
  await assertMovementComplete(state);
  const source=await tokenFor(carrier??actor,carrier?payload.carrierTokenUuid:payload.tokenUuid,user),target=await fromUuid(payload.targetUuid);
  if(!target||target.documentName!=="Token"||!["driver","vehicle"].includes(target.actor?.type)||target.actor.uuid===actor.uuid||(carrier&&target.actor.uuid===carrier.uuid)||target.parent.id!==source.parent.id)throw new Error("Target an adjacent person or vehicle in this scene.");
  const person=target.actor.type==="driver",sourceShape=tokenPose(source),shape=tokenPose(target),first=sourceShape.pose,second=shape.pose;
  if(person&&(target.actor.system.onFoot===false||!state.participants.includes(target.actor.uuid)))throw new Error("Target an on-foot encounter participant.");
  const reachSquares=mode==="blade"&&held?bladeReachSquares(held):1;
  const inReach=mountedCharge
    ?zoneContact([first],sourceShape.length+reachSquares*0.5-1e-6,sourceShape.width+reachSquares*0.5-1e-6,{pose:second,length:person?0.25:shape.length,width:person?0.25:shape.width})
    :meleeAdjacent(first,second,{...shape,squares:reachSquares});
  if(!inReach)throw new Error(reachSquares>1?`Stand within ${reachSquares} squares before striking with this pike.`:"Stand in an adjacent occupied square before striking.");
  if(!heightsTouch(source,target))throw new Error("One of them is up a climb, out of the other's reach.");
  const scale=sourceShape.scale;
  if(wallBlocksSight(wallsAt(source),{x:first.x*scale,y:first.y*scale},{x:second.x*scale,y:second.y*scale}))throw new Error("A wall blocks contact.");
  // Classic p. 37's -4 is for being fired on, not for melee; prone in rubble
  // (a rubble Region or rubble cover) is still -5.
  const posture=person?pedestrianPosture(target,{tokenPose,fire:false}):{blocked:false,modifier:0};if(posture.blocked)throw new Error("The target is fully protected by cover.");
  // A blade strikes a person or a chosen tire; the axe and hatchet also strike vehicle armor (Catalog from Hell p. 133).
  // A pike can also target an exposed cycle rider (Dueltrack p. 16), and a mounted pike charge can strike vehicle armor.
  const riderWanted=payload.targetType==="rider";
  if(riderWanted&&(person||mode!=="blade"||!isPike(held)))throw new Error("Only a pike can target a cycle rider in melee.");
  const tireChosen=payload.tire!==undefined&&payload.tire!==null&&payload.tire!=="";
  if(tireChosen&&(person||mode!=="blade"||riderWanted))throw new Error("Only a blade can strike a tire, and only on a vehicle.");
  if(tireChosen&&!person&&!(target.actor.system.tires?.length>0))throw new Error("That target has no tires to strike.");
  if(tireChosen){const gearRefusal=heliRetractedWheelRefusal(target.actor);if(gearRefusal)throw new Error(gearRefusal);}
  const tire=tireChosen?finite(payload.tire,"Tire",{min:0,max:target.actor.system.tires.length-1,integer:true}):undefined;
  if(tire!==undefined&&(target.actor.system.tires[tire].missing||target.actor.system.tires[tire].value<=0))throw new Error("That tire is already gone.");
  if(mountedCharge) {
    const carrierDims=counterDimensions(carrier.system.design.body);
    if(inArc(first,second,"rear",carrierDims))throw new Error("A mounted pike charge cannot strike a target behind the vehicle.");
    const onCycle=vehicleFamily(carrier.system.design.body)==="cycle";
    const sidecarRider=onCycle&&carrier.system.sidecar?.attached&&carrier.system.sidecar?.passengerId===actor.id;
    const roof=handOpening(carrier,actor,state);
    if(onCycle) {
      if(!sidecarRider&&windShellClosed(carrier.system.design))throw new Error("Open or jettison the cycle's wind shell before making a mounted pike charge.");
    } else if(roof) {
      if(roof==="driver"&&inArc(first,second,"front",carrierDims))throw new Error("The driver cannot charge forward through a lowered convertible top.");
    } else {
      const sideOpen=(carrier.system.doors?.left&&inArc(first,second,"left",carrierDims))||(carrier.system.doors?.right&&inArc(first,second,"right",carrierDims));
      if(!sideOpen)throw new Error("A mounted pike charge from a closed vehicle requires an open side door, sunroof, or lowered convertible top.");
    }
  }
  if(pikeMode==="setCharge") {
    const moving=person?pedestrianSpeed(target.actor.system)>0||(target.actor.system.pedestrian?.movementTurn===key&&(target.actor.system.pedestrian?.turnMoved??0)>0):Math.abs(target.actor.system.speed??0)>0;
    if(!moving)throw new Error("A set pike can strike only a moving or charging target.");
  }
  if(mode==="blade"&&!riderWanted&&!mountedCharge&&!bladeTargetAllowed(person?"pedestrian":tire!==undefined?"tire":"vehicle",held))throw new Error("This blade damages people and tires only: choose a tire to strike, or use a heavy object for an improvised strike against vehicle armor.");
  // A blade's strike on a vehicle is a weapon attack with a to-hit roll, not the one improvised strike a turn.
  const weaponStrike=mode==="blade"&&!person;
  if(mode==="object"&&(!user.isGM||payload.objectAvailable!==true))throw new Error("The GM must confirm an available rock or other heavy object.");
  if(!person&&!weaponStrike&&(mode==="fist"||previous.vehicles>=1))throw new Error(mode==="fist"?"An object is required to strike vehicle armor.":"Only one improvised strike against a vehicle is allowed per turn.");
  const bearing=targetBearing(second,first),side=person?"front":bearing<45||bearing>315?"front":bearing<135?"right":bearing<225?"rear":"left";
  const riderTarget=riderWanted&&occupants?targetRider(target.actor,side,occupants(target.actor,state),inArc(second,first,side)):null;
  if(riderWanted&&!riderTarget)throw new Error("No exposed cycle rider can be struck from this side.");
  const speedOverride=payload.collisionSpeed!==undefined&&payload.collisionSpeed!==null&&payload.collisionSpeed!=="";
  if(mountedCharge&&speedOverride&&!user.isGM)throw new Error("Only the GM may override mounted pike charge collision speed.");
  const attackerHeading=mountedCharge?travelHeadingOf(first,carrier.system.speed):0,targetHeading=mountedCharge&&!person?travelHeadingOf(second,target.actor.system.speed):0;
  const diff=mountedCharge&&!person?(((attackerHeading-targetHeading)%360)+360)%360:0,headingDiff=Math.min(diff,360-diff);
  const collisionSpeed=mountedCharge?(speedOverride?finite(payload.collisionSpeed,"Collision speed",{min:0,max:600}):pikeCollisionSpeed({attackerSpeed:carrier.system.speed,targetSpeed:person?pedestrianSpeed(target.actor.system):target.actor.system.speed,approaching:!person&&headingsApproaching(attackerHeading,targetHeading),overtaking:!person&&headingDiff<45})):0;
  const pikeProfile=mode==="blade"&&isPike(held)?pikeAttackProfile({mode:pikeMode,collisionSpeed}):null;
  const vision=personalVision(actor,{night:state.nightCombat});
  // Classic p. 59: a tracked target is attacked with no darkness penalty. Melee
  // is on foot only, and a light blinds vehicle occupants, so no -10 applies here.
  const lit=searchlightConditions(state,{night:vision.night,targetActorUuid:target.actor.uuid,firerVehicleUuid:carrier?.uuid??"",targetToken:target,firer:actor});
  const compendiumOn=worldPublications().has(COMPENDIUM_PUBLICATION);
  const useBladeSkill=compendiumOn&&mode==="blade"&&isEdgedWeapon(held);
  const parryRequested=payload.parry===true;
  if(parryRequested) {
    if(!user.isGM)throw new Error("Only the defender (via Blade parry) or the GM may trigger a parry.");
    requireAllowedSource("Blade parry",compendiumSkillSource("blade"),worldPublications());
    if(!person||mode!=="blade"||!isEdgedWeapon(held))throw new Error("Blade parry applies only to edged blade attacks against a person on foot.");
    if(!conscious(target.actor.system)||!controlsAvailable(target.actor.system))throw new Error("An incapacitated defender cannot parry.");
    if(characterSkill(target.actor.system,"blade")<0)throw new Error("The defender needs Blade skill at base level or better to parry.");
    if(!hasParryBlade(target.actor.items.contents))throw new Error("The defender needs an available edged weapon to parry.");
  }
  const targetLocation=riderTarget?"rider":weaponStrike?(tire!==undefined?"tire":"body"):"pedestrian";
  const modifiers=attackModifiers({visibility:personalImpairment(actor.system,{ruleset}).penalty+lit.night+vision.paint,range:0.25,firerSpeed:carrier?Math.abs(carrier.system.speed):pedestrianSpeed(actor.system),targetSpeed:person?pedestrianSpeed(target.actor.system):Math.abs(target.actor.system.speed),target:targetLocation,size:weaponStrike&&!riderTarget?targetSizeModifier({body:target.actor.system.design.body,firerArc:side,ruleset}):0,skill:mode==="blade"?bladeSkillModifier(actor.system,{includeWound:false,useBladeSkill}).total:arts.toHit,other:finite(payload.modifier??0,"Melee modifier",{min:-30,max:30})+posture.modifier-(actor.system.health.value===2?2:0),ruleset});
  modifiers.range=0;
  const required=pikeProfile?pikeProfile.toHit:mode==="blade"?held.system.toHit:2;
  const attack=person||weaponStrike?attackResult({dice:(await roll("2d6")).total,toHit:required,modifiers}):{hit:true};
  let parryResult=null;
  if(attack.hit&&parryRequested) {
    const margin=Math.max(0,(attack.total??required)-required);
    parryResult=bladeParry({dice:(await roll("2d6")).total,level:characterSkill(target.actor.system,"blade"),attackMargin:margin,wounded:target.actor.system.health.value===2});
  }
  let amount=0,result;
  if(attack.hit&&!parryResult?.parried) {
    const spikes=Boolean((person||riderTarget)&&!mountedCharge&&actor.system.bodyArmor.value>0&&actor.items.get(actor.system.wornArmor)?.system.armorSpikes);
    if(pikeProfile&&pikeProfile.mode!=="standard"&&/^\d+d6$/.test(pikeProfile.damage)) {
      result=await roll(pikeProfile.damage);
      amount=person||riderTarget?Math.max(1,result.total+(mountedCharge?0:arts.damage+(spikes?1:0))):result.total;
    } else {
      result=await roll("1d6");
      amount=mode==="blade"?bladeDamage(result.total,{martialDamage:mountedCharge?0:arts.damage,armorSpikes:spikes,formula:pikeProfile?pikeProfile.damage:held.system.damage,object:!person&&!riderTarget}):meleeDamage(result.total,{object:mode!=="fist",vehicle:!person,bonus:arts.damage+(spikes?1:0)});
    }
  }
  // Every die is rolled above. The attacker's action, the attack count and a weapon broken on vehicle armor are one update of the attacker
  // (the held item is theirs), judged by reading it back (#35): a strike that is not saved used nothing and queues nothing.
  // A weapon swung as a club at vehicle armor is ruined. A chain saw breaks when its to-hit roll is a natural 2.
  // A charging pike breaks when collision speed exceeds 50 mph on a hit (Dueltrack p. 16).
  const jammed=mode==="blade"&&bladeBreaksOn(held)!==null&&attack.dice===bladeBreaksOn(held);
  const pikeSnapped=Boolean(pikeProfile?.breaksOnHit&&attack.hit);
  const broken=(!person&&!weaponStrike&&held)||jammed||pikeSnapped?held:null;
  let failure=null;
  const patch=mountedCharge
    ?{"system.lastFired":key,...(broken?{items:[{_id:broken.id,system:{durability:{value:0}}}]}:{})}
    :{"system.lastFired":key,"system.pedestrian.pace":"stationary","system.pedestrian.melee":new foundry.data.operators.ForcedReplacement({turn:key,count:previous.count+1,vehicles:previous.vehicles+(person||weaponStrike?0:1)}),...(broken?{items:[{_id:broken.id,system:{durability:{value:0}}}]}:{})};
  try{await actor.update(patch);}
  catch(error){failure=error??new Error("unknown error");}
  const saved=actor.system.pedestrian?.melee;
  if(actor.system.lastFired!==key||(!mountedCharge&&(saved?.turn!==key||saved.count!==previous.count+1))||(broken&&actor.items.get(broken.id)?.system.durability.value!==0)) {
    const text=reason=>`${actor.name}: the melee attack was not saved (${reason}); no attack was used and nothing was applied. Its rolls are discarded: attack again.`;
    throw failure?reasonedError(failure,text):new Error(text("the update was not saved as requested"));
  }
  if(failure)console.warn("ballistic-asphalt | melee attack saved with an error",failure);
  if(amount>0) {
    const parryable=compendiumOn&&person&&mode==="blade"&&isEdgedWeapon(held)&&!parryResult;
    state.pending.push({actorUuid:target.actor.uuid,side,...(person&&hitFromFront(second,first)?{fromFront:true,vehicleEffect:mode==="blade"&&bladeTargetAllowed("vehicle",held)?"full":"none"}:{}),...(parryable?{bladeParry:{attackerUuid:actor.uuid,attackerName:actor.name,margin:Math.max(0,(attack.total??required)-required),attempted:false}}:{}),...(riderTarget?{weapon:true,rider:true}:{}),...(tire!==undefined?{tire,wheelDamage:true}:{}),amount,dice:result.dice,travelHeading:travelHeadingOf(target,target.actor.system.speed)});
    try{await saveEncounter(state);}
    catch(error){const text=reason=>`${actor.name}: the melee attack is used, but its damage was not queued (${reason}). Do not attack again for it; the GM applies ${amount} damage to ${riderTarget?riderTarget.name:target.name??target.actor.name}${person||riderTarget?"":tire!==undefined?` (tire ${tire+1})`:` (${side})`} by hand.`;throw Object.assign(reasonedError(error,text),{committed:true});}
  }
  const pikeNote=pikeProfile?.mode==="setCharge"?" (pike set vs. charge)":pikeProfile?.mode==="charge"?` (mounted pike charge at ${pikeProfile.collisionSpeed} mph)`:"";
  const parryNote=parryResult?` Parry 2d6 ${parryResult.dice} (margin -${parryResult.attackMargin}), total ${parryResult.total}: ${parryResult.parried?"parried!":"failed"}.`:"";
  return `${actor.name} → ${riderTarget?`${riderTarget.name} (rider, ${target.name??target.actor.name})`:target.name??target.actor.name}${pikeNote}: ${person||weaponStrike?`${weaponStrike&&!riderTarget?(tire!==undefined?`tire ${tire+1}, `:`${side} armor, `):""}melee 2d6 ${attack.dice}, total ${attack.total} vs ${required}; ${attack.hit?"hit":"miss"}; modifiers ${JSON.stringify(modifiers)}`:"automatic improvised strike"};${parryNote} ${result?`damage ${pikeProfile&&/^\d+d6$/.test(pikeProfile.damage)?`${pikeProfile.damage} [${result.dice.join(", ")}] = ${result.total}`:`die ${result.total}`}; `:""}${amount} damage queued for phase end${mountedCharge?"":`; ${previous.count+1}/${arts.attacks} melee attacks used`}.${jammed?` ${held.name} broke on a to-hit roll of ${attack.dice}.`:pikeSnapped?` ${held.name} broke at ${pikeProfile.collisionSpeed} mph collision speed.`:!person&&!weaponStrike&&held?` ${held.name} is now usable only as a club.`:""}`;
}
