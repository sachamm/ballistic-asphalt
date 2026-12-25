// SPDX-License-Identifier: GPL-3.0-only
// Issue #190: a caught failure's own text (a rejected write or read) stays out
// of public reports and chat cards; the GM's notice, or the thrown error's
// full message that only the executing GM's error notice shows, carries it.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {gmNotice,failureText,privateFailure,privately,reasonedError,amendError} from "../module/services/gm-notice.mjs";
import {saved,scene,driver,token,command,phases,resetGameplay,boardingFixture,gmNotices} from "./support/gameplay-fixture.mjs";

beforeEach(()=>resetGameplay());

test("a private failure names only what was not done; its reason goes to the GM's notice",async()=>{
  const gm=gmNotices(),warn=console.warn;console.warn=()=>{};
  try {
    const failure=privateFailure(new Error("socket lost."),"The record was not saved");
    assert.equal(failure.message,"The record was not saved (the GM has the reason)");
    assert.equal(failure.cause.message,"socket lost.");
    assert.deepEqual(gm,["The record was not saved: socket lost."]);
    await assert.rejects(privately("The door change was not saved",async()=>{throw "refused";}),error=>error.message==="The door change was not saved (the GM has the reason)"&&error.cause==="refused");
    assert.equal(await privately("unused",async()=>7),7);
    assert.equal(gm.at(-1),"The door change was not saved: refused.");
    gmNotice("plain");assert.equal(gm.at(-1),"plain");
  } finally {console.warn=warn;}
  assert.equal(failureText(new Error("")),"Error");assert.equal(failureText(undefined),"unknown error");
  assert.equal(failureText({message:"storage unavailable."}),"storage unavailable");assert.equal(failureText({message:""}),"[object Object]");
  assert.equal(failureText(Object.create(null)),"unknown error");assert.equal(failureText({message:"",toString(){throw new Error("no");}}),"unknown error");
});

test("a reasoned error keeps the reason in its message only; amendments reach both texts",()=>{
  const error=reasonedError(new Error("hook threw"),reason=>`The counter update failed (${reason}); check it.`);
  assert.equal(error.message,"The counter update failed (hook threw); check it.");
  assert.equal(error.publicMessage,"The counter update failed (the GM has the reason); check it.");
  amendError(error,text=>`${text.replace(/\.$/,"")}; nothing was fired.`);
  assert.equal(error.message,"The counter update failed (hook threw); check it; nothing was fired.");
  assert.equal(error.publicMessage,"The counter update failed (the GM has the reason); check it; nothing was fired.");
  const plain=amendError(new Error("Out of range."),text=>`${text} Nothing was fired.`);
  assert.equal(plain.message,"Out of range. Nothing was fired.");assert.equal(plain.publicMessage,undefined);
  // A rejection that is not an Error becomes one, its text kept out of the public message.
  const wrapped=amendError("lost",text=>`${text.replace(/\.$/,"")}; nothing was fired.`);
  assert.ok(wrapped instanceof Error);assert.equal(wrapped.message,"lost; nothing was fired.");assert.equal(wrapped.cause,"lost");
  assert.equal(wrapped.publicMessage,"The action stopped (the GM has the reason); nothing was fired.");
  // A generic start replaces an unknown failure's own text on the card.
  const generic=amendError(new Error("record locked"),text=>`${text} Retry.`,"The collision stopped (the GM has the reason).");
  assert.equal(generic.message,"record locked Retry.");
  // An Error that cannot be changed is replaced, keeping its properties and cause.
  const frozen=Object.freeze(Object.assign(new Error("locked"),{code:"x"})),replaced=amendError(frozen,text=>`${text} Retry.`,"Stopped (the GM has the reason).");
  assert.notEqual(replaced,frozen);assert.equal(replaced.message,"locked Retry.");assert.equal(replaced.publicMessage,"Stopped (the GM has the reason). Retry.");assert.equal(replaced.code,"x");assert.equal(replaced.cause,frozen);
  const readOnly=new Error("read only");Object.defineProperty(readOnly,"message",{value:"read only",writable:false});
  const swapped=amendError(readOnly,text=>`${text}!`);assert.equal(swapped.message,"read only!");assert.equal(swapped.cause,readOnly);assert.equal(swapped.publicMessage,undefined);assert.equal(generic.publicMessage,"The collision stopped (the GM has the reason). Retry.");
});

