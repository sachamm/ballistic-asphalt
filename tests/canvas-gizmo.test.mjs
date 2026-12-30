// SPDX-License-Identifier: GPL-3.0-only
// The movement handles on the map (#980): how much is shown at each zoom and gap, what a drag drafts, and that the
// handles keep their pointer events to themselves and leave nothing behind.
import {test,beforeEach,afterEach} from "node:test";
import assert from "node:assert/strict";
import {
  CANVAS_GIZMO_SETTING,CanvasGizmo,GIZMO_SIZES,GizmoLod,canvasGizmoPlan,counterGap,gizmoDraft,gizmoGhost,gizmoHandles,
  initialGizmoTier,nearestGap,nextGizmoTier,registerCanvasGizmoSetting
} from "../module/sheets/canvas-gizmo.mjs";
import {boatBendPose} from "../module/rules/boats.mjs";

const before={PIXI:globalThis.PIXI,canvas:globalThis.canvas,game:globalThis.game};
let stage,hooks,win,setting;
class Display {
  constructor(){Object.assign(this,{children:[],parent:null,destroyed:false,listeners:{},rotation:0});
    this.position={set:(x,y)=>{this.x=x;this.y=y;}};this.scale={x:1,set:value=>{this.scale.x=value;}};}
  addChild(child){return this.addChildAt(child,this.children.length-(child.parent===this?1:0));}
  addChildAt(child,index){child.parent?.removeChild(child);child.parent=this;this.children.splice(index,0,child);return child;}
  removeChild(child){this.children.splice(this.children.indexOf(child),1);child.parent=null;return child;}
  on(name,run){(this.listeners[name]??=[]).push(run);}
  fire(name,event={}){for(const run of this.listeners[name]??[])run(event);return event;}
  destroy(options){this.parent?.removeChild(this);this.destroyed=true;if(options?.children)for(const child of [...this.children])child.destroy(options);}
}
class Graphics extends Display {
  constructor(){super();this.calls=[];}
  clear(){this.calls=[];}
}
for(const name of ["lineStyle","beginFill","endFill","drawCircle","drawPolygon","moveTo","lineTo"])Graphics.prototype[name]=function(...args){this.calls.push([name,...args]);};
class Text extends Display {constructor(text,style){super();Object.assign(this,{text,style,width:40});this.anchor={set(){}};}}
class Circle {constructor(x,y,radius){this.radius=radius;}contains(x,y){return Math.hypot(x,y)<=this.radius;}}

beforeEach(()=>{
  setting=true;
  globalThis.PIXI={Container:Display,Graphics,Text,Circle};
  const controls=new Display();
  controls.doors=controls.addChild(new Display());
  stage={scale:{x:1}};
  globalThis.canvas={ready:true,scene:{id:"scene"},controls,stage};
  globalThis.game={settings:{get:()=>setting},i18n:{format:(key,data)=>[key,...Object.values(data)].join(" ")}};
  const events=new Map();
  hooks={events,on(name,run){events.set(run,name);return run;},off(name,run){events.delete(run);},call(name){for(const [run,event] of [...events])if(event===name)run(canvas);}};
  win=new EventTarget();
});
afterEach(()=>Object.assign(globalThis,before));

const move=(extra={})=>({verb:"straight",label:"Straight",ready:true,distance:1,angle:15,drift:.25,skid:0,reverse:false,maxDistance:2,deluxe:false,
  straight:true,bend:true,skids:[],previewed:false,...extra});
const plan=(extra={})=>({sceneId:"scene",tokenUuid:"Token.a",scale:100,pose:{x:5,y:5,rotation:0},length:1,width:.5,rem:16,others:[],
  move:move(),sightline:null,ghosts:[],...extra});
const car=(x,y,rotation=0)=>({pose:{x,y,rotation},length:1,width:.5});
const layer=()=>new CanvasGizmo({hooks,win});
const pointer=(x,y,extra={})=>{const event={button:0,pointerId:1,stopped:0,stopPropagation(){event.stopped++;},getLocalPosition:()=>({x,y}),...extra};return event;};
const handle=(gizmo,id)=>gizmo.handles.find(row=>row.id===id).display;

