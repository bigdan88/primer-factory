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
 */
import { arcWire, label, type Prim } from "@primer/kit";
import {
  acInlet, battery, board, BT, C, capacitor, diode, flow, ic, inductor, leads, load, mosfet, opto,
  reference, silk, transformer, usbAndPhone, type Path, type XY,
} from "./parts";
import type { Phase } from "./circuits";

/* ================================================================ *
 *  DC board                                                          *
 * ================================================================ */

const TOP = 14, BOT = 48, XC = 82, XR = 100;
const batPlus: Path = [[18, 19], [24, 19], [24, TOP]];
const batMinus: Path = [[18, 43], [24, 43], [24, BOT]];
const outSide: Path[] = [[[XC, TOP], [XC, BOT]], [[XR, TOP], [XR, BOT]]];

export interface DcState {
  topology: "buck" | "boost";
  phase: Phase | null;
  /** 0..1: how hard things are working, for glows */
  il: number;
  vout: number;
  vin: string;
  cap: string;
  ohms: string;
  t: number;
  onSwitch?: () => void;
  onLoad?: () => void;
}

export function dcBoard(s: DcState): Prim[] {
  const buck = s.topology === "buck";
  const on = s.phase === "on", off = s.phase === "off";
  // node positions
  const sw: XY = buck ? [48, TOP] : [50, TOP];
  const qAt: XY = buck ? [36, TOP - 2] : [sw[0], 30];
  const lAt: XY = buck ? [64, TOP] : [36, TOP];
  const dA: XY = buck ? [48, BOT] : [52, TOP];
  const dB: XY = buck ? [48, TOP] : [74, TOP];

  const traces: Path[] = [
    batPlus, batMinus, ...outSide,
    [[24, BOT], [XR, BOT]],
    ...leads(dA, dB),
  ];
  if (buck) traces.push([[24, TOP], [31, TOP]], [[41, TOP], [XR, TOP]]);
  else traces.push([[24, TOP], [52, TOP]], [[74, TOP], [XR, TOP]], [[sw[0], TOP], [sw[0], 25]], [[sw[0], 36], [sw[0], BOT]]);

  // where current flows in each phase
  const full: Path = [...batPlus, [XR, TOP], [XR, BOT], [24, BOT], ...[...batMinus].reverse()];
  let hot: Path[] = [], cold: Path[] = [];
  if (buck) {
    if (on) hot = [full];
    if (off) hot = [[[48, BOT], [48, TOP], [XR, TOP], [XR, BOT], [48, BOT]]];
  } else {
    if (on) { hot = [[...batPlus, [sw[0], TOP], [sw[0], BOT], [24, BOT], ...[...batMinus].reverse()]]; cold = [[[XC, TOP], [XR, TOP], [XR, BOT], [XC, BOT], [XC, TOP]]]; }
    if (off) hot = [full];
  }

  const e = Math.min(1, s.il);
  const p: Prim[] = [
    ...board(0, 0, 112, 62, {
      traces, hot, cold,
      text: [silk([8, 6], buck ? "BUCK · STEP DOWN" : "BOOST · STEP UP", 2.6), silk([90, 57], "100 kHz", 2)],
    }),
    ...battery(4, 16, s.vin),
    ...mosfet(qAt[0], qAt[1], on ? 1 : 0, "Q1"),
    ...inductor(lAt[0], lAt[1], s.phase ? 0.25 + 0.75 * e : 0),
    ...diode(dA, dB, off ? 1 : 0, { key: "D" }),
    ...capacitor(XC, 31, 6, 13, s.cap, s.phase ? 0.8 : 0, "Cout"),
    ...load(XR, 31, s.ohms, s.phase ? 1 : 0),
  ];
  // make the switch and load clickable
  for (const q of p) {
    if (q.type === "box" && q.key === "Q" && s.onSwitch) q.onClick = s.onSwitch;
    if (q.type === "box" && q.key === "R" && s.onLoad) q.onClick = s.onLoad;
  }
  hot.forEach((path, i) => p.push(...flow(path, s.t, 0.4 + 0.6 * e, "#fff1bd", `e${i}-`)));
  cold.forEach((path, i) => p.push(...flow(path, s.t, 0.6, "#d6f6ff", `c${i}-`)));

  p.push(
    label([qAt[0], qAt[1] + 2, BT + 9], "Switch (Q1)", on ? "ON: connects the input." : "Turns on and off 100 000×/s.", { dx: -10, dy: -26 }),
    label([lAt[0], lAt[1], BT + 5], "Inductor", buck ? "Smooths the chopped voltage\ninto a steady current." : "Charges while the switch is\non, kicks when it lets go.", { dx: 8, dy: -30 }),
    label([dA[0] + (dB[0] - dA[0]) / 2, dA[1] + (dB[1] - dA[1]) / 2, BT + 3], "Diode", off ? "Conducting: the inductor's\ncurrent has to go somewhere." : "Blocking right now.", { dx: buck ? -20 : 4, dy: buck ? 18 : -24 }),
    label([XC, 31, BT + 13], "Output capacitor", "Holds Vout steady between\npulses.", { dx: 6, dy: -26 }),
    label([XR, 31, BT + 7], "Load", `${s.vout.toFixed(2)} V across it`, { dx: 14, dy: 10 }),
    label([11, 31, BT + 10], "Input", `${s.vin} DC`, { dx: -14, dy: 20 }),
  );
  return p;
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

export interface ChargerState {
  /** which parts are present */
  bridge: boolean; // false: one diode (half-wave)
  bulk: boolean;
  testLoad: boolean; // a resistor standing in for the rest of the supply
  flyback: boolean;
  feedback: boolean;
  /** live values */
  half: 1 | -1 | 0; // which half of the mains cycle is conducting (0: none)
  rectI: number; // 0..1 current from the mains
  capCharge: number; // 0..1
  capFeeds?: boolean; // the bulk capacitor is feeding the load (diodes off)
  loadP: number; // 0..1
  sw: Phase | null;
  energy: number; // 0..1 stored in the transformer
  optoLight: number;
  charging: number;
  t: number;
  capText: string;
  loadText: string;
  onBulk?: () => void;
  onLoad?: () => void;
  onBridge?: () => void;
}

export function chargerBoard(s: ChargerState): Prim[] {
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

  // conducting paths: amber = current flowing now, cyan = a capacitor feeding the circuit
  const hot: Path[] = [], cold: Path[] = [];
  const sink = s.testLoad ? XRL : XBULK;
  if (s.half === 1 && s.rectI > 0.01) {
    // live is positive: L → D1 → + rail → load → − rail → D4 (or the plain trace) → N
    hot.push([L_IN, [XA, 27], [XA, HV], [sink, HV], [sink, HR], [XB, HR], [XB, 37]]);
  }
  if (s.half === -1 && s.rectI > 0.01 && s.bridge) {
    // neutral is positive: N → D2 → + rail → load → − rail → D3 → L
    hot.push([[XB, 37], [XB, HV], [sink, HV], [sink, HR], [XA, HR], [XA, 27], L_IN]);
  }
  if (s.capFeeds && s.bulk && s.testLoad) cold.push([[XBULK, HV], [XRL, HV], [XRL, HR], [XBULK, HR], [XBULK, HV]]);
  const usbLoop: XY[] = [[134, VO], [134, 28], [134, 36], [134, VR]];
  if (s.flyback && s.sw === "on") {
    hot.push([[XBULK, HV], [76, HV], [76, 24], [78, 24], [78, 40], [XQ, 40], [XQ, HR], [XBULK, HR]]);
    cold.push([[XC2, VO], ...usbLoop, [XC2, VR], [XC2, VO]]);
  }
  if (s.flyback && s.sw === "off") hot.push([[94, 24], [XSEC, 24], [XSEC, VO], ...usbLoop, [XSEC, VR], [XSEC, 40], [94, 40]]);

  const p: Prim[] = [
    ...board(0, 0, s.flyback ? 146 : 76, 64, {
      traces, hot, cold, slot: s.flyback ? XT : undefined,
      text: [
        silk([24, 3.5], s.bridge ? "BRIDGE" : "HALF-WAVE", 2.2),
        ...(s.flyback ? [silk([60, 61], "DANGER · HIGH VOLTAGE", 2), silk([122, 61], "SAFE SIDE · 5 V", 2)] : []),
      ],
    }),
    ...acInlet(L_IN[0], 32),
    ...diode(...D1, s.half === 1 ? s.rectI : 0, { key: "D1" }),
  ];
  for (const q of p) if (q.type === "box" && q.key === "D1" && s.onBridge) q.onClick = s.onBridge;
  if (s.bridge) {
    p.push(
      ...diode(...D2, s.half === -1 ? s.rectI : 0, { key: "D2" }),
      ...diode(...D3, s.half === -1 ? s.rectI : 0, { key: "D3" }),
      ...diode(...D4, s.half === 1 ? s.rectI : 0, { key: "D4" }),
    );
  }
  p.push(arcWire([N_IN[0], N_IN[1], BT], [XB, 37, BT], C.copperWire, 7));
  if (s.bulk) p.push(...capacitor(XBULK, 32, 7, 20, s.capText, s.capCharge, "C1"));
  if (s.testLoad) p.push(...load(XRL, 32, s.loadText, s.loadP));
  for (const q of p) {
    if (q.type === "cyl" && q.key === "C1" && s.onBulk) q.onClick = s.onBulk;
    if (q.type === "box" && q.key === "R" && s.onLoad) q.onClick = s.onLoad;
  }
  if (s.flyback) {
    p.push(
      ...ic(56, 44, "PWM", s.sw === "on" ? 1 : 0.3),
      ...mosfet(XQ, 44, s.sw === "on" ? 1 : 0, "Q1"),
      ...transformer(XT, 32, s.energy),
      ...diode([100, VO], [114, VO], s.sw === "off" ? 1 : 0, { key: "D5" }),
      ...capacitor(XC2, 32, 4.5, 11, "1000µ", s.sw ? 0.8 : 0, "C2"),
      ...usbAndPhone(138, 32, s.charging),
    );
  }
  if (s.feedback) {
    p.push(...opto(XT, 58, s.optoLight), ...reference(112, 58), arcWire([128, VO, BT], [112, 58, BT + 5], "#e3503e", 9));
  }
  hot.forEach((path, i) => p.push(...flow(path, s.t, 0.4 + 0.6 * Math.max(s.rectI, s.sw ? 0.6 : 0), "#fff1bd", `e${i}-`)));
  cold.forEach((path, i) => p.push(...flow(path, s.t, 0.7, "#d6f6ff", `c${i}-`)));
  return p;
}

/** Callout labels for the charger board, by part. */
export const chargerLabels = {
  inlet: label([-6, 32, BT + 12], "Mains in", "Live and neutral swap polarity\n50 or 60 times a second.", { dx: -10, dy: -30 }),
  bridge: label([22, 32, BT + 3], "Bridge rectifier", "Four diodes steer both halves\nof the AC the same way.", { dx: -4, dy: 30 }),
  halfwave: label([XA, 19.5, BT + 3], "Rectifier diode", "Lets only the positive half\nthrough.", { dx: -4, dy: -26 }),
  bulk: label([XBULK, 32, BT + 20], "Bulk capacitor", "A reservoir: fills on each peak,\nfeeds the load in between.", { dx: -6, dy: -26 }),
  load: label([XRL, 32, BT + 7], "Load", "Stands in for the rest of\nthe supply.", { dx: 14, dy: 14 }),
  q: label([XQ, 44, BT + 9], "Switch (Q1)", "Chops the high-voltage DC\n100 000 times a second.", { dx: -24, dy: 24 }),
  pwm: label([56, 44, BT + 2], "PWM controller", "Sets how long Q1 stays on.", { dx: -30, dy: 12 }),
  t1: label([XT, 32, BT + 17], "Transformer", "Stores energy while Q1 is on,\nreleases it to the other side.", { dx: 4, dy: -34 }),
  d5: label([107, VO, BT + 3], "Output diode", "Conducts only while Q1 is off.", { dx: 6, dy: -24 }),
  c2: label([XC2, 32, BT + 11], "Output capacitor", "Smooths the pulses into 5 V.", { dx: 10, dy: -22 }),
  usb: label([141, 32, BT + 6], "USB out", "5 V, isolated from the mains.", { dx: 10, dy: 22 }),
  slot: label([XT, 6, BT], "Isolation gap", "No copper crosses here.\nOnly magnetism and light do.", { dx: -10, dy: -36 }),
  opto: label([XT, 58, BT + 3], "Optocoupler", "Tells the controller 'too high'\nor 'too low' with light.", { dx: -20, dy: 22 }),
  ref: label([112, 58, BT + 5], "Reference", "Compares Vout with 5 V.", { dx: 12, dy: 18 }),
};
