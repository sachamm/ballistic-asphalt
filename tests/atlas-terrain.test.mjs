// SPDX-License-Identifier: GPL-3.0-only
// Optional terrain rules from the road atlases (issue #311):
// dense wet woods (Atlas 3 p. 46), light brush (Atlas 6 p. 46), road holes (Atlas 1 p. 25),
// pool/pit edges (Atlas 4 p. 50), shootable ceilings (Atlas 3 p. 48), and steep-slope sideways
// crossings (Atlas 4 p. 48). All gated off by default behind the Road Atlases world setting.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {
  ROAD_ATLAS_PUBLICATION,WOODS_MAX_SPEED,CEILING_TO_HIT_BONUS,CEILING_DEFAULT_DP,
  woodsUnder,pedestrianWoodsAt,woodsRangeModifier,brushLineEffect,
  holeOverlapSquares,holeFallCheck,holeCheckPoses,
  pitOverlapFraction,pitEdgeResult,ceilingAttackResult,ceilingSquare,ceilingTargetsInSquare
} from "../module/rules/atlas-terrain.mjs";
import {slopeSidewaysAngle,steepSlopeSideways} from "../module/rules/slope.mjs";
import {terrainRegionData} from "../module/rules/terrain-scene.mjs";
import {configureTerrainRegion} from "../module/services/terrain-regions.mjs";
import {terrainFormData,terrainFormValues,describeTerrain,terrainRegionFormView} from "../module/sheets/terrain-region-form.mjs";
import {phaseKey} from "../module/services/gameplay.mjs";
import {resetGameplay,driver,vehicle,token,gun,command,scene,saved,RegionDocument,mergePath,gm} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);

const allow=(...ids)=>{const get=game.settings.get;game.settings.get=(scope,key)=>key.startsWith("publication-")?ids.includes(key.slice(12)):get(scope,key);};
const box=(id,kind,x,y,w,h,extra={})=>({id,name:id,kind,...extra,points:[{x,y},{x:x+w,y},{x:x+w,y:y+h},{x,y:y+h}]});
const rect=(x,y,width,height)=>({type:"rectangle",x,y,width,height,anchorX:0,anchorY:0,rotation:0,gridBased:false,hole:false});
function terrainRegion(name,terrain,shapes=[rect(0,0,100,100)]) {
  const region=new RegionDocument();
  region.name=name;region.documentName="Region";
  Object.assign(region.source,{name,shapes,flags:terrain?{"ballistic-asphalt":{terrain}}:{}});
  region.update=async update=>{for(const [path,value]of Object.entries(update))mergePath(region.source,path,value);return region;};
  region.unsetFlag=async(scope,key)=>{delete region.source.flags?.[scope]?.[key];return region;};
  scene.regions.push(region);return region;
}

// --- Pure rules tests ---

test("dense wet woods range modifier counts -1 per inch inside and -1 across the perimeter (Atlas 3, p. 46)",()=>{
  const woods=[box("swamp","woods",0,0,10,10)];
  // Line outside woods: null (standard Classic range applies).
  assert.equal(woodsRangeModifier({x:-5,y:5},{x:-1,y:5},woods),null);
  // Wholly inside woods, point-blank (< 1") vs >= 1".
  assert.equal(woodsRangeModifier({x:2,y:2},{x:2.5,y:2},woods),4);
  assert.equal(woodsRangeModifier({x:2,y:2},{x:4.5,y:2},woods),-2);
  // Across the perimeter: 3" outside (0) + crossing (-1) + 2.5" inside (-2) = -3.
  assert.equal(woodsRangeModifier({x:-3,y:5},{x:2.5,y:5},woods),-3);
  // Across the perimeter: 4.5" outside (-1) + crossing (-1) + 1.2" inside (-1) = -3.
  assert.equal(woodsRangeModifier({x:-4.5,y:5},{x:1.2,y:5},woods),-3);
  // Short shot across the perimeter (0.5" out + 0.5" in): no point-blank, just -1 crossing.
  assert.equal(woodsRangeModifier({x:-0.5,y:5},{x:0.5,y:5},woods),-1);
  // Through woods and out the far side: 2" out (0) + cross (-1) + 2" in (-2) + cross (-1) + 2" out (0) = -4.
  const strip=[box("belt","woods",2,0,2,10)];
  assert.equal(woodsRangeModifier({x:0,y:5},{x:6,y:5},strip),-4);
  assert.equal(woodsUnder(woods,[{x:5,y:5,rotation:0}],{length:1,width:0.5}).length,1);
  assert.equal(pedestrianWoodsAt(woods,{x:5,y:5}).length,1);
});

