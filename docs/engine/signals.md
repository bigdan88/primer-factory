# Signals: live scopes, test points and current flow

Use this when a primer teaches something that **changes over time**, such as voltages, currents, pressures, packets or clock edges. `apps/learn-power-supplies` is the reference. This page covers the three pieces that work together there:

1. a **live scope** drawn over the stage,
2. **test points** in the scene that match the scope's traces,
3. **current flow**: dots moving along every conducting path at once.

All three are pure functions of `t`, like everything else in a lesson.

## 1. The live scope (`Lesson.scope`, kit)

Return `ScopeProps` from a lesson's `scope` and the kit draws a scope over the top-right of the stage:

```ts
scope: ({ sim }) => ({
  title: "Buck · 3 switching periods",
  cursor: sim.x,                      // 0..1, or undefined when stopped
  axis: ["time →", "30 µs, slowed down"],
  traces: [
    { tp: "TP1", label: "Switch node", unit: "V", color: "coral", fn: (x) => vsw(x) },
    { tp: "I1",  label: "Inductor",    unit: "A", color: "amber", fn: (x) => il(x) },
    { tp: "TP2", label: "Vout",        unit: "V", color: "green", fn: () => vout, min: 0, max: 14 },
  ],
}),
```

- **Traces are functions of `x` in [0, 1]** across the window, never sample arrays. That keeps them pure and resolution-independent.
- **Sweep display** (the default): the part of the trace before the cursor is bright, the part after it is dim (the previous sweep), and each trace has a dot at the cursor. When `cursor` is undefined (stopped), the scope shows the shape at rest and the readouts show "–".
- **Rolling display** (`sweep: false, cursor: 1`): for slow signals such as a feedback loop, plot the last N seconds so the newest value is always at the right edge.
- **Colours**: use `SCOPE_COLORS` names. By convention voltages are green or coral, currents amber, a capacitor's or secondary current cyan, and logic or gate signals cyan or violet. Use the **same colour** for the test point in the scene.
- **Fixed ranges**: set `min`/`max` on any trace whose scale must not jump while a slider moves (for example Vout). Otherwise the range comes from the data and always includes 0.
- **Time scale**: if you slow things down (100 kHz shown over seconds), **say so on the axis**. A learner must never come away thinking a converter switches once a second.
- The learner can hide the overlay (its own button, or Settings → Live scope). The stage then re-centres.
- A scope can also go in `widget` (under the overview), which is the older pattern. Prefer the overlay, because it keeps the eye on the scene.

### Keeping the scene visible: `reserve`

`PrimerApp` measures the overlay and passes `reserve=[w, h]` to `IsoStage`. `place()` in `IsoView.tsx` then tries three regions: left of the overlay, below it, and the full stage. It uses a clear region if that keeps at least **55%** of the full-stage zoom; otherwise it falls back to the full stage. (At 70% the default view always fell back, so the scope covered the board.)

## 2. Test points (`testPoint`, app)

A test point is what an engineer clips a probe to: a small metal pin plus a callout label.

```ts
...testPoint([x, y], "TP2", "Vout", SCOPE_COLORS.green, live ? `${vout.toFixed(2)} V` : undefined)
```

- `Label.tone` colours the anchor dot and a stripe on the tag. `Label.value` shows a live reading in mono at the right of the tag. Both are kit features, so any primer can tag a callout this way.
- Name them like a schematic: `TP1, TP2…` for voltages (measured to ground) and `I1, I2…` for currents (a current probe around a wire). The scope legend shows the same tag.
- Keep test-point names stable across lessons on the same board. `apps/learn-power-supplies/src/boards.ts` has one table (`CTP`) for the charger board, so TP3 is always the same place.
- Test points are callouts, so they also appear in the Components flyout. Keep the total to about 8 labels per scene.

## 3. Current flow (`Branch` + `currents()`, app)

The first version moved one stream of dots that hopped from path to path, so only one part of the circuit looked alive at a time. Real circuits conduct in several places at once: while the diodes refill the bulk capacitor, the load still draws from it; while the buck switch is off, the inductor still pushes current through the diode.

So **describe every current path as a branch**, and animate all of them:

```ts
interface Branch {
  id: string;
  paths: Path[];             // drawn in the direction of positive current
  i: (p: number) => number;  // current at phase p in [0, 1), in amps
  period: number;            // ms of animation per period of i
  ref: number;               // current that counts as "full speed"
  cap?: boolean;             // capacitor branch: negative current shows cyan
}
const flow = currents(branches, t, running); // → { prims, hot, cold }
```

- **Speed follows the current.** The rate is `sign(i)·√(|i|/ref)`. The square root lets small currents still crawl visibly. Dots stop at zero and run backwards when the current reverses.
- **Position is the integral of the rate**, read from a cumulative table (160 samples per period). Integrating, rather than using `rate × t`, keeps the dots continuous when the speed changes, and it is still a pure function of `t`.
- **Lit traces.** `hot` paths (|i| > 4% of `ref`) are drawn bright on the board. `cold` paths are capacitor branches that are discharging, drawn cyan. The learner sees which parts conduct *right now*.
- **Keys.** Each dot gets the key `${branch.id}${pathIndex}:${k}`. Without per-path keys, dots on different paths share keys and the motion engine glides them across the board.
- **Dots** are near-white glows (`#fff1bd`, or `#d6f6ff` for cold paths) with radius 4.2. Don't use a `screen` blend: on amber traces the dots vanished.
- **Periods.** Mains branches use two mains cycles (`2·SLOW`) so the positive and negative half-cycles both show. Switching branches use one slowed switching period (`SLOW = 2000 ms`). Use the same `period` the scope uses, so dots and traces stay in step.

`Branch` and `currents()` live in the app for now. Move them into the kit when a second primer needs them (see the backlog).

## Models behind the signals

Simulations can simplify, but they must not teach something false. The power-supply models in `circuits.ts` are ideal, textbook equations: CCM and DCM for buck, boost and flyback; a rectifier-plus-capacitor model that is solved once and cached; a first-order feedback loop. The buck, boost and flyback lessons and the primer's reference tabs say what the models leave out (losses, ringing, leakage inductance). Do the same for any new signal model.
