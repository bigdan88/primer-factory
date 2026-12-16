import { spec } from "./connectors.ts";
import type { Part } from "./model.ts";
import type { Pattern } from "./footprints.ts";

// Model the mating side once for the board preview and Altium clearance bodies.
export const finishes = {
  plastic: 0x283340,
  ivory: 0xe9e5d6,
  terminal: 0x188979,
  gold: 0xe8b756,
  steel: 0xbac7cd,
  well: 0x090f19,
  mark: 0xffde84,
};
export type Finish = keyof typeof finishes;
export function connectorBodies(
  p: Part,
  f: Pattern,
  add: (
    x: number,
    z: number,
    w: number,
    d: number,
    bottom: number,
    top: number,
    finish: Finish,
    round?: boolean,
  ) => void,
) {
  const { type, pitch } = spec(p);
  const { width: w, depth: d, height: h, lands } = f;
  const socket = type === "socket",
    wire = type === "wire",
    shroud = type === "boxed" || wire;
  const base = socket ? h - 0.08 : 2.4;
  if (shroud) {
    const resin = wire ? "ivory" : "plastic";
    add(0, 0, w, d, 0.1, base, resin);
    const key = Math.min(w * 0.38, 4.6);
    add(0, -d / 2 + 0.43, w, 0.86, base, h, resin);
    for (const sign of [-1, 1]) {
      add(sign * (w / 2 - 0.41), 0, 0.82, d - 1.72, base, h, resin);
      add((sign * (w + key)) / 4, d / 2 - 0.43, (w - key) / 2, 0.86, base, h, resin);
    }
    if (wire) add(0, d / 2 - 0.43, key, 0.86, base, h * 0.7, resin);
  } else if (socket) add(0, 0, w, d, 0.1, base, "plastic");
  for (const { x, y } of lands) {
    if (type === "terminal") {
      add(x, 0, pitch - 0.04, d, 0.1, h - 0.4, "terminal");
      add(x, d / 2, pitch * 0.66, 0.04, 1.6, 5.4, "well");
      add(x, d / 2 + 0.03, pitch * 0.55, 0.03, 1.8, 2.25, "steel");
      add(x, 0, pitch * 0.8, pitch * 0.8, h - 0.42, h - 0.25, "well", true);
      add(x, 0, pitch * 0.67, pitch * 0.67, h - 0.25, h - 0.03, "steel", true);
      add(x, 0, pitch * 0.55, 0.34, h - 0.03, h, "well");
    } else if (socket) {
      add(x, y, pitch * 0.64, pitch * 0.64, base, h - 0.04, "well");
      for (const sign of [-1, 1]) add(x + sign * pitch * 0.24, y, 0.12, pitch * 0.28, h - 0.04, h, "gold");
    } else {
      if (!shroud) add(x, y, pitch - 0.04, pitch - 0.04, 0.1, base, "plastic");
      const size = pitch === 2 ? 0.5 : 0.64;
      add(x, y, size, size, base, h - (shroud ? 0.9 : 0.18), "gold");
      add(x, y, size * 0.74, size * 0.74, h - (shroud ? 0.9 : 0.18), h - (shroud ? 0.76 : 0), "gold");
    }
  }
  const top = shroud ? h : type === "terminal" ? h - 0.4 : base;
  add(lands[0].x, -d / 2 + 0.37, 0.84, 0.34, top, top + 0.03, "mark");
}
