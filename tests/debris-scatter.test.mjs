// SPDX-License-Identifier: GPL-3.0-only
// Classic (2014) p. 22: an exploding car scatters five debris counters; one
// that misses the board or lands on another counter is dropped again, and
// counters line up with the road grid. Sacha (2026-12-24): placed at random
// around the blast, widely spread, most likely about 1" out. The gamma(2, 1)
// distance is the coordinator's choice. Recorded in docs/rules-sources.md.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {scatterDistance,scatterDrop,placeScatter,SCATTER_MAX_DROPS} from "../module/rules/debris-scatter.mjs";
import {producedCounterCorners} from "../module/rules/terrain.mjs";
import {resetGameplay,driver,vehicle,token,command,scene,saved,gun} from "./support/gameplay-fixture.mjs";
import {producedRegionId} from "../module/services/debris-production.mjs";

beforeEach(resetGameplay);
const ID="ballistic-asphalt";
const close=(actual,expected,label)=>assert.ok(Math.abs(actual-expected)<1e-9,`${label}: ${actual} is not ${expected}`);

test("the rules: two draws map to a gamma(2, 1) distance, and a draw of 0 is safe",()=>{
  assert.equal(scatterDistance(0,0),0);
  close(scatterDistance(1-Math.exp(-1),0),1,"one unit exponential");
  close(scatterDistance(1-Math.exp(-0.5),1-Math.exp(-1.5)),2,"the sum of two");
  assert.ok(Number.isFinite(scatterDistance(0.999999,0.999999)));
  for(const bad of [1,-0.1,NaN,"0.5"])assert.throws(()=>scatterDistance(bad,0.5),RangeError);
});

test("the rules: the distance is most often about 1\", averages 2\" and spreads widely",()=>{
  const steps=400,bins=new Array(40).fill(0);let sum=0,squares=0;
  for(let i=0;i<steps;i++)for(let j=0;j<steps;j++) {
    const r=scatterDistance((i+0.5)/steps,(j+0.5)/steps);
    sum+=r;squares+=r*r;bins[Math.min(39,Math.floor(r/0.25))]++;
  }
  const n=steps*steps,mean=sum/n,sd=Math.sqrt(squares/n-mean*mean),mode=bins.indexOf(Math.max(...bins));
  assert.ok([3,4].includes(mode),`the most common quarter inch is ${mode*0.25}-${mode*0.25+0.25}"`);
  assert.ok(Math.abs(mean-2)<0.02,`mean ${mean}`);
  assert.ok(Math.abs(sd-Math.SQRT2)<0.03,`standard deviation ${sd}`);
});

test("the rules: a drop goes the drawn way, is 1/4 by 1/2 in, and sits on the quarter-inch grid",()=>{
  const one=1-Math.exp(-1);
  // Due north 1", long side north-south.
  const north=scatterDrop({x:10,y:10},{u1:one,u2:0,u3:0,u4:0.2});
  // x = 10 lies between two grid columns; the tie goes west.
  assert.deepEqual(north.pose,{x:9.875,y:9,rotation:0});
  close(north.distance,1,"distance");
  // Due east 1", long side east-west.
  const east=scatterDrop({x:10,y:10},{u1:one,u2:0,u3:0.25,u4:0.7});
  assert.deepEqual(east.pose,{x:11,y:9.875,rotation:90},"the tie between rows goes north");
  for(const {corners} of [north,east]) {
    const xs=corners.map(point=>point.x),ys=corners.map(point=>point.y),w=Math.max(...xs)-Math.min(...xs),h=Math.max(...ys)-Math.min(...ys);
    assert.deepEqual([Math.min(w,h),Math.max(w,h)].map(value=>Math.round(value*1e6)/1e6),[0.25,0.5]);
    for(const value of [...xs,...ys])assert.ok(Math.abs(Math.round(value*4)/4-value)<1e-9,`${value} is on the grid`);
  }
  assert.throws(()=>scatterDrop({x:0,y:0},{u1:0,u2:0,u3:1,u4:0}),RangeError);
});

