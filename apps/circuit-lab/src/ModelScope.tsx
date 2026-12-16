import { useState, useMemo } from "react";
import { Icon } from "@primer/kit";
import { caption, type Design, type Part } from "./model";
import { catalog, choose, modelName } from "./catalog";
import { CurveTracer } from "./CurveTracer";
import { toggle, resolve, keys, description, binary, ratings } from "./parameters";
import { measure, probeUnit, probeName } from "./probes";
import { mean, rms, simulate, span, type Result } from "./solver";
import { precision, replacePart } from "./modelReport";

type Target = "output" | "volts" | "amps";
type Comparison = string;
const stats = { RMS: rms, Mean: mean, "Pk–pk": span, Peak: (v: number[]) => Math.max(...v.map(Math.abs)) };
type Metric = keyof typeof stats;
function waveform(d: Design, r: Result, p: Part, target: Target) {
  if (target !== "output") return r.traces[p.id]?.[target];
  const probe = d.probes?.output;
  return probe ? measure(d, r, probe) : r.traces[d.output]?.volts;
}
function ScopeChart({
  a,
  b,
  unit,
  dt,
  before,
  metric,
  setMetric,
}: {
  a: number[];
  b: number[];
  unit: string;
  dt: number;
  before: string;
  metric: Metric;
  setMetric: (m: Metric) => void;
}) {
  const [difference, subtract] = useState(false);
  const [point, setPoint] = useState<number>();
  const n = b.length - 1;
  const at = point === undefined ? undefined : Math.round(n * point);
  const first = at === undefined ? stats[metric](a) : a[at];
  const second = at === undefined ? stats[metric](b) : b[at];
  const diff = second - first;
  const { x, y, lineA, lineB, marks } = useMemo(() => {
    const trace = difference ? b.map((v, i) => v - a[i]) : b;
    const min = difference ? Math.min(...trace) : Math.min(...a, ...b),
      max = difference ? Math.max(...trace) : Math.max(...a, ...b);
    const half = difference
      ? Math.max(1e-9, Math.abs(min), Math.abs(max)) * 1.1
      : Math.max((max - min) * 0.61, Math.abs(max) * 0.003, 1e-9);
    const mid = difference ? 0 : (min + max) / 2;
    const x = (index: number) => 64 + (398 * index) / n;
    const y = (v: number) => 70 - (55 * (v - mid)) / half;
    const path = (data: number[]) =>
      data.map((v, i) => (i ? "L" : "M") + x(i).toFixed(2) + "," + y(v).toFixed(2)).join("");
    return {
      x,
      y,
      lineA: difference ? "M64 70H462" : path(a),
      lineB: path(trace),
      marks: [mid + half, mid, mid - half],
    };
  }, [a, b, n, difference]);
  return (
    <>
      <div className="mc-legend">
        <span>{difference ? "Zero" : before}</span>
        <span>{difference ? "Preview − " + before : "Preview"}</span>
        <button
          type="button"
          className="mc-delta"
          title="Magnify the difference between the traces. The figures below compare the two signals."
          aria-label="Plot difference"
          aria-pressed={difference}
          onClick={() => subtract(!difference)}
        >
          Δ only
        </button>
        <select
          aria-label="Compare measurement"
          value={metric}
          onChange={(e) => setMetric(e.target.value as Metric)}
        >
          {(Object.keys(stats) as Metric[]).map((m) => (
            <option key={m}>{m}</option>
          ))}
        </select>
      </div>
      <svg
        className="mc-chart"
        viewBox="0 0 480 156"
        role="img"
        aria-label={
          metric +
          " on the reference is " +
          precision(stats[metric](a), unit) +
          " and the model is " +
          precision(stats[metric](b), unit)
        }
        onPointerMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          setPoint(Math.min(1, Math.max(0, (((e.clientX - rect.left) / rect.width) * 480 - 64) / 398)));
        }}
        onPointerLeave={() => setPoint(undefined)}
      >
        <rect x="64" y="10" width="398" height="120" rx="5" fill="#0c1d30" />
        {Array.from({ length: 9 }, (_, i) => (
          <line key={i} x1={64 + (398 * i) / 8} x2={64 + (398 * i) / 8} y1="10" y2="130" stroke="#b8d3ef24" />
        ))}
        {marks.map((v, i) => (
          <g key={i}>
            <text x="58" y={y(v) + 4} textAnchor="end">
              {precision(v, unit, 4)}
            </text>
            <line x1="64" x2="462" y1={y(v)} y2={y(v)} stroke="#b8d3ef30" />
          </g>
        ))}
        {[0, 0.25, 0.5, 0.75, 1].map((v) => (
          <text key={v} x={x(n * v)} y="147" textAnchor={v === 0 ? "start" : v === 1 ? "end" : "middle"}>
            {precision(n * dt * v, "s", 2)}
          </text>
        ))}
        <path d={lineB} fill="none" stroke="#61ecd1" strokeWidth="2.3" strokeLinejoin="round" />
        <path d={lineA} fill="none" stroke="#ffbb74" strokeWidth="1.9" strokeDasharray="6 4" />
        {at !== undefined && (
          <>
            <line x1={x(at)} x2={x(at)} y1="10" y2="130" stroke="#f1f9ff" />
            <circle cx={x(at)} cy={y(difference ? 0 : a[at])} r="3.8" fill="#ffbb74" />
            <circle cx={x(at)} cy={y(difference ? b[at] - a[at] : b[at])} r="3.8" fill="#61ecd1" />
          </>
        )}
      </svg>
      <div className="mc-readout">
        <div>
          {before}
          <strong>
            {precision(first, unit, Math.abs(diff) < Math.abs(first) * 0.0005 && diff !== 0 ? 6 : 4)}
          </strong>
        </div>
        <div>
          Preview
          <strong>
            {precision(second, unit, Math.abs(diff) < Math.abs(first) * 0.0005 && diff !== 0 ? 6 : 4)}
          </strong>
        </div>
        <div>
          {at !== undefined ? precision(at * dt, "s") + " · Δ" : "Change in " + metric}
          <strong>
            {diff > 1e-13 ? "+" : ""}
            {precision(diff, unit, 4)}
          </strong>
        </div>
      </div>
    </>
  );
}

