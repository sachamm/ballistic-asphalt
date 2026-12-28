// SPDX-License-Identifier: GPL-3.0-only
// Builds the synthetic page: a real template (or multi-part templates, or chat
// markup) and the real stylesheet inside a plain stand-in window. `handlebarsDir`
// holds an installed `handlebars` package; it is not a repository dependency.
import {createRequire} from "node:module";
import {readFileSync} from "node:fs";
import {dirname,join,resolve} from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";
import {FIXTURES} from "./fixtures.mjs";
import {WINDOWS} from "./window-fixtures.mjs";
import {pseudoLocalize} from "./pseudo-locale.mjs";

const root=resolve(dirname(fileURLToPath(import.meta.url)),"../..");

// Stand-in host colors. They are not Foundry's; a pair that depends on one is
// reported as host-dependent, with the range the real host must stay within.
export const HOSTS={
  dark:{page:"#101216",surface:"#1c1f26",text:"#e8e4d8",border:"#5c6270",field:"#14161b"},
  light:{page:"#d9d5c9",surface:"#f3f0e6",text:"#1e2127",border:"#8a8578",field:"#fffdf6"}
};

// WCAG 1.4.12 text-spacing overrides: 1.5 line height, 0.12em letter spacing,
// 0.16em word spacing, and 2em spacing following paragraphs.
export const TEXT_SPACING_CSS="*{line-height:1.5!important;letter-spacing:0.12em!important;word-spacing:0.16em!important;}p{margin-bottom:2em!important;}";

const VOID_TAGS=new Set(["area","base","br","col","embed","hr","img","input","link","meta","param","source","track","wbr"]);

function escapeAttr(value) {
  return String(value).replace(/&/g,"&amp;").replace(/"/g,"&quot;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
}

function findTagEnd(source,start) {
  let quote="";
  for(let i=start+1;i<source.length;i++) {
    const ch=source[i];
    if(quote){if(ch===quote)quote="";}
    else if(ch==='"'||ch==="'")quote=ch;
    else if(ch===">")return i;
  }
  return -1;
}

// Checks whether trimmed HTML (ignoring leading/trailing comments) is one
// balanced root element so Foundry's data-application-part can live on it
// directly instead of an extra wrapper element.
function singleRootBounds(html) {
  const source=html.trim().replace(/^(?:<!--[\s\S]*?-->\s*)+/,"").replace(/(?:\s*<!--[\s\S]*?-->)+$/,"");
  if(!source.startsWith("<")||source.startsWith("</")||source.startsWith("<!"))return null;
  const openEnd=findTagEnd(source,0);
  if(openEnd<0)return null;
  const openTag=source.slice(0,openEnd+1);
  const nameMatch=/^<([A-Za-z][A-Za-z0-9-]*)(?=[\s/>])/.exec(openTag);
  if(!nameMatch)return null;
  const rootName=nameMatch[1].toLowerCase();
  if(/\/\s*>$/.test(openTag)||VOID_TAGS.has(rootName))return openEnd===source.length-1?{source,openEnd,selfClosing:/\/\s*>$/.test(openTag)}:null;
  let depth=1,i=openEnd+1;
  while(i<source.length) {
    if(source.startsWith("<!--",i)){const end=source.indexOf("-->",i+4);if(end<0)return null;i=end+3;continue;}
    if(source[i]==="<"&&/^<\/?[A-Za-z]/.test(source.slice(i,i+3))) {
      const end=findTagEnd(source,i);
      if(end<0)return null;
      const tag=source.slice(i,end+1);
      const closing=tag.startsWith("</");
      const m=/^<\/?([A-Za-z][A-Za-z0-9-]*)(?=[\s/>])/.exec(tag);
      const name=m?.[1]?.toLowerCase();
      if(name===rootName) {
        if(closing)depth--;
        else if(!/\/\s*>$/.test(tag)&&!VOID_TAGS.has(name))depth++;
        if(depth===0)return end===source.length-1?{source,openEnd,selfClosing:false}:null;
      }
      i=end+1;continue;
    }
    i++;
  }
  return null;
}

function annotatePartRoot(markup,partId,classes="") {
  const bounds=singleRootBounds(markup);
  const attr=`data-application-part="${escapeAttr(partId)}"`;
  if(!bounds)return `<div ${attr}${classes?` class="${escapeAttr(classes)}"`:""}>${markup}</div>`;
  let open=bounds.source.slice(0,bounds.openEnd+1);
  const rest=bounds.source.slice(bounds.openEnd+1);
  if(classes) {
    const classAttr=/\bclass=(?:"([^"]*)"|'([^']*)')/i.exec(open);
    if(classAttr) {
      const existing=classAttr[1]??classAttr[2]??"";
      open=open.slice(0,classAttr.index)+`class="${escapeAttr(`${existing} ${classes}`.trim())}"`+open.slice(classAttr.index+classAttr[0].length);
    } else {
      const insertAt=bounds.selfClosing?open.lastIndexOf("/"):open.length-1;
      open=open.slice(0,insertAt)+` class="${escapeAttr(classes)}"`+open.slice(insertAt);
    }
  }
  if(!/\bdata-application-part\s*=/i.test(open)) {
    const insertAt=bounds.selfClosing?open.lastIndexOf("/"):open.length-1;
    open=open.slice(0,insertAt)+` ${attr}`+open.slice(insertAt);
  }
  return open+rest;
}

