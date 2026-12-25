// SPDX-License-Identifier: GPL-3.0-only
// Keyed funds ledger (issue #141): derived balance, migration, idempotent and
// concurrency-safe transactions. Bookkeeping behaviour, not a rules oracle.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {readFileSync,readdirSync} from "node:fs";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
import {fundsBalance,migrateFundsRecord,planFundsTransaction,withoutFunds,FUNDS_LEDGER_VERSION} from "../module/rules/funds-ledger.mjs";
import {execute} from "../module/services/gameplay.mjs";
import {applyFundsTransaction,withFundsScope,nextTransactionId,actorFunds} from "../module/services/funds.mjs";
import {mergePath,resetGameplay,driver,vehicle,command,gm,owner} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);

const record=(fundsBase,ledger={})=>({fundsBase,ledger,ledgerVersion:FUNDS_LEDGER_VERSION});

test("the balance is the opening base plus every ledger delta, independent of key order",()=>{
  assert.equal(fundsBalance(record(1000,{b:{delta:-133.33,kind:"x"},a:{delta:-66.67,kind:"x"}})),800);
  assert.equal(fundsBalance(record(1000,{a:{delta:-66.67,kind:"x"},b:{delta:-133.33,kind:"x"}})),800);
  assert.equal(fundsBalance(record(1599.999)),1599.999,"a sub-cent opening balance is kept");
  assert.equal(fundsBalance(undefined),0);
  assert.throws(()=>fundsBalance(record(0,{a:{delta:"5",kind:"x"}})),/finite/);
  assert.throws(()=>fundsBalance(record(0,[])),/malformed/);
});

test("migration moves a legacy total into the opening base with an unchanged balance, once",()=>{
  for(const funds of [0,25,1599.999,7170]) {
    const legacy={funds,minutes:5,log:[{operation:"repair"}]};
    const before=fundsBalance(legacy);
    const migrated=migrateFundsRecord(structuredClone(legacy));
    assert.deepEqual(migrated,{fundsBase:funds,ledger:{},ledgerVersion:FUNDS_LEDGER_VERSION,minutes:5,log:[{operation:"repair"}]});
    assert.equal(fundsBalance(migrated),before);
    const again=migrateFundsRecord(structuredClone(migrated));
    assert.deepEqual(again,migrated,"migrating a migrated record changes nothing");
  }
  // A record that already has entries keeps them; the gate ignores a stale
  // legacy total on a migrated record rather than resetting the base.
  const partial=migrateFundsRecord({funds:500,ledger:{t1:{delta:-20,kind:"x"}}});
  assert.equal(fundsBalance(partial),480);
  const stale={...record(100,{t1:{delta:-20,kind:"x"}}),funds:9999};
  assert.equal(migrateFundsRecord(stale).fundsBase,100);assert.equal(fundsBalance(stale),80);
  assert.deepEqual(migrateFundsRecord({}),{fundsBase:0,ledger:{},ledgerVersion:FUNDS_LEDGER_VERSION});
});

test("planning refuses an unaffordable debit with the caller's exact text and detects retries",()=>{
  const base=record(100,{t1:{delta:-30,kind:"buy"}});
  assert.throws(()=>planFundsTransaction(base,{txId:"t2",delta:-70.01,kind:"buy"},"Exact refusal."),error=>error.message==="Exact refusal."&&error.code==="funds-insufficient");
  assert.equal(planFundsTransaction(base,{txId:"t2",delta:-70,kind:"buy"}).after,0);
  assert.deepEqual(planFundsTransaction(base,{txId:"t1",delta:-30,kind:"buy"}),{duplicate:true,txId:"t1",entry:{delta:-30,kind:"buy"},before:70,after:70});
  assert.throws(()=>planFundsTransaction(base,{txId:"t1",delta:-31,kind:"buy"}),/different amount/);
  for(const txId of ["","a.b","a b",7,"x".repeat(65)])assert.throws(()=>planFundsTransaction(base,{txId,delta:-1,kind:"buy"}),/transaction id/);
});

