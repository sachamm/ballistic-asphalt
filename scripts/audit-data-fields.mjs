// SPDX-License-Identifier: GPL-3.0-only
// Read-only schema audit; not a build step and never imported by the system.
import {mkdir,writeFile,readFile} from "node:fs/promises";
import {resolve} from "node:path";
import {pathToFileURL,fileURLToPath} from "node:url";
import {execFileSync} from "node:child_process";
const root=fileURLToPath(new URL("../",import.meta.url)),app=process.argv[2]??process.env.BA_FOUNDRY_APP;
if(!app)throw new Error("Supply the installed Foundry app directory containing common/server.mjs.");
await import(pathToFileURL(resolve(app,"common/server.mjs")));
const {VehicleData,DriverData,WeaponData,ComponentData}=await import("../module/data-models/records.mjs");
const rows=[];
function visit(field,path,context) {
  if(field.persisted===false)return;
  const kind=field.constructor.name;
  if(field instanceof foundry.data.fields.SchemaField)for(const [key,child]of Object.entries(field.fields))visit(child,path?`${path}.${key}`:key,context);
  else if(field instanceof foundry.data.fields.ArrayField)visit(field.element,`${path}[]`,context);
  else {
    if(!["NumberField","StringField","BooleanField","ObjectField","AnyField","RawRulesField","RawLedgerField"].includes(kind))throw new Error(`Classify new field type ${kind} at ${path} before claiming inventory coverage.`);
    const rawValue=["AnyField","RawRulesField","RawLedgerField"].includes(kind);
    rows.push({...context,path:`system.${path}`,kind,openObject:kind==="ObjectField",rawValue,valueScope:rawValue?"Unrestricted raw value; current rules/departure consumers validate separately. Nested keys and malformed shapes require review.":kind==="ObjectField"?"Open object; dynamic keys not enumerated":"Declared scalar leaf",audience:"public-information mode only; delivered document data is inspectable",actualAuthority:"GM and document owners retain Foundry document-update capabilities; individual supported form/service write-sites need audit",requiredAuthority:"Shared resolver queue for gameplay/campaign/designer effects; administrative form writes need separate explicit admission",writerAudit:"pending per-field supported write-site classification",retention:path==="notes"?"Document lifetime; user-controlled text":"Document lifetime unless workflow removes/resets it; field-specific archive/migration review pending",representations:["document source and export","owner/nonowner/observer/GM delivered collections","synthetic Actor/Token data where applicable","sheet projection where displayed"]});
  }
}
for(const [type,Model,store]of [["vehicle",VehicleData,"Actor or synthetic Actor"],["driver",DriverData,"Actor or synthetic Actor"],["weapon",WeaponData,"embedded or world Item"],["component",ComponentData,"embedded or world Item"]])visit(Model.schema,"",{type,store});
const packageInfo=JSON.parse(await readFile(resolve(app,"package.json"),"utf8")),commit=execFileSync("git",["rev-parse","HEAD"],{cwd:root,encoding:"utf8"}).trim(),dirty=Boolean(execFileSync("git",["status","--porcelain"],{cwd:root,encoding:"utf8"}).trim());
const result={formatVersion:2,commit,dirty,foundry:packageInfo.release,scope:"Declared model leaf fields, open object roots and raw-value fields only; not complete semantic/write-site/retention/visibility acceptance",exclusions:["Foundry base fields (name, ownership, flags, Token/Scene/Wall/Drawing schemas)","Keys inside ObjectField values and arrays of ObjectField; all nested shapes/keys inside AnyField values", "Encounter setting, chat, journals, receipts, browser drafts and runtime extensions"],counts:Object.fromEntries(["vehicle","driver","weapon","component"].map(type=>[type,rows.filter(row=>row.type===type).length])),openObjects:rows.filter(row=>row.openObject).map(({type,path})=>({type,path})),rawValues:rows.filter(row=>row.rawValue).map(({type,path})=>({type,path})),rows};
const destination=resolve(root,"dist/audits/data-fields.json");await mkdir(resolve(root,"dist/audits"),{recursive:true});await writeFile(destination,JSON.stringify(result,null,2)+"\n");
console.log(JSON.stringify({commit,dirty,counts:result.counts,openObjectRoots:result.openObjects.length,rawValueFields:result.rawValues.length,output:destination,scope:result.scope},null,2));
