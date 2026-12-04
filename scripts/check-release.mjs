// SPDX-License-Identifier: GPL-3.0-only
import {readFile} from "node:fs/promises";
import {resolve,dirname,basename} from "node:path";
import {createHash} from "node:crypto";
import {archiveEntries,prohibitedReleasePath,archiveComment} from "./archive.mjs";

const archive=resolve(process.argv[2]),build=JSON.parse(await readFile(`${archive}.build.json`,"utf8"));
if(build.package.file!==basename(archive)||build.source.file!==basename(build.source.file))throw new Error("Release metadata contains an unexpected asset path.");
const packageBytes=await readFile(archive),sourceBytes=await readFile(resolve(dirname(archive),build.source.file));
const hash=data=>createHash("sha256").update(data).digest("hex");
if(hash(packageBytes)!==build.package.sha256||hash(sourceBytes)!==build.source.sha256)throw new Error("Release checksum mismatch.");
if(!/^[0-9a-f]{40}$/.test(build.commit)||archiveComment(sourceBytes)!==build.commit)throw new Error("Source archive commit identity mismatch.");
const runtime=archiveEntries(packageBytes),source=archiveEntries(sourceBytes),prefix="ballistic-asphalt-source/";
for(const [name,data]of runtime) {
  if(prohibitedReleasePath(name))throw new Error(`Prohibited runtime entry: ${name}`);
  if(!source.get(prefix+name)?.equals(data))throw new Error(`Runtime/source mismatch: ${name}`);
}
for(const name of source.keys())if(prohibitedReleasePath(name))throw new Error(`Prohibited source entry: ${name}`);
for(const name of ["system.json","LICENSE","docs/licensing.md"])if(!runtime.has(name))throw new Error(`Missing required release file: ${name}`);
if(runtime.has("module/rules/trip-mass.mjs")&&!runtime.has("docs/trip-mass.md"))throw new Error("Missing packaged departure-mass guide linked from the quick start.");
for(const name of ["scripts/package.mjs","scripts/archive.mjs","scripts/check.mjs"])if(!source.has(prefix+name))throw new Error(`Missing corresponding build/check source: ${name}`);
if(!runtime.get("LICENSE").toString().includes("GNU GENERAL PUBLIC LICENSE"))throw new Error("Missing GPL license text.");
const manifest=JSON.parse(runtime.get("system.json"));
if(manifest.version!==build.version||manifest.id!=="ballistic-asphalt")throw new Error("Release manifest identity mismatch.");
console.log(`Verified ${runtime.size} runtime entries against matching source and both SHA-256 values, version ${build.version}, commit ${build.commit}.`);
