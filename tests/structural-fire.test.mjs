// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {setRuleset,resetGameplay,driver,vehicle,token,scene,RegionDocument,mergePath,command,saved,gun,phases,roadDrawing,mixedLinkCar} from "./support/gameplay-fixture.mjs";
import {openingHit,buildingMiss} from "../module/rules/structural-fire.mjs";

beforeEach(()=>{resetGameplay();canvas.scene=scene;});
const ID="ballistic-asphalt";
const terrain=r=>r.source.flags[ID].terrain;
function box(x,y,width,height,dp=3,collapseAt=4,heightFeet=10) {
  const region=new RegionDocument();
  Object.assign(region,{documentName:"Region",name:"Shed"});
  Object.assign(region.source,{name:region.name,shapes:[{type:"rectangle",x,y,width,height}],
    flags:{[ID]:{terrain:{kind:"fixedObstacle",heightFeet,dp,...(collapseAt?{wall:"heavy",collapseAt,breaches:[]}:{})}}}});
  region.update=async patch=>{for(const [path,value] of Object.entries(patch))mergePath(region.source,path,value);return region;};
  scene.regions.push(region);return region;
}

async function setup(extra=()=>{}){
  const p=driver("Firer"),a=vehicle("Car",p);
  game.actors.push(p,a);const source=token(a,400,1200,0),w=await gun(a);
  await extra(source,w,a);
  await command("setBuildingScenario",null,{enabled:true});
  await command("start");
  return (args={})=>command("attack",a,{tokenUuid:source.uuid,person:p.id,itemId:w.id,targetType:"ground",structure:"building",groundX:4.25,groundY:9,...args});
}

test("wall DP protects the opening until the margin reaches two",()=>{
  assert.deepEqual(openingHit(10,6,1),{wall:10,person:4});
  assert.deepEqual(openingHit(10,12,0),{wall:10,person:0});
  assert.deepEqual(openingHit(10,12,2),{wall:10,person:10});
  assert.deepEqual([1,2,3,4,5,6].map(d=>buildingMiss(0,10,d).elevation),[20,20,30,30,undefined,undefined]);
});

test("a building includes the stationary bonus and shares the struck wall with the neighboring Region",async()=>{
  const near=box(300,800,250,200,8),other=box(300,1000,250,400,3),fire=await setup();
  const report=await fire();
  assert.match(report,/"location":10/);assert.match(report,/"stationaryTarget":0/);
  assert.equal(terrain(other).breaches[0].run,0);
  assert.equal(terrain(near).breaches[0].run,2);
});

test("a smaller hit leaves the wall untouched",async()=>{
  const r=box(300,800,250,200,4),fire=await setup();
  assert.match(await fire(),/Wall holds/);assert.equal(terrain(r).breaches.length,0);
});

test("linked vehicle guns both damage a lamppost at -6",async()=>{
  const {link,weapons,a,p,source}=await mixedLinkCar("Guns",{guns:2});
  link.system.linkMembers=weapons.map(w=>w.id);
  const r=box(10,180,30,40,15,null);
  const report=await command("attack",a,{itemId:link.id,person:p.id,tokenUuid:source.uuid,targetType:"ground",groundX:0.25,groundY:2,structure:"lamppost",modifier:10});
  assert.match(report,/"location":-6/);assert.equal(terrain(r).dp,9);
});

test("consecutive vehicle shots at one lamppost track its Region across aim points",async()=>{
  const post=box(400,880,50,40,15,null);
  let weapon;
  const fire=await setup((source,w)=>{weapon=w;});
  const uuid="Scene."+scene.id+".Region."+post.id;
  assert.match(await fire({structure:"lamppost",modifier:10}),/"sustained":0/);
  assert.deepEqual([weapon.system.lastTarget,weapon.system.sustained],[uuid,1]);
  await phases(5);
  assert.match(await fire({structure:"lamppost",groundX:4.3,modifier:10}),/"sustained":1/);
  assert.deepEqual([weapon.system.lastTarget,weapon.system.sustained],[uuid,2]);
  assert.equal(terrain(post).dp,9);
});