test("the first tier follows the zoom and the gap, and no other counter counts as an endless gap",()=>{
  for(const [z,g,tier] of [[.449,9,"T3"],[1,.749,"T3"],[.45,.75,"T2"],[.749,9,"T2"],[1,1.499,"T2"],[.75,1.5,"T1"],
    [.44,Infinity,"T3"],[.45,Infinity,"T2"],[.75,Infinity,"T1"]])assert.equal(initialGizmoTier(z,g),tier,`${z}, ${g}`);
});

test("each tier is left only past its own thresholds",()=>{
  for(const [from,z,g,to] of [
    ["T3",.499,9,"T3"],["T3",9,.899,"T3"],["T3",.5,.9,"T2"],["T3",.75,1.5,"T1"],["T3",.75,1.499,"T2"],["T3",.5,Infinity,"T2"],["T3",.8,Infinity,"T1"],
    ["T2",.449,9,"T3"],["T2",9,.749,"T3"],["T2",.45,.75,"T2"],["T2",.819,9,"T2"],["T2",9,1.699,"T2"],["T2",.82,1.7,"T1"],["T2",.82,Infinity,"T1"],
    ["T1",.449,9,"T3"],["T1",9,.749,"T3"],["T1",.749,9,"T2"],["T1",9,1.499,"T2"],["T1",.75,1.5,"T1"],["T1",.75,Infinity,"T1"]
  ])assert.equal(nextGizmoTier(from,z,g),to,`${from} at ${z}, ${g}`);
});

test("the tier remembers where it came from and holds still during a drag",()=>{
  const lod=new GizmoLod();
  assert.equal(lod.update(1,5),"T1");
  assert.equal(lod.update(.7,5),"T2");
  assert.equal(lod.update(.8,5),"T2","0.75 is not enough to come back");
  assert.equal(lod.update(.82,5),"T1");
  lod.hold();
  assert.equal(lod.update(.1,0),"T1");
  lod.release();
  assert.equal(lod.update(.1,0),"T3");
  assert.equal(lod.update(.47,5),"T3");
  lod.reset();
  assert.equal(lod.update(.47,5),"T2","a fresh start uses the first rule");
});

test("the gap runs from edge to edge, turned or not, and is nothing where counters touch or cross",()=>{
  assert.equal(counterGap(car(5,5),car(5,7)),1);
  assert.equal(counterGap(car(5,5),car(6.25,5)),.75,"exactly on a threshold");
  assert.equal(counterGap(car(5,5),car(5,6.75,90)),1);
  // Corner to corner on the diagonal.
  assert.equal(counterGap(car(5,5),car(5.8,6.4)),.5);
  assert.equal(counterGap(car(5,5),car(5,6)),0);
  assert.equal(counterGap(car(5,5),car(5,5,90)),0,"a cross has no corner inside the other");
  assert.equal(nearestGap(plan()),Infinity);
  assert.equal(nearestGap(plan({others:[car(5,9),car(5,7)]})),1);
});

test("near handles are named and large enough to touch, the middle tier has one chevron, and the far one none",()=>{
  assert.deepEqual(GIZMO_SIZES,{handle:2.25,hit:2.75,chevron:1.75});
  const skids=plan({move:move({verb:"bend",angle:-30,skids:[.25,.5]})});
  for(const zoom of [.75,1,2.5]) {
    const rows=gizmoHandles(skids,"T1",zoom);
    assert.deepEqual(rows.map(row=>row.id),["straight","bend-left","bend-right","skid"]);
    for(const row of rows)assert.deepEqual([row.visual,row.hit],[36,44]);
    for(const [i,a] of rows.entries())for(const b of rows.slice(i+1))assert.ok(Math.hypot(a.x-b.x,a.y-b.y)*zoom>=44,`${a.id} and ${b.id} at ${zoom}`);
  }
  const [chevron,...none]=gizmoHandles(skids,"T2",.6);
  assert.equal(none.length,0);
  assert.deepEqual([chevron.id,chevron.chevron,chevron.visual,chevron.hit],["bend-left",true,28,28]);
  assert.ok(chevron.y<450,"ahead of the nose");
  assert.deepEqual(gizmoHandles(skids,"T3",.4),[]);
  assert.deepEqual(gizmoHandles(plan({move:move({verb:"drift"})}),"T2",.6),[]);
  assert.deepEqual(gizmoHandles(plan({move:move({straight:false,bend:false})}),"T1",1),[],"a refused maneuver has no handle");
  assert.deepEqual(gizmoHandles(plan({move:null}),"T1",1),[]);
  assert.equal(gizmoHandles(plan({move:move({reverse:true})}),"T1",1)[0].y>550,true,"behind the tail in reverse");
});