test("light brush adds -1 per full inch (ignored with radar/IR) and blocks lasers (Atlas 6, p. 46)",()=>{
  const brush=[box("thicket","brush",2,0,2.5,10)];
  assert.deepEqual(brushLineEffect({x:0,y:5},{x:1.5,y:5},brush),{inches:0,blocked:false,modifier:0,regions:[]});
  // 2.5" of brush -> -2; negated with radarOrIr.
  const plain=brushLineEffect({x:0,y:5},{x:6,y:5},brush);
  assert.equal(plain.blocked,false);assert.equal(plain.modifier,-2);assert.ok(Math.abs(plain.inches-2.5)<1e-9);
  assert.equal(brushLineEffect({x:0,y:5},{x:6,y:5},brush,{radarOrIr:true}).modifier,0);
  // Under 1 full inch gives 0 modifier for projectiles, but still blocks lasers.
  const thin=[box("edge","brush",2,0,0.5,10)];
  assert.equal(brushLineEffect({x:0,y:5},{x:4,y:5},thin).modifier,0);
  assert.equal(brushLineEffect({x:0,y:5},{x:4,y:5},thin,{laser:true}).blocked,true);
  assert.equal(brushLineEffect({x:0,y:5},{x:6,y:5},brush,{laser:true,radarOrIr:true}).blocked,true);
});

test("road hole counts covered quarter-inch squares and drops vehicles when 1d6 < squares (Atlas 1, p. 25)",()=>{
  const hole=box("hole","hole",0,0,1,1).points;
  // Standard 1"x0.5" car wholly over hole covers 8 quarter-inch squares -> automatic fall.
  assert.equal(holeOverlapSquares({x:0.5,y:0.5,rotation:0},{length:1,width:0.5},hole),8);
  assert.deepEqual(holeFallCheck({squares:8}),{checked:true,fell:true,automatic:true,squares:8,roll:null});
  // Half car over hole covers 4 squares: 1-3 falls, 4-6 clears.
  assert.equal(holeOverlapSquares({x:0,y:0.5,rotation:0},{length:1,width:0.5},hole),4);
  assert.equal(holeFallCheck({squares:4,roll:3}).fell,true);
  assert.equal(holeFallCheck({squares:4,roll:4}).fell,false);
  // Cycle 0.5"x0.5" wholly over hole covers 4 squares (5 or 6 saves it).
  assert.equal(holeOverlapSquares({x:0.5,y:0.5,rotation:0},{length:0.5,width:0.5},hole),4);
  assert.equal(holeFallCheck({squares:0}).checked,false);
  assert.equal(holeCheckPoses([{x:0,y:0,rotation:0},{x:0,y:-2,rotation:0}]).length,2);
  assert.equal(holeCheckPoses([{x:0,y:0,rotation:0},{x:0,y:-0.5,rotation:0}]).length,1);
});

