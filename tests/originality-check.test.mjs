// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,mkdir,writeFile,readFile,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {spawnSync} from "node:child_process";
import {fileURLToPath} from "node:url";
import {coinedNames,sharedRuns} from "../scripts/text-runs.mjs";

const project=fileURLToPath(new URL("../",import.meta.url));
const filler="zyxw qponm ".repeat(600);
async function folder(t) {
  const path=await mkdtemp(join(tmpdir(),"ba-originality-"));
  t.after(()=>rm(path,{recursive:true,force:true}));
  return path;
}

test("the copied-prose check uses the external library, and skips with a message without one",async t=>{
  const library=await folder(t),books=join(library,"full-text"),lists=join(library,"originality-lists");
  const check=(...paths)=>spawnSync(process.execPath,[join(project,"scripts/check-originality.mjs"),...paths],{encoding:"utf8",env:{...process.env,BA_REFERENCE_LIBRARY:library,BA_REFERENCE_TEXT:""}});
  const skipped=check();assert.equal(skipped.status,0,skipped.stderr);assert.match(skipped.stdout,/Skipped the copied-prose check: there is no reference library at/);
  await mkdir(books);await mkdir(lists);
  await writeFile(join(books,"a.txt"),filler);await writeFile(join(books,"b.txt"),filler);
  const clean=check();assert.equal(clean.status,0,clean.stderr);assert.match(clean.stdout,/against 2 reference texts and 0 coined names/);
  // An item name may stay as a search term once the library lists it as one.
  const term=["capacitor","supercharger","Improved"].reverse().join(" ");await writeFile(join(lists,"coined-names.txt"),term);
  assert.match(check().stderr,/module\/data\/also-called\.mjs: uses the coined name/);
  await writeFile(join(lists,"search-terms.txt"),`${term.toLowerCase()}\nzyxw qponm`);assert.equal(check().status,0);
  // It is allowed in that one file only.
  await writeFile(join(lists,"coined-names.txt"),`${term}\nzyxw qponm`);assert.match(check().stderr,/tests\/originality-check\.test\.mjs: uses the coined name "zyxw qponm"/);assert.doesNotMatch(check().stderr,/also-called/);
  // The project's own README stands in for a book, so the check must report it and its line.
  await writeFile(join(books,"b.txt"),filler+await readFile(join(project,"README.md"),"utf8"));
  // This name is only in a test, and the planning documents may use such names.
  await writeFile(join(lists,"coined-names.txt"),"# Names\nzyxw qponm\n");
  const copied=check();assert.notEqual(copied.status,0);assert.match(copied.stderr,/README\.md:\d+: \d+ words: /);assert.match(copied.stderr,/tests\/originality-check\.test\.mjs: uses the coined name "zyxw qponm"/);
  await writeFile(join(books,"b.txt"),"Image-only scan.");
  assert.match(check(books).stderr,/Too little text to check against: .*b\.txt/);
  assert.match(check(books,join(project,"README.md")).stderr,/outside the repository/);
});

test("shared runs are found at nine words, across a line-break hyphen and around one changed word",async t=>{
  const book=join(await folder(t),"book.txt");
  await writeFile(book,`${filler} a purple walrus quietly painted seven tall ladders behind our old green-\nhouse while three patient otters counted every single brass button twice`);
  const runs=async(text,options)=>(await sharedRuns([{name:"a.yml",text}],[book],options)).map(({run,length,line})=>({run,length,line}));
  assert.deepEqual(await runs("first line\nPurple walrus quietly painted seven tall ladders behind our shed"),[{run:"purple walrus quietly painted seven tall ladders behind our",length:9,line:2}]);
  assert.deepEqual(await runs("walrus quietly painted seven tall ladders behind our"),[],"eight words pass");
  assert.equal((await runs("ladders behind our old greenhouse while three patient otters"))[0].length,9);
  assert.equal((await runs("patient otters counted every single brass button twice, seven tall ladders")).length,0);
  assert.equal((await runs("purple walrus quietly painted seven tall steps behind our old greenhouse while three"))[0].length,13);
  assert.deepEqual(await runs("Purple walrus quietly painted seven tall ladders behind our shed",{allowed:["A purple walrus quietly painted seven tall ladders behind our"]}),[]);
});

test("a one-word coined name must match its capitals",()=>{
  const names=["Zephyrcat","Brass Otter"];
  assert.deepEqual(coinedNames("The Zephyrcat and the brass-otter plant.",names),names);
  assert.deepEqual(coinedNames("The Zephyrcat's armor and the Brass Otter’s garage.",names),names);
  assert.deepEqual(coinedNames("A zephyrcat, Zephyrcats and a brass plant.",names),[]);
});
