# PCB Design Lab

Use **Files → Test layout in EMI / EMC Lab** on a buck exercise in the gallery. [EMI / EMC Lab](../emi-emc-lab/README.md) compares the pad polygon and probe locations in a simplified emissions model. You can also transfer a saved `.pcb.json` file.

Start with `npm run dev -w apps/circuit-lab`. The **Design PCB** button opens this editor in place, with no file handoff. Run `npm run dev -w apps/pcb-design-lab` for the standalone practice app. The full gallery also lists linked projects from the same browser and origin. Private browsing and separate local HTML files may have separate storage. Use a JSON file to move a project across devices.

## Linked boards

- In [Circuit Lab](../circuit-lab/README.md), choose **Explore → PCB projects** for four populated examples, or enable **Additional parameters** and select a reference on your own sheet. A generic part is allowed. After simulation, choose **Design PCB**.
- The editor starts with a proposed placement and yellow dashed lines for open connections. Select a symbol or wire on the mini schematic to find the component or net. Search by reference, package or part number. Double-click a part in the list to zoom.
- Select a pad from the inspector or an existing trace to view its simulated voltage. **Plot voltage on B** opens that measurement in Circuit Lab. The scope uses the source model. Resistance and loss calculations in the trace inspector are independent estimates.
- **Choose part** and **Edit model** in a linked layout preview the effect on both documents. Compare the current and proposed copper before accepting. Selecting **Schematic** also lets you edit several parts before a single **Update PCB**. Matching designators keep their placement. A trace requires compatible endpoint positions, nets and copper layers. You can preview rerouting affected traces.
- **BOM** groups matching parts and flags generic, edited, external and equivalent models. **Parts CSV** lists individual placements and selected manufacturer references. **Pin map CSV** includes spare pins and connections common inside a component. Bottom and top SVG files share a view from above.
- **Files → Save layout** includes the schematic and routed board in one file. **Projects → Download JSON** in Circuit Lab can also keep pending schematic edits alongside the last applied layout. Imported files create independent workspaces in Circuit Lab. The original version 1 boards retain their old hole locations when opened in PCB Design Lab.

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
- Select a segment to inspect the whole pad-to-pad trace, adjust its width, change layers or erase it. Through-hole pads connect both layers. Surface pads connect on top. Vias connect consecutive legs.
- The automatic router keeps existing routes, tries two bend orders and searches a grid with a bend penalty when necessary. It tries both faces and leaves unresolved links open for manual work with vias.
- The connection count merges touching copper on the same net. Dashed links form a minimum spanning forest between disconnected groups. Short and clearance checks compare segment distances including radii, layer and through-hole contacts. Other checks cover mounting holes, simple package bounds and board edges.
- **3D board** uses the exact layout and nominal surface-mount and through-hole packages shared with Circuit Lab. Without WebGL 2 the viewer shows flat copper artwork. **Files** exports top and bottom SVG images viewed from above and a CSV placement and parts list.

This is a teaching tool. Its simplified checks omit manufacturing tolerances, dielectric and thermal analysis, validated component libraries and fabrication outputs. Run `npm test -w apps/pcb-design-lab` with Node 24 to check connectivity, geometric rules, exercises and file round trips.