test("the rules: produced debris is 1/4 by 1/2 in and an obstacle 1/2 by 1/2 in",()=>{
  const size=corners=>{const xs=corners.map(p=>p.x),ys=corners.map(p=>p.y);return [Math.max(...xs)-Math.min(...xs),Math.max(...ys)-Math.min(...ys)].map(v=>Math.round(v*1e6)/1e6);};
  const pose={x:0,y:0,rotation:0};
  assert.deepEqual(size(producedCounterCorners(pose,"front",{kind:"debris"})),[0.5,0.25]);
  assert.deepEqual(size(producedCounterCorners(pose,"front")),[0.5,0.25],"debris by default");
  assert.deepEqual(size(producedCounterCorners(pose,"front",{kind:"obstacle"})),[0.5,0.5]);
  assert.deepEqual(size(producedCounterCorners(pose,"left",{kind:"obstacle"})),[0.5,0.5]);
  assert.throws(()=>producedCounterCorners(pose,"front",{kind:"rubble"}),RangeError);
});

// Draws from a list, in order.
const drawing=list=>{const queue=[...list];return Object.assign(()=>{if(!queue.length)throw new Error("out of draws");return queue.shift();},{left:()=>queue.length});};
const one=1-Math.exp(-1),far=1-Math.exp(-10);

test("the rules: a drop off the board or onto another counter is made again",()=>{
  // The board ends 1" north of the blast; the first drop goes 10" north.
  const offBoard=placeScatter({center:{x:5,y:5},bounds:{x:0,y:4,width:10,height:10},uniform:drawing([far,0,0,0, one,0,0.5,0]),count:1});
  assert.deepEqual(offBoard.placed,[{x:4.875,y:6,rotation:0}],"the second drop, 1\" south");
  // A counter covers the spot 1" north; the drop there is made again.
  const blocker=[{x:4.5,y:3.5},{x:6,y:3.5},{x:6,y:4.5},{x:4.5,y:4.5}];
  const covered=placeScatter({center:{x:5,y:5},blockers:[blocker],uniform:drawing([one,0,0,0, one,0,0.5,0]),count:1});
  assert.deepEqual(covered.placed,[{x:4.875,y:6,rotation:0}]);
  // Touching a counter's edge is not landing on it.
  const touching=placeScatter({center:{x:5,y:5},blockers:[[{x:5,y:0},{x:6,y:0},{x:6,y:9},{x:5,y:9}]],uniform:drawing([one,0,0,0]),count:1});
  assert.deepEqual(touching.placed,[{x:4.875,y:4,rotation:0}]);
});

test("the rules: the counters of one scatter avoid each other, and drops stop at the cap",()=>{
  // Every drop lands on the same spot: the first counter takes it, and each
  // later one is dropped SCATTER_MAX_DROPS times and given up.
  const same=()=>[one,0,0,0][same.i++%4];same.i=0;
  const result=placeScatter({center:{x:5,y:5},uniform:same});
  assert.deepEqual(result.placed,[{x:4.875,y:4,rotation:0},null,null,null,null]);
  assert.equal(same.i,4*(1+4*SCATTER_MAX_DROPS));
  assert.equal(SCATTER_MAX_DROPS,25);
  // A board too small for any counter places none.
  assert.deepEqual(placeScatter({center:{x:5,y:5},bounds:{x:5,y:5,width:0.1,height:0.1},uniform:Math.random}).placed,[null,null,null,null,null]);
  assert.throws(()=>placeScatter({center:{x:0,y:0}}),TypeError);
});

