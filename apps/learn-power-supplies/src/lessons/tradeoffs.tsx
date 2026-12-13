import { defineLesson, type Params, type Param, type Prim, type ScopeProps, type SimArgs } from "@primer/kit";
import { fusePulse, highFrequency, piResponse, ring, switchLoss, yReturn } from "../tradeoffs";
import { at, buck } from "../circuits";
import { dcBoard } from "../boards";
import { capacitor, inductor } from "../parts";
import {
  sweep,
  filterBoard,
  fuseBoard,
  fusePart,
  ganPart,
  lossBoard,
  rcParts,
  snubberBoard,
  yBoard,
  yPart,
} from "../demoboards";

type Pair = [string, string];
type Analysis = { metrics: Pair[]; scope: ScopeProps; draw: (t: number, running: boolean) => Prim[] };
type Study = {
  id: string;
  title: string;
  summary: string;
  experiment: string;
  details: string;
  source: Pair;
  params: Param[];
  code: string;
  thumb: Prim[];
  analyze: (params: Params) => Analysis;
};
function lesson(s: Study) {
  // Keep the numerical work outside the animation loop.
  let last: Params | undefined;
  let analysis: Analysis;
  return defineLesson({
    id: s.id,
    title: s.title,
    summary: s.summary,
    thumb: { prims: s.thumb },
    params: s.params,
    codeLang: "js",
    code: s.code,
    bullets: [{ icon: "knob", text: s.experiment }],
    simulate: ({ params, t, running }: SimArgs) => {
      if (params !== last) {
        analysis = s.analyze(params);
        last = params;
      }
      const values = analysis.metrics.map(([k, v]) => k + " " + v);
      return { analysis, status: values.join(" · "), cursor: running ? (t / sweep) % 1 : undefined };
    },
    widget: ({ sim }) => (
      <div className="supply-results">
        {sim.analysis.metrics.map(([k, v]) => (
          <div key={k}>
            <small>{k}</small>
            <strong>{v}</strong>
          </div>
        ))}
      </div>
    ),
    tabs: [
      {
        label: "Model",
        content: (
          <div className="overview">
            <h2>What the model assumes</h2>
            <p>{s.details}</p>
            <p>
              <a className="study-ref" href={s.source[1]} target="_blank" rel="noreferrer">
                {s.source[0]} ↗
              </a>
            </p>
          </div>
        ),
      },
    ],
    scene: ({ sim, t, running }) => ({ prims: sim.analysis.draw(t, running) }),
    scope: ({ sim }) => ({ ...sim.analysis.scope, cursor: sim.cursor }),
  });
}
const knob = (
  key: string,
  label: string,
  initial: number,
  min: number,
  max: number,
  step: number,
  unit: string,
): Param => ({ key, label, initial, range: { min, max, step }, control: true, display: (v) => v + " " + unit });
const pick = (
  key: string,
  label: string,
  options: (number | string)[],
  initial: string | number,
  unit = "",
): Param => ({ key, label, initial, options, control: true, display: (v) => v + unit });
const sine = (x: number) => Math.sin(6 * Math.PI * x);
const full = (v: number) => ({ min: -v, max: v });
const digits = (n: number) => +n.toPrecision(3);

export const fuse = lesson({
  id: "fuse",
  title: "Why add a fuse?",
  summary:
    "A fault can heat a wire long before a supply shuts down. A fuse interrupts sustained overcurrent. A brief startup surge can reach the same peak and still leave the link intact.",
  experiment:
    "Keep 8 A and 1 A²s fixed. Stretch the pulse past 16 ms and watch delivered current stop while demand continues.",
  params: [
    knob("amps", "Pulse current", 8, 1, 15, 1, "A"),
    knob("width", "Duration", 8, 1, 90, 1, "ms"),
    pick("limit", "I²t model", [0.5, 1, 2], 1, " A²s"),
  ],
  details:
    "A short pulse heats the link roughly in proportion to the integral of current squared. This fictional threshold ignores cooling, arc duration, temperature and part tolerances. Real melting and clearing curves differ. The replay starts with a fresh link each time. A fuse protects against overcurrent and does not provide shock protection. This model cannot select a fuse or validate mains protection.",
  source: [
    "Littelfuse · Overcurrent protection",
    "https://www.littelfuse.com/assetdocs/powr-speed-overcurrent-protection-fundamentals?assetguid=4b7c2998-57e4-4214-a377-e1d1722b669b#page=8",
  ],
  code: `// Short pulse, idealized trip
const I = {{amps}};
const ms = {{width}};
const limit = {{limit}};
const demand = I ** 2 * ms / 1000;
const opens = demand >= limit;
const trip_ms = 1000 * limit / I ** 2;`,
  thumb: fusePart(0, 0),
  analyze: (p) => {
    const a = +p.amps,
      m = fusePulse(a, +p.width, +p.limit);
    return {
      metrics: [
        ["Fuse", m.open ? "Opens" : "Holds"],
        ["Conducts", digits(m.time) + " ms"],
        ["I²t", digits(m.stress) + " A²s"],
      ],
      draw: (t, r) => fuseBoard(t, r, a, m.actual, m.open && (!r || (t / sweep) % 1 >= m.time / 100)),
      scope: {
        title: "One current pulse",
        axis: ["time →", "100 ms · fresh link each pass"],
        traces: [
          { tp: "I1", label: "Demand", unit: "A", color: "amber", fn: m.demanded, max: 15 },
          { tp: "I2", label: "Delivered", unit: "A", color: "green", fn: m.actual, max: 15 },
          { label: "I²t", unit: "A²s", color: "coral", fn: m.integral, max: +p.limit },
        ],
      },
    };
  },
});

