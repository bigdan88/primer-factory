import { starters, starterDesign } from "../../circuit-lab/src/boardExamples.ts";
import { base } from "./board.ts";
import { complete } from "./routing.ts";
import { reshape, type Frame } from "./reshape.ts";

const profiles: Record<string, Frame> = {
  supply: { width: 86, height: 56, outline: { kind: "rounded", radius: 9 } },
  mosfet: { width: 94, height: 64, outline: { kind: "l", side: 0, notchW: 22.5, notchH: 15.5 } },
  led: { width: 65, height: 65, outline: { kind: "circle", drill: 3.2 } },
  opamp: {
    width: 80.5,
    height: 64,
    outline: {
      kind: "u",
      side: 0,
      notchW: 19,
      notchH: 12,
      windows: [{ x: 40.25, y: 34, w: 15, h: 4, r: 2 }],
    },
  },
};
export const routedExamples = starters.map((starter) => {
  const panel = profiles[starter.id];
  return {
    id: starter.id,
    name: starter.name,
    kind: panel.outline.kind,
    make() {
      const plan = reshape(base(starterDesign(starter)), panel);
      if (plan.blocked) throw Error(plan.blocked);
      return complete(plan.next);
    },
  };
});
