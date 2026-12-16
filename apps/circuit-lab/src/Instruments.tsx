import { defaults } from "./parameters";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { type Design, type Part, devices, caption } from "./model";
import { type Result } from "./solver";
import { download } from "./Plot";
const icons = {
  Schematic: "M2 12H6L8 7L12 17L16 7L18 12H22M2 5V19M22 5V19",
  "Bode plot": "M3 3V21H22M6 7H11Q14 7 16 11L21 17M12 12V14M12 17V18",
  "Monte Carlo": "M3 20H21M5 16V13M10 16V5M15 16V8M20 16V14",
  Thermal: "M9 14V5A3 3 0 0 1 15 5V14A5 5 0 1 1 9 14ZM12 10V18M19 6H21M19 10H20",
  Faults: "M2 13H7L10 4L14 20L17 11H22",
  "3D PCB": "M12 2L22 7V17L12 22L2 17V7ZM2 7L12 12L22 7M12 12V22M7 4.5L17 9.5",
};
export type Mode = keyof typeof icons;
export function Modes({ mode, go, faults }: { mode: Mode; go: (m: Mode) => void; faults: number }) {
  return (
    <nav aria-label="Circuit views">
      {(Object.keys(icons) as Mode[]).map((m) => (
        <button key={m} aria-pressed={m === mode} onClick={() => go(m)}>
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinejoin="round"
            strokeLinecap="round"
            width="18"
            height="18"
          >
            <path d={icons[m]} />
          </svg>
          {m}
          {m === "Faults" && !!faults && <i>{faults}</i>}
        </button>
      ))}
    </nav>
  );
}
export type ToolProps = {
  d: Design;
  r: Result;
  selected: string;
  select: (id: string) => void;
  change: (d: Design) => void;
  load: (d: Design) => void;
  go: (m: Mode) => void;
  cycles: number;
  startup: boolean;
  ambient: number;
  seconds: number;
  climate: (t: number) => void;
  elapsed: (t: number) => void;
};
export function patch({ d, change }: ToolProps, id: string, update: Partial<Part>) {
  change({
    ...d,
    parts: d.parts.map((p) => {
      if (p.id !== id) return p;
      if (p.advanced?.enabled) {
        const { lossR, tolerance, ...rest } = update;
        const other: Partial<Part> = rest;
        const values = { ...p.advanced.values };
        if ("lossR" in update && (p.k === "c" || p.k === "l")) {
          // Package reset should preserve electrical settings.
          if (lossR !== undefined) values.series = lossR;
        } else if ("lossR" in update) other.lossR = lossR;
        if (tolerance !== undefined) {
          if (defaults[p.k].spread !== undefined) values.spread = tolerance;
          else other.tolerance = tolerance;
        }
        return { ...p, ...other, advanced: { ...p.advanced, values } };
      }
      return { ...p, ...update };
    }),
  });
}
export function Pick({
  label,
  options,
  value,
  set,
}: {
  label: string;
  options: (string | [string, string])[];
  value: string;
  set: (x: string) => void;
}) {
  return (
    <label>
      {label}
      <select aria-label={label} value={value} onChange={(e) => set(e.target.value)}>
        {options.map((o) =>
          typeof o === "string" ? (
            <option key={o}>{o}</option>
          ) : (
            <option key={o[0]} value={o[0]}>
              {o[1]}
            </option>
          ),
        )}
      </select>
    </label>
  );
}
export function partOptions(d: Design): [string, string][] {
  return d.parts.map((p) => [p.id, p.id + " · " + devices[p.k][0] + " " + caption(p)]);
}
export function Num({
  label,
  v,
  set,
  min = -1e15,
  max = 1e15,
  integer = false,
}: {
  label: string;
  v: number;
  set: (v: number) => void;
  min?: number;
  max?: number;
  integer?: boolean;
}) {
  const [draft, type] = useState<string>();
  const commit = () => {
    if (draft !== undefined && draft.trim() && Number.isFinite(+draft))
      set(Math.min(max, Math.max(min, integer ? Math.round(+draft) : +draft)));
    type(undefined);
  };
  return (
    <label>
      {label}
      <input
        type="number"
        value={draft ?? v}
        min={min}
        max={max}
        step={integer ? 1 : "any"}
        onChange={(e) => type(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
        }}
      />
    </label>
  );
}
export function Panel({
  title,
  description,
  children,
  rail,
  r,
}: {
  title: string;
  description: string;
  children: ReactNode;
  rail: ReactNode;
  r?: Result;
}) {
  return (
    <section className="studio workspace">
      <aside className="box settings">
        <h2>{title}</h2>
        <p>{description}</p>
        {rail}
      </aside>
      <div className="output-pane">
        {!!r?.warnings.length && (
          <p role="status" className="warn">
            {r.warnings.join(" ")}
          </p>
        )}
        {children}
      </div>
    </section>
  );
}
export const fmt = (v: number, n = 4) => (!Number.isFinite(v) ? "—" : String(+v.toPrecision(n)));
export const hz = (v: number) => (v >= 1e6 ? fmt(v / 1e6) + " MHz" : v >= 1e3 ? fmt(v / 1e3) + " kHz" : fmt(v) + " Hz");
export const csv = (name: string, rows: (number | string)[][]) =>
  download(rows.map((r) => r.join(",")).join("\r\n"), name + ".csv", "text/csv");
