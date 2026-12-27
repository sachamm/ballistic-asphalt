// SPDX-License-Identifier: GPL-3.0-only
// The corner a pushed vehicle turns about, and pushes during a maneuver (Classic pp. 19-20, Figure 10; #37).
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,driver,vehicle,token,command,scene,saved,gm,owner,observer,RegionDocument} from "./support/gameplay-fixture.mjs";
import {execute,phaseKey,encounter} from "../module/services/gameplay.mjs";
import {createTripMass} from "../module/rules/trip-mass.mjs";
import {conformToAdvance,defaultPivot,pivotChoices,pushesAgainst,PIVOT_LABELS,PUSH_PIVOTS} from "../module/rules/vehicle-impact.mjs";
import {readContacts} from "../module/rules/collision-contact.mjs";
import {counterCorners,sweptPoses} from "../module/rules/geometry.mjs";
import {obbContact} from "../module/rules/collision-geometry.mjs";

beforeEach(resetGameplay);
const counter=(x,y,rotation=0)=>({pose:{x,y,rotation},length:1,width:0.5});
const near=(a,b,within=1e-6)=>assert.ok(Math.hypot(a.x-b.x,a.y-b.y)<within,`${JSON.stringify(a)} against ${JSON.stringify(b)}`);
// counterCorners: front right, front left, rear left, rear right.
const corner=(shape,pose,name)=>counterCorners(pose,shape.length,shape.width)[["frontRight","frontLeft","rearLeft","rearRight"].indexOf(name)];
// The rammer drives north into the right side of a car that faces east.
const struck=counter(4,4,90),rammerAt=x=>counter(x,4.75),north=(shape,distance)=>sweptPoses(shape.pose,{...shape.pose,y:shape.pose.y-distance});

test("each struck place offers its own two corners, and an end the plain push as well",()=>{
  assert.deepEqual(["left","leftBack","right","rightBack"].map(side=>pivotChoices(side,"t-bone")),[["frontLeft","rearLeft"],["frontLeft","rearLeft"],["frontRight","rearRight"],["frontRight","rearRight"]]);
  assert.deepEqual(pivotChoices("rear","rear-end"),["straight","rearLeft","rearRight"]);
  assert.deepEqual(pivotChoices("front","head-on"),["straight","frontLeft","frontRight"]);
  assert.deepEqual(pivotChoices("right","rear-end"),["straight","frontRight","rearRight"]);
  // The usual result is always one of the choices offered.
  for(const type of ["t-bone","rear-end","head-on"])for(const side of ["front","rear","left","rightBack","cabBack","bedFront"])
    assert.ok(pivotChoices(side,type).includes(defaultPivot(rammerAt(4),struck,type,side)),`${type} on the ${side}`);
  assert.deepEqual(Object.keys(PIVOT_LABELS),[...PUSH_PIVOTS]);
});

test("without a choice the nearer end gives way, the front on a central hit",()=>{
  assert.equal(defaultPivot(rammerAt(4.3),struck,"t-bone","right"),"rearRight");
  assert.equal(defaultPivot(rammerAt(4),struck,"t-bone","right"),"rearRight");
  assert.equal(defaultPivot(rammerAt(3.7),struck,"t-bone","right"),"frontRight");
  assert.equal(defaultPivot(rammerAt(4),struck,"rear-end","rear"),"straight");
});

for(const [side,rotation,front,rear] of [["right",90,1,-1],["left",270,1,-1]])for(const [name,turn] of [[`front${side==="right"?"Right":"Left"}`,front],[`rear${side==="right"?"Right":"Left"}`,rear]])
  test(`a car struck on its ${side} side turns about its ${name} corner and no other point`,()=>{
    const car=counter(4,4,rotation),forward=rotation===90?1:-1,rammer=counter(4-turn*forward*0.1,4.75);
    const {end,path}=conformToAdvance(rammer,car,north(rammer,0.25),side,name);
    near(corner(car,end,name),corner(car,car.pose,name));
    assert.notEqual(end.rotation,car.pose.rotation);
    // The free end gives way northwards, ahead of the rammer.
    assert.ok(end.y<car.pose.y);
    assert.equal(path.at(-1),end);
    const contact=obbContact({...rammer,pose:{...rammer.pose,y:4.5}},{...car,pose:end});
    assert.ok(contact.contact&&contact.penetration<1e-6,"it turns only as far as the rammer needs");
  });

