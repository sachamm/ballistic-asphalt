// SPDX-License-Identifier: GPL-3.0-only
import {readFile} from "node:fs/promises";
import {resolve,dirname,basename} from "node:path";
import {createHash} from "node:crypto";
import {archiveEntries,archiveComment} from "./archive.mjs";
import {contentProblems,runtimeProblems,manifestLinkProblems} from "./release-content.mjs";
import {assetRecordProblems} from "./content-rules.mjs";

const archive=resolve(process.argv[2]),build=JSON.parse(await readFile(`${archive}.build.json`,"utf8"));
if(build.package.file!==basename(archive)||build.source.file!==basename(build.source.file))throw new Error("Release metadata contains an unexpected asset path.");
const packageBytes=await readFile(archive),sourceBytes=await readFile(resolve(dirname(archive),build.source.file));
const hash=data=>createHash("sha256").update(data).digest("hex");
if(hash(packageBytes)!==build.package.sha256||hash(sourceBytes)!==build.source.sha256)throw new Error("Release checksum mismatch.");
if(!/^[0-9a-f]{40}$/.test(build.commit)||archiveComment(sourceBytes)!==build.commit)throw new Error("Source archive commit identity mismatch.");
const runtime=archiveEntries(packageBytes),source=archiveEntries(sourceBytes),prefix="ballistic-asphalt-source/";
for(const [name,data]of runtime) {
  if(!source.get(prefix+name)?.equals(data))throw new Error(`Runtime/source mismatch: ${name}`);
}
const contents=[...source].filter(([name])=>!name.endsWith("/"));
const problems=contents.flatMap(([name,data])=>name.startsWith(prefix)?contentProblems(name.slice(prefix.length),data):[`${name}: outside the source directory`]);
problems.push(...assetRecordProblems(new Map(contents.map(([name,data])=>[name.slice(prefix.length),data]))));
if(problems.length)throw new Error(`Prohibited release content:\n${problems.join("\n")}`);
for(const name of ["system.json","LICENSE","docs/licensing.md"])if(!runtime.has(name))throw new Error(`Missing required release file: ${name}`);
if(runtime.has("module/rules/trip-mass.mjs")&&!runtime.has("docs/trip-mass.md"))throw new Error("Missing packaged departure-mass guide linked from the quick start.");
for(const name of ["scripts/package.mjs","scripts/archive.mjs","scripts/check.mjs","scripts/release-files.mjs","scripts/release-content.mjs","scripts/content-rules.mjs"])if(!source.has(prefix+name))throw new Error(`Missing corresponding build/check source: ${name}`);
if(!runtime.get("LICENSE").toString().includes("GNU GENERAL PUBLIC LICENSE"))throw new Error("Missing GPL license text.");
const manifest=JSON.parse(runtime.get("system.json"));
if(manifest.version!==build.version||manifest.id!=="ballistic-asphalt")throw new Error("Release manifest identity mismatch.");
const broken=[...runtimeProblems(runtime),...manifestLinkProblems(manifest)];
if(broken.length)throw new Error(`Incomplete install archive:\n${broken.join("\n")}`);
console.log(`Verified ${runtime.size} runtime entries against matching source and both SHA-256 values, version ${build.version}, commit ${build.commit}.`);
