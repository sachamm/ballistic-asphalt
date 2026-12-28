// SPDX-License-Identifier: GPL-3.0-only
// Renders templates/record-sheet.hbs with ordered manifest stylesheets in a
// local headless Chromium-family browser and measures what a source check
// cannot: computed contrast, forced-colors rendering, reflow at 320 CSS px and
// at 200% zoom, and the real Tab order with its focus indicator.
//
//   node scripts/check-rendered-sheet.mjs --handlebars <dir> [--report <file>] [--screenshots <dir>] [--part <i>/<n>] [--pseudo-locale]
//
// --part checks every n-th page starting at the i-th, so n copies can share the work at the same time, each with its
// own report. The keyboard sequences on single pages run in part 1.
// --pseudo-locale expands rendered template words by +40% (preserving {placeholders} and HTML tags/attributes).
//
// <dir> holds an installed `handlebars` package (node_modules/handlebars). It
// is not a repository dependency; install it outside the repository.
//
// The pages are synthetic. The window chrome, fonts and core variables are a
// plain stand-in, not Foundry's stylesheet, and the contexts are invented.
// This measures the system's own template and stylesheet. It is not a live
// Foundry check, a screen-reader check or a human check.
import {mkdirSync,writeFileSync} from "node:fs";
import {dirname,join,resolve} from "node:path";
import {launch} from "./rendered-sheet/cdp.mjs";
import {FIXTURES} from "./rendered-sheet/fixtures.mjs";
import {WINDOWS} from "./rendered-sheet/window-fixtures.mjs";
import {sheetPages} from "./rendered-sheet/page.mjs";
import {evaluateRun,summarize,walkStops} from "./rendered-sheet/verdicts.mjs";

const argument=name=>{const index=process.argv.indexOf(`--${name}`);return index<0?null:process.argv[index+1];};
const handlebarsDir=argument("handlebars"),reportPath=argument("report"),shots=argument("screenshots");
const pseudoLocale=process.argv.includes("--pseudo-locale");
if(!handlebarsDir){console.error("Pass --handlebars <dir with node_modules/handlebars>. See docs/rendered-sheet-verification.md.");process.exit(2);}
const [,part,parts]=(/^(\d+)\/(\d+)$/.exec(process.argv.includes("--part")?argument("part")??"":"1/1")??[]).map(Number);
if(!(part>=1&&part<=parts)){console.error("--part is <i>/<n>, such as 2/4.");process.exit(2);}
const {pageScript,designerScript,render,stylesheets}=sheetPages(handlebarsDir,{pseudoLocale});
const VIEWS={
  "1280 × 720 at 100%":{width:1280,height:720,scale:1},
  "1280 × 720 at 200% zoom (640 × 360 CSS px)":{width:640,height:360,scale:2},
  "1280 × 1024 at 400% zoom (320 × 256 CSS px)":{width:320,height:256,scale:4},
  "320 × 480 at 100%":{width:320,height:480,scale:1},
  "1280 × 720 with text at 200%":{width:1280,height:720,scale:1,rootFont:"200%"},
  "1280 × 720 with WCAG 1.4.12 text spacing":{width:1280,height:720,scale:1,textSpacing:true},
  "320 × 480 with WCAG 1.4.12 text spacing":{width:320,height:480,scale:1,textSpacing:true}
};
const TEXT_SPACING_PROBE=`(()=>{
  const root=document.querySelector("[data-audit-root]")??document.querySelector(".record-body")??document.querySelector(".application");
  const app=document.querySelector(".application");
  const active=Boolean(document.querySelector("style[data-text-spacing]"));
  const shown=el=>{const s=getComputedStyle(el),b=el.getBoundingClientRect();return b.width>0&&b.height>0&&s.visibility==="visible"&&s.display!=="none";};
  const ownText=el=>[...el.childNodes].some(n=>n.nodeType===3&&n.textContent.trim());
  const label=el=>el.tagName.toLowerCase()+(el.className&&typeof el.className==="string"?"."+el.className.trim().split(/\\s+/).join("."):"");
  const lineHeight=[],letterSpacing=[],wordSpacing=[],paragraphSpacing=[],verticalClipped=[];
  let checked=0,paragraphs=0;
  for(const el of root?[root,...root.querySelectorAll("*")]:[]) {
    if(!shown(el)||el.closest(".ba-sr-only")||["INPUT","SELECT","TEXTAREA","OPTION"].includes(el.tagName))continue;
    const s=getComputedStyle(el),fs=parseFloat(s.fontSize);
    if(!(fs>0))continue;
    if(ownText(el)) {
      checked++;
      const lh=parseFloat(s.lineHeight),ls=parseFloat(s.letterSpacing)||0,ws=parseFloat(s.wordSpacing)||0;
      if(Number.isFinite(lh)&&lh/fs<1.5-0.02)lineHeight.push({element:label(el),ratio:Math.round((lh/fs)*100)/100});
      if(ls/fs<0.12-0.005)letterSpacing.push({element:label(el),em:Math.round((ls/fs)*1000)/1000});
      if(ws/fs<0.16-0.005)wordSpacing.push({element:label(el),em:Math.round((ws/fs)*1000)/1000});
    }
    if(el.tagName==="P"&&el.textContent.trim()) {
      paragraphs++;
      const mb=parseFloat(s.marginBottom)||0;
      if(mb/fs<2-0.02)paragraphSpacing.push({element:label(el),em:Math.round((mb/fs)*100)/100});
    }
  }
  for(const el of app?[app,...app.querySelectorAll("*")]:[]) {
    if(!shown(el)||el.closest(".ba-sr-only")||["INPUT","SELECT","TEXTAREA","OPTION"].includes(el.tagName))continue;
    const s=getComputedStyle(el);
    if(["hidden","clip"].includes(s.overflowY)&&el.scrollHeight>el.clientHeight+1)verticalClipped.push({element:label(el),scroll:el.scrollHeight,client:el.clientHeight});
  }
  return {active,checked,paragraphs,lineHeight,letterSpacing,wordSpacing,paragraphSpacing,verticalClipped};
})()`;

