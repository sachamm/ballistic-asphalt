// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {PERSONAL_PRESETS} from "../module/data/personal-equipment.mjs";
import {PERSONAL_LAUNCHER_CAPACITY,personalLauncherRounds,planPersonalLauncherLoad,planPersonalLauncherShot} from "../module/rules/personal-grenade-launcher.mjs";
import {personalClip,personalLoad,personalLoadedPrice} from "../module/rules/personal-equipment.mjs";
import {saved,scene,driver,token,command,phases,resetGameplay,observer,roadDrawing} from "./support/gameplay-fixture.mjs";
import {execute,phaseKey} from "../module/services/gameplay.mjs";

beforeEach(resetGameplay);
const empty=()=>structuredClone(PERSONAL_PRESETS.grenadeLauncher.system);
const loaded=rounds=>({...empty(),ammunition:{value:rounds.length,max:5},grenadeRounds:[...rounds]});

test("the hand-held launcher preset carries the p. 47 values and is sold empty",()=>{
  const preset=PERSONAL_PRESETS.grenadeLauncher;
  assert.equal(preset.type,"weapon");assert.equal(preset.system.kind,"personalGrenadeLauncher");
  assert.equal(preset.system.ge,2);assert.equal(preset.system.toHit,7);assert.equal(preset.system.cost,300);
  assert.deepEqual(preset.system.ammunition,{value:0,max:PERSONAL_LAUNCHER_CAPACITY});assert.deepEqual(preset.system.grenadeRounds,[]);
  assert.equal(personalLoadedPrice(preset),300);assert.equal(personalLoad([preset]),2);
  assert.throws(()=>personalClip("grenadeLauncher"),/does not use ammunition clips/);
});

test("launcher loading keeps exact order, enforces five rounds and charges only added grenades",()=>{
  const setup=planPersonalLauncherLoad(empty(),{rounds:["smoke","fragmentation:impact"]});
  assert.deepEqual(setup.nextRounds,["smoke","fragmentation:impact"]);assert.equal(setup.ammunition.value,2);assert.equal(setup.addedCost,0);
  const paid=planPersonalLauncherLoad(loaded(setup.nextRounds),{rounds:["thermal","paint:impact"],paid:true,mode:"replace"});
  assert.deepEqual(paid.nextRounds,["smoke","fragmentation:impact","thermal","paint:impact"]);assert.equal(paid.addedCost,100+20+50);
  assert.throws(()=>planPersonalLauncherLoad(loaded(paid.nextRounds),{rounds:["smoke","smoke"],paid:true}),/5-round capacity/);
  assert.throws(()=>planPersonalLauncherLoad(empty(),{rounds:Array(6).fill("smoke")}),/at most 5/);
  assert.throws(()=>planPersonalLauncherLoad(empty(),{rounds:["concussion"]}),/grenade payload/);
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
  assert.match(report,/\[smoke:impact, paint:impact\] \(\$70 paid\)/);assert.equal(p.system.campaign.funds,130);
  assert.deepEqual(p.system.campaign.log.at(-1),{kind:"personalAmmunition",name:item.name,rounds:["paint:impact"],amount:-70});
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
});

test("launcher purchases and firing reject unsafe or unsupported states without spending",async()=>{
  const {p,item}=await grenadier({funds:10});
  await assert.rejects(command("loadPersonalGrenadeLauncher",p,{itemId:item.id,rounds:["thermal"],paid:true}),/Insufficient campaign funds; these grenades cost \$100/);
  assert.equal(item.system.ammunition.value,0);assert.equal(p.system.campaign.funds,10);
  await command("start");
  await assert.rejects(command("firePersonalGrenadeLauncher",p,{itemId:item.id,x:0.25,y:2.5}),/empty/);
  assert.equal(p.system.lastFired,"");
  await command("end");
  await command("loadPersonalGrenadeLauncher",p,{itemId:item.id,rounds:["thermal"]});
  await command("start");
  await assert.rejects(command("firePersonalGrenadeLauncher",p,{itemId:item.id,x:0.25,y:30}),/twenty|20 inches/);
  assert.equal(item.system.ammunition.value,1);
  p.system.onFoot=false;
  await assert.rejects(command("firePersonalGrenadeLauncher",p,{itemId:item.id,x:0.25,y:2.5}),/on-foot/);
  assert.deepEqual(item.system.grenadeRounds,["thermal"]);
});

test("a failed funds write restores the launcher load so a retry charges and loads once",async()=>{
  const {p,item}=await grenadier({funds:100});
  const update=p.update.bind(p);let fail=true;
  p.update=async changes=>{if(fail&&"system.campaign.funds" in changes){fail=false;throw new Error("funds write failed");}return update(changes);};
  await assert.rejects(command("loadPersonalGrenadeLauncher",p,{itemId:item.id,rounds:["smoke","paint"],paid:true}),/funds write failed/);
  assert.equal(item.system.ammunition.value,0);assert.deepEqual(item.system.grenadeRounds,[]);assert.equal(p.system.campaign.funds,100);
  await command("loadPersonalGrenadeLauncher",p,{itemId:item.id,rounds:["smoke","paint"],paid:true});
  assert.equal(item.system.ammunition.value,2);assert.deepEqual(item.system.grenadeRounds,["smoke","paint"]);assert.equal(p.system.campaign.funds,60);
});

