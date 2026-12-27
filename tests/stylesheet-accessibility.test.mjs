// SPDX-License-Identifier: GPL-3.0-only
// Static checks over the system's stylesheets: palette contrast, forced-colors coverage and reflow guards.
// The files system.json lists are read in its order and checked as the one sheet a browser builds from them.
// These read the CSS source only. They do not render a page, emulate high-contrast mode or zoom a browser.
import {test} from "node:test";
import assert from "node:assert/strict";
import {readFile,readdir} from "node:fs/promises";

const manifest=JSON.parse(await readFile(new URL("../system.json",import.meta.url),"utf8"));
const sheets=await Promise.all(manifest.styles.map(async path=>({path,text:await readFile(new URL(`../${path}`,import.meta.url),"utf8")})));
const css=sheets.map(sheet=>sheet.text).join("\n");

/** Parse into nested {prelude, decls, children} blocks; enough for this hand-written stylesheet. */
function parse(source) {
  const text=source.replace(/\/\*[\s\S]*?\*\//g,"");let i=0;
  const block=()=>{const items=[];let buffer="";
    while(i<text.length){const c=text[i++];
      if(c==="{"){const prelude=buffer.trim();buffer="";const inner=block();items.push({prelude,...inner});}
      else if(c==="}")return finish(items,buffer);
      else buffer+=c;}
    return finish(items,buffer);};
  const finish=(items,rest)=>{const decls=new Map();for(const part of rest.split(";")){const at=part.indexOf(":");if(at>0)decls.set(part.slice(0,at).trim(),part.slice(at+1).trim());}return {children:items,decls};};
  return block().children;
}
const top=parse(css);
/** Split a selector list on top-level commas only, so :is(a, :not(b)) stays whole. */
const splitSelectors=list=>{const out=[];let depth=0,start=0;for(let i=0;i<list.length;i++){const c=list[i];if(c==="(")depth++;else if(c===")")depth--;else if(c===","&&depth===0){out.push(list.slice(start,i).trim());start=i+1;}}out.push(list.slice(start).trim());return out;};
const rules=(items=top,media=null)=>items.flatMap(item=>item.prelude.startsWith("@")?rules(item.children,item.prelude):[{selectors:splitSelectors(item.prelude),decls:item.decls,media}]);
const all=rules();
const find=(selector,media=null)=>all.filter(rule=>rule.media===media&&rule.selectors.includes(selector));
const decl=(selector,property,media=null)=>{const hits=find(selector,media).map(rule=>rule.decls.get(property)).filter(v=>v!==undefined);return hits.at(-1);};

const luminance=hex=>{const [r,g,b]=[1,3,5].map(n=>parseInt(hex.slice(n,n+2),16)/255).map(v=>v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4);return 0.2126*r+0.7152*g+0.0722*b;};
const ratio=(a,b)=>{const [x,y]=[luminance(a),luminance(b)].sort((p,q)=>q-p);return (x+0.05)/(y+0.05);};
// Shared sheet rules reach a window's content and a record body inside it through one selector.
const BODY=".ballistic-asphalt :is(.window-content,.record-body)";
const DARK=BODY,LIGHT=":is(.theme-light .ballistic-asphalt:where(:not(.theme-dark)),.ballistic-asphalt.theme-light) :is(.window-content,.record-body)";
const tokens=selector=>{const rule=all.find(r=>r.media===null&&r.selectors.length===1&&r.selectors[0]===selector&&r.decls.has("--ba-button-bg"));assert.ok(rule,`palette for ${selector}`);
  return Object.fromEntries([...rule.decls].filter(([k])=>k.startsWith("--ba-")).map(([k,v])=>[k.slice(5),v]));};

test("the stylesheet parses into balanced blocks with one forced-colors block at the end",()=>{
  const code=css.replace(/\/\*[\s\S]*?\*\//g,"");assert.equal((code.match(/{/g)??[]).length,(code.match(/}/g)??[]).length);
  const forced=top.filter(item=>item.prelude==="@media (forced-colors: active)");
  assert.equal(forced.length,1,"a single forced-colors block keeps overrides in one place");
  assert.equal(top.at(-1),forced[0],"the forced-colors block must come after every rule it overrides");
});

const ORDER=["tokens","layout","controls","tabs","components","schematic","chat","forced-colors"].map(name=>`styles/${name}.css`);
test("the manifest loads the eight stylesheets in their fixed order, and ships no other",async()=>{
  assert.deepEqual(manifest.styles,ORDER);
  assert.deepEqual((await readdir(new URL("../styles/",import.meta.url))).map(name=>`styles/${name}`).sort(),[...ORDER].sort(),"a stylesheet that is not listed is never loaded");
  for(const {path,text} of sheets)assert.ok(text.startsWith("/* SPDX-License-Identifier: GPL-3.0-only */\n"),`${path} opens with its license line`);
});
test("at-rules are one level deep, and forced colors is the last file's only block",()=>{
  const forcedBlock="@media (forced-colors: active)";
  for(const {path,text} of sheets) {
    const items=parse(text),code=text.replace(/\/\*[\s\S]*?\*\//g,"");
    assert.equal((code.match(/{/g)??[]).length,(code.match(/}/g)??[]).length,`${path} is balanced on its own, so no file depends on the next`);
    assert.doesNotMatch(code,/@(layer|import)\b/,`${path}: the files are read in manifest order, with no layers or imports`);
    for(const item of items.filter(entry=>entry.prelude.startsWith("@")))for(const child of item.children)assert.ok(!child.prelude.startsWith("@"),`${path}: ${item.prelude} holds a nested ${child.prelude}`);
    const last=path==="styles/forced-colors.css";
    assert.equal(items.filter(entry=>entry.prelude===forcedBlock).length,last?1:0,`${path}`);
    if(last)assert.deepEqual(items.map(entry=>entry.prelude),[forcedBlock],"the last file holds the forced-colors block and nothing else");
    else assert.doesNotMatch(code,/forced-colors/,`${path} leaves forced colors to the last file`);
  }
  // A motion preference is an ordinary author rule, so forced colors must still come after it.
  assert.doesNotMatch(sheets.at(-1).text.replace(/\/\*[\s\S]*?\*\//g,""),/prefers-reduced-motion/);
});
test("shared sheet rules use the one broadened selector",()=>{
  const narrow=all.flatMap(rule=>rule.selectors).filter(selector=>/\.record-body/.test(selector.replaceAll(":is(.window-content,.record-body)","")));
  assert.deepEqual(narrow,[".ballistic-asphalt .record-body",".ballistic-asphalt .record-body > fieldset"],"only the record body's own box and its direct fieldset name it alone");
  assert.ok(all.filter(rule=>rule.selectors.some(selector=>selector.startsWith(`${BODY} `))).length>30);
  assert.equal(decl(BODY,"container-type"),"inline-size","a window's content is a size container too, for windows with no record body");
});

test("dark and light palettes define the same tokens with opaque hex colors",()=>{
  const dark=tokens(DARK),light=tokens(LIGHT);
  assert.deepEqual(Object.keys(light).sort(),Object.keys(dark).sort());
  for(const [name,value] of [...Object.entries(dark),...Object.entries(light)])assert.match(value,/^#[0-9a-f]{6}$/i,`${name} is opaque`);
  assert.ok(["error-bg","error-text","error-edge"].every(name=>name in dark));
});

for(const [theme,selector] of [["dark",DARK],["light",LIGHT]]) test(`${theme} palette meets text and non-text contrast thresholds`,()=>{
  const t=tokens(selector);
  for(const bg of ["button-bg","button-hover","button-active"])assert.ok(ratio(t["button-text"],t[bg])>=7,`button text on ${bg}`);
  assert.ok(ratio(t["button-disabled-text"],t["button-disabled-bg"])>=4.5,"disabled text");
  assert.ok(ratio(t["button-edge"],t["button-bg"])>=3,"button edge");
  assert.ok(ratio(t["button-disabled-edge"],t["button-disabled-bg"])>=3,"disabled edge");
  assert.ok(ratio(t["error-text"],t["error-bg"])>=4.5,"error text");
  assert.ok(ratio(t["error-edge"],t["error-bg"])>=3,"error border from the practice and review alerts");
});

test("practice error alerts use the opaque error tokens rather than inherited colors",()=>{
  const selector=`${BODY} [data-practice-error]:not(:empty)`;
  assert.equal(decl(selector,"color"),"var(--ba-error-text)");
  assert.equal(decl(selector,"background"),"var(--ba-error-bg)");
  assert.equal(decl(selector,"border-inline-start"),"3px solid var(--ba-error-edge)");
  assert.doesNotMatch(css,/currentColor/,"a currentColor edge inherits whatever text color the host theme supplies");
});

test("fixed banner and focus colors keep their measured ratios",()=>{
  const banner=".ballistic-asphalt .ba-banner",bg=decl(banner,"background");
  assert.ok(ratio(decl(banner,"color"),bg)>=7);assert.ok(ratio(decl(".ballistic-asphalt .ba-kicker","color"),bg)>=4.5);
  assert.ok(ratio(decl(".ballistic-asphalt .ba-banner .ba-danger","color"),bg)>=7);
  const focus=`${BODY} .ba-banner:focus`;
  const [outline,shadow]=[decl(focus,"outline").split(" ").at(-1),decl(focus,"box-shadow").split(" ").at(-1)];
  assert.ok(ratio(outline,shadow)>=3,"the two focus bands stay distinct from each other");
});

const SYSTEM=new Set(["Canvas","CanvasText","ButtonFace","ButtonText","ButtonBorder","Field","FieldText","Highlight","HighlightText","GrayText","LinkText","VisitedText","ActiveText","SelectedItem","SelectedItemText","AccentColor","AccentColorText","Mark","MarkText"]);
const NON_COLOR=new Set(["none","solid","dashed","dotted","double","inset","outset"]);
const COLOR_PROPERTY=/^(color|background(-color)?|border(-[a-z-]+)?|outline(-color)?|box-shadow|text-decoration-color|fill|stroke)$/;
const forcedRules=rules(top.filter(item=>item.prelude==="@media (forced-colors: active)"));

test("forced-colors rules use only system colors and no author palette",()=>{
  assert.ok(forcedRules.length>0);
  for(const rule of forcedRules)for(const [property,value] of rule.decls){
    if(!COLOR_PROPERTY.test(property))continue;
    assert.doesNotMatch(value,/#|[a-z-]+\(/i,`${rule.selectors[0]} ${property}: ${value} uses a literal, function or variable`);
    for(const word of value.match(/[A-Za-z-]+/g)??[])assert.ok(SYSTEM.has(word)||NON_COLOR.has(word)||/^(px|rem|em)$/.test(word),`${word} in ${property} is neither a system color nor a style keyword`);
  }
  assert.doesNotMatch(css,/forced-color-adjust/,"no element opts out of forced colors");
});

test("forced-colors mode covers borders, focus rings, disabled and error states",()=>{
  const F="@media (forced-colors: active)",value=(selector,property)=>decl(selector,property,F);
  assert.equal(value(`${BODY} button`,"border-color"),"ButtonText");
  for(const selector of [`${BODY} button:disabled`,`${BODY} :is(input,select,textarea):disabled`]){
    assert.equal(value(selector,"color"),"GrayText");assert.equal(value(selector,"border-color"),"GrayText");
    assert.equal(value(selector,"border-style"),"dashed","disabled keeps a non-color cue");
  }
  for(const selector of [`${BODY} button:focus`,`${BODY} :is(button,input,select,textarea,summary,[data-focus-key]):focus-visible`,`${BODY} .ba-banner:focus`]){
    assert.equal(value(selector,"outline"),"3px solid Highlight",selector);assert.equal(value(selector,"box-shadow"),"none");
    assert.equal(value(selector,"outline-offset"),"3px",`${selector}: the ring sits outside the control`);
    assert.ok(find(selector).length>0,`${selector} also has a normal-mode focus rule`);
  }
  for(const selector of [`${BODY} [data-practice-error]:not(:empty)`,`${BODY} :is(p,div):is(.ba-danger,.ba-error):not(:empty)`,`${BODY} .ba-save-errors:not(:empty)`])
    assert.equal(value(selector,"border-inline-start"),"3px solid CanvasText",`${selector} keeps an edge once its hue is gone`);
  assert.equal(value(`${BODY} :is(input,select,textarea)[aria-invalid="true"]`,"border"),"3px double CanvasText");
  assert.equal(value(".ballistic-asphalt .ba-banner","border"),"1px solid CanvasText");
  const harness=`${BODY} :is([data-input="boardingHarness"],[data-link-member])`;
  assert.equal(value(`${harness}:checked::after`,"border-color"),"CanvasText");assert.equal(value(`${harness}:disabled`,"border-color"),"GrayText");
});

test("every element that sets a box-shadow focus band also gets a forced-colors outline",()=>{
  const forcedSelectors=new Set(forcedRules.flatMap(rule=>rule.selectors));
  for(const rule of all.filter(r=>r.media===null&&/^0 0 0/.test(r.decls.get("box-shadow")??"")))
    for(const selector of rule.selectors)assert.ok(forcedSelectors.has(selector),`${selector} loses its box-shadow band in forced colors`);
});

test("system windows are clamped to the viewport and layouts avoid fixed widths for reflow",()=>{
  const clamp=".ballistic-asphalt:where(.application,.record-sheet,#ba-practice-setup):not(.minimized)";
  assert.equal(decl(clamp,"max-width"),"calc(100vw - 1rem)");
  assert.equal(decl(clamp,"max-height"),"calc(100dvh - 1rem)");
  const content=`${clamp} > .window-content`;
  assert.equal(decl(content,"min-height"),"0");assert.equal(decl(content,"overflow-y"),"auto","a height-capped window scrolls rather than clipping");
  for(const rule of all)for(const [property,value] of rule.decls){
    if(/^(min-)?width$|^flex(-basis)?$|^grid-template-columns$/.test(property))
      for(const px of value.match(/\d+(\.\d+)?px/g)??[])assert.ok(parseFloat(px)<=24,`${rule.selectors[0]} ${property}: ${value} fixes a pixel width`);
    if(property==="height")assert.ok(["auto"].includes(value)||/max\(|em|rem/.test(value),`${rule.selectors[0]} height: ${value} clips text when it grows`);
  }
  for(const [selector,property] of [[".ballistic-asphalt .ba-controls","grid-template-columns"],[".ballistic-asphalt .record-groups","grid-template-columns"]])
    assert.match(decl(selector,property),/min\(100%,/,`${selector} collapses to one column below its minimum`);
  assert.match(decl(".ballistic-asphalt .ba-buttons button","flex"),/min\(100%,\s*[\d.]+rem\)/);
});

test("two-column read-only values and record fields stack in narrow containers",()=>{
  const stacked=all.filter(rule=>/^@container\b/.test(rule.media??""));
  assert.ok(stacked.some(rule=>rule.selectors.includes(`${BODY} .ba-readonly-values`)&&rule.decls.get("display")==="block"));
  assert.ok(stacked.some(rule=>rule.selectors.includes(".ballistic-asphalt .record-field")&&rule.decls.get("grid-template-columns")==="minmax(0, 1fr)"));
  assert.equal(decl(BODY,"container-type"),"inline-size");
});

// The three rules below were added after the rendered check (scripts/check-rendered-sheet.mjs) measured the failure each one fixes.
test("every disclosure summary on a record is a full-size target",()=>{
  const summary=`${BODY} summary`;
  assert.equal(decl(summary,"min-height"),"2.75rem","44px at the default text size, and it grows with the text");
  assert.equal(decl(summary,"padding-block"),"0.5rem");
  assert.equal(decl(`${BODY} :is(button,select,input:not([type="checkbox"]))`,"min-height"),"2.75rem");
});
test("a long option or value cannot make a field wider than the sheet",()=>{
  const fields=`${BODY} :is(select,input:not([type="checkbox"]),textarea)`;
  assert.equal(decl(fields,"max-width"),"100%");assert.equal(decl(fields,"min-width"),"0");
});
test("warning paragraphs sit on their own opaque surface in both themes",()=>{
  const warning=`${BODY} :is(p,div):is(.ba-danger,.ba-error):not(:empty,[data-attack-error])`;
  assert.equal(decl(warning,"color"),"var(--ba-error-text)");assert.equal(decl(warning,"background"),"var(--ba-error-bg)");
  assert.equal(decl(warning,"border-inline-start"),"3px solid var(--ba-error-edge)");
  for(const theme of [DARK,LIGHT]){const palette=tokens(theme);assert.ok(ratio(palette["error-text"],palette["error-bg"])>=4.5,`${theme} warning text`);assert.ok(ratio(palette["error-edge"],palette["error-bg"])>=3,`${theme} warning edge`);}
  // The forced-colors rule for the same paragraphs comes later and is no less specific, so it still wins there.
  const forcedRule=all.find(rule=>rule.media==="@media (forced-colors: active)"&&rule.selectors.includes(`${BODY} :is(p,div):is(.ba-danger,.ba-error):not(:empty)`));
  assert.equal(forcedRule.decls.get("color"),"CanvasText");
  const weight=selector=>(selector.match(/\.[\w-]+|\[[^\]]+\]|:not\(|:empty/g)??[]).length;
  assert.ok(weight(":not(:empty,[data-attack-error])")-1<=weight(":not(:empty)"),":not() counts its most specific argument once");
  // Inline field errors keep the surrounding text color, as before.
  assert.equal(decl(`${BODY} .ba-attack-field [data-attack-error]`,"color"),"inherit");
});
test("a refusal posted to chat carries its own surface and edge, in both themes and in forced colors",()=>{
  const card=".ballistic-asphalt > p.ba-error",light=":is(.theme-light .ballistic-asphalt:where(:not(.theme-dark)),.ballistic-asphalt.theme-light) > p.ba-error";
  assert.equal(decl(card,"color"),"var(--ba-error-text)");assert.equal(decl(card,"background"),"var(--ba-error-bg)");
  assert.equal(decl(card,"border-inline-start"),"3px solid var(--ba-error-edge)");assert.equal(decl(card,"overflow-wrap"),"anywhere");
  for(const selector of [card,light]) {
    const [text,surface,edge]=["--ba-error-text","--ba-error-bg","--ba-error-edge"].map(name=>decl(selector,name));
    assert.ok(ratio(text,surface)>=4.5,`${selector}: text ${text} on ${surface}`);assert.ok(ratio(edge,surface)>=3,`${selector}: edge`);
  }
  const forced="@media (forced-colors: active)";
  assert.deepEqual([decl(card,"color",forced),decl(card,"background",forced),decl(card,"border-inline-start",forced)],["CanvasText","Canvas","3px solid CanvasText"]);
  // Reports and pending notices wrap long identifiers instead of widening the chat log.
  assert.equal(decl(".chat-message :is(.ba-result,.ba-command)","overflow-wrap"),"anywhere");
});
// A card is posted outside every sheet window, where the sheets' own summary rules do not reach (found by the rendered check).
test("a chat card's disclosure is a 24px target with the two-band focus ring, also in forced colors",()=>{
  const summary=".ballistic-asphalt.ba-card summary",focus=`${summary}:focus-visible`,forced="@media (forced-colors: active)";
  const rem=value=>Number(/^([\d.]+)rem$/.exec(value)?.[1]);
  assert.ok(rem(decl(summary,"min-height"))*16>=24);assert.equal(decl(summary,"cursor"),"pointer");
  assert.equal(decl(focus,"outline"),"3px solid #faf2de");assert.equal(decl(focus,"box-shadow"),"0 0 0 3px #202936");
  assert.ok(ratio("#faf2de","#202936")>=3);
  assert.deepEqual([decl(focus,"outline",forced),decl(focus,"box-shadow",forced)],["3px solid Highlight","none"]);
});
test("a window whose content is itself the Tab stop shows the two-band focus ring",()=>{
  const content=".ballistic-asphalt:where(.application,.record-sheet,#ba-practice-setup):not(.minimized) > .window-content:focus-visible";
  assert.equal(decl(content,"outline"),"3px solid #faf2de");assert.equal(decl(content,"outline-offset"),"-3px","drawn inside, so the window's own clipping cannot hide it");
  assert.equal(decl(content,"box-shadow"),"inset 0 0 0 6px #202936");assert.ok(ratio("#faf2de","#202936")>=3);
  assert.equal(decl(content,"outline","@media (forced-colors: active)"),"3px solid Highlight");
});