test("a drag drafts quarter inches and 15 degree steps within the move's limits",()=>{
  const straight={verb:"straight",side:0},right={verb:"bend",side:1},left={verb:"bend",side:-1};
  const drag=(row,to,extra)=>gizmoDraft(plan({move:move(extra)}),row,{x:500,y:400},to).value;
  assert.equal(drag(straight,{x:560,y:360}),1.5,"only the way along the counter counts");
  assert.equal(drag(straight,{x:500,y:0}),2);
  assert.equal(drag(straight,{x:500,y:900}),.25);
  assert.equal(drag(straight,{x:500,y:440},{reverse:true}),1.5);
  assert.equal(drag(right,{x:570,y:430}),60);
  assert.equal(drag(right,{x:430,y:430}),15);
  assert.equal(drag(left,{x:430,y:430}),-60);
  assert.equal(drag(left,{x:400,y:560}),-90);
  assert.equal(drag(right,{x:570,y:430},{deluxe:true}),90,"Deluxe has two set bends");
  assert.equal(gizmoDraft(plan({move:move({angle:-30})}),right).value,30,"a press turns the other way");
  assert.equal(gizmoDraft(plan({move:move({skid:0,skids:[.25,.5]})}),{verb:"skid"}).value,.25);
  assert.equal(gizmoDraft(plan({move:move({skid:.25,skids:[.25,.5]})}),{verb:"skid"}).value,.5);
  assert.equal(gizmoDraft(plan({move:move({skid:.5,skids:[.25,.5]})}),{verb:"skid"}).value,.5,"the bar switches a repeated skid off");
  assert.equal(gizmoGhost(plan(),{verb:"straight",value:2}).pose.y,3);
  assert.equal(gizmoGhost(plan(),{verb:"bend",value:30}).pose.rotation,30);
  assert.equal(gizmoGhost(plan({move:move({verb:"holdMovement"})})),null);
});

test("a hovercraft's straight move goes along its vector heading and keeps its facing, as the move itself does (#980)",()=>{
  const slots=[{id:"straight",label:"Straight",selected:true,available:true},{id:"bend",label:"Bend",available:true}];
  const context={active:true,showTraySection:true,tray:{isMove:true,move:{slots,distance:1,angle:15,drift:.25,skid:0,allowsAttachedSkid:true,skidOptions:[{value:.25}]}}};
  const drawn=(system,pose=car(3,5))=>canvasGizmoPlan({context,input:{scene:{id:"scene"},state:{id:"e",active:true,turn:1,phase:1},
    actor:{type:"vehicle",system:{speed:50,turnState:{},...system}},actingToken:{uuid:"Token.a",scale:100,...pose}}});
  const at=(plan,draft)=>{const {x,y,rotation}=gizmoGhost(plan,draft).pose;return [x,y,rotation].map(value=>Number(value.toFixed(6)));};
  const craft={design:{body:"hoverSmall"},turnState:{hover:{vectorHeading:90}}},sideways=drawn(craft);
  assert.deepEqual(at(sideways,{verb:"straight",value:1}),[4,5,0]);
  assert.deepEqual(at(drawn({...craft,speed:-10}),{verb:"straight",value:1}),[2,5,0],"in reverse, the other way");
  assert.deepEqual(at(drawn({...craft,design:{body:"midsize"}}),{verb:"straight",value:1}),[3,4,0],"only a hovercraft");
  assert.deepEqual(at(sideways,{verb:"bend",value:30}),at(drawn({design:{body:"hoverSmall"}}),{verb:"bend",value:30}),"a bend turns from the facing");
  // The handle lies on that way too, and is dragged along it.
  const row=gizmoHandles(sideways,"T1",1).find(({id})=>id==="straight");
  assert.ok(row.x>325&&Math.abs(row.y-500)<1e-6&&row.turn===90,JSON.stringify(row));
  assert.equal(gizmoDraft(sideways,row,row,{x:row.x-50,y:row.y-80}).value,.5);
  assert.ok(gizmoHandles(sideways,"T2",.6)[0].x>325);
  for(const vectorHeading of [10,45,90,135,180,300])for(const zoom of [.75,1,2.5]) {
    const rows=gizmoHandles(drawn({...craft,turnState:{hover:{vectorHeading}}}),"T1",zoom);
    assert.equal(rows.length,4);
    for(const [i,a] of rows.entries())for(const b of rows.slice(i+1))assert.ok(Math.hypot(a.x-b.x,a.y-b.y)*zoom>=44,`${a.id} and ${b.id}, ${vectorHeading} at ${zoom}`);
  }
  // A bend afloat turns about the stern, as the planner has it.
  const {x,y,rotation}=boatBendPose({x:3,y:5,rotation:0},{angle:30,distance:1,length:1,width:.5});
  assert.deepEqual(at(drawn({design:{body:"dinghy"}}),{verb:"bend",value:30}),[x,y,rotation].map(value=>Number(value.toFixed(6))));
});

