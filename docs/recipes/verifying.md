# Verifying a primer in the browser

Use this checklist after any change to the kit or a lesson. It works with Claude Code's built-in browser pane, or by hand in any browser.

## Start it

Each app has an entry in `.claude/launch.json` (arduino on 5173, git on 5174, power supplies on 5175), so Claude can open it with `preview_start`. By hand:

```sh
npm run dev -w apps/learn-git
```

## Checklist

- [ ] Every lesson renders, with no console errors.
- [ ] **Transitions**: step through the lessons in order *and* backwards. Shared parts stay, new parts drop, wires draw, and labels come last. Nothing flashes or rebuilds when it shouldn't.
- [ ] Run / Stop works, the console prints, and the highlighted code line follows.
- [ ] Every clickable chip changes both the scene and the code.
- [ ] The Components flyout flies to each part.
- [ ] Dark mode, Reduce motion (everything snaps), and Callout labels off.
- [ ] Rotate with `Q`/`E` through 45° and 90°: parts still draw in the right order, and the straight-on view reads well.
- [ ] Lessons with a live scope: the scene isn't hidden behind it, readouts show `–` when stopped, test-point values match the scope readouts, and hiding the scope re-centres the stage.
- [ ] Signal lessons, running: every path that should conduct is lit at the same time, not one after another.
- [ ] A desktop width of 1280px or more. Under 900px the rail hides; see the backlog.
- [ ] `npm run typecheck` and `npm run build -w apps/<slug>` both pass.

## Tricks for automated checks (the built-in browser pane)

**The pane is hidden, so animations freeze.** A hidden pane throttles `requestAnimationFrame`. Patch it before testing motion:

```js
window.requestAnimationFrame = (cb) => setTimeout(() => cb(performance.now()), 16);
```

**Filmstrip, to see an animation in one screenshot.** Clone the stage SVG at intervals into a fixed overlay, then screenshot the overlay:

```js
const sheet = Object.assign(document.createElement("div"), { id: "sheet" });
sheet.style.cssText = "position:fixed;inset:0;z-index:9999;background:#fff;display:grid;grid-template-columns:repeat(4,1fr);gap:4px";
document.body.append(sheet);
let n = 0;
const iv = setInterval(() => {
  const s = document.querySelector(".stage-svg").cloneNode(true);
  s.style.width = "100%"; s.style.height = "auto";
  sheet.append(s);
  if (++n === 12) clearInterval(iv);
}, 120);
// trigger the change now (click next lesson), then screenshot after ~1.5 s
// remove with: document.getElementById("sheet").remove()
```

**Layout looks mobile?** The pane may be narrower than 900px. Use `resize_window` to 1440×900, and reset to the `desktop` preset when you're done.

**Clicks miss when the viewport is scaled.** Use `find` to get a `ref_N` and click by ref, not by coordinates.

**Stale settings.** Settings persist in `localStorage` under `<primer-id>:settings`. If something is "missing" (the grid, labels), check that a previous test didn't turn it off.

**Console errors "from an earlier page load".** The console reader keeps errors from before a reload, which are often stale HMR errors from a half-saved edit (a missing export, an undefined argument). Reload, act, and only trust errors without that suffix.

**Run a lesson from a script.** `window.dispatchEvent(new KeyboardEvent("keydown", {key: "r"}))` starts it; set `location.hash = "#lesson-id"` to switch lessons.

**Synthetic key events.** `window.dispatchEvent(new KeyboardEvent("keydown", {key: "]"}))` works, because key handlers guard against non-Element targets.