test("a boarding action whose door write fails is cancelled publicly without the write's reason",async()=>{
  const {p,a,payload}=await boardingFixture();
  await command("door",p,{...payload,open:true});
  const update=a.update.bind(a);a.update=async(changes,...rest)=>{if(Object.keys(changes).some(key=>key.startsWith("system.doors")))throw new Error("socket lost");return update(changes,...rest);};
  const gm=gmNotices(),warn=console.warn;console.warn=()=>{};
  let report;try{report=await phases(5);}finally{a.update=update;console.warn=warn;}
  assert.match(report,/boarding action cancelled \(The door change could not be confirmed saved \(the GM has the reason\)\)/);
  assert.doesNotMatch(report,/socket lost/);
  assert.ok(gm.includes("The door change could not be confirmed saved: socket lost."),gm.join("\n"));
  assert.deepEqual(p.system.boarding,{});
});

test("a boarding action refused by the rules still says why in public",async()=>{
  const {p,a,payload}=await boardingFixture();
  await command("door",p,{...payload,open:true});await phases(5);
  await command("board",p,{...payload,harness:false});a.system.doors={...a.system.doors,[payload.side]:false};
  const gm=gmNotices(),report=await phases(5);
  assert.match(report,/boarding action cancelled \(door closed\)/);assert.deepEqual(gm,[]);
});

test("a completed exit whose stale record cannot be cleared reports no write diagnostics",async()=>{
  const {p,payload}=await boardingFixture();
  // A finished exit left its pending record behind; clearing it is refused.
  p.system.onFoot=true;p.system.boarding={encounter:saved.id,action:"disembark",side:payload.side,token:payload.targetUuid,at:0,point:{x:0,y:0}};
  const update=p.update.bind(p);let once=true;p.update=async(changes,...rest)=>{if(once&&"system.boarding" in changes){once=false;throw new Error("socket lost");}return update(changes,...rest);};
  const gm=gmNotices(),warn=console.warn;console.warn=()=>{};
  let report;try{report=await command("next");}finally{p.update=update;console.warn=warn;}
  assert.doesNotMatch(report,/socket lost/);
  assert.match(report,/boarding action cancelled \(The finished exit record could not be confirmed cleared \(the GM has the reason\)\)/);
  assert.ok(gm.includes("The finished exit record could not be confirmed cleared: socket lost."),gm.join("\n"));
});

// Since #35 the kit's new position and the finished operation are one update of the character: a failed write
// no longer cancels the change with the kit half-recorded, it leaves the change pending for the next phase end.
test("a portable kit change whose write fails stays pending, publicly without the write's reason",async()=>{
  const p=driver("Kit wearer");p.system.pedestrian={pace:"stationary"};game.actors.push(p);token(p,0,400,0);canvas.scene=scene;
  await command("setupPersonal",p,{preset:"portableMedikit"});const kit=p.items[0];await command("start");
  await command("changePortableKit",p,{itemId:kit.id,mode:"worn"});
  const update=p.update;p.update=async function(change,...rest){if(change.items)throw new Error("database offline");return update.call(this,change,...rest);};
  const gm=gmNotices(),warn=console.warn;console.warn=()=>{};
  let report;try{report=await phases(10);}finally{p.update=update;console.warn=warn;}
  assert.match(report,/the end of the equipment change could not be saved \(the GM has the reason\); it stays pending and is tried again at the next phase end\./);
  assert.doesNotMatch(report,/database offline/);
  assert.ok(gm.includes("Kit wearer: a personal action's update failed (database offline)."),gm.join("\n"));
  assert.equal(kit.system.wearMode,"carried");assert.equal(p.system.personalOperation.kind,"portableKit");
  assert.match(await phases(1),/now worn/);assert.equal(kit.system.wearMode,"worn");assert.equal(p.system.personalOperation.kind,undefined);
});

test("a participant that cannot be read stops the command with a generic chat text",async()=>{
  const p=driver("Reader");game.actors.push(p);token(p,0,400,0);canvas.scene=scene;await command("start");
  const lookup=globalThis.fromUuid;globalThis.fromUuid=async uuid=>{if(uuid===p.uuid)throw new Error("index corrupt");return lookup(uuid);};
  try {
    await assert.rejects(command("next"),error=>/cannot be read \(index corrupt\)/.test(error.message)&&error.publicMessage===`Participant ${p.uuid} cannot be read; the GM has the reason.`);
  } finally {globalThis.fromUuid=lookup;}
  assert.equal(saved.phase,1);
});
