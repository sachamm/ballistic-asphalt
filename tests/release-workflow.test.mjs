// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,mkdir,writeFile,readFile,copyFile,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve,sep} from "node:path";
import {execFileSync} from "node:child_process";
import {fileURLToPath} from "node:url";
import {archiveEntries,crc32,prohibitedReleasePath} from "../scripts/archive.mjs";

test("candidate preparation audits real archives, retains matching source and rejects incomplete/reused versions",async t=>{
  const root=await mkdtemp(join(tmpdir(),"ba-candidate-")),project=fileURLToPath(new URL("../",import.meta.url));
  t.after(async()=>{assert(resolve(root).startsWith(resolve(tmpdir())+sep+"ba-candidate-"));await rm(root,{recursive:true,force:true});});
  for(const path of ["scripts","docs","module","templates","styles","lang","assets"])await mkdir(join(root,path));
  for(const name of ["package.mjs","release-plan.mjs","configure-release.mjs","prepare-candidate.mjs","archive.mjs","check-release.mjs","check.mjs","release-files.mjs","release-content.mjs","release-evidence.mjs","release-notes.mjs","check-publishable.mjs"])await copyFile(join(project,"scripts",name),join(root,"scripts",name));
  await copyFile(join(project,"LICENSE"),join(root,"LICENSE"));
  for(const name of ["README.md","CHANGELOG.md","docs/licensing.md","docs/quick-start.md","docs/trip-mass.md","ballistic-asphalt.mjs"])await writeFile(join(root,name),"Original release-workflow fixture.\n");
  await writeFile(join(root,"system.json"),JSON.stringify({id:"ballistic-asphalt",version:"0.1.0"}));
  await writeFile(join(root,"package.json"),JSON.stringify({version:"0.1.0"}));
  await writeFile(join(root,".gitignore"),"dist/\n");
  const git=(...args)=>execFileSync("git",args,{cwd:root,encoding:"utf8",stdio:"pipe"}).trim();
  const run=(name,...args)=>execFileSync(process.execPath,[join(root,"scripts",name),...args],{cwd:root,encoding:"utf8",stdio:"pipe"});
  const commit=()=>git("-c","user.name=Release fixture","-c","user.email=fixture@example.invalid","commit","-m","Original fixture");
  git("init","--initial-branch=main");
  run("configure-release.mjs","example/project","testing","0.2.0-alpha.1","alpha");git("add",".");commit();
  const sha=git("rev-parse","HEAD");run("prepare-candidate.mjs");
  const output=join(root,"dist/candidate"),archive=join(output,"ballistic-asphalt-0.2.0-alpha.1.zip");
  const build=JSON.parse(await readFile(`${archive}.build.json`,"utf8"));assert.equal(build.commit,sha);
  const entries=archiveEntries(await readFile(archive));assert(entries.get("system.json").equals(await readFile(join(output,"system.json"))));
  assert(entries.get("docs/trip-mass.md").equals(await readFile(join(root,"docs/trip-mass.md"))),"The quick-start guide's departure-mass target must be packaged intact");
  assert.match(await readFile(join(output,"SHA256SUMS"),"utf8"),new RegExp(build.package.sha256));
  const evidence=JSON.parse(await readFile(join(output,"verification-required.json"),"utf8"));assert.equal(evidence.status,"awaiting archive verification");
  assert.throws(()=>run("prepare-candidate.mjs"),/empty candidate directory/);
  assert.throws(()=>run("check-publishable.mjs",output),/install is pending[\s\S]*"Known limitations" is not finished/);
  for(const check of evidence.checks)Object.assign(check,{result:"passed",evidence:"Original fixture evidence."});
  evidence.foundryBuild="14.370";await writeFile(join(output,"verification-required.json"),JSON.stringify(evidence));
  const notes=await readFile(join(output,"RELEASE-NOTES.md"),"utf8");
  await writeFile(join(output,"RELEASE-NOTES.md"),notes.replace(/^TODO:.*$/gm,"Tested on Foundry 14.370."));
  const ready=run("check-publishable.mjs",output);assert.match(ready,/Nothing was uploaded/);assert.match(ready,new RegExp(`gh release create v0\\.2\\.0-alpha\\.1 .*--draft --prerelease --target ${sha}`));
  await writeFile(join(output,"SHA256SUMS"),"0  other.zip\n");assert.throws(()=>run("check-publishable.mjs",output),/SHA256SUMS does not match/);
  await writeFile(join(output,"ballistic-asphalt-0.2.0-alpha.1-source.zip"),Buffer.from("corrupt"));
  assert.throws(()=>run("check-release.mjs",archive),/checksum mismatch/);
  git("tag","v0.2.0-alpha.1");assert.throws(()=>run("prepare-candidate.mjs"),/version tag already exists/);
  git("tag","-d","v0.2.0-alpha.1");
  git("checkout","-b","codex/incomplete");await writeFile(join(root,"unfinished.md"),"Unfinished work.\n");git("add",".");commit();
  assert.throws(()=>run("prepare-candidate.mjs"),/Integrate.*main/);
});

test("archive audit rejects private reference/runtime paths and recognizes the standard CRC vector",()=>{
  assert.equal(crc32(Buffer.from("123456789")),0xcbf43926);
  for(const path of ["docs/book.pdf","references/book.txt","runtime/Config/options.json","worlds/example/data.db",".env","source/.env.production"])assert(prohibitedReleasePath(path),path);
  for(const path of ["LICENSE","docs/reference-ingestion.md",".env.example","module/rules/combat.mjs"])assert(!prohibitedReleasePath(path),path);
  assert.throws(()=>archiveEntries(Buffer.from("invalid")),/ZIP/);
});