export function ModelScope({
  d,
  onBoard,
  p,
  draft,
  r,
  startup,
  cycles,
  setStartup,
}: {
  d: Design;
  onBoard?: boolean;
  p: Part;
  draft: Part;
  r: Result;
  startup: boolean;
  cycles: number;
  setStartup: (v: boolean) => void;
}) {
  const [tracer, trace] = useState(false);
  const [specs, showSpecs] = useState(false);
  const [choice, pick] = useState<string>();
  const [target, watch] = useState<Target>(d.output || d.probes?.output ? "output" : "volts");
  const [compare, versus] = useState<Comparison>(onBoard ? "before" : "basic");
  const [metric, setMetric] = useState<Metric>(p.k === "c" ? "Pk–pk" : "RMS");
  // For an equal-value comparison only this instance loses its optional
  // model. Other detailed parts and the existing probe definitions stay put.
  const basic = compare === "basic";
  const nominal = draft.v;
  const profile = catalog[p.k].find((q) => q.id === compare);
  const refPart = useMemo(
    () => (basic ? toggle({ ...p, v: nominal }, false) : profile ? choose(p, profile) : p),
    [basic, profile, p, nominal],
  );
  const baseline = useMemo(
    () => (tracer || specs ? null : simulate(replacePart(d, refPart), cycles, startup)),
    [d, refPart, cycles, startup, tracer, specs],
  );
  const probe = d.probes?.output;
  const unit = target === "output" && probe ? probeUnit(probe) : target === "amps" ? "A" : "V";
  const a = baseline && waveform(d, baseline, p, target),
    b = waveform(d, r, draft, target);
  const before = basic ? "Basic" : profile ? "Reference" : "Before";
  return (
    <div className="mc-scope">
      <div className="mc-tools">
        <div className="mc-views">
          <button
            type="button"
            aria-pressed={!tracer && !specs}
            onClick={() => {
              trace(false);
              showSpecs(false);
            }}
          >
            <Icon name="wave" size={15} /> Circuit
          </button>
          <button
            type="button"
            aria-pressed={tracer && !specs}
            onClick={() => {
              trace(true);
              showSpecs(false);
            }}
          >
            Part curve
          </button>
          <button type="button" aria-pressed={specs} onClick={() => showSpecs(true)}>
            Specs
          </button>
        </div>
        {specs ? (
          <span className="mc-isolated">Model values</span>
        ) : tracer ? (
          <span className="mc-isolated">Isolated test</span>
        ) : (
          <select aria-label="Preview signal" value={target} onChange={(e) => watch(e.target.value as Target)}>
            {(d.output || probe) && (
              <option value="output">
                B ·{" "}
                {probe ? probeName(probe) + " (" + unitLabel(probeUnit(probe)) + ")" : d.output + " voltage"}
              </option>
            )}
            <option value="volts">{p.id} voltage</option>
            <option value="amps">{p.id} current</option>
          </select>
        )}
      </div>
      {specs ? (
        <SpecTable
          p={p}
          draft={draft}
          selection={choice ?? profile?.id}
          pick={pick}
          compare={(id) => {
            versus(id);
            showSpecs(false);
          }}
        />
      ) : (
        <>
          {tracer ? (
            <CurveTracer base={refPart} draft={draft} before={before} />
          ) : a?.length && b?.length && a.length === b.length ? (
            <ScopeChart
              a={a}
              b={b}
              dt={r.dt}
              unit={unit}
              before={before}
              metric={metric}
              setMetric={setMetric}
            />
          ) : (
            <div className="mc-empty">
              No trace for this signal. Check your connections or choose a different signal.
            </div>
          )}
          <div className="mc-compare">
            <select
              aria-label="Comparison baseline"
              value={compare}
              onChange={(e) => versus(e.target.value)}
              title={profile?.summary ?? "Choose a reference to compare with the preview"}
            >
              <option value="basic">Basic · same value</option>
              <option value="before">Before editing</option>
              <optgroup label="Compare another profile">
                {catalog[p.k].map((q) => (
                  <option value={q.id} key={q.id}>
                    {q.id} · {q.summary}
                  </option>
                ))}
              </optgroup>
            </select>
            {!tracer && (
              <>
                <button type="button" aria-pressed={startup} onClick={() => setStartup(!startup)}>
                  Startup
                </button>
                <span title="Time per sample">Δt {precision(r.dt, "s")}</span>
              </>
            )}
          </div>
          {profile && (
            <div className="mc-versus">
              Reference · {profile.id} · {profile.summary}
            </div>
          )}
        </>
      )}
    </div>
  );
}

