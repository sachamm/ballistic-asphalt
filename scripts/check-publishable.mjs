// SPDX-License-Identifier: GPL-3.0-only
// Decides whether a candidate has everything the release policy needs, then prints
// the draft-release command. It never contacts GitHub or publishes anything.
import {readFile} from "node:fs/promises";
import {resolve} from "node:path";
import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
import {fileURLToPath} from "node:url";
import {releaseLinks} from "./release-plan.mjs";
import {evidenceProblems,skippedChecks} from "./release-evidence.mjs";
import {releaseNoteProblems} from "./release-notes.mjs";

if(!process.argv[2])throw new Error("Supply the candidate directory.");
const directory=resolve(process.argv[2]),read=name=>readFile(resolve(directory,name));
const hash=data=>createHash("sha256").update(data).digest("hex");
const evidence=JSON.parse(await read("verification-required.json")),manifestBytes=await read("system.json"),manifest=JSON.parse(manifestBytes);
const repository=/^https:\/\/github\.com\/([^/]+\/[^/]+)$/.exec(manifest.url)?.[1],channel=/\/channels\/(testing|stable)\//.exec(manifest.manifest)?.[1];
const plan=releaseLinks({repository,channel,version:manifest.version,stage:evidence.stage});
execFileSync(process.execPath,[fileURLToPath(new URL("check-release.mjs",import.meta.url)),resolve(directory,plan.archive)],{stdio:["ignore","ignore","inherit"]});
const build=JSON.parse(await read(`${plan.archive}.build.json`)),notes=(await read("RELEASE-NOTES.md")).toString("utf8"),manifestSha256=hash(manifestBytes);
const problems=[];
if(build.source?.file!==plan.sourceArchive)problems.push(`Source archive filename ${build.source?.file} does not match expected ${plan.sourceArchive}`);
const sums=`${build.package.sha256}  ${build.package.file}\n${build.source.sha256}  ${build.source.file}\n${manifestSha256}  system.json\n`;
if((await read("SHA256SUMS")).toString("utf8")!==sums)problems.push("SHA256SUMS does not match the assets");
const {archiveEntries}=await import("./archive.mjs");
if(!archiveEntries(await read(plan.archive)).get("system.json").equals(manifestBytes))problems.push("system.json differs from the one inside the install archive");
const identity={commit:build.commit,version:manifest.version,packageSha256:build.package.sha256,sourceSha256:build.source.sha256};
problems.push(...evidenceProblems(evidence,{...identity,channel,manifestSha256,verified:manifest.compatibility?.verified}));
problems.push(...releaseNoteProblems(notes,{...identity,foundryBuild:evidence.foundryBuild,exceptions:skippedChecks(evidence)}));
if(problems.length){console.error(`Not ready to publish:\n- ${problems.join("\n- ")}`);process.exitCode=1;}
else {
  const assets=[build.package.file,build.source.file,"system.json","SHA256SUMS"].map(name=>`"${resolve(directory,name)}"`).join(" ");
  console.log(`Ready for a draft release. Nothing was uploaded. With Sacha's approval, run:\ngh release create ${plan.tag} --repo ${plan.repository} --draft${plan.stage==="release"?"":" --prerelease"} --target ${build.commit} --title "Ballistic Asphalt ${plan.version}" --notes-file "${resolve(directory,"RELEASE-NOTES.md")}" ${assets}\nPublishing that draft creates the tag ${plan.tag}.`);
}