test("a horizontal miss hits an intervening building",async()=>{
  const r=box(300,400,250,200);
  const walker=driver("Walker");walker.system.pedestrian={pace:"stationary"};game.actors.push(walker);
  const target=token(walker,400,800,0),fire=await setup();
  const report=await fire({targetType:"body",targetUuid:target.uuid,carryMiss:true,modifier:-20});
  assert.match(report,/wall damage 3/);assert.equal(terrain(r).breaches.length,1);
});

test("a collapse reaches loose DP-rated equipment and a second story, but spares the roof",async()=>{
  const r=box(300,800,250,200,1,1,20),gear=box(390,820,30,30,7,null);
  const upper=driver("Upstairs"),roof=driver("Roof");
  for(const person of [upper,roof])person.system.pedestrian={pace:"stationary"};
  game.actors.push(upper,roof);
  token(upper,435,810,0).elevation=10;token(roof,440,820,0).elevation=20;
  const fire=await setup(),report=await fire();
  assert.match(report,/collapsed/);assert.equal(terrain(r).kind,"rubble");
  assert.equal(terrain(gear).dp,4);
  assert.deepEqual(saved.pending.map(hit=>hit.actorUuid),[upper.uuid]);
});

test("collapse checks climb and flight heights, with the scene floor as a minimum",async()=>{
  const {collapseHits}=await import("../module/services/building-collapse.mjs");
  const {tokenPose}=await import("../module/services/gameplay.mjs");
  const climber=driver("Climber"),pilot=driver("Pilot"),craft=vehicle("Aircraft",pilot),upper=driver("Upper floor");
  await setup();
  climber.system.pedestrian={climb:{encounter:saved.id,height:15,top:30}};
  craft.system.turnState.heli={airborne:true,altitude:1};
  token(climber,400,800,0);token(craft,400,800,0);
  scene.levels.set("upper",{elevation:{bottom:10,top:20}});
  token(upper,400,800,0).level="upper";
  const collapse={dice:[3],span:{low:10,high:30},level:"defaultLevel0000",
    footprint:[{x:3,y:8},{x:6,y:8},{x:6,y:10},{x:3,y:10}]};
  const victims=()=>collapseHits(scene,collapse,{tokenPose,aboard:new Set(),riders:()=>[]}).map(hit=>hit.actorUuid);
  assert.deepEqual(victims(),[climber.uuid,craft.uuid,upper.uuid]);
  craft.system.turnState.heli.altitude=2;
  climber.system.pedestrian.climb.height=30;
  assert.deepEqual(victims(),[upper.uuid]);
});

async function inOpening({dp=2,elevation=0,softOnly=false}={}){
  const r=box(300,800,250,200,dp,4,40);
  const person=driver("Leaning");person.system.pedestrian={pace:"stationary",cover:"peeking"};game.actors.push(person);
  const target=Object.assign(token(person,412,975,0),{width:0.25,height:0.25,elevation});
  const fire=await setup((source,w)=>{w.system.softOnly=softOnly;});
  return {r,person,shoot:modifier=>fire({targetType:"body",targetUuid:target.uuid,modifier,carryMiss:true})};
}

test("a pedestrian leaning into an opening gets wall protection until a hit beats the target by two",async()=>{
  for(const [dp,modifier,amount,breaches] of [[2,5,1,1],[4,5,0,0],[4,7,3,0],[2,7,3,1]]){
    resetGameplay();canvas.scene=scene;
    const {shoot,r}=await inOpening({dp}),report=await shoot(modifier);
    assert.equal(saved.pending[0]?.amount??0,amount,report);
    assert.equal(terrain(r).breaches.length,breaches,report);
  }
});

test("a soft-only round can hit the leaning person without breaching the wall",async()=>{
  const {r,shoot}=await inOpening({softOnly:true});
  const report=await shoot(10);
  assert.equal(terrain(r).breaches.length,0,report);
  assert.ok(saved.pending.length,report);
});

test("an upward miss hits a wall two stories higher if it extends that high",async()=>{
  const {r,shoot}=await inOpening({elevation:10});
  const report=await shoot(-20);
  assert.match(report,/2 stories higher .*30 ft/);
  assert.equal(terrain(r).breaches.length,1,report);
  assert.deepEqual(saved.pending,[]);
});

