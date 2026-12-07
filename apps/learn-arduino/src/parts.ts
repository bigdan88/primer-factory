/**
 * Electronics parts for the Arduino primer, drawn with the kit's iso primitives.
 * Units are millimetres. The board sits at the origin: x along its long edge
 * (0–68.6), y along its short edge (0–53.3).
 */
import { arcWire, box, cyl, glow, line, shade, type Prim, type V3 } from "@primer/kit";

export const BT = 1.6; // board top
export const HDR = BT + 8.5; // header top
export const BB = 8; // breadboard top

export const COLORS = {
  board: "#2f4c97",
  header: "#24252c",
  chip: "#22232b",
  metal: "#cdd2d9",
  bb: "#f4efe3",
  red: "#e5483a",
  wireRed: "#e3503e",
  wireBlack: "#2b2f3d",
  wireYellow: "#f2b632",
  wireGreen: "#2fa86b",
  wireBlue: "#3c7ce0",
  wireOrange: "#f08a2b",
};

export const LED_COLORS: Record<string, { off: string; on: string; vf: number }> = {
  red: { off: "#c9473b", on: "#ff5a45", vf: 2.0 },
  green: { off: "#3a9a5a", on: "#5dff8f", vf: 2.2 },
  yellow: { off: "#d1a53a", on: "#ffd84a", vf: 2.1 },
  blue: { off: "#3d68c4", on: "#6fb0ff", vf: 3.1 },
};

/* ---------- pin positions (top of the header socket) ---------- */

export const digitalPin = (k: number): V3 => [64.6 - k * 2.54 - (k >= 8 ? 1.3 : 0), 2.25, HDR];
export const gndTop: V3 = [27.74, 2.25, HDR];
const powerX = (i: number) => 28.3 + i * 2.54;
export const pin5V: V3 = [powerX(3), 51.25, HDR];
export const gndBottom: V3 = [powerX(4), 51.25, HDR];
export const analogPin = (i: number): V3 => [50.8 + i * 2.54, 51.25, HDR];

/* ---------- the board ---------- */

export interface BoardState {
  builtin?: number; // 0..1 brightness of the "L" LED
  tx?: number;
  rx?: number;
}

export function unoBoard(s: BoardState = {}): Prim[] {
  const p: Prim[] = [];
  // PCB
  p.push(
    box(0, 0, 0, 68.6, 53.3, BT, COLORS.board, {
      top: [
        { kind: "text", at: [44, 27], text: "UNO", size: 6.5, color: "#ffffff", weight: 700 },
        { kind: "text", at: [44, 33], text: "R3 · ATmega328P", size: 2, color: "#cfe0ff", font: "mono" },
        { kind: "text", at: [45, 6.6], text: "DIGITAL (PWM ~)", size: 2.2, color: "#ffffff" },
        { kind: "text", at: [37, 47.4], text: "POWER", size: 2.2, color: "#ffffff" },
        { kind: "text", at: [57, 47.4], text: "ANALOG IN", size: 2.2, color: "#ffffff" },
        { kind: "text", at: [30, 6.6], text: "13", size: 1.8, color: "#ffffff", font: "mono" },
        { kind: "text", at: [29.5, 10.3], text: "L", size: 1.8, color: "#ffffff", font: "mono" },
        { kind: "text", at: [29.5, 13.3], text: "TX", size: 1.6, color: "#ffffff", font: "mono" },
        { kind: "text", at: [29.5, 15.8], text: "RX", size: 1.6, color: "#ffffff", font: "mono" },
        { kind: "text", at: [62, 15.5], text: "ON", size: 1.6, color: "#ffffff", font: "mono" },
      ],
    }),
  );
  // mounting holes
  for (const [x, y] of [[14, 2.5], [66, 7.6], [66, 35.5], [15.3, 50.7]]) p.push(cyl(x, y, BT - 0.01, 1.6, 0.02, "#e8dcc0", { stroke: "#6b6145" }));

  // USB-B and power jack hang over the left edge
  p.push(box(-6.3, 9.5, BT, 16, 12, 10.9, COLORS.metal, { top: [{ kind: "rect", at: [-5.5, 11], w: 2, d: 9, fill: "#9aa1ab" }] }));
  p.push(box(-1.8, 38, BT, 14, 9, 11, "#2a2b31"));

  // headers
  p.push(box(17.5, 1, BT, 21, 2.5, 8.5, COLORS.header, holes(18.2, 1.75, 8)));
  p.push(box(40, 1, BT, 26.2, 2.5, 8.5, COLORS.header, holes(41.3, 1.75, 8)));
  p.push(box(26.9, 50, BT, 21, 2.5, 8.5, COLORS.header, holes(27.6, 50.75, 8)));
  p.push(box(49.5, 50, BT, 15.6, 2.5, 8.5, COLORS.header, holes(50.2, 50.75, 6)));
  // ICSP
  p.push(box(63, 23, BT, 2.6, 7.6, 6, "#33343a"));
  for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) p.push(box(63.6 + j * 1.1, 24 + i * 2.54, BT + 6, 0.5, 0.5, 2.2, "#d9b54a"));

  // microcontroller (DIP-28) with legs
  for (let i = 0; i < 14; i++) {
    const x = 31.2 + i * 2.54;
    p.push(box(x, 35.4, BT, 0.6, 1.4, 2.4, "#c7cbd1"));
    p.push(box(x, 44.8, BT, 0.6, 1.4, 2.4, "#c7cbd1"));
  }
  p.push(
    box(30.4, 36.6, BT + 1, 35.6, 8.2, 2.6, COLORS.chip, {
      top: [
        { kind: "text", at: [48, 40.7], text: "ATMEGA328P", size: 2.2, color: "#c9ccd6", font: "mono" },
        { kind: "rect", at: [30.8, 39.8], w: 1.2, d: 1.8, fill: "#3a3b45" },
      ],
    }),
  );
  // USB interface chip, crystal, regulator, caps
  p.push(box(18, 13, BT, 6.5, 6.5, 1.1, COLORS.chip));
  p.push(box(19, 27, BT, 8, 3.2, 3, COLORS.metal, { top: [{ kind: "text", at: [23, 28.6], text: "16.000", size: 1.4, color: "#55606e", font: "mono" }] }));
  p.push(box(5, 27, BT, 6, 5, 2.2, COLORS.chip));
  p.push(cyl(15.5, 33.5, BT, 3, 7, "#bfc6cf", { top: "#e2e6ea" }));
  p.push(cyl(15.5, 41.5, BT, 3, 7, "#bfc6cf", { top: "#e2e6ea" }));
  // reset button
  p.push(box(3, 2, BT, 6, 6, 1.8, "#d6d8dc"));
  p.push(cyl(6, 5, BT + 1.8, 1.7, 1.4, COLORS.red));

  // status LEDs: L, TX, RX, ON
  p.push(...smdLed(26, 9.6, "#ff9a2b", s.builtin ?? 0));
  p.push(...smdLed(26, 12.6, "#ffd34a", s.tx ?? 0));
  p.push(...smdLed(26, 15.1, "#ffd34a", s.rx ?? 0));
  p.push(...smdLed(58.6, 14.8, "#59e38a", 1));
  return p;
}

