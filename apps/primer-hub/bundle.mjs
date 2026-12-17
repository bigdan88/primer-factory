// Each lab retains its own Vite root (including samples and CAD runtimes).
// A hub build also ships the sibling workspaces under relative subdirectories.
import { build } from "vite";
import { fileURLToPath } from "node:url";
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
const here = fileURLToPath(new URL(".", import.meta.url));
const apps = join(here, "..");
for (const slug of readdirSync(apps)) {
  const root = join(apps, slug);
  if (slug === "primer-hub" || !existsSync(join(root, "vite.config.ts"))) continue;
  await build({
    root,
    base: "./",
    logLevel: "error",
    define: { __PRIMER_HUB__: JSON.stringify("../index.html") },
    build: { outDir: join(here, "dist", slug), emptyOutDir: false },
  });
  console.log("Bundled", slug);
}

// The wiki is a separate entry so it works from any gallery subdirectory.
await build({
  root: join(here, "wiki"),
  configFile: false,
  base: "./",
  esbuild: { jsx: "automatic" },
  build: { outDir: join(here, "dist", "wiki"), emptyOutDir: true },
});
await import("../../packages/circuit-lab-sdk/kit.mjs");
