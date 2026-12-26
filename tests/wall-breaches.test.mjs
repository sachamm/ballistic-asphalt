// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {readBreaches,wallOpening,wallSections} from "../module/rules/wall-breaches.mjs";
import {pointInPolygon} from "../module/rules/terrain.mjs";
import {grenadeFirstImpact} from "../module/rules/grenades.mjs";
import {arenaWallSegments,arenaWallFireRefusal,wallBlocksSight} from "../module/services/scene-walls.mjs";
import {drawWallOpenings} from "../module/sheets/wall-openings.mjs";

const wall=[{x:0,y:1},{x:4,y:1},{x:4,y:1.2},{x:0,y:1.2}];
const px=wall.map(p=>({x:p.x*100,y:p.y*100}));
const cut=wallOpening(wall,{x:2,y:0},100);
const inside=(pieces,x,y)=>pieces.some(piece=>pointInPolygon({x,y},piece));

test("quarter-inch cuts leave the return of a concave wall intact",()=>{
  const u=[[0,100],[400,100],[400,120],[20,120],[20,200],[400,200],[400,220],[0,220]].map(([x,y])=>({x,y}));
  for(const outline of [u,u.toReversed()]) {
    const {solid,open}=wallSections(outline,[cut]);
    assert.equal(inside(open,200,110),true);
    assert.equal(inside(solid,200,110),false);
    assert.equal(inside(solid,213,110),true);
    assert.equal(inside(solid,200,210),true);
    assert.equal(inside(open,200,210),false);
  }
  assert.throws(()=>readBreaches([{...cut,width:0}]),/width/);
  assert.throws(()=>readBreaches([{...cut,x:NaN}]),/opening/);
});

test("a corner cut stops at the opposite face even where the bridge joins the runs",()=>{
  const u=[[0,100],[400,100],[400,120],[20,120],[20,200],[400,200],[400,220],[0,220]].map(([x,y])=>({x,y}));
  for(const outline of [u,u.toReversed()])for(const width of [25,50]) {
    const corner={x:30,y:100,width,angle:0};
    const {solid,open}=wallSections(outline,[corner]);
    assert.ok(inside(open,30,110));
    assert.ok(inside(solid,30,210));
    assert.ok(inside(solid,15,165));
    assert.ok(!inside(open,30,210));
    const scene=fixture().scene,doc=scene.regions.contents[0];
    doc.flags["ballistic-asphalt"].terrain.breaches=[corner];
    doc.toObject=()=>({flags:doc.flags,shapes:[{type:"polygon",points:outline.flatMap(p=>[p.x,p.y]),hole:false}]});
    assert.ok(arenaWallFireRefusal({scene},{x:30,y:180},{x:30,y:240}));
    assert.equal(arenaWallFireRefusal({scene},{x:30,y:90},{x:30,y:150}),null);
  }
});

test("a later cut on the opposite run opens its full width, even at a split line",()=>{
  const u=[[0,100],[400,100],[400,120],[20,120],[20,200],[400,200],[400,220],[0,220]].map(([x,y])=>({x,y}));
  for(const x of [187.5,212.5]) {
    const {solid}=wallSections(u,[cut,{x,y:220,width:25,angle:0}]);
    for(const dx of [-12,12])assert.equal(inside(solid,x+dx,210),false);
  }
});

test("both faces of short returns and bridges open across their thickness",()=>{
  for(const shape of [
    [[0,0],[4,0],[4,0.2],[0.2,0.2],[0.2,2],[0,2]],
    [[0,0],[4,0],[4,0.2],[0.2,0.2],[0.2,1.8],[4,1.8],[4,2],[0,2]]
  ])for(const reverse of [false,true])for(const x of [0,0.2])for(const through of [false,true]) {
    const points=shape.map(([x,y])=>({x,y}));
    if(reverse)points.reverse();
    const cut=wallOpening(points,{x,y:1},100,{through,heading:x?270:90,centre:{x:x?0.7:-0.5,y:1},normal:{x:x?1:-1,y:0}});
    const {solid,open}=wallSections(points.map(p=>({x:p.x*100,y:p.y*100})),[cut]);
    for(const u of [1,19]) {
      assert.ok(inside(open,u,100));
      assert.ok(inside(solid,u,50));
      assert.ok(inside(solid,u,150));
    }
    assert.ok(inside(solid,300,10));
  }
});

