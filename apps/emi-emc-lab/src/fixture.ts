import { type Board, type XY, geometry, move, check } from "../../pcb-design-lab/src/board.ts";
import { example, complete, loop } from "../../pcb-design-lab/src/routing.ts";
import { openBoard } from "../../pcb-design-lab/src/files.ts";
import { isBuck } from "../../pcb-design-lab/src/emc.ts";

export function fixture(b: Board, name: string) {
  const g = geometry(b);
  if (!isBuck(b, g))
    throw Error("Choose a buck supply from PCB Design Lab. The exercise needs the S1, C2 and D1 switching loop.");
  const poly = loop(g)!,
    status = check(b, g);
  const center: XY = [0, 0];
  poly.points.forEach((p) => {
    center[0] += p[0] / poly.points.length;
    center[1] += p[1] / poly.points.length;
  });
  const sw = g.byKey.get("S1.1")!,
    hot: XY = [sw.x, sw.y];
  const l = g.sites.find((s) => s.p.id === "L1")!;
  const sites: XY[] = [center, hot, [l.x, l.y]];
  return {
    b,
    g,
    name,
    poly,
    sites,
    warning:
      status.missing.length || status.issues.length
        ? "Placement preview only. The PCB has " +
          status.missing.length +
          " open links and " +
          status.issues.length +
          " layout flags."
        : "",
  };
}
export type Fixture = ReturnType<typeof fixture>;
export const wide = fixture(complete(example("Shrink the loop")), "Wide loop");
export const tight = fixture(complete(move(example("Finish the board"), "C2", { x: 28, y: 23, rot: 1 })), "Tight loop");
export function readPCB(data: string) {
  const doc = JSON.parse(data);
  if (doc?.format !== "pcb-design-lab") throw Error("Select a .pcb.json layout saved from PCB Design Lab.");
  return fixture(openBoard(data), "Your PCB");
}
