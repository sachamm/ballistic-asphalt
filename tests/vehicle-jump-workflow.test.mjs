// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,command,boardingFixture,phases,saved,driver,vehicle,token,scene,roadDrawing} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);

async function seatedFixture({harness=false}={}) {
  const fixture=await boardingFixture({harness});const {p,payload}=fixture;
  await command("door",p,{...payload,open:true});await phases(5);
  await command("board",p,{...payload,harness});await phases(harness?25:5);
  assert.equal(p.system.onFoot,false);return fixture;
}

test("an occupant jumps from a moving vehicle at once, takes collision injury and waits until next turn",async()=>{
  const {p,a,foot,payload}=await seatedFixture();a.system.speed=40;
  const report=await command("jumpFromVehicle",p,payload);
  assert.match(report,/1d6 at 30 mph rolled 3, 3 injury/);
  assert.equal(p.system.onFoot,true);assert.equal(p.system.seatedVehicle,"");assert.equal(foot.hidden,false);
  assert.equal(p.system.health.value,0);assert.deepEqual(p.system.boarding,{});
  assert.equal(a.system.speed,40,"the vehicle keeps moving without its occupant");
  assert(saved.participants.includes(p.uuid));
  assert.equal(p.system.lastFired,`${saved.id}:${saved.turn}`);
});

test("body armor does not cushion a jump but impact armor halves it",async()=>{
  const plain=await seatedFixture();plain.p.system.bodyArmorType="standard";plain.p.system.bodyArmor={value:3,max:3};plain.a.system.speed=20;
  await command("jumpFromVehicle",plain.p,plain.payload);
  assert.equal(plain.p.system.health.value,2);assert.equal(plain.p.system.bodyArmor.value,3);
  resetGameplay();
  const padded=await seatedFixture();padded.p.system.bodyArmorType="impact";padded.p.system.bodyArmor={value:6,max:6};padded.a.system.speed=40;
  await command("jumpFromVehicle",padded.p,padded.payload);
  assert.equal(padded.p.system.health.value,3);assert.equal(padded.p.system.bodyArmor.value,5);
});

test("a jump at ten mph or less causes no injury and rolls no dice",async()=>{
  const {p,a,payload}=await seatedFixture();a.system.speed=10;
  const BaseRoll=Roll;let rolls=0;globalThis.Roll=class extends BaseRoll{constructor(formula){super(formula);rolls++;}};
  try{const report=await command("jumpFromVehicle",p,payload);assert.match(report,/no injury at 0 mph/);}finally{globalThis.Roll=BaseRoll;}
  assert.equal(rolls,0);assert.equal(p.system.health.value,3);assert.equal(p.system.onFoot,true);
});

test("the jumper cannot move or fire again until the next turn",async()=>{
  const {p,a,payload}=await seatedFixture();a.system.speed=15;
  await command("jumpFromVehicle",p,payload);
  await assert.rejects(command("pedestrianPace",p,{pace:"run",speed:12.5}),/next turn/);
  a.system.speed=0;await phases(5);await command("pedestrianPace",p,{pace:"run",speed:12.5});assert.equal(p.system.pedestrian.pace,"run");
});

test("jumps require a moving on-road vehicle and no engaged harness",async()=>{
  const outside=await boardingFixture({harness:false});outside.a.system.speed=30;
  await assert.rejects(command("jumpFromVehicle",outside.p,outside.payload),/not aboard/);
  resetGameplay();
  const stopped=await seatedFixture();
  await assert.rejects(command("jumpFromVehicle",stopped.p,stopped.payload),/ordinary exit/);
  stopped.a.system.speed=30;
  stopped.a.system.conditions={surface:"offroad",weather:"dry",bank:"flat"};
  await assert.rejects(command("jumpFromVehicle",stopped.p,stopped.payload),/GM records/);
  assert.equal(stopped.p.system.onFoot,false);assert.equal(stopped.p.system.health.value,3);
  resetGameplay();
  const strapped=await seatedFixture({harness:true});strapped.a.system.speed=30;
  await assert.rejects(command("jumpFromVehicle",strapped.p,strapped.payload),/harness/);
  assert.equal(strapped.p.system.onFoot,false);
});

