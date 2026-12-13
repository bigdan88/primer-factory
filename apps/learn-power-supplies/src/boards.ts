/**
 * The two boards the lessons are built on, laid out like their schematics.
 *
 *  - The DC board (buck, boost): a battery on the left, the positive rail
 *    along the top (y = 14), the return along the bottom (y = 48), the output
 *    capacitor and the load on the right. Parts that change place between the
 *    buck and the boost carry keys, so they glide to their new spots.
 *  - The charger board (rectifier → flyback → USB): mains comes in on the
 *    left; the high-voltage rail runs along y = 12, its return along y = 52.
 *    The transformer straddles an isolation slot at x = 86; everything right
 *    of it is the safe, low-voltage side.
 *
 * Current is drawn per branch (see `currents` in parts.ts): every branch flows
 * at once, each at the rate the circuit model gives it.
 */
import { arcWire, label, SCOPE_COLORS, type Prim } from "@primer/kit";
import {
  acInlet, battery, board, BT, C, capacitor, currents, diode, ic, inductor, leads, load, mosfet, opto,
  reference, silk, testPoint, transformer, usbAndPhone, type Branch, type Path, type XY,
} from "./parts";
import { at, SLOW, type Converter, type Flyback, type FrontEnd } from "./circuits";

export const TONE = SCOPE_COLORS;
const pos = (t: number, period: number) => (((t / period) % 1) + 1) % 1;

/* ================================================================ *
 *  DC board                                                          *
 * ================================================================ */

const TOP = 14, BOT = 48, XC = 82, XR = 100;
const batPlus: Path = [[18, 19], [24, 19], [24, TOP]];
const batMinusRev: Path = [[24, BOT], [24, 43], [18, 43]];

export interface DcState {
  topology: "buck" | "boost";
  c: Converter;
  t: number;
  running: boolean;
  vin: string;
  cap: string;
  ohms: string;
  khz?: number;
  onLoad?: () => void;
}

/** Live values at the DC board's test points, at phase p (undefined: not running). */
export function dcReadings(c: Converter, p: number | undefined) {
  if (p === undefined) return { sw: undefined, il: undefined, vout: `${c.vout.toFixed(2)} V` };
  return { sw: `${c.vsw(p).toFixed(1)} V`, il: `${c.il(p).toFixed(2)} A`, vout: `${c.vout.toFixed(2)} V` };
}

