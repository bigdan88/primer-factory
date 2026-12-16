import type { Board } from "./board.ts";
import { boardThickness } from "./outline.ts";

// Keep the outer layer indices of saved two-layer projects stable.
export type Layer = 0 | 1 | 2 | 3;
export const layerNames = ["Top", "Bottom", "Inner 1", "Inner 2"] as const;
export const colors = ["#ff9368", "#64b9ff", "#62dfb0", "#d6a0ff"];
export const stack = (b: Pick<Board, "layers">): Layer[] => (b.layers === 4 ? [0, 2, 3, 1] : [0, 1]);
export const opposite = (l: Layer): Layer => ([1, 0, 3, 2] as const)[l];
export const trackNames = (b: Board) => stack(b).map((i) => layerNames[i]);
export const altiumLayers = [1, 32, 2, 3];
export const kicadLayers = ["F.Cu", "B.Cu", "In1.Cu", "In2.Cu"];
// Symmetric educational stack. Outer dielectrics are nominal prepreg,
// with a thicker core. Foil and nominal thickness are set by the user.
export function dielectrics(b: Board) {
  const available = boardThickness(b) - (stack(b).length * b.foil) / 1000;
  const outer = Math.round(available * 0.15 * 1e5) / 1e5;
  return b.layers === 4 ? [outer, available - 2 * outer, outer] : [available];
}
