// SPDX-License-Identifier: GPL-3.0-only
// Usage: check-github-text.mjs [YYYY-MM-DD]
// Lists word runs that issues, pull requests, comments, pull request review summaries
// and commit messages on main share with the reference books, optionally only for text
// changed since a date. It reads GitHub and changes nothing.
import {execFileSync} from "node:child_process";
import {library,libraryList,referencePaths,sharedRuns} from "./text-runs.mjs";

const owner="sachamm",name="ballistic-asphalt",repository=`repos/${owner}/${name}`,since=process.argv[2];
if(since&&!/^\d{4}-\d{2}-\d{2}$/.test(since))throw new Error("Give the start date as YYYY-MM-DD.");
const sinceIso=since?`${since}T00:00:00Z`:null;
const paths=await referencePaths();
if(!paths){console.log(`Skipped: there is no reference library at ${library}.`);process.exit(0);}

const ghJson=args=>JSON.parse(execFileSync("gh",args,{encoding:"utf8",maxBuffer:2**30}));
const texts=[];
for(const list of ["issues?state=all&","issues/comments?","pulls/comments?"]) {
  const pages=ghJson(["api","--paginate","--slurp",`${repository}/${list}per_page=100${sinceIso?`&since=${sinceIso}`:""}`]);
  for(const item of pages.flat())texts.push({name:item.html_url,text:[item.title,item.body].filter(Boolean).join("\n")});
}

// Pull request review summaries: page PRs newest-updated first via GraphQL so we can stop
// at the since cutoff without one REST request per PR, falling back to REST if a PR has >100 reviews.
const reviewQuery=`query($owner:String!,$name:String!,$after:String){
  repository(owner:$owner,name:$name){
    pullRequests(first:100,after:$after,orderBy:{field:UPDATED_AT,direction:DESC}){
      pageInfo{hasNextPage endCursor}
      nodes{
        number updatedAt
        reviews(first:100){
          pageInfo{hasNextPage}
          nodes{url body submittedAt updatedAt}
        }
      }
    }
  }
}`;
let cursor=null;
for(;;) {
  const args=["api","graphql","-f",`query=${reviewQuery}`,"-F",`owner=${owner}`,"-F",`name=${name}`];
  if(cursor)args.push("-F",`after=${cursor}`);
  const result=ghJson(args);
  if(result.errors?.length)throw new Error(result.errors.map(error=>error.message).join("; "));
  const connection=result.data.repository.pullRequests;
  let reachedCutoff=false;
  for(const pr of connection.nodes) {
    if(sinceIso&&pr.updatedAt<sinceIso){reachedCutoff=true;break;}
    let reviews=pr.reviews.nodes;
    if(pr.reviews.pageInfo.hasNextPage) {
      reviews=ghJson(["api","--paginate","--slurp",`${repository}/pulls/${pr.number}/reviews?per_page=100`]).flat()
        .map(review=>({url:review.html_url,body:review.body,submittedAt:review.submitted_at,updatedAt:review.submitted_at}));
    }
    for(const review of reviews) {
      if(!review.body?.trim())continue;
      const stamp=review.updatedAt||review.submittedAt;
      if(sinceIso&&stamp&&stamp<sinceIso)continue;
      texts.push({name:review.url,text:review.body});
    }
  }
  if(reachedCutoff||!connection.pageInfo.hasNextPage)break;
  cursor=connection.pageInfo.endCursor;
}

// Commit messages on main.
const commitPages=ghJson(["api","--paginate","--slurp",`${repository}/commits?sha=main&per_page=100${sinceIso?`&since=${sinceIso}`:""}`]);
for(const commit of commitPages.flat()) {
  if(commit.commit?.message)texts.push({name:commit.html_url,text:commit.commit.message});
}

const runs=await sharedRuns(texts,paths,{allowed:await libraryList("allowed-runs.txt")});
for(const {name:location,run,length}of runs)console.log(`${length} words\t${location}\t${run}`);
console.log(`${runs.length} shared runs in ${texts.length} issue, pull request, comment, review and main commit texts against ${paths.length} reference texts. A short quotation with its page is fine; put anything longer into our own words. Keep this output out of Git and GitHub.`);
