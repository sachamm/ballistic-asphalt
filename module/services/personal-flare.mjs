// SPDX-License-Identifier: GPL-3.0-only
// The hand flare launcher fired for light (2038 Catalog Update 1988, p. 33; issue #27): a person on foot, or one in
// a vehicle, lights the ground around a point within reach, as a rocket launcher's flare round does (Compendium
// 1990, p. 81). No dice are rolled. Fired at a target, the launcher is an ordinary hand weapon (personal-combat.mjs).
import {controlsAvailable} from "../rules/personal-effects.mjs";
import {spendShot} from "../rules/combat.mjs";
import {personalLoad} from "../rules/personal-equipment.mjs";
import {representedOnFoot,resting} from "../rules/pedestrians.mjs";
import {phaseStamp} from "../rules/hazards.mjs";
import {finite} from "../rules/validation.mjs";
import {personalCarryLimit} from "../rules/personal-armor.mjs";
import {assertCarriedLoadLegal} from "./weight-encumbrance.mjs";
import {personalFiringVehicles,personalTurnKey} from "../rules/personal-readiness.mjs";
import {flareRecord,flareCenter,FLARE_RADIUS} from "../rules/flares.mjs";
import {fieldLevelData} from "../rules/field-levels.mjs";
import {confirmedWrite,levelOf} from "./evening-out.mjs";
import {gmNotice} from "./gm-notice.mjs";
import {activeRuleset} from "./ruleset.mjs";

const ID="ballistic-asphalt";
export const handFlareLauncher=item=>Boolean(item?.type==="weapon"&&item.system?.personal&&item.system.kind==="personalWeapon"&&item.system.flare===true);

export async function personalFlare(actor,payload,state,user,{tokenFor,tokenPose,assertMovementComplete,rejectionText=error=>error?.message??String(error)}) {
  if(actor?.type!=="driver"||!actor.testUserPermission(user,"OWNER"))throw new Error("Own this character to fire a personal weapon.");
  if(!state.active||payload.phase!==`${state.id}:${state.turn}:${state.phase}`)throw new Error("Use the current encounter phase.");
  const ruleset=activeRuleset(state);
  if(!controlsAvailable(actor.system,{ruleset}))throw new Error("This character cannot act.");
  if(actor.system.personalOperation?.encounter)throw new Error("Finish the pending personal equipment action before firing.");
  const ped=actor.system.pedestrian??{};
  if(actor.system.boarding?.encounter||ped.standingUntil>phaseStamp(state)||resting(ped))throw new Error("Finish boarding, standing or resting before firing.");
  assertCarriedLoadLegal(actor,actor.items.contents,{geError:limit=>`Reduce this loadout to ${limit} GE before firing.`});
  const foot=representedOnFoot(actor.system,state.participants.includes(actor.uuid));
  let carrier;
  if(foot) {
    if(!state.participants.includes(actor.uuid))throw new Error("Include this pedestrian in the encounter first.");
    if(["sprint","crawl"].includes(ped.pace))throw new Error("Sprinting or crawling characters cannot fire.");
  } else {
    const vehicles=personalFiringVehicles(actor,state,game.actors);
    if(vehicles.length!==1)throw new Error("Record this character's occupied vehicle before firing a hand weapon from it.");
    carrier=vehicles[0];
    if(carrier.system.destroyed)throw new Error("Resolve escape from the destroyed vehicle first.");
  }
  const weapon=actor.items.get(payload.itemId),data=weapon?.system;
  if(!handFlareLauncher(weapon))throw new Error("Choose a hand flare launcher to fire for light.");
  if(data.storedIn)throw new Error("Retrieve this weapon from its backpack before firing.");
  if((data.quantity??1)!==1)throw new Error("Use individual weapon records.");
  const key=personalTurnKey(state),before=data.ammunition.value;
  spendShot({ammunition:before,lastFired:data.lastFired,crewLastFired:actor.system.lastFired,turnKey:key,durability:data.durability.value});
  const point={x:finite(payload.x,"Flare X"),y:finite(payload.y,"Flare Y")};
  await assertMovementComplete(state);
  const source=await tokenFor(carrier??actor,carrier?payload.carrierTokenUuid:payload.tokenUuid,user),counter=tokenPose(source);
  flareCenter(counter.pose,point);
  // The round is spent first, read back; then the firer's action; then the marker that carries the light.
  const spent=await confirmedWrite(()=>weapon.update({"system.ammunition.value":before-1,"system.lastFired":key,"system.lastTarget":"","system.sustained":0}),()=>weapon.system.lastFired===key&&weapon.system.ammunition.value===before-1);
  if(!spent.saved)throw new Error(`${actor.name}: the flare was not fired${spent.error?` (${rejectionText(spent.error)})`:""}; nothing changed.`);
  await actor.update({"system.lastFired":key,...(foot?{"system.pedestrian.pace":"stationary"}:{})});
  const scale=counter.scale,size=FLARE_RADIUS*2*scale;
  const marker={x:point.x*scale-size/2,y:point.y*scale-size/2,rotation:0,shape:{type:"e",width:size,height:size},fillType:1,fillColor:"#f5e7a1",fillAlpha:0.1,strokeWidth:2,strokeColor:"#f5e7a1",...fieldLevelData(levelOf(source)),flags:{[ID]:{flare:flareRecord(point,state,{ruleset})}}};
  let placed=false;
  try{placed=Boolean((await source.parent.createEmbeddedDocuments("Drawing",[marker]))?.length);}
  catch(error){gmNotice(`${actor.name}'s flare light at (${point.x}, ${point.y}) could not be marked on the scene (${rejectionText(error)}).`);}
  return `${actor.name}, ${weapon.name}: flare fired for light at (${Number(point.x.toFixed(3))}, ${Number(point.y.toFixed(3))}); ${placed?`it lights ${FLARE_RADIUS} inches around that point for five turns`:"its light could not be marked on the scene, so it lights nothing"}.`;
}
