// Use native units for linear sliders, including every range starting at zero.
// Wide positive ranges use a log scale. Collapse repeated rounded values so
// each keyboard step moves by at least one representable unit.
export function logStops(min: number, max: number, step: number): number[] | null {
  if (min <= 0 || max / min <= 200) return null;
  const stops = [min];
  for (let i = 1; i < 1000; i++) {
    const raw = min * (max / min) ** (i / 1000);
    const value = Number((min + Math.round((raw - min) / step) * step).toPrecision(10));
    if (value > stops[stops.length - 1] && value < max) stops.push(value);
  }
  stops.push(max);
  return stops;
}

export function nearestStop(stops: number[], value: number) {
  const hi = stops.findIndex((v) => v >= value);
  if (hi < 0) return stops.length - 1;
  return hi > 0 && value - stops[hi - 1] < stops[hi] - value ? hi - 1 : hi;
}
