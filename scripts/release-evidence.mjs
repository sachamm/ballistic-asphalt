// SPDX-License-Identifier: GPL-3.0-only
// Checks a person records after testing the actual archive. Only checks marked
// optional may be skipped, and a skip needs a reason and a line in the notes.
export const releaseChecks=Object.freeze([
  {id:"install",description:"The actual ZIP was installed in a disposable, isolated Foundry instance"},
  {id:"records",description:"Vehicles, drivers and embedded equipment were created, saved and reloaded"},
  {id:"multiplayer",description:"GM and player permissions and synchronization were checked with two clients"},
  {id:"duel",description:"Movement, combat and one complete two-car duel were played"},
  {id:"upgrade",description:"Upgrade from the preceding supported release, and the recovery procedure, on disposable copies",optional:true},
  {id:"provenance",description:"License, provenance and copied-prose review (check-originality.mjs with the external reference text)"}
]);

export function evidenceTemplate({commit,version,channel,stage,archive,source,manifestSha256}) {
  return {commit,version,channel,stage,archive,source,manifestSha256,status:"awaiting archive verification",foundryBuild:"",
    checks:releaseChecks.map(({id,description})=>({id,description,result:"pending",evidence:""}))};
}

/** `expected` comes from the archives themselves, so evidence for another build is refused. */
export function evidenceProblems(evidence,{commit,version,channel,packageSha256,sourceSha256,manifestSha256,verified}) {
  const problems=[],same=(label,actual,wanted)=>{if(actual!==wanted)problems.push(`Evidence: ${label} is for a different build`);};
  same("commit",evidence.commit,commit);same("version",evidence.version,version);same("install archive",evidence.archive?.sha256,packageSha256);
  same("source archive",evidence.source?.sha256,sourceSha256);same("manifest",evidence.manifestSha256,manifestSha256);
  if(evidence.channel!==channel)problems.push("Evidence: channel does not match the manifest's update link");
  const match=/^([1-9]\d*)\.\d+$/.exec(evidence.foundryBuild);
  if(!match||Number(match[1])<14)problems.push("Evidence: record the exact Foundry build, such as 14.370");
  else if(verified!==undefined&&verified!==evidence.foundryBuild)problems.push(`Evidence: the manifest claims Foundry ${verified}, but this archive was tested on ${evidence.foundryBuild}`);
  const checks=Array.isArray(evidence.checks)?evidence.checks:[];
  for(const {id,optional}of releaseChecks) {
    const found=checks.filter(check=>check?.id===id);
    if(found.length!==1){problems.push(`Evidence: expected one record for ${id}`);continue;}
    const {result,evidence:detail}=found[0];
    if(result!=="passed"&&!(optional&&result==="skipped"))problems.push(`Evidence: ${id} is ${result||"not recorded"}`);
    else if(!String(detail??"").trim())problems.push(`Evidence: say what was done for ${id}`);
  }
  return problems;
}
export const skippedChecks=evidence=>(evidence.checks??[]).filter(check=>check?.result==="skipped").map(check=>check.id);
