// SPDX-License-Identifier: GPL-3.0-only
import assert from "node:assert/strict";
import {EventEmitter} from "node:events";
import {existsSync,writeFileSync} from "node:fs";
import {join} from "node:path";
import test from "node:test";
import {launch} from "../scripts/rendered-sheet/cdp.mjs";

function fixture(t,onSpawn=()=>{}){
  const attempts=[];
  let time=0;
  const warning=t.mock.method(console,"warn",()=>{});
  const options={
    now:()=>time+=16_000,
    spawnBrowser(_exe,args){
      const profile=args.find(arg=>arg.startsWith("--user-data-dir=")).slice("--user-data-dir=".length);
      const child=Object.assign(new EventEmitter(),{
        exitCode:null,signalCode:null,kill(signal){this.signalCode=signal;}
      });
      const previous=attempts.at(-1);
      attempts.push({profile,child});
      if(previous){
        assert.equal(previous.child.signalCode,"SIGKILL");
        assert.equal(existsSync(previous.profile),false);
        assert.notEqual(previous.profile,profile);
      }
      onSpawn(child,profile,attempts.length);
      return child;
    }
  };
  t.after(()=>{for(const {profile} of attempts)assert.equal(existsSync(profile),false);});
  return {attempts,options,warning};
}

test("a stalled browser is cleaned up before retry and a slow second launch can connect",async t=>{
  const {options,attempts,warning}=fixture(t,(child,profile,n)=>{
    if(n===2)writeFileSync(join(profile,"DevToolsActivePort"),"12345\n/devtools/browser/test");
  });
  t.mock.method(globalThis,"fetch",async url=>{
    assert.equal(url,"http://127.0.0.1:12345/json/list");
    return {json:async()=>[{type:"page",webSocketDebuggerUrl:"ws://localhost/test"}]};
  });
  const Original=globalThis.WebSocket;
  t.after(()=>{globalThis.WebSocket=Original;});
  globalThis.WebSocket=class extends EventTarget{
    constructor(){super();queueMicrotask(()=>this.dispatchEvent(new Event("open")));}
    send(data){
      const {id,method}=JSON.parse(data);
      if(method==="Browser.close")attempts.at(-1).child.exitCode=0;
      this.dispatchEvent(new MessageEvent("message",{data:JSON.stringify({id,result:{product:"test"}})}));
    }
    close(){}
  };
  const browser=await launch("fake",options);
  await browser.close();
  assert.equal(browser.product,"test");
  assert.equal(attempts.length,2);
  assert.equal(warning.mock.callCount(),1);
});

test("a persistent port timeout fails after two attempts",async t=>{
  const {options,attempts}=fixture(t);
  await assert.rejects(launch("fake",options),/debugging port within 30000 ms/);
  assert.equal(attempts.length,2);
  assert.equal(attempts[1].child.signalCode,"SIGKILL");
});

test("a browser that exits before opening the port fails immediately",async t=>{
  const {options,attempts}=fixture(t,child=>{child.exitCode=7;});
  await assert.rejects(launch("fake",options),/exited before opening.*7/);
  assert.equal(attempts.length,1);
});
