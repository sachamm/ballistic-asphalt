// SPDX-License-Identifier: GPL-3.0-only
// Draw on the Region itself so Foundry controls visibility and level, and
// tears the markers down with the wall. No second scene write on a retry.
import {regionOutline} from "../services/terrain-regions.mjs";
import {regionOutlinePoints} from "../rules/terrain-scene.mjs";
import {isArenaWall} from "../rules/arena-walls.mjs";
import {buildingWalls} from "../rules/buildings.mjs";
import {readBreaches,wallSections} from "../rules/wall-breaches.mjs";

const markers=new WeakMap();
export function drawWallOpenings(placeable) {
  if(!placeable||placeable.destroyed||placeable.isPreview)return;
  const old=markers.get(placeable);
  if(old&&!old.destroyed)old.destroy();
  markers.delete(placeable);
  const region=placeable.document,terrain=region?.flags?.["ballistic-asphalt"]?.terrain;
  if(!isArenaWall(terrain)||!terrain.breaches?.length)return;
  let open;
  try {
    const points=regionOutlinePoints({shapes:region.toObject(true).shapes,outline:regionOutline(region)},1);
    const cuts=readBreaches(terrain.breaches);
    open=terrain.collapseAt?buildingWalls(points,cuts).flatMap(wall=>wall.open):wallSections(points,cuts).open;
  } catch{return;} // The terrain form reports an unreadable outline.
  if(!open.length)return;
  const graphic=new PIXI.Graphics();
  graphic.eventMode="none";
  for(const piece of open) {
    const path=piece.flatMap(p=>[p.x,p.y]);
    graphic.lineStyle(5,0x10232a,1);
    graphic.drawPolygon(path);
    graphic.lineStyle(2,0x91ffe3,1);
    graphic.beginFill(0x129a83,0.65);
    graphic.drawPolygon(path);
    graphic.endFill();
  }
  markers.set(placeable,placeable.addChild(graphic));
}
