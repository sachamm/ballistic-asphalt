// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {selectPackagedFiles,packagedFiles} from "../scripts/release-files.mjs";
import {contentProblems,runtimeProblems,manifestLinkProblems} from "../scripts/release-content.mjs";
import {evidenceTemplate,evidenceProblems,skippedChecks} from "../scripts/release-evidence.mjs";
import {releaseNotesTemplate,releaseNoteProblems,noteSections} from "../scripts/release-notes.mjs";
import {releaseLinks} from "../scripts/release-plan.mjs";
import {compareVersions,foundryOffersUpdate,channelTarget,checkPublicArchive,checkPublicArchives} from "../scripts/promote-channel.mjs";

const text=value=>Buffer.from(value);
const manifestFor=(version,channel,stage)=>{const plan=releaseLinks({repository:"example/project",version,channel,stage});return {id:"ballistic-asphalt",version,url:plan.url,manifest:plan.manifest,download:plan.download};};

test("packaging takes listed files only and stops on an unlisted type in a runtime directory",()=>{
  assert(packagedFiles.includes("assets/SOURCES.md"),"the asset provenance record ships in the install ZIP");
  const names=[...packagedFiles,"module/rules/a.mjs","module/rules/README.md","assets/extra.md","docs/todo.md","tests/a.test.mjs","package.json"];
  assert.deepEqual(selectPackagedFiles(names),[...packagedFiles,"module/rules/a.mjs"].sort());
  for(const stray of ["module/notes.txt","assets/map.pdf","lang/en.csv","templates/noextension"])assert.throws(()=>selectPackagedFiles([...names,stray]),new RegExp(stray.replace(".","\\.")));
  assert.throws(()=>selectPackagedFiles(names.filter(name=>name!=="LICENSE")),/Missing packaged files: LICENSE/);
});

test("content checks reject rulebook files, worlds, credentials and test output by name and by content",()=>{
  for(const name of ["docs/book.pdf","docs/scan.tiff","docs/rules.txt","worlds/duel/world.json","module/data/actors.db","data/000005.ldb","Config/options.json","Config/license.json",".env","keys/server.pem",".npmrc","coverage/index.html","test-results/run.json","tests/output.log"])assert(contentProblems(name,text("x")).length,name);
  // Built from parts so this file does not itself look like it holds a secret.
  for(const secret of ["-----BEGIN RSA "+"PRIVATE KEY-----","gh"+"p_"+"a".repeat(36),"github"+"_pat_"+"b".repeat(40),"AK"+"IA"+"A".repeat(16),"sk"+"-ant-"+"c".repeat(30)])assert.match(contentProblems("module/a.mjs",text(`const key="${secret}";`)).join(),/possible/);
  assert.match(contentProblems("docs/notes.md",text("%PDF-1.7")).join(),/PDF document/);
  assert.match(contentProblems("assets/car.png",Buffer.from([0x50,0x4b,3,4])).join(),/ZIP/);
  assert.match(contentProblems("lang/en.json",Buffer.from([0x7b,0,0x7d])).join(),/binary/);
  for(const name of ["LICENSE","docs/licensing.md","module/rules/world-time.mjs","tests/fixtures/classic.json",".env.example"])assert.deepEqual(contentProblems(name,text("plain text")),[]);
  assert.deepEqual(contentProblems("assets/car.png",Buffer.from([0x89,0x50,0,1])),[]);
});

test("the install archive must hold everything its manifest, imports and templates name",()=>{
  const entries=new Map([["system.json",text(JSON.stringify({esmodules:["ballistic-asphalt.mjs"],styles:["styles/a.css"],languages:[{path:"lang/en.json"}]}))],["styles/a.css",text("")],["lang/en.json",text("{}")],
    ["ballistic-asphalt.mjs",text('import "./module/a.mjs";\nimport {b} fr'+'om "./module/b.mjs";\nconst c=await import("./module/c.mjs");\nconst t="systems/ballistic-asphalt/templates/t.hbs";')]]);
  assert.equal(runtimeProblems(entries).length,4);
  for(const name of ["module/a.mjs","module/b.mjs","module/c.mjs","templates/t.hbs"])entries.set(name,text(""));
  assert.deepEqual(runtimeProblems(entries),[]);
  entries.set("tests/a.test.mjs",text(""));assert.match(runtimeProblems(entries).join(),/not on the packaging list/);
  entries.delete("styles/a.css");assert.match(runtimeProblems(entries).join(),/styles\/a\.css, which is not packaged/);
});

