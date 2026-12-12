import { useEffect, useRef, useState } from "react";
import { Icon } from "@primer/kit";
import { mean, rms, span, watts, type Result } from "./solver";
import type { Design } from "./model";

function fmt(v: number, unit: string) {
  if (Math.abs(v) < 1e-6) return "0 " + unit;
  if (Math.abs(v) < 0.1) return +(v * 1000).toPrecision(3) + " m" + unit;
  return +v.toPrecision(4) + " " + unit;
}
export function download(data: string, name: string, type: string) {
  const href = URL.createObjectURL(new Blob([data], { type }));
  const link = document.createElement("a");
  link.href = href;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(href), 5000);
}
type Props = {
  d: Design;
  change: (d: Design) => void;
  r: Result;
  cycles: number;
  setCycles: (v: number) => void;
  startup: boolean;
  setStartup: (v: boolean) => void;
};
export function Plot({ d, change, r, cycles, setCycles, startup, setStartup }: Props) {
  const [what, setWhat] = useState<"volts" | "amps">("volts");
  const [cursor, setCursor] = useState<number>();
  const [ref, setRef] = useState<{ y: number[]; dt: number; what: string }>();
  const chart = useRef<SVGSVGElement>(null);
  const a = r.traces[d.input]?.[what],
    b = r.traces[d.output]?.[what];
  const unit = what === "volts" ? "V" : "A";
  const time = (i: number) => +(i * r.dt * 1000).toFixed(3);
  const length = (b || a || []).length;
  useEffect(() => {
    setRef(undefined);
  }, [what, r.dt, cycles]);
  const ghost = ref && ref.what === what && ref.dt === r.dt ? ref.y.slice(0, length) : undefined;
  const values = [...(a || []), ...(b || []), ...(ghost || [])];
  const high = Math.max(0, ...values),
    low = Math.min(0, ...values);
  const spanY = Math.max(high - low, 0.001),
    pow = 10 ** Math.floor(Math.log10(spanY / 4));
  const step = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].map((k) => pow * k).find((i) => i * 4 >= spanY) ?? pow * 10;
  const max = high - low < 0.001 ? 0.001 : Math.ceil(high / step) * step;
  const min = high - low < 0.001 ? -0.001 : Math.floor(low / step) * step;
  const y = (v: number) => 6 + (148 * (max - v)) / (max - min);
  const points = (arr: number[]) =>
    arr.map((v, i) => ((i * 900) / (length - 1)).toFixed(2) + "," + y(v).toFixed(2)).join(" ");
  const rows = Array.from({ length: Math.round((max - min) / step) + 1 }, (_, i) => max - step * i);
  const j = cursor === undefined ? undefined : Math.round(cursor * (length - 1));
  function channel(id: "input" | "output", label: string) {
    const line = id === "input" ? a : b;
    return (
      <label className={"channel " + id}>
        <b>{label}</b>
        <select aria-label={"Channel " + label} value={d[id]} onChange={(e) => change({ ...d, [id]: e.target.value })}>
          <option value="">Off</option>
          {d.parts.map((p) => (
            <option key={p.id} value={p.id}>
              {p.id}
            </option>
          ))}
        </select>
        {j !== undefined && line && <span>{fmt(line[j], unit)}</span>}
      </label>
    );
  }
  function csv() {
    const lines = [["time_s", d.input + "_" + unit, d.output + "_" + unit].join(",")];
    for (let i = 0; i < length; i++) lines.push([i * r.dt, a?.[i], b?.[i]].join(","));
    download(lines.join("\n"), "circuit-traces.csv", "text/csv");
  }
  const stats = b
    ? [
        ["RMS", fmt(rms(b), unit)],
        ["Mean", fmt(mean(b), unit)],
        ["Pk–pk", fmt(span(b), unit)],
        ["Power", fmt(watts(r.traces[d.output]), "W")],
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
          <select aria-label="Quantity" value={what} onChange={(e) => setWhat(e.target.value as typeof what)}>
            <option value="volts">Voltage</option>
            <option value="amps">Current</option>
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
            title="Start with uncharged capacitors and zero inductor currents"
          >
            Startup
          </button>
          <button
            disabled={!b && !ref}
            title="Keep a dashed copy of B for comparison at the same time scale"
            aria-pressed={!!ref}
            onClick={() => setRef(ref ? undefined : { y: b!, dt: r.dt, what })}
          >
            {ref ? "Clear hold" : "Hold B"}
          </button>
          <button disabled={!length} onClick={csv} title="Download measurements">
            CSV ↓
          </button>
        </div>
      </div>
      {length ? (
        <div className="plot-wrap">
          <div className="plot">
            <svg
              ref={chart}
              viewBox="0 0 900 160"
              preserveAspectRatio="none"
              role="img"
              aria-label={"Simulated " + what + " versus time"}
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
                      points={points(arr)}
                    />
                  ),
              )}
              {j !== undefined && (
                <path d={"M" + (900 * j) / (length - 1) + " 0v160"} stroke="white" strokeDasharray="4 3" />
              )}
            </svg>
            {rows.map((v) => (
              <span className="y-label" key={v} style={{ top: y(v) / 1.6 + "%" }}>
                {fmt(v, unit)}
              </span>
            ))}
            {Array.from({ length: 6 }, (_, i) => (
              <span
                key={i}
                className={i === 0 || i === 5 || i === 2 ? "x-label" : "x-label alt"}
                style={{ left: 20 * i + "%" }}
              >
                {time(((length - 1) * i) / 5)} ms
              </span>
            ))}
            {j !== undefined && (
              <strong style={{ left: Math.max(7, Math.min(93, cursor! * 100)) + "%" }}>{time(j)} ms</strong>
            )}
          </div>
          <div className="stats">
            {stats.map(([label, value]) => (
              <div key={label}>
                <small>B · {label}</small>
                <b>{value}</b>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="no-plot">Choose a component on A or B to see its trace.</div>
      )}
    </section>
  );
}
