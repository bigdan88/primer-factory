---
name: new-tutorial
description: Build a new primer (an interactive isometric tutorial / presentation) on a topic, from lesson plan to verified build. Use when the user asks to make, build or start a primer, tutorial, talk or presentation on a subject (e.g. "build a primer on DNS", "make a tutorial about Docker", "/new-tutorial HTTP").
---

# New tutorial

You are building a primer in this repo. The knowledge base in `docs/` is the source of truth. Read these first:

1. `docs/playbook/new-tutorial.md`: the steps and the checklist.
2. `docs/playbook/lesson-design.md`: how to shape the lessons.
3. `docs/engine/motion.md`: how to make scenes animate (`key`s).
4. `docs/learnings.md`: mistakes not to repeat.
5. `DESIGN.md` for the visual rules. `apps/learn-arduino` (hardware) and `apps/learn-git` (abstract, step-through) are the reference apps.

## Workflow

1. **Agree on the plan before coding.** Propose these and let the user adjust them:
   - the one-sentence goal ("After this, someone can…")
   - the world metaphor (3–4 recurring objects)
   - 5–8 verb-phrase lesson titles, each with one line on what changes in the scene

   If the user said "just build it", go ahead with your plan.
2. Scaffold: `npm run new -- learn-<topic> "Learn <Topic>"`, then `npm install`. Add a `.claude/launch.json` entry on the next free port.
3. Write `src/parts.ts`: part functions with anchors, position helpers, and stable `key`s on things that move.
4. Write the lessons one at a time and check each in the browser as you go. Don't write all of them blind.
5. Write the primer-wide extras: an original logo mark, the glossary, a cheat-sheet tab.
6. Verify with `docs/recipes/verifying.md`: every lesson, the transitions both ways, dark mode, typecheck, build.
7. Add the primer to the tables in `docs/README.md` and the root `README.md`.
8. Offer to deploy with the `deploy-primer` skill. Always confirm first, because it publishes publicly.

## Rules

- Content must be accurate. Simplify, but never teach something false.
- `simulate` is pure. Scenes describe state; never animate with timers.
- Shared needs go into `packages/kit`, not into an app.
- No real product logos or other sites' branding.
- If you hit a new gotcha, add it to `docs/learnings.md`. Add ideas you set aside to `docs/backlog.md`.
