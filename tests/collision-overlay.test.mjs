// SPDX-License-Identifier: GPL-3.0-only
// Issue #22: the canvas collision preview. Its geometry is pure; its drawer
// keeps one client-side PIXI graphic on the controls layer and writes nothing.
import {test,beforeEach,afterEach} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,driver,vehicle,token,command,scene,saved} from "./support/gameplay-fixture.mjs";
import {collisionPreview} from "../module/services/gameplay.mjs";
import {facePoints,insetFacePoints,collisionOverlay,FACE_STROKES,faceInset} from "../module/rules/collision-preview.mjs";
import {showCollisionOverlay,clearCollisionOverlay} from "../module/sheets/collision-overlay.mjs";

// A stand-in PIXI that records what is drawn, and a controls layer.
let drawn,controls;
beforeEach(()=>{
  resetGameplay();drawn=[];
  class Graphics{constructor(){this.calls=[];this.children=[];this.destroyed=false;this.parent=null;drawn.push(this);}
    lineStyle(...args){this.calls.push(["lineStyle",...args]);}moveTo(x,y){this.calls.push(["moveTo",x,y]);}lineTo(x,y){this.calls.push(["lineTo",x,y]);}
    beginFill(...args){this.calls.push(["beginFill",...args]);}drawCircle(...args){this.calls.push(["drawCircle",...args]);}endFill(){this.calls.push(["endFill"]);}
    addChild(child){this.children.push(child);}destroy(options){this.destroyed=true;this.destroyOptions=options;if(this.parent)this.parent.children.splice(this.parent.children.indexOf(this),1);this.parent=null;}}
  class Text{constructor(text,style){this.text=text;this.style=style;this.position={set:(x,y)=>{this.x=x;this.y=y;}};}}
  globalThis.PIXI={Graphics,Text};
  controls={children:[],addChild(child){child.parent=this;this.children.push(child);}};
  canvas.controls=controls;
});
afterEach(()=>{clearCollisionOverlay();delete globalThis.PIXI;});

const shape=(x,y,rotation)=>({pose:{x,y,rotation},length:1,width:0.5});
const near=(point,x,y)=>assert.ok(Math.abs(point.x-x)<1e-9&&Math.abs(point.y-y)<1e-9,`${JSON.stringify(point)} is not (${x}, ${y})`);

test("each facing is the matching counter edge, and top or underbody the whole outline",()=>{
  // Facing north (rotation 0): front edge on top, right edge to the east.
  const counter=shape(5,5,0);
  const [frontRight,frontLeft]=facePoints(counter,"front");near(frontRight,5.25,4.5);near(frontLeft,4.75,4.5);
  const [rearLeft,rearRight]=facePoints(counter,"rear");near(rearLeft,4.75,5.5);near(rearRight,5.25,5.5);
  near(facePoints(counter,"left")[0],4.75,4.5);near(facePoints(counter,"left")[1],4.75,5.5);
  near(facePoints(counter,"right")[0],5.25,5.5);near(facePoints(counter,"right")[1],5.25,4.5);
  assert.equal(facePoints(counter,"top").length,4);assert.equal(facePoints(counter,"underbody").length,4);
  // Turned east (90°), the front edge faces east.
  const east=facePoints(shape(5,5,90),"front");near(east[0],5.5,5.25);near(east[1],5.5,4.75);
});

test("the overlay places both faces and the contact point in scene pixels, with the outcome label",()=>{
  const selected={type:"t-bone",opposite:false},result={speed:40,dice:{count:3,modifier:0},hazardA:2,hazardB:1};
  // Rammer facing north, its front touching the crossing car's right side.
  const overlay=collisionOverlay({sourceShape:shape(4.25,5,0),targetShape:shape(4.25,4.25,90),scale:100,sideA:"front",sideB:"right",selected,result,finalSpeedA:20,finalSpeedB:20});
  assert.deepEqual(overlay.faces.map(face=>[face.vehicle,face.side,face.closed,face.points.length]),[["A","front",false,2],["B","right",false,2]]);
  // Each face is drawn just inside its own counter: the rammer's below the shared edge (y=450), the crossing car's above it.
  near(overlay.faces[0].points[0],450,450+faceInset("A"));near(overlay.faces[0].points[1],400,450+faceInset("A"));
  // Facing east, its right side is its south edge, rear to front.
  near(overlay.faces[1].points[0],375,450-faceInset("B"));near(overlay.faces[1].points[1],475,450-faceInset("B"));
  near(overlay.contact,425,450);
  assert.equal(overlay.label,"t-bone: front / right\n40 mph, 3d6 ram\nafter 20 / 20 mph, D2 / D1");
  // A top impact closes its outline; a sideswipe names its direction.
  const swipe=collisionOverlay({sourceShape:shape(4.25,5,0),targetShape:shape(4.25,4.25,90),scale:100,sideA:"top",sideB:"right",selected:{type:"sideswipe",opposite:true},result:{...result,speed:15,dice:{count:1,modifier:-1}},finalSpeedA:40,finalSpeedB:20});
  assert.equal(swipe.faces[0].closed,true);assert.equal(swipe.faces[0].points.length,4);
  assert.match(swipe.label,/^sideswipe \(opposite\): top \/ right\n15 mph, 1d6-1 ram\n/);
});

