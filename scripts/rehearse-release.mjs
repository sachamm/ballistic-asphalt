// SPDX-License-Identifier: GPL-3.0-only
// Build a full candidate from the current clean commit in a throwaway clone. The
// version and links exist only there, so nothing in this repository changes.
import {mkdtemp,rm,mkdir,readdir} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {execFileSync} from "node:child_process";
import {fileURLToPath} from "node:url";

const [repository,channel,version,stage,output]=process.argv.slice(2);
if(!output)throw new Error("Usage: rehearse-release.mjs OWNER/REPOSITORY testing|stable VERSION alpha|beta|release OUTPUT-DIRECTORY");
const root=fileURLToPath(new URL("../",import.meta.url)),destination=resolve(output);
const git=(cwd,...args)=>execFileSync("git",args,{cwd,encoding:"utf8",stdio:["ignore","pipe","pipe"]}).trim();
if(git(root,"status","--porcelain"))throw new Error("Commit your changes first; a rehearsal packages a clean commit.");
await mkdir(destination,{recursive:true});
if((await readdir(destination)).length)throw new Error("Choose an empty output directory.");
const commit=git(root,"rev-parse","HEAD"),clone=await mkdtemp(join(tmpdir(),"ba-rehearsal-"));
try {
  git(root,"clone","--quiet","--shared","--no-checkout",root,clone);
  git(clone,"checkout","--quiet","-B","main",commit);
  const run=(name,...args)=>execFileSync(process.execPath,[join(clone,"scripts",name),...args],{cwd:clone,stdio:"inherit"});
  run("configure-release.mjs",repository,channel,version,stage);
  git(clone,"add","--all");
  git(clone,"-c","user.name=Release rehearsal","-c","user.email=rehearsal@example.invalid","-c","commit.gpgsign=false","commit","--quiet","--allow-empty","-m",`Rehearse ${version}`);
  run("prepare-candidate.mjs",destination);
  console.log(`Rehearsal only: built from ${commit} plus a throwaway version commit. Do not publish these files.`);
} finally {
  await rm(clone,{recursive:true,force:true,maxRetries:5,retryDelay:200});
}