const browser=await launch();
const runs=[];
try{
  await browser.send("Emulation.setFocusEmulationEnabled",{enabled:true});
  const open=async(fixture,{theme,view,forced=false,details=true})=>{
    await browser.send("Emulation.setDeviceMetricsOverride",{width:view.width,height:view.height,deviceScaleFactor:view.scale,mobile:false});
    await browser.send("Emulation.setEmulatedMedia",{features:[{name:"forced-colors",value:forced?"active":"none"},{name:"prefers-color-scheme",value:theme}]});
    await browser.load(render(fixture,{theme,rootFont:view.rootFont,textSpacing:Boolean(view.textSpacing),pseudoLocale}));
    await browser.evaluate(`(()=>{${pageScript}\n})();true`);
    if(details)await browser.evaluate("baOpenDetails()");
  };
  const shot=async label=>{
    if(!shots)return;
    mkdirSync(shots,{recursive:true});
    const {data}=await browser.send("Page.captureScreenshot",{format:"png"});
    writeFileSync(join(shots,`${label.replace(/[^a-z0-9]+/gi,"-").toLowerCase()}.png`),Buffer.from(data,"base64"));
  };
  // Every Tab stop, forward then backward, with the focus indicator at each one.
  // Focus scrolling can settle a few frames after the key event, so a stop that
  // looks out of view is measured again once the page has had time to scroll.
  const focused=async()=>{
    const measure=wait=>browser.evaluate(`new Promise(done=>setTimeout(()=>requestAnimationFrame(()=>done(baFocused())),${wait}))`);
    const first=await measure(0);
    return first&&!first.inView?measure(250):first;
  };
  const tabWalk=async()=>{
    const expected=await browser.evaluate("baTabbables()"),forward=[],limit=expected.length+5;
    await browser.evaluate("document.activeElement?.blur?.();window.scrollTo(0,0);true");
    forward.push(...await walkStops(async()=>{await browser.key("Tab");return focused();},limit));
    await browser.evaluate("document.activeElement?.blur?.();true");
    const backward=await walkStops(async()=>{await browser.key("Tab",{shift:true});return focused();},limit);
    return {expected,forward,backward};
  };
  for(const fixture of [...Object.keys(FIXTURES),...Object.keys(WINDOWS)].filter((_,index)=>index%parts===part-1)) {
    for(const theme of ["dark","light"]) {
      await open(fixture,{theme,view:VIEWS["1280 × 720 at 100%"]});
      runs.push({check:"contrast",fixture,theme,samples:await browser.evaluate("baContrast()"),edges:await browser.evaluate("baButtonEdges()"),checkboxes:await browser.evaluate("baCheckbox()")});
      await shot(`contrast ${fixture} ${theme}`);
      await open(fixture,{theme,view:VIEWS["1280 × 720 at 100%"],forced:true});
      runs.push({check:"forced-colors",fixture,theme,forced:await browser.evaluate("baForced()"),samples:await browser.evaluate("baContrast({forced:true})"),checkboxes:await browser.evaluate("baCheckbox()")});
      await shot(`forced ${fixture} ${theme}`);
    }
    for(const [label,view] of Object.entries(VIEWS)) {
      await open(fixture,{theme:"dark",view});
      const layout=await browser.evaluate("baLayout()");
      const textSpacing=view.textSpacing?await browser.evaluate(TEXT_SPACING_PROBE):undefined;
      runs.push({check:"layout",fixture,view:label,layout,...(textSpacing?{textSpacing}:{})});
      await shot(`layout ${fixture} ${label}`);
    }
    for(const label of ["1280 × 720 at 100%","1280 × 1024 at 400% zoom (320 × 256 CSS px)","1280 × 720 with WCAG 1.4.12 text spacing"]) {
      for(const theme of label==="1280 × 720 at 100%"?["dark","light"]:["dark"]) {
        await open(fixture,{theme,view:VIEWS[label]});
        runs.push({check:"keyboard",fixture,view:label,theme,...await tabWalk()});
      }
    }
    await open(fixture,{theme:"dark",view:VIEWS["1280 × 720 at 100%"],forced:true});
    runs.push({check:"forced-focus",fixture,...await tabWalk()});
  }
  if(part===1) {
  // Native keys on a disclosure and a button, once: Enter and Space toggle a summary; Enter and Space click a button.
  await open("vehicle in an encounter (GM)",{theme:"dark",view:VIEWS["1280 × 720 at 100%"],details:false});
  const keys=await (async()=>{
    await browser.evaluate(`(()=>{window.baClicks=0;const summary=document.querySelector("details:not([open]) > summary");summary.focus();const button=document.querySelector('button[data-action="preview"]');button.addEventListener("click",event=>{event.preventDefault();window.baClicks++;});return true;})()`);
    const read=()=>browser.evaluate("document.activeElement.parentElement.open");
    const states=[await read()];await browser.key("Enter");states.push(await read());await browser.key(" ");states.push(await read());
    await browser.evaluate(`document.querySelector('button[data-action="preview"]').focus();true`);
    await browser.key("Enter");await browser.key(" ");
    return {summary:states,buttonClicks:await browser.evaluate("window.baClicks")};
  })();
  runs.push({check:"native-keys",...keys});
  // The designer and the equipment search by keyboard alone, with the sheet's own code. The figures come from a small
  // stand-in for the construction rules: $18,250, and too full unless streamlining is off.
  await open("vehicle between encounters (GM)",{theme:"dark",view:VIEWS["1280 × 720 at 100%"]});
  await browser.evaluate(`(()=>{${designerScript}
    const root=document.querySelector("form"),named=name=>root.querySelector('[name="system.design.'+name+'"]');
    bindDesignTotals(root,"synthetic",({design})=>({weight:5480,maxLoad:5760,cost:18250,usedSpaces:13,spaces:design.streamlined?12:14,acceleration:5,topSpeed:120,handlingClass:3,
      errors:[...(design.streamlined?["A racing body cannot be streamlined."]:[]),...(design.budget&&design.budget<18250?["Budget exceeded."]:[])]}));
    root.addEventListener("click",event=>{const button=event.target.closest('[data-action="goToDesignField"]');if(button)goToDesignCause(button);});
    const search=root.querySelector('[data-input="equipmentSearch"]');
    bindEquipmentKeys({search,select:root.querySelector('[data-input="preset"]'),clear:()=>{window.baCleared=true;}});
    window.baDesigner=()=>({status:root.querySelector("[data-design-status]").textContent,spaces:root.querySelector('[data-total="spaces"]').textContent,
      errors:[...root.querySelectorAll("[data-design-errors] li")].map(row=>row.querySelector("p").textContent),
      linked:["streamlined","budget"].filter(name=>{const field=named(name),ids=(field.getAttribute("aria-describedby")??"").split(" ");return field.getAttribute("aria-invalid")==="true"&&ids.some(id=>id&&root.querySelector("#"+CSS.escape(id))?.closest("[data-design-errors]"));}),
      focus:document.activeElement.name||document.activeElement.dataset?.input||document.activeElement.dataset?.action||""});
    window.baFocus=selector=>{root.querySelector(selector).focus();return true;};
    return true;})()`);
  const designer=[],step=async()=>designer.push(await browser.evaluate("baDesigner()"));
  await browser.evaluate(`baFocus('[name="system.design.budget"]')`);await browser.send("Input.insertText",{text:"5"});await step();
  await browser.evaluate(`baFocus('[data-design-errors] li:first-child button')`);await browser.key("Enter");await step();
  await browser.key(" ");await step();
  await browser.evaluate(`baFocus('[data-input="equipmentSearch"]')`);await browser.send("Input.insertText",{text:"gun"});await browser.key("ArrowDown");await step();
  await browser.evaluate(`baFocus('[data-input="equipmentSearch"]')`);await browser.key("Escape");await step();
  runs.push({check:"designer",steps:designer,searchCleared:await browser.evaluate(`window.baCleared===true&&document.querySelector('[data-input="equipmentSearch"]').value===""`)});
  await shot("designer by keyboard");
  }
}finally{await browser.close();}

