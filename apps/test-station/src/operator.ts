/**
 * Operator mode: the locked-down screen for testing boards all day.
 * Everything here is pure so station-check can test it: the serial mask, the
 * scan → lid → run → result flow, plain-words failure text, the PIN hash and the
 * sequence version.
 */
import type { Result, Run, Sequence, Step } from "./model";

export interface OpCfg {
  /** serial label mask: # digit, @ letter, * any one character, anything else literal. Empty: any label. */
  mask: string;
  /** start when the lid closes after a scan (needs the lid switch) instead of on the scan itself */
  autoStart: boolean;
  /** the operator must fill in a lot before scanning */
  needLot: boolean;
}
export const defaultOp = (): OpCfg => ({ mask: "", autoStart: true, needLot: false });

/* ---------- serial labels ---------- */

export function maskRegex(mask: string): RegExp {
  const body = [...mask.trim()].map((c) => (c === "#" ? "\\d" : c === "@" ? "[A-Za-z]" : c === "*" ? "." : c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))).join("");
  return new RegExp(`^${body}$`);
}
/** null when the label is fine, otherwise what's wrong, in words for the operator. */
export function checkSerial(serial: string, mask: string): string | null {
  const s = serial.trim();
  if (!s) return "Scan the board's label.";
  if (/\s/.test(s)) return `"${s}" has a space in it. Scan the label again.`;
  if (mask.trim() && !maskRegex(mask).test(s)) return `"${s}" doesn't look like this board's label (${mask.trim()}). Scan the right label.`;
  return null;
}

/* ---------- the flow: scan → (lid) → run → result ---------- */

export type Phase = "scan" | "armed" | "running" | "result";
export interface Op {
  phase: Phase;
  serial: string;
  /** last lid reading: true shut, false open, null not read yet */
  lid: boolean | null;
  /** the lid has been open since the last run: a board can only have been swapped if it was */
  sawOpen: boolean;
  error?: string;
}
export type OpEvent =
  | { type: "scan"; serial: string; mask: string; autoStart: boolean }
  | { type: "lid"; closed: boolean }
  | { type: "start" }
  | { type: "done" }
  | { type: "cancel" };

export const initialOp = (): Op => ({ phase: "scan", serial: "", lid: null, sawOpen: false });

/** Next state, and whether the run should start now. */
export function nextOp(op: Op, ev: OpEvent): { op: Op; start: boolean } {
  const ready = (o: Op) => o.phase === "armed" && o.lid === true && o.sawOpen;
  switch (ev.type) {
    case "scan": {
      if (op.phase === "running" || op.phase === "armed" && ev.serial.trim() === op.serial) return { op, start: false };
      const error = checkSerial(ev.serial, ev.mask);
      if (error) return { op: { ...op, phase: "scan", serial: "", error }, start: false };
      const o: Op = { ...op, phase: "armed", serial: ev.serial.trim(), error: undefined };
      return { op: o, start: !ev.autoStart || ready(o) };
    }
    case "lid": {
      const o: Op = { ...op, lid: ev.closed, sawOpen: op.sawOpen || !ev.closed };
      // only the moment it shuts starts a run; a lid that stays shut never starts a second one
      return { op: o, start: ready(o) && op.lid !== true };
    }
    case "start": return { op: { ...op, phase: "running", error: undefined }, start: false };
    case "done": return { op: { ...op, phase: "result", sawOpen: op.lid === false }, start: false };
    case "cancel": return { op: { ...op, phase: "scan", serial: "", error: undefined }, start: false };
  }
}

/** What the operator should do next, in a few words. */
export function opHint(op: Op, autoStart: boolean): string {
  if (op.phase === "armed" && autoStart) return op.lid === true && !op.sawOpen ? "Open the lid, load the board, then close it" : "Close the lid to start";
  if (op.phase === "result") return "Open the lid, take the board out, scan the next one";
  return "Scan the board's label";
}

/* ---------- why it failed, in plain words ---------- */

export interface Why { title: string; detail: string; who: "board" | "station" | "operator" }

