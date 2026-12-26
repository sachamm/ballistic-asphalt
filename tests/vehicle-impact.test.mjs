// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,driver,vehicle,token,command,scene,saved,RegionDocument} from "./support/gameplay-fixture.mjs";
import {registerGameplay,serialGM,collisionPreview} from "../module/services/gameplay.mjs";
import {createTripMass} from "../module/rules/trip-mass.mjs";
import {interiorDamage} from "../module/rules/combat.mjs";
import {impactMovement,renewedImpact,awayFrom} from "../module/rules/vehicle-impact.mjs";
import {counterCollisionGeometry,selectCollision} from "../module/rules/collision-contact.mjs";
import {vehicleMet} from "../module/rules/fall-contact.mjs";

beforeEach(resetGameplay);
const counter=(x,y,rotation=0)=>({pose:{x,y,rotation},length:1,width:0.5});
const automatic={type:"auto",sideA:"auto",sideB:"auto"};
const collision=(a,b)=>command("collision",a.actor,{...automatic,tokenUuid:a.uuid,targetUuid:b.uuid});
function car(name,x,y,rotation=0){
  const p=driver(name+" pilot"),v=vehicle(name,p);
  game.actors.push(p,v);
  return token(v,x,y,rotation);
}
function running(token,speed,mass=5000){
  const s=token.actor.system;
  s.speed=speed;s.handling=6;
  s.tripMass=createTripMass({id:"trip",mass},s.rules);
}
async function start(){
  canvas.scene=scene;await command("start");
}
const advance=(token,distance)=>command("move",token.actor,{tokenUuid:token.uuid,kind:"straight",distance});

test("successive exterior rounds preserve one result per part, then only true excess penetrates",()=>{
  const layout={near:[1,4,20].map((value,id)=>({id,value})),locations:[[{id:3,value:8}]]};
  for(const [amount,values] of [[12,[0,0,13]],[28,[0,0,0,5]]]){
    const result=interiorDamage(amount,layout,{collision:true});
    assert.deepEqual(result.changes.map(c=>c.value),values);
    assert.equal(result.events.reduce((n,event)=>n+event.loss,0),amount);
  }
});

test("figure 9 sectors distinguish a flank from an end, with either counter first",()=>{
  for(const [angle,type] of [[44,"sideswipe"],[46,"t-bone"],[134,"t-bone"],[136,"sideswipe"]]){
    const r=angle*Math.PI/180;
    const a=counter(0,0),b=counter(-0.25-Math.sin(r)*0.5-Math.abs(Math.cos(r))*0.25,0,angle);
    for(const pair of [[a,b],[b,a]])assert.equal(counterCollisionGeometry(...pair).type,type);
  }
  for(const [angle,type] of [[44,"rear-end"],[136,"head-on"]]){
    const r=angle*Math.PI/180;
    assert.equal(counterCollisionGeometry(counter(0,0),counter(0,0.5+Math.abs(Math.cos(r))*0.5+Math.sin(r)*0.25,angle)).type,type);
  }
  for(const angle of [45,135]){
    const geometry=counterCollisionGeometry(counter(0,0),counter(0,0.8,angle));
    assert.throws(()=>selectCollision(automatic,geometry),/defender/);
    assert.equal(selectCollision({...automatic,type:"t-bone"},geometry).type,"t-bone");
  }
});

test("movement belongs to the phasing participant, with strict DM comparisons",()=>{
  for(const dmA of [1,2,3]){
    const outcome={dmA,dmB:2,speedA:20,speedB:30};
    assert.equal(impactMovement("rear-end",outcome,"A").finish,dmA>2);
    assert.equal(impactMovement("t-bone",outcome,"B").finish,dmA<2);
    assert.equal(impactMovement("sideswipe",outcome,"A").finish,dmA<2);
    assert.equal(impactMovement("sideswipe",outcome,"B").finish,dmA>2);
    assert.equal(impactMovement("t-bone",{...outcome,speedA:0},"A").finish,false);
  }
  assert.deepEqual(["left","rightBack"].map(awayFrom),[-1,1]);
});

