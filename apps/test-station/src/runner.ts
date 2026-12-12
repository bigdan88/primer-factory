/**
 * Runs a sequence on a bench. Whatever happens (pass, fail, an instrument error, Abort)
 * the bench is made safe at the end: AC off, supplies off, relays open.
 * Before AC mains goes on, and before every step while it is on, the lid must read closed.
 */
import type { Bench, Log } from "./bench";
import { sleep } from "./bench";
import type { Result, Run, Sequence, Step } from "./model";
import { applyCal, isIdentity, describeCal, type Cal } from "./cal";

export interface Hooks {
  log: Log;
  step(i: number, r: Result | null): void; // null: starting step i
  prompt(text: string): Promise<boolean>;
  /** a probe's calibration: readings become raw × gain + offset (see cal.ts) */
  cal?(probe: string): Cal | undefined;
}

const fmt = (v: number, unit: string) => {
  const a = Math.abs(v);
  if (unit === "A" && a < 1) return `${(v * 1000).toFixed(1)} mA`;
  return `${v.toFixed(a < 10 ? 3 : 2)} ${unit}`;
};
export const limitsOf = (s: Step, unit: string) =>
  s.min != null && s.max != null ? `${s.min}–${s.max} ${unit}` : s.min != null ? `≥ ${s.min} ${unit}` : s.max != null ? `≤ ${s.max} ${unit}` : "";
const within = (v: number, s: Step) => (s.min == null || v >= s.min) && (s.max == null || v <= s.max);
const hasLimits = (s: Step) => s.min != null || s.max != null;

async function doStep(s: Step, bench: Bench, h: Hooks, signal: AbortSignal): Promise<Omit<Result, "id" | "name" | "kind" | "ms">> {
  switch (s.kind) {
    case "interlock": {
      const ok = await bench.interlock();
      return ok ? { status: "pass", value: "closed" } : { status: "fail", value: "open", note: "Close the lid" };
    }
    case "psu": {
      const ch = s.ch ?? 1;
      if (s.on) { await bench.psuSet(ch, s.volts ?? 0, s.amps ?? 0); await bench.psuOut(ch, true); return { status: "info", value: `CH${ch} ${s.volts} V / ${s.amps} A on` }; }
      await bench.psuOut(ch, false);
      return { status: "info", value: `CH${ch} off` };
    }
    case "current": {
      const v = await bench.psuI(s.ch ?? 1);
      return { status: hasLimits(s) ? (within(v, s) ? "pass" : "fail") : "info", value: fmt(v, "A"), limits: limitsOf(s, "A"), num: v, lo: s.min, hi: s.max, unit: "A" };
    }
    case "measure": {
      const raw = await bench.measure(s.probe ?? "");
      const c = h.cal?.(s.probe ?? "");
      const v = applyCal(raw, c);
      const note = isIdentity(c) ? undefined : `raw ${fmt(raw, "V")} · cal ${describeCal(c)}`;
      return { status: hasLimits(s) ? (within(v, s) ? "pass" : "fail") : "info", value: fmt(v, "V"), limits: limitsOf(s, "V"), note, num: v, lo: s.min, hi: s.max, unit: "V" };
    }
    case "wait": await sleep(s.ms ?? 0, signal); return { status: "info", value: `${s.ms} ms` };
    case "relay": await bench.relay(s.ch ?? 0, !!s.on); return { status: "info", value: `relay ${s.ch} ${s.on ? "on" : "off"}` };
    case "mains": {
      if (s.on && !(await bench.interlock())) return { status: "fail", value: "lid open", note: "AC mains stays off while the lid is open" };
      await bench.mains(!!s.on);
      return { status: "info", value: `AC ${s.on ? "on" : "off"}` };
    }
    case "uart": {
      let re: RegExp;
      try { re = new RegExp(s.expect || ".", ""); } catch { return { status: "error", note: `Bad pattern: ${s.expect}` }; }
      // sending: only the reply counts. Listening only (a boot banner): lines that already arrived count too
      if (s.send) { bench.uartFlush(); await bench.uartSend(s.send); }
      const got = await bench.uartExpect(re, s.ms ?? 1000, signal);
      return got != null ? { status: "pass", value: got, limits: `/${s.expect}/` } : { status: "fail", value: "no reply", limits: `/${s.expect}/`, note: `Nothing matched within ${s.ms} ms` };
    }
    case "prompt": {
      const ok = await h.prompt(s.text || s.name);
      return { status: ok ? "pass" : "fail", value: ok ? "operator: pass" : "operator: fail" };
    }
  }
}

export async function runSequence(seq: Sequence, bench: Bench, serial: string, h: Hooks, signal: AbortSignal): Promise<Run> {
  const t0 = Date.now();
  const results: Result[] = [];
  let mainsOn = false, aborted = false;
  h.log(`— ${serial || "no serial"} · ${seq.name} —`, "info");
  try {
    for (let i = 0; i < seq.steps.length; i++) {
      if (signal.aborted) throw new DOMException("Aborted", "AbortError");
      const s = seq.steps[i];
      h.step(i, null);
      const ts = Date.now();
      let r: Omit<Result, "id" | "name" | "kind" | "ms">;
      try {
        if (mainsOn && !(await bench.interlock())) throw new Error("The lid opened with AC mains on");
        r = await doStep(s, bench, h, signal);
        if (s.kind === "mains" && r.status === "info") mainsOn = !!s.on;
      } catch (e) {
        if ((e as Error).name === "AbortError") throw e;
        r = { status: "error", note: (e as Error).message };
      }
      const res: Result = { id: s.id, name: s.name, kind: s.kind, ms: Date.now() - ts, ...r };
      results.push(res);
      h.step(i, res);
      if ((res.status === "fail" || res.status === "error") && (seq.stopOnFail || s.kind === "interlock" || res.status === "error")) {
        h.log(`Stopped at "${s.name}"`, "warn");
        break;
      }
    }
  } catch (e) {
    if ((e as Error).name !== "AbortError") throw e;
    aborted = true;
    h.log("Aborted by the operator", "warn");
  } finally {
    h.log("Making the bench safe: AC off, supplies off, relays open", "info");
    await bench.safe();
  }
  const pass = !aborted && results.length === seq.steps.length && results.every((r) => r.status === "pass" || r.status === "info");
  h.log(aborted ? "ABORTED" : pass ? "PASS" : "FAIL", pass ? "info" : "warn");
  return { serial, started: new Date(t0).toISOString(), seconds: (Date.now() - t0) / 1000, pass, aborted, results };
}