test("a jump needs no door action, keeps the saved door state and may follow a firing action",async()=>{
  const {p,a,payload}=await seatedFixture();await command("door",p,{...payload,open:false});await phases(5);assert.equal(a.system.doors.left,false);
  a.system.speed=-25;p.system.lastFired=`${saved.id}:${saved.turn}`;
  const report=await command("jumpFromVehicle",p,{...payload,side:"right"});
  assert.match(report,/at 25 mph; 1d6-1 at 15 mph rolled 2, 2 injury/);
  assert.equal(p.system.onFoot,true);assert.equal(a.system.doors.left,false);assert.equal(a.system.doors.right,undefined);
});

// Like boardingFixture, but optionally places an unlinked copy of the character
// first and gives the character a loaded rifle and a target before the encounter.
async function customSeated({copy=false,rifle=false,px=100}={}) {
  scene.grid.size=px;const at=value=>value*px/100;
  const p=driver("Boarding crew"),a=vehicle("Car",p),q=driver("Target");p.system.pedestrian={pace:"stationary"};q.system.pedestrian={pace:"stationary"};game.actors.push(p,a,q);
  const unlinked=copy?Object.assign(token(p,at(800),at(800),0),{actorLink:false}):null;
  const car=token(a,at(400),at(400),0),foot=token(p,at(375),at(425),0),target=token(q,0,at(400),0);canvas.scene=scene;
  let weapon=null;if(rifle){await command("setupPersonal",p,{preset:"rifle"});weapon=p.items.at(-1);weapon.system.ammunition.value=9;}
  await command("preset",a,{preset:"safetySeat"});const seat=a.items.at(-1);await command("configureSeat",a,{itemId:seat.id,person:p.id,harness:false});await command("build",a);await command("start");foot.x=at(375);foot.y=at(425);
  const payload={targetUuid:car.uuid,side:"left"};
  await command("door",p,{...payload,open:true});await phases(5);await command("board",p,{...payload,harness:false});await phases(5);
  assert.equal(p.system.onFoot,false);return {p,a,q,car,foot,unlinked,target,weapon,payload};
}

test("boarding and jumping move only the character's linked counter, never an unlinked copy",async()=>{
  const {p,a,foot,unlinked,payload}=await customSeated({copy:true});
  assert.equal(foot.hidden,true);assert.notEqual(unlinked.hidden,true);const before={x:unlinked.x,y:unlinked.y,hidden:unlinked.hidden};
  a.system.speed=15;await command("jumpFromVehicle",p,payload);
  assert.equal(foot.hidden,false);assert.equal(foot.x,375);
  assert.deepEqual({x:unlinked.x,y:unlinked.y,hidden:unlinked.hidden},before);
});

test("the jumper stays put and holds fire for the rest of the turn, and a departed driver leaves no controls",async()=>{
  const {p,a,weapon,target,payload}=await customSeated({rifle:true});a.system.speed=15;
  await assert.rejects(command("jumpFromVehicle",p,{...payload,exitX:3.625,exitY:4.875}),/adjacent exit square/);
  await command("jumpFromVehicle",p,{...payload,exitX:3.875,exitY:4.625});
  assert.equal(p.system.onFoot,true);
  await assert.rejects(command("personalAttack",p,{itemId:weapon.id,targetUuid:target.uuid}),/already (fired|used)/);
  await assert.rejects(command("move",a,{kind:"bend",angle:15,distance:1}),/driverless/);
  await assert.rejects(command("speed",a,{speed:5}),/on foot/);
  a.system.speed=0;assert.notEqual(saved.phase,5);await phases(1);
  await assert.rejects(command("movePedestrian",p,{dx:1,dy:0}));
  await assert.rejects(command("pedestrianPace",p,{pace:"run",speed:12.5}),/next turn/);
  await assert.rejects(command("personalAttack",p,{itemId:weapon.id,targetUuid:target.uuid}),/already (fired|used)/);
  await phases(5-saved.phase+1);assert.equal(saved.phase,1);
  await command("personalAttack",p,{itemId:weapon.id,targetUuid:target.uuid});
  assert.equal(weapon.system.ammunition.value,8);
});

// Landing squares behave like an entered pedestrian square: spikes check for
// injury and oil starts a fresh consecutive-square count with a footing check.
function scriptedRolls(results) {
  const BaseRoll=Roll,formulas=[];
  globalThis.Roll=class extends BaseRoll{constructor(formula){super(formula);formulas.push(formula);}async evaluate(){await super.evaluate();if(Object.hasOwn(results,this.formula)){this.total=results[this.formula];}return this;}};
  return {formulas,restore:()=>{globalThis.Roll=BaseRoll;}};
}
const landingField=kind=>roadDrawing({x:375,y:450,rotation:0,shape:{width:25,height:25},flags:{"ballistic-asphalt":{hazard:{kind}}}});