test("update links must match the version and keep test versions off the stable channel",()=>{
  assert.deepEqual(manifestLinkProblems({version:"0.1.1"}),[]);
  assert.deepEqual(manifestLinkProblems(manifestFor("0.2.0-alpha.1","testing","alpha")),[]);
  assert.deepEqual(manifestLinkProblems(manifestFor("1.0.0","stable","release")),[]);
  assert(manifestLinkProblems({...manifestFor("0.2.0","testing","alpha"),version:"0.2.1"}).length);
  const alpha=manifestFor("0.2.0-alpha.1","testing","alpha");
  assert(manifestLinkProblems({...alpha,manifest:alpha.manifest.replace("testing","stable")}).length);
  assert(manifestLinkProblems({...alpha,download:"https://github.com/example/project/releases/latest/download/system.zip"}).length);
});

const identity={commit:"a".repeat(40),version:"0.2.0-alpha.1",packageSha256:"b".repeat(64),sourceSha256:"c".repeat(64)};
const expected={...identity,channel:"testing",manifestSha256:"d".repeat(64),verified:"14.370"};
const passed=()=>{const evidence=evidenceTemplate({commit:identity.commit,version:identity.version,channel:"testing",stage:"alpha",archive:{sha256:identity.packageSha256},source:{sha256:identity.sourceSha256},manifestSha256:expected.manifestSha256});
  evidence.foundryBuild="14.370";for(const check of evidence.checks)Object.assign(check,{result:"passed",evidence:"Done."});return evidence;};
const check=(evidence,id)=>evidence.checks.find(item=>item.id===id);

test("evidence requires an exact matching build from Foundry generation 14 or later",()=>{
  for(const foundryBuild of ["14.371","15.1","20.0"]) {
    const evidence={...passed(),foundryBuild};
    assert.deepEqual(evidenceProblems(evidence,{...expected,verified:foundryBuild}),[]);
    assert.match(evidenceProblems(evidence,expected).join("\n"),/manifest claims Foundry/);
  }
  for(const foundryBuild of ["13.348","014.371","14","14.371-beta"]) {
    assert.match(evidenceProblems({...passed(),foundryBuild},{...expected,verified:foundryBuild}).join("\n"),/exact Foundry build/);
  }
});

test("evidence must be complete, for this exact build, and match the claimed Foundry build",()=>{
  assert.deepEqual(evidenceProblems(passed(),expected),[]);
  for(const [change,pattern]of [
    [e=>{e.archive.sha256="0".repeat(64);},/install archive/],[e=>{e.commit="0".repeat(40);},/commit/],
    [e=>{e.foundryBuild="";},/exact Foundry build/],[e=>{e.foundryBuild="14.371";},/claims Foundry 14\.370/],
    [e=>{check(e,"install").result="skipped";},/install is skipped/],[e=>{check(e,"duel").result="failed";},/duel is failed/],
    [e=>{check(e,"records").evidence=" ";},/say what was done/],[e=>{e.checks.pop();},/expected one record/]
  ]){const evidence=passed();change(evidence);assert.match(evidenceProblems(evidence,expected).join("\n"),pattern);}
  const skipped=passed();check(skipped,"upgrade").result="skipped";assert.deepEqual(evidenceProblems(skipped,expected),[]);assert.deepEqual(skippedChecks(skipped),["upgrade"]);
});

test("release notes need every policy field, both checksums and any skipped check",()=>{
  const draft=releaseNotesTemplate({...identity,stage:"alpha",channel:"testing",archive:"a.zip",sourceArchive:"a-source.zip"});
  assert.equal(releaseNoteProblems(draft,identity).length,noteSections.length);
  const done=draft.replace(/^TODO:.*$/gm,"Foundry 14.370.");
  assert.deepEqual(releaseNoteProblems(done,{...identity,foundryBuild:"14.370"}),[]);
  assert.match(releaseNoteProblems(done,{...identity,foundryBuild:"14.371"}).join(),/14\.371/);
  assert.match(releaseNoteProblems(done,{...identity,exceptions:["upgrade"]}).join(),/does not name upgrade/);
  assert.match(releaseNoteProblems(done.replace("## Known limitations","## Other"),identity).join(),/Known limitations/);
  assert.match(releaseNoteProblems(done.replace(identity.sourceSha256,""),identity).join(),/source archive checksum/);
});

