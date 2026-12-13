# Knowledge base

Everything learned while building this primer factory, organised so you can go from *"I want to teach X"* to a live, presentable tutorial.

A **primer** is an interactive, illustrated tutorial. It has isometric drawings that build themselves, code you can click to change, and a simulation that runs. The same app works as a self-paced tutorial (people click through it) and as a presentation (you drive it with a clicker in front of a room).

## Start here

| I want to… | Read |
|---|---|
| Build a new tutorial or talk | [playbook/new-tutorial.md](playbook/new-tutorial.md) |
| Build a superautomatic espresso machine cutaway with linked PCB and brew replay | [playbook/espresso-machine.md](playbook/espresso-machine.md) |
| Present one live | [playbook/presenting.md](playbook/presenting.md) |
| Buy the hardware for a test station shared by many projects | [playbook/station-hardware.md](playbook/station-hardware.md) |
| Publish it | [playbook/deploying.md](playbook/deploying.md) |
| Plan lessons that teach well | [playbook/lesson-design.md](playbook/lesson-design.md) |
| Draw things with the iso engine | [engine/iso-engine.md](engine/iso-engine.md) |
| Understand or tune the animations | [engine/motion.md](engine/motion.md) |
| Show signals: live scope, test points, current flow | [engine/signals.md](engine/signals.md) |
| Open an Altium board with its schematic, or a STEP device; tour, cross-probe, take apart | [engine/cad-labs.md](engine/cad-labs.md) |
| Add hover explanations or a guided tour to an app | [engine/help.md](engine/help.md) |
| Check my work in the browser | [recipes/verifying.md](recipes/verifying.md) |
| Avoid mistakes we already made | [learnings.md](learnings.md) |
| See where the look came from | [reference/design-origins.md](reference/design-origins.md) |
| Pick what to build next | [backlog.md](backlog.md) |

The visual rules live in [../DESIGN.md](../DESIGN.md) and the build checklist lives in [../CLAUDE.md](../CLAUDE.md). This folder explains the *why* and the *how* behind them.

## What exists today

Every demo is listed on the hub, **https://primer-hub-wine.vercel.app** (`apps/primer-hub`), and every primer's header links back to it ("All demos").

| Primer | Lessons | Live |
|---|---|---|
| Learn Arduino | the board · blink · button · knob · PWM fade · Serial | https://learn-arduino-delta.vercel.app |
| Learn Git | three areas · history · branch · merge · undo · remotes | https://learn-git-pi-six.vercel.app |
| Board Lab (experiment) | An Altium `.PcbDoc` and its `.SchDoc` schematic side by side, cross-probed by part and net; explode the layer stack, cut a section, trace a net, take a guided tour of its blocks | https://board-lab-two.vercel.app |
| Fixture Lab (experiment) | An Altium `.PcbDoc` turned into a bed-of-nails test fixture: finds the test points, places probes, tooling pins and push fingers, checks spacing and part clearance, exports DXF/SVG per plate plus a probe map. See [engine/fixture-lab.md](engine/fixture-lab.md) | https://fixture-lab.vercel.app |
| Test Station (experiment) | Runs a board test from a fixture.json, per project with its build (PB1… FOT, EB, PP, MB, MP) and board version on every run: power, measure every probe, talk UART, switch relays and AC mains; sequence editor, interface board pinout and wire list, hardware kits and bring-up checks, a locked operator screen (barcode scan, start on lid close, plain-words failures, PIN), per-channel calibration, pass/fail banner, run history (first-pass and final yield, failure Pareto, measurement spread and Cpk) and CSV reports; a simulated bench with faults for demos; a setup checklist, a guided tour and hover explanations. See [engine/test-station.md](engine/test-station.md) | https://test-station-seven.vercel.app |
| Device Lab (experiment) | Open a STEP assembly, explode it, cut it on x/y/z, isolate a part, animated take-apart with labels | https://device-lab-taupe.vercel.app |
| Learn Power Supplies | meet · rectify · smooth · buck · boost · flyback · feedback | https://learn-power-supplies.vercel.app |

## The short version

1. `npm run new -- learn-<topic> "Learn <Topic>"`, then `npm install`.
2. Plan 5–8 lessons, each a verb phrase that builds on the last ([lesson design](playbook/lesson-design.md)).
3. Draw the subject's objects once in `src/parts.ts`, and reuse them in every lesson.
4. Each lesson returns *the state of the scene*. The kit animates every change for you; give moving things a `key`.
5. Check it in the browser in light and dark, including the transitions between lessons.
6. `npm run deploy -- learn-<topic>` (or ask Claude to "deploy learn-topic").

With Claude Code you can just say *"build a primer on X"*. The `new-tutorial` skill walks the same steps.