test("a jump onto spikes rolls the pedestrian spike check after the jump injury",async()=>{
  const {p,a,payload}=await customSeated();a.system.speed=20;landingField("spikes");
  const rolls=scriptedRolls({"1d6-2":1,"2d6":2,"1d6-4":1});
  try{
    const report=await command("jumpFromVehicle",p,{...payload,exitX:3.875,exitY:4.625});
    assert.deepEqual(rolls.formulas,["1d6-2","2d6","1d6-4"]);assert.match(report,/spikes/);
  }finally{rolls.restore();}
  assert.equal(p.system.health.value,1,"one jump injury plus one spike injury");
  await assert.rejects(command("jumpFromVehicle",p,payload),/not aboard|cannot act/,"a retry cannot repeat the landing");
  assert.equal(p.system.health.value,1);
});

test("a jump onto oil resets the consecutive count and checks footing",async()=>{
  const {p,a,payload}=await customSeated();p.system.pedestrian.oilSteps=3;a.system.speed=10;landingField("oil");
  const rolls=scriptedRolls({"2d6":4});
  try{const report=await command("jumpFromVehicle",p,{...payload,exitX:3.875,exitY:4.625});assert.match(report,/oil footing.*target 5; fell prone/);}finally{rolls.restore();}
  assert.equal(p.system.pedestrian.oilSteps,1);assert.equal(p.system.pedestrian.prone,true);
});

test("an ordinary stopped exit onto spikes or oil applies the same landing checks once",async()=>{
  const {p,payload}=await customSeated();landingField("oil");landingField("spikes");
  await command("disembark",p,{...payload,exitX:3.875,exitY:4.625});
  const rolls=scriptedRolls({"2d6":2,"1d6-4":1});
  let report;try{report=await phases(5);}finally{rolls.restore();}
  assert.equal(p.system.onFoot,true);assert.match(report,/spikes/);assert.match(report,/oil footing/);
  assert.equal(p.system.health.value,2);assert.equal(p.system.pedestrian.oilSteps,1);assert.equal(p.system.pedestrian.prone,true);
  await phases(1);assert.equal(p.system.health.value,2,"the completed exit is not processed again");
});

test("an occupant not yet in the encounter is registered before leaving, and a failed landing is reported",async()=>{
  const p=driver("Legacy rider"),a=vehicle("Car",p);p.system.onFoot=false;p.system.seatedVehicle=a.uuid;p.system.pedestrian={pace:"stationary"};game.actors.push(p,a);
  const car=token(a,400,400,0),foot=Object.assign(token(p,375,425,0),{hidden:true});canvas.scene=scene;await command("build",a);await command("start");
  assert(!saved.participants.includes(p.uuid),"seated legacy crew start outside the encounter list");
  a.system.speed=10;landingField("spikes");
  const BaseRoll=Roll;globalThis.Roll=class extends BaseRoll{async evaluate(){if(this.formula==="2d6")throw new Error("dice service unavailable");return super.evaluate();}};
  try{await assert.rejects(command("jumpFromVehicle",p,{targetUuid:car.uuid,side:"left",exitX:3.875,exitY:4.625}),/jump is complete and cannot be repeated.*road effects failed \(dice service unavailable\)/);}
  finally{globalThis.Roll=BaseRoll;}
  assert(saved.participants.includes(p.uuid),"membership was saved before the landing effects");
  assert.equal(p.system.onFoot,true);assert.equal(foot.hidden,false);
  await assert.rejects(command("jumpFromVehicle",p,{targetUuid:car.uuid,side:"left"}),/not aboard/);
});

test("a cancelled counter write leaves the occupant seated with the counter restored",async()=>{
  const {p,a,foot,payload}=await customSeated();a.system.speed=30;
  const original=foot.update;foot.update=async function(changes){if("hidden" in changes&&changes.hidden===false)return undefined;return original.call(this,changes);};
  const before={x:foot.x,y:foot.y,hidden:foot.hidden};
  try{await assert.rejects(command("jumpFromVehicle",p,payload),/landing counter visibility was not saved/);}finally{foot.update=original;}
  assert.equal(p.system.onFoot,false);assert.equal(p.system.health.value,3);
  assert.deepEqual({x:foot.x,y:foot.y,hidden:foot.hidden},before);
  await command("jumpFromVehicle",p,payload);assert.equal(p.system.onFoot,true);
});

