// SPDX-License-Identifier: GPL-3.0-only
// Classic (2014) p. 24 combat effects of water and off-road ground (#13):
// tires in water are harder or impossible to target, dropped weapons used in
// water lose effect or are hidden and risk a flooded port, and an off-road
// roll does 1d-2 instead of 1d. Recorded in docs/rules-sources.md.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {submergedTireRefusal,waterPortFlooded,offroadRollDamage} from "../module/rules/terrain.mjs";
import {resetGameplay,driver,vehicle,token,command,scene,saved,gun,RegionDocument,roadDrawing} from "./support/gameplay-fixture.mjs";
import {phaseKey} from "../module/services/gameplay.mjs";

beforeEach(resetGameplay);

const rect=(x,y,width,height)=>({type:"rectangle",x,y,width,height,anchorX:0,anchorY:0,rotation:0,gridBased:false,hole:false});
function water(name,depthFeet,shape) {
  const region=new RegionDocument();
  region.name=name;region.documentName="Region";
  Object.assign(region.source,{name,shapes:[shape],flags:{"ballistic-asphalt":{terrain:{kind:"water",depthFeet}}}});
  scene.regions.push(region);return region;
}
// Dice in order for the next rolls; others use the fixture's fixed 3s.
function dice(...queue) {
  const Fixed=globalThis.Roll;
  globalThis.Roll=class extends Fixed {
    async evaluate() {
      const match=/^(\d+)d(\d+)([+-]\d+)?$/.exec(this.formula);
      if(!match||!queue.length)return super.evaluate();
      const values=Array.from({length:Number(match[1])},()=>queue.shift()??3);
      this.total=values.reduce((a,b)=>a+b,0)+Number(match[3]??0);this.dice=[{results:values.map(result=>({result,active:true}))}];return this;
    }
  };
}
// The target's counter is centred at (0.25, 0.5) in; the firer's at (0.25, 4.5) in.
const AT_TARGET=rect(0,0,100,200);
async function duel() {
  const p=driver("A"),q=driver("B"),a=vehicle("A",p),b=vehicle("B",q);game.actors.push(p,q,a,b);
  const ta=token(a,0,400,0),tb=token(b,0,0,180),weapon=await gun(a);canvas.scene=scene;
  await command("start");
  const fire=payload=>command("attack",a,{tokenUuid:ta.uuid,targetUuid:tb.uuid,itemId:weapon.id,person:p.id,side:"front",...payload});
  return {a,b,weapon,fire,ta,tb};
}

test("the rules: refusal text, port flooding on 1-2, and 1d-2 only for an off-road roll",()=>{
  assert.equal(submergedTireRefusal(["Creek","Ford"],1.5),"Tires in over a foot of water cannot be targeted (Creek, Ford: 1.5 ft).");
  assert.deepEqual([1,2,3,4,5,6].map(waterPortFlooded),[true,true,false,false,false,false]);
  assert.throws(()=>waterPortFlooded(0),/Port roll/);
  assert.equal(offroadRollDamage("1d6",true),"1d6-2");
  assert.equal(offroadRollDamage("1d6",false),"1d6");
});

test("a vehicle weapon aimed at a tire in over 6 in of water takes -2, and over a foot is refused before any shot",async()=>{
  const {weapon,fire}=await duel();
  const creek=water("Creek",1,AT_TARGET);
  assert.match(await fire({targetType:"tire",tire:0}),/"water":-2/);
  assert.equal(weapon.system.ammunition.value,19);
  creek.source.flags["ballistic-asphalt"].terrain.depthFeet=0.5;saved.turn=2;
  assert.doesNotMatch(await fire({targetType:"tire",tire:0}),/"water"/);
  creek.source.flags["ballistic-asphalt"].terrain.depthFeet=1.5;saved.turn=3;
  await assert.rejects(fire({targetType:"tire",tire:0}),error=>error.message===submergedTireRefusal(["Creek"],1.5));
  assert.equal(weapon.system.ammunition.value,18,"nothing is spent on a refused shot");
  // The body is still a target in deep water.
  assert.doesNotMatch(await fire({targetType:"body"}),/"water"/);
});

