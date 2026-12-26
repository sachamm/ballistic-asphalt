// SPDX-License-Identifier: GPL-3.0-only
// Issue #22: the sheet's read-only collision plan. It shares the command's
// admission and plan, so it gives the command's refusal, or the type, facings,
// ram dice, damage factors, speeds after and hazards the command then applies.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,driver,vehicle,token,command,scene,saved} from "./support/gameplay-fixture.mjs";
import {collisionPreview} from "../module/services/gameplay.mjs";
import {collisionPlanText,ramFormula} from "../module/rules/collision-preview.mjs";
beforeEach(resetGameplay);

// 100 px per tabletop inch in the fixture scene; token x/y are top-left.
async function tbone() {
  const p=driver("Pilot A"),q=driver("Pilot B"),a=vehicle("Rammer",p),b=vehicle("Crossing car",q);game.actors.push(p,q,a,b);
  const source=token(a,400,450,0),target=token(b,400,380,90);canvas.scene=scene;await command("start");
  a.system.speed=40;b.system.speed=20;a.system.handling=6;b.system.handling=6;
  return {a,b,source,target,payload:{tokenUuid:source.uuid,targetUuid:target.uuid}};
}
const world=()=>JSON.stringify({actors:game.actors.map(actor=>actor.toObject()),state:saved,poses:scene.tokens.map(t=>[t.x,t.y,t.rotation])});
// Every Roll is refused while `run` runs: the preview rolls nothing.
async function noDice(run) {
  const Previous=globalThis.Roll;globalThis.Roll=class{constructor(){throw new Error("Unexpected preview die");}};
  try{return await run();}finally{globalThis.Roll=Previous;}
}

test("ram formulas match the collision command's",()=>{
  assert.equal(ramFormula({count:0,modifier:0}),"0");
  assert.equal(ramFormula({count:1,modifier:-4}),"1d6-4");
  assert.equal(ramFormula({count:3,modifier:0}),"3d6");
  assert.equal(ramFormula({count:2,modifier:2}),"2d6+2");
});

test("the plan states each vehicle's damage factors, speeds after, hazards and the GM's departures from contact",()=>{
  const selected={type:"head-on",opposite:false,derived:["sideA"],differences:[{field:"type",selected:"head-on",geometry:"t-bone"},{field:"rammer",selected:"A",geometry:"B"}]};
  const result={speed:60,dice:{count:7,modifier:0},dmA:2/3,dmB:1,speedA:0,speedB:15,hazardA:6,hazardB:3};
  assert.equal(collisionPlanText({nameA:"First car",nameB:"Second car",selected,result,sideA:"front",sideB:"front",ramplateA:true,spikesB:true,finalSpeedA:0,finalSpeedB:-15}),
    "Planned head-on: First car's front against Second car's front (from counter contact: own facing). Impact 60 mph: 7d6 ram damage, rolled once for both. "
    +"Second car takes the roll × 2/3 (First car's DM) × 2 (First car's ram plate), rounded down; First car takes (the roll + 1d6 for Second car's bumper spikes) × 1 (Second car's DM) × 1/2 (First car's ram plate), rounded down. "
    +"Speeds after: First car 0 mph, Second car -15 mph. Control hazards: First car D6, Second car D3. "
    +"Differs from counter contact: type head-on (contact: t-bone); rammer this vehicle (contact: the other vehicle).");
  // A sideswipe names its direction; an impact with no dice gives no damage line.
  const swipe={type:"sideswipe",opposite:true,derived:["type","opposite"],differences:[]};
  assert.equal(collisionPlanText({nameA:"A",nameB:"B",selected:swipe,result:{speed:0,dice:{count:0,modifier:0},dmA:1,dmB:1,speedA:0,speedB:0,hazardA:1,hazardB:1},sideA:"left",sideB:"left",finalSpeedA:0,finalSpeedB:0}),
    "Planned sideswipe (opposite direction): A's left against B's left (from counter contact: type, sideswipe direction). Impact 0 mph: no ram damage. Speeds after: A 0 mph, B 0 mph. Control hazards: A D1, B D1.");
});

test("the preview plans what the collision command then applies, without dice or writes",async()=>{
  const {a,b,payload}=await tbone(),selection={...payload,type:"auto",sideA:"auto",sideB:"auto"};
  const before=world(),preview=await noDice(()=>collisionPreview(a,selection));
  assert.equal(world(),before,"the preview writes nothing");
  assert.equal(preview.ready,true);
  assert.match(preview.text,/^Planned t-bone: Rammer's front against Crossing car's right \(from counter contact: type, own facing, opponent facing\)\. Impact 40 mph: 3d6 ram damage, rolled once for both\./);
  assert.match(preview.text,/Crossing car takes the roll × (\S+) \(Rammer's DM\), rounded down; Rammer takes the roll × (\S+) \(Crossing car's DM\), rounded down\./);
  const [,after]=preview.text.match(/Speeds after: Rammer (-?\d+) mph, Crossing car 20 mph\./);
  const report=await command("collision",a,selection);
  assert.match(report,new RegExp(`^t-bone: 40 mph impact on facings front/right; \\d+/\\d+ damage, final speeds ${after}/20 mph\\.`));
  assert.equal(String(a.system.speed),after);assert.equal(b.system.speed,20);
});