test("paint checks follow the linked counter, not an unlinked copy standing in paint",async()=>{
  const p=driver("Masked walker");p.system.pedestrian={pace:"stationary"};game.actors.push(p);
  const copy=Object.assign(token(p,600,600,0),{actorLink:false});token(p,100,400,0);canvas.scene=scene;
  roadDrawing({x:550,y:550,rotation:0,shape:{width:150,height:150},flags:{"ballistic-asphalt":{hazard:{kind:"paint"}}}});
  await command("setupPersonal",p,{preset:"nightMask"});const mask=p.items.at(-1);await command("wearPersonalVision",p,{itemId:mask.id,mode:"worn"});
  await command("start");assert.notEqual(mask.system.painted,true);
  await phases(2);assert.notEqual(mask.system.painted,true);assert(copy.x>=550);
});

test("a partly saved on-foot state keeps the landing counter and applies no jump injury",async()=>{
  const {p,a,foot,payload}=await customSeated();a.system.speed=40;
  const original=p.update;p.update=async function(changes){const result=await original.call(this,changes);if("system.lastFired" in changes)this.system.lastFired="";return result;};
  try{await assert.rejects(command("jumpFromVehicle",p,payload),/is now on foot, but the jump state did not save fully \(The on-foot state was not saved\); no jump injury/);}finally{p.update=original;}
  assert.equal(p.system.onFoot,true);assert.equal(foot.hidden,false);assert.equal(p.system.health.value,3);
});

test("landing placement tolerates whole-pixel rounding on a 50 px/in scene for jumps and ordinary exits",async()=>{
  const jumper=await customSeated({px:50});jumper.a.system.speed=15;
  await command("jumpFromVehicle",jumper.p,{...jumper.payload,exitX:3.875,exitY:4.625});
  assert.equal(jumper.p.system.onFoot,true);assert.equal(jumper.foot.hidden,false);
  assert.equal(jumper.foot.x,187,"rounded away from the car");assert(jumper.foot.x+jumper.foot.width*50<=jumper.car.x,"no overlap with the car");
  resetGameplay();
  const walker=await customSeated({px:50});
  await command("disembark",walker.p,{...walker.payload,exitX:3.875,exitY:4.625});await phases(5);
  assert.equal(walker.p.system.onFoot,true);assert.deepEqual(walker.p.system.boarding,{});
  assert.equal(walker.foot.x,187);assert(walker.foot.x+walker.foot.width*50<=walker.car.x);
});

test("an unregistered occupant with onFoot unset stays aboard after a failed commit and the created counter is removed",async()=>{
  const p=driver("Unlisted rider"),a=vehicle("Car",p);p.system.pedestrian={pace:"stationary"};game.actors.push(p,a);
  const car=token(a,400,400,0);canvas.scene=scene;await command("build",a);await command("start");
  assert.equal(p.system.onFoot,undefined);assert(!saved.participants.includes(p.uuid));a.system.speed=20;
  const payload={targetUuid:car.uuid,side:"left",exitX:3.875,exitY:4.625},countersFor=()=>scene.tokens.filter(t=>t.actor===p);
  const original=p.update;p.update=async function(changes){if(changes["system.onFoot"]===true)return undefined;return original.call(this,changes);};
  try{await assert.rejects(command("jumpFromVehicle",p,payload),/on-foot state was not saved/);}finally{p.update=original;}
  assert.equal(p.system.onFoot,false);assert.equal(p.system.seatedVehicle,a.uuid);assert(saved.participants.includes(p.uuid));
  assert.equal(countersFor().length,0,"the created counter was removed");assert.equal(p.system.health.value,3);
  landingField("spikes");
  const report=await command("jumpFromVehicle",p,payload);
  assert.equal(p.system.onFoot,true);assert.match(report,/spikes/,"landing effects use the newly created counter");
  const [counter]=countersFor();assert.equal(counter.width,0.25);assert.equal(counter.x,375);assert.equal(counter.y,450);
});