test("pool or pit edge computes exact overlap fraction (including concave polygons) for control roll vs auto-fall (Atlas 4, p. 50)",()=>{
  const car={length:1,width:0.5};
  const pool=box("pool","pit",0,0,2,2).points;
  // Clear of pool.
  assert.equal(pitEdgeResult(pitOverlapFraction({x:-1,y:1,rotation:0},car,pool)).outcome,"clear");
  // Exactly half overlapping (centre on x=0): 0.5 -> control roll.
  const half=pitOverlapFraction({x:0,y:1,rotation:0},car,pool);
  assert.ok(Math.abs(half-0.5)<1e-9);
  assert.equal(pitEdgeResult(half).outcome,"control-roll");
  // More than half overlapping (centre at x=0.1 -> 70%): auto-fall.
  const deep=pitOverlapFraction({x:0.1,y:1,rotation:0},car,pool);
  assert.ok(Math.abs(deep-0.7)<1e-9);
  assert.equal(pitEdgeResult(deep).outcome,"auto-fall");
  // Concave L-shaped pit clipped cleanly against the counter.
  const lPit=[{x:0,y:0},{x:2,y:0},{x:2,y:0.5},{x:0.5,y:0.5},{x:0.5,y:2},{x:0,y:2}];
  const lOverlap=pitOverlapFraction({x:0.5,y:0.5,rotation:0},{length:1,width:1},lPit);
  assert.ok(Math.abs(lOverlap-0.75)<1e-9);
});

test("shootable ceiling threshold and 1-inch square targeting (Atlas 3, p. 48)",()=>{
  assert.equal(CEILING_TO_HIT_BONUS,5);assert.equal(CEILING_DEFAULT_DP,5);
  assert.equal(ceilingAttackResult({damage:4,dp:5}).collapsed,false);
  assert.deepEqual(ceilingAttackResult({damage:5,dp:5}),{collapsed:true,dp:5,debrisDamage:"1d6"});
  const sq=ceilingSquare({x:2,y:2});
  const targets=ceilingTargetsInSquare(sq,[
    {name:"Under",pose:{x:2,y:2,rotation:0},length:1,width:0.5},
    {name:"Edge",pose:{x:2.7,y:2,rotation:0},length:1,width:0.5},
    {name:"Far",pose:{x:5,y:5,rotation:0},length:1,width:0.5}
  ]);
  assert.deepEqual(targets.map(t=>t.name),["Under","Edge"]);
});

test("steep slope sideways check catches > 15 degrees off straight up or down (Atlas 4, p. 48)",()=>{
  const slope={direction:180,mph:15,steepSideways:true};
  assert.equal(slopeSidewaysAngle(slope,0),0);
  assert.equal(slopeSidewaysAngle(slope,180),0);
  assert.equal(slopeSidewaysAngle(slope,15),15);
  assert.equal(slopeSidewaysAngle(slope,165),15);
  assert.equal(steepSlopeSideways(slope,15),false);
  assert.equal(steepSlopeSideways(slope,16),true);
  assert.equal(steepSlopeSideways(slope,90),true);
  assert.equal(steepSlopeSideways({direction:180,mph:15},90),false,"off unless steepSideways is enabled");
});

// --- Publication gate & Region form tests ---