// At exact contact the faces share a line; each stroke lies inside its own
// counter, so the two do not overlap at all.
for(const [name,source,target,sideA,sideB,type] of [
  ["T-bone",shape(4.25,5,0),shape(4.25,4.25,90),"front","right","t-bone"],
  ["head-on",shape(4,5,0),shape(4,4,180),"front","front","head-on"],
  ["sideswipe",shape(4,4,0),shape(4.5,4,0),"right","left","sideswipe"],
  ["rotated head-on",shape(4,4,30),{pose:{x:4+Math.sin(Math.PI/6),y:4-Math.cos(Math.PI/6),rotation:210},length:1,width:0.5},"front","front","head-on"]
])test(`both impact strokes lie apart at exact ${name} contact`,()=>{
  const overlay=collisionOverlay({sourceShape:source,targetShape:target,scale:100,sideA,sideB,selected:{type,opposite:false},result:{speed:20,dice:{count:1,modifier:0},hazardA:1,hazardB:1},finalSpeedA:0,finalSpeedB:0});
  const [a,b]=overlay.faces.map(face=>face.points);
  // Signed distance from the line through A's drawn face, positive on A's own side.
  const along={x:a[1].x-a[0].x,y:a[1].y-a[0].y},length=Math.hypot(along.x,along.y),side=point=>((point.x-a[0].x)*along.y-(point.y-a[0].y)*along.x)/length;
  const own=Math.sign(side({x:source.pose.x*100,y:source.pose.y*100})),apart=(FACE_STROKES.A+FACE_STROKES.B)/2;
  for(const point of b)assert.ok(-own*side(point)>=apart-1e-9,`B's stroke centre is ${-own*side(point)} px beyond A's, less than ${apart}`);
});

// Overlapping counters can put the two faces anywhere, including on one line
// (a deep head-on overlap, or an offset contact whose overlap is measured along
// another axis). Visibility then rests on the strokes: A's is wider and drawn
// first, so it shows on both sides of B's.
test("this vehicle's face is a wider stroke than the other's, at least 2 px each side",()=>{
  assert.ok(FACE_STROKES.A-FACE_STROKES.B>=4);
});

test("an outline is inset along each edge's normal, so a top impact's stroke stays inside its counter",()=>{
  // 100 x 50 px counter facing north, centred at (400, 400).
  const counter=shape(4,4,0),inset=faceInset("A"),points=insetFacePoints(counter,"top",inset/100).map(point=>({x:point.x*100,y:point.y*100}));
  const xs=points.map(point=>point.x),ys=points.map(point=>point.y);
  // Every edge is half the stroke in from the counter edge: the stroke's outer half fits inside.
  assert.ok(Math.abs(Math.min(...xs)-(375+inset))<1e-9&&Math.abs(Math.max(...xs)-(425-inset))<1e-9);
  assert.ok(Math.abs(Math.min(...ys)-(350+inset))<1e-9&&Math.abs(Math.max(...ys)-(450-inset))<1e-9);
  assert.equal(inset,FACE_STROKES.A/2);
  // An edge face moves only along its normal; an inset past the centre line stops there.
  const front=insetFacePoints(counter,"front",0.1);near(front[0],4.25,3.6);near(front[1],3.75,3.6);
  const deep=insetFacePoints(counter,"left",1);near(deep[0],4,3.5);near(deep[1],4,4.5);
});

async function tbone() {
  const p=driver("Pilot A"),q=driver("Pilot B"),a=vehicle("Rammer",p),b=vehicle("Crossing car",q);game.actors.push(p,q,a,b);
  const source=token(a,400,450,0),target=token(b,400,380,90);canvas.scene=scene;await command("start");
  a.system.speed=40;b.system.speed=20;
  return {a,b,source,target,selection:{tokenUuid:source.uuid,targetUuid:target.uuid,type:"auto",sideA:"auto",sideB:"auto"}};
}

