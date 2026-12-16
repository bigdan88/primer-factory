import { useMemo, useState } from "react";
import { curve } from "./curves";
import type { Part } from "./model";
import { precision } from "./modelReport";

const format = (v: number, u: string, d = 3) =>
  u === "dB" || u === "°C" ? +v.toPrecision(d) + " " + u : precision(v, u, d);
export function CurveTracer({ base, draft, before }: { base: Part; draft: Part; before: string }) {
  const [alt, swap] = useState(false);
  const [cursor, move] = useState(140);
  const { title, note, x, y, input, reference, preview } = useMemo(() => curve(base, draft, alt), [base, draft, alt]);
  const n = input.length - 1;
  const { X, Y, first, second, ticks } = useMemo(() => {
    const project = (v: number) => (y.log ? Math.log10(Math.max(1e-12, v)) : v);
    const values = [...reference, ...preview].map(project);
    const min = Math.min(...values),
      max = Math.max(...values);
    let mid = (max + min) / 2;
    let half = Math.max(1e-10, (max - min) * 0.55, y.log ? 0.2 : Math.abs(mid) * 0.005);
    if (!y.log && min >= 0 && mid - half < 0 && max > 0) mid = half;
    if (!y.log && max <= 0 && mid + half > 0 && min < 0) mid = -half;
    const X = (i: number) => 68 + (390 * i) / n;
    const Y = (v: number) => 86 - (66 * (project(v) - mid)) / half;
    const path = (values: number[]) =>
      values.map((v, i) => (i ? "L" : "M") + X(i).toFixed(2) + "," + Y(v).toFixed(2)).join("");
    const ticks = [1, 0.5, 0, -0.5, -1].map((f) => (y.log ? 10 ** (mid + f * half) : mid + f * half));
    return { X, Y, first: path(reference), second: path(preview), ticks };
  }, [reference, preview, y, n]);
  const other = draft.k === "r" || draft.k === "l";
  return (
    <>
      <div className="mc-tools mc-curve-title">
        <strong>{title}</strong>
        {other && (
          <button type="button" aria-pressed={alt} onClick={() => swap(!alt)}>
            Impedance
          </button>
        )}
      </div>
      <div className="mc-legend">
        <span>{before}</span>
        <span>Preview</span>
        <b>
          {y.label}
          {y.log ? " · log" : ""}
        </b>
      </div>
      <svg
        className="mc-chart mc-transfer"
        role="img"
        aria-label={title + ", " + y.label + " versus " + x.label}
        viewBox="0 0 480 184"
        onPointerMove={(e) => {
          const box = e.currentTarget.getBoundingClientRect();
          if (e.pointerType === "touch" && e.buttons === 0) return;
          move(Math.round(n * Math.min(1, Math.max(0, (((e.clientX - box.left) / box.width) * 480 - 68) / 390))));
        }}
      >
        <rect x="68" width="390" y="11" height="150" rx="6" fill="#0a1d2f" />
        {ticks.map((v, i) => (
          <g key={i}>
            <line x1="68" x2="458" y1={Y(v)} y2={Y(v)} stroke="#bcd6e92d" />
            <text x="62" y={Y(v) + 4} textAnchor="end">
              {format(v, y.unit, 4)}
            </text>
          </g>
        ))}
        {Array.from({ length: 5 }, (_, i) => {
          const ix = (i * n) / 4;
          return (
            <g key={i}>
              <line x1={X(ix)} x2={X(ix)} y1="11" y2="161" stroke="#bcd6e92d" />
              <text x={X(ix)} y="177" textAnchor={ix === 0 ? "start" : ix === n ? "end" : "middle"}>
                {format(input[ix], x.unit, 2)}
              </text>
            </g>
          );
        })}
        <path d={second} stroke="#61ecd1" strokeWidth="2.3" fill="none" strokeLinejoin="round" />
        <path d={first} stroke="#ffbb74" strokeWidth="1.9" strokeDasharray="6 4" fill="none" />
        <line x1={X(cursor)} x2={X(cursor)} y1="11" y2="161" stroke="#e7f5ff" />
        <circle cx={X(cursor)} cy={Y(reference[cursor])} r="4" fill="#ffbb74" stroke="#0d273d" />
        <circle cx={X(cursor)} cy={Y(preview[cursor])} r="4" fill="#61ecd1" stroke="#0d273d" />
      </svg>
      <input
        className="mc-scrub"
        type="range"
        aria-label={x.label + " on part curve"}
        aria-valuetext={format(input[cursor], x.unit, 4)}
        min={0}
        max={n}
        value={cursor}
        onChange={(e) => move(e.target.valueAsNumber)}
      />
      <div className="mc-readout">
        <div>
          {before}
          <strong>{format(reference[cursor], y.unit, 4)}</strong>
        </div>
        <div>
          Preview<strong>{format(preview[cursor], y.unit, 4)}</strong>
        </div>
        <div>
          {x.label}
          {x.log ? " (log)" : ""}
          <strong>{format(input[cursor], x.unit, 4)}</strong>
        </div>
      </div>
      <p className="mc-curve-note">{note}</p>
    </>
  );
}
