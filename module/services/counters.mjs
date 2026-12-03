// SPDX-License-Identifier: GPL-3.0-only
import {counterSize,vehicleFamily} from "../rules/vehicles.mjs";
import {pedestrianSize} from "../rules/pedestrians.mjs";

const vehicleArt="systems/ballistic-asphalt/assets/vehicle.svg";
const cycleArt="systems/ballistic-asphalt/assets/cycle.svg";
const artwork=body=>vehicleFamily(body)==="cycle"?cycleArt:vehicleArt;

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
export async function resizeVehicleCounters(actor) {
  const body=actor.system.design.body,nominal=counterSize(body),update={"prototypeToken.width":nominal.width,"prototypeToken.height":nominal.height};
  if([vehicleArt,cycleArt].includes(actor.img)) {
    update.img=artwork(body);
    if([vehicleArt,cycleArt].includes(actor.prototypeToken?.texture?.src))update["prototypeToken.texture.src"]=artwork(body);
  }
  await actor.update(update);
  for(const token of actor.getActiveTokens(false,true)) {
    const size=counterSize(body,token.parent.grid.distance),grid=token.parent.grid.size;
    const changes={...size,x:token.x+(token.width-size.width)*grid/2,y:token.y+(token.height-size.height)*grid/2};
    if([vehicleArt,cycleArt].includes(token.texture?.src))changes["texture.src"]=artwork(body);
    if(size.width===token.width&&size.height===token.height&&(!changes["texture.src"]||changes["texture.src"]===token.texture.src))continue;
    await token.update(changes,{animate:false});
  }
}
