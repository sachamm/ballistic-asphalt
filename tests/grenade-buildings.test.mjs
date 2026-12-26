// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,driver,vehicle,token,scene,RegionDocument,mergePath,command,saved} from "./support/gameplay-fixture.mjs";
import {configureTerrainRegion} from "../module/services/terrain-regions.mjs";
import {applyTerrainFormView,terrainFormData,terrainRegionFormView} from "../module/sheets/terrain-region-form.mjs";
import {terrainTagAdmission,sceneTerrainRegions} from "../module/rules/terrain-scene.mjs";
import {arenaWallRegions,arenaWallsBetween} from "../module/services/scene-walls.mjs";
import {blastFixedObstacles} from "../module/services/grenade-obstacles.mjs";
import {resolveGrenades} from "../module/services/grenades.mjs";

const ID="ballistic-asphalt";
const terrain=region=>region.source.flags[ID].terrain;
function building(dp=3,collapseAt=dp,x=300,y=300) {
  const region=new RegionDocument();
  Object.assign(region,{documentName:"Region",name:"Garage"});
  Object.assign(region.source,{name:region.name,shapes:[{type:"rectangle",x,y,width:250,height:200}],
    flags:{[ID]:{terrain:{kind:"fixedObstacle",wall:"heavy",heightFeet:10,dp,collapseAt,breaches:[]}}}});
  region.update=async patch=>{for(const [path,value] of Object.entries(patch))mergePath(region.source,path,value);return region;};
  scene.regions.push(region);return region;
}
beforeEach(()=>{resetGameplay();canvas.scene=scene;});
const grenade=(id="g",x=4,y=2.8)=>({id,type:"fragmentation",position:{x,y},actor:"Actor.none",scene:scene.id,
  status:"landed",fuse:"impact",activatedAt:0,landsAt:0,detonatesAt:0,level:"defaultLevel0000"});
const burst=(id,damage=3,x=4,y=2.8)=>blastFixedObstacles(grenade(id,x,y),scene,damage,{scale:100});
const blocked=(x,y1,y2)=>arenaWallsBetween({scene},{x,y:y1},{x,y:y2}).heavy.length>0;
const encounter=g=>({id:"e",turn:1,phase:1,active:true,participants:[],grenades:[g],pending:[]});
const deps={tokenPose:t=>({pose:{x:t.x/100,y:t.y/100,rotation:0},length:0.5,width:0.25,scale:100}),
  roll:async formula=>{const dice=Array(parseInt(formula)).fill(3);return {total:dice.length*3,dice};}};

test("building form defaults to one breach per DP and admits a separate collapse threshold",()=>{
  const source=building().toObject(true);
  const values={kind:"fixedObstacle",dp:"4",wall:"building",heightFeet:"10"};
  const data=terrainFormData(values);
  assert.deepEqual(data,{kind:"fixedObstacle",dp:4,wall:"heavy",heightFeet:10,collapseAt:4});
  assert.equal(terrainTagAdmission(source,data).problem,null);
  assert.equal(terrainFormData({...values,collapseAt:"15"}).collapseAt,15);
  const view=terrainRegionFormView({source,isGM:true});
  assert.ok(view.show.building);assert.equal(view.values.wall,"building");assert.equal(view.values.collapseAt,3);
  assert.match(terrainTagAdmission(source,{...data,collapseAt:0}).problem,/collapse/);
  assert.match(terrainTagAdmission(source,{...data,dp:2.5,collapseAt:2}).problem,/integer/);
  source.shapes[0].rotation=30;
  assert.match(terrainTagAdmission(source,data).problem,/unrotated/);
  const triangle={shapes:[{type:"polygon",points:[0,0,200,0,0,200]}]};
  assert.match(terrainTagAdmission(triangle,data).problem,/rectangle/);
});

test("the interior is clear and a single structural hit opens only the near wall",async()=>{
  const region=building();
  assert.equal(arenaWallRegions({scene}).length,4);
  assert.equal(blocked(400,310,490),false);
  assert.equal(blocked(400,250,350),true);
  for(const id of ["first","second"])assert.match((await burst(id,2))[0],/unharmed/);
  assert.equal(terrain(region).breaches.length,0);
  await burst("third");await burst("third");
  assert.equal(terrain(region).breaches.length,1);
  assert.deepEqual([385,400,415].map(x=>blocked(x,250,350)),[true,false,true]);
  assert.equal(blocked(400,350,550),true);
  const {regions}=sceneTerrainRegions([{...region.source,terrain:terrain(region)}],100);
  assert.equal(regions.length,5);
  assert.deepEqual(await burst("inside",6,4,4),[]);
});

test("one shared breach counts in both buildings but a collapse does not spread",async()=>{
  const first=building(3,1),second=building(5,3,550),corner=building(2,3,550,500);
  const state=encounter(grenade("shared",5.3,4));
  await resolveGrenades(state,deps);
  assert.deepEqual(terrain(first),{kind:"rubble"});
  assert.equal(terrain(second).breaches.length,1);
  assert.equal(terrain(second).breaches[0].run,3);
  assert.deepEqual(terrain(corner).breaches,[]);
});

