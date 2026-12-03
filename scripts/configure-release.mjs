// SPDX-License-Identifier: GPL-3.0-only
import {readFile,writeFile} from "node:fs/promises";
import {fileURLToPath} from "node:url";
import {resolve} from "node:path";
import {releaseLinks} from "./release-plan.mjs";

const [repository,channel,version,stage]=process.argv.slice(2);
const plan=releaseLinks({repository,channel,version,stage});
const root=fileURLToPath(new URL("../",import.meta.url));
const manifest=JSON.parse(await readFile(resolve(root,"system.json"),"utf8"));
const pkg=JSON.parse(await readFile(resolve(root,"package.json"),"utf8"));
Object.assign(manifest,{version,url:plan.url,manifest:plan.manifest,download:plan.download});
pkg.version=version;
for(const [name,data]of [["system.json",manifest],["package.json",pkg],["release-plan.json",plan]])await writeFile(resolve(root,name),JSON.stringify(data,null,2)+"\n");
console.log(`Configured ${stage} ${version} for ${channel}. Review and commit the manifest, package version, release plan and release notes before packaging.`);
