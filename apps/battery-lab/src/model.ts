export type Group = { soc: number; health: number };
export type Pack = {
  series: number;
  parallel: number;
  amps: number;
  capacity: number;
  groups: Group[];
  charging: boolean;
  balance: boolean;
};
export const fresh = (): Group[] => Array.from({ length: 6 }, () => ({ soc: 90, health: 100 }));
export const packDefaults: Pack = {
  series: 4,
  parallel: 2,
  amps: 3,
  capacity: 3,
  groups: fresh(),
  charging: false,
  balance: false,
};
export const sampleCount = 360;
// Illustrative open-circuit voltage curve. Parallel cells in a group are identical.
const curve = [3.0, 3.42, 3.55, 3.62, 3.67, 3.71, 3.76, 3.83, 3.94, 4.07, 4.2];
export function ocv(percent: number) {
  const x = Math.max(0, Math.min(100, percent)) / 10,
    i = Math.min(9, Math.floor(x));
  return curve[i] + (x - i) * (curve[i + 1] - curve[i]);
}

export function cycle(pack: Pack) {
  const { series, parallel, amps, capacity, charging, balance } = pack;
  const active = (balance ? equalize(pack) : pack).groups.slice(0, series);
  const caps = active.map((g) => (capacity * parallel * g.health) / 100);
  const resistances = active.map((g) => (0.045 * (1 + (100 - g.health) / 50)) / parallel);
  const polarity = charging ? 1 : -1;
  const lengths = active.map((g, i) => ((charging ? 100 - g.soc : g.soc) * caps[i]) / 100);
  const limiting = lengths.indexOf(Math.min(...lengths));
  const hours = lengths[limiting] / amps;
  const samples = Array.from({ length: sampleCount + 1 }, (_, index) => {
    const t = (index / sampleCount) * hours;
    const soc = active.map((g, i) => Math.max(0, Math.min(100, g.soc + (polarity * 100 * t * amps) / caps[i])));
    const volts = soc.map((s, i) => ocv(s) + polarity * amps * resistances[i]);
    const voltage = volts.reduce((sum, v) => sum + v, 0);
    return { t, soc, volts, voltage, power: voltage * amps };
  });
  const wattHours = samples
    .slice(1)
    .reduce((sum, s, i) => sum + ((s.power + samples[i].power) * hours) / (2 * sampleCount), 0);
  return {
    hours,
    limiting,
    samples,
    caps,
    wattHours,
    heat: amps ** 2 * resistances.reduce((s, r) => s + r, 0),
    balanced: balance,
  };
}

// Lossless redistribution of stored charge, weighted by available capacity.
// This ideal comparison is applied before the cycle, not during it.
export function equalize(pack: Pack) {
  const groups = pack.groups.slice(0, pack.series);
  const soc = groups.reduce((a, g) => a + g.soc * g.health, 0) / groups.reduce((a, g) => a + g.health, 0);
  return { ...pack, groups: pack.groups.map((g, i) => (i < pack.series ? { ...g, soc } : g)) };
}
