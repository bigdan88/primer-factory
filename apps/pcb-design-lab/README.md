# PCB Design Lab

Use **Files → Test layout in EMI / EMC Lab** on a buck exercise in the gallery. [EMI / EMC Lab](../emi-emc-lab/README.md) compares the pad polygon and probe locations in a simplified emissions model. You can also transfer a saved `.pcb.json` file.

Start with `npm run dev -w apps/circuit-lab`. The **Design PCB** button opens this editor in place, with no file handoff. Run `npm run dev -w apps/pcb-design-lab` for the standalone practice app. The full gallery also lists linked projects from the same browser and origin. Private browsing and separate local HTML files may have separate storage. Use a JSON file to move a project across devices.

## Net names

Right-click a pad or trace, click **Rename net** in the inspector, or choose **Nets → Net names**. Apply several names together or clear a field to restore its automatic name. Renaming preserves the existing copper. The schematic, pin map and CAD exports use the same names. Separate nets with the same name stay isolated and receive unique names on export.

## Connector boards and layer stack

- Choose **Start a connector board** or open **Routed boards → Ribbon cable breakout**. The example uses a 16-pin box header and two 8-pin headers. J2 is rotated 180° and takes the odd pins in reverse order. J3 takes the even pins.
- Use **+ Connector** on a linked board to add to the current schematic. From a guided exercise this opens a separate project with the same board outline and stack. **Configure pins** edits a selected connector. Pick the pitch, rows and columns. Headers support up to 40 pins. The triangular marker identifies pin 1 in top view.
- Choose **1 to 1**, **Reverse**, **Odd** or **Even** under **Match pins from**, then adjust individual contacts. Choose **Open** for an unconnected pin. Use **Auto-route** to fill the missing copper or route from pad to pad. Recheck the pin map when changing a connector family.
- The layer count opens **Layer stack**. Two layers are the default. Four layers add **Inner 1** and **Inner 2** as routable copper. Select a layer to start tracing. During a trace, choose another layer and click an empty position for a through via. Toggle visibility with the checkboxes. **3D board → Copper** isolates a layer.
- Reducing the stack previews how many traces are affected. Choose automatic rerouting or leave the affected links open. **Undo** restores the previous stack and routing. The nominal dielectric split is a teaching example. No solid planes, blind vias or buried vias are generated. Verify the actual stack, footprint and mating clearance before fabrication.

## Linked boards

- In [Circuit Lab](../circuit-lab/README.md), choose **Explore → PCB projects** for four populated examples, or enable **Additional parameters** and select a reference on your own sheet. A generic part is allowed. After simulation, choose **Design PCB**.
- The editor starts with a proposed placement and yellow dashed lines for open connections. Select a symbol or wire on the mini schematic to find the component or net. Search by reference, package or part number. Double-click a part in the list to zoom.
- Select a pad from the inspector or an existing trace to view its simulated voltage. **Plot voltage on B** opens that measurement in Circuit Lab. The scope uses the source model. Resistance and loss calculations in the trace inspector are independent estimates.
- **Choose part** and **Edit model** in a linked layout preview the effect on both documents. Compare the current and proposed copper before accepting. Selecting **Schematic** also lets you edit several parts before a single **Update PCB**. Matching designators keep their placement. A trace requires compatible endpoint positions, nets and copper layers. You can preview rerouting affected traces.
- **BOM** groups matching parts and flags generic, edited, external and equivalent models. **Parts CSV** lists individual placements and selected manufacturer references. **Pin map CSV** includes spare pins and connections common inside a component. Copper SVG files show each layer from above.
- **Files → Save layout** includes the schematic and routed board in one file. **Projects → Download JSON** in Circuit Lab can also keep pending schematic edits alongside the last applied layout. Imported files create independent workspaces in Circuit Lab. The original version 1 boards retain their old hole locations when opened in PCB Design Lab.

## Custom board outlines

In the gallery, choose **Routed boards · Ready for CAD** in the PCB Design Lab board picker to try a rounded, circular, L-shaped or slotted U-shaped example. Each opens as a new linked project in Circuit Lab.

1. Choose **Board shape** above the layout. Enter the width and height or a diameter in millimetres. The supported range is 10–500 mm with 0.01 mm resolution. **Thickness** sets the nominal two-layer board thickness from 0.4 to 4 mm. The default is 1.6 mm. Set copper foil separately in the board inspector.
2. Choose a rectangle, rounded rectangle, circle, capsule, chamfer, L or U shape. Rotate the notch with **Notch position**. For a freeform outline choose **Custom → Draw new**, click the corners and finish on the first point. Drag corners or enter exact positions from the top left. **+ Vertex** splits a side. The outside points determine the size. Changing dimensions scales a custom boundary without scaling components or pad pitch.
3. Under **Cutouts** place a circle, slot or window. Enter its centre, dimensions and corner radius. **Holes** lets you choose automatic, manual or no mounting holes. Each board supports 16 openings and 32 non-plated mounting holes with a common drill size. Drag an automatic hole to switch to manual positioning.
4. Use **Undo** and **Redo** inside setup to step through individual edits, including a whole drag or dimension entry. **Center layout** translates connected parts and traces together. A locked part anchors the layout. **Fit parts** relocates unlocked parts that no longer fit. **Reroute affected traces** attempts to reconnect the dashed traces. Apply the change, inspect any open connections or issues and use **Undo** in the layout editor to restore the entire previous layout.

