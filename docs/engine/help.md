# Hover tips and guided tours

Two kit components help people find their way around an app. Test Station uses both; any primer or lab can.

## Hover tips: `TipLayer` and `data-tip`

Mount one `<TipLayer />` near the root of the app, then give any element a `data-tip`:

```tsx
import { TipLayer } from "@primer/kit";

<button data-tip="Runs every check in order, asking before anything you need to wire.">Run all</button>
<label>Gap (ms)<i className="tk-tip-mark" data-tip="Waits this long after each command." tabIndex={0} aria-label="About Gap">?</i></label>
<TipLayer />
```

- The tip shows after 0.4 s of hover, or at once when **Tab** moves focus to the element. It doesn't show when the app focuses a box itself (the Run page's serial box), or on touch taps.
- Escape, a click, scrolling or resizing hides it. It sits above the element, or below when there's no room, and stays on screen.
- While it shows, the element gets `aria-describedby="tk-tip"`, so screen readers read it too.
- `.tk-tip-mark` is the small round **?** for labels and headings that aren't buttons. Give it `tabIndex={0}` and an `aria-label` so keyboard users reach it.
- Use tips for what isn't obvious: what a setting does, what a term means, what happens when you press. Don't repeat the button's label, and keep them to one or two sentences.
- Don't use the native `title` attribute for help text: it's slow, unstyled and ignored on touch and keyboard.

## Guided tour: `Tour`

```tsx
import { Tour, type TourStep } from "@primer/kit";

const steps: TourStep[] = [
  { title: "Welcome", body: <p>What this app does.</p> },                         // no target: centred
  { target: "[data-tour=nav]", title: "Pages", body: <p>…</p> },
  { target: ".ts-banner", before: () => setView("run"), title: "Run", body: <p>…</p> },
];
<Tour open={open} onClose={() => setOpen(false)} steps={steps} label="Tour" />
```

- Each step dims the page and outlines its target, with a card beside it (below, above, right or left, whichever fits).
- `before` runs as the step opens: switch the page or open a panel there. The tour then waits up to 1.5 s for the target to appear, and centres the card if it never does.
- Exit any time: the **×** in the card's corner, the **Exit tour** button, Escape, or a click on the dimmed page. The dots jump straight to a step.
- Keys: → or Enter for next, ← for back, Escape to exit. The card takes focus.
- Point at something small and typical (one measure row, one card), not a whole page, or the outline covers the screen.
- Opening it on the first visit: keep a "seen" flag in localStorage and set it in `onClose` (Test Station uses `ts.tour.seen`). Always offer a way to replay it that people can find again: Test Station has a **Tour** button in the header, **Replay the tour** under its Setup checklist, and the **?** key.

Styles for both are in `packages/kit/src/styles.css` (`.tk-tip`, `.tk-tour-*`) and follow the theme in light and dark.