test("an ordinary exit clears its record in the on-foot write, and a cancelled commit leaves the person seated even if the car then moves",async()=>{
  const ok=await customSeated();const writes=[];const base=ok.p.update;ok.p.update=async function(changes){writes.push(Object.keys(changes));return base.call(this,changes);};
  await command("disembark",ok.p,{...ok.payload,exitX:3.875,exitY:4.625});await phases(5);ok.p.update=base;
  assert.equal(ok.p.system.onFoot,true);assert(writes.some(keys=>keys.includes("system.onFoot")&&keys.includes("system.boarding")),"one write sets on foot and clears the exit");
  resetGameplay();
  const {p,a,foot,payload}=await customSeated();landingField("spikes");
  await command("disembark",p,{...payload,exitX:3.875,exitY:4.625});await phases(4);
  const before={x:foot.x,y:foot.y,hidden:foot.hidden};
  const original=p.update;p.update=async function(changes){if(changes["system.onFoot"]===true)return undefined;return original.call(this,changes);};
  const BaseRoll=Roll;globalThis.Roll=class extends BaseRoll{};
  let report;try{report=await phases(1);}finally{p.update=original;globalThis.Roll=BaseRoll;}
  assert.match(report,/boarding action cancelled \(The on-foot state was not saved\)/);
  assert.equal(p.system.onFoot,false);assert.deepEqual(p.system.boarding,{});assert.deepEqual({x:foot.x,y:foot.y,hidden:foot.hidden},before);
  assert.doesNotMatch(report,/Boarding crew, spikes/,"no pedestrian landing effects ran");
  a.system.speed=30;a.system.speed=0;await phases(5);assert.equal(p.system.onFoot,false);assert.equal(p.system.health.value,3);
});

test("a stale exit record for someone already outside is cleared without replaying the landing",async()=>{
  const {p,payload}=await customSeated();
  await command("disembark",p,{...payload,exitX:3.875,exitY:4.625});const pending=structuredClone(p.system.boarding);await phases(5);assert.equal(p.system.onFoot,true);
  landingField("spikes");p.system.boarding={...pending,at:0};
  const BaseRoll=Roll,formulas=[];globalThis.Roll=class extends BaseRoll{constructor(formula){super(formula);formulas.push(formula);}};
  let report;try{report=await phases(1);}finally{globalThis.Roll=BaseRoll;}
  assert.deepEqual(p.system.boarding,{});assert(!formulas.includes("2d6"),"no spike check");assert.doesNotMatch(report,/spikes/);
});

test("a recreated landing counter keeps the saved hidden state",async()=>{
  const p=driver("Hidden rider"),a=vehicle("Car",p);p.system.onFoot=false;p.system.seatedVehicle=a.uuid;p.system.pedestrian={pace:"stationary",boardHidden:true};game.actors.push(p,a);
  const car=token(a,400,400,0);canvas.scene=scene;await command("build",a);await command("start");a.system.speed=15;
  await command("jumpFromVehicle",p,{targetUuid:car.uuid,side:"left",exitX:3.875,exitY:4.625});
  const [counter]=scene.tokens.filter(t=>t.actor===p);assert.equal(counter.hidden,true);assert.equal(p.system.onFoot,true);
});

test("a synthetic pedestrian actor uses its own bound counter for paint exposure",async()=>{
  const walker=driver("Unlinked walker");walker.system.pedestrian={pace:"stationary"};
  const bound=Object.assign(token(walker,600,600,0),{actorLink:false});Object.assign(walker,{isToken:true,token:bound});canvas.scene=scene;
  roadDrawing({x:550,y:550,rotation:0,shape:{width:150,height:150},flags:{"ballistic-asphalt":{hazard:{kind:"paint"}}}});
  await command("setupPersonal",walker,{preset:"nightMask"});const mask=walker.items.at(-1);await command("wearPersonalVision",walker,{itemId:mask.id,mode:"worn"});
  await command("start");assert.equal(mask.system.painted,true);
});

