// SPDX-License-Identifier: GPL-3.0-only
import {readFile,writeFile,mkdir} from "node:fs/promises";
import {fileURLToPath} from "node:url";
import {resolve,basename} from "node:path";
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {releaseLinks} from "./release-plan.mjs";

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
execFileSync(process.execPath,[resolve(root,"scripts/package.mjs"),resolve(destination,plan.archive)],{cwd:root,stdio:"inherit"});
execFileSync(process.execPath,[resolve(root,"scripts/check-release.mjs"),resolve(destination,plan.archive)],{cwd:root,stdio:"inherit"});
const build=JSON.parse(await readFile(resolve(destination,`${plan.archive}.build.json`),"utf8"));
if(build.commit!==commit||build.version!==plan.version)throw new Error("Package identity does not match the selected source.");
const manifestHash=createHash("sha256").update(manifestBytes).digest("hex");
await writeFile(resolve(destination,"system.json"),manifestBytes);
await writeFile(resolve(destination,"SHA256SUMS"),`${build.package.sha256}  ${build.package.file}\n${build.source.sha256}  ${build.source.file}\n${manifestHash}  system.json\n`);
await writeFile(resolve(destination,"verification-required.json"),JSON.stringify({commit,version:plan.version,channel:plan.channel,stage:plan.stage,archive:build.package,source:build.source,manifestSha256:manifestHash,status:"awaiting archive verification",required:["actual ZIP installed in disposable Foundry","exact Foundry build recorded","GM/player creation, saves, reloads and permissions","movement/combat and complete duel for playable claims","supported saved-data upgrades and recovery","license/provenance and matching source audit"]},null,2)+"\n");
await writeFile(resolve(destination,"RELEASE-NOTES.md"),`# Ballistic Asphalt ${plan.version} · ${plan.stage} candidate\n\nSource: ${commit}\nUpdate channel: ${plan.channel}\n\nRecord player-visible changes and current limitations from the identified source's CHANGELOG.md, README.md and docs/todo.md. Archive verification is pending; complete verification-required.json with actual evidence before preparing the public release.\n`);
console.log(`Prepared ${basename(plan.archive)} and matching source. Install this exact archive, retain its checksums and complete the recorded verification before publishing.`);
