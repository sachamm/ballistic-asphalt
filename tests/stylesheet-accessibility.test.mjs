// SPDX-License-Identifier: GPL-3.0-only
// Static checks over the ordered system stylesheets: palette contrast, forced-colors coverage and reflow guards.
// These read the CSS source only. They do not render a page, emulate high-contrast mode or zoom a browser.
import {test} from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";

const manifest=JSON.parse(await readFile(new URL("../system.json",import.meta.url),"utf8"));
const EXPECTED_STYLES=[
  "styles/tokens.css",
  "styles/layout.css",
  "styles/controls.css",
  "styles/tabs.css",
  "styles/components.css",
  "styles/tactical-bar.css",
  "styles/driver-hub.css",
  "styles/blueprint.css",
  "styles/catalogue.css",
  "styles/chat.css",
  "styles/forced-colors.css"
];
const styleFiles=await Promise.all(manifest.styles.map(async file=>({file,source:await readFile(new URL(`../${file}`,import.meta.url),"utf8")})));
const css=styleFiles.map(entry=>entry.source).join("\n");

/** Parse into nested {prelude, decls, children} blocks; enough for these hand-written stylesheets. */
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
const DARK=".ballistic-asphalt",LIGHT=":is(.theme-light .ballistic-asphalt:where(:not(.theme-dark)),.ballistic-asphalt.theme-light)";
const tokens=selector=>{const rule=all.find(r=>r.media===null&&r.selectors.length===1&&r.selectors[0]===selector&&r.decls.has("--ba-button-bg"));assert.ok(rule,`palette for ${selector}`);
  return Object.fromEntries([...rule.decls].filter(([k])=>k.startsWith("--ba-")).map(([k,v])=>[k.slice(5),v]));};

