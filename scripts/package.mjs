import {readFile,readdir,mkdir,writeFile} from "node:fs/promises";
import {resolve,dirname,relative} from "node:path";
import {fileURLToPath} from "node:url";
import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
const root=fileURLToPath(new URL("../",import.meta.url));
const manifest=JSON.parse(await readFile(resolve(root,"system.json"),"utf8"));
const destination=resolve(process.argv[2]??resolve(root,`dist/${manifest.id}-${manifest.version}.zip`));
if(execFileSync("git",["status","--porcelain"],{cwd:root,encoding:"utf8"}).trim())throw new Error("Package an identified clean commit; commit changes first.");
const commit=execFileSync("git",["rev-parse","HEAD"],{cwd:root,encoding:"utf8"}).trim();
const entries=[];
async function collect(path){for(const entry of await readdir(resolve(root,path),{withFileTypes:true})){const name=`${path}/${entry.name}`;if(entry.isSymbolicLink())throw new Error(`Package input is a link: ${name}`);if(entry.isDirectory())await collect(name);else entries.push(name);}}
entries.push("system.json","ballistic-asphalt.mjs","LICENSE","README.md","CHANGELOG.md","docs/quick-start.md","docs/licensing.md");
for(const directory of ["module","templates","styles","lang","assets"])await collect(directory);
entries.sort();
function crc32(bytes){let crc=0xffffffff;for(const byte of bytes){crc^=byte;for(let bit=0;bit<8;bit++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}return(crc^0xffffffff)>>>0;}
const local=[],central=[];let offset=0;
for(const entry of entries){
  if(/(^|\/)\.\.|\.(pdf|epub|txt|zip)$/i.test(entry))throw new Error(`Disallowed package entry: ${entry}`);
  execFileSync("git",["ls-files","--error-unmatch","--",entry],{cwd:root,stdio:"pipe"});
  const name=Buffer.from(entry),data=execFileSync("git",["show",`${commit}:${entry}`],{cwd:root,maxBuffer:16*1024*1024}),crc=crc32(data);
  if(data.length>0xffffffff)throw new Error("Package entry is too large.");
  const header=Buffer.alloc(30);header.writeUInt32LE(0x04034b50,0);header.writeUInt16LE(20,4);header.writeUInt16LE(0x800,6);header.writeUInt16LE(33,12);header.writeUInt32LE(crc,14);header.writeUInt32LE(data.length,18);header.writeUInt32LE(data.length,22);header.writeUInt16LE(name.length,26);
  local.push(header,name,data);
  const directory=Buffer.alloc(46);directory.writeUInt32LE(0x02014b50,0);directory.writeUInt16LE(20,4);directory.writeUInt16LE(20,6);directory.writeUInt16LE(0x800,8);directory.writeUInt16LE(33,14);directory.writeUInt32LE(crc,16);directory.writeUInt32LE(data.length,20);directory.writeUInt32LE(data.length,24);directory.writeUInt16LE(name.length,28);directory.writeUInt32LE(offset,42);central.push(directory,name);offset+=header.length+name.length+data.length;
}
const size=central.reduce((sum,part)=>sum+part.length,0),end=Buffer.alloc(22);
end.writeUInt32LE(0x06054b50,0);end.writeUInt16LE(entries.length,8);end.writeUInt16LE(entries.length,10);end.writeUInt32LE(size,12);end.writeUInt32LE(offset,16);
const zip=Buffer.concat([...local,...central,end]);await mkdir(dirname(destination),{recursive:true});await writeFile(destination,zip);
const hash=createHash("sha256").update(zip).digest("hex");await writeFile(`${destination}.sha256`,`${hash}  ${relative(dirname(destination),destination)}\n`);
const source=destination.replace(/\.zip$/i,"")+"-source.zip";
execFileSync("git",["archive","--format=zip",`--prefix=${manifest.id}-source/`,"--output",source,commit],{cwd:root,stdio:"pipe"});
const sourceHash=createHash("sha256").update(await readFile(source)).digest("hex");
await writeFile(`${source}.sha256`,`${sourceHash}  ${relative(dirname(source),source)}\n`);
await writeFile(`${destination}.build.json`,JSON.stringify({commit,version:manifest.version,package:{file:relative(dirname(destination),destination),sha256:hash},source:{file:relative(dirname(source),source),sha256:sourceHash}},null,2)+"\n");
console.log(`Packaged ${entries.length} system and notice files: ${destination}\nSHA-256 ${hash}\nCorresponding source: ${source}\nSource commit: ${commit}`);
