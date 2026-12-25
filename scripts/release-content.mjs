// SPDX-License-Identifier: GPL-3.0-only
import {posix} from "node:path";
import {prohibitedReleasePath} from "./archive.mjs";
import {isPackagedPath} from "./release-files.mjs";
import {releaseLinks} from "./release-plan.mjs";

const pathRules=[
  ["test output",/(^|\/)(?:coverage|test-results|playwright-report|node_modules|dist)(\/|$)|\.(?:log|tap|lcov)$/i],
  ["Foundry world or user data",/(^|\/)(?:Config|Logs|Backups)\/|(^|\/)(?:world|options|license)\.json$|\.(?:db|ldb|sst|sqlite3?)$|(^|\/)(?:MANIFEST-\d+|LOCK)$/i],
  ["credentials",/(^|\/)(?:id_(?:rsa|ed25519|ecdsa)|\.npmrc|\.netrc|credentials(?:\.json)?)$|\.(?:pem|key|p12|pfx)$/i],
  ["rulebook or scan file",/\.(?:docx?|rtf|txt|mobi|azw3?|djvu|cbz|cbr|tiff?)$/i]
];
const secrets=[
  ["private key",/-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ["GitHub token",/\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,})/],
  ["AWS access key",/\bAKIA[0-9A-Z]{16}\b/],
  ["API key",/\bsk-[A-Za-z0-9_-]{24,}/],
  ["Slack token",/\bxox[abposr]-[A-Za-z0-9-]{10,}/]
];
const documentMagic=[["PDF",Buffer.from("%PDF-")],["ZIP, EPUB or Office",Buffer.from([0x50,0x4b,3,4])],["Office",Buffer.from([0xd0,0xcf,0x11,0xe0])],["GZIP",Buffer.from([0x1f,0x8b])]];
const images=/\.(?:png|webp|jpg|woff2)$/i;

/** Problems with one file's path or contents. Copied prose needs check-originality.mjs with a reference text. */
export function contentProblems(name,data) {
  const problems=[];
  if(prohibitedReleasePath(name))problems.push(`${name}: prohibited path`);
  for(const [label,rule]of pathRules)if(rule.test(name))problems.push(`${name}: ${label}`);
  for(const [label,magic]of documentMagic)if(data.subarray(0,magic.length).equals(magic))problems.push(`${name}: contains a ${label} document`);
  if(!images.test(name)) {
    if(data.includes(0))problems.push(`${name}: unexpected binary data`);
    const text=data.toString("utf8");
    for(const [label,rule]of secrets)if(rule.test(text))problems.push(`${name}: possible ${label}`);
  }
  return problems;
}

/** Problems with the install archive as a whole: unlisted files and references to files it does not hold. */
export function runtimeProblems(entries) {
  const problems=[],manifest=JSON.parse(entries.get("system.json"));
  const need=(path,from)=>{if(!entries.has(path))problems.push(`${from} refers to ${path}, which is not packaged`);};
  for(const name of entries.keys())if(!isPackagedPath(name))problems.push(`${name}: not on the packaging list`);
  for(const path of [...manifest.esmodules??[],...manifest.styles??[],...(manifest.languages??[]).map(language=>language.path)])need(path,"system.json");
  for(const [name,data]of entries) {
    if(!name.endsWith(".mjs"))continue;
    const source=data.toString("utf8");
    for(const match of source.matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*)["'](\.[^"']+)["']/g))need(posix.join(posix.dirname(name),match[1]),name);
    for(const match of source.matchAll(/["'`]systems\/ballistic-asphalt\/([^"'`$]+\.[a-z0-9]+)["'`]/g))need(match[1],name);
  }
  return problems;
}

/** The manifest's update links must belong to this version and, for a stable link, a stable version. */
export function manifestLinkProblems(manifest) {
  if(manifest.manifest===undefined&&manifest.download===undefined)return[];
  try {
    const repository=/^https:\/\/github\.com\/([^/]+\/[^/]+)$/.exec(manifest.url)?.[1];
    const channel=/\/channels\/(testing|stable)\/system\.json$/.exec(manifest.manifest)?.[1];
    const plan=releaseLinks({repository,channel,version:manifest.version,stage:channel==="stable"?"release":"beta"});
    return plan.manifest===manifest.manifest&&plan.download===manifest.download?[]:["system.json: update links do not match its version and channel"];
  }catch(error){return[`system.json: ${error.message}`];}
}
