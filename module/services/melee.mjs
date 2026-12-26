// SPDX-License-Identifier: GPL-3.0-only
import {controlsAvailable,personalImpairment} from "../rules/personal-effects.mjs";
import {personalVision} from "../rules/personal-vision.mjs";
import {bladeAvailable,bladeTargetAllowed,bladeSkillModifier,bladeDamage,bladeBreaksOn} from "../rules/personal-blades.mjs";
import {martialArts,meleeAdjacent,meleeDamage} from "../rules/melee.mjs";
import {characterSkill} from "../rules/characters.mjs";
import {pedestrianSpeed,resting,normalRunningSpeed} from "../rules/pedestrians.mjs";
import {pedestrianPosture} from "./terrain-regions.mjs";
import {attackModifiers,attackResult} from "../rules/combat.mjs";
import {phaseStamp} from "../rules/hazards.mjs";
import {targetSizeModifier} from "../rules/target-size.mjs";
import {choice,finite} from "../rules/validation.mjs";
import {targetBearing} from "../rules/geometry.mjs";
import {hitFromFront} from "../rules/riot-shield.mjs";
import {travelHeadingOf} from "../rules/collision-geometry.mjs";
import {searchlightConditions} from "./searchlights.mjs";
import {wallBlocksSight,wallsAt} from "./scene-walls.mjs";
import {reasonedError} from "./gm-notice.mjs";
import {heightsTouch} from "./climb-height.mjs";
import {heliRetractedWheelRefusal} from "./helicopters.mjs";
export async function meleeAttack(actor,payload,state,user,{tokenFor,tokenPose,assertMovementComplete,roll,saveEncounter}) {
  if(actor?.type!=="driver"||!actor.testUserPermission(user,"OWNER"))throw new Error("Own this pedestrian to make a melee attack.");
  if(!state.active||!state.participants.includes(actor.uuid)||actor.system.onFoot===false||payload.phase!==`${state.id}:${state.turn}:${state.phase}`)throw new Error("Use an on-foot participant in the current encounter phase.");
  const data=actor.system.pedestrian??{},key=`${state.id}:${state.turn}`,arts=martialArts(characterSkill(actor.system,"martialArts")),previous=data.melee?.turn===key?data.melee:{turn:key,count:0,vehicles:0};
  if(!controlsAvailable(actor.system)||actor.system.boarding?.encounter||actor.system.personalOperation?.encounter||resting(data)||data.standingUntil>phaseStamp(state))throw new Error("This character cannot make a melee attack while incapacitated or busy.");
  if(["sprint","crawl"].includes(data.pace))throw new Error("Finish sprinting or crawling before melee.");
  if(actor.system.lastFired===key&&!previous.count)throw new Error("This character has already used this turn's firing action.");
  if(previous.count>=arts.attacks)throw new Error("No melee attacks remain this turn.");
  const moved=data.movementTurn===key?data.turnMoved??0:0,budget=data.movementTurn===key?data.turnBudget:normalRunningSpeed(actor.system)/10;
  if(moved>budget/2+1e-8)throw new Error("This character moved more than half the turn's movement allowance.");
  await assertMovementComplete(state);
  const source=await tokenFor(actor,payload.tokenUuid,user),target=await fromUuid(payload.targetUuid);
  if(!target||target.documentName!=="Token"||!["driver","vehicle"].includes(target.actor?.type)||target.actor.uuid===actor.uuid||target.parent.id!==source.parent.id)throw new Error("Target an adjacent person or vehicle in this scene.");
  const person=target.actor.type==="driver",shape=tokenPose(target),first=tokenPose(source).pose,second=shape.pose;
  if(person&&(target.actor.system.onFoot===false||!state.participants.includes(target.actor.uuid)))throw new Error("Target an on-foot encounter participant.");
  if(!meleeAdjacent(first,second,shape))throw new Error("Stand in an adjacent occupied square before striking.");
  if(!heightsTouch(source,target))throw new Error("One of them is up a climb, out of the other's reach.");
  const scale=tokenPose(source).scale;
  if(wallBlocksSight(wallsAt(source),{x:first.x*scale,y:first.y*scale},{x:second.x*scale,y:second.y*scale}))throw new Error("A wall blocks contact.");
  // Classic p. 37's -4 is for being fired on, not for melee; prone in rubble
  // (a rubble Region or rubble cover) is still -5.
  const posture=person?pedestrianPosture(target,{tokenPose,fire:false}):{blocked:false,modifier:0};if(posture.blocked)throw new Error("The target is fully protected by cover.");
  const mode=choice(payload.mode??"fist",["fist","carriedWeapon","object","blade"],"melee object"),held=["carriedWeapon","blade"].includes(mode)?actor.items.get(payload.itemId):null;
  if(held?.system.storedIn)throw new Error("Retrieve this weapon from its backpack before using it.");
  if(held?.system.attachedTo&&!bladeAvailable(held,actor.items.contents))throw new Error("Retrieve the available rifle before using its attached bayonet.");
  if(mode==="carriedWeapon"&&(held?.type!=="weapon"||!held.system.personal))throw new Error("Select a carried hand weapon to use as a club.");
  if(mode==="blade"&&(!held?.system.personalMelee||!bladeAvailable(held,actor.items.contents)))throw new Error("Choose an available retrieved blade or attached bayonet.");
  // A blade strikes a person or a chosen tire; the axe and hatchet also strike vehicle armor (Catalog from Hell p. 133).
  const tireChosen=payload.tire!==undefined&&payload.tire!==null&&payload.tire!=="";
  if(tireChosen&&(person||mode!=="blade"))throw new Error("Only a blade can strike a tire, and only on a vehicle.");
  if(tireChosen&&!person&&!(target.actor.system.tires?.length>0))throw new Error("That target has no tires to strike.");
  if(tireChosen){const gearRefusal=heliRetractedWheelRefusal(target.actor);if(gearRefusal)throw new Error(gearRefusal);}
  const tire=tireChosen?finite(payload.tire,"Tire",{min:0,max:target.actor.system.tires.length-1,integer:true}):undefined;
  if(tire!==undefined&&(target.actor.system.tires[tire].missing||target.actor.system.tires[tire].value<=0))throw new Error("That tire is already gone.");
  if(mode==="blade"&&!bladeTargetAllowed(person?"pedestrian":tire!==undefined?"tire":"vehicle",held))throw new Error("This blade damages people and tires only: choose a tire to strike, or use a heavy object for an improvised strike against vehicle armor.");
  // A blade's strike on a vehicle is a weapon attack with a to-hit roll, not the one improvised strike a turn.
  const weaponStrike=mode==="blade"&&!person;
  if(mode==="object"&&(!user.isGM||payload.objectAvailable!==true))throw new Error("The GM must confirm an available rock or other heavy object.");
  if(!person&&!weaponStrike&&(mode==="fist"||previous.vehicles>=1))throw new Error(mode==="fist"?"An object is required to strike vehicle armor.":"Only one improvised strike against a vehicle is allowed per turn.");
  const bearing=targetBearing(second,first),side=person?"front":bearing<45||bearing>315?"front":bearing<135?"right":bearing<225?"rear":"left";
  const vision=personalVision(actor,{night:state.nightCombat});
  // Classic p. 59: a tracked target is attacked with no darkness penalty. Melee
  // is on foot only, and a light blinds vehicle occupants, so no -10 applies here.
  const lit=searchlightConditions(state,{night:vision.night,targetActorUuid:target.actor.uuid,targetToken:target,firer:actor});
  const modifiers=attackModifiers({visibility:personalImpairment(actor.system).penalty+lit.night+vision.paint,range:0.25,firerSpeed:pedestrianSpeed(actor.system),targetSpeed:person?pedestrianSpeed(target.actor.system):Math.abs(target.actor.system.speed),target:weaponStrike?(tire!==undefined?"tire":"body"):"pedestrian",size:weaponStrike?targetSizeModifier({body:target.actor.system.design.body,firerArc:side}):0,skill:mode==="blade"?bladeSkillModifier(actor.system,{includeWound:false}).total:arts.toHit,other:finite(payload.modifier??0,"Melee modifier",{min:-30,max:30})+posture.modifier-(actor.system.health.value===2?2:0)});
  modifiers.range=0;
  const attack=person||weaponStrike?attackResult({dice:(await roll("2d6")).total,toHit:mode==="blade"?held.system.toHit:2,modifiers}):{hit:true};
  let amount=0,result;
  if(attack.hit){result=await roll("1d6");const spikes=Boolean(person&&actor.system.bodyArmor.value>0&&actor.items.get(actor.system.wornArmor)?.system.armorSpikes);amount=mode==="blade"?bladeDamage(result.total,{martialDamage:arts.damage,armorSpikes:spikes,formula:held.system.damage,object:!person}):meleeDamage(result.total,{object:mode!=="fist",vehicle:!person,bonus:arts.damage+(spikes?1:0)});}
  // Every die is rolled above. The attacker's action, the attack count and a weapon broken on vehicle armor are one update of the attacker
  // (the held item is theirs), judged by reading it back (#35): a strike that is not saved used nothing and queues nothing.
  // A weapon swung as a club at vehicle armor is ruined. A chain saw breaks when its to-hit roll is a natural 2.
  const jammed=mode==="blade"&&bladeBreaksOn(held)!==null&&attack.dice===bladeBreaksOn(held);
  const broken=(!person&&!weaponStrike&&held)||jammed?held:null;
  let failure=null;
  try{await actor.update({"system.lastFired":key,"system.pedestrian.pace":"stationary","system.pedestrian.melee":new foundry.data.operators.ForcedReplacement({turn:key,count:previous.count+1,vehicles:previous.vehicles+(person||weaponStrike?0:1)}),...(broken?{items:[{_id:broken.id,system:{durability:{value:0}}}]}:{})});}
  catch(error){failure=error??new Error("unknown error");}
  const saved=actor.system.pedestrian?.melee;
  if(actor.system.lastFired!==key||saved?.turn!==key||saved.count!==previous.count+1||(broken&&actor.items.get(broken.id)?.system.durability.value!==0)) {
    const text=reason=>`${actor.name}: the melee attack was not saved (${reason}); no attack was used and nothing was applied. Its rolls are discarded: attack again.`;
    throw failure?reasonedError(failure,text):new Error(text("the update was not saved as requested"));
  }
  if(failure)console.warn("ballistic-asphalt | melee attack saved with an error",failure);
  if(amount>0) {
    state.pending.push({actorUuid:target.actor.uuid,side,...(person&&hitFromFront(second,first)?{fromFront:true,vehicleEffect:mode==="blade"&&bladeTargetAllowed(held,"body")?"full":"none"}:{}),...(tire!==undefined?{tire,wheelDamage:true}:{}),amount,dice:result.dice,travelHeading:travelHeadingOf(target,target.actor.system.speed)});
    try{await saveEncounter(state);}
    catch(error){const text=reason=>`${actor.name}: the melee attack is used, but its damage was not queued (${reason}). Do not attack again for it; the GM applies ${amount} damage to ${target.name??target.actor.name}${person?"":tire!==undefined?` (tire ${tire+1})`:` (${side})`} by hand.`;throw Object.assign(reasonedError(error,text),{committed:true});}
  }
  return `${actor.name} → ${target.name??target.actor.name}: ${person||weaponStrike?`${weaponStrike?(tire!==undefined?`tire ${tire+1}, `:`${side} armor, `):""}melee 2d6 ${attack.dice}, total ${attack.total} vs ${mode==="blade"?held.system.toHit:2}; ${attack.hit?"hit":"miss"}; modifiers ${JSON.stringify(modifiers)}`:"automatic improvised strike"}; ${result?`damage die ${result.total}; `:""}${amount} damage queued for phase end; ${previous.count+1}/${arts.attacks} melee attacks used.${jammed?` ${held.name} broke on a to-hit roll of ${attack.dice}.`:!person&&!weaponStrike&&held?` ${held.name} is now usable only as a club.`:""}`;
}
