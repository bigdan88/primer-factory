/**
 * The setup workflow: what's done and what's next, page by page. Pure, so station-check can
 * test it; the app feeds it the current project, sequence, bench and bring-up results.
 */
import type { Sequence, Station } from "./model";
import type { Check } from "./wiring";
import type { CheckResult } from "./bringup";
import type { Project } from "./projects";
import type { View } from "./Lab";

export type StepState = "done" | "todo" | "warn" | "demo";
export interface FlowStep { view: View; label: string; state: StepState; detail: string }

export interface FlowInput {
  project: Project | null;
  seq: Sequence | null;
  st: Station;
  wiring: Check[];
  bringup: Record<string, CheckResult>;
  /** which serial devices are connected right now */
  connected: { psu: boolean; meter: boolean; relay: boolean; uart: boolean };
  /** the connection wizard's last test of each instrument */
  conn?: Partial<Record<"psu" | "meter" | "relay" | "uart" | "mains", { status: "pass" | "warn" | "fail" }>>;
}

const off = (l: string | undefined) => l == null || l === "none" || l === "sim";
export const isAllSim = (st: Station) => st.psu.link === "sim" && st.meter.link === "sim" && st.relay.link === "sim" && st.uart.link === "sim"
  && off(st.mains.link) && off(st.ac?.clamp.link) && off(st.ac?.sense.link);

/** Serial devices the bench settings need that aren't connected (LAN ones go through the bridge instead). */
export function missingLinks(st: Station, c: FlowInput["connected"]): string[] {
  const out: string[] = [];
  if (st.psu.link === "serial" && !c.psu) out.push("the power supply (serial)");
  if (st.meter.link === "numato" && !c.meter) out.push("the ADC module");
  if (st.relay.link === "numato" && !c.relay) out.push("the relay board");
  if (st.uart.link === "serial" && !c.uart) out.push("the board's UART cable");
  return out;
}
export const needsBridge = (st: Station) => st.psu.link === "lan" || st.meter.link === "scanner" || st.meter.link === "dmm-mux" || st.mains.link === "lan"
  || st.ac?.clamp.link === "daq" || st.ac?.clamp.link === "lan" || st.ac?.sense.link === "lan";

const NAMES = { psu: "The power supply", meter: "The meter", relay: "The relay board", uart: "The UART" } as const;
/** Real instruments whose last wizard test failed (a sim one is never tested). */
export const notTalking = (i: FlowInput) => [
  ...(["psu", "meter", "relay", "uart"] as const).filter((r) => i.st[r].link !== "sim" && i.conn?.[r]?.status === "fail").map((r) => NAMES[r]),
  ...(!off(i.st.mains.link) || !off(i.st.ac?.clamp.link) || !off(i.st.ac?.sense.link)) && i.conn?.mains?.status === "fail" ? ["The mains sensing"] : [],
];

export function setupFlow(i: FlowInput): FlowStep[] {
  const steps: FlowStep[] = [];
  const p = i.project;
  steps.push(!p ? { view: "project", label: "Project", state: "todo", detail: "Loading…" }
    : !p.version.trim() ? { view: "project", label: "Project", state: "todo", detail: "Set the board version" }
    : { view: "project", label: "Project", state: "done", detail: `${p.name}` });

  const s = i.seq;
  const limited = s?.steps.filter((x) => (x.kind === "measure" || x.kind === "current") && (x.min != null || x.max != null)).length ?? 0;
  steps.push(!s || !s.steps.length ? { view: "sequence", label: "Sequence", state: "todo", detail: "Add steps" }
    : !limited && !s.steps.some((x) => x.kind === "uart" || x.kind === "prompt") ? { view: "sequence", label: "Sequence", state: "warn", detail: "Nothing can fail: add limits" }
    : { view: "sequence", label: "Sequence", state: "done", detail: `${s.steps.length} steps` });

  const errors = i.wiring.filter((c) => c.level === "error").length, warns = i.wiring.filter((c) => c.level === "warn").length;
  steps.push(errors ? { view: "wiring", label: "Wiring", state: "warn", detail: `${errors} problem${errors > 1 ? "s" : ""} to fix` }
    : { view: "wiring", label: "Wiring", state: "done", detail: warns ? `${warns} note${warns > 1 ? "s" : ""}` : "No problems" });

  const sim = isAllSim(i.st), missing = missingLinks(i.st, i.connected);
  const someSim = !sim && [i.st.psu.link, i.st.meter.link, i.st.relay.link, i.st.uart.link].includes("sim" as never);
  steps.push(sim ? { view: "bench", label: "Bench", state: "demo", detail: "Simulated bench" }
    : missing.length ? { view: "bench", label: "Bench", state: "todo", detail: `Connect ${missing[0]}${missing.length > 1 ? ` and ${missing.length - 1} more` : ""}` }
    : notTalking(i).length ? { view: "bench", label: "Bench", state: "warn", detail: `${notTalking(i)[0]} isn't talking` }
    : someSim ? { view: "bench", label: "Bench", state: "warn", detail: "Some parts still simulated" }
    : { view: "bench", label: "Bench", state: "done", detail: needsBridge(i.st) ? "Connected (LAN needs the bridge)" : "Connected" });

  const rs = Object.values(i.bringup), bad = rs.filter((r) => r.status === "fail" || r.status === "error").length;
  steps.push(sim ? { view: "bringup", label: "Bring-up", state: "demo", detail: "Optional on the simulator" }
    : !rs.length ? { view: "bringup", label: "Bring-up", state: "todo", detail: "Check the instruments" }
    : bad ? { view: "bringup", label: "Bring-up", state: "warn", detail: `${bad} check${bad > 1 ? "s" : ""} failed` }
    : { view: "bringup", label: "Bring-up", state: "done", detail: `${rs.length} checks done` });

  const blocking = steps.filter((x) => x.state === "todo" || (x.state === "warn" && x.view !== "sequence"));
  steps.push(blocking.length ? { view: "run", label: "Run", state: "todo", detail: `${blocking.length} step${blocking.length > 1 ? "s" : ""} above first` }
    : { view: "run", label: "Run", state: "done", detail: sim ? "Ready (simulated)" : "Ready" });
  return steps;
}

/** The step to do next: the first one not done (or Run when everything is). */
export const nextStep = (f: FlowStep[]) => f.find((x) => x.state === "todo" || x.state === "warn") ?? f[f.length - 1];
