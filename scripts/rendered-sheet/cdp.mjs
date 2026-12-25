// SPDX-License-Identifier: GPL-3.0-only
// A minimal Chrome DevTools Protocol client for the rendered-sheet check. It
// starts a local Chromium-family browser headless with a throwaway profile,
// drives one page over the built-in WebSocket, and removes the profile when
// closed. No package is needed and nothing is fetched from the network.
import {spawn} from "node:child_process";
import {existsSync,mkdtempSync,readFileSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";

const CANDIDATES=[
  process.env.BA_BROWSER,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "/usr/bin/google-chrome","/usr/bin/chromium","/usr/bin/chromium-browser",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
].filter(Boolean);
export const findBrowser=()=>CANDIDATES.find(path=>existsSync(path))??null;

const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));

export async function launch(executable=findBrowser()) {
  if(!executable)throw new Error("No Chromium-family browser was found. Set BA_BROWSER to its executable.");
  const profile=mkdtempSync(join(tmpdir(),"ba-rendered-"));
  const child=spawn(executable,["--headless=new","--remote-debugging-port=0",`--user-data-dir=${profile}`,"--no-first-run","--no-default-browser-check","--disable-extensions","--disable-background-networking","--force-color-profile=srgb","about:blank"],{stdio:"ignore"});
  const portFile=join(profile,"DevToolsActivePort");
  for(let waited=0;!existsSync(portFile);waited+=50){if(waited>15000||child.exitCode!==null){child.kill();throw new Error("The browser did not open its debugging port.");}await sleep(50);}
  const port=readFileSync(portFile,"utf8").split("\n")[0].trim();
  const targets=await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  const page=targets.find(target=>target.type==="page");
  const socket=new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve,reject)=>{socket.addEventListener("open",resolve,{once:true});socket.addEventListener("error",reject,{once:true});});
  let sequence=0;const waiting=new Map(),listeners=new Map();
  socket.addEventListener("message",event=>{
    const message=JSON.parse(event.data);
    if(message.id!==undefined){const entry=waiting.get(message.id);waiting.delete(message.id);if(message.error)entry?.reject(new Error(`${entry.method}: ${message.error.message}`));else entry?.resolve(message.result);}
    else for(const listener of listeners.get(message.method)??[])listener(message.params);
  });
  const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++sequence;waiting.set(id,{resolve,reject,method});socket.send(JSON.stringify({id,method,params}));});
  const once=method=>new Promise(resolve=>{const list=listeners.get(method)??[];const listener=params=>{list.splice(list.indexOf(listener),1);resolve(params);};list.push(listener);listeners.set(method,list);});
  // Evaluates an expression (or an async function body's promise) in the page and returns its JSON value.
  const evaluate=async expression=>{
    const result=await send("Runtime.evaluate",{expression,awaitPromise:true,returnByValue:true});
    if(result.exceptionDetails)throw new Error(`Page error: ${result.exceptionDetails.exception?.description??result.exceptionDetails.text}`);
    return result.result.value;
  };
  const version=await send("Browser.getVersion");
  await send("Page.enable");await send("Runtime.enable");
  return {
    send,evaluate,executable,product:version.product,
    async load(html){const loaded=once("Page.loadEventFired");const {frameTree}=await send("Page.getFrameTree");await send("Page.setDocumentContent",{frameId:frameTree.frame.id,html});await Promise.race([loaded,sleep(500)]);await evaluate("document.fonts.ready.then(()=>true)");},
    async key(key,{shift=false}={}){const base={key,code:key,windowsVirtualKeyCode:{Tab:9,Enter:13," ":32}[key]??0,modifiers:shift?8:0};await send("Input.dispatchKeyEvent",{type:key===" "||key==="Enter"?"keyDown":"rawKeyDown",...base,...(key===" "?{text:" "}:key==="Enter"?{text:"\r"}:{})});await send("Input.dispatchKeyEvent",{type:"keyUp",...base});},
    async close(){try{await send("Browser.close");}catch{}socket.close();for(let waited=0;child.exitCode===null&&waited<5000;waited+=50)await sleep(50);if(child.exitCode===null)child.kill();for(let attempt=0;attempt<20;attempt++){try{rmSync(profile,{recursive:true,force:true});break;}catch{await sleep(100);}}}
  };
}