test("the preview gives the command's refusal for counters apart, continued contact and a geometric rammer",async()=>{
  const {a,b,source,target,payload}=await tbone(),selection={...payload,type:"auto",sideA:"auto",sideB:"auto"};
  const refusal=async(actor,request)=>{const preview=collisionPreview(actor,request);assert.equal(preview.ready,false);let message;await command("collision",actor,request).catch(error=>{message=error.message;});assert.ok(message,"the command refuses too");assert.equal(preview.text,message.endsWith(".")?message:`${message}.`);return preview.text;};
  // Counters apart.
  target.y=100;assert.match(await refusal(a,selection),/^Position the counters at actual contact/);target.y=380;
  // The struck car's record would make the rammer the second vehicle.
  assert.match(await refusal(b,{tokenUuid:target.uuid,targetUuid:source.uuid,type:"auto",sideA:"auto",sideB:"auto"}),/as the ramming vehicle/);
  // After the collision, the pair stays in contact.
  await command("collision",a,selection);
  assert.match(await refusal(a,selection),/remained in contact since their collision in turn 1, phase 1/);
});

test("the preview asks for a counter, a target and an encounter before planning",async()=>{
  const {a,payload}=await tbone();
  assert.deepEqual(collisionPreview(a,{targetUuid:payload.targetUuid}),{ready:false,text:"Choose your counter on this scene to preview a collision."});
  assert.deepEqual(collisionPreview(a,{tokenUuid:payload.targetUuid,targetUuid:payload.tokenUuid}),{ready:false,text:"Choose your counter on this scene to preview a collision."});
  assert.deepEqual(collisionPreview(a,{tokenUuid:payload.tokenUuid}),{ready:false,text:"Target the other vehicle's or pedestrian's counter to preview a collision."});
  saved.active=false;
  assert.deepEqual(collisionPreview(a,payload),{ready:false,text:"Start an encounter to resolve collisions."});
});

test("the preview includes the bumper-spike die and ramplate at the contact facings",async()=>{
  const p=driver("Pilot A"),q=driver("Pilot B"),a=vehicle("Car A",p),b=vehicle("Car B",q);game.actors.push(p,q,a,b);
  await command("preset",a,{preset:"bumperSpikesFront"});
  const source=token(a,400,400,0),target=token(b,400,400,180);canvas.scene=scene;await command("start");
  a.system.speed=20;b.system.speed=0;
  const preview=collisionPreview(a,{tokenUuid:source.uuid,targetUuid:target.uuid,type:"head-on",sideA:"front",sideB:"front"});
  assert.match(preview.text,/Car B takes \(the roll \+ 1d6 for Car A's bumper spikes\) × \S+ \(Car A's DM\), rounded down; Car A takes the roll × \S+ \(Car B's DM\), rounded down\./);
  // The rear facing has no spikes.
  const rear=collisionPreview(a,{tokenUuid:source.uuid,targetUuid:target.uuid,type:"head-on",sideA:"rear",sideB:"front"});
  assert.equal(rear.ready,true);assert.match(rear.text,/^Planned head-on: Car A's rear against Car B's front./);assert.doesNotMatch(rear.text,/bumper spikes/);
  // A ramplate on Car B's front doubles what Car B gives and halves what it takes.
  await b.createEmbeddedDocuments("Item",[{type:"component",name:"Ramplate",system:{kind:"ramplate",mount:"front",location:"body",durability:{value:1,max:1}}}]);
  assert.match(collisionPreview(a,{tokenUuid:source.uuid,targetUuid:target.uuid,type:"head-on",sideA:"front",sideB:"front"}).text,/Car B takes \(the roll \+ 1d6 for Car A's bumper spikes\) × \S+ \(Car A's DM\) × 1\/2 \(Car B's ram plate\), rounded down; Car A takes the roll × \S+ \(Car B's DM\) × 2 \(Car B's ram plate\), rounded down\./);
});

test("the preview follows the selection, the target and the counters",async()=>{
  const {a,source,target,payload}=await tbone();
  const swipe=opposite=>collisionPreview(a,{...payload,type:"sideswipe",sideA:"left",sideB:"right",opposite}).text;
  // Same direction: (40 - 20) / 4, rounded up to 5 mph; opposite: (40 + 20) / 4 = 15 mph.
  assert.match(swipe(false),/^Planned sideswipe \(same direction\): .* Impact 5 mph: 1d6-4 ram damage/);
  assert.match(swipe(true),/^Planned sideswipe \(opposite direction\): .* Impact 15 mph: 1d6-1 ram damage/);
  // Another touching vehicle targeted instead.
  const r=driver("Pilot C"),c=vehicle("Third car",r);game.actors.push(r,c);const third=token(c,400,520,180);saved.participants.push(c.uuid);c.system.speed=10;
  assert.match(collisionPreview(a,{tokenUuid:source.uuid,targetUuid:third.uuid,type:"auto",sideA:"auto",sideB:"auto"}).text,/against Third car's /);
  // The counters moved apart.
  target.y=100;
  assert.match(collisionPreview(a,{...payload,type:"auto",sideA:"auto",sideB:"auto"}).text,/^Position the counters at actual contact/);
});
