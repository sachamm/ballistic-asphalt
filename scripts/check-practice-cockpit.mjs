// SPDX-License-Identifier: GPL-3.0-only
// Optional browser check using the same external Playwright convention as the benchmarks.
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {openPractice} from "./practice-cockpit.mjs";
import {resolve} from "node:path";
import {mkdir,mkdtemp,rmdir,unlink,writeFile} from "node:fs/promises";
const {chromium}=createRequire(import.meta.url)(process.env.BA_PLAYWRIGHT_MODULE??"playwright");
const {url,close}=await openPractice();
let browser,extension;
const zoomContexts=new Set();

// This check only applies to the opaque HTML palette of the practice fixture.
// Ignore the decorative track, hidden nodes, OS popups and off-screen live text.
function checkPalette(){
  function luminance(value){
    const rgb=/^rgb\((\d+), (\d+), (\d+)\)$/.exec(value);
    if(!rgb)throw Error("Unsupported color "+value);
    const [r,g,b]=rgb.slice(1).map(n=>Number(n)/255).map(n=>n<=.04045?n/12.92:((n+.055)/1.055)**2.4);
    return .2126*r+.7152*g+.0722*b;
  }
  function ratio(a,b){
    const values=[luminance(a),luminance(b)];
    return (Math.max(...values)+.05)/(Math.min(...values)+.05);
  }
  function background(el){
    const color=getComputedStyle(el).backgroundColor;
    return color==="rgba(0, 0, 0, 0)"?background(el.parentElement):color;
  }
  let texts=0,controls=0;
  for(const el of document.querySelectorAll("header *,main *")){
    if(!(el instanceof HTMLElement)||!el.offsetWidth||el.matches("#feedback,option"))continue;
    const control=el.matches("button,select");
    if(!control&&![...el.childNodes].some(node=>node.nodeType===3&&node.textContent.trim()))continue;
    const style=getComputedStyle(el),bg=background(el);
    if(ratio(style.color,bg)<4.5)throw Error("Text contrast "+(el.id||el.tagName));
    texts++;
    if(control){
      const surround=background(el.parentElement);
      if(Math.max(ratio(style.borderTopColor,surround),ratio(bg,surround))<3)
        throw Error("Control contrast "+(el.id||el.tagName));
      controls++;
    }
  }
  const active=document.activeElement;
  if(active.matches("button,select,#next")&&ratio(getComputedStyle(active).outlineColor,background(active.parentElement))<3)
    throw Error("Focus contrast "+active.id);
  if(texts<10||controls<4)throw Error("Incomplete palette sample");
}

function expandText(){
  document.querySelector("#title").textContent="Übungsstrecke für die gemeinsame Streckenbesichtigung";
  document.querySelector("#next").textContent="Vollständige Überprüfung der Bewegungsbestätigung";
  document.querySelector("#reconnect").textContent="Verbindungsstatus erneut überprüfen";
  document.querySelector("#reset").textContent="Übungsdurchlauf von vorne beginnen";
  const list=document.querySelector("#entries");
  list.replaceChildren(...Array.from({length:60},(_,i)=>{
    const li=document.createElement("li");
    li.textContent=(i+1)+" · Status der Wiederherstellungsbestätigung für einen unterbrochenen Übungsdurchlauf";
    return li;
  }));
}

// Full Chromium supports unpacked extensions in headless mode. The empty user
// data directory argument asks Playwright for a fresh temporary profile.
async function zoomPage(options){
  extension??=(async()=>{
    const directory=await mkdtemp(resolve("dist/practice/zoom-"));
    await writeFile(resolve(directory,"manifest.json"),JSON.stringify({
      name:"Loopback practice zoom",version:"1.0",manifest_version:3,
      host_permissions:["http://127.0.0.1/*"],background:{service_worker:"zoom.js"}
    }));
    await writeFile(resolve(directory,"zoom.js"),"chrome.runtime.onInstalled.addListener(()=>{});");
    return directory;
  })();
  const directory=await extension;
  const context=await chromium.launchPersistentContext("",{
    ...options,headless:true,channel:"chromium",
    args:["--disable-extensions-except="+directory,"--load-extension="+directory]
  });
  zoomContexts.add(context);
  const [page]=context.pages();
  await page.route(new URL("/favicon.ico",url).href,route=>route.fulfill({status:204}));
  return page;
}

