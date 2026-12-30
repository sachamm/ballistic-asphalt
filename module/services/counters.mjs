// SPDX-License-Identifier: GPL-3.0-only
import {counterSize,isRacingBody,vehicleFamily} from "../rules/vehicles.mjs";
import {pedestrianSize} from "../rules/pedestrians.mjs";
import {isSemiTrailer,isTractorBody} from "../rules/big-rigs.mjs";
import {isCarTrailer} from "../rules/car-trailers.mjs";
import {isTruckBody} from "../rules/armor-locations.mjs";
import {isBusBody} from "../rules/oversized.mjs";

const art=name=>`systems/ballistic-asphalt/assets/${name}.svg`;
// The default counter picture for each kind of vehicle. Personal watercraft share the boat picture.
const FAMILY_ART=Object.freeze({car:art("vehicle"),cycle:art("cycle"),trike:art("trike"),boat:art("boat"),watercraft:art("boat"),hovercraft:art("hovercraft"),helicopter:art("helicopter")});
const BUS_ART=art("bus"),TRUCK_ART=art("truck"),TRACTOR_ART=art("tractor"),TRAILER_ART=art("trailer");
/** Every counter picture the system assigns by itself. Any other picture is the user's own choice and is left alone. */
export const SYSTEM_VEHICLE_ART=new Set([...Object.values(FAMILY_ART),BUS_ART,TRUCK_ART,TRACTOR_ART,TRAILER_ART]);
/** The default counter picture for a body. Racing bodies have no picture of their own and use the car. */
export function artwork(body) {
  if(isTractorBody(body))return TRACTOR_ART;
  if(isSemiTrailer(body)||isCarTrailer(body))return TRAILER_ART;
  if(isTruckBody(body))return TRUCK_ART;
  if(isBusBody(body))return BUS_ART;
  if(isRacingBody(body))return FAMILY_ART.car;
  return FAMILY_ART[vehicleFamily(body)]??FAMILY_ART.car;
}

export function initializeActorCounter(actor,data) {
  if(actor.type==="driver"){const img="systems/ballistic-asphalt/assets/pedestrian.svg";actor.updateSource({img,prototypeToken:{name:data.name,actorLink:true,...pedestrianSize(),texture:{src:img}}});return;}
  if(actor.type!=="vehicle")return;
  const body=actor.system.design.body,img=artwork(body);
  actor.updateSource({img,prototypeToken:{name:data.name,actorLink:true,...counterSize(body),texture:{src:img}}});
}
export function normalizeCounter(token) {
  if(token.actor?.type==="driver") {
    const quarter=token.parent.grid.size*3.75/token.parent.grid.distance;
    token.updateSource({...pedestrianSize(token.parent.grid.distance),x:Math.round(token.x/quarter)*quarter,y:Math.round(token.y/quarter)*quarter,rotation:0});return;
  }
  if(token.actor?.type!=="vehicle")return;
  token.updateSource(counterSize(token.actor.system.design.body,token.parent.grid.distance));
}
export async function resizePedestrianCounters(actor) {
  const nominal=pedestrianSize();await actor.update({"prototypeToken.width":nominal.width,"prototypeToken.height":nominal.height});
  for(const token of actor.getActiveTokens(false,true)) {
    const size=pedestrianSize(token.parent.grid.distance),grid=token.parent.grid.size,quarter=grid*size.width;
    const x=Math.round((token.x+(token.width-size.width)*grid/2)/quarter)*quarter,y=Math.round((token.y+(token.height-size.height)*grid/2)/quarter)*quarter;
    await token.update({...size,x,y,rotation:0},{animate:false});
  }
}
function prototypeChanges(actor,body){
  const nominal=counterSize(body),update={"prototypeToken.width":nominal.width,"prototypeToken.height":nominal.height};
  // Each picture is judged separately, so a custom portrait does not pin a default counter picture, nor the reverse.
  if(SYSTEM_VEHICLE_ART.has(actor.img))update.img=artwork(body);
  const src=actor.prototypeToken?.texture?.src;
  if(SYSTEM_VEHICLE_ART.has(src))update["prototypeToken.texture.src"]=artwork(body);
  if(actor.prototypeToken?.width===nominal.width&&actor.prototypeToken.height===nominal.height&&
    (!update.img||actor.img===update.img)&&(!update["prototypeToken.texture.src"]||src===update["prototypeToken.texture.src"]))return null;
  return update;
}
function tokenChanges(token,body){
  const size=counterSize(body,token.parent.grid.distance),grid=token.parent.grid.size;
  const src=token.texture?.src,changeArt=SYSTEM_VEHICLE_ART.has(src)&&src!==artwork(body);
  if(size.width===token.width&&size.height===token.height&&!changeArt)return null;
  const changes={...size,x:token.x+(token.width-size.width)*grid/2,y:token.y+(token.height-size.height)*grid/2};
  if(SYSTEM_VEHICLE_ART.has(src))changes["texture.src"]=artwork(body);
  return changes;
}
export function vehicleCountersMatch(actor,body){
  return actor.system.design.body===body&&!prototypeChanges(actor,body)&&
    actor.getActiveTokens(false,true).every(token=>!tokenChanges(token,body));
}
export async function resizeVehicleCounters(actor) {
  const body=actor.system.design.body,update=prototypeChanges(actor,body);
  if(update)await actor.update(update);
  for(const token of actor.getActiveTokens(false,true)) {
    const changes=tokenChanges(token,body);
    if(changes)await token.update(changes,{animate:false});
  }
}
