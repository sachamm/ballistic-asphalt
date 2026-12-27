// SPDX-License-Identifier: GPL-3.0-only
// The canvas side of the collision preview (issue #22): one client-side PIXI
// graphic on the controls layer, drawn from collisionPreview's overlay (scene
// pixels). It writes no document and is never seen by other clients. At most
// one graphic exists; each sheet (`origin`) keeps one request (see below).
// The graphic takes no pointer events, and is destroyed with its label.

import {FACE_STROKES} from "../rules/collision-preview.mjs";

const FACE_COLORS={A:0xf0ac52,B:0x52b4f0};
// The latest overlay each sheet asked for, oldest first; the newest one the
// canvas can draw is shown. Closing one sheet's preview brings back another's.
const requests=new Map();
let shown=null;

const usable=graphic=>graphic&&!graphic.destroyed;
// The canvas can show `overlay`: ready, on its scene, with a controls layer.
const drawable=overlay=>Boolean(overlay&&canvas?.ready&&canvas.scene?.id===overlay.sceneId&&canvas.controls);
function remove() {
  // A canvas teardown may already have destroyed it with its layer.
  if(usable(shown?.graphic))shown.graphic.destroy({children:true});
  shown=null;
}

/** Withdraw `origin`'s overlay, or every overlay when none is named. Returns whether one was withdrawn. */
export function clearCollisionOverlay({origin}={}) {
  const had=origin===undefined?requests.size>0||Boolean(shown):requests.delete(origin);
  if(origin===undefined)requests.clear();
  render();
  return had;
}

/**
 * Ask to show `overlay` for `origin` (none withdraws its request). The newest
 * request the canvas can draw is shown: ready, on its scene, with a controls
 * layer. Returns whether `origin`'s overlay is the one shown.
 */
export function showCollisionOverlay(overlay,{origin}={}) {
  requests.delete(origin);
  if(overlay)requests.set(origin,overlay);
  render();
  return Boolean(overlay&&shown)&&shown.origin===origin;
}

/**
 * Whether a sheet's collision preview belongs on the canvas: its GM tab is the active one, the preview's section is
 * not hidden, and its disclosure is open. A token or target hook that reaches a sheet showing another tab draws nothing.
 */
export const collisionOverlayWanted=({activeTab,hidden=false,open=false}={})=>activeTab==="gm"&&hidden!==true&&open===true;

/**
 * Show `overlay` for `origin` while its sheet wants it (collisionOverlayWanted), and withdraw the sheet's request
 * otherwise: on switching away from the GM tab, hiding the section or closing the disclosure. Returns whether
 * `origin`'s overlay is the one shown.
 */
export function syncCollisionOverlay(overlay,{origin,activeTab,hidden,open}={}) {
  if(collisionOverlayWanted({activeTab,hidden,open}))return showCollisionOverlay(overlay,{origin});
  clearCollisionOverlay({origin});
  return false;
}

/** A canvas teardown: the graphic goes, and the sheets' requests are kept for the next canvas. Returns whether one was removed. */
export function teardownCollisionOverlay() {
  const had=Boolean(shown);
  remove();
  return had;
}

/** A canvas that is ready again, or a changed scene: draw the newest request it can show. Returns whether one is shown. */
export function refreshCollisionOverlay() {
  render();
  return Boolean(shown);
}

// Shows the newest drawable request, keeping an unchanged graphic still on the current layer.
function render() {
  const pick=[...requests].reverse().find(([,overlay])=>drawable(overlay));
  if(!pick){remove();return undefined;}
  const [origin,overlay]=pick,key=JSON.stringify(overlay);
  if(shown&&shown.key===key&&shown.origin===origin&&usable(shown.graphic)&&shown.graphic.parent===canvas.controls)return origin;
  remove();
  const graphic=new PIXI.Graphics();
  graphic.eventMode="none";
  // A's wide face first, B's narrow face over it (FACE_STROKES).
  for(const face of [...overlay.faces].sort((x,y)=>FACE_STROKES[y.vehicle]-FACE_STROKES[x.vehicle])) {
    const [first,...rest]=face.points;
    graphic.lineStyle(FACE_STROKES[face.vehicle],FACE_COLORS[face.vehicle],1);
    graphic.moveTo(first.x,first.y);
    for(const point of rest)graphic.lineTo(point.x,point.y);
    if(face.closed)graphic.lineTo(first.x,first.y);
  }
  if(overlay.contact) {
    graphic.lineStyle(2,0xffffff,1);graphic.beginFill(0xd94848,0.9);
    graphic.drawCircle(overlay.contact.x,overlay.contact.y,7);graphic.endFill();
    const label=new PIXI.Text(overlay.label,{fontFamily:"sans-serif",fontSize:14,fill:0xffffff,stroke:0x111111,strokeThickness:4,align:"left"});
    label.eventMode="none";
    label.position.set(overlay.contact.x+12,overlay.contact.y+12);
    graphic.addChild(label);
  }
  canvas.controls.addChild(graphic);
  shown={key,origin,graphic};
  return origin;
}
