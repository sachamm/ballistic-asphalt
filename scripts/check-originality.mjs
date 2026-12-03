import { readFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { resolve, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const files = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard", "-z"], {cwd: root,encoding: "utf8"}).split("\0").filter(Boolean);
const forbidden = files.filter(path => /\.(pdf|epub|docx|zip|txt)$/i.test(path) || /(^|\/)(reference|rulebook|node_modules|worlds|Config)(\/|$)/i.test(path));
if (forbidden.length) throw new Error(`Source/reference or generated files must stay outside Git: ${forbidden.join(", ")}`);

const reference = process.argv[2] ?? process.env.BA_REFERENCE_TEXT;
if (!reference) {
  console.log("Repository content boundary passed. Supply an external reference text path to check for copied prose.");
  process.exit(0);
}
const path = resolve(reference);
if (!relative(root, path).startsWith("..")) throw new Error("Keep the reference outside the repository.");
const words = text => text.toLowerCase().replace(/['’]/g, "").match(/[a-z]+|\d+/g) ?? [];
const source = words(await readFile(path, "utf8"));
const windows = new Set();
const length = 12;
for (let index = 0; index <= source.length - length; index++) {
  const run = source.slice(index,index + length);
  if (run.filter(word => /^[a-z]+$/.test(word)).length >= 10) windows.add(run.join(" "));
}
const matches = [];
for (const file of files.filter(file => /\.(md|mjs|json|hbs|css|svg)$/i.test(file))) {
  const tokens = words(await readFile(resolve(root,file), "utf8"));
  for (let index = 0; index <= tokens.length - length; index++) {
    if (windows.has(tokens.slice(index,index + length).join(" "))) { matches.push(file); break; }
  }
}
if (matches.length) throw new Error(`Review possible copied prose in: ${matches.join(", ")}`);
console.log(`Originality check passed for ${files.length} files: no matching twelve-word prose runs. Numeric relationships and short labels are assessed separately.`);
