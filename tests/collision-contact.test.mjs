// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {counterCollisionGeometry,selectCollision,contactKey,readContacts,findContact,recordContact,pruneContacts,assertContactCapacity,MAX_CONTACTS,contactAdmission,markContactApplied} from "../module/rules/collision-contact.mjs";
import {resetGameplay,driver,vehicle,token,command,scene,saved,documents} from "./support/gameplay-fixture.mjs";

// Tabletop inches: A drives north into B's right side; B faces east.
const rammer={pose:{x:4.25,y:5,rotation:0},length:1,width:0.5};
const struck={pose:{x:4.25,y:4.3,rotation:90},length:1,width:0.5};

test("touching counters yield the geometric type, physical facings and rammer",()=>{
  assert.deepEqual(counterCollisionGeometry(rammer,struck,{speedA:40,speedB:20}),{type:"t-bone",faceA:"front",faceB:"right",rammer:"A",opposite:false});
  assert.equal(counterCollisionGeometry(rammer,{...struck,pose:{...struck.pose,y:2}}),null);
});

test("explicit GM choices win, automatic fields take geometry, and differences are reported",()=>{
  const geometry=counterCollisionGeometry(rammer,struck,{speedA:40,speedB:20});
  const automatic=selectCollision({type:"auto",sideA:"auto",sideB:"auto"},geometry);
  assert.deepEqual({type:automatic.type,sideA:automatic.sideA,sideB:automatic.sideB,opposite:automatic.opposite,reversed:automatic.reversed},{type:"t-bone",sideA:"front",sideB:"right",opposite:false,reversed:false});
  assert.deepEqual(automatic.derived,["type","sideA","sideB","opposite"]);assert.deepEqual(automatic.differences,[]);
  // The defender's border choice is entered explicitly and is kept.
  const chosen=selectCollision({type:"rear-end",sideA:"front",sideB:"rear",opposite:false},geometry);
  assert.equal(chosen.type,"rear-end");assert.deepEqual(chosen.derived,[]);
  assert.deepEqual(chosen.differences,[{field:"type",selected:"rear-end",geometry:"t-bone"},{field:"sideB",selected:"rear",geometry:"right"}]);
  // Omitted facings keep the legacy front default.
  assert.equal(selectCollision({type:"head-on"},null).sideA,"front");assert.equal(selectCollision({type:"head-on"},null).opposite,false);
});

test("automatic selection rejects missing geometry, invalid values and reversed ramming roles",()=>{
  assert.throws(()=>selectCollision({type:"auto"},null),/cannot classify/);
  assert.throws(()=>selectCollision({type:"head-on",opposite:"auto"},null),/sideswipe direction/);
  assert.throws(()=>selectCollision({type:"glancing"},null),/collision type/);
  assert.throws(()=>selectCollision({type:"head-on",sideB:"bonnet"},null),/Second collision facing/);
  assert.throws(()=>selectCollision({type:"head-on",opposite:"yes"},null),/must be true, false/);
  const geometry=counterCollisionGeometry(struck,rammer,{speedA:20,speedB:40});
  assert.equal(geometry.rammer,"B");
  assert.equal(selectCollision({type:"auto",sideA:"auto",sideB:"auto"},geometry).reversed,true);
  // An explicit ramming type cannot swap V1 and V2 either; a head-on can.
  assert.equal(selectCollision({type:"t-bone",sideA:"right",sideB:"front"},geometry).reversed,true);
  assert.equal(selectCollision({type:"rear-end"},geometry).reversed,true);
  assert.equal(selectCollision({type:"head-on"},geometry).reversed,false);
  // The GM can adjudicate a border case in favour of the first vehicle.
  const confirmed=selectCollision({type:"t-bone",sideA:"right",sideB:"front",rammerConfirmed:true},geometry);
  assert.equal(confirmed.reversed,false);assert.deepEqual(confirmed.differences.at(-1),{field:"rammer",selected:"A",geometry:"B"});
  assert.equal(selectCollision({type:"head-on",rammerConfirmed:true},geometry).differences.some(entry=>entry.field==="rammer"),false);
});