test("a failed encounter write restores the round, launcher and firing action so a retry fires once",async()=>{
  const {p,item}=await grenadier();
  await command("loadPersonalGrenadeLauncher",p,{itemId:item.id,rounds:["smoke","paint"]});
  await command("start");
  const set=game.settings.set.bind(game.settings);let fail=true;
  game.settings.set=async(...args)=>{if(fail&&args[1]==="encounter"&&args[2]?.grenades?.length){fail=false;throw new Error("encounter write failed");}return set(...args);};
  try {
    await assert.rejects(command("firePersonalGrenadeLauncher",p,{itemId:item.id,x:0.25,y:2.5}),/encounter write failed/);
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

test("a cancelled funds write restores the load, so no rounds are free and a retry charges once",async()=>{
  const {p,item}=await grenadier({funds:100});
  cancelNext(p,changes=>"system.campaign.funds" in changes);
  await assert.rejects(command("loadPersonalGrenadeLauncher",p,{itemId:item.id,rounds:["smoke","paint"],paid:true}),/Saving the campaign funds was not confirmed/);
  assert.equal(item.system.ammunition.value,0);assert.deepEqual(item.system.grenadeRounds,[]);assert.equal(p.system.campaign.funds,100);
  await command("loadPersonalGrenadeLauncher",p,{itemId:item.id,rounds:["smoke","paint"],paid:true});
  assert.deepEqual(item.system.grenadeRounds,["smoke","paint"]);assert.equal(p.system.campaign.funds,60);assert.equal(p.system.campaign.log.length,1);
});

test("a failed restoration keeps the original error and reports the unrestored launcher",async()=>{
  const {p,item}=await grenadier({funds:100});
  failNext(p,changes=>"system.campaign.funds" in changes,"funds write failed");
  failNext(item,changes=>JSON.stringify(changes["system.grenadeRounds"])==="[]","restore write failed");
  await assert.rejects(command("loadPersonalGrenadeLauncher",p,{itemId:item.id,rounds:["smoke"],paid:true}),error=>{
    assert.match(error.message,/^funds write failed Recovery incomplete for the launcher's rounds; check them before retrying\.$/);
    assert.equal(error.code,"personal-launcher-recovery-incomplete");assert.equal(error.cause.message,"funds write failed");return true;
  });
  assert.equal(p.system.campaign.funds,100);
});

test("an unconfirmed restoration after a failed encounter write is reported for both documents",async()=>{
  const {p,item}=await grenadier();
  await command("loadPersonalGrenadeLauncher",p,{itemId:item.id,rounds:["smoke"]});
  await command("start");
  const set=game.settings.set.bind(game.settings);
  game.settings.set=async(...args)=>{if(args[1]==="encounter"&&args[2]?.grenades?.length)throw new Error("encounter write failed");return set(...args);};
  cancelNext(item,changes=>changes["system.lastFired"]==="");
  cancelNext(p,changes=>changes["system.lastFired"]==="");
  try {
    await assert.rejects(command("firePersonalGrenadeLauncher",p,{itemId:item.id,x:0.25,y:2.5}),error=>{
      assert.match(error.message,/^encounter write failed Recovery incomplete for the launcher's rounds and the character's firing action/);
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

test("a failed setup load rolls back only the launcher and leaves campaign changes made meanwhile",async()=>{
  const {p,item}=await grenadier({funds:100});
  applyThenFail(item,changes=>"system.grenadeRounds" in changes&&changes["system.grenadeRounds"].length,"launcher response lost",()=>{p.system.campaign.funds=999;p.system.campaign.log.push({kind:"other"});});
  await assert.rejects(command("loadPersonalGrenadeLauncher",p,{itemId:item.id,rounds:["smoke"]}),/^Error: launcher response lost$/);
  assert.deepEqual(item.system.grenadeRounds,[]);assert.equal(item.system.ammunition.value,0);
  assert.equal(p.system.campaign.funds,999);assert.deepEqual(p.system.campaign.log,[{kind:"other"}]);
});

test("rollback reports a launcher changed elsewhere instead of overwriting it, and still restores the funds",async()=>{
  const {p,item}=await grenadier({funds:100});
  applyThenFail(p,changes=>"system.campaign.funds" in changes,"funds response lost",()=>{item.system.grenadeRounds=["thermal"];item.system.ammunition.value=1;});
  await assert.rejects(command("loadPersonalGrenadeLauncher",p,{itemId:item.id,rounds:["smoke"],paid:true}),error=>{
    assert.match(error.message,/^funds response lost Recovery incomplete for the launcher's rounds \(changed elsewhere since this command wrote it\)/);return true;
  });
  assert.deepEqual(item.system.grenadeRounds,["thermal"]);assert.equal(p.system.campaign.funds,100);assert.deepEqual(p.system.campaign.log,[]);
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
  assert.equal(personalLauncherSummary({...empty(),ammunition:{value:1,max:5},grenadeRounds:["concussion"]}),"Load order needs repair: replace it during setup");
});