for(const tripod of [false,true])for(const structure of ["building","lamppost"])for(const ruleset of ["classic-2014","deluxe-1985"])
test(`${ruleset} ${tripod?"tripod":"hand weapon"} natural 12 against a ${structure}`,async()=>{
  resetGameplay({ruleset});canvas.scene=scene;
  const get=game.settings.get;
  game.settings.get=(scope,key)=>["publication-deluxe-1985","criticalHits"].includes(key)?true:get(scope,key);
  const wall=box(300,800,250,200,structure==="building"?5:8,structure==="building"?4:null);
  const p=driver("Firer");p.system.pedestrian={pace:"stationary"};game.actors.push(p);token(p,400,1200,0);
  await command(tripod?"setupTripod":"setupPersonal",p,{preset:tripod?"gun":"antiVehicleRifle"});
  const itemId=p.items.at(-1).id;
  if(tripod)await command("changeTripod",p,{itemId,mode:"laidDown"});
  await command("setBuildingScenario",null,{enabled:true});await command("start");
  globalThis.Roll=class extends Roll {
    async evaluate(){
      await super.evaluate();
      if(this.formula==="2d6"){this.total=12;for(const die of this.dice[0].results)die.result=6;}
      return this;
    }
  };
  const report=await command(tripod?"fireTripod":"personalAttack",p,{itemId,modifier:20,targetType:"ground",structure,groundX:4.25,groundY:9});
  const deluxe=ruleset==="deluxe-1985";
  if(structure==="building")assert.equal(terrain(wall).breaches.length,deluxe?1:0,report);
  else assert.equal(terrain(wall).dp,deluxe?2:5,report);
  if(tripod)assert.match(report,deluxe?/6 damage to the structure/:/3 damage to the structure/);
});

for(const tripod of [false,true])for(const aim of ["building","lamppost","opening","miss"])test((tripod?"tripod":"hand weapon")+" against "+aim,async()=>{
  const r=box(300,800,250,200,aim==="lamppost"?8:2,aim==="lamppost"?null:4);
  const p=driver("Firer");p.system.pedestrian={pace:"stationary"};game.actors.push(p);token(p,400,1200,0);
  await command(tripod?"setupTripod":"setupPersonal",p,{preset:tripod?(aim==="lamppost"?["gun","gun"]:"gun"):"antiVehicleRifle"});
  const weapon=p.items.at(-1);
  if(tripod)await command("changeTripod",p,{itemId:weapon.id,mode:"laidDown"});
  let args;
  if(aim==="opening"||aim==="miss"){
    const person=driver("Walker");person.system.pedestrian={pace:"stationary",cover:aim==="opening"?"peeking":"open"};game.actors.push(person);
    const t=Object.assign(token(person,412,aim==="opening"?975:1050,0),{width:0.25,height:0.25});
    args={targetUuid:t.uuid,targetType:"body",carryMiss:true};
  }else args={targetType:"ground",structure:aim,groundX:4.25,groundY:9};
  await command("setBuildingScenario",null,{enabled:true});await command("start");
  const report=await command(tripod?"fireTripod":"personalAttack",p,{itemId:weapon.id,modifier:aim==="miss"?-20:20,...args});
  if(aim==="lamppost"&&tripod)assert.equal(terrain(r).dp,2,report);
  else if(aim==="lamppost")assert.ok(terrain(r).dp<8,report);
  else assert.equal(terrain(r).breaches.length,1,report);
  if(aim==="opening")assert.ok(saved.pending.length,report);
  else if(tripod&&aim!=="miss")assert.match(report,/[1-9]\d* damage to the structure/);
});

test("a throw from street level can enter a raised window",async()=>{
  const {windowBase}=await import("../module/services/structural-fire.mjs");
  const r=box(300,800,250,200);
  r.source.elevation={bottom:10,top:40};
  terrain(r).breaches.push({run:2,x:425,y:1000,width:25,angle:0});
  const source=token(driver("Thrower"),400,1200,0);
  const base=z=>windowBase(source,{x:4.25,y:12},{x:4.25,y:9.9},100,z);
  assert.throws(()=>base(0),/opening/);assert.equal(base(20).elevation,10);
  scene.levels.set("upper",{elevation:{bottom:20,top:40}});
  scene.levels.set("parallel",{elevation:{bottom:20,top:40}});
  source.level="parallel";
  assert.equal(base(20).destinationLevel,"parallel");
});

