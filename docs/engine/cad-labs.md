# Board Lab and Device Lab: real CAD files in the browser

Two apps open real engineering files and turn them into something you can present. Everything runs in the browser. Files are never uploaded.

| App | Opens | Run | Live |
|---|---|---|---|
| `apps/board-lab` | an Altium board (`.PcbDoc`) and its schematic sheets (`.SchDoc`), side by side | `npm run dev -w apps/board-lab` (port 5176) | https://board-lab-two.vercel.app |
| `apps/device-lab` | a STEP assembly | `npm run dev -w apps/device-lab` (port 5178) | https://device-lab-taupe.vercel.app |

They used to be one app, CAD Lab, with two tabs. The sample files are in git, each folder with a README giving the source and licence: `apps/board-lab/public/samples/` holds `ElkPi.PcbDoc` and `sch/` (the 15 `.SchDoc` sheets and `ElkPi.PrjPcb`); `apps/device-lab/public/samples/` holds `PocketLab.mesh`.

## What it reads

| App | Format | How |
|---|---|---|
| Board Lab | `.PcbDoc` (binary, Altium 6+) | `src/altium.ts`: an OLE compound file read with `cfb`. Text records are `[u32 len]["\|KEY=VAL…"]`; binary records are `[u8 type][u32 len][body]`. Units are 1/10 000 mil. Embedded STEP models are in `Models/N`, zlib-compressed. |
| Board Lab | `.SchDoc` (binary) | `src/schematic.ts`: the same OLE container; the `FileHeader` stream is `[u16 len][u8 0][u8 type]["\|KEY=VAL…"]` records. The first is the file header; a record's `OwnerIndex` counts from the one after it. Component children (pins, graphics, designator) are stored already placed in sheet coordinates. Units are 10 mil, y up. |
| Device Lab | `.step` / `.stp`, or a pre-converted `.mesh` | `src/device.ts`: OpenCascade compiled to WebAssembly (`occt-import-js`, in `public/occt/`) tessellates the STEP in a Web Worker. Big files take 30 s or more, so convert them once with `node apps/device-lab/scripts/step-to-mesh.mjs in.step out.mesh`. |
| AutoCAD | `.dwg` | Not readable in the browser (closed format; needs the ODA converter or Autodesk's cloud service). Ask for a **STEP export** instead. |

ASCII PcbDocs (what EasyEDA exports) aren't supported yet.

## How the code is laid out

| File | Does |
|---|---|
| `board-lab/src/schematic.ts` | `readSchDoc(bytes, name)`: every sheet as flat SVG-ready shapes (y flipped), plus clickable parts (with boxes), sheet symbols and net names. `hierarchy()` orders sheets top-down; `projectSheets()` reads a `.PrjPcb`. |
| `board-lab/src/SchematicView.tsx` | The schematic panel: sheet tabs, wheel zoom, drag pan, highlights, click handlers. |
| `altium.ts` | `readPcbDoc(bytes, name)`: outline, layer stack, nets, components, tracks, arcs, pads, vias, regions (pours), 3D bodies, embedded models. |
| `viewer.ts` | `BoardView`: each copper layer and mask is a canvas-textured sheet so the stack can explode; dielectric slabs; parts from the embedded STEP models or extruded bodies; section plane; net and tour highlighting; camera easing. |
| `diff.ts` | `diffBoards(earlier, current)`: the revision compare (parts, pins, nets, routing). `madeUpEarlier()` builds the clearly labelled demo revision of the sample. Checked by `npm run check:diff -w apps/board-lab`. |
| `tour.ts` | Guided tours, one list of stops per board file. |
| `App.tsx` | Board Lab's UI, including the cross-probing between board and schematic. |
| `device.ts` | `DeviceView`: assembly layout (explode axis, stacking order), section caps, labels with leader lines, the animated take-apart. |
| `DeviceLab.tsx` | Device Lab's UI, and presenter names for the sample's parts. |
| `step.ts` | STEP → three.js, shared materials with coral section caps. Both apps keep a copy (the board uses it for embedded part models). |

## Presenting

**Board.** Press **Take the tour**. Each stop lights up one block: the parts glow (or get an outline and coral pads if the file has no 3D body for them), its nets light up in their own colours with a legend, and the camera eases onto it. If most of a stop's parts sit on the underside, the camera goes under the board. Keys: `→` or `Space` next, `←` back, `Esc` ends the tour. Outside the tour, click any part to see its nets, or pick a rail chip.

**Board and schematic together.** The header switch picks **Board**, **Side by side** (the default) or **Schematic**; the choice is kept in the URL (`#board`, `#both`, `#schematic`). Side by side, the board is seen straight from above, like the drawing, and ⌂ returns there; on its own it gets the angled view. On narrow screens the schematic goes under the board. They follow each other:
- Click a part on the schematic: it's picked on the board, zoomed to and its details open. A sheet used once per channel (the Elk Pi's audio input filter, six times) repeats its designators on the board, so every copy lights up.
- Pick a part on the board (click, search, a "Where it goes" row): the schematic opens its sheet and zooms to it.
- Click a net label, power symbol or port on the schematic: the net traces on the board. Pick a net on the board: its labels light on the schematic, which switches to a sheet that shows it if needed.
- Click a sheet tab (a subsystem): all its parts light up on the board. Click a block on the top sheet to open its sheet.
- During the tour, each stop opens the sheet that holds most of its parts and frames them.

