// SPDX-License-Identifier: GPL-3.0-only
// A personal action saves the character and their own Item in one update that is read back (#35). A refused or failed
// update changes nothing and says so; it is never reported as done with the action spent and the item unchanged.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {itemPatch,savePerson,tryPerson} from "../module/services/person-update.mjs";
import {scene,driver,token,command,phases,resetGameplay,saved,gmNotices} from "./support/gameplay-fixture.mjs";

beforeEach(()=>resetGameplay());
const failure=async promise=>{try{await promise;}catch(error){return error;}assert.fail("the action was reported as done");};
const refuse={cancel:async()=>undefined,throw:async()=>{throw new Error("secret hook detail");}};
function person(name="Walker") {const p=driver(name);p.system.pedestrian={pace:"stationary"};game.actors.push(p);token(p,0,400,0);canvas.scene=scene;return p;}
const add=async(p,preset)=>{await command("setupPersonal",p,{preset});return p.items.at(-1);};
const snapshot=p=>JSON.stringify([p.system,[...p.items].map(item=>item.system)]);

// Each case: set-up returns the request to run; `encounter` starts one first.
const CASES={
  "putting a backpack on":async(p,start)=>{const pack=await add(p,"backpack");await start();return {item:pack,run:()=>command("changeBackpack",p,{itemId:pack.id,mode:"worn"}),done:()=>pack.system.wearMode==="worn"};},
  "putting a vest on":async(p,start)=>{const vest=await add(p,"vest");await start();return {item:vest,run:()=>command("changeVest",p,{itemId:vest.id,mode:"worn"}),done:()=>vest.system.wearMode==="worn"};},
  "putting a gas mask on":async(p,start)=>{const mask=await add(p,"gasMask");await start();return {item:mask,run:()=>command("wearPersonalVision",p,{itemId:mask.id,mode:"worn"}),done:()=>mask.system.wearMode==="worn"};},
  "storing a pistol in a vest":async p=>{const vest=await add(p,"vest");await command("changeVest",p,{itemId:vest.id,mode:"worn"});const pistol=await add(p,"heavyPistol");return {item:pistol,run:()=>command("movePersonalStorage",p,{itemId:pistol.id,packId:vest.id}),done:()=>pistol.system.storedIn===vest.id};},
  "changing a medical kit between encounters":async p=>{const kit=await add(p,"portableMedikit");return {item:kit,run:()=>command("changePortableKit",p,{itemId:kit.id,mode:"worn"}),done:()=>kit.system.wearMode==="worn"};},
  "wearing body armor":async p=>{const armor=await add(p,"improvedArmor");return {item:armor,run:()=>command("wearPersonalArmor",p,{itemId:armor.id}),done:()=>p.system.wornArmor===armor.id};},
  "recharging a power pack":async p=>{const pack=await add(p,"powerPack");pack.system.power.value=0;return {item:pack,run:()=>command("recordPersonalCharge",p,{itemId:pack.id,note:"Garage"}),done:()=>pack.system.power.value===pack.system.power.max&&p.system.campaign.log.length===1};},
  "cleaning a painted mask":async p=>{const mask=await add(p,"gasMask");mask.system.painted=true;return {item:mask,run:()=>command("cleanPersonalVision",p,{itemId:mask.id,note:"Washed"}),done:()=>mask.system.painted===false&&p.system.campaign.log.length===1};}
};
const IN_ENCOUNTER=new Set(["putting a backpack on","putting a vest on","putting a gas mask on"]);

