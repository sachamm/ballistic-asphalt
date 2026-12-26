// SPDX-License-Identifier: GPL-3.0-only
// Automatic targeting in play (issue #27; Compendium 1990 pp. 87, 89). Connecting a weapon and the identifier's
// password are set between encounters. Changing the distance a weapon watches in an encounter is a firing action.
// Each is one write, read back. The shots themselves are fired at the end of a phase by the dispatcher.
import {ATAD,ATAD_OFF,ATAD_SOURCE,IFF_KIND,atadConnected,atadCost,atadRange,atadUnit,atadWeapon,iffPassword,atadRegionPoint,atadSolidField} from "../rules/automatic-targeting.mjs";
import {sceneTerrainRegions} from "../rules/terrain-scene.mjs";
import {mineGoneOff,mineFieldKey,spikePlate} from "../rules/hazards.mjs";
import {isBeaconField} from "../rules/beacon-mines.mjs";
import {terrainRegionSources,terrainTagRecord,configureTerrainRegion} from "./terrain-regions.mjs";
import {gmNotice,failureText} from "./gm-notice.mjs";
import {computerGunners,gunnerWeapons,isComputerGunner} from "../rules/computer-gunner.mjs";
import {requireAllowedSource} from "../rules/publications.mjs";
import {worldPublications} from "./publications.mjs";
import {confirmedWrite} from "./evening-out.mjs";

// Plain records for both the opening snapshot and the live shot plan. A drawing and a Region can share an id.
export function targetingObjects(source,scale,state,zones) {
  const scene=source.parent,objects=[];
  const {regions}=sceneTerrainRegions(terrainRegionSources(scene,source),scale);
  for(const region of regions) {
    const point=atadRegionPoint(region);if(!point)continue;
    const {id,name,kind}=region;
    const document=scene.regions.get(id);
    if(!document||document.hidden)continue;
    const fixed=kind==="fixedObstacle"?{snapshot:terrainTagRecord(document)}:{};
    objects.push({uuid:`Scene.${scene.id}.Region.${id}`,id,name,kind,point,...fixed});
  }
  for(const zone of zones) {
    const {drawing,data,pose}=zone;
    if(drawing.hidden||!atadSolidField(zone)||mineGoneOff(scene,drawing,state))continue;
    const name=spikePlate(data.kind,data.load)?"spike plate":data.kind==="spikes"?"spikes":data.kind==="heavyMine"?"heavy mines":data.kind==="improvedMine"?"improved mines":"mines";
    const beacon=isBeaconField(data)?{beacon:{scene:scene.id,id:drawing.id,key:mineFieldKey(scene,drawing)}}:{};
    objects.push({uuid:`Scene.${scene.id}.Drawing.${drawing.id}`,name,kind:data.kind,point:{x:pose.x,y:pose.y},...beacon});
  }
  return objects;
}

// Only after the weapon expenditure is confirmed. Protect a changed Region with the normal terrain write queue.
export async function hitTargetingObstacle({scene,object,damage}) {
  try {
    const region=scene.regions.get(object.id);
    if(!region||region.hidden||terrainTagRecord(region)!==object.snapshot)throw new Error("the obstacle changed");
    const terrain=region.toObject(true).flags["ballistic-asphalt"].terrain,dp=Math.max(0,terrain.dp-damage);
    // Damage can lower DP on an older obstacle without requiring a new height entry (#589).
    await configureTerrainRegion(region,dp?{...terrain,dp}:null,game.user,{snapshot:object.snapshot,damage:true});
    return dp?`${object.name}: DP ${terrain.dp} to ${dp}.`:`${object.name} destroyed, fixed obstacle tag removed.`;
  } catch(error) {
    gmNotice(`${object.name}: check ${damage} automatic targeting damage against the obstacle's DP (${failureText(error)}).`);
    return `${object.name}: could not confirm ${damage} damage, the GM checks its DP.`;
  }
}

