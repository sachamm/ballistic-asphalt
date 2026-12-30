// SPDX-License-Identifier: GPL-3.0-only
// Renders the system's window templates with ordered manifest stylesheets in a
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
// This measures the system's own templates and stylesheet. It is not a live
// Foundry check, a screen-reader check or a human check.
import {mkdirSync,writeFileSync} from "node:fs";
import {dirname,join,resolve} from "node:path";
import {launch} from "./rendered-sheet/cdp.mjs";
import {WINDOWS,builderSession} from "./rendered-sheet/window-fixtures.mjs";
import {TEXT_SPACING_PROBE,sheetPages} from "./rendered-sheet/page.mjs";
import {evaluateRun,summarize,walkStops} from "./rendered-sheet/verdicts.mjs";

const argument=name=>{const index=process.argv.indexOf(`--${name}`);return index<0?null:process.argv[index+1];};
const handlebarsDir=argument("handlebars"),reportPath=argument("report"),shots=argument("screenshots");
const pseudoLocale=process.argv.includes("--pseudo-locale");
if(!handlebarsDir){console.error("Pass --handlebars <dir with node_modules/handlebars>. See docs/rendered-sheet-verification.md.");process.exit(2);}
const [,part,parts]=(/^(\d+)\/(\d+)$/.exec(process.argv.includes("--part")?argument("part")??"":"1/1")??[]).map(Number);
if(!(part>=1&&part<=parts)){console.error("--part is <i>/<n>, such as 2/4.");process.exit(2);}
const {pageScript,tabScript,render,stylesheets}=sheetPages(handlebarsDir,{pseudoLocale});
const VIEWS={
  "1280 × 720 at 100%":{width:1280,height:720,scale:1},
  "1280 × 720 at 200% zoom (640 × 360 CSS px)":{width:640,height:360,scale:2},
  "1280 × 1024 at 400% zoom (320 × 256 CSS px)":{width:320,height:256,scale:4},
  "320 × 480 at 100%":{width:320,height:480,scale:1},
  "1280 × 720 with text at 200%":{width:1280,height:720,scale:1,rootFont:"200%"},
  "1280 × 720 with WCAG 1.4.12 text spacing":{width:1280,height:720,scale:1,textSpacing:true},
  "320 × 480 with WCAG 1.4.12 text spacing":{width:320,height:480,scale:1,textSpacing:true}
};