const results=runs.map(run=>({...evaluateRun(run),run}));
const summary=summarize(results);
const report={generated:new Date().toISOString(),browser:browser.product,pseudoLocale,stylesheets,templates:"templates/**/*.hbs and the chat markup in module/services/gameplay.mjs",standIn:"Host chrome, fonts and core variables are stand-ins, not Foundry's. Contexts are synthetic.",summary,
  failures:results.flatMap(result=>result.failures.map(text=>({check:result.run.check,fixture:result.run.fixture,view:result.run.view,theme:result.run.theme,text}))),
  notes:summary.notes,hostDependent:summary.hostDependent};
if(reportPath){mkdirSync(dirname(resolve(reportPath)),{recursive:true});writeFileSync(reportPath,`${JSON.stringify(report,null,2)}\n`);}
console.log(`${browser.product}${pseudoLocale?" (pseudo-locale +40%)":""}: ${summary.runs} runs, ${summary.measurements} measurements, ${report.failures.length} failures.`);
for(const [check,count] of Object.entries(summary.byCheck))console.log(`  ${check}: ${count.runs} runs, ${count.failures} failures`);
for(const failure of report.failures.slice(0,60))console.log(`FAIL [${failure.check}] ${failure.fixture??""} ${failure.view??""} ${failure.theme??""}: ${failure.text}`);
if(report.failures.length>60)console.log(`… and ${report.failures.length-60} more (see the report).`);
for(const note of summary.notes)console.log(`NOTE ${note}`);
process.exit(report.failures.length?1:0);