export function dcBoard(s: DcState): Prim[] {
  const { c } = s;
  const buck = s.topology === "buck";
  const p = s.running ? pos(s.t, SLOW) : undefined;
  const phase = p === undefined ? null : c.phase(p);
  // node positions
  const swX = buck ? 48 : 50;
  const qAt: XY = buck ? [36, TOP - 2] : [swX, 30];
  const lAt: XY = buck ? [64, TOP] : [36, TOP];
  const dA: XY = buck ? [48, BOT] : [52, TOP];
  const dB: XY = buck ? [48, TOP] : [74, TOP];

  const traces: Path[] = [batPlus, batMinusRev, [[XC, TOP], [XC, BOT]], [[XR, TOP], [XR, BOT]], [[24, BOT], [XR, BOT]], ...leads(dA, dB)];
  if (buck) traces.push([[24, TOP], [31, TOP]], [[41, TOP], [XR, TOP]]);
  else traces.push([[24, TOP], [52, TOP]], [[74, TOP], [XR, TOP]], [[swX, TOP], [swX, 25]], [[swX, 36], [swX, BOT]]);

  // every branch and its current over one switching period
  const ref = Math.max(c.ipk, c.iout, 1e-6);
  const on = (q: number) => (c.phase(q) === "on" ? c.il(q) : 0);
  const off = (q: number) => (c.phase(q) === "off" ? c.il(q) : 0);
  const br = (id: string, paths: Path[], i: (q: number) => number, cap = false): Branch => ({ id, paths, i, period: SLOW, ref, cap });
  const loadLoop: Path = [[XC, TOP], [XR, TOP], [XR, BOT], [XC, BOT]];
  const branches: Branch[] = buck
    ? [
        br("in", [[...batPlus, [swX, TOP]], [[swX, BOT], ...batMinusRev]], on),
        br("d", [[[swX, BOT], [swX, TOP]]], off),
        br("l", [[[swX, TOP], [XC, TOP]]], c.il),
        br("c", [[[XC, TOP], [XC, BOT]]], (q) => c.il(q) - c.iout, true),
        br("r", [loadLoop], () => c.iout),
        br("ret", [[[XC, BOT], [swX, BOT]]], c.il),
      ]
    : [
        br("in", [[...batPlus, [swX, TOP]], [[swX, BOT], ...batMinusRev]], c.il),
        br("q", [[[swX, TOP], [swX, BOT]]], on),
        br("d", [[[swX, TOP], [XC, TOP]]], off),
        br("c", [[[XC, TOP], [XC, BOT]]], (q) => off(q) - c.iout, true),
        br("r", [loadLoop], () => c.iout),
        br("ret", [[[XC, BOT], [swX, BOT]]], off),
      ];
  const f = currents(branches, s.t, s.running);
  const e = p === undefined ? 0 : c.il(p) / ref;
  const rd = dcReadings(c, p);

  const prims: Prim[] = [
    ...board(0, 0, 112, 62, {
      traces, hot: f.hot, cold: f.cold,
      text: [silk([8, 6], buck ? "BUCK · STEP DOWN" : "BOOST · STEP UP", 2.6), silk([90, 57], (s.khz ?? 100)+" kHz", 2)],
    }),
    ...battery(4, 16, s.vin),
    ...mosfet(qAt[0], qAt[1], phase === "on" ? 1 : 0, "Q1"),
    ...inductor(lAt[0], lAt[1], phase ? 0.2 + 0.8 * e * e : 0),
    ...diode(dA, dB, phase === "off" ? 1 : 0, { key: "D" }),
    ...capacitor(XC, 31, 6, 13, s.cap, s.running ? 0.8 : 0, "Cout"),
    ...load(XR, 31, s.ohms, s.running ? 1 : 0),
    ...f.prims,
    ...testPoint([swX + 5, TOP + 5], "TP1", "Switch node voltage", TONE.coral, rd.sw, 12, 16),
    ...testPoint(buck ? [56, TOP] : [30, TOP], "I1", "Inductor current (current probe)", TONE.amber, rd.il, -8, -26),
    ...testPoint([XC + 9, TOP], "TP2", "Output voltage", TONE.green, rd.vout, 10, -20),
  ];
  for (const q of prims) if (q.type === "box" && q.key === "R" && s.onLoad) q.onClick = s.onLoad;

  prims.push(
    label([qAt[0], qAt[1] + 2, BT + 9], "Switch (Q1)", phase === "on" ? "ON: connects the input." : "Switches at "+(s.khz??100)+" kHz.", { dx: -10, dy: -26 }),
    label([lAt[0], lAt[1], BT + 5], "Inductor", buck ? "Smooths the chopped voltage\ninto a steady current." : "Charges while the switch is\non, kicks when it lets go.", { dx: 8, dy: -34 }),
    label([dA[0] + (dB[0] - dA[0]) / 2, dA[1] + (dB[1] - dA[1]) / 2, BT + 3], "Diode", phase === "off" ? "Conducting: the inductor's\ncurrent has to go somewhere." : "Blocking right now.", { dx: buck ? -20 : 4, dy: buck ? 18 : -24 }),
    label([XC, 31, BT + 13], "Output capacitor", "Absorbs the ripple: charges\nwhen I1 > Iout, discharges\nwhen it is below.", { dx: 6, dy: -26 }),
    label([XR, 31, BT + 7], "Load", `${c.vout.toFixed(2)} V, ${c.iout.toFixed(2)} A`, { dx: 14, dy: 10 }),
    label([11, 31, BT + 10], "Input", `${s.vin} DC`, { dx: -14, dy: 20 }),
  );
  return prims;
}

/* ================================================================ *
 *  Charger board                                                     *
 * ================================================================ */

export const HV = 12, HR = 52; // high-voltage rail and its return
const L_IN: XY = [2, 27], N_IN: XY = [2, 37];
const XA = 16, XB = 28;
export const D1: [XY, XY] = [[XA, 27], [XA, HV]];
export const D3: [XY, XY] = [[XA, HR], [XA, 27]];
export const D2: [XY, XY] = [[XB, 37], [XB, HV]];
export const D4: [XY, XY] = [[XB, HR], [XB, 37]];
const XBULK = 44, XRL = 60, XQ = 66, XT = 86, XSEC = 96, VO = 14, VR = 50, XC2 = 122;