// Sacha's ruling (2026-12-24): each tire is rated by the water at its own
// position. The target faces south (rotation 180), so its front is at y = 1 in
// and its left side at x = 0.5 in: front-left (0.5, 1), front-right (0, 1),
// rear-left (0.5, 0), rear-right (0, 0); single wheels sit at x = 0.25 in.
const FRONT_HALF=rect(0,50,100,60),LEFT_HALF=rect(25,0,75,200),REAR_HALF=rect(0,0,100,50);
const CORNERS=["front-left","front-right","rear-left","rear-right"];
const tiresAt=(b,corners)=>{b.system.tires=corners.map((corner,i)=>({label:`Tire ${i+1}`,corner,value:9,max:9}));};
// Fires once a turn, so each shot in a test is a fresh firing action.
const firing=fire=>async(tire)=>{const report=await fire({targetType:"tire",tire});saved.turn++;return report;};

test("each tire is rated by the deepest water at its own position on a rotated counter",async()=>{
  const {b,fire}=await duel();tiresAt(b,CORNERS);const shoot=firing(fire);
  water("Shallows",0.75,AT_TARGET);water("Channel",2,FRONT_HALF);
  for(const tire of [0,1])await assert.rejects(fire({targetType:"tire",tire}),error=>error.message===submergedTireRefusal(["Shallows","Channel"],2));
  for(const tire of [2,3])assert.match(await shoot(tire),/"water":-2/);
});

test("water under only part of the counter leaves the dry tires unaffected, and water elsewhere does not count",async()=>{
  const {b,fire}=await duel();tiresAt(b,CORNERS);const shoot=firing(fire);
  water("Ditch",0.75,LEFT_HALF);water("Far pond",3,rect(1000,1000,100,100));
  assert.match(await shoot(0),/"water":-2/);assert.match(await shoot(2),/"water":-2/);
  assert.doesNotMatch(await shoot(1),/"water"/);assert.doesNotMatch(await shoot(3),/"water"/);
});

test("a six-wheeler's second rear pair stands at the rear corners",async()=>{
  const {b,fire}=await duel();tiresAt(b,[...CORNERS,"rear-left","rear-right"]);b.system.design.wheels=6;b.system.design.body="pickup";
  water("Ford",1.5,REAR_HALF);
  for(const tire of [2,3,4,5])await assert.rejects(fire({targetType:"tire",tire}),error=>error.message===submergedTireRefusal(["Ford"],1.5));
  assert.doesNotMatch(await fire({targetType:"tire",tire:0}),/"water"/);
});

test("cycles and trikes rate each wheel at its own position, a single wheel at the centre of its end",async()=>{
  const {b,fire}=await duel();const shoot=firing(fire);
  water("Ford",1.5,FRONT_HALF);
  b.system.design.body="lightCycle";b.system.design.wheels=2;tiresAt(b,["front","rear"]);
  await assert.rejects(fire({targetType:"tire",tire:0}),/over a foot of water/);
  assert.doesNotMatch(await shoot(1),/"water"/);
  b.system.design.body="lightTrike";b.system.design.wheels=3;tiresAt(b,["front","rear-left","rear-right"]);
  await assert.rejects(fire({targetType:"tire",tire:0}),/over a foot of water/);
  assert.doesNotMatch(await shoot(1),/"water"/);assert.doesNotMatch(await shoot(2),/"water"/);
  // A reversed trike's pair is at the front.
  b.system.design.reversed=true;tiresAt(b,["front-left","front-right","rear"]);
  for(const tire of [0,1])await assert.rejects(fire({targetType:"tire",tire}),/over a foot of water/);
  assert.doesNotMatch(await shoot(2),/"water"/);
});

test("water along one front edge reaches a reversed trike's front corner wheel but not a trike's centred front wheel",async()=>{
  const {b,fire}=await duel();const shoot=firing(fire);
  // Only the left front edge (x 0.4-1 in, y 0.5-1.1 in): the centre line x = 0.25 in stays dry.
  water("Bank",1.5,rect(40,50,60,60));
  b.system.design.body="lightTrike";b.system.design.wheels=3;tiresAt(b,["front","rear-left","rear-right"]);
  assert.doesNotMatch(await shoot(0),/"water"/);
  b.system.design.reversed=true;tiresAt(b,["front-left","front-right","rear"]);
  await assert.rejects(fire({targetType:"tire",tire:0}),/over a foot of water/);
  assert.doesNotMatch(await shoot(1),/"water"/);
});

test("a tire whose position can't be worked out is never refused on a map without water",async()=>{
  const {b,fire}=await duel();tiresAt(b,["middle"]);
  water("Far pond",3,rect(1000,1000,100,100));
  // Water elsewhere on the scene: the position is needed, cannot be found, and the whole counter is dry.
  assert.doesNotMatch(await fire({targetType:"tire",tire:0}),/"water"/);
  resetGameplay();
  const dry=await duel();tiresAt(dry.b,["middle"]);
  assert.doesNotMatch(await dry.fire({targetType:"tire",tire:0}),/"water"/);
});

