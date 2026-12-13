/**
 * Runs a sequence on a bench. Whatever happens (pass, fail, an instrument error, Abort)
 * the bench is made safe at the end: AC off, supplies off, relays open.
 * Before AC mains goes on, and before every step while it is on, the lid must read closed.
 * Where something senses mains, every switch is checked: AC on must read live, AC off must
 * read dead, and after a run that used mains it must read dead (a welded contactor otherwise).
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
/** wait after switching mains before reading it back */
export const SETTLE_MS = 250;
const DEAD_NOTE = "Mains is still live after switching off: the contactor may be welded. Keep the lid shut, switch the station off at its isolator and check the contactor before anyone touches the fixture.";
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
      // a contactor closes in tens of ms; then read back what the switch did
      await sleep(SETTLE_MS, signal);
      const sense = await bench.acSense();
      if (sense && sense.live !== !!s.on) return s.on
        ? { status: "fail", value: "no AC at the board", note: "Switched on, but mains isn't there. Check the fuse, the RCD, the e-stop and the contactor." }
        : { status: "error", value: `AC still live${sense.volts != null ? ` (${fmt(sense.volts, "V")})` : ""}`, note: DEAD_NOTE };
      return { status: "info", value: `AC ${s.on ? "on" : "off"}${sense ? `, reads ${sense.live ? "live" : "dead"}${sense.volts != null ? ` (${fmt(sense.volts, "V")})` : ""}` : ""}` };
    }
    case "acCurrent": {
      const a = await bench.acAmps();
      return { status: hasLimits(s) ? (within(a, s) ? "pass" : "fail") : "info", value: fmt(a, "A") + " rms", limits: limitsOf(s, "A"), num: a, lo: s.min, hi: s.max, unit: "A" };
    }
    case "acVolts": {
      const sense = await bench.acSense();
      if (!sense) return { status: "error", note: "Nothing senses mains: set up voltage detection on the Bench page." };
      const want = s.on !== false;
      const v = sense.volts;
      const value = `${sense.live ? "live" : "dead"}${v != null ? ` · ${fmt(v, "V")} rms` : ""}`;
      if (sense.live !== want) return want
        ? { status: "fail", value, limits: "live", note: "Mains isn't there. Check the fuse, the RCD, the e-stop and the contactor." }
        : { status: "error", value, limits: "dead", note: DEAD_NOTE };
      // limits apply only to a live reading from a sensor that measures volts
      if (want && v != null && hasLimits(s)) return { status: within(v, s) ? "pass" : "fail", value, limits: limitsOf(s, "V"), num: v, lo: s.min, hi: s.max, unit: "V" };
      return { status: "pass", value, limits: want ? "live" : "dead", ...(v != null ? { num: v, unit: "V" } : {}) };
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
  let mainsOn = false, usedMains = false, aborted = false;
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
        if (s.kind === "mains") { usedMains = true; if (r.status === "info") mainsOn = !!s.on; }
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
    // the last word on mains: dead after the run, whatever happened in it
    if (usedMains) {
      try {
        await sleep(SETTLE_MS);
        const sense = await bench.acSense();
        if (sense?.live) {
          results.push({ id: "ac-dead", name: "Mains off after the run", kind: "acVolts", status: "error", ms: 0, value: `AC still live${sense.volts != null ? ` (${fmt(sense.volts, "V")})` : ""}`, limits: "dead", note: DEAD_NOTE });
          h.log(`DANGER: ${DEAD_NOTE}`, "warn");
        }
      } catch (e) { h.log(`Couldn't check mains is off: ${(e as Error).message}`, "warn"); }
    }
  }
  const pass = !aborted && results.length >= seq.steps.length && results.every((r) => r.status === "pass" || r.status === "info");
  h.log(aborted ? "ABORTED" : pass ? "PASS" : "FAIL", pass ? "info" : "warn");
  return { serial, started: new Date(t0).toISOString(), seconds: (Date.now() - t0) / 1000, pass, aborted, results };
}
