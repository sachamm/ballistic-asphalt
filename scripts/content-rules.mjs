// SPDX-License-Identifier: GPL-3.0-only
// Rules for what the repository and its archives may hold. check.mjs applies all three;
// package.mjs and check-release.mjs apply the asset one to the files they package.
import {createHash} from "node:crypto";

export const assetRecord="assets/SOURCES.md";
const recordColumns=["File","Made by","Date","First commit","Derived from","License","SHA-256"];
const media=/\.(?:svg|png|jpe?g|webp|gif|bmp|avif|heic|ico|tiff?|woff2?|ttf|otf|eot|mp3|ogg|wav|flac|m4a|mp4|webm|mov)$/i;
const cells=line=>line.trim().replace(/^\||\|$/g,"").split("|").map(cell=>cell.trim());

/** Every image, font and sound, and everything else in assets/, needs a complete row with its checksum in assets/SOURCES.md. */
export function assetRecordProblems(files) {
  const names=[...files.keys()].filter(name=>name!==assetRecord&&(name.startsWith("assets/")||media.test(name)));
  const lines=files.has(assetRecord)?files.get(assetRecord).toString("utf8").split(/\r?\n/).filter(line=>line.trim().startsWith("|")):[];
  if(!names.length&&!lines.length)return[];
  if(!lines.length)return[`${assetRecord}: missing, so the origin of ${names.join(", ")} is not recorded`];
  if(cells(lines[0]).join()!==recordColumns.join())return[`${assetRecord}: the table columns must be ${recordColumns.join(", ")}`];
  const problems=[],rows=new Map();
  for(const line of lines.slice(2)) {
    const row=cells(line),name=row[0].replaceAll("`","");
    if(rows.has(name))problems.push(`${assetRecord}: ${name} is listed twice`);
    if(row.length!==recordColumns.length||row.some(cell=>!cell))problems.push(`${assetRecord}: the row for ${name} is incomplete`);
    rows.set(name,row.at(-1).replaceAll("`","").toLowerCase());
  }
  for(const name of names) {
    if(!rows.has(name))problems.push(`${name}: its origin is not recorded in ${assetRecord}`);
    else if(rows.get(name)!==createHash("sha256").update(files.get(name)).digest("hex"))problems.push(`${name}: differs from the file recorded in ${assetRecord}`);
  }
  for(const name of rows.keys())if(!files.has(name))problems.push(`${assetRecord}: ${name} does not exist`);
  return problems;
}