test("a tire whose position can't be worked out falls back to the deepest water under the whole counter",async()=>{
  const {b,fire}=await duel();tiresAt(b,["middle"]);
  // Water under the counter's front half only; the whole-counter depth applies.
  water("Channel",2,FRONT_HALF);
  await assert.rejects(fire({targetType:"tire",tire:0}),error=>error.message===submergedTireRefusal(["Channel"],2));
  resetGameplay();
  // A tire count no layout gives (five tires, no corner recorded).
  const odd=await duel();odd.b.system.tires=Array.from({length:5},(_,i)=>({label:`Tire ${i+1}`,corner:"",value:9,max:9}));
  water("Shallows",0.75,REAR_HALF);
  assert.match(await odd.fire({targetType:"tire",tire:4}),/"water":-2/);
});

test("a tire without a recorded position takes the one its wheel count gives",async()=>{
  const {b,fire}=await duel();tiresAt(b,CORNERS);b.system.tires[3].corner="";
  water("Ditch",0.75,rect(0,0,25,50));
  assert.match(await fire({targetType:"tire",tire:3}),/"water":-2/);
});

test("a hand weapon aimed at a tire in water follows the same rule",async()=>{
  const p=driver("Walker"),q=driver("B"),b=vehicle("B",q);p.system.pedestrian={pace:"stationary"};game.actors.push(p,q,b);
  token(p,0,400,0);const target=token(b,0,0,180);canvas.scene=scene;
  await command("setupPersonal",p,{preset:"antiVehicleRifle"});const weapon=p.items.at(-1);
  await command("start");
  const creek=water("Creek",1,AT_TARGET);
  assert.match(await command("personalAttack",p,{itemId:weapon.id,targetUuid:target.uuid,targetType:"tire",tire:0}),/"water":-2/);
  creek.source.flags["ballistic-asphalt"].terrain.depthFeet=2;saved.turn=2;
  await assert.rejects(command("personalAttack",p,{itemId:weapon.id,targetUuid:target.uuid,targetType:"tire",tire:0}),error=>error.message===submergedTireRefusal(["Creek"],2));
  // Only the targeted tire's own position counts.
  b.system.tires=[{label:"Tire 1",corner:"front-left",value:9,max:9},{label:"Tire 2",corner:"front-right",value:9,max:9}];
  creek.source.shapes=[rect(25,0,75,200)];saved.turn=3;
  assert.doesNotMatch(await command("personalAttack",p,{itemId:weapon.id,targetUuid:target.uuid,targetType:"tire",tire:1}),/"water"/);
});

test("tripod fire at a tire uses the water at that tire",async()=>{
  const p=driver("Gunner"),q=driver("B"),b=vehicle("B",q);p.system.pedestrian={pace:"stationary"};game.actors.push(p,q,b);
  token(p,0,400,0);const target=token(b,0,0,180);canvas.scene=scene;
  b.system.tires=[{label:"Tire 1",corner:"front-left",value:9,max:9},{label:"Tire 2",corner:"front-right",value:9,max:9}];
  await command("setupTripod",p,{preset:"gun",initialMode:"laidDown"});const weapon=p.items.at(-1);
  await command("start");
  water("Ditch",0.75,rect(25,0,75,200));
  const fire=tire=>command("fireTripod",p,{itemId:weapon.id,targetUuid:target.uuid,targetType:"tire",tire,modifier:12});
  assert.match(await fire(0),/"water":-2/);saved.turn=2;
  assert.doesNotMatch(await fire(1),/"water"/);
});

async function dropper(preset) {
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);const t=token(a,0,400,0);canvas.scene=scene;
  await command("build",a);await command("preset",a,{preset});const weapon=a.items.at(-1);await command("start");
  return {a,p,t,weapon,drop:()=>command("attack",a,{tokenUuid:t.uuid,itemId:weapon.id,person:p.id})};
}
const AT_DROPPER=rect(0,300,100,300);

