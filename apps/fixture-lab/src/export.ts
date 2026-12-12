/**
 * Files for the shop and for the next step (wiring and test automation).
 *
 * DXF: R12 ASCII, millimetres, one file per plate. CAM software keys operations off layers:
 *   CUT_OUTLINE         profile the plate out, outside the line
 *   CUT_THROUGH         inside cut-outs (nest window, lid reliefs), inside the line
 *   POCKET_<d>MM        pockets from the top face, d deep
 *   DRILL_<d>           holes, one layer per diameter
 *   ENGRAVE             probe names, single-line text
 * SVG: the same plate at 1:1 for a laser cutter (red cut, blue engrave, black drill).
 */
import type { Fixture, Plate, Settings } from "./fixture";
import type { Pt } from "../../board-lab/src/altium";

const f = (n: number) => (Math.round(n * 1000) / 1000).toString();
const mm = (d: number) => d.toFixed(2).replace(/\.?0+$/, "");

export function plateLayers(p: Plate) {
  const drills = [...new Set(p.holes.map((h) => mm(h.d)))].sort((a, b) => +a - +b);
  const pockets = [...new Set(p.pockets.map((q) => mm(q.depth)))];
  return { drills, pockets };
}

export function plateDxf(p: Plate): string {
  const out: string[] = [];
  const g = (code: number, v: string | number) => out.push(String(code), typeof v === "number" ? f(v) : v);
  const { drills, pockets } = plateLayers(p);
  const layers: [string, number][] = [
    ["CUT_OUTLINE", 7], ["CUT_THROUGH", 1], ["ENGRAVE", 5],
    ...pockets.map((d): [string, number] => [`POCKET_${d}MM`, 3]),
    ...drills.map((d): [string, number] => [`DRILL_${d}`, 2]),
  ];
  g(0, "SECTION"); g(2, "HEADER");
  g(9, "$ACADVER"); g(1, "AC1009");
  g(9, "$INSUNITS"); g(70, "4");
  g(9, "$MEASUREMENT"); g(70, "1");
  g(0, "ENDSEC");
  g(0, "SECTION"); g(2, "TABLES");
  g(0, "TABLE"); g(2, "LAYER"); g(70, String(layers.length));
  for (const [name, color] of layers) { g(0, "LAYER"); g(2, name); g(70, "0"); g(62, String(color)); g(6, "CONTINUOUS"); }
  g(0, "ENDTAB"); g(0, "ENDSEC");
  g(0, "SECTION"); g(2, "ENTITIES");
  const poly = (pts: Pt[], layer: string) => {
    g(0, "POLYLINE"); g(8, layer); g(66, "1"); g(70, "1");
    for (const [x, y] of pts) { g(0, "VERTEX"); g(8, layer); g(10, x); g(20, y); }
    g(0, "SEQEND"); g(8, layer);
  };
  poly(p.outline, "CUT_OUTLINE");
  for (const c of p.cutouts) poly(c.poly, "CUT_THROUGH");
  for (const q of p.pockets) poly(q.poly, `POCKET_${mm(q.depth)}MM`);
  for (const h of p.holes) { g(0, "CIRCLE"); g(8, `DRILL_${mm(h.d)}`); g(10, h.at[0]); g(20, h.at[1]); g(40, h.d / 2); }
  for (const t of p.texts) { g(0, "TEXT"); g(8, "ENGRAVE"); g(10, t.at[0]); g(20, t.at[1]); g(40, t.h); g(1, t.text); }
  g(0, "ENDSEC"); g(0, "EOF");
  return out.join("\r\n") + "\r\n";
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export function plateSvg(p: Plate, size: Pt): string {
  const [w, h] = size;
  const path = (pts: Pt[]) => "M" + pts.map(([x, y]) => `${f(x)} ${f(h - y)}`).join("L") + "Z";
  const body = [
    `<path d="${path(p.outline)}" fill="none" stroke="#ff0000" stroke-width="0.1"/>`,
    ...p.cutouts.map((c) => `<path d="${path(c.poly)}" fill="none" stroke="#ff0000" stroke-width="0.1"><title>${esc(c.label)}</title></path>`),
    ...p.pockets.map((c) => `<path d="${path(c.poly)}" fill="#00aa00" fill-opacity="0.25" stroke="#00aa00" stroke-width="0.1"><title>${esc(c.label)} pocket ${mm(c.depth)} mm</title></path>`),
    ...p.holes.map((o) => `<circle cx="${f(o.at[0])}" cy="${f(h - o.at[1])}" r="${f(o.d / 2)}" fill="none" stroke="#000000" stroke-width="0.1"/>`),
    ...p.texts.map((t) => `<text x="${f(t.at[0])}" y="${f(h - t.at[1])}" font-size="${t.h}" font-family="sans-serif" fill="#0000ff">${esc(t.text)}</text>`),
  ];
  return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${f(w)}mm" height="${f(h)}mm" viewBox="0 0 ${f(w)} ${f(h)}">\n<!-- ${esc(p.name)}, ${p.thickness} mm. Red: cut. Green: pocket. Black: drill. Blue: engrave. -->\n${body.join("\n")}\n</svg>\n`;
}

/** One row per probe: what to wire where. */
export function probeCsv(fx: Fixture): string {
  const rows = [["probe", "net", "on", "x_fixture_mm", "y_fixture_mm", "x_board_mm", "y_board_mm", "pad_mm"]];
  for (const p of fx.probes) rows.push([p.label, p.net, p.ref || (p.via ? "via" : ""), f(p.f[0]), f(p.f[1]), f(p.at[0]), f(p.at[1]), f(p.pad)]);
  return rows.map((r) => r.map((c) => (/[",]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(",")).join("\r\n") + "\r\n";
}

/** Everything the test station needs later: probes, nets and how the fixture is built. */
export function fixtureJson(fx: Fixture, s: Settings, board: string): string {
  return JSON.stringify({
    format: "fixture-lab/1",
    board,
    side: s.side,
    units: "mm",
    size: fx.size,
    probe: { type: s.probe, hole: s.hole, pitch: s.pitch, tipFree: s.tipFree, compress: s.compress },
    probes: fx.probes.map((p, i) => ({ channel: i + 1, name: p.label, net: p.net, fixture: p.f.map((v) => +f(v)), board: p.at.map((v) => +f(v)), pad: +f(p.pad) })),
    tooling: fx.tooling.map((t) => ({ fixture: t.f.map((v) => +f(v)), dowel: t.dowel })),
    plates: fx.plates.map((p) => ({ name: p.name, thickness: p.thickness, z: +f(p.z) })),
    standoffs: fx.standoffs.map((o) => ({ ...o, length: +f(o.length) })),
  }, null, 2);
}

export function download(name: string, text: string, type = "text/plain") {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