function holes(x0: number, y: number, n: number) {
  return {
    top: Array.from({ length: n }, (_, i) => ({ kind: "rect" as const, at: [x0 + i * 2.54, y] as [number, number], w: 1, d: 1, fill: "#0c0c10" })),
  };
}

function smdLed(x: number, y: number, color: string, on: number): Prim[] {
  const out: Prim[] = [box(x, y, BT, 2, 1.2, 0.8, on > 0.05 ? color : shade(color, -0.45), { flat: on > 0.05 })];
  if (on > 0.05) out.push(glow([x + 1, y + 0.6, BT + 0.8], 9, color, on));
  return out;
}

/* ---------- breadboard ---------- */

export const BBX = 82;
export const BBY = 6;
/** Hole on the breadboard: col 0..20 along x, row 0..9 across (a–e, f–j). */
export const hole = (col: number, row: number): V3 => [BBX + 2.54 + col * 2.54, BBY + 8.4 + row * 2.54 + (row >= 5 ? 2.54 : 0), BB];
/** Power rail: "+" (back) or "-" (front). */
export const rail = (col: number, which: "+" | "-"): V3 => [BBX + 4 + col * 2.54, which === "+" ? BBY + 3.2 : BBY + 41.2, BB];

export function breadboard(): Prim[] {
  return [
    box(BBX, BBY, 0, 56, 45, BB, COLORS.bb, {
      top: [
        { kind: "rect", at: [BBX + 1.3, BBY + 7.2], w: 53.3, d: 12.7, fill: "url(#iso-holes)" },
        { kind: "rect", at: [BBX + 1.3, BBY + 22.4], w: 53.3, d: 12.7, fill: "url(#iso-holes)" },
        { kind: "rect", at: [BBX + 1, BBY + 20.6], w: 54, d: 1.2, fill: "#d9d1bf" },
        { kind: "rect", at: [BBX + 2.7, BBY + 1.9], w: 50.8, d: 2.54, fill: "url(#iso-holes)" },
        { kind: "rect", at: [BBX + 2.7, BBY + 39.9], w: 50.8, d: 2.54, fill: "url(#iso-holes)" },
        { kind: "rect", at: [BBX + 2, BBY + 1.2], w: 52, d: 0.35, fill: COLORS.red },
        { kind: "rect", at: [BBX + 2, BBY + 43.2], w: 52, d: 0.35, fill: "#3a62c4" },
      ],
    }),
  ];
}

