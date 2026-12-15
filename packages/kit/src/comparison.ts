export type Line = { name: string; color: string; samples: number[]; dash?: boolean };
export type PlotState = { lines: Line[]; xUnit: string; yUnit: string; end: number; cursor: number };
export type Capture = { readings: [string, string][]; plots: Map<string, PlotState>; subtitle: string; time: string };
export function changeLabel(before: string, after: string) {
  const parse = (v: string) => v.match(/^([+-]?(?:\d+\.?\d*|\.\d+))\s*(.*)$/);
  const a = parse(before),
    b = parse(after);
  if (!a || !b || !Number.isFinite(+a[1]) || !Number.isFinite(+b[1])) return "";
  const factor = (unit: string) => (unit === "mV" ? 0.001 : 1);
  const volts = (s: string) => s === "V" || s === "mV";
  if (a[2] !== b[2] && !(volts(a[2]) && volts(b[2]))) return "";
  const delta = +b[1] - (+a[1] * factor(a[2])) / factor(b[2]);
  if (Math.abs(delta) < 1e-7) return "";
  return (delta > 0 ? "+" : "−") + +Math.abs(delta).toPrecision(3) + (b[2] === "%" ? " pp" : "");
}

// A long table keeps samples from different time, speed or frequency scales
// on their own axes. Consumers never have to infer the sampling interval.
export function traceCSV(live: Capture, held?: Capture) {
  const table: (string | number)[][] = [
    ["run", "setup", "playhead", "kind", "plot", "series", "x", "x_unit", "value", "unit"],
  ];
  function add(run: string, cap: Capture) {
    for (const [label, reading] of cap.readings) {
      const match = reading.match(/^([+-]?[\d.]+)\s*(.*)$/);
      table.push([
        run,
        cap.subtitle,
        cap.time,
        "meter",
        "",
        label,
        "",
        "",
        match ? match[1] : reading,
        match?.[2] ?? "",
      ]);
    }
    for (const [title, p] of cap.plots) {
      for (const l of p.lines)
        l.samples.forEach((v, i) => {
          table.push([
            run,
            cap.subtitle,
            cap.time,
            "sample",
            title,
            l.name,
            (i * p.end) / Math.max(1, l.samples.length - 1),
            p.xUnit,
            v,
            p.yUnit,
          ]);
        });
    }
  }
  if (held) add("held", held);
  add("live", live);
  return table
    .map((row) =>
      row.map((cell) => (typeof cell === "number" ? cell : '"' + cell.replaceAll('"', '""') + '"')).join(","),
    )
    .join("\r\n");
}

export function overlayData(held: PlotState | undefined, xUnit: string, yUnit: string, end: number) {
  if (!held || xUnit !== held.xUnit || !held.end || !end) return;
  if (held.yUnit === yUnit) return held;
  const scale = yUnit === "V" && held.yUnit === "mV" ? 0.001 : yUnit === "mV" && held.yUnit === "V" ? 1000 : 0;
  if (scale)
    return { ...held, yUnit, lines: held.lines.map((l) => ({ ...l, samples: l.samples.map((v) => v * scale) })) };
}
