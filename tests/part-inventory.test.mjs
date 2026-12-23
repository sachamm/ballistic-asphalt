// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,driver,vehicle,command,gun,gmNotices,owner} from "./support/gameplay-fixture.mjs";
import {execute} from "../module/services/gameplay.mjs";
import {fundsBalance} from "../module/rules/funds-ledger.mjs";
beforeEach(resetGameplay);

// The fixture's 2d6 always rolls 6. A Mechanic+3 installs a weapon; an untrained mechanic fails.
async function setup({mechanic=3}={}) {
  const p=driver("Mechanic"),a=vehicle("Car",p),b=vehicle("Second car",p);p.system.mechanic=mechanic;game.actors.push(p,a,b);
  await command("build",a);await command("build",b);
  a.system.service={funds:2000,minutes:0,log:[],salvaged:[]};
  return {p,a,b,install:(actor,id)=>command("service",actor,{operation:"installPart",target:`stock:${id}`,person:p.id,tools:"basic"})};
}
// A salvaged weapon waiting in a's parts inventory.
async function salvaged(f) {
  await gun(f.a);const weapon=weapons(f.a)[0];
  await command("service",f.a,{operation:"salvage",target:weapon.id,person:f.p.id,tools:"basic"});
  return f.a.system.service.salvaged[0].inventoryId;
}
// Replaces the next calls of one document method with the given behaviours, then restores it.
function intercept(document,method,...behaviours) {
  const original=document[method];
  document[method]=async function(...args){
    const behaviour=behaviours.shift();
    if(!behaviours.length)document[method]=original;
    if(behaviour==="cancel")return method==="createEmbeddedDocuments"?[]:undefined;
    if(behaviour?.error)throw new Error(behaviour.error);
    return original.apply(this,args);
  };
}
const weapons=actor=>actor.items.filter(item=>item.type==="weapon");

test("an installation stopped after its successful roll was saved finishes without another roll or a second item",async()=>{
  const f=await setup(),id=await salvaged(f),minutes=f.a.system.service.minutes;
  const notices=gmNotices();intercept(f.a,"createEmbeddedDocuments",{error:"GM-only database detail."});
  await assert.rejects(f.install(f.a,id),error=>/not created; its successful roll is saved: install it again to finish, without another roll \(the GM has the reason\)/.test(error.message)&&!/GM-only/.test(error.message));
  assert.match(notices.join(" "),/GM-only database detail/);
  const [entry]=f.a.system.service.salvaged;assert.ok(entry.installing.itemId);assert.equal(weapons(f.a).length,0);
  // Untrained now: a new roll would fail, so finishing proves it does not roll.
  f.p.system.mechanic=0;
  assert.match(await f.install(f.a,id),/installation finished from its saved successful roll/);
  assert.equal(weapons(f.a).length,1);assert.equal(weapons(f.a)[0].id,entry.installing.itemId);
  assert.deepEqual(f.a.system.service.salvaged,[]);assert.equal(f.a.system.service.minutes,minutes+30);
});

test("an installation whose entry release is cancelled finds its item by the saved id and makes no second one",async()=>{
  const f=await setup(),id=await salvaged(f);
  // The attempt save goes through; the release after the item is created is cancelled.
  intercept(f.a,"update","apply","cancel");
  await assert.rejects(f.install(f.a,id),/installed, but releasing its inventory entry was cancelled\. Install it again to finish/);
  assert.equal(weapons(f.a).length,1);assert.equal(f.a.system.service.salvaged.length,1);
  await f.install(f.a,id);
  assert.equal(weapons(f.a).length,1);assert.deepEqual(f.a.system.service.salvaged,[]);
});

test("a cancelled installation attempt changes nothing and creates no item",async()=>{
  const f=await setup(),id=await salvaged(f),before=structuredClone(f.a.system.service);
  intercept(f.a,"update","cancel");
  await assert.rejects(f.install(f.a,id),/attempt was cancelled before it was saved, so it changed nothing/);
  assert.deepEqual(f.a.system.service,before);assert.equal(weapons(f.a).length,0);
});

test("a failed refresh after a purchased part is installed keeps its reason out of the report",async()=>{
  const f=await setup(),notices=gmNotices();
  // Purchase, attempt and release go through; the performance refresh write fails with private text.
  intercept(f.a,"update","apply","apply","apply",{error:"GM-only refresh detail."});
  const report=await command("purchaseWeapon",f.a,{preset:"gun",mount:"front",person:f.p.id,tools:"basic"});
  assert.match(report,/installPart succeeded.*Refreshing speed and handling failed \(the GM has the reason\)/);
  assert.doesNotMatch(report,/GM-only|not completed/);assert.match(notices.join(" "),/GM-only refresh detail/);
  assert.equal(weapons(f.a).length,1);assert.equal(fundsBalance(f.a.system.service),400);
});