test("equal-DM rear end spends the rammer's remaining allowance without moving it",async()=>{
  const a=car("A",400,400),b=car("B",400,300);
  await start();running(a,40);running(b,20);
  await collision(a,b);
  assert.equal(a.actor.system.turnState.spent,1);
  await assert.rejects(advance(a,0.25),/insufficient movement/);
  assert.equal(a.y,400);
});

test("the rammer's next straight move pivots the struck vehicle and does not charge it twice",async()=>{
  registerGameplay();
  const a=car("A",425,400),b=car("B",400,325,90);
  await start();running(a,40);running(b,0);
  await collision(a,b);
  const armor=b.actor.system.armor.right.value;
  // As in the chat handler, the push and both Token hooks share the GM queue.
  await serialGM(()=>advance(a,0.25));
  await serialGM(()=>{});
  assert.deepEqual(saved.vehicleMeetings??[],[]);
  assert.equal(a.y,375);
  assert.ok(b.rotation<90&&b.rotation>0);
  assert.equal(b.actor.system.armor.right.value,armor);
  assert.equal(saved.collisionContacts[0].impact.shapes[1].pose.rotation,b.rotation);
});

test("a lighter sideswiper can slide along the same face, but turning into it is a fresh blow",async()=>{
  const a=car("A",400,400),b=car("B",450,400);
  await start();running(a,40,3000);running(b,20);
  await collision(a,b);
  await advance(a,0.25);
  await assert.rejects(collision(a,b),/not a new collision/);
  b.rotation=15;
  await collision(a,b);
  await assert.rejects(collision(b,a),/not a new collision/);
  assert.equal(saved.collisionContacts.length,1);
  assert.equal(renewedImpact([counter(0,0),counter(0.5,0)],[counter(0,0.3),counter(0.5,0)]),false);
});

test("a sideswipe fishtail swings both tails away without an extra direction roll",async()=>{
  const a=car("A",400,400),b=car("B",450,400);
  await start();running(a,60);running(b,60);b.rotation=180;
  a.actor.system.handling=b.actor.system.handling=-6;
  await collision(a,b);
  for(const vehicle of [a,b]){
    const crash=vehicle.actor.system.turnState.crash;
    assert.ok(crash?.kind==="fishtail"||crash?.fishtail);
    assert.equal(crash.direction,1);
  }
});

test("movement finds the first touch within a sample interval in either scene order",()=>{
  const first=counter(0,0.02),later=counter(0,0);
  for(const obstacles of [[later,first],[first,later]])
    assert.equal(vehicleMet({ground:[counter(0,1.05).pose,counter(0,1).pose]},counter(0,1.05),obstacles),first);
});

for(const tie of [false,true])test("pile-up "+(tie?"allows either simultaneous pair":"requires first touch, even across a reload"),async()=>{
  registerGameplay();
  const a=car("Mover",400,600),c=car("Later",440,tie?310:300),b=car("First",360,310);
  await start();running(a,40);running(b,0);running(c,0);
  await a.update({y:400});await serialGM(()=>{});
  assert.equal(saved.vehicleMeetings.length,2);
  registerGameplay();
  const preview=collisionPreview(a.actor,{...automatic,tokenUuid:a.uuid,targetUuid:c.uuid});
  if(tie){
    assert.match(preview.text,/Simultaneous/);
    await collision(a,c);await collision(a,b);
  } else {
    assert.equal(preview.ready,false);
    await assert.rejects(collision(a,c),/earlier contact first/);
    assert.equal(saved.collisionContacts,undefined);
    await collision(a,b);await collision(a,c);
  }
  assert.equal(saved.collisionContacts.length,2);
  assert.deepEqual(saved.vehicleMeetings,[]);
});