test("a flooded port destroys its shared magazine in the same save as the volley",async()=>{
  const get=game.settings.get;
  game.settings.get=(s,k)=>k==="publication-compendium-2e-1990"?true:get(s,k);
  const p=driver("Pilot"),a=vehicle("A",p);
  game.actors.push(p,a);
  const t=token(a,0,400,0);
  canvas.scene=scene;
  for(const preset of ["mine","mine","weaponLink"])await command("preset",a,{preset});
  const [first,second,link]=a.items.contents;
  await command("configureLink",a,{itemId:link.id,members:[first.id,second.id]});
  await command("magazine",a,{itemId:link.id,operation:"fitShared"});
  first.system.ammunition.value=second.system.ammunition.value=0;
  first.system.durability.value=1;
  await command("start");
  water("Creek",1,AT_DROPPER);
  dice(2,6,3);
  const report=await command("attack",a,{tokenUuid:t.uuid,itemId:link.id,person:p.id});
  assert.match(report,/Shared magazine destroyed/);
  assert.equal(first.system.durability.value,0);
  assert.equal(link.system.sharedMagazine.lost,true);
  assert.equal(link.system.sharedMagazine.value,0);
  assert.equal(scene.drawings.length,2);
});

test("oil dropped from a vehicle in water has no effect but is used up; the port roll is reported",async()=>{
  const {weapon,drop}=await dropper("oil");
  water("Creek",1,AT_DROPPER);
  const ammunition=weapon.system.ammunition.value;
  assert.match(await drop(),/^A: oil dropped in water \(Creek\) spreads and has no effect; port roll 3: no water backs up; ammunition /);
  assert.equal(scene.drawings.length,0);assert.equal(weapon.system.ammunition.value,ammunition-1);
  assert.equal(weapon.system.durability.value,weapon.system.durability.max);
});

test("mines dropped in water are placed hidden; a port roll of 1 or 2 damages the weapon by 1d-3",async()=>{
  const {weapon,drop}=await dropper("mine");
  water("Creek",1,AT_DROPPER);
  const durability=weapon.system.durability.value;
  dice(2,6);
  assert.match(await drop(),/placed mines field, hidden \(dropped in water: Creek\); port roll 2: water backs up, 1d6-3 \[6\] = 3, 3 damage to the weapon; ammunition/);
  assert.equal(scene.drawings.length,1);assert.equal(scene.drawings[0].hidden,true);
  assert.equal(scene.drawings[0].flags["ballistic-asphalt"].hazard.kind,"mine");
  assert.equal(weapon.system.durability.value,Math.max(0,durability-3));
});

test("a drop whose ammunition saves but whose port damage a hook strips is reported with its field",async()=>{
  const {a,weapon,drop}=await dropper("mine");water("Creek",1,AT_DROPPER);dice(2,6);
  const original=a.update.bind(a);a.update=async(patch,...rest)=>original(patch.items?{...patch,items:patch.items.map(({system:{durability,...system},...item})=>({...item,system}))}:patch,...rest);
  let message;try{await drop().catch(error=>{message=error.message;});}finally{a.update=original;}
  const port=weapon.system.durability.value,left=Math.max(0,port-3);
  assert.match(message,new RegExp(`saved in part; nothing was queued\\. ${weapon.name} \\(${weapon.id}\\) fired; place the mines field at \\([\\d.-]+, [\\d.-]+\\), hidden by hand; repair ${weapon.name} \\(${weapon.id}\\) system\\.durability\\.value: was ${port}, planned ${left}, now ${port}; set it to ${left}\\.$`));
});

test("a flooded port's 1d-3 never repairs the weapon, and smoke from water is placed visibly",async()=>{
  const {weapon,drop}=await dropper("smoke");
  water("Creek",1,AT_DROPPER);
  const durability=weapon.system.durability.value;
  dice(1,1);
  assert.match(await drop(),/placed smoke field in water \(Creek\); port roll 1: water backs up, 1d6-3 \[1\] = [-0-9]+, 0 damage to the weapon/);
  assert.equal(weapon.system.durability.value,durability);assert.equal(scene.drawings[0].hidden,undefined);
});

// Sacha's ruling (2026-12-24): only where the field lands matters. The dropper
// faces north at y 4-5 in; a rear drop while stationary lands behind it: oil at
// y 5-6 in, mines and spikes at y 5-5.5 in, all 0.5 in wide (x 0-0.5 in).
test("a field dropped on dry ground from a vehicle in water is unaffected, with no port roll",async()=>{
  const {weapon,drop}=await dropper("oil");
  water("Creek",1,rect(0,380,100,110));
  const durability=weapon.system.durability.value;dice(1,6);
  const report=await drop();
  assert.match(report,/^A: placed oil field; ammunition/);assert.doesNotMatch(report,/port roll|water/);
  assert.equal(scene.drawings.length,1);assert.equal(weapon.system.durability.value,durability);
});