test("an end-on ram or blast cannot tunnel down a thin or thick wall",()=>{
  for(const thickness of [0.2,0.6])for(const through of [false,true]) {
    const points=[{x:0,y:0},{x:0,y:4},{x:thickness,y:4},{x:thickness,y:0}];
    const cut=wallOpening(points,{x:thickness/2,y:4},100,{through,heading:0,centre:{x:thickness/2,y:4.5},normal:{x:0,y:1}});
    const {solid,open}=wallSections(points.map(p=>({x:p.x*100,y:p.y*100})),[cut]);
    for(const x of [1,thickness*100/2,thickness*100-1]) {
      assert.ok(inside(open,x,395));
      assert.ok(inside(solid,x,300));
    }
  }
});

test("an oblique double breach clears both sides of the vehicle along travel",()=>{
  const opening=wallOpening(wall,{x:1,y:1.2},100,{through:true,centre:{x:1,y:1.8},normal:{x:0,y:1},heading:45});
  const {solid,open}=wallSections(px,[opening]);
  assert.equal(opening.width,50);
  for(const y of [101,119])for(const sign of [1,-1]) {
    assert.ok(inside(open,280-y+sign*24.9*Math.SQRT2,y));
    assert.ok(inside(solid,280-y+sign*25.1*Math.SQRT2,y));
  }
});

function fixture() {
  const terrain={kind:"fixedObstacle",wall:"heavy",dp:10,breaches:[cut]};
  const shapes=[{type:"rectangle",x:0,y:100,width:400,height:20,anchorX:0,anchorY:0,rotation:0,gridBased:false,hole:false}];
  const flags={"ballistic-asphalt":{terrain}};
  const document={id:"wall",name:"Wall",flags,toObject:()=>({shapes,flags})};
  const scene={regions:{contents:[document]}};
  return {terrain,document,scene};
}

test("sight, gunfire and blast rays share the opening but the rest still shields",t=>{
  const {scene}=fixture();
  const old=[globalThis.canvas,globalThis.CONFIG];
  t.after(()=>{[globalThis.canvas,globalThis.CONFIG]=old;});
  globalThis.canvas={scene};
  globalThis.CONFIG={Canvas:{polygonBackends:{sight:{testCollision:()=>false}}}};
  const segments=arenaWallSegments({scene},100);
  assert.equal(segments.length,8);
  assert.equal(new Set(segments.map(s=>s.id)).size,8);
  for(const [x,blocked] of [[200,false],[185,true],[215,true]]) {
    const a={x,y:50},b={x,y:200};
    assert.equal(wallBlocksSight({scene},a,b),blocked);
    assert.equal(Boolean(arenaWallFireRefusal({scene},a,b)),blocked);
    assert.equal(Boolean(grenadeFirstImpact({x:x/100,y:0.5},{x:x/100,y:2},segments)),blocked);
  }
});

test("a malformed opening cannot make a whole wall transparent",()=>{
  const {scene,terrain}=fixture();
  terrain.breaches=[{...cut,width:-1}];
  assert.ok(arenaWallFireRefusal({scene},{x:200,y:50},{x:200,y:200}));
});

test("a Region redraw replaces the opening marker and repair removes it",t=>{
  const {document,terrain}=fixture(),old=globalThis.PIXI;
  t.after(()=>{globalThis.PIXI=old;});
  globalThis.PIXI={Graphics:class {
    lineStyle(){} beginFill(){} endFill(){}
    drawPolygon(path){this.path=path;}
    destroy(){this.destroyed=true;}
  }};
  const placeable={document,addChild(child){return this.latest=child;}};
  drawWallOpenings(placeable);
  const marker=placeable.latest;
  assert.equal(marker.eventMode,"none");
  assert.deepEqual(marker.path,wallSections(px,[cut]).open[0].flatMap(p=>[p.x,p.y]));
  drawWallOpenings(placeable);
  assert.ok(marker.destroyed);
  assert.notEqual(marker,placeable.latest);
  terrain.breaches=[];
  drawWallOpenings(placeable);
  assert.ok(placeable.latest.destroyed);
});
