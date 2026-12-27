// SPDX-License-Identifier: GPL-3.0-only
// The rendered-sheet check's own arithmetic and pass/fail rules, and the
// source-level guard that every sheet command stays keyboard-operable. The
// browser run itself is a local check (scripts/check-rendered-sheet.mjs).
import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync,readdirSync} from "node:fs";
import {parseColor,composite,luminance,contrast,ratioOf,partnerRange,grayAt,hex} from "../scripts/rendered-sheet/color.mjs";
import {evaluateRun,summarize,walkStops,NEED} from "../scripts/rendered-sheet/verdicts.mjs";
import {FIXTURES} from "../scripts/rendered-sheet/fixtures.mjs";
import {WINDOWS} from "../scripts/rendered-sheet/window-fixtures.mjs";
import {localizeString,assembleParts,TEXT_SPACING_CSS} from "../scripts/rendered-sheet/page.mjs";
import {pseudoWord,pseudoText,pseudoStrings,pseudoTemplate,pseudoContext} from "../scripts/rendered-sheet/pseudo-locale.mjs";

// Every template the system ships, in any folder under templates/, as a path from there.
const templateFiles=(directory=new URL("../templates/",import.meta.url),prefix="")=>readdirSync(directory,{withFileTypes:true}).flatMap(entry=>entry.isDirectory()?templateFiles(new URL(`${entry.name}/`,directory),`${prefix}${entry.name}/`):entry.name.endsWith(".hbs")?[`${prefix}${entry.name}`]:[]).sort();
const moduleFiles=directory=>readdirSync(directory,{withFileTypes:true}).flatMap(entry=>entry.isDirectory()?moduleFiles(new URL(`${entry.name}/`,directory)):entry.name.endsWith(".mjs")?[new URL(entry.name,directory)]:[]);
// The arguments of each call of `callee(` in a source text, split at top-level commas.
function callArguments(source,callee) {
  const calls=[];
  for(let at=source.indexOf(callee);at>=0;at=source.indexOf(callee,at+1)) {
    const args=[];let depth=0,start=at+callee.length,quote="",index=start;
    for(;index<source.length;index++) {
      const c=source[index];
      if(quote){if(c==="\\")index++;else if(c===quote)quote="";continue;}
      if(c==='"'||c==="'"||c==="`"){quote=c;continue;}
      if("([{".includes(c))depth++;
      else if(")]}".includes(c)){if(depth===0)break;depth--;}
      else if(c===","&&depth===0){args.push(source.slice(start,index).trim());start=index+1;}
    }
    args.push(source.slice(start,index).trim());
    calls.push({args,line:source.slice(0,at).split("\n").length});
  }
  return calls;
}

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

