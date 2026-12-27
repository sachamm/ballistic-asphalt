// SPDX-License-Identifier: GPL-3.0-only
// Builds the synthetic page: a real template (or, for chat cards, the markup
// the system posts) and the real stylesheets, in the manifest's order, inside a plain stand-in window. A sheet made of
// several template parts is put together the way ApplicationV2 does. `handlebarsDir` holds an installed
// `handlebars` package; it is not a repository dependency.
import {createRequire} from "node:module";
import {readFileSync} from "node:fs";
import {dirname,join,resolve} from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";
import {FIXTURES} from "./fixtures.mjs";
import {WINDOWS} from "./window-fixtures.mjs";
import {pseudoContext,pseudoStrings,pseudoTemplate} from "./pseudo-locale.mjs";

const root=resolve(dirname(fileURLToPath(import.meta.url)),"../..");

// Foundry v14's `localize` helper (client/applications/handlebars.mjs with Localization#localize, read in 14.371):
// the key's string, or the key itself when there is none; with hash arguments, each `{name}` is replaced by that
// argument. A name with no argument becomes the text "undefined" there, so it does here too.
export function localizeString(strings,key,hash) {
  const id=String(key),found=id.split(".").reduce((value,part)=>value?.[part],strings)??strings[id];
  const text=typeof found==="string"?found:id;
  return hash&&Object.keys(hash).length?text.replace(/{[^}]+}/g,name=>hash[name.slice(1,-1)]):text;
}

// The spacing a reader may set without losing content (WCAG 2.2, 1.4.12): line height 1.5, paragraph spacing 2,
// letter spacing 0.12 and word spacing 0.16 times the font size.
export const TEXT_SPACING_CSS="*{line-height:1.5!important;letter-spacing:0.12em!important;word-spacing:0.16em!important;}p{margin-block-end:2em!important;}";

// Puts a sheet's parts together in order, as ApplicationV2 does: each part's template gives one root element, which is
// marked with the part's id. A part that renders nothing is left out. `renderPart` gives a part's markup. A part root
// is the system's own element, so it is never marked as host; `host:true` is for a stand-in of one of Foundry's parts.
export function assembleParts(parts,renderPart) {
  const seen=new Set();
  return parts.map(part=>{
    if(!/^[a-z][\w-]*$/i.test(part.id??""))throw new Error(`A part needs an id: ${JSON.stringify(part.id)}`);
    if(seen.has(part.id))throw new Error(`Two parts are named ${part.id}`);
    seen.add(part.id);
    const html=String(renderPart(part)).trim();
    if(!html)return "";
    const open=/^<([a-z][\w-]*)\b([^>]*)>/i.exec(html);
    if(!open)throw new Error(`The ${part.id} part does not start with one root element`);
    if(/\sdata-application-part=/.test(open[2]))throw new Error(`The ${part.id} part's template already names a part`);
    return `<${open[1]} data-application-part="${part.id}"${part.host?" data-host":""}${open[2]}>${html.slice(open[0].length)}`;
  }).join("\n");
}

