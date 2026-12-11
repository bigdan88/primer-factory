// Build Board Lab for a Claude artifact: relative paths, and the Altium samples packed into types
// the artifact host serves (.SchDoc/.PcbDoc → base64 .json, .PrjPcb → .txt). Output: dist-artifact/.
import { execSync } from "node:child_process";
import { readFileSync, writeFileSync, readdirSync, statSync, rmSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const app = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(app, "dist-artifact");
execSync(`npx vite build --base ./ --outDir dist-artifact --emptyOutDir`, {
  cwd: app, stdio: "inherit", env: { ...process.env, VITE_PACKED_SAMPLES: "1" },
});

const walk = (d) => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));
for (const f of walk(join(out, "samples"))) {
  if (/\.(pcbdoc|schdoc)$/i.test(f)) writeFileSync(f + ".json", JSON.stringify(readFileSync(f).toString("base64")));
  else if (/\.prjpcb$/i.test(f)) writeFileSync(f + ".txt", readFileSync(f));
  else continue;
  rmSync(f);
}

const html = join(out, "index.html");
writeFileSync(html, readFileSync(html, "utf8").replace("</title>", `</title>
    <meta name="claude:search" content="An interactive 3D viewer for an Altium circuit board beside its schematic. Rotate the board, take a guided tour of its subsystems, trace nets, hide layers and search for parts. Clicking a part on the board finds it on the schematic, and the reverse. Like a PCB CAD viewer with cross-probing." />`));

for (const f of walk(out)) console.log(f.slice(out.length + 1).replace(/\\/g, "/"));
