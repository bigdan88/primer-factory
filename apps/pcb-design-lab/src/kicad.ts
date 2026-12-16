import { caption, devices } from "../../circuit-lab/src/model.ts";
import { mm, type Site } from "../../circuit-lab/src/lands.ts";
import { geometry, vias, type Board, type XY } from "./board.ts";
import { boardThickness, drillSize, type Edge } from "./outline.ts";
import { cadParts, exportNames } from "./cadBoard.ts";

// KiCad 6 board syntax is supported by Altium's KiCad Importer. Footprints
// are embedded. Nothing relies on the recipient's library search paths.
// https://dev-docs.kicad.org/en/file-formats/sexpr-pcb/
// https://www.altium.com/documentation/altium-designer/design-tools-interfacing/kicad-import
const quote = (value: string) => JSON.stringify(value.replace(/[\x00-\x1f\x7f]/g, " "));
const metric = (x: number) => String(mm(x));
const pair = ([x, y]: XY) => metric(x) + " " + metric(y);
import { stack, dielectrics, kicadLayers as layers } from "./stack.ts";
function local(s: Site, x: number, y: number): XY {
  let a = x - s.x,
    b = y - s.y;
  for (let i = 0; i < s.p.rot; i++) [a, b] = [b, -a];
  return [mm(a), mm(b)];
}
const technical = [
  [32, "B.Adhes"],
  [33, "F.Adhes"],
  [34, "B.Paste"],
  [35, "F.Paste"],
  [36, "B.SilkS"],
  [37, "F.SilkS"],
  [38, "B.Mask"],
  [39, "F.Mask"],
  [40, "Dwgs.User"],
  [41, "Cmts.User"],
  [42, "Eco1.User"],
  [43, "Eco2.User"],
  [44, "Edge.Cuts"],
  [45, "Margin"],
  [46, "B.CrtYd"],
  [47, "F.CrtYd"],
  [48, "B.Fab"],
  [49, "F.Fab"],
] as const;
export function kicadPCB(b: Board) {
  const g = geometry(b);
  const names = exportNames(g.names);
  const net = (i: number) => (i < 0 ? "" : "(net " + (i + 1) + " " + quote(names[i]) + ")");
  // Stable identifiers keep repeated exports of an unchanged board identical.
  let sequence = 0;
  const stamp = () => "(tstamp 0bba2d70-2718-404d-9135-" + (++sequence).toString(16).padStart(12, "0") + ")";
  const out: string[] = [];
  const line = (s: string) => out.push("  " + s);
  const thick = metric(b.foil / 1000);
  const paper =
    b.width <= 280 && b.height <= 195
      ? "A4"
      : b.width <= 395 && b.height <= 275
        ? "A3"
        : b.height <= 390
          ? "A2"
          : "A1";
  out.push("(kicad_pcb (version 20211014) (generator primer_pcb_lab)");
  line("(general (thickness " + metric(boardThickness(b)) + "))");
  line("(paper " + quote(paper) + ")");
  line(
    "(title_block (title " +
      quote(b.design.name) +
      ') (comment 1 "Teaching layout - verify board rules and footprints before fabrication"))',
  );
  line("(layers");
  for (const i of stack(b)) line("  (" + [0, 31, 1, 2][i] + " " + quote(layers[i]) + " signal)");
  for (const [i, l] of technical) line("  (" + i + " " + quote(l) + " user)");
  line(")");
  line("(setup (stackup");
  line('  (layer "F.SilkS" (type "Top Silk Screen"))');
  line('  (layer "F.Paste" (type "Top Solder Paste"))');
  line('  (layer "F.Mask" (type "Top Solder Mask") (thickness 0.01))');
  const dielectric = dielectrics(b);
  stack(b).forEach((l, i) => {
    if (i)
      line(
        '  (layer "dielectric ' +
          i +
          '" (type "' +
          (i === Math.ceil(dielectric.length / 2) ? "core" : "prepreg") +
          '") (thickness ' +
          metric(dielectric[i - 1]) +
          ') (material "FR4"))',
      );
    line("  (layer " + quote(layers[l]) + ' (type "copper") (thickness ' + thick + "))");
  });
  line('  (layer "B.Mask" (type "Bottom Solder Mask") (thickness 0.01))');
  line('  (layer "B.Paste" (type "Bottom Solder Paste"))');
  line('  (layer "B.SilkS" (type "Bottom Silk Screen")))');
  line("  (pad_to_mask_clearance 0))");
  line('(net 0 "")');
  names.forEach((_, i) => line(net(i)));
  const refNames = new Set(b.design.parts.map((p) => p.id.toUpperCase()));
  for (const { s, i, p, x, y, pattern, fit, packageName, width, depth, value, label, showLabel } of cadParts(
    b,
    g,
  )) {
    // Lab angles are clockwise in a Y-down view. KiCad stores a CCW
    // footprint angle and absolute pad angles with local pad centres.
    const angle = [0, -90, 180, 90][p.rot];
    line(
      "(footprint " +
        quote("Primer_" + packageName) +
        (b.positions[i].locked ? " locked" : "") +
        ' (layer "F.Cu") ' +
        stamp(),
    );
    line("  (at " + pair([x, y]) + " " + angle + ")");
    line(
      "  (descr " +
        quote(
          [devices[p.k][0], caption(p), pattern?.code, fit?.status, fit?.message].filter(Boolean).join(" | "),
        ) +
        ")",
    );
    const props = {
      Manufacturer: fit?.mpn ? fit.reference?.maker : undefined,
      MPN: fit?.mpn,
      "Lab value": caption(p),
      "Model reference": fit?.reference?.id,
      Datasheet: fit?.reference?.source,
      Placement: fit?.status ?? "Generic",
    };
    for (const [k, v] of Object.entries(props)) if (v) line("  (property " + quote(k) + " " + quote(v) + ")");
    line("  (attr " + (fit?.mount === "SMD" ? "smd" : "through_hole") + ")");
    line(
      "  (fp_text reference " +
        quote(p.id) +
        " (at " +
        pair(local(s, ...label)) +
        ' 0) (layer "' +
        (showLabel ? "F.SilkS" : "F.Fab") +
        '") (effects (font (size 0.96 0.96) (thickness 0.15))) ' +
        stamp() +
        ")",
    );
    line(
      "  (fp_text value " +
        quote(value) +
        ' (at 0 0 0) (layer "F.Fab") hide (effects (font (size 0.85 0.85) (thickness 0.14))) ' +
        stamp() +
        ")",
    );
    const u = width / 2,
      v = depth / 2,
      ch = Math.min(0.85, u * 0.45, v * 0.45);
    if (pattern && ["can", "coil", "led"].includes(pattern.style))
      line(
        "  (fp_circle (center 0 0) (end " +
          metric(u) +
          ' 0) (layer "F.Fab") (width 0.12) (fill none) ' +
          stamp() +
          ")",
      );
    else {
      const box: XY[] = [
        [-u + ch, -v],
        [u, -v],
        [u, v],
        [-u, v],
        [-u, -v + ch],
      ];
      box.forEach((a, j) =>
        line(
          "  (fp_line (start " +
            pair(a) +
            ") (end " +
            pair(box[(j + 1) % box.length]) +
            ') (layer "F.Fab") (width 0.12) ' +
            stamp() +
            ")",
        ),
      );
    }
    for (const [j, q] of [...s.pads, ...(s.spares ?? [])].entries()) {
      const smd = q.drill === 0,
        shape = smd ? "smd rect" : "thru_hole circle",
        w = q.w ?? 2,
        h = q.h ?? 2,
        size = pair(p.rot % 2 ? [h, w] : [w, h]),
        drill = smd ? "" : "(drill " + metric(q.drill ?? 0.86) + ")",
        pads = smd ? '"F.Cu" "F.Paste" "F.Mask"' : '"*.Cu" "*.Mask"',
        fn = q.function ? " (pinfunction " + quote(q.function) + ")" : "";
      line(
        "  (pad " +
          quote(q.number ?? String(j + 1)) +
          " " +
          shape +
          " (at " +
          pair(local(s, q.x, q.y)) +
          " " +
          angle +
          ") (size " +
          size +
          ") " +
          drill +
          " (layers " +
          pads +
          ") " +
          net(q.net) +
          fn +
          " " +
          stamp() +
          ")",
      );
    }
    line(")");
  }
  const drill = metric(drillSize(b));
  let idx = 1;
  for (const xy of g.holes) {
    while (refNames.has("H" + idx)) idx++;
    line(
      '(footprint "Primer_MountingHole_' +
        drill +
        'mm" locked (layer "F.Cu") ' +
        stamp() +
        " (at " +
        pair(xy) +
        ")",
    );
    line("  (attr through_hole exclude_from_pos_files exclude_from_bom)");
    line(
      '  (fp_text reference "H' +
        idx++ +
        '" (at 0 0) (layer "F.Fab") hide (effects (font (size 1 1) (thickness 0.15))) ' +
        stamp() +
        ")",
    );
    line(
      '  (fp_text value "MountingHole" (at 0 0) (layer "F.Fab") hide (effects (font (size 1 1) (thickness 0.15))) ' +
        stamp() +
        ")",
    );
    line(
      '  (pad "" np_thru_hole circle (at 0 0) (size ' +
        drill +
        " " +
        drill +
        ") (drill " +
        drill +
        ') (layers "*.Cu" "*.Mask") ' +
        stamp() +
        "))",
    );
  }
  const edge = ({ a, b, mid }: Edge) =>
    line(
      "(gr_" +
        (mid ? "arc" : "line") +
        " (start " +
        pair(a) +
        ") " +
        (mid ? "(mid " + pair(mid) + ") " : "") +
        "(end " +
        pair(b) +
        ') (layer "Edge.Cuts") (width 0.05) ' +
        stamp() +
        ")",
    );
  for (const ring of [g.edge.outer, ...g.edge.inner]) ring.edges.forEach(edge);
  for (const r of b.routes) {
    const net = g.node.get(r.from)! + 1;
    for (const { points, layer } of r.legs)
      for (let j = 1; j < points.length; j++)
        line(
          "(segment (start " +
            pair(points[j - 1]) +
            ") (end " +
            pair(points[j]) +
            ") (width " +
            metric(r.width) +
            ") (layer " +
            quote(layers[layer]) +
            ") (net " +
            net +
            ") " +
            stamp() +
            ")",
        );
    for (const xy of vias(r))
      line(
        "(via (at " +
          pair(xy) +
          ') (size 1.36) (drill 0.6) (layers "F.Cu" "B.Cu") (net ' +
          net +
          ") " +
          stamp() +
          ")",
      );
  }
  out.push(")", "");
  return out.join("\n");
}