test("a retry with the same transaction id charges once",async()=>{
  const p=driver("Buyer");p.system.campaign=record(100);
  const first=await applyFundsTransaction(p,{txId:"retry-1",delta:-40,kind:"personalPurchase",insufficient:"No."});
  const second=await applyFundsTransaction(p,{txId:"retry-1",delta:-40,kind:"personalPurchase",insufficient:"No."});
  assert.equal(first.duplicate,false);assert.equal(second.duplicate,true);
  assert.equal(actorFunds(p),60);assert.deepEqual(Object.keys(p.system.campaign.ledger),["retry-1"]);
});

test("resolving the same command message again is refused before it charges or writes",async()=>{
  const p=driver("Buyer");p.system.campaign=record(100);
  const run=()=>withFundsScope("message1",async()=>{
    await applyFundsTransaction(p,{delta:-10,kind:"a"});await applyFundsTransaction(p,{delta:-5,kind:"b"});
  });
  await run();
  await assert.rejects(run(),error=>error.code==="funds-replayed");
  assert.deepEqual(Object.keys(p.system.campaign.ledger).sort(),["message1-1","message1-2"]);
  assert.equal(actorFunds(p),85);
  // A zero change takes its scoped position too, so unpaid effects are not repeated either.
  const q=driver("Other");q.system.campaign={...record(50),log:[]};
  const unpaid=()=>withFundsScope("message2",async()=>{await applyFundsTransaction(q,{delta:-5,kind:"a"});await applyFundsTransaction(q,{delta:0,kind:"b"},{"system.campaign.log":[...q.system.campaign.log,{note:"x"}]});});
  await unpaid();assert.equal(q.system.campaign.log.length,1);
  await assert.rejects(unpaid(),error=>error.code==="funds-replayed");assert.equal(q.system.campaign.log.length,1);
  // Outside a command scope ids are unique per transaction.
  assert.notEqual(nextTransactionId(),nextTransactionId());
});

test("replaying a completed purchase command mints no item and charges nothing",async()=>{
  const p=driver("Buyer");game.actors.push(p);p.system.campaign={...record(500),general:0,months:0,prestige:0,skillPoints:[],skills:[],log:[]};
  const run=()=>withFundsScope("buy",()=>command("buyPersonal",p,{preset:"rifle"}));
  await run();
  await assert.rejects(run(),error=>error.code==="funds-replayed");
  assert.equal(p.items.length,1);assert.equal(actorFunds(p),360);assert.equal(p.system.campaign.log.length,1);
  // A campaign entry replay fails closed the same way, after its first debit.
  const bill=()=>withFundsScope("bill",()=>command("recordCampaign",p,{kind:"funds",amount:-300,note:"Bill"}));
  await bill();await assert.rejects(bill(),error=>error.code==="funds-replayed");
  assert.equal(actorFunds(p),60);assert.equal(p.system.campaign.log.length,2);
});

// Before #35 the part was updated after the paid record, so an interruption left paid work with the part unchanged.
// The part's change is now in the payment's own update: there is no item step left to fail.
test("a paid repair saves the part with its payment, and replaying it is refused before more time, cost or log entries",async()=>{
  const m=driver("Mechanic"),car=vehicle("Car",m);m.system.mechanic=3;game.actors.push(m,car);
  await command("preset",car,{preset:"gun"});const weapon=car.items.at(-1);weapon.system.durability.value=2;
  car.system.service={...record(5000),minutes:0,log:[],salvaged:[]};
  const repair=()=>withFundsScope("repair",()=>command("service",car,{operation:"repair",target:weapon.id,person:m.id,tools:"basic"}));
  weapon.update=async()=>assert.fail("the part is saved through its vehicle");
  await repair();assert.equal(weapon.system.durability.value,3);const after=structuredClone(car.system.service);
  assert.equal(Object.keys(after.ledger).length,1);
  await assert.rejects(repair(),error=>error.code==="funds-replayed");
  assert.deepEqual(car.system.service,after);assert.equal(weapon.system.durability.value,3);
});

