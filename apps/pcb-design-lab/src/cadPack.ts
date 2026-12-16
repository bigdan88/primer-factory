import { strToU8, zipSync } from "fflate";
import { exportSchDoc } from "../../circuit-lab/src/altium.ts";
import { altiumNames } from "../../circuit-lab/src/cadNames.ts";
import { check, geometry, type Board } from "./board.ts";
import { kicadPCB } from "./kicad.ts";
import { pcbDoc } from "./pcbDoc.ts";
import { fileStem, exportNames } from "./cadBoard.ts";
import { outlineDXF } from "./dxf.ts";
import { partsList, netList, saveBoard } from "./files.ts";
import { boardThickness, shapeNames, drillSize } from "./outline.ts";

export const wizard =
  "https://www.altium.com/documentation/altium-designer/design-tools-interfacing/kicad-import";
export const boardSchematic = ({ design, legacy }: Pick<Board, "design" | "legacy">) =>
  exportSchDoc(design, legacy ? "sequential" : "fitted").bytes;
export function cadPack(b: Board) {
  const g = geometry(b),
    report = check(b, g),
    stem = fileStem(b);
  const files: Record<string, Uint8Array> = {
    [stem + ".PcbDoc"]: pcbDoc(b),
    [stem + ".kicad_pcb"]: strToU8(kicadPCB(b)),
    [stem + ".dxf"]: strToU8(outlineDXF(b)),
    [stem + ".pcb.json"]: strToU8(saveBoard(b)),
    "parts.csv": strToU8(partsList(b)),
    "pin-map.csv": strToU8(netList(b)),
  };
  let warning = "";
  try {
    files[stem + ".SchDoc"] = boardSchematic(b);
    // Relative document paths keep an extracted project portable.
    files[stem + ".PrjPcb"] = strToU8(
      [
        "[Design]",
        "Version=1.0",
        "HierarchyMode=0",
        "",
        "[Document1]",
        "DocumentPath=" + stem + ".SchDoc",
        "AnnotationEnabled=1",
        "",
        "[Document2]",
        "DocumentPath=" + stem + ".PcbDoc",
        "AnnotationEnabled=1",
        "",
      ].join("\r\n"),
    );
  } catch (error) {
    warning = "Schematic omitted. " + (error as Error).message;
  }
  const exported = exportNames(g.names);
  const altium = altiumNames(g.names);
  files["Read me.txt"] = strToU8(
    [
      b.design.name + "   /   PCB Design Lab",
      "",
      ...(warning
        ? []
        : ["Extract this ZIP and open the .PrjPcb project in Altium Designer for the schematic and board."]),
      "Open the .PcbDoc directly in Altium Designer. The bottom left corner of the board bounds is the user origin. Component angles are counterclockwise.",
      warning ||
        "The .SchDoc contains generic symbols with matching component IDs. Check part links, library assignments and net names before an engineering change.",
      "Altium 3D bodies are simplified package envelopes. Replace with the correct manufacturer models for interference checks.",
      "Open .kicad_pcb directly in KiCad. The footprints are embedded.",
      "As an alternative in Altium, File > Import Wizard > KiCad Design Files accepts .kicad_pcb with the KiCad Importer extension.",
      wizard,
      "Use the .pcb.json file to reopen the connected schematic and layout in either lab.",
      "",
      shapeNames[b.outline?.kind ?? "rounded"] +
        "   " +
        b.width +
        " × " +
        b.height +
        " mm   /   " +
        g.sites.length +
        " parts   /   " +
        b.routes.length +
        " routes   /   " +
        report.viaCount +
        " vias",
      "The DXF uses millimetres, viewed from above, with the origin at bottom left. OUTLINE and CUTOUTS are closed contours. MOUNTING_HOLES contains " +
        g.holes.length +
        " non-plated holes of diameter " +
        drillSize(b) +
        " mm.",
      "KiCad and the CSV files use a top-left origin, with positive Y down. CSV rotations are clockwise. PCB footprints are on the front layer.",
      (b.layers === 4 ? "Four layers (Top, Inner 1, Inner 2, Bottom), " : "Two layers, ") +
        b.foil +
        " µm copper per side. Nominal thickness " +
        boardThickness(b) +
        " mm, excluding solder mask. Check your design rules, including " +
        b.gap +
        " mm copper clearance and 0.5 mm board edge clearance.",
      "",
      "Lab checks found " + report.missing.length + " open links and " + report.issues.length + " issues.",
      ...report.issues.map((i) => "- " + i.title + ". " + i.detail),
      ...report.missing.map(
        (m) => "- Open " + exported[m.net] + " between " + m.from.key + " and " + m.to.key + ".",
      ),
      ...exported.flatMap((n, i) =>
        n === g.names[i] ? [] : ["- Renamed " + g.names[i] + " to " + n + " to preserve separate nets."],
      ),
      ...altium.flatMap((n, i) =>
        n === exported[i]
          ? []
          : ["- Altium net " + n + " corresponds to " + exported[i] + " in KiCad and the CSV files."],
      ),
      "",
      "These are teaching footprints. Verify dimensions, pinouts, unused channels, hole tolerances and electrical ratings before ordering or fabrication. Run the destination CAD tool’s checks on the imported layout.",
    ].join("\r\n"),
  );
  return { bytes: zipSync(files, { level: 6 }), name: stem + "-CAD.zip", warning };
}