test("road-atlas terrain tags are refused until Road Atlases is allowed in world settings, and form view works",async()=>{
  assert.deepEqual(terrainRegionData({kind:"woods"}),{kind:"woods"});
  assert.deepEqual(terrainRegionData({kind:"ceiling"}),{kind:"ceiling",dp:5});
  assert.deepEqual(terrainRegionData({kind:"ceiling",dp:8}),{kind:"ceiling",dp:8});
  assert.deepEqual(terrainRegionData({kind:"slope",direction:180,steepSideways:true}),{kind:"slope",direction:180,mph:5,steepSideways:true});
  assert.deepEqual(terrainFormData({kind:"ceiling",ceilingDp:""}),{kind:"ceiling"});
  assert.deepEqual(terrainFormData({kind:"ceiling",ceilingDp:"7"}),{kind:"ceiling",dp:7});
  assert.deepEqual(terrainFormData({kind:"slope",downhill:"180",steepSideways:true}),{kind:"slope",direction:180,steepSideways:true});
  assert.equal(terrainFormValues({kind:"ceiling",dp:7}).ceilingDp,7);
  assert.equal(terrainFormValues({kind:"slope",direction:180,mph:5,steepSideways:true}).steepSideways,true);
  assert.match(describeTerrain({kind:"ceiling",dp:5}),/5 DP threshold/);
  assert.match(describeTerrain({kind:"slope",direction:180,mph:5,steepSideways:true}),/sideways crash check/);
  const view=terrainRegionFormView({source:{shapes:[rect(0,0,100,100)]},isGM:true,values:{kind:"woods"}});
  assert.equal(view.show.woods,true);assert.equal(view.problem,"");

  const r=terrainRegion("Swamp",null);
  for(const tag of [{kind:"woods"},{kind:"brush"},{kind:"hole"},{kind:"pit"},{kind:"ceiling"}]) {
    await assert.rejects(configureTerrainRegion(r,tag,gm),/Road Atlases.*does not allow/);
  }
  allow("dueltrack-1986");
  await assert.rejects(configureTerrainRegion(r,{kind:"slope",direction:180,steepSideways:true},gm),/Road Atlases.*does not allow/);
  allow("dueltrack-1986",ROAD_ATLAS_PUBLICATION);
  await configureTerrainRegion(r,{kind:"woods"},gm);
  assert.deepEqual(r.source.flags["ballistic-asphalt"].terrain,{kind:"woods"});
  await configureTerrainRegion(r,{kind:"slope",direction:180,steepSideways:true},gm);
  assert.deepEqual(r.source.flags["ballistic-asphalt"].terrain,{kind:"slope",direction:180,mph:5,steepSideways:true});
});

// --- Gameplay integration tests ---

test("dense wet woods cap vehicle speed at 20 mph and slow pedestrians to half speed only when Road Atlases is allowed",async()=>{
  const pilot=driver("Pilot"),walker=driver("Walker"),car=vehicle("Car",pilot);
  game.actors.push(pilot,walker,car);
  walker.system.pedestrian={pace:"run"};
  car.system.speed=30;car.system.power={value:100,max:100};car.system.ignition={running:true,operation:{}};
  await car.createEmbeddedDocuments("Item",[{name:"Plant",type:"component",system:{kind:"plant",location:"frontPlant",durability:{value:8,max:8}}}]);
  const counter=token(car,150,500,0),foot=token(walker,500,500,0);foot.width=foot.height=0.25;
  terrainRegion("Swamp",{kind:"woods"},[rect(100,300,500,220)]);
  canvas.scene=scene;await command("start");
  // With Road Atlases OFF (default), woods have no effect.
  await command("move",car,{kind:"straight",distance:1,tokenUuid:counter.uuid,phase:phaseKey(saved)});
  assert.equal(counter.y,400);

  // With Road Atlases ON, entering woods at > 20 mph is refused, and inside woods speed cannot exceed 20 mph.
  resetGameplay();allow(ROAD_ATLAS_PUBLICATION);
  const p2=driver("Pilot"),w2=driver("Walker"),c2=vehicle("Car",p2);
  game.actors.push(p2,w2,c2);w2.system.pedestrian={pace:"run"};
  c2.system.speed=30;c2.system.power={value:100,max:100};c2.system.ignition={running:true,operation:{}};
  await c2.createEmbeddedDocuments("Item",[{name:"Plant",type:"component",system:{kind:"plant",location:"frontPlant",durability:{value:8,max:8}}}]);
  const t2=token(c2,150,500,0),f2=token(w2,500,500,0);f2.width=f2.height=0.25;
  terrainRegion("Swamp",{kind:"woods"},[rect(100,300,500,220)]);
  canvas.scene=scene;await command("start");
  await assert.rejects(command("move",c2,{kind:"straight",distance:1,tokenUuid:t2.uuid,phase:phaseKey(saved)}),/faster than 20 mph in dense wet woods/);
  await command("speed",c2,{speed:20});
  await command("move",c2,{kind:"straight",distance:1,tokenUuid:t2.uuid,phase:phaseKey(saved)});
  assert.equal(t2.y,400);
  // Pedestrian stepping into woods moves at half speed (noted in report).
  const pedReport=await command("movePedestrian",w2,{dx:0,dy:-1,tokenUuid:f2.uuid,phase:phaseKey(saved)});
  assert.match(pedReport,/half speed in dense wet woods/);
});

