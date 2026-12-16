import { isAmp, type Part } from "./model.ts";
import { mean, rms, type Result } from "./solver.ts";
import { resolve, diodeKnee } from "./parameters.ts";

export type Check = { label: string; measured: number; limit: number; unit: string; over: boolean; minimum: boolean };
export type Assessment = { checks: Check[]; notes: string[] };
const peak = (v: number[]) => v.reduce((n, x) => Math.max(n, Math.abs(x)), 0);

// Ratings describe the sampled time window, never change the waveform,
// and never guarantee safe operation or a valid physical design.
export function assess(p: Part, result: Result): Assessment {
  const m = resolve(p),
    k = p.k;
  const checks: Check[] = [],
    notes: string[] = [];
  if (!m) return { checks, notes };
  const t = result.traces[p.id];
  if (p.fault || !t?.volts.length) {
    notes.push(
      p.fault
        ? "Fault overrides this model. Clear it to evaluate ratings."
        : "No usable trace. Check the wiring and solver messages.",
    );
    return { checks, notes };
  }
  function check(label: string, measured: number, limit: number, unit: string, minimum = false) {
    if (!limit) return;
    const ratio = measured / limit;
    checks.push({ label, measured, limit, unit, minimum, over: minimum ? ratio < 1 - 1e-6 : ratio > 1 + 1e-6 });
  }
  const terminal = (pin: number) => result.terminals[p.id + "." + pin].volts;
  const delta = (a: number, b: number) => terminal(a).map((v, i) => v - terminal(b)[i]);
  const { volts, amps } = t;
  if (isAmp(k)) {
    const supply = delta(4, 1);
    check("Supply high", Math.max(...supply), m.volt, "V");
    check("Supply low", Math.min(...supply), m.minSupply, "V", true);
    if (k === "comparator" && m.oc && Math.max(...volts) < 0.5 && delta(2, 3).some((v) => v * 1000 > p.v + m.hyst / 2))
      notes.push("OUT stays low despite a high input. Check the open-collector pull-up and the output load.");
    if (Math.max(...supply) <= m.lo + m.hi) notes.push("The output headrooms consume the available supply.");
  } else if (k === "bridge") {
    const reverse = Math.max(
      0,
      ...[
        [2, 0],
        [2, 1],
        [0, 3],
        [1, 3],
      ].map(([a, b]) => Math.max(...delta(a, b))),
    );
    check("Reverse per diode", reverse, m.volt, "V");
  } else if (["diode", "schottky", "signal", "photo", "led"].includes(k)) {
    check("Peak reverse", Math.max(0, -Math.min(...volts)), m.volt, "V");
  } else if (k === "lamp") check("RMS voltage", rms(volts), m.volt, "V");
  else check(k === "tvs" ? "Stand-off" : "Peak voltage", peak(volts), m.volt, "V");
  if (m.gateMax) check("Peak |VGS|", peak(delta(2, 1)), m.gateMax, "V");
  if (m.amp) {
    if (["bridge", "diode", "schottky", "signal"].includes(k))
      check("Average forward", mean(amps.map((a) => Math.max(0, a))), m.amp, "A");
    else if (k === "c") {
      const dc = mean(amps);
      check("RMS ripple", rms(amps.map((a) => a - dc)), m.amp, "A");
    } else if (["l", "ac", "triac"].includes(k)) check("RMS current", rms(amps), m.amp, "A");
    else check("Peak current", peak(amps), m.amp, "A");
  }
  if (m.power && result.losses?.[p.id] !== undefined) check("Average loss", result.losses[p.id], m.power, "W");
  if (m.polar && Math.min(...volts) < -0.01)
    notes.push("Reverse bias on a polarized capacitor. Pin 1 is the positive terminal.");
  if (m.sat && peak(amps) > m.sat)
    notes.push("Current reaches the saturation region. Incremental inductance falls as current rises.");
  if ((m.reference || (m.vtc && !m.vbe)) && diodeKnee(p, m) === 0)
    notes.push("The calculated knee is clipped at zero. Check temperature, slope resistance and test current.");
  if (m.tcr && 1 + m.tcr * 1e-6 * (m.temp - 25) < 0.01)
    notes.push(
      "The temperature coefficient would drive this value below 1% of nominal. The model limits the reduction to 99%.",
    );
  if (m.vbe && m.vbe + m.vtc * 0.001 * (m.temp - 25) < 0.01)
    notes.push("The calculated VBE is clipped at 10 mV. Check the operating temperature.");
  if ((k === "nmos" || k === "pmos") && m.drive <= Math.abs(p.v))
    notes.push("Use a reference drive above the threshold. The fit uses 0.1 V minimum overdrive.");
  if (k === "pulse" && (m.rise + m.fall) * 1e-6 * p.hz > m.duty / 100)
    notes.push("Both edges are scaled to fit the high interval.");
  if ([m.rise * 1e-6, m.fall * 1e-6, m.delayNs * 1e-9].some((t) => t > 0 && t < result.dt))
    notes.push("Timing finer than the simulation step cannot be resolved.");
  return { checks, notes };
}
export function exceeded(a: Assessment) {
  return a.checks.filter((c) => c.over);
}