test("opposite-direction sideswipes take their direction from travel headings unless entered",()=>{
  const left={pose:{x:0,y:0,rotation:0},length:1,width:0.5},right={pose:{x:0.49,y:0,rotation:180},length:1,width:0.5};
  const geometry=counterCollisionGeometry(left,right,{speedA:30,speedB:30});
  assert.equal(geometry.type,"sideswipe");assert.equal(geometry.opposite,true);
  assert.equal(selectCollision({type:"sideswipe"},geometry).opposite,true);
  const chosen=selectCollision({type:"sideswipe",opposite:false},geometry);
  assert.equal(chosen.opposite,false);assert.deepEqual(chosen.differences.at(-1),{field:"opposite",selected:false,geometry:true});
});

test("contact records are order-invariant, replace their pair, validate and prune",async()=>{
  assert.equal(contactKey("b","a"),contactKey("a","b"));
  let records=recordContact([],{actors:["a","b"],tokens:["ta","tb"],scene:"s",turn:1,phase:2});
  records=recordContact(records,{actors:["c","a"],tokens:["tc","ta"],turn:1,phase:2});
  records=recordContact(records,{actors:["b","a"],tokens:["tb","ta"],turn:1,phase:3});
  assert.equal(records.length,2);assert.equal(findContact(records,"a","b").phase,3);assert.equal(findContact(records,"b","c"),null);
  assert.deepEqual([findContact(records,"a","b").phase,findContact(records,"a","b").status],[3,"applying"]);
  assert.equal(findContact(markContactApplied(records,"b","a"),"a","b").status,"applied");
  const pruned=await pruneContacts(records,async record=>record.actors.includes("c"));
  assert.deepEqual(pruned.map(record=>[record.key,record.status]),[[contactKey("a","c"),"applied"]]);
  assert.deepEqual(readContacts(undefined),[]);
  assert.throws(()=>readContacts({}),/contact list/);
  assert.throws(()=>readContacts([{key:"x",actors:["a","b"],tokens:["t","u"],turn:1,phase:1,status:"applied"}]),/contact record/);
  assert.throws(()=>recordContact([],{actors:["a","b"],tokens:["t"],turn:1,phase:1}),/contact record/);
  for(const bad of [{status:"done"},{status:undefined},{phase:1.5}])
    assert.throws(()=>readContacts([{key:contactKey("a","b"),actors:["a","b"],tokens:["t","u"],turn:1,phase:1,status:"applied",...bad}]),/contact record/);
});

test("a recorded pair is continued contact, and an interrupted record is reported first",()=>{
  assert.equal(contactAdmission(null),"new");
  assert.equal(contactAdmission({status:"applied"}),"continued");
  assert.equal(contactAdmission({status:"applying"}),"interrupted");
});

beforeEach(resetGameplay);
// 100 px per tabletop inch in the fixture scene; token x/y are top-left.
async function tbone() {
  const p=driver("Pilot A"),q=driver("Pilot B"),a=vehicle("Rammer",p),b=vehicle("Crossing car",q);game.actors.push(p,q,a,b);
  const source=token(a,400,450,0),target=token(b,400,380,90);canvas.scene=scene;await command("start");
  a.system.speed=40;b.system.speed=20;a.system.handling=6;b.system.handling=6;
  return {a,b,source,target,payload:{tokenUuid:source.uuid,targetUuid:target.uuid}};
}

