// SPDX-License-Identifier: GPL-3.0-only
// Adding or removing a character's equipment record, and a reusable tube's reload, read their writes back (#35).
// An Item cannot be created or deleted inside an Actor update, so these stay separate writes: each is confirmed, and one
// that follows a saved charge or a loaded weapon is named for the GM instead of being reported as done.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {fundsBalance} from "../module/rules/funds-ledger.mjs";
import {scene,driver,token,command,phases,resetGameplay,gmNotices} from "./support/gameplay-fixture.mjs";

beforeEach(()=>resetGameplay());
const failure=async promise=>{try{await promise;}catch(error){return error;}assert.fail("the action was reported as done");};
function buyer() {const p=driver("Buyer");game.actors.push(p);p.system.campaign={funds:2000,log:[]};return p;}
const refused={cancel:async()=>[],throw:async()=>{throw new Error("secret hook detail");}};

for(const mode of ["cancel","throw"]) test(`equipment that is not added (${mode}) is not reported as added`,async()=>{
  const p=buyer();
  p.createEmbeddedDocuments=refused[mode];
  const setup=await failure(command("setupPersonal",p,{preset:"rifle"}));
  assert.match(setup.message,/^Buyer: .+ could not be added \(.+\); nothing changed\.$/);assert.notEqual(setup.committed,true);
  assert.equal(setup.message.includes("secret hook detail"),mode==="throw");
  if(mode==="throw")assert.doesNotMatch(setup.publicMessage,/secret hook detail/);
  // Bought: the charge is its own saved write, so the error names it and is marked committed.
  const bought=await failure(command("buyPersonal",p,{preset:"rifle"}));
  assert.match(bought.message,/^Buyer: \$140 was charged, but .+ could not be added \(.+\)\. Do not buy it again: the GM adds it or refunds the charge\.$/);
  assert.equal(bought.committed,true);assert.equal(fundsBalance(p.system.campaign),1860);assert.equal(p.items.length,0);
});

test("a spare clip or tripod equipment that is not added says so, with any charge",async()=>{
  const p=buyer();
  await command("setupPersonal",p,{preset:"heavyPistol"});const pistol=p.items.at(-1),create=p.createEmbeddedDocuments;
  p.createEmbeddedDocuments=refused.cancel;
  assert.match((await failure(command("setupPersonalClip",p,{itemId:pistol.id}))).message,/could not be added \(the creation was refused\); nothing changed\.$/);
  const clip=await failure(command("buyPersonalClip",p,{itemId:pistol.id}));
  assert.match(clip.message,/^Buyer: \$\d+ was charged, but .+ could not be added \(the creation was refused\)\. Do not buy it again/);assert.equal(clip.committed,true);
  assert.match((await failure(command("setupTripod",p,{preset:"gun"}))).message,/could not be added \(the creation was refused\); nothing changed\.$/);
  const tripod=await failure(command("buyTripod",p,{preset:"gun"}));
  assert.match(tripod.message,/^Buyer: \$\d+ was charged, but .+ could not be added/);assert.equal(tripod.committed,true);
  assert.equal(p.items.length,1);
  p.createEmbeddedDocuments=create;
  await command("setupPersonalClip",p,{itemId:pistol.id});assert.equal(p.items.length,2);
});

test("equipment that is not removed is not reported as removed",async()=>{
  const p=buyer();await command("setupPersonal",p,{preset:"rifle"});const rifle=p.items.at(-1),remove=p.deleteEmbeddedDocuments;
  p.deleteEmbeddedDocuments=async()=>[];
  assert.match((await failure(command("removePersonal",p,{itemId:rifle.id}))).message,/^Buyer: .+ could not be removed \(the deletion was refused\); nothing changed\.$/);
  assert.equal(p.items.length,1);
  p.deleteEmbeddedDocuments=remove;
  assert.match(await command("removePersonal",p,{itemId:rifle.id}),/removed from the loadout/);assert.equal(p.items.length,0);
});

async function tubeReload() {
  const p=driver("Loader");p.system.pedestrian={pace:"stationary"};game.actors.push(p);token(p,0,400,0);canvas.scene=scene;
  await command("setupPersonal",p,{preset:"bazooka"});const tube=p.items.at(-1);tube.system.ammunition.value=0;
  await command("setupPersonalClip",p,{itemId:tube.id});const shell=p.items.at(-1);
  await command("start");await command("reloadPersonal",p,{itemId:tube.id,clipId:shell.id});
  const finish=async()=>{let report="";for(let i=0;i<12&&!/reload (completed|cancelled)/.test(report);i++)report=await phases(1);return report;};
  return {p,tube,shell,finish};
}

test("a tube whose reload is not saved keeps its spare shell",async()=>{
  const f=await tubeReload();
  f.tube.update=async()=>undefined;
  assert.match(await f.finish(),/Loader: reload cancelled; the reloaded weapon was not confirmed saved; the spare shell is kept\./);
  assert.equal(f.tube.system.ammunition.value,0);assert.ok(f.p.items.get(f.shell.id));
});

for(const mode of ["cancel","throw"]) test(`a spare shell that is not removed (${mode}) after its tube is loaded is named for the GM`,async()=>{
  const f=await tubeReload(),name=f.shell.name,gm=gmNotices(),warn=console.warn;console.warn=()=>{};
  f.p.deleteEmbeddedDocuments=refused[mode];
  const report=await f.finish();console.warn=warn;
  assert.match(report,new RegExp(`Loader: reload completed; 1 rounds in .+; spare shell consumed, but ${name} is still recorded \\(${mode==="throw"?"the GM has the reason":"the deletion was refused"}\\): the GM removes it by hand\\.`));
  assert.doesNotMatch(report,/secret hook detail/);
  assert.equal(f.tube.system.ammunition.value,1);assert.ok(f.p.items.get(f.shell.id));
  if(mode==="throw")assert.ok(gm.some(text=>/the spare shell .+ could not be removed after the reload \(secret hook detail\)/.test(text)),gm.join("\n"));
});
