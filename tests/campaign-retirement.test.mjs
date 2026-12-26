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