test("a field dropped into water from a vehicle on dry ground is affected, and the port roll is made",async()=>{
  const {weapon,drop}=await dropper("oil");
  water("Pond",1,rect(0,500,100,100));
  const ammunition=weapon.system.ammunition.value;dice(2,6);
  assert.match(await drop(),/^A: oil dropped in water \(Pond\) spreads and has no effect; port roll 2: water backs up, 1d6-3 \[6\] = 3, 3 damage to the weapon; ammunition /);
  assert.equal(scene.drawings.length,0);assert.equal(weapon.system.ammunition.value,ammunition-1);
});

test("oil partly in water is placed with only its dry quarter-inch cells kept",async()=>{
  const {drop}=await dropper("oil");
  // The field is y 5-6 in; the water starts at y 5.5 in, so the front half (towards the car) is dry.
  water("Pond",1,rect(0,550,100,100));
  assert.match(await drop(),/^A: placed oil field, partly in water \(Pond\); only its dry part works; port roll 3: no water backs up; ammunition/);
  assert.equal(scene.drawings.length,1);assert.equal(scene.drawings[0].hidden,undefined);
  const dry=scene.drawings[0].flags["ballistic-asphalt"].hazard.dry;
  assert.deepEqual(dry.map(cell=>[cell.forward,cell.right,cell.length,cell.width]),[[0.375,-0.125,0.25,0.25],[0.375,0.125,0.25,0.25],[0.125,-0.125,0.25,0.25],[0.125,0.125,0.25,0.25]]);
  // A cell with any part in water is not dry.
  resetGameplay();
  const again=await dropper("oil");water("Pond",1,rect(0,540,100,100));
  await again.drop();
  assert.deepEqual(scene.drawings[0].flags["ballistic-asphalt"].hazard.dry.map(cell=>cell.forward),[0.375,0.375]);
});

// A car on the move crosses a 1 in by 0.5 in oil Drawing whose dry cells are
// given: the car's counter runs x 1.5-2 in, from y 5-6 in to y 4-5 in.
const CELL=0.25,cellAt=(forward,right)=>({forward,right,length:CELL,width:CELL});
async function crossing(field,payload={}) {
  const p=driver("Pilot"),car=vehicle("Car",p);game.actors.push(p,car);car.system.speed=10;
  const counter=token(car,150,500,0);canvas.scene=scene;await command("start");
  roadDrawing({...field,flags:{"ballistic-asphalt":{hazard:{kind:"oil",checked:[],...(field.dry?{dry:field.dry}:{})}}}});
  return command("move",car,{kind:"straight",distance:1,tokenUuid:counter.uuid,phase:phaseKey(saved),...payload});
}
// Field x 0.9-1.9 in, y 4.5-5 in, facing north: its right half (x 1.4-1.9 in) is under the car's path,
// its left half (x 0.9-1.4 in) clear of it (counters that only share an edge count as touching).
const ACROSS={x:90,y:450,rotation:0,shape:{width:100,height:50}};
const LEFT_HALF_DRY=[cellAt(0.125,-0.375),cellAt(0.125,-0.125),cellAt(-0.125,-0.375),cellAt(-0.125,-0.125)];
const RIGHT_HALF_DRY=[cellAt(0.125,0.125),cellAt(0.125,0.375),cellAt(-0.125,0.125),cellAt(-0.125,0.375)];

test("a car crossing only the wet part of a partly wet oil field is unaffected",async()=>{
  assert.doesNotMatch(await crossing({...ACROSS,dry:LEFT_HALF_DRY}),/oil/);
  // A bend over the wet part takes no oil +D2: D1 from handling 3 leaves 2.
  resetGameplay();
  const bend=await crossing({...ACROSS,dry:LEFT_HALF_DRY},{kind:"bend",angle:15});
  assert.match(bend,/handling 2;/);assert.doesNotMatch(bend,/oil/);
});

test("a car crossing only the dry part of a partly wet oil field meets the oil",async()=>{
  assert.match(await crossing({...ACROSS,dry:RIGHT_HALF_DRY}),/Car, oil: direct contact/);
  // A bend over the dry part takes the oil +D2: D3 from handling 3 leaves 0.
  resetGameplay();
  assert.match(await crossing({...ACROSS,dry:RIGHT_HALF_DRY},{kind:"bend",angle:15}),/handling 0;/);
});