test("an unbounded legacy breach is available only on the source level",async()=>{
  const {windowBase}=await import("../module/services/structural-fire.mjs");
  const r=box(300,800,250,200);
  delete terrain(r).heightFeet;
  terrain(r).breaches.push({run:2,x:425,y:1000,width:25,angle:0});
  r.includedInLevel=id=>id==="street";
  const source=token(driver("Thrower"),400,1200,0);
  source.level="street";
  const aim=()=>windowBase(source,{x:4.25,y:12},{x:4.25,y:9.9},100,0);
  assert.equal(aim().level,"street");
  source.level="upper";
  assert.throws(aim,/opening/);
});

for(const hit of [true,false])test(hit?"a successful window throw lands on the destination level":"a missed window throw falls at the base below the opening",async()=>{
  const r=box(300,800,250,200,4,6,30);
  const p=driver("Thrower");p.system.pedestrian={pace:"stationary"};game.actors.push(p);
  scene.levels.clear();scene.levels.set("street",{elevation:{bottom:0,top:20}});
  scene.levels.set("upstairs",{elevation:{bottom:20,top:30}});
  Object.assign(token(p,400,1200,0),hit?{elevation:0,level:"street"}:{elevation:20,level:"upstairs"});
  await command("setupPersonal",p,{preset:"smokeGrenade"});
  const item=p.items.at(-1);
  await command("setGrenadeTimer",p,{itemId:item.id,delay:3});
  await command("start");
  const toss=()=>command("throwGrenade",p,{itemId:item.id,x:4.25,y:9.9,targetOffset:hit?20:0,windowThrow:true,modifier:hit?10:-10});
  await assert.rejects(toss(),/opening/);
  terrain(r).breaches.push({run:2,x:425,y:1000,width:25,angle:0});
  await toss();await phases(5);
  const g=saved.grenades[0];
  assert.equal(g.elevation,hit?20:0);
  assert.equal(g.level,hit?"upstairs":"street");
  if(!hit){
    assert.match(g.landingReport,/base of the wall/);
    assert.ok(Math.abs(g.position.y-10)<0.001);
  }
});

test("raised buildings drop debris on their base floor and include gear with null bounds",async()=>{
  const r=box(300,800,250,200,1,1,20),gear=box(390,820,30,30,7,null);
  r.source.elevation={bottom:10,top:30};gear.source.elevation={bottom:null,top:null};
  scene.levels.set("first",{elevation:{bottom:10,top:20}});
  const fire=await setup(source=>{source.elevation=25;});
  await fire();
  assert.equal(terrain(gear).dp,4);
  const piece=scene.regions.find(s=>terrain(s)?.kind==="debris").source;
  assert.equal(piece.elevation.bottom,10);assert.deepEqual(piece.levels,["first"]);
});

test("a second round through the same gap reports it without adding a new breach",async()=>{
  const {structureAim,applyStructuralFire}=await import("../module/services/structural-fire.mjs");
  const r=box(300,800,250,200),source=token(driver("Gunner"),400,1200,0);
  const wall=structureAim(source,{x:4,y:12},{x:4,y:9},"building",100);
  const hit={wall,amount:4};
  const notes=await applyStructuralFire(source,[hit,hit],[],{tokenPose:()=>({scale:100})});
  assert.match(notes[1],/existing gap/);assert.equal(terrain(r).breaches.length,1);
});

test("legacy buildings without a height use the firing level",async()=>{
  const r=box(300,800,250,200,1,1);delete terrain(r).heightFeet;
  for(const bottom of [0,10])scene.levels.set(String(bottom),{elevation:{bottom,top:bottom+10}});
  const fire=await setup(source=>{source.level="0";});
  await fire();
  assert.deepEqual(scene.regions.find(s=>terrain(s)?.kind==="debris").source.levels,["0"]);
});

test("a horizontal miss clears a short roof below both counters",async()=>{
  const shed=box(300,400,250,200);
  const walker=driver("Walker");walker.system.pedestrian={pace:"stationary"};game.actors.push(walker);
  const target=token(walker,400,800,0);target.elevation=20;
  const fire=await setup(source=>{source.elevation=20;});
  const report=await fire({targetType:"body",targetUuid:target.uuid,carryMiss:true,modifier:-20});
  assert.equal(terrain(shed).breaches.length,0,report);
});