test("overlapping command scopes are queued, so neither takes the other's ids",async()=>{
  const p=driver("Buyer");p.system.campaign=record(100);
  const tick=()=>new Promise(resolve=>setTimeout(resolve,1));
  const a=withFundsScope("msgA",async()=>{await tick();await applyFundsTransaction(p,{delta:-1,kind:"a"});await tick();await applyFundsTransaction(p,{delta:-2,kind:"a"});});
  const b=withFundsScope("msgB",async()=>{await applyFundsTransaction(p,{delta:-3,kind:"b"});});
  await Promise.all([a,b]);
  assert.deepEqual(Object.entries(p.system.campaign.ledger).map(([id,entry])=>[id,entry.delta]).sort(),[["msgA-1",-1],["msgA-2",-2],["msgB-1",-3]]);
  // A failed scope does not block the next one.
  await assert.rejects(withFundsScope("msgC",async()=>{throw new Error("boom");}),/boom/);
  await withFundsScope("msgD",()=>applyFundsTransaction(p,{delta:-4,kind:"d"}));
  assert.ok(Object.hasOwn(p.system.campaign.ledger,"msgD-1"));
});

test("prototype property names are not transaction ids or ledger hits",()=>{
  for(const txId of ["__proto__","constructor","prototype"])assert.throws(()=>planFundsTransaction(record(10),{txId,delta:-1,kind:"x"}),/transaction id/);
  assert.equal(planFundsTransaction(record(10),{txId:"toString",delta:-1,kind:"x"}).duplicate,false);
});

test("two interleaved transactions with different ids both apply",async()=>{
  // Each writer plans against the same snapshot before either update lands,
  // as two overlapping commands would. Updates merge key by key, as Foundry's
  // ObjectField does, so neither overwrites the other.
  const car=vehicle("Car",driver("Driver"));car.system.service={...record(1000),minutes:0,log:[],salvaged:[]};
  let release;const gate=new Promise(resolve=>{release=resolve;});const sent=[];
  car.update=async update=>{sent.push(update);await gate;for(const [path,value]of Object.entries(update))mergePath(car,path,value);return car;};
  const stale=withoutFunds(structuredClone(car.system.service));
  const a=applyFundsTransaction(car,{txId:"a",delta:-600,kind:"purchase",insufficient:"No."},{"system.service":{...stale,minutes:30}});
  const b=applyFundsTransaction(car,{txId:"b",delta:-300,kind:"service-repair",insufficient:"No."});
  await Promise.resolve();release();await Promise.all([a,b]);
  assert.equal(sent.length,2);
  for(const update of sent)assert.ok(Object.keys(update).every(key=>!/funds|\.ledger$/.test(key)),"no writer sends a shared total or whole ledger");
  assert.ok(!("fundsBase" in sent[0]["system.service"])&&!("ledger" in sent[0]["system.service"]));
  assert.deepEqual(Object.keys(car.system.service.ledger).sort(),["a","b"]);
  assert.equal(actorFunds(car),100);
  // The legacy read-modify-write of one total loses the first deduction.
  let total=1000;const snapshot=total;total=snapshot-600;total=snapshot-300;assert.equal(total,700);
});

test("an unconfirmed ledger write is reported rather than assumed",async()=>{
  const p=driver("Buyer");p.system.campaign=record(100);p.update=async()=>p;
  await assert.rejects(applyFundsTransaction(p,{txId:"lost",delta:-10,kind:"x"}),error=>error.code==="funds-unconfirmed");
});

