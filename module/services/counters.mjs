// SPDX-License-Identifier: GPL-3.0-only
import {counterSize,vehicleFamily} from "../rules/vehicles.mjs";

const vehicleArt="systems/ballistic-asphalt/assets/vehicle.svg";
const cycleArt="systems/ballistic-asphalt/assets/cycle.svg";
const artwork=body=>vehicleFamily(body)==="cycle"?cycleArt:vehicleArt;

export function initializeActorCounter(actor,data) {
  if(actor.type!=="vehicle")return;
  const body=actor.system.design.body,img=artwork(body);
  actor.updateSource({img,prototypeToken:{name:data.name,actorLink:true,...counterSize(body),texture:{src:img}}});
}
export function normalizeVehicleCounter(token) {
  if(token.actor?.type!=="vehicle")return;
  token.updateSource(counterSize(token.actor.system.design.body,token.parent.grid.distance));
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
