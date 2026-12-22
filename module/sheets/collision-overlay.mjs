// SPDX-License-Identifier: GPL-3.0-only
// The canvas side of the collision preview (issue #22): one client-side PIXI
// graphic on the controls layer, drawn from collisionPreview's overlay (scene
// pixels). It writes no document and is never seen by other clients. One
// overlay exists at a time; it belongs to the sheet (`origin`) that drew it.

import {FACE_STROKE} from "../rules/collision-preview.mjs";

const FACE_COLORS={A:0xf0ac52,B:0x52b4f0};
let shown=null;

const usable=graphic=>graphic&&!graphic.destroyed;
// The canvas can show `overlay`: ready, on its scene, with a controls layer.
const drawable=overlay=>Boolean(overlay&&canvas?.ready&&canvas.scene?.id===overlay.sceneId&&canvas.controls);

/** Remove the overlay, or only `origin`'s overlay when one is named. */
export function clearCollisionOverlay({origin}={}) {
  if(!shown||(origin!==undefined&&shown.origin!==origin))return false;
  // A canvas teardown may already have destroyed it with its layer.
  if(usable(shown.graphic))shown.graphic.destroy({children:true});
  shown=null;
  return true;
}

/**
 * Draw `overlay` for `origin`, replacing any overlay. Nothing is drawn, and the
 * old overlay is removed, when there is none or the canvas shows another scene.
 * The same overlay from the same sheet is kept as drawn. Returns whether one is shown.
 */
export function showCollisionOverlay(overlay,{origin}={}) {
  const key=overlay?JSON.stringify(overlay):null;
  // An unchanged overlay is kept only while the canvas could still draw it, on the current layer.
  if(drawable(overlay)&&shown&&shown.key===key&&shown.origin===origin&&usable(shown.graphic)&&shown.graphic.parent===canvas.controls)return true;
  clearCollisionOverlay();
  if(!drawable(overlay))return false;
  const graphic=new PIXI.Graphics();
  for(const face of overlay.faces) {
    const [first,...rest]=face.points;
    graphic.lineStyle(FACE_STROKE,FACE_COLORS[face.vehicle],0.95);
    graphic.moveTo(first.x,first.y);
    for(const point of rest)graphic.lineTo(point.x,point.y);
    if(face.closed)graphic.lineTo(first.x,first.y);
  }
  if(overlay.contact) {
    graphic.lineStyle(2,0xffffff,1);graphic.beginFill(0xd94848,0.9);
    graphic.drawCircle(overlay.contact.x,overlay.contact.y,7);graphic.endFill();
    const label=new PIXI.Text(overlay.label,{fontFamily:"sans-serif",fontSize:14,fill:0xffffff,stroke:0x111111,strokeThickness:4,align:"left"});
    label.position.set(overlay.contact.x+12,overlay.contact.y+12);
    graphic.addChild(label);
  }
  canvas.controls.addChild(graphic);
  shown={key,origin,graphic};
  return true;
}