/** Test points on the charger board: where they sit and what they measure. */
export const CTP = {
  I1: { at: [7, 27] as XY, what: "Mains current (current probe)", tone: TONE.amber, dx: -8, dy: -24 },
  TP1: { at: [11, 27] as XY, what: "Mains voltage, live to neutral", tone: TONE.coral, dx: 8, dy: -30 },
  TP2: { at: [52, HV] as XY, what: "Bulk (rectified DC) voltage", tone: TONE.green, dx: 8, dy: -24 },
  I2: { at: [XBULK, 46] as XY, what: "Capacitor current: + charging, − discharging", tone: TONE.cyan, dx: 10, dy: 18 },
  TP3: { at: [72, 40] as XY, what: "Q1 drain voltage", tone: TONE.coral, dx: -10, dy: 26 },
  I3: { at: [76, 18] as XY, what: "Primary current (current probe)", tone: TONE.amber, dx: -14, dy: -22 },
  I4: { at: [XSEC, 19] as XY, what: "Secondary current (current probe)", tone: TONE.violet, dx: 10, dy: -26 },
  TP4: { at: [128, VO] as XY, what: "Output voltage", tone: TONE.green, dx: 8, dy: -22 },
  I5: { at: [134, 21] as XY, what: "Load current (current probe)", tone: TONE.amber, dx: 12, dy: 6 },
};
export type ChargerTP = keyof typeof CTP;

export interface ChargerState {
  /** which parts are present */
  bridge: boolean; // false: one diode (half-wave)
  bulk: boolean;
  testLoad: boolean; // a resistor standing in for the rest of the supply
  flyback: boolean;
  feedback: boolean;
  /** models: the mains side (two cycles per array) and the switching side */
  fe: FrontEnd;
  fly?: Flyback;
  /** output current override (lesson 7's stepping load) */
  iout?: number;
  t: number;
  running: boolean;
  /** test points to show, with their live readings */
  tps: Partial<Record<ChargerTP, string | undefined>>;
  optoLight?: number;
  capText: string;
  loadText: string;
  onBulk?: () => void;
  onLoad?: () => void;
  onBridge?: () => void;
}

/** Mains-side readings at time t: index into the two-cycle arrays. */
export function mainsAt(fe: FrontEnd, t: number) {
  const x = pos(t, 2 * SLOW);
  const vin = at(fe.vin, x), vout = at(fe.vout, x), iin = at(fe.iin, x);
  return { x, vin, vout, iin, iload: vout / fe.r, icap: Math.abs(iin) - vout / fe.r };
}

