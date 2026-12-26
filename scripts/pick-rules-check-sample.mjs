// SPDX-License-Identifier: GPL-3.0-only
// Picks the items a person checks, from a commit ID nobody could choose in advance.
import {createHash} from "node:crypto";
import {readFile} from "node:fs/promises";
import {fileURLToPath} from "node:url";

const rank = (seed, value) => createHash("sha256").update(`${seed}:${value}`).digest("hex");
const lowest = (seed, list) => [...list].sort((a, b) => rank(seed, a.id).localeCompare(rank(seed, b.id)))[0];

// One counted item from each of `size` groups, at least one of them a table.
export function pickSample(grouping, seed, size = 10) {
  if (!/^[0-9a-f]{40}$/.test(seed)) throw new Error("Give the full 40-character commit ID.");
  const counted = [...grouping.entries, ...grouping.additions].filter(entry => ["rule", "table"].includes(entry.kind));
  const groups = [...grouping.groups].sort((a, b) => rank(seed, a.id).localeCompare(rank(seed, b.id))).slice(0, size);
  const picks = groups.map(group => lowest(seed, counted.filter(entry => entry.group === group.id)));
  if (!picks.some(entry => entry.kind === "table")) {
    const at = groups.findIndex(group => counted.some(entry => entry.group === group.id && entry.kind === "table"));
    if (at < 0) throw new Error("None of the picked groups holds a table.");
    picks[at] = lowest(seed, counted.filter(entry => entry.group === groups[at].id && entry.kind === "table"));
  }
  return picks.map(({id, group, kind}) => ({id, group, kind}));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const grouping = JSON.parse(await readFile(new URL("../docs/rules-check-grouping.json", import.meta.url), "utf8"));
  for (const pick of pickSample(grouping, process.argv[2] ?? "")) console.log(`${pick.group}\t${pick.kind}\t${pick.id}`);
}
