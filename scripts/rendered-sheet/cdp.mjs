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
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "/usr/bin/google-chrome","/usr/bin/chromium","/usr/bin/chromium-browser",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
];
// An explicit BA_BROWSER that does not exist is an error, never a silent fallback.
export function findBrowser() {
  if(process.env.BA_BROWSER&&!existsSync(process.env.BA_BROWSER))throw new Error(`BA_BROWSER names a file that does not exist: ${process.env.BA_BROWSER}`);
  return [process.env.BA_BROWSER,...CANDIDATES].filter(Boolean).find(path=>existsSync(path))??null;
}

const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const KEY_CODES=Object.freeze({Tab:"Tab",Enter:"Enter"," ":"Space",Escape:"Escape",ArrowDown:"ArrowDown",ArrowRight:"ArrowRight",Home:"Home",End:"End"});
const VIRTUAL_KEY_CODES=Object.freeze({Tab:9,Enter:13," ":32,Escape:27,ArrowDown:40,ArrowRight:39,Home:36,End:35});

export function keyEventBase(key,{shift=false}={}) {
  return {
    key,
    code:Object.hasOwn(KEY_CODES,key)?KEY_CODES[key]:key,
    windowsVirtualKeyCode:Object.hasOwn(VIRTUAL_KEY_CODES,key)?VIRTUAL_KEY_CODES[key]:0,
    modifiers:shift?8:0
  };
}

const PORT_TIMEOUT_MS=30_000;
class PortTimeout extends Error {}

export async function launch(executable=findBrowser(),{spawnBrowser=spawn,now=()=>performance.now()}={}) {
  // Retry only a stalled launch, after launchOnce has stopped it and removed its profile.
  try{return await launchOnce(executable,spawnBrowser,now);}
  catch(error){
    if(!(error instanceof PortTimeout))throw error;
    console.warn(error.message,"Retrying once with a fresh profile.");
    return launchOnce(executable,spawnBrowser,now);
  }
}

async function launchOnce(executable,spawnBrowser,now) {
  if(!executable)throw new Error("No Chromium-family browser was found. Set BA_BROWSER to its executable.");
  const profile=mkdtempSync(join(tmpdir(),"ba-rendered-"));
  const child=spawnBrowser(executable,["--headless=new","--remote-debugging-port=0",`--user-data-dir=${profile}`,"--no-first-run","--no-default-browser-check","--disable-extensions","--disable-background-networking","--force-color-profile=srgb","about:blank"],{stdio:"ignore"});
  const removeProfile=async()=>{for(let attempt=0;attempt<20;attempt++){try{rmSync(profile,{recursive:true,force:true});return;}catch{await sleep(100);}}};
  // A path that cannot be run reports through this event; the wait below then sees no port.
  let spawnError=null;child.on("error",error=>{spawnError=error;});
  const exited=()=>child.exitCode!==null||child.signalCode!=null;
  const stop=async()=>{
    if(!spawnError&&!exited()){
      child.kill("SIGKILL");
      for(let waited=0;!exited()&&waited<5000;waited+=50)await sleep(50);
      if(!exited())throw new Error("Could not stop the browser after startup failed.");
    }
    await removeProfile();
  };
  let socket;
  try{
    const portFile=join(profile,"DevToolsActivePort");let port="";
    // The file appears before its first line is written, so wait for a whole port number.
    const deadline=now()+PORT_TIMEOUT_MS;
    while(!/^\d+$/.test(port)) {
      if(spawnError)throw new Error(`The browser could not be started: ${spawnError.message}`);
      if(exited())throw new Error(`Browser exited before opening its debugging port (${child.signalCode??child.exitCode}).`);
      if(now()>=deadline)throw new PortTimeout(`Browser did not open its debugging port within ${PORT_TIMEOUT_MS} ms.`);
      await sleep(50);
      if(existsSync(portFile)){const lines=readFileSync(portFile,"utf8").split("\n");port=lines.length>1?lines[0].trim():"";}
    }
    const targets=await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
    const page=targets.find(target=>target.type==="page");
    if(!page)throw new Error("The browser opened no page to drive.");
    socket=new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((resolve,reject)=>{socket.addEventListener("open",resolve,{once:true});socket.addEventListener("error",()=>reject(new Error("The browser's debugging socket did not open.")),{once:true});});
  }catch(error){
    // Nothing is left running or on disk when start-up fails.
    try{socket?.close();}catch{}
    await stop();throw error;
  }
  let sequence=0;const waiting=new Map(),listeners=new Map();
  socket.addEventListener("message",event=>{
    const message=JSON.parse(event.data);
    if(message.id!==undefined){const entry=waiting.get(message.id);waiting.delete(message.id);if(message.error)entry?.reject(new Error(`${entry.method}: ${message.error.message}`));else entry?.resolve(message.result);}
    // A snapshot, because a one-shot listener removes itself while this loop runs.
    else for(const listener of [...(listeners.get(message.method)??[])])listener(message.params);
  });
  // A browser that crashes or closes its socket fails every command still waiting, and every later one.
  let closed=false;
  const drop=()=>{closed=true;for(const entry of waiting.values())entry.reject(new Error(`${entry.method}: the browser closed its debugging socket.`));waiting.clear();};
  socket.addEventListener("close",drop);socket.addEventListener("error",drop);
  const send=(method,params={})=>new Promise((resolve,reject)=>{
    if(closed){reject(new Error(`${method}: the browser closed its debugging socket.`));return;}
    const id=++sequence;waiting.set(id,{resolve,reject,method});socket.send(JSON.stringify({id,method,params}));
  });
  // A one-shot event wait that removes its listener when it fires or when `cancel` is called.
  const once=method=>{
    const list=listeners.get(method)??[];listeners.set(method,list);
    let listener;const remove=()=>{const at=list.indexOf(listener);if(at>=0)list.splice(at,1);};
    const fired=new Promise(resolve=>{listener=params=>{remove();resolve(params);};list.push(listener);});
    return {fired,cancel:remove};
  };
  // Evaluates an expression (or an async function body's promise) in the page and returns its JSON value.
  const evaluate=async expression=>{
    const result=await send("Runtime.evaluate",{expression,awaitPromise:true,returnByValue:true});
    if(result.exceptionDetails)throw new Error(`Page error: ${result.exceptionDetails.exception?.description??result.exceptionDetails.text}`);
    return result.result.value;
  };
  let version;
  try{version=await send("Browser.getVersion");await send("Page.enable");await send("Runtime.enable");}
  catch(error){try{socket.close();}catch{}await stop();throw error;}
  return {
    send,evaluate,executable,product:version.product,
    async load(html){const loaded=once("Page.loadEventFired");try{const {frameTree}=await send("Page.getFrameTree");await send("Page.setDocumentContent",{frameId:frameTree.frame.id,html});await Promise.race([loaded.fired,sleep(500)]);}finally{loaded.cancel();}await evaluate("document.fonts.ready.then(()=>true)");},
    async key(key,{shift=false}={}){const base=keyEventBase(key,{shift});await send("Input.dispatchKeyEvent",{type:key===" "||key==="Enter"?"keyDown":"rawKeyDown",...base,...(key===" "?{text:" "}:key==="Enter"?{text:"\r"}:{})});await send("Input.dispatchKeyEvent",{type:"keyUp",...base});},
    async close(){try{await Promise.race([send("Browser.close"),sleep(2000)]);}catch{}socket.close();for(let waited=0;child.exitCode===null&&waited<5000;waited+=50)await sleep(50);if(child.exitCode===null)child.kill();await removeProfile();}
  };
}