test("an automatic collision applies the geometric type and facings and records the contact",async()=>{
  const {a,b,source,target,payload}=await tbone(),frontA=a.system.armor.front.value,rightB=b.system.armor.right.value,frontB=b.system.armor.front.value;
  const report=await command("collision",a,{...payload,type:"auto",sideA:"auto",sideB:"auto"});
  assert.match(report,/^t-bone: 40 mph impact on facings front\/right/);assert.match(report,/Taken from geometry: type, sideA, sideB\./);
  assert.ok(a.system.armor.front.value<frontA);assert.ok(b.system.armor.right.value<rightB);assert.equal(b.system.armor.front.value,frontB);
  assert.equal(b.system.speed,20,"a T-Bone does not change the struck vehicle's speed");
  assert.equal(saved.collisionContacts.length,1);assert.deepEqual(saved.collisionContacts[0].tokens,[source.uuid,target.uuid]);
});

test("a reversing vehicle that loses control in a collision crashes backwards along its travel",async()=>{
  const {a,b,source,payload}=await tbone();
  // The rammer faces away from the crossing car and backs into it, rear first.
  source.rotation=180;a.system.speed=-40;a.system.handling=-6;
  await command("collision",a,{...payload,type:"auto",sideA:"auto",sideB:"auto"});
  assert.ok(a.system.turnState.crash,"the rammer lost control");
  assert.equal(a.system.turnState.crash.travelHeading,0,"it crashes along its travel, opposite its 180° facing");
});

test("continued contact is not a new collision, and no payload flag reopens it",async()=>{
  const {a,b,payload}=await tbone();await command("collision",a,{...payload,type:"auto",sideA:"auto",sideB:"auto"});
  const armor=JSON.stringify([a.system.armor,b.system.armor]),speeds=[a.system.speed,b.system.speed];
  let dice=0;const Previous=globalThis.Roll;globalThis.Roll=class extends Previous{constructor(formula){super(formula);dice++;}};
  try {
    await assert.rejects(command("collision",a,{...payload,type:"auto",sideA:"auto",sideB:"auto"}),/remained in contact since their collision in turn 1, phase 1/);
    await assert.rejects(command("collision",b,{tokenUuid:payload.targetUuid,targetUuid:payload.tokenUuid,type:"t-bone",sideA:"right",sideB:"front"}),/not a new collision/);
    assert.equal(dice,0);assert.equal(JSON.stringify([a.system.armor,b.system.armor]),armor);assert.deepEqual([a.system.speed,b.system.speed],speeds);
  } finally {globalThis.Roll=Previous;}
  // The removed same-phase override is ignored: no value reopens a recorded contact.
  for(const newCollision of [true,1,2])await assert.rejects(command("collision",a,{...payload,type:"auto",sideA:"auto",sideB:"auto",newCollision}),/not a new collision/);
  assert.equal(JSON.stringify([a.system.armor,b.system.armor]),armor);
  assert.deepEqual(saved.collisionContacts.map(record=>record.status),["applied"]);
});

test("phase end forgets separated contacts and keeps touching ones",async()=>{
  const {a,b,target,payload}=await tbone();await command("collision",a,{...payload,type:"t-bone",sideA:"front",sideB:"right"});
  for(const car of [a,b])car.system.speed=0;
  await command("next");assert.equal(saved.collisionContacts.length,1,"still touching");
  target.y=100;await command("next");assert.deepEqual(saved.collisionContacts,[]);
  target.y=380;a.system.speed=40;b.system.speed=20;
  assert.match(await command("collision",a,{...payload,type:"auto",sideA:"auto",sideB:"auto"}),/^t-bone:/);
});

test("a geometric ram by the target must be resolved from the rammer's record",async()=>{
  const {a,b,source,target}=await tbone(),before=JSON.stringify([a.system,b.system]);
  await assert.rejects(command("collision",b,{tokenUuid:target.uuid,targetUuid:source.uuid,type:"auto",sideA:"auto",sideB:"auto"}),/shows Rammer as the ramming vehicle/);
  assert.equal(JSON.stringify([a.system,b.system]),before);assert.equal(saved.collisionContacts,undefined);
});

