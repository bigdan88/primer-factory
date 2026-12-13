import type { Setup } from "./assembly";

export type Spot = [terminal: string, x: number, y: number];
export type Probe = { text: string; spots: Spot[]; kind: "Voltage" | "Current" | "Model" | "Reference" | "Logic" };
// One identity per scope row. A physical voltage always has two terminals.
// A reference or calculation can point at the same place as a live channel.
export function probes(id: string, s: Setup): Probe[] {
  const v = (text: string, a: Spot, b: Spot): Probe => ({ kind: "Voltage", text, spots: [a, b] });
  const i = (text: string, ...spots: Spot[]): Probe => ({ kind: "Current", text, spots });
  const calc = (text: string, ...spots: Spot[]): Probe => ({ kind: "Model", text, spots });
  const ref = (text: string, ...spots: Spot[]): Probe => ({ kind: "Reference", text, spots });
  const logic = (text: string, a: Spot): Probe => ({ kind: "Logic", text, spots: [a] });
  const x = s.cmc ? -78 : 0;
  const line: Spot = ["J1.1", 46 + x, 84],
    neutral: Spot = ["J1.2", 46 + x, 206];
  const mains = v("J1 · line relative to neutral", line, neutral);
  const mainsI = i("J1 · current entering the line terminal", line);
  const c1p: Spot = ["C1.1", 228, 84],
    c1n: Spot = ["C1.2", 228, 206];
  const bulk = v("C1 · DC bus relative to primary return", c1p, c1n);
  const d5a: Spot = ["D5.1", 418, 84],
    d5k: Spot = ["D5.2", 488, 84];
  const c4p: Spot = ["C4.1", 514, 84],
    c4n: Spot = ["C4.2", 514, 206];
  const out: Spot = ["J2.1", 744, 84],
    ret: Spot = ["J2.2", 744, 206];
  const usb = v("J2 · USB positive relative to USB return", out, ret);
  const gate = logic("Q1 · gate command from U1. High means on.", ["Q1.1", 314, 174]);
  const drain = v("Q1 · drain relative to source", ["Q1.2", 330, 150], ["Q1.3", 330, 206]);
  const primary = i("T1 · current in the primary winding", ["T1.1", 330, 84]);
  const secondary = i("T1 · secondary current through D5", ["T1.3", 400, 84]);
  const rt: Spot = ["RT.1", s.bridge ? 250 : 184, 84];
  switch (id) {
    case "input":
      return [mains, i("RT · current through the AC dummy resistor", rt)];
    case "fuse":
      return [
        ref("RT · requested pulse if the line stays closed", rt),
        i(
          s.fuse ? "F1 · actual current through the fuse and RT" : "J1 · line current with F1 removed",
          s.fuse ? ["F1.2", 112, 84] : line,
        ),
        calc("Integral of line current squared over time", s.fuse ? ["F1.1", 80, 84] : line),
      ];
    case "rectify":
      return [
        mains,
        v("RT · rectified voltage across the dummy load", ["RT.2", 250, 84], ["RT.1", 250, 206]),
        mainsI,
        i("RT · current through the dummy load", ["RT.2", 250, 84]),
      ];
    case "smooth":
      return [mains, bulk, mainsI, i("C1 · positive while charging, negative while feeding RT", c1p)];
    case "switch":
      return [
        gate,
        v("RT · DC bus relative to the switched end at Q1", ["RT.1", 330, 84], ["RT.2", 330, 150]),
        i("RT · current through RT and Q1", ["RT.2", 330, 150]),
        calc("Average voltage across RT over one PWM period", ["RT.1", 330, 84], ["RT.2", 330, 150]),
      ];
    case "flyback":
      return [gate, drain, primary, secondary, v("C4 · voltage across the isolated dummy load", c4p, c4n)];
    case "regulate":
      return [
        i("J2 · load current leaving the USB port", out),
        usb,
        calc("U1 · fraction of each period with Q1 on", ["U1.3", 299, 174]),
      ];
    case "snubber":
      return [
        ref("D5 reverse voltage without R3 and C3, replayed at the same pins", d5k, d5a),
        v(
          s.snubber
            ? "D5 · cathode minus anode with your R3 and C3"
            : "D5 · RC removed. Both voltage traces now match.",
          d5k,
          d5a,
        ),
        s.snubber
          ? i("Current through R3 and C3 in series", ["R3.2", 455, 45])
          : calc("R3 and C3 are absent. No branch current flows.", d5a, d5k),
      ];
    case "pi":
      return [
        ref("Injected test signal feeding C4 through a modeled 0.15 Ω source", d5k),
        v(
          s.pi ? "C4 · ripple before L1, relative to output return" : "C4 · ripple at the unfiltered USB node",
          c4p,
          c4n,
        ),
        v(
          s.pi ? "J2 · USB ripple after L1, across C2" : "J2 · directly connected to C4. Both ripples match.",
          out,
          ret,
        ),
      ];
    case "y-cap":
      return [
        calc("Simulated current crossing T1 through stray capacitance", ["T1.2", 330, 150], ["T1.3", 400, 84]),
        s.cy
          ? i("CY · noise current returning through the Y capacitor", ["CY.2", 398, 234])
          : calc("CY is removed. No current flows in this branch.", c4n),
        i("J2 · common-mode current on the USB cable", ret),
      ];
    case "cmc":
      return [
        ref("J1 · same test without L2 in the line", line),
        i(s.cmc ? "J1 · line current with the first winding in series" : "J1 · line current with L2 bypassed", line),
        i(
          s.cmc ? "J1 · neutral current with the second winding in series" : "J1 · neutral current with L2 bypassed",
          neutral,
        ),
      ];
    case "scr":
      return [
        ref("Requested USB voltage before protection acts", out, ret),
        usb,
        s.scr
          ? i("SCR1 · shunt current to USB return", ["SCR1.3", 676, 84])
          : calc("SCR1 removed. No shunt current flows.", out),
      ];
    case "frequency":
      return [primary, secondary, drain];
    case "gan":
      return [
        ref("Q1 · simulated silicon turn-off at the same drain and source", ...drain.spots),
        ref("Q1 · simulated GaN turn-off at the same drain and source", ...drain.spots),
        calc("Q1 · voltage × current during turn-off for the chosen switch", drain.spots[0]),
      ];
    case "meet":
      return [mains, mainsI, bulk, usb];
    case "buck":
    case "boost":
      return [
        gate,
        v("Switch node relative to input return", [id === "buck" ? "Q1.3" : "Q1.2", 0, 0], ["J1.2", 0, 0]),
        i("L1 · current through the inductor", ["L1.1", 0, 0]),
        v("J2 · output voltage across the load", out, ret),
      ];
    default:
      return [];
  }
}