async function doubleZoom(page){
  const viewport=()=>[innerWidth,innerHeight,devicePixelRatio];
  assert.deepEqual(await page.evaluate(viewport),[1280,900,1]);
  const context=page.context();
  const worker=context.serviceWorkers()[0]??await context.waitForEvent("serviceworker",{timeout:4000});
  const zoom=await worker.evaluate(async url=>{
    const tabs=await chrome.tabs.query({});
    if(tabs.length!==1 || tabs[0].url!==url)throw Error("Expected only the loopback practice tab");
    const id=tabs[0].id;
    await chrome.tabs.setZoomSettings(id,{mode:"automatic",scope:"per-tab"});
    await chrome.tabs.setZoom(id,2);
    return chrome.tabs.getZoom(id);
  },url);
  assert.equal(zoom,2);
  await page.waitForFunction(()=>innerWidth===640 && innerHeight===450);
  assert.deepEqual(await page.evaluate(viewport),[640,450,2]);
}
try{
  browser=await chromium.launch({headless:true});
  const issues=[];
  await mkdir("dist/practice",{recursive:true});
  async function drill(colorScheme,width,font,zoom){
    const options={viewport:{width,height:width===1920?1080:900},colorScheme,reducedMotion:"reduce"};
    const page=zoom?await zoomPage(options):await browser.newPage(options);
    page.setDefaultTimeout(4000);
    page.on("pageerror",error=>issues.push(error.message));
    page.on("console",msg=>{if(msg.type()==="error")issues.push(msg.text());});
    page.on("response",response=>{if(!response.ok())issues.push(response.url());});
    const client=await page.context().newCDPSession(page);
    await client.send("Page.setFontSizes",{fontSizes:{standard:font}});
    if(width===640){
      await page.route("**/practice.css",async route=>{
        const response=await route.fetch();
        const spacing="* { line-height:1.5 !important; letter-spacing:.12em !important; word-spacing:.16em !important; }"+
          "p { margin-bottom:2em !important; }";
        await route.fulfill({response,body:await response.text()+spacing});
      });
    }
    await page.goto(url);
    await page.getByRole("heading",{name:"Move Ember"}).waitFor();
    if(zoom)await doubleZoom(page);
    assert.equal(await page.evaluate(()=>getComputedStyle(document.body).fontSize),font+"px");
    const status=page.getByRole("status");
    assert.equal(await status.getAttribute("aria-atomic"),"true");
    await status.evaluate(el=>{
      window.messages=[];
      new MutationObserver(changes=>{
        for(const change of changes)for(const node of change.addedNodes)window.messages.push(node.textContent);
      }).observe(el,{childList:true});
    });
    const button=name=>page.getByRole("button",{name,exact:true});
    const next=page.locator("#next");
    async function layout(){
      await page.evaluate(checkPalette);
      const trust=page.locator("#practice-trust");
      assert(await trust.isVisible());
      assert.match(await trust.innerText(),/trusted players.*inspect/i);
      assert.equal(await page.locator("#role").getAttribute("aria-describedby"),"practice-trust");
      const overflow=await page.evaluate(()=>[document.documentElement,...document.querySelectorAll("button,select,.panel,.caption")]
        .filter(el=>el.scrollWidth>el.clientWidth+1).map(el=>el.id||el.tagName));
      assert.deepEqual(overflow,[],`Overflow at ${width}px / ${font}px`);
      assert(await page.evaluate(()=>[...document.querySelectorAll("button,select")].every(el=>
        !el.offsetWidth || el.offsetHeight>=44 && el.offsetWidth>=44)));
    }
    async function focused(target){
      const result=await target.evaluate(async el=>{
        await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
        const {top,bottom,left,right}=el.getBoundingClientRect();
        if(document.activeElement!==el || getComputedStyle(el).outlineStyle==="none")return "missing focus";
        if(top<7 || bottom>innerHeight-7 || left<0 || right>innerWidth)return {top,bottom,left,right};
        return el.contains(document.elementFromPoint((left+right)/2,(top+bottom)/2));
      });
      assert.equal(result,true,JSON.stringify(result)+" on "+target);
    }
    async function reach(target){
      await target.waitFor();
      for(let i=0;i<20 && !(await target.evaluate(el=>document.activeElement===el));i++)await page.keyboard.press("Tab");
      await focused(target);
    }
    async function transition(target,announce){
      await focused(target);
      const messages=await page.evaluate(()=>window.messages.splice(0));
      assert.deepEqual(messages,announce?[announce===true?await page.locator("#explanation").textContent():announce]:[]);
      await layout();
    }
    async function press(name,announce=true){
      const target=button(name);
      await reach(target);
      const persistent=["Reopen view","Reset drill"].includes(name);
      await page.keyboard.press("Enter");
      await transition(persistent?target:next,name==="Reset drill"?"Drill reset.":announce);
    }
    async function choose(name,key,value,announce=false){
      const target=page.getByRole("combobox",{name,exact:true});
      await reach(target);
      await page.keyboard.press(key);
      assert.equal(await target.inputValue(),value);
      await transition(target,announce);
    }
    await layout();
    await press("Preview movement");
    assert.equal(await next.textContent(),"Review your path");
    await page.screenshot({path:`dist/practice/${colorScheme}-${width}-${font}${zoom?"-zoom":""}.png`,fullPage:true});
    assert.match(await page.locator("#summary").textContent(),/north to \(2, 3\)/);
    const tree=(await client.send("Accessibility.getFullAXTree")).nodes.filter(node=>!node.ignored);
    const find=(role,name)=>tree.find(node=>node.role.value===role && node.name.value===name);
    const preview="Preview north to (2, 3) · 1″ · No known hazards.";
    assert(find("StaticText","01 Ember at (2, 4), north. 02 Slate at (4, 1), south."));
    assert.equal(await page.locator("#ghost").getAttribute("transform"),"translate(200 300)");
    for(const name of ["Commit movement","Commit with lost reply"])assert.equal(find("button",name)?.description?.value,preview);
    const distance=find("combobox","Straight movement");
    assert.equal(distance.value.value,"1″ north");
    assert.match(distance.description.value,/0″ of 1″ spent/);
    const live=tree.filter(node=>node.properties?.some(p=>p.name==="live" && p.value.value!=="off"));
    assert.equal(live.length,1);
    assert.equal(live[0].role.value,"status");
    assert.equal(live[0].properties.find(p=>p.name==="live").value.value,"polite");
    await press("Cancel preview");
    await press("Preview movement");
    assert.ok(await page.locator("#ghost").getAttribute("transform"));
    await choose("Test view","End","observer");
    assert.equal(await page.locator("#ghost").getAttribute("transform"),null);
    await choose("Test view","Home","driver",true);
    await press("Preview movement");
    await choose("Straight movement","ArrowDown","0.75",true);
    assert.equal(await button("Commit movement").count(),0);
    await choose("Straight movement","Home","1");
    await press("Preview movement");
    await press("Simulate a scene change");
    assert.equal(await button("Commit movement").count(),0);
    await press("Preview movement");
    await choose("Layout","End","compact");
    await press("Commit with lost reply");
    await choose("Layout","Home","guided");
    await choose("Layout","End","compact");
    await press("Reopen view",false);
    assert.equal(await next.textContent(),"Check the last move");
    await press("Inspect status");
    await press("Load declarations");
    assert.equal(await button("Resolve both").count(),0);
    await choose("Test view","ArrowDown","gm",true);
    await press("Interrupt after first receipt");
    await press("Inspect receipts");
    await press("Cancel review");
    await press("Inspect receipts");
    await choose("Test view","End","observer");
    assert.doesNotMatch(await page.locator("body").textContent(),/First receipt|Total spent|Confirm second/);
    const observer=await page.locator("main").ariaSnapshot();
    assert.doesNotMatch(observer,/First receipt|Total spent|Confirm second|Straight movement/);
    assert.match(observer,/Phase paused for review/);
    assert(observer.includes("Ember at (2, 3), north. 02 Slate at (3.5, 1), south"));
    await choose("Test view","ArrowUp","gm",true);
    await press("Inspect receipts");
    await press("Confirm second receipt");
    assert.equal(await next.textContent(),"Drill complete");
    assert.equal(await page.locator("#phase").textContent(),"Turn 1 · Phase 2");
    assert.equal(await page.locator("#balance").textContent(),"");
    await press("Reset drill");
    assert.equal(await page.locator("#feedback").textContent(),"Drill reset.");
    assert.equal(await next.textContent(),"Move Ember");
    assert.equal(await page.locator("#phase").textContent(),"Turn 1 · Phase 1");
    assert.equal(await page.locator("#role").inputValue(),"gm");
    assert.equal(await page.locator("#mode").inputValue(),"compact");
    await choose("Straight movement","ArrowDown","0.75");
    await press("Preview movement");
    await press("Reopen view");
    assert.match(await page.locator("#feedback").textContent(),/Choose a distance/);
    await press("Preview movement");
    await press("Commit movement");
    await choose("Test view","End","observer");
    await choose("Test view","Home","driver",true);
    assert.equal(await page.locator("#distance").inputValue(),"0.25");
    await press("Preview movement");
    await press("Commit movement");
    assert.equal(await next.textContent(),"Ready to declare");
    await press("Load declarations");
    await choose("Test view","ArrowDown","gm",true);
    await press("Resolve both");
    assert.equal(await next.textContent(),"Drill complete");
    await page.evaluate(expandText);
    await layout();
    await page.locator("#entries li").last().scrollIntoViewIfNeeded();
    assert(await page.locator("#entries li").last().evaluate(el=>el.getBoundingClientRect().bottom<=innerHeight+1));
    if(zoom){
      zoomContexts.delete(page.context());
      await page.context().close();
    }else await page.close();
  }
  // Each case has its own browser context. Run a few at a time and let every
  // started case settle before cleanup, so one failure cannot strand another.
  const cases=["dark","light"].flatMap(scheme=>[[1280,16,true],[1920,16],[1280,16],[320,16],[320,32],[640,32]].map(size=>[scheme,...size]));
  const total=cases.length,failures=[];
  let passed=0;
  await Promise.all(Array.from({length:4},async()=>{
    while(cases.length){
      const next=cases.shift();
      try{await drill(...next);passed++;}
      catch(error){failures.push(new Error("Failed case "+next.join(" "),{cause:error}));}
    }
  }));
  if(failures.length)throw new AggregateError(failures,failures.length+" of "+total+" cases failed");
  assert.equal(passed,total);
  assert.deepEqual(issues,[]);
  console.log("Chromium",browser.version(),"passed keyboard action and layout drills in both themes at 1920, 1280, 640 and 320 CSS px, including 200% tab zoom from 1280 and doubled text at 640 and 320.");
}finally{
  for(const context of zoomContexts)await context.close();
  await browser?.close();
  await close();
  if(extension){
    const directory=await extension;
    for(const file of ["manifest.json","zoom.js"])await unlink(resolve(directory,file));
    await rmdir(directory);
  }
}