test("an explicit ramming type from the struck vehicle's record is also rejected",async()=>{
  const {a,b,source,target}=await tbone(),before=JSON.stringify([a.system,b.system]);
  await assert.rejects(command("collision",b,{tokenUuid:target.uuid,targetUuid:source.uuid,type:"t-bone",sideA:"right",sideB:"front"}),/resolve it from Rammer's record/);
  assert.equal(JSON.stringify([a.system,b.system]),before);
});

test("the report lists GM selections that differ from the counter geometry",async()=>{
  const {a,payload}=await tbone();
  const report=await command("collision",a,{...payload,type:"head-on",sideA:"front",sideB:"front"});
  assert.match(report,/Counter geometry: t-bone, facings front\/right\./);
  assert.match(report,/GM selection differs on type \(head-on; geometry t-bone\), sideB \(front; geometry right\)\./);
});

test("a malformed contact list stops phase advance before phase-end effects",async()=>{
  const {a,b}=await tbone();for(const car of [a,b])car.system.speed=0;
  saved.collisionContacts=[{key:"broken"}];const before=JSON.stringify({saved,actors:game.actors.map(actor=>actor.toObject())});
  await assert.rejects(command("next"),/collision contact record/);
  assert.equal(JSON.stringify({saved,actors:game.actors.map(actor=>actor.toObject())}),before);
});

test("phase end forgets a contact whose token has been removed",async()=>{
  const {a,b,target,payload}=await tbone();await command("collision",a,{...payload,type:"auto",sideA:"auto",sideB:"auto"});
  for(const car of [a,b])car.system.speed=0;documents.delete(target.uuid);
  await command("next");assert.deepEqual(saved.collisionContacts,[]);
});

async function sideswipe() {
  const p=driver("Pilot A"),q=driver("Pilot B"),a=vehicle("Northbound",p),b=vehicle("Southbound",q);game.actors.push(p,q,a,b);
  const source=token(a,400,450,0),target=token(b,449,450,180);canvas.scene=scene;await command("start");
  a.system.speed=30;b.system.speed=30;a.system.handling=6;b.system.handling=6;
  return {a,b,payload:{tokenUuid:source.uuid,targetUuid:target.uuid}};
}

test("an automatic sideswipe takes its opposite direction from the counters",async()=>{
  const {a,payload}=await sideswipe();
  const report=await command("collision",a,{...payload,type:"auto",sideA:"auto",sideB:"auto"});
  assert.match(report,/^sideswipe \(opposite direction\): 15 mph impact on facings right\/right/);
});

test("an entered sideswipe direction wins and is reported against the geometry",async()=>{
  const {a,payload}=await sideswipe();
  const report=await command("collision",a,{...payload,type:"sideswipe",sideA:"auto",sideB:"auto",opposite:false});
  assert.match(report,/^sideswipe \(same direction\): 0 mph impact/);
  assert.match(report,/GM selection differs on opposite \(same direction; geometry opposite direction\)\./);
});

test("a GM-confirmed rammer resolves a border case from the first vehicle's record",async()=>{
  const {a,b,source,target}=await tbone();
  const report=await command("collision",b,{tokenUuid:target.uuid,targetUuid:source.uuid,type:"t-bone",sideA:"front",sideB:"front",rammerConfirmed:true});
  assert.match(report,/^t-bone: 20 mph impact on facings front\/front/);assert.equal(a.system.speed,40);
  assert.match(report,/GM selection differs on .*rammer \(Crossing car; geometry Rammer\)\./);
});

test("a malformed contact list stops a collision before dice or writes",async()=>{
  const {a,b,payload}=await tbone();saved.collisionContacts="broken";const before=JSON.stringify([a.system,b.system]);
  await assert.rejects(command("collision",a,{...payload,type:"auto",sideA:"auto",sideB:"auto"}),/contact list/);
  assert.equal(JSON.stringify([a.system,b.system]),before);
});

const fakeContacts=count=>Array.from({length:count},(_,i)=>({key:contactKey(`x${i}`,`y${i}`),actors:[`x${i}`,`y${i}`],tokens:[`tx${i}`,`ty${i}`],scene:"scene",turn:1,phase:1,status:"applied"}));

test("a full contact list rejects a new pair instead of evicting a recorded contact",()=>{
  const full=fakeContacts(MAX_CONTACTS);
  assert.throws(()=>assertContactCapacity(full,"a","b"),/already recorded in contact/);
  assert.throws(()=>recordContact(full,{actors:["a","b"],tokens:["ta","tb"],turn:1,phase:1}),/already recorded in contact/);
  assert.equal(recordContact(full,{actors:["y0","x0"],tokens:["ty0","tx0"],turn:2,phase:1}).length,MAX_CONTACTS);
});

test("a full contact list stops a collision before dice or writes",async()=>{
  const {a,b,payload}=await tbone();saved.collisionContacts=fakeContacts(MAX_CONTACTS);const before=JSON.stringify([a.system,b.system,saved]);
  await assert.rejects(command("collision",a,{...payload,type:"auto",sideA:"auto",sideB:"auto"}),/already recorded in contact/);
  assert.equal(JSON.stringify([a.system,b.system,saved]),before);
});

test("a rejected token lookup at phase end drops that contact without aborting the phase",async()=>{
  const {a,b,target,payload}=await tbone();await command("collision",a,{...payload,type:"auto",sideA:"auto",sideB:"auto"});
  for(const car of [a,b])car.system.speed=0;
  const lookup=globalThis.fromUuid;globalThis.fromUuid=async uuid=>{if(uuid===target.uuid)throw new Error("lookup failed");return lookup(uuid);};
  try{const report=await command("next");assert.match(report,/Turn 1, phase 2\./);}finally{globalThis.fromUuid=lookup;}
  assert.deepEqual(saved.collisionContacts,[]);assert.equal(saved.phase,2);
});

test("phase end drops a contact whose token now represents another vehicle",async()=>{
  const {a,b,target,payload}=await tbone();await command("collision",a,{...payload,type:"auto",sideA:"auto",sideB:"auto"});
  for(const car of [a,b])car.system.speed=0;
  const q=driver("Pilot C"),c=vehicle("Replacement",q);game.actors.push(q,c);target.actor=c;
  await command("next");assert.deepEqual(saved.collisionContacts,[]);
});

test("saved contact lists reject duplicate pairs and overlong lists",()=>{
  const [record]=fakeContacts(1);
  assert.throws(()=>readContacts([record,{...record,tokens:["other","tokens"]}]),/Duplicate saved collision contact/);
  assert.throws(()=>readContacts(fakeContacts(MAX_CONTACTS+1)),/contact list/);
  assert.equal(readContacts(fakeContacts(MAX_CONTACTS)).length,MAX_CONTACTS);
});

test("a failed contact save applies nothing and the collision can be retried once",async()=>{
  const {a,b,payload}=await tbone(),before=JSON.stringify([a.system,b.system]),write=game.settings.set;
  game.settings.set=async()=>{throw new Error("settings unavailable");};
  try{await assert.rejects(command("collision",a,{...payload,type:"auto",sideA:"auto",sideB:"auto"}),/settings unavailable/);}finally{game.settings.set=write;}
  assert.equal(JSON.stringify([a.system,b.system]),before);assert.equal(saved.collisionContacts,undefined);
  await command("collision",a,{...payload,type:"auto",sideA:"auto",sideB:"auto"});
  const after=JSON.stringify([a.system.armor,b.system.armor]);assert.notEqual(after,JSON.stringify([JSON.parse(before)[0].armor,JSON.parse(before)[1].armor]));
  await assert.rejects(command("collision",a,{...payload,type:"auto",sideA:"auto",sideB:"auto"}),/not a new collision/);
  assert.equal(JSON.stringify([a.system.armor,b.system.armor]),after);
});

test("an effect failing after the contact save is reported and never applied twice",async()=>{
  const {a,b,payload}=await tbone(),update=b.update;
  b.update=async()=>{throw new Error("record locked");};
  try{await assert.rejects(command("collision",a,{...payload,type:"auto",sideA:"auto",sideB:"auto"}),/record locked.*is recorded as interrupted and may be partly applied\. Repeating the command is refused so nothing applies twice/);}finally{b.update=update;}
  assert.equal(saved.collisionContacts.length,1);const armor=JSON.stringify([a.system.armor,b.system.armor]);
  await assert.rejects(command("collision",a,{...payload,type:"auto",sideA:"auto",sideB:"auto"}),/was interrupted and may be partly applied/);
  assert.equal(JSON.stringify([a.system.armor,b.system.armor]),armor);
});

// Issue #190: the card shows the recovery context, not the failed write's own text.
for(const rejection of [new Error("record locked"),"record locked"])test(`an interrupted collision's chat text keeps a ${typeof rejection} rejection's text for the GM`,async()=>{
  const {a,b,payload}=await tbone(),update=b.update;
  b.update=async()=>{throw rejection;};
  try{await assert.rejects(command("collision",a,{...payload,type:"auto",sideA:"auto",sideB:"auto"}),error=>error instanceof Error&&/^record locked The collision \(impact .* is recorded as interrupted and may be partly applied/.test(error.message)
    &&/^The collision stopped \(the GM has the reason\)\. The collision \(impact .* is recorded as interrupted and may be partly applied\. Repeating the command is refused/.test(error.publicMessage)&&!/record locked/.test(error.publicMessage));}
  finally{b.update=update;}
});

test("phase end drops a contact whose tokens are now on different scenes",async()=>{
  const {a,b,target,payload}=await tbone();await command("collision",a,{...payload,type:"auto",sideA:"auto",sideB:"auto"});
  for(const car of [a,b])car.system.speed=0;
  target.parent={...scene,id:"other-scene"};
  await command("next");assert.deepEqual(saved.collisionContacts,[]);
});

test("an interrupted collision is never applied twice by an ordinary retry",async()=>{
  const {a,b,payload}=await tbone(),update=b.update,request={...payload,type:"auto",sideA:"auto",sideB:"auto"};
  b.update=async()=>{throw new Error("record locked");};
  try{await assert.rejects(command("collision",a,request),/record locked.*final speeds 20\/20 mph\) is recorded as interrupted and may be partly applied\. Repeating the command is refused/);}finally{b.update=update;}
  assert.equal(saved.collisionContacts[0].status,"applying");
  const armor=JSON.stringify([a.system.armor,b.system.armor]);let dice=0;const Previous=globalThis.Roll;globalThis.Roll=class extends Previous{constructor(formula){super(formula);dice++;}};
  try {
    for(const extra of [{},{newCollision:true},{rammerConfirmed:true}])
      await assert.rejects(command("collision",a,{...request,...extra}),/was interrupted and may be partly applied/);
    assert.equal(dice,0);assert.equal(JSON.stringify([a.system.armor,b.system.armor]),armor);
  } finally {globalThis.Roll=Previous;}
  // A phase end completes the GM's adjudication; still touching, it is continued contact.
  for(const car of [a,b])car.system.speed=0;await command("next");
  assert.equal(saved.collisionContacts[0].status,"applied");
  await assert.rejects(command("collision",a,request),/not a new collision/);
});

test("an interrupted reversing collision reports signed final speeds",async()=>{
  const {a,b,payload}=await rearEnd({reverse:true}),update=b.update;
  b.update=async()=>{throw new Error("record locked");};
  try{await assert.rejects(command("collision",a,payload),/final speeds -(\d+)\/\1 mph\) is recorded as interrupted/);}finally{b.update=update;}
});

test("a failed completion save leaves the contact interrupted after applying the collision once",async()=>{
  const {a,b,payload}=await tbone(),write=game.settings.set;let saves=0;
  game.settings.set=async(...args)=>{if(++saves===2)throw new Error("settings unavailable");return write(...args);};
  try{await assert.rejects(command("collision",a,{...payload,type:"auto",sideA:"auto",sideB:"auto"}),/fully applied \(final speeds 20\/20 mph\), but its record still reads as interrupted; do not reapply/);}finally{game.settings.set=write;}
  assert.equal(saved.collisionContacts[0].status,"applying");
  await assert.rejects(command("collision",a,{...payload,type:"auto",sideA:"auto",sideB:"auto"}),/was interrupted/);
});

// A follows B north and runs into its back.
async function rearEnd({reverse=false}={}) {
  const p=driver("Pilot A"),q=driver("Pilot B"),a=vehicle("Follower",p),b=vehicle("Leader",q);game.actors.push(p,q,a,b);
  // Reversing, A faces south and backs north, so its rear end leads.
  const source=token(a,400,450,reverse?180:0),target=token(b,400,355,0);canvas.scene=scene;await command("start");
  a.system.speed=reverse?-20:50;b.system.speed=reverse?0:30;a.system.handling=6;b.system.handling=6;
  return {a,b,payload:{tokenUuid:source.uuid,targetUuid:target.uuid,type:"auto",sideA:"auto",sideB:"auto"}};
}

test("an automatic rear-end uses the follower as rammer, physical facings and shared signed speed",async()=>{
  const {a,b,payload}=await rearEnd(),frontA=a.system.armor.front.value,rearB=b.system.armor.rear.value;
  const report=await command("collision",a,payload);
  assert.match(report,/^rear-end: 20 mph impact on facings front\/rear/);
  assert.ok(a.system.armor.front.value<frontA);assert.ok(b.system.armor.rear.value<rearB);
  assert.ok(a.system.speed>0);assert.equal(a.system.speed,b.system.speed,"Rear-End: both move at the summed temporary speed");
});

test("a reversing rammer strikes with its rear and keeps its reverse sign",async()=>{
  const {a,b,payload}=await rearEnd({reverse:true}),rearA=a.system.armor.rear.value,frontA=a.system.armor.front.value,rearB=b.system.armor.rear.value;
  const report=await command("collision",a,payload);
  assert.match(report,/^rear-end: 20 mph impact on facings rear\/rear/);
  assert.ok(a.system.armor.rear.value<rearA);assert.equal(a.system.armor.front.value,frontA);assert.ok(b.system.armor.rear.value<rearB);
  assert.ok(a.system.speed<0,"the reversing vehicle keeps reversing");assert.ok(b.system.speed>0);assert.equal(-a.system.speed,b.system.speed);
});

test("a struck leader cannot resolve the follower's automatic rear-end from its own record",async()=>{
  const {a,b,payload}=await rearEnd(),before=JSON.stringify([a.system,b.system]);
  await assert.rejects(command("collision",b,{...payload,tokenUuid:payload.targetUuid,targetUuid:payload.tokenUuid}),/shows Follower as the ramming vehicle/);
  assert.equal(JSON.stringify([a.system,b.system]),before);
});

test("a sideswipe preserves speed lost to swamping on both craft",async()=>{
  const {a,b,payload}=await sideswipe();
  for(const car of [a,b]) {
    car.system.amphibious={water:true};
    car.system.speed=40;
    car.system.handling=-6;
  }
  const report=await command("collision",a,{...payload,type:"auto",sideA:"auto",sideB:"auto"});
  assert.deepEqual([a.system.speed,b.system.speed],[30,30]);
  assert.match(report,/final speeds 30\/30 mph/);
});
