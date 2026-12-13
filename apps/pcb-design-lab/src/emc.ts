import { type Board, geometry } from "./board.ts";
import { saveBoard } from "./files.ts";

export function isBuck(b: Board, g = geometry(b)) {
  const kinds: Record<string, string> = { S1: "pwm", C2: "c", D1: "diode", L1: "l", V1: "dc", C1: "c" };
  return (
    Object.entries(kinds).every(([id, k]) => b.design.parts.some((p) => p.id === id && p.k === k)) &&
    [
      ["C2.0", "S1.0", "V1.0"],
      ["C2.1", "D1.0", "V1.1", "C1.1"],
      ["S1.1", "D1.1", "L1.0"],
      ["C1.0", "L1.1"],
    ].every((keys) => keys.every((k) => g.node.get(k) === g.node.get(keys[0]))) &&
    new Set(["C2.0", "C2.1", "S1.1", "L1.1"].map((k) => g.node.get(k))).size === 4
  );
}

export function linkPCB(b: Board) {
  return "../emi-emc-lab/index.html#pcb=" + encodeURIComponent(saveBoard(b));
}
