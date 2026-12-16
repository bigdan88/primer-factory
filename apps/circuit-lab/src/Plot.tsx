import { assign, channels, measure, probeUnit, probeName } from "./probes";
import { FlowCursor, FreezeTime } from "./Timeline";
import { network, netName } from "./network";
import { useContext, useMemo, useEffect, useRef, useState } from "react";
import { Icon, useDemoReading } from "@primer/kit";
import { mean, rms, span, watts, type Result } from "./solver";
import type { Design } from "./model";

function fmt(v: number, unit: string) {
  if (Math.abs(v) < 1e-6) return "0 " + unit;
  if (Math.abs(v) < 0.1) return +(v * 1000).toPrecision(3) + " m" + unit;
  return +v.toPrecision(4) + " " + unit;
}
export function download(data: BlobPart, name: string, type: string) {
  const href = URL.createObjectURL(new Blob([data], { type }));
  const link = document.createElement("a");
  link.href = href;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(href), 5000);
}
function axis(data: (number[] | undefined)[]) {
  const values = data.flatMap((a) => a ?? []);
  const high = Math.max(0, ...values),
    low = Math.min(0, ...values);
  const span = Math.max(0.00001, high - low);
  const base = 10 ** Math.floor(Math.log10(span / 4));
  const step = ([1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((k) => k * base * 4 >= span) ?? 10) * base;
  const min = Math.floor(low / step) * step;
  const max = Math.max(min + step, Math.ceil(high / step) * step);
  const y = (v: number) => 6 + (148 * (max - v)) / (max - min);
  return { y, rows: Array.from({ length: Math.round((max - min) / step) + 1 }, (_, i) => max - step * i) };
}
type Props = {
  capture: React.MutableRefObject<(() => void) | undefined>;
  d: Design;
  change: (d: Design) => void;
  r: Result;
  cycles: number;
  setCycles: (v: number) => void;
  startup: boolean;
  setStartup: (v: boolean) => void;
};
export function Plot({ capture, d, change, r, cycles, setCycles, startup, setStartup }: Props) {
  const [what, setWhat] = useState<"volts" | "amps" | "power">("volts");
  const [cursor, setCursor] = useState<number>();
  const [fixed, pin] = useState<number>();
  const freeze = useContext(FreezeTime);
  useEffect(() => freeze(fixed), [fixed, freeze]);
  const [ref, setRef] = useState<{ y: number[]; dt: number; unit: string; label: string }>();
  const chart = useRef<SVGSVGElement>(null);
  const signals = useMemo(
    () =>
      channels.map((id) => {
        const p = d.probes?.[id],
          t = r.traces[d[id]];
        const unit = p ? probeUnit(p) : what === "volts" ? "V" : what === "amps" ? "A" : "W";
        const line = p
          ? measure(d, r, p)
          : !t
            ? undefined
            : what === "power"
              ? t.volts.map((v, i) => v * t.amps[i])
              : t[what];
        return { line, unit, label: p ? probeName(p) : d[id] };
      }),
    [d, r, what],
  );
  const [{ line: a, unit: ua }, { line: b, unit: ub }] = signals;
  const mixed = !!(a && b && ua !== ub);
  const length = (b || a || []).length;
  const duration = r.dt * (length - 1);
  const [scale, timeUnit] =
    duration >= 1
      ? ([1, "s"] as const)
      : duration >= 0.001
        ? ([1e3, "ms"] as const)
        : duration >= 1e-6
          ? ([1e6, "µs"] as const)
          : ([1e9, "ns"] as const);
  const time = (i: number) => +(i * r.dt * scale).toPrecision(4) + " " + timeUnit;
  useEffect(() => {
    setRef(undefined);
    pin(undefined);
  }, [ub, r.dt, cycles, startup]);
  const ghost = b && ref && ref.unit === ub && ref.dt === r.dt ? ref.y.slice(0, length) : undefined;
  function hold() {
    if (b?.length) setRef({ y: b, dt: r.dt, unit: ub, label: signals[1].label });
  }
  useEffect(() => {
    capture.current = hold;
    return () => {
      capture.current = undefined;
    };
  });
  const before = ghost?.length ? span(ghost) : 0;
  const after = b?.length ? span(b) : 0;
  const percentage = before > 1e-8 ? ((after - before) * 100) / before : null;
  useDemoReading(
    "Channel B · peak to peak",
    b?.length
      ? (ghost && ref ? fmt(before, ub) + " → " : "") +
          fmt(after, ub) +
          (percentage !== null ? "  (" + (percentage > 0 ? "+" : "") + +percentage.toFixed(1) + "%)" : "")
      : "",
  );
  const left = axis(mixed ? [a] : [a, b, ghost]);
  const right = mixed ? axis([b, ghost]) : left;
  const points = (arr: number[], scale: ReturnType<typeof axis>) =>
    arr.map((v, i) => ((i * 900) / (length - 1)).toFixed(2) + "," + scale.y(v).toFixed(2)).join(" ");
  const { y, rows } = left;
  const pct = fixed ?? cursor;
  const j = pct === undefined ? undefined : Math.round(pct * (length - 1));
  const net = useMemo(() => network(d), [d]);
  function channel(id: "input" | "output", label: string) {
    const { unit, label: name } = signals[id === "input" ? 0 : 1];
    const probe = d.probes?.[id];
    const index = probe?.kind === "V" ? net.node.get(probe.a) : undefined;
    const signal = index === undefined ? name : netName(net.labels, index);
    return (
      <label className={"channel " + id}>
        <b>{label}</b>
        <select
          aria-label={"Channel " + label}
          title={unit + " · " + signal + (signal !== name ? " · " + name : "")}
          value={probe ? "probe" : d[id]}
          onChange={(e) => {
            if (e.target.value !== "probe") change(assign(d, id, e.target.value));
          }}
        >
          {probe && <option value="probe">{signal}</option>}
          <option value="">Off</option>
          {d.parts.map((p) => (
            <option key={p.id} value={p.id}>
              {p.id}
            </option>
          ))}
        </select>
        <em>{unit}</em>
      </label>
    );
  }
  function csv() {
    const lines = [
      [
        "time_s",
        signals[0].label + "_" + ua,
        signals[1].label + "_" + ub,
        ...(ghost ? ["held_" + ref!.label + "_" + ub] : []),
      ].join(","),
    ];
    for (let i = 0; i < length; i++)
      lines.push([i * r.dt, a?.[i], b?.[i], ...(ghost ? [ghost[i]] : [])].join(","));
    download(lines.join("\n"), "circuit-traces.csv", "text/csv");
  }
  const signal = b ?? a;
  const channelId = b ? "output" : "input";
  const unit = b ? ub : ua;
  const stats = signal
    ? [
        ["RMS", fmt(rms(signal), unit)],
        ["Mean", fmt(mean(signal), unit)],
        ["Pk–pk", fmt(span(signal), unit)],
        d.probes?.[channelId] || what === "power"
          ? ["Peak", fmt(Math.max(...signal.map(Math.abs)), unit)]
          : ["Power", fmt(watts(r.traces[d[channelId]]), "W")],
      ]
    : [];
  return (
    <section className="scope-box">
      <div className="scope-row">
        <h2>
          <Icon name="wave" />
          Oscilloscope
        </h2>
        {channel("input", "A")}
        {channel("output", "B")}
        <div className="scope-modes">
          <select
            aria-label="Quantity"
            title="Measurement for component channels. Placed probes keep their own units."
            hidden={!!d.probes?.input && !!d.probes?.output}
            value={what}
            onChange={(e) => setWhat(e.target.value as typeof what)}
          >
            <option value="volts">Voltage</option>
            <option value="amps">Current</option>
            <option value="power">Power</option>
          </select>
          <select aria-label="Time span" value={cycles} onChange={(e) => setCycles(+e.target.value)}>
            {[1, 2, 3, 5, 10].map((n) => (
              <option key={n} value={n}>
                {n} {n === 1 ? "cycle" : "cycles"}
              </option>
            ))}
          </select>
          <button
            aria-pressed={startup}
            onClick={() => setStartup(!startup)}
            title="Start at time zero, including configured initial capacitor voltages and winding currents"
          >
            Startup
          </button>
          <button
            disabled={!b && !ref}
            title="Keep a dashed copy of B for comparison at the same time scale"
            aria-pressed={!!ref}
            onClick={() => (ref ? setRef(undefined) : hold())}
          >
            {ref ? "Clear hold" : "Hold B"}
          </button>
          <button disabled={!length} onClick={csv} title="Download measurements">
            CSV ↓
          </button>
        </div>
      </div>
      {ghost && ref && (
        <div className="held-delta">
          <span>Held {ref.label}</span>
          <span>Live {signals[1].label}</span>
          <b>Peak to peak</b>
          <strong>
            {fmt(before, ub)} → {fmt(after, ub)}
          </strong>
          {percentage !== null && (
            <em>
              {percentage > 0.05 ? "+" : ""}
              {+percentage.toFixed(1)}%
            </em>
          )}
        </div>
      )}
      {length ? (
        <div className="plot-wrap">
          <div className={"plot" + (mixed ? " mixed" : "")}>
            <svg
              ref={chart}
              viewBox="0 0 900 160"
              preserveAspectRatio="none"
              role="img"
              aria-label={"Simulated " + (a ? ua : "") + " " + (b ? ub : "") + " versus time"}
              onClick={(e) => {
                const box = e.currentTarget.getBoundingClientRect();
                pin(
                  fixed === undefined
                    ? Math.max(0, Math.min(1, (e.clientX - box.left) / box.width))
                    : undefined,
                );
              }}
              onPointerMove={(e) => {
                const box = chart.current!.getBoundingClientRect();
                setCursor(Math.min(1, Math.max(0, (e.clientX - box.left) / box.width)));
              }}
              onPointerLeave={() => setCursor(undefined)}
            >
              {Array.from({ length: 21 }, (_, i) => (
                <path key={i} d={"M" + 45 * i + " 0v160"} stroke={i % 2 ? "#26384a" : "#35465b"} />
              ))}
              {rows.map((v) => (
                <path key={v} d={"M0 " + y(v) + "h900"} stroke={Math.abs(v) < 1e-9 ? "#6c849a" : "#35465b"} />
              ))}
              {[ghost, a, b].map(
                (arr, i) =>
                  arr && (
                    <polyline
                      key={i}
                      fill="none"
                      stroke={["#e1dcfb", "#ff9964", "#62eed1"][i]}
                      strokeWidth={i === 2 ? 2.6 : 1.9}
                      strokeDasharray={i === 0 ? "5 5" : undefined}
                      strokeLinejoin="round"
                      vectorEffect="non-scaling-stroke"
                      points={points(arr, i === 1 ? left : right)}
                    />
                  ),
              )}
              {j === undefined && <FlowCursor />}
              {j !== undefined && (
                <path d={"M" + (900 * j) / (length - 1) + " 0v160"} stroke="white" strokeDasharray="4 3" />
              )}
            </svg>
            {rows.map((v) => (
              <span className="y-label" key={v} style={{ top: y(v) / 1.6 + "%" }}>
                {fmt(v, a ? ua : ub)}
              </span>
            ))}
            {mixed &&
              right.rows.map((v) => (
                <span className="right-axis" key={v} style={{ top: right.y(v) / 1.6 + "%" }}>
                  {fmt(v, ub)}
                </span>
              ))}
            {Array.from({ length: 6 }, (_, i) => (
              <span
                key={i}
                className={i === 0 || i === 5 || i === 2 ? "x-label" : "x-label alt"}
                style={{ left: 20 * i + "%" }}
              >
                {time(((length - 1) * i) / 5)}
              </span>
            ))}
            {j !== undefined && (
              <strong style={{ left: Math.max(22, Math.min(78, pct! * 100)) + "%" }}>
                {fixed !== undefined ? "◆ " : ""}
                {time(j)} {a && <i>A {fmt(a[j], ua)}</i>} {b && <i>B {fmt(b[j], ub)}</i>}
                {ghost && <i style={{ color: "#ded4ff" }}>Held {fmt(ghost[j], ub)}</i>}
              </strong>
            )}
          </div>
          <div className="stats">
            {stats.map(([label, value]) => (
              <div key={label}>
                <small>
                  {b ? "B" : "A"} · {label}
                </small>
                <b>{value}</b>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="no-plot">Choose a component or place a probe on the schematic.</div>
      )}
    </section>
  );
}
