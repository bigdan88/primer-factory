#!/usr/bin/env node
// Usage: npm run new -- <slug> "<Title>"
// Copies templates/primer into apps/<slug> and fills in the names.
import { cpSync, existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const [slug, ...rest] = process.argv.slice(2);
const title = rest.join(" ") || (slug ?? "").split("-").map((w) => w[0]?.toUpperCase() + w.slice(1)).join(" ");

if (!slug || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) {
  console.error('Usage: npm run new -- <kebab-slug> "<Title>"   e.g. npm run new -- learn-git "Learn Git"');
  process.exit(1);
}
const dest = join(root, "apps", slug);
if (existsSync(dest)) {
  console.error(`apps/${slug} already exists.`);
  process.exit(1);
}

cpSync(join(root, "templates", "primer"), dest, { recursive: true });

const walk = (d) => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));
for (const f of walk(dest)) {
  const s = readFileSync(f, "utf8");
  const out = s.replaceAll("__SLUG__", slug).replaceAll("__TITLE__", title);
  if (out !== s) writeFileSync(f, out);
}

console.log(`Created apps/${slug} ("${title}").\n\nNext:\n  npm install\n  npm run dev -w apps/${slug}\n`);