test("services may not write funds fields except through the ledger entry",async()=>{
  const p=driver("Buyer");p.system.campaign=record(100);
  await assert.rejects(applyFundsTransaction(p,{delta:-1,kind:"x"},{"system.campaign.fundsBase":500}),/ledger entry/);
  await assert.rejects(applyFundsTransaction(p,{delta:-1,kind:"x"},{"system.campaign.ledger.other":{delta:5,kind:"x"}}),/ledger entry/);
  assert.equal(actorFunds(p),100);
});

test("the GM adjusts service funds through a logged ledger entry",async()=>{
  const p=driver("Mechanic"),car=vehicle("Car",p);game.actors.push(p,car);car.system.service={...record(50),minutes:0,log:[],salvaged:[]};
  await assert.rejects(execute({action:"adjustServiceFunds",actorUuid:car.uuid,payload:{amount:100,note:"Sponsor"}},owner),/Only the GM/);
  await assert.rejects(command("adjustServiceFunds",car,{amount:100,note:""}),/Describe/);
  await assert.rejects(command("adjustServiceFunds",car,{amount:-60,note:"Fine"}),/cannot be negative/);
  assert.match(await command("adjustServiceFunds",car,{amount:100,note:"Sponsor"}),/credited \$100; balance \$150/);
  assert.match(await command("adjustServiceFunds",car,{amount:-25.5,note:"Fine"}),/debited \$25.5; balance \$124.5/);
  assert.equal(actorFunds(car),124.5);assert.equal(car.system.service.fundsBase,50);
  assert.deepEqual(car.system.service.log.map(entry=>[entry.operation,entry.amount]),[["fundsAdjustment",100],["fundsAdjustment",-25.5]]);
  assert.equal(Object.keys(car.system.service.ledger).length,2);
});

test("character purchases and campaign entries add ledger entries and keep the campaign log",async()=>{
  const p=driver("Buyer");game.actors.push(p);p.system.campaign={...record(500),general:0,months:0,prestige:0,skillPoints:[],skills:[],log:[]};
  await command("buyPersonal",p,{preset:"rifle"});
  await command("recordCampaign",p,{kind:"funds",amount:40,note:"Prize"});
  assert.equal(actorFunds(p),400);assert.equal(p.system.campaign.fundsBase,500);
  assert.deepEqual(Object.values(p.system.campaign.ledger).map(entry=>[entry.kind,entry.delta]),[["personalPurchase",-140],["campaign-entry",40]]);
  assert.deepEqual(p.system.campaign.log.map(entry=>entry.kind),["personalPurchase","funds"]);
  await assert.rejects(command("recordCampaign",p,{kind:"funds",amount:-400.01,note:"Too much"}),/cannot be negative/);
  assert.equal(actorFunds(p),400);
});

// PR #142 review: replays are refused before any effect, for both launcher
// replacement stages, unpaid repairs and noncash campaign awards.
const scopedCommand=(id,action,actor,payload)=>withFundsScope(id,()=>command(action,actor,payload));
test("replaying either launcher replacement stage is refused before its item changes",async()=>{
  const m=driver("Mechanic"),car=vehicle("Car",m);m.system.mechanic=3;game.actors.push(m,car);
  await command("preset",car,{preset:"rocket"});const launcher=car.items.at(-1);launcher.system.ammunition.value=0;
  car.system.service={...record(5000),minutes:0,log:[],salvaged:[],replacements:[]};
  const payload={operation:"replaceDisposable",target:launcher.id,person:m.id,tools:"basic"};
  await scopedCommand("stage1","service",car,payload);
  assert.equal(car.system.service.replacements.length,1);assert.equal(launcher.system.durability.value,0);
  const removed=structuredClone(car.system.service);
  await assert.rejects(scopedCommand("stage1","service",car,payload),error=>error.code==="funds-replayed");
  assert.deepEqual(car.system.service,removed);assert.equal(launcher.system.durability.value,0,"the replay installs nothing");
  await scopedCommand("stage2","service",car,payload);
  const installed=structuredClone(car.system.service),durability=launcher.system.durability.value;
  assert.equal(installed.log.at(-1).stage,"install");assert.equal(installed.ledger["stage2-1"].delta,0,"unpaid work leaves a zero marker");
  await assert.rejects(scopedCommand("stage2","service",car,payload),error=>error.code==="funds-replayed");
  assert.deepEqual(car.system.service,installed);assert.equal(launcher.system.durability.value,durability);
  assert.equal(actorFunds(car),5000-launcher.system.cost);
});

