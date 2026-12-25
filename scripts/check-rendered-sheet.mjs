// SPDX-License-Identifier: GPL-3.0-only
// Renders templates/record-sheet.hbs with styles/ballistic-asphalt.css in a
// local headless Chromium-family browser and measures what a source check
// cannot: computed contrast, forced-colors rendering, reflow at 320 CSS px and
// at 200% zoom, and the real Tab order with its focus indicator.
//
//   node scripts/check-rendered-sheet.mjs --handlebars <dir> [--report <file>] [--screenshots <dir>]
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
import {sheetPages} from "./rendered-sheet/page.mjs";
import {evaluateRun,summarize} from "./rendered-sheet/verdicts.mjs";

const argument=name=>{const index=process.argv.indexOf(`--${name}`);return index<0?null:process.argv[index+1];};
const handlebarsDir=argument("handlebars"),reportPath=argument("report"),shots=argument("screenshots");
if(!handlebarsDir){console.error("Pass --handlebars <dir with node_modules/handlebars>. See docs/rendered-sheet-verification.md.");process.exit(2);}
const {pageScript,render}=sheetPages(handlebarsDir);
const VIEWS={
  "1280 × 720 at 100%":{width:1280,height:720,scale:1},
  "1280 × 720 at 200% zoom (640 × 360 CSS px)":{width:640,height:360,scale:2},
  "1280 × 1024 at 400% zoom (320 × 256 CSS px)":{width:320,height:256,scale:4},
  "320 × 480 at 100%":{width:320,height:480,scale:1},
  "1280 × 720 with text at 200%":{width:1280,height:720,scale:1,rootFont:"200%"}
};

const browser=await launch();
const runs=[];
try{
  await browser.send("Emulation.setFocusEmulationEnabled",{enabled:true});
  const open=async(fixture,{theme,view,forced=false,details=true})=>{
    await browser.send("Emulation.setDeviceMetricsOverride",{width:view.width,height:view.height,deviceScaleFactor:view.scale,mobile:false});
    await browser.send("Emulation.setEmulatedMedia",{features:[{name:"forced-colors",value:forced?"active":"none"},{name:"prefers-color-scheme",value:theme}]});
    await browser.load(render(fixture,{theme,rootFont:view.rootFont}));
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
    for(let presses=0;presses<limit;presses++){await browser.key("Tab");const stop=await focused();if(!stop||(forward.length&&stop.index===forward[0].index))break;forward.push(stop);}
    const backward=[];
    await browser.evaluate("document.activeElement?.blur?.();true");
    for(let presses=0;presses<limit;presses++){await browser.key("Tab",{shift:true});const stop=await focused();if(!stop||(backward.length&&stop.index===backward[0].index))break;backward.push(stop.index);}
    return {expected,forward,backward};
  };
  for(const fixture of Object.keys(FIXTURES)) {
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
      runs.push({check:"layout",fixture,view:label,layout:await browser.evaluate("baLayout()")});
      await shot(`layout ${fixture} ${label}`);
    }
    for(const label of ["1280 × 720 at 100%","1280 × 1024 at 400% zoom (320 × 256 CSS px)"]) {
      for(const theme of label.startsWith("1280 × 720")?["dark","light"]:["dark"]) {
        await open(fixture,{theme,view:VIEWS[label]});
        runs.push({check:"keyboard",fixture,view:label,theme,...await tabWalk()});
      }
    }
    await open(fixture,{theme:"dark",view:VIEWS["1280 × 720 at 100%"],forced:true});
    runs.push({check:"forced-focus",fixture,...await tabWalk()});
  }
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
}finally{await browser.close();}

const results=runs.map(run=>({...evaluateRun(run),run}));
const summary=summarize(results);
const report={generated:new Date().toISOString(),browser:browser.product,stylesheet:"styles/ballistic-asphalt.css",template:"templates/record-sheet.hbs",standIn:"Host chrome, fonts and core variables are stand-ins, not Foundry's. Contexts are synthetic.",summary,
  failures:results.flatMap(result=>result.failures.map(text=>({check:result.run.check,fixture:result.run.fixture,view:result.run.view,theme:result.run.theme,text}))),
  notes:summary.notes,hostDependent:summary.hostDependent};
if(reportPath){mkdirSync(dirname(resolve(reportPath)),{recursive:true});writeFileSync(reportPath,`${JSON.stringify(report,null,2)}\n`);}
console.log(`${browser.product}: ${summary.runs} runs, ${summary.measurements} measurements, ${report.failures.length} failures.`);
for(const [check,count] of Object.entries(summary.byCheck))console.log(`  ${check}: ${count.runs} runs, ${count.failures} failures`);
for(const failure of report.failures.slice(0,60))console.log(`FAIL [${failure.check}] ${failure.fixture??""} ${failure.view??""} ${failure.theme??""}: ${failure.text}`);
if(report.failures.length>60)console.log(`… and ${report.failures.length-60} more (see the report).`);
for(const note of summary.notes)console.log(`NOTE ${note}`);
process.exit(report.failures.length?1:0);