function SpecTable({
  p,
  draft,
  selection,
  pick,
  compare,
}: {
  p: Part;
  draft: Part;
  selection?: string;
  pick: (id: string) => void;
  compare: (id: string) => void;
}) {
  const [different, show] = useState(false);
  const options = catalog[p.k];
  const related = options.filter((q) => q.id !== draft.advanced?.preset);
  const ref = options.find((q) => q.id === selection) ?? related.find((q) => q.value === draft.v) ?? related[0];
  const reference = choose(p, ref);
  const a = resolve(reference)!,
    b = resolve(draft)!;
  const rows = [
    { label: "Main value", a: caption(reference), b: caption(draft), changed: reference.v !== draft.v },
    ...keys(p.k).map((field) => {
      const { label, unit } = description(p.k, field);
      const fmt = (x: number) =>
        binary(field)
          ? x
            ? "Yes"
            : "No"
          : !x && ratings.includes(field)
            ? "Off"
            : +x.toPrecision(6) + " " + unit;
      return { label, a: fmt(a[field]), b: fmt(b[field]), changed: a[field] !== b[field] };
    }),
  ];
  const changed = rows.filter((row) => row.changed);
  return (
    <div className="mc-specs">
      <div className="mc-spec-head">
        <label>
          Reference
          <select aria-label="Specification reference" value={ref.id} onChange={(e) => pick(e.target.value)}>
            {options.map((q) => (
              <option key={q.id} value={q.id}>
                {q.id} · {q.summary}
              </option>
            ))}
          </select>
        </label>
        <a href={ref.source} target="_blank" rel="noreferrer">
          Source ↗
        </a>
      </div>
      <div className="mc-spec-label">
        <span>Preview</span>
        <b>{modelName(draft)}</b>
      </div>
      <table>
        <thead>
          <tr>
            <th>Parameter</th>
            <th>Reference</th>
            <th>Preview</th>
          </tr>
        </thead>
        <tbody>
          {(different ? changed : rows).map((q) => (
            <tr key={q.label} data-changed={q.changed}>
              <th scope="row">{q.label}</th>
              <td>{q.a}</td>
              <td>{q.b}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {!changed.length && <p>Both models use the same settings.</p>}
      <div className="mc-tools">
        <button type="button" aria-pressed={different} onClick={() => show(!different)}>
          Differences · {changed.length}
        </button>
        <button type="button" onClick={() => compare(ref.id)}>
          Plot comparison <Icon name="chevron" size={14} />
        </button>
      </div>
      <p>
        Highlighted values differ. The table includes fitted assumptions and model settings. Check each data
        source for measurement conditions.
      </p>
    </div>
  );
}
function unitLabel(unit: string) {
  return unit === "A" ? "current" : "voltage";
}
