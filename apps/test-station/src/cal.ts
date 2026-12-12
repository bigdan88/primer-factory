/**
 * Per-channel scaling and calibration.
 *
 * The meter returns a raw voltage for each probe: what the scanner or DMM reads, or for the
 * Numato ADC, counts × volts-per-count at the ADC pin. Each channel then gets its own straight line:
 *
 *   volts at the probe = raw × gain + offset
 *
 * `nominal` is the gain you expect from the hardware alone: 1 for a direct reading, (Rt+Rb)/Rb
 * behind a divider. Calibration replaces gain (and with two points, offset) with measured values;
 * a result far from `nominal` usually means a wiring mistake or a wrong reference, not drift.
 */

export interface Cal {
  gain: number;
  offset: number;           // volts, added after the gain
  nominal?: number;         // the gain the hardware should give (divider ratio); 1 if missing
  how?: string;             // "divider 33k/10k", "1-point at 3.300 V", "2-point 0.500 V / 3.300 V"
  at?: string;              // ISO date of the calibration
}
/** One calibration reading: what the meter read (raw) while the reference said `ref`. */
export type Point = { raw: number; ref: number };

export const applyCal = (raw: number, c?: Cal) => (c ? raw * c.gain + c.offset : raw);
export const isIdentity = (c?: Cal) => !c || (Math.abs(c.gain - 1) < 1e-9 && Math.abs(c.offset) < 1e-9);

/** How far gain is from what the hardware should give, as a fraction (0.05 = 5 %). */
export const drift = (c: Cal) => c.gain / (c.nominal ?? 1) - 1;

/** A divider in front of the channel: gain (Rt+Rb)/Rb, no offset, not yet calibrated. */
export function dividerCal(rt: number, rb: number, label: string): Cal {
  const g = (rt + rb) / rb;
  return { gain: g, offset: 0, nominal: g, how: `divider ${label}` };
}

/**
 * New calibration from one or two points.
 * One point: gain = (ref − offset) / raw, keeping the old offset (usually 0). Use a reference near
 * the value you test at.
 * Two points: the line through both; corrects offset too. Use one low and one near full scale.
 */
export function fromPoints(points: Point[], prev: Cal | undefined, date = new Date()): Cal {
  const nominal = prev?.nominal ?? 1;
  const at = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`; // local date
  const v = (x: number) => x.toFixed(3);
  if (points.length === 1) {
    const [{ raw, ref }] = points;
    const offset = prev?.offset ?? 0;
    if (Math.abs(raw) < 0.01) throw new Error(`The meter read ${v(raw)} V, too close to 0 to scale from. Power the board, or apply a reference voltage.`);
    return { gain: (ref - offset) / raw, offset, nominal, how: `1-point at ${v(ref)} V`, at };
  }
  if (points.length === 2) {
    const [a, b] = [...points].sort((p, q) => p.raw - q.raw);
    const span = Math.max(Math.abs(a.raw), Math.abs(b.raw));
    if (b.raw - a.raw < 0.1 * span || b.raw - a.raw < 0.05) throw new Error(`The two readings (${v(a.raw)} V and ${v(b.raw)} V) are too close together. Use one low and one near full scale.`);
    const gain = (b.ref - a.ref) / (b.raw - a.raw);
    return { gain, offset: a.ref - gain * a.raw, nominal, how: `2-point ${v(a.ref)} V / ${v(b.ref)} V`, at };
  }
  throw new Error("Calibrate from one or two points.");
}

/** Problems with a channel's calibration, for the Bench page. */
export function calWarnings(probe: string, c?: Cal): string[] {
  if (!c) return [];
  const w: string[] = [];
  const d = drift(c);
  if (!(c.gain > 0) || !Number.isFinite(c.gain)) w.push(`${probe}: gain ${c.gain} can't be right. Calibrate again.`);
  else if (Math.abs(d) > 0.1) w.push(`${probe}: gain ×${c.gain.toFixed(4)} is ${(d * 100).toFixed(0)} % from the expected ×${(c.nominal ?? 1).toFixed(4)}. Check the wiring, the divider and the reference before trusting it.`);
  if (Math.abs(c.offset) > 0.05) w.push(`${probe}: offset ${c.offset.toFixed(3)} V is large. Check for a ground loop or a shared ground probe carrying supply current.`);
  return w;
}

/** "×0.9346 +0.000 V · 1-point at 3.300 V · 2026-12-11" */
export function describeCal(c?: Cal) {
  if (isIdentity(c)) return "none";
  const sign = c!.offset < 0 ? "−" : "+";
  return [`×${c!.gain.toFixed(4)} ${sign}${Math.abs(c!.offset).toFixed(3)} V`, c!.how, c!.at].filter(Boolean).join(" · ");
}

export function calCsv(cal: Record<string, Cal>, map: Record<string, string>, board: string) {
  const rows = [["board", "probe", "meter input", "gain", "offset V", "expected gain", "method", "date"]];
  for (const [probe, c] of Object.entries(cal))
    rows.push([board, probe, map[probe] ?? "", c.gain.toFixed(6), c.offset.toFixed(6), (c.nominal ?? 1).toFixed(6), c.how ?? "", c.at ?? ""]);
  return rows.map((r) => r.map((x) => (/[",\n]/.test(x) ? `"${x.replace(/"/g, '""')}"` : x)).join(",")).join("\r\n") + "\r\n";
}