test("rotated cars on a 50 px/in scene never get a rounding-made overlap, and diagonal exits still land",async()=>{
  const {counterCorners,overlaps}=await import("../module/rules/geometry.mjs");
  const center=t=>({x:(t.x+t.width*25)/50,y:(t.y+t.height*25)/50,rotation:t.rotation});
  const seat=async rotation=>{
    resetGameplay();scene.grid.size=50;
    const p=driver("Rotated rider"),a=vehicle("Car",p);p.system.onFoot=false;p.system.seatedVehicle=a.uuid;p.system.pedestrian={pace:"stationary"};game.actors.push(p,a);
    const car=token(a,194,193,rotation);canvas.scene=scene;await command("build",a);await command("start");a.system.speed=15;return {p,car};
  };
  // The reviewed case: a valid square that clears the car exactly must not be rounded into it.
  let strict=0;
  for(const rotation of [30,60,150,210,330])for(const side of ["left","right"]) {
    const {p,car}=await seat(rotation),exact={x:4.625,y:4.375,rotation:0};
    if(overlaps(counterCorners(exact,0.25-1e-8,0.25-1e-8),counterCorners(center(car),1-1e-8,0.5-1e-8)))continue;
    try{await command("jumpFromVehicle",p,{targetUuid:car.uuid,side,exitX:exact.x,exitY:exact.y});}catch(error){if(/adjacent exit square/.test(error.message))continue;throw new Error(`${rotation} ${side}: ${error.message}`);}
    strict++;const [counter]=scene.tokens.filter(t=>t.actor===p);
    assert(!overlaps(counterCorners(center(counter),0.25-1e-8,0.25-1e-8),counterCorners(center(car),1-1e-8,0.5-1e-8)),`no overlap at ${rotation} ${side}`);
  }
  assert(strict>0,"at least one rotated case exercised the strict check");
  // Automatic placement still lands from diagonal cars, with an unrotated counter.
  for(const rotation of [30,45,60,150,210,330])for(const side of ["left","right"]) {
    const {p,car}=await seat(rotation);
    try{await command("jumpFromVehicle",p,{targetUuid:car.uuid,side});}catch(error){throw new Error(`${rotation} ${side}: ${error.message}`);}
    const [counter]=scene.tokens.filter(t=>t.actor===p);assert.equal(counter.rotation,0);assert.equal(p.system.onFoot,true);
    assert(!overlaps(counterCorners(center(counter),0.25-1e-8,0.25-1e-8),counterCorners(center(car),1-1e-8,0.5-1e-8)),`automatic landing clears the car at ${rotation} ${side}`);
  }
  // The reviewed diagonal case: an explicit square whose rounded rect would cut into the car is refused.
  const {p,car}=await seat(45);
  await assert.rejects(command("jumpFromVehicle",p,{targetUuid:car.uuid,side:"left",exitX:3.875,exitY:4.125}),/clears the vehicle|adjacent exit square/);
  assert.equal(p.system.onFoot,false);
});

test("a created landing counter ignores a rotated prototype token",async()=>{
  const p=driver("Tilted prototype"),a=vehicle("Car",p);p.system.onFoot=false;p.system.seatedVehicle=a.uuid;p.system.pedestrian={pace:"stationary"};game.actors.push(p,a);
  const base=p.getTokenDocument.bind(p);p.getTokenDocument=async data=>{const doc=await base({rotation:45,...data});return doc;};
  const car=token(a,400,400,0);canvas.scene=scene;await command("build",a);await command("start");a.system.speed=15;
  await command("jumpFromVehicle",p,{targetUuid:car.uuid,side:"left"});
  const [counter]=scene.tokens.filter(t=>t.actor===p);assert.equal(counter.rotation,0);assert.equal(p.system.onFoot,true);
});

test("a jump is refused while an exit is already pending",async()=>{
  const {p,a,payload}=await customSeated();await command("disembark",p,{...payload,exitX:3.875,exitY:4.625});
  a.system.speed=20;await assert.rejects(command("jumpFromVehicle",p,payload),/pending door or boarding/);assert.equal(p.system.onFoot,false);
});

test("boarding, jumping and exits find the counter on the target scene even when the GM views another scene",async()=>{
  const {p,a,foot,payload}=await customSeated();
  // Foundry's getActiveTokens only sees the executing client's canvas scene.
  p.getActiveTokens=()=>[];a.system.speed=15;
  await command("jumpFromVehicle",p,{...payload,exitX:3.875,exitY:4.625});
  assert.equal(scene.tokens.filter(t=>t.actor===p).length,1,"no duplicate counter");assert.equal(foot.hidden,false);assert.equal(foot.x,375);
  resetGameplay();
  const exit=await customSeated();exit.p.getActiveTokens=()=>[];
  await command("disembark",exit.p,{...exit.payload,exitX:3.875,exitY:4.625});await phases(5);
  assert.equal(scene.tokens.filter(t=>t.actor===exit.p).length,1);assert.equal(exit.foot.hidden,false);assert.equal(exit.p.system.onFoot,true);
});

