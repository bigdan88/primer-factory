# Primer factory

This repo produces **primers**: interactive, illustrated learning apps that all share one design language. Read [DESIGN.md](DESIGN.md) before building or restyling anything. The knowledge base in [docs/](docs/README.md) has the playbooks, engine guides and [learnings](docs/learnings.md). Read the learnings before touching the kit, and add to them when something bites. Ideas you set aside go in [docs/backlog.md](docs/backlog.md). To build a new primer, follow the `new-tutorial` skill.

## Layout

- `packages/kit`: the shared system. Holds the design tokens, the app shell (`PrimerApp`: rail, flyouts, settings), the iso engine (`iso.ts`, `IsoView.tsx`), the scene motion engine (`motion.ts`), the code panel, a multi-channel `Scope` for waveform widgets, and icons. Apps import everything from `@primer/kit`.
- `apps/<slug>`: one Vite + React app per primer. `apps/learn-arduino` is the reference for hardware-style scenes; `apps/learn-git` shows the step-through-commands pattern (`record` + `play` in its `parts.ts`).
- `templates/primer`: the starter copied by `npm run new`.

## Making a new primer

1. `npm run new -- learn-<topic> "Learn <Topic>"` and then `npm install`.
2. Plan 5–8 lessons. Each one is a verb-phrase idea that builds on the last.
3. Write the subject's **parts library** (`src/parts.ts`): functions that return `Prim[]` for each object, built from `box`/`cyl`/`line`/`wire`/`glow`. Lessons and thumbnails reuse them.
4. Write one file per lesson in `src/lessons/NN-name.tsx` with `defineLesson({...})`:
   - `params`: values the learner changes. `options` become clickable `{{key}}` chips in `code`. `control: true` shows them in the Overview tab. `range` makes a slider.
   - `simulate({params, input, t, running})`: a pure function returning what the scene needs, plus an optional `status` line and `console` lines.
   - `scene(args)`: returns `{ prims }`. Use `args.cycle(key)`, `args.setParam` and `args.setInput` in `onClick`/`onPress`. Just describe the current state; the stage animates the difference from the previous scene (see "Motion" in DESIGN.md). Add `key: "..."` to prims that move between states so they glide instead of being rebuilt.
   - `thumb`: a small scene for the lesson card.
   - `codeLang`: `"c"` (default), `"js"` or `"sh"` for shell sessions. Return `activeLine` from `simulate` to highlight the line that's running.
   - Optional `tabs` (lesson-specific) and `widget` (meters, scopes, hold buttons under the overview).
5. Register lessons in `src/primer.tsx`. Add primer-wide reference `tabs` and a `glossary`. Set `grid` (the floor-grid cell size in world units, default 10) if your units differ a lot from millimetres.
6. Run with `npm run dev -w apps/<slug>`, check every lesson in the browser (light and dark, and with transitions between lessons), then `npm run build -w apps/<slug>`.
7. Deploy it with the `deploy-primer` skill (see Deploy).

## Rules

- Don't fork the kit's styles inside an app. If a primer needs a new shared component or token, add it to `packages/kit` so every primer benefits. App-only widgets go in `src/extra.css`.
- Each primer gets its own simple logo mark. Never use real product logos or another site's branding.
- Lesson content must be accurate. Simulations can simplify, but must not teach something false.
- Keep `simulate` pure (derive everything from `t`); the kit owns the clock.
- Never animate scene geometry inside a lesson with timers. Return the target state and let the motion engine tween it.

## Deploy

Each app is a static Vite build (`apps/<slug>/dist`). Deploy with the `deploy-primer` skill (`.claude/skills/deploy-primer`), which wraps:

```sh
npm run deploy -- <slug>             # production, Vercel project named <slug>
npm run deploy -- <slug> --preview   # preview URL
npm run deploy -- <slug> --temporary # no Vercel account needed
npm run deploy -- --all
```

The script uploads the built `dist/` folder, so Vercel never has to resolve the workspace. Sign in once with `npx vercel login` (the user does this, never Claude). Always confirm before a deploy, because it publishes to a public URL.

For automatic deploys from GitHub instead, create one Vercel project per app with Root Directory `apps/<slug>`. The npm workspace install at the repo root resolves `@primer/kit`.