test("a planned collision carries its overlay for the source counter's scene; a refusal carries none",async()=>{
  const {a,target,selection}=await tbone(),preview=collisionPreview(a,selection);
  assert.equal(preview.overlay.sceneId,scene.id);
  assert.deepEqual(preview.overlay.faces.map(face=>face.side),["front","right"]);
  assert.match(preview.overlay.label,/^t-bone: front \/ right\n40 mph, 3d6 ram\n/);
  target.y=100;assert.equal(collisionPreview(a,selection).overlay,undefined);
});

test("the drawer draws one overlay, keeps an unchanged one, replaces a changed one and clears only its own",async()=>{
  const {a,b,selection}=await tbone(),overlay=collisionPreview(a,selection).overlay,before=JSON.stringify({actors:game.actors.map(actor=>actor.toObject()),state:saved,tokens:scene.tokens.map(t=>[t.x,t.y,t.rotation])});
  assert.equal(showCollisionOverlay(overlay,{origin:"sheet-a"}),true);
  assert.equal(drawn.length,1);assert.deepEqual(controls.children,[drawn[0]]);
  const graphic=drawn[0],faces=graphic.calls.filter(call=>call[0]==="lineStyle").slice(0,2).map(call=>call.slice(1,3));
  assert.deepEqual(faces,[[FACE_STROKES.A,0xf0ac52],[FACE_STROKES.B,0x52b4f0]],"this vehicle's wide face first, the other's narrow face over it");
  assert.ok(graphic.calls.some(call=>call[0]==="drawCircle"&&call[1]===overlay.contact.x&&call[2]===overlay.contact.y),"the contact point");
  assert.equal(graphic.children[0].text,overlay.label);
  // The same overlay from the same sheet is not redrawn.
  assert.equal(showCollisionOverlay(structuredClone(overlay),{origin:"sheet-a"}),true);assert.equal(drawn.length,1);
  // A changed plan replaces it.
  b.system.speed=10;const changed=collisionPreview(a,selection).overlay;assert.notDeepEqual(changed,overlay);
  showCollisionOverlay(changed,{origin:"sheet-a"});assert.equal(drawn.length,2);assert.equal(graphic.destroyed,true);assert.deepEqual(controls.children,[drawn[1]]);
  // Another sheet's clear leaves it; its own clear removes it with its label.
  assert.equal(clearCollisionOverlay({origin:"sheet-b"}),false);assert.equal(drawn[1].destroyed,false);
  b.system.speed=20;assert.equal(clearCollisionOverlay({origin:"sheet-a"}),true);assert.equal(drawn[1].destroyed,true);assert.deepEqual(drawn[1].destroyOptions,{children:true});assert.deepEqual(controls.children,[]);
  assert.equal(JSON.stringify({actors:game.actors.map(actor=>actor.toObject()),state:saved,tokens:scene.tokens.map(t=>[t.x,t.y,t.rotation])}),before,"drawing writes nothing");
});

test("the drawer shows nothing on another scene or a canvas not ready, and survives a torn-down layer",async()=>{
  const {a,selection}=await tbone(),overlay=collisionPreview(a,selection).overlay;
  showCollisionOverlay(overlay,{origin:"sheet-a"});
  // Another scene: the old overlay goes and none is drawn.
  assert.equal(showCollisionOverlay({...overlay,sceneId:"elsewhere"},{origin:"sheet-a"}),false);assert.equal(drawn[0].destroyed,true);assert.equal(drawn.length,1);
  canvas.ready=false;assert.equal(showCollisionOverlay(overlay,{origin:"sheet-a"}),false);assert.equal(drawn.length,1);canvas.ready=true;
  // A teardown destroyed the graphic with its layer: it is drawn again, and clearing does not destroy it twice.
  showCollisionOverlay(overlay,{origin:"sheet-a"});drawn[1].destroy();drawn[1].destroyOptions="teardown";
  assert.equal(showCollisionOverlay(overlay,{origin:"sheet-a"}),true);assert.equal(drawn.length,3);
  drawn[2].destroy();drawn[2].destroyOptions="teardown";assert.equal(clearCollisionOverlay(),true);assert.equal(drawn[2].destroyOptions,"teardown");
  assert.equal(showCollisionOverlay(null,{origin:"sheet-a"}),false);
  // An unnamed request the canvas cannot draw is not reported as shown.
  canvas.ready=false;assert.equal(showCollisionOverlay(overlay),false);canvas.ready=true;clearCollisionOverlay();
});