const browser=await launch();
const runs=[];
try{
  await browser.send("Emulation.setFocusEmulationEnabled",{enabled:true});
  const open=async(fixture,{theme,view,forced=false,details=true})=>{
    await browser.send("Emulation.setDeviceMetricsOverride",{width:view.width,height:view.height,deviceScaleFactor:view.scale,mobile:false});
    await browser.send("Emulation.setEmulatedMedia",{features:[{name:"forced-colors",value:forced?"active":"none"},{name:"prefers-color-scheme",value:theme}]});
    await browser.load(render(fixture,{theme,viewportPx:view.width,rootFont:view.rootFont,textSpacing:Boolean(view.textSpacing),pseudoLocale}));
    await browser.evaluate(`(()=>{${pageScript}\n})();true`);
    if(details)await browser.evaluate("baOpenDetails()");
    await browser.evaluate("baFitTray()");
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
  for(const fixture of Object.keys(WINDOWS).filter((_,index)=>index%parts===part-1)) {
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
  await open("driver hub: health in an encounter",{theme:"dark",view:VIEWS["1280 × 720 at 100%"],details:false});
  const keys=await (async()=>{
    await browser.evaluate(`(()=>{window.baClicks=0;const summary=[...document.querySelectorAll("details:not([open]) > summary")].find(entry=>entry.checkVisibility());summary.focus();const button=document.querySelector('button[data-action="openTacticalBar"]');button.addEventListener("click",event=>{event.preventDefault();window.baClicks++;});return true;})()`);
    const read=()=>browser.evaluate("document.activeElement.parentElement.open");
    const states=[await read()];await browser.key("Enter");states.push(await read());await browser.key(" ");states.push(await read());
    await browser.evaluate(`document.querySelector('button[data-action="openTacticalBar"]').focus();true`);
    await browser.key("Enter");await browser.key(" ");
    return {summary:states,buttonClicks:await browser.evaluate("window.baClicks")};
  })();
  runs.push({check:"native-keys",...keys});
  // The Vehicle Blueprint's Builder by keyboard alone, over a real draft and the real construction rules. The page
  // reports what the sheet's handlers would be given, and is drawn again from the draft, as the sheet does.
  const session=builderSession(),wide={theme:"dark",view:VIEWS["1280 × 720 at 100%"]};
  const draw=async(focus="heading")=>{
    await open(session.page(),wide);
    await browser.evaluate(`(()=>{const root=document.querySelector("[data-audit-root]");window.baSent=[];
      root.addEventListener("change",({target})=>window.baSent.push({key:target.dataset.design,value:target.valueAsNumber,checked:target.checked}));
      root.addEventListener("click",event=>{const button=event.target.closest("[data-action]");if(button)window.baSent.push({...button.dataset});});
      window.baField=key=>document.getElementById(${JSON.stringify(session.sheetId+"-")}+key);
      baField(${JSON.stringify(focus)}).focus();return true;})()`);
  };
  const sent=async()=>{const events=await browser.evaluate("window.baSent.splice(0)");if(events.length!==1)throw new Error(`One key press sent ${JSON.stringify(events)}.`);return events[0];};
  const type=async text=>{await browser.evaluate("document.activeElement.select();true");await browser.send("Input.insertText",{text});const focus=await browser.evaluate('document.activeElement.dataset.design??""');await browser.key("Tab");const change=await sent();session.change(change);return {focus,value:change.value};};
  // Enter on the focused step or problem button, then the step it names, with the focus the sheet would give.
  const follow=async()=>{await browser.key("Enter");const {action,step,focus}=await sent();if(action!=="builderStep")throw new Error(`Enter pressed ${action}.`);session.go(Number(step));await draw(focus);};
  const toStep=async step=>{await browser.evaluate(`baField("step-${step}").focus();true`);await follow();};
  const problems=()=>browser.evaluate(`({problems:[...document.querySelectorAll("[data-action=builderStep][data-focus]")].map(button=>button.textContent),canSave:!document.querySelector("[data-action=saveBuild]").disabled})`);
  await draw("budget");
  const typed=await type("5");
  await draw();await toStep(6);
  const listed=await problems();
  await browser.evaluate('document.querySelector("[data-action=builderStep][data-focus]")?.focus();true');await follow();
  const followed=await browser.evaluate('({focus:document.activeElement.dataset.design??"",value:document.activeElement.value??""})');
  await shot("builder by keyboard");
  await type("90000");
  await draw();await toStep(6);
  const corrected=await problems();
  await toStep(2);
  await browser.evaluate('baField("radial").focus();true');await browser.key(" ");
  const box=await sent();session.change(box);await draw("radial");
  runs.push({check:"builder",typed,listed,followed,corrected,checked:{sent:box.checked,shown:await browser.evaluate('baField("radial").checked')}});
  // The Equipment Catalogue's tabs, with the key handling every tabbed window shares.
  const tabs=async fixture=>{
    await open(fixture,wide);
    await browser.evaluate(`(()=>{${tabScript}
      const tabs=[...document.querySelectorAll('[role="tab"]')];window.baChosen=[];window.baTabs=tabs;
      for(const tab of tabs){tab.addEventListener("keydown",event=>{if(["ArrowLeft","ArrowRight","ArrowUp","ArrowDown","Home","End"].includes(event.key))navigateTabs(event,tab);});tab.addEventListener("click",()=>window.baChosen.push(tabs.indexOf(tab)));}
      window.baTab=index=>{tabs.at(index).focus();return true;};return true;})()`);
    await browser.evaluate("baTab(0)");
  };
  const press=async key=>{await browser.key(key);return browser.evaluate("window.baTabs.indexOf(document.activeElement)");};
  await tabs("equipment catalogue");
  const focus=[await press("ArrowRight"),await press("End"),await press("Home")];
  await browser.key("Enter");await browser.evaluate("baTab(-1)");focus.push(await press("ArrowRight"));
  const tabKeys={count:await browser.evaluate("window.baTabs.length"),focus,stops:await browser.evaluate("window.baTabs.filter(tab=>tab.tabIndex===0).length"),chosen:await browser.evaluate("window.baChosen")};
  await tabs("equipment catalogue: a stopped install, narrow");
  runs.push({check:"tab-keys",...tabKeys,stacked:[await press("ArrowRight"),await press("ArrowDown")]});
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