/** Resolve a localization key in `strings` and interpolate Foundry-style `{placeholder}` values from `hash`. */
export function formatLocalized(strings,key,hash={},{pseudoLocale=false}={}) {
  const name=String(key??"");
  const nested=name.split(".").reduce((value,part)=>value&&typeof value==="object"?value[part]:undefined,strings);
  const raw=typeof nested==="string"?nested:typeof strings?.[name]==="string"?strings[name]:name;
  const resolved=pseudoLocale?pseudoLocalize(raw):raw;
  if(!hash||typeof hash!=="object")return resolved;
  return resolved.replace(/\{([^{}\s]+)\}/g,(match,token)=>Object.hasOwn(hash,token)&&hash[token]!==undefined&&hash[token]!==null?String(hash[token]):match);
}

/** Assemble a multi-part window from `parts` into non-`data-host` part roots inside a `[data-audit-root]` wrapper. */
export function assembleParts(parts,renderPart) {
  const rendered=parts.map((part,index)=>{
    const partId=typeof part==="string"
      ?part.replace(/\.hbs$/i,"").replace(/[^a-z0-9_-]+/gi,"-").replace(/^-|-$/g,"")||`part-${index}`
      :(part.id??part.partId??`part-${index}`);
    const classes=typeof part==="object"&&part?.classes?part.classes:"";
    return annotatePartRoot(String(renderPart(part,index)??""),partId,classes);
  }).join("");
  return `<div class="ba-parts" data-audit-root>${rendered}</div>`;
}