test("an unchanged overlay is kept only while the canvas can still draw it on the current layer",async()=>{
  const {a,selection}=await tbone(),overlay=collisionPreview(a,selection).overlay;
  showCollisionOverlay(overlay,{origin:"sheet-a"});
  // The canvas stops being ready: the same overlay is not kept.
  canvas.ready=false;assert.equal(showCollisionOverlay(overlay,{origin:"sheet-a"}),false);assert.equal(drawn[0].destroyed,true);canvas.ready=true;
  showCollisionOverlay(overlay,{origin:"sheet-a"});assert.equal(drawn.length,2);
  // The canvas shows another scene.
  const viewed=canvas.scene;canvas.scene={id:"elsewhere"};assert.equal(showCollisionOverlay(overlay,{origin:"sheet-a"}),false);assert.equal(drawn[1].destroyed,true);canvas.scene=viewed;
  showCollisionOverlay(overlay,{origin:"sheet-a"});assert.equal(drawn.length,3);
  // A new controls layer replaced the old one while the graphic kept its old parent: it is drawn on the new one.
  const fresh={children:[],addChild(child){child.parent=this;this.children.push(child);}};canvas.controls=fresh;
  assert.equal(showCollisionOverlay(overlay,{origin:"sheet-a"}),true);assert.equal(drawn.length,4);assert.deepEqual(fresh.children,[drawn[3]]);
  // Another sheet showing the same overlay draws its own.
  showCollisionOverlay(overlay,{origin:"sheet-b"});assert.equal(drawn.length,5);
});

test("A's wide face is drawn under B's narrow one whatever order the overlay lists them, as at a deep head-on overlap",()=>{
  // The deep head-on overlap where both front faces fall on one line.
  const overlay=collisionOverlay({sourceShape:shape(4,5,0),targetShape:shape(4,4.07,180),scale:100,sideA:"front",sideB:"front",selected:{type:"head-on",opposite:false},result:{speed:20,dice:{count:1,modifier:0},hazardA:1,hazardB:1},finalSpeedA:0,finalSpeedB:0});
  // Both drawn faces fall on y = 455 px.
  for(const face of overlay.faces)for(const point of face.points)assert.ok(Math.abs(point.y-455)<1e-9,`${face.vehicle} face at y=${point.y}`);
  canvas.scene=scene;showCollisionOverlay({sceneId:scene.id,...overlay,faces:[...overlay.faces].reverse()},{origin:"sheet-a"});
  const widths=drawn.at(-1).calls.filter(call=>call[0]==="lineStyle").slice(0,2).map(call=>call[1]);
  assert.deepEqual(widths,[FACE_STROKES.A,FACE_STROKES.B]);
});

test("withdrawing a shown overlay through showCollisionOverlay removes it and brings back another sheet's",async()=>{
  const {a,b,source,target,selection}=await tbone(),ours=collisionPreview(a,selection).overlay;
  const theirs=collisionPreview(b,{tokenUuid:target.uuid,targetUuid:source.uuid,type:"t-bone",sideA:"right",sideB:"front",rammerConfirmed:true}).overlay;
  showCollisionOverlay(ours,{origin:"sheet-a"});showCollisionOverlay(theirs,{origin:"sheet-b"});
  assert.equal(showCollisionOverlay(null,{origin:"sheet-b"}),false);
  assert.equal(controls.children.length,1);assert.equal(controls.children[0].children[0].text,ours.label);
  assert.equal(showCollisionOverlay(null,{origin:"sheet-a"}),false);assert.equal(controls.children.length,0);
});

test("closing one sheet's preview brings back the other open sheet's preview",async()=>{
  const {a,b,source,target,selection}=await tbone(),ours=collisionPreview(a,selection).overlay;
  const theirs=collisionPreview(b,{tokenUuid:target.uuid,targetUuid:source.uuid,type:"t-bone",sideA:"right",sideB:"front",rammerConfirmed:true}).overlay;
  assert.ok(theirs);
  assert.equal(showCollisionOverlay(ours,{origin:"sheet-a"}),true);
  assert.equal(showCollisionOverlay(theirs,{origin:"sheet-b"}),true,"the newest request is shown");assert.equal(controls.children.length,1);
  assert.equal(clearCollisionOverlay({origin:"sheet-b"}),true);
  assert.equal(controls.children.length,1);assert.equal(controls.children[0].children[0].text,ours.label,"sheet A's preview is shown again");
  // A sheet whose overlay cannot be drawn here does not hide another's.
  assert.equal(showCollisionOverlay({...theirs,sceneId:"elsewhere"},{origin:"sheet-b"}),false);
  assert.equal(controls.children[0].children[0].text,ours.label);
  assert.equal(clearCollisionOverlay({origin:"sheet-a"}),true);assert.equal(controls.children.length,0);
  assert.equal(clearCollisionOverlay(),true,"sheet B's request is withdrawn too");assert.equal(clearCollisionOverlay(),false);
});
