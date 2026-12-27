// SPDX-License-Identifier: GPL-3.0-only
import assert from "node:assert/strict";
import { readFile, readdir, stat } from "node:fs/promises";
import { dirname, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import {checkUnitPilot} from "./check-unit-pilot.mjs";
import {assetRecordProblems,bookLinkProblems,licenseLineProblems} from "./content-rules.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const files = [];

async function collect(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if ([".git", "node_modules", "dist", "coverage", ".runtime"].includes(entry.name)) continue;
    const path = resolve(directory, entry.name);
    if (entry.isDirectory()) await collect(path);
    else if (entry.isFile()) files.push(path);
  }
}

async function checkFile(path) {
  const local = relative(root, path);
  assert(local !== ".." && !local.startsWith(`..${sep}`), `Path escapes project: ${path}`);
  assert((await stat(path)).isFile(), `Missing file: ${local}`);
}

await collect(root);
const contents = new Map();
for (const path of files) contents.set(relative(root, path).split(sep).join("/"), await readFile(path));
const INLINE_SVG_BANNED = [
  [/<\s*script\b/i, "inline <script> element"],
  [/\son[a-z]+\s*=/i, "inline event handler attribute"],
  [/<\s*use\b[^>]*\b(?:xlink:)?href\s*=\s*["']?(?!#)/i, "external <use href> reference"],
  [/\bdata:/i, "data: URI"]
];

function staticSvgAndColorIssues(name, text) {
  const problems = [];
  const isCss = name.startsWith("styles/") && name.endsWith(".css");
  const isInlineSvgModule = name === "module/sheets/icons.mjs"
    || ((name.startsWith("module/") && name.endsWith(".mjs") || name.startsWith("templates/") && name.endsWith(".hbs")) && /<\s*svg\b/i.test(text));
  if ((isCss || isInlineSvgModule) && /\bcurrentColor\b/i.test(text)) {
    problems.push(`${name}: must not use currentColor (use opaque CSS tokens or semantic classes)`);
  }
  if (isInlineSvgModule) {
    const matched = [...text.matchAll(/<\s*svg\b[\s\S]*?<\/\s*svg\s*>/gi)].map(match => match[0]);
    const snippets = name === "module/sheets/icons.mjs" ? [text] : matched;
    if (snippets.length) {
      for (const snippet of snippets) {
        for (const [pattern, label] of INLINE_SVG_BANNED) {
          if (pattern.test(snippet)) problems.push(`${name}: inline SVG contains forbidden ${label}`);
        }
      }
    } else {
      for (const [pattern, label] of [
        [/<\s*script\b/i, "inline <script> element"],
        [/<[a-z][^>]*\son[a-z]+\s*=/i, "inline event handler attribute"],
        [/<\s*use\b[^>]*\b(?:xlink:)?href\s*=\s*["']?(?!#)/i, "external <use href> reference"],
        [/\bdata:/i, "data: URI"]
      ]) {
        if (pattern.test(text)) problems.push(`${name}: inline SVG contains forbidden ${label}`);
      }
    }
  }
  return problems;
}

const contentIssues = assetRecordProblems(contents);
for (const [name, data] of contents) {
  const text = data.toString("utf8");
  contentIssues.push(...bookLinkProblems(name, text), ...licenseLineProblems(name, text), ...staticSvgAndColorIssues(name, text));
}
assert.equal(contentIssues.length, 0, contentIssues.join("\n"));

for (const path of files.filter(path => path.endsWith(".json"))) {
  JSON.parse(await readFile(path, "utf8"));
}

const manifest = JSON.parse(await readFile(resolve(root, "system.json"), "utf8"));
const pkg = JSON.parse(await readFile(resolve(root, "package.json"), "utf8"));
assert.equal(manifest.id, "ballistic-asphalt");
assert.equal(manifest.version, pkg.version, "Package and system versions differ");
assert.equal(manifest.compatibility.minimum, "14");
assert.deepEqual(Object.keys(manifest.documentTypes.Actor).sort(), ["driver", "vehicle"]);
assert.deepEqual(Object.keys(manifest.documentTypes.Item).sort(), ["component", "weapon"]);
for (const asset of [
  ...manifest.esmodules, ...manifest.styles, ...manifest.languages.map(language => language.path)
]) await checkFile(resolve(root, asset));

const modules = files.filter(path => path.endsWith(".mjs"));
for (const path of modules) {
  const result = spawnSync(process.execPath, ["--check", path], { encoding: "utf8" });
  assert.equal(result.status, 0, result.error?.message ?? result.stderr);
  const source = await readFile(path, "utf8");
  for (const match of source.matchAll(/\bfrom\s+["'](\.[^"']+)["']/g)) {
    await checkFile(resolve(dirname(path), match[1]));
  }
  for(const match of source.matchAll(/import\s*\{([^}]+)\}\s*from\s*["'](\.[^"']+)["']/g)) {
    const imported=await readFile(resolve(dirname(path),match[2]),"utf8");
    for(const name of match[1].split(",").map(value=>value.trim().split(/\s+as\s+/)[0])) {
      assert(new RegExp(`export\\s+(?:async\\s+)?(?:function|class|const|let|var)\\s+${name}\\b`).test(imported),`Missing named export ${name} imported by ${relative(root,path)}`);
    }
  }
  for (const match of source.matchAll(/template:\s*["']systems\/ballistic-asphalt\/([^"']+)["']/g)) {
    await checkFile(resolve(root, match[1]));
  }
}

await import("./check-procedure-inventory.mjs");
await checkUnitPilot();
console.log(`Checked ${files.filter(path => path.endsWith(".json")).length} JSON files, ${modules.length} JavaScript modules, manifest assets, imports, and template paths.`);