export function Stats({ items }: { items: [string, ReactNode][] }) {
  return (
    <div className="stats box">
      {items.map(([key, v]) => (
        <div key={key}>
          <small>{key}</small>
          <strong>{v}</strong>
        </div>
      ))}
    </div>
  );
}
export const palette = ["#60ebcc", "#ffb076", "#a6baff", "#f38bb5", "#f5db75", "#83d2ff"];
export type Line = { label: string; values: number[]; dash?: boolean; color?: string };
export function Chart({
  lines,
  unit,
  xLabel,
  index,
  setIndex,
  level,
}: {
  lines: Line[];
  unit: string;
  xLabel: (i: number) => string;
  index: number;
  setIndex: (i: number) => void;
  level?: number;
}) {
  const el = useRef<HTMLDivElement>(null),
    [width, resize] = useState(760);
  useEffect(() => {
    const ob = new ResizeObserver(([e]) => resize(Math.max(250, Math.floor(e.contentRect.width))));
    ob.observe(el.current!);
    return () => ob.disconnect();
  }, []);
  const count = lines[0].values.length,
    at = Math.min(count - 1, index);
  const all = lines.flatMap((l) => l.values);
  if (level !== undefined) all.push(level);
  const bottom = all.reduce((a, b) => Math.min(a, b), Infinity),
    top = all.reduce((a, b) => Math.max(a, b), -Infinity);
  const margin = (top - bottom) * 0.08 || Math.max(1, Math.abs(top) * 0.01),
    lo = bottom - margin,
    hi = top + margin;
  const left = 72,
    w = width - left - 36,
    h = 154,
    x = (i: number) => left + (w * i) / (count - 1),
    y = (v: number) => 12 + (h * (hi - v)) / (hi - lo);
  const ticks = Math.max(1, Math.min(count - 1, Math.floor(w / 94)));
  return (
    <div ref={el} className="instrument">
      <div className="legend">
        {lines.map((l, i) => (
          <b key={i} style={{ color: l.color ?? palette[i] }}>
            {l.label}　{fmt(l.values[at])} {unit}
          </b>
        ))}
        <span>{xLabel(at)}</span>
      </div>
      <svg
        width="100%"
        height="200"
        viewBox={`0 0 ${width} 200`}
        role="img"
        aria-label={lines.map((l) => l.label).join(", ") + " against " + xLabel(count - 1)}
        onPointerMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          setIndex(
            Math.round(
              Math.max(0, Math.min(1, (((e.clientX - rect.left) * width) / rect.width - left) / w)) * (count - 1),
            ),
          );
        }}
      >
        {Array.from({ length: 5 }, (_, i) => (
          <g key={i}>
            <path stroke="#ffffff1a" d={`M${left} ${12 + (h * i) / 4}h${w}`} />
            <text x={left - 12} y={16 + (h * i) / 4} textAnchor="end">
              {fmt(hi - ((hi - lo) * i) / 4, 3)}
            </text>
          </g>
        ))}
        {Array.from({ length: ticks + 1 }, (_, i) => Math.round((i * (count - 1)) / ticks)).map((j, i) => (
          <g key={i}>
            <path stroke="#ffffff15" d={`M${x(j)} 12v${h}`} />
            <text x={x(j)} y={188} textAnchor="middle">
              {xLabel(j)}
            </text>
          </g>
        ))}
        {level !== undefined && <path stroke="#fc9872" strokeDasharray="4 5" d={`M${left} ${y(level)}h${w}`} />}
        <path stroke="#ffffff77" d={`M${x(at)} 10v${h + 5}`} />
        {lines.map((l, i) => (
          <g key={i} stroke={l.color ?? palette[i]}>
            <polyline
              fill="none"
              strokeWidth="2.3"
              strokeLinejoin="round"
              strokeDasharray={l.dash ? "6 5" : undefined}
              points={l.values.map((v, i) => x(i).toFixed(2) + "," + y(v).toFixed(2)).join(" ")}
            />
            <circle cx={x(at)} cy={y(l.values[at])} r={4} fill="#112637" strokeWidth={2.5} />
          </g>
        ))}
      </svg>
    </div>
  );
}
