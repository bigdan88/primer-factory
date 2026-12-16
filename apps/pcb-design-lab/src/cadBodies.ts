import { connectorBodies, finishes } from "../../circuit-lab/src/connectorBodies.ts";
import type { Pattern } from "../../circuit-lab/src/footprints.ts";
import type { Site } from "../../circuit-lab/src/lands.ts";
import type { XY } from "./board.ts";

// Nominal clearance models. Altium can edit these extrusions and display
// them offline without fetching a manufacturer's external STEP library.
export type BodyVolume = { points: XY[]; low: number; high: number; rgb: number; center: XY };
export function bodiesFor(site: Site, pattern: Pattern): BodyVolume[] {
  const { width: w, depth: d, height: h, lands, style } = pattern;
  const volumes: BodyVolume[] = [];
  const dark = 0x292f35,
    mark = 0xe3e3d8,
    metal = 0xc1c8cb,
    steel = 0x78828a,
    tan = 0xc9a46a;
  function global(x: number, y: number): XY {
    for (let i = 0; i < site.p.rot; i++) [x, y] = [-y, x];
    return [site.x + x, site.y + y];
  }
  function box(
    x: number,
    y: number,
    a: number,
    b: number,
    low: number,
    high: number,
    rgb: number,
    round = false,
  ) {
    const pts: XY[] = round
      ? Array.from({ length: 24 }, (_, i) => [Math.cos((i * Math.PI) / 12), Math.sin((i * Math.PI) / 12)])
      : [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, 1],
        ];
    if (a > 0 && b > 0 && low < high)
      volumes.push({
        center: global(x, y),
        points: pts.map(([u, v]) => global(x + (a * u) / 2, y + (b * v) / 2)),
        low,
        high,
        rgb,
      });
  }
  const cap = (x: number, y: number, a: number, z: number, t: number, color: number) =>
    box(x, y, a, a, z, t, color, true);
  if (style === "connector") {
    connectorBodies(site.p, pattern, (x, y, w, d, low, high, finish, round) =>
      box(x, y, w, d, low, high, finishes[finish], round),
    );
  } else if (style === "terminal") {
    box(0, 0, w, d, 0, h - 0.35, 0x197c96);
    for (const { x, y } of lands) {
      cap(x, y, 3.8, h - 0.35, h - 0.2, 0x15475d);
      cap(x, y, 3.1, h - 0.2, h - 0.04, metal);
      box(x, y, 2.75, 0.42, h - 0.04, h, dark);
    }
  } else if (style === "can" || style === "coil" || style === "led") {
    const led = style === "led",
      can = style === "can";
    cap(0, 0, w, 0, h * 0.13, led ? 0xca4132 : dark);
    cap(0, 0, w * 0.97, h * 0.13, h - 0.1, can ? 0x254965 : led ? 0xe24a37 : 0x5c5542);
    cap(0, 0, w * 0.9, h - 0.1, h - 0.05, can ? metal : led ? 0xfb6c41 : dark);
    if (can) {
      box(0, 0, w * 0.67, 0.14, h - 0.05, h, steel);
      box(0, 0, 0.14, w * 0.67, h - 0.05, h, steel);
    }
  } else if (style === "chip" || style === "rectifier") {
    const t = w * 0.18;
    box(0, 0, w - 2 * t, d, 0.02, h, site.p.k === "c" ? tan : dark);
    for (const k of [-1, 1]) box((k * (w - t)) / 2, 0, t, d, 0, h, metal);
    if (style === "rectifier" && site.p.k !== "tvs") box(w * 0.2, 0, w * 0.09, d * 0.95, h, h + 0.01, mark);
  } else if (style === "axis" || style === "cement") {
    const gap = Math.max(0.2, Math.abs(lands[0].x) - w / 2);
    box(0, 0, w, d, 0.25, h, style === "cement" ? mark : site.p.k === "r" ? tan : dark);
    for (const dir of [-1, 1]) {
      box((dir * (w + gap)) / 2, 0, gap, 0.56, h * 0.45, h * 0.55, metal);
      cap(dir * (w / 2 + gap), 0, 0.56, 0, h * 0.55, metal);
    }
    if (style === "axis" && site.p.k !== "r") box(w * 0.32, 0, 0.5, d, h, h + 0.01, mark);
  } else if (style === "switch" || style === "tact") {
    box(0, 0, w, d, 0.1, h * 0.65, steel);
    if (style === "tact") cap(0, 0, 3.7, h * 0.65, h, dark);
    else box(site.p.v ? 1 : -1, 0, 2, 2, h * 0.65, h, dark);
  } else {
    const leaded = ["sot", "soic", "dip"].includes(style);
    const tab = style === "to220";
    box(0, 0, w, d, leaded ? 0.2 : 0.08, tab ? h * 0.7 : h, dark, style === "to92");
    if (leaded) {
      for (const { x, y, w: pw, h: ph } of lands) {
        const outer = Math.abs(x) + (style === "dip" ? 0.24 : pw * 0.35),
          inner = w / 2;
        box(
          (Math.sign(x) * (outer + inner)) / 2,
          y,
          outer - inner,
          Math.min(0.52, ph * 0.68),
          0,
          h * 0.46,
          metal,
        );
      }
      cap(-w * 0.31, -d * 0.32, Math.min(0.72, w * 0.2), h, h + 0.01, mark);
    } else if (tab) {
      box(0, -d * 0.37, w, d * 0.24, h * 0.7, h, metal);
    }
  }
  return volumes;
}
