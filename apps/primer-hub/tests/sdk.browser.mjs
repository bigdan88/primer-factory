// After npm run offline, exercise the exact files in dist, including the zipped starter kit.
// Requires Playwright and Chrome. An optional argument supplies a deployed gallery root.
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { unzipSync } from "fflate";
const { chromium } = createRequire(import.meta.url)("playwright");
const dist = new URL("../dist/", import.meta.url);
const offline = new URL("../../../dist/Primer%20Suite/", import.meta.url);
const gallery = process.argv[2] || "https://gallery.test/";
const kit = "https://work.test/";
const browser = await chromium.launch({ channel: "chrome" });
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: "light" });
  context.setDefaultTimeout(8000);
  const errors = [];
  context.on("page", (p) => p.on("pageerror", (error) => errors.push(error.message)));
  const zip = unzipSync(readFileSync(new URL("wiki/circuit-lab-kit-1.0.0.zip", dist)));
  const mime = {
    mjs: "text/javascript",
    js: "text/javascript",
    json: "application/json",
    svg: "image/svg+xml",
    css: "text/css",
    woff2: "font/woff2",
    html: "text/html",
  };
  const serve = (site, read) =>
    context.route(site + "**", async (route) => {
      const path = new URL(route.request().url()).pathname.slice(1) || "index.html";
      const body = read(path);
      if (body)
        return route.fulfill({
          body: Buffer.from(body),
          contentType: mime[path.split(".").at(-1)] || "application/octet-stream",
        });
      return route.fulfill({ status: 404 });
    });
  await serve(kit, (path) => zip[path]);
  if (!process.argv[2])
    await serve(gallery, (path) => {
      const file = new URL(path, dist);
      if (file.href.startsWith(dist.href) && existsSync(file)) return readFileSync(file);
    });
  const page = await context.newPage();
  const simulate = page.getByRole("button", { name: /^Simulate/ });
  const open = async (offline = false) => {
    const [child] = await Promise.all([context.waitForEvent("page"), simulate.click()]);
    await child.getByLabel("Example circuit").waitFor();
    assert.equal(await child.getByLabel("Example circuit").inputValue(), "PWM input filter");
    if (!offline) {
      assert.match(child.url(), /\/circuit-lab\/index\.html#sdk=[a-f0-9-]{36}$/);
      assert.equal(new URL(child.url()).origin, new URL(page.url()).origin);
      assert.equal(await child.evaluate(() => window.opener === null), true);
      assert.deepEqual(
        await child.evaluate(() => Object.keys(sessionStorage).filter((k) => k.startsWith("primer:sdk:"))),
        [],
      );
    }
    for (const name of ["R17", "C8", "VTEST", "RLOAD", "FILTER_OUT", "PWM_IN"])
      assert.ok((await child.locator("body").innerText()).includes(name), name);
    return child;
  };
  await page.goto(gallery);
  await page.getByRole("link", { name: "Tool wiki" }).click();
  await page.locator(".guide-row").first().waitFor();
  const ids = await page.locator(".guide-row").evaluateAll((links) => links.map((a) => a.hash));
  assert.equal(ids.length, 14);
  for (const hash of ids) {
    await page.goto(gallery + "wiki/index.html" + hash);
    const link = page.locator(".hero-w .action");
    await link.waitFor();
    assert.equal(await link.getAttribute("href"), "../" + hash.slice(1) + "/index.html");
    assert.equal(await page.locator(".steps li").count(), 3);
  }
  await page.keyboard.press("/");
  await page.keyboard.type("stepper");
  await page.locator(".hit").filter({ hasText: "Motor Lab" }).click();
  await page.getByText("Identify four and five stepper leads", { exact: true }).waitFor();
  await page.goto(gallery + "wiki/index.html#reference");
  await page.getByLabel("Filter components").fill("RC1206FR-071KL");
  assert.equal(await page.locator("details").count(), 1);
  await page.goto(gallery + "wiki/index.html#playground");
  await page.getByText("1.501 V", { exact: true }).waitFor();
  await page.getByText("Missing return", { exact: true }).click();
  assert.ok(await simulate.isDisabled());
  await page.getByRole("heading", { name: /Which net is connected to C8 pin 2/ }).waitFor();
  await page.getByText("Complete crop", { exact: true }).click();
  const key = "circuit-lab:design-v1";
  await page.evaluate((k) => localStorage.setItem(k, "sentinel"), key);
  const first = await open();
  await page.locator(".knobs select").nth(1).selectOption("1");
  const second = await open();
  assert.notEqual(first.url(), second.url());
  assert.notEqual(await first.locator("body").innerText(), await second.locator("body").innerText());
  assert.equal(await page.evaluate((k) => localStorage.getItem(k), key), "sentinel");
  await first.reload();
  await first.getByRole("alert").getByText("Open the snippet again").waitFor();
  await first.close();
  await second.close();
  for (const width of [320, 390, 760, 1024]) {
    await page.setViewportSize({ width, height: 812 });
    for (const slug of ["home", "sdk", "playground", "reference", "learn-power-supplies"]) {
      await page.goto(gallery + "wiki/index.html#" + slug);
      await page.waitForFunction(
        () =>
          document.querySelector("main h1") &&
          document.title.includes(document.querySelector("main h1").textContent),
      );
      assert.ok(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
        width + "px " + slug,
      );
    }
  }
  console.log(
    "Wiki, lab guides, mobile widths, catalog, search, review, independent handoffs and replay checks passed",
  );
  await page.setViewportSize({ width: 1366, height: 860 });
  const external = [];
  context.on("request", (req) => {
    if (/^https?:/.test(req.url()) && !req.url().startsWith(kit)) external.push(req.url());
  });
  await page.goto(kit);
  await page.getByText(/R17 uses the generic/).waitFor();
  await page.getByRole("checkbox").check();
  assert.ok(await simulate.isDisabled());
  await page.getByRole("checkbox").uncheck();
  await (await open()).close();
  await page.evaluate(() => {
    window.open = () => null;
  });
  await simulate.click();
  await page.getByText(/Allow pop-ups/).waitFor();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByText("Download project").click(),
  ]);
  assert.equal(JSON.parse(readFileSync(await download.path(), "utf8")).design.name, "PWM input filter");
  assert.equal(
    await page.evaluate(async () => {
      const { launch } = await import("./sdk/dist/index.js");
      return launch({}, "https://elsewhere.test/index.html").message.includes("same-origin");
    }),
    true,
  );
  await context.setOffline(true);
  await page.goto(new URL("wiki/index.html#playground", offline).href);
  await (await open(true)).close();
  assert.deepEqual(external, []);
  assert.deepEqual(errors, []);
  console.log("Starter kit, project download, origin guard, popup blocking and offline sample passed");
} finally {
  await browser.close();
}