**Import DXF** reads a flat ASCII file under 2 MB. Export a closed outer boundary and separate closed openings using LINE, ARC, CIRCLE, LWPOLYLINE or POLYLINE entities. Mark same-size drilled circles on MOUNTING_HOLES. Supported internal openings are circles, slots and axis-aligned rectangular windows, including rounded corners. Explode blocks, remove dimensions and simplify splines first. Curved outer profiles outside the supported presets become polygons of up to 256 vertices. Check the preview and units before applying.

## Continue in CAD

**Export CAD → Download CAD ZIP** packages the last applied layout. In Circuit Lab, **Export to Altium** opens the same panel once a board exists. Review pending changes before bundling a project.

- **Altium Designer** — Extract the ZIP and open `.PrjPcb` to load the `.SchDoc` and `.PcbDoc` together. The board can also open on its own. The two files share component IDs and net names. Use **Project → Component Links** to review pairings. Recheck library assignments before any engineering change. The [Altium binary files and project](https://dev-docs.kicad.org/en/import-formats/altium/index.html) include placed pads, copper, holes, slots and editable package geometry. The board uses the lower-left corner of the outline bounds as its user origin.
- **KiCad** — Open `.kicad_pcb` directly. The [board file](https://dev-docs.kicad.org/en/file-formats/sexpr-pcb/) embeds the footprints, copper, net assignments and Edge.Cuts contours. The [KiCad Importer](https://www.altium.com/documentation/altium-designer/design-tools-interfacing/kicad-import) is another route into Altium Designer.
- **Mechanical CAD** — The millimetre DXF uses OUTLINE, CUTOUTS and MOUNTING_HOLES layers, viewed from the top with positive Y up. The DXF carries the 2D profile only.
- **Back in the lab** — Open `.pcb.json` to continue editing or simulating. The parts and pin-map CSVs list references, values, part numbers, spare pins and nets. Lab and CSV coordinates start at the top left, with clockwise rotation.

The exercises use teaching footprints and simplified 3D bodies. Check manufacturer drawings, pin assignments, unused channels, mechanical clearances and the destination tool’s rules before manufacturing. If the schematic contains overlapping unrelated pins, the ZIP keeps the PCB and reports the schematic omission in its readme. Space out those symbols and export again.

## Five exercises

1. **Finish the board** connects the load to the output of a buck converter. Click L1.2 and R1.1 to follow the suggested airwire. C1.1 is also on VOUT.
2. **Shrink the loop** moves C2 toward the switch and diode. Try a center at (23, 23) mm. The area estimate falls from 424.5 to 310.5 mm². Restore the missing traces. The polygon uses pad centers and represents a placement exercise. It cannot estimate emissions. The motivation comes from [TI’s buck converter layout guide](https://www.ti.com/lit/an/snva755/snva755.pdf#page=6).
3. **Repair a short** starts with 100% of required connections and two copper conflicts. Select the VOUT trace and swap layers. Check how a crossing differs from a via.
4. **Reduce voltage drop** changes width on the L1–C1 trace. At 2 A and 35 µm copper, widening it from 0.25 to 1 mm reduces the estimate from about 66 to 16 mV. The estimate uses a rectangular cross section at 20 °C and a copper resistivity of 17.24 nΩ·m, rounded from the [Copper Development Association reference](https://www.copper.org/publications/pub_list/pdf/7014.pdf#page=71). It omits contacts, via barrels, temperature rise and parallel paths.
5. **Use a via** starts at R1.1. Choose Via, click the ring at (61, 20) mm, then click C1.1. Hide either copper layer to follow the path through the board.

## Free layout

Choose an unrouted starter, open a project through **Files**, or continue a linked layout. The guided exercises have their own saved board.

- Drag the component body or its reference. A click on a pad starts a route. In linked boards, drag a small component by its pad. Use the arrow keys to nudge by a grid step, Shift for five steps and R to rotate. Enter coordinates in millimeters, then lock the part to protect its position. **Reconnect on move** tries to rebuild only the attached traces at the original widths. Undo and redo cover whole layout states.
- Start on a pad, click grid points for bends and finish at another pad on the same net. Space switches bend order. V drops a via at the pointer. Escape cancels. X selects Route.
- Select a segment to inspect the whole pad-to-pad trace, adjust its width, change layers or erase it. Through-hole pads connect every copper layer. Surface pads connect on top. Vias connect consecutive legs.
- The automatic router keeps existing routes, tries two bend orders and searches a grid with a bend penalty when necessary. It tries both faces and leaves unresolved links open for manual work with vias.
- The connection count merges touching copper on the same net. Dashed links form a minimum spanning forest between disconnected groups. Short and clearance checks compare segment distances including radii, layer and through-hole contacts. Other checks cover mounting holes, simple package bounds and board edges.
- **3D board** uses the exact layout and nominal surface-mount and through-hole packages shared with Circuit Lab. Without WebGL 2 the viewer shows flat copper artwork. **Files** exports top and bottom SVG images viewed from above and a CSV placement and parts list.

## Verification

Run `npm test -w apps/pcb-design-lab` with Node 24 to check connectivity, geometric rules, exercises and CAD file round trips. After `npm run offline`, run `node --experimental-strip-types apps/pcb-design-lab/tests/mechanical.browser.mjs` with Playwright and Chrome for the editing and download workflow.
