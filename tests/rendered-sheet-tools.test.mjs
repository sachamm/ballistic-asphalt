// SPDX-License-Identifier: GPL-3.0-only
// The rendered-sheet check's own arithmetic and pass/fail rules, and the
// source-level guard that every sheet command stays keyboard-operable. The
// browser run itself is a local check (scripts/check-rendered-sheet.mjs).
import {test} from "node:test";
import assert from "node:assert/strict";
import {mkdirSync,mkdtempSync,readFileSync,readdirSync,rmSync,writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {pointerListeners} from "../scripts/sheet-listeners.mjs";
import {parseColor,composite,luminance,contrast,ratioOf,partnerRange,grayAt,hex} from "../scripts/rendered-sheet/color.mjs";
import {evaluateRun,summarize,walkStops,NEED} from "../scripts/rendered-sheet/verdicts.mjs";
import {findBrowser,keyEventBase,launch} from "../scripts/rendered-sheet/cdp.mjs";
import {DRIVER_CONTEXTS} from "../scripts/rendered-sheet/fixtures.mjs";
import {WINDOWS,builderSession} from "../scripts/rendered-sheet/window-fixtures.mjs";
import {PSEUDO_EXPANSION,pseudoLocalize,pseudoLocalizeWord} from "../scripts/rendered-sheet/pseudo-locale.mjs";
import {HOSTS,TEXT_SPACING_CSS,TEXT_SPACING_PROBE,assembleParts,buildPageHtml,formatLocalized,sheetPages} from "../scripts/rendered-sheet/page.mjs";

const walkHbs=(directory,prefix="")=>readdirSync(directory,{withFileTypes:true}).flatMap(entry=>entry.isDirectory()?walkHbs(new URL(`${entry.name}/`,directory),`${prefix}${entry.name}/`):entry.name.endsWith(".hbs")?[`${prefix}${entry.name}`]:[]);

const rgb=text=>parseColor(text);
const near=(actual,expected,tolerance=0.005)=>assert.ok(Math.abs(actual-expected)<=tolerance,`${actual} is not within ${tolerance} of ${expected}`);

test("computed color strings parse, and anything else is refused",()=>{
  assert.deepEqual(rgb("rgb(32, 41, 54)"),{r:32,g:41,b:54,a:1});
  assert.deepEqual(rgb("rgba(250, 242, 222, 0.5)"),{r:250,g:242,b:222,a:0.5});
  assert.deepEqual(rgb("rgb(0 0 0 / 25%)"),{r:0,g:0,b:0,a:0.25});
  assert.deepEqual(rgb("color(srgb 1 0 0.5 / 0.2)"),{r:255,g:0,b:127.5,a:0.2});
  for(const text of ["","transparent","#202936","hsl(0 0% 0%)",undefined])assert.equal(rgb(text),null);
});

test("contrast follows the WCAG formula at its fixed points",()=>{
  const black=rgb("rgb(0,0,0)"),white=rgb("rgb(255,255,255)");
  assert.equal(luminance(black),0);near(luminance(white),1,1e-9);
  near(contrast(black,white),21,1e-9);near(contrast(white,black),21,1e-9);assert.equal(contrast(white,white),1);
  // #767676 on white is the well-known 4.54:1 boundary gray.
  near(contrast(rgb("rgb(118,118,118)"),white),4.54);
  // The stylesheet's documented pairs.
  near(contrast(rgb("rgb(255,180,168)"),rgb("rgb(32,41,54)")),8.62);
  near(contrast(rgb("rgb(160,42,33)"),rgb("rgb(250,242,222)")),6.61);
  assert.equal(ratioOf(0.2,0.2),1);
});

test("a translucent layer is mixed over what is behind it",()=>{
  assert.deepEqual(composite({r:255,g:255,b:255,a:0.5},{r:0,g:0,b:0,a:1}),{r:127.5,g:127.5,b:127.5,a:1});
  assert.deepEqual(composite({r:10,g:20,b:30,a:1},{r:200,g:200,b:200,a:1}),{r:10,g:20,b:30,a:1});
  assert.equal(hex({r:127.5,g:0,b:255}),"#8000ff");
});

test("a reported host bound is always on the passing side",()=>{
  for(const [text,need] of [["rgb(226,103,85)",4.5],["rgb(160,42,33)",4.5],["rgb(240,172,82)",3]]) {
    const color=rgb(text),range=partnerRange(color,need);
    for(const [bound,direction] of [[range.darkerThan,"darker"],[range.lighterThan,"lighter"]]) {
      if(bound===null)continue;
      const gray=grayAt(bound,direction),level=parseInt(gray.slice(1,3),16),partner={r:level,g:level,b:level};
      assert.ok(contrast(color,partner)>=need,`${text} on ${gray} reaches ${need}:1`);
      const next=level+(direction==="darker"?1:-1);
      if(next>=0&&next<=255)assert.ok(contrast(color,{r:next,g:next,b:next})<need,`${gray} is the last passing gray`);
    }
  }
  // A mid-gray cannot reach 4.5:1 against anything lighter or 7:1 against anything darker.
  assert.equal(partnerRange(rgb("rgb(200,200,200)"),4.5).lighterThan,null);
  assert.equal(partnerRange(rgb("rgb(60,60,60)"),7).darkerThan,null);
  assert.equal(grayAt(-1,"darker"),null);assert.equal(grayAt(2,"lighter"),null);
});

const sample=(overrides={})=>({element:"p",text:"#ffffff",behind:"#000000",ratio:21,need:4.5,disabled:false,image:false,kind:"owned",...overrides});
const edge=(overrides={})=>({element:"button",disabled:false,style:"solid",width:1,edge:"#f0ac52",fill:"#202936",opaque:true,ratio:7,...overrides});
const box=(overrides={})=>({element:"input",checked:true,disabled:false,size:20,opaque:true,markShown:true,edge:7,mark:12,...overrides});
const failuresOf=run=>evaluateRun(run).failures;

test("contrast verdicts: owned text, edges and check marks must reach their ratios",()=>{
  const clean={check:"contrast",samples:[sample(),sample({kind:"host",ratio:1})],edges:[edge(),edge({disabled:true,style:"dashed"})],checkboxes:[box(),box({checked:false,markShown:false})]};
  assert.deepEqual(failuresOf(clean),[]);
  const bad=failuresOf({check:"contrast",
    samples:[sample({ratio:4.49}),sample({ratio:2.9,need:3}),sample({ratio:4,disabled:true}),sample({image:true})],
    edges:[edge({ratio:2.99}),edge({opaque:false}),edge({disabled:true,style:"solid"}),edge({style:"none",width:0}),edge({width:0})],
    checkboxes:[box({size:19}),box({edge:2.5}),box({markShown:false}),box({mark:2}),box({checked:false,markShown:true}),box({opaque:false})]});
  assert.equal(bad.length,15);assert.match(bad[7],/button has no edge \(0px none\)$/);assert.match(bad[8],/button has no edge \(0px solid\)$/);assert.match(bad.at(-1),/not opaque/);
  assert.match(bad[0],/4\.49:1, below 4\.5:1$/);assert.match(bad[2],/\(disabled\)$/);assert.match(bad[3],/background image/);
  assert.match(bad[4],/below 3:1/);assert.match(bad[5],/not opaque/);assert.match(bad[6],/no dashed edge/);
});

test("a pair that depends on the host is reported with its bound, never passed or failed",()=>{
  const mixed=sample({kind:"mixed",ratio:3.1,fixed:"#e26755",fixedSide:"text",hostMustBe:{darkerThan:"#262626",lighterThan:null}});
  const result=evaluateRun({check:"contrast",theme:"dark",samples:[mixed,{...mixed,ratio:5}],edges:[],checkboxes:[]});
  assert.deepEqual(result.failures,[]);assert.equal(result.hostDependent.length,2);
  const summary=summarize([{...result,run:{check:"contrast",theme:"dark"}}]);
  assert.deepEqual(summary.hostDependent.map(pair=>[pair.count,pair.standInRatios,pair.standInPasses]),[[2,"3.1 to 5",false]]);
  assert.match(summary.notes[0],/^dark theme: system text #e26755 \(2 samples.*only if Foundry's surface is #262626 or darker\./);
});

const forced=(overrides={})=>({active:true,optedOut:[],edgeless:[],disabledPlain:[],disabledSame:false,invalid:[{element:"select",style:"double",width:3}],errors:[{element:"p.ba-danger",edge:3,style:"solid"}],banner:{style:"solid",width:1},shadows:[],buttons:4,...overrides});
test("forced-colors verdicts: each state must keep a non-color cue",()=>{
  const run=overrides=>({check:"forced-colors",forced:forced(overrides),samples:[sample()],checkboxes:[box()]});
  assert.deepEqual(failuresOf(run()),[]);
  assert.deepEqual(failuresOf(run({active:false})),["forced-colors mode was not active in the page"]);
  for(const [overrides,pattern] of [
    [{optedOut:["p"]},/opts out/],[{edgeless:["button"]},/no visible edge/],[{disabledPlain:["button"]},/no dashed edge/],[{disabledSame:true},/share one text color/],
    [{invalid:[{element:"select",style:"solid",width:3}]},/not 3px double/],[{invalid:[{element:"select",style:"double",width:1}]},/not 3px double/],
    [{errors:[{element:"p",edge:0,style:"none"}]},/not 3px solid/],[{banner:{style:"none",width:0}},/no frame/],[{shadows:["button"]},/box-shadow/]
  ]){const found=failuresOf(run(overrides));assert.equal(found.length,1);assert.match(found[0],pattern);}
  assert.equal(failuresOf({...run(),samples:[sample({ratio:4})]}).length,1);
  assert.deepEqual(failuresOf({...run(),samples:[sample({ratio:2,disabled:true})]}),[],"system GrayText is the platform's choice");
  assert.equal(failuresOf({...run(),checkboxes:[box({markShown:false})]}).length,1);
});

const layout=(overrides={})=>({viewport:{width:320,height:256},pageScroll:{width:320,height:256},window:{left:8,right:312,top:8,bottom:248},contentScrolls:true,contentFits:false,titleVisible:true,outside:[],sideways:[],clipped:[],small:[],...overrides});
test("layout verdicts: no sideways scrolling, nothing outside the viewport, no small target",()=>{
  assert.deepEqual(failuresOf({check:"layout",layout:layout()}),[]);
  assert.deepEqual(failuresOf({check:"layout",layout:layout({contentScrolls:false,contentFits:true})}),[]);
  for(const [overrides,pattern] of [
    [{pageScroll:{width:321,height:256}},/page scrolls sideways/],[{window:{left:8,right:330,top:8,bottom:248}},/window spans/],[{window:{left:8,right:312,top:8,bottom:260}},/below the 256px viewport/],
    [{titleVisible:false},/title bar/],[{contentScrolls:false},/cut off/],[{outside:[{element:"select",left:39,right:445}]},/outside the 320px viewport/],
    [{sideways:[{element:"section",scroll:436,client:287,from:["select"]}]},/scrolls sideways \(436px in 287px\), from select$/],
    [{clipped:[{element:"p",scroll:300,client:200}]},/clipped/],[{small:[{element:"summary",width:231,height:23.9}]},/231 × 23\.9px, below 24px/]
  ]){const found=failuresOf({check:"layout",layout:layout(overrides)});assert.equal(found.length,1,JSON.stringify(found));assert.match(found[0],pattern);}
});

const stop=(index,overrides={})=>({index,element:`control ${index}`,outline:{style:"solid",width:3,offset:3,color:"#faf2de"},band:"#202936",bands:13.14,behind:"#1c1f26",ring:14.78,inView:true,caretOnly:false,obscured:false,obscuredBy:null,oversize:false,ringClear:{top:40,bottom:40,left:16,right:16,reach:6},...overrides});
test("keyboard verdicts: every control in document order, both ways, with a visible unclipped ring",()=>{
  const walk=(forward,backward=[stop(2),stop(1),stop(0)])=>({check:"keyboard",expected:["a","b","c"],forward,backward});
  assert.deepEqual(failuresOf(walk([stop(0),stop(1),stop(2)])),[]);
  assert.match(failuresOf(walk([stop(0),stop(2)]))[0],/^Tab skips 1 of 3 controls, first: b$/);
  assert.match(failuresOf(walk([stop(1),stop(0),stop(2)]))[0],/^Tab order differs/);
  assert.match(failuresOf(walk([stop(0),stop(1),stop(2)],[stop(2),stop(0),stop(1)]))[0],/Shift\+Tab/);
  assert.match(failuresOf(walk([stop(0),stop(1),stop(2)],[stop(2),stop(0)]))[0],/^Shift\+Tab skips 1 of 3 controls, first: b$/);
  assert.match(failuresOf(walk([stop(0,{outline:{style:"none",width:0,offset:0,color:null}}),stop(1),stop(2)]))[0],/focus outline is 0px none/);
  assert.match(failuresOf(walk([stop(0,{bands:null,ring:1.4}),stop(1),stop(2)]))[0],/no contrasting second band/);
  assert.deepEqual(failuresOf(walk([stop(0,{bands:null,ring:3}),stop(1),stop(2)])),[],"one band that reaches 3:1 is enough");
  assert.match(failuresOf(walk([stop(0,{inView:false}),stop(1),stop(2)]))[0],/not scrolled into view/);
  assert.match(failuresOf(walk([stop(0,{obscured:true,obscuredBy:"div.sticky"}),stop(1),stop(2)]))[0],/obscured by div\.sticky/);
  assert.match(failuresOf(walk([stop(0,{ringClear:{top:40,bottom:40,left:16,right:2,reach:6}}),stop(1),stop(2)]))[0],/clipped at the right \(2px of 6px\)/);
  // A control larger than the visible area cannot show its whole ring, but must still be in view.
  assert.deepEqual(failuresOf(walk([stop(0,{oversize:true,ringClear:{top:-300,bottom:-200,left:16,right:16,reach:6}}),stop(1),stop(2)])),[]);
  assert.match(failuresOf(walk([stop(0,{oversize:true,inView:false}),stop(1),stop(2)]))[0],/not scrolled into view/);
  // A multi-line field shown to its caret line is noted, not failed.
  const caret=evaluateRun(walk([stop(0),stop(1),stop(2,{caretOnly:true,ringClear:{top:600,bottom:-64,left:16,right:16,reach:6}})]));
  assert.deepEqual([caret.failures,caret.caretOnly],[[],["control 2"]]);
  assert.match(summarize([{...caret,run:{check:"keyboard"}}]).notes[0],/^1 Tab stops on a multi-line field \(control 2\)/);
  // In forced colors one system-colored outline is the whole indicator.
  assert.deepEqual(failuresOf({...walk([stop(0,{bands:null,ring:1}),stop(1),stop(2)],[stop(2),stop(1),stop(0,{bands:null,ring:1})]),check:"forced-focus"}),[]);
});

test("bidirectional keyboard verdicts catch reverse-only failures in both normal and forced-colors runs",()=>{
  const cleanForward=[stop(0),stop(1),stop(2)];
  const reverseRun=(check,backward)=>failuresOf({check,expected:["a","b","c"],forward:cleanForward,backward});
  // Reverse-only failures in normal mode.
  assert.match(reverseRun("keyboard",[stop(2),stop(1,{outline:{style:"none",width:0,offset:0,color:null}}),stop(0)])[0],/^Shift\+Tab control 1: focus outline is 0px none$/);
  assert.match(reverseRun("keyboard",[stop(2),stop(1,{bands:null,ring:1.5}),stop(0)])[0],/^Shift\+Tab control 1: focus ring .* no contrasting second band$/);
  assert.match(reverseRun("keyboard",[stop(2),stop(1,{inView:false}),stop(0)])[0],/^Shift\+Tab control 1: is not scrolled into view when focused$/);
  assert.match(reverseRun("keyboard",[stop(2),stop(1,{obscured:true,obscuredBy:"header.bar"}),stop(0)])[0],/^Shift\+Tab control 1: focus target is obscured by header\.bar$/);
  assert.match(reverseRun("keyboard",[stop(2),stop(1,{ringClear:{top:2,bottom:40,left:16,right:16,reach:6}}),stop(0)])[0],/^Shift\+Tab control 1: focus ring is clipped at the top \(2px of 6px\)$/);
  // Reverse-only failures in forced-colors mode (outline, visibility, obscuration, clipping fail; dual-band contrast does not).
  assert.match(reverseRun("forced-focus",[stop(2),stop(1,{outline:{style:"none",width:0,offset:0,color:null}}),stop(0)])[0],/^Shift\+Tab control 1: focus outline is 0px none$/);
  assert.match(reverseRun("forced-focus",[stop(2),stop(1,{inView:false}),stop(0)])[0],/^Shift\+Tab control 1: is not scrolled into view when focused$/);
  assert.match(reverseRun("forced-focus",[stop(2),stop(1,{obscured:true,obscuredBy:"header.bar"}),stop(0)])[0],/^Shift\+Tab control 1: focus target is obscured by header\.bar$/);
  assert.match(reverseRun("forced-focus",[stop(2),stop(1,{ringClear:{top:40,bottom:1,left:16,right:16,reach:6}}),stop(0)])[0],/^Shift\+Tab control 1: focus ring is clipped at the bottom \(1px of 6px\)$/);
  assert.deepEqual(reverseRun("forced-focus",[stop(2),stop(1,{bands:null,ring:1}),stop(0)]),[]);
  // A reverse-only host-owned stop is checked for order without judging its focus ring.
  const hostReverse=evaluateRun({check:"keyboard",expected:["a","b","c"],forward:cleanForward,backward:[stop(2),stop(1),stop(0,{outline:{style:"auto",width:1,offset:0,color:"#101010"},hostOwned:true,element:"section.window-content"})]});
  assert.deepEqual(hostReverse.failures,[]);
  assert.deepEqual(hostReverse.hostStops,["section.window-content"]);
});

test("CDP key event payload sends physical Space with key ' ', code 'Space' and windowsVirtualKeyCode 32",()=>{
  assert.deepEqual(keyEventBase(" "),{key:" ",code:"Space",windowsVirtualKeyCode:32,modifiers:0});
  assert.deepEqual(keyEventBase(" ",{shift:true}),{key:" ",code:"Space",windowsVirtualKeyCode:32,modifiers:8});
  assert.deepEqual(keyEventBase("Tab"),{key:"Tab",code:"Tab",windowsVirtualKeyCode:9,modifiers:0});
  assert.deepEqual(keyEventBase("Tab",{shift:true}),{key:"Tab",code:"Tab",windowsVirtualKeyCode:9,modifiers:8});
  assert.deepEqual(keyEventBase("Enter"),{key:"Enter",code:"Enter",windowsVirtualKeyCode:13,modifiers:0});
  assert.deepEqual(keyEventBase("Escape"),{key:"Escape",code:"Escape",windowsVirtualKeyCode:27,modifiers:0});
  for(const [key,code] of [["ArrowDown",40],["ArrowRight",39],["Home",36],["End",35]])assert.deepEqual(keyEventBase(key),{key,code:key,windowsVirtualKeyCode:code,modifiers:0});
});

test("native key verdicts and totals",()=>{
  assert.deepEqual(failuresOf({check:"native-keys",summary:[false,true,false],buttonClicks:2}),[]);
  assert.equal(failuresOf({check:"native-keys",summary:[false,false,false],buttonClicks:1}).length,2);
  const builder={typed:{focus:"budget",value:5},listed:{problems:["Budget exceeded."],canSave:false},followed:{focus:"budget",value:"5"},corrected:{problems:[],canSave:true},checked:{sent:true,shown:true}};
  assert.deepEqual(failuresOf({check:"builder",...builder}),[]);
  assert.equal(failuresOf({check:"builder",typed:{focus:"",value:null},listed:builder.corrected,followed:{focus:"",value:""},corrected:builder.listed,checked:{sent:true,shown:false}}).length,6);
  const tabKeys={count:5,focus:[1,4,0,0],stops:1,chosen:[0],stacked:[0,1]};
  assert.deepEqual(failuresOf({check:"tab-keys",...tabKeys}),[]);
  assert.equal(failuresOf({check:"tab-keys",count:1,focus:[0,0,0,0],stops:5,chosen:[0,1],stacked:[1,1]}).length,5);
  assert.throws(()=>evaluateRun({check:"other"}),/Unknown check/);
  const results=[{check:"layout",layout:layout()},{check:"layout",layout:layout({titleVisible:false})}].map(run=>({...evaluateRun(run),run}));
  const summary=summarize(results);
  assert.deepEqual(summary.byCheck,{layout:{runs:2,failures:1}});assert.equal(summary.runs,2);assert.deepEqual(summary.notes,[]);
  assert.deepEqual([NEED.target,NEED.edge,NEED.forcedText],[24,3,4.5]);
});

test("the synthetic Driver contexts are plain data with unique ids and no saved or real names",()=>{
  for(const [label,build] of Object.entries(DRIVER_CONTEXTS)) {
    const context=build(),text=JSON.stringify(context);
    assert.deepEqual(JSON.parse(text),context,`${label} is plain JSON`);
    const ids=[...text.matchAll(/"(?:\w*[Ii]d|id)":"(fx-[^"]+)"/g)].map(match=>match[1]);
    assert.ok(context.combatActor&&ids.length>5);
    assert.equal(new Set(ids).size,ids.length,`${label}: ids are unique`);
    for(const value of ids)assert.match(value,/^fx-[a-z0-9-]+$/,`${label}: ${value} is a valid id with no space`);
    assert.ok(context.name.startsWith("Synthetic"));
  }
  assert.equal(DRIVER_CONTEXTS["character between encounters (GM)"]().phaseStatus,null);
});

// The keyboard check works this draft through the page; here the same steps run without a browser.
test("the Builder session draws the real draft, its problems and the control that answers each",()=>{
  const session=builderSession(),view=()=>session.page().context().view;
  assert.deepEqual(view().fields.map(field=>field.key),["body","budget"]);
  session.go(6);assert.deepEqual([view().problems,view().canSave],[[],true]);
  assert.throws(()=>session.change({key:"budget",value:5}),/no open number/,"a field of another step is refused");
  session.go(1);session.change({key:"budget",value:5});session.go(6);
  assert.deepEqual(view().problems,[{message:"Budget exceeded.",step:1,target:"budget"}]);assert.equal(view().canSave,false);
  session.go(2);session.change({key:"radial",checked:true});
  assert.equal(view().fields.find(field=>field.key==="radial").checked,true);
  const stopped=name=>WINDOWS[`vehicle blueprint: ${name}`].context().view;
  assert.ok(stopped("a save the GM did not confirm").recovery.finish);assert.ok(stopped("equipment, closed to changes").blocked);
  // The tab-key check runs this module inside the page, where it cannot import another.
  assert.doesNotMatch(readFileSync(new URL("../module/sheets/apg-tabs.mjs",import.meta.url),"utf8"),/^import /m);
});

// Inventory only the reviewed paths. An unrelated keydown handler elsewhere
// must not excuse an additional pointer command on the same sheet.
function assertPointerParity(file, source) {
  const listeners = pointerListeners(source).map(({method, target, event, handler}) =>
    [method, target, event, handler?.startsWith("event=>{") ? "inline" : handler]);
  const expected = [];
  if (file === "sheets/equipment-catalogue.mjs") {
    assert.match(source, /on\("focusin",event=>this\.#preview\(event.target\)\)/);
    expected.push(["on", "", "pointerover", "event=>this.#preview(event.target)"],
      ["on", "", "pointerleave", "()=>{if(!this.#vehicle)this.#hidePreview();}"],
      ["on", "", "dragstart", "event=>this.#startDrag(event)"],
      ["on", "", "dragend", "()=>this.coordinator.endDrag()"]);
    assert.match(source,/this\.coordinator\.addVehicle\(this\.#uuid,request,this\.#shownDraft\)/);
  } else if(file==="sheets/workshop-coordinator.mjs"){
    // The catalogue's destination selector and Add button use the same command as a drop.
    assert.match(source,/return this\.addVehicle\(uuid,vehicleRequest/);
    expected.push(["addEventListener","root","dragover","inline"],["addEventListener","root","drop","inline"]);
  } else if (file === "sheets/participant-drawer.mjs") {
    // Native data-action buttons generate click for keyboard activation too.
    // The context menu listener only suppresses the browser menu.
    assert.match(source, /domScope\.on\(this\.element,"keydown",event=>this\._onDrawerKeydown\(event\)\)/);
    expected.push(["on", "this.element", "click", "handlePointer"],
      ["on", "this.element", "auxclick", "handlePointer"],
      ["on", "this.element", "contextmenu", "inline"]);
  } else if (file === "sheets/tactical-bar-app.mjs") {
    assert.match(source, /bind\("keydown",\s*event => this\._keydown\(event\)\)/);
    expected.push(["bind", "", "click", "pointer"], ["bind", "", "auxclick", "pointer"]);
  } else if (file === "sheets/canvas-gizmo.mjs") {
    // The map's handles only draft a move, and each draft has its control in the Move tray (SC 2.5.7).
    const tray = readFileSync(new URL("../templates/tactical-bar.hbs", import.meta.url), "utf8");
    const app = readFileSync(new URL("../module/sheets/tactical-bar-app.mjs", import.meta.url), "utf8");
    for (const action of ["barSelectMoveSlot", "barSelectSkid", "barChange"]) assert.ok(app.includes('send("' + action + '"'), action);
    assert.match(tray, /<button type="button"[^>]*data-action="barSelectSkid"/);
    assert.match(tray, /data-move-slot=/);
    assert.match(tray, /tray\.move\.inputs\.fields/);
    assert.doesNotMatch(source, /requestAction|\.update\(\{/);
    expected.push(["on", "display", "pointerdown", "event=>this.#begin(display,handle,event)"],
      ["on", "display", "globalpointermove", "event=>this.#move(display,event)"],
      ["on", "display", "pointerup", "event=>this.#end(event)"],
      ["on", "display", "pointerupoutside", "event=>this.#end(event)"],
      ["on", "win", "pointerup", "({pointerId})=>{if(pointerId===this.gesture?.pointerId)this.cancel();}"],
      ["on", "win", "pointercancel", "({pointerId})=>{if(pointerId===this.gesture?.pointerId)this.cancel();}"]);
  }
  assert.deepEqual(listeners, expected, file + ": unreviewed pointer listener or missing keyboard pair");
}

test("pointer guard catches direct, scoped and wrapped pointer-only commands",()=>{
  for (const source of [
    'addEventListener("click", select)',
    'tile.addEventListener("click", select)',
    "this.domScope.on(tile, 'click', select)",
    'bind(\n  "click", select)'
  ]) assert.throws(() => assertPointerParity("sheets/example.mjs", source), /unreviewed pointer listener/);
});

// Keyboard and pointer reach the same commands because every command is a
// native button and the system adds no pointer-only path of its own.
test("every command control is a native button, and no listener is pointer-only",()=>{
  const templates=walkHbs(new URL("../templates/",import.meta.url));
  assert.ok(templates.includes("vehicle-blueprint-edit.hbs"));
  let actions=0;
  for(const name of templates) {
    const source=readFileSync(new URL(`../templates/${name}`,import.meta.url),"utf8");
    for(const [tag] of source.matchAll(/<[a-z0-9]+\b[^<>]*\bdata-action=[^<>]*>/g)){actions++;assert.match(tag,/^<button\b[^<>]*\stype="button"[\s>]/,`${name}: ${tag.slice(0,80)}`);}
    assert.doesNotMatch(source,/tabindex="[1-9]/,`${name}: no positive tabindex reorders focus`);
    assert.doesNotMatch(source,/\son(click|mouse\w+|pointer\w+|dbl\w+|drag\w*)=/,`${name}: no inline pointer handler`);
    assert.doesNotMatch(source,/\saccesskey=/,`${name}: no access key that could clash with assistive technology`);
  }
  assert.ok(actions>=160,`${actions} command controls checked`);
  const walk=directory=>readdirSync(directory,{withFileTypes:true}).flatMap(entry=>entry.isDirectory()?walk(new URL(`${entry.name}/`,directory)):entry.name.endsWith(".mjs")?[new URL(entry.name,directory)]:[]);
  const files=[...walk(new URL("../module/",import.meta.url)),new URL("../ballistic-asphalt.mjs",import.meta.url)];
  for (const file of files) {
    const source = readFileSync(file, "utf8");
    assertPointerParity(file.pathname.split("/module/").at(-1), source);
    assert.doesNotMatch(source,/canvas\.(stage|app\.stage)\.on\(|_onClickLeft|_onDragLeft/,`${file.pathname}: no canvas pointer workflow`);
  }
});

// A browser may let focus leave the page after the last control or cycle back to
// the first. Either way the walk ends with each control listed once.
test("a Tab walk ends when focus leaves the page or wraps to its first stop",async()=>{
  const feed=indices=>{let at=0;return async()=>indices[at++]===undefined?null:{index:indices[at-1]};};
  assert.deepEqual((await walkStops(feed([0,1,2]),8)).map(stop=>stop.index),[0,1,2]);
  assert.deepEqual((await walkStops(feed([2,1,0,2,1,0,2,1]),8)).map(stop=>stop.index),[2,1,0]);
  assert.deepEqual((await walkStops(feed([0,0]),8)).map(stop=>stop.index),[0]);
  // A walk that never ends is cut off at the limit, so the comparison still fails it.
  assert.equal((await walkStops(feed([0,1,2,3,4,5,6,7,8,9]),4)).length,4);
});

// Item sheets, the tool windows and chat cards (window-fixtures.mjs).
test("the other windows' fixtures name real templates, hold plain data and copy the chat markup the system posts",()=>{
  const templates=new Set(walkHbs(new URL("../templates/",import.meta.url)));
  assert.ok(Object.keys(WINDOWS).length>=8);
  const windowTemplates=entry=>[entry.template,...(entry.parts??[]).map(part=>typeof part==="string"?part:part.template)].filter(Boolean);
  // Every template a window uses is rendered by at least one fixture. The legacy sheet's has none, and is to be deleted (#978).
  assert.deepEqual([...new Set(Object.values(WINDOWS).flatMap(windowTemplates))].sort(),[...templates].filter(name=>name!=="record-sheet.hbs").sort());
  for(const [label,entry] of Object.entries(WINDOWS)) {
    assert.equal(typeof entry.classes,"string",label);assert.ok(entry.width>=280,label);
    if(entry.html){assert.equal(entry.template,undefined,label);continue;}
    for(const file of windowTemplates(entry))assert.ok(templates.has(file),`${label}: ${file}`);
    const context=entry.context(),text=JSON.stringify(context);
    assert.deepEqual(JSON.parse(text),context,`${label} is plain JSON`);
    const ids=[...text.matchAll(/"(fw-[^"]+)"/g)].map(match=>match[1]);
    assert.equal(new Set(ids).size,ids.length,`${label}: ids are unique`);
    for(const value of ids)assert.match(value,/^fw-[A-Za-z0-9-]+$/,`${label}: ${value}`);
  }
  // The chat fixture is built by the services' own card builder (chat-cards.mjs), so a change to a card's shape shows up here. The services write no card markup of their own.
  const chat=WINDOWS["chat cards"].html(),article=(variant,category)=>`<article class="ballistic-asphalt ba-result ba-card ba-card--${variant}"><h3><span class="ba-card__kicker">Ballistic Asphalt</span> · ${category}</h3><p class="ba-card__summary">`;
  for(const shape of [article("move","Movement"),article("attack","Attack"),article("phase","Phase"),article("collision","Collision"),article("service","Service"),'<details><summary data-keyboard-focus="true">Details</summary><p>','<footer class="ba-card__timing">Turn 3, phase 2</footer></article>','<div class="ballistic-asphalt ba-card ba-card--error"><p class="ba-error">','<div class="ballistic-asphalt ba-card ba-card--interrupted"><p class="ba-error">','<div class="ballistic-asphalt ba-card ba-card--pending"><p class="ba-command">personalAttack: awaiting GM resolution</p></div>'])assert.ok(chat.includes(shape),`the fixture renders ${shape}`);
  for(const [file,calls] of [["gameplay.mjs",["pendingCard(","resultCard(","refusalCard("]],["stranded-commands.mjs",["refusalCard("]]]) {
    const source=readFileSync(new URL(`../module/services/${file}`,import.meta.url),"utf8");
    for(const call of calls)assert.ok(source.includes(call),`${file} builds its cards with ${call}`);assert.doesNotMatch(source,/class="ba-(?:result|command|error|card)/,`${file} writes no card markup of its own`);
  }
  assert.match(chat,/^<ol class="chat-log" data-audit-root data-host/);
});

test("the terrain form's fixture fills everything its template reads",()=>{
  // A list left out renders empty, and the check then measures a control nobody sees (22 px wide, #15).
  const template=readFileSync(new URL("../templates/terrain-region-config.hbs",import.meta.url),"utf8"),context=WINDOWS["terrain for a region"].context();
  const read=path=>path.split(".").reduce((value,key)=>value?.[key],context);
  const paths=[...new Set(template.match(/\b(?:ids|view\.show|view\.values)\.\w+/g))];assert.ok(paths.length>40);
  assert.deepEqual(paths.filter(path=>path.startsWith("view.show.")?read(path)!==true:read(path)===undefined),[]);
  for(const path of paths.filter(path=>path.endsWith("Options")))assert.ok(read(path).length>1,path);
});

test("a Tab stop on the host's own element is counted and reported, and its ring is not judged",()=>{
  const walk=forward=>({check:"keyboard",expected:["a","b","c"],forward,backward:[...forward].reverse()});
  const browserRing={outline:{style:"auto",width:1,offset:0,color:"#101010"}};
  // On a window the system styles, a 1px browser ring fails as before.
  assert.match(failuresOf(walk([stop(0,browserRing),stop(1),stop(2)]))[0],/focus outline is 1px auto/);
  const hosted=evaluateRun(walk([stop(0,{...browserRing,hostOwned:true,element:"section.window-content"}),stop(1),stop(2)]));
  assert.deepEqual(hosted.failures,[]);assert.deepEqual(hosted.hostStops,["section.window-content"]);
  // It still has to be reached in order.
  assert.match(failuresOf(walk([stop(1),stop(0,{hostOwned:true}),stop(2)]))[0],/Tab order differs/);
  const summary=summarize([{...hosted,run:{check:"keyboard"}}]);
  assert.match(summary.notes.at(-1),/^1 Tab stops were on a stand-in for one of Foundry's own elements \(section\.window-content\)\. Its focus ring is Foundry's and was not judged\.$/);
});

test("keyboard verdicts reject numeric-only or incomplete stop records instead of skipping checks",()=>{
  const cleanForward=[stop(0),stop(1),stop(2)];
  const cleanBackward=[stop(2),stop(1),stop(0)];
  for(const check of ["keyboard","forced-focus"]) {
    const numericReverse=failuresOf({check,expected:["a","b","c"],forward:cleanForward,backward:[2,1,0]});
    assert.deepEqual(numericReverse,["Shift+Tab c: missing focus measurements","Shift+Tab b: missing focus measurements","Shift+Tab a: missing focus measurements"]);
    const incompleteReverse=failuresOf({check,expected:["a","b","c"],forward:cleanForward,backward:[stop(2),{index:1,element:"control 1"},stop(0)]});
    assert.deepEqual(incompleteReverse,["Shift+Tab control 1: missing focus measurements"]);
    const numericForward=failuresOf({check,expected:["a","b","c"],forward:[0,1,2],backward:cleanBackward});
    assert.deepEqual(numericForward,["a: missing focus measurements","b: missing focus measurements","c: missing focus measurements"]);
    const missingRingClear=failuresOf({check,expected:["a","b","c"],forward:cleanForward,backward:[stop(2),stop(1,{ringClear:null}),stop(0)]});
    assert.deepEqual(missingRingClear,["Shift+Tab control 1: missing focus measurements"]);
  }
});

test("baFocused() distinguishes translucent overlays from opaque and stacked-opaque covers in headless Chrome",{skip:!findBrowser()},async()=>{
  const pageScript=`${readFileSync(new URL("../scripts/rendered-sheet/color.mjs",import.meta.url),"utf8").replace(/^export /gm,"")}\n${readFileSync(new URL("../scripts/rendered-sheet/page-audit.js",import.meta.url),"utf8")}`;
  const browser=await launch();
  try{
    await browser.send("Emulation.setFocusEmulationEnabled",{enabled:true});
    await browser.send("Emulation.setDeviceMetricsOverride",{width:640,height:360,deviceScaleFactor:1,mobile:false});
    const measure=async overlayHtml=>{
      const html=`<!doctype html><html lang="en"><head><meta charset="utf-8"><style>
        body{margin:0;background:#101216;color:#faf2de;font:16px/1.4 sans-serif;}
        .wrap{position:relative;padding:24px;}
        button{position:relative;z-index:1;width:160px;height:44px;background:#202936;color:#faf2de;border:1px solid #f0ac52;outline:3px solid #faf2de;outline-offset:3px;box-shadow:0 0 0 6px #202936;}
        .overlay{position:fixed;inset:0;z-index:10;}
        .partial{position:fixed;top:0;left:0;width:48px;height:48px;z-index:10;}
      </style></head><body data-host><div class="wrap" data-audit-root><button type="button" id="target">Fire</button>${overlayHtml}</div></body></html>`;
      await browser.load(html);
      await browser.evaluate(`(()=>{${pageScript}\n})();true`);
      await browser.evaluate("baTabbables();document.getElementById('target').focus();true");
      return browser.evaluate("baFocused()");
    };
    const clear=await measure("");
    assert.equal(clear.obscured,false);assert.equal(clear.obscuredBy,null);
    const whisperScrim=await measure(`<div class="overlay scrim-whisper" style="background:rgba(0,0,0,0.01)"></div>`);
    assert.equal(whisperScrim.obscured,false,"rgba(0,0,0,0.01) wash leaves the focused control visible");
    assert.equal(whisperScrim.obscuredBy,null);
    const halfScrim=await measure(`<div class="overlay scrim-half" style="background:rgba(0,0,0,0.45)"></div>`);
    assert.equal(halfScrim.obscured,false,"translucent 0.45 scrim leaves the focused control visible");
    const dimAncestor=await measure(`<div class="overlay dim-parent" style="opacity:0.2"><div class="overlay solid-child" style="background:#1c1f26"></div></div>`);
    assert.equal(dimAncestor.obscured,false,"opaque child inside opacity:0.2 ancestor is translucent");
    const zeroAncestor=await measure(`<div class="overlay hidden-parent" style="opacity:0"><div class="overlay solid-child" style="background:#1c1f26"></div></div>`);
    assert.equal(zeroAncestor.obscured,false,"opacity:0 ancestor does not obscure focus");
    const partialOpaque=await measure(`<div class="partial corner-bar" style="background:#1c1f26"></div>`);
    assert.equal(partialOpaque.obscured,false,"partial cover does not completely obscure the focused control");
    const solidOpaque=await measure(`<div class="overlay solid-bar" style="background:#1c1f26"></div>`);
    assert.equal(solidOpaque.obscured,true,"opaque overlay completely obscures the focused control");
    assert.equal(solidOpaque.obscuredBy,"div.overlay.solid-bar");
    const nearOpaque=await measure(`<div class="overlay heavy-veil" style="background:rgba(28,31,38,0.92)"></div>`);
    assert.equal(nearOpaque.obscured,true,"0.92 alpha overlay effectively obscures the focused control");
    assert.equal(nearOpaque.obscuredBy,"div.overlay.heavy-veil");
    const stackedTranslucent=await measure(`<div class="overlay layer-a" style="background:rgba(0,0,0,0.6)"></div><div class="overlay layer-b" style="background:rgba(0,0,0,0.7)"></div>`);
    assert.equal(stackedTranslucent.obscured,true,"stacked translucent overlays compositing to 0.88 alpha obscure the control");
    const glassOverSticky=await measure(`<div class="overlay sticky-cover" style="background:#1c1f26"></div><div class="overlay glass-wash" style="background:rgba(0,0,0,0.01)"></div>`);
    assert.equal(glassOverSticky.obscured,true,"translucent layer above an opaque cover still reports the opaque cover");
    assert.equal(glassOverSticky.obscuredBy,"div.overlay.sticky-cover");
  }finally{await browser.close();}
});

test("pseudo-locale expands words by +40% while preserving placeholders, entities and tags with quoted >",()=>{
  assert.equal(PSEUDO_EXPANSION,0.4);
  for(const word of ["a","GM","mph","Fire","Speed","Driving","BALLISTIC"]) {
    const expanded=pseudoLocalizeWord(word);
    assert.ok(expanded.length>=Math.ceil(word.length*1.4),`${word} -> ${expanded} grows by at least 40%`);
  }
  const formatted=pseudoLocalize("{field}: saved value {saved}; your edit {draft}.");
  assert.ok(formatted.includes("{field}")&&formatted.includes("{saved}")&&formatted.includes("{draft}"));
  assert.ok(formatted.length>"{field}: saved value {saved}; your edit {draft}.".length);
  const markup='<button type="button" data-x="a>b" title=\'c>d\'>Fire {weapon} &amp; &#39;run&#39;</button><!-- keep <tag> -->';
  const transformed=pseudoLocalize(markup);
  assert.ok(transformed.startsWith('<button type="button" data-x="a>b" title=\'c>d\'>'),"tag and quoted > attributes stay intact");
  assert.ok(transformed.includes("{weapon}"),"placeholder inside tag content stays intact");
  assert.ok(transformed.includes("&amp;")&&transformed.includes("&#39;"),"HTML entities stay intact");
  assert.ok(transformed.endsWith("</button><!-- keep <tag> -->"),"closing tag and comment stay intact");
  assert.notEqual(transformed,markup,"visible words inside tag content are expanded");
  const withRaw="<style>.a > .b { color: red; }</style><script>const x = 1 > 0;</script><p>Speed < 20 mph</p>";
  const rawOut=pseudoLocalize(withRaw);
  assert.ok(rawOut.startsWith("<style>.a > .b { color: red; }</style><script>const x = 1 > 0;</script><p>"));
  assert.ok(rawOut.includes(" < 20 "),"literal < in plain text is preserved");
  const hbs="{{!-- keep comment --}}{{! don't break apostrophe }}<h2>{{#if ok}}Hello {{name}}{{/if}}</h2>";
  const hbsOut=pseudoLocalize(hbs);
  assert.ok(hbsOut.startsWith("{{!-- keep comment --}}{{! don't break apostrophe }}<h2>{{#if ok}}")&&hbsOut.endsWith(" {{name}}{{/if}}</h2>"),"Handlebars expressions and comments stay intact");
  assert.notEqual(hbsOut,hbs,"template literal text between Handlebars expressions is expanded");
  const attrHbs='<button title="{{localize "Speed > limit"}}">Fire</button>';
  const attrHbsOut=pseudoLocalize(attrHbs);
  assert.ok(attrHbsOut.startsWith('<button title="{{localize "Speed > limit"}}">')&&attrHbsOut.endsWith("</button>"),"Handlebars expression with quotes and > inside attribute stays intact");
  assert.notEqual(attrHbsOut,attrHbs,"button label text after attribute Handlebars expression is expanded");
});

test("localize helper resolves nested keys and interpolates Foundry-style {placeholders}",()=>{
  const strings=JSON.parse(readFileSync(new URL("../lang/en.json",import.meta.url),"utf8"));
  assert.equal(formatLocalized(strings,"BA.Armor.front"),"Front armor");
  assert.equal(formatLocalized(strings,"BA.Drafts.Conflict",{field:"Speed",saved:0,draft:40}),"Speed: saved value 0; your edit 40. Choose which value to keep.");
  assert.equal(formatLocalized(strings,"BA.Drafts.SaveField",{field:"Handling",saved:2}),"Handling: saved value 2; your unsaved edit {draft}.");
  assert.equal(formatLocalized(strings,"BA.Armor",{front:"ignored"}),"BA.Armor");
  assert.equal(formatLocalized(strings,"BA.Missing {n}",{n:3}),"BA.Missing 3");
  const pseudoConflict=formatLocalized(strings,"BA.Drafts.Conflict",{field:"Speed",saved:0,draft:40},{pseudoLocale:true});
  assert.ok(pseudoConflict.startsWith("Speed: ")&&pseudoConflict.includes(" 0;")&&pseudoConflict.includes(" 40."),"pseudo-locale preserves interpolated placeholder values while expanding template prose");
  assert.ok(pseudoConflict.length>"Speed: saved value 0; your edit 40. Choose which value to keep.".length);
});

test("multi-part assembly uses non-data-host part roots and :where() stand-in rules, with optional text spacing and pseudo-locale",()=>{
  const assembled=assembleParts(
    [
      {id:"header",classes:"ba-extra",html:'<header data-class="keep" class="ba-part-head" data-x="1>0">Title {n}</header>'},
      {id:"body",html:"<p>One</p><p>Two</p>"},
      {id:"siblings",html:"<header>A</header><!-- next --><section>B</section><!-- end -->"}
    ],
    part=>part.html
  );
  assert.match(assembled,/^<div class="ba-parts" data-audit-root>/);
  assert.ok(assembled.includes('<header data-class="keep" class="ba-part-head ba-extra" data-x="1>0" data-application-part="header">'));
  assert.ok(assembled.includes('<div data-application-part="body"><p>One</p><p>Two</p></div>'));
  assert.ok(assembled.includes('<div data-application-part="siblings"><header>A</header><!-- next --><section>B</section><!-- end --></div>'),"comment-separated siblings with a trailing comment are preserved intact");
  assert.doesNotMatch(assembled,/data-host/,"part roots are not marked data-host");
  const html=buildPageHtml(assembled,{theme:"dark",textSpacing:true,pseudoLocale:true},{classes:"ballistic-asphalt",form:false,title:"Multi part"},".ba-part-head{background:#202936;}");
  assert.ok(html.includes(":where(.application [data-application-part])"),"stand-in part surface uses :where()");
  assert.ok(html.includes(`<style data-text-spacing>${TEXT_SPACING_CSS}</style>`));
  assert.ok(html.includes('data-x="1>0"')&&html.includes("{n}"),"pseudo-locale preserves quoted > attributes and placeholders");
});

test("WCAG 1.4.12 text-spacing verdicts enforce minimums and vertical clipping",()=>{
  const cleanSpacing={active:true,checked:10,paragraphs:3,lineHeight:[],letterSpacing:[],wordSpacing:[],paragraphSpacing:[],verticalClipped:[]};
  assert.deepEqual(failuresOf({check:"text-spacing",textSpacing:cleanSpacing}),[]);
  assert.deepEqual(failuresOf({check:"layout",layout:layout(),textSpacing:cleanSpacing}),[]);
  assert.deepEqual(failuresOf({check:"text-spacing",textSpacing:{...cleanSpacing,active:false}}),["WCAG 1.4.12 text-spacing overrides were not active in the page"]);
  assert.deepEqual(failuresOf({check:"text-spacing",textSpacing:{...cleanSpacing,checked:0}}),["WCAG 1.4.12 text-spacing probe measured 0 visible text elements"]);
  const bad=failuresOf({check:"layout",layout:layout(),textSpacing:{
    active:true,checked:4,paragraphs:1,
    lineHeight:[{element:"p",ratio:1.2},{element:"p.desc",ratio:"normal"}],
    letterSpacing:[{element:"p",em:0.05}],
    wordSpacing:[{element:"p",em:0.08}],
    paragraphSpacing:[{element:"p",em:1}],
    verticalClipped:[{element:"div.box",scroll:48,client:24}]
  }});
  assert.equal(bad.length,6);
  assert.match(bad[0],/line-height is 1\.2, below 1\.5/);
  assert.match(bad[1],/line-height is normal \(unverified, expected at least 1\.5\)/);
  assert.match(bad[2],/letter-spacing is 0\.05em, below 0\.12em/);
  assert.match(bad[3],/word-spacing is 0\.08em, below 0\.16em/);
  assert.match(bad[4],/paragraph spacing is 1em, below 2em/);
  assert.match(bad[5],/clipped vertically under text spacing \(48px in 24px\)/);
});

test("sheetPages isolates Handlebars localize helper state across renderer instances",()=>{
  const dir=mkdtempSync(join(tmpdir(),"ba-hbs-iso-"));
  try{
    const modDir=join(dir,"node_modules","handlebars");
    mkdirSync(modDir,{recursive:true});
    writeFileSync(join(dir,"package.json"),'{"name":"hbs-stub"}');
    writeFileSync(join(modDir,"package.json"),'{"name":"handlebars","main":"index.js"}');
    writeFileSync(join(modDir,"index.js"),`
      function makeEnv(){
        const helpers=Object.create(null);
        return {
          registerHelper(name,fn){helpers[name]=fn;},
          compile(src){
            return ()=>src.replace(/\\{\\{localize\\s+"([^"]+)"\\}\\}/g,(_,key)=>helpers.localize(key,{hash:{}}));
          }
        };
      }
      const shared=makeEnv();
      shared.create=makeEnv;
      module.exports=shared;
    `);
    const pseudoRenderer=sheetPages(dir,{pseudoLocale:true});
    const plainRenderer=sheetPages(dir,{pseudoLocale:false});
    const spec={classes:"ballistic-asphalt",form:false,title:"Test",template:"item-sheet.hbs",context:()=>({})};
    const pseudoHtml=pseudoRenderer.renderFixture(spec);
    const plainHtml=plainRenderer.renderFixture(spec);
    const pseudoHtmlAgain=pseudoRenderer.renderFixture(spec);
    assert.ok(plainHtml.includes('class="record-name">Name<'),"plain renderer resolves localized label without expansion");
    assert.ok(pseudoHtml.includes(`class="record-name">${pseudoLocalize("Name")}<`),"pseudo-locale renderer expands localized label");
    assert.equal(pseudoHtmlAgain,pseudoHtml,"second renderer does not overwrite first renderer's pseudo-locale localize helper");
  }finally{rmSync(dir,{recursive:true,force:true});}
});

test("multi-part :where() stand-ins let real stylesheet backgrounds win and WCAG 1.4.12 overrides apply in headless Chrome",{skip:!findBrowser()},async()=>{
  const pageScript=`${readFileSync(new URL("../scripts/rendered-sheet/color.mjs",import.meta.url),"utf8").replace(/^export /gm,"")}\n${readFileSync(new URL("../scripts/rendered-sheet/page-audit.js",import.meta.url),"utf8")}`;
  const browser=await launch();
  try{
    await browser.send("Emulation.setDeviceMetricsOverride",{width:640,height:360,deviceScaleFactor:1,mobile:false});
    const partsHtml=assembleParts(
      [
        {id:"styled",html:'<section class="ba-owned-part"><p class="owned-text">Owned surface text</p></section>'},
        {id:"plain",html:'<section class="ba-plain-part"><p class="plain-text">Fallback surface text</p></section>'}
      ],
      part=>part.html
    );
    const authorCss=".ba-owned-part{background:#202936;color:#faf2de;padding:0.5rem;}.ba-plain-part{padding:0.5rem;}p{line-height:1.1;letter-spacing:0;word-spacing:0;margin-bottom:0.25em;}";
    const html=buildPageHtml(partsHtml,{theme:"dark",textSpacing:true},{classes:"ballistic-asphalt",form:false,width:560},authorCss);
    await browser.load(html);
    await browser.evaluate(`(()=>{${pageScript}\n})();true`);
    const measured=await browser.evaluate(`(()=>{
      const owned=document.querySelector(".ba-owned-part"),plain=document.querySelector(".ba-plain-part"),p=document.querySelector(".owned-text");
      const ps=getComputedStyle(p),fs=parseFloat(ps.fontSize);
      return {
        ownedBg:getComputedStyle(owned).backgroundColor,
        plainBg:getComputedStyle(plain).backgroundColor,
        samples:baContrast(),
        lineHeightRatio:parseFloat(ps.lineHeight)/fs,
        letterSpacingEm:(parseFloat(ps.letterSpacing)||0)/fs,
        wordSpacingEm:(parseFloat(ps.wordSpacing)||0)/fs,
        paragraphSpacingEm:(parseFloat(ps.marginBottom)||0)/fs
      };
    })()`);
    assert.equal(hex(parseColor(measured.ownedBg)),"#202936","real single-class stylesheet background wins over :where() stand-in");
    assert.equal(hex(parseColor(measured.plainBg)),HOSTS.dark.surface,"unstyled part root falls back to stand-in host surface");
    const ownedSample=measured.samples.find(entry=>entry.element.includes("owned-text"));
    const plainSample=measured.samples.find(entry=>entry.element.includes("plain-text"));
    assert.equal(ownedSample?.kind,"owned","non-data-host part root with real stylesheet background is audited as owned");
    assert.equal(plainSample?.kind,"host","unstyled part root with stand-in host surface remains host-classified");
    assert.ok(measured.lineHeightRatio>=1.5-0.02,`line-height ratio ${measured.lineHeightRatio} >= 1.5`);
    assert.ok(measured.letterSpacingEm>=0.12-0.005,`letter-spacing ${measured.letterSpacingEm}em >= 0.12em`);
    assert.ok(measured.wordSpacingEm>=0.16-0.005,`word-spacing ${measured.wordSpacingEm}em >= 0.16em`);
    assert.ok(measured.paragraphSpacingEm>=2-0.02,`paragraph spacing ${measured.paragraphSpacingEm}em >= 2em`);
    // Competing higher-specificity `!important` rule yielding computed line-height "normal" must fail the WCAG 1.4.12 probe,
    // and a zero-height overflow:hidden container with visible text must be caught as vertically clipped.
    const blockedHtml=buildPageHtml(
      '<div data-audit-root><p class="ba-blocked-lh">Competing normal line height</p><div class="ba-zero-clip"><p>Collapsed text</p></div></div>',
      {theme:"dark",textSpacing:true},
      {classes:"ballistic-asphalt",form:false,width:560},
      ".ba-blocked-lh{line-height:normal!important;}.ba-zero-clip{height:0;overflow:hidden;}"
    );
    await browser.load(blockedHtml);
    const probe=await browser.evaluate(TEXT_SPACING_PROBE);
    const blockedFailures=failuresOf({check:"text-spacing",textSpacing:probe});
    assert.ok(blockedFailures.some(msg=>msg.includes("ba-blocked-lh")&&msg.includes("normal")),`expected unverified normal line-height failure, got: ${blockedFailures.join("; ")}`);
    assert.ok(blockedFailures.some(msg=>msg.includes("ba-zero-clip")&&msg.includes("clipped vertically")),`expected zero-height vertical clip failure, got: ${blockedFailures.join("; ")}`);
  }finally{await browser.close();}
});

test("record-sheet _focusErrorControl persists details open state via detailsStateKey across dynamic summary text",async t=>{
  const hadFoundry=Object.hasOwn(globalThis,"foundry"),prevFoundry=globalThis.foundry;
  t.after(()=>{if(hadFoundry)globalThis.foundry=prevFoundry;else delete globalThis.foundry;});
  class StubSheet {}
  globalThis.foundry={...(prevFoundry??{}),applications:{...(prevFoundry?.applications??{}),api:{HandlebarsApplicationMixin:Base=>Base},sheets:{ActorSheetV2:StubSheet,ItemSheetV2:StubSheet}}};
  const {BallisticActorSheet}=await import("../module/sheets/record-sheet.mjs");
  const sheet=new BallisticActorSheet();
  const makeDetails=(summaryText,focusKey,open)=>{
    const summary={textContent:summaryText,dataset:focusKey?{focusKey}:{},getAttribute:name=>name==="data-focus-key"?focusKey:null};
    return {tagName:"DETAILS",open,querySelector:selector=>selector==="summary"?summary:null,parentElement:null};
  };
  const root={ownerDocument:{activeElement:null,defaultView:{getComputedStyle:()=>({display:"block",visibility:"visible",opacity:"1"})}}};
  const details=makeDetails("Weapons (1)","weapons",false);
  details.parentElement=root;
  const target={
    isConnected:true,hidden:false,parentElement:details,ownerDocument:root.ownerDocument,
    matches:()=>false,getClientRects:()=>[{width:80,height:24}],
    focus(){root.ownerDocument.activeElement=target;},scrollIntoView(){}
  };
  sheet.element=root;
  assert.equal(sheet._focusErrorControl(target),true);
  assert.equal(details.open,true,"collapsed ancestor details is opened");
  assert.equal(sheet._detailsState.get("weapons"),true,"open state is keyed by data-focus-key rather than summary text");
  const rerenderedDetails=makeDetails("Weapons (2)","weapons",false);
  sheet._restoreDetails({querySelectorAll:selector=>selector==="details"?[rerenderedDetails]:[]});
  assert.equal(rerenderedDetails.open,true,"rerendered details stays open even when dynamic summary text changes");
});