test("a rejected installation after a purchase is reported with the purchase, its reason kept to the GM",async()=>{
  const f=await setup(),notices=gmNotices();
  intercept(f.a,"update","apply",{error:"GM-only database detail."});
  const report=await command("purchaseWeapon",f.a,{preset:"gun",mount:"front",person:f.p.id,tools:"basic"});
  assert.match(report,/Purchased .*Installation was not completed: .*the GM has the reason.*stays in the parts inventory/);
  assert.doesNotMatch(report,/GM-only/);assert.match(notices.join(" "),/GM-only database detail/);
  assert.equal(fundsBalance(f.a.system.service),400);assert.equal(f.a.system.service.salvaged.length,1);
});

test("a part bought on an unlinked Token's vehicle installs elsewhere against that vehicle's payment, found by UUID",async()=>{
  const f=await setup({mechanic:0});
  await command("purchaseWeapon",f.a,{preset:"gun",mount:"front",person:f.p.id,tools:"basic"});
  const [bought]=f.a.system.service.salvaged;assert.ok(bought.txId);
  await command("service",f.a,{operation:"transferStock",target:`stock:${bought.inventoryId}`,destinationUuid:f.b.uuid});
  const [moved]=f.b.system.service.salvaged;assert.equal(moved.paidOn.vehicleUuid,f.a.uuid);assert.equal(moved.paidOn.txId,bought.txId);assert.equal(moved.paidOn.payment.delta,-1600);
  // The paying vehicle is a synthetic actor: reachable by UUID, not in the world's actors.
  game.actors.splice(game.actors.indexOf(f.a),1);assert.ok(!game.actors.some(actor=>actor.uuid===f.a.uuid));
  f.p.system.mechanic=3;
  // The reachable payer's own ledger decides, not the copy sent with the part: a mismatched entry there is refused.
  const ledger=f.a.system.service.ledger,recorded=ledger[bought.txId];
  ledger[bought.txId]={...recorded,delta:-1};
  await assert.rejects(f.install(f.b,moved.inventoryId),/no matching purchase payment/);
  ledger[bought.txId]=recorded;
  assert.match(await f.install(f.b,moved.inventoryId),/installPart succeeded/);
  assert.equal(weapons(f.b).length,1);
});

test("a part naming a payment its paying vehicle never recorded is refused before the roll",async()=>{
  const f=await setup({mechanic:0});
  await command("purchaseWeapon",f.a,{preset:"gun",mount:"front",person:f.p.id,tools:"basic"});
  const [bought]=f.a.system.service.salvaged;f.p.system.mechanic=3;
  f.a.system.service.salvaged=[{...bought,txId:"unpaid"}];const minutes=f.a.system.service.minutes;
  await assert.rejects(f.install(f.a,bought.inventoryId),/no matching purchase payment/);
  assert.equal(f.a.system.service.minutes,minutes);assert.equal(weapons(f.a).length,0);
});

test("a transfer stopped before delivery stays marked, refuses installation, and finishes when transferred again",async()=>{
  const f=await setup(),id=await salvaged(f),payload={operation:"transferStock",target:`stock:${id}`,destinationUuid:f.b.uuid};
  const notices=gmNotices();intercept(f.b,"update",{error:"GM-only database detail."});
  await assert.rejects(command("service",f.a,payload),error=>/not delivered to Second car; it stays marked for this transfer here: transfer it again to finish \(the GM has the reason\)/.test(error.message)&&!/GM-only/.test(error.message));
  assert.match(notices.join(" "),/GM-only/);
  assert.equal(f.a.system.service.salvaged[0].transfer.destinationUuid,f.b.uuid);assert.deepEqual(f.b.system.service?.salvaged??[],[]);
  await assert.rejects(f.install(f.a,id),/being transferred to another vehicle; transfer it again to finish/);
  // Another destination is refused while the transfer is unfinished.
  await assert.rejects(command("service",f.a,{...payload,destinationUuid:f.a.uuid}),/Choose another owned vehicle|already being transferred/);
  await command("service",f.a,payload);
  assert.deepEqual(f.a.system.service.salvaged,[]);assert.equal(f.b.system.service.salvaged.length,1);
  assert.equal(f.b.system.service.salvaged[0].transfer,undefined);
});