test("a channel only moves forward to its own version",()=>{
  const order=["0.2.0-alpha.1","0.2.0-alpha.2","0.2.0-alpha.10","0.2.0-beta.1","0.2.0","0.10.0","1.0.0-rc.1","1.0.0"];
  for(let i=1;i<order.length;i++){assert(compareVersions(order[i-1],order[i])<0,order[i]);assert(compareVersions(order[i],order[i-1])>0,order[i]);}
  assert.throws(()=>compareVersions("0.2.0","0.2"),/Cannot compare/);
  const next=manifestFor("0.2.0-alpha.2","testing","alpha");
  assert.equal(channelTarget(next,"alpha",{version:"0.2.0-alpha.1"}).path,"channels/testing/system.json");
  for(const version of ["0.2.0-alpha.2","0.2.0"])assert.throws(()=>channelTarget(next,"alpha",{version}),/already offers/);
  assert.throws(()=>channelTarget({...next,manifest:next.manifest.replace("testing","stable")},"alpha"),/policy/);
});

test("a channel refuses a version that Foundry would not offer as an update",()=>{
  // Results observed from Foundry 14.371's own version comparison.
  for(const [next,current,offered]of [
    ["0.2.0-alpha.2","0.2.0-alpha.1",true],["0.2.0-alpha.10","0.2.0-alpha.9",true],["0.2.0-beta.1","0.2.0-alpha.3",true],["0.2.1","0.2.0-alpha.1",true],["0.3.0-alpha.1","0.2.0",true],
    ["0.2.0","0.2.0-alpha.1",false],["1.0.0","1.0.0-rc.1",false],["0.2.10-alpha.1","0.2.9-alpha.1",false],["0.2.0","0.2.0",false]
  ])assert.equal(foundryOffersUpdate(next,current),offered,`${next} after ${current}`);
  const target=(version,current)=>channelTarget(manifestFor(version,"testing","beta"),"beta",{version:current}).path;
  for(const [next,current]of [["0.2.0","0.2.0-alpha.1"],["0.2.10-alpha.1","0.2.9-alpha.1"]])assert.throws(()=>target(next,current),/Foundry would not offer/);
  assert.equal(target("0.2.1","0.2.0-alpha.1"),"channels/testing/system.json");
  // Foundry alone would accept this step back from a finished version.
  assert(foundryOffersUpdate("0.2.0-alpha.1","0.2.0"));assert.throws(()=>target("0.2.0-alpha.1","0.2.0"),/already offers/);
});

test("promotion requires both public archives to match the tested bytes",async()=>{
  const plan={download:"https://example.invalid/install.zip",sourceDownload:"https://example.invalid/source.zip"};
  const hash=value=>createHash("sha256").update(value).digest("hex");
  const hashes={archive:hash("install"),source:hash("source")};
  const reply=missing=>async url=>new Response(url===plan.download?"install":"source",{status:url===missing?404:200});
  await checkPublicArchives(plan,hashes,reply());
  for(const [key,field,label] of [["archive","download","archive"],["source","sourceDownload","source archive"]]) {
    await assert.rejects(checkPublicArchives(plan,hashes,reply(plan[field])),new RegExp(label+" is not public yet .*404"));
    await assert.rejects(checkPublicArchives(plan,{...hashes,[key]:"0".repeat(64)},reply()),new RegExp("not the "+label+" that was tested"));
    for(const value of [undefined,"bad","z".repeat(64)]) {
      await assert.rejects(checkPublicArchives(plan,{...hashes,[key]:value},reply()),new RegExp(label+" SHA-256"));
      await assert.rejects(checkPublicArchives({...plan,[field]:value},hashes,reply()),new RegExp(label+" URL"));
    }
  }
});

test("a channel offers a version only when the public archive is the tested one",async()=>{
  const plan={download:"https://example.invalid/a.zip"},bytes=text("archive"),sha=createHash("sha256").update(bytes).digest("hex");
  const reply=(ok,status)=>async()=>({ok,status,arrayBuffer:async()=>bytes});
  await checkPublicArchive(plan,sha,reply(true,200));
  await assert.rejects(checkPublicArchive(plan,sha,reply(false,404)),/not public yet/);
  await assert.rejects(checkPublicArchive(plan,"0".repeat(64),reply(true,200)),/not the archive that was tested/);
});
