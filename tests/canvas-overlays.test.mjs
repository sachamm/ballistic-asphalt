// SPDX-License-Identifier: GPL-3.0-only
// The client-side canvas overlays share one contract (issue #818; docs/planning/ui-ux-plan.md, 5.3): no pointer
// events, one graphic per overlay kind, requests kept per sheet, and destruction with children on every teardown.
import {test,beforeEach,afterEach} from "node:test";
import assert from "node:assert/strict";
import {movementOverlayShapes,movementOverlayLabel,showMovementOverlay,clearMovementOverlay} from "../module/sheets/movement-overlay.mjs";
import {movementPreviewText} from "../module/sheets/movement-preview.mjs";
import {showCollisionOverlay,clearCollisionOverlay,collisionOverlayWanted,syncCollisionOverlay,teardownCollisionOverlay,refreshCollisionOverlay} from "../module/sheets/collision-overlay.mjs";
import {firingArcPlan,showFiringArcOverlay,clearFiringArcOverlay,watchFiringArcOverlay,FIRING_ARC_PILL,FIRING_ARC_NOTE,FIRING_ARC_REACH,FIRING_ARC_REFRESH_EVENTS,FIRING_ARC_TEARDOWN_EVENTS} from "../module/sheets/firing-arc-overlay.mjs";
import {WEAPON_CONCEALMENT_NOTICE} from "../module/sheets/weapon-concealment.mjs";
import {FACE_STROKES} from "../module/rules/collision-preview.mjs";
import {counterCorners} from "../module/rules/geometry.mjs";
import {counterSize,vehicleArc} from "../module/rules/vehicles.mjs";
import {createTripMass} from "../module/rules/trip-mass.mjs";
import {previewMove,viewerMovePreview,clearPreview,drawVehicleMovePreview,movementPreviewFeedback,phaseKey,encounter} from "../module/services/gameplay.mjs";
import {resetGameplay,driver,vehicle,token,command,scene,gm,owner,roadDrawing,RegionDocument,Collection} from "./support/gameplay-fixture.mjs";

// A stand-in for the PIXI calls the overlays make, recording what was drawn.
let drawn,controls;
function pixi() {
  drawn=[];controls={children:[],addChild(child){child.parent=controls;controls.children.push(child);}};
  class Graphics {
    constructor(){this.destroyed=false;this.children=[];this.calls=[];drawn.push(this);}
    lineStyle(...args){this.calls.push(["lineStyle",...args]);}
    beginFill(...args){this.calls.push(["beginFill",...args]);}
    endFill(){this.calls.push(["endFill"]);}
    drawPolygon(points){this.calls.push(["drawPolygon",[...points]]);}
    drawCircle(...args){this.calls.push(["drawCircle",...args]);}
    moveTo(...args){this.calls.push(["moveTo",...args]);}
    lineTo(...args){this.calls.push(["lineTo",...args]);}
    addChild(child){this.children.push(child);}
    destroy(options){this.destroyed=true;this.destroyOptions=options;const at=controls.children.indexOf(this);if(at>=0)controls.children.splice(at,1);}
  }
  class Text {constructor(text,style){this.text=text;this.style=style;this.position={set:(x,y)=>{this.at=[x,y];}};}}
  globalThis.PIXI={Graphics,Text};
  globalThis.canvas={ready:true,scene:{id:"scene"},controls};
}
const polygons=graphic=>graphic.calls.filter(call=>call[0]==="drawPolygon").map(call=>call[1]);
const previous={};
beforeEach(()=>{Object.assign(previous,{PIXI:globalThis.PIXI,canvas:globalThis.canvas,game:globalThis.game});resetGameplay();pixi();canvas.scene=scene;});
afterEach(()=>{clearMovementOverlay();clearCollisionOverlay();clearFiringArcOverlay();globalThis.PIXI=previous.PIXI;globalThis.canvas=previous.canvas;});

const straight=Array.from({length:21},(_,index)=>({x:2,y:5-index*0.05,rotation:0}));
const spec=(extra={})=>({sceneId:"scene",scale:100,length:1,width:0.5,pose:{x:2,y:4,rotation:0},path:straight,hazards:[],label:'D2 · 1.0"/1.0"',...extra});

test("the movement preview is a dashed path over a halo, the counter's outline, a nose chevron and a pin per hazard",()=>{
  const shapes=movementOverlayShapes(spec({hazards:[{x:2,y:4.5},{x:3,y:3}]})),roles=shapes.map(shape=>shape.role);
  // 100 pixels of path: a 12-pixel dash every 20 pixels, each halo drawn before every dash.
  assert.deepEqual(roles,[...Array(5).fill("path-halo"),...Array(5).fill("path"),"footprint-halo","footprint","nose","pin-halo","pin","pin-halo","pin"]);
  for(const shape of shapes.filter(shape=>shape.role==="path-halo"))assert.deepEqual([shape.stroke,shape.fill],[null,{color:0x101824,alpha:0.85}]);
  for(const shape of shapes.filter(shape=>shape.role==="path"))assert.deepEqual([shape.stroke,shape.fill],[null,{color:0xf0ac52,alpha:1}]);
  // The first dash runs up the path from its start, 12 pixels long and 3 wide, inside its 7-pixel halo.
  const xs=points=>points.filter((_,index)=>index%2===0),ys=points=>points.filter((_,index)=>index%2===1),box=points=>[Math.min(...xs(points)),Math.max(...xs(points)),Math.min(...ys(points)),Math.max(...ys(points))].map(value=>Math.round(value*1000)/1000);
  assert.deepEqual(box(shapes.find(shape=>shape.role==="path").points),[198.5,201.5,488,500]);
  assert.deepEqual(box(shapes.find(shape=>shape.role==="path-halo").points),[196.5,203.5,488,500]);
  // The outline is the counter at the end of the move, in pixels; the chevron lies inside it with its tip on the front edge.
  const outline=counterCorners({x:2,y:4,rotation:0},1,0.5).flatMap(point=>[point.x*100,point.y*100]),footprint=shapes.find(shape=>shape.role==="footprint");
  assert.deepEqual(footprint.points,outline);assert.deepEqual(footprint.stroke,{width:3,color:0xf0ac52,alpha:0.95});assert.deepEqual(footprint.fill,{color:0xf0ac52,alpha:0.15});
  assert.deepEqual(shapes.find(shape=>shape.role==="footprint-halo").stroke.color,0x101824);
  const nose=shapes.find(shape=>shape.role==="nose"),[left,right,top,bottom]=box(outline),[noseLeft,noseRight,noseTop,noseBottom]=box(nose.points);
  assert.equal(noseTop,top);assert.ok(noseLeft>left&&noseRight<right&&noseBottom<bottom);assert.deepEqual(nose.points.slice(0,2).map(Math.round),[200,350]);
  // A pin is a hollow diamond on the hazard.
  const pins=shapes.filter(shape=>shape.role==="pin");
  assert.deepEqual(pins.map(pin=>pin.points),[[200,440,210,450,200,460,190,450],[300,290,310,300,300,310,290,300]]);
  for(const pin of [...pins,...shapes.filter(shape=>shape.role==="pin-halo")])assert.equal(pin.fill,null);
});

