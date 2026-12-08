# Build a new tutorial

From topic to deployed primer. Budget: one focused session for a 6-lesson primer.

## 0. Decide what it is for

Write one sentence: *"After this, someone can ___."* For example: *"After this, someone can branch, merge and undo in git without fear."* Every lesson must move toward that sentence. If one doesn't, cut it.

Then decide the **world**, meaning what the scene shows:

| Subject type | World | Example |
|---|---|---|
| Physical | the real objects, to scale | Arduino board, breadboard, LED (millimetres) |
| Abstract system | a metaphor made of objects on a table | git: commits are discs, branches are tags, areas are trays |
| Process / pipeline | stations joined by lines, with tokens that travel | an HTTP request, CI pipeline, a compiler |
| Data structure | blocks and pointers | arrays, linked lists, hash maps, B-trees |

The metaphor matters more than the code. Sketch it on paper first, as three or four objects the learner will see in every lesson.

## 1. Scaffold

```sh
npm run new -- learn-<topic> "Learn <Topic>"
npm install
npm run dev -w apps/learn-<topic>
```

Add a launch entry to `.claude/launch.json` (next free port) so the preview pane can start it.

## 2. Plan the lessons

See [lesson-design.md](lesson-design.md). Write the titles first, all verb phrases, in a list in `src/primer.tsx`. Then write one sentence per lesson: *what changes in the scene*.

## 3. Write the parts library (`src/parts.ts`)

- One function per object, returning `Prim[]`: `board()`, `led()`, `commit()`, `server()`…
- Give each part an anchor point and make every size relative to it, so the part can be placed anywhere.
- Export helpers that return **positions** (`digitalPin(13)`, `commitTop(c)`) so lessons can attach wires and labels without magic numbers.
- Put a `key` on anything that should glide when it moves between states: a commit, a tag, a card, a token. Use stable names, such as `c:${id}` or `t:${branch}`.
- If the subject has state (a repo, a queue), write a tiny **model** plus pure functions that mutate it, separate from drawing. Git's `Graph` + `addCommit` + `drawGraph` is the pattern.

## 4. Write each lesson (`src/lessons/NN-name.tsx`)

```ts
defineLesson({
  id, title, summary, bullets,
  params,          // values the learner changes; {{key}} chips in the code
  code, codeLang,  // "c" | "js" | "sh"
  simulate,        // pure: ({params, input, t, running}) => state + console/status/activeLine
  scene,           // ({sim, params, setParam, setInput, cycle}) => ({ prims })
  thumb,           // small scene for the lesson card
  tabs, widget,    // optional extras
})
```

Rules:

- `simulate` is pure, and everything comes from `t`. The kit owns the clock.
- `scene` returns the **end state**. Never animate positions yourself: the motion engine diffs scenes.
- Step-through command lessons use `record(init, [[line, cmd, mutate], ...])` + `play(init, steps, t, running)`. Each step is 1.3 s, which is enough time for an animation plus a read.
- 3–8 callout `label`s per scene. They are also the Components menu, so name them as things ("Pull-down resistor"), not actions.
- Make something clickable in every lesson (`onClick` → `cycle(param)`). People learn by poking.
- **Signals over time?** Return `ScopeProps` from the lesson's `scope` to get the live overlay on the stage (or put a `Scope` in `widget`): one lane per trace, a cursor that follows `t`, and a live readout per channel. Traces are functions of x in [0, 1], so they stay pure. `apps/learn-power-supplies` shows two patterns: a repeating window (switching periods) and a rolling window (the last 6 s).
- **Flow along a path?** Describe every current path as a `Branch` (paths, `i(phase)`, period) and pass them all to `currents()` in `apps/learn-power-supplies/src/parts.ts`. Every branch flows at once; dot speed follows the current, the trace lights while it conducts, and a capacitor discharging turns cyan. Dot positions integrate the current from a table, so they stay a pure function of `t`.
- Full guide for all three: [../engine/signals.md](../engine/signals.md).
- **Test points.** Put a `testPoint()` pin wherever a scope trace is measured, with the same tag and colour as the trace, and pass the live reading as its `value`.

## 5. Primer-wide extras (`src/primer.tsx`)

- A **logo**: a simple original mark drawn in SVG. Never a real product logo.
- A **tagline** of three words, a **track** name, and a **glossary** (8–15 terms).
- Reference **tabs**: a cheat sheet, a pinout, specs.
- `grid`: the floor-grid cell size, if your world units aren't roughly millimetres.

## 6. Check it

See [../recipes/verifying.md](../recipes/verifying.md). At minimum: every lesson renders, Run works, the transitions between neighbouring lessons look right, it works in dark mode, there are no console errors, and `npm run typecheck` passes.

## 7. Ship it

`npm run deploy -- learn-<topic>`. See [deploying.md](deploying.md).

## Checklist

- [ ] One-sentence goal, and a world metaphor sketched
- [ ] 5–8 verb-phrase lessons, each one changing the scene in a visible way
- [ ] Parts library with position helpers and `key`s on moving things
- [ ] Every lesson: summary, 3 bullets, clickable param, labels, thumb
- [ ] Glossary, cheat-sheet tab, logo
- [ ] Verified in the browser (light, dark, transitions)
- [ ] Typecheck and build pass
- [ ] Deployed, and the live site checked
- [ ] Added to the table in `docs/README.md` and the root `README.md`
