import { readFile } from "../../../apps/circuit-lab/src/projects.ts";
import { simulate as solve, mean, rms } from "../../../apps/circuit-lab/src/solver.ts";
import { measure, probeUnit } from "../../../apps/circuit-lab/src/probes.ts";
import { stage } from "./transfer.ts";
import type { Launch, Ready, Trace, Simulation, Preparation, Component } from "./types.ts";
import { prepare as compile } from "./compile.ts";
import { fromObservations as convert } from "./observations.ts";
import { listComponents as registry } from "./registry.ts";
export type * from "./types.ts";
export const version = "1.0.0";
/** All models, exact logical pin names, unit conversions and supported profile IDs. */
export function listComponents(): Component[] {
  return registry();
}
/** Validate a normalized circuit and produce a portable editable project. */
export function prepare(circuit: unknown): Preparation {
  return compile(circuit);
}
/** Combine private extraction results with the trusted parts table and an approved bench. */
export function fromObservations(source: unknown, observations: unknown, setup: unknown): Preparation {
  return convert(source, observations, setup);
}
/** Local synchronous transient simulation. Times are in seconds. */
export function simulate(ready: Ready, options: { cycles?: number; startup?: boolean } = {}): Simulation {
  try {
    const { cycles = 3, startup = false } = options;
    if (!Number.isInteger(cycles) || cycles < 1 || cycles > 10 || typeof startup !== "boolean")
      throw Error("Use 1–10 whole cycles and a boolean startup flag.");
    const d = readFile(ready.projectJSON);
    const result = solve(d, cycles, startup);
    function channel(key: "input" | "output"): Trace {
      const p = d.probes?.[key];
      const samples = p && measure(d, result, p);
      if (!p || !samples?.length || !samples.every(Number.isFinite))
        throw Error(result.warnings.join(" ") || "Missing trace for " + key + ".");
      return {
        samples,
        unit: probeUnit(p),
        min: Math.min(...samples),
        max: Math.max(...samples),
        mean: mean(samples),
        rms: rms(samples),
      };
    }
    return {
      status: "ok",
      A: channel("input"),
      B: channel("output"),
      dt: result.dt,
      startTime: result.startTime,
      warnings: [...ready.warnings, ...result.warnings],
    };
  } catch (e) {
    return {
      status: "failed",
      issues: [{ code: "simulation", path: "simulate", message: (e as Error).message }],
    };
  }
}
/** Call directly inside a click handler. Use an HTTPS or localhost same-origin deployment. */
export function launch(ready: Ready, labUrl = "/circuit-lab/index.html"): Launch {
  let tab: Window | null = null;
  try {
    if (typeof window === "undefined" || !window.isSecureContext || !/^https?:$/.test(location.protocol))
      throw Error("Open this app over HTTPS or localhost.");
    const url = new URL(labUrl, location.href);
    if (
      url.origin !== location.origin ||
      url.protocol !== location.protocol ||
      url.username ||
      url.password ||
      url.search ||
      url.hash
    )
      throw Error("Use a same-origin lab URL without credentials, query or fragment.");
    readFile(ready.projectJSON);
    tab = window.open("about:blank", "_blank");
    if (!tab) throw Error("Allow pop-ups for this site or download the project.");
    tab.opener = null;
    url.hash = stage(tab, ready.projectJSON);
    tab.location.replace(url.href);
    return { status: "opened" };
  } catch (e) {
    tab?.close();
    return { status: "blocked", message: (e as Error).message };
  }
}