test("replaying an unpaid jury-rig or a noncash campaign award changes nothing",async()=>{
  const m=driver("Mechanic"),car=vehicle("Car",m);m.system.mechanic=1;game.actors.push(m,car);
  await command("preset",car,{preset:"rocket"});const launcher=car.items.at(-1);launcher.system.durability.value=0;launcher.system.repairClass="rocket";
  car.system.service={...record(100),minutes:0,log:[],salvaged:[]};
  const jury={operation:"juryRig",target:launcher.id,person:m.id,tools:"basic"};
  await scopedCommand("jury","service",car,jury);
  const after=structuredClone(car.system.service);
  await assert.rejects(scopedCommand("jury","service",car,jury),error=>error.code==="funds-replayed");
  assert.deepEqual(car.system.service,after);
  const p=driver("Driver");game.actors.push(p);p.system.campaign={...record(0),general:0,months:0,prestige:0,skillPoints:[],skills:[],log:[]};
  await scopedCommand("award","recordCampaign",p,{kind:"general",amount:5,note:"Win"});
  await assert.rejects(scopedCommand("award","recordCampaign",p,{kind:"general",amount:5,note:"Win"}),error=>error.code==="funds-replayed");
  assert.equal(p.system.campaign.general,5);assert.equal(p.system.campaign.log.length,1);
});

test("two concurrent debits that together exceed the balance cannot both pass",async()=>{
  const p=driver("Buyer");p.system.campaign=record(1000);
  const results=await Promise.allSettled([
    applyFundsTransaction(p,{delta:-600,kind:"a",insufficient:"Too much A."}),
    applyFundsTransaction(p,{delta:-600,kind:"b",insufficient:"Too much B."})
  ]);
  assert.deepEqual(results.map(result=>result.status),["fulfilled","rejected"]);
  assert.equal(results[1].reason.message,"Too much B.");
  assert.equal(actorFunds(p),400);assert.equal(Object.keys(p.system.campaign.ledger).length,1);
});

test("a malformed ledger is kept, refused for paid work and never overwritten",async()=>{
  for(const ledger of [null,[],"text"]) {
    const p=driver("Buyer");p.system.campaign={...record(100),ledger,log:[]};
    assert.equal(migrateFundsRecord({funds:5,ledger}).ledger,ledger,"migration keeps a present malformed ledger");
    await assert.rejects(applyFundsTransaction(p,{delta:-1,kind:"x"}),/malformed/);
    await withFundsScope("unpaid",()=>applyFundsTransaction(p,{delta:0,kind:"x"},{"system.campaign.log":[{note:"done"}]}));
    assert.equal(p.system.campaign.ledger,ledger);assert.deepEqual(p.system.campaign.log,[{note:"done"}]);
  }
});

test("whole-record effects may not carry deletion operators or dotted funds keys",async()=>{
  const p=driver("Buyer");p.system.campaign=record(100);
  for(const record of [{"-=ledger":null},{"-=fundsBase":null},{"ledger.x":{delta:5,kind:"x"}}])
    await assert.rejects(applyFundsTransaction(p,{delta:-1,kind:"x"},{"system.campaign":record}),/ledger entry/);
  await assert.rejects(applyFundsTransaction(p,{delta:-1,kind:"x"},{"system.campaign":null}),/ledger entry/);
  assert.equal(actorFunds(p),100);
});