/** Build the synthetic stand-in HTML document for one rendered page. */
export function buildPageHtml(body,{theme="dark",rootFont="",textSpacing=false,pseudoLocale=false}={},{classes="sheet ballistic-asphalt record-sheet",form=true,hostSized=false,width=720,title="Synthetic record"}={},css="") {
  const host=HOSTS[theme];
  if(!host)throw new Error(`Unknown theme: ${theme}`);
  const content=pseudoLocale?pseudoLocalize(body):body;
  const windowTitle=pseudoLocale?pseudoLocalize(title):title;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Synthetic record sheet</title><style>
  ${rootFont?`html{font-size:${rootFont};}`:""}
  :where(body){margin:0;background:${host.page};font:1rem/1.4 sans-serif;}
  :where(.application){position:absolute;left:0.5rem;top:0.5rem;width:${width}px;display:flex;flex-direction:column;box-sizing:border-box;background:${host.surface};color:${host.text};border:1px solid ${host.border};
    --color-form-label:${host.text};--color-text-primary:${host.text};--color-border-light-primary:${host.border};}
  :where(.application *){box-sizing:border-box;}
  :where(.window-header){flex:0 0 auto;padding:0.4rem 0.8rem;border-bottom:1px solid ${host.border};}
  :where(.window-content){flex:1 1 auto;}
  ${hostSized?":where(.application){max-width:calc(100vw - 1rem);max-height:calc(100dvh - 1rem);}:where(.window-content){min-height:0;overflow-y:auto;}":""}
  :where(.application [data-application-part]){background:${host.surface};color:${host.text};}
  :where(.application :is(input,select,textarea)){font:inherit;color:${host.text};background:${host.field};border:1px solid ${host.border};}
  :where(.application .form-group){display:flex;flex-wrap:nowrap;align-items:center;gap:0.5rem;}
  :where(.application .form-group[hidden]){display:none;}
  :where(.application button){font:inherit;}
  </style><style>${css}</style>${textSpacing?`<style data-text-spacing>${TEXT_SPACING_CSS}</style>`:""}</head>
  <body class="theme-${theme}" data-host data-host-colors="${Object.values(host).join("|")}"><div class="application ${classes} theme-${theme}" data-host>
  <header class="window-header" data-host>${windowTitle}</header><section class="window-content" data-host>${form?`<form autocomplete="off">${content}</form>`:content}</section></div></body></html>`;
}

export function sheetPages(handlebarsDir,{pseudoLocale:defaultPseudoLocale=false}={}) {
  const Handlebars=createRequire(pathToFileURL(join(resolve(handlebarsDir),"package.json")))("handlebars");
  const strings=JSON.parse(readFileSync(join(root,"lang/en.json"),"utf8"));
  let activePseudo=false;
  Handlebars.registerHelper("localize",(key,options)=>formatLocalized(strings,key,options?.hash,{pseudoLocale:activePseudo}));
  const compiled=new Map(),compiledPseudo=new Map();
  const template=(file,pseudo)=>{
    const cache=pseudo?compiledPseudo:compiled;
    if(!cache.has(file)) {
      const source=readFileSync(join(root,"templates",file),"utf8");
      cache.set(file,Handlebars.compile(pseudo?pseudoLocalize(source):source));
    }
    return cache.get(file);
  };
  const manifest=JSON.parse(readFileSync(join(root,"system.json"),"utf8"));
  const stylesheets=[...manifest.styles];
  const css=stylesheets.map(file=>readFileSync(join(root,file),"utf8")).join("\n");
  const pageScript=`${readFileSync(join(root,"scripts/rendered-sheet/color.mjs"),"utf8").replace(/^export /gm,"")}\n${readFileSync(join(root,"scripts/rendered-sheet/page-audit.js"),"utf8")}`;

  // The sheet's script fills the sweep list; stand-in rows let the check measure it.
  const sweepRows=["Walker 1 of 2","Walker 2 of 2, with a long descriptive counter name"].map((label,index)=>`<label><input type="checkbox" data-sweep-candidate="c${index}"${index?"":" checked"}> ${label}</label>`).join("");
  const filled=html=>html.replace(/(<div data-sweep-candidates[^>]*>)(<\/div>)/,(match,open,close)=>open+sweepRows+close);
  const runWithPseudo=(pseudo,fn)=>{const prev=activePseudo;activePseudo=Boolean(pseudo);try{return fn();}finally{activePseudo=prev;}};

  const renderFixture=(entry,options)=>{
    const pseudo=Boolean(options?.pseudoLocale??defaultPseudoLocale);
    const body=runWithPseudo(pseudo,()=>{
      if(Array.isArray(entry.parts)&&entry.parts.length) {
        const shared=typeof entry.context==="function"?entry.context():entry.context;
        return assembleParts(entry.parts,part=>{
          if(typeof part==="string")return template(part,pseudo)(shared??{});
          const partContext=typeof part.context==="function"?part.context(shared):(part.context??shared??{});
          if(part.html){const raw=typeof part.html==="function"?part.html(partContext):part.html;return pseudo?pseudoLocalize(raw):raw;}
          return template(part.template,pseudo)(partContext);
        });
      }
      if(entry.html){const raw=typeof entry.html==="function"?entry.html():entry.html;return pseudo?pseudoLocalize(raw):raw;}
      const context=typeof entry.context==="function"?entry.context():(entry.context??{});
      return template(entry.template,pseudo)(context);
    });
    const spec=pseudo?{...entry,title:pseudoLocalize(entry.title??"Synthetic record")}:entry;
    return buildPageHtml(body,{...options,pseudoLocale:false},spec,css);
  };

  // A name is a record-sheet context (fixtures.mjs) or another window (window-fixtures.mjs).
  const render=(nameOrEntry,options)=>{
    if(nameOrEntry&&typeof nameOrEntry==="object")return renderFixture(nameOrEntry,options);
    const pseudo=Boolean(options?.pseudoLocale??defaultPseudoLocale);
    if(Object.hasOwn(FIXTURES,nameOrEntry)) {
      const body=runWithPseudo(pseudo,()=>filled(template("record-sheet.hbs",pseudo)(FIXTURES[nameOrEntry]())));
      const spec=pseudo?{title:pseudoLocalize("Synthetic record")}:{};
      return buildPageHtml(body,{...options,pseudoLocale:false},spec,css);
    }
    const entry=Object.hasOwn(WINDOWS,nameOrEntry)?WINDOWS[nameOrEntry]:null;
    if(!entry)throw new Error(`Unknown fixture: ${nameOrEntry}`);
    return renderFixture(entry,options);
  };
  // The designer's own live-totals code, run in the page by the designer check.
  const designerScript=readFileSync(join(root,"module/sheets/design-totals.mjs"),"utf8").replace(/^export /gm,"");
  return {pageScript,designerScript,render,renderFixture,stylesheets};
}
