# Backlog

Roughly in priority order. Move items to done (or delete them) as they ship.

## Platform

- [ ] **Mobile rail.** Under 900px the rail hides, so Components and Settings can't be reached. Add a bottom bar or a menu button.
- [ ] **Presenter notes.** A per-lesson `notes` field shown in a second window (`?presenter`), synced via `BroadcastChannel`.
- [ ] **Slide mode.** Hide the code and tabs and make the stage fill the screen; `F` toggles it.
- [ ] **Step-level deep links.** `/#merge/3` opens the merge lesson at step 3.
- [ ] **Enter-from animations.** Let a keyed prim appear *from* another prim's position (`git add` moving a file card from working dir to staging).
- [ ] **Signals in the kit.** Move `Branch`/`currents()` and `testPoint()` from learn-power-supplies into the kit when a second primer needs flow (networking packets, water, data pipelines).
- [ ] **Scope on narrow screens.** Under ~700px the overlay leaves little room; dock it under the stage instead.
- [ ] **Thumbnail export.** Render each lesson's scene to PNG for social cards and slide decks.

## Content

- [ ] Learn Arduino: swap its hand-made PWM scope for the kit `Scope` as a `Lesson.scope` overlay, with test points on the pins.
- [ ] Learn Power Supplies, next lessons: power-factor correction (why the mains current spikes), losses and efficiency, the forward converter and LLC, a linear regulator for comparison.

- [ ] Deploy **Learn Arduino** (`npm run deploy -- learn-arduino`).
- [ ] Next primer ideas: HTTP request lifecycle, how DNS works, Docker containers, SQL joins, a CI pipeline.

## Housekeeping

- [x] `git config core.longpaths true` (Windows repack error). Set per clone; run it again after cloning on Windows.
- [x] Pushed to GitHub: https://github.com/bigdan88/primer-factory (private).
- [ ] Optionally connect Vercel Git deploys (one project per app, Root Directory `apps/<slug>`).
- [ ] Enable 2FA on the Vercel account (Vercel showed a notice about it).
