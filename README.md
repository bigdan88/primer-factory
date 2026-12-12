# Primer factory

A factory for **primers**: interactive apps for learning a subject from scratch by doing it. Every primer shares one design language (see [DESIGN.md](DESIGN.md)): drafting-paper backgrounds, ink-outlined isometric drawings, live code you can tweak, and a lesson strip.

**Every demo: https://primer-hub-wine.vercel.app**

| App | What it teaches | Live |
|---|---|---|
| [apps/learn-arduino](apps/learn-arduino) | Arduino basics in 6 lessons: the board, blink, buttons, knobs, PWM fades, Serial | https://learn-arduino-delta.vercel.app |
| [apps/learn-git](apps/learn-git) | Git basics in 6 lessons: the three areas, history, branches, merging, undoing, remotes | https://learn-git-pi-six.vercel.app |
| [apps/learn-power-supplies](apps/learn-power-supplies) | AC to DC in 7 lessons: rectifiers, smoothing, buck, boost, flyback and feedback, with live scope waveforms | https://learn-power-supplies.vercel.app |
| [apps/board-lab](apps/board-lab) | An Altium board and its schematic side by side: click a part or net on one and the other follows; tour and trace the board | https://board-lab-two.vercel.app |
| [apps/fixture-lab](apps/fixture-lab) | An Altium board turned into a bed-of-nails test fixture: finds the test points, lays out acrylic plates, exports DXF for the CNC | https://fixture-lab.vercel.app |
| [apps/test-station](apps/test-station) | Runs a board test from the browser, per project with its build (PB1… FOT, EB, PP, MB, MP) and board version recorded on every run: power supply, DAQ, relays, UART, AC mains; sequence editor, interface board pinout and wire list, hardware kits and bring-up checks, a locked operator screen (barcode scan, start on lid close, PIN), per-channel calibration, pass/fail, run history with first-pass yield, failure Pareto and Cpk, CSV report; a setup checklist, guided tour and hover explanations. Reads Fixture Lab's fixture.json | https://test-station-seven.vercel.app |
| [apps/device-lab](apps/device-lab) | Open a STEP device and take it apart, with labels and section cuts | https://device-lab-taupe.vercel.app |
| [apps/circuit-lab](apps/circuit-lab) | Wire circuits, adjust component values and compare simulated voltages and currents | Included in the hub build |
| [apps/primer-hub](apps/primer-hub) | The central page linking every demo | https://primer-hub-wine.vercel.app |

## Preview the whole suite

Run `npm ci`, then `npm run build -w apps/primer-hub` and `npm run preview -w apps/primer-hub`. The hub's dist directory includes the eight workspaces as separate relative pages with their own sample files. Standalone builds still link back to the public hub. Use Node 24 to run `npm test -w apps/circuit-lab`.

## Knowledge base

Use this repo to build tutorials and presentations. [docs/](docs/README.md) has the playbooks (new tutorial, presenting, deploying, lesson design), engine guides, a verification recipe, a log of past mistakes, and the backlog. In Claude Code, say *"build a primer on X"* (the `new-tutorial` skill) or *"deploy learn-x"* (the `deploy-primer` skill).

## Quick start

```bash
npm install
npm run dev            # runs learn-arduino on http://localhost:5173
```

## Make a new primer

```bash
npm run new -- learn-git "Learn Git"
npm install
npm run dev -w apps/learn-git
```

Then follow the checklist in [CLAUDE.md](CLAUDE.md).

## Deploy to Vercel

```bash
npx vercel login                       # once
npm run deploy -- learn-git            # build + publish to production
npm run deploy -- learn-git --preview  # a preview URL instead
npm run deploy -- learn-git --temporary  # no account needed; claim it later
npm run deploy -- --all
```

Each app becomes its own Vercel project, named after its folder. In Claude Code, just ask to "deploy learn-git": the `deploy-primer` skill runs the checks, asks before publishing, deploys, and opens the live site to verify it.