export const ATAD_AFTER_BUILD="After the vehicle's first build only the GM can connect a weapon to automatic targeting or take it off.";
// Connects a weapon with the distance it watches, changes that distance, or takes the weapon off (`connected:
// false`), between encounters. The sensors' price is worked out by construction from the connected weapons.
export async function connectAtad(actor,payload,state,{allowed=true}={}) {
  if(actor.type!=="vehicle")throw new Error("Automatic targeting is fitted to a vehicle.");
  if(state.active)throw new Error("Connect weapons to automatic targeting between encounters; in an encounter, changing the critical range is a firing action.");
  const items=actor.items.contents,unit=items.find(item=>item.system.kind==="atad"&&item.system.location!=="cargo");
  if(!unit)throw new Error("This vehicle has no automatic targeting unit.");
  const weapon=actor.items.get(payload.itemId);
  if(!weapon||!atadWeapon(weapon))throw new Error("Choose an installed vehicle weapon that is aimed by its crew.");
  if(typeof payload.connected!=="boolean")throw new Error("Choose whether the weapon is connected.");
  const was=atadConnected(weapon),range=payload.connected?atadRange(payload.range):ATAD_OFF;
  // Only the first connection and the removal change what was paid; a new distance does not.
  if(!allowed&&was!==payload.connected)throw new Error(ATAD_AFTER_BUILD);
  // A computer gunner cannot use automatic targeting (p. 88): a weapon it fires is not connected.
  if(payload.connected&&items.some(item=>isComputerGunner(item)&&item.system.location!=="cargo"&&gunnerWeapons(items,item).some(fired=>fired.id===weapon.id)))throw new Error("A computer gunner fires this weapon, and a computer gunner cannot use automatic targeting. Free the weapon from its computer gunner first.");
  if(payload.connected&&!was)requireAllowedSource("Automatic targeting",ATAD_SOURCE,worldPublications());
  if(was===payload.connected&&(!was||weapon.system.atadRange===range))return `${weapon.name}: ${was?`already watching ${range} inches`:"not connected"}.`;
  const saved=await confirmedWrite(()=>weapon.update({"system.atadRange":range}),()=>weapon.system.atadRange===range);
  if(!saved.saved)throw new Error(`${actor.name}: the change to automatic targeting was not saved; check ${weapon.name}.`);
  const cost=atadCost(actor.items.contents);
  return payload.connected?`${weapon.name}: connected to automatic targeting, watching ${range} inches${was?"":` ($${ATAD.sensor} for each weapon or linked set)`}. The unit now costs $${cost}.`:`${weapon.name}: taken off automatic targeting. The unit now costs $${cost}.`;
}
// Changing the distance a connected weapon watches, in an encounter: a firing action (p. 87). `deps`: crewActor,
// barredPassenger, turnKey, rejectionText from the dispatcher.
export async function setAtadRange(actor,payload,state,{crewActor,barredPassenger,turnKey,rejectionText,forget}) {
  if(actor.type!=="vehicle")throw new Error("Automatic targeting is fitted to a vehicle.");
  if(actor.system.destroyed)throw new Error("Resolve escape from the destroyed vehicle first.");
  if(!atadUnit(actor.items.contents))throw new Error("This vehicle has no working automatic targeting unit.");
  const weapon=actor.items.get(payload.itemId);
  if(!weapon||!atadConnected(weapon))throw new Error("Choose a weapon connected to automatic targeting.");
  if(weapon.system.durability.value<=0||(weapon.system.onSidecar&&!actor.system.sidecar?.attached))throw new Error(`${weapon.name} is not working.`);
  const range=atadRange(payload.range),prior=weapon.system.atadRange;
  if(range===prior)throw new Error(`${weapon.name} already watches ${range} inches.`);
  const person=crewActor(actor,payload.person,"driver");
  if(!person)throw new Error("Choose a crew member to set the critical range.");
  if(barredPassenger(actor.system,person.id))throw new Error("Passengers cannot use vehicle controls.");
  if(person.system.lastFired===turnKey(state))throw new Error("This crew member has already used this turn's firing action.");
  const key=turnKey(state),before=person.system.lastFired??null;
  const fired=await confirmedWrite(()=>person.update({"system.lastFired":key}),()=>person.system.lastFired===key);
  if(!fired.saved)throw Object.assign(new Error(`The firing action was not recorded${fired.error?` (${rejectionText(fired.error)})`:""}; the critical range was not changed.`),{publicMessage:"The firing action was not recorded; the critical range was not changed. The GM has the reason."});
  // What the sensor saw at any earlier range is dropped, so a range changed and changed back starts again too.
  await forget(weapon);
  const set=await confirmedWrite(()=>weapon.update({"system.atadRange":range}),()=>weapon.system.atadRange===range);
  if(!set.saved) {
    const back=await confirmedWrite(()=>person.update({"system.lastFired":before}),()=>(person.system.lastFired??null)===before);
    throw Object.assign(new Error(`${actor.name}: the critical range was not saved${set.error?` (${rejectionText(set.error)})`:""}; nothing changed${back.saved?" and the firing action is still available":", but the firing action may still show as used"}.`),{publicMessage:`${actor.name}: the critical range was not saved; nothing changed. The GM has the reason.`});
  }
  return `${actor.name}: ${person.name} sets ${weapon.name} to watch ${range} inches (firing action). It fires on what comes inside that distance from now on, not on what is already there.`;
}
// The identifier's password, set between encounters by whoever may edit the vehicle.
export async function setIffCode(actor,payload,state) {
  if(actor.type!=="vehicle")throw new Error("A friend-or-foe identifier is fitted to a vehicle.");
  if(state.active)throw new Error("Set the identifier's password between encounters.");
  const unit=actor.items.get(payload.itemId);
  if(!unit||unit.system.kind!==IFF_KIND||unit.system.location==="cargo")throw new Error("Choose an installed friend-or-foe identifier.");
  const code=iffPassword(payload.code);
  const saved=await confirmedWrite(()=>unit.update({"system.passcode":code}),()=>(unit.system.passcode??"")===code);
  if(!saved.saved)throw new Error(`${unit.name}: the password was not saved.`);
  return code?`${unit.name}: password set. A vehicle whose identifier holds the same password is not fired on by this vehicle's automatic targeting or computer gunner.`:`${unit.name}: password cleared; it recognizes nobody.`;
}
