import { devices, terminalNames, part, type Kind, type Part } from "../../../apps/circuit-lab/src/model.ts";
import { catalog } from "../../../apps/circuit-lab/src/catalog.ts";
import { limits } from "../../../apps/circuit-lab/src/projects.ts";
import type { Component } from "./types.ts";

const scales: Record<string, Record<string, number>> = {
  Ω: { Ω: 1, ohm: 1, kohm: 1e3, kΩ: 1e3, Mohm: 1e6, MΩ: 1e6, mohm: 1e-3 },
  µF: { µF: 1, uF: 1, nF: 0.001, pF: 1e-6, F: 1e6, mF: 1e3 },
  mH: { mH: 1, H: 1e3, uH: 0.001, µH: 0.001, nH: 1e-6 },
  mA: { mA: 1, A: 1e3, uA: 0.001, µA: 0.001 },
  µA: { µA: 1, uA: 1, mA: 1e3, A: 1e6 },
  V: { V: 1, mV: 0.001 },
  mV: { mV: 1, V: 1e3 },
  "V RMS": { "V RMS": 1, Vrms: 1, mVrms: 0.001 },
  β: { β: 1, beta: 1 },
  "°": { "°": 1, deg: 1 },
};
export const units = (k: Kind) => {
  const unit = devices[k][2] || (k === "sw" ? "state" : "none");
  return { unit, factors: scales[unit] ?? { [unit]: 1 } };
};
export const namedPins = (p: Part) => terminalNames(p).map((n) => n.replaceAll("−", "-"));
export const timed = (k: Kind) => ["pulse", "ac", "pwm"].includes(k);
export function listComponents(): Component[] {
  return (Object.keys(devices) as Kind[]).map((k) => {
    const [name, , , , lo, hi, , description] = devices[k];
    const [min, max] = limits[k] ?? [lo, hi];
    const { unit, factors } = units(k);
    return {
      kind: k,
      name,
      pins: namedPins(part(k, "X", 0, 0)),
      min,
      max,
      unit,
      units: Object.keys(factors),
      description,
      requiresHz: timed(k),
      profiles: catalog[k].map((p) => ({ ...p, values: { ...p.values }, stated: [...p.stated] })),
    };
  });
}
