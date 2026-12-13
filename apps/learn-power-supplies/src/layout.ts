import type { Setup } from "./assembly";

export type Point = [number, number];
type Kind =
  | "terminal"
  | "probe"
  | "fuse"
  | "bridge"
  | "diode"
  | "can"
  | "resistor"
  | "ceramic"
  | "load"
  | "controller"
  | "switch"
  | "transformer"
  | "optical"
  | "sensor"
  | "choke"
  | "coupled"
  | "disc"
  | "scr"
  | "usb";
export type Footprint = { ref: string; group: string; kind: Kind; x: number; z: number; pins: Point[]; value: string };
export type Track = { a: string; b: string; net: string; back: boolean; path: Point[] };

// Each package defines its lead positions once. A copper run starts and ends
// at a named terminal, including the traces on the separate DC examples.
export function layout(s: Setup) {
  const parts: Footprint[] = [],
    tracks: Track[] = [];
  const contacts = new Map<string, Point>();
  function place(ref: string, group: string, kind: Kind, x: number, z: number, offsets: Point[], value = ref) {
    const pins = offsets.map(([dx, dz], i): Point => {
      const p: Point = [x + dx, z + dz];
      contacts.set(ref + "." + (i + 1), p);
      return p;
    });
    parts.push({ ref, group, kind, x, z, pins, value });
  }
  function wire(net: string, a: string, b: string, ...bends: Point[]) {
    const start = contacts.get(a),
      end = contacts.get(b);
    if (!start || !end) throw Error("Missing terminal on " + a + " → " + b);
    const back = ["N", "N_FILTERED", "GND", "PRIMARY", "RETURN"].includes(net);
    tracks.push({ net, a, b, back, path: [start, ...bends, end] });
  }
  const across = (pitch: number): Point[] => [
    [-pitch, 0],
    [pitch, 0],
  ];
  const vertical = (pitch: number): Point[] => [
    [0, -pitch],
    [0, pitch],
  ];
  const trio: Point[] = [
    [-3.5, 0],
    [0, 0],
    [3.5, 0],
  ];
  const choke: Point[] = [
    [-7, 8],
    [7, 8],
  ];
  const controller: Point[] = [
    [-6, -3],
    [-6, 3],
    [6, -3],
    [6, 3],
  ];
  const port: Point[] = [
    [4, -4.5],
    [4, 4.5],
  ];
  const sensor: Point[] = [
    [-5, -2.5],
    [-5, 2.5],
    [5, 0],
  ];
  if (s.dc) {
    const buck = s.dc === "buck";
    place("J1", "inlet", "terminal", -52, 0, port);
    place("C1", "smooth", "can", -35, -6, vertical(4), "IN");
    place("U1", "switch", "controller", -31, 14, controller, "PWM");
    place("R1", "switch", "resistor", -18, 17, across(2.5));
    place("Q1", "switch", "switch", buck ? -15 : 13, -6, trio, "Si");
    place("L1", "inductor", "choke", buck ? 12 : -16, -6, choke);
    place("D1", "diode", "diode", 0, 9, across(7));
    place("C2", "capacitor", "can", 32, -5, vertical(4), "OUT");
    place("J2", "out", "terminal", 52, 0, [
      [-4, -4.5],
      [-4, 4.5],
    ]);
    place("R2", "load", "load", 28, 15, across(9), "LOAD");
    wire("VIN", "J1.1", "C1.1", [-43, -4.5], [-37.5, -10]);
    wire("GND", "C1.2", "J1.2", [-41, -2], [-47.5, 4.5]);
    wire("VIN", "C1.1", "U1.1", [-46, -10], [-49.5, -6.5], [-52, -6.5], [-52, 8], [-49, 11]);
    wire("GND", "J1.2", "U1.2", [-48, 11], [-42, 17]);
    wire("GND", "U1.2", "R1.2", [-32, 22], [-20.5, 22]);
    wire("SET", "U1.4", "R1.1");
    wire(
      "GATE",
      "U1.3",
      "Q1.1",
      ...(buck
        ? ([
            [-22, 8],
            [-22, -2.5],
          ] as Point[])
        : ([
            [-22, 14],
            [6, 14],
            [11, 9],
            [11, -2],
            [9.5, -3.5],
          ] as Point[])),
    );
    if (buck) {
      wire("VIN", "C1.1", "Q1.2", [-19, -10]);
      wire("SW", "Q1.3", "L1.1", [-3, -6]);
      wire("SW", "D1.2", "L1.1", [7, 4]);
      wire("GND", "D1.1", "U1.2", [-7, 21], [-12, 24], [-30, 24]);
      wire("VOUT", "L1.2", "C2.1", [24, 2], [28, -2], [28, -5]);
    } else {
      wire("VIN", "C1.1", "L1.1", [-27, -10], [-23, -6]);
      wire("SW", "L1.2", "D1.1", [-7, 4]);
      wire("SW", "L1.2", "Q1.2", [-1, -10], [10, -10], [13, -7]);
      wire("GND", "Q1.3", "C2.2", [21, -1]);
      wire("VOUT", "D1.2", "C2.1", [15, 9], [23, 1], [23, -5], [27, -9]);
    }
    wire("VOUT", "C2.1", "J2.1", [40, -9], [44.5, -4.5]);
    wire("VOUT", "J2.1", "R2.2", [42, -4.5], [37, 0.5]);
    wire("GND", "J2.2", "C2.2", [40, 4.5], [34.5, -1]);
    wire("GND", "C2.2", "R2.1", [26, 5], [26, 8]);
    wire("GND", "R2.1", "U1.2", [11, 23], [-31, 23]);
    return { parts, tracks, contacts };
  }

  place("J1", "inlet", "terminal", -73, 0, port);
  if (s.fuse) place("F1", "fuse", "fuse", -56, -18, across(10));
  const line = s.fuse ? "F1.2" : "J1.1",
    live = s.fuse ? "FUSED" : "LINE";
  if (s.fuse) wire("LINE", "J1.1", "F1.1", [-66, -7.5]);
  if (!s.bridge) {
    // The dummy load is across the AC test sockets for the first two lessons.
    place("TP1", "sockets", "probe", -40, 0, vertical(5), "AC");
    wire(
      live,
      line,
      "TP1.1",
      ...(s.fuse
        ? ([[-40, -12]] as Point[])
        : ([
            [-59, -4.5],
            [-58.5, -5],
          ] as Point[])),
    );
    wire("N", "J1.2", "TP1.2", [-57, 4.5], [-56.5, 5]);
    place("RT", "meter", "load", -23, 0, vertical(9), s.dummy);
    wire(live, "TP1.1", "RT.1", [-27, -5]);
    wire("N", "RT.2", "TP1.2", [-27, 5]);
    return { parts, tracks, contacts };
  }
  if (s.half) place("D1", "rectify", "diode", -45, -4, across(7));
  else
    place("BR1", "rectify", "bridge", -45, 0, [
      [-7.8, -4],
      [-7.8, 4],
      [7.8, -4],
      [7.8, 4],
    ]);
  const hi = s.half ? "D1.2" : "BR1.3",
    lo = s.half ? "J1.2" : "BR1.4";
  const ret = s.half ? "N" : "PRIMARY";
  if (s.cmc) {
    // L and N each run through an independent winding on the same core.
    place(
      "L2",
      "cmc",
      "coupled",
      -59,
      17,
      [
        [-6, -6],
        [6, -6],
        [-6, 6],
        [6, 6],
      ],
      s.cmInductance + " mH",
    );
    if (s.fuse) wire(live, line, "L2.1", [-54, -18], [-60, -12], [-60, 6]);
    else wire(live, line, "L2.1", [-60, -4.5], [-60, 6]);
    wire("L_FILTERED", "L2.2", "BR1.1", [-56, 8], [-56, -0.8]);
    wire("N", "J1.2", "L2.3", [-69, 19]);
    wire("N_FILTERED", "L2.4", "BR1.2", [-49, 19], [-49, 7.8]);
  } else {
    wire(
      live,
      line,
      s.half ? "D1.1" : "BR1.1",
      ...(s.fuse
        ? ([
            [-46, -10],
            [-52, -4],
          ] as Point[])
        : ([
            [-60, -4.5],
            [-59.5, -4],
          ] as Point[])),
    );
    if (!s.half) wire("N", "J1.2", "BR1.2", [-60, 4.5], [-59.5, 4]);
  }
  if (s.reservoir) {
    place("C1", "smooth", "can", -26, -6, vertical(5), s.bulk + " µF");
    wire("BUS", hi, "C1.1", [-34, -4], [-27, -11]);
    wire(ret, lo, "C1.2", [-31, 4]);
  }
  if (!s.switching) {
    place("RT", "meter", "load", -15, 14, across(9), s.dummy);
    wire("BUS", s.reservoir ? "C1.1" : hi, "RT.2", [-16, -11], [-8, -3], [-8, 12]);
    wire(ret, s.reservoir ? "C1.2" : lo, "RT.1", [-26, 9], [-24, 11]);
    return { parts, tracks, contacts };
  }

  place("U1", "frequency", "controller", -30, 15, controller, "PWM");
  place("R1", "frequency", "resistor", -43, 12, across(2.5));
  place("R2", "frequency", "resistor", -22, 22, across(2.5));
  place("Q1", "gan", "switch", -13, 13, trio, s.gan ? "GaN" : "Si");
  wire("BUS", hi, "R1.1", [-33.5, -0.3], [-33.5, 5], [-36.5, 8], [-43, 8], [-45.5, 10.5]);
  wire("START", "R1.2", "U1.1");
  wire(ret, "C1.2", "U1.2", [-30, 3], [-30, 12]);
  wire("GATE", "U1.3", "Q1.1", [-21, 12], [-20, 13]);
  wire("SENSE", "U1.4", "R2.1", [-24, 20]);
  wire(ret, "R2.2", "Q1.3", [-13, 22], [-13, 16.5]);
  wire(ret, "U1.2", "R2.2", [-36, 23], [-33, 26], [-23.5, 26]);
  if (!s.transformer) {
    place("RT", "meter", "load", -10, -5, vertical(9), s.dummy);
    wire("BUS", "C1.1", "RT.1", [-19, -11], [-16, -14]);
    wire("DRAIN", "RT.2", "Q1.2", [-10, 7], [-13, 10]);
    return { parts, tracks, contacts };
  }
  place(
    "T1",
    "flyback",
    "transformer",
    0,
    -4,
    [
      [-11, -7],
      [-11, 9],
      [11, -7],
      [11, 9],
    ],
    s.turns + " : 1",
  );
  wire("BUS", "C1.1", "T1.1");
  wire("DRAIN", "T1.2", "Q1.2", [-11, 8], [-13, 10]);
  place("D5", "diode", "diode", 26, -13, across(7));
  wire("SEC", "T1.3", "D5.1", [17, -11]);
  place("C4", "reservoir", "can", 30, 1, vertical(3.8), "10 µF");
  const raw = s.pi ? "RAW" : "OUT";
  wire(raw, "D5.2", "C4.1", [33, -5.8]);
  wire("RETURN", "T1.4", "C4.2", [22, 5], [22.2, 4.8]);
  if (s.snubber) {
    place("R3", "snubber", "resistor", 22, -22, across(2.5));
    place("C3", "snubber", "ceramic", 30, -22, across(2.5));
    wire("SEC", "D5.1", "R3.1", [19, -21.5]);
    wire("RC", "R3.2", "C3.1");
    wire(raw, "C3.2", "D5.2", [33, -21.5]);
  }
  if (s.cy) {
    place("CY", "y-cap", "disc", 0, -23, across(7), "Y");
    wire(ret, "C1.2", "CY.1", [-17, -10], [-17, -19], [-13, -23]);
    wire("RETURN", "CY.2", "T1.4", [7, 1]);
  }
  if (!s.usb) {
    place("RT", "meter", "load", 53, 1, across(9), s.dummy);
    wire("OUT", "C4.1", "RT.2", [53.2, -2.8]);
    wire("RETURN", "C4.2", "RT.1", [40.2, 4.8]);
    return { parts, tracks, contacts };
  }
  place(
    "J2",
    "out",
    "usb",
    74,
    0,
    [
      [-8, -4],
      [-8, 4],
    ],
    "USB",
  );
  if (s.pi) {
    place("L1", "pi", "choke", 46, -11, choke, s.choke + " µH");
    place("C2", "pi", "can", 60, -12, vertical(3.2), s.outputCap + " µF");
    wire("RAW", "C4.1", "L1.1", [36, -2.8], [36.2, -3]);
    wire("OUT", "L1.2", "C2.1", [53, -8.2]);
    wire("OUT", "L1.2", "J2.1", [58, -3], [59, -4]);
    wire("RETURN", "C2.2", "J2.2", [63, -5.8], [63, 1]);
  } else wire("OUT", "C4.1", "J2.1", [37, -2.8], [38.2, -4]);
  wire("RETURN", "J2.2", "C4.2", [61, 4], [60.2, 4.8]);
  if (s.loop) {
    place(
      "U2",
      "regulate",
      "optical",
      0,
      20,
      [
        [-8, -3],
        [-8, 3],
        [8, -3],
        [8, 3],
      ],
      "OPTO",
    );
    place("U3", "regulate", "sensor", 20, 17, sensor, "FB");
    place("R4", "regulate", "resistor", 32, 14, across(2.5));
    place("R5", "regulate", "resistor", 32, 21, across(2.5));
    wire("SENSE", "U1.4", "U2.1", [-17, 18], [-16, 17]);
    wire(ret, "Q1.3", "U2.2", [-13, 16.5], [-13, 20], [-10, 23]);
    if (s.pi) wire("OUT", "L1.2", "R4.2", [45, -3], [34.5, 7.5]);
    else wire("OUT", "C4.1", "R4.2", [34.5, 1.7]);
    wire("DIV", "R4.1", "R5.1");
    wire("DIV", "R4.1", "U3.3", [28, 14]);
    wire("RETURN", "R5.2", "U3.2", [34.5, 24.5], [25, 24.5], [20, 19.5]);
    wire("LED", "U3.1", "U2.3", [11.5, 14.5], [9, 17]);
    wire("RETURN", "U3.2", "U2.4", [11.5, 23]);
    wire("RETURN", "T1.4", "U3.2", [11, 7], [18, 7], [20, 9], [20, 17], [17.5, 19.5]);
  }
  if (s.scr) {
    place("U4", "scr", "sensor", 44, 16, sensor, "OVP");
    place("SCR1", "scr", "scr", 57, 15, trio, "SCR");
    wire("OUT", "J2.1", "SCR1.3", [69, -1], [69, 10], [64, 15]);
    wire("RETURN", "J2.2", "SCR1.2", [60, 10], [57, 10]);
    wire("TRIP", "U4.3", "SCR1.1", [51, 16], [52, 15]);
    wire("OUT", s.pi ? "L1.2" : "J2.1", "U4.1", [52, -3], [39, 10]);
    wire("RETURN", "U4.2", "SCR1.2", [42.5, 22], [51, 22], [57, 16]);
  }
  return { parts, tracks, contacts };
}
