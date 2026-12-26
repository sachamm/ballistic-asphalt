// SPDX-License-Identifier: GPL-3.0-only
// Usage: check-originality.mjs [reference text or folder ...]
// Without arguments it uses the full-text folder of the external library, when this computer has one.
import {readFile} from "node:fs/promises";
import {execFileSync} from "node:child_process";
import {resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {coinedNames,library,libraryList,referencePaths,sharedRuns} from "./text-runs.mjs";

const root=fileURLToPath(new URL("../",import.meta.url));
const files=execFileSync("git",["ls-files","--cached","--others","--exclude-standard","-z"],{cwd:root,encoding:"utf8"}).split("\0").filter(Boolean);
const forbidden=files.filter(path=>/\.(pdf|epub|docx|zip|txt)$/i.test(path)||/(^|\/)(reference|rulebook|node_modules|worlds|Config)(\/|$)/i.test(path));
if(forbidden.length)throw new Error(`Source/reference or generated files must stay outside Git: ${forbidden.join(", ")}`);

const paths=await referencePaths(process.argv.length>2?process.argv.slice(2):[process.env.BA_REFERENCE_TEXT].filter(Boolean));
if(!paths) {
  console.log(`Repository content boundary passed. Skipped the copied-prose check: there is no reference library at ${library}. Supply reference text paths, or a folder of them, to run it.`);
  process.exit(0);
}
const texts=[];
for(const name of files) {
  const data=await readFile(resolve(root,name)).catch(error=>{if(error.code==="ENOENT")return null;throw error;});
  // Every text file is checked, whatever its type. A file deleted but not yet committed is skipped.
  if(data&&!data.includes(0))texts.push({name,text:data.toString("utf8")});
}
const problems=(await sharedRuns(texts,paths,{allowed:await libraryList("allowed-runs.txt")})).map(({name,run,length,line})=>`${name}:${line}: ${length} words: ${run}`);
// The planning and comparison documents index the books by title and entry; everything else uses our own names.
const names=await libraryList("coined-names.txt"),indexes=/^(?:docs\/(?!quick-start\.md|release-notes\/)|\.github\/)/;
// One file may hold the item names a buy list search answers to; the library lists which.
const searchFile="module/data/also-called.mjs",searchable=new Set((await libraryList("search-terms.txt")).map(term=>term.toLowerCase()));
for(const {name,text}of texts)if(!indexes.test(name))for(const coined of coinedNames(text,names))if(name!==searchFile||!searchable.has(coined.toLowerCase()))problems.push(`${name}: uses the coined name "${coined}"`);
if(problems.length)throw new Error(`Review possible copied prose in:\n${problems.join("\n")}\nReword each one. Keep this output out of Git and GitHub, because it quotes the books.`);
console.log(`Originality check passed for ${texts.length} files against ${paths.length} reference texts and ${names.length} coined names. Close paraphrase, numeric tables and short labels are assessed separately.`);
