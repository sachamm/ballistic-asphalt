// SPDX-License-Identifier: GPL-3.0-only
// Builds the synthetic page: a real template (or, for chat cards, the markup
// the system posts) and the real stylesheet inside a plain stand-in window. `handlebarsDir` holds an installed
// `handlebars` package; it is not a repository dependency.
import {createRequire} from "node:module";
import {readFileSync} from "node:fs";
import {dirname,join,resolve} from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";
import {FIXTURES} from "./fixtures.mjs";
import {WINDOWS} from "./window-fixtures.mjs";

const root=resolve(dirname(fileURLToPath(import.meta.url)),"../..");

export function sheetPages(handlebarsDir) {
  const Handlebars=createRequire(pathToFileURL(join(resolve(handlebarsDir),"package.json")))("handlebars");
  const strings=JSON.parse(readFileSync(join(root,"lang/en.json"),"utf8"));
  Handlebars.registerHelper("localize",key=>key.split(".").reduce((value,part)=>value?.[part],strings)??strings[key]??key);
  const compiled=new Map();
  const template=file=>{if(!compiled.has(file))compiled.set(file,Handlebars.compile(readFileSync(join(root,"templates",file),"utf8")));return compiled.get(file);};
  const manifest=JSON.parse(readFileSync(join(root,"system.json"),"utf8"));
  const stylesheets=[...manifest.styles];
  const css=stylesheets.map(file=>readFileSync(join(root,file),"utf8")).join("\n");
  const pageScript=`${readFileSync(join(root,"scripts/rendered-sheet/color.mjs"),"utf8").replace(/^export /gm,"")}\n${readFileSync(join(root,"scripts/rendered-sheet/page-audit.js"),"utf8")}`;
  
  // Stand-in host colors. They are not Foundry's; a pair that depends on one is
  // reported as host-dependent, with the range the real host must stay within.
  const HOSTS={
    dark:{page:"#101216",surface:"#1c1f26",text:"#e8e4d8",border:"#5c6270",field:"#14161b"},
    light:{page:"#d9d5c9",surface:"#f3f0e6",text:"#1e2127",border:"#8a8578",field:"#fffdf6"}
  };
  function page(body,{theme,rootFont=""},{classes="sheet ballistic-asphalt record-sheet",form=true,hostSized=false,width=720,title="Synthetic record"}={}) {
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
  </style><style>${css}</style></head>
  <body class="theme-${theme}" data-host data-host-colors="${Object.values(host).join("|")}"><div class="application ${classes} theme-${theme}" data-host>
  <header class="window-header" data-host>${title}</header><section class="window-content" data-host>${form?`<form autocomplete="off">${body}</form>`:body}</section></div></body></html>`;
  }
  // The sheet's script fills the sweep list; stand-in rows let the check measure it.
  const sweepRows=["Walker 1 of 2","Walker 2 of 2, with a long descriptive counter name"].map((label,index)=>`<label><input type="checkbox" data-sweep-candidate="c${index}"${index?"":" checked"}> ${label}</label>`).join("");
  const filled=html=>html.replace(/(<div data-sweep-candidates[^>]*>)(<\/div>)/,(match,open,close)=>open+sweepRows+close);
  // A name is a record-sheet context (fixtures.mjs) or another window (window-fixtures.mjs).
  const render=(name,options)=>{
    if(Object.hasOwn(FIXTURES,name))return page(filled(template("record-sheet.hbs")(FIXTURES[name]())),options);
    const entry=Object.hasOwn(WINDOWS,name)?WINDOWS[name]:null;if(!entry)throw new Error(`Unknown fixture: ${name}`);
    return page(entry.html?entry.html():template(entry.template)(entry.context()),options,entry);
  };
  // The designer's own live-totals code, run in the page by the designer check.
  const designerScript=readFileSync(join(root,"module/sheets/design-totals.mjs"),"utf8").replace(/^export /gm,"");
  return {pageScript,designerScript,render,stylesheets};
}