for(const [label,prepare] of Object.entries(CASES)) {
  for(const mode of ["cancel","throw"]) test(`${label}: an update that is not saved (${mode}) changes nothing and says so`,async()=>{
    const p=person(),c=await prepare(p,()=>command("start")),update=p.update,before=snapshot(p);
    p.update=refuse[mode];
    const error=await failure(c.run());
    assert.match(error.message,/^Walker: .* could not be saved \(.*\); nothing changed\.$/);
    assert.equal(error.message.includes("secret hook detail"),mode==="throw");if(mode==="throw")assert.doesNotMatch(error.publicMessage,/secret hook detail/);
    assert.equal(snapshot(p),before);assert.equal(c.done(),false);
    p.update=update;await c.run();assert.equal(c.done(),true);
  });
  test(`${label}: the character and the item are saved in one update`,async()=>{
    const p=person(),c=await prepare(p,()=>command("start")),update=p.update,updates=[];
    p.update=async function(change,...rest){updates.push(change);return update.call(this,change,...rest);};
    c.item.update=async()=>assert.fail("the item is saved through its character");
    await c.run();
    assert.equal(updates.length,1);assert.equal(c.done(),true);
    if(IN_ENCOUNTER.has(label)){assert.equal(updates[0].items.length,1);assert.equal(p.system.lastFired,`${saved.id}:1`);}
  });
}

test("a timed backpack access or kit change that cannot be started spends no action",async()=>{
  for(const kind of ["backpack","kit"]) {
    resetGameplay();
    const p=person(),pack=kind==="backpack"?await add(p,"backpack"):null,thing=kind==="backpack"?await add(p,"heavyPistol"):await add(p,"portableMedikit");
    if(pack)await command("changeBackpack",p,{itemId:pack.id,mode:"laidDown"});
    await command("start");
    const run=()=>kind==="backpack"?command("movePersonalStorage",p,{itemId:thing.id,packId:pack.id}):command("changePortableKit",p,{itemId:thing.id,mode:"worn"});
    const update=p.update;p.update=refuse.cancel;
    assert.match((await failure(run())).message,/the start of .* could not be saved \(the update was refused\); nothing changed\./);
    assert.equal(p.system.lastFired,"");assert.equal(p.system.personalOperation?.kind,undefined);
    p.update=update;await run();assert.equal(p.system.lastFired,`${saved.id}:1`);assert.ok(p.system.personalOperation.kind);
  }
});

test("a backpack access whose end is not saved stays pending with the item where it was, and ends at the next phase end",async()=>{
  const p=person(),pack=await add(p,"backpack");await command("changeBackpack",p,{itemId:pack.id,mode:"laidDown"});const pistol=await add(p,"heavyPistol");
  await command("start");await command("movePersonalStorage",p,{itemId:pistol.id,packId:pack.id});
  const update=p.update,gm=gmNotices(),warn=console.warn;console.warn=()=>{};
  // The access ends some phases on (its die); until then nothing is written with items.
  p.update=async function(change,...rest){if(change.items)throw new Error("database offline");return update.call(this,change,...rest);};
  let report="";try{for(let i=0;i<40&&!/backpack access/.test(report);i++)report=await phases(1);}finally{p.update=update;console.warn=warn;}
  assert.match(report,/the end of the backpack access could not be saved \(the GM has the reason\); it stays pending and is tried again at the next phase end\./);
  assert.doesNotMatch(report,/database offline/);assert.ok(gm.some(text=>/database offline/.test(text)));
  assert.equal(pistol.system.storedIn??"",""); assert.equal(p.system.personalOperation.kind,"backpackStorage");
  assert.match(await phases(1),/stored in/);assert.equal(pistol.system.storedIn,pack.id);assert.equal(p.system.personalOperation.kind,undefined);
});

