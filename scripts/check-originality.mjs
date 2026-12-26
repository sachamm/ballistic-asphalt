// SPDX-License-Identifier: GPL-3.0-only
import { readFile, readdir, stat } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { isAbsolute, resolve, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const files = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard", "-z"], {cwd: root,encoding: "utf8"}).split("\0").filter(Boolean);
const forbidden = files.filter(path => /\.(pdf|epub|docx|zip|txt)$/i.test(path) || /(^|\/)(reference|rulebook|node_modules|worlds|Config)(\/|$)/i.test(path));
if (forbidden.length) throw new Error(`Source/reference or generated files must stay outside Git: ${forbidden.join(", ")}`);

const references = process.argv.length > 2 ? process.argv.slice(2) : [process.env.BA_REFERENCE_TEXT].filter(Boolean);
if (!references.length) {
  console.log("Repository content boundary passed. Supply external reference text paths, or a folder of them, to check for copied prose.");
  process.exit(0);
}
const paths = [];
for (const reference of references) {
  const path = resolve(reference);
  if (!relative(root, path).startsWith("..") && !isAbsolute(relative(root, path))) throw new Error("Keep the reference outside the repository.");
  if (!(await stat(path)).isDirectory()) { paths.push(path); continue; }
  const texts = (await readdir(path)).filter(name => /\.txt$/i.test(name)).sort();
  if (!texts.length) throw new Error(`No .txt files in ${path}`);
  paths.push(...texts.map(name => resolve(path, name)));
}
const words = text => text.toLowerCase().replace(/['’]/g, "").match(/[a-z]+|\d+/g) ?? [];
const length = 12;
const windows = new Map();
const checked = files.filter(file => /\.(md|mjs|json|hbs|css|svg)$/i.test(file));
for (const file of checked) {
  const tokens = words(await readFile(resolve(root,file), "utf8"));
  for (let index = 0; index <= tokens.length - length; index++) {
    const run = tokens.slice(index,index + length);
    if (run.filter(word => /^[a-z]+$/.test(word)).length < 10) continue;
    const key = run.join(" ");
    if (!windows.has(key)) windows.set(key, new Set());
    windows.get(key).add(file);
  }
}
const found = new Set();
for (const path of paths) {
  const source = words(await readFile(path, "utf8"));
  // An image-only scan can leave an empty text file, which would pass without checking anything.
  if (source.length < 1000) throw new Error(`Too little text to check against: ${path}`);
  for (let index = 0; index <= source.length - length; index++) {
    for (const file of windows.get(source.slice(index,index + length).join(" ")) ?? []) found.add(file);
  }
}
const matches = [...found].sort();
if (matches.length) throw new Error(`Review possible copied prose in: ${matches.join(", ")}`);
console.log(`Originality check passed for ${checked.length} files against ${paths.length} reference texts: no matching twelve-word prose runs. Numeric relationships and short labels are assessed separately.`);
