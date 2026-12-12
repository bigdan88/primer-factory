# Fixture Lab: from an Altium board to a bed-of-nails fixture

`apps/fixture-lab` opens a `.PcbDoc` and designs a test fixture for it, made of flat acrylic plates you can CNC or laser-cut. Run it with `npm run dev -w apps/fixture-lab` (port 5181). Live: https://fixture-lab.vercel.app. It reuses Board Lab's reader (`apps/board-lab/src/altium.ts`), so a fix to the reader helps both. Files never leave the browser.

## The fixture

Stacked from the bottom, lid closed:

| Plate | Default | Holds |
|---|---|---|
| Probe plate | 6 mm | spring-probe receptacles at every test point, two tooling dowels, pockets (or cut-throughs) for parts on the probed side |
| Nest (optional) | 3 mm | a window the board's outline plus the clearance, flush with the board's top |
| Lid | 6 mm | push fingers (screwed-in standoffs) that press the board down, cut-outs for parts taller than the fingers |

Every plate has the same four corner holes for guide rods or standoffs. The **Build** panel lists the plate sizes and every standoff and dowel length.

**Frame.** All plates are drawn seen from above with the lid off, in millimetres, origin at the plates' lower-left corner. To probe the bottom, the board lies face up and board coordinates carry straight over. To probe the top, it lies face down, so x is mirrored. The DXF, SVG, CSV and JSON all use this frame; the CSV also gives board coordinates.

**Heights.** With the lid closed the board sits at `tip height free − compression` above the probe plate (8 − 2.5 = 5.5 mm by default). Parts on the probed side taller than that get a pocket with 1 mm of air; if the pocket would leave less than 1.5 mm of floor, the plate is cut through instead.

## How it decides

| What | Rule |
|---|---|
| Test points | Pads with Altium's fabrication testpoint flag for that side (`Pads6` subrecord 5, flag bytes after the layer: `0x80` top, `0x01` of the next byte bottom), vias with the same flags, and pads of parts named `TP…`. Through-hole pads count for both sides. Click any pad or via to add or remove a probe. |
| Side | The side with more marked test points; a tie (all through-hole) probes the bottom. |
| Tooling pins | The two mounting holes ≥ 2 mm, not on a part (or on `MH…`/`H…`), farthest apart. Dowel: the largest standard size at least 0.15 mm under the hole. |
| Push fingers | Over each probe if the lid side is clear there, else the nearest clear spot within 14 mm; fingers closer than 10 mm merge. Fewer than three: try the board's corners. |
| Probe holes | Presets from the receptacle datasheets: 100 mil R-100, #50 drill, 1.73–1.78 mm; 75 mil R-075, 1.40–1.45 mm. Drill a test hole in scrap first. |

**Checks:** probes closer than the probe pitch (error), a relief that would take out a probe (error), pads smaller than 1.0 mm (0.8 mm for 75 mil), vias (may be tented), probes within 1 mm of a part, probes landing on parts that stand up (test loops), test points on the other side, and a board that sits less than 3 mm up.

## Files

| Export | For |
|---|---|
| `<board>-probe.dxf`, `-nest.dxf`, `-lid.dxf` | CAM. R12 ASCII, mm. Layers: `CUT_OUTLINE`, `CUT_THROUGH`, `POCKET_<depth>MM`, `DRILL_<Ø>`, `ENGRAVE` (probe names, top face). Inside corners get the end mill radius. |
| `.svg` per plate | Laser cutters, at 1:1 (red cut, green pocket, black drill, blue engrave). |
| `<board>-probes.csv` | Wiring: probe, net, part, fixture and board x/y, pad size. |
| `<board>-fixture.json` | The next steps (wiring, the test station): channels, nets, positions, plates, standoffs. Format `fixture-lab/1`. |

## Code

| File | Does |
|---|---|
| `src/fixture.ts` | `detect`, `bestSide`, `partsOf`, `mountingHoles`, `buildFixture(pcb, keys, settings)`: plates, probes, fingers, checks, heights. Pure, so it runs in Node too. |
| `src/export.ts` | DXF, SVG, CSV, JSON writers. |
| `src/Drawing.tsx` | Pan/zoom SVG in mm, y up. |
| `src/Stack3D.ts` | The three.js stack, with the board and lid lifting apart. |
| `src/App.tsx` | The UI: Board (pick probes), Plates, 3D stack, and the side panels. |

`npm run check:fixture -w apps/fixture-lab` runs 17 checks against the Elk Pi sample: the ten TPs found, x mirrored only when probing the top, dowels, fingers on the board, polygon offset both windings, DXF hole count, CSV rows.

## The sample

The Elk Pi (Elk Audio, CC BY-SA 4.0) has ten through-hole test points, TP1–TP10, on its power rails and ADC inputs, and eight 2.75 mm mounting holes, so the lab picks the bottom and two 2.5 mm dowels. It has no testpoint flags set; the TPs are found by name.
