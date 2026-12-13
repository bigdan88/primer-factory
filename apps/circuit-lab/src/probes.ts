import type { Channel, Design, Probe, Wire } from "./model";
import type { Result } from "./solver";
export const channels: Channel[] = ["input", "output"];
export function assign(d: Design, ch: Channel, id: string, probe?: Probe): Design {
  return { ...d, [ch]: id, probes: { ...d.probes, [ch]: probe } };
}
export function clean(d: Design) {
  for (const id of channels) {
    const p = d.probes?.[id];
    if (!p) continue;
    const valid = [p.a, p.b].every((key) => !key || d.parts.some((o) => key.startsWith(o.id + ".")));
    if (
      !valid ||
      (p.kind === "wire" && (!d.wires.some((w) => w.includes(p.a) && w.includes(p.b!)) || !side(d.wires, p.a, p.b!)))
    )
      d = assign(d, id, "");
  }
  return d;
}
// Removing a single wire divides its net in two unless another zero-ohm path bypasses it.
// Kirchhoff's current law then fixes its current, positive from a to b.
export function side(wires: Wire[], a: string, b: string) {
  const set = new Set([a]);
  for (let before = 0; before !== set.size; ) {
    before = set.size;
    for (const [x, y] of wires) {
      if ((a === x && b === y) || (a === y && b === x)) continue;
      if (set.has(x)) set.add(y);
      if (set.has(y)) set.add(x);
    }
  }
  return set.has(b) ? null : [...set];
}
export function measure(d: Design, r: Result, p: Probe) {
  const first = r.terminals[p.a];
  if (!first) return;
  if (p.kind === "I") return first.amps;
  if (p.kind === "V") return first.volts;
  if (p.kind === "ΔV") {
    const other = r.terminals[p.b!];
    return other && first.volts.map((x, i) => x - other.volts[i]);
  }
  const pins = side(d.wires, p.a, p.b!);
  if (!pins) return;
  const out = first.amps.map(() => 0);
  for (const key of pins) r.terminals[key].amps.forEach((v, i) => (out[i] -= v));
  return out;
}
export const probeUnit = (p: Probe) => (p.kind === "I" || p.kind === "wire" ? "A" : "V");
export const probeName = (p: Probe) => p.a + (p.b ? (p.kind === "wire" ? " → " : " − ") + p.b : "");