test("a car crossing both parts meets the oil, and a field saved without dry cells covers its whole rectangle",async()=>{
  // Field x 1.25-2.25 in: the car covers its cells either side of the centre line.
  assert.match(await crossing({...ACROSS,x:125,dry:[cellAt(0.125,0.125),cellAt(-0.125,0.125)]}),/Car, oil: direct contact/);
  resetGameplay();
  assert.match(await crossing(ACROSS),/Car, oil: direct contact/);
});

test("the dry cells turn with a rotated field",async()=>{
  // Facing east, centred at (1.8, 4.75) in: forward is +x, so the cells run x 1.3-2.3 in and the last (x 2.05-2.3 in) misses the car.
  const EAST={x:155,y:425,rotation:90,shape:{width:50,height:100}};
  assert.doesNotMatch(await crossing({...EAST,dry:[cellAt(0.375,-0.125),cellAt(0.375,0.125)]}),/oil/);
  resetGameplay();
  assert.match(await crossing({...EAST,dry:[cellAt(0.125,-0.125),cellAt(0.125,0.125)]}),/Car, oil: direct contact/);
});

test("a pedestrian checks oil only on a partly wet field's dry cells",async()=>{
  const p=driver("Walker");game.actors.push(p);const t=token(p,100,400,0);canvas.scene=scene;await command("start");
  // Three squares east of the walker; only the middle one is dry.
  roadDrawing({x:t.x+25,y:t.y,rotation:0,shape:{width:75,height:25},flags:{"ballistic-asphalt":{hazard:{kind:"oil",dry:[cellAt(0,0)]}}}});
  assert.doesNotMatch(await command("movePedestrian",p,{dx:1,dy:0}),/oil|target/);
  assert.equal(p.system.pedestrian.oilSteps??0,0);
  await command("next");
  assert.match(await command("movePedestrian",p,{dx:1,dy:0}),/target 5; remained/);
  assert.equal(p.system.pedestrian.oilSteps,1);
});

test("mines are hidden only when the whole field is in water",async()=>{
  const {drop}=await dropper("mine");
  water("Pond",1,rect(0,525,100,100));
  assert.match(await drop(),/placed mines field partly in water \(Pond\); port roll 3/);
  assert.equal(scene.drawings[0].hidden,undefined);
  resetGameplay();
  const again=await dropper("mine");
  water("Pond",1,rect(0,500,100,50));
  assert.match(await again.drop(),/placed mines field, hidden \(dropped in water: Pond\)/);
  assert.equal(scene.drawings[0].hidden,true);
});

test("smoke and paint work in water the vehicle can drive in and are refused past its depth limit, nothing spent",async()=>{
  for(const [preset,suspension,depth,refused] of [["smoke","heavy",1.5,false],["smoke","heavy",2,true],["tearGasSmoke","heavy",1.5,false],["tearGasSmoke","heavy",2,true],["paint","heavy",1.5,false],["paint","heavy",1.75,true],["smoke","offroad",3,false],["smoke","offroad",3.5,true],["paint","offroad",2,false],["paint","offroad",3.25,true]]) {
    resetGameplay();
    const {a,weapon,drop}=await dropper(preset);a.system.design.suspension=suspension;
    water("River",depth,AT_DROPPER);
    const ammunition=weapon.system.ammunition.value,label=`${preset}, ${suspension}, ${depth} ft`;
    if(refused) {
      await assert.rejects(drop(),new RegExp(`^Error: ${{smoke:"Smoke",paint:"Paint",tearGasSmoke:"Tear gas"}[preset]} works only in water the vehicle can drive in; this vehicle is in ${depth} ft of water \\(its limit is ${suspension==="offroad"?3:1.5} ft\\)`),label);
      assert.equal(weapon.system.ammunition.value,ammunition,label);assert.equal(scene.drawings.length,0,label);
    } else {
      assert.match(await drop(),new RegExp(`placed ${preset==="tearGasSmoke"?"tear gas":preset} field in water \\(River\\); port roll`),label);
      assert.equal(scene.drawings.length,1,label);
    }
  }
});

test("dropped weapons out of water are unchanged",async()=>{
  const {drop}=await dropper("oil");
  water("Pond",1,rect(1000,1000,100,100));
  assert.match(await drop(),/^A: placed oil field; ammunition/);
  assert.equal(scene.drawings.length,1);assert.equal(scene.drawings[0].hidden,undefined);
});

