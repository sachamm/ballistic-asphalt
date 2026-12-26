// SPDX-License-Identifier: GPL-3.0-only
// The install archive holds these files and nothing else. A file type that is not
// listed here stops packaging, so a stray file cannot ship unnoticed.
export const packagedFiles=Object.freeze(["system.json","ballistic-asphalt.mjs","LICENSE","README.md","CHANGELOG.md","docs/quick-start.md","docs/licensing.md","docs/trip-mass.md","assets/SOURCES.md"]);
export const packagedDirectories=Object.freeze({
  module:{runtime:[".mjs"],sourceOnly:[".md"]},
  templates:{runtime:[".hbs"],sourceOnly:[]},
  styles:{runtime:[".css"],sourceOnly:[]},
  lang:{runtime:[".json"],sourceOnly:[]},
  assets:{runtime:[".svg",".png",".webp",".jpg",".woff2"],sourceOnly:[".md"]}
});
const extension=name=>/\.[^./]+$/.exec(name)?.[0].toLowerCase()??"";

export function isPackagedPath(name) {
  if(packagedFiles.includes(name))return true;
  const directory=name.slice(0,Math.max(0,name.indexOf("/")));
  return Object.hasOwn(packagedDirectories,directory)&&packagedDirectories[directory].runtime.includes(extension(name));
}
/** Choose the install files from every path in the commit. */
export function selectPackagedFiles(names) {
  const available=new Set(names),missing=packagedFiles.filter(name=>!available.has(name));
  if(missing.length)throw new Error(`Missing packaged files: ${missing.join(", ")}`);
  const unlisted=[];
  const selected=names.filter(name=>{
    if(isPackagedPath(name))return true;
    const directory=name.slice(0,Math.max(0,name.indexOf("/")));
    if(Object.hasOwn(packagedDirectories,directory)&&!packagedDirectories[directory].sourceOnly.includes(extension(name)))unlisted.push(name);
    return false;
  });
  if(unlisted.length)throw new Error(`Add these file types to scripts/release-files.mjs or move the files out of the runtime directories: ${unlisted.join(", ")}`);
  return selected.sort();
}
