import { schemas } from "./src/schema.ts";
import { z } from "zod";
import { build } from "esbuild";
import ts from "typescript";
import { fileURLToPath } from "node:url";
import { mkdirSync, writeFileSync, readFileSync, copyFileSync } from "node:fs";
import { join } from "node:path";
const root = fileURLToPath(new URL(".", import.meta.url));
const out = join(root, "dist");
mkdirSync(out, { recursive: true });
mkdirSync(join(root, "data"), { recursive: true });
const write = (name, data) => writeFileSync(join(out, name), data);
await build({
  absWorkingDir: root,
  entryPoints: ["src/index.ts"],
  bundle: true,
  format: "esm",
  target: "es2022",
  platform: "neutral",
  mainFields: ["module", "main"],
  minify: true,
  outfile: "dist/index.js",
});
for (const name of ["types", "index"]) {
  const fileName = join(root, "src", name + ".ts");
  const d = ts.transpileDeclaration(readFileSync(fileName, "utf8"), {
    fileName,
    compilerOptions: { target: ts.ScriptTarget.ES2022, isolatedDeclarations: true },
  });
  if (d.diagnostics.length) throw Error(d.diagnostics.map((x) => x.messageText).join("\n"));
  write(name + ".d.ts", d.outputText.replaceAll("./types.ts", "./types.js"));
}
const data = (name, value) => writeFileSync(join(root, "data", name), JSON.stringify(value, null, 2) + "\n");
for (const [key, schema] of Object.entries(schemas)) data(key + ".schema.json", z.toJSONSchema(schema));
const { listComponents } = await import("./dist/index.js");
data("components.json", listComponents());
copyFileSync(join(root, "../../node_modules/zod/LICENSE"), join(out, "Zod-LICENSE.txt"));
console.log("Built Circuit Lab SDK with", listComponents().length, "component types");