// A bystander counter whose right edge is at pixel 187.5 on a 50 px/in scene: the
// exact square at x 3.875 clears it, but either whole-pixel rounding (186 or 187) cuts in.
function bystander() {
  const b=driver("Bystander");b.system.pedestrian={pace:"stationary"};game.actors.push(b);
  return Object.assign(token(b,175,225,0),{width:0.25,height:0.25});
}
const overlapsX=(a,b)=>a.x<b.x+b.width*50&&b.x<a.x+a.width*50&&a.y<b.y+b.height*50&&b.y<a.y+a.height*50;

test("rounded landing pixels are checked against neighbouring counters for jumps and ordinary exits",async()=>{
  const jumper=await customSeated({px:50});jumper.a.system.speed=15;const near=bystander();
  await assert.rejects(command("jumpFromVehicle",jumper.p,{...jumper.payload,exitX:3.875,exitY:4.625}),/clears the vehicle and neighbouring counters/);
  assert.equal(jumper.p.system.onFoot,false);assert.equal(jumper.foot.hidden,true);
  await command("jumpFromVehicle",jumper.p,jumper.payload);
  assert.equal(jumper.p.system.onFoot,true);assert(!overlapsX(jumper.foot,near),"automatic placement skips the square rounding would push into the neighbour");
  assert(!overlapsX(jumper.foot,jumper.car));
  resetGameplay();
  const walker=await customSeated({px:50});const close=bystander();
  await assert.rejects(command("disembark",walker.p,{...walker.payload,exitX:3.875,exitY:4.625}),/clears the vehicle and neighbouring counters/);
  await command("disembark",walker.p,walker.payload);await phases(5);
  assert.equal(walker.p.system.onFoot,true);assert(!overlapsX(walker.foot,close));assert(!overlapsX(walker.foot,walker.car));
});

