/** Shared pieces of the two DC-DC lessons (buck and boost). */
import type { ScopeProps } from "@primer/kit";
import type { Converter, Phase } from "../circuits";
import { SLOW } from "../circuits";

export interface DcSim {
  c: Converter;
  p: number | undefined;
  phase: Phase | null;
  x: number | undefined;
  [k: string]: unknown;
}

/** Where we are in the slowed-down switching cycle. The scope shows 3 periods. */
export function clock(c: Converter, t: number, running: boolean) {
  if (!running) return { p: undefined, phase: null, x: undefined };
  const p = (t / SLOW) % 1;
  const x = ((t / SLOW) % 3) / 3;
  return { p, phase: c.phase(p), x };
}

const per = (f: (p: number) => number) => (x: number) => f((x * 3) % 1);

/** The scope over the stage, probes matching the test points on the board. */
export function converterScope(c: Converter, x: number | undefined, vin: number, title: string): ScopeProps {
  return {
    title,
    cursor: x,
    axis: ["time →", "3 switching periods · 30 µs, slowed down"],
    traces: [
      { tp: "Q1", label: "Gate", unit: "", color: "cyan", fn: per((p) => (c.phase(p) === "on" ? 1 : 0)), min: -0.2, max: 1.2, digits: 0 },
      { tp: "TP1", label: "Switch node", unit: "V", color: "coral", fn: per(c.vsw) },
      { tp: "I1", label: "Inductor", unit: "A", color: "amber", fn: per(c.il) },
      { tp: "TP2", label: "Vout", unit: "V", color: "green", fn: () => c.vout, min: 0, max: Math.max(vin, c.vout) * 1.15 },
    ],
  };
}

export const modeText = (c: Converter) => (c.ccm ? "continuous (CCM)" : "discontinuous (DCM)");