const bare = ring(0, 10);
export const snubber = lesson({
  id: "snubber",
  title: "Tame spikes with a snubber",
  summary:
    "Stray inductance and capacitance exchange energy when the switch opens. The voltage rings above the rail. A series resistor and capacitor across the node give that energy a path into heat.",
  experiment:
    "Choose 0 pF to remove the snubber. Add it back, then vary R. Compare both peaks on the same voltage scale.",
  params: [pick("cap", "RC capacitor", [0, 220, 680, 1500], 680, " pF"), knob("r", "Resistance", 10, 2, 50, 1, "Ω")],
  details:
    "Both traces begin with 2 A in a 20 nH loop around a 24 V rail, with 0.55 Ω of series loss and 200 pF of node capacitance. A time-step solver tracks the additional series RC branch. Resistor energy covers only this 120 ns transient. The steady switching loss estimate C × V² × f assumes a full charge and discharge every cycle.",
  source: ["Texas Instruments · RC snubbers", "https://www.ti.com/document-viewer/lit/html/SSZTBC7"],
  code: `// Series RC on a 24 V switch node
const C = {{cap}} * 1e-12;
const R = {{r}};
const tau = R * C;
// Full swing estimate, 100 kHz
const loss_W = C * 24 ** 2 * 1e5;`,
  thumb: rcParts(0, 0),
  analyze: (p) => {
    const m = ring(+p.cap, +p.r),
      ir = (x: number) => at(m.resistor, x);
    return {
      metrics: [
        ["Bare peak", bare.peak.toFixed(1) + " V"],
        ["RC peak", m.peak.toFixed(1) + " V"],
        ["R energy", digits(m.energy) + " nJ"],
      ],
      draw: (t, r) => snubberBoard(t, r, !!+p.cap, ir, m.peak),
      scope: {
        title: "Turn-off · same voltage scale",
        axis: ["time →", "120 ns · 24 V rail"],
        traces: [
          { label: "Bare", unit: "V", color: "coral", min: 0, max: 46, fn: (x) => at(bare.voltage, x) },
          { tp: "TP1", label: "Selected", unit: "V", color: "green", min: 0, max: 46, fn: (x) => at(m.voltage, x) },
          { label: "RC current", unit: "A", color: "amber", fn: ir },
        ],
      },
    };
  },
});
export const pi = lesson({
  id: "pi",
  title: "Why a π filter?",
  summary:
    "C1 gives ripple current a local return. L1 resists rapid changes in current. C2 shunts the remaining ripple at the load. Together they form a C–L–C filter shaped like π.",
  experiment: "Start at 100 kHz. Sweep down toward 16 kHz. The output can grow larger than the input near the peak.",
  params: [
    knob("f", "Ripple frequency", 100, 1, 150, 1, "kHz"),
    pick("l", "Inductor", [2.2, 10, 47], 10, " µH"),
    pick("c", "Output C2", [1, 10, 47], 10, " µF"),
  ],
  details:
    "This small-signal calculation drives a 100 mV peak sine through 0.15 Ω into a 10 µF input capacitor, a choke with 0.12 Ω series resistance and the chosen output capacitor across 10 Ω. The scope shows the AC component only. The LC frequency in the code is a first estimate. Loading and damping shift the peak. A real converter also needs a stability check.",
  source: [
    "Analog Devices · Second-stage filters",
    "https://www.analog.com/en/resources/technical-articles/2017/07/07/01/21/designing-second-stage-output-filters-for-switching-power-supplies.html",
  ],
  code: `// Small-signal ripple
const f = {{f}} * 1e3;
const L = {{l}} * 1e-6;
const C2 = {{c}} * 1e-6;
const w = 2 * Math.PI * f;
const XL = w * L;
const XC = 1 / (w * C2);
const f0 = 1 / (2 * Math.PI * Math.sqrt(L*C2));`,
  thumb: [...capacitor(-12, 0, 5, 11, "C1", 0, "a"), ...inductor(0, 0), ...capacitor(12, 0, 5, 11, "C2")],
  analyze: (p) => {
    const m = piResponse(+p.f, +p.l, +p.c),
      scale = 100 * Math.max(1, m.gain, m.beforeGain);
    return {
      metrics: [
        ["C1 peak", digits(m.beforeGain * 100) + " mV"],
        ["C2 peak", digits(m.gain * 100) + " mV"],
        ["Gain", m.db.toFixed(1) + " dB"],
      ],
      draw: (t, r) => filterBoard(t, r, +p.l, +p.c, m),
      scope: {
        title: "AC ripple · equal scales",
        axis: ["time →", digits(3000 / +p.f) + " µs · 3 cycles"],
        traces: [
          { label: "Source", unit: "mV", color: "cyan", fn: (x) => 100 * sine(x), ...full(scale) },
          { tp: "TP1", label: "Before L", unit: "mV", color: "amber", fn: m.before, ...full(scale) },
          { tp: "TP2", label: "After L", unit: "mV", color: "green", fn: m.after, ...full(scale) },
        ],
      },
    };
  },
});
export const safetyY = lesson({
  id: "y-cap",
  title: "Why use a Y capacitor?",
  summary:
    "Fast switching pushes current through the transformer’s stray capacitance. A safety-rated Y capacitor gives this common-mode noise a short return path across the isolation barrier. Less noise travels along the cable, but more line-frequency current can pass.",
  experiment: "Remove CY, then increase it. Watch the cable trace shrink and the separate line-current estimate rise.",
  params: [
    pick("cy", "Y capacitance", [0, 0.47, 1, 2.2], 1, " nF"),
    pick("line", "AC input", ["120 V", "230 V"], "230 V"),
  ],
  details:
    "An X capacitor filters across the line. A Y capacitor is safety classified for locations where failure could create a shock hazard. The required subclass depends on the insulation system. Never substitute an ordinary capacitor. The scope splits an illustrative 1 mA peak at 1 MHz between CY and 100 pF of stray return capacitance. The separate mains estimate assumes the full sinusoidal line voltage across CY. It is neither a touch-current test nor a compliance limit.",
  source: [
    "Power Integrations · EMI filter components",
    "https://piexpertonline.power.com/help/piexpert/en/topics/emi_filter_components.htm",
  ],
  code: `// Two separate frequency scales
const CY = {{cy}} * 1e-9;
const line = "{{line}}";
const V = parseFloat(line);
const f = V === 120 ? 60 : 50;
const line_A = 2 * Math.PI * f * CY * V;
const stray = 100e-12;
const cableShare = stray / (CY + stray);`,
  thumb: yPart(0, 0),
  analyze: (p) => {
    const v = parseFloat(String(p.line)),
      m = yReturn(+p.cy, v, v === 120 ? 60 : 50);
    return {
      metrics: [
        ["Cable", digits(100 * m.cable) + "%"],
        ["Via CY", digits(100 * m.viaY) + "%"],
        ["Line RMS", digits(m.microamps) + " µA"],
      ],
      draw: (t, r) => yBoard(t, r, +p.cy, m.viaY),
      scope: {
        title: "Common-mode current · 1 MHz",
        axis: ["time →", "3 µs · high frequency only"],
        traces: [
          { label: "Injected", unit: "mA", color: "amber", fn: sine, ...full(1) },
          { tp: "IY", label: "Via CY", unit: "mA", color: "green", fn: (x) => m.viaY * sine(x), ...full(1) },
          { tp: "IC", label: "Cable", unit: "mA", color: "coral", fn: (x) => m.cable * sine(x), ...full(1) },
        ],
      },
    };
  },
});
export const frequency = lesson({
  id: "frequency",
  title: "Why switch faster?",
  summary:
    "Shorter pulses give the inductor less time to change current. You can keep the same inductance for less ripple or use a smaller inductance for the same ripple. More switching events per second also mean more heat.",
  experiment: "Compare 100 kHz at 100 µH with 500 kHz at 20 µH. The ripple matches. Does switching loss match too?",
  params: [knob("khz", "Switching", 100, 50, 1000, 50, "kHz"), pick("l", "Inductor", [20, 50, 100], 100, " µH")],
  details:
    "This 24 V to 12 V buck delivers 5 A at 50% duty in continuous conduction. With an ideal 100 µF capacitor, peak-to-peak voltage ripple is approximately ΔI / (8 f C). The loss estimate assumes a fixed 12 µJ per cycle. Lower inductance can enable smaller parts, but actual size also depends on saturation, core losses and cooling.",
  source: ["Texas Instruments · Frequency and power density", "https://www.ti.com/lit/ab/sluaal9/sluaal9.pdf"],
  code: `// Buck with 50% duty
const f = {{khz}} * 1000;
const L = {{l}} * 1e-6;
const dI = (24 - 12) * 0.5 / (f * L);
const dV = dI / (8 * f * 100e-6);
const loss_W = 12e-6 * f;`,
  thumb: inductor(0, 0, 0.6),
  analyze: (p) => {
    const k = +p.khz,
      m = highFrequency(k, +p.l);
    // The shared ideal buck shape depends on the L × f product.
    const c = buck(24, 0.5, (+p.l * 1e-6 * k) / 100, 2.4);
    return {
      metrics: [
        ["ΔI p-p", digits(m.delta) + " A"],
        ["ΔV p-p", digits(m.ripple) + " mV"],
        ["Switch loss", digits(m.loss) + " W"],
      ],
      draw: (t, r) =>
        dcBoard({
          topology: "buck",
          vin: "24 V",
          ohms: "2.4Ω",
          cap: "100µ",
          t: (t * 6000) / sweep,
          running: r,
          c,
          khz: k,
        }),
      scope: {
        title: "Three cycles · fixed current scale",
        axis: ["time →", digits(3 * m.period) + " µs · " + k + " kHz"],
        traces: [
          { tp: "TP1", label: "Switch", unit: "V", color: "coral", fn: (x) => c.vsw((x * 3) % 1) },
          { tp: "I1", label: "Inductor", unit: "A", color: "amber", fn: (x) => c.il((x * 3) % 1), min: 1.8, max: 8.2 },
          { label: "Capacitor", unit: "A", color: "cyan", fn: (x) => c.il((x * 3) % 1) - 5, ...full(3.2) },
        ],
      },
    };
  },
});
export const gan = lesson({
  id: "gan",
  title: "Why choose GaN?",
  summary:
    "During a switching edge the device carries current while voltage is still present. A fast gallium nitride switch can shorten that overlap and need less gate charge. Faster edges also make layout and electrical noise more important.",
  experiment: "Compare silicon with GaN at 100 kHz, then at 1 MHz. Which loss stays constant?",
  params: [
    pick("device", "Device", ["Silicon", "GaN"], "GaN"),
    knob("f", "Switching", 500, 100, 1000, 100, "kHz"),
    knob("a", "Load", 5, 1, 10, 1, "A"),
  ],
  details:
    "Two hypothetical switches have equal 40 mΩ on-resistance at 50% duty on a 48 V bus. Silicon uses 28 ns total transition time and 32 nC at 10 V. GaN uses 6 ns and 6 nC at 5 V. The scope zooms into one turn-on, with current established before the voltage falls linearly. Total loss includes gate drive and both edges. The estimates omit capacitance loss, diode recovery, dead time, temperature and driver overhead. Real devices differ.",
  source: ["Texas Instruments · GaN power conversion", "https://www.ti.com/lit/ab/sluaal9/sluaal9.pdf"],
  code: `const isGaN = "{{device}}" === "GaN";
const f = {{f}} * 1e3;
const I = {{a}};
const t = (isGaN ? 6 : 28) * 1e-9;
const Q = (isGaN ? 6 : 32) * 1e-9;
const Pedge = 0.5 * 48 * I * t * f;
const Pgate = Q * (isGaN ? 5 : 10) * f;
const Pcond = I ** 2 * 0.04 * 0.5;`,
  thumb: ganPart(0, 0),
  analyze: (p) => {
    const g = p.device === "GaN",
      amp = +p.a,
      m = switchLoss(g, +p.f, amp);
    const edge = (x: number, ns: number) => 48 * Math.min(1, Math.max(0, 1 - (x * 24 - 4) / (ns / 2)));
    return {
      metrics: [
        ["Conduction", digits(m.conduction) + " W"],
        ["Edge + gate", digits(m.overlap + m.gate) + " W"],
        ["Total", digits(m.total) + " W"],
      ],
      draw: (t, r) => lossBoard(g, t, r, m.total),
      scope: {
        title: "Turn-on · same time scale",
        axis: ["time →", "24 ns · one edge"],
        traces: [
          { label: "Silicon", unit: "V", color: "amber", fn: (x) => edge(x, 28) },
          { label: "GaN", unit: "V", color: "green", fn: (x) => edge(x, 6) },
          {
            label: "Overlap",
            unit: "W",
            color: "coral",
            fn: (x) => (x * 24 < 4 ? 0 : edge(x, m.ns) * amp),
            max: 48 * amp,
          },
        ],
      },
    };
  },
});
