import { isTransistor, isAmp, type Part } from "./model.ts";
import { pinKeys } from "./network.ts";
import { fitted, type Fitted } from "./footprints.ts";
import type { Outline } from "../../pcb-design-lab/src/outline.ts";

export type Pad = {
  key: string;
  x: number;
  y: number;
  net: number;
  number?: string;
  function?: string;
  w?: number;
  h?: number;
  drill?: number;
  common?: string;
};
export type Site = { p: Part; x: number; y: number; pads: Pad[]; fit?: Fitted; spares?: Pad[] };
export type Track = { width?: number; net: number; layer: number; points: [number, number][] };
export type Layout = {
  layers?: 2 | 4;
  outline?: Outline;
  width: number;
  height: number;
  sites: Site[];
  pads: Pad[];
  holes: [number, number][];
  tracks: Track[];
  nets: string[][];
  missed: { net: number; from: Pad; to: Pad }[];
  vias?: { x: number; y: number; net: number }[];
};
export const mm = (n: number) => Math.round(n * 1e4) / 1e4;

// Stable keys stay in schematic order. Extra common pins share a terminal,
// whereas unused physical pins take up copper but never create an airwire.
export function packageSite(p: Part, x: number, y: number, node: Map<string, number>): Site {
  const fit = fitted(p),
    pads: Pad[] = [],
    spares: Pad[] = [];
  const seen = new Set<string>();
  for (const land of fit.pattern.lands) {
    let { x: u, y: v, w, h } = land;
    for (let i = 0; i < p.rot; i++) [u, v, w, h] = [-v, u, h, w];
    const root = p.id + "." + land.terminal;
    const common = seen.has(root) ? root : undefined;
    const key =
      land.terminal === undefined ? p.id + ".~" + land.number : common ? root + ":" + land.number : root;
    const pad: Pad = {
      key,
      x: mm(x + u),
      y: mm(y + v),
      w,
      h,
      drill: land.drill,
      number: land.number,
      function: land.function,
      net: node.get(root) ?? -1,
      ...(common ? { common } : {}),
    };
    if (land.terminal === undefined) spares.push(pad);
    else {
      seen.add(root);
      if (common) pads.push(pad);
      else pads[land.terminal] = pad;
    }
  }
  return { p, x, y, pads, spares, fit };
}
export function footprint(p: Part, x: number, y: number, node: Map<string, number>): Site {
  const offsets = isAmp(p.k)
    ? [
        [4, 0],
        [4, 3],
        [-4, -3],
        [-4, 3],
        [4, -3],
      ]
    : p.k === "bridge"
      ? [
          [-4, -3],
          [-4, 3],
          [4, -3],
          [4, 3],
        ]
      : p.k === "triac" || isTransistor(p.k)
        ? [
            [-4, 0],
            [4, 0],
            [0, 0],
          ]
        : [
            [-5, 0],
            [5, 0],
          ];
  const site = {
    x,
    y,
    p,
    pads: pinKeys(p).map((key, k) => {
      let [u, v] = offsets[k];
      for (let q = 0; q < p.rot; q++) [u, v] = [-v, u];
      const pad = { x: x + u, y: y + v, key, net: node.get(key)! };

      return pad;
    }),
  };

  return site;
}