// B faces south with its counter at (0,0)-(50,100) px (1/2 by 1 in); A sits
// 4 in south of it. B carries a loaded explosive gun and is on fire; the
// end-of-turn explosion roll is forced to 1.
async function exploding() {
  const p=driver("A"),q=driver("B"),a=vehicle("A",p),b=vehicle("B",q);game.actors.push(p,q,a,b);
  b.system.armor.front={value:20,max:20,metal:0,metalMax:0};
  const ta=token(a,0,400,0),tb=token(b,0,0,180);canvas.scene=scene;
  await command("start");
  const bGun=await gun(b);
  await bGun.update({"system.explosive":true});
  await b.update({"system.burning":true});
  for(let phase=1;phase<5;phase++)await command("next");
  return {a,b,ta,tb};
}
async function withExplosion(run) {
  const Fixed=globalThis.Roll;
  globalThis.Roll=class extends Fixed{async evaluate(){await super.evaluate();if(this.formula==="1d6"){this.total=1;this.dice=[{results:[{result:1,active:true}]}];}return this;}};
  try{return await run();}finally{globalThis.Roll=Fixed;}
}
const scattered=()=>[...scene.regions].filter(region=>region.toObject().flags?.[ID]?.producedBy?.placement==="scatter");
const box=region=>{const points=region.toObject().shapes[0].points,xs=points.filter((_,i)=>i%2===0),ys=points.filter((_,i)=>i%2===1);return [Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)].map(value=>Math.round(value*1000)/1000+0);};
const overlap=(p,q)=>p[0]<q[2]-1e-6&&q[0]<p[2]-1e-6&&p[1]<q[3]-1e-6&&q[1]<p[3]-1e-6;
const useDraws=list=>{const draw=drawing(list);CONFIG.Dice={randomUniform:draw};return draw;};
// A repeatable spread of draws.
const seeded=(seed=7)=>{let state=seed;const draw=()=>{draw.calls++;state=(Math.imul(state,1664525)+1013904223)>>>0;return state/2**32;};draw.calls=0;CONFIG.Dice={randomUniform:draw};return draw;};