test("a failed rollback of the landing counter is reported for the GM",async()=>{
  const {p,a,foot,payload}=await customSeated();a.system.speed=30;
  // The landing move saves, then the visibility write and the move back are both ignored.
  const original=foot.update;let moved=false;foot.update=async function(changes){if("hidden" in changes)return undefined;if("x" in changes){if(moved)return undefined;moved=true;}return original.call(this,changes);};
  try{await assert.rejects(command("jumpFromVehicle",p,payload),/landing counter visibility was not saved; the landing counter was not restored \(the earlier counter's size, position, facing or visibility did not save\), so the GM must reset it/);}finally{foot.update=original;}
  assert.equal(p.system.onFoot,false);assert.equal(p.system.health.value,3);
});

test("a synthetic occupant whose counter is on another scene is refused before any roll or write",async()=>{
  const {p,a,payload}=await customSeated();a.system.speed=30;
  Object.assign(p,{isToken:true,token:{parent:{id:"another-scene"}}});
  const participants=[...saved.participants];
  const BaseRoll=Roll;let rolls=0;globalThis.Roll=class extends BaseRoll{constructor(formula){super(formula);rolls++;}};
  try{await assert.rejects(command("jumpFromVehicle",p,payload),/own counter is not on this scene/);}finally{globalThis.Roll=BaseRoll;}
  assert.equal(rolls,0);assert.equal(p.system.onFoot,false);assert.deepEqual(saved.participants,participants);
});

test("a rollback that leaves the earlier counter's facing unrestored is reported",async()=>{
  const {p,a,foot,payload}=await customSeated();a.system.speed=30;foot.rotation=90;
  // Visibility is ignored, and the move back keeps position but drops the facing.
  const original=foot.update;foot.update=async function(changes){if("hidden" in changes)return undefined;if(changes.rotation===90){const {rotation,...rest}=changes;return original.call(this,rest);}return original.call(this,changes);};
  try{await assert.rejects(command("jumpFromVehicle",p,payload),/not restored \(the earlier counter's size, position, facing or visibility did not save\)/);}finally{foot.update=original;}
  assert.equal(p.system.onFoot,false);
});

test("a stopped exit from a diagonal car lands flush with the door and clear of the car",async()=>{
  const {counterCorners,overlaps}=await import("../module/rules/geometry.mjs");
  const center=t=>({x:(t.x+t.width*25)/50,y:(t.y+t.height*25)/50,rotation:t.rotation});
  scene.grid.size=50;
  const p=driver("Diagonal rider"),a=vehicle("Car",p);p.system.onFoot=false;p.system.seatedVehicle=a.uuid;p.system.pedestrian={pace:"stationary"};game.actors.push(p,a);
  const car=token(a,194,193,45);canvas.scene=scene;await command("build",a);await command("start");a.system.doors={left:true};
  await command("disembark",p,{targetUuid:car.uuid,side:"left"});await phases(5);
  assert.equal(p.system.onFoot,true);assert.deepEqual(p.system.boarding,{});
  const [counter]=scene.tokens.filter(t=>t.actor===p);
  assert(!overlaps(counterCorners(center(counter),0.25-1e-8,0.25-1e-8),counterCorners(center(car),1-1e-8,0.5-1e-8)));
});

test("scene bounds use the padded scene rectangle for exact and rounded landings",async()=>{
  // Token coordinates include padding: the playable area here starts at pixel 100.
  const inside=await customSeated();inside.a.system.speed=15;
  Object.assign(scene,{width:380,height:900,dimensions:{sceneRect:{x:100,y:100,width:380,height:900}}});
  await command("jumpFromVehicle",inside.p,{...inside.payload,exitX:3.875,exitY:4.625});
  assert.equal(inside.p.system.onFoot,true,"a landing inside the padded rectangle is accepted");
  resetGameplay();
  const outside=await customSeated();outside.a.system.speed=15;
  Object.assign(scene,{width:900,height:900,dimensions:{sceneRect:{x:390,y:0,width:900,height:900}}});
  await assert.rejects(command("jumpFromVehicle",outside.p,{...outside.payload,exitX:3.875,exitY:4.625}),/leaves the scene/);
  assert.equal(outside.p.system.onFoot,false);
});

test("a commit that saves the seat and phase records but leaves onFoot false is fully rolled back",async()=>{
  const jumper=await customSeated();jumper.a.system.speed=30;const {p,a,foot,payload}=jumper;
  const before={lastFired:p.system.lastFired,pedestrian:structuredClone(p.system.pedestrian),hidden:foot.hidden,x:foot.x,y:foot.y};
  const original=p.update;p.update=async function(changes){const result=await original.call(this,changes);if(changes["system.onFoot"]===true)this.system.onFoot=false;return result;};
  try{await assert.rejects(command("jumpFromVehicle",p,payload),/on-foot state was not saved/);}finally{p.update=original;}
  assert.equal(p.system.onFoot,false);assert.equal(p.system.seatedVehicle,a.uuid);assert.equal(p.system.lastFired??"",before.lastFired??"");
  assert.deepEqual(p.system.pedestrian,before.pedestrian);assert.deepEqual({hidden:foot.hidden,x:foot.x,y:foot.y},{hidden:before.hidden,x:before.x,y:before.y});
  await command("jumpFromVehicle",p,payload);assert.equal(p.system.onFoot,true);
  resetGameplay();
  const walker=await customSeated();
  const exitOriginal=walker.p.update;walker.p.update=async function(changes){const result=await exitOriginal.call(this,changes);if(changes["system.onFoot"]===true)this.system.onFoot=false;return result;};
  try{await command("disembark",walker.p,walker.payload);const report=await phases(5);void report;}finally{walker.p.update=exitOriginal;}
  assert.equal(walker.p.system.onFoot,false);assert.equal(walker.p.system.seatedVehicle,walker.a.uuid);assert.equal(walker.foot.hidden,true);
});

test("a seated state that cannot be restored after a failed commit is reported for the GM",async()=>{
  const {p,a,payload}=await customSeated();a.system.speed=30;
  const original=p.update;p.update=async function(changes){if(changes["system.onFoot"]===false)return undefined;const result=await original.call(this,changes);if(changes["system.onFoot"]===true)this.system.onFoot=false;return result;};
  try{await assert.rejects(command("jumpFromVehicle",p,payload),/on-foot state was not saved; The seated state was not restored, so the GM must reset the seat and phase records/);}finally{p.update=original;}
});

test("a rollback that does not restore the pedestrian record is reported",async()=>{
  const {p,a,payload}=await customSeated();a.system.speed=30;
  // The commit saves everything but onFoot; the restore saves the seat but drops the pedestrian record.
  const original=p.update;p.update=async function(changes){if(changes["system.onFoot"]===false){const {"system.pedestrian":dropped,...rest}=changes;return original.call(this,rest);}const result=await original.call(this,changes);if(changes["system.onFoot"]===true)this.system.onFoot=false;return result;};
  try{await assert.rejects(command("jumpFromVehicle",p,payload),/The seated state was not restored, so the GM must reset/);}finally{p.update=original;}
});