test("first aid whose result is not saved does not count; unsaved skill points are named for the GM",async()=>{
  const patient=person("Casualty"),helper=person("Medic");await command("start");await command("injurePerson",patient,{amount:3});
  const BaseRoll=Roll;globalThis.Roll=class extends BaseRoll{async evaluate(){await super.evaluate();if(this.formula==="2d6"){this.total=12;this.dice=[{results:[{result:6,active:true},{result:6,active:true}]}];}return this;}};
  try {
    const update=patient.update,before=JSON.stringify(patient.system.medical);patient.update=refuse.cancel;
    assert.match((await failure(command("firstAid",patient,{person:helper.id,inContact:true}))).message,/Casualty: the first-aid result \(its roll is discarded\) could not be saved \(the update was refused\); nothing changed\./);
    assert.equal(JSON.stringify(patient.system.medical),before);assert.deepEqual(helper.system.campaign?.skillPoints??[],[]);
    patient.update=update;helper.update=refuse.cancel;
    const report=await command("firstAid",patient,{person:helper.id,inContact:true});
    assert.equal(patient.system.medical.stable,true);
    assert.match(report,/Medic's two Paramedic skill points could not be saved \(the update was refused\); the GM adds them by hand\.$/);assert.doesNotMatch(report,/skill points awarded/);
  } finally {globalThis.Roll=BaseRoll;}
});

test("the helpers judge by what is saved: a write that saves and then throws counts, one that resolves unsaved does not",async()=>{
  const actor={name:"A",value:0,update:async()=>{actor.value=1;throw new Error("late failure");}},warn=console.warn;console.warn=()=>{};
  try {
    await savePerson(actor,{},()=>actor.value===1,"the change");
    assert.equal(await tryPerson(actor,{},()=>actor.value===1),"");
    assert.equal(await tryPerson({name:"B",update:async()=>({})},{},()=>false),"could not be saved (the update was refused)");
    await assert.rejects(savePerson({name:"B",update:async()=>({})},{},()=>false,"the change"),/^Error: B: the change could not be saved \(the update was refused\); nothing changed\.$/);
  } finally {console.warn=warn;}
  assert.deepEqual(itemPatch({id:"i1"},{"system.wearMode":"worn","system.durability.value":2,name:"N"}),{_id:"i1",system:{wearMode:"worn",durability:{value:2}},name:"N"});
});

test("a helped reload starts for both characters or for neither",async()=>{
  const p=person("Loader"),q=driver("Helper");q.system.pedestrian={pace:"stationary"};game.actors.push(q);token(q,25,400,0);
  const tube=await add(p,"bazooka");tube.system.ammunition.value=0;await command("setupPersonalClip",p,{itemId:tube.id});const shell=p.items.at(-1);
  await command("start");
  const run=()=>command("reloadPersonal",p,{itemId:tube.id,clipId:shell.id,person:q.id}),update=q.update;
  q.update=refuse.cancel;
  const error=await failure(run());
  assert.match(error.message,/^Helper: the helper's part in the reload could not be saved \(the update was refused\); nothing changed\.$/);
  assert.equal(p.system.lastFired,"");assert.equal(p.system.personalOperation?.encounter,undefined);assert.equal(q.system.lastFired,"");
  // The reloader's own start cannot be taken back either: both are named for the GM.
  const own=p.update;let writes=0;p.update=async function(...args){return ++writes>1?undefined:own.apply(this,args);};
  const stuck=await failure(run());p.update=own;
  assert.match(stuck.message,/^Helper: the helper's part in the reload could not be saved \(the update was refused\)\. The reload did not start, but Loader's part could not be taken back \(the update was refused\): it shows until the next phase end, and this turn's firing action is used\.$/);
  assert.equal(p.system.personalOperation.encounter,saved.id);
  assert.match(await phases(1),/Loader: a personal action with no GM record was cleared/);assert.equal(p.system.personalOperation.encounter,undefined);assert.equal(tube.system.ammunition.value,0);
});

test("a refill whose rounds are not added says the charge was made",async()=>{
  const p=person();p.system.campaign={funds:1000,log:[]};const pistol=await add(p,"heavyPistol");pistol.system.ammunition.value=1;
  const update=p.update;p.update=async function(change,...rest){return change.items?undefined:update.call(this,change,...rest);};
  const error=await failure(command("refillPersonal",p,{itemId:pistol.id}));
  assert.match(error.message,/^Walker: \$\d+ was charged, but the \d+ rounds for .* could not be added \(the update was refused\)\. Do not buy them again: the GM adds the rounds or refunds the charge\.$/);
  assert.equal(pistol.system.ammunition.value,1);
});

test("swapping worn armor keeps the old armor's condition in the same update, or changes nothing",async()=>{
  const p=person(),first=await add(p,"improvedArmor"),second=await add(p,"bodyArmor");await command("wearPersonalArmor",p,{itemId:first.id});
  p.system.bodyArmor.value-=2;const kept=p.system.bodyArmor.value,update=p.update,before=snapshot(p),updates=[];
  p.update=refuse.cancel;
  assert.match((await failure(command("wearPersonalArmor",p,{itemId:second.id}))).message,/the change of body armor could not be saved \(the update was refused\); nothing changed\./);
  assert.equal(snapshot(p),before);
  p.update=async function(change,...rest){updates.push(change);return update.call(this,change,...rest);};
  first.update=async()=>assert.fail("the armor taken off is saved through its character");
  await command("wearPersonalArmor",p,{itemId:second.id});
  assert.equal(updates.length,1);assert.equal(updates[0].items[0]._id,first.id);assert.equal(first.system.durability.value,kept);assert.equal(p.system.wornArmor,second.id);
});

test("armor recorded without an item: a change that is not saved leaves no extra item, however often it is repeated",async()=>{
  const p=person();p.system.bodyArmor={value:4,max:6};p.system.bodyArmorType="legacy";const armor=await add(p,"improvedArmor");
  const update=p.update,count=()=>p.items.length;
  // Its receipt (#965) is saved first; refused, nothing else is tried.
  p.update=refuse.cancel;
  assert.match((await failure(command("wearPersonalArmor",p,{itemId:armor.id}))).message,/the record of this change could not be saved \(the update was refused\); nothing changed\.$/);
  assert.equal(count(),1);
  // Refuses the character's own changes, but not a receipt.
  p.update=function(change,...rest){return Object.keys(change).every(key=>key.startsWith("flags."))?update.call(this,change,...rest):undefined;};
  for(let i=0;i<2;i++)assert.match((await failure(command("wearPersonalArmor",p,{itemId:armor.id}))).message,/the change of body armor could not be saved \(the update was refused\); nothing changed\.$/);
  assert.equal(count(),1);assert.equal(p.system.bodyArmor.value,4);
  // The clean-up fails too: the leftover item is named.
  const remove=p.deleteEmbeddedDocuments;p.deleteEmbeddedDocuments=async()=>{};
  assert.match((await failure(command("wearPersonalArmor",p,{itemId:armor.id}))).message,/the change of body armor could not be saved \(the update was refused\)\. A "Previously recorded body armor" item was added and could not be removed again: the GM deletes it/);
  assert.equal(count(),2);p.deleteEmbeddedDocuments=remove;
  // Half saved, so the character takes no other change until the GM has dealt with it.
  assert.match((await failure(command("setupPersonal",p,{preset:"smg"}))).message,/an earlier change \(the change of body armor\) was only partly saved/);
  await p.deleteEmbeddedDocuments("Item",[p.items.at(-1).id]);
  // The old record cannot be made into an item: nothing is overwritten.
  const create=p.createEmbeddedDocuments;p.createEmbeddedDocuments=async()=>[];p.update=update;
  assert.match((await failure(command("wearPersonalArmor",p,{itemId:armor.id}))).message,/the record of the armor being taken off could not be saved \(its creation was refused\); nothing changed\./);
  assert.equal(p.system.bodyArmor.value,4);assert.equal(p.system.wornArmor??"","");
  p.createEmbeddedDocuments=create;await command("wearPersonalArmor",p,{itemId:armor.id});
  assert.equal(count(),2);assert.equal(p.system.wornArmor,armor.id);assert.equal(p.items.at(-1).system.durability.value,4);
});

test("paint on worn face equipment that is not saved is reported for the GM, not as recorded",async()=>{
  const p=person(),mask=await add(p,"gasMask");await command("wearPersonalVision",p,{itemId:mask.id,mode:"worn"});
  const update=p.update;p.update=refuse.cancel;
  const report=await command("recordPersonalPaint",p,{});p.update=update;
  assert.match(report,/paint on worn face equipment could not be saved \(the update was refused\); the GM records it by hand\./);assert.notEqual(mask.system.painted,true);
  assert.match(await command("recordPersonalPaint",p,{}),/paint recorded on worn face equipment/);assert.equal(mask.system.painted,true);
});
