// SPDX-License-Identifier: GPL-3.0-only
import {readFile,mkdir,writeFile} from "node:fs/promises";
import {resolve,dirname,relative} from "node:path";
import {fileURLToPath} from "node:url";
import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
import {crc32,archiveEntries} from "./archive.mjs";
import {selectPackagedFiles} from "./release-files.mjs";
import {assetRecordProblems} from "./content-rules.mjs";
const root=fileURLToPath(new URL("../",import.meta.url));
const manifest=JSON.parse(await readFile(resolve(root,"system.json"),"utf8"));
const destination=resolve(process.argv[2]??resolve(root,`dist/${manifest.id}-${manifest.version}.zip`));
if(execFileSync("git",["status","--porcelain"],{cwd:root,encoding:"utf8"}).trim())throw new Error("Package an identified clean commit; commit changes first.");
const commit=execFileSync("git",["rev-parse","HEAD"],{cwd:root,encoding:"utf8"}).trim();
const source=destination.replace(/\.zip$/i,"")+"-source.zip",prefix=`${manifest.id}-source/`;
await mkdir(dirname(destination),{recursive:true});
execFileSync("git",["-c","core.autocrlf=false","-c","core.eol=lf","archive","--format=zip",`--prefix=${prefix}`,"--output",source,commit],{cwd:root,stdio:"pipe"});
// The install files come out of the source archive itself, so the two always match.
const sourceBytes=await readFile(source),committed=new Map([...archiveEntries(sourceBytes)].filter(([name])=>!name.endsWith("/")).map(([name,data])=>[name.slice(prefix.length),data]));
const unrecorded=assetRecordProblems(committed);
if(unrecorded.length)throw new Error(`Unrecorded assets:\n${unrecorded.join("\n")}`);
const entries=selectPackagedFiles([...committed.keys()]);
const local=[],central=[];let offset=0;
for(const entry of entries){
  const name=Buffer.from(entry),data=committed.get(entry),crc=crc32(data);
  if(data.length>0xffffffff)throw new Error("Package entry is too large.");
  const header=Buffer.alloc(30);header.writeUInt32LE(0x04034b50,0);header.writeUInt16LE(20,4);header.writeUInt16LE(0x800,6);header.writeUInt16LE(33,12);header.writeUInt32LE(crc,14);header.writeUInt32LE(data.length,18);header.writeUInt32LE(data.length,22);header.writeUInt16LE(name.length,26);
  local.push(header,name,data);
  const directory=Buffer.alloc(46);directory.writeUInt32LE(0x02014b50,0);directory.writeUInt16LE(20,4);directory.writeUInt16LE(20,6);directory.writeUInt16LE(0x800,8);directory.writeUInt16LE(33,14);directory.writeUInt32LE(crc,16);directory.writeUInt32LE(data.length,20);directory.writeUInt32LE(data.length,24);directory.writeUInt16LE(name.length,28);directory.writeUInt32LE(offset,42);central.push(directory,name);offset+=header.length+name.length+data.length;
}
const size=central.reduce((sum,part)=>sum+part.length,0),end=Buffer.alloc(22);
end.writeUInt32LE(0x06054b50,0);end.writeUInt16LE(entries.length,8);end.writeUInt16LE(entries.length,10);end.writeUInt32LE(size,12);end.writeUInt32LE(offset,16);
const zip=Buffer.concat([...local,...central,end]);await writeFile(destination,zip);
const hash=createHash("sha256").update(zip).digest("hex");await writeFile(`${destination}.sha256`,`${hash}  ${relative(dirname(destination),destination)}\n`);
const sourceHash=createHash("sha256").update(sourceBytes).digest("hex");
await writeFile(`${source}.sha256`,`${sourceHash}  ${relative(dirname(source),source)}\n`);
await writeFile(`${destination}.build.json`,JSON.stringify({commit,version:manifest.version,package:{file:relative(dirname(destination),destination),sha256:hash},source:{file:relative(dirname(source),source),sha256:sourceHash}},null,2)+"\n");
console.log(`Packaged ${entries.length} system and notice files: ${destination}\nSHA-256 ${hash}\nCorresponding source: ${source}\nSource commit: ${commit}`);