test("a transfer whose source release is cancelled is not delivered twice, even after the destination installed it",async()=>{
  const f=await setup(),id=await salvaged(f),payload={operation:"transferStock",target:`stock:${id}`,destinationUuid:f.b.uuid};
  intercept(f.a,"update","apply","cancel");
  await assert.rejects(command("service",f.a,payload),/delivered to Second car, but releasing its entry here was cancelled\. Transfer it again to finish/);
  assert.equal(f.b.system.service.salvaged.length,1);assert.equal(f.a.system.service.salvaged.length,1);
  await f.install(f.b,f.b.system.service.salvaged[0].inventoryId);assert.equal(weapons(f.b).length,1);
  await command("service",f.a,payload);
  assert.deepEqual(f.a.system.service.salvaged,[]);assert.deepEqual(f.b.system.service?.salvaged??[],[]);assert.equal(weapons(f.b).length,1);
  assert.equal(f.b.system.service.log.filter(entry=>entry.operation==="transferIn").length,1);
});

test("a part with a saved installation can't be transferred until it is finished",async()=>{
  const f=await setup(),id=await salvaged(f);
  intercept(f.a,"createEmbeddedDocuments","cancel");
  await assert.rejects(f.install(f.a,id),/creation was cancelled/);
  await assert.rejects(command("service",f.a,{operation:"transferStock",target:`stock:${id}`,destinationUuid:f.b.uuid}),/saved installation; install it again to finish/);
  assert.deepEqual(f.b.system.service?.salvaged??[],[]);
});

// fromUuid no longer finds these documents (a deleted vehicle, a removed Token's actor).
function gone(...documents) {
  const lookup=globalThis.fromUuid,uuids=new Set(documents.map(document=>document.uuid));
  globalThis.fromUuid=async uuid=>uuids.has(uuid)?null:lookup(uuid);
  for(const document of documents){const at=game.actors.indexOf(document);if(at>=0)game.actors.splice(at,1);}
}

test("a saved installation whose place another part took meanwhile stops for the GM instead of finishing",async()=>{
  const f=await setup(),plant=f.a.items.find(item=>item.system.kind==="plant");
  await command("service",f.a,{operation:"salvage",target:plant.id,person:f.p.id,tools:"basic"});
  const id=f.a.system.service.salvaged[0].inventoryId;
  // A power unit is a harder job: this attempt rolls 12.
  const Base=globalThis.Roll;globalThis.Roll=class extends Base{async evaluate(){const result=await super.evaluate();if(this.formula==="2d6")this.total=12;return result??this;}};
  intercept(f.a,"createEmbeddedDocuments","cancel");
  await assert.rejects(f.install(f.a,id),/creation was cancelled\); its successful roll is saved/);
  // Another power unit is fitted meanwhile (the rebuild creates one).
  await command("build",f.a);assert.equal(f.a.items.filter(item=>item.system.kind==="plant").length,1);
  const notices=gmNotices();
  await assert.rejects(f.install(f.a,id),error=>/saved installation can't be finished: Salvage the installed power unit first/.test(error.message)&&error.publicMessage==="Power unit: its saved installation can't be finished (the GM has the reason).");
  assert.match(notices.join(" "),/Salvage the installed power unit first/);
  assert.equal(f.a.items.filter(item=>item.system.kind==="plant").length,1);assert.ok(f.a.system.service.salvaged[0].installing);
});

test("a purchased part installs from its sent payment once the paying vehicle is gone",async()=>{
  const f=await setup({mechanic:0});
  await command("purchaseWeapon",f.a,{preset:"gun",mount:"front",person:f.p.id,tools:"basic"});
  const [bought]=f.a.system.service.salvaged;
  await command("service",f.a,{operation:"transferStock",target:`stock:${bought.inventoryId}`,destinationUuid:f.b.uuid});
  gone(f.a);f.p.system.mechanic=3;
  assert.match(await f.install(f.b,f.b.system.service.salvaged[0].inventoryId),/installPart succeeded/);
  assert.equal(weapons(f.b).length,1);
});

test("a cancelled save of an unpaid service attempt is reported, not counted as done",async()=>{
  const f=await setup(),before=structuredClone(f.a.system.service),tires=structuredClone(f.a.system.tires);
  intercept(f.a,"update","cancel");
  await assert.rejects(command("service",f.a,{operation:"salvageTire",target:"tire:0",person:f.p.id,tools:"basic"}),/salvageTire attempt was cancelled before it was saved, so it changed nothing/);
  assert.deepEqual(f.a.system.service,before);assert.deepEqual(f.a.system.tires,tires);
});