test("woods range penalty and light brush penalty/laser-block work in combat when Road Atlases is allowed",async()=>{
  allow(ROAD_ATLAS_PUBLICATION,"compendium-2e-1990");
  const p1=driver("P1"),p2=driver("P2"),a=vehicle("A",p1),b=vehicle("B",p2);
  game.actors.push(p1,p2,a,b);
  a.system.speed=0;b.system.speed=0;a.system.power={value:100,max:100};
  const mg=await gun(a);
  await a.createEmbeddedDocuments("Item",[{name:"Laser",type:"weapon",system:{kind:"laser",mount:"front",toHit:7,damage:"1d6",energyCost:1,maxRange:20,durability:{value:2,max:2}}}]);
  const laser=a.items.at(-1);
  await a.createEmbeddedDocuments("Item",[{name:"Plant",type:"component",system:{kind:"plant",location:"frontPlant",durability:{value:8,max:8}}}]);
  const tA=token(a,200,700,0),tB=token(b,200,200,180);
  // Light brush 2" thick between A and B (y=400..600).
  terrainRegion("Brush",{kind:"brush"},[rect(100,400,300,200)]);
  canvas.scene=scene;await command("start");
  // Laser cannot fire through brush.
  await assert.rejects(command("attack",a,{tokenUuid:tA.uuid,targetUuid:tB.uuid,itemId:laser.id,person:p1.id}),/Lasers cannot fire through light brush/);
  // Machine gun takes -2 for 2" of brush.
  const shot=await command("attack",a,{tokenUuid:tA.uuid,targetUuid:tB.uuid,itemId:mg.id,person:p1.id});
  const mods=JSON.parse(/modifiers (\{[^}]+\})/.exec(shot)[1]);
  assert.equal(mods.brush,-2);
  // Fitting radar negates the brush penalty.
  await a.createEmbeddedDocuments("Item",[{name:"Radar",type:"component",system:{kind:"radar",location:"equipment",durability:{value:1,max:1}}}]);
  saved.turn++;
  const radarShot=await command("attack",a,{tokenUuid:tA.uuid,targetUuid:tB.uuid,itemId:mg.id,person:p1.id});
  const radarMods=JSON.parse(/modifiers (\{[^}]+\})/.exec(radarShot)[1]);
  assert.equal(radarMods.brush,undefined);
});

test("pool/pit edge and road hole trigger fall checks during vehicle movement when Road Atlases is allowed",async()=>{
  allow(ROAD_ATLAS_PUBLICATION);
  const p=driver("Pilot"),car=vehicle("Car",p);game.actors.push(p,car);car.system.speed=10;
  const counter=token(car,150,500,0);
  // Pit covering y=350..480 (after 1" move north to y=400..500, 80% of counter is over pit -> auto-fall).
  terrainRegion("Pool",{kind:"pit"},[rect(100,350,200,130)]);
  canvas.scene=scene;await command("start");
  const report=await command("move",car,{kind:"straight",distance:1,tokenUuid:counter.uuid,phase:phaseKey(saved)});
  assert.match(report,/Pool \(pit edge\): 80% of the counter overlaps the opening; falls in automatically/);

  // Road hole covering whole car at end of 1" move (8 squares > 6 -> automatic fall).
  resetGameplay();allow(ROAD_ATLAS_PUBLICATION);
  const p2=driver("Pilot"),car2=vehicle("Car",p2);game.actors.push(p2,car2);car2.system.speed=10;
  const counter2=token(car2,150,500,0);
  terrainRegion("Bridge Hole",{kind:"hole"},[rect(100,380,200,150)]);
  canvas.scene=scene;await command("start");
  const holeReport=await command("move",car2,{kind:"straight",distance:1,tokenUuid:counter2.uuid,phase:phaseKey(saved)});
  assert.match(holeReport,/Bridge Hole \(road hole\): covers 8 quarter-inch squares; falls into the hole automatically/);
});

