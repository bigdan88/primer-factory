import type { Design } from "./model.ts";
import type { Layout } from "./lands.ts";
import { base, check, geometry, visual, type Board } from "../../pcb-design-lab/src/board.ts";
import { complete } from "../../pcb-design-lab/src/routing.ts";
export * from "./lands.ts";

// Circuit Lab previews, exports and PCB Design Lab use one placement engine
// and one router. A saved board keeps its hand-drawn traces, vias and gaps.
export function layout(d: Design, board?: Board): Layout {
  if (!d.parts.length)
    return {
      width: 26,
      height: 24,
      sites: [],
      pads: [],
      holes: [],
      tracks: [],
      nets: [],
      missed: [],
      vias: [],
    };
  const b = board ?? complete(base(d)),
    g = geometry(b);
  return visual(b, g, check(b, g).missing);
}
