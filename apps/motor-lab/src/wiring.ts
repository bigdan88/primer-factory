// Phase current signs describe magnetic polarity. The driver produces that
// polarity by reversing a whole coil or selecting one of two half windings.
export type Leads = 4 | 5;
export type Terminal = "A1" | "A2" | "B1" | "B2" | "COM";
export const pins: Record<Leads, Terminal[]> = { 4: ["A1", "B2", "B1", "A2"], 5: ["B2", "A1", "COM", "B1", "A2"] };
export function resistance(a: Terminal, b: Terminal, n: Leads) {
  if (a === b) return 0;
  if (n === 4) return a[0] === b[0] ? 12 : Infinity;
  return a === "COM" || b === "COM" ? 6 : 12;
}
export function pathFor(n: Leads, phase: string, amps: number) {
  if (Math.abs(amps) < 1e-9) return "Off";
  if (n === 5) return "COM → " + phase + (amps > 0 ? 1 : 2);
  return amps > 0 ? phase + "1 → " + phase + "2" : phase + "2 → " + phase + "1";
}
export function terminals(n: Leads, [a, b]: number[]) {
  // Positive means current enters the motor at the labeled terminal.
  return n === 4
    ? [a, -a, b, -b]
    : [-Math.max(0, a), Math.min(0, a), -Math.max(0, b), Math.min(0, b), Math.abs(a) + Math.abs(b)];
}
