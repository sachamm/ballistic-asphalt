// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {PERSONAL_PRESETS} from "../module/data/personal-equipment.mjs";
import {PERSONAL_LAUNCHER_CAPACITY,personalLauncherRounds,planPersonalLauncherLoad,planPersonalLauncherShot} from "../module/rules/personal-grenade-launcher.mjs";
import {personalClip,personalLoad,personalLoadedPrice} from "../module/rules/personal-equipment.mjs";
import {saved,scene,driver,token,command,phases,resetGameplay,observer,roadDrawing,gm} from "./support/gameplay-fixture.mjs";
import {execute,phaseKey} from "../module/services/gameplay.mjs";
import {actorFunds,withFundsScope} from "../module/services/funds.mjs";

beforeEach(resetGameplay);
const empty=()=>structuredClone(PERSONAL_PRESETS.grenadeLauncher.system);
const loaded=rounds=>({...empty(),ammunition:{value:rounds.length,max:5},grenadeRounds:[...rounds]});

test("the hand-held launcher preset carries the p. 47 values and is sold empty",()=>{
  const preset=PERSONAL_PRESETS.grenadeLauncher;
  assert.equal(preset.type,"weapon");assert.equal(preset.system.kind,"personalGrenadeLauncher");
  assert.equal(preset.system.ge,2);assert.equal(preset.system.toHit,7);assert.equal(preset.system.cost,300);
  assert.deepEqual(preset.system.ammunition,{value:0,max:PERSONAL_LAUNCHER_CAPACITY});assert.deepEqual(preset.system.grenadeRounds,[]);
  assert.equal(personalLoadedPrice(preset),300);assert.equal(personalLoad([preset]),2);
});

test("launcher loading keeps exact order, enforces five rounds and charges only added grenades",()=>{
  const setup=planPersonalLauncherLoad(empty(),{rounds:["smoke","fragmentation:impact"]});
  assert.deepEqual(setup.nextRounds,["smoke","fragmentation:impact"]);assert.equal(setup.ammunition.value,2);assert.equal(setup.addedCost,0);
  const paid=planPersonalLauncherLoad(loaded(setup.nextRounds),{rounds:["thermal","paint:impact"],paid:true,mode:"replace"});
  assert.deepEqual(paid.nextRounds,["smoke","fragmentation:impact","thermal","paint:impact"]);assert.equal(paid.addedCost,100+20+50);
  assert.throws(()=>planPersonalLauncherLoad(loaded(paid.nextRounds),{rounds:["smoke","smoke"],paid:true}),/5-round capacity/);
  assert.throws(()=>planPersonalLauncherLoad(empty(),{rounds:Array(6).fill("smoke")}),/at most 5/);
  assert.throws(()=>planPersonalLauncherLoad(empty(),{rounds:["napalm"]}),/grenade payload/);
  assert.throws(()=>planPersonalLauncherLoad(empty(),{rounds:[],paid:true}),/at least one/);
  assert.throws(()=>personalLauncherRounds({...empty(),ammunition:{value:1,max:5}}),/exact grenade load order/);
  assert.throws(()=>personalLauncherRounds({...empty(),magazines:[{id:"m",ammunition:{value:0,max:5},grenadeRounds:[]}]}),/single five-round load/);
});

test("launcher shots pop the first round, use hand-weapon range modifiers and reach twenty inches",()=>{
  const data=loaded(["smoke:impact","thermal"]),origin={x:0,y:0};
  const near=planPersonalLauncherShot(data,{origin,target:{x:0,y:0.5},skill:1});
  assert.equal(near.round,"smoke");assert.equal(near.fuse,"impact");assert.deepEqual(near.remainingRounds,["thermal"]);assert.equal(near.ammunition.value,1);
  assert.deepEqual(near.modifiers,{range:4,skill:1,visibility:0,other:0});
  const far=planPersonalLauncherShot(loaded(["thermal"]),{origin,target:{x:0,y:20},delay:3});
  assert.equal(far.modifiers.range,-5);assert.equal(far.delay,3);assert.equal(far.fuse,"timer");
  assert.throws(()=>planPersonalLauncherShot(loaded(["thermal"]),{origin,target:{x:0,y:20.5}}),/twenty|20 inches/);
  assert.throws(()=>planPersonalLauncherShot(loaded(["thermal"]),{origin,target:{x:0,y:2},delay:6}),/delay/);
  assert.throws(()=>planPersonalLauncherShot(data,{origin,target:{x:0,y:2},fuse:"timer"}),/impact fuse/);
  assert.throws(()=>planPersonalLauncherShot(empty(),{origin,target:{x:0,y:2}}),/empty/);
});

async function grenadier({funds=0}={}) {
  const p=driver("Launcher grenadier");p.system.campaign={funds,log:[]};p.system.pedestrian={pace:"stationary"};
  game.actors.push(p);token(p,0,400,0);canvas.scene=scene;
  await command("setupPersonal",p,{preset:"grenadeLauncher"});return {p,item:p.items.at(-1)};
}

test("an on-foot character loads, fires in order and resolves each grenade after a five-phase flight",async()=>{
  const {p,item}=await grenadier({funds:200});
  await command("loadPersonalGrenadeLauncher",p,{itemId:item.id,rounds:["smoke:impact"]});
  const report=await command("loadPersonalGrenadeLauncher",p,{itemId:item.id,rounds:["paint:impact"],paid:true});
  assert.match(report,/\[smoke:impact, paint:impact\] \(\$70 paid\)/);assert.equal(actorFunds(p),130);
  assert.deepEqual(p.system.campaign.log.at(-1),{kind:"personalAmmunition",name:item.name,itemId:item.id,rounds:["paint:impact"],amount:-70});
  assert.deepEqual(Object.values(p.system.campaign.ledger).map(entry=>[entry.delta,entry.kind]),[[-70,"personalAmmunition"]]);
  await assert.rejects(command("refillPersonal",p,{itemId:item.id}),/loading action/);
  await command("start");
  await assert.rejects(command("loadPersonalGrenadeLauncher",p,{itemId:item.id,rounds:["smoke"]}),/between encounters/);
  await assert.rejects(command("personalAttack",p,{itemId:item.id,targetUuid:scene.tokens.contents[0].uuid}),/supported personal weapon/);
  const shot=await command("firePersonalGrenadeLauncher",p,{itemId:item.id,x:0.25,y:2.5});
  assert.match(shot,/launched smoke grenade \(to hit 7, landing roll in five phases; impact fuse\)/);
  assert.deepEqual(item.system.grenadeRounds,["paint:impact"]);assert.equal(item.system.ammunition.value,1);
  const grenade=saved.grenades[0];assert.equal(grenade.required,7);assert.equal(grenade.placed,false);assert.equal(grenade.actor,p.uuid);
  assert.deepEqual(grenade.origin,{x:0.375,y:4.625});assert.equal(grenade.modifiers.range,0);
  assert.equal(p.system.lastFired,`${saved.id}:${saved.turn}`);
  await assert.rejects(command("firePersonalGrenadeLauncher",p,{itemId:item.id,x:0.25,y:2.5}),/firing action/);assert.equal(item.system.ammunition.value,1);
  await phases(5);
  assert.equal(saved.grenades.length,0);assert.equal(saved.grenadeHistory.at(-1).type,"smoke");
  assert.ok(scene.drawings.some(drawing=>drawing.flags["ballistic-asphalt"].hazard.kind==="smoke"));
  assert.notEqual(p.system.lastFired,`${saved.id}:${saved.turn}`);
  assert.match(await command("firePersonalGrenadeLauncher",p,{itemId:item.id,x:0.25,y:2.5}),/launched paint grenade \(to hit 7, landing roll in five phases; impact fuse\)/);
  assert.deepEqual(item.system.grenadeRounds,[]);assert.equal(item.system.ammunition.value,0);assert.equal(saved.grenades[0].type,"paint");
  await phases(5);
  assert.equal(saved.grenades.length,0);assert.deepEqual(saved.grenadeHistory.map(entry=>entry.type),["smoke","paint"]);
  await assert.rejects(command("firePersonalGrenadeLauncher",p,{itemId:item.id,x:0.25,y:2.5}),/empty/);
});

