/**
 * A multi-channel oscilloscope for lesson widgets: one lane per trace,
 * stacked like a real scope with several probes, with a cursor and a live
 * readout of each channel at the cursor.
 *
 * Traces are functions of x in [0, 1] across the window, so lessons stay
 * pure: derive the waveform from params (and t for the cursor or a rolling
 * window) and the scope samples it.
 */
export interface Trace {
  label: string;
  unit: string;
  /** value at x in [0, 1] across the window */
  fn: (x: number) => number;
  /** fixed vertical range; defaults to the data range, always including 0 */
  min?: number;
  max?: number;
  color?: "green" | "amber" | "coral" | "cyan" | "violet";
  /** digits after the decimal point in the readout */
  digits?: number;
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
}

const N = 480;

export function Scope({ title, traces, cursor, axis = ["time →", ""], divisions = 4, lane = 44 }: ScopeProps) {
  const w = 300;
  const h = lane * traces.length;
  return (
    <div className="kscope">
      <div className="kscope-head"><span>{title}</span></div>
      <div className="kscope-body">
        <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" style={{ height: h }}>
          {Array.from({ length: divisions - 1 }, (_, i) => (
            <line key={`v${i}`} x1={((i + 1) * w) / divisions} x2={((i + 1) * w) / divisions} y1={0} y2={h} className="kscope-grid" />
          ))}
          {traces.map((tr, k) => {
            const ys = Array.from({ length: N + 1 }, (_, i) => tr.fn(i / N));
            let lo = tr.min ?? Math.min(0, ...ys);
            let hi = tr.max ?? Math.max(0, ...ys);
            if (hi - lo < 1e-9) { hi += 1; lo -= tr.min === undefined && lo < 0 ? 1 : 0; }
            const pad = 6, top = k * lane + pad, bot = (k + 1) * lane - pad;
            const Y = (v: number) => bot - ((v - lo) / (hi - lo)) * (bot - top);
            const d = ys.map((v, i) => `${i ? "L" : "M"}${((i / N) * w).toFixed(1)} ${Y(v).toFixed(1)}`).join("");
            const zero = lo < 0 && hi > 0 ? Y(0) : null;
            return (
              <g key={tr.label} className={`kscope-ch ${tr.color ?? "green"}`}>
                {k > 0 && <line x1={0} x2={w} y1={k * lane} y2={k * lane} className="kscope-sep" />}
                {zero !== null && <line x1={0} x2={w} y1={zero} y2={zero} className="kscope-zero" />}
                <path d={d} className="kscope-trace" />
              </g>
            );
          })}
          {cursor !== undefined && <line x1={cursor * w} x2={cursor * w} y1={0} y2={h} className="kscope-cursor" />}
        </svg>
        <div className="kscope-legend" style={{ gridTemplateRows: `repeat(${traces.length}, ${lane}px)` }}>
          {traces.map((tr) => (
            <div key={tr.label} className={`kscope-ch ${tr.color ?? "green"}`}>
              <span>{tr.label}</span>
              {cursor !== undefined && <b>{fmt(tr.fn(cursor), tr.digits)} {tr.unit}</b>}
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