test("the handles sit beneath the door controls and only they take the pointer",()=>{
  const gizmo=layer(),{controls}=canvas;
  assert.equal(gizmo.show(plan()),true);
  assert.deepEqual(controls.children.map(child=>child===controls.doors?"doors":child===gizmo.root?"gizmo":"?"),["gizmo","doors"]);
  assert.equal(gizmo.root.eventMode,"passive");
  const interactive=gizmo.root.children.filter(child=>child.eventMode!=="none");
  assert.ok(interactive.length===3&&interactive.every((child,index)=>child===gizmo.handles[index].display));
  for(const row of interactive)assert.ok(row.eventMode==="static"&&row.children.every(child=>child.eventMode==="none"));
  assert.equal(handle(gizmo,"straight").hitArea.radius,22);
  gizmo.clear();
  assert.ok(controls.children.length===1&&controls.children[0]===controls.doors);
});

test("a held handle keeps press and release from the doors and the stage, and gives both back afterwards",async()=>{
  const gizmo=layer(),drafts=[],{controls}=canvas;
  gizmo.show(plan(),{onChange:draft=>drafts.push(draft)});
  const straight=handle(gizmo,"straight"),area=straight.hitArea;
  assert.equal(straight.fire("pointerdown",pointer(500,400,{button:2})).stopped,0,"the right button still pans");
  assert.equal(straight.fire("pointerup",pointer(500,400)).stopped,0,"a box selection that ends here still ends");
  assert.equal(straight.fire("pointerdown",pointer(500,400)).stopped,1);
  assert.ok(controls.children.at(-1)===gizmo.root,"above the doors while it is held");
  assert.ok(straight.hitArea.contains(9999,9999));
  assert.equal(handle(gizmo,"bend-left").fire("pointerdown",pointer(400,450,{pointerId:2})).stopped,0,"a second finger");
  straight.fire("globalpointermove",pointer(500,300,{pointerId:2}));
  assert.equal(gizmo.gesture.draft,null);
  straight.fire("globalpointermove",pointer(500,398));
  assert.equal(gizmo.gesture.draft,null,"a shaky press is not a drag");
  handle(gizmo,"bend-left").fire("globalpointermove",pointer(500,300));
  assert.equal(gizmo.gesture.draft,null,"the other handles hear the move too, and leave it alone");
  straight.fire("globalpointermove",pointer(500,350));
  assert.deepEqual(gizmo.gesture.draft,{verb:"straight",value:1.5});
  assert.ok(gizmo.drag.calls.length>0);
  assert.equal(straight.fire("pointerup",pointer(500,350,{pointerId:2})).stopped,0);
  assert.equal(straight.fire("pointerup",pointer(500,350)).stopped,1);
  await null;
  assert.deepEqual(drafts,[{verb:"straight",value:1.5}]);
  assert.ok(straight.hitArea===area);
  assert.ok(controls.children.at(-1)===controls.doors);
  straight.fire("pointerdown",pointer(500,400));
  assert.equal(straight.fire("pointerupoutside",pointer(700,100)).stopped,1);
  assert.equal(drafts.length,2,"released off the handle without a drag, it is a press");
  gizmo.clear();
});

