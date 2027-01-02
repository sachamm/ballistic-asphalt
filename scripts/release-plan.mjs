// SPDX-License-Identifier: GPL-3.0-only
export function releaseLinks({repository,version,channel,stage}) {
  if(!/^[A-Za-z0-9][A-Za-z0-9-]*\/[A-Za-z0-9][A-Za-z0-9_.-]*$/.test(repository??""))throw new Error("Use a GitHub owner/repository name.");
  if(!/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/.test(version??""))throw new Error("Use a release version with three numeric parts and an optional prerelease suffix.");
  if(!["testing","stable"].includes(channel))throw new Error("Choose the testing or stable update channel.");
  if(!["alpha","beta","release"].includes(stage))throw new Error("Choose alpha, beta or release stage.");
  if(channel==="stable"&&(stage!=="release"||version.startsWith("0.")||version.includes("-")))throw new Error("The release policy keeps alpha, beta and prerelease builds in the testing channel.");
  const url=`https://github.com/${repository}`,tag=`v${version}`,archive=`ballistic-asphalt-${version}.zip`;
  const sourceArchive=`ballistic-asphalt-${version}-source.zip`;
  return {repository,version,channel,stage,tag,archive,sourceArchive,url,
    manifest:`https://raw.githubusercontent.com/${repository}/main/channels/${channel}/system.json`,
    download:`${url}/releases/download/${tag}/${archive}`,
    sourceDownload:`${url}/releases/download/${tag}/${sourceArchive}`};
}