test("a corner in the rammer's path is carried along without a turn",()=>{
  const rammer=rammerAt(3.6),{end}=conformToAdvance(rammer,struck,north(rammer,0.5),"right","rearRight");
  assert.equal(end.rotation,90);near(end,{x:4,y:3.5});
});

test("a sharp turn in one short step is given pose by pose along its arc",()=>{
  // The rammer reaches just past the front corner, so a twentieth of an inch swings the car most of the way round.
  const rammer=rammerAt(4.22),{end,path}=conformToAdvance(rammer,struck,north(rammer,0.05),"right","frontRight");
  assert.ok(end.rotation-90>45,`turned ${end.rotation-90} degrees`);
  let from=struck.pose;
  for(const pose of path){assert.ok(pose.rotation-from.rotation<=2+1e-9);near(corner(struck,pose,"frontRight"),corner(struck,struck.pose,"frontRight"));from=pose;}
});

test("an end goes straight back unless its driver picks a corner",()=>{
  const ahead=counter(4,4),rammer=counter(4.3,5);
  const plain=conformToAdvance(rammer,ahead,north(rammer,0.5),"rear","straight").end;
  assert.equal(plain.rotation,0);near(plain,{x:4,y:3.5});
  const turned=conformToAdvance(rammer,ahead,north(rammer,0.25),"rear","rearLeft").end;
  near(corner(ahead,turned,"rearLeft"),corner(ahead,ahead.pose,"rearLeft"));
  assert.ok(turned.rotation>180,"the right side is pushed ahead, so it turns to the left");
});

test("a long push cannot pass through the struck car, and a miss leaves it alone",()=>{
  const rammer=rammerAt(4),{end}=conformToAdvance(rammer,struck,north(rammer,3),"right","rearRight");
  assert.equal(obbContact({...rammer,pose:{...rammer.pose,y:1.75}},{...struck,pose:end}).overlapping,false);
  const away=counter(6,4.75);
  assert.deepEqual(conformToAdvance(away,struck,north(away,1),"right","rearRight").end,struck.pose);
});

const car=(name,x,y,rotation=0)=>{const p=driver(`${name} pilot`),v=vehicle(name,p);game.actors.push(p,v);return token(v,x,y,rotation);};
const running=(counter,speed)=>{const s=counter.actor.system;s.speed=speed;s.handling=6;s.tripMass=createTripMass({id:"trip",mass:5000},s.rules);};
const move=(counter,distance,extra={})=>command("move",counter.actor,{tokenUuid:counter.uuid,kind:"straight",distance,...extra});
async function crash({x=400,rotation=90,y=325}={}) {
  const a=car("Rammer",x,400),b=car("Struck",400,y,rotation);
  canvas.scene=scene;await command("start");running(a,40);running(b,0);
  const report=await command("collision",a.actor,{type:"auto",sideA:"auto",sideB:"auto",tokenUuid:a.uuid,targetUuid:b.uuid});
  return {a,b,report,key:saved.collisionContacts[0].key};
}