for(const infrared of [false,true])test("smoke beyond the target "+(infrared?"attenuates infrared":"blocks a laser")+" before a wall",async()=>{
  const r=box(300,400,250,200),p=driver("Other"),other=vehicle("Other car",p);
  game.actors.push(p,other);
  const target=token(other,400,800,0);
  const fire=await setup(async(source,w,a)=>{
    Object.assign(w.system,{kind:"laser",energyCost:1,infrared});
    await a.createEmbeddedDocuments("Item",[{name:"Plant",type:"component",system:{kind:"plant",durability:{value:10,max:10}}}]);
    roadDrawing({x:350,y:650,rotation:0,shape:{type:"r",width:150,height:50},flags:{[ID]:{hazard:{kind:"smoke",created:1,checked:[]}}}});
  });
  const report=await fire({targetType:"body",targetUuid:target.uuid,carryMiss:true,modifier:-20});
  assert.match(report,infrared?/wall damage 2/:/cloud blocks the beam/);
  assert.equal(terrain(r).breaches.length,0,report);
});

for(const hand of [false,true])test((hand?"hand":"vehicle")+" burst hits pedestrians at the wall on a carried miss",async()=>{
  box(300,400,250,200);
  const p=driver("Other"),a=vehicle("Car",p),walker=driver("Walker");
  walker.system.pedestrian={pace:"stationary"};game.actors.push(p,a,walker);
  const target=token(a,400,800,0);token(walker,480,615,0);
  let fire;
  if(hand){
    const shooter=driver("Gunner");shooter.system.pedestrian={pace:"stationary"};game.actors.push(shooter);token(shooter,400,1200,0);
    await command("setupPersonal",shooter,{preset:"antiVehicleRifle"});
    const w=shooter.items.at(-1);
    Object.assign(w.system,{burst:true,burstRadius:1});
    await command("setBuildingScenario",null,{enabled:true});await command("start");
    fire=args=>command("personalAttack",shooter,{itemId:w.id,...args});
  }else fire=await setup((s,w)=>Object.assign(w.system,{burst:true,burstRadius:1}));
  const report=await fire({targetType:"body",targetUuid:target.uuid,carryMiss:true,modifier:-20});
  assert.ok(saved.pending.some(h=>h.actorUuid===walker.uuid&&h.personalBurst),report);
});

test("a shared wall above the firing floor opens on both sides",async()=>{
  const {sharedImpacts}=await import("../module/services/structural-fire.mjs");
  const a=box(300,800,250,200),b=box(300,1000,250,200);
  for(const room of [a,b])room.source.elevation={bottom:10,top:40};
  const source=token(driver("Firer"),400,1200,0);
  const shared=z=>sharedImpacts(scene,source,100,a.id,2,{x:4,y:10},z);
  assert.equal(shared(20)[0].id,b.id);assert.deepEqual(shared(0),[]);
});

test("collapse takes gear DP after direct blast damage",async()=>{
  const {blastFixedObstacles}=await import("../module/services/grenade-obstacles.mjs");
  const {scatterCollapse}=await import("../module/services/building-collapse.mjs");
  box(300,800,250,200,1,1);
  const gear=box(390,910,30,30,10,null),collapses=[];
  const grenade={id:"collapse",type:"fragmentation",position:{x:4,y:9.5}};
  const reports=await blastFixedObstacles(grenade,scene,3,{scale:100,collapses,collapseDeps:{roll:async()=>({dice:[3]})}});
  assert.equal(terrain(gear).dp,7,reports.join(" "));
  const [{target,collapse}]=collapses;
  await scatterCollapse(scene,target,collapse,grenade.id);
  assert.equal(terrain(gear).dp,4);
});

