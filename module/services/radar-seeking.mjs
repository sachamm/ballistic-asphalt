// SPDX-License-Identifier: GPL-3.0-only
// Radar-seeking rockets in play (Compendium 1990 p. 83; issue #27): building them, their switch, and what counts as a
// radar source. The shot they fire at the end of a phase is in gameplay.mjs with the other automatic fire.
import {canSeekRadar,linkedSeekers,seekerPrice,seekingRocket,SEEKER_SOURCE} from "../rules/radar-seeking.mjs";
import {responseWeapon} from "../rules/laser-web.mjs";
import {guidancePriceField} from "../rules/laser-guidance.mjs";
import {atadConnected,atadUnit} from "../rules/automatic-targeting.mjs";
import {RADAR_GUIDED} from "../rules/guided-missiles.mjs";
import {detectorOnline,radarMiles} from "../rules/radar.mjs";
import {requireAllowedSource} from "../rules/publications.mjs";
import {barredPassenger} from "../rules/substitute-driver.mjs";
import {fireTurnKey} from "../rules/weapon-readiness.mjs";
import {worldPublications} from "./publications.mjs";
import {confirmedWrite} from "./evening-out.mjs";
import {startCrewOperation} from "./crew-operation.mjs";
import {jammerOn,radarDown} from "./radar-jammer.mjs";

export const SEEKER_AFTER_BUILD="After the vehicle's first build only the GM can fit or remove radar-seeking rockets.";
// Between encounters. The price goes on the weapon, or on each round of a launcher, and comes off exactly.
export async function configureRadarSeeking(actor,payload,state,{allowed=true}={}) {
  if(state.active)throw new Error("Fit radar-seeking rockets between encounters.");
  if(!allowed)throw new Error(SEEKER_AFTER_BUILD);
  const item=actor.items.get(payload.itemId);
  if(!item||item.system.location==="cargo"||!seekingRocket(item)&&!canSeekRadar(item))throw new Error("Choose an installed rocket weapon with no other guidance.");
  if(typeof payload.seeking!=="boolean")throw new Error("Say whether the weapon's rockets home on radar.");
  if(payload.seeking===seekingRocket(item))return `${item.name}: its rockets ${payload.seeking?"already home":"do not home"} on radar.`;
  let patch,report,unlinked=[];
  if(payload.seeking) {
    requireAllowedSource("Radar-seeking rockets",SEEKER_SOURCE,worldPublications());
    const {field,amount}=seekerPrice(item);
    patch={"system.radarSeeking":true,"system.seekerArmed":false,"system.seekerCost":amount,[`system.${field}`]:(item.system[field]??0)+amount};
    report=`${item.name}: its rockets home on radar ($${amount}${field==="ammoCost"?" a round":""}). Join it to a radar detector and switch it on.`;
  } else {
    const field=guidancePriceField(item);
    patch={"system.radarSeeking":false,"system.seekerArmed":false,"system.seekerCost":0,[`system.${field}`]:Math.max(0,(item.system[field]??0)-(item.system.seekerCost??0))};
    // A detector link joined only for the rockets lets go of the weapon.
    if(!responseWeapon(item,actor.system,actor.items.contents))unlinked=actor.items.contents.filter(link=>link.system.kind==="radarLink"&&(link.system.linkMembers??[]).includes(item.id));
    report=`${item.name}: its rockets no longer home on radar.`;
  }
  const saved=await confirmedWrite(()=>actor.update({items:[{_id:item.id,...patch},...unlinked.map(link=>({_id:link.id,"system.linkMembers":[]}))]}),()=>item.system.radarSeeking===payload.seeking&&unlinked.every(link=>!link.system.linkMembers.length));
  if(!saved.saved)throw new Error("The radar-seeking rockets were not confirmed saved.");
  return report;
}

// Switches the automatic fire on or off: a firing action in an encounter, free between them.
export async function switchSeeker(actor,{itemId,armed},state,person) {
  const weapon=actor.items.get(itemId);
  if(!seekingRocket(weapon)||typeof armed!=="boolean")throw new Error("Choose a weapon with radar-seeking rockets and its setting.");
  const previous=weapon.system.seekerArmed===true;
  if(previous===armed)throw new Error("The radar-seeking rockets are already set that way.");
  if(state.active&&barredPassenger(actor.system,person.id))throw new Error("Passengers cannot use vehicle controls.");
  if(armed&&!linkedSeekers(actor.items.contents).includes(weapon))throw new Error("Join the weapon to a radar detector with a working link first.");
  if(armed&&!detectorOnline(actor.items.contents))throw new Error("The radar detector is not working.");
  const set=value=>()=>weapon.update({"system.seekerArmed":value}),is=value=>()=>weapon.system.seekerArmed===value;
  if(!state.active) {
    if(!(await confirmedWrite(set(armed),is(armed))).saved)throw new Error("The switch was not confirmed saved.");
  } else {
    const turn=fireTurnKey(state);
    if(person.system.lastFired===turn)throw new Error("This crew member has already acted this turn.");
    await startCrewOperation({name:weapon.name,start:set(armed),started:is(armed),cancel:set(previous),idle:is(previous),
      spend:()=>person.update({"system.lastFired":turn}),spent:()=>person.system.lastFired===turn});
  }
  return `${actor.name}: ${weapon.name}, radar-seeking fire ${armed?"on: it fires by itself at a radar source in its arc":"off"}.`;
}

// Whether a switched-on launcher can still fire by itself: its link and the vehicle's detector work, and no blocker is near.
export const seekerReady=(actor,weapon,state)=>weapon.system.seekerArmed===true&&linkedSeekers(actor.items.contents).includes(weapon)&&detectorOnline(actor.items.contents)&&!radarDown(actor,state);

// Whether a vehicle sends out radar now: its jammer is on, its radar swept this phase, or its automatic targeting
// watches by radar. `phase` is the encounter's phase key.
export function radarSource(actor,state,phase) {
  if(actor?.type!=="vehicle"||actor.system.destroyed||!state?.active)return false;
  if(jammerOn(actor,state))return true;
  if(state.radarSweeps?.phase===phase&&state.radarSweeps.scanners?.includes(actor.uuid))return true;
  const unit=atadUnit(actor.items.contents);
  return unit?.system.sensor==="radar"&&actor.items.contents.some(item=>atadConnected(item)&&item.system.durability.value>0)&&!radarDown(actor,state);
}
// One a launcher has already fired at stays its target while it has a radar that works.
export const stillSource=(actor,state)=>actor?.type==="vehicle"&&!actor.system.destroyed&&radarMiles(actor.items.contents)>0&&!radarDown(actor,state);
// The radar-guided missiles flying at a vehicle's counter, as things a shot can be aimed at.
export const incomingMissiles=(token,state)=>(state.missiles??[]).filter(missile=>missile.kind===RADAR_GUIDED&&missile.target===token.uuid)
  .map(missile=>({uuid:`missile:${missile.id}`,kind:"missile",missile:missile.id,name:`the incoming ${missile.name}`,point:{x:missile.pose.x,y:missile.pose.y}}));