test("the collision names the usual corner, and the struck vehicle's owner may take the other",async()=>{
  const {a,b,report,key}=await crash();
  assert.match(report,/If it is pushed, Struck does this: turn about the rear right corner/);
  assert.deepEqual(pushesAgainst(readContacts(saved.collisionContacts),b.actor.uuid,saved),[{key,rammer:a.actor.uuid,choices:["frontRight","rearRight"],pivot:"rearRight"}]);
  assert.deepEqual(pushesAgainst(readContacts(saved.collisionContacts),a.actor.uuid,saved),[]);
  const send=(user,payload={})=>execute({action:"conformPivot",actorUuid:b.actor.uuid,payload:{phase:phaseKey(encounter()),contact:key,pivot:"frontRight",...payload}},user);
  await assert.rejects(send(observer),/own this vehicle/);
  await assert.rejects(send(owner,{pivot:"rearLeft"}),/push pivot/i);
  await assert.rejects(send(owner,{phase:"earlier"}),/earlier phase/);
  await assert.rejects(execute({action:"conformPivot",actorUuid:a.actor.uuid,payload:{phase:phaseKey(encounter()),contact:key,pivot:"frontRight"}},gm),/No vehicle can push/);
  await send(owner);
  assert.equal(saved.collisionContacts[0].impact.pivot,"frontRight");
  await move(a,0.25);
  assert.ok(b.rotation>90,"its tail gives way instead of its front");
});

test("left alone, the same push takes the front away",async()=>{
  const {a,b}=await crash();await move(a,0.25);
  assert.ok(b.rotation<90);
});

test("a record saved before the choice existed is still pushed the usual way",async()=>{
  const {a,b}=await crash();delete saved.collisionContacts[0].impact.pivot;
  await move(a,0.25);assert.ok(b.rotation<90);
});

test("a post that only the turn sweeps over stops the push",async()=>{
  // The post is clear of the struck car both before the push and after its first, sharp turn.
  const post=new RegionDocument();
  Object.assign(post.source,{name:"Post",shapes:[{type:"rectangle",x:398,y:326,width:5,height:5,rotation:0,anchorX:0,anchorY:0,hole:false,gridBased:false}],flags:{"ballistic-asphalt":{terrain:{kind:"fixedObstacle",dp:80}}}});
  scene.regions.push(post);
  const {a,b,key}=await crash({x:422});
  await command("conformPivot",b.actor,{contact:key,pivot:"frontRight"});
  await assert.rejects(move(a,0.25),/The push reaches Post/);
  assert.deepEqual([a.y,b.rotation],[400,90]);
});

test("the rammer may push on through a maneuver, but not a special one",async()=>{
  for(const [kind,payload] of [["bend",{angle:15}],["drift",{drift:0.25}],["tStop",{angle:1}]]) {
    resetGameplay();const {a,b}=await crash();
    a.actor.system.speed=60;a.actor.system.turnState.spent=0;
    if(kind==="tStop"){a.actor.system.speed=a.actor.system.turnState.turnStartSpeed=30;await assert.rejects(move(a,1,{kind,...payload}),/contacts Struck/);assert.equal(b.y,325);continue;}
    await move(a,1,{kind,...payload});
    assert.ok(b.rotation<90&&a.y<400,`${kind}: the struck car gives way`);
    const shape=counter=>({pose:{x:counter.x/100,y:counter.y/100,rotation:counter.rotation},length:1,width:0.5}),contact=obbContact(shape(a),shape(b));
    assert.ok(!contact.contact||contact.penetration<0.02,`${kind}: the counters do not end on top of each other`);
  }
});

test("the sheet sends the chosen corner, and the GM's tire fire button its tire",async()=>{
  foundry.applications??={api:{HandlebarsApplicationMixin:Base=>Base},sheets:{ActorSheetV2:class{},ItemSheetV2:class{}}};
  const {BallisticActorSheet}=await import("../module/sheets/record-sheet.mjs");
  const sheet=new BallisticActorSheet(),actions=BallisticActorSheet.DEFAULT_OPTIONS.actions;
  sheet._command=(action,payload)=>({action,payload});
  const button={dataset:{contact:"a|b"},closest:selector=>selector==="[data-push-pivot]"?{querySelector:()=>({value:"frontRight"})}:null};
  assert.deepEqual(actions.conformPivot.call(sheet,null,button),{action:"conformPivot",payload:{contact:"a|b",pivot:"frontRight"}});
  assert.deepEqual(actions.tireFire.call(sheet,null,{dataset:{tire:"2",burning:"false"}}),{action:"tireFire",payload:{tire:2,burning:false}});
});