test("collapse reuses the saved dice and cover, queues only occupants and scatters once",async()=>{
  const garage=building(3,2);
  await burst("first",3,4.75);
  const inside=driver("Inside"),outside=driver("Outside"),upper=driver("Upper"),crew=driver("Driver"),car=vehicle("Car",crew);
  game.actors.push(inside,outside,upper,crew,car);
  token(inside,400,320,0);token(outside,600,430,0);token(upper,400,350,0).level="upper";
  token(car,475,420,0);
  const state=encounter(grenade("last"));
  const report=await resolveGrenades(state,deps);
  assert.match(report.join(" "),/collapsed into rubble/);
  assert.deepEqual(terrain(garage),{kind:"rubble"});
  assert.deepEqual(state.pending.map(hit=>[hit.actorUuid,hit.amount,hit.side]),[[inside.uuid,9,undefined],[car.uuid,9,"top"]]);
  assert.equal(state.pending[1].collapseTurns,3);
  assert.equal(scene.regions.length,13);
  const retry=encounter(grenade("last"));
  await resolveGrenades(retry,{...deps,roll:()=>assert.fail("rerolled")});
  assert.deepEqual(retry.pending,state.pending);
  assert.equal(scene.regions.length,13);
});

test("a vetoed Region save queues no collapse damage or debris",async()=>{
  const garage=building(2,1),inside=driver("Inside");game.actors.push(inside);token(inside,400,320,0);
  garage.update=async()=>null;
  const state=encounter(grenade());
  await resolveGrenades(state,deps);
  assert.equal(terrain(garage).breaches.length,0);
  assert.equal(scene.regions.length,1);
  assert.deepEqual(state.pending,[]);
});

test("phase end resolves top damage before trapping survivors for the wall DP in turns",async()=>{
  const crew=driver("Driver"),car=vehicle("Car",crew);game.actors.push(crew,car);
  const t=token(car,420,350,0);
  const garage=building(2,1);
  await command("start");
  saved.grenades=[grenade()];
  const report=await command("next");
  assert.deepEqual(terrain(garage),{kind:"rubble"},report);
  assert.equal(car.system.armor.top.value,14,report);
  assert.ok(saved.collapseTraps[car.uuid]>=10);
  const exit=action=>command(action,crew,{phase:`${saved.id}:${saved.turn}:${saved.phase}`,targetUuid:t.uuid,side:"left"});
  await assert.rejects(exit("disembark"),/Rubble still traps/);
  await assert.rejects(exit("jumpFromVehicle"),/Rubble still traps/);
  saved.turn+=2;
  await assert.rejects(exit("disembark"),/Open the door/);
});

test("the far side of a shared wall stays intact when the struck side vetoes the opening",async()=>{
  const garage=building(),neighbor=building(5,3,550);
  garage.update=async()=>null;
  await resolveGrenades(encounter(grenade("shared",5.3,4)),deps);
  assert.deepEqual(terrain(neighbor).breaches,[]);
});

test("a rejected collapse roll leaves that building alone and still checks other targets",async()=>{
  const garage=building(2,1),other=building(3,3,300,70);
  const state=encounter(grenade("g",4,2.85));
  const report=await resolveGrenades(state,{...deps,roll:async formula=>{
    if(formula==="2d6")throw new Error("private rejection");
    return deps.roll(formula);
  }});
  assert.match(report.join(" "),/final breach not applied/);
  assert.doesNotMatch(report.join(" "),/private rejection/);
  assert.deepEqual(terrain(garage).breaches,[]);
  assert.equal(terrain(other).breaches.length,1);
});

test("matching walls on different scene levels do not share grenade damage",async()=>{
  const here=building(),above=building(3,3,550);
  above.levels=new Set(["upper"]);above.includedInLevel=level=>level==="upper";
  await resolveGrenades(encounter(grenade("g",5.3,4)),deps);
  assert.equal(terrain(here).breaches.length,1);
  assert.deepEqual(terrain(above).breaches,[]);
});

test("an exposed cycle rider inside takes one collapse hit despite a stray linked foot token",async()=>{
  building(2,1);
  const rider=driver("Rider"),bike=vehicle("Bike",rider);
  bike.system.design.body="cycleMedium";rider.system.seatedVehicle=bike.uuid;rider.system.onFoot=false;
  game.actors.push(rider,bike);token(bike,400,400,0);token(rider,425,425,0);
  const state=encounter(grenade());
  await resolveGrenades(state,deps);
  assert.deepEqual(state.pending.map(hit=>[hit.actorUuid,hit.amount]),[[bike.uuid,6],[rider.uuid,6]]);
});

test("switching wall type toggles the threshold and editing its rating preserves openings",async()=>{
  const garage=building();
  await burst("first");
  const source=garage.toObject(true),input={disabled:true};
  const group={dataset:{terrainField:"building"},querySelectorAll:()=>[input]};
  const root={querySelector:()=>null,querySelectorAll:()=>[group]};
  for(const wall of ["heavy","building"]){
    applyTerrainFormView(root,terrainRegionFormView({source,isGM:true,values:{wall}}));
    assert.equal(group.hidden,wall!=="building");
    assert.equal(input.disabled,group.hidden);
  }
  const values={kind:"fixedObstacle",wall:"building",heightFeet:"10",dp:"4",collapseAt:"5"};
  await configureTerrainRegion(garage,terrainFormData(values));
  assert.equal(terrain(garage).breaches.length,1);
  assert.equal(terrain(garage).dp,4);
  await assert.rejects(configureTerrainRegion(garage,terrainFormData({...values,collapseAt:"1"})),/already has enough/);
  assert.equal(terrain(garage).collapseAt,5);
});