function reflowGuardProblems(parsedRules) {
  const problems=[];
  for(const rule of parsedRules)for(const [property,value] of rule.decls){
    if(/^(min-)?width$|^flex(-basis)?$|^grid-template-columns$/.test(property))
      for(const px of value.match(/\d+(\.\d+)?px/g)??[])if(parseFloat(px)>24)problems.push(`${rule.selectors[0]} ${property}: ${value} fixes a pixel width`);
    if(property==="height"&&!(["auto"].includes(value)||/max\(|em|rem/.test(value)))
      problems.push(`${rule.selectors[0]} height: ${value} clips text when it grows`);
  }
  return problems;
}

test("manifest.styles loads the ordered 11-file CSS split ending with a single forced-colors block",()=>{
  assert.deepEqual(manifest.styles,EXPECTED_STYLES);
  for(const {file,source} of styleFiles){
    const header=source.split("\n",5);
    assert.ok(header.some(line=>line.includes("SPDX-License-Identifier: GPL-3.0-only")),`${file} SPDX header`);
    const code=source.replace(/\/\*[\s\S]*?\*\//g,"");
    assert.equal((code.match(/{/g)??[]).length,(code.match(/}/g)??[]).length,`${file} balanced braces`);
    assert.doesNotMatch(code,/@layer\b/i,`${file} avoids @layer`);
    assert.doesNotMatch(code,/\bcurrentColor\b/i,`${file} avoids currentColor`);
    assert.doesNotMatch(code,/forced-color-adjust/i,`${file} avoids forced-color-adjust`);
    const blocks=parse(source);
    for(const block of blocks)if(block.prelude.startsWith("@"))
      for(const child of block.children)assert.ok(!child.prelude.startsWith("@"),`${file} keeps 1-level @-rules`);
    if(file!=="styles/forced-colors.css")
      assert.equal(blocks.filter(b=>b.prelude==="@media (forced-colors: active)").length,0,`${file} must not declare forced-colors`);
  }
  const forced=top.filter(item=>item.prelude==="@media (forced-colors: active)");
  assert.equal(forced.length,1,"a single forced-colors block keeps overrides in one place");
  assert.equal(top.at(-1),forced[0],"the forced-colors block must come after every rule it overrides");
});

const REQUIRED_TOKENS=[
  "surface-canvas","surface-base","surface-raised","surface-inset",
  "text-primary","text-muted",
  "border-subtle","border-strong","accent-primary","stripe",
  "button-bg","button-hover","button-active","button-text","button-edge",
  "button-disabled-bg","button-disabled-text","button-disabled-edge",
  "input-bg","input-text","input-edge",
  "tab-bg","tab-hover","tab-text","tab-border",
  "tab-active-bg","tab-active-text","tab-active-indicator",
  "error-bg","error-text","error-edge",
  "status-ok-bg","status-ok-text","status-ok-edge",
  "status-warn-bg","status-warn-text","status-warn-edge",
  "status-crit-bg","status-crit-text","status-crit-edge",
  "status-info-bg","status-info-text","status-info-edge",
  "status-dead-bg","status-dead-text","status-dead-edge",
  "metal-bg","metal-text","metal-edge",
  "gauge-track","gauge-border","gauge-fill-ok","gauge-fill-warn","gauge-fill-danger",
  "svg-hull-fill","svg-hull-stroke","svg-hull-text","svg-hull-selected",
  "svg-armor-ok","svg-armor-warn","svg-armor-danger","svg-armor-zero",
  "slot-track","slot-fill","slot-edge","slot-fill-text","slot-fraction-tick",
  "slot-over-bg","slot-over-text","slot-over-edge",
  "rail-bg","rail-badge-bg","rail-text","rail-edge",
  "drag-valid-bg","drag-valid-edge","drag-valid-text",
  "drag-invalid-bg","drag-invalid-edge","drag-invalid-text",
  "bay-hover-bg","bay-hover-edge",
  "crate-bg","crate-text","crate-arrow",
  "arc-active-fill","arc-active-stroke","arc-blocked-stroke",
  "cat-badge-bg","cat-badge-text","cat-military-bg","cat-military-text",
  "cat-delta-ok","cat-delta-warn","cat-delta-crit",
  "hud-bg","hud-edge",
  "chat-bg","chat-text","chat-border","chat-kicker","chat-accent",
  "elevation-ground","elevation-path","elevation-water","elevation-danger","elevation-ok"
];

test("dark and light palettes define all 102 spec tokens plus 5 Side-Elevation tokens with opaque hex colors",()=>{
  const dark=tokens(DARK),light=tokens(LIGHT);
  assert.deepEqual(Object.keys(light).sort(),Object.keys(dark).sort());
  assert.equal(Object.keys(dark).length,REQUIRED_TOKENS.length);
  for(const name of REQUIRED_TOKENS)assert.ok(name in dark,`missing token --ba-${name}`);
  for(const [name,value] of [...Object.entries(dark),...Object.entries(light)])assert.match(value,/^#[0-9a-f]{6}$/i,`${name} is opaque`);
});

for(const [theme,selector] of [["dark",DARK],["light",LIGHT]]) test(`${theme} palette meets unrounded text, non-text, slot-edge and Side-Elevation contrast thresholds`,()=>{
  const t=tokens(selector);
  for(const bg of ["surface-canvas","surface-base","surface-raised","surface-inset"]){
    assert.ok(ratio(t["text-primary"],t[bg])>=7,`text-primary on ${bg}`);
    assert.ok(ratio(t["text-muted"],t[bg])>=4.5,`text-muted on ${bg}`);
  }
  for(const bg of ["button-bg","button-hover","button-active"])assert.ok(ratio(t["button-text"],t[bg])>=7,`button text on ${bg}`);
  assert.ok(ratio(t["button-disabled-text"],t["button-disabled-bg"])>=4.5,"disabled text");
  assert.ok(ratio(t["button-edge"],t["button-bg"])>=3,"button edge");
  assert.ok(ratio(t["button-disabled-edge"],t["button-disabled-bg"])>=3,"disabled edge");
  assert.ok(ratio(t["input-text"],t["input-bg"])>=7,"input text");
  assert.ok(ratio(t["input-edge"],t["input-bg"])>=3,"input edge");
  assert.ok(ratio(t["tab-text"],t["tab-bg"])>=7,"tab text");
  assert.ok(ratio(t["tab-text"],t["tab-hover"])>=7,"tab hover text");
  assert.ok(ratio(t["tab-active-text"],t["tab-active-bg"])>=7,"tab active text");
  assert.ok(ratio(t["tab-active-indicator"],t["tab-active-bg"])>=3,"tab active indicator");
  assert.ok(ratio(t["error-text"],t["error-bg"])>=4.5,"error text");
  assert.ok(ratio(t["error-edge"],t["error-bg"])>=3,"error border");
  for(const kind of ["ok","warn","crit","info","dead"]){
    assert.ok(ratio(t[`status-${kind}-text`],t[`status-${kind}-bg`])>=4.5,`status-${kind} text`);
    assert.ok(ratio(t[`status-${kind}-edge`],t[`status-${kind}-bg`])>=3,`status-${kind} edge`);
  }
  assert.ok(ratio(t["metal-text"],t["metal-bg"])>=4.5,"metal text");
  assert.ok(ratio(t["metal-edge"],t["metal-bg"])>=3,"metal edge");
  for(const prop of ["gauge-border","gauge-fill-ok","gauge-fill-warn","gauge-fill-danger"])
    assert.ok(ratio(t[prop],t["gauge-track"])>=3,`${prop} on gauge-track`);
  assert.ok(ratio(t["svg-hull-text"],t["svg-hull-fill"])>=7,"svg hull text");
  for(const prop of ["svg-hull-stroke","svg-hull-selected","svg-armor-ok","svg-armor-warn","svg-armor-danger","svg-armor-zero"])
    assert.ok(ratio(t[prop],t["svg-hull-fill"])>=3,`${prop} on svg-hull-fill`);
  assert.ok(ratio(t["border-subtle"],t["slot-track"])>=4.5,"slot track outer border");
  assert.ok(ratio(t["slot-edge"],t["slot-track"])>=5,"slot-edge on slot-track");
  assert.ok(ratio(t["slot-edge"],t["slot-fill"])>=5,"slot-edge on slot-fill");
  assert.ok(ratio(t["slot-fill-text"],t["slot-fill"])>=7,"slot-fill text");
  assert.ok(ratio(t["slot-fraction-tick"],t["slot-fill"])>=3,"slot fraction tick");
  assert.ok(ratio(t["slot-over-text"],t["slot-over-bg"])>=4.5,"slot-over text");
  assert.ok(ratio(t["slot-over-edge"],t["slot-over-bg"])>=3,"slot-over edge");
  assert.ok(ratio(t["rail-text"],t["rail-badge-bg"])>=4.5,"rail badge text");
  assert.ok(ratio(t["rail-edge"],t["rail-bg"])>=3,"rail edge");
  for(const state of ["valid","invalid"]){
    assert.ok(ratio(t[`drag-${state}-text`],t[`drag-${state}-bg`])>=4.5,`drag-${state} text`);
    assert.ok(ratio(t[`drag-${state}-edge`],t[`drag-${state}-bg`])>=3,`drag-${state} edge`);
  }
  assert.ok(ratio(t["bay-hover-edge"],t["bay-hover-bg"])>=3,"bay-hover edge");
  assert.ok(ratio(t["crate-text"],t["crate-bg"])>=7,"crate text");
  assert.ok(ratio(t["crate-arrow"],t["crate-bg"])>=3,"crate arrow");
  assert.ok(ratio(t["arc-active-stroke"],t["arc-active-fill"])>=3,"arc active stroke");
  assert.ok(ratio(t["arc-blocked-stroke"],t["arc-active-fill"])>=3,"arc blocked stroke");
  assert.ok(ratio(t["cat-badge-text"],t["cat-badge-bg"])>=4.5,"catalogue badge text");
  assert.ok(ratio(t["cat-military-text"],t["cat-military-bg"])>=4.5,"catalogue military badge text");
  for(const kind of ["ok","warn","crit"])assert.ok(ratio(t[`cat-delta-${kind}`],t["surface-base"])>=7,`cat-delta-${kind} on surface-base`);
  assert.ok(ratio(t["hud-edge"],t["hud-bg"])>=3,"hud edge");
  assert.ok(ratio(t["chat-text"],t["chat-bg"])>=7,"chat text");
  assert.ok(ratio(t["chat-kicker"],t["chat-bg"])>=4.5,"chat kicker");
  assert.ok(ratio(t["chat-border"],t["chat-bg"])>=3,"chat border");
  assert.ok(ratio(t["chat-accent"],t["chat-bg"])>=3,"chat accent");
  for(const stroke of ["elevation-ground","elevation-path","elevation-water","elevation-danger","elevation-ok"])
    assert.ok(ratio(t[stroke],t["surface-inset"])>=3,`${stroke} graphical stroke on surface-inset`);
});

test("unrounded boundary ratios match the spec measurements before rounding (4.5754, 8.5761, 4.4565)",()=>{
  const dark=tokens(DARK),light=tokens(LIGHT);
  const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<0.0005,`${actual} !== ${expected}`);
  const lightSlotTrackBorder=ratio(light["border-subtle"],light["slot-track"]);
  near(lightSlotTrackBorder,4.5754);
  assert.ok(lightSlotTrackBorder>=4.5,"unrounded light slot-track border meets 4.5");
  const darkCatDeltaWarn=ratio(dark["cat-delta-warn"],dark["surface-base"]);
  near(darkCatDeltaWarn,8.5761);
  assert.ok(darkCatDeltaWarn>=7,"unrounded dark cat-delta-warn meets 7.0");
  const lightElevationOk=ratio(light["elevation-ok"],light["surface-inset"]);
  near(lightElevationOk,4.4565);
  assert.ok(lightElevationOk>=3&&lightElevationOk<4.5,"unrounded light elevation-ok passes 3.0 graphical threshold and stays below 4.5 text threshold");
});

test("practice error alerts use the opaque error tokens rather than inherited colors",()=>{
  const selector=".ballistic-asphalt .record-body [data-practice-error]:not(:empty)";
  assert.equal(decl(selector,"color"),"var(--ba-error-text)");
  assert.equal(decl(selector,"background"),"var(--ba-error-bg)");
  assert.equal(decl(selector,"border-inline-start"),"3px solid var(--ba-error-edge)");
  assert.doesNotMatch(css,/currentColor/i,"a currentColor edge inherits whatever text color the host theme supplies");
});

test("fixed banner and focus colors keep their measured ratios",()=>{
  const banner=".ballistic-asphalt .ba-banner",bg=decl(banner,"background");
  assert.ok(ratio(decl(banner,"color"),bg)>=7);assert.ok(ratio(decl(".ballistic-asphalt .ba-kicker","color"),bg)>=4.5);
  assert.ok(ratio(decl(".ballistic-asphalt .ba-banner .ba-danger","color"),bg)>=7);
  const focus=".ballistic-asphalt .record-body .ba-banner:focus";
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

test("forced-colors mode covers borders, focus rings, disabled, error states and inline SVGs",()=>{
  const F="@media (forced-colors: active)",value=(selector,property)=>decl(selector,property,F);
  assert.equal(value(".ballistic-asphalt .record-body button","border-color"),"ButtonText");
  for(const selector of [".ballistic-asphalt .record-body button:disabled",".ballistic-asphalt .record-body :is(input,select,textarea):disabled"]){
    assert.equal(value(selector,"color"),"GrayText");assert.equal(value(selector,"border-color"),"GrayText");
    assert.equal(value(selector,"border-style"),"dashed","disabled keeps a non-color cue");
  }
  for(const selector of [
    ".ballistic-asphalt .record-body button:focus",
    ".ballistic-asphalt .record-body :is(button,input,select,textarea,summary,[data-focus-key]):focus-visible",
    ".ballistic-asphalt .record-body .ba-banner:focus",
    ".ballistic-asphalt .ba-tablist [role=\"tab\"]:focus-visible",
    ".ballistic-asphalt [role=\"tabpanel\"]:focus-visible",
    ".ballistic-asphalt.ba-card summary:focus-visible"
  ]){
    assert.equal(value(selector,"outline"),"3px solid Highlight",selector);assert.equal(value(selector,"box-shadow"),"none");
    assert.equal(value(selector,"outline-offset"),"3px",`${selector}: the ring sits outside the control`);
    assert.ok(find(selector).length>0,`${selector} also has a normal-mode focus rule`);
  }
  for(const selector of [".ballistic-asphalt .record-body [data-practice-error]:not(:empty)",".ballistic-asphalt .record-body :is(p,div):is(.ba-danger,.ba-error):not(:empty)",".ballistic-asphalt .record-body .ba-save-errors:not(:empty)"])
    assert.equal(value(selector,"border-inline-start"),"3px solid CanvasText",`${selector} keeps an edge once its hue is gone`);
  assert.equal(value(".ballistic-asphalt .record-body :is(input,select,textarea)[aria-invalid=\"true\"]","border"),"3px double CanvasText");
  assert.equal(value(".ballistic-asphalt .ba-banner","border"),"1px solid CanvasText");
  const harness=".ballistic-asphalt .record-body :is([data-input=\"boardingHarness\"],[data-link-member])";
  assert.equal(value(`${harness}:checked::after`,"border-color"),"CanvasText");assert.equal(value(`${harness}:disabled`,"border-color"),"GrayText");
  // Inline icons (.ba-icon / .ba-icon__dot), Side-Elevation, Catalogue arc glyphs and phase pips remap cleanly.
  assert.equal(value(".ballistic-asphalt .ba-icon","stroke"),"CanvasText");
  assert.equal(value(".ballistic-asphalt .ba-icon .ba-icon__dot","fill"),"CanvasText");
  assert.equal(value(".ballistic-asphalt button .ba-icon","stroke"),"ButtonText");
  assert.equal(value(".ballistic-asphalt button:disabled .ba-icon","stroke"),"GrayText");
  assert.equal(value(".ballistic-asphalt [role=\"tab\"][aria-selected=\"true\"] .ba-icon","stroke"),"SelectedItemText");
  assert.equal(value(".ballistic-asphalt .ba-elevation__path","stroke"),"Highlight");
  assert.equal(value(".ballistic-asphalt .ba-elevation__ground","stroke"),"CanvasText");
  assert.equal(value(".ballistic-asphalt .ba-cat-glyph__arc","stroke"),"Highlight");
  assert.equal(value(".ballistic-asphalt .ba-phase-pip__dot--move","fill"),"Highlight");
});

test("every element that sets a box-shadow focus band also gets a forced-colors outline",()=>{
  const forcedSelectors=new Set(forcedRules.flatMap(rule=>rule.selectors));
  for(const rule of all.filter(r=>r.media===null&&/^0 0 0/.test(r.decls.get("box-shadow")??"")))
    for(const selector of rule.selectors)assert.ok(forcedSelectors.has(selector),`${selector} loses its box-shadow band in forced colors`);
});

test("system windows are clamped to the viewport and layouts avoid fixed widths and fixed heights for reflow",()=>{
  const clamp=".ballistic-asphalt:where(.application,.record-sheet,#ba-practice-setup):not(.minimized)";
  assert.equal(decl(clamp,"max-width"),"calc(100vw - 1rem)");
  assert.equal(decl(clamp,"max-height"),"calc(100dvh - 1rem)");
  const content=`${clamp} > .window-content`;
  assert.equal(decl(content,"min-height"),"0");assert.equal(decl(content,"overflow-y"),"auto","a height-capped window scrolls rather than clipping");
  assert.deepEqual(reflowGuardProblems(all),[]);
  for(const [selector,property] of [[".ballistic-asphalt .ba-controls","grid-template-columns"],[".ballistic-asphalt .record-groups","grid-template-columns"]])
    assert.match(decl(selector,property),/min\(100%,/,`${selector} collapses to one column below its minimum`);
  assert.match(decl(".ballistic-asphalt .ba-buttons button","flex"),/min\(100%,\s*[\d.]+rem\)/);
});

test("docked tactical bar padding-block-end and vertical camera clearance pass the reflow guard while fixed heights are rejected",()=>{
  assert.equal(decl("body.ba-bar-docked","padding-block-end"),"min(var(--ba-dock-height, 2.75rem), var(--ba-resting-bar-height, 2.75rem))");
  assert.equal(decl("body.ba-bar-docked #camera-views.vertical","min-height"),"0");
  const validFixture=rules(parse(`
    body.ba-bar-docked { padding-block-end: min(var(--ba-dock-height, 2.75rem), var(--ba-resting-bar-height, 2.75rem)); }
    body.ba-bar-docked #camera-views.vertical { min-height: 0; }
  `));
  assert.deepEqual(reflowGuardProblems(validFixture),[]);
  const badFixedHeight=rules(parse(`.ballistic-asphalt .ba-fixed-box { height: 48px; }`));
  assert.equal(reflowGuardProblems(badFixedHeight).length,1);
  assert.match(reflowGuardProblems(badFixedHeight)[0],/height: 48px/);
  const badFixedWidth=rules(parse(`.ballistic-asphalt .ba-fixed-box { width: 120px; }`));
  assert.equal(reflowGuardProblems(badFixedWidth).length,1);
  assert.match(reflowGuardProblems(badFixedWidth)[0],/width: 120px/);
});

test("two-column read-only values, record fields, blueprint layout and catalogue compare stack in narrow containers",()=>{
  const stacked=all.filter(rule=>/^@container\b/.test(rule.media??""));
  assert.ok(stacked.some(rule=>rule.selectors.includes(".ballistic-asphalt .record-body .ba-readonly-values")&&rule.decls.get("display")==="block"));
  assert.ok(stacked.some(rule=>rule.selectors.includes(".ballistic-asphalt .record-field")&&rule.decls.get("grid-template-columns")==="minmax(0, 1fr)"));
  assert.ok(stacked.some(rule=>rule.selectors.includes(".ballistic-asphalt .ba-blueprint__layout")&&rule.decls.get("grid-template-columns")==="minmax(0, 1fr)"));
  assert.equal(decl(".ballistic-asphalt .record-body","container-type"),"inline-size");
  assert.equal(decl(".ballistic-asphalt .ba-blueprint","container-type"),"inline-size");
  // The narrow catalogue compare override must appear after the base declaration so it is not overridden at <= 32rem.
  const baseCompare=all.findIndex(rule=>rule.media===null&&rule.selectors.includes(".ballistic-asphalt .ba-catalogue-compare")&&rule.decls.has("grid-template-columns"));
  const narrowCompare=all.findIndex(rule=>rule.media==="@container (max-width: 32rem)"&&rule.selectors.includes(".ballistic-asphalt .ba-catalogue-compare")&&rule.decls.get("grid-template-columns")==="minmax(0, 1fr)");
  assert.ok(baseCompare>=0&&narrowCompare>baseCompare,"@container (max-width: 32rem) compare rule overrides base compare grid");
});

// The three rules below were added after the rendered check (scripts/check-rendered-sheet.mjs) measured the failure each one fixes.
test("every disclosure summary on a record or chat card is a full-size target",()=>{
  const summary=".ballistic-asphalt .record-body summary";
  assert.equal(decl(summary,"min-height"),"2.75rem","44px at the default text size, and it grows with the text");
  assert.equal(decl(summary,"padding-block"),"0.5rem");
  assert.equal(decl(".ballistic-asphalt .record-body :is(button,select,input:not([type=\"checkbox\"]))","min-height"),"2.75rem");
  const chatSummary=".ballistic-asphalt.ba-card summary";
  assert.equal(decl(chatSummary,"min-height"),"2.75rem");
  assert.equal(decl(chatSummary,"padding-block"),"0.5rem");
});
test("a long option or value cannot make a field wider than the sheet",()=>{
  const fields=".ballistic-asphalt .record-body :is(select,input:not([type=\"checkbox\"]),textarea)";
  assert.equal(decl(fields,"max-width"),"100%");assert.equal(decl(fields,"min-width"),"0");
});
test("warning paragraphs sit on their own opaque surface in both themes",()=>{
  const warning=".ballistic-asphalt .record-body :is(p,div):is(.ba-danger,.ba-error):not(:empty,[data-attack-error])";
  assert.equal(decl(warning,"color"),"var(--ba-error-text)");assert.equal(decl(warning,"background"),"var(--ba-error-bg)");
  assert.equal(decl(warning,"border-inline-start"),"3px solid var(--ba-error-edge)");
  for(const theme of [DARK,LIGHT]){const palette=tokens(theme);assert.ok(ratio(palette["error-text"],palette["error-bg"])>=4.5,`${theme} warning text`);assert.ok(ratio(palette["error-edge"],palette["error-bg"])>=3,`${theme} warning edge`);}
  // The forced-colors rule for the same paragraphs comes later and is no less specific, so it still wins there.
  const forcedRule=all.find(rule=>rule.media==="@media (forced-colors: active)"&&rule.selectors.includes(".ballistic-asphalt .record-body :is(p,div):is(.ba-danger,.ba-error):not(:empty)"));
  assert.equal(forcedRule.decls.get("color"),"CanvasText");
  const weight=selector=>(selector.match(/\.[\w-]+|\[[^\]]+\]|:not\(|:empty/g)??[]).length;
  assert.ok(weight(":not(:empty,[data-attack-error])")-1<=weight(":not(:empty)"),":not() counts its most specific argument once");
  // Inline field errors keep the surrounding text color, as before.
  assert.equal(decl(".ballistic-asphalt .record-body .ba-attack-field [data-attack-error]","color"),"inherit");
});
test("chat cards, provenance blocks and refusals carry opaque surfaces and edges in both themes and forced colors",()=>{
  const card=".ballistic-asphalt > p.ba-error";
  assert.equal(decl(card,"color"),"var(--ba-error-text)");assert.equal(decl(card,"background"),"var(--ba-error-bg)");
  assert.equal(decl(card,"border-inline-start"),"3px solid var(--ba-error-edge)");assert.equal(decl(card,"overflow-wrap"),"anywhere");
  for(const selector of [DARK,LIGHT]) {
    const palette=tokens(selector);
    assert.ok(ratio(palette["error-text"],palette["error-bg"])>=4.5,`${selector}: error text`);
    assert.ok(ratio(palette["error-edge"],palette["error-bg"])>=3,`${selector}: error edge`);
    assert.ok(ratio(palette["chat-text"],palette["chat-bg"])>=7,`${selector}: chat text`);
    assert.ok(ratio(palette["chat-kicker"],palette["chat-bg"])>=4.5,`${selector}: chat kicker`);
  }
  const forced="@media (forced-colors: active)";
  assert.deepEqual([decl(card,"color",forced),decl(card,"background",forced),decl(card,"border-inline-start",forced)],["CanvasText","Canvas","3px solid CanvasText"]);
  assert.equal(decl(".ballistic-asphalt .ba-card__provenance","overflow-wrap"),"anywhere");
  assert.equal(decl(".ballistic-asphalt .ba-card__provenance","background",forced),"Canvas");
  // Reports and pending notices wrap long identifiers instead of widening the chat log.
  assert.equal(decl(".chat-message :is(.ba-result,.ba-command)","overflow-wrap"),"anywhere");
});
test("a window whose content is itself the Tab stop shows the two-band focus ring",()=>{
  const content=".ballistic-asphalt:where(.application,.record-sheet,#ba-practice-setup):not(.minimized) > .window-content:focus-visible";
  assert.equal(decl(content,"outline"),"3px solid #faf2de");assert.equal(decl(content,"outline-offset"),"-3px","drawn inside, so the window's own clipping cannot hide it");
  assert.equal(decl(content,"box-shadow"),"inset 0 0 0 6px #202936");assert.ok(ratio("#faf2de","#202936")>=3);
  assert.equal(decl(content,"outline","@media (forced-colors: active)"),"3px solid Highlight");
});