test("a drag with a second mouse button ends when the last one is let go, and drafts nothing (#980)",async()=>{
  for(const release of ["pointerup","pointerupoutside"]) {
    const gizmo=layer(),drafts=[],{controls}=canvas;
    gizmo.show(plan(),{onChange:draft=>drafts.push(draft)});
    const straight=handle(gizmo,"straight"),area=straight.hitArea;
    straight.fire("pointerdown",pointer(500,400,{buttons:1}));
    straight.fire("globalpointermove",pointer(500,350,{buttons:1}));
    // Pressing the right button and letting go of the left are only moves; the browser reports the last release.
    straight.fire("globalpointermove",pointer(500,350,{button:2,buttons:3}));
    straight.fire("globalpointermove",pointer(500,350,{button:0,buttons:2}));
    assert.ok(gizmo.gesture?.draft);
    const {scope}=gizmo.gesture;
    assert.equal(straight.fire(release,pointer(500,350,{button:2,buttons:0,pointerId:2})).stopped,0,"another pointer's");
    assert.equal(straight.fire(release,pointer(500,350,{button:2,buttons:0})).stopped,1);
    await null;
    assert.deepEqual([gizmo.gesture,gizmo.lod.held,scope.disposed,drafts],[null,false,true,[]],release);
    assert.ok(straight.hitArea===area);
    assert.ok(controls.children.at(-1)===controls.doors,"the doors are on top again");
    straight.fire("pointerdown",pointer(500,400));
    straight.fire("pointerup",pointer(500,400));
    await null;
    assert.equal(drafts.length,1,"the next press works");
    gizmo.clear();
  }
});

test("a release over HTML that PIXI misses cancels the drag before the next canvas press (#980)",()=>{
  for(const button of [2,0]) {
    const gizmo=layer(),drafts=[];
    gizmo.show(plan(),{onChange:draft=>drafts.push(draft)});
    const straight=handle(gizmo,"straight"),area=straight.hitArea;
    straight.fire("pointerdown",pointer(500,400,{buttons:1}));
    straight.fire("globalpointermove",pointer(500,350,{buttons:1}));
    const {scope,draft}=gizmo.gesture;
    assert.deepEqual(draft,{verb:"straight",value:1.5});
    const release=pointerId=>win.dispatchEvent(Object.assign(new Event("pointerup",{bubbles:true}),{pointerId,button,buttons:0}));
    release(2);
    assert.ok(gizmo.gesture,"another pointer's release");
    release(1);
    assert.equal(gizmo.gesture,null);
    assert.equal(scope.disposed,true);
    assert.equal(gizmo.lod.held,false);
    assert.equal(straight.hitArea,area);
    assert.equal(straight.hitArea.contains(9999,9999),false);
    assert.equal(straight.fire("pointerup",pointer(9999,9999)).stopped,0);
    assert.deepEqual(drafts,[]);
    straight.fire("pointerdown",pointer(500,400));
    straight.fire("pointerup",pointer(500,400));
    assert.deepEqual(drafts,[{verb:"straight",value:1}]);
    gizmo.clear();
  }
});

test("PIXI handles the primary canvas release in window capture before the fallback (#980)",()=>{
  const gizmo=layer(),drafts=[];
  gizmo.show(plan(),{onChange:draft=>drafts.push(draft)});
  const straight=handle(gizmo,"straight");
  win.addEventListener("pointerup",()=>straight.fire("pointerup",pointer(500,350)),{capture:true,once:true});
  straight.fire("pointerdown",pointer(500,400));
  straight.fire("globalpointermove",pointer(500,350));
  win.dispatchEvent(Object.assign(new Event("pointerup",{bubbles:true}),{pointerId:1,button:0,buttons:0}));
  assert.equal(gizmo.gesture,null);
  assert.deepEqual(drafts,[{verb:"straight",value:1.5}]);
  gizmo.clear();
});

test("a pointer the browser takes back, a lost window, Escape and a torn-down canvas end a drag without a draft",()=>{
  const gizmo=layer(),drafts=[];
  const start=()=>{
    gizmo.show(plan(),{onChange:draft=>drafts.push(draft)});
    const row=handle(gizmo,"straight");
    row.fire("pointerdown",pointer(500,400));row.fire("globalpointermove",pointer(500,300));
    return row;
  };
  const row=start(),{scope}=gizmo.gesture;
  win.dispatchEvent(Object.assign(new Event("pointercancel"),{pointerId:7}));
  assert.ok(gizmo.gesture,"another pointer's");
  win.dispatchEvent(Object.assign(new Event("pointercancel"),{pointerId:1}));
  assert.equal(gizmo.gesture,null);
  assert.equal(scope.disposed,true);
  assert.equal(row.fire("pointerup",pointer(500,300)).stopped,0);
  start();
  win.dispatchEvent(new Event("blur"));
  assert.equal(gizmo.gesture,null);
  const press=key=>{const event=Object.assign(new Event("keydown",{cancelable:true}),{key});win.dispatchEvent(event);return event.defaultPrevented;};
  start();
  let heard=0;
  win.addEventListener("keydown",()=>heard++);
  assert.equal(press("a"),false);
  assert.ok(gizmo.gesture,"another key");
  assert.equal(press("Escape"),true);
  assert.deepEqual([gizmo.gesture,heard],[null,1],"nothing else acts on that Escape");
  assert.equal(press("Escape"),false,"without a drag, Escape is left alone");
  start();
  const {root}=gizmo,parts=[...root.children];
  hooks.call("canvasTearDown");
  assert.ok(root.destroyed&&parts.every(child=>child.destroyed));
  assert.deepEqual([gizmo.gesture,gizmo.root,gizmo.lod.tier],[null,null,null]);
  assert.deepEqual(drafts,[]);
  hooks.call("canvasReady");
  assert.ok(gizmo.root,"drawn again on the next canvas");
  gizmo.clear();
  assert.equal(hooks.events.size,0,"no hook is left behind");
});

