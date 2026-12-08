#!/usr/bin/env node
/**
 * Build a primer and publish it to Vercel as a static site.
 *
 *   npm run deploy -- learn-git              production deploy (learn-git.vercel.app, if the name is free)
 *   npm run deploy -- learn-git --preview    a preview URL; production is untouched
 *   npm run deploy -- learn-git --temporary  no Vercel account needed; claim it later
 *   npm run deploy -- --all                  every app, production
 *
 * Options: --project <name> picks the Vercel project (default: the app's folder name),
 *          --scope <team> deploys under a Vercel team, --skip-build reuses dist/.
 *
 * The built dist/ folder is what gets uploaded, so Vercel never has to resolve
 * the @primer/kit workspace. Each app gets its own Vercel project.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const args = process.argv.slice(2);
const flag = (f) => args.includes(f);
const opt = (f) => {
  const i = args.indexOf(f);
  return i >= 0 ? args[i + 1] : undefined;
};
const valued = new Set(["--project", "--scope"]);
const positional = args.filter((a, i) => !a.startsWith("--") && !valued.has(args[i - 1]));

const apps = readdirSync(join(root, "apps"), { withFileTypes: true })
  .filter((d) => d.isDirectory() && existsSync(join(root, "apps", d.name, "package.json")))
  .map((d) => d.name);

const fail = (msg) => {
  console.error(`\n✖ ${msg}\n`);
  process.exit(1);
};

const slugs = flag("--all") ? apps : positional;
if (!slugs.length) fail(`Name an app to deploy, e.g. npm run deploy -- ${apps[0] ?? "learn-git"}\n  Apps: ${apps.join(", ")}`);
for (const s of slugs) if (!apps.includes(s)) fail(`No app called "${s}". Apps: ${apps.join(", ")}`);
if (opt("--project") && slugs.length > 1) fail("--project only works with a single app.");

const temporary = flag("--temporary");
const preview = flag("--preview");
const scope = opt("--scope");

// run a command through the shell (npx/npm are .cmd shims on Windows)
const run = (cmd, { capture = false } = {}) => {
  const r = spawnSync(cmd, { cwd: root, shell: true, encoding: "utf8", stdio: capture ? ["inherit", "pipe", "pipe"] : "inherit" });
  return { ok: r.status === 0, out: (r.stdout ?? "") + (r.stderr ?? ""), stdout: r.stdout ?? "" };
};
const vercel = (rest, o) => run(`npx --no-install vercel ${rest}${scope ? ` --scope ${scope}` : ""}`, o);

if (!temporary) {
  const who = vercel("whoami", { capture: true });
  if (!who.ok || /logged out|not logged in|no existing credentials/i.test(who.out)) {
    fail("You're not signed in to Vercel. Run this once, finish the login in your browser, then try again:\n\n  npx vercel login\n\nOr deploy without an account: add --temporary.");
  }
  // whoami may print notices (e.g. about 2FA) around the account name
  const name = who.stdout.split(/\r?\n/).map((l) => l.trim()).find((l) => /^[\w.-]+$/.test(l));
  console.log(`Signed in to Vercel${name ? ` as ${name}` : ""}`);
  const notice = who.out.split(/\r?\n/).filter((l) => /2fa|two-factor|authenticator/i.test(l));
  if (notice.length) console.log(`Note from Vercel:\n  ${notice.join("\n  ")}`);
}

const results = [];
for (const slug of slugs) {
  const dist = join("apps", slug, "dist");
  console.log(`\n━━ ${slug} ━━`);
  if (!flag("--skip-build")) {
    console.log("Building…");
    if (!run(`npm run build -w apps/${slug}`).ok) fail(`Build failed for ${slug}. Nothing was deployed.`);
  }
  if (!existsSync(join(root, dist, "index.html"))) fail(`${dist}/index.html is missing. Build the app first.`);

  const project = opt("--project") ?? slug;
  const mode = temporary ? "--temporary" : preview ? "" : "--prod";
  const target = temporary ? "" : `--project ${project} --create-if-missing`;
  console.log(`Uploading ${dist} → ${temporary ? "a temporary deployment" : `Vercel project "${project}" (${preview ? "preview" : "production"})`}…`);
  const r = vercel(`deploy ${dist} ${mode} ${target} --yes`.replace(/\s+/g, " "), { capture: true });
  process.stdout.write(r.out);
  if (!r.ok) fail(`Deploy failed for ${slug}. See the Vercel output above.`);
  // prefer the public alias (project domain) over the per-deployment URL
  const line = (label) => r.out.match(new RegExp(`${label}\\s+(https:\\/\\/[^\\s"'\\]]+)`, "i"))?.[1];
  const urls = r.out.match(/https:\/\/[^\s"'\]]+/g) ?? [];
  const deployment = line("Production") ?? line("Preview") ?? urls.find((u) => u.includes(".vercel.app")) ?? urls[0];
  results.push({ slug, url: line("Aliased") ?? deployment ?? "(see output above)", deployment });
}

console.log("\n✔ Deployed");
for (const { slug, url, deployment } of results) {
  console.log(`  ${slug.padEnd(20)} ${url}`);
  if (deployment && deployment !== url) console.log(`  ${"".padEnd(20)} (this deployment: ${deployment})`);
}
