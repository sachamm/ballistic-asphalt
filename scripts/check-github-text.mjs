// SPDX-License-Identifier: GPL-3.0-only
// Usage: check-github-text.mjs [YYYY-MM-DD]
// Lists word runs that issues, pull requests and their comments share with the reference
// books, optionally only for text changed since a date. It reads GitHub and changes nothing.
// It does not cover the summary texts of pull request reviews.
import {execFileSync} from "node:child_process";
import {library,libraryList,referencePaths,sharedRuns} from "./text-runs.mjs";

const repository="repos/sachamm/ballistic-asphalt",since=process.argv[2];
if(since&&!/^\d{4}-\d{2}-\d{2}$/.test(since))throw new Error("Give the start date as YYYY-MM-DD.");
const paths=await referencePaths();
if(!paths){console.log(`Skipped: there is no reference library at ${library}.`);process.exit(0);}
const texts=[];
for(const list of ["issues?state=all&","issues/comments?","pulls/comments?"]) {
  const pages=execFileSync("gh",["api","--paginate","--slurp",`${repository}/${list}per_page=100${since?`&since=${since}T00:00:00Z`:""}`],{encoding:"utf8",maxBuffer:2**30});
  for(const item of JSON.parse(pages).flat())texts.push({name:item.html_url,text:[item.title,item.body].filter(Boolean).join("\n")});
}
const runs=await sharedRuns(texts,paths,{allowed:await libraryList("allowed-runs.txt")});
for(const {name,run,length}of runs)console.log(`${length} words\t${name}\t${run}`);
console.log(`${runs.length} shared runs in ${texts.length} issue, pull request and comment texts against ${paths.length} reference texts. A short quotation with its page is fine; put anything longer into our own words. Keep this output out of Git and GitHub.`);