test("the observed T-bone victim is the mover even when the rammer is faster",async()=>{
  registerGameplay();
  const a=car("Rammer",400,400),b=car("Crossing",200,325,90);
  await start();running(a,40);running(b,20);
  await b.update({x:400});await serialGM(()=>{});
  assert.match(await collision(a,b),/Crossing's move ends here/);
  assert.equal(b.actor.system.turnState.spent,1);
  assert.equal(a.actor.system.turnState.spent,0);
});

test("a witnessed separation reopens an applied pair within the phase",async()=>{
  registerGameplay();
  const a=car("A",400,400),b=car("B",450,400);
  await start();running(a,40);running(b,20);
  await collision(a,b);
  await b.update({x:520});await serialGM(()=>{});
  assert.deepEqual(saved.collisionContacts,[]);
  await b.update({x:450});await serialGM(()=>{});
  await collision(a,b);
  assert.equal(saved.collisionContacts.length,1);
});


test("a stationary target gets no empty speed update, a cancelled real update stays interrupted",async()=>{
  const a=car("A",400,400),b=car("B",400,325,90);
  await start();running(a,40);running(b,0);
  const update=b.actor.update.bind(b.actor);
  let skipped=0;
  b.actor.update=async patch=>{
    if(Object.keys(patch).length===1&&patch["system.speed"]===b.actor.system.speed){skipped++;return undefined;}
    return update(patch);
  };
  await collision(a,b);
  assert.equal(skipped,0);assert.equal(saved.collisionContacts[0].status,"applied");
  const save=a.actor.update.bind(a.actor);
  a.actor.update=async patch=>"system.speed" in patch?undefined:save(patch);
  b.y+=10;
  await assert.rejects(collision(a,b),/interrupted/);
  assert.equal(saved.collisionContacts[0].status,"applying");
});

for(const x of [50,500,175])test(`a head-on push checks the swept path against both sides of a wall gap at x=${x}`,async()=>{
  const a=car("A",150,500),b=car("B",150,400,180);
  const wall=new RegionDocument(),terrain={kind:"fixedObstacle",wall:"heavy",dp:80,breaches:[{x,y:370,angle:0,width:50}]};
  Object.assign(wall.source,{name:"Wall",shapes:[{type:"rectangle",x:0,y:350,width:600,height:20,rotation:0,anchorX:0,anchorY:0,hole:false,gridBased:false}],flags:{"ballistic-asphalt":{terrain}}});
  scene.regions.push(wall);
  await start();running(a,40);running(b,0);
  await collision(a,b);
  if(x===175) {
    await advance(a,0.5);
    assert.equal(b.y,350);
  } else {
    await assert.rejects(advance(a,0.5),/The push reaches Wall/);
    assert.deepEqual([a.y,b.y],[500,400]);
  }
});

test("an unsaved push reports the committed movement without replaying it",async()=>{
  const a=car("A",425,400),b=car("B",400,325,90);
  await start();running(a,40);running(b,0);
  await collision(a,b);
  b.update=async()=>undefined;
  await assert.rejects(advance(a,0.25),/Do not repeat the move/);
  assert.equal(saved.movementStarted,true);
  assert.equal(a.actor.system.turnState.spent,0.25);
  assert.equal(a.y,375);assert.equal(b.y,325);
});

test("rounding a 30 degree slide inward neither blocks it nor records a fresh collision",async()=>{
  registerGameplay();
  const a=car("A",400,400,30),b=car("B",443,425,30);
  await start();running(a,40,3000);running(b,20);
  await collision(a,b);
  await serialGM(()=>advance(a,0.5));await serialGM(()=>{});
  assert.deepEqual([a.x,a.y],[425,357]);
  assert.equal(saved.collisionContacts[0].impact.shapes[0].pose.y,4.07);
  assert.deepEqual(saved.vehicleMeetings??[],[]);
  await assert.rejects(collision(a,b),/not a new collision/);
  await b.update({x:441});await serialGM(()=>{});
  await collision(a,b);
  assert.equal(saved.collisionContacts[0].status,"applied");
});