test("an explicit transaction id with no change is recorded once and conflicts with a different amount",async()=>{
  const p=driver("Buyer");p.system.campaign=record(100);
  const first=await applyFundsTransaction(p,{txId:"zero-1",delta:0,kind:"award"});
  const retry=await applyFundsTransaction(p,{txId:"zero-1",delta:-0,kind:"award"});
  assert.equal(first.duplicate,false);assert.equal(retry.duplicate,true);
  assert.deepEqual(p.system.campaign.ledger["zero-1"].delta,0);assert.ok(Object.is(p.system.campaign.ledger["zero-1"].delta,0));
  await applyFundsTransaction(p,{txId:"paid-1",delta:-10,kind:"x"});
  await assert.rejects(applyFundsTransaction(p,{txId:"paid-1",delta:0,kind:"x"}),error=>error.code==="funds-conflict");
  await assert.rejects(applyFundsTransaction(p,{txId:"bad id",delta:0,kind:"x"}),/transaction id/);
  assert.equal(actorFunds(p),90);
});

test("an empty command scope records no marker, and a longer scope id is not a replay",async()=>{
  const p=driver("Buyer");p.system.campaign=record(100);
  await withFundsScope("",()=>applyFundsTransaction(p,{delta:0,kind:"x"}));
  assert.deepEqual(p.system.campaign.ledger,{});
  p.system.campaign.ledger["msg-a-1"]={delta:-1,kind:"x",label:"",at:1};
  await withFundsScope("msg",()=>applyFundsTransaction(p,{delta:-2,kind:"x"}));
  assert.ok(Object.hasOwn(p.system.campaign.ledger,"msg-1"));
  await assert.rejects(withFundsScope("msg",()=>applyFundsTransaction(p,{delta:-2,kind:"x"})),error=>error.code==="funds-replayed");
});

test("effects may not carry equality operators either",async()=>{
  const p=driver("Buyer");p.system.campaign=record(100);
  for(const effects of [{"system.campaign.==ledger":{}},{"system.==campaign":{}},{"==system":{}},{"system.campaign":{"==ledger":{}}}])
    await assert.rejects(applyFundsTransaction(p,{delta:-1,kind:"x"},effects),/operator|ledger entry/);
  assert.equal(actorFunds(p),100);
});

test("a negative zero settles to zero",()=>{
  assert.ok(Object.is(fundsBalance(record(0,{a:{delta:-0,kind:"x"}})),0));
  assert.ok(Object.is(planFundsTransaction(record(5),{txId:"n",delta:-0,kind:"x"}).entry.delta,0));
});

// Acceptance: every funds writer goes through applyFundsTransaction. No module
// source writes a stored funds total or ledger key directly.
test("no module source writes funds directly",()=>{
  const root=new URL("../module/",import.meta.url),files=[];
  const walk=dir=>{for(const entry of readdirSync(dir,{withFileTypes:true})){const path=join(dir,entry.name);if(entry.isDirectory())walk(path);else if(path.endsWith(".mjs"))files.push(path);}};
  walk(fileURLToPath(root));
  const direct=[/["'`]system\.(service|campaign)\.(funds|fundsBase|ledger\w*)\b/,/\.funds\s*(?:[-+*/]?=)(?!=)/,/\.fundsBase\s*(?:[-+*/]?=)(?!=)/];
  assert.ok(files.length>50,"the module tree was scanned");
  const allowed=new Set(["funds-ledger.mjs","funds.mjs"]);
  const hits=files.filter(path=>!allowed.has(path.split(/[\\/]/).at(-1))).flatMap(path=>readFileSync(path,"utf8").split("\n").map((line,index)=>({path,line:index+1,text:line})).filter(({text})=>direct.some(pattern=>pattern.test(text))));
  assert.deepEqual(hits.map(({path,line})=>`${path}:${line}`),[]);
});