async function rolling(surface) {
  const p=driver("Pilot"),a=vehicle("Car",p);game.actors.push(p,a);const t=token(a,0,400,0);canvas.scene=scene;
  await command("build",a);await command("start");a.system.speed=10;
  a.system.conditions={...a.system.conditions,surface};
  return {a,t};
}

test("a roll off-road does 1d-2 to the side that hits the ground, never less than 0",async()=>{
  for(const [surface,face,expected] of [["offroad",4,2],["offroad",1,0],["paved",4,4]]) {
    resetGameplay();
    const {a,t}=await rolling(surface);
    const armor=a.system.armor.right.value;
    a.system.turnState.crash={kind:"roll",total:11,direction:1,travelHeading:0,damage:"1d6",firePenalty:null};
    dice(face);
    await command("crash",a,{tokenUuid:t.uuid});
    assert.equal(armor-a.system.armor.right.value,expected,`${surface}, die ${face}`);
  }
});

test("an off-road roll onto the underbody does 1d-2 to each tire, never healing one",async()=>{
  const {a,t}=await rolling("offroad");
  const tires=a.system.tires.map(tire=>tire.value);
  a.system.turnState.crash={kind:"roll",total:11,direction:1,travelHeading:0,damage:"1d6",firePenalty:null,started:true};
  a.system.turnState.rollSide=3;
  dice(4,1,6,2);
  await command("crash",a,{tokenUuid:t.uuid});
  assert.deepEqual(a.system.tires.map(tire=>tire.value),tires.map((value,index)=>value-[2,0,4,0][index]));
});

test("burning oil dropped in water ignites but disperses: no field, and the shot is used",async()=>{
  const {weapon,drop}=await dropper("burningOil");
  water("Creek",1,AT_DROPPER);
  const ammunition=weapon.system.ammunition.value;
  assert.match(await drop(),/^A: burning oil dropped in water \(Creek\) ignites but disperses and has no effect; port roll 3/);
  assert.equal(scene.drawings.length,0);assert.equal(weapon.system.ammunition.value,ammunition-1);
});

test("a tire index the vehicle doesn't have is refused before any position is worked out",async()=>{
  const {tireWaterTargeting}=await import("../module/services/terrain-regions.mjs");
  const {tb}=await duel();
  const unused=()=>{throw new Error("tokenPose should not be read");};
  for(const tire of [4,-1,1.5,undefined])assert.throws(()=>tireWaterTargeting(tb,{tokenPose:unused},tire),/The targeted tire is not on this vehicle\./);
});

test("mines are hidden only when every cell is wholly in water: a thin strip or a dry sliver leaves them visible",async()=>{
  // The field is x 0-0.5 in, y 5-5.5 in, in four quarter-inch cells.
  // A thin strip along its centre line (x 0.2-0.3 in) touches every cell, so no cell is dry, but most of it is.
  const {drop}=await dropper("mine");
  water("Rill",1,rect(20,450,10,150));
  assert.match(await drop(),/placed mines field partly in water \(Rill\); port roll 3/);
  assert.equal(scene.drawings[0].hidden,undefined);
  // Water from y 5.05 in reaches into every cell, leaving a dry sliver along the near edge.
  resetGameplay();
  const sliver=await dropper("mine");water("Pond",1,rect(0,505,100,100));
  assert.match(await sliver.drop(),/placed mines field partly in water \(Pond\)/);
  assert.equal(scene.drawings[0].hidden,undefined);
  // Two touching Regions, each over one column of cells, cover it together.
  resetGameplay();
  const halves=await dropper("mine");water("West",1,rect(0,450,25,150));water("East",1,rect(25,450,25,150));
  assert.match(await halves.drop(),/placed mines field, hidden \(dropped in water: West, East\)/);
  assert.equal(scene.drawings[0].hidden,true);
});

// A car whose counter (x 1.5-2 in, y 5-6 in) starts over the front of a 1 in field at y 5.6-6.6 in; moving
// 1 in north never reaches the field's rear half (y 6.1-6.6 in).
const UNDER_START={x:150,y:560,rotation:0,shape:{width:50,height:100}};
const START_CELLS=[cellAt(0.375,-0.125),cellAt(0.375,0.125)],CLEAR_CELLS=[cellAt(-0.125,-0.125),cellAt(-0.125,0.125),cellAt(-0.375,-0.125),cellAt(-0.375,0.125)];