test("zooming keeps the handles' size on screen, changes tier between drags and never during one",()=>{
  const gizmo=layer();
  gizmo.show(plan());
  const straight=handle(gizmo,"straight");
  stage.scale.x=2;hooks.call("canvasPan");
  assert.ok(handle(gizmo,"straight")===straight,"the same handle, moved");
  assert.deepEqual([straight.scale.x,straight.x,straight.y],[.5,500,434]);
  straight.fire("pointerdown",pointer(500,434));
  stage.scale.x=.3;hooks.call("canvasPan");
  assert.equal(gizmo.tier,"T1");
  assert.equal(straight.destroyed,false);
  straight.fire("pointerup",pointer(500,434));
  assert.equal(gizmo.tier,"T3");
  assert.equal(gizmo.handles.length,0);
  assert.deepEqual(gizmo.root.children.filter(child=>child.text).map(child=>child.text),["BA.Gizmo.Pill Straight"]);
  assert.ok(gizmo.root.children.every(child=>child.eventMode==="none"));
  stage.scale.x=.6;hooks.call("canvasPan");
  assert.deepEqual([gizmo.tier,gizmo.handles.length],["T2",1]);
  gizmo.clear();
});

test("a redraw during a drag waits for the release, unless the counter itself changed",()=>{
  const gizmo=layer();
  gizmo.show(plan());
  const row=handle(gizmo,"straight");
  row.fire("pointerdown",pointer(500,400));
  gizmo.show(plan({others:[car(5,6.2)]}));
  assert.equal(row.destroyed,false);
  assert.equal(gizmo.tier,"T1");
  row.fire("pointerup",pointer(500,400));
  assert.equal(gizmo.tier,"T3","the counter that came near counts once the handle is let go");
  gizmo.show(plan({tokenUuid:"Token.b"}));
  assert.equal(gizmo.tier,"T1","another counter starts afresh");
  handle(gizmo,"straight").fire("pointerdown",pointer(500,400));
  gizmo.show(plan({tokenUuid:"Token.b",pose:{x:6,y:5,rotation:0}}));
  assert.equal(gizmo.gesture,null);
  gizmo.show(null);
  assert.equal(gizmo.root,null);
});

test("the client setting is on by default and takes the handles away at once when switched off",()=>{
  const saved=new Map();
  registerCanvasGizmoSetting({gameRef:{settings:{register:(id,key,data)=>saved.set(`${id}.${key}`,data)}}});
  const {scope,type,default:value,config,onChange}=saved.get("ballistic-asphalt."+CANVAS_GIZMO_SETTING);
  assert.deepEqual([scope,type,value,config,typeof onChange],["client",Boolean,true,true,"function"]);
  const gizmo=layer();
  gizmo.show(plan());
  setting=false;gizmo.render();
  assert.equal(gizmo.root,null);
  stage.scale.x=.47;setting=true;gizmo.render();
  assert.equal(gizmo.tier,"T2","the tier is worked out afresh");
  gizmo.clear();
});