test("a move with no travel draws no path, a hazard without a position no pin, and a bad pose is refused",()=>{
  // A turn on the spot before the travel does not pinch the first dash: it is as wide at its start as anywhere.
  const turned=movementOverlayShapes(spec({path:[{x:2,y:5,rotation:90},...straight]})).find(shape=>shape.role==="path").points;
  assert.deepEqual([turned[0],turned[1],turned.at(-2),turned.at(-1)].map(value=>Math.round(value*10)/10),[201.5,500,198.5,500]);
  for(const path of [[],[{x:2,y:4,rotation:0}],[{x:2,y:4,rotation:0},{x:2,y:4,rotation:90}]])assert.deepEqual(movementOverlayShapes(spec({path})).map(shape=>shape.role),["footprint-halo","footprint","nose"]);
  assert.deepEqual(movementOverlayShapes(spec({path:[],hazards:[{x:NaN,y:1},null,{name:"no position"}]})).map(shape=>shape.role),["footprint-halo","footprint","nose"]);
  // A path that bends is followed: every dash stays on it.
  const bend=[...straight,...Array.from({length:20},(_,index)=>({x:2+(index+1)*0.05,y:4,rotation:90}))];
  for(const shape of movementOverlayShapes(spec({path:bend})).filter(shape=>shape.role==="path"))for(let index=0;index<shape.points.length;index+=2) {
    const [x,y]=[shape.points[index],shape.points[index+1]];assert.ok(Math.abs(x-200)<=1.5+1e-9&&y>=400-1.5-1e-9&&y<=500+1e-9||Math.abs(y-400)<=1.5+1e-9&&x>=200-1.5-1e-9&&x<=300+1e-9,`${x}, ${y} lies on the path`);
  }
  for(const bad of [{scale:NaN},{length:Infinity},{pose:{x:1,y:1}},{pose:null}])assert.throws(()=>movementOverlayShapes(spec(bad)),/finite pose/);
  assert.equal(movementOverlayLabel({difficulty:2,spent:1,allowance:1}),'D2 · 1.0"/1.0"');
  assert.equal(movementOverlayLabel({difficulty:0.5,spent:1.25,allowance:2}),'D0.5 · 1.3"/2.0"');
  for(const missing of [{},{difficulty:2,spent:1},undefined])assert.equal(movementOverlayLabel(missing),"");
});

test("the movement overlay is one inert graphic, keyed by sheet, published as the preview and destroyed with its children",()=>{
  game.ballisticAsphalt={};
  assert.equal(showMovementOverlay(spec(),{origin:"sheet-a"}),true);
  const [first]=drawn;
  assert.equal(first.eventMode,"none");assert.deepEqual(controls.children,[first]);assert.equal(game.ballisticAsphalt.preview,first);
  // The pill is a child of the graphic, beside the outline, and takes no pointer events either.
  assert.equal(first.children.length,1);assert.equal(first.children[0].text,'D2 · 1.0"/1.0"');assert.equal(first.children[0].eventMode,"none");assert.deepEqual(first.children[0].at,[233,458]);
  assert.equal(polygons(first).length,movementOverlayShapes(spec()).length);
  // The same request again keeps the graphic; a changed one replaces it.
  assert.equal(showMovementOverlay(spec(),{origin:"sheet-a"}),true);assert.equal(drawn.length,1);
  showMovementOverlay(spec({hazards:[{x:2,y:4.5}]}),{origin:"sheet-a"});
  assert.equal(drawn.length,2);assert.equal(first.destroyed,true);assert.deepEqual(first.destroyOptions,{children:true});assert.deepEqual(controls.children,[drawn[1]]);
  // Another sheet's request is the newest and is the one shown; there is still only one graphic.
  assert.equal(showMovementOverlay(spec({pose:{x:3,y:4,rotation:0}}),{origin:"sheet-b"}),true);
  assert.equal(drawn.length,3);assert.equal(controls.children.length,1);assert.equal(game.ballisticAsphalt.preview,drawn[2]);
  // Withdrawing a sheet that is not shown changes nothing; withdrawing the shown one brings the other back.
  assert.equal(clearMovementOverlay({origin:"sheet-c"}),false);assert.equal(drawn[2].destroyed,false);
  assert.equal(clearMovementOverlay({origin:"sheet-b"}),true);assert.deepEqual(drawn[2].destroyOptions,{children:true});
  assert.equal(drawn.length,4);assert.equal(game.ballisticAsphalt.preview,drawn[3]);
  assert.equal(clearMovementOverlay(),true);assert.equal(drawn[3].destroyed,true);assert.equal(controls.children.length,0);assert.equal(game.ballisticAsphalt.preview,null);
  assert.equal(clearMovementOverlay(),false);
});

test("the movement overlay follows the canvas: another scene or a torn-down canvas shows nothing, and a destroyed graphic is not destroyed twice",()=>{
  game.ballisticAsphalt={};
  assert.equal(showMovementOverlay(spec({sceneId:"elsewhere"}),{origin:"sheet-a"}),false);assert.equal(drawn.length,0);
  canvas.ready=false;assert.equal(showMovementOverlay(spec(),{origin:"sheet-a"}),false);assert.equal(drawn.length,0);canvas.ready=true;
  assert.equal(showMovementOverlay(spec(),{origin:"sheet-a"}),true);
  // A canvas teardown destroys the layer's children itself.
  drawn[0].destroy("teardown");
  assert.equal(clearMovementOverlay(),true);assert.equal(drawn[0].destroyOptions,"teardown");assert.equal(game.ballisticAsphalt.preview,null);
  // A graphic published by anything else is cleared once with the rest.
  let strays=0;game.ballisticAsphalt.preview={destroy:options=>{strays++;assert.deepEqual(options,{children:true});}};
  assert.equal(clearMovementOverlay(),true);assert.equal(strays,1);assert.equal(game.ballisticAsphalt.preview,null);
  // A canvas with no text support still gets the shapes.
  delete PIXI.Text;showMovementOverlay(spec(),{origin:"sheet-a"});assert.equal(drawn.at(-1).children.length,0);assert.ok(polygons(drawn.at(-1)).length>3);
});

