// SPDX-License-Identifier: GPL-3.0-only
import test from "node:test";
import {readFile} from "node:fs/promises";
import {get} from "node:http";
import assert from "node:assert/strict";
import {practiceSession} from "../experiments/practice/session.mjs";
import {openPractice} from "../scripts/practice-cockpit.mjs";
import {packagedDirectories,packagedFiles} from "../scripts/release-files.mjs";

test("the prototype stays outside the installed system",async()=>{
  const read=path=>readFile(new URL(path,import.meta.url),"utf8");
  const page=await read("../experiments/practice/index.html");
  assert.match(page,/id="practice-trust".*trusted players.*inspect the drill data/i);
  const session=await read("../experiments/practice/session.mjs"),ui=await read("../experiments/practice/practice.mjs");
  assert.doesNotMatch(session+ui+page,/\b(?:game|canvas|Hooks|CONFIG|foundry)\.|\bfetch\(|localStorage|WebSocket/);
  // The package collects whole directories; experiments must never become one of them.
  assert.deepEqual(Object.keys(packagedDirectories),["module","templates","styles","lang","assets"]);
  assert(!packagedFiles.some(path=>path.startsWith("experiments")));
  for(const file of ["../system.json","../ballistic-asphalt.mjs"])assert.doesNotMatch(await read(file),/experiments|practice-cockpit/);
});

test("practice drafts preserve mode, cancel cleanly and expire when the scene changes",()=>{
  const {view,send}=practiceSession();
  const original=view();
  assert.throws(()=>send("commit"));
  assert.equal(send("preview").preview.y,3);
  assert.equal(send("mode","compact").preview.y,3);
  send("mode","guided");
  assert.deepEqual(send("cancel"),original);
  send("preview");
  assert.equal(send("change").stage,"stale");
  assert.throws(()=>send("commit"));
  assert.equal(send("preview").otherX,3.5);
  assert.equal(send("reconnect").stage,"move");
  assert.equal(view().spent,0);
  assert.throws(()=>send("distance",2));
});

test("missing reply locks a partial step even on reopen",()=>{
  const {send,view}=practiceSession();
  send("distance",.75);send("preview");send("loseReply");
  assert.deepEqual(send("reconnect").actions,["lookup"]);
  for(const action of ["commit","loseReply","declare","settle","cancel"])assert.throws(()=>send(action));
  const first=send("lookup");
  assert.equal(first.spent,.75);
  assert.equal(first.distance,.25);
  assert.equal(first.pose.y,3.25);
  assert.throws(()=>send("distance",.5));
  send("preview");send("commit");
  assert.equal(view().pose.y,3);
  assert.equal(view().history.length,2);
});

for(const via of ["commit","loseReply"])for(const role of ["driver","gm"]){
  test(`observer transition after ${via} retains a legal next step for ${role}`,()=>{
    const {send}=practiceSession();
    send("distance",.75);send("preview");send(via);
    assert.equal(send("role","observer").distance,null);
    assert.equal(send("role",role).distance,.25);
    if(via==="loseReply")send("lookup");
    assert.equal(send("preview").preview.y,3);
    assert.equal(send("commit").stage,"declare");
  });
}

function queued(){
  const session=practiceSession();
  session.send("preview");session.send("commit");session.send("declare");
  return session;
}
test("only GM view offers settlement and receipt review, repeated submit cannot advance twice",()=>{
  const {send,view}=queued();
  assert.equal(view().phase,1);
  assert.throws(()=>send("settle"));
  send("role","gm");send("interrupt");
  assert.throws(()=>send("interrupt"));
  assert.throws(()=>send("confirm"));
  send("inspect");
  assert.equal(send("back").stage,"paused");
  send("inspect");
  assert.equal(send("reconnect").stage,"paused");
  send("inspect");
  const completed=send("confirm");
  assert.equal(completed.phase,2);
  assert.throws(()=>send("confirm"));
  assert.equal(completed.history.filter(s=>s.includes("First receipt")).length,1);
  const clean=queued();
  clean.send("role","gm");
  const expected=clean.send("settle");
  assert.deepEqual({...completed,history:completed.history.filter(t=>!t.includes("paused"))},expected);
});

test("observer projection drops private drafts and receipt details, returned records are detached",()=>{
  const {send,view}=queued();
  send("role","gm");send("interrupt");send("inspect");
  const observer=send("role","observer");
  for(const key of ["distance","preview","allowance","speed","spent"])assert.equal(observer[key],null);
  assert.deepEqual(observer.actions,[]);
  assert.doesNotMatch(JSON.stringify(observer),/First receipt|Total spent|confirm|Inspect/);
  observer.history.push("injected");
  observer.pose.y=100;
  assert.equal(view().pose.y,3);
  assert(!view().history.includes("injected"));
  assert.throws(()=>send("confirm"));
  assert.equal(send("role","gm").stage,"paused");
});

test("practice server limits routes and stops after use",async()=>{
  const {url,close}=await openPractice();
  try{
    const raw=(path,headers={})=>new Promise((accept,reject)=>{
      get({hostname:"127.0.0.1",port:new URL(url).port,path,headers},response=>{
        response.resume();accept(response.statusCode);
      }).on("error",reject);
    });
    assert.equal(await raw("/"),302);
    assert.equal(await raw("/module/rules/move-plan.mjs"),200);
    assert.equal(await raw("/module/rules/../../package.json"),404);
    assert.equal(await raw("/",{Host:"example.invalid"}),404);
    assert.equal((await fetch(url)).status,200);
    for(const path of ["/.git/config","/system.json","/tests/architecture-spike.test.mjs","/module/rules/../../package.json"]){
      assert.equal((await fetch(new URL(path,url))).status,404);
    }
    assert.equal((await fetch(url,{method:"POST"})).status,404);
  }finally{await close();}
});