**Hide layers.** Click any row in the layer stack (overlay, solder mask, a copper layer, a dielectric) to hide it; **show all** brings everything back. Hiding the top overlay and top solder mask shows the bare top copper.

**Find a part.** Type in the Parts search: a designator (`U25`, or `U2` for U2, U20…), or words from the part's description or footprint (`regulator`, `LED`, `SOT23`). Click a result to zoom to it, outline it and open its details.

**Trace a net.** Pick a rail chip (or search, or click a part and pick one of its nets). Trace view turns on:
- The board goes x-ray: the mask and parts hide, and other copper fades.
- The net glows in its layer's colour (top coral, ground amber, power violet, bottom blue). White rings mark the vias where it changes layer.
- Every part it reaches gets a tag with the pin numbers. Dashed tags mean the part is on the underside.
- **Where it goes** lists those parts with their descriptions. Click one, or its tag, to zoom onto it.

Press ▢ for a straight-down view when you want to scrutinise routing. Turn the switch off to get the normal view with the net highlighted.

**Compare revisions.** In the Compare panel, open an earlier revision of the board on screen (**Earlier revision…**). It lists what changed from it to this one, and you can filter by kind:
- **Added** (green) and **removed** (red) parts. A removed part's pads are drawn dashed where it used to be.
- **Moved** (blue): moved, rotated or flipped to the other side. A dashed ghost and an arrow show where it came from.
- **Part** (amber): a new footprint, a new description, or a new designator (re-annotation).
- **Pins** (amber): pins that now land on a different net, as `pin 3: GND → 3V3`.
- **Routing**: nets whose tracks, arcs or vias were added or removed, with the length each way. **Routing changes** x-rays the board: added copper green, removed red.

Click a row to zoom to it. Its sheet opens on the schematic, where every changed part is outlined in its colour, and the part's card says what changed. **swap** shows the earlier board instead.

How it matches: parts pair up by the id that ties them to their schematic symbol (`SOURCEUNIQUEID`, which survives re-annotation and tells the six copies of a multichannel part apart), then by the PCB part's own id, then by designator and channel. Nets compare by name. A net renamed everywhere shows as one rename, not as a pin change on every part. Pours aren't compared, because re-pouring reshapes them even when nothing else changed. Tracks inside footprints move with their part, so they aren't counted as routing.

The Elk Pi was published as one revision. **try made-up edits** compares it with a made-up earlier version (a connector 2.5 mm off, a capacitor in 0402, another at 20%, one missing capacitor, one net unrouted), and the panel says so.

**Device Lab.** Press **Take it apart** (or `P`): parts come off one at a time, outermost first, and labels with leader lines name each one. Click a label to isolate that part. Press `P` again to put it back. Then show **section** and drag the cut.

## Writing a board tour

A tour is a list of stops in `src/tour.ts`, keyed by the board's file name:

```ts
{
  title: "3.3 V from a buck converter",
  body: "What the audience is looking at.",
  teach: "The one idea to take away.",
  parts: ["U25", "L1"],                     // designators; repeated designators light up every copy
  nets: [["5VRpi", C.coral], ["3V3", C.teal]],
  // optional: partsLike: "^C\d", view: "exploded", bare: true, layers: ["Power layer"], from: "below"
}
```

A good tour follows the power in, then the main chip, then what feeds it and what it drives. End each stop on a general idea (why a ferrite bead, why opto-isolate MIDI, why decouple), not on part numbers.

**Every sentence must be checkable in the file.** Before writing a stop, list each candidate part's nets and description with a short Node script (`readPcbDoc` runs under Node 22+ with `node file.mts`), and only claim connections the nets show. For example, on the Elk Pi it is tempting to say the Pi powers the board. The nets show 5 V entering on J12, through the fuse F1, onto a rail that also reaches the Pi's header, so the board can power the Pi. Then check that every designator and net name resolves (`resolveStop` drops names it can't find, silently).

## Gotchas

See the CAD rows in [learnings](../learnings.md). The big ones:
- `CFB.find` paths need a leading slash.
- `Pads6` records have no outer length.
- Pour pieces carry their net only through their polygon.
- Many parts have no 3D body.
- Bottom-side parts need the camera underneath.