const stop=(index,overrides={})=>({index,element:`control ${index}`,outline:{style:"solid",width:3,offset:3,color:"#faf2de"},band:"#202936",bands:13.14,behind:"#1c1f26",ring:14.78,inView:true,caretOnly:false,oversize:false,ringClear:{top:40,bottom:40,left:16,right:16,reach:6},...overrides});
test("keyboard verdicts: every control in document order, both ways, with a visible unclipped ring",()=>{
  const walk=(forward,backward=[2,1,0])=>({check:"keyboard",expected:["a","b","c"],forward,backward});
  assert.deepEqual(failuresOf(walk([stop(0),stop(1),stop(2)])),[]);
  assert.match(failuresOf(walk([stop(0),stop(2)]))[0],/^Tab skips 1 of 3 controls, first: b$/);
  assert.match(failuresOf(walk([stop(1),stop(0),stop(2)]))[0],/^Tab order differs/);
  assert.match(failuresOf(walk([stop(0),stop(1),stop(2)],[2,0,1]))[0],/Shift\+Tab/);
  assert.match(failuresOf(walk([stop(0,{outline:{style:"none",width:0,offset:0,color:null}}),stop(1),stop(2)]))[0],/focus outline is 0px none/);
  assert.match(failuresOf(walk([stop(0,{bands:null,ring:1.4}),stop(1),stop(2)]))[0],/no contrasting second band/);
  assert.deepEqual(failuresOf(walk([stop(0,{bands:null,ring:3}),stop(1),stop(2)])),[],"one band that reaches 3:1 is enough");
  assert.match(failuresOf(walk([stop(0,{inView:false}),stop(1),stop(2)]))[0],/not scrolled into view/);
  assert.match(failuresOf(walk([stop(0,{ringClear:{top:40,bottom:40,left:16,right:2,reach:6}}),stop(1),stop(2)]))[0],/clipped at the right \(2px of 6px\)/);
  // A control larger than the visible area cannot show its whole ring, but must still be in view.
  assert.deepEqual(failuresOf(walk([stop(0,{oversize:true,ringClear:{top:-300,bottom:-200,left:16,right:16,reach:6}}),stop(1),stop(2)])),[]);
  assert.match(failuresOf(walk([stop(0,{oversize:true,inView:false}),stop(1),stop(2)]))[0],/not scrolled into view/);
  // A multi-line field shown to its caret line is noted, not failed.
  const caret=evaluateRun(walk([stop(0),stop(1),stop(2,{caretOnly:true,ringClear:{top:600,bottom:-64,left:16,right:16,reach:6}})]));
  assert.deepEqual([caret.failures,caret.caretOnly],[[],["control 2"]]);
  assert.match(summarize([{...caret,run:{check:"keyboard"}}]).notes[0],/^1 Tab stops on a multi-line field \(control 2\)/);
  // In forced colors one system-colored outline is the whole indicator.
  assert.deepEqual(failuresOf({...walk([stop(0,{bands:null,ring:1}),stop(1),stop(2)]),check:"forced-focus"}),[]);
});

test("native key verdicts and totals",()=>{
  assert.deepEqual(failuresOf({check:"native-keys",summary:[false,true,false],buttonClicks:2}),[]);
  assert.equal(failuresOf({check:"native-keys",summary:[false,false,false],buttonClicks:1}).length,2);
  const step=(errors,linked,focus,spaces="13 / 12 spaces")=>({status:`${errors.length} design problems.`,errors,linked,focus,spaces});
  const both=["A racing body cannot be streamlined.","Budget exceeded."],fields=["streamlined","budget"];
  const steps=[step(both,fields,"system.design.budget"),step(both,fields,"system.design.streamlined"),step(["Budget exceeded."],["budget"],"system.design.streamlined","13 / 14 spaces"),step(["Budget exceeded."],["budget"],"preset"),step(["Budget exceeded."],["budget"],"equipmentSearch")];
  assert.deepEqual(failuresOf({check:"designer",steps,searchCleared:true}),[]);
  assert.equal(failuresOf({check:"designer",steps:steps.map(entry=>({...entry,focus:"",linked:[],spaces:""})),searchCleared:false}).length,6);
  assert.throws(()=>evaluateRun({check:"other"}),/Unknown check/);
  const results=[{check:"layout",layout:layout()},{check:"layout",layout:layout({titleVisible:false})}].map(run=>({...evaluateRun(run),run}));
  const summary=summarize(results);
  assert.deepEqual(summary.byCheck,{layout:{runs:2,failures:1}});assert.equal(summary.runs,2);assert.deepEqual(summary.notes,[]);
  assert.deepEqual([NEED.target,NEED.edge,NEED.forcedText],[24,3,4.5]);
});

test("the synthetic contexts are plain data with unique ids and no saved or real names",()=>{
  for(const [label,build] of Object.entries(FIXTURES)) {
    const context=build(),text=JSON.stringify(context);
    assert.deepEqual(JSON.parse(text),context,`${label} is plain JSON`);
    const ids=[...text.matchAll(/"(?:\w*[Ii]d|id)":"(fx-[^"]+)"/g)].map(match=>match[1]);
    if(label==="fake weapon fitting") {
      assert.ok(context.fakePorts.length>1&&!context.combatActor);
      assert.equal(context.groups[0].fields[0].name,"system.mount");
    } else assert.ok(context.combatActor&&ids.length>5);
    assert.equal(new Set(ids).size,ids.length,`${label}: ids are unique`);
    for(const value of ids)assert.match(value,/^fx-[a-z0-9-]+$/,`${label}: ${value} is a valid id with no space`);
    assert.ok(context.name.startsWith("Synthetic"));
  }
  assert.equal(FIXTURES["vehicle in an encounter (observer, read-only)"]().editable,false);
  assert.equal(FIXTURES["vehicle between encounters (GM)"]().phaseStatus,null);
});

