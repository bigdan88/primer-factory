/**
 * A multi-channel oscilloscope: one lane per trace, stacked like a real scope
 * with several probes. While a lesson runs, a cursor sweeps across; the trace
 * behind it is bright (this sweep), ahead of it dim (the last sweep), and a
 * dot plus a readout show each channel's value right now.
 *
 * Traces are functions of x in [0, 1] across the window, so lessons stay
 * pure: derive the waveform from params (and t for the cursor or a rolling
 * window) and the scope samples it.
 *
 * Lessons usually return these props from `scope` (drawn over the stage);
 * <Scope> can also go in a `widget` or a tab.
 */
export type ScopeColor = "green" | "amber" | "coral" | "cyan" | "violet";

/** CSS colours of the channels, for matching test-point markers in a scene. */
export const SCOPE_COLORS: Record<ScopeColor, string> = {
  green: "#2fbf71",
  amber: "#f2a93b",
  coral: "#e4573d",
  cyan: "#2f9fd8",
  violet: "#8f6bd8",
};

export interface Trace {
  label: string;
  unit: string;
  /** value at x in [0, 1] across the window */
  fn: (x: number) => number;
  /** fixed vertical range; defaults to the data range, always including 0 */
  min?: number;
  max?: number;
  color?: ScopeColor;
  /** digits after the decimal point in the readout */
  digits?: number;
  /** test point this probe is clipped to, e.g. "TP2" (shown in the legend) */
  tp?: string;
}

export interface ScopeProps {
  title: string;
  traces: Trace[];
  /** 0..1 position of the cursor, or undefined for none */
  cursor?: number;
  /** text under the time axis, left and right */
  axis?: [string, string];
  /** number of vertical divisions */
  divisions?: number;
  /** lane height in px */
  lane?: number;
  /** draw ahead of the cursor dimmed, like a sweeping scope (default true) */
  sweep?: boolean;
  /** Optional linked view. Click a lane or its legend to locate the channel. */
  onTrace?: (index: number) => void;
  selectedTrace?: number;
}

const N = 480;

export function Scope({ title, traces, cursor, axis = ["time →", ""], divisions = 4, lane = 40, sweep = true, onTrace, selectedTrace }: ScopeProps) {
  const w = 300;
  const h = lane * traces.length;
  const cut = cursor === undefined || !sweep ? N : Math.round(cursor * N);
  return (
    <div className="kscope">
      <div className="kscope-head"><span>{title}</span>{cursor !== undefined && <i className="kscope-live">LIVE</i>}</div>
      <div className="kscope-body">
        <svg viewBox={`0 0 ${w} ${h}`} onClick={onTrace ? e => {
            const r = e.currentTarget.getBoundingClientRect();
            onTrace(Math.max(0, Math.min(traces.length-1, Math.floor((e.clientY-r.top)*traces.length/r.height))));
          } : undefined} preserveAspectRatio="none" style={{ height: h }}>
          {Array.from({ length: divisions - 1 }, (_, i) => (
            <line key={`v${i}`} x1={((i + 1) * w) / divisions} x2={((i + 1) * w) / divisions} y1={0} y2={h} className="kscope-grid" />
          ))}
          {traces.map((tr, k) => {
            const ys = Array.from({ length: N + 1 }, (_, i) => tr.fn(i / N));
            let lo = tr.min ?? Math.min(0, ...ys);
            let hi = tr.max ?? Math.max(0, ...ys);
            if (hi - lo < 1e-9) { hi += 1; lo -= tr.min === undefined && lo < 0 ? 1 : 0; }
            const pad = 5, top = k * lane + pad, bot = (k + 1) * lane - pad;
            const Y = (v: number) => bot - ((Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo)) * (bot - top);
            const pts = ys.map((v, i) => `${((i / N) * w).toFixed(1)} ${Y(v).toFixed(1)}`);
            const path = (a: number, b: number) => (b > a ? "M" + pts.slice(a, b + 1).join("L") : "");
            const zero = lo < 0 && hi > 0 ? Y(0) : null;
            return (
              <g key={tr.label} className={`kscope-ch ${tr.color ?? "green"}`}>
                {onTrace && <rect x={0} y={k * lane} width={w} height={lane} fill={k===selectedTrace?"var(--ch)":"transparent"} opacity={0.09} />}
                {k > 0 && <line x1={0} x2={w} y1={k * lane} y2={k * lane} className="kscope-sep" />}
                {zero !== null && <line x1={0} x2={w} y1={zero} y2={zero} className="kscope-zero" />}
                <path d={path(0, cut)} className="kscope-trace" />
                {cut < N && <path d={path(cut, N)} className="kscope-trace old" />}
                {cursor !== undefined && <circle cx={cursor * w} cy={Y(tr.fn(cursor))} r={2.6} className="kscope-dot" />}
              </g>
            );
          })}
          {cursor !== undefined && <line x1={cursor * w} x2={cursor * w} y1={0} y2={h} className="kscope-cursor" />}
        </svg>
        <div className="kscope-legend" style={{ gridTemplateRows: `repeat(${traces.length}, ${lane}px)` }}>
          {traces.map((tr,k) => (
            <div key={tr.label} className={`kscope-ch ${tr.color ?? "green"}`} {...(onTrace ? {
              role:"button", tabIndex:0, "aria-label":"Locate "+tr.label, "aria-pressed":k===selectedTrace,
              onClick:()=>onTrace(k),
              onKeyDown:(e)=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();onTrace(k)}}
            }:{})}>
              <span>{tr.tp && <em>{tr.tp}</em>}{tr.label}</span>
              <b>{cursor !== undefined ? `${fmt(tr.fn(cursor), tr.digits)} ${tr.unit}` : "–"}</b>
            </div>
          ))}
        </div>
      </div>
      <div className="kscope-axis"><span>{axis[0]}</span><span>{axis[1]}</span></div>
    </div>
  );
}

function fmt(v: number, digits?: number) {
  const d = digits ?? (Math.abs(v) >= 100 ? 0 : Math.abs(v) >= 10 ? 1 : 2);
  const s = v.toFixed(d);
  return s === `-${(0).toFixed(d)}` ? (0).toFixed(d) : s;
}
