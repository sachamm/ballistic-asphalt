// SPDX-License-Identifier: GPL-3.0-only
import { cp, mkdir, lstat } from "node:fs/promises";
import { resolve, relative, isAbsolute } from "node:path";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("../", import.meta.url));
const target = process.argv[2];
if (!target || !isAbsolute(target)) throw new Error("Supply an absolute isolated Data/systems/ballistic-asphalt destination.");
const destination = resolve(target);
// On another drive, relative() returns the absolute destination.
const inside = (parent, child) => { const path = relative(parent, child); return !/^\.\.(?:[/\\]|$)/.test(path) && !isAbsolute(path); };
if (!/[/\\]development[/\\]ballistic-asphalt[/\\].+[/\\]Data[/\\]systems[/\\]ballistic-asphalt$/i.test(destination) || inside(root,destination)) throw new Error("Destination must be an isolated Ballistic Asphalt development runtime.");
await mkdir(destination, { recursive: true });
if ((await lstat(destination)).isSymbolicLink()) throw new Error("Refusing to overwrite a runtime link.");
for (const entry of ["system.json", "ballistic-asphalt.mjs", "LICENSE", "module", "templates", "styles", "lang", "assets"]) {
  try { await cp(resolve(root,entry), resolve(destination,entry), {recursive: true}); }
  catch (error) { if (error.code !== "ENOENT" || entry !== "assets") throw error; }
}
console.log(`Staged original system files in ${destination}`);