export function chargerBoard(s: ChargerState): Prim[] {
  const { fe, fly } = s;
  const end = s.flyback ? 76 : XRL;
  const traces: Path[] = [
    [L_IN, [XA, 27]],
    ...leads(...D1),
    ...(s.bridge ? [...leads(...D2), ...leads(...D3), ...leads(...D4)] : [[[XB, 37], [XB, HR]] as Path]),
    [[XA, HV], [end, HV]],
    [[s.bridge ? XA : XB, HR], [s.flyback ? XQ : end, HR]],
  ];
  if (s.bulk) traces.push([[XBULK, HV], [XBULK, HR]]);
  if (s.testLoad) traces.push([[XRL, HV], [XRL, HR]]);
  if (s.flyback) {
    traces.push(
      [[76, HV], [76, 24], [78, 24]], [[78, 40], [XQ, 40], [XQ, 37]], [[XQ, 51], [XQ, HR]],
      [[60, 44], [62, 44]],
      [[94, 24], [XSEC, 24], [XSEC, VO], [100, VO]], ...leads([100, VO], [114, VO]), [[114, VO], [134, VO], [134, 28]],
      [[94, 40], [XSEC, 40], [XSEC, VR], [134, VR], [134, 36]],
      [[XC2, VO], [XC2, VR]],
    );
  }
  if (s.feedback) traces.push([[90, 58], [109.6, 58]], [[82, 58], [56, 58], [56, 47]], [[114.4, 58], [118, 58], [118, VR]]);

  /* ---- branches ---- */
  const M = 2 * SLOW; // the mains arrays hold two cycles
  const iinAt = (q: number) => at(fe.iin, q);
  const vAt = (q: number) => at(fe.vout, q);
  const mref = Math.max(fe.ipk, 1e-6);
  const sink = s.testLoad ? XRL : XBULK;
  const mains = (id: string, paths: Path[], i: (q: number) => number, cap = false): Branch => ({ id, paths, i, period: M, ref: mref, cap });
  const branches: Branch[] = [
    // live above neutral: L → D1 → + rail → … → − rail → D4 (or a plain trace) → N
    mains("rp", [[L_IN, [XA, 27], [XA, HV], [sink, HV]], [[sink, HR], [XB, HR], [XB, 37]]], (q) => Math.max(0, iinAt(q))),
  ];
  if (s.bridge) {
    // neutral above live: N → D2 → + rail → … → − rail → D3 → L
    branches.push(mains("rn", [[[XB, 37], [XB, HV], [sink, HV]], [[sink, HR], [XA, HR], [XA, 27], L_IN]], (q) => Math.max(0, -iinAt(q))));
  }
  if (s.bulk) branches.push(mains("cb", [[[XBULK, HV], [XBULK, HR]]], (q) => Math.abs(iinAt(q)) - vAt(q) / fe.r, true));
  if (s.testLoad) branches.push(mains("rl", [s.bulk ? [[XBULK, HV], [XRL, HV], [XRL, HR], [XBULK, HR]] : [[XRL, HV], [XRL, HR]]], (q) => vAt(q) / fe.r));

  let pFly: number | undefined;
  if (fly && s.flyback) {
    pFly = s.running ? pos(s.t, SLOW) : undefined;
    const iout = s.iout ?? fly.iout;
    const pref = Math.max(fly.ipk, 1e-6), N = fly.vreflected / Math.max(1e-6, fly.vout);
    const sref = pref * N;
    const sw = (id: string, paths: Path[], i: (q: number) => number, ref: number, cap = false): Branch => ({ id, paths, i, period: SLOW, ref, cap });
    branches.push(
      sw("pr", [[[XBULK, HV], [76, HV], [76, 24], [78, 24]], [[78, 40], [XQ, 40], [XQ, HR], [XBULK, HR]]], fly.il, pref),
      sw("se", [[[94, 24], [XSEC, 24], [XSEC, VO], [XC2, VO]], [[XC2, VR], [XSEC, VR], [XSEC, 40], [94, 40]]], fly.is, sref),
      sw("c2", [[[XC2, VO], [XC2, VR]]], (q) => fly.is(q) - iout, sref, true),
      sw("us", [[[XC2, VO], [134, VO], [134, 28]], [[134, 36], [134, VR], [XC2, VR]]], () => iout, sref),
    );
  }
  const f = currents(branches, s.t, s.running);

  /* ---- live state for the parts ---- */
  const m = s.running ? mainsAt(fe, s.t) : null;
  const rectOn = (sign: 1 | -1) => (m && Math.abs(m.iin) > 1e-4 && Math.sign(m.iin) === sign ? Math.min(1, Math.abs(m.iin) / mref + 0.25) : 0);
  const fphase = pFly === undefined || !fly ? null : fly.phase(pFly);
  const energy = pFly === undefined || !fly ? 0 : fphase === "on" ? fly.il(pFly) / fly.ipk : fphase === "off" ? fly.is(pFly) / (fly.ipk * fly.vreflected / fly.vout) : 0;
  const capCharge = m ? 0.35 + 0.65 * (m.vout - fe.vmin) / Math.max(1, fe.vmax - fe.vmin) : 0.5;

  const p: Prim[] = [
    ...board(0, 0, s.flyback ? 146 : 76, 64, {
      traces, hot: f.hot, cold: f.cold, slot: s.flyback ? XT : undefined,
      text: [
        silk([24, 3.5], s.bridge ? "BRIDGE" : "HALF-WAVE", 2.2),
        ...(s.flyback ? [silk([60, 61], "DANGER · HIGH VOLTAGE", 2), silk([122, 61], "SAFE SIDE · 5 V", 2)] : []),
      ],
    }),
    ...acInlet(L_IN[0], 32),
    ...diode(...D1, rectOn(1), { key: "D1" }),
  ];
  for (const q of p) if (q.type === "box" && q.key === "D1" && s.onBridge) q.onClick = s.onBridge;
  if (s.bridge) {
    p.push(
      ...diode(...D2, rectOn(-1), { key: "D2" }),
      ...diode(...D3, rectOn(-1), { key: "D3" }),
      ...diode(...D4, rectOn(1), { key: "D4" }),
    );
  }
  p.push(arcWire([N_IN[0], N_IN[1], BT], [XB, 37, BT], C.copperWire, 7));
  if (s.bulk) p.push(...capacitor(XBULK, 32, 7, 20, s.capText, capCharge, "C1"));
  if (s.testLoad) p.push(...load(XRL, 32, s.loadText, m ? Math.min(1, (m.iload / Math.max(1e-6, fe.iout)) * 0.8) : 0));
  for (const q of p) {
    if (q.type === "cyl" && q.key === "C1" && s.onBulk) q.onClick = s.onBulk;
    if (q.type === "box" && q.key === "R" && s.onLoad) q.onClick = s.onLoad;
  }
  if (s.flyback && fly) {
    p.push(
      ...ic(56, 44, "PWM", fphase === "on" ? 1 : 0.3),
      ...mosfet(XQ, 44, fphase === "on" ? 1 : 0, "Q1"),
      ...transformer(XT, 32, energy),
      ...diode([100, VO], [114, VO], fphase === "off" ? 1 : 0, { key: "D5" }),
      ...capacitor(XC2, 32, 4.5, 11, "1000µ", s.running ? 0.8 : 0, "C2"),
      ...usbAndPhone(138, 32, s.running ? Math.min(1, (s.iout ?? fly.iout) / 2 + 0.2) : 0),
    );
  }
  if (s.feedback) {
    p.push(...opto(XT, 58, s.optoLight ?? 0), ...reference(112, 58), arcWire([128, VO, BT], [112, 58, BT + 5], "#e3503e", 9));
  }
  p.push(...f.prims);
  for (const [name, value] of Object.entries(s.tps) as [ChargerTP, string | undefined][]) {
    const tp = CTP[name];
    p.push(...testPoint(tp.at, name, tp.what, tp.tone, value, tp.dx, tp.dy));
  }
  return p;
}