for(const preset of ["lightAntiTank","compactAntiTank"])for(const aim of ["direct","intercept","clear","classic direct","classic intercept","elevated direct","climbing direct","elevated intercept"])
test(preset+" structural burst "+aim,async()=>{
  const classic=aim.startsWith("classic"),direct=aim.endsWith("direct");
  const climbing=aim==="climbing direct",elevated=climbing||aim.startsWith("elevated");
  resetGameplay({ruleset:classic?"classic-2014":"deluxe-1985"});canvas.scene=scene;
  scene.levels.set("parallel",{});
  const wall=aim==="clear"?null:box(300,400,250,200,30,4,elevated?60:10);
  function pedestrian(name,x,y){
    const actor=driver(name);
    actor.system.pedestrian={pace:"stationary",cover:"open"};
    game.actors.push(actor);
    return Object.assign(token(actor,x,y,0),{width:0.25,height:0.25});
  }
  const shooter=pedestrian("Firer",412,1200),near=pedestrian("Near",560,650);
  pedestrian("Behind",450,540);
  pedestrian("Parallel",500,660).level="parallel";
  pedestrian("Distant",670,620);
  const target=direct?null:pedestrian("Missed",412,900);
  if(elevated){
    shooter.elevation=climbing?2.5:40;
    if(target)target.elevation=40;
    near.elevation=40;
    pedestrian("Street",560,650).elevation=0;
  }
  await command("setupPersonal",shooter.actor,{preset});
  await command("setBuildingScenario",null,{enabled:true});
  await command("start");
  if(climbing)shooter.actor.system.pedestrian.climb={encounter:saved.id,height:37.5,top:60};
  const args=direct?{targetType:"ground",structure:"building",groundX:4.25,groundY:4.1,modifier:20}
    :{targetType:"body",targetUuid:target.uuid,carryMiss:true,modifier:-20};
  const report=await command("personalAttack",shooter.actor,{itemId:shooter.actor.items.at(-1).id,...args});
  assert.deepEqual(saved.pending.map(h=>[h.actorUuid,h.amount,h.personalBurst]),classic||!wall?[]:
    [[near.actor.uuid,preset==="lightAntiTank"?3:2,true]],report);
  if(wall&&!direct)assert.match(report,preset==="lightAntiTank"?/wall damage 6/:/wall damage 3/);
  if(wall)assert.equal(terrain(wall).breaches.length,0);
});

test("an upward wall interception selects the impact floor above the missed target",async()=>{
  const {resolveMiss}=await import("../module/services/structural-fire.mjs");
  const region=box(300,400,250,200,30,4,40);
  scene.levels.set("upper",{elevation:{bottom:30,top:40}});
  const point={x:4,y:6},wall={id:region.id,point,elevation:30};
  const plan={kind:"vertical",outcomes:[null,null,{...buildingMiss(0,10,3),wall}]};
  let impact;
  await resolveMiss(plan,async()=>({total:3,dice:[3]}),"1d6",{
    scene,level:"defaultLevel0000",radius:2,half:true,hits:[],reports:[],
    burstHits:async(_scene,at,radius,_state,options)=>{
      impact={at,radius,options};
      return {hits:[],reports:[]};
    }
  });
  assert.deepEqual(impact,{at:point,radius:2,options:{ground:30,half:true,levels:["upper"]}});
});

test("fog carries into Classic as heavy rain and permits firing",async()=>{
  setRuleset("deluxe-1985");
  const fire=await setup();
  await command("setFiringWeather",null,{weather:"fog"});
  await command("end");
  assert.equal(saved.firingWeather,"fog");
  setRuleset("classic-2014");
  box(300,800,250,200);
  await command("start");
  assert.equal(saved.firingWeather,"heavyRain");
  await fire();
});

for(const [ruleset,remaining] of [["deluxe-1985",2],["classic-2014",5]])test(`vehicle structural critical uses frozen ${ruleset}`,async()=>{
  setRuleset(ruleset);
  const get=game.settings.get;
  game.settings.get=(scope,key)=>["publication-deluxe-1985","criticalHits"].includes(key)?true:get(scope,key);
  const post=box(400,880,50,40,8,null),fire=await setup();
  setRuleset(ruleset==="classic-2014"?"deluxe-1985":"classic-2014");
  globalThis.Roll=class extends Roll {
    async evaluate(){
      await super.evaluate();
      if(this.formula==="2d6"){
        this.total=12;
        for(const die of this.dice[0].results)die.result=6;
      }
      return this;
    }
  };
  const report=await fire({structure:"lamppost",modifier:10});
  assert.equal(terrain(post).dp,remaining,report);
  assert.match(report,new RegExp((8-remaining)+" damage"));
});
