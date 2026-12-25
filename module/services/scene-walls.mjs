// SPDX-License-Identifier: GPL-3.0-only
// Wall checks read the walls of the counter's own scene and level, whatever the resolving GM's canvas shows (#218).
// Foundry v14 keeps each Level's edges on the Level document (Level#edges); Scene#initializeEdges builds them from
// the scene's Wall documents, and the Wall documents keep them current afterwards, for any scene, viewed or not.
// PointSourcePolygon.testCollision takes the Level to test in and only falls back to canvas.level (the level the
// client views) when none is given. Edges that only canvas placeables add, such as darkness sources, are not part of
// these checks.
import {sceneById} from "./encounter-scene.mjs";

const levelId=token=>token?.toObject?.(true)?.level??token?.level??null;
// Where a counter's walls are: its scene and level.
export const wallsAt=token=>({scene:token?.parent??null,level:levelId(token)});

// Whether a wall that blocks sight lies between two points (in scene pixels) on this scene and level.
// `scene` is a Scene or its id; `level` a Level id. Throws when the walls can't be read rather than reading
// another scene's.
// A refusal because the walls can't be read is marked `wallsUnreadable`, so a burst can leave that pedestrian to the GM
// while any other error still fails loudly.
const unreadable=message=>Object.assign(new Error(message),{wallsUnreadable:true});
export function wallBlocksSight({scene,level},origin,destination) {
  const where=typeof scene==="string"?sceneById(scene):scene;
  if(!where)throw unreadable("The counter's scene can't be found, so its walls can't be checked.");
  const levelDocument=level?where.levels?.get?.(level):null;
  if(level&&!levelDocument)throw unreadable(`The counter's level can't be found on ${where.name??"its scene"}, so its walls can't be checked.`);
  const viewed=globalThis.canvas?.scene===where;
  if(!levelDocument&&!viewed)throw unreadable(`The walls on ${where.name??"the counter's scene"} can't be read for a counter with no scene level while the GM views another scene.`);
  // A no-op once the scene's edges are built (Scene#initializeEdges returns at once when initialized).
  where.initializeEdges?.();
  return CONFIG.Canvas.polygonBackends.sight.testCollision(origin,destination,{type:"sight",mode:"any",...(levelDocument?{level:levelDocument}:{})});
}
