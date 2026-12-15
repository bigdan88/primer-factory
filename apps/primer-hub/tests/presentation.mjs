// Optional browser smoke test. Run npm run offline, then run this file
// with Playwright available to Node and Chrome installed.
import { createRequire } from "node:module";
import { strict as assert } from "node:assert";
const { chromium } = createRequire(import.meta.url)("playwright");
const origin = new URL("../../../dist/Primer%20Suite/", import.meta.url);
const browser = await chromium.launch({ channel: "chrome", args: ["--enable-unsafe-swiftshader"] });
try {
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, colorScheme: "light" });
  const errors = [];
  page.on("pageerror", (err) => errors.push(err.message));
  page.on("request", (req) => {
    if (/^https?:/.test(req.url())) errors.push(req.url());
  });
  await page.context().setOffline(true);
  page.setDefaultTimeout(15000);
  const button = (name) => page.getByRole("button", { name, exact: true });
  const action = page.locator(".show-action:enabled");
  await page.goto(new URL("Start presentation.html", origin).href);
  await button("Pause guided playback").click();
  assert.match(await action.innerText(), /1,000/);
  await button("Exit presentation").click();
  const ids = await page.locator(".catalog article[data-demo]").evaluateAll((els) => els.map((el) => el.dataset.demo));
  const state = () => page.evaluate(() => JSON.stringify(Object.entries(localStorage).sort()));
  await page.evaluate(() => {
    localStorage.setItem("pcb-design-lab:project-v1", "sentinel");
    localStorage.setItem("circuit-lab:design-v1", "sentinel");
  });
  const before = await state();
  await button("Present").click();
  await button("All " + ids.length + " demos").click();
  const visited = new Set();
  for (let i = 0; i < ids.length; i++) {
    const label = await action.innerText();
    const frame = page.frames().find((f) => f.parentFrame());
    const slug = new URL(frame.url()).pathname.split("/").at(-2);
    visited.add(slug);
    assert.ok(
      await frame.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      slug + " overflows the viewport",
    );
    await action.click();
    await page.waitForFunction((text) => {
      const button = document.querySelector(".show-action");
      return button && !button.disabled && button.innerText !== text;
    }, label);
    if (slug === "emi-emc-lab" || slug === "dishwasher-lab" || slug === "test-station") {
      const text = await action.innerText();
      await action.click();
      await page.waitForFunction((t) => {
        const b = document.querySelector(".show-action");
        return b && !b.disabled && b.innerText !== t;
      }, text);
    }
    console.log(slug, label);
    await button(i === ids.length - 1 ? "Finish tour" : "Next stop").click();
  }
  assert.deepEqual(visited, new Set(ids));
  const results = page.locator(".review-outcome");
  await results.first().waitFor();
  assert.equal(await results.count(), ids.length);
  assert.equal(await page.locator(".empty-result").count(), 0);
  const text = await page.locator(".review-sheet").innerText();
  for (const result of ["71.6%", "225.5 mm²", "54.45 dBµV", "02:00", "TP6"])
    assert.ok(text.includes(result), "Missing " + result);
  await button("Back to gallery").click();
  assert.equal(await state(), before);
  assert.deepEqual(errors, []);
  console.log("Offline launch, guided actions, session readings, and saved work all passed.");
} finally {
  await browser.close();
}
