// SPDX-License-Identifier: GPL-3.0-only
// The legacy vehicle and item sheet's template is frozen until it is deleted (#978). Every other test reads the
// Workbench's templates. Until #978 some 35 files also checked, line by line, controls that only this template offers:
// refit and purchases, vehicle services, links, launchers, ejection seats and craft among them. All of those checks
// passed on exactly this text, so an unchanged digest keeps every one of them true. Delete this file with the template.
import {test} from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";

test("the legacy record sheet's template is unchanged until it is deleted",()=>{
  const text=readFileSync(new URL("../templates/record-sheet.hbs",import.meta.url),"utf8").replace(/\r\n/g,"\n");
  assert.equal(createHash("sha256").update(text).digest("hex"),"553e18103500a0e289de4f53964dd2071798396c48c2983f5f0d60ab6910de54",
    "templates/record-sheet.hbs is frozen: add the control to a Workbench template instead, or bring back a test of what changed here");
});