test("launcher purchases and firing reject unsafe or unsupported states without spending",async()=>{
  const {p,item}=await grenadier({funds:10});
  await assert.rejects(command("loadPersonalGrenadeLauncher",p,{itemId:item.id,rounds:["thermal"],paid:true}),/Insufficient campaign funds; these grenades cost \$100/);
  assert.equal(item.system.ammunition.value,0);assert.equal(actorFunds(p),10);
  await command("start");
  await assert.rejects(command("firePersonalGrenadeLauncher",p,{itemId:item.id,x:0.25,y:2.5}),/empty/);
  assert.equal(p.system.lastFired,"");
  await command("end");
  await command("loadPersonalGrenadeLauncher",p,{itemId:item.id,rounds:["thermal"]});
  await command("start");
  await assert.rejects(command("firePersonalGrenadeLauncher",p,{itemId:item.id,x:0.25,y:30}),/twenty|20 inches/);
  assert.equal(item.system.ammunition.value,1);
  p.system.onFoot=false;
  await assert.rejects(command("firePersonalGrenadeLauncher",p,{itemId:item.id,x:0.25,y:2.5}),/Record this character's occupied vehicle/);
  assert.deepEqual(item.system.grenadeRounds,["thermal"]);
});

test("a failed encounter write restores the round, launcher and firing action so a retry fires once",async()=>{
  const {p,item}=await grenadier();
  await command("loadPersonalGrenadeLauncher",p,{itemId:item.id,rounds:["smoke","paint"]});
  await command("start");
  const set=game.settings.set.bind(game.settings);let fail=true;
  game.settings.set=async(...args)=>{if(fail&&args[1]==="encounter"&&args[2]?.grenades?.length){fail=false;throw new Error("encounter write failed");}return set(...args);};
  try {
    await assert.rejects(command("firePersonalGrenadeLauncher",p,{itemId:item.id,x:0.25,y:2.5}),/The launched grenade's encounter save failed \(the GM has the reason\)/);
    assert.deepEqual(item.system.grenadeRounds,["smoke","paint"]);assert.equal(item.system.ammunition.value,2);assert.equal(item.system.lastFired,"");
    assert.equal(p.system.lastFired,"");assert.equal(saved.grenades?.length??0,0);
    await command("firePersonalGrenadeLauncher",p,{itemId:item.id,x:0.25,y:2.5});
    assert.deepEqual(item.system.grenadeRounds,["paint"]);assert.equal(saved.grenades.length,1);assert.equal(saved.grenades[0].type,"smoke");
  } finally {game.settings.set=set;}
});

test("the sheet validates launcher target, modifier and timer inputs as one grenade input group",async()=>{
  const {attackNumberKeys,attackNumberGroup}=await import("../module/sheets/attack-inputs.mjs");
  assert.deepEqual(attackNumberGroup("firePersonalGrenadeLauncher"),["grenadeX","grenadeY","grenadeModifier","grenadeDelay"]);
  assert.deepEqual(attackNumberKeys("firePersonalGrenadeLauncher"),["grenadeX","grenadeY","grenadeModifier","grenadeDelay"]);
  assert.deepEqual(attackNumberKeys("firePersonalGrenadeLauncher",{fuse:"timer"}),["grenadeX","grenadeY","grenadeModifier","grenadeDelay"]);
  assert.deepEqual(attackNumberKeys("firePersonalGrenadeLauncher",{fuse:"impact"}),["grenadeX","grenadeY","grenadeModifier"]);
  const {personalLauncherNextFuse}=await import("../module/rules/personal-grenade-launcher.mjs");
  assert.equal(personalLauncherNextFuse(loaded(["smoke:impact","thermal"])),"impact");assert.equal(personalLauncherNextFuse(loaded(["thermal"])),"timer");assert.equal(personalLauncherNextFuse(empty()),"");
  const {readFileSync}=await import("node:fs");
  assert.match(readFileSync(new URL("../templates/record-sheet.hbs",import.meta.url),"utf8"),/data-action="firePersonalGrenadeLauncher" data-item-id="\{\{id\}\}" data-fuse="\{\{launcherNextFuse\}\}"/);
});

test("setup can append, unload or repair a mismatched record, and the sheet readouts describe the load",async()=>{
  const {personalLauncherSummary}=await import("../module/rules/personal-grenade-launcher.mjs");
  const {personalPresetAmmoNote}=await import("../module/rules/personal-equipment.mjs");
  assert.equal(personalPresetAmmoNote(PERSONAL_PRESETS.grenadeLauncher.system)," empty");
  assert.equal(personalPresetAmmoNote(PERSONAL_PRESETS.rifle.system)," loaded");
  assert.equal(personalPresetAmmoNote(PERSONAL_PRESETS.blade.system),"");
  const appended=planPersonalLauncherLoad(loaded(["smoke"]),{rounds:["paint"],mode:"append"});
  assert.deepEqual(appended.nextRounds,["smoke","paint"]);assert.equal(appended.addedCost,0);
  const broken={...empty(),ammunition:{value:3,max:5},grenadeRounds:["smoke"]};
  assert.equal(personalLauncherSummary(broken),"Load order needs repair: replace it during setup");
  assert.throws(()=>planPersonalLauncherLoad(broken,{rounds:["paint"],paid:true}),/exact grenade load order/);
  assert.deepEqual(planPersonalLauncherLoad(broken,{rounds:["thermal:impact"]}).nextRounds,["thermal:impact"]);
  assert.deepEqual(planPersonalLauncherLoad(loaded(["smoke"]),{rounds:[]}).ammunition,{value:0,max:5});
  assert.equal(personalLauncherSummary(loaded(["smoke:impact","thermal"])),"2 / 5 rounds; fires in order: smoke:impact, thermal");
  assert.equal(personalLauncherSummary(empty()),"0 / 5 rounds; empty");
  assert.match(personalLauncherSummary({...loaded(["smoke"]),toHit:13}),/^Invalid launcher record \(Launcher to-hit number/);
  assert.match(personalLauncherSummary({...loaded(["smoke"]),maxRange:-1}),/^Invalid launcher record \(Launcher maximum range/);
  assert.throws(()=>planPersonalLauncherShot({...loaded(["smoke"]),maxRange:Number.NaN},{origin:{x:0,y:0},target:{x:0,y:30}}),/maximum range/);
});

test("a timer-fused launcher round uses the chosen delay and detonates at that turn's end",async()=>{
  const {p,item}=await grenadier();
  await command("loadPersonalGrenadeLauncher",p,{itemId:item.id,rounds:["smoke"]});
  await command("start");
  const report=await command("firePersonalGrenadeLauncher",p,{itemId:item.id,x:0.375,y:2.625,delay:2});
  assert.match(report,/2-second timer/);
  const grenade=saved.grenades[0];assert.equal(grenade.fuse,"timer");assert.ok(grenade.detonatesAt>grenade.landsAt);
  await phases(5);assert.equal(saved.grenades[0].status,"landed");assert.equal(scene.drawings.length,0);
  await phases(10);assert.equal(saved.grenades.length,0);assert.equal(scene.drawings.length,1);
});

test("stored launchers, malformed records and other owners cannot fire it",async()=>{
  const {p,item}=await grenadier();
  await command("setupPersonal",p,{preset:"backpack",initialMode:"worn"});const pack=p.items.at(-1);
  await command("loadPersonalGrenadeLauncher",p,{itemId:item.id,rounds:["smoke"]});
  item.system.storedIn=pack.id;
  await command("start");
  await assert.rejects(command("firePersonalGrenadeLauncher",p,{itemId:item.id,x:0.25,y:2.5}),/Retrieve this launcher/);
  assert.equal(item.system.ammunition.value,1);assert.equal(p.system.lastFired,"");
  item.system.storedIn="";
  await assert.rejects(execute({action:"firePersonalGrenadeLauncher",actorUuid:p.uuid,payload:{phase:phaseKey(saved),itemId:item.id,x:0.25,y:2.5}},observer),/Own/);
  assert.equal(item.system.ammunition.value,1);assert.equal(saved.grenades?.length??0,0);
  item.system.toHit=Number.NaN;
  await assert.rejects(command("firePersonalGrenadeLauncher",p,{itemId:item.id,x:0.25,y:2.5}),/to-hit number/);
  assert.equal(item.system.ammunition.value,1);assert.equal(p.system.lastFired,"");
  await command("end");item.system.toHit=7;
  await assert.rejects(execute({action:"loadPersonalGrenadeLauncher",actorUuid:p.uuid,payload:{itemId:item.id,rounds:["paint"]}},observer),/Own/);
  assert.deepEqual(item.system.grenadeRounds,["smoke"]);
  assert.throws(()=>planPersonalLauncherShot(loaded(["smoke:impact"]),{origin:{x:0,y:0},target:{x:0,y:2},fuse:"timer"}),/uses an impact fuse\./);
  assert.throws(()=>planPersonalLauncherShot(loaded(["smoke"]),{origin:{x:0,y:0},target:{x:0,y:2},fuse:"impact"}),/uses a timer fuse; load impact-fused/);
});

// A pre-update hook cancellation: Foundry resolves update() without applying the change.
function cancelNext(document,when) {
  const update=document.update.bind(document);let armed=true;
  document.update=async changes=>{if(armed&&when(changes)){armed=false;return undefined;}return update(changes);};
}
function failNext(document,when,message) {
  const update=document.update.bind(document);let armed=true;
  document.update=async changes=>{if(armed&&when(changes)){armed=false;throw new Error(message);}return update(changes);};
}

test("a cancelled launcher write fires nothing and leaves the firing action unspent",async()=>{
  const {p,item}=await grenadier();
  await command("loadPersonalGrenadeLauncher",p,{itemId:item.id,rounds:["smoke","paint"]});
  await command("start");
  cancelNext(item,changes=>"system.lastFired" in changes);
  await assert.rejects(command("firePersonalGrenadeLauncher",p,{itemId:item.id,x:0.25,y:2.5}),/Saving the launcher's rounds was not confirmed/);
  assert.deepEqual(item.system.grenadeRounds,["smoke","paint"]);assert.equal(p.system.lastFired,"");assert.equal(saved.grenades?.length??0,0);
  await command("firePersonalGrenadeLauncher",p,{itemId:item.id,x:0.25,y:2.5});
  assert.deepEqual(item.system.grenadeRounds,["paint"]);assert.equal(saved.grenades.length,1);
});

test("a cancelled firing-action write restores the consumed round",async()=>{
  const {p,item}=await grenadier();
  await command("loadPersonalGrenadeLauncher",p,{itemId:item.id,rounds:["smoke"]});
  await command("start");
  cancelNext(p,changes=>"system.lastFired" in changes);
  await assert.rejects(command("firePersonalGrenadeLauncher",p,{itemId:item.id,x:0.25,y:2.5}),/Saving the character's firing action was not confirmed/);
  assert.deepEqual(item.system.grenadeRounds,["smoke"]);assert.equal(item.system.ammunition.value,1);assert.equal(item.system.lastFired,"");
  assert.equal(saved.grenades?.length??0,0);
});

for(const coded of [false,true])test(`an unconfirmed restoration after a failed${coded?" coded":""} encounter write is reported for both documents`,async()=>{
  const {p,item}=await grenadier();
  await command("loadPersonalGrenadeLauncher",p,{itemId:item.id,rounds:["smoke"]});
  await command("start");
  const set=game.settings.set.bind(game.settings);
  game.settings.set=async(...args)=>{if(args[1]==="encounter"&&args[2]?.grenades?.length)throw Object.assign(new Error("encounter write failed"),coded?{code:"storage-unavailable"}:{});return set(...args);};
  cancelNext(item,changes=>changes["system.lastFired"]==="");
  cancelNext(p,changes=>changes["system.lastFired"]==="");
  try {
    await assert.rejects(command("firePersonalGrenadeLauncher",p,{itemId:item.id,x:0.25,y:2.5}),error=>{
      assert.match(error.message,/^The launched grenade's encounter save failed \(the GM has the reason\) Recovery incomplete for the launcher's rounds and the character's firing action/);
      // A coded rejection is not the encounter store's own refusal, so its text stays private too (issue #190).
      assert.doesNotMatch(error.message,/encounter write failed/);
      assert.deepEqual(error.unrestored,["the launcher's rounds","the character's firing action"]);return true;
    });
  } finally {game.settings.set=set;}
});

test("Handgunner skill, wounds, night and smoke between thrower and target persist on the launched grenade",async()=>{
  const {p,item}=await grenadier();
  p.system.campaign.skills=[{key:"handgunner",level:2}];p.system.health.value=2;
  await command("loadPersonalGrenadeLauncher",p,{itemId:item.id,rounds:["paint"]});
  roadDrawing({x:0,y:200,rotation:0,shape:{width:50,height:100},flags:{"ballistic-asphalt":{hazard:{kind:"smoke",created:1,checked:[]}}}});
  await command("setNightCombat",null,{enabled:true});await command("start");
  await command("firePersonalGrenadeLauncher",p,{itemId:item.id,x:0.375,y:0.625,modifier:1});
  const modifiers=saved.grenades[0].modifiers;
  assert.equal(modifiers.skill,0);assert.equal(modifiers.range,-1);assert.equal(modifiers.other,1);
  assert.equal(modifiers.visibility,-5); // night -3, one inch of smoke -2
  assert.deepEqual(Object.keys(modifiers).sort(),["other","range","skill","visibility"]);
});

// The write lands, then the call rejects (for example a lost response); `meanwhile` runs between.
function applyThenFail(document,when,message,meanwhile=()=>{}) {
  const update=document.update.bind(document);let armed=true;
  document.update=async changes=>{const result=await update(changes);if(armed&&when(changes)){armed=false;meanwhile();throw new Error(message);}return result;};
}
async function launcherInEncounter(rounds=["smoke","paint"]) {
  const {p,item}=await grenadier();
  await command("loadPersonalGrenadeLauncher",p,{itemId:item.id,rounds});
  await command("start");return {p,item};
}
async function withSettings({set,get},run) {
  const original={set:game.settings.set,get:game.settings.get};
  if(set)game.settings.set=set(original.set.bind(game.settings));if(get)game.settings.get=get(original.get.bind(game.settings));
  try{await run();}finally{game.settings.set=original.set;game.settings.get=original.get;}
}

test("an encounter save that resolves without persisting the grenade refunds the round and firing action",async()=>{
  const {p,item}=await launcherInEncounter();
  await withSettings({set:set=>async(...args)=>args[1]==="encounter"&&args[2]?.grenades?.length?undefined:set(...args)},async()=>{
    await assert.rejects(command("firePersonalGrenadeLauncher",p,{itemId:item.id,x:0.25,y:2.5}),/^Error: The launched grenade was not confirmed saved in the encounter\.$/);
  });
  assert.deepEqual(item.system.grenadeRounds,["smoke","paint"]);assert.equal(item.system.lastFired,"");assert.equal(p.system.lastFired,"");assert.equal(saved.grenades?.length??0,0);
  await command("firePersonalGrenadeLauncher",p,{itemId:item.id,x:0.25,y:2.5});
  assert.deepEqual(item.system.grenadeRounds,["paint"]);assert.equal(saved.grenades.length,1);
});

test("an encounter save that persists and then rejects keeps the shot, so the grenade is never refunded",async()=>{
  const {p,item}=await launcherInEncounter();
  await withSettings({set:set=>async(...args)=>{const result=await set(...args);if(args[1]==="encounter"&&args[2]?.grenades?.length)throw new Error("response lost");return result;}},async()=>{
    const report=await command("firePersonalGrenadeLauncher",p,{itemId:item.id,x:0.25,y:2.5});
    assert.match(report,/launched smoke grenade/);
  });
  assert.deepEqual(item.system.grenadeRounds,["paint"]);assert.equal(saved.grenades.length,1);assert.equal(p.system.lastFired,`${saved.id}:${saved.turn}`);
  await assert.rejects(command("firePersonalGrenadeLauncher",p,{itemId:item.id,x:0.25,y:2.5}),/firing action/);assert.equal(saved.grenades.length,1);
});

test("an unreadable encounter after the save reports the uncertainty instead of refunding",async()=>{
  const {p,item}=await launcherInEncounter();
  let wrote=false;
  await withSettings({set:set=>async(...args)=>{if(args[1]==="encounter"&&args[2]?.grenades?.length){wrote=true;throw new Error("save failed");}return set(...args);},get:get=>(...args)=>{if(wrote)throw new Error("read failed");return get(...args);}},async()=>{
    await assert.rejects(command("firePersonalGrenadeLauncher",p,{itemId:item.id,x:0.25,y:2.5}),error=>{
      assert.match(error.message,/^save failed The encounter could not be re-read/);assert.equal(error.code,"personal-launcher-recovery-incomplete");return true;
    });
  });
  assert.deepEqual(item.system.grenadeRounds,["paint"]);
});

test("rollback after an unsaved grenade leaves a firing action changed elsewhere and restores the launcher",async()=>{
  const {p,item}=await launcherInEncounter();
  await withSettings({set:set=>async(...args)=>{if(args[1]==="encounter"&&args[2]?.grenades?.length){p.system.lastFired="other-action";return undefined;}return set(...args);}},async()=>{
    await assert.rejects(command("firePersonalGrenadeLauncher",p,{itemId:item.id,x:0.25,y:2.5}),error=>{
      assert.deepEqual(error.unrestored,["the character's firing action (changed elsewhere since this command wrote it)"]);return true;
    });
  });
  assert.equal(p.system.lastFired,"other-action");assert.deepEqual(item.system.grenadeRounds,["smoke","paint"]);assert.equal(item.system.lastFired,"");
});

test("the sheet readout separates invalid launcher records from repairable load orders",async()=>{
  const {personalLauncherSummary}=await import("../module/rules/personal-grenade-launcher.mjs");
  assert.match(personalLauncherSummary({...empty(),ammunition:{value:0,max:6}}),/^Invalid launcher record \(Launcher capacity must be/);
  assert.match(personalLauncherSummary({...empty(),magazines:[{id:"m",ammunition:{value:0,max:5},grenadeRounds:[]}]}),/^Invalid launcher record \(Hand-held grenade launchers use a single five-round load\.\)/);
  assert.equal(personalLauncherSummary({...empty(),ammunition:{value:1,max:5},grenadeRounds:["napalm"]}),"Load order needs repair: replace it during setup");
});

const ledgerKey=changes=>Object.keys(changes).some(key=>key.startsWith("system.campaign.ledger."));
const ledgerKinds=p=>Object.values(p.system.campaign.ledger??{}).map(entry=>[entry.delta,entry.kind]);

test("a failed or cancelled payment loads nothing, and the next purchase charges once",async()=>{
  for(const mode of ["throw","cancel"]) {
    resetGameplay();
    const {p,item}=await grenadier({funds:100});
    (mode==="throw"?(doc,when)=>failNext(doc,when,"ledger write failed"):cancelNext)(p,ledgerKey);
    await assert.rejects(command("loadPersonalGrenadeLauncher",p,{itemId:item.id,rounds:["smoke","paint"],paid:true}),mode==="throw"?/ledger write failed/:/was not confirmed/);
    assert.deepEqual(item.system.grenadeRounds,[]);assert.equal(actorFunds(p),100);
    await command("loadPersonalGrenadeLauncher",p,{itemId:item.id,rounds:["smoke","paint"],paid:true});
    assert.deepEqual(item.system.grenadeRounds,["smoke","paint"]);assert.equal(actorFunds(p),60);assert.equal(ledgerKinds(p).length,1);
  }
});

test("resolving the same purchase command again is refused, so it charges and loads once",async()=>{
  const {p,item}=await grenadier({funds:100});
  const run=()=>withFundsScope("launcherMessage1",()=>command("loadPersonalGrenadeLauncher",p,{itemId:item.id,rounds:["smoke"],paid:true}));
  await run();
  await assert.rejects(run(),error=>error.code==="funds-replayed");
  assert.deepEqual(item.system.grenadeRounds,["smoke"]);assert.equal(actorFunds(p),80);assert.deepEqual(Object.keys(p.system.campaign.ledger),["launcherMessage1-1"]);
});

test("a launcher write that fails after payment is refunded once, and a fresh purchase then charges once",async()=>{
  const {p,item}=await grenadier({funds:100});
  failNext(item,changes=>"system.grenadeRounds" in changes,"launcher write failed");
  await withFundsScope("launcherMessage2",async()=>{
    await assert.rejects(command("loadPersonalGrenadeLauncher",p,{itemId:item.id,rounds:["thermal"],paid:true}),/^Error: Saving the launcher's rounds failed \(the GM has the reason\)$/);
  });
  assert.deepEqual(item.system.grenadeRounds,[]);assert.equal(actorFunds(p),100);
  assert.deepEqual(ledgerKinds(p),[[-100,"personalAmmunition"],[100,"personalAmmunitionRefund"]]);
  assert.deepEqual(Object.keys(p.system.campaign.ledger),["launcherMessage2-1","launcherMessage2-1-refund"]);
  assert.equal(p.system.campaign.log.at(-1).refunds,"launcherMessage2-1");
  await withFundsScope("launcherMessage3",()=>command("loadPersonalGrenadeLauncher",p,{itemId:item.id,rounds:["thermal"],paid:true}));
  assert.deepEqual(item.system.grenadeRounds,["thermal"]);assert.equal(actorFunds(p),0);
});

test("a launcher that may hold the paid rounds keeps the payment and names the transaction",async()=>{
  const {p,item}=await grenadier({funds:100});
  applyThenFail(item,changes=>"system.grenadeRounds" in changes,"launcher response lost",()=>{item.system.grenadeRounds=["thermal"];item.system.ammunition.value=1;});
  await assert.rejects(command("loadPersonalGrenadeLauncher",p,{itemId:item.id,rounds:["smoke"],paid:true}),error=>{
    assert.match(error.message,/^Saving the launcher's rounds failed \(the GM has the reason\) Recovery incomplete for the launcher's rounds \(changed elsewhere since this command wrote it\); check them before retrying\. Payment \S+ was kept/);
    assert.equal(error.txId,Object.keys(p.system.campaign.ledger)[0]);return true;
  });
  assert.deepEqual(item.system.grenadeRounds,["thermal"]);assert.equal(actorFunds(p),80);
});

test("a failed refund is reported with the payment it leaves charged",async()=>{
  const {p,item}=await grenadier({funds:100});
  failNext(item,changes=>"system.grenadeRounds" in changes,"launcher write failed");
  const update=p.update.bind(p);
  p.update=async changes=>{if(Object.keys(changes).some(key=>key.endsWith("-refund")))throw new Error("refund write failed");return update(changes);};
  await assert.rejects(command("loadPersonalGrenadeLauncher",p,{itemId:item.id,rounds:["smoke"],paid:true}),error=>{
    assert.match(error.message,/^Saving the launcher's rounds failed \(the GM has the reason\) Recovery incomplete for the refund of payment \S+; check them before retrying\. Refund failure: refund write failed$/);
    // The refund's own failure stays out of the chat card (issue #190).
    assert.match(error.publicMessage,/^Saving the launcher's rounds failed \(the GM has the reason\) Recovery incomplete for the refund of payment \S+; check them before retrying\. Refund failure: the GM has the reason\.$/);
    assert.doesNotMatch(error.publicMessage,/launcher write failed|refund write failed/);
    assert.ok(error.txId);return true;
  });
  assert.deepEqual(item.system.grenadeRounds,[]);assert.equal(actorFunds(p),80);
});

test("a setup load never writes campaign data, and a rejected launcher write is reported and left as found",async()=>{
  const {p,item}=await grenadier({funds:100});
  const writes=[];const update=p.update.bind(p);p.update=async changes=>{writes.push(changes);return update(changes);};
  applyThenFail(item,changes=>"system.grenadeRounds" in changes&&changes["system.grenadeRounds"].length,"launcher response lost",()=>{p.system.campaign.log.push({kind:"other"});});
  await assert.rejects(command("loadPersonalGrenadeLauncher",p,{itemId:item.id,rounds:["smoke"]}),/^Error: Saving the launcher's rounds failed \(the GM has the reason\) Recovery incomplete for the launcher's rounds \(its rejected write may instead have been recorded by another action; left as found\)/);
  assert.deepEqual(item.system.grenadeRounds,["smoke"]);assert.deepEqual(writes,[]);
  assert.equal(actorFunds(p),100);assert.deepEqual(p.system.campaign.log,[{kind:"other"}]);
});

test("overlapping purchases on one character keep every deduction",async()=>{
  const {p,item}=await grenadier({funds:500});
  await command("setupPersonal",p,{preset:"grenadeLauncher"});const second=p.items.at(-1);
  await Promise.all([
    command("loadPersonalGrenadeLauncher",p,{itemId:item.id,rounds:["thermal"],paid:true}),
    command("loadPersonalGrenadeLauncher",p,{itemId:second.id,rounds:["thermal","smoke"],paid:true}),
    command("buyPersonal",p,{preset:"smokeGrenade"})
  ]);
  assert.deepEqual(item.system.grenadeRounds,["thermal"]);assert.deepEqual(second.system.grenadeRounds,["thermal","smoke"]);
  assert.equal(actorFunds(p),500-100-120-20);assert.equal(Object.keys(p.system.campaign.ledger).length,3);
});

test("overlapping purchases on one launcher queue behind a slow write, so both rounds load and are paid and logged once",async()=>{
  const {p,item}=await grenadier({funds:500});
  // A slow launcher write, as over a network: the second purchase must not plan from the same baseline.
  const update=item.update.bind(item);item.update=changes=>new Promise(resolve=>setTimeout(()=>resolve(update(changes)),5));
  await Promise.all([
    command("loadPersonalGrenadeLauncher",p,{itemId:item.id,rounds:["thermal"],paid:true}),
    command("loadPersonalGrenadeLauncher",p,{itemId:item.id,rounds:["paint"],paid:true})
  ]);
  assert.deepEqual(item.system.grenadeRounds,["thermal","paint"]);assert.equal(item.system.ammunition.value,2);
  assert.equal(actorFunds(p),500-100-20);
  assert.deepEqual(p.system.campaign.log.map(entry=>entry.rounds),[["thermal"],["paint"]]);
});

test("a double fire from one launcher spends one round, one firing action and records one grenade",async()=>{
  const {p,item}=await launcherInEncounter();
  const results=await Promise.allSettled([1,2].map(()=>command("firePersonalGrenadeLauncher",p,{itemId:item.id,x:0.25,y:2.5})));
  assert.deepEqual(results.map(result=>result.status).sort(),["fulfilled","rejected"]);
  assert.match(results.find(result=>result.status==="rejected").reason.message,/firing action/);
  assert.deepEqual(item.system.grenadeRounds,["paint"]);assert.equal(saved.grenades.length,1);
});

test("two characters firing launchers in the same phase both keep their grenades, even with a slow encounter save",async()=>{
  const {p,item}=await grenadier();
  // An encounter save that settles on a later tick, as over Foundry's socket.
  await withSettings({set:set=>(...args)=>new Promise((resolve,reject)=>setTimeout(()=>set(...args).then(resolve,reject),5))},async()=>{
  const q=driver("Second grenadier");q.system.campaign={funds:0,log:[]};q.system.pedestrian={pace:"stationary"};game.actors.push(q);token(q,200,400,0);
  await command("setupPersonal",q,{preset:"grenadeLauncher"});const other=q.items.at(-1);
  await command("loadPersonalGrenadeLauncher",p,{itemId:item.id,rounds:["smoke"]});
  await command("loadPersonalGrenadeLauncher",q,{itemId:other.id,rounds:["paint"]});
  await command("start");
  await Promise.all([
    command("firePersonalGrenadeLauncher",p,{itemId:item.id,x:0.25,y:2.5}),
    command("firePersonalGrenadeLauncher",q,{itemId:other.id,x:2.25,y:2.5})
  ]);
  assert.deepEqual(saved.grenades.map(grenade=>grenade.type).sort(),["paint","smoke"]);
  assert.equal(item.system.ammunition.value,0);assert.equal(other.system.ammunition.value,0);
  });
});

test("a setup load that changes nothing writes nothing and succeeds",async()=>{
  const {p,item}=await grenadier();
  await command("loadPersonalGrenadeLauncher",p,{itemId:item.id,rounds:["smoke"]});
  // Foundry resolves an empty-diff update without a document; such a write must not be attempted.
  let calls=0;item.update=async()=>{calls++;return undefined;};
  await command("loadPersonalGrenadeLauncher",p,{itemId:item.id,rounds:["smoke"]});
  assert.equal(calls,0);assert.deepEqual(item.system.grenadeRounds,["smoke"]);
});

test("rejected shots spend nothing: bad timer, invalid target, overloaded or incapacitated character",async()=>{
  const {p,item}=await launcherInEncounter(["smoke"]);
  const unchanged=()=>{assert.deepEqual(item.system.grenadeRounds,["smoke"]);assert.equal(p.system.lastFired,"");assert.equal(saved.grenades?.length??0,0);};
  for(const delay of [0,2.5,6])await assert.rejects(command("firePersonalGrenadeLauncher",p,{itemId:item.id,x:0.25,y:2.5,delay}),/delay/);
  unchanged();
  await assert.rejects(command("firePersonalGrenadeLauncher",p,{itemId:item.id,x:0.25,y:-1}),/Grenade target Y/);unchanged();
  item.system.ge=7;
  await assert.rejects(command("firePersonalGrenadeLauncher",p,{itemId:item.id,x:0.25,y:2.5}),/Reduce this loadout to 6 GE/);unchanged();
  item.system.ge=2;p.system.health.value=0;
  await assert.rejects(command("firePersonalGrenadeLauncher",p,{itemId:item.id,x:0.25,y:2.5}));unchanged();
});

test("the sheet shows the launcher's effective to-hit number and range from the rules",async()=>{
  const {personalLauncherLimits}=await import("../module/rules/personal-grenade-launcher.mjs");
  assert.deepEqual(personalLauncherLimits(empty()),{toHit:7,maxRange:20});
  assert.deepEqual(personalLauncherLimits({...empty(),toHit:8,maxRange:12}),{toHit:8,maxRange:12});
  assert.deepEqual(personalLauncherLimits({...empty(),maxRange:1000}),{toHit:7,maxRange:20});
  assert.throws(()=>personalLauncherLimits({...empty(),toHit:13}),/to-hit number/);
  const shot=planPersonalLauncherShot({...loaded(["smoke"]),toHit:8,maxRange:12},{origin:{x:0,y:0},target:{x:0,y:2}});
  assert.equal(shot.required,8);
  assert.throws(()=>planPersonalLauncherShot({...loaded(["smoke"]),maxRange:12},{origin:{x:0,y:0},target:{x:0,y:13}}),/12 inches/);
  const {readFileSync}=await import("node:fs");
  const template=readFileSync(new URL("../templates/record-sheet.hbs",import.meta.url),"utf8");
  assert.match(template,/<p>\{\{launcherRange\}\}-inch maximum, landing roll against \{\{launcherToHit\}\}/);
  assert.doesNotMatch(template,/twenty-inch maximum, landing roll against 7/);
});

test("a firing action spent elsewhere during the launcher write is a conflict, and the round is restored",async()=>{
  const {p,item}=await launcherInEncounter();
  const update=item.update.bind(item);let armed=true;
  item.update=async changes=>{const result=await update(changes);if(armed&&changes["system.lastFired"]){armed=false;p.system.lastFired=changes["system.lastFired"];p.system.pedestrian.pace="stationary";}return result;};
  await assert.rejects(command("firePersonalGrenadeLauncher",p,{itemId:item.id,x:0.25,y:2.5}),/^Error: The character's firing action changed while this command was running/);
  assert.deepEqual(item.system.grenadeRounds,["smoke","paint"]);assert.equal(item.system.lastFired,"");assert.equal(saved.grenades?.length??0,0);
});

test("a capacity edit made while the payment is recorded refunds the purchase and keeps the edit",async()=>{
  const {p,item}=await grenadier({funds:200});
  await command("loadPersonalGrenadeLauncher",p,{itemId:item.id,rounds:["smoke","smoke"]});
  const update=p.update.bind(p);let armed=true;
  p.update=async changes=>{const result=await update(changes);if(armed&&ledgerKey(changes)){armed=false;item.system.ammunition.max=3;}return result;};
  await assert.rejects(command("loadPersonalGrenadeLauncher",p,{itemId:item.id,rounds:["paint","paint","paint"],paid:true}),/launcher changed while the purchase was being recorded/);
  assert.equal(item.system.ammunition.max,3);assert.deepEqual(item.system.grenadeRounds,["smoke","smoke"]);
  assert.equal(actorFunds(p),200);assert.deepEqual(ledgerKinds(p),[[-60,"personalAmmunition"],[60,"personalAmmunitionRefund"]]);
});

test("a payment that persisted but whose response was lost still loads the rounds and charges once",async()=>{
  const {p,item}=await grenadier({funds:100});
  applyThenFail(p,ledgerKey,"payment response lost");
  await command("loadPersonalGrenadeLauncher",p,{itemId:item.id,rounds:["thermal"],paid:true});
  assert.deepEqual(item.system.grenadeRounds,["thermal"]);assert.equal(actorFunds(p),0);assert.deepEqual(ledgerKinds(p),[[-100,"personalAmmunition"]]);
});

test("the sheet offers firing only for a valid, nonempty launcher",async()=>{
  const {personalLauncherFireable}=await import("../module/rules/personal-grenade-launcher.mjs");
  assert.equal(personalLauncherFireable(loaded(["smoke"])),true);
  assert.equal(personalLauncherFireable(empty()),false);
  assert.equal(personalLauncherFireable({...empty(),ammunition:{value:2,max:5},grenadeRounds:["smoke"]}),false);
  assert.equal(personalLauncherFireable({...loaded(["smoke"]),magazines:[{id:"m",ammunition:{value:0,max:5},grenadeRounds:[]}]}),false);
  assert.equal(personalLauncherFireable({...loaded(["smoke"]),toHit:13}),false);
  const {readFileSync}=await import("node:fs");
  assert.match(readFileSync(new URL("../templates/record-sheet.hbs",import.meta.url),"utf8"),/\{\{#if launcherFireable\}\}<button type="button" data-action="firePersonalGrenadeLauncher"/);
});

test("a firing action spent while the token is resolved refuses the shot and spends nothing",async()=>{
  const {p,item}=await launcherInEncounter();
  const active=p.getActiveTokens.bind(p);let calls=0;
  p.getActiveTokens=(...args)=>{if(++calls===1)p.system.lastFired=`${saved.id}:${saved.turn}`;return active(...args);};
  await assert.rejects(command("firePersonalGrenadeLauncher",p,{itemId:item.id,x:0.25,y:2.5}),/already used this turn's firing action/);
  assert.equal(calls,1);assert.deepEqual(item.system.grenadeRounds,["smoke","paint"]);assert.equal(item.system.lastFired,"");assert.equal(saved.grenades?.length??0,0);
});

test("a launcher write that persists before rejecting is left loaded and keeps its payment",async()=>{
  const {p,item}=await grenadier({funds:100});
  applyThenFail(item,changes=>"system.grenadeRounds" in changes,"launcher hook failed");
  await assert.rejects(command("loadPersonalGrenadeLauncher",p,{itemId:item.id,rounds:["thermal"],paid:true}),error=>{
    assert.match(error.message,/^Saving the launcher's rounds failed \(the GM has the reason\) Recovery incomplete for the launcher's rounds \(its rejected write may instead have been recorded by another action; left as found\)/);
    assert.match(error.message,/Payment \S+ was kept/);return true;
  });
  assert.deepEqual(item.system.grenadeRounds,["thermal"]);assert.equal(actorFunds(p),0);assert.deepEqual(ledgerKinds(p),[[-100,"personalAmmunition"]]);
});

test("a confirmed launcher write whose restoration persists before rejecting still refunds the purchase",async()=>{
  const {p,item}=await grenadier({funds:100});
  const update=item.update.bind(item);let armed=true;
  // The load is confirmed; the encounter starting during it forces the rollback.
  item.update=async changes=>{const result=await update(changes);if(changes["system.grenadeRounds"]?.length){await command("start");return result;}if(armed){armed=false;throw new Error("restore hook failed");}return result;};
  await assert.rejects(command("loadPersonalGrenadeLauncher",p,{itemId:item.id,rounds:["thermal"],paid:true}),/^Error: An encounter started while the launcher was being loaded; nothing was loaded\.$/);
  assert.deepEqual(item.system.grenadeRounds,[]);assert.equal(actorFunds(p),100);
  assert.deepEqual(ledgerKinds(p),[[-100,"personalAmmunition"],[100,"personalAmmunitionRefund"]]);
});

test("a refund that persists before its call rejects is not reported as missing",async()=>{
  const {p,item}=await grenadier({funds:100});
  failNext(item,changes=>"system.grenadeRounds" in changes,"launcher write failed");
  applyThenFail(p,changes=>Object.keys(changes).some(key=>key.endsWith("-refund")),"refund response lost");
  await assert.rejects(command("loadPersonalGrenadeLauncher",p,{itemId:item.id,rounds:["thermal"],paid:true}),/^Error: Saving the launcher's rounds failed \(the GM has the reason\)$/);
  assert.deepEqual(item.system.grenadeRounds,[]);assert.equal(actorFunds(p),100);
  assert.deepEqual(ledgerKinds(p),[[-100,"personalAmmunition"],[100,"personalAmmunitionRefund"]]);
});

test("a launcher stored or destroyed while the token is resolved cannot fire",async()=>{
  for(const change of [item=>{item.system.storedIn="pack";},item=>{item.system.durability.value=0;}]) {
    resetGameplay();
    const {p,item}=await launcherInEncounter();
    const active=p.getActiveTokens.bind(p);let calls=0;
    p.getActiveTokens=(...args)=>{if(++calls===1)change(item);return active(...args);};
    await assert.rejects(command("firePersonalGrenadeLauncher",p,{itemId:item.id,x:0.25,y:2.5}),/Retrieve this launcher|destroyed|Repair the invalid backpack/);
    assert.equal(calls,1);assert.deepEqual(item.system.grenadeRounds,["smoke","paint"]);assert.equal(p.system.lastFired,"");assert.equal(saved.grenades?.length??0,0);
  }
});

test("an encounter started while a purchase is paid loads nothing and refunds it",async()=>{
  const {p,item}=await grenadier({funds:100});
  const update=p.update.bind(p);let armed=true,started;
  p.update=async changes=>{const result=await update(changes);if(armed&&ledgerKey(changes)){armed=false;started=command("start");await started;}return result;};
  await assert.rejects(command("loadPersonalGrenadeLauncher",p,{itemId:item.id,rounds:["thermal"],paid:true}),/encounter started while the purchase was being recorded/);
  assert.ok(saved.active);assert.deepEqual(item.system.grenadeRounds,[]);assert.equal(actorFunds(p),100);
  assert.deepEqual(ledgerKinds(p),[[-100,"personalAmmunition"],[100,"personalAmmunitionRefund"]]);
});

test("a cancelled firing-action write never rolls back the same action recorded elsewhere",async()=>{
  const {p,item}=await launcherInEncounter();
  const key=`${saved.id}:${saved.turn}`;let armed=true;
  const update=p.update.bind(p);
  p.update=async changes=>{if(armed&&changes["system.lastFired"]===key){armed=false;p.system.lastFired=key;p.system.pedestrian.pace="stationary";return undefined;}return update(changes);};
  await assert.rejects(command("firePersonalGrenadeLauncher",p,{itemId:item.id,x:0.25,y:2.5}),/^Error: Saving the character's firing action was not confirmed; nothing further was written.$/);
  assert.equal(p.system.lastFired,key);assert.equal(p.system.pedestrian.pace,"stationary");assert.deepEqual(item.system.grenadeRounds,["smoke","paint"]);assert.equal(saved.grenades?.length??0,0);
});

test("a character who boards during the token lookup cannot fire the launcher",async()=>{
  const {p,item}=await launcherInEncounter();
  const active=p.getActiveTokens.bind(p);let calls=0;
  p.getActiveTokens=(...args)=>{if(++calls===1)p.system.onFoot=false;return active(...args);};
  await assert.rejects(command("firePersonalGrenadeLauncher",p,{itemId:item.id,x:0.25,y:2.5}),/changed position/);
  assert.equal(calls,1);assert.deepEqual(item.system.grenadeRounds,["smoke","paint"]);assert.equal(p.system.lastFired,"");assert.equal(saved.grenades?.length??0,0);
});

test("a launcher destroyed or stored while a purchase is paid loads nothing and refunds it",async()=>{
  for(const change of [item=>{item.system.durability.value=0;},item=>{item.system.quantity=2;},item=>{item.system.magazines=[{id:"m",ammunition:{value:0,max:5},grenadeRounds:[]}];},item=>{item.system.storedIn="pack";}]) {
    resetGameplay();
    const {p,item}=await grenadier({funds:100});
    const update=p.update.bind(p);let armed=true;
    p.update=async changes=>{const result=await update(changes);if(armed&&ledgerKey(changes)){armed=false;change(item);}return result;};
    await assert.rejects(command("loadPersonalGrenadeLauncher",p,{itemId:item.id,rounds:["thermal"],paid:true}),/destroyed|individual launcher|single five-round load|Retrieve this launcher/);
    assert.deepEqual(item.system.grenadeRounds,[]);assert.equal(actorFunds(p),100);
    assert.deepEqual(ledgerKinds(p),[[-100,"personalAmmunition"],[100,"personalAmmunitionRefund"]]);
  }
});

test("a rejected firing-action write leaves an action recorded elsewhere spent and reports it",async()=>{
  const {p,item}=await launcherInEncounter();
  const key=`${saved.id}:${saved.turn}`,update=p.update.bind(p);let armed=true;
  p.update=async changes=>{if(armed&&changes["system.lastFired"]===key){armed=false;p.system.lastFired=key;p.system.pedestrian.pace="stationary";throw new Error("actor write rejected");}return update(changes);};
  await assert.rejects(command("firePersonalGrenadeLauncher",p,{itemId:item.id,x:0.25,y:2.5}),error=>{
    assert.match(error.message,/^Saving the character's firing action failed \(the GM has the reason\) Recovery incomplete for the character's firing action \(its rejected write may instead have been recorded by another action; left as found\)/);
    assert.deepEqual(error.unrestored,["the character's firing action (its rejected write may instead have been recorded by another action; left as found)"]);return true;
  });
  assert.equal(p.system.lastFired,key);assert.deepEqual(item.system.grenadeRounds,["smoke","paint"]);assert.equal(item.system.lastFired,"");assert.equal(saved.grenades?.length??0,0);
});

test("a shot queued behind a slow one is refused once the phase has advanced",async()=>{
  const {p,item}=await grenadier();
  await command("loadPersonalGrenadeLauncher",p,{itemId:item.id,rounds:["smoke","paint"]});
  const other=driver("Second grenadier");other.system.pedestrian={pace:"stationary"};game.actors.push(other);token(other,0,400,0);
  await command("setupPersonal",other,{preset:"grenadeLauncher"});const second=other.items.at(-1);
  await command("loadPersonalGrenadeLauncher",other,{itemId:second.id,rounds:["smoke"]});
  await command("start");
  let release;const held=new Promise(resolve=>release=resolve),update=item.update.bind(item);
  item.update=async changes=>{await held;return update(changes);};
  const stale=phaseKey(saved);
  const first=command("firePersonalGrenadeLauncher",p,{itemId:item.id,x:0.25,y:2.5});
  const queuedShot=command("firePersonalGrenadeLauncher",other,{itemId:second.id,x:0.25,y:2.5,phase:stale});
  await new Promise(resolve=>setTimeout(resolve,5));
  await command("next");assert.notEqual(phaseKey(saved),stale);
  release();
  await assert.rejects(first,/encounter changed before the grenade was recorded|changed while this command was running/);
  await assert.rejects(queuedShot,/current encounter phase/);
  assert.deepEqual(second.system.grenadeRounds,["smoke"]);assert.equal(other.system.lastFired,"");assert.deepEqual(item.system.grenadeRounds,["smoke","paint"]);
});

test("the sheet offers no launcher actions for a stored, destroyed or stacked launcher",async()=>{
  const {readFileSync}=await import("node:fs");
  const template=readFileSync(new URL("../templates/record-sheet.hbs",import.meta.url),"utf8");
  assert.match(template,/\{\{else\}\}\{\{#if launcherUsable\}\}<div class="ba-controls"><label>Launcher rounds in load order/);
  assert.match(template,/<p>Retrieve, repair or separate this \{\{#if launcher\}\}launcher\{\{else\}\}clip\{\{\/if\}\} before loading it\{\{#if launcher\}\} or adding a spare clip\{\{\/if\}\}\.<\/p>/);
});

test("a setup load is undone when an encounter starts while the launcher write is pending",async()=>{
  const {p,item}=await grenadier();
  const update=item.update.bind(item);let armed=true;
  item.update=async changes=>{const result=await update(changes);if(armed){armed=false;await command("start");}return result;};
  await assert.rejects(command("loadPersonalGrenadeLauncher",p,{itemId:item.id,rounds:["smoke"]}),/^Error: An encounter started while the launcher was being loaded/);
  assert.ok(saved.active);assert.deepEqual(item.system.grenadeRounds,[]);assert.equal(item.system.ammunition.value,0);
});

test("a payment refused as a replay is never mistaken for a lost response",async()=>{
  const {p,item}=await grenadier({funds:200});
  await withFundsScope("launcherMessage9",()=>command("loadPersonalGrenadeLauncher",p,{itemId:item.id,rounds:["thermal"],paid:true}));
  assert.equal(actorFunds(p),100);
  // A direct service call in the same scope reuses the id, bypassing the command-level replay
  // check; the ledger already holds it.
  const {loadPersonalGrenadeLauncher}=await import("../module/services/personal-grenade-launcher.mjs");
  await withFundsScope("launcherMessage9",async()=>{
    await assert.rejects(loadPersonalGrenadeLauncher(p,{itemId:item.id,rounds:["thermal"],paid:true},{active:false},gm),/already recorded/);
  });
  assert.deepEqual(item.system.grenadeRounds,["thermal"]);assert.equal(actorFunds(p),100);assert.deepEqual(ledgerKinds(p),[[-100,"personalAmmunition"]]);
});

test("a launcher refilled while the firing-action write is pending records no grenade",async()=>{
  const {p,item}=await launcherInEncounter();
  const update=p.update.bind(p);let armed=true;
  p.update=async changes=>{const result=await update(changes);if(armed&&changes["system.lastFired"]){armed=false;item.system.grenadeRounds=["smoke","paint"];item.system.ammunition.value=2;item.system.lastFired="";}return result;};
  await assert.rejects(command("firePersonalGrenadeLauncher",p,{itemId:item.id,x:0.25,y:2.5}),error=>{
    assert.match(error.message,/^The launcher, character or token changed before the grenade was recorded; nothing was fired\.$/);assert.equal(error.code,undefined);return true;
  });
  assert.equal(saved.grenades?.length??0,0);assert.equal(p.system.lastFired,"");assert.deepEqual(item.system.grenadeRounds,["smoke","paint"]);
});

test("the setup control is labelled as replacing the load",async()=>{
  const {readFileSync}=await import("node:fs");
  const template=readFileSync(new URL("../templates/record-sheet.hbs",import.meta.url),"utf8");
  assert.match(template,/data-paid="false" aria-label="Replace the load during setup for \{\{launcherLoadLabel\}\}">Replace load during setup<\/button>/);
});

test("a character who boards or a launcher destroyed during the shot's writes records no grenade",async()=>{
  for(const [change] of [[(p)=>{p.system.onFoot=false;},/changed position/],[(p,item)=>{item.system.durability.value=0;},/destroyed/],[(p,item)=>{item.system.storedIn="pack";},/Retrieve this launcher|Repair the invalid backpack/],[(p,item)=>{item.system.magazines=[{id:"m",ammunition:{value:0,max:5},grenadeRounds:[]}];},/single five-round load/],[(p,item)=>{item.system.ge=40;},/Reduce this loadout/]]) {
    resetGameplay();
    const {p,item}=await launcherInEncounter();
    const update=p.update.bind(p);let armed=true;
    p.update=async changes=>{const result=await update(changes);if(armed&&changes["system.lastFired"]){armed=false;change(p,item);}return result;};
    await assert.rejects(command("firePersonalGrenadeLauncher",p,{itemId:item.id,x:0.25,y:2.5}),error=>{assert.match(error.message,/changed before the grenade was recorded; nothing was fired\.$/);return true;});
    assert.equal(saved.grenades?.length??0,0);assert.equal(p.system.lastFired,"");assert.deepEqual(item.system.grenadeRounds,["smoke","paint"]);assert.equal(item.system.lastFired,"");
  }
});

test("a range, to-hit or token change during the shot's writes records no grenade and restores the round",async()=>{
  for(const change of [(p,item)=>{item.system.maxRange=1;},(p,item)=>{item.system.toHit=9;},(p)=>{p.getActiveTokens(false,true)[0].x+=400;}]) {
    resetGameplay();
    const {p,item}=await launcherInEncounter();
    const update=p.update.bind(p);let armed=true;
    p.update=async changes=>{const result=await update(changes);if(armed&&changes["system.lastFired"]){armed=false;change(p,item);}return result;};
    await assert.rejects(command("firePersonalGrenadeLauncher",p,{itemId:item.id,x:0.25,y:2.5}),/^Error: The launcher, character or token changed before the grenade was recorded; nothing was fired\.$/);
    assert.equal(saved.grenades?.length??0,0);assert.equal(p.system.lastFired,"");assert.deepEqual(item.system.grenadeRounds,["smoke","paint"]);
  }
});

test("a launcher made unusable during the purchase's launcher write is unloaded and refunded",async()=>{
  for(const change of [item=>{item.system.durability.value=0;},item=>{item.system.storedIn="pack";},item=>{item.system.quantity=2;},item=>{item.system.magazines=[{id:"m",ammunition:{value:0,max:5},grenadeRounds:[]}];}]) {
    resetGameplay();
    const {p,item}=await grenadier({funds:100});
    const update=item.update.bind(item);let armed=true;
    item.update=async changes=>{const result=await update(changes);if(armed&&changes["system.grenadeRounds"]?.length){armed=false;change(item);}return result;};
    await assert.rejects(command("loadPersonalGrenadeLauncher",p,{itemId:item.id,rounds:["thermal"],paid:true}),/The launcher changed while it was being loaded; nothing was loaded/);
    assert.deepEqual(item.system.grenadeRounds,[]);assert.equal(item.system.ammunition.value,0);assert.equal(actorFunds(p),100);
    assert.deepEqual(ledgerKinds(p),[[-100,"personalAmmunition"],[100,"personalAmmunitionRefund"]]);
  }
});

test("a skill change or a lost token during the shot's writes records no grenade and restores both writes",async()=>{
  const cases=[
    p=>{p.system.campaign.skills=[{key:"handgunner",level:2}];},
    p=>{const own=p.getActiveTokens(false,true)[0];scene.tokens.splice(scene.tokens.indexOf(own),1);},
    p=>{const own=p.getActiveTokens(false,true)[0];own.toObject=()=>{throw new Error("token unavailable");};}
  ];
  for(const change of cases) {
    resetGameplay();
    const {p,item}=await launcherInEncounter();
    const update=p.update.bind(p);let armed=true;
    p.update=async changes=>{const result=await update(changes);if(armed&&changes["system.lastFired"]){armed=false;change(p);}return result;};
    await assert.rejects(command("firePersonalGrenadeLauncher",p,{itemId:item.id,x:0.25,y:2.5}),/^Error: The launcher, character or token changed before the grenade was recorded; nothing was fired\.$/);
    assert.equal(saved.grenades?.length??0,0);assert.equal(p.system.lastFired,"");assert.deepEqual(item.system.grenadeRounds,["smoke","paint"]);assert.equal(item.system.lastFired,"");
  }
});

test("night falling during the shot's writes changes the landing roll, so no grenade is recorded",async()=>{
  const {p,item}=await launcherInEncounter();
  const update=p.update.bind(p);let armed=true;
  p.update=async changes=>{const result=await update(changes);if(armed&&changes["system.lastFired"]){armed=false;saved.nightCombat=true;}return result;};
  await assert.rejects(command("firePersonalGrenadeLauncher",p,{itemId:item.id,x:0.25,y:2.5}),/^Error: Smoke, lighting or other landing-roll conditions changed before the grenade was recorded; nothing was fired\.$/);
  assert.equal(saved.grenades?.length??0,0);assert.equal(p.system.lastFired,"");assert.deepEqual(item.system.grenadeRounds,["smoke","paint"]);
});

test("rounds are not sold for a launcher with invalid firing limits, and the sheet hides the purchase",async()=>{
  const {p,item}=await grenadier({funds:100});
  item.system.toHit=13;
  await assert.rejects(command("loadPersonalGrenadeLauncher",p,{itemId:item.id,rounds:["thermal"],paid:true}),/to-hit|Launcher|between/i);
  assert.deepEqual(item.system.grenadeRounds,[]);assert.equal(actorFunds(p),100);assert.deepEqual(ledgerKinds(p),[]);
  await command("loadPersonalGrenadeLauncher",p,{itemId:item.id,rounds:["smoke"]});assert.deepEqual(item.system.grenadeRounds,["smoke"]);
  const {readFileSync}=await import("node:fs");
  assert.match(readFileSync(new URL("../templates/record-sheet.hbs",import.meta.url),"utf8"),/\{\{#if launcherPurchasable\}\}<button type="button" data-action="loadPersonalGrenadeLauncher" data-item-id="\{\{id\}\}" data-paid="true"/);
});

test("purchases are offered only for a consistent load with spare capacity and valid limits",async()=>{
  const {personalLauncherHasRoom}=await import("../module/rules/personal-grenade-launcher.mjs");
  assert.equal(personalLauncherHasRoom(empty()),true);assert.equal(personalLauncherHasRoom(loaded(["smoke"])),true);
  assert.equal(personalLauncherHasRoom(loaded(Array(5).fill("smoke"))),false);
  assert.equal(personalLauncherHasRoom({...empty(),ammunition:{value:2,max:5},grenadeRounds:["smoke"]}),false);
  assert.equal(personalLauncherHasRoom({...loaded(["smoke"]),magazines:[{id:"m",ammunition:{value:0,max:5},grenadeRounds:[]}]}),false);
  assert.equal(personalLauncherHasRoom({...loaded(["smoke"]),toHit:13}),false);
});
