// SPDX-License-Identifier: GPL-3.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import {assetRecordProblems,staticSvgAndColorIssues} from "../scripts/content-rules.mjs";
import {FAMILY_ICONS,ICON_NAMES,ICON_SHAPES,familyIcon,hasIcon,icon} from "../module/sheets/icons.mjs";
import {vehicleFamily} from "../module/rules/vehicles.mjs";
import {BODIES} from "../module/rules/construction.mjs";

const bytes=name=>readFileSync(new URL(`../${name}`,import.meta.url));
const SIZES={trike:[150,300],bus:[150,450],truck:[150,450],tractor:[150,450],trailer:[150,450],boat:[150,300],hovercraft:[150,300],helicopter:[150,300],component:[128,128]};
const files=Object.keys(SIZES).map(name=>`assets/${name}.svg`);
const record=bytes("assets/SOURCES.md").toString("utf8");
const SPDX="SPDX-License-Identifier: GPL-3.0-only";

// What static markup may not hold: code, event handlers, references that load or reuse other content, and embedded files.
const BANNED=[
  [/<\s*script/i,"a script element"],
  [/\son[a-z]+\s*=/i,"an event handler attribute"],
  [/<\s*use\b/i,"a use element"],
  [/\b(?:xlink:)?href\s*=/i,"a link or reference"],
  [/data:/i,"a data: URI"],
  [/javascript:/i,"a javascript: URI"],
  [/<\s*(?:foreignObject|iframe|image|img|style|animate|set|a)\b/i,"an embedding, styling or animation element"],
  [/url\s*\(/i,"a url() reference"],
  [/<!(?:DOCTYPE|ENTITY)/i,"a document type or entity declaration"],
  [/https?:\/\/(?!www\.w3\.org\/2000\/svg")/i,"an outside address"]
];
const banned=text=>BANNED.filter(([pattern])=>pattern.test(text)).map(([,what])=>what);
// Only plain shapes; the allow-list catches anything the ban list did not name.
const SHAPES=new Set(["svg","path","rect","circle","ellipse","line","polygon","polyline","g"]);
const elements=text=>[...text.replace(/<!--[\s\S]*?-->/g,"").matchAll(/<\s*([A-Za-z][\w:-]*)/g)].map(match=>match[1]);

test("the ban list notices each kind of unsafe markup",()=>{
  for(const sample of [`<script>x</script>`,`<svg onload="x()">`,`<rect onclick = "x">`,`<use href="#a"/>`,`<use xlink:href="a.svg#b"/>`,`<image href="data:image/png;base64,AA"/>`,`<a href="javascript:x">`,`<foreignObject>`,`<style>`,`<rect fill="url(#g)"/>`,`<!DOCTYPE svg [<!ENTITY x "y">]>`,`<path d="" xmlns:x="https://example.com/"/>`])assert(banned(sample).length>0,sample);
  assert.deepEqual(banned(`<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"><path d="M0 0h1" stroke-linejoin="round"/></svg>`),[]);
});

for(const file of files) {
  const name=file.slice("assets/".length,-".svg".length),[width,height]=SIZES[name];
  test(`${file} is a static, licensed picture of the right size`,()=>{
    const raw=bytes(file),text=raw.toString("utf8");
    assert(!raw.includes(13),"line endings must be LF, or the recorded checksum drifts between machines");
    assert(text.startsWith(`<!-- ${SPDX} -->\n<svg xmlns="http://www.w3.org/2000/svg" `),"the first line names the license and the second opens the picture");
    assert(text.trimEnd().endsWith("</svg>"));
    assert.equal(text.match(/<svg\b/g).length,1);
    const open=/<svg\b[^>]*>/.exec(text)[0];
    assert.equal(/\swidth="(\d+)"/.exec(open)?.[1],String(width));
    assert.equal(/\sheight="(\d+)"/.exec(open)?.[1],String(height));
    assert.equal(/\sviewBox="([^"]+)"/.exec(open)?.[1],`0 0 ${width} ${height}`);
    assert.deepEqual(banned(text),[]);
    assert.deepEqual(elements(text).filter(tag=>!SHAPES.has(tag)),[]);
  });
}

test("each new picture has one complete seven-column row whose checksum is that of the file",()=>{
  const lines=record.split(/\r?\n/).filter(line=>line.trim().startsWith("|")).map(line=>line.trim().replace(/^\||\|$/g,"").split("|").map(cell=>cell.trim()));
  assert.deepEqual(lines[0],["File","Made by","Date","First commit","Derived from","License","SHA-256"]);
  for(const file of files) {
    const rows=lines.filter(row=>row[0]===`\`${file}\``);
    assert.equal(rows.length,1,`${file} needs exactly one row`);
    const [,madeBy,date,commit,derived,license,digest]=rows[0];
    assert.equal(rows[0].length,7);
    assert(madeBy.length>0&&commit.length>0);
    assert.match(date,/^\d{4}-\d{2}-\d{2}$/);
    assert.equal(derived,"Nothing");
    assert.equal(license,"GPL-3.0-only");
    assert.equal(digest,`\`${createHash("sha256").update(bytes(file)).digest("hex")}\``,`${file} changed after its row was written`);
  }
});

test("the repository's own asset rule accepts the record and rejects a changed picture",()=>{
  const all=new Map([["assets/SOURCES.md",bytes("assets/SOURCES.md")],...[...record.matchAll(/`(assets\/[^`]+)`/g)].map(([,name])=>[name,bytes(name)])]);
  assert.deepEqual(assetRecordProblems(all),[]);
  all.set(files[0],Buffer.concat([all.get(files[0]),Buffer.from("\n")]));
  assert.deepEqual(assetRecordProblems(all),[`${files[0]}: differs from the file recorded in assets/SOURCES.md`]);
});

test("the icon module is licensed, static, avoids currentColor and exports directly",()=>{
  const source=bytes("module/sheets/icons.mjs").toString("utf8");
  assert(source.startsWith(`// ${SPDX}\n`));
  assert.deepEqual(banned(source),[]);
  assert.doesNotMatch(source,/\bcurrentColor\b/i,"icons style through semantic CSS classes rather than currentColor");
  assert(!/^\s*import\b/m.test(source),"the module stands alone");
  assert(!/export\s*\{|export\s*\*|export\s+default|export\s+(?:const|let|var)\s*[{[]/.test(source),"direct named exports only");
});

test("every glyph is hidden decoration built from plain shapes on the 24-unit grid using semantic CSS classes",()=>{
  assert(ICON_NAMES.length>0&&Object.isFrozen(ICON_SHAPES)&&Object.isFrozen(ICON_NAMES));
  assert.deepEqual(ICON_NAMES,Object.keys(ICON_SHAPES));
  for(const name of ICON_NAMES) {
    assert.match(name,/^[a-z][A-Za-z]*$/);
    const markup=icon(name);
    assert.match(markup,/^<svg class="ba-icon ba-icon-[A-Za-z]+" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false">/,name);
    assert(markup.endsWith("</svg>")&&markup.match(/<svg\b/g).length===1,name);
    assert.deepEqual(banned(markup),[],name);
    assert.deepEqual(elements(markup).filter(tag=>!SHAPES.has(tag)),[],name);
    assert(!/#[0-9a-f]{3,8}\b|rgb\(|currentColor/i.test(markup),`${name} must use CSS classes rather than inline color literals or currentColor`);
    assert(!/\s(?:fill|stroke)=/i.test(markup),`${name} must style fill and stroke through .ba-icon and .ba-icon__dot classes`);
    // Every coordinate stays inside the grid.
    for(const [,value]of ICON_SHAPES[name].matchAll(/\s(?:x|y|cx|cy)="([\d.]+)"/g))assert(Number(value)>=0&&Number(value)<=24,name);
  }
  for(const dotIcon of ["warning","info","dice"])assert.match(icon(dotIcon),/<circle class="ba-icon__dot" /,`${dotIcon} marks its dots with .ba-icon__dot`);
  assert.equal(new Set(Object.values(ICON_SHAPES)).size,ICON_NAMES.length,"no two names share a drawing");
});

test("icon() refuses anything that is not a known name and a positive size",()=>{
  assert.match(icon("armor",{size:24}),/width="24" height="24"/);
  assert.match(icon("armor",{size:12.5}),/width="12.5" height="12.5"/);
  for(const name of ["","nope","toString","__proto__","constructor",`x"><script>`,undefined,null,7,{}])assert.throws(()=>icon(name),/Unknown icon/);
  for(const size of [0,-1,NaN,Infinity,"16",`16" onload="x`,null])assert.throws(()=>icon("armor",{size}),/positive number/);
  assert(hasIcon("armor")&&!hasIcon("hasOwnProperty")&&!hasIcon(undefined));
});

test("the repository static SVG and currentColor guard allows quoted local #use refs and rejects external or unsafe markup",()=>{
  assert.deepEqual(staticSvgAndColorIssues("module/sheets/example.mjs",`<svg><use href="#local-symbol"/><use xlink:href='#other-symbol'/><use data-href="external.svg#ignored" href="#local"/><use aria-label="A > B" href="#local"/><use aria-label="href='external.svg#ignored'" href="#local"/></svg>`),[]);
  assert.deepEqual(staticSvgAndColorIssues("styles/example.css",".ba-x { color: var(--ba-text-primary); }"),[]);
  assert.equal(staticSvgAndColorIssues("styles/example.css",".ba-x { stroke: currentColor; }").length,1);
  assert.equal(staticSvgAndColorIssues("module/sheets/icons.mjs",`<svg stroke="currentColor"></svg>`).length,1);
  for(const bad of [
    `<svg><use href="external.svg#a"/></svg>`,
    `<svg><use xlink:href='https://example.com/a.svg#b'/></svg>`,
    `<svg><use href=external.svg#c/></svg>`,
    `<svg><use aria-label="A > B" href="external.svg#icon"/></svg>`,
    `<svg><use aria-label='A > B' xlink:href='external.svg#icon'/></svg>`,
    `<svg aria-label="A /> B"><use href="external.svg#icon"/></svg>`,
    `<svg><use href="external.svg#a" xlink:href="#local"/></svg>`,
    `<svg><use xlink:href="#local" href="external.svg#a"/></svg>`,
    `<svg><use href="#local" xlink:href="external.svg#a"/></svg>`,
    `<svg><svg></svg><script>alert(1)</script></svg>`,
    `<svg><script>alert(1)</script></svg>`,
    `<svg onload="x()"></svg>`,
    `<svg><image href="data:image/png;base64,AA"/></svg>`
  ])assert.ok(staticSvgAndColorIssues("module/sheets/example.mjs",bad).length>0,bad);
});

test("every kind of vehicle has a glyph",()=>{
  for(const body of Object.keys(BODIES))assert(Object.hasOwn(FAMILY_ICONS,vehicleFamily(body)),body);
  for(const [family,name]of Object.entries(FAMILY_ICONS)){assert(hasIcon(name),family);assert.equal(familyIcon(family),icon(name));}
  assert.equal(familyIcon("watercraft"),icon("boat"));
  assert.equal(familyIcon("unheard-of",{size:20}),icon("car",{size:20}));
  assert.equal(familyIcon("constructor"),icon("car"));
});
