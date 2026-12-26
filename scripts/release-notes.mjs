// SPDX-License-Identifier: GPL-3.0-only
// Release notes carry every field the release policy asks for. An unfinished
// field keeps its TODO marker, and check-publishable.mjs refuses such notes.
const marker="TODO:";
export const noteSections=Object.freeze([
  ["Player-visible changes","what players and GMs will notice, from CHANGELOG.md"],
  ["Supported rules and editions","the rules and editions this version plays, from docs/rules-sources.md"],
  ["Known limitations","missing features and known faults, from docs/todo.md and open issues"],
  ["Tested Foundry build","the exact build this archive was tested on"],
  ["Migration and backup","whether saved data changes, what to back up first, and how to recover"],
  ["Skipped or failed checks","each check that was skipped or failed and why, or \"None\""]
]);

/** `draft` holds the sections already written in docs/release-notes for this version. */
export function releaseNotesTemplate({version,stage,channel,commit,packageSha256,sourceSha256,archive,sourceArchive,draft=""}) {
  return `# Ballistic Asphalt ${version} (${stage})

${noteSections.map(([title,hint])=>`## ${title}\n\n${noteSection(draft,title)||`${marker} ${hint}.`}\n`).join("\n")}
## Source and checksums

- Update channel: ${channel}
- Source commit: ${commit}
- ${archive}: \`${packageSha256}\`
- ${sourceArchive}: \`${sourceSha256}\`

The source archive holds the complete corresponding source for this version.
Ballistic Asphalt is licensed under GPL-3.0-only and comes with no warranty.
It is an independent project, not affiliated with or endorsed by Steve Jackson Games.
Car Wars, Autoduel, AADA and Uncle Albert's are trademarks or registered trademarks of
Steve Jackson Games Incorporated. They are used here only to identify the
game this system is compatible with.
`;
}

export function noteSection(notes,title) {
  const lines=notes.split(/\r?\n/),start=lines.indexOf(`## ${title}`);
  if(start<0)return null;
  const end=lines.findIndex((line,index)=>index>start&&line.startsWith("## "));
  return lines.slice(start+1,end<0?undefined:end).join("\n").trim();
}

export function releaseNoteProblems(notes,{version,commit,packageSha256,sourceSha256,foundryBuild,exceptions=[]}) {
  const problems=[];
  for(const [title]of noteSections) {
    const text=noteSection(notes,title);
    if(!text)problems.push(`Release notes: "${title}" is missing or empty`);
    else if(text.includes(marker))problems.push(`Release notes: "${title}" is not finished`);
  }
  if(!notes.split(/\r?\n/,1)[0].includes(version))problems.push("Release notes: the title does not name this version");
  for(const [label,value]of [["source commit",commit],["install archive checksum",packageSha256],["source archive checksum",sourceSha256]])if(!notes.includes(value))problems.push(`Release notes: missing the ${label}`);
  if(foundryBuild&&!noteSection(notes,"Tested Foundry build")?.includes(foundryBuild))problems.push(`Release notes: "Tested Foundry build" does not name ${foundryBuild}`);
  for(const id of exceptions)if(!noteSection(notes,"Skipped or failed checks")?.toLowerCase().includes(id))problems.push(`Release notes: "Skipped or failed checks" does not name ${id}`);
  return problems;
}