async function meeting() {
  const pilot=driver("Pilot"),walker=driver("Walker"),lurker=driver("Lurker"),car=vehicle("Car",pilot);
  for(const person of [walker,lurker]){person.system.pedestrian={pace:"stationary"};person.system.health={value:30,max:30};}
  car.system.speed=60;game.actors.push(pilot,walker,lurker,car);
  const source=token(car,200,500,0),seen=token(walker,2.375*100-12.5,4.375*100-12.5,0),unseen=token(lurker,2.125*100-12.5,4.375*100-12.5,0);
  for(const person of [seen,unseen]){person.width=0.25;person.height=0.25;}
  unseen.hidden=true;
  await command("start");
  return {car,source,seen,payload:{kind:"straight",distance:1,phase:phaseKey(encounter()),tokenUuid:source.uuid}};
}
const field=(kind,at,hidden)=>roadDrawing({x:at.x*100-25,y:at.y*100-25,rotation:0,hidden,shape:{width:50,height:50},flags:{"ballistic-asphalt":{hazard:{kind,created:1,checked:[]}}}});

test("a move preview marks and names only the hazards its user may see, the same on the canvas and in the readout",async()=>{
  const f=await meeting();game.ballisticAsphalt={};
  const end=await previewMove(f.car,f.payload,owner,{origin:"sheet-a"});
  field("spikes",{x:end.x,y:end.y},false);field("oil",{x:end.x,y:end.y},true);
  const views={};
  for(const user of [owner,gm]) {
    await previewMove(f.car,f.payload,user,{origin:"sheet-a"});
    const feedback=movementPreviewFeedback(f.car.uuid,{origin:"sheet-a"}),graphic=game.ballisticAsphalt.preview;
    // Four-cornered polygons: the outline twice (halo and line), the chevron, and two per pin.
    views[user.id]={feedback,text:movementPreviewText(feedback),pins:polygons(graphic).filter(points=>points.length===8).length-3};
    assert.equal(graphic.eventMode,"none");assert.deepEqual(controls.children,[graphic]);
    assert.equal(graphic.children[0].text,movementOverlayLabel({difficulty:feedback.difficulty,spent:feedback.spent,allowance:feedback.allowance}));
    assert.ok(Object.isFrozen(feedback.hazards)&&feedback.hazards.every(Object.isFrozen));
  }
  // The owner: the walker in plain view and the spikes. Nothing of the hidden counter or the hidden field, in any form.
  assert.deepEqual(views.owner.feedback.hazards.map(({kind,name})=>[kind,name]),[["pedestrian","Walker"],["field","tire spikes"]]);
  assert.deepEqual(views.owner.feedback.pedestrians,["Walker"]);
  assert.doesNotMatch(JSON.stringify(views.owner.feedback)+views.owner.text,/Lurker|oil/);
  assert.equal(views.owner.pins,4);
  // The GM sees all four, each pinned.
  assert.deepEqual(views.gm.feedback.hazards.map(({kind,name})=>[kind,name]),[["pedestrian","Walker"],["pedestrian","Lurker"],["field","tire spikes"],["field","oil"]]);
  assert.equal(views.gm.pins,8);
  // The readout repeats every pin, by name and position, and nothing else.
  for(const view of Object.values(views)) {
    assert.match(view.text,/This path hits .*, on foot\./);assert.match(view.text,/No movement committed\.$/);
    const marked=view.text.match(/ Marked on the canvas: (.*?)\. No movement committed\.$/)[1].split("; ");
    assert.deepEqual(marked,view.feedback.hazards.map(hazard=>`${hazard.name} at X ${Number(hazard.x.toFixed(3))}, Y ${Number(hazard.y.toFixed(3))}`));
  }
  assert.match(views.owner.text,/ This path crosses tire spikes\. Marked/);assert.match(views.gm.text,/ This path crosses tire spikes, oil\. Marked/);
  // Clearing the preview removes the graphic and the published reference.
  const last=game.ballisticAsphalt.preview;clearPreview();
  assert.equal(last.destroyed,true);assert.deepEqual(last.destroyOptions,{children:true});assert.equal(game.ballisticAsphalt.preview,null);assert.equal(controls.children.length,0);
});

