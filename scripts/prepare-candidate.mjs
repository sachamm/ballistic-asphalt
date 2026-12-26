// SPDX-License-Identifier: GPL-3.0-only
import {readFile,writeFile,mkdir,readdir} from "node:fs/promises";
import {fileURLToPath} from "node:url";
import {resolve,basename} from "node:path";
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {releaseLinks} from "./release-plan.mjs";
import {evidenceTemplate} from "./release-evidence.mjs";
import {releaseNotesTemplate} from "./release-notes.mjs";

const root=fileURLToPath(new URL("../",import.meta.url));
const git=(...args)=>execFileSync("git",args,{cwd:root,encoding:"utf8",stdio:["ignore","pipe","pipe"]}).trim();
if(git("status","--porcelain"))throw new Error("Commit the reviewed candidate configuration first.");
const commit=git("rev-parse","HEAD");
let main;
for(const ref of ["refs/heads/main","refs/remotes/origin/main"]){try{main=git("rev-parse","--verify",ref);break;}catch{}}
if(!main)throw new Error("A main branch reference is required.");
try{git("merge-base","--is-ancestor",commit,main);}catch{throw new Error("Integrate the completed candidate into main before preparing release assets.");}
let configured;
try{configured=JSON.parse(await readFile(resolve(root,"release-plan.json"),"utf8"));}catch{throw new Error("Configure and commit the chosen release plan first; see docs/release-automation.md.");}
const plan=releaseLinks(configured),manifestBytes=execFileSync("git",["show",`${commit}:system.json`],{cwd:root}),manifest=JSON.parse(manifestBytes);
if(manifest.version!==plan.version||manifest.manifest!==plan.manifest||manifest.download!==plan.download)throw new Error("The committed manifest does not match the release plan.");
try{git("rev-parse","--verify",`refs/tags/${plan.tag}`);throw new Error("EXISTING_TAG");}catch(error){if(error.message==="EXISTING_TAG")throw new Error("That version tag already exists. Prepare a new version instead of replacing published assets.");}
const destination=resolve(process.argv[2]??resolve(root,"dist/candidate"));
await mkdir(destination,{recursive:true});
if((await readdir(destination)).length)throw new Error("Choose an empty candidate directory so files from another build cannot be mixed in.");
execFileSync(process.execPath,[resolve(root,"scripts/package.mjs"),resolve(destination,plan.archive)],{cwd:root,stdio:"inherit"});
execFileSync(process.execPath,[resolve(root,"scripts/check-release.mjs"),resolve(destination,plan.archive)],{cwd:root,stdio:"inherit"});
const build=JSON.parse(await readFile(resolve(destination,`${plan.archive}.build.json`),"utf8"));
if(build.commit!==commit||build.version!==plan.version)throw new Error("Package identity does not match the selected source.");
const manifestHash=createHash("sha256").update(manifestBytes).digest("hex");
await writeFile(resolve(destination,"system.json"),manifestBytes);
await writeFile(resolve(destination,"SHA256SUMS"),`${build.package.sha256}  ${build.package.file}\n${build.source.sha256}  ${build.source.file}\n${manifestHash}  system.json\n`);
await writeFile(resolve(destination,"verification-required.json"),JSON.stringify(evidenceTemplate({commit,version:plan.version,channel:plan.channel,stage:plan.stage,archive:build.package,source:build.source,manifestSha256:manifestHash}),null,2)+"\n");
let draft="";
try{draft=await readFile(resolve(root,`docs/release-notes/${plan.version}.md`),"utf8");}catch(error){if(error.code!=="ENOENT")throw error;}
await writeFile(resolve(destination,"RELEASE-NOTES.md"),releaseNotesTemplate({version:plan.version,stage:plan.stage,channel:plan.channel,commit,packageSha256:build.package.sha256,sourceSha256:build.source.sha256,archive:build.package.file,sourceArchive:build.source.file,draft}));
console.log(`Prepared ${basename(plan.archive)} and matching source. Install this exact archive, retain its checksums and complete verification-required.json and RELEASE-NOTES.md, then run check-publishable.mjs.`);
