// SPDX-License-Identifier: GPL-3.0-only
// After a release is public, copy its manifest into its update channel. This only
// edits the worktree: players are offered the version once the change reaches main.
import {readFile,writeFile,mkdir} from "node:fs/promises";
import {resolve,dirname} from "node:path";
import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
import {fileURLToPath,pathToFileURL} from "node:url";
import {releaseLinks} from "./release-plan.mjs";

/** Semantic-version order: negative when a comes before b. */
export function compareVersions(a,b) {
  for(const version of [a,b])if(!/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(version??""))throw new Error(`Cannot compare version ${version}.`);
  const split=version=>{const at=version.indexOf("-");return at<0?[version.split("."),[]]:[version.slice(0,at).split("."),version.slice(at+1).split(".")];};
  const [coreA,preA]=split(a),[coreB,preB]=split(b);
  for(let i=0;i<3;i++)if(coreA[i]!==coreB[i])return Number(coreA[i])-Number(coreB[i]);
  if(!preA.length||!preB.length)return preB.length-preA.length;
  for(let i=0;i<Math.min(preA.length,preB.length);i++) {
    if(preA[i]===preB[i])continue;
    const numberA=/^\d+$/.test(preA[i]),numberB=/^\d+$/.test(preB[i]);
    if(numberA&&numberB)return Number(preA[i])-Number(preB[i]);
    if(numberA!==numberB)return numberA?-1:1;
    return preA[i]<preB[i]?-1:1;
  }
  return preA.length-preB.length;
}

/**
 * Whether Foundry v14 would offer `next` to someone who has `current`. Foundry compares
 * the text between dots, numerically only when both sides are numbers. "0" therefore
 * sorts before "0-alpha", and 0.2.0 is not offered to anyone on 0.2.0-alpha.1.
 */
export function foundryOffersUpdate(next,current) {
  const a=next.split("."),b=current.split(".");
  for(let i=0;i<a.length;i++) {
    if(b[i]===undefined)return true;
    if(a[i]===b[i])continue;
    const numberA=Number(a[i]),numberB=Number(b[i]);
    if(!Number.isNaN(numberA)&&!Number.isNaN(numberB)&&numberA!==numberB)return numberA>numberB;
    return a[i]>b[i];
  }
  return false;
}

/** Return where the manifest belongs, or throw when it must not go there. */
export function channelTarget(manifest,stage,current) {
  const repository=/^https:\/\/github\.com\/([^/]+\/[^/]+)$/.exec(manifest.url)?.[1],channel=/\/channels\/(testing|stable)\//.exec(manifest.manifest)?.[1];
  const plan=releaseLinks({repository,channel,version:manifest.version,stage});
  if(manifest.id!=="ballistic-asphalt"||manifest.manifest!==plan.manifest||manifest.download!==plan.download)throw new Error("The manifest's identity or update links do not match its version and channel.");
  if(current&&compareVersions(manifest.version,current.version)<=0)throw new Error(`The ${channel} channel already offers ${current.version}. Publish a newer version instead of replacing it.`);
  if(current&&!foundryOffersUpdate(manifest.version,current.version))throw new Error(`Foundry would not offer ${manifest.version} to anyone who has ${current.version}, because it does not see that version as newer. See docs/release-automation.md.`);
  return {path:`channels/${channel}/system.json`,plan};
}

/** Confirm that the public download is the tested archive before offering it. */
export async function checkPublicArchive(plan,sha256,request=fetch) {
  await verifyDownload(plan.download,sha256,"archive",request);
}

async function verifyDownload(url,sha256,label,request) {
  const response=await request(url);
  if(!response.ok)throw new Error(`The release ${label} is not public yet (HTTP ${response.status}): ${url}`);
  if(createHash("sha256").update(Buffer.from(await response.arrayBuffer())).digest("hex")!==sha256)throw new Error(`The public ${label} is not the ${label} that was tested.`);
}

export async function checkPublicArchives(plan,{archive,source},request=fetch) {
  const assets=[[plan.download,archive,"archive"],[plan.sourceDownload,source,"source archive"]];
  for(const [url,hash,label] of assets) {
    if(typeof url!=="string"||!URL.canParse(url)||!["https:","http:"].includes(new URL(url).protocol))throw new Error(`Missing or invalid public ${label} URL.`);
    if(typeof hash!=="string"||!/^[a-f0-9]{64}$/i.test(hash))throw new Error(`Missing or invalid ${label} SHA-256 hash.`);
  }
  for(const [url,hash,label] of assets)await verifyDownload(url,hash.toLowerCase(),label,request);
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href) {
  if(!process.argv[2])throw new Error("Supply the published candidate's directory.");
  const directory=resolve(process.argv[2]),root=fileURLToPath(new URL("../",import.meta.url));
  // Complete evidence and notes, and a manifest identical to the one in the archive.
  execFileSync(process.execPath,[fileURLToPath(new URL("check-publishable.mjs",import.meta.url)),directory],{stdio:["ignore","ignore","inherit"]});
  const bytes=await readFile(resolve(directory,"system.json")),manifest=JSON.parse(bytes),evidence=JSON.parse(await readFile(resolve(directory,"verification-required.json"),"utf8"));
  const {path}=channelTarget(manifest,evidence.stage),target=resolve(root,path);
  let current;
  try{current=JSON.parse(await readFile(target,"utf8"));}catch(error){if(error.code!=="ENOENT")throw error;}
  const {plan}=channelTarget(manifest,evidence.stage,current);
  await checkPublicArchives(plan,{archive:evidence.archive?.sha256,source:evidence.source?.sha256});
  await mkdir(dirname(target),{recursive:true});await writeFile(target,bytes);
  console.log(`Wrote ${path} for ${manifest.version}. Players see it only after this change is reviewed and merged into main.`);
}
