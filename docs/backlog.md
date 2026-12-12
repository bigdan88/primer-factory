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

## Board Lab and Device Lab (`apps/board-lab`, `apps/device-lab`)

- [x] Published at https://cad-lab.vercel.app, with credits for the samples (Elk Pi, CC BY-SA 4.0; Pocket Lab Power Supply, CERN-OHL-S-2.0) in the app and on the hub.
- [x] Split into two apps; Board Lab shows the schematic beside the board and cross-probes parts, nets, sheets and tour stops.
- [ ] Schematic: wires are drawn but not connected, so clicking a wire does nothing (only net labels, power symbols and ports are clickable). Building the connectivity (wire endpoints, junctions, pin hotspots) would let any wire light its net.
- [ ] Schematic: embedded images (the logo in the title block) aren't drawn; they live in the `Storage` stream.
- [x] The old https://cad-lab.vercel.app redirects to the hub (a static `vercel.json` redirect deployed to the `cad-lab` project; there is no app folder for it any more).
- [x] The samples the labs load are in git (`apps/*/public/samples/`, with credits), so any clone can run and deploy them. The source copies in `/samples/` (the Pocket Lab STEP, an unused Open433 board) stay local.
- [x] Board: compare two revisions (parts, pins, renames, routing), with schematic marks.
- [ ] Compare: poured copper and silkscreen aren't compared; the part's value (its Comment text, stored in `Texts6`) isn't read, only the description.
- [ ] Compare: compare two schematic sets too (sheets added, parts moved between sheets), not just the board.
- [ ] Board ideas from the user (an EE at an appliance maker): mains creepage/clearance measuring against user-entered distances, review comments pinned to parts and nets, track current (IPC-2152) check, power-path view, test-point coverage, BOM panel, tour authoring in the app, board inside the Device Lab enclosure.
- [x] Device: labels with leader lines in the exploded view, and a one-click animated take-apart / reassemble (`P`).
- [x] Board: a guided tour (`src/tour.ts`) that lights up each block (parts, nets, inner layers) with a takeaway per stop. Written for the Elk Pi sample.
- [x] Board: trace view for a net (x-ray, colour by layer, vias, a tag on every pin it reaches, a clickable where-it-goes list).
- [ ] Board: trace from a pin outward ("what does U25 pin 4 connect to"), and show track widths against the current a rail carries.
- [ ] Board: load tours from a sidecar file next to the PcbDoc, so a team can write one for its own board without touching code; and a "draft a tour" helper that groups parts by shared nets.
- [ ] Device: saved camera shots for presentations, and presenter notes per part loaded from a sidecar file (today the sample's names live in `DeviceLab.tsx`).
- [ ] Device: open the Altium board inside the device (STEP export of the board, or place the PcbDoc's 3D view into the assembly).
- [ ] Altium: silkscreen text (`Texts6`), board cut-outs, plane-layer antipads, ASCII PcbDocs (EasyEDA exports these).
- [ ] Turn a board into primer scenes: pick a net, then show current flowing along its tracks with the `Branch` pattern from learn-power-supplies.
- [ ] AutoCAD: DWG needs a converter (ODA File Converter or Autodesk's cloud translation); ask for STEP exports instead. DXF meshes (3DFACE, POLYFACE) could be read directly.
- [ ] Move the STEP models' tessellation into a Web Worker, so the page stays live while a big board loads.

## Fixture Lab (`apps/fixture-lab`)

Step 1 (the fixture) and step 2 (the test station, `apps/test-station`) are built. Next:

- **Interface board:** a KiCad schematic (`.kicad_sch`) as well as the netlist it exports now; Kelvin sense (separate force and sense probes) as a role.
- **Test Station:** firmware flashing as a step (through the bridge, calling the vendor's CLI); UART steps that capture a value (serial number, MAC) into the report; measurement limits with units other than volts (resistance, frequency on a DAQ); a shared run database across stations (history is kept per browser today); a bring-up check for the DMM's mux timing; named operators in operator mode (who tested each board); label printing on pass; a pass/fail sound; export and import a whole project (fixture, sequence, bench, history) to move it between station PCs; per-build limits; an option for scanners that end with Tab instead of Enter.
- **Test Station drivers:** LabJack (Modbus TCP through the bridge), USB-TMC instruments without LAN (WebUSB, or the bridge with a VISA library), a Pico-based DAQ firmware for cheap stations.
- Add a probe by net: pick a net and the lab chooses the best reachable pad or via on it.
- A lever/toggle-clamp lid with hinge holes, instead of the corner guide rods.
- Read the pads' solder mask (tented vias can't be probed) and Altium's assembly testpoint flag, not only the fabrication one.
- Pocket depth from real 3D body heights per side; through-hole lead length on the solder side.
- G-code straight from the app (drill cycles and pocket passes) for shops without CAM.

## Housekeeping

- [x] `git config core.longpaths true` (Windows repack error). Set per clone; run it again after cloning on Windows.
- [x] Pushed to GitHub: https://github.com/bigdan88/primer-factory (private).
- [ ] Optionally connect Vercel Git deploys (one project per app, Root Directory `apps/<slug>`).
- [ ] Enable 2FA on the Vercel account (Vercel showed a notice about it).
