// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,mkdir,writeFile,readFile,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {spawnSync} from "node:child_process";
import {fileURLToPath} from "node:url";

const project=fileURLToPath(new URL("../",import.meta.url));
const check=(...paths)=>spawnSync(process.execPath,[join(project,"scripts/check-originality.mjs"),...paths],{encoding:"utf8"});

test("the copied-prose check reads every text in a folder and refuses one too short to check",async t=>{
  const folder=await mkdtemp(join(tmpdir(),"ba-originality-"));
  t.after(()=>rm(folder,{recursive:true,force:true}));
  const books=join(folder,"books");await mkdir(books);
  const filler="zyxw qponm ".repeat(600);
  await writeFile(join(books,"a.txt"),filler);await writeFile(join(books,"b.txt"),filler);
  const clean=check(books);assert.equal(clean.status,0,clean.stderr);assert.match(clean.stdout,/against 2 reference texts/);
  // The project's own README stands in for a book, so the check must report it.
  await writeFile(join(books,"b.txt"),filler+await readFile(join(project,"README.md"),"utf8"));
  const copied=check(books);assert.notEqual(copied.status,0);assert.match(copied.stderr,/Review possible copied prose in: .*README\.md/);
  await writeFile(join(books,"b.txt"),"Image-only scan.");
  assert.match(check(books).stderr,/Too little text to check against: .*b\.txt/);
  assert.match(check(join(folder,"books"),join(project,"README.md")).stderr,/outside the repository/);
});