export function sheetPages(handlebarsDir,{pseudoLocale=false}={}) {
  const Handlebars=createRequire(pathToFileURL(join(resolve(handlebarsDir),"package.json")))("handlebars");
  // With the pseudo-locale, the language file, each template's own prose and each fixture's prose grow by 40%.
  const longer=pseudoLocale?{strings:pseudoStrings,template:pseudoTemplate,context:pseudoContext}:{strings:value=>value,template:value=>value,context:value=>value};
  const strings=longer.strings(JSON.parse(readFileSync(join(root,"lang/en.json"),"utf8")));
  Handlebars.registerHelper("localize",(key,options)=>localizeString(strings,key instanceof Handlebars.SafeString?key.toString():key,options?.hash));
  const compiled=new Map();
  const template=file=>{if(!compiled.has(file))compiled.set(file,Handlebars.compile(longer.template(readFileSync(join(root,"templates",file),"utf8"))));return compiled.get(file);};
  const manifest=JSON.parse(readFileSync(join(root,"system.json"),"utf8"));
  const css=manifest.styles.map(path=>readFileSync(join(root,path),"utf8")).join("\n");
  const pageScript=`${readFileSync(join(root,"scripts/rendered-sheet/color.mjs"),"utf8").replace(/^export /gm,"")}\n${readFileSync(join(root,"scripts/rendered-sheet/page-audit.js"),"utf8")}`;
  
  // Stand-in host colors. They are not Foundry's; a pair that depends on one is
  // reported as host-dependent, with the range the real host must stay within.
  const HOSTS={
    dark:{page:"#101216",surface:"#1c1f26",text:"#e8e4d8",border:"#5c6270",field:"#14161b"},
    light:{page:"#d9d5c9",surface:"#f3f0e6",text:"#1e2127",border:"#8a8578",field:"#fffdf6"}
  };
  // On a sheet of several parts the window's content is the system's own wrapper and the audited root. It and each
  // part root take the system's surface tokens once the stylesheets define them, so text on a part is measured against
  // the system's surface and not the stand-in host's. Until then they stay clear and such pairs are reported as mixed.
  // `:where` gives these no specificity, so any background the real stylesheets set on the same element wins.
  const PART_SURFACES=":where(.window-content[data-audit-root]){background-color:var(--ba-surface-canvas,transparent);}:where(.window-content[data-audit-root] [data-application-part]:not([data-host])){background-color:var(--ba-surface-base,transparent);}";
  function page(body,{theme,rootFont="",textSpacing=false},{classes="sheet ballistic-asphalt record-sheet",form=true,hostSized=false,width=720,title="Synthetic record",parts=null}={}) {
    const host=HOSTS[theme];
    return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Synthetic record sheet</title><style>
  ${rootFont?`html{font-size:${rootFont};}`:""}
  body{margin:0;background:${host.page};font:1rem/1.4 sans-serif;}
  .application{position:absolute;left:0.5rem;top:0.5rem;width:${width}px;display:flex;flex-direction:column;box-sizing:border-box;background:${host.surface};color:${host.text};border:1px solid ${host.border};
    --color-form-label:${host.text};--color-text-primary:${host.text};--color-border-light-primary:${host.border};}
  .application *{box-sizing:border-box;}
  .window-header{flex:0 0 auto;padding:0.4rem 0.8rem;border-bottom:1px solid ${host.border};}
  .window-content{flex:1 1 auto;}
  ${hostSized?".application{max-width:calc(100vw - 1rem);max-height:calc(100dvh - 1rem);}.window-content{min-height:0;overflow-y:auto;}":""}
  .application :is(input,select,textarea){font:inherit;color:${host.text};background:${host.field};border:1px solid ${host.border};}
  .application .form-group{display:flex;flex-wrap:nowrap;align-items:center;gap:0.5rem;}
  .application .form-group[hidden]{display:none;}
  .application button{font:inherit;}
  ${parts?PART_SURFACES:""}
  </style><style>${css}</style>${textSpacing?`<style>${TEXT_SPACING_CSS}</style>`:""}</head>
  <body class="theme-${theme}" data-host data-host-colors="${Object.values(host).join("|")}"><div class="application ${classes} theme-${theme}" data-host>
  <header class="window-header" data-host>${title}</header><section class="window-content"${parts?" data-audit-root":" data-host"}>${form?`<form autocomplete="off">${body}</form>`:body}</section></div></body></html>`;
  }
  // The sheet's script fills the sweep list; stand-in rows let the check measure it.
  const sweepRows=["Walker 1 of 2","Walker 2 of 2, with a long descriptive counter name"].map((label,index)=>`<label><input type="checkbox" data-sweep-candidate="c${index}"${index?"":" checked"}> ${label}</label>`).join("");
  const filled=html=>html.replace(/(<div data-sweep-candidates[^>]*>)(<\/div>)/,(match,open,close)=>open+sweepRows+close);
  // A name is a record-sheet context (fixtures.mjs) or another window (window-fixtures.mjs).
  // An entry with `parts` is a sheet of several templates: each part has its own template, and its own context
  // on top of the entry's.
  const render=(name,options)=>{
    if(Object.hasOwn(FIXTURES,name))return page(filled(template("record-sheet.hbs")(longer.context(FIXTURES[name]()))),options);
    const entry=Object.hasOwn(WINDOWS,name)?WINDOWS[name]:null;if(!entry)throw new Error(`Unknown fixture: ${name}`);
    if(entry.html)return page(longer.template(entry.html()),options,entry);
    if(entry.parts)return page(filled(assembleParts(entry.parts,part=>template(part.template)(longer.context({...entry.context?.(),...part.context?.()})))),options,entry);
    return page(template(entry.template)(longer.context(entry.context())),options,entry);
  };
  // The designer's own live-totals code, run in the page by the designer check.
  const designerScript=readFileSync(join(root,"module/sheets/design-totals.mjs"),"utf8").replace(/^export /gm,"");
  return {pageScript,designerScript,render,styles:manifest.styles};
}
