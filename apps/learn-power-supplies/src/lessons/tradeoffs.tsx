import { defineLesson, type Params, type Param, type Prim, type ScopeProps, type SimArgs } from "@primer/kit";
import { chokeResponse, fusePulse, ring, crowbar } from "../tradeoffs";
import { at } from "../circuits";
import { sweep, busV, d5, drive, filter, commonMode } from "../charger";
import { capacitor, inductor, ic } from "../parts";
import { fusePart, ganPart, rcParts, yPart } from "../demoboards";

type Pair = [string, string];
type Analysis = { metrics: Pair[]; scope: ScopeProps };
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
    paramGroup: "charger",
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
    scene: () => ({ prims: s.thumb }),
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
    "F1 is in series with the AC inlet. For this fault test RT acts as a programmable dummy load that requests a current pulse. If the pulse lasts too long the link melts and cuts the current.",
  experiment:
    "Keep 8 A and 1 A²s fixed. Stretch the pulse past 16 ms and watch delivered current stop while RT still requests current.",
  params: [
    pick("protection", "F1 in model", ["Fitted", "Absent"], "Fitted"),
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
const opens = "{{protection}}" === "Fitted" && demand >= limit;
const trip_ms = 1000 * limit / I ** 2;`,
  thumb: fusePart(0, 0),
  analyze: (p) => {
    const a = +p.amps,
      m = fusePulse(a, +p.width, +p.limit, p.protection === "Fitted");
    return {
      metrics: [
        ["Fuse", p.protection === "Absent" ? "Absent" : m.open ? "Opens" : "Holds"],
        ["Conducts", digits(m.time) + " ms"],
        ["I²t", digits(m.stress) + " A²s"],
      ],
      scope: {
        title: "One current pulse",
        axis: ["time →", "100 ms · fresh link each pass"],
        traces: [
          { tp: "I1", label: "RT request", unit: "A", color: "amber", fn: m.demanded, max: 15 },
          { tp: "I2", label: "Line current", unit: "A", color: "green", fn: m.actual, max: 15 },
          { label: "Accumulated I²t", unit: "A²s", color: "coral", fn: m.integral, max: Math.max(+p.limit, m.stress) },
        ],
      },
    };
  },
});

export const snubber = lesson({
  id: "snubber",
  title: "Tame spikes with a snubber",
  summary:
    "When Q1 turns on, the output diode D5 stops conducting. Stray inductance and capacitance make its reverse voltage ring. R3 and C3 in series across D5 absorb part of this spike, reducing diode stress and noise at a cost in heat.",
  experiment:
    "Both voltage traces are across D5. Coral replays the circuit without R3 and C3. Green uses your settings. Choose 0 pF and the traces match.",
  params: [pick("cap", "RC capacitor", [0, 220, 680, 1500], 680, " pF"), knob("r", "Resistance", 10, 2, 50, 1, "Ω")],
  details:
    "Both traces begin with 2 A in a 20 nH loop around the reverse voltage of D5 (5 V plus the bulk voltage divided by 16), with 0.55 Ω of series loss and 200 pF of node capacitance. A time-step solver tracks the additional series RC branch. Resistor energy covers only this 120 ns transient. The steady switching loss estimate C × V² × f assumes a full charge and discharge every cycle.",
  source: ["Texas Instruments · RC snubbers", "https://www.ti.com/document-viewer/lit/html/SSZTBC7"],
  code: `// Series RC across D5
const C = {{cap}} * 1e-12;
const R = {{r}};
const tau = R * C;
const bus = "{{line}}" === "230 V" ? 325 : 170;
const V = 5 + bus / 16;
const loss_W = C * V ** 2 * {{khz}} * 1000;`,
  thumb: rcParts(0, 0),
  analyze: (p) => {
    const m = d5(p),
      bare = ring(0, 10, 5 + busV(p) / 16),
      ir = (x: number) => at(m.resistor, x);
    return {
      metrics: [
        ["D5 without RC", bare.peak.toFixed(1) + " V"],
        [+p.cap ? "D5 with RC" : "D5 · RC off", m.peak.toFixed(1) + " V"],
        ["RC loss ≈", digits(+p.cap * 1e-12 * (5 + busV(p) / 16) ** 2 * +p.khz * 1e6) + " mW"],
      ],
      scope: {
        title: "D5 reverse voltage · same scale",
        axis: ["time →", "120 ns · D5 reverse bias"],
        traces: [
          { label: "D5 without RC", unit: "V", color: "coral", min: -6, max: 46, fn: (x) => at(bare.voltage, x) },
          {
            tp: "TP1",
            label: +p.cap ? "D5 with R3 + C3" : "D5 · RC off",
            unit: "V",
            color: "green",
            min: -6,
            max: 46,
            fn: (x) => at(m.voltage, x),
          },
          { label: "R3 current", unit: "A", color: "amber", fn: ir },
        ],
      },
    };
  },
});
export const pi = lesson({
  id: "pi",
  title: "Why a π filter?",
  summary:
    "C4 stores charge after D5 and feeds the load between pulses. A little ripple remains. Add L1 in series to oppose fast current changes and C2 at USB to carry ripple current. C4, L1 and C2 form the π filter.",
  experiment:
    "Compare the ripple at C4 with USB after L1. Choose C4 only to join those points. Try a 16 kHz sweep tone to see resonance amplify ripple.",
  params: [
    {
      ...pick("filter", "Output", ["Single C", "C–L–C"], "C–L–C"),
      display: (v) => (v === "Single C" ? "C4 only" : "C4 + L1 + C2"),
    },
    pick("stimulus", "Test", ["Charger", "Sweep"], "Charger"),
    { ...knob("f", "Sweep tone", 16, 1, 250, 1, "kHz"), visible: (p) => p.stimulus === "Sweep" },
    { ...pick("l", "Inductor", [2.2, 10, 47], 10, " µH"), visible: (p) => p.filter === "C–L–C" },
    { ...pick("c", "Output C2", [1, 10, 47], 10, " µF"), visible: (p) => p.filter === "C–L–C" },
  ],
  details:
    "This small-signal calculation drives a 100 mV peak sine through 0.15 Ω into a 10 µF input capacitor, a choke with 0.12 Ω series resistance and the chosen output capacitor across 5 Ω. The scope shows the AC component only. The LC frequency in the code is a first estimate. Loading and damping shift the peak. A real converter also needs a stability check.",
  source: [
    "Analog Devices · Second-stage filters",
    "https://www.analog.com/en/resources/technical-articles/2017/07/07/01/21/designing-second-stage-output-filters-for-switching-power-supplies.html",
  ],
  code: `// Small-signal ripple
const f = ("{{stimulus}}" === "Sweep" ? {{f}} : {{khz}}) * 1e3;
const L = {{l}} * 1e-6;
const C2 = {{c}} * 1e-6;
const w = 2 * Math.PI * f;
const XL = w * L;
const XC = 1 / (w * C2);
const f0 = 1 / (2 * Math.PI * Math.sqrt(L*C2));`,
  thumb: [...capacitor(-12, 0, 5, 11, "C4", 0, "a"), ...inductor(0, 0), ...capacitor(12, 0, 5, 11, "C2")],
  analyze: (p) => {
    const freq = p.stimulus === "Sweep" ? +p.f : +p.khz,
      m = filter(p, freq),
      scale = 100 * Math.max(1, m.gain, m.beforeGain);
    return {
      metrics: [
        ["C4 peak", digits(m.beforeGain * 100) + " mV"],
        ["USB peak", digits(m.gain * 100) + " mV"],
        ["Test tone", freq + " kHz"],
      ],
      scope: {
        title: "AC ripple · equal scales",
        axis: ["time →", digits(3000 / freq) + " µs · 3 cycles"],
        traces: [
          { label: "Test ripple", unit: "mV", color: "cyan", fn: (x) => 100 * sine(x), ...full(scale) },
          {
            tp: "TP1",
            label: p.filter === "C–L–C" ? "C4 before L1" : "C4 ripple",
            unit: "mV",
            color: "amber",
            fn: m.before,
            ...full(scale),
          },
          {
            tp: "TP2",
            label: p.filter === "C–L–C" ? "USB after L1" : "USB at C4",
            unit: "mV",
            color: "green",
            fn: m.after,
            ...full(scale),
          },
        ],
      },
    };
  },
});
export const safetyY = lesson({
  id: "y-cap",
  title: "Why use a Y capacitor?",
  summary:
    "Switching pushes noise through T1’s stray capacitance onto the USB cable. CY bridges the primary and secondary returns beside T1. This safety-rated capacitor gives high-frequency current a shorter return path. More capacitance also passes more line-frequency current.",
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
    const m = commonMode(p);
    return {
      metrics: [
        ["Cable", digits(100 * m.cable) + "%"],
        ["Via CY", digits(100 * m.viaY) + "%"],
        ["Line RMS", digits(m.microamps) + " µA"],
      ],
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
export const cmc = lesson({
  id: "cmc",
  title: "Add a common-mode choke",
  summary:
    "L2 puts line and neutral on one core. Load current goes out and back, so the fields cancel. Common-mode noise travels the same way on both wires. The fields add and L2 opposes the noise.",
  experiment:
    "Bypass L2, then fit it again. Try opposite currents. CY provides a local return path while L2 keeps noise off the AC cable.",
  params: [
    pick("cmMode", "L2", ["Fitted", "Bypass"], "Fitted"),
    pick("cmSignal", "Currents", ["Same way", "Opposite"], "Same way"),
    pick("cmL", "Effective L", [0.1, 0.47, 1, 2.2], 1, " mH"),
    pick("cmFreq", "Test tone", [10, 50, 100, 200], 100, " kHz"),
  ],
  details:
    "A 50 mV peak test source drives a 50 Ω path per conductor. The same high-frequency tone is used in both directions to isolate the effect of coupling. Both current arrows point into J1. Equal opposite currents see zero inductance in this ideal model. Equal same-direction currents return through an external stray path. This separate test omits leakage inductance, winding resistance, saturation, resonances and interaction with CY. The numbers illustrate the principle and do not predict compliance.",
  source: [
    "Coilcraft · Designing common-mode filters",
    "https://www.coilcraft.com/en-us/other/common-mode-choke-design/",
  ],
  code: `// Per conductor, ideal coupling
const sameWay = "{{cmSignal}}" === "Same way";
const fitted = "{{cmMode}}" === "Fitted";
const L = fitted && sameWay ? {{cmL}} * 1e-3 : 0;
const X = 2 * Math.PI * {{cmFreq}} * 1000 * L;
const gain = 50 / Math.hypot(50, X);
const line_mA = 1 * gain;
const neutral_mA = sameWay ? line_mA : -line_mA;`,
  thumb: inductor(0, 0),
  analyze: (p) => {
    const fitted = p.cmMode === "Fitted",
      common = p.cmSignal === "Same way";
    const m = chokeResponse(+p.cmFreq, +p.cmL, fitted, common);
    return {
      metrics: [
        ["Fields", !fitted ? "Bypass" : common ? "Add" : "Cancel"],
        ["Line peak", digits(m.gain) + " mA"],
        ["Reduction", digits(m.attenuation) + " dB"],
      ],
      scope: {
        title: common ? "Common mode · same direction" : "Differential mode · opposite directions",
        axis: ["time →", digits(3000 / +p.cmFreq) + " µs · 3 cycles"],
        traces: [
          { label: "Line without L2", unit: "mA", color: "coral", fn: m.reference, ...full(1) },
          {
            label: fitted ? "Line with L2" : "Line · bypass",
            unit: "mA",
            color: "green",
            fn: m.line,
            digits: 3,
            ...full(1),
          },
          {
            label: fitted ? "Neutral with L2" : "Neutral · bypass",
            unit: "mA",
            color: "cyan",
            fn: m.neutral,
            digits: 3,
            ...full(1),
          },
        ],
      },
    };
  },
});

const speed = knob("khz", "Switching", 100, 50, 250, 10, "kHz");
const device = pick("device", "Q1", ["Silicon", "GaN"], "Silicon");
const mains = pick("line", "AC input", ["120 V", "230 V"], "230 V");
const switchingModel =
  "The regulated 5 V, 1 A charger transfers a full packet of energy each cycle. We assume 1 mH, 16 primary turns per secondary turn and a fixed bulk voltage of 170 or 325 V. Both sample switches have 2 Ω on-resistance. The loss estimate adds conduction, one linear turn-off at peak current and gate drive to the ideal solution. It omits capacitance, recovery, parasitics, driver overhead and temperature effects.";
export const frequency = lesson({
  id: "frequency",
  title: "Why switch faster?",
  summary:
    "U1 sets the pulse rate of Q1. Doubling it halves the energy T1 must store per cycle for the same 5 W output. That can make the transformer smaller. More edges per second also heat Q1.",
  experiment:
    "Try 100 then 200 kHz. Compare the energy per cycle and switch loss. Open the π filter to see how much of that frequency reaches USB.",
  params: [speed, device, mains],
  details:
    switchingModel +
    " Both windings reach zero current before the next pulse. Real size also depends on core loss, insulation and cooling.",
  source: [
    "Texas Instruments · Discontinuous flyback operation",
    "https://www.ti.com/document-viewer/lit/html/ssztcw6",
  ],
  code: `// Primary of the 5 W flyback
const f = {{khz}} * 1000;
const L = 1e-3;
const joules = 5 / f;
const Ipk = Math.sqrt(2 * joules / L);
const bus = "{{line}}" === "230 V" ? 325 : 170;
const on_s = L * Ipk / bus;
const off_s = L * Ipk / (16 * 5);`,
  thumb: inductor(0, 0, 0.6),
  analyze: (p) => {
    const m = drive(p);
    const cycles = (fn: (t: number) => number) => (x: number) => fn((x * 3) % 1);
    return {
      metrics: [
        ["Energy", digits(m.energy * 1e6) + " µJ"],
        ["Q1 peak", digits(m.peak) + " A"],
        ["Q1 + drive", digits(1000 * m.loss) + " mW"],
      ],
      scope: {
        title: "T1 · energy in and out",
        axis: ["time →", digits(3000 / +p.khz) + " µs · 3 cycles"],
        traces: [
          { label: "Primary", unit: "A", color: "amber", fn: cycles(m.primary), max: 0.46 },
          { label: "Secondary", unit: "A", color: "green", fn: cycles(m.secondary), max: 7.4 },
          { label: "Q1 drain", unit: "V", color: "cyan", fn: cycles(m.drain), max: 420 },
        ],
      },
    };
  },
});
export const gan = lesson({
  id: "gan",
  title: "Why choose GaN?",
  summary:
    "Q1 pulses the transformer primary. During turn-off it briefly carries current and blocks voltage at the same time. A faster GaN device can shorten this overlap and waste less energy driving the gate.",
  experiment:
    "Swap Q1 at 200 kHz. Compare the area of the power pulse. Faster edges also make noise and layout more important.",
  params: [device, speed, mains],
  details:
    switchingModel +
    " The two illustrative devices take 28 ns and 6 ns to turn off and need 32 nC at 10 V and 6 nC at 5 V. We hold current at its peak until the drain voltage reaches the reflected plateau. Actual device characteristics vary.",
  source: ["Texas Instruments · GaN power conversion", "https://www.ti.com/lit/ab/sluaal9/sluaal9.pdf"],
  code: `const gan = "{{device}}" === "GaN";
const f = {{khz}} * 1000;
const V = "{{line}}" === "230 V" ? 325 : 170;
const I = Math.sqrt(10 / (f * 1e-3));
const edge = (gan ? 6 : 28) * 1e-9;
const Pedge = 0.5 * (V + 80) * I * edge * f;
const Pgate = (gan ? 6*5 : 32*10) * 1e-9 * f;
const Pcond = I**2 * 2 * (I * 1e-3 * f / V) / 3;`,
  thumb: ganPart(0, 0),
  analyze: (p) => {
    const m = drive(p),
      v = busV(p) + 80;
    const edge = (ns: number) => (x: number) => v * Math.min(1, Math.max(0, (x * 40 - 5) / ns));
    return {
      metrics: [
        ["Gate", digits(m.gate * 1000) + " mW"],
        ["Turn-off", digits(m.edge * 1000) + " mW"],
        ["Q1 + drive", digits(m.loss * 1000) + " mW"],
      ],
      scope: {
        title: "Q1 · turn-off",
        axis: ["time →", "40 ns · " + p.device + " selected"],
        traces: [
          { label: "Silicon", unit: "V", color: "amber", fn: edge(28) },
          { label: "GaN", unit: "V", color: "green", fn: edge(6) },
          {
            label: "Overlap",
            unit: "W",
            color: "coral",
            fn: (x) => (x * 40 < 5 + m.ns ? edge(m.ns)(x) * m.peak : 0),
            max: v * m.peak,
          },
        ],
      },
    };
  },
});
export const scr = lesson({
  id: "scr",
  title: "Why add a thyristor?",
  summary:
    "If feedback fails, USB voltage can rise and damage the load. An optional silicon-controlled rectifier (SCR) sits across the 5 V output after the filter. A voltage monitor triggers its gate. The SCR diverts current and pulls the output low.",
  experiment:
    "Choose Overvoltage and compare with the SCR removed. Once triggered, the SCR stays on even as demand falls. Reset the test with Normal.",
  params: [
    pick("fault", "Feedback", ["Normal", "Overvoltage"], "Normal"),
    pick("scr", "Crowbar", ["Fitted", "Removed"], "Fitted"),
    knob("trip", "Trigger", 6, 5.5, 7.5, 0.1, "V"),
  ],
  details:
    "A 5 Ω load draws 1 A at 5 V. A hypothetical fault raises the command to 8 V. The source limits current to 2 A and the idealized SCR drops 1 V. The SCR stays latched while current exceeds its holding value. Each replay begins after a power cycle. In practice capacitor discharge can create a large surge, and the primary fuse may never open. Protection needs verified coordination with the source and shutdown system. Many chargers instead shut down the controller directly.",
  source: [
    "onsemi · Overvoltage sensing and crowbar protection",
    "https://www.onsemi.com/download/data-sheet/pdf/mc3425-d.pdf#page=9",
  ],
  code: `// One simulated feedback failure
const fitted = "{{scr}}" === "Fitted";
const fault = "{{fault}}" === "Overvoltage";
const threshold = {{trip}};
let latched = false;
function output(command) {
  if (fitted && fault && command >= threshold)
    latched = true;
  return latched ? 1 : command;
}`,
  thumb: ic(0, 0, "SCR"),
  analyze: (p) => {
    const m = crowbar(p.scr === "Fitted", p.fault === "Overvoltage", +p.trip);
    return {
      metrics: [
        ["USB peak", m.peak + " V"],
        ["Trip", m.latched(1) ? digits(m.trip * 100) + " ms" : "—"],
        ["End", m.volts(1) + " V"],
      ],
      scope: {
        title: "USB · overvoltage test",
        axis: ["time →", "100 ms · fresh start each pass"],
        traces: [
          { label: "Command", unit: "V", color: "coral", fn: m.demand, max: 9 },
          { label: "USB", unit: "V", color: "green", fn: m.volts, max: 9 },
          { label: "SCR", unit: "A", color: "amber", fn: m.current, max: 2 },
        ],
      },
    };
  },
});
