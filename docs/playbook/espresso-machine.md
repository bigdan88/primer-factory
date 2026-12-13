# Inside a superautomatic espresso machine

## First demo

Press **Espresso** and watch one drink from bean to cup. Pause when the pump starts. Select it in the cutaway to highlight the board connector, driver and water path. Scrub the shot timeline to see the corresponding command, flow and temperature. Select the same connector on the board to return to the pump.

The first release should cover one machine revision, one recipe and one simulated interruption. This public playbook contains no machine data. To implement it for a specific product, start from a copy of Primer Factory in the work repository. Keep product files and their generated meshes, traces and exports in that repository.

## Starting points in this repo

- [Device Lab](../../apps/device-lab) provides the mechanical viewer.
- [Board Lab](../../apps/board-lab) provides the board and schematic views. See the [CAD engine guide](../engine/cad-labs.md) for the import workflow.
- [Motor Lab](../../apps/motor-lab) can illustrate the operating principle of an identified drive. Use the actual component documentation and traces for the machine replay.

## What to upload

| Priority | Files | What they establish |
|---|---|---|
| Start here | Industrial design CAD and PCB project, with revision IDs and a photo of the assembled machine | Exterior, board geometry and the first component inventory |
| Highest value if available | Internal STEP assembly with named parts, assembly tree, units and datums. Include the brew group, drive, pump, grinder, heater, valves and tube routes where available | Actual mounting, travel, clearances and fluid connections |
| Electrical | Schematic, BOM with designators, netlist, connector pinouts and harness drawing. Board STEP or component placement export if the native PCB format cannot be read | Which board components and pins command or read each device |
| Behavior | Firmware I/O map or state table, recipe parameters, plumbing diagram, sensor calibration, fault codes and timing notes | Which events trigger each action and what the controller does when a condition fails |
| Validation | One timestamped brew log or video with the chosen recipe, starting conditions, cup mass and elapsed time. Include available temperature, flow, motor position or current traces | Synchronization and a reference shot for comparison |

Start with the files already available. An exterior shell can support an accurate exterior viewer. Interior parts, motion, hidden hoses and control timing each need their own evidence. If native exports are unavailable, the bot should return a short list of specific missing links after inspecting the project.

## Bot workflow

1. **Inventory the revision.** Record file names, versions, units, coordinate systems and board variants. Flag conflicting revisions and unavailable formats. Produce an import report with a thumbnail for each assembly and board.
2. **Prepare the machine view.** Reuse the Device Lab viewer where practical. Tessellate copies into browser meshes, preserving part IDs, pivots and hierarchy. Align PCB mounting holes with enclosure datums. Compare overall dimensions and three recognizable landmarks to the assembly or photos. Add hide-shell, section, isolate and explode controls. Animate moving parts only along documented joints and limits.
3. **Prepare the board view.** Reuse Board Lab selection and net highlighting. Parse the schematic, BOM, placements and nets. Link each actuator or sensor through its harness and connector to board designators and firmware signal names. Check connector orientation and board side. Stop a trace at the last confirmed link.
4. **Connect the views.** Create one component map with a stable ID, CAD node, connector and pin, driver or sensor circuit, controller signal, fluid ports, source reference and confidence. Mark each link **verified**, **inferred** or **missing**. Separately map beans and grounds, fresh water, brewed coffee and waste. Keep estimated routing visibly distinct.
5. **Prove one interaction.** Select the pump in either view. Highlight its counterpart, route and control signal. Scrub from just before pump activation to just after. Show the commanded state beside measured flow, if available. A command alone does not establish that water moved. Verify this interaction before extending it to the whole appliance.
6. **Build a replayable recipe.** Derive states, entry conditions, outputs, termination rules and timeouts from the machine documentation. A provisional sequence is readiness and heating, grinding and dosing, brew-group positioning and compression, pre-infusion, extraction, pressure release, puck ejection and return to ready. Confirm order, overlaps, optional rinses and skipped states for this model. Drive every view and plot from the same clock. Pause, step backwards and replay deterministically.
7. **Add signals and one fault.** Start with recorded traces. Label each channel as measured, calculated or illustrative and show units. Where supported, integrate calibrated flow pulses and plot temperature and dispense progress. Track water diverted to waste separately from liquid in the cup. In simulation only, withhold flow pulses after a pump command. Replay the documented timeout and response, or mark the response unknown if evidence is missing.
8. **Validate and hand off.** Compare a reference shot against the replay at pump start, first visible coffee, dispense stop and return to ready. Report time offsets, final cup mass difference and sensor discrepancies using agreed tolerances. Verify two-way selections, consistent scrubbing, hidden-part behavior and that the demo works offline. Deliver a private viewer, evidence map, validation report and unresolved questions. Review customer-facing assets before any gallery release.

## First review checklist

- [ ] The machine, board and recipe refer to the same revision.
- [ ] Selecting the pump works in both directions and shows the evidence for each connection.
- [ ] A single clock controls actuator motion, flow overlays and charts. Rewinding reproduces the same state.
- [ ] Recorded and illustrative signals are clearly distinguishable. Unknown wiring and timings remain visible as gaps.
- [ ] The interruption can be compared with a normal shot without controlling real hardware.
- [ ] The demo package contains only approved assets and no raw engineering files or credentials.

Defer milk drinks, steam, descaling, detailed thermal or hydraulic modeling and additional machine variants until one shot has been reviewed.