test("a vehicle starting on a partly wet oil field meets the oil only if it starts on a dry cell",async()=>{
  const wet=await crossing({...UNDER_START,dry:CLEAR_CELLS},{kind:"bend",angle:15});
  assert.match(wet,/handling 2;/);assert.doesNotMatch(wet,/oil/);
  resetGameplay();
  const dry=await crossing({...UNDER_START,dry:START_CELLS},{kind:"bend",angle:15});
  assert.match(dry,/handling 0;/);assert.match(dry,/Car, oil: direct contact/);
});

// A 2 in burning-oil field (y 4-6 in) under and behind a stationary car (y 4-5 in).
async function standing(dry) {
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);token(a,0,400,0);canvas.scene=scene;
  roadDrawing({x:0,y:400,rotation:0,shape:{width:50,height:200},flags:{"ballistic-asphalt":{hazard:{kind:"burningOil",checked:[],dry}}}});
  await command("start");return {a,report:await command("next")};
}
const cells=(forwards)=>forwards.flatMap(forward=>[cellAt(forward,-0.125),cellAt(forward,0.125)]);

test("burning oil on a partly wet field burns a stationary car only over its dry cells",async()=>{
  // The dry cells start at y 5.25 in, clear of the car (a shared edge would count as contact).
  const wet=await standing(cells([-0.375,-0.625,-0.875]));
  assert.doesNotMatch(wet.report,/burning oil/);assert.equal(wet.a.system.armor.underbody.value,20);
  resetGameplay();
  const dry=await standing(cells([0.875]));
  assert.match(dry.report,/burning oil: direct contact/);assert.equal(dry.a.system.armor.underbody.value,19);
});

// A plain laser from A (y 4-5 in) at B (y 0-1 in) along x = 0.25 in, across a 1 in by 0.5 in field at
// y 2-2.5 in spanning x -0.15 to 0.85 in: the line runs through its second cell from the left.
async function laserAcross(hazard) {
  const p=driver("Pilot A"),q=driver("Pilot B"),a=vehicle("A",p),b=vehicle("B",q);game.actors.push(p,q,a,b);
  await command("preset",a,{preset:"infraredLaser"});await command("build",a);
  const weapon=a.items[0],ta=token(a,0,400,0),tb=token(b,0,0,180);weapon.system.infrared=false;
  roadDrawing({x:-15,y:200,rotation:0,shape:{width:100,height:50},flags:{"ballistic-asphalt":{hazard:{checked:[],...hazard}}}});
  await command("start");
  return command("attack",a,{tokenUuid:ta.uuid,targetUuid:tb.uuid,itemId:weapon.id,side:"front",person:p.id,modifier:10});
}
const LINE_WET=[cellAt(0.125,0.125),cellAt(0.125,0.375),cellAt(-0.125,0.125),cellAt(-0.125,0.375)];
const LINE_DRY=[cellAt(0.125,-0.125),cellAt(-0.125,-0.125)];

test("burning oil on a partly wet field clouds a line only over its dry cells, and its smoke covers the whole field",async()=>{
  assert.match(await laserAcross({kind:"burningOil",dry:LINE_WET}),/A, Infrared laser → B: .*"visibility":0,.*damage queued/,"no cloud crossed");
  resetGameplay();
  // Only a cloud over every line to the target stops the beam: it may be aimed at any part of the car (Classic p. 25).
  assert.match(await laserAcross({kind:"burningOil",dry:LINE_DRY}),/damage queued/);
  resetGameplay();
  await assert.rejects(laserAcross({kind:"burningOil",dry:[...LINE_DRY,...LINE_WET,cellAt(0.125,-0.375),cellAt(-0.125,-0.375)]}),/blocks this laser/);
  // Burnt out (the encounter starts at turn 1 phase 1, stamp 0): smoke over the whole field, wet part included.
  resetGameplay();
  await assert.rejects(laserAcross({kind:"burningOil",sourceKind:"burningOil",ignites:0,burnsOut:0,expiresPhase:300,dry:LINE_WET}),/blocks this laser/);
  resetGameplay();
  assert.match(await laserAcross({kind:"burningOil",sourceKind:"burningOil",ignites:0,burnsOut:1,expiresPhase:300,dry:LINE_WET}),/A, Infrared laser → B: .*"visibility":0,.*damage queued/,"no cloud crossed");
});

test("smoke whose every cell touches water still reads as in water; only mines and spikes take the stricter test",async()=>{
  // The field starts at y 5 in; the water at y 5.05 in reaches into every cell, leaving a dry sliver.
  const {drop}=await dropper("smoke");
  water("Pond",1,rect(0,505,100,200));
  assert.match(await drop(),/placed smoke field in water \(Pond\)/);
});