const num = (v: number, unit?: string) => {
  if (unit === "A" && Math.abs(v) < 1) return `${+(v * 1000).toFixed(1)} mA`;
  return `${+v.toPrecision(4)} ${unit ?? ""}`.trim();
};

export function explain(run: Run, steps: Step[]): Why | null {
  if (run.pass) return null;
  if (run.aborted) return { title: "Stopped before the end", detail: "Nothing is known about this board yet. Test it again.", who: "operator" };
  const r = run.results.find((x) => x.status === "fail" || x.status === "error");
  if (!r) return { title: "Not every step ran", detail: "Test the board again. If it happens again, tell an engineer.", who: "station" };
  const s = steps.find((x) => x.id === r.id);
  if (r.status === "error") return { title: "Station problem", detail: `At "${r.name}": ${r.note ?? "an instrument didn't answer"}. The board may be fine. Tell an engineer.`, who: "station" };
  switch (r.kind) {
    case "interlock": return { title: "Lid open", detail: "Close the lid and test the board again.", who: "operator" };
    case "mains": return r.value === "lid open" ? { title: "Lid open", detail: "AC power stayed off because the lid was open. Close it and test again.", who: "operator" }
      : { title: "No mains at the board", detail: "The station switched AC on but it didn't arrive. Tell an engineer: check the fuse, the RCD, the e-stop and the contactor.", who: "station" };
    case "acVolts": return { title: r.name, detail: r.num != null && r.limits?.includes("V") ? rangeText(r) : "Mains wasn't there when it should be. Tell an engineer.", who: "station" };
    case "acCurrent": return { title: r.name, detail: rangeText(r), who: "board" };
    case "prompt": return { title: r.name, detail: "Marked as failed by the operator.", who: "board" };
    case "uart": return { title: r.name, detail: s?.send ? `The board didn't answer "${s.send}" correctly within ${(s.ms ?? 1000) / 1000} s.` : `The board didn't send the expected message within ${((s?.ms ?? 1000) / 1000)} s.`, who: "board" };
    case "measure":
    case "current": return { title: r.name, detail: rangeText(r), who: "board" };
    default: return { title: r.name, detail: r.value ?? r.note ?? "failed", who: "board" };
  }
}
function rangeText(r: Result): string {
  if (r.num == null) return `Read ${r.value ?? "nothing"}${r.limits ? `; limits ${r.limits}` : ""}.`;
  const v = num(r.num, r.unit);
  const low = r.lo != null && r.num < r.lo, high = r.hi != null && r.num > r.hi;
  const want = r.lo != null && r.hi != null ? `between ${num(r.lo, r.unit)} and ${num(r.hi, r.unit)}` : r.lo != null ? `at least ${num(r.lo, r.unit)}` : `at most ${num(r.hi!, r.unit)}`;
  return `Read ${v}, ${low ? "too low" : high ? "too high" : "out of limits"}. It must be ${want}.`;
}

/** Earlier runs of this serial (newest first), to tell the operator it's a retest. */
export function priorRuns(runs: Run[], serial: string): { count: number; last?: Run } {
  const mine = runs.filter((r) => r.serial === serial && !r.aborted);
  return { count: mine.length, last: mine[0] };
}

/* ---------- PIN ---------- */

/** SHA-256 of the PIN. It keeps the PIN out of plain sight; it isn't security (see the docs). */
export async function pinHash(pin: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`test-station-pin:${pin}`));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
export const pinOk = (pin: string) => /^\d{4,8}$/.test(pin);

/* ---------- sequence version ---------- */

/** A short fingerprint of what the sequence does: steps, settings and limits, not step ids.
 *  Any change to a limit, a step or its order gives a new version. */
export function seqVersion(seq: Sequence): string {
  const body = JSON.stringify([seq.stopOnFail, seq.steps.map(({ id: _id, ...rest }) => Object.keys(rest).sort().map((k) => [k, (rest as Record<string, unknown>)[k]]))]);
  let h = 0x811c9dc5;
  for (let i = 0; i < body.length; i++) { h ^= body.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(16).padStart(8, "0").slice(0, 6);
}
