// SPDX-License-Identifier: GPL-3.0-only
// Issue #186: one volley plan takes its shared reads (settled movement, the gunner,
// the scene's clouds and possible obstructions) once for all its shots. Each
// re-check before a shot's dice and before the commit is a new plan, so a change
// made while dice are rolled is still refused, with nothing written.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {saved,scene,driver,vehicle,token,gun,command,roadDrawing,resetGameplay} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);

// A three-gun front link, its target straight ahead and a bystander off the line.
async function volley({lasers=false}={}) {
  const pilot=driver("Volley gunner"),otherPilot=driver("Volley target pilot"),thirdPilot=driver("Volley bystander pilot");
  const car=vehicle("Volley car",pilot),other=vehicle("Volley target",otherPilot),third=vehicle("Volley bystander",thirdPilot);
  game.actors.push(pilot,otherPilot,thirdPilot,car,other,third);
  const weapons=[];for(let i=0;i<3;i++){await gun(car);weapons.push(car.items.at(-1));weapons[i].name=`Gun ${i+1}`;}
  if(lasers){for(const weapon of weapons)Object.assign(weapon.system,{kind:"laser",energyCost:10});await car.createEmbeddedDocuments("Item",[{name:"Volley power unit",type:"component",system:{kind:"plant",durability:{value:10,max:10}}}]);}
  await car.createEmbeddedDocuments("Item",[{name:"Volley link",type:"component",system:{kind:"weaponLink",location:"equipment",durability:{value:1,max:1},linkMembers:weapons.map(weapon=>weapon.id)}}]);
  const link=car.items.at(-1),source=token(car,0,400,0),target=token(other,0,0,180),bystander=token(third,300,200,90);canvas.scene=scene;await command("start");
  return {pilot,car,other,third,weapons,link,source,target,bystander,payload:{itemId:link.id,tokenUuid:source.uuid,targetUuid:target.uuid,person:pilot.id,side:"front",modifier:10}};
}
// `change` runs once, as the first shot's dice are rolled.
async function duringFirstRoll(change,run) {
  const evaluate=Roll.prototype.evaluate;let changed=false;
  Roll.prototype.evaluate=async function(){if(!changed){changed=true;await change();}return evaluate.call(this);};
  try{return await run();}finally{Roll.prototype.evaluate=evaluate;assert.ok(changed,"the first shot's dice were rolled");}
}
const unspent=(f,power)=>{
  assert.deepEqual(f.weapons.map(weapon=>weapon.system.ammunition.value),[20,20,20],"no ammunition spent");
  assert.equal(f.car.system.power.value,power,"no power spent");
  assert.equal(saved.pending.length,0,"no damage queued");
};

test("every shot of a volley reads the same settled scene, gunner and clouds as when aimed alone",async()=>{
  const f=await volley();
  roadDrawing({x:0,y:200,rotation:0,shape:{width:50,height:100},flags:{"ballistic-asphalt":{hazard:{kind:"smoke",created:1,checked:[]}}}});
  const report=await command("attack",f.car,f.payload);
  // One report per gun, each with the gunner's modifiers; three shots, one crew action.
  const shots=[...report.matchAll(/Volley car, (Gun \d) → Volley target: [^;]+; modifiers (\{[^}]+\})/g)];
  assert.deepEqual(shots.map(shot=>shot[1]),["Gun 1","Gun 2","Gun 3"]);
  assert.equal(new Set(shots.map(shot=>shot[2])).size,1,"the shared reads give each shot the same modifiers");
  assert.deepEqual(f.weapons.map(weapon=>weapon.system.ammunition.value),[19,19,19]);
  assert.equal(f.pilot.system.lastFired,`${saved.id}:1`);
  // The same gun aimed alone, with no shared reads, in the same scene.
  resetGameplay();const g=await volley();
  roadDrawing({x:0,y:200,rotation:0,shape:{width:50,height:100},flags:{"ballistic-asphalt":{hazard:{kind:"smoke",created:1,checked:[]}}}});
  const single=(await command("attack",g.car,{...g.payload,itemId:g.weapons[0].id,single:true})).match(/Volley car, Gun 1 → Volley target: [^;]+; modifiers (\{[^}]+\})/);
  assert.equal(single?.[1],shots[0][2],"a volley shot is aimed as the gun alone would be");
});

test("a vehicle moved into the firing line while a volley's dice are rolled refuses the volley",async()=>{
  const f=await volley(),power=f.car.system.power.value;
  await duringFirstRoll(()=>{f.bystander.x=0;},()=>assert.rejects(command("attack",f.car,f.payload),/^Error: Volley bystander blocks the firing line\.$/));
  unspent(f,power);
});

test("a smoke cloud placed while a beam volley's dice are rolled refuses the volley",async()=>{
  const f=await volley({lasers:true}),power=f.car.system.power.value;
  await duringFirstRoll(()=>{roadDrawing({x:0,y:200,rotation:0,shape:{width:50,height:100},flags:{"ballistic-asphalt":{hazard:{kind:"smoke",created:1,checked:[]}}}});},()=>assert.rejects(command("attack",f.car,f.payload),/^Error: A smoke, paint or gas cloud blocks this beam weapon\.$/));
  unspent(f,power);
});

test("a participant left with movement while a volley's dice are rolled refuses the volley",async()=>{
  const f=await volley(),power=f.car.system.power.value;
  await duringFirstRoll(()=>{f.third.system.speed=50;},()=>assert.rejects(command("attack",f.car,f.payload),/^Error: Volley bystander still has movement to resolve\. The GM may explicitly waive it\.$/));
  unspent(f,power);
});

test("a gunner who can no longer act while a volley's dice are rolled refuses the volley",async()=>{
  const f=await volley(),power=f.car.system.power.value;
  await duringFirstRoll(()=>{f.pilot.system.health.value=0;},()=>assert.rejects(command("attack",f.car,f.payload),/^Error: This crew member cannot act\.$/));
  unspent(f,power);
});