/* ---------- components ---------- */

/** 5 mm LED with legs in two neighbouring holes (anode at a, cathode one column to the right). */
export function led(a: V3, color: string, brightness: number, extra: { onClick?: () => void } = {}): Prim[] {
  const c = LED_COLORS[color] ?? LED_COLORS.red;
  const [x, y, z] = a;
  const mx = x + 1.27;
  const fill = brightness > 0.05 ? mix(c.off, c.on, brightness) : c.off;
  const lift = 6;
  const out: Prim[] = [
    line([[x, y, z], [x, y, z + lift]], "#b8bec7", { width: 0.6 }),
    line([[x + 2.54, y, z], [x + 2.54, y, z + lift - 1]], "#b8bec7", { width: 0.6 }),
    cyl(mx, y, z + lift, 3, 0.9, fill, { ...extra, title: "LED: click to change colour" }),
    cyl(mx, y, z + lift + 0.9, 2.5, 4.2, fill, { ...extra, top: mix(fill, "#ffffff", 0.35), title: "LED: click to change colour" }),
  ];
  if (brightness > 0.05) out.push(glow([mx, y, z + lift + 4], 26, c.on, Math.min(1, brightness)));
  return out;
}

const BANDS = ["#1b1b1b", "#7a4a26", "#d63a2f", "#f08a2b", "#f2cf3a", "#2fa86b", "#3c7ce0", "#8a4fc9", "#8d8d8d", "#f5f5f5"];
export function resistorBands(ohms: number): string[] {
  const exp = Math.floor(Math.log10(ohms)) - 1;
  const sig = Math.round(ohms / 10 ** exp);
  return [BANDS[Math.floor(sig / 10)], BANDS[sig % 10], BANDS[exp], "#c9a23c"];
}

/** Resistor lying along x between two holes `span` columns apart. */
export function resistor(a: V3, span: number, ohms: number, extra: { onClick?: () => void } = {}): Prim[] {
  const [x, y, z] = a;
  const len = span * 2.54;
  const bx = x + len / 2 - 3.4;
  const zb = z + 2.6;
  const bands = resistorBands(ohms);
  return [
    line([[x, y, z], [x, y, zb + 1.1], [bx, y, zb + 1.1]], "#b8bec7", { width: 0.55 }),
    line([[x + len, y, z], [x + len, y, zb + 1.1], [bx + 6.8, y, zb + 1.1]], "#b8bec7", { width: 0.55 }),
    box(bx, y - 1.1, zb, 6.8, 2.2, 2.2, "#e6cd9c", {
      ...extra,
      title: `${formatOhms(ohms)} resistor: click to change`,
      top: bands.map((b, i) => ({ kind: "rect" as const, at: [bx + 1 + i * 1.3 + (i === 3 ? 0.8 : 0), y - 1.1] as [number, number], w: 0.7, d: 2.2, fill: b })),
    }),
  ];
}

export const formatOhms = (o: number) => (o >= 1000 ? `${o / 1000}kΩ` : `${o}Ω`);

/** Tactile push button straddling the breadboard channel. */
export function pushButton(c: V3, pressed: boolean, onPress: (down: boolean) => void): Prim[] {
  const [x, y, z] = c;
  return [
    box(x - 3, y - 3, z, 6, 6, 3.4, "#2d2e35", { onPress, title: "Hold to press" }),
    cyl(x, y, z + 3.4, 1.9, pressed ? 0.5 : 1.8, COLORS.red, { onPress, title: "Hold to press" }),
  ];
}

/** Rotary potentiometer; value 0..1 sets the knob angle. */
export function potentiometer(c: V3, value: number, onClick?: () => void): Prim[] {
  const [x, y, z] = c;
  const a = (-135 + value * 270) * (Math.PI / 180) - Math.PI / 4;
  const top = z + 5 + 7;
  return [
    box(x - 4.75, y - 4.75, z, 9.5, 9.5, 5, "#2f62b8", { onClick, title: "Click to turn the knob" }),
    cyl(x, y, z + 5, 3.3, 7, "#2b2e38", { top: "#3d4150", onClick, title: "Click to turn the knob" }),
    line([[x, y, top + 0.01], [x + Math.cos(a) * 2.8, y + Math.sin(a) * 2.8, top + 0.01]], "#f2efe6", { width: 0.9 }),
  ];
}

export function jumper(a: V3, b: V3, color: string, lift = 14) {
  return arcWire(a, b, color, lift);
}

export function mix(a: string, b: string, t: number) {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const ch = (n: number, s: number) => (n >> s) & 255;
  const m = (s: number) => Math.round(ch(pa, s) + (ch(pb, s) - ch(pa, s)) * t);
  return "#" + ((m(16) << 16) | (m(8) << 8) | m(0)).toString(16).padStart(6, "0");
}