const publisherSites=/(?:^|\.)(?:sjgames|warehouse23)\.com$/i;
/** A link to a book file must go to the publisher's own site. */
export function bookLinkProblems(name,text) {
  const problems=[];
  for(const [link]of text.matchAll(/https?:\/\/[^\s<>"'`]+/gi)) {
    const [,host,path]=/^https?:\/\/(?:[^/?#@]*@)?([^/?#:]+)[^/?#]*([^?#]*)/i.exec(link)??[];
    if(host&&/\.(?:pdf|epub|mobi|azw3?|djvu|cb[rz])(?:$|[^a-z0-9])/i.test(path)&&!publisherSites.test(host))problems.push(`${name}: links to a book file outside the publisher's site (${host})`);
  }
  return problems;
}

/** Source files name their license near the top. .github is left out because some of its files are generated. */
export function licenseLineProblems(name,text) {
  if(name.startsWith(".github/")||!/\.(?:mjs|cjs|js|hbs|css|html|svg)$/i.test(name))return[];
  return text.split("\n",5).some(line=>line.includes("SPDX-License-Identifier: GPL-3.0-only"))?[]:[`${name}: add an SPDX-License-Identifier line`];
}

function findTagEnd(text,start) {
  let quote="";
  for(let i=start+1;i<text.length;i++) {
    const ch=text[i];
    if(quote){if(ch===quote)quote="";}
    else if(ch==='"'||ch==="'")quote=ch;
    else if(ch===">")return i;
  }
  return text.length;
}

function parseTagAttributes(body) {
  const attrs=[];
  let i=0;
  while(i<body.length) {
    while(i<body.length&&/[\s/]/.test(body[i]))i++;
    if(i>=body.length)break;
    const nameStart=i;
    while(i<body.length&&!/[\s=/>"']/.test(body[i]))i++;
    const name=body.slice(nameStart,i);
    if(!name){i++;continue;}
    while(i<body.length&&/\s/.test(body[i]))i++;
    let value="";
    if(body[i]==="=") {
      i++;
      while(i<body.length&&/\s/.test(body[i]))i++;
      if(body[i]==='"'||body[i]==="'") {
        const quote=body[i++];
        const valStart=i;
        while(i<body.length&&body[i]!==quote)i++;
        value=body.slice(valStart,i);
        if(i<body.length)i++;
      } else {
        const valStart=i;
        while(i<body.length&&!/[\s>]/.test(body[i]))i++;
        value=body.slice(valStart,i);
        if(value.endsWith("/")&&i>=body.length)value=value.slice(0,-1);
      }
    }
    attrs.push([name.toLowerCase(),value]);
  }
  return attrs;
}

function hasExternalUseHref(text) {
  const open=/<\s*use(?=[\s/>])/gi;
  let match;
  while((match=open.exec(text))!==null) {
    const end=findTagEnd(text,match.index);
    const body=text.slice(match.index+match[0].length,end);
    for(const [name,value] of parseTagAttributes(body)) {
      if((name==="href"||name==="xlink:href")&&!value.trim().startsWith("#"))return true;
    }
    open.lastIndex=Math.min(text.length,end+1);
  }
  return false;
}

function extractSvgSnippets(text) {
  const snippets=[];
  const tag=/<\s*(\/?)\s*svg(?=[\s/>])/gi;
  let depth=0,start=-1,match;
  while((match=tag.exec(text))!==null) {
    const end=findTagEnd(text,match.index);
    const rawEnd=end<text.length?end+1:text.length;
    const raw=text.slice(match.index,rawEnd);
    const closing=match[1]==="/",selfClosing=!closing&&/\/\s*>$/.test(raw);
    if(selfClosing){if(depth===0)snippets.push(raw);}
    else if(!closing){if(depth===0)start=match.index;depth++;}
    else if(depth>0){depth--;if(depth===0){snippets.push(text.slice(start,rawEnd));start=-1;}}
    tag.lastIndex=rawEnd;
  }
  if(depth>0&&start>=0)snippets.push(text.slice(start));
  return snippets;
}

const INLINE_SVG_PATTERNS=[
  [/<\s*script\b/i,"inline <script> element"],
  [/\son[a-z]+\s*=/i,"inline event handler attribute"],
  [/\bdata:/i,"data: URI"]
];
const FALLBACK_SVG_PATTERNS=[
  [/<\s*script\b/i,"inline <script> element"],
  [/<[a-z][^>]*\son[a-z]+\s*=/i,"inline event handler attribute"],
  [/\bdata:/i,"data: URI"]
];

/** Static hygiene guards on stylesheets and inline SVG modules: no currentColor and no active/external SVG markup. */
export function staticSvgAndColorIssues(name,text) {
  const problems=[];
  const isCss=name.startsWith("styles/")&&name.endsWith(".css");
  const isInlineSvgModule=name==="module/sheets/icons.mjs"
    ||((name.startsWith("module/")&&name.endsWith(".mjs")||name.startsWith("templates/")&&name.endsWith(".hbs"))&&/<\s*svg\b/i.test(text));
  if((isCss||isInlineSvgModule)&&/\bcurrentColor\b/i.test(text))
    problems.push(`${name}: must not use currentColor (use opaque CSS tokens or semantic classes)`);
  if(isInlineSvgModule) {
    const snippets=name==="module/sheets/icons.mjs"?[text]:extractSvgSnippets(text);
    const targets=snippets.length?snippets:[text];
    const patterns=snippets.length?INLINE_SVG_PATTERNS:FALLBACK_SVG_PATTERNS;
    for(const snippet of targets) {
      for(const [pattern,label] of patterns)if(pattern.test(snippet))problems.push(`${name}: inline SVG contains forbidden ${label}`);
      if(hasExternalUseHref(snippet))problems.push(`${name}: inline SVG contains forbidden external <use href> reference`);
    }
  }
  return problems;
}