test("a path that crosses nothing reads as before, and the wrapper still draws a prepared move on its own scene only",async()=>{
  assert.equal(movementPreviewText({status:"ready",pose:{x:2,y:4,rotation:0},difficulty:0,spent:1,allowance:1}),"Preview available. Center X 2, Y 4 inches; facing 0 degrees. Difficulty D0. Phase movement used if committed: 1 of 1 inches. No movement committed.");
  assert.equal(movementPreviewText({status:"ready",pose:{x:2,y:4,rotation:0},difficulty:0,spent:1,allowance:1,pedestrians:[],hazards:[{kind:"field",name:"mines",x:2,y:3.5}]}),
    "Preview available. Center X 2, Y 4 inches; facing 0 degrees. Difficulty D0. Phase movement used if committed: 1 of 1 inches. This path crosses mines. Marked on the canvas: mines at X 2, Y 3.5. No movement committed.");
  game.ballisticAsphalt={};
  const prepared={token:{parent:{id:scene.id}},geometry:{scale:100,length:1,width:0.5},preview:{x:2,y:4,rotation:0},path:straight,difficulty:1,spent:{spent:1,allowance:2}};
  assert.equal(drawVehicleMovePreview(prepared),prepared.preview);
  assert.equal(game.ballisticAsphalt.preview,drawn[0]);assert.equal(drawn[0].children[0].text,'D1 · 1.0"/2.0"');
  // The older call, with only the token, geometry and result, still draws the outline.
  clearPreview();assert.equal(drawVehicleMovePreview({token:prepared.token,geometry:prepared.geometry,preview:prepared.preview}),prepared.preview);
  assert.equal(polygons(drawn.at(-1)).length,3);assert.equal(drawn.at(-1).children.length,0);
  clearPreview();const before=drawn.length;
  assert.throws(()=>drawVehicleMovePreview({...prepared,token:{parent:{id:"elsewhere"}}}),/View the token's scene/);assert.equal(drawn.length,before);
});

const collision=()=>({sceneId:scene.id,label:"t-bone",contact:{x:120,y:80},faces:[{vehicle:"A",closed:false,points:[{x:100,y:60},{x:140,y:60}]},{vehicle:"B",closed:false,points:[{x:110,y:70},{x:130,y:70}]}]});

test("the collision overlay keeps its face strokes and contact dot, takes no pointer events and is torn down with its label",()=>{
  assert.equal(showCollisionOverlay(collision(),{origin:"sheet-a"}),true);
  const [graphic]=drawn;
  assert.equal(graphic.eventMode,"none");assert.equal(graphic.children.length,1);assert.equal(graphic.children[0].eventMode,"none");assert.equal(graphic.children[0].text,"t-bone");
  // A's wide face under B's narrow one, then the contact dot and nothing around it.
  assert.deepEqual(graphic.calls.filter(call=>call[0]==="lineStyle"),[["lineStyle",FACE_STROKES.A,0xf0ac52,1],["lineStyle",FACE_STROKES.B,0x52b4f0,1],["lineStyle",2,0xffffff,1]]);
  assert.deepEqual(graphic.calls.filter(call=>call[0]==="drawCircle"),[["drawCircle",120,80,7]]);
  assert.equal(graphic.calls.filter(call=>call[0]==="drawPolygon").length,0);
  // A canvas teardown removes the graphic and keeps the request; the next canvas shows it again.
  assert.equal(teardownCollisionOverlay(),true);assert.equal(graphic.destroyed,true);assert.deepEqual(graphic.destroyOptions,{children:true});assert.equal(teardownCollisionOverlay(),false);
  assert.equal(refreshCollisionOverlay(),true);assert.equal(drawn.length,2);assert.deepEqual(controls.children,[drawn[1]]);
  canvas.scene={id:"elsewhere"};assert.equal(refreshCollisionOverlay(),false);assert.equal(drawn[1].destroyed,true);canvas.scene=scene;
  assert.equal(clearCollisionOverlay(),true);assert.equal(refreshCollisionOverlay(),false);
  // A request made without naming a sheet is refreshed like any other.
  showCollisionOverlay(collision());assert.equal(teardownCollisionOverlay(),true);assert.equal(refreshCollisionOverlay(),true);assert.equal(controls.children.length,1);
});

test("a sheet's collision preview is on the canvas only on its GM tab, with its section shown and open",()=>{
  assert.equal(collisionOverlayWanted({activeTab:"gm",hidden:false,open:true}),true);
  for(const view of [{activeTab:"cockpit",hidden:false,open:true},{activeTab:"gm",hidden:true,open:true},{activeTab:"gm",hidden:false,open:false},{activeTab:"gm"},{},undefined])assert.equal(collisionOverlayWanted(view),false);
  const view={origin:"sheet-a",activeTab:"gm",hidden:false,open:true};
  assert.equal(syncCollisionOverlay(collision(),view),true);assert.equal(controls.children.length,1);
  // Switching tabs withdraws the request: a later hook on the other tab draws nothing, and nothing comes back by itself.
  assert.equal(syncCollisionOverlay(collision(),{...view,activeTab:"cockpit"}),false);assert.equal(drawn[0].destroyed,true);assert.deepEqual(drawn[0].destroyOptions,{children:true});assert.equal(controls.children.length,0);
  assert.equal(refreshCollisionOverlay(),false);assert.equal(drawn.length,1);
  assert.equal(syncCollisionOverlay(collision(),view),true);assert.equal(drawn.length,2);
  for(const closed of [{hidden:true},{open:false}]){assert.equal(syncCollisionOverlay(collision(),{...view,...closed}),false);assert.equal(controls.children.length,0);assert.equal(syncCollisionOverlay(collision(),view),true);}
  // Another sheet's preview is untouched by this sheet leaving its tab.
  syncCollisionOverlay({...collision(),label:"theirs"},{...view,origin:"sheet-b"});
  assert.equal(syncCollisionOverlay(collision(),{...view,activeTab:"designer"}),false);assert.equal(controls.children.length,1);assert.equal(controls.children[0].children[0].text,"theirs");
});

const stranger={id:"stranger",isGM:false};
function armed(design,system={},{items=[],extra={},speed=20}={}) {
  const size=counterSize(design.body),actor={type:"vehicle",system:{design,speed,...extra},items:{contents:items},testUserPermission:(user,level)=>user===owner&&level==="OWNER"};
  const weapon={type:"weapon",name:"Test gun",parent:actor,system:{kind:"projectile",mount:"front",location:"equipment",maxRange:1000,...system}};
  const counter={sceneId:scene.id,scale:100,pose:{x:10,y:10,rotation:0},length:size.height,width:size.width};
  return {actor,weapon,counter,plan:(user=owner,changes={})=>firingArcPlan({actor,weapon,user,counter,...changes})};
}
const covers=text=>text.match(/the arc covers (.*?)\. (?:No blocked end|Blocked)/)[1];

test("only the vehicle's owner or the GM gets a firing arc; anyone else gets the sheet's notice and nothing about the weapon",()=>{
  const f=armed({body:"midsize"},{mount:"turret",name:"Secret"});f.weapon.name="Hidden laser";
  for(const user of [stranger,null,undefined,{}]) {
    const plan=firingArcPlan({actor:f.actor,weapon:f.weapon,user,counter:f.counter});
    assert.deepEqual(plan,{ready:false,text:WEAPON_CONCEALMENT_NOTICE,overlay:null});assert.doesNotMatch(JSON.stringify(plan),/laser|turret|Test gun/i);
    assert.equal(showFiringArcOverlay(plan,{origin:"sheet-a"}),false);assert.equal(drawn.length,0);
  }
  // The gate is read before the weapon is: a refused viewer's call never touches it.
  const sealed=new Proxy({},{get(){throw new Error("the weapon was read for a viewer who may not inspect it");}});
  assert.deepEqual(firingArcPlan({actor:f.actor,weapon:sealed,user:stranger,counter:f.counter}),{ready:false,text:WEAPON_CONCEALMENT_NOTICE,overlay:null});
  for(const user of [owner,gm])assert.equal(f.plan(user).ready,true);
  // Only a vehicle has mounts; a person's record gets no plan either.
  assert.equal(firingArcPlan({actor:{type:"driver",system:{}},weapon:f.weapon,user:gm,counter:f.counter}).ready,false);
  // A plan that was replaced by a refusal leaves nothing on the canvas.
  assert.equal(showFiringArcOverlay(f.plan(owner),{origin:"sheet-a"}),true);assert.equal(controls.children.length,1);
  assert.equal(showFiringArcOverlay(f.plan(stranger),{origin:"sheet-a"}),false);assert.equal(controls.children.length,0);assert.deepEqual(drawn[0].destroyOptions,{children:true});
});

test("the firing arc is the rules' own answer for every kind of mount, and the readout says what is drawn",()=>{
  // The four faces of a standard 1"x0.5" car counter follow its opposite-corner diagonals (±26.565° front/rear, ±63.435° sides; issue #839).
  for(const [mount,range] of [["front","53.1° (333.4° to 26.6° clockwise from the nose)"],["right","126.9° (26.6° to 153.4° clockwise from the nose)"],["rear","53.1° (153.4° to 206.6° clockwise from the nose)"],["left","126.9° (206.6° to 333.4° clockwise from the nose)"]]) {
    const plan=armed({body:"midsize"},{mount}).plan();
    assert.equal(covers(plan.text),range);assert.equal(plan.overlay.arcs.length,1);assert.match(plan.text,new RegExp(`^${FIRING_ARC_NOTE} Test gun, ${mount}: at 12 in\\.`));
  }
  // A turret all around; a sponson and a pintle through a half circle; a trike's side gun through its side and the front.
  assert.equal(covers(armed({body:"midsize"},{mount:"turret"}).plan().text),"all around");
  assert.equal(covers(armed({body:"midsize"},{mount:"left",sponson:true}).plan().text),"180° (180° to 0° clockwise from the nose)");
  assert.match(armed({body:"midsize"},{mount:"left",sponson:true}).plan().text,/Test gun, left sponson:/);
  assert.equal(covers(armed({body:"midsize"},{mount:"rear",pintle:true}).plan().text),"180° (90° to 270° clockwise from the nose)");
  assert.match(armed({body:"midsize"},{mount:"rear",pintle:true}).plan().text,/Test gun, rear pintle:/);
  assert.equal(covers(armed({body:"trike"},{mount:"left"}).plan().text),"180° (206.6° to 26.6° clockwise from the nose)");
  assert.equal(covers(armed({body:"trike"},{mount:"right"}).plan().text),"180° (333.4° to 153.4° clockwise from the nose)");
  // A sidecar's turret fires through the half circle on the sidecar's side; a cycle has no side mounts at all.
  for(const [side,range] of [["right","180° (0° to 180° clockwise from the nose)"],["left","180° (180° to 0° clockwise from the nose)"]]) {
    const plan=armed({body:"cycleHeavy",sidecar:"heavySidecar",sidecarSide:side},{mount:"turret",onSidecar:true},{extra:{sidecar:{attached:true,side}}}).plan();
    assert.equal(covers(plan.text),range);assert.match(plan.text,/Test gun, sidecar turret:/);
  }
  assert.deepEqual(armed({body:"cycleHeavy",sidecar:"heavySidecar"},{mount:"turret",onSidecar:true},{extra:{sidecar:{attached:false}}}).plan(),{ready:false,text:"A detached sidecar's weapons cannot fire.",overlay:null});
  assert.deepEqual(armed({body:"cycleHeavy"},{mount:"left"}).plan(),{ready:false,text:"Test gun, left: this mount has no firing arc to preview.",overlay:null});
  // A long counter's places, and a truck's cab and bed, each through its own arc.
  for(const body of ["bus30","bus40","hoverCargo"])for(const mount of ["front","rear","left","leftBack","right","rightBack"])assert.equal(armed({body},{mount}).plan().ready,true,`${body} ${mount}`);
  for(const mount of ["front","left","right","leftBack","rightBack","rear"])assert.equal(armed({body:"cabOverEngine",bed:"box"},{mount}).plan().ready,true,`truck ${mount}`);
  assert.match(armed({body:"bus30"},{mount:"leftBack"}).plan().text,/Test gun, back left:/);
  // Every drawn outline agrees with the rule it was read from: points just inside it are in arc and points just outside are not.
  for(const [design,system] of [[{body:"midsize"},{mount:"front"}],[{body:"bus40"},{mount:"rightBack"}],[{body:"cabOverEngine",bed:"box"},{mount:"left"}],[{body:"cabOverEngine",bed:"box"},{mount:"rightBack"}],[{body:"trike"},{mount:"left"}],[{body:"hoverCargo"},{mount:"front"}]]) {
    const f=armed(design,system),[outline]=f.plan().overlay.arcs,middle={x:0,y:0};
    for(let index=0;index<outline.length;index+=2){middle.x+=outline[index]*2/outline.length;middle.y+=outline[index+1]*2/outline.length;}
    const test=point=>vehicleArc(f.counter.pose,point,system.mount,design.body);
    assert.equal(test(middle),true,`${design.body} ${system.mount}: the middle of the outline is in arc`);
    let inside=0,outside=0,points=0;
    for(let index=0;index<outline.length;index+=2) {
      const point={x:outline[index],y:outline[index+1]},away=Math.hypot(point.x-middle.x,point.y-middle.y);
      if(away<1e-6)continue;
      points++;
      const step=scale=>({x:middle.x+(point.x-middle.x)*scale,y:middle.y+(point.y-middle.y)*scale});
      if(test(step(1-0.05/away)))inside++;
      if(!test(step(1+0.05/away))||Math.hypot(point.x-f.counter.pose.x,point.y-f.counter.pose.y)>=FIRING_ARC_REACH-0.06)outside++;
    }
    assert.ok(inside>=points*0.97&&outside>=points*0.97,`${design.body} ${system.mount}: ${inside} and ${outside} of ${points} outline points lie on the arc's edge`);
  }
});

test("a turret's blocked end is hatched and named, and the range bands are the attack's own",()=>{
  // A hovercraft with three thrust fans cannot fire a top weapon to the rear (1"x0.5" counter rear arc is 53.1°); with two it can.
  const blocked=armed({body:"hoverStandard",thrustFans:3},{mount:"turret"}).plan(),open=armed({body:"hoverStandard",thrustFans:2},{mount:"turret"}).plan();
  assert.equal(covers(blocked.text),"306.9° (206.6° to 153.4° clockwise from the nose)");
  assert.match(blocked.text,/ Blocked toward the rear \(hatched\): A hovercraft with three or four thrust fans cannot fire top-mounted weapons into its rear arc\. /);
  assert.equal(blocked.overlay.blocked.length,1);assert.ok(blocked.overlay.hatches.length>=9);
  // Every hatch lies in the rear quarter, pointing away from the counter.
  for(const [x1,y1,x2,y2] of blocked.overlay.hatches){assert.ok(y1>=10&&y2>y1,"behind a counter that faces up the page");assert.ok(Math.abs(x2-10)<=y2-10+1e-6);}
  assert.equal(covers(open.text),"all around");assert.match(open.text,/ No blocked end\. /);assert.deepEqual([open.overlay.blocked,open.overlay.hatches],[[],[]]);
  // A truck's cab turret cannot fire back past a tall bed.
  const cab=armed({body:"cabOverEngine",bed:"box"},{mount:"turret"}).plan();
  assert.match(cab.text,/ Blocked toward the cab back \(hatched\): The bed stands in the way: the cab's turret cannot fire to the back\. /);assert.equal(cab.overlay.blocked.length,1);
  assert.match(armed({body:"cabOverEngine",bed:"open"},{mount:"turret"}).plan().text,/ No blocked end\. /);
  // Range: +4 under an inch, then -1 for each four inches, out to the picture's edge or the weapon's own range.
  assert.match(open.text,/ Range changes to hit: 0 to 1 in\. \+4; 1 to 4 in\. 0; 4 to 8 in\. -1; 8 to 12 in\. -2\.$/);
  assert.equal(open.overlay.bands.length,3);
  const short=armed({body:"midsize"},{mount:"front",maxRange:6}).plan();
  assert.match(short.text,/at 6 in\. the arc covers 53\.1°/);assert.match(short.text,/ Range changes to hit: 0 to 1 in\. \+4; 1 to 4 in\. 0; 4 to 6 in\. -1\. Maximum range 6 in\.$/);
  assert.equal(short.overlay.bands.length,2);
  // A band ring lies on its radius, across the arc only (53 integer-degree rays from -26° to +26°).
  for(const [index,radius] of [[0,1],[1,4]])for(let at=0;at<short.overlay.bands[index].length;at+=2)assert.ok(Math.abs(Math.hypot(short.overlay.bands[index][at]-10,short.overlay.bands[index][at+1]-10)-radius)<1e-9);
  assert.equal(short.overlay.bands[1].length/2,53);
});

test("a corner mount previews its drop zone; other mounts with nothing to show say so",()=>{
  const moving=armed({body:"midsize"},{mount:"rearLeft",kind:"mine"}).plan();
  assert.equal(moving.text,`${FIRING_ARC_NOTE} Test gun, rear left corner: its drop zone is 0.5 by 0.5 in., centred at X 9.5, Y 10.75 inches, at the current speed of 20 mph.`);
  assert.deepEqual(moving.overlay.zone,[9.75,10.5,9.25,10.5,9.25,11,9.75,11]);assert.deepEqual([moving.overlay.arcs,moving.overlay.bands,moving.overlay.blocked],[[],[],[]]);
  // The zone follows the vehicle's speed, as the drop itself does.
  assert.notDeepEqual(armed({body:"midsize"},{mount:"frontRight",kind:"oil"},{speed:0}).plan().overlay.zone,armed({body:"midsize"},{mount:"frontRight",kind:"oil"},{speed:20}).plan().overlay.zone);
  assert.match(armed({body:"midsize"},{mount:"frontRight",kind:"oil",heavyField:true}).plan().text,/its drop zone is 2 by 1 in\./);
  assert.deepEqual(armed({body:"midsize"},{mount:"rear",kind:"mine"}).plan(),{ready:false,text:"A dropped weapon lays its field beside the vehicle and has no firing arc; only a corner mount's drop zone is previewed.",overlay:null});
  assert.equal(armed({body:"midsize"},{mount:"frontLeft"}).plan().ready,false);
  // A gas streamer on a corner is aimed through the quarter outward from that corner, whatever it is loaded with.
  for(const kind of ["projectile","smoke"]) {
    const streamer=armed({body:"midsize"},{mount:"frontRight",kind,lineKind:"smoke",smokeLine:5}).plan();
    assert.equal(streamer.ready,true);assert.equal(streamer.overlay.zone,null);assert.equal(streamer.overlay.arcs.length,1);
    assert.match(streamer.text,/Test gun, front right corner: at 12 in\. the arc covers /);
    // Far from the counter the quarter runs from straight ahead to straight out to the right.
    const [,from,to]=streamer.text.match(/\((\S+)° to (\S+)° clockwise/).map(Number);assert.ok(from>=0&&from<3&&to>87&&to<=90,`${from} to ${to}`);
  }
  assert.deepEqual(armed({body:"midsize"},{mount:"front",location:"cargo"}).plan(),{ready:false,text:"A weapon carried as cargo has no firing arc.",overlay:null});
  assert.equal(armed({body:"midsize"},{mount:"top"}).plan().text,"Test gun, top: this mount has no firing arc to preview.");
  // Without a weapon of this vehicle's, or its counter on the viewed scene, there is nothing to draw.
  const f=armed({body:"midsize"});
  for(const weapon of [null,{type:"component",system:{}},{...f.weapon,parent:{}}])assert.equal(firingArcPlan({actor:f.actor,weapon,user:gm,counter:f.counter}).text,"Choose one of this vehicle's weapons to preview its firing arc.");
  for(const counter of [null,{...f.counter,sceneId:""},{...f.counter,scale:NaN},{...f.counter,pose:{x:1,y:1}}])assert.equal(f.plan(gm,{counter}).text,"Choose this vehicle's counter on the viewed scene to preview a firing arc.");
});

test("the firing arc overlay is one inert graphic with its preview-only pill, refreshed and torn down through its hooks",()=>{
  const f=armed({body:"hoverStandard",thrustFans:3},{mount:"turret"}),plan=f.plan();
  assert.equal(showFiringArcOverlay(plan,{origin:"sheet-a"}),true);
  const [graphic]=drawn;
  assert.equal(graphic.eventMode,"none");assert.deepEqual(controls.children,[graphic]);
  assert.equal(graphic.children.length,1);assert.equal(graphic.children[0].text,FIRING_ARC_PILL);assert.equal(FIRING_ARC_PILL,"PREVIEW ONLY");assert.equal(graphic.children[0].eventMode,"none");
  // The arc and the blind spot are each drawn over a halo, in pixels.
  assert.deepEqual(polygons(graphic)[0],plan.overlay.arcs[0].map(value=>value*100));
  assert.equal(polygons(graphic).length,plan.overlay.arcs.length*2+plan.overlay.blocked.length*2);
  assert.equal(graphic.calls.filter(call=>call[0]==="moveTo").length,plan.overlay.bands.length+plan.overlay.hatches.length*2);
  // Unchanged, it is kept; another sheet's is the newest; withdrawing that brings this one back; nothing survives a clear.
  assert.equal(showFiringArcOverlay(f.plan(),{origin:"sheet-a"}),true);assert.equal(drawn.length,1);
  assert.equal(showFiringArcOverlay(armed({body:"midsize"}).plan(),{origin:"sheet-b"}),true);assert.equal(drawn.length,2);assert.deepEqual(graphic.destroyOptions,{children:true});assert.equal(controls.children.length,1);
  assert.equal(clearFiringArcOverlay({origin:"sheet-b"}),true);assert.equal(drawn.length,3);assert.equal(clearFiringArcOverlay({origin:"sheet-b"}),false);
  canvas.scene={id:"elsewhere"};assert.equal(showFiringArcOverlay(f.plan(),{origin:"sheet-a"}),false);assert.equal(controls.children.length,0);canvas.scene=scene;
  drawn.at(-1).destroyOptions="already";assert.equal(clearFiringArcOverlay(),true);assert.equal(drawn.at(-1).destroyOptions,"already");assert.equal(clearFiringArcOverlay(),false);

  // Watching: every refresh event plans again; a canvas teardown withdraws; stopping removes every listener and the preview.
  const listeners=new Map();let next=0,refreshed=0;
  const hooks={on(event,fn){const id=++next;listeners.set(id,{event,fn});return id;},off(event,id){assert.equal(listeners.get(id)?.event,event);listeners.delete(id);}};
  const refresh=()=>{refreshed++;showFiringArcOverlay(f.plan(),{origin:"sheet-a"});};
  refresh();const stop=watchFiringArcOverlay("sheet-a",refresh,{hooks});
  assert.deepEqual([...listeners.values()].map(entry=>entry.event),[...FIRING_ARC_REFRESH_EVENTS,...FIRING_ARC_TEARDOWN_EVENTS]);
  assert.deepEqual(FIRING_ARC_REFRESH_EVENTS,["updateToken","deleteToken","updateActor","createItem","updateItem","deleteItem","updateSetting","canvasReady"]);assert.deepEqual(FIRING_ARC_TEARDOWN_EVENTS,["canvasTearDown"]);
  const fire=event=>{for(const entry of [...listeners.values()])if(entry.event===event)entry.fn({},{});};
  // The counter turns: the preview is planned again and redrawn.
  const before=drawn.length;f.counter.pose={x:10,y:10,rotation:90};fire("updateToken");
  assert.equal(refreshed,2);assert.equal(drawn.length,before+1);assert.equal(drawn.at(-2).destroyed,true);
  // The vehicle changes hands: the next refresh withdraws it.
  f.actor.testUserPermission=()=>false;fire("updateActor");assert.equal(refreshed,3);assert.equal(controls.children.length,0);
  f.actor.testUserPermission=(user,level)=>user===owner&&level==="OWNER";fire("updateItem");assert.equal(controls.children.length,1);
  fire("canvasTearDown");assert.equal(controls.children.length,0);assert.deepEqual(drawn.at(-1).destroyOptions,{children:true});
  fire("canvasReady");assert.equal(controls.children.length,1);
  stop();assert.equal(listeners.size,0);assert.equal(controls.children.length,0);stop();assert.equal(listeners.size,0);
});

test("a range ring that goes all the way round is closed; one across part of the circle is not",()=>{
  const rings=overlay=>{showFiringArcOverlay({ready:true,overlay},{origin:"rings"});const calls=drawn.at(-1).calls,starts=calls.flatMap((call,index)=>call[0]==="moveTo"?[index]:[]);clearFiringArcOverlay({origin:"rings"});
    return overlay.bands.map((band,index)=>{const last=calls[(starts[index+1]??calls.findIndex((call,at)=>at>starts[index]&&call[0]==="lineStyle"))-1];return last[1]===band[0]*100&&last[2]===band[1]*100;});};
  assert.deepEqual(rings(armed({body:"midsize"},{mount:"turret"}).plan().overlay),[true,true,true]);assert.deepEqual(rings(armed({body:"midsize"},{mount:"front"}).plan().overlay),[false,false,false]);
});

test("the Tactical Bar's preview is planned only from what its user can see, and explains a refusal without naming anyone (#950)",async()=>{
  const f=await meeting();game.ballisticAsphalt={};
  const seen=await viewerMovePreview(f.car,f.payload,owner,{origin:"bar"});
  assert.equal(seen.ok,true);assert.deepEqual(seen.pedestrians,["Walker"]);assert.equal(typeof seen.difficulty,"number");
  assert.equal(controls.children.length,1);
  // Someone outside the player's vision is not hidden, but is not named or marked for them either.
  f.seen.object.isVisible=false;
  const unseen=await viewerMovePreview(f.car,f.payload,owner,{origin:"bar"});
  assert.equal(unseen.ok,true);assert.deepEqual(unseen.pedestrians,[]);assert.ok(unseen.hazards.every(row=>row.kind!=="pedestrian"));
  assert.ok((await viewerMovePreview(f.car,f.payload,gm,{origin:"bar"})).pedestrians.includes("Walker"));
  delete f.seen.object.isVisible;
  // A hidden vehicle in the path stops the GM's preview; a player's neither stops nor hints at it.
  const ghost=vehicle("Ghost",driver("Ghost pilot")),shadow=token(ghost,200,400,0);shadow.hidden=true;game.actors.push(ghost);
  const own=await viewerMovePreview(f.car,f.payload,owner,{origin:"bar"});
  assert.equal(own.ok,true);
  // The planning record stays in the client; nothing the bar can show names anyone hidden.
  assert.doesNotMatch(JSON.stringify({...own,plan:null,snapshot:null}),/Ghost|Lurker/);
  const all=await viewerMovePreview(f.car,f.payload,gm,{origin:"bar"});
  assert.equal(all.ok,false);
  shadow.hidden=false;
  const met=await viewerMovePreview(f.car,f.payload,owner,{origin:"bar"});
  assert.equal(met.ok,false);assert.match(met.publicMessage,/contacts another counter/);assert.doesNotMatch(met.publicMessage,/Ghost/);
  assert.equal(controls.children.length,0,"a refused preview draws nothing");
  assert.equal((await viewerMovePreview(f.car,{...f.payload,phase:"old"},owner)).ok,false);
});

test("a vehicle outside the player's vision neither holds up their preview nor appears in it (#950)",async()=>{
  const pilot=driver("Pilot"),rival=driver("Rival"),car=vehicle("Car",pilot),racer=vehicle("Racer",rival);
  car.system.speed=10;racer.system.speed=60;game.actors.push(pilot,rival,car,racer);
  const source=token(car,200,500,0),far=token(racer,1500,500,0);
  racer.testUserPermission=user=>user.isGM===true;
  await command("start");game.ballisticAsphalt={};
  const payload={kind:"straight",distance:1,phase:phaseKey(encounter()),tokenUuid:source.uuid};
  const seen=await viewerMovePreview(car,payload,owner);
  assert.equal(seen.ok,false,"a faster vehicle in view moves first");assert.doesNotMatch(seen.publicMessage,/Racer/);
  far.object.isVisible=false;
  const unseen=await viewerMovePreview(car,payload,owner);
  assert.equal(unseen.ok,true);assert.doesNotMatch(JSON.stringify(unseen.snapshot),/Racer/);
  assert.equal((await viewerMovePreview(car,payload,gm)).ok,false);
  // The move itself still keeps the order.
  await assert.rejects(command("move",car,payload));
});

test("hidden sand neither trims nor removes a visible field in a player's preview (#950)",async()=>{
  const pilot=driver("Pilot"),car=vehicle("Car",pilot);car.system.speed=10;game.actors.push(pilot,car);
  const source=token(car,200,500,0);await command("start");game.ballisticAsphalt={};
  const payload={kind:"straight",distance:1,phase:phaseKey(encounter()),tokenUuid:source.uuid};
  const oil=result=>({zones:result.snapshot.zones.filter(zone=>zone.kind==="oil"),pins:result.hazards.map(({name})=>name)});
  const first=await viewerMovePreview(car,payload,owner),at={x:first.pose.x,y:first.pose.y};
  field("oil",at,false);
  const before=oil(await viewerMovePreview(car,payload,owner));
  assert.equal(before.zones.length,1);assert.equal(before.zones[0].dry,undefined);assert.deepEqual(before.pins,["oil"]);
  for(const offset of [0.25,0]) {
    field("sand",{x:at.x+offset,y:at.y},true);
    assert.deepEqual(oil(await viewerMovePreview(car,payload,owner)),before,offset?"partly covered":"wholly covered");
  }
  // The GM's preview is planned with it.
  const all=await viewerMovePreview(car,payload,gm);
  assert.deepEqual(oil(all).zones,[]);assert.ok(!oil(all).pins.includes("oil"));
});

test("a player's preview knows no scene edge except one their vehicle is already over (#950)",async()=>{
  const pilot=driver("Pilot"),car=vehicle("Car",pilot);car.system.speed=10;game.actors.push(pilot,car);
  const source=token(car,200,500,0);await command("start");game.ballisticAsphalt={};
  const payload={kind:"straight",distance:1,phase:phaseKey(encounter()),tokenUuid:source.uuid};
  const plain=await viewerMovePreview(car,payload,owner);
  scene.walls=new Collection();
  const edge=(id,y)=>{const data={_id:id,c:[0,y,1000,y],dir:2,levels:[],move:0,sight:0,light:0,sound:0,flags:{"ballistic-asphalt":{edge:1}}};scene.walls.push({id,toObject:()=>structuredClone(data)});};
  edge("ahead",450);edge("under",500);
  const mine=await viewerMovePreview(car,payload,owner);
  assert.equal(mine.snapshot.support,undefined);assert.deepEqual(mine.plan.travel,plain.plan.travel);
  const all=await viewerMovePreview(car,payload,gm);
  assert.deepEqual(all.snapshot.support.edges.map(({id})=>id),["ahead","under"]);
  car.system.turnState={...car.system.turnState,edgeCorner:{scene:scene.id,corner:"front-left",edge:"under"}};
  const over=await viewerMovePreview(car,payload,owner);
  assert.deepEqual(over.snapshot.support.edges.map(({id})=>id),["under"]);
});

test("a preview that would push a vehicle into something is refused, and a player's hints at nothing hidden (#950)",async()=>{
  const make=(name,x,y,rotation)=>{const pilot=driver(name+" pilot"),actor=vehicle(name,pilot);game.actors.push(pilot,actor);return token(actor,x,y,rotation);};
  const a=make("A",150,500,0),b=make("B",150,400,180),wall=new RegionDocument();
  Object.assign(wall.source,{name:"Wall",shapes:[{type:"rectangle",x:0,y:350,width:600,height:20,rotation:0,anchorX:0,anchorY:0,hole:false,gridBased:false}],
    flags:{"ballistic-asphalt":{terrain:{kind:"fixedObstacle",wall:"heavy",dp:80,breaches:[{x:50,y:370,angle:0,width:50}]}}}});
  scene.regions.push(wall);canvas.scene=scene;await command("start");game.ballisticAsphalt={};
  for(const [counter,speed] of [[a,40],[b,0]])Object.assign(counter.actor.system,{speed,handling:6,tripMass:createTripMass({id:"trip",mass:5000},counter.actor.system.rules)});
  await command("collision",a.actor,{type:"auto",sideA:"auto",sideB:"auto",tokenUuid:a.uuid,targetUuid:b.uuid});
  const payload={kind:"straight",distance:0.5,phase:phaseKey(encounter()),tokenUuid:a.uuid};
  const all=await viewerMovePreview(a.actor,payload,gm);
  assert.equal(all.ok,false);assert.equal(all.committable,false);assert.match(all.publicMessage,/The push reaches Wall/);
  const mine=await viewerMovePreview(a.actor,payload,owner);
  assert.equal(mine.ok,false);assert.match(mine.publicMessage,/cannot end there/);assert.doesNotMatch(mine.publicMessage,/Wall/);
  assert.equal(controls.children.length,0,"a refused preview draws nothing");
  wall.source.hidden=true;wall.hidden=true;
  assert.equal((await viewerMovePreview(a.actor,payload,owner)).ok,true);
  assert.equal((await viewerMovePreview(a.actor,payload,gm)).ok,false);
});
