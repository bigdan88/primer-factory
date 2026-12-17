# Primer factory

A factory for **primers**: interactive apps for learning a subject from scratch by doing it. Every primer shares one design language (see [DESIGN.md](DESIGN.md)): drafting-paper backgrounds, ink-outlined isometric drawings, live code you can tweak, and a lesson strip.

**Every demo: https://primer-hub-wine.vercel.app**

## Add a Simulate button with AI

Give your coding agent this prompt.

> Read [Circuit Lab SDK integration instructions](https://github.com/bigdan88/primer-factory/blob/master/packages/circuit-lab-sdk/INTEGRATE.md).
>
> Implement a Simulate button beside each schematic snippet in our application. Use our existing AI infrastructure to interpret schematic crops, part numbers and values. Build the corresponding editable circuit using the SDK, including appropriate test sources, loads and probes.
>
> Self-host Circuit Lab internally. Flag ambiguous connections for human review. Follow the documented acceptance tests.

<details>
<summary><strong>Copy the prompt with the full guide URL</strong></summary>

Use the copy button in the upper-right corner of the block.

```markdown
Read [Circuit Lab SDK integration instructions](https://github.com/bigdan88/primer-factory/blob/master/packages/circuit-lab-sdk/INTEGRATE.md).

Implement a Simulate button beside each schematic snippet in our application. Use our existing AI infrastructure to interpret schematic crops, part numbers and values. Build the corresponding editable circuit using the SDK, including appropriate test sources, loads and probes.

Self-host Circuit Lab internally. Flag ambiguous connections for human review. Follow the documented acceptance tests.
```

</details>

## Circuit Lab SDK and tool wiki

- [Tool wiki](https://primer-hub-wine.vercel.app/wiki/index.html) covers the entire gallery with searchable experiments.
- [Try the snippet playground](https://primer-hub-wine.vercel.app/wiki/index.html#playground) or [download the SDK 1.0.0 starter kit](https://primer-hub-wine.vercel.app/wiki/circuit-lab-kit-1.0.0.zip).
- [SDK reference](packages/circuit-lab-sdk/README.md) · [Component catalog](packages/circuit-lab-sdk/data/components.json) · [Button implementation](packages/circuit-lab-sdk/examples/button.mjs)

## Present the gallery

Select **Present → Play design review** to run five working demos in about 80 seconds. Pause to discuss a result, click inside a lab to take control, or use the mint button for the next experiment. **Page Down** and **Page Up** change stops. The numbered menu opens the itinerary and session notes. Choose **Finish → Print / save PDF** for a handout with the readings from your session.

The other routes cover power and motion, CAD through production test, and code with circuits. Use **+** on gallery cards to choose the order of your own presentation, then select **Present → Edit my tour**. Tour links contain the stops and starting position. Temporary lab changes and readings stay in the current session. Test Station runs a simulated fixture in presentations.

### Offline meeting copy

With Node 24 and dependencies installed, run `npm run offline` from the repository root. Open `Circuit Lab examples/index.html` in the output for four projects with editable simulations and routed PCBs. Copy the entire `dist/Primer Suite` folder. Open `Start presentation.html` in desktop Chrome or Edge for automatic playback or `index.html` for the gallery. Extract zipped copies first. The package includes the gallery, demo samples, fonts, CAD runtime and credits. Hardware connections and external links are outside the offline demo.

Use `npm run build -w apps/primer-hub` for the web gallery. For local presentation testing, build the hub and then use `npm run preview -w apps/primer-hub`. Run `npm run typecheck` and `npm test --workspaces --if-present` for the model checks. With Chrome and Playwright available, run `node apps/primer-hub/tests/presentation.mjs` after an offline build to exercise every stop without network access.

## Gallery

| App | What it teaches | Live |
|---|---|---|
| [apps/learn-arduino](apps/learn-arduino) | Arduino basics in 6 lessons: the board, blink, buttons, knobs, PWM fades, Serial | https://learn-arduino-delta.vercel.app |
| [apps/learn-git](apps/learn-git) | Git basics in 6 lessons: the three areas, history, branches, merging, undoing, remotes | https://learn-git-pi-six.vercel.app |
| [apps/learn-power-supplies](apps/learn-power-supplies) | Build a flyback charger in 15 animated stages, locate scope channels on the board and schematic, and compare buck and boost converters | https://learn-power-supplies.vercel.app |
| [apps/board-lab](apps/board-lab) | An Altium board and its schematic side by side: click a part or net on one and the other follows; tour and trace the board | https://board-lab-two.vercel.app |
| [apps/fixture-lab](apps/fixture-lab) | An Altium board turned into a bed-of-nails test fixture: finds the test points, lays out acrylic plates, exports DXF for the CNC | https://fixture-lab.vercel.app |
| [apps/test-station](apps/test-station) | Runs a board test from the browser, per project with its build (PB1… FOT, EB, PP, MB, MP) and board version recorded on every run: power supply, DAQ, relays, UART, AC mains; sequence editor, interface board pinout and wire list, hardware kits and bring-up checks, a locked operator screen (barcode scan, start on lid close, PIN), per-channel calibration, pass/fail, run history with first-pass yield, failure Pareto and Cpk, CSV report; a setup checklist, guided tour and hover explanations. Reads Fixture Lab's fixture.json | https://test-station-seven.vercel.app |
| [apps/device-lab](apps/device-lab) | Open a STEP device and take it apart, with labels and section cuts | https://device-lab-taupe.vercel.app |
| [apps/emi-emc-lab](apps/emi-emc-lab) | Trace conducted and radiated emissions, scan a PCB with field probes and test transient immunity | Included in the hub build |
| [apps/pcb-design-lab](apps/pcb-design-lab) | Place parts, route copper, work through five layout exercises and inspect a 3D board | Included in the hub build |
| [apps/circuit-lab](apps/circuit-lab) | Simulate circuits, import SPICE, run sweeps and tolerance studies, inject faults and open an editable two- or four-layer PCB | Included in the hub build |
| [apps/dishwasher-lab](apps/dishwasher-lab) | Explore a 3D dishwasher, trace water and controller signals across seven stages, and diagnose inlet, pump, heater and drain faults | Included in the hub build |
| [apps/motor-lab](apps/motor-lab) | Compare brushed DC and BLDC commutation, induction slip, synchronous load angle, and PM and hybrid stepper resolution. Test four- and five-wire steppers with a virtual ohmmeter | Included in the hub build |
| [apps/battery-lab](apps/battery-lab) | Configure a pack, weaken a group and compare charge, voltage and runtime before and after balancing | Included in the hub build |
| [apps/power-electronics-lab](apps/power-electronics-lab) | Trace current paths, ripple, saturation and loss in buck, boost and inverting buck–boost converters | Included in the hub build |
| [apps/primer-hub](apps/primer-hub) | The central page linking every demo | https://primer-hub-wine.vercel.app |

## Preview the whole suite

Run `npm ci`, then `npm run build -w apps/primer-hub` and `npm run preview -w apps/primer-hub`. The hub's dist directory includes all fourteen demos as separate relative pages with their own sample files. Standalone builds still link back to the public hub. Use Node 24 to run `npm test --workspaces --if-present`.

## Model notes

**[EMI / EMC Lab](apps/emi-emc-lab/README.md)** has six challenges. Hold a spectrum, switch filters, compare wide and tight loops, scan for hot spots and replay a discharge or burst. Send a buck exercise from PCB Design Lab through **Files**. All targets and signal levels are teaching examples.

**[PCB Design Lab](apps/pcb-design-lab/README.md)** links schematic symbols and signals to the matching footprints, pads and traces. Draw a custom board, import a DXF or choose a preset. Set the dimensions, mounting holes and cutouts, map header pins, route two or four copper layers and inspect the assembly in 3D. **Export CAD** creates an editable Altium project, a KiCad board, a mechanical DXF and parts and pin lists. The offline gallery includes five ready-to-open layouts in `Circuit Lab examples/index.html`. The five guided buck-supply exercises are also available.

**[Circuit Lab 2.0](apps/circuit-lab/README.md)** adds SPICE import, shared projects, Bode plots, Monte Carlo, thermal estimates, failure studies and an editable PCB. Try **Explore → PCB projects → MOSFET switch** and choose **Design PCB**. After routing, swap the MOSFET and review the affected traces. **Projects → Download JSON** saves the schematic and layout together. The searchable parts menu includes 31 electrical device types and five connector families, with op-amps, comparators, BJTs, FETs and several diode types. Try **Explore 49** or choose from 19 prewired blocks. **Swap type** keeps existing connections and applies the replacement’s default value. Select channel A or B, then use **V probe** for voltage relative to the first source return, **ΔV** for the difference between two points, or **I probe** for current into a pin or through a wire. Wire current is positive from marker 1 to 2. Its value is undefined on redundant loops of ideal wire. Use **Flow** to animate direction and click the scope to freeze the circuit. The component quantity selector also offers instantaneous power. Saved blocks stay in local browser storage. Pan the grid, zoom from 10% to 400%, or use Fit to frame the circuit. **Export to Altium** downloads an editable `.SchDoc` or, after layout, the [linked Altium project](apps/circuit-lab/README.md#export-to-altium).

**Learn Power Supplies** starts with the AC inlet. Use **Add fuse** and the following buttons to assemble a 5 V charger in 14 steps. **Back** removes a stage, the step selector jumps to any stage, and **Full supply** opens the completed model. The last two lessons compare buck and boost on separate DC boards. The component list, board and schematic follow the current step. The input voltage, bulk capacitor and optional parts carry forward. The half-wave rectifier, open-loop and test-load comparisons are local experiments.

Drag to orbit, Shift-drag to pan, scroll to zoom or choose Front, Top or Orbit. **Copper** hides the housings to expose pads and tracks. Gold shows top paths and blue shows underside returns. **Schematic** shows the functional connections and opens automatically on devices without WebGL 2. These are educational models with simplified routing. They omit fabrication and safety details.

In **π filter**, compare Single C with C–L–C, then sweep near resonance. In **Thyristor**, choose Overvoltage to trigger the output crowbar and compare the USB trace with the SCR removed. Each experiment has a Model tab with assumptions and a reference. Fault tests replay independently. The diagrams show functional connections and the scopes use simplified models. The fuse example uses a fictional short-pulse threshold. The Y capacitor example separates common-mode noise from the line-frequency current estimate. Neither can establish product safety or compliance.

Motor Lab, Battery Lab and Power Electronics Lab include play, pause, stepping, plot inspection and a **Model notes** dialog. All calculations run locally. They illustrate behavior with simplified parameters and omit hardware limits.

- **Motor Lab** combines a steady-state [DC equivalent motor model](https://ctms.engin.umich.edu/CTMS/index.php?example=MotorSpeed&section=SystemModeling) with a separate [three-phase commutation illustration](https://www.ti.com/lit/ml/slyp711/slyp711.pdf#page=17). Changing the drive shape keeps the mean motor constants fixed. AC modes illustrate [induction slip](https://ece.mst.edu/media/academic/ece/documents/coursenotes/ee3501electromechanics-new/EE3501_7_8__Induction_Machines.pdf#page=2) and [synchronous torque angle](https://www.courses.ece.vt.edu/ece3354/labs/synchro.pdf#page=8). The [PM and hybrid stepper](https://blog.orientalmotor.com/stepper-motor-basics-pm-vs-vr-vs-hybrid) examples use 48 and 200 full steps per revolution. AC torque curves and stepper torque limits are illustrative. Overloaded modes flag the loss of tracking and park the rotor.
- **Battery Lab** uses a simplified [equivalent circuit](https://www.mathworks.com/help/simscape-battery/ref/batteryequivalentcircuit.html) for each group with an illustrative voltage curve, series resistance and ideal charge redistribution before a run. Health is an input. The model stops at the first full or empty group.
- **Power Electronics Lab** has three selectable [converter topologies](https://www.ti.com/lit/eb/slyu036a/slyu036a.pdf#page=29). A periodic solver estimates ripple and losses under a small-ripple approximation. Use Circuit Lab for free wiring.

## Appliance project

The [superautomatic espresso machine playbook](docs/playbook/espresso-machine.md) describes how to link mechanical CAD, PCB data and operating traces for an interactive brew cycle.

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
