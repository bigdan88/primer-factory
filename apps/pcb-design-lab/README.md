# PCB Design Lab

Use **Files → Test layout in EMI / EMC Lab** on a buck exercise in the gallery. [EMI / EMC Lab](../emi-emc-lab/README.md) compares the pad polygon and probe locations in a simplified emissions model. You can also transfer a saved `.pcb.json` file.

Run `npm run dev -w apps/pcb-design-lab` at the repository root. For the complete handoff from Circuit Lab, build `apps/primer-hub` and preview the bundled gallery. All project data stays in the browser or in files the user chooses.

## Five exercises

1. **Finish the board** connects the load to the output of a buck converter. Click L1.2 and R1.1 to follow the suggested airwire. C1.1 is also on VOUT.
2. **Shrink the loop** moves C2 toward the switch and diode. Try a center at (23, 23) mm. The area estimate falls from 424.5 to 310.5 mm². Restore the missing traces. The polygon uses pad centers and represents a placement exercise. It cannot estimate emissions. The motivation comes from [TI’s buck converter layout guide](https://www.ti.com/lit/an/snva755/snva755.pdf#page=6).
3. **Repair a short** starts with 100% of required connections and two copper conflicts. Select the VOUT trace and swap layers. Check how a crossing differs from a via.
4. **Reduce voltage drop** changes width on the L1–C1 trace. At 2 A and 35 µm copper, widening it from 0.25 to 1 mm reduces the estimate from about 66 to 16 mV. The estimate uses a rectangular cross section at 20 °C and a copper resistivity of 17.24 nΩ·m, rounded from the [Copper Development Association reference](https://www.copper.org/publications/pub_list/pdf/7014.pdf#page=71). It omits contacts, via barrels, temperature rise and parallel paths.
5. **Use a via** starts at R1.1. Choose Via, click the ring at (61, 20) mm, then click C1.1. Hide either copper layer to follow the path through the board.

## Free layout

Choose an unrouted starter or use **Files** to open a Circuit Lab project. In the bundled gallery, Circuit Lab’s **3D PCB** view can also send its current design directly. That link contains a snapshot in the URL fragment. It opens separately from the ordinary autosave. Choose **Save layout** to keep the imported board. Reopening a board restores the schematic, component locations, board settings, copper and vias. The source schematic link opens a copy in Circuit Lab. Moving parts here changes only the PCB.

- Drag parts to place them on the 1 mm grid. R rotates the selected package. Edits remove the traces attached to that part. Undo and redo restore whole layout states.
- Start on a pad, click grid points for bends and finish at another pad on the same net. Space switches bend order. V drops a via at the pointer. Escape cancels. X selects Route.
- Select a segment to inspect the whole pad-to-pad trace, adjust its width, change layers or erase it. Pads connect both layers. Vias connect consecutive legs.
- The automatic router keeps existing routes, tries two bend orders and searches a grid with a bend penalty when necessary. It tries both faces and leaves unresolved links open for manual work with vias.
- The connection count merges touching copper on the same net. Dashed links form a minimum spanning forest between disconnected groups. Short and clearance checks compare segment distances including radii, layer and through-hole contacts. Other checks cover mounting holes, simple package bounds and board edges.
- **3D board** uses the exact layout and approximate through-hole package models shared with Circuit Lab. Without WebGL 2 the viewer shows flat copper artwork. **Files** exports top and bottom SVG images viewed from above and a CSV placement and parts list.

This is a teaching tool. Its simplified checks omit manufacturing tolerances, dielectric and thermal analysis, validated component libraries and fabrication outputs. Run `npm test -w apps/pcb-design-lab` with Node 24 to check connectivity, geometric rules, exercises and file round trips.