/** Live readings for the charger's test points at time t. */
export function chargerReadings(fe: FrontEnd, fly: Flyback | undefined, t: number, running: boolean, iout?: number) {
  if (!running) return { TP1: undefined, I1: undefined, TP2: undefined, I2: undefined, TP3: undefined, I3: undefined, I4: undefined, TP4: fly ? `${fly.vout.toFixed(2)} V` : undefined, I5: undefined };
  const m = mainsAt(fe, t);
  const p = pos(t, SLOW);
  const f = (v: number, u: string, d = 1) => `${v.toFixed(d)} ${u}`;
  return {
    TP1: f(m.vin, "V", 0), I1: f(m.iin, "A", 2), TP2: f(m.vout, "V", 0), I2: f(m.icap, "A", 2),
    TP3: fly ? f(fly.vds(p), "V", 0) : undefined, I3: fly ? f(fly.il(p), "A", 2) : undefined, I4: fly ? f(fly.is(p), "A", 2) : undefined,
    TP4: fly ? f(fly.vout, "V", 2) : undefined, I5: fly ? f(iout ?? fly.iout, "A", 2) : undefined,
  };
}

/** Callout labels for the charger board, by part. */
export const chargerLabels = {
  inlet: label([-6, 32, BT + 12], "Mains in", "Live and neutral swap polarity\n50 or 60 times a second.", { dx: -10, dy: -30 }),
  bridge: label([22, 40, BT + 3], "Bridge rectifier", "Four diodes steer both halves\nof the AC the same way.", { dx: -4, dy: 30 }),
  halfwave: label([XA, 19.5, BT + 3], "Rectifier diode", "Lets only the positive half\nthrough.", { dx: -24, dy: 20 }),
  bulk: label([XBULK, 32, BT + 20], "Bulk capacitor", "A reservoir: fills on each peak,\nfeeds the load in between.", { dx: -6, dy: -26 }),
  load: label([XRL, 32, BT + 7], "Load", "Stands in for the rest of\nthe supply.", { dx: 14, dy: 14 }),
  q: label([XQ, 44, BT + 9], "Switch (Q1)", "Chops the high-voltage DC\n100 000 times a second.", { dx: -24, dy: 24 }),
  pwm: label([56, 44, BT + 2], "PWM controller", "Sets how long Q1 stays on.", { dx: -30, dy: 12 }),
  t1: label([XT, 32, BT + 17], "Transformer", "Stores energy while Q1 is on,\nreleases it to the other side.", { dx: 4, dy: -34 }),
  d5: label([107, VO, BT + 3], "Output diode", "Conducts only while Q1 is off.", { dx: 6, dy: -30 }),
  c2: label([XC2, 32, BT + 11], "Output capacitor", "Smooths the pulses into 5 V.", { dx: 10, dy: -22 }),
  usb: label([141, 32, BT + 6], "USB out", "5 V, isolated from the mains.", { dx: 10, dy: 22 }),
  slot: label([XT, 6, BT], "Isolation gap", "No copper crosses here.\nOnly magnetism and light do.", { dx: -10, dy: -36 }),
  opto: label([XT, 58, BT + 3], "Optocoupler", "Tells the controller 'too high'\nor 'too low' with light.", { dx: -20, dy: 22 }),
  ref: label([112, 58, BT + 5], "Reference", "Compares Vout with 5 V.", { dx: 12, dy: 18 }),
};
