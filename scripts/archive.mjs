// SPDX-License-Identifier: GPL-3.0-only
import {inflateRawSync} from "node:zlib";

function directoryEnding(bytes) {
  let end=bytes.length-22;
  while(end>=Math.max(0,bytes.length-65557)&&bytes.readUInt32LE(end)!==0x06054b50)end--;
  if(end<0||end<bytes.length-65557)throw new Error("Missing ZIP directory.");
  if(end+22+bytes.readUInt16LE(end+20)!==bytes.length)throw new Error("Invalid ZIP ending.");
  return end;
}
export function archiveComment(bytes) {
  const end=directoryEnding(bytes);return bytes.subarray(end+22).toString("utf8");
}
export function crc32(bytes) {
  let crc=0xffffffff;
  for(const byte of bytes){crc^=byte;for(let bit=0;bit<8;bit++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}
  return(crc^0xffffffff)>>>0;
}
export function archiveEntries(bytes) {
  const end=directoryEnding(bytes);
  let offset=bytes.readUInt32LE(end+16);const entries=new Map();
  for(let i=0;i<bytes.readUInt16LE(end+10);i++) {
    if(bytes.readUInt32LE(offset)!==0x02014b50)throw new Error("Invalid ZIP directory entry.");
    const method=bytes.readUInt16LE(offset+10),size=bytes.readUInt32LE(offset+20),length=bytes.readUInt16LE(offset+28),extra=bytes.readUInt16LE(offset+30),comment=bytes.readUInt16LE(offset+32),local=bytes.readUInt32LE(offset+42);
    const name=bytes.subarray(offset+46,offset+46+length).toString("utf8");
    if(name.startsWith("/")||/^[A-Za-z]:/.test(name)||name.includes("\\")||name.split("/").includes("..")||entries.has(name))throw new Error(`Unsafe or duplicate archive path: ${name}`);
    if(((bytes.readUInt32LE(offset+38)>>>16)&0o170000)===0o120000)throw new Error(`Archive contains a symbolic link: ${name}`);
    if(bytes.readUInt32LE(local)!==0x04034b50)throw new Error("Invalid ZIP local entry.");
    if(bytes.subarray(local+30,local+30+bytes.readUInt16LE(local+26)).toString("utf8")!==name)throw new Error("ZIP directory/local names differ.");
    if(bytes.readUInt16LE(offset+8)&1)throw new Error("Encrypted release archives are unsupported.");
    const start=local+30+bytes.readUInt16LE(local+26)+bytes.readUInt16LE(local+28),compressed=bytes.subarray(start,start+size);
    if(![0,8].includes(method))throw new Error("Unsupported ZIP compression.");
    const data=method===8?inflateRawSync(compressed):compressed;
    if(data.length!==bytes.readUInt32LE(offset+24))throw new Error(`Incorrect archive entry size: ${name}`);
    if(crc32(data)!==bytes.readUInt32LE(offset+16))throw new Error(`Archive CRC mismatch: ${name}`);
    entries.set(name,data);offset+=46+length+extra+comment;
  }
  return entries;
}

export function prohibitedReleasePath(name) {
  return /(^|\/)(?:\.git|\.runtime|runtime|reference|references|worlds|UserData)(\/|$)/i.test(name)||/\.(?:pdf|epub|zip|local\.json)$/i.test(name)||/(^|\/)\.env(?:\.|$)/.test(name)&&!name.endsWith(".env.example");
}
