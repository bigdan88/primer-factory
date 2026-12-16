import { caption } from "../../circuit-lab/src/model.ts";
import { type Board, type Geo, type XY } from "./board.ts";
import { drillSize, fitsBox } from "./outline.ts";
import { halfSize } from "./reshape.ts";

export function fileStem(b: Pick<Board, "design">) {
  const name = b.design.name
    .replace(/π/g, "Pi")
    .replace(/[^a-z0-9_-]+/gi, "-")
    .replace(/^[-_]+|[-_]+$/g, "")
    .slice(0, 72);
  return name && !/^(con|prn|aux|nul|com\d|lpt\d)$/i.test(name) ? name : "Primer-board";
}
export { exportNames } from "../../circuit-lab/src/cadNames.ts";

export function cadParts(b: Board, g: Geo) {
  const labelBoxes: { x: number; y: number; w: number }[] = [];
  return g.sites.map((s, i) => {
    const { p, x, y, fit } = s,
      pattern = fit?.pattern;
    const packageName = (pattern?.code ?? "Legacy-" + p.k).replace(/[^A-Za-z0-9.-]+/g, "_");
    const width = pattern?.width ?? (p.rot % 2 ? halfSize(s).h : halfSize(s).w) * 2;
    const depth = pattern?.depth ?? (p.rot % 2 ? halfSize(s).w : halfSize(s).h) * 2;

    const value = fit?.mpn ?? caption(p);
    const { h, w } = halfSize(s),
      half = Math.max(1, p.id.length * 0.55);
    const at: XY[] = [
      [x, y - h - 1.35],
      [x, y + h + 1.35],
      [x - w - half - 1, y],
      [x + w + half + 1, y],
    ];
    const label = at.find(
      ([u, v]) =>
        fitsBox(g.edge, u, v, half, 0.65, 0.35) &&
        g.holes.every(
          ([hx, hy]) =>
            Math.hypot(Math.max(0, Math.abs(u - hx) - half), Math.max(0, Math.abs(v - hy) - 0.65)) >
            drillSize(b) / 2 + 0.25,
        ) &&
        g.sites.every(
          (t) => Math.abs(t.x - u) > half + halfSize(t).w || Math.abs(t.y - v) > 0.8 + halfSize(t).h,
        ) &&
        labelBoxes.every((t) => Math.abs(t.x - u) > half + t.w + 0.32 || Math.abs(t.y - v) > 1.6),
    );
    if (label) labelBoxes.push({ x: label[0], y: label[1], w: half });
    return {
      s,
      i,
      p,
      x,
      y,
      pattern,
      fit,
      packageName,
      width,
      depth,
      value,
      label: label ?? at[0],
      showLabel: !!label,
    };
  });
}