test("a transfer whose destination was deleted after passing the part on is refused, not delivered again, until the GM clears it",async()=>{
  const f=await setup(),id=await salvaged(f),third=vehicle("Third car",f.p);game.actors.push(third);
  // Delivered to B, but A's release is cancelled; B passes the part on to C, and B is deleted.
  intercept(f.a,"update","apply","cancel");
  await assert.rejects(command("service",f.a,{operation:"transferStock",target:`stock:${id}`,destinationUuid:f.b.uuid}),/releasing its entry here was cancelled/);
  await command("service",f.b,{operation:"transferStock",target:`stock:${f.b.system.service.salvaged[0].inventoryId}`,destinationUuid:third.uuid});
  gone(f.b);
  const notices=gmNotices();
  await assert.rejects(command("service",f.a,{operation:"transferStock",target:`stock:${id}`,destinationUuid:third.uuid}),error=>/destination no longer exists; the GM must check it and clear the stuck transfer/.test(error.message)&&/can.t be finished \(the GM has the reason\)/.test(error.publicMessage));
  assert.match(notices.join(" "),/may have been delivered and moved on/);
  assert.equal(third.system.service.salvaged.length,1,"never delivered twice");assert.ok(f.a.system.service.salvaged[0].transfer);
  // Only the GM clears the marker, on purpose.
  await assert.rejects(execute({action:"clearStuckTransfer",actorUuid:f.a.uuid,payload:{target:`stock:${id}`}},owner),/Only the GM clears a stuck transfer/);
  assert.match(await command("clearStuckTransfer",f.a,{target:`stock:${id}`}),/stuck transfer cleared/);
  assert.equal(f.a.system.service.salvaged[0].transfer,undefined);assert.equal(f.a.system.service.log.at(-1).operation,"clearTransfer");assert.equal(f.a.system.service.log.at(-1).success,true);
});

test("a stuck transfer the destination already received can't be cleared, only finished",async()=>{
  const f=await setup(),id=await salvaged(f);
  intercept(f.a,"update","apply","cancel");
  await assert.rejects(command("service",f.a,{operation:"transferStock",target:`stock:${id}`,destinationUuid:f.b.uuid}),/releasing its entry here was cancelled/);
  await assert.rejects(command("clearStuckTransfer",f.a,{target:`stock:${id}`}),/already delivered to Second car; transfer it again to finish instead/);
  await command("service",f.a,{operation:"transferStock",target:`stock:${id}`,destinationUuid:f.b.uuid});
  assert.deepEqual(f.a.system.service.salvaged,[]);assert.equal(f.b.system.service.salvaged.length,1);
});

test("a saved installation whose item was created and then salvaged is not created again",async()=>{
  const f=await setup(),id=await salvaged(f);
  intercept(f.a,"update","apply","cancel");
  await assert.rejects(f.install(f.a,id),/releasing its inventory entry was cancelled/);
  const [item]=weapons(f.a);
  await command("service",f.a,{operation:"salvage",target:item.id,person:f.p.id,tools:"basic"});
  assert.equal(weapons(f.a).length,0);assert.equal(f.a.system.service.log.at(-1).itemId,item.id);
  const notices=gmNotices();
  await assert.rejects(f.install(f.a,id),error=>/already created and later salvaged/.test(error.message)&&/the GM has the reason/.test(error.publicMessage));
  assert.match(notices.join(" "),/later salvaged/);assert.equal(weapons(f.a).length,0);
});

test("a purchased part returned to the vehicle that paid for it keeps its payment copy, which stands in for a pruned ledger entry",async()=>{
  const f=await setup({mechanic:0});
  await command("purchaseWeapon",f.a,{preset:"gun",mount:"front",person:f.p.id,tools:"basic"});
  const [bought]=f.a.system.service.salvaged;
  await command("service",f.a,{operation:"transferStock",target:`stock:${bought.inventoryId}`,destinationUuid:f.b.uuid});
  // The paying vehicle's ledger entry is pruned while the part is away.
  delete f.a.system.service.ledger[bought.txId];
  await command("service",f.b,{operation:"transferStock",target:`stock:${f.b.system.service.salvaged[0].inventoryId}`,destinationUuid:f.a.uuid});
  const [back]=f.a.system.service.salvaged;assert.equal(back.txId,bought.txId);assert.equal(back.payment.delta,-1600);assert.equal(back.paidOn,undefined);
  f.p.system.mechanic=3;
  assert.match(await f.install(f.a,back.inventoryId),/installPart succeeded/);
  assert.equal(weapons(f.a).length,1);assert.equal(weapons(f.a)[0].system.payment,undefined);
});

test("transfer log entries record a completed step with no service time",async()=>{
  const f=await setup(),id=await salvaged(f);
  await command("service",f.a,{operation:"transferStock",target:`stock:${id}`,destinationUuid:f.b.uuid});
  for(const record of [f.a.system.service.log.at(-1),f.b.system.service.log.at(-1)]){assert.equal(record.success,true);assert.equal(record.minutes,0);}
});
