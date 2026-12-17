// Pair the lab and SDK from the same revision. npm pack runs locally without publishing.
import { cpSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { zipSync, strToU8 } from "fflate";
import "./build.mjs";
const sdk = fileURLToPath(new URL(".", import.meta.url));
const hub = resolve(sdk, "../../apps/primer-hub/dist");
const wiki = join(hub, "wiki");
const target = join(wiki, "sdk");
mkdirSync(target, { recursive: true });
for (const entry of [
  "dist/index.js",
  "dist/index.d.ts",
  "dist/types.d.ts",
  "dist/Zod-LICENSE.txt",
  "data",
  "examples",
  "README.md",
  "INTEGRATE.md",
]) {
  cpSync(join(sdk, entry), join(target, entry), { recursive: true });
}
const pkg = JSON.parse(readFileSync(join(sdk, "package.json")));
const filename = pkg.name.slice(1).replace("/", "-") + "-" + pkg.version + ".tgz";
execFileSync(
  process.execPath,
  [
    process.env.npm_execpath,
    "pack",
    "--silent",
    "--ignore-scripts",
    "--workspaces=false",
    "--pack-destination",
    wiki,
  ],
  { cwd: sdk },
);
const archive = {
  "index.html": readFileSync(join(sdk, "examples/index.html")),
  [filename]: readFileSync(join(wiki, filename)),
  "START.txt": strToU8(
    "Serve this directory on localhost or HTTPS. Open index.html and click Simulate.\r\nRead sdk/INTEGRATE.md to adapt the example. Run node sdk/examples/verify.mjs for a headless check.\r\n",
  ),
};
for (const [folder, source] of [
  ["sdk", target],
  ["circuit-lab", join(hub, "circuit-lab")],
]) {
  for (const path of readdirSync(source, { recursive: true })) {
    const file = join(source, path);
    if (statSync(file).isFile()) archive[folder + "/" + path.replaceAll("\\", "/")] = readFileSync(file);
  }
}
for (const face of ["dm-sans", "jetbrains-mono", "space-grotesk"])
  archive["licenses/" + face + ".txt"] = readFileSync(
    join(sdk, "../../node_modules/@fontsource-variable", face, "LICENSE"),
  );
writeFileSync(join(wiki, "circuit-lab-kit-" + pkg.version + ".zip"), zipSync(archive));
