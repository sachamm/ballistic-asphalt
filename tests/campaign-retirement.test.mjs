// SPDX-License-Identifier: GPL-3.0-only
// The paused campaign command modules are retired (issue #35, Sacha's decision of 2026-12-25). These checks keep the
// retired view from coming back by accident. Records a world already holds are plain flags that nothing reads or changes.
import {test} from "node:test";
import assert from "node:assert/strict";
import {readFile,access} from "node:fs/promises";

const text=path=>readFile(new URL(`../${path}`,import.meta.url),"utf8");
const exists=path=>access(new URL(`../${path}`,import.meta.url)).then(()=>true,()=>false);

test("the system registers no campaign review menu and ships no review view",async()=>{
  const entry=await text("ballistic-asphalt.mjs");
  assert.doesNotMatch(entry,/campaignReview|CampaignReview|campaign-review/);
  for(const path of ["module/sheets/campaign-review.mjs","templates/campaign-review.hbs"])assert.equal(await exists(path),false,path);
  assert.doesNotMatch(await text("styles/ballistic-asphalt.css"),/campaign-review/);
});

// Retired in dependency order, each module with its tests and fixtures. Later removals extend this list.
const RETIRED_MODULES=[
  "module/services/campaign-command-bridge.mjs","module/services/campaign-command-coordinator.mjs",
  "module/services/campaign-command-review.mjs","module/services/campaign-review.mjs",
  "module/services/campaign-command-writer.mjs","module/services/campaign-request-admission.mjs",
  "module/services/campaign-user-writer.mjs",
  "module/services/campaign-command-selection.mjs","module/services/campaign-user-selection.mjs",
  "module/services/paused-store-capture.mjs","module/services/campaign-command-store.mjs",
  "module/services/campaign-request-digest.mjs","module/data-models/campaign-command-store.mjs",
  "module/data-models/campaign-request.mjs"
];

test("retired campaign command modules are gone and nothing that ships imports them",async()=>{
  for(const path of RETIRED_MODULES)assert.equal(await exists(path),false,path);
  const names=RETIRED_MODULES.map(path=>path.split("/").at(-1));
  const {readdir}=await import("node:fs/promises");
  const root=new URL("../module/",import.meta.url);
  const files=(await readdir(root,{recursive:true})).filter(name=>name.endsWith(".mjs"));
  for(const file of ["../ballistic-asphalt.mjs",...files.map(name=>`../module/${name.replaceAll("\\","/")}`)]){
    const source=await readFile(new URL(file,import.meta.url),"utf8");
    for(const name of names)assert.equal(source.includes(name),false,`${file} still names ${name}`);
  }
});
