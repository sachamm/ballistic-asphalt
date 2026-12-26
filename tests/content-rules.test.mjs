// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {assetRecord,assetRecordProblems,bookLinkProblems,licenseLineProblems} from "../scripts/content-rules.mjs";

const hash=text=>createHash("sha256").update(text).digest("hex");
const row=(name,text,tool="A person")=>`| \`${name}\` | ${tool} | 2026-12-02 | abc | Nothing | GPL-3.0-only | \`${hash(text)}\` |`;
const repository=(files,rows)=>new Map(Object.entries({...files,...rows&&{[assetRecord]:["# Asset sources","","| File | Made by | Date | First commit | Derived from | License | SHA-256 |","| --- | --- | --- | --- | --- | --- | --- |",...rows].join("\n")}}).map(([name,text])=>[name,Buffer.from(text)]));

test("an asset needs a complete row that matches the file",()=>{
  assert.deepEqual(assetRecordProblems(repository({"module/a.mjs":""})),[]);
  assert.match(assetRecordProblems(repository({"assets/car.svg":"car"})).join(),/SOURCES\.md: missing/);
  assert.deepEqual(assetRecordProblems(repository({"assets/car.svg":"car"},[row("assets/car.svg","car")])),[]);
  for(const [files,rows,expected]of [
    [{"assets/car.svg":"car","assets/map.jpg":"map"},[row("assets/car.svg","car")],/map\.jpg: its origin is not recorded/],
    [{"docs/table.PNG":"table"},[],/table\.PNG: its origin is not recorded/],
    [{"assets/car.svg":"new car"},[row("assets/car.svg","car")],/car\.svg: differs/],
    [{"assets/car.svg":"car"},[row("assets/car.svg","car","")],/incomplete/],
    [{"assets/car.svg":"car"},[row("assets/car.svg","car"),row("assets/car.svg","car")],/listed twice/],
    [{},[row("assets/gone.svg","gone")],/gone\.svg does not exist/]
  ])assert.match(assetRecordProblems(repository(files,rows)).join("\n"),expected);
});

test("a book file may be linked only on the publisher's own site",()=>{
  // Built from parts so this file does not itself hold such a link.
  const link=(host,path)=>"https:"+`//${host}/${path}`;
  for(const good of [link("www.sjgames.com","rules.pdf"),link("warehouse23.com","products/a"),link("github.com","a/b.zip"),link("example.invalid","about-pdf-files")])assert.deepEqual(bookLinkProblems("docs/a.md",`See [it](${good}).`),[],good);
  for(const bad of [link("files.example.invalid","Some%20Book.pdf"),link("example.invalid","a.epub?dl=1"),link("example.invalid","a.PDF#page=2"),link("notsjgames.com","a.pdf"),link("sjgames.com.example.invalid","a.cbz"),link("sjgames.com@example.invalid","a.pdf")])assert.equal(bookLinkProblems("docs/a.md",`See [it](${bad}).`).length,1,bad);
});

test("source files name their license, apart from the generated ones in .github",()=>{
  const line="// SPDX-License-"+"Identifier: GPL-3.0-only";
  assert.deepEqual(licenseLineProblems("module/a.mjs",`${line}\nexport {};`),[]);
  assert.equal(licenseLineProblems("assets/a.svg","<svg/>").length,1);
  for(const name of [".github/tests/a.cjs","docs/a.md"])assert.deepEqual(licenseLineProblems(name,"x"),[]);
});
