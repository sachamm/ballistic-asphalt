// SPDX-License-Identifier: GPL-3.0-only
// Picks the items a person checks, from a commit ID nobody could choose in advance.
import {createHash} from "node:crypto";
import {realpathSync} from "node:fs";
import {readFile} from "node:fs/promises";
import {fileURLToPath} from "node:url";

// Hex digests are compared by code unit, so the order is the same on every machine.
const rank = (seed, value) => createHash("sha256").update(`${seed}:${value}`).digest("hex");
const ranked = (seed, list) => list.map(item => [rank(seed, item.id), item]).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0).map(([, item]) => item);

// One counted item from each of `size` groups, at least one of them a table.
export function pickSample(grouping, seed, size = 10) {
  if (!/^[0-9a-f]{40}$/.test(seed)) throw new Error("Give the full 40-character commit ID.");
  const counted = [...grouping.entries, ...grouping.additions].filter(entry => ["rule", "table"].includes(entry.kind));
  const inGroup = (group, kind) => ranked(seed, counted.filter(entry => entry.group === group.id && (!kind || entry.kind === kind)));
  const order = ranked(seed, grouping.groups);
  const groups = order.slice(0, size);
  const picks = groups.map(group => inGroup(group)[0]);
  if (!picks.some(entry => entry.kind === "table")) {
    let at = groups.findIndex(group => inGroup(group, "table").length);
    if (at < 0) {
      const spare = order.slice(size).find(group => inGroup(group, "table").length);
      if (!spare) throw new Error("No group holds a table.");
      at = groups.length - 1;
      groups[at] = spare;
    }
    picks[at] = inGroup(groups[at], "table")[0];
  }
  return picks.map(({id, group, kind}) => ({id, group, kind}));
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  const grouping = JSON.parse(await readFile(new URL("../docs/rules-check-grouping.json", import.meta.url), "utf8"));
  for (const pick of pickSample(grouping, process.argv[2] ?? "")) console.log(`${pick.group}\t${pick.kind}\t${pick.id}`);
}