// Keyboard and pointer reach the same commands because every command is a
// native button and the system adds no pointer-only path of its own.
test("every command control is a native button, and no listener is pointer-only",()=>{
  const templates=templateFiles();
  assert.ok(templates.includes("record-sheet.hbs"));
  let actions=0;
  for(const name of templates) {
    const source=readFileSync(new URL(`../templates/${name}`,import.meta.url),"utf8");
    for(const [tag] of source.matchAll(/<[a-z0-9]+\b[^<>]*\bdata-action=[^<>]*>/g)){actions++;assert.match(tag,/^<button\b[^<>]*\stype="button"[\s>]/,`${name}: ${tag.slice(0,80)}`);}
    assert.doesNotMatch(source,/tabindex="[1-9]/,`${name}: no positive tabindex reorders focus`);
    assert.doesNotMatch(source,/\son(click|mouse\w+|pointer\w+|dbl\w+|drag\w*)=/,`${name}: no inline pointer handler`);
    assert.doesNotMatch(source,/\saccesskey=/,`${name}: no access key that could clash with assistive technology`);
  }
  assert.ok(actions>=160,`${actions} command controls checked`);
  const files=[...moduleFiles(new URL("../module/",import.meta.url)),new URL("../ballistic-asphalt.mjs",import.meta.url)];
  // A listener is added directly, or through a binding scope's `on(target, type, …)` (sheet-lifecycle.mjs), or
  // through any other `on(type, …)`. A pointer event named in any of these forms is found.
  const events="(?:click|dblclick|contextmenu|wheel|mouse\\w+|pointer\\w+|drag\\w*|drop|touch\\w+)",listen=type=>`(?:addEventListener\\(|\\.on\\((?:[^"'\`(),]+,)?)\\s*"${type}"`;
  const pointer=new RegExp(listen(events),"g"),focusTwin=new RegExp(listen("focus"));
  for(const [text,hit] of [['x.addEventListener("click",f)',true],['scope.on(button,"pointerenter",f)',true],['scope.on(this.element, "dragstart",f)',true],['$(x).on("mousedown",f)',true],['x.addEventListener("input",f)',false],['scope.on(button,"focus",f)',false],['Hooks.on("dropCanvasData",f)',false],['Hooks.on("controlToken",f)',false]])
    assert.equal(new RegExp(listen(events)).test(text),hit,text);
  const found=[];
  for(const file of files)for(const [index,line] of readFileSync(file,"utf8").split("\n").entries())for(const [match] of line.matchAll(pointer))found.push({file:file.pathname.split("/module/").at(-1),line:index+1,match,paired:focusTwin.test(line)});
  assert.deepEqual(found.map(entry=>[entry.file,entry.match,entry.paired]),[["sheets/record-sheet.mjs",'addEventListener("pointerenter"',true]],"the one pointer listener refreshes help text and has a focus twin on the same control");
  for(const file of files)assert.doesNotMatch(readFileSync(file,"utf8"),/canvas\.(stage|app\.stage)\.on\(|_onClickLeft|_onDragLeft/,`${file.pathname}: no canvas pointer workflow`);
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
  const templates=new Set(templateFiles());
  assert.ok(Object.keys(WINDOWS).length>=8);
  for(const name of Object.keys(WINDOWS))assert.ok(!Object.hasOwn(FIXTURES,name),`${name} is not also a record-sheet fixture`);
  // Every template the system ships is rendered by at least one fixture.
  assert.deepEqual([...new Set(["record-sheet.hbs",...Object.values(WINDOWS).flatMap(entry=>[entry.template,...(entry.parts??[]).map(part=>part.template)]).filter(Boolean)])].sort(),[...templates].sort());
  for(const [label,entry] of Object.entries(WINDOWS)) {
    assert.equal(typeof entry.classes,"string",label);assert.ok(entry.width>=280,label);
    if(entry.html){assert.equal(entry.template,undefined,label);continue;}
    // A sheet of several parts names a template for each part, and may give each its own context.
    for(const file of entry.parts?entry.parts.map(part=>part.template):[entry.template])assert.ok(templates.has(file),`${label}: ${file}`);
    const context=entry.parts?{shared:entry.context?.()??null,parts:entry.parts.map(part=>part.context?.()??null)}:entry.context(),text=JSON.stringify(context);
    assert.deepEqual(JSON.parse(text),context,`${label} is plain JSON`);
    const ids=[...text.matchAll(/"(fw-[^"]+)"/g)].map(match=>match[1]);
    assert.equal(new Set(ids).size,ids.length,`${label}: ids are unique`);
    for(const value of ids)assert.match(value,/^fw-[a-z0-9-]+$/,`${label}: ${value}`);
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
  const walk=forward=>({check:"keyboard",expected:["a","b","c"],forward,backward:[2,1,0]});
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

// Source guards for the sheet lifecycle (issue #821).
test("every DOM listener a sheet adds carries an abort signal",()=>{
  // A listener with no signal outlives the render it was bound for, and each later render adds another.
  const directory=new URL("../module/sheets/",import.meta.url),found=[];
  // A name passed as the options argument is one of these, and each is given a signal where it is made (checked below).
  const named={"record-sheet.mjs":["options","listenerOptions"],"sheet-lifecycle.mjs":["own"]};
  for(const file of moduleFiles(directory)) {
    const name=file.pathname.split("/sheets/").at(-1),source=readFileSync(file,"utf8");
    for(const {args,line} of callArguments(source,"addEventListener(")) {
      const last=args.at(-1);
      if(args.length<3||!(/^\{[\s\S]*\bsignal\b[\s\S]*\}$/.test(last)||(named[name]??[]).includes(last)))found.push(`${name}:${line} addEventListener(${args[0]}, …${args.length>2?`, ${last}`:""})`);
    }
  }
  assert.deepEqual(found,[],"add the listener through a DomBindingScope, or pass {signal}");
  const record=readFileSync(new URL("record-sheet.mjs",directory),"utf8");
  assert.match(record,/const listenerOptions=\{signal:this\._controlListeners\.signal\};/);
  // `options` is a binder method's parameter; every binder that is given one is given a signal.
  const binders=[...record.matchAll(/this\._bind\w+\(([^()]*)\)/g)].map(match=>({line:record.slice(0,match.index).split("\n").length,given:match[1].trim()})).filter(call=>call.given);
  assert.ok(binders.length>=20,`${binders.length} binder calls checked`);
  for(const {line,given} of binders)assert.match(given,/^(listenerOptions|\{signal:\w+\.signal\})$/,`record-sheet.mjs:${line} binds with ${given}`);
  assert.match(readFileSync(new URL("sheet-lifecycle.mjs",directory),"utf8"),/own\.signal=own\.signal\?AbortSignal\.any\(\[own\.signal,this\.signal\]\):this\.signal;/,"a scope's listener always carries the scope's signal");
  // The guard itself reads calls the way they are written.
  assert.deepEqual(callArguments('a.addEventListener("input",()=>{f(1,2);},{signal});b.addEventListener("change",g)',"addEventListener(").map(call=>call.args.length),[3,2]);
});

test("every disclosure has a summary with a stable key of its own, and no element id is fixed in a template",()=>{
  let disclosures=0;
  for(const name of templateFiles()) {
    const source=readFileSync(new URL(`../templates/${name}`,import.meta.url),"utf8"),keys=[];
    const opened=[...source.matchAll(/<details\b(?:[^>{]|\{\{[^}]*\}\})*>(\s*)(<summary\b[^>]*>)?/g)];
    assert.equal(opened.length,(source.match(/<details\b/g)??[]).length,`${name}: every <details> tag was read`);
    for(const [tag,,summary] of opened) {
      disclosures++;
      // The key is on the direct summary, where the sheet's memory of open sections and focus restoration read it.
      const key=/\sdata-focus-key="([^"]+)"/.exec(summary??"")?.[1];
      assert.ok(key,`${name}: ${tag.slice(0,90)} has no <summary data-focus-key> as its first child`);
      keys.push(key);
    }
    assert.doesNotMatch(source,/<details\b[^>]*\sdata-focus-key=/,`${name}: the key belongs on the summary, not the disclosure`);
    assert.deepEqual(keys.filter((key,index)=>keys.indexOf(key)!==index),[],`${name}: disclosure keys are unique`);
    assert.equal((source.match(/<summary\b/g)??[]).length,opened.length,`${name}: every summary belongs to a disclosure`);
    // Two open windows of one kind must not share an id, so each id starts from the window's own.
    for(const [,attribute,value] of source.matchAll(/\s(id|for|aria-labelledby|aria-describedby|aria-controls)="([^"]*)"/g))
      for(const token of value.split(/\s+(?![^{]*\}\})/).filter(Boolean))assert.match(token,/\{\{/,`${name}: ${attribute}="${value}" is the same in every window`);
  }
  assert.ok(disclosures>=22,`${disclosures} disclosures checked`);
  for(const name of ["practice-setup.hbs","fight-awards.hbs"])assert.match(readFileSync(new URL(`../templates/${name}`,import.meta.url),"utf8"),/ id="\{\{sheetId\}\}-/,`${name} builds its ids from the window's id`);
});

test("the page builder localizes as Foundry does, assembles parts and sets a reader's text spacing",()=>{
  const strings={BA:{Hello:"Hello {name}, {count} left",Plain:"Plain"},"Flat.Key":"Flat"};
  assert.equal(localizeString(strings,"BA.Plain"),"Plain");assert.equal(localizeString(strings,"BA.Plain",{}),"Plain");
  assert.equal(localizeString(strings,"BA.Hello",{name:"Ann",count:2}),"Hello Ann, 2 left");
  assert.equal(localizeString(strings,"BA.Hello"),"Hello {name}, {count} left","with no arguments the text is left as written");
  assert.equal(localizeString(strings,"BA.Hello",{name:"Ann"}),"Hello Ann, undefined left","a missing argument reads as Foundry shows it");
  assert.equal(localizeString(strings,"BA.Missing",{name:"Ann"}),"BA.Missing");assert.equal(localizeString(strings,"Flat.Key"),"Flat");
  assert.equal(localizeString(strings,"BA"),"BA","a branch of the file is not a string");
  // Parts, in order, each marked on its one root element.
  const markup={header:'<header class="ba-head"><h2>Name</h2></header>',tabs:"\n<nav>Tabs</nav>\n",feedback:"   ",chrome:"<div>Host</div>"};
  const html=assembleParts([{id:"header"},{id:"tabs"},{id:"feedback"},{id:"chrome",host:true}],part=>markup[part.id]);
  assert.equal(html,'<header data-application-part="header" class="ba-head"><h2>Name</h2></header>\n<nav data-application-part="tabs">Tabs</nav>\n\n<div data-application-part="chrome" data-host>Host</div>');
  assert.doesNotMatch(html.split("\n")[0],/data-host/,"a system part is never marked as the host's");
  assert.throws(()=>assembleParts([{id:"a"},{id:"a"}],()=>"<p></p>"),/Two parts are named a/);
  assert.throws(()=>assembleParts([{id:"a"}],()=>"text first<p></p>"),/does not start with one root element/);
  assert.throws(()=>assembleParts([{id:"a"}],()=>'<p data-application-part="b"></p>'),/already names a part/);
  assert.throws(()=>assembleParts([{id:""}],()=>"<p></p>"),/needs an id/);
  // The surfaces the page lends a part have no specificity, so a background the real stylesheets set is what is judged.
  const surfaces=/const PART_SURFACES="([^"]+)"/.exec(readFileSync(new URL("../scripts/rendered-sheet/page.mjs",import.meta.url),"utf8"))[1];
  assert.deepEqual(surfaces.match(/[^{}]+(?=\{)/g).map(selector=>/^:where\(.*\)$/.test(selector)),[true,true]);
  for(const rule of ["line-height:1.5!important","letter-spacing:0.12em!important","word-spacing:0.16em!important","p{margin-block-end:2em!important;}"])assert.ok(TEXT_SPACING_CSS.includes(rule),rule);
});

test("the pseudo-locale lengthens every word by at least 40% and leaves everything that is not prose alone",()=>{
  for(const word of ["a","Go","Fire","Vehicle","ARMOR","Überprüfung"]) {
    const grown=pseudoWord(word),length=[...word].length;
    assert.ok(grown.startsWith(word)&&[...grown].length>=Math.ceil(length*1.4),`${word} → ${grown}`);assert.doesNotMatch(grown,/\s/,"one unbroken word");
  }
  assert.equal(pseudoWord("ARMOR"),"ARMORUN","capitals stay capitals");
  const text=pseudoText("Fire {count} rockets at {target} &amp; move 2.5″ — now");
  assert.ok(["{count}","{target}","&amp;","2.5″"," — "].every(kept=>text.includes(kept)),text);
  assert.deepEqual(text.match(/\{[^}]+\}/g),["{count}","{target}"]);
  assert.ok(text.length>="Fire {count} rockets at {target} &amp; move 2.5″ — now".length+8);
  assert.deepEqual(pseudoStrings({TYPES:{Actor:{vehicle:"Vehicle"}},BA:{Drafts:{Conflict:"{field}: saved {saved}"},List:["One",2]}}),{TYPES:{Actor:{vehicle:"Vehicleung"}},BA:{Drafts:{Conflict:"{field}: savedun {saved}"},List:["Oneun",2]}});
  // The real language file keeps every key and placeholder.
  const lang=JSON.parse(readFileSync(new URL("../lang/en.json",import.meta.url),"utf8")),leaves=tree=>typeof tree==="string"?[tree]:Object.values(tree).flatMap(leaves),paths=(tree,prefix="")=>typeof tree==="string"?[prefix]:Object.entries(tree).flatMap(([key,value])=>paths(value,`${prefix}.${key}`));
  const longer=pseudoStrings(lang);assert.deepEqual(paths(longer),paths(lang));
  for(const [index,value] of leaves(lang).entries())assert.deepEqual(leaves(longer)[index].match(/\{[^}]+\}/g),value.match(/\{[^}]+\}/g),value);
  // A template: prose between tags grows; tags, attributes, expressions and comments do not.
  const source='{{! SPDX }}<label class="ba-x" data-input="speed">Speed{{#if gm}} (GM){{/if}}<select name="{{name}}"{{#if locked}} disabled{{/if}}>{{#each rows}}<option value="{{value}}">{{label}}</option>{{/each}}</select></label>{{!-- a note --}}<p>Less than 5 < 6 mph: {{{raw}}}</p>';
  assert.equal(pseudoTemplate(source),'{{! SPDX }}<label class="ba-x" data-input="speed">Speedun{{#if gm}} (GMU){{/if}}<select name="{{name}}"{{#if locked}} disabled{{/if}}>{{#each rows}}<option value="{{value}}">{{label}}</option>{{/each}}</select></label>{{!-- a note --}}<p>Lessun thanun 5 < 6 mphun: {{{raw}}}</p>');
  // A quoted `>` does not end its tag, so the rest of the attribute is not taken for prose.
  assert.equal(pseudoTemplate('<p title="a > b speed" data-x=\'c > d\'>Speed</p>'),'<p title="a > b speed" data-x=\'c > d\'>Speedun</p>');
  for(const name of templateFiles()) {
    const template=readFileSync(new URL(`../templates/${name}`,import.meta.url),"utf8"),grown=pseudoTemplate(template),shape=text=>text.match(/\{\{[\s\S]*?\}\}|<[a-zA-Z/!][^<>]*?(?:\{\{[\s\S]*?\}\}[^<>]*?)*>/g);
    assert.deepEqual(shape(grown),shape(template),`${name}: every tag and expression is unchanged`);assert.ok(grown.length>template.length);
  }
  // A fixture: display text grows; ids, field names, option values and lists of ids do not.
  const context={id:"fx-car",name:"Synthetic car",label:"Front",fields:[{name:"system.mount",label:"Mount",value:"front left"},{name:"streamlined",label:"Streamlined"}],describedBy:"fx-a-help fx-b-help",helpId:"fx-help",status:"2 design problems.",mode:"controlledSkid",count:3,open:true,none:null};
  assert.deepEqual(pseudoContext(context),{...context,name:"Syntheticungs carun",label:"Frontun",fields:[{name:"system.mount",label:"Mountun",value:"front left"},{name:"streamlined",label:"Streamlinedungss"}],status:"2 designung problemsungs."});
  let grew=0;
  for(const [label,build] of [...Object.entries(FIXTURES),...Object.entries(WINDOWS).filter(([,entry])=>entry.context).map(([name,entry])=>[name,entry.context])]) {
    const plain=build(),grown=pseudoContext(plain),ids=value=>JSON.stringify(value).match(/"(?:fx|fw)-[^"]*"|"system\.[^"]*"/g)??[];
    assert.deepEqual(ids(grown),ids(plain),`${label}: ids and field names are unchanged`);
    if(JSON.stringify(grown).length>JSON.stringify(plain).length)grew++;
  }
  // Every fixture with prose in it grows; one that holds none (an empty window) has nothing to lengthen.
  assert.ok(grew>=Object.keys(FIXTURES).length+8,`${grew} fixtures grew`);
});

test("pinned bars and visually hidden text: a covered focus ring, a tall bar and text lost to assistive technology all fail",()=>{
  const walk=forward=>({check:"keyboard",expected:["a","b","c"],forward,backward:[2,1,0]});
  const bar=(overrides={})=>({rem:16,height:64,tallest:"nav.ba-tabs",overlaps:[],...overrides});
  assert.deepEqual(failuresOf(walk([stop(0,{sticky:bar()}),stop(1,{sticky:bar()}),stop(2,{sticky:bar()})])),[],"a 4rem bar that covers nothing passes");
  assert.deepEqual(failuresOf(walk([stop(0,{sticky:bar({height:88})}),stop(1),stop(2)])),[],"5.5rem is the limit, not past it");
  const tall=failuresOf(walk([stop(0,{sticky:bar({height:96})}),stop(1,{sticky:bar({height:96})}),stop(2,{sticky:bar({height:96})})]));
  assert.deepEqual(tall,["nav.ba-tabs: stays in place while the content scrolls and is 6rem tall, above 5.5rem"],"reported once for the walk");
  // The limit follows the text size: 176px is 5.5rem when the root font is 32px.
  assert.deepEqual(failuresOf(walk([stop(0,{sticky:bar({rem:32,height:176})}),stop(1),stop(2)])),[]);
  const covered=failuresOf(walk([stop(0),stop(1,{sticky:bar({overlaps:[{element:"nav.ba-tabs",across:120,down:6}]})}),stop(2)]));
  assert.deepEqual(covered,["control 1: the focused control or its ring is covered by nav.ba-tabs, which stays in place while the content scrolls (120 × 6px)"]);
  assert.equal(failuresOf({...walk([stop(0,{sticky:bar({overlaps:[{element:"nav",across:9,down:9}]})}),stop(1),stop(2)]),check:"forced-focus"}).length,1,"in forced colors too");
  assert.equal(NEED.stickyRem,5.5);
  const hidden=(overrides={})=>({element:"caption.ba-sr-only",hidden:true,text:true,exposed:true,...overrides});
  assert.deepEqual(failuresOf({check:"layout",layout:layout({srOnly:[hidden(),hidden({text:false,exposed:false}),hidden({hidden:false,exposed:false})]})}),[]);
  assert.deepEqual(failuresOf({check:"layout",layout:layout({srOnly:[hidden({exposed:false})]})}),["caption.ba-sr-only: visually hidden text is also hidden from assistive technology"]);
  // The page script leaves such text out of the layout and contrast measurements only when it is really clipped to a pixel.
  const audit=readFileSync(new URL("../scripts/rendered-sheet/page-audit.js",import.meta.url),"utf8");
  assert.match(audit,/style\.clipPath\.replace\(\/\\s\+\/g,""\)==="inset\(50%\)"&&box\.width<=1&&box\.height<=1/);
  assert.equal((audit.match(/\|\|srOnly\(element\)\)continue;/g)??[]).length,2,"skipped by the contrast and the layout pass");
  assert.doesNotMatch(audit.slice(audit.indexOf("window.baTabbables"),audit.indexOf("window.baFocused")),/srOnly/,"it is still found by the keyboard walk");
});