test("the line to the target and the pivots of a push are passive, near only, and told apart without colour",()=>{
  const gizmo=layer(),sightline={from:{x:5,y:5},to:{x:5,y:2},range:2.5,inArc:true};
  const lines=()=>gizmo.passive.calls.filter(([name])=>name==="moveTo").length,labels=()=>gizmo.root.children.filter(child=>child.text).map(child=>child.text);
  gizmo.show(plan({move:null,sightline}));
  assert.equal(lines(),2,"a halo and a whole line");
  assert.deepEqual(labels(),["BA.Gizmo.Range 2.5"]);
  gizmo.show(plan({move:null,sightline:{...sightline,inArc:false}}));
  assert.ok(lines()>10,"dashed outside every arc");
  const ghosts=[{pivot:"straight",label:"Pushed straight back",selected:false,...car(5,5.5)},{pivot:"frontLeft",label:"Turn",selected:true,...car(5.2,5.4,20)}];
  gizmo.show(plan({move:null,ghosts}));
  assert.deepEqual(labels(),["Pushed straight back","Turn"]);
  assert.equal(new Set(gizmo.passive.calls.filter(([name])=>name==="lineStyle").map(([,width])=>width)).size,4,"the chosen one is drawn heavier");
  assert.equal(gizmo.handles.length,0);
  gizmo.clear();
});

test("a push shows its pivots although the rammer touches the counter; a move beside it still has no handles (#980)",()=>{
  const gizmo=layer(),rammer=car(5,4),ghosts=[{pivot:"straight",label:"Pushed straight back",selected:false,...car(5,5.5)},{pivot:"frontLeft",label:"Turn",selected:true,...car(5.2,5.4,20)}];
  const labels=()=>gizmo.root.children.filter(child=>child.text).map(child=>child.text),outlines=()=>gizmo.passive.calls.filter(([name])=>name==="drawPolygon").length;
  assert.equal(nearestGap(plan({others:[rammer]})),0);
  gizmo.show(plan({others:[rammer]}));
  assert.deepEqual([gizmo.tier,gizmo.handles.length],["T3",0]);
  gizmo.show(plan({move:null,ghosts,others:[rammer]}));
  assert.deepEqual([gizmo.tier,labels(),outlines()],["T1",["Pushed straight back","Turn"],4]);
  stage.scale.x=.4;gizmo.render();
  assert.deepEqual([gizmo.tier,labels(),outlines()],["T3",[],0],"far out, the zoom still hides them");
  stage.scale.x=1;gizmo.render();
  assert.equal(gizmo.tier,"T1");
  gizmo.show(plan({others:[rammer]}));
  assert.deepEqual([gizmo.tier,gizmo.handles.length],["T3",0]);
  gizmo.clear();
});

test("a plan is made only for an open tray that has something to show on the map",()=>{
  const slots=[{id:"straight",label:"Straight",selected:true,available:true},{id:"bend",label:"Bend",available:false}];
  const context=(tray,extra={})=>({active:true,showTraySection:true,tray:{move:{slots,distance:1,angle:15,drift:.25,skid:0,allowsAttachedSkid:false,skidOptions:[{value:.25}]},...tray},...extra});
  const sightline={from:{x:5,y:5},to:{x:5,y:2},range:null,inArc:null};
  const input={scene:{id:"scene"},state:{active:true,turn:1,phase:1},actor:{type:"vehicle",system:{speed:0,design:{body:"midsize"},turnState:{}}},
    actingToken:{uuid:"Token.a",scale:100,...car(5,5)},gizmo:{others:[car(5,9)],sightline},pushGhosts:[{pivot:"straight",selected:true,...car(5,6)}]};
  const moving=canvasGizmoPlan({context:context({isMove:true}),input});
  assert.deepEqual([moving.move.straight,moving.move.bend,moving.move.skids,moving.sightline,moving.ghosts],[true,false,[],null,[]]);
  assert.equal(moving.others.length,1);
  assert.deepEqual(canvasGizmoPlan({context:context({isMove:true}),input:{...input,gizmo:null}}).others,[],"a counter whose surroundings are unknown");
  assert.deepEqual(canvasGizmoPlan({context:context({isFire:true}),input}).sightline,sightline);
  const pushed=canvasGizmoPlan({context:context({isCollision:true}),input});
  assert.deepEqual([pushed.move,pushed.sightline,pushed.ghosts[0].label],[null,null,"Pushed straight back"]);
  for(const [tray,extra,change] of [[{isSpeed:true}],[{isMove:true},{showTraySection:false}],[{isMove:true},{hidden:true}],[{isMove:true},{active:false}],
    [{isMove:true},{},{actingToken:null}],[{isMove:true},{},{actor:{type:"driver",system:{}}}]])
    assert.equal(canvasGizmoPlan({context:context(tray,extra),input:{...input,...change}}),null);
});
