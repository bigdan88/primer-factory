import { box, cyl, glow, label, line, type Prim } from "@primer/kit";
import {
  board,
  battery,
  BT,
  capacitor,
  load,
  inductor,
  mosfet,
  testPoint,
  transformer,
  ic,
  currents,
  silk,
  type Path,
  type Branch,
} from "./parts";
import type { piResponse } from "./tradeoffs";
import { TONE } from "./boards";

const trace = (...paths: Path[]) => paths;
export const sweep = 5200;
const branch = (id: string, paths: Path[], i: (x: number) => number, ref = 1): Branch => ({
  id,
  period: sweep,
  i,
  ref,
  paths,
  cap: true,
});
const rail: Path = [
    [18, 19],
    [24, 19],
    [24, 14],
  ],
  ret: Path = [
    [98, 48],
    [24, 48],
    [24, 43],
    [18, 43],
  ];
const tag = (x: number, y: number, z: number, name: string, detail: string, dx = 5, dy = -24) =>
  label([x, y, z + BT], name, detail, { dx, dy });
function chip(x: number, y: number, name: string, tone: string, h = 5) {
  return box(x - 6, y - 3, BT, 12, 6, h, tone, {
    key: name,
    title: name,
    top: [{ kind: "text", at: [x, y], text: name, color: "#ffffff", font: "mono", size: 2.1 }],
  });
}
export function fusePart(x: number, y: number, open = false): Prim[] {
  return [
    box(x - 14, y - 4, BT, 28, 8, 2, "#414657"),
    box(x - 10, y - 3, BT + 2, 20, 6, 5, "#b9dfdb", { opacity: 0.55 }),
    ...[-12, 8].map((dx) => box(x + dx, y - 3, BT + 2, 4, 6, 5, "#c1cad1")),
    ...[-1, 1].map((dir) =>
      line(
        [
          [x + dir * 9, y, BT + 7.1],
          [x + dir * 5, y + 1, BT + 7.1],
          [x + dir * (open ? 2 : 0), y, BT + 7.1],
        ],
        open ? "#b23a2a" : "#cc682f",
        { width: 1.1 },
      ),
    ),
  ];
}
export function fuseBoard(t: number, running: boolean, amps: number, actual: (x: number) => number, opened: boolean) {
  const paths = trace(
    rail,
    [
      [24, 14],
      [36, 14],
    ],
    [
      [64, 14],
      [98, 14],
      [98, 48],
    ],
    ret,
  );
  const flow = currents([branch("f", paths, actual, amps)], t, running);
  const now = running ? actual((t / sweep) % 1) : 0;
  return [
    ...board(0, 0, 112, 62, {
      traces: paths,
      hot: flow.hot,
      text: [silk([9, 6], "PULSE TEST"), silk([50, 24], "F1"), silk([81, 56], "CURRENT LIMIT STUDY", 2)],
    }),
    ...battery(4, 16, "DC"),
    ...fusePart(50, 14, opened),
    ...load(98, 31, "LOAD", now / amps),
    ...testPoint([29, 14], "I1", "Demanded pulse", TONE.amber),
    ...testPoint([79, 14], "I2", "Delivered current", TONE.green, running ? now + " A" : undefined),
    tag(50, 14, 7, opened ? "Fuse open" : "Fuse link", opened ? "Path interrupted" : "Heats as current flows", 0, 27),
    tag(98, 31, 7, "Pulsed load", "Fixed current demand", 12, 16),
    ...flow.prims,
  ];
}
export function rcParts(x: number, y: number): Prim[] {
  return [chip(x, y, "Rsn", "#885539"), chip(x, y + 14, "Csn", "#32689b")];
}
export function snubberBoard(t: number, running: boolean, on: boolean, resistor: (x: number) => number, peak: number) {
  const taps = trace(
    [
      [67, 14],
      [67, 22],
    ],
    [
      [67, 28],
      [67, 36],
    ],
    [
      [67, 42],
      [67, 48],
    ],
  );
  const paths = trace(
    rail,
    [
      [24, 14],
      [94, 14],
      [94, 48],
    ],
    ret,
    [
      [43, 14],
      [43, 48],
    ],
  );
  const flow = currents([branch("rc", taps, resistor)], t, running && on);
  const phase = (t / sweep) % 1;
  return [
    ...board(0, 0, 112, 62, {
      traces: on ? paths.concat(taps) : paths,
      hot: flow.hot,
      cold: flow.cold,
      text: [silk([9, 6], "SWITCH NODE"), silk([68, 56], "R–C BRANCH", 2)],
    }),
    ...battery(4, 16, "24 V"),
    ...mosfet(43, 29, running && phase < 0.08 ? 1 : 0),
    ...inductor(30, 14, running ? Math.exp(-phase * 8) : 0),
    ...capacitor(94, 31, 5, 10, "Cp"),
    ...(on ? rcParts(67, 25) : []),
    tag(30, 14, 6, "Loop L", "20 nH stray inductance", -10, -34),
    tag(43, 29, 15, "Switch", "Turn-off excites the loop", -18, 12),
    tag(67, 32, 5, on ? "Series RC" : "RC removed", on ? "Resistor dissipates energy" : "Compare the peaks", 4, 22),
    tag(94, 31, 11, "Node C", "200 pF parasitic", 14, 16),
    ...testPoint([61, 14], "TP1", "Peak switch voltage", TONE.green, peak.toFixed(1) + " V"),
    ...flow.prims,
  ];
}
export function filterBoard(t: number, running: boolean, l: number, c: number, signal: ReturnType<typeof piResponse>) {
  const top: Path = [
      [24, 14],
      [98, 14],
    ],
    end: Path = [
      [98, 14],
      [98, 48],
    ];
  const paths = trace(
    rail,
    top,
    end,
    ret,
    [
      [34, 14],
      [34, 48],
    ],
    [
      [76, 14],
      [76, 48],
    ],
  );
  const flow = currents(
    [
      branch(
        "src",
        trace(
          rail,
          [
            [24, 14],
            [34, 14],
          ],
          [
            [34, 48],
            [24, 48],
            [24, 43],
            [18, 43],
          ],
        ),
        signal.source,
        100,
      ),
      branch("c1", trace(paths[4]), signal.c1, 100),
      branch(
        "lc",
        trace(
          [
            [34, 14],
            [76, 14],
          ],
          [
            [76, 48],
            [34, 48],
          ],
        ),
        signal.through,
        50,
      ),
      branch("c2", trace(paths[5]), signal.c2, 50),
      branch(
        "rl",
        trace([
          [76, 14],
          [98, 14],
          [98, 48],
          [76, 48],
        ]),
        signal.resistor,
        10,
      ),
    ],
    t,
    running,
  );
  return [
    ...board(0, 0, 112, 62, {
      traces: paths,
      hot: flow.hot,
      cold: flow.cold,
      text: [silk([9, 6], "RIPPLE TEST"), silk([56, 55], "C1   /   L1   /   C2")],
    }),
    ...battery(4, 16, "DC+AC"),
    ...capacitor(34, 31, 5.7, 14, "10µ", 0.5, "Cin"),
    ...inductor(55, 14, running ? Math.min(1, Math.abs(signal.through((t / sweep) % 1)) / 50) : 0),
    ...capacitor(76, 31, 6, 15, c + "µ", 0.5, "Cout"),
    ...load(98, 31, "10Ω"),
    ...flow.prims,
    tag(34, 31, 14, "C1", "10 µF input bypass", -8, 26),
    tag(55, 14, 6, "L1", l + " µH series choke"),
    tag(76, 31, 15, "C2", c + " µF output bypass", 10, 20),
    ...testPoint([40, 14], "TP1", "Before choke", TONE.amber),
    ...testPoint([87, 14], "TP2", "After choke", TONE.green),
  ];
}
export function yPart(x: number, y: number): Prim[] {
  return [
    chip(x, y, "CY", "#226baf", 10),
    ...[-1, 1].map((side) => box(x + side * 6 - 1, y - 1, BT, 2, 2, 4, "#b8c3d0")),
  ];
}
export function yBoard(t: number, running: boolean, c: number, fraction: number) {
  const paths = trace(
    [
      [10, 14],
      [47, 14],
    ],
    [
      [47, 29],
      [28, 29],
      [28, 50],
    ],
    [
      [65, 14],
      [98, 14],
      [98, 50],
      [80, 50],
      [80, 29],
      [65, 29],
    ],
  );
  const local = trace(
    [
      [80, 50],
      [63, 50],
    ],
    [
      [49, 50],
      [28, 50],
    ],
  );
  const f = currents([branch("local", local, (x) => fraction * Math.sin(6 * Math.PI * x))], t, running);
  return [
    ...board(0, 0, 112, 64, {
      traces: c ? paths.concat(local) : paths,
      hot: f.hot,
      cold: f.cold,
      slot: 56,
      text: [silk([17, 7], "PRIMARY"), silk([85, 7], "SECONDARY")],
    }),
    ...transformer(56, 21, running ? 0.5 : 0),
    ...mosfet(16, 13, 0.2),
    ...load(98, 32, "LOAD"),
    ...capacitor(80, 33, 5, 12, "Cout"),
    ...(c ? yPart(56, 50) : []),
    ...f.prims,
    tag(56, 21, 18, "Transformer", "Parasitic coupling", -5, -20),
    tag(56, 50, 11, c ? "Y capacitor" : "Open pads", c ? c + " nF return path" : "No local return", 0, 22),
    line(
      [
        [98, 35, 9],
        [111, 35, 9],
        [124, 35, 5],
        [133, 39, 4],
      ],
      "#263847",
      { width: 3, outline: true },
    ),
    glow([119, 35, 7], 12, "#ff8052", running ? (1 - fraction) * Math.abs(Math.sin((6 * Math.PI * t) / sweep)) : 0),
    tag(119, 35, 7, "Output cable", "Residual noise path", 20, 16),
    ...testPoint([37, 50], "IY", "Local return", TONE.green),
    ...testPoint([98, 21], "IC", "Cable current", TONE.coral),
  ];
}
export function ganPart(x: number, y: number): Prim[] {
  return [
    box(x - 6, y - 5, BT, 12, 10, 2.5, "#242c3a", { key: "GaN", top: [silk([x, y], "GaN", 3)] }),
    ...[-1, 1].flatMap((dir) => [-3, 0, 3].map((d) => box(x + dir * 6 - 1, y + d - 1, BT, 2, 2, 1, "#d3b268"))),
  ];
}
export function lossBoard(gan: boolean, t: number, running: boolean, watts: number) {
  const paths = trace(
    rail,
    [
      [24, 14],
      [98, 14],
      [98, 48],
    ],
    ret,
    [
      [36, 34],
      [48, 34],
      [48, 20],
    ],
  );
  const f = currents([branch("on", paths.slice(0, 3), (x) => (x >= 4 / 24 ? 1 : 0))], t, running);
  return [
    ...board(0, 0, 112, 62, {
      traces: paths,
      hot: f.hot,
      text: [silk([9, 6], "HARD SWITCHING"), silk([50, 55], "DEVICE COMPARISON", 2)],
    }),
    ...battery(4, 16, "48 V"),
    ...ic(36, 35, "DRV", 0.4),
    ...(gan ? ganPart(48, 14) : mosfet(48, 12, 0, "Si")),
    ...inductor(72, 14),
    ...load(98, 31, "LOAD"),
    ...f.prims,
    glow([48, 14, gan ? 5 : 16], 17, "#ff713b", Math.min(1, watts / 6)),
    tag(48, 14, gan ? 3 : 16, gan ? "GaN FET" : "Si MOSFET", watts.toFixed(2) + " W modeled loss"),
    tag(36, 35, 3, "Gate driver", gan ? "5 V example" : "10 V example", -6, 21),
    tag(72, 14, 6, "Inductive load", "Current held during edge"),
    ...testPoint([60, 14], "TP1", "Switch node", TONE.coral),
  ];
}
