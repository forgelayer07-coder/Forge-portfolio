// Next 16 static export on Windows writes segment-prefetch files with a backslash in the name, so they land in
// nested folders (contact/__next.contact/__PAGE__.txt) while the client requests the flat name
// (contact/__next.contact.__PAGE__.txt). Copy each nested file to its flat name. No-op on Linux/macOS builds.
import { readdir, copyFile, stat } from "node:fs/promises";
import { join, relative, sep } from "node:path";

const out = new URL("../out/", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
let fixed = 0;

async function walk(dir) {
  for (const name of await readdir(dir)) {
    const p = join(dir, name);
    if (!(await stat(p)).isDirectory()) continue;
    if (name.startsWith("__next.")) await flatten(dir, p);
    else if (name !== "_next") await walk(p);
  }
}

async function flatten(routeDir, segDir) {
  for (const name of await readdir(segDir)) {
    const p = join(segDir, name);
    if ((await stat(p)).isDirectory()) await flatten(routeDir, p);
    else if (name.endsWith(".txt")) {
      const flat = relative(routeDir, p).split(sep).join(".");
      await copyFile(p, join(routeDir, flat));
      fixed++;
    }
  }
}

await walk(out);
console.log(`fix-export-segments: ${fixed} file(s) flattened`);