test("an exploding car's five debris counters are scattered on its floor, clear of every counter, and reported",async()=>{
  const {b}=await exploding();
  seeded();
  const report=await withExplosion(()=>command("next"));
  const regions=scattered();
  assert.equal(regions.length,5);
  assert.deepEqual(regions.map(region=>region.id),[0,1,2,3,4].map(index=>producedRegionId(`${saved.id}:explosion:${b.uuid}:${index}`)));
  const counters=[[0,0,50,100],[0,400,50,500]];
  for(const region of [...scene.regions].filter(region=>region.toObject().flags?.[ID]?.producedBy&&!scattered().includes(region)))counters.push(box(region));
  const boxes=regions.map(box);
  for(const [index,region] of regions.entries()) {
    const data=region.toObject();
    assert.deepEqual(data.flags[ID].terrain,{kind:"debris"});
    assert.deepEqual(data.elevation,{bottom:0,top:0,topInclusive:true});
    const [x0,y0,x1,y1]=boxes[index];
    assert.deepEqual([x1-x0,y1-y0].sort((m,n)=>m-n),[25,50],"1/4 by 1/2 in");
    for(const value of boxes[index])assert.ok(Math.abs(value%25)<1e-6,`${value} is on the quarter-inch grid`);
    for(const other of [...counters,...boxes.filter((_,j)=>j!==index)])assert.ok(!overlap(boxes[index],other),`counter ${index+1} at ${boxes[index]} lands on ${other}`);
  }
  assert.match(report,/B exploded: its five debris counters were scattered around the wreck \(from its middle: counter 1 [\d.]+" [a-z-]+, counter 2 [\d.]+" [a-z-]+, counter 3 [\d.]+" [a-z-]+, counter 4 [\d.]+" [a-z-]+, counter 5 [\d.]+" [a-z-]+\)/);
  assert.doesNotMatch(report,/drop five debris counters/);
  assert.equal(saved.turn,2);
});

test("a drop onto the wreck itself, or off the board, is made again",async()=>{
  await exploding();
  // The board is 3 in square around B. Counter 1 first lands on the blast
  // point (on the wreck), then 10 in out (off the board), then 1" east.
  scene.dimensions={sceneRect:{x:-100,y:-100,width:300,height:300}};
  const later=[[one,0,0.25,0.7],[one,0,0.75,0.7],[1-Math.exp(-1.5),0,0.5,0],[1-Math.exp(-1.5),0,0,0],[1-Math.exp(-1.5),0,0.125,0.7]];
  const draw=useDraws([0,0,0,0, far,0,0,0, ...later.flat()]);
  const report=await withExplosion(()=>command("next"));
  assert.equal(draw.left(),0,"every listed drop was used");
  const boxes=scattered().map(box);
  assert.equal(boxes.length,5);
  // B's middle is (25, 50) px; 1" east is (125, 50), a tie between grid
  // rows that goes north.
  assert.deepEqual(boxes[0],[100,25,150,50],"1\" east of B's middle, east-west");
  for(const [x0,y0,x1,y1] of boxes)assert.ok(x0>=-100&&y0>=-100&&x1<=200&&y1<=200,"on the board");
  assert.match(report,/counter 1 1.01" east/);
  assert.doesNotMatch(report,/could not be placed/);
});

test("a counter still not placed after 25 drops is reported for the GM, and the phase ends",async()=>{
  await exploding();
  scene.dimensions={sceneRect:{x:-100,y:-100,width:300,height:300}};
  const draw=seeded();
  // Every drop goes 10 in out, off the board.
  CONFIG.Dice={randomUniform:()=>{draw.calls++;return [far,0,draw.calls/1000%1,0][(draw.calls-1)%4];}};
  const report=await withExplosion(()=>command("next"));
  assert.equal(draw.calls,5*25*4,"25 drops for each counter");
  assert.equal(scattered().length,0);
  assert.match(report,/B exploded: its five debris counters were scattered around the wreck, but none could be placed automatically; counter 1, counter 2, counter 3, counter 4, counter 5 could not be placed after 25 drops each \(off the board or on another counter\): drop them by hand from a foot above the wreck and mark where they land as debris/);
  assert.equal(saved.turn,2);
});

test("a phase end interrupted after the drops were saved places the same counters on the retry, without drawing again",async()=>{
  await exploding();
  seeded();
  const scenePlace=scene.createEmbeddedDocuments,set=game.settings.set;let made=0,failed=false;
  // Counter 3's Region is lost, then the debris record cannot be saved.
  scene.createEmbeddedDocuments=async function(type,records,options){if(records[0]?.flags?.[ID]?.producedBy?.placement==="scatter"&&++made===3)throw new Error("lost Region");return scenePlace.call(this,type,records,options);};
  game.settings.set=async function(...args){if(!failed&&args[1]==="phaseDebris"&&args[2]?.baseline){failed=true;throw new Error("lost debris record");}return set.apply(this,args);};
  try{await assert.rejects(withExplosion(()=>command("next")),/The debris record for this phase end could not be saved/);}
  finally{scene.createEmbeddedDocuments=scenePlace;game.settings.set=set;}
  const before=scattered().map(region=>({id:region.id,box:box(region)}));
  assert.equal(before.length,4,"counter 3 was not placed");
  assert.ok(game.settings.get(ID,"phaseDebris").scatter,"the drops are saved with the begun mark");
  const retry=seeded(99);
  const report=await command("next");
  assert.equal(retry.calls,0,"no new drops");
  const after=scattered();
  assert.equal(after.length,5,"no duplicates");
  assert.deepEqual(after.slice(0,4).map(region=>({id:region.id,box:box(region)})),before);
  assert.match(report,/B exploded: its five debris counters were scattered around the wreck \(from its middle: counter 1 .*counter 5 [\d.]+" [a-z-]+\)/);
  assert.doesNotMatch(report,/could not|earlier attempt/);
  assert.equal(saved.turn,2);
});

test("a repeated report after a failed advance names the same places and checks the Regions",async()=>{
  await exploding();
  seeded();
  const set=game.settings.set;let failed=false;
  game.settings.set=async function(...args){if(!failed&&args[1]==="encounter"&&args[2]?.turn===2){failed=true;throw new Error("lost phase save");}return set.apply(this,args);};
  try{await assert.rejects(withExplosion(()=>command("next")),/lost phase save/);}
  finally{game.settings.set=set;}
  const places=scattered().map(box);
  assert.equal(places.length,5);
  // One counter is picked up meanwhile; the repeated report asks the GM to check.
  const retry=seeded(3);
  await scene.deleteEmbeddedDocuments("Region",[scattered()[2].id]);
  const report=await command("next");
  assert.match(report,/B exploded and its debris counters were scattered, but they could not all be found as placed when this report was repeated; check the debris around the wreck/);
  assert.equal(retry.calls,0);
  assert.deepEqual(scattered().map(box),places.filter((_,index)=>index!==2),"nothing was scattered again");
  assert.equal(saved.turn,2);
});

test("a discarded phase end whose re-run explodes again keeps the counters already scattered",async()=>{
  const {b}=await exploding();
  seeded();
  const set=game.settings.set;let failed=false;
  game.settings.set=async function(...args){if(!failed&&args[1]==="encounter"&&args[2]?.turn===2){failed=true;throw new Error("lost phase save");}return set.apply(this,args);};
  try{await assert.rejects(withExplosion(()=>command("next")),/lost phase save/);}
  finally{game.settings.set=set;}
  const places=scattered().map(region=>({id:region.id,box:box(region)}));
  assert.equal(places.length,5);
  // The record is then damaged; the GM undoes the explosion by hand,
  // discards and re-runs the phase end, which explodes again.
  await game.settings.set(ID,"phaseDebris",{stamp:`${saved.id}:1:5`,digest:"forged"});
  await command("discardPhaseDebris");
  assert.equal(saved.exploded?.[b.uuid],undefined);
  await b.update({"system.destroyed":false,"system.burning":true});
  const again=seeded(5);
  const report=await withExplosion(()=>command("next"));
  assert.equal(again.calls,0,"no new drops");
  assert.deepEqual(scattered().map(region=>({id:region.id,box:box(region)})),places,"no duplicates and no second scatter");
  assert.match(report,/B exploded: its five debris counters were scattered around the wreck; a Region was already placed for counter 1, counter 2, counter 3, counter 4, counter 5 by an earlier attempt and was kept: check them/);
  assert.equal(saved.turn,2);
});

test("a wreck that rolls another explosion in a later turn is not scattered again",async()=>{
  await exploding();
  seeded();
  assert.match(await withExplosion(()=>command("next")),/B exploded: its five debris counters were scattered/);
  const places=scattered().map(box);
  for(let phase=1;phase<5;phase++)await command("next");
  const again=seeded(5);
  assert.doesNotMatch(await withExplosion(()=>command("next")),/exploded/);
  assert.equal(again.calls,0);
  assert.deepEqual(scattered().map(box),places);
  assert.equal(saved.turn,3);
});

// Draws for one drop: distance d inches, direction (turns clockwise from
// north), long side north-south.
const dropAt=(d,turn)=>[1-Math.exp(-d),0,turn,0];

test("two cars exploding at the same phase end do not scatter onto each other's counters",async()=>{
  const p=driver("A"),q=driver("B"),a=vehicle("A",p),b=vehicle("B",q);game.actors.push(p,q,a,b);
  token(a,0,400,0);token(b,0,0,180);canvas.scene=scene;
  await command("start");
  for(const car of [a,b]){const weapon=await gun(car);await weapon.update({"system.explosive":true});await car.update({"system.burning":true});}
  for(let phase=1;phase<5;phase++)await command("next");
  // A's middle is (0.25, 4.5) in, B's (0.25, 0.5). A scatters first: its
  // first counter lands 2" north, at y 2.5; B's first drop goes 2" south, to
  // the same spot, and is made again (here 1.5" east).
  const draw=useDraws([...dropAt(2,0),...dropAt(2,0.25),...dropAt(2,0.75),...dropAt(3,0.25),...dropAt(3,0.75),
    ...dropAt(2,0.5),...dropAt(1.5,0.25),...dropAt(2.5,0.25),...dropAt(2.5,0.75),...dropAt(3.5,0.25),...dropAt(3.5,0.75)]);
  const report=await withExplosion(()=>command("next"));
  assert.deepEqual(Object.keys(saved.exploded),[a.uuid,b.uuid]);
  assert.equal(draw.left(),0);
  const boxes=scattered().map(box);
  assert.equal(boxes.length,10);
  for(const [i,first] of boxes.entries())for(const second of boxes.slice(i+1))assert.ok(!overlap(first,second),`${first} lands on ${second}`);
  assert.match(report,/A exploded: its five debris counters were scattered around the wreck \(from its middle: counter 1 2" north/);
  assert.match(report,/B exploded: its five debris counters were scattered around the wreck \(from its middle: counter 1 1.38" east/);
});

test("only debris and obstacle Regions count as counters; another terrain Region is not avoided or reported",async()=>{
  await exploding();
  const flags=terrain=>({[ID]:{terrain}});
  // A water Region fills the board around B; an unreadable water shape is
  // not mentioned, an unreadable debris shape is.
  await scene.createEmbeddedDocuments("Region",[
    {name:"Pond",shapes:[{type:"polygon",points:[-1000,-1000,1000,-1000,1000,1000,-1000,1000]}],elevation:{bottom:0,top:0,topInclusive:true},flags:flags({kind:"water",depthFeet:2})},
    {name:"Odd pond",shapes:[{type:"ellipse",x:0,y:0,radiusX:10,radiusY:10}],elevation:{bottom:0,top:0,topInclusive:true},flags:flags({kind:"water",depthFeet:2})}
  ]);
  seeded();
  let report=await withExplosion(()=>command("next"));
  assert.equal(scattered().length,5,"water does not block a drop");
  assert.doesNotMatch(report,/could not be read/);
});

test("an unreadable debris Region on the wreck's floor is reported as not avoided",async()=>{
  await exploding();
  await scene.createEmbeddedDocuments("Region",[{name:"Odd debris",shapes:[{type:"ellipse",x:0,y:0,radiusX:10,radiusY:10}],elevation:{bottom:0,top:0,topInclusive:true},flags:{[ID]:{terrain:{kind:"debris"}}}}]);
  seeded();
  assert.match(await withExplosion(()=>command("next")),/1 debris or obstacle Region on that floor could not be read and was not avoided/);
});

test("a kept counter removed before a retry is reported as gone, not as failing its drops",async()=>{
  const {b}=await exploding();
  seeded();
  let set=game.settings.set,failed=false;
  game.settings.set=async function(...args){if(!failed&&args[1]==="encounter"&&args[2]?.turn===2){failed=true;throw new Error("lost phase save");}return set.apply(this,args);};
  try{await assert.rejects(withExplosion(()=>command("next")),/lost phase save/);}
  finally{game.settings.set=set;}
  await game.settings.set(ID,"phaseDebris",{stamp:`${saved.id}:1:5`,digest:"forged"});
  await command("discardPhaseDebris");
  await b.update({"system.destroyed":false,"system.burning":true});
  // The re-run keeps all five, then its debris record is lost; counter 2 is
  // picked up before the retry.
  set=game.settings.set;failed=false;
  game.settings.set=async function(...args){if(!failed&&args[1]==="phaseDebris"&&args[2]?.baseline){failed=true;throw new Error("lost debris record");}return set.apply(this,args);};
  try{await assert.rejects(withExplosion(()=>command("next")),/could not be saved/);}
  finally{game.settings.set=set;}
  await scene.deleteEmbeddedDocuments("Region",[scattered()[1].id]);
  const report=await command("next");
  assert.match(report,/a Region placed for counter 2 by an earlier attempt is no longer there: drop it by hand if still wanted/);
  assert.doesNotMatch(report,/25 drops/);
  assert.equal(scattered().length,4);
});

test("the rules: every double below 1 is a usable draw",()=>{
  assert.ok(Number.isFinite(scatterDistance(1-Number.EPSILON/2,1-Number.EPSILON/2)));
  assert.throws(()=>scatterDistance(1,0),RangeError);
});

test("a board with a negative size is refused; a negative position is a board like any other",()=>{
  for(const bounds of [{x:0,y:0,width:-10,height:10},{x:0,y:0,width:10,height:-10}])
    assert.throws(()=>placeScatter({center:{x:5,y:5},bounds,uniform:()=>0.5}),RangeError);
  assert.equal(placeScatter({center:{x:5,y:5},bounds:{x:0,y:0,width:0,height:0},uniform:()=>0.5}).placed.every(pose=>pose===null),true);
  // Draws of 0.5: 1.39 in due south of the blast, turned east-west and set on the grid, inside the board.
  const negative=placeScatter({center:{x:-5,y:-5},bounds:{x:-10,y:-10,width:10,height:10},uniform:()=>0.5,count:1});
  assert.deepEqual(negative.placed,[{x:-5,y:-3.625,rotation:90}]);
  assert.ok(negative.corners[0].every(({x,y})=>x>=-10&&x<=0&&y>=-10&&y<=0));
});