test("steep slope sideways triggers an immediate Crash Table 1 roll when turned > 15 degrees (Atlas 4, p. 48)",async()=>{
  allow("dueltrack-1986",ROAD_ATLAS_PUBLICATION);
  const p=driver("Pilot"),car=vehicle("Car",p);game.actors.push(p,car);car.system.speed=10;
  const counter=token(car,200,500,90);
  // Slope runs north/south (downhill 180); car faces east (90° -> 90° off slope > 15°).
  terrainRegion("Cliffside",{kind:"slope",direction:180,mph:15,steepSideways:true},[rect(0,300,600,400)]);
  canvas.scene=scene;await command("start");
  const report=await command("move",car,{kind:"straight",distance:1,tokenUuid:counter.uuid,phase:phaseKey(saved)});
  assert.match(report,/Cliffside \(steep slope sideways\): turned more than 15 degrees off the slope; control lost; no control die; crash table 1/);
  assert.ok(car.system.turnState.crash);
});

test("shootCeiling fires at +5 to hit and queues 1d6 top-armor and pedestrian hits when damage >= DP (Atlas 3, p. 48)",async()=>{
  allow(ROAD_ATLAS_PUBLICATION);
  const p1=driver("Shooter"),p2=driver("TargetDriver"),ped=driver("Miner"),a=vehicle("A",p1),b=vehicle("B",p2);
  game.actors.push(p1,p2,ped,a,b);
  a.system.speed=0;b.system.speed=0;ped.system.pedestrian={pace:"stationary"};
  await a.createEmbeddedDocuments("Item",[{name:"Heavy cannon",type:"weapon",system:{kind:"weapon",mount:"front",toHit:7,damage:"2d6",ammunition:{value:5,max:5},maxRange:20,durability:{value:3,max:3}}}]);
  const cannon=a.items.at(-1);
  const tA=token(a,200,600,0),tB=token(b,200,250,180),tPed=token(ped,240,290,0);tPed.width=tPed.height=0.25;
  terrainRegion("Mine Roof",{kind:"ceiling",dp:5},[rect(100,100,400,400)]);
  canvas.scene=scene;await command("start");
  // Target point (2.25, 3.0) in inches covers B (x=2.0..2.5, y=2.5..3.5) and Miner (x=2.4..2.65, y=2.9..3.15).
  // Fixture Roll defaults to 3 per die -> 2d6 attack = 6 (+5 ceiling + 1 stationary firer + 1 stationary target = 13 >= 7 hit);
  // 2d6 damage = 6 >= 5 DP -> collapses ceiling, queuing 1d6 hits on both B (top) and Miner!
  const report=await command("shootCeiling",a,{tokenUuid:tA.uuid,itemId:cannon.id,person:p1.id,x:2.25,y:3.0,phase:phaseKey(saved)});
  assert.match(report,/Mine Roof.*>= 5 DP.*ceiling debris falls/);
  assert.equal(saved.pending.length,2);
  assert.equal(saved.pending.find(h=>h.actorUuid===b.uuid).side,"top");
  assert.equal(saved.pending.find(h=>h.actorUuid===ped.uuid).personalBurst,true);
  // Resolving phase end applies the queued top-armor and pedestrian damage.
  await command("next");
  assert.ok(b.system.armor.top.value<b.system.armor.top.max||ped.system.health.value<3);
});
