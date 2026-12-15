import { useState, useRef, useEffect, useMemo } from "react";
import { type Scan, type Sample, type Settings, band, fmt, csv } from "./model";

export function save(data: string, name: string, type = "text/csv") {
  const url = URL.createObjectURL(new Blob([data], { type })),
    a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
const nearest = (points: Sample[], x: number) =>
  points.reduce((a, b) => (Math.abs(a.x - x) <= Math.abs(b.x - x) ? a : b));
export function Analyzer({
  live,
  follow,
  s,
  held,
  hold,
  clear,
  playhead,
  route,
}: {
  live: Scan;
  follow: (route: 0 | 1) => void;
  s: Settings;
  held?: Scan;
  hold: () => void;
  clear: () => void;
  playhead?: number;
  route: 0 | 1;
}) {
  const chart = useRef<HTMLDivElement>(null);
  const [sz, resize] = useState([760, 204]);
  const [marker, point] = useState<number>(),
    [fixed, freeze] = useState(false);
  useEffect(() => {
    const ob = new ResizeObserver(([e]) =>
      resize([Math.max(235, Math.floor(e.contentRect.width)), Math.max(110, Math.floor(e.contentRect.height))]),
    );
    ob.observe(chart.current!);
    return () => ob.disconnect();
  }, []);
  const [W, H] = sz;
  const { mode, points, xUnit, unit, peak } = live;
  const time = mode === "Immunity",
    near = mode === "Near field";
  const [left, right] = band(mode, s);
  const x0 = 42,
    y0 = 14,
    w = W - x0 - 24,
    h = H - y0 - 28;
  const min = near ? -65 : 0;
  const top = time
    ? Math.ceil(Math.max(3, s.level * (s.stress === "ESD" ? 2.9 : 2), ...(held?.points.map((p) => p.a) ?? [])) / 3) * 3
    : near
      ? 25
      : mode === "Radiated"
        ? Math.max(80, Math.ceil(Math.max(peak.value, held?.peak.value ?? 0) / 20) * 20)
        : 100;
  const tx = (v: number) => x0 + w * (time ? v / right : Math.log(v / left) / Math.log(right / left));
  const ty = (v: number) => y0 + h * (1 - Math.max(0, Math.min(1, (v - min) / (top - min))));
  const getX = (v: number) => (time ? v * right : left * (right / left) ** v);
  const xticks = time
    ? Array.from({ length: 7 }, (_, i) => (right * i) / 6)
    : mode === "Conducted"
      ? [0.15, 0.3, 0.5, 1, 2, 5, 10, 20, 30]
      : near
        ? [0.15, 0.5, 1, 2, 5, 10, 20, 50, 120]
        : [30, 40, 50, 70, 100, 150, 200, 300];
  const m =
    playhead !== undefined && time
      ? nearest(points, playhead * right)
      : marker === undefined
        ? peak
        : nearest(points, marker);
  const marked = m.x === peak.x ? "Peak" : "Cursor";
  const dense = !time && Math.max(points.length, held?.points.length ?? 0) > w / 3;
  const paths = useMemo(() => {
    function line(data: Sample[], v: "a" | "b" | "value", stems = false) {
      // Draw a peak envelope on crowded scans. Cursor and CSV retain every sample.
      const samples = new Map<number, Sample>();
      for (const p of data) {
        const k = dense ? Math.floor(tx(p.x) / 7) : p.n;
        if (time || !samples.has(k) || samples.get(k)![v] < p[v]) samples.set(k, p);
      }
      return [...samples.values()]
        .map((p, i) => {
          const x = tx(p.x).toFixed(2),
            y = ty(p[v]).toFixed(2);
          return stems && !dense ? "M" + x + " " + (y0 + h) + "V" + y : (i ? "L" : "M") + x + " " + y;
        })
        .join("");
    }
    return {
      live: line(points, "value", !time),
      held: held ? line(held.points, "value", !time) : "",
      a: line(points, "a", !time),
      b: line(points, "b", !time),
    };
  }, [live, held, W, H, top, dense]);
  const count = time ? 3 : near ? 5 : mode === "Conducted" ? 5 : 4;
  const freq = (x: number) => fmt(x) + " " + xUnit;
  function move(px: number) {
    const rect = chart.current!.getBoundingClientRect();
    const f = Math.max(0, Math.min(1, (((px - rect.left) * W) / rect.width - x0) / w));
    point(getX(f));
  }
  const same = held && nearest(held.points, m.x);
  const comparing = same && Math.abs(same.x - m.x) < 1e-6 && (fixed || marker !== undefined);
  const previous = comparing ? same : held?.peak;
  const delta = previous ? (comparing ? m : peak).value - previous.value : 0;
  const ranked = useMemo(() => [...points].sort((a, b) => b.value - a.value).slice(0, 5), [points]);
  function nextPeak() {
    const next = ranked[fixed ? (ranked.indexOf(m) + 1) % ranked.length : 0];
    freeze(true);
    point(next.x);
    if (!near) follow(next.a >= next.b ? 0 : 1);
  }
  return (
    <section className="receiver">
      <div className="analyzerHead">
        <h2>{time ? "Transient capture" : "Spectrum analyzer"}</h2>
        <span className="units">{unit}</span>
        <div className="actions">
          {!time && (
            <button
              disabled={playhead !== undefined}
              onClick={nextPeak}
              title="Cycle through the five strongest harmonics and highlight the dominant path. Escape on the plot releases a pin."
            >
              Peak {fixed && ranked.includes(m) ? ranked.indexOf(m) + 1 + "/" + ranked.length : "scan"} ↓
            </button>
          )}
          <button title="Save this trace for comparison" onClick={hold}>
            {held ? "Update hold" : "Hold trace"}
          </button>
          {held && (
            <button aria-label="Clear hold" onClick={clear}>
              ×
            </button>
          )}
          <button
            aria-label="Export CSV"
            onClick={() => save(csv(live, held), "emi-" + mode.toLowerCase().replace(" ", "-") + ".csv")}
          >
            CSV ↓
          </button>
        </div>
      </div>
      <div className="values">
        <b>
          {fixed && playhead === undefined ? "Pinned" : marked}　{freq(m.x)}
        </b>
        <strong>
          {fmt(m.value)} {unit}
        </strong>
        {!time && <span>H{m.n}</span>}
        {fixed && playhead === undefined && (
          <button
            className="unpin"
            onClick={() => {
              point(undefined);
              freeze(false);
            }}
          >
            Unpin ×
          </button>
        )}
        {previous && (
          <span className="held">
            {comparing ? "Held" : "Held peak"} {fmt(previous.value)} at {freq(previous.x)} ({delta > 0 ? "+" : ""}
            {delta.toFixed(time ? 2 : 1)} {time ? "V" : "dB"} change)
          </span>
        )}
      </div>
      <div
        className="plot"
        ref={chart}
        tabIndex={0}
        aria-label="Trace cursor. Use left or right to step, Escape to return to peak."
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            point(undefined);
            freeze(false);
          }
          if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
          e.preventDefault();
          freeze(true);
          const i = points.indexOf(m) + (e.key === "ArrowLeft" ? -1 : 1);
          point(points[Math.max(0, Math.min(points.length - 1, i))].x);
        }}
        onPointerMove={(e) => {
          if (!fixed) move(e.clientX);
        }}
        onPointerLeave={() => {
          if (!fixed) point(undefined);
        }}
        onClick={(e) => {
          if (fixed) {
            freeze(false);
            point(undefined);
          } else {
            move(e.clientX);
            freeze(true);
          }
        }}
      >
        <svg
          viewBox={`0 0 ${W} ${H}`}
          width="100%"
          height="100%"
          role="img"
          aria-label={mode + " peak " + fmt(peak.value) + " " + unit + " at " + freq(peak.x)}
        >
          {Array.from({ length: count + 1 }, (_, i) => {
            const v = min + ((top - min) * i) / count,
              y = ty(v);
            return (
              <g key={i}>
                <path stroke="#e4ffff20" d={`M${x0} ${y}h${w}`} />
                <text x={x0 - 12} y={y + 4} textAnchor="end">
                  {fmt(v)}
                </text>
              </g>
            );
          })}
          {xticks
            .filter((v, i) => W > 520 || i % 2 === 0 || (i === xticks.length - 1 && xticks.length % 2 === 0 && W > 340))
            .map((v) => (
              <g key={v}>
                <path stroke="#d7efff17" d={`M${tx(v)} ${y0}v${h}`} />
                <text x={tx(v)} y={H - 6} textAnchor="middle">
                  {fmt(v)}
                </text>
              </g>
            ))}
          {dense && (
            <path d={paths.live + "L" + (x0 + w) + " " + (y0 + h) + "H" + x0 + "Z"} fill="#54e2c3" opacity=".12" />
          )}
          <g fill="none" strokeLinecap="round" strokeLinejoin="round">
            {held && (
              <path
                d={paths.held}
                stroke="#ffd590"
                strokeWidth={time || dense ? 2 : 2.8}
                opacity=".8"
                strokeDasharray={time || dense ? "5 5" : undefined}
              />
            )}
            <path d={paths.live} stroke="#61ecce" opacity=".11" strokeWidth={time ? 8 : 4} />
            {!time && <path d={paths.live} stroke="#7befdb" strokeWidth={dense ? 2.5 : 1.85} />}
            {!time && (
              <path
                d={route === 0 ? paths.a : paths.b}
                stroke="#a9bfff"
                strokeWidth={dense ? 1.75 : 1.3}
                opacity=".92"
                strokeDasharray={dense ? "8 5" : undefined}
              />
            )}
            {time && (
              <>
                <path d={paths.a} stroke="#acbbff" strokeWidth="1.75" />
                <path d={paths.b} stroke="#65ecd1" strokeWidth="2.45" />
              </>
            )}
            {!near && (
              <path stroke="#ff9777" strokeDasharray="6 5" strokeWidth="1.8" d={`M${x0} ${ty(m.limit)}h${w}`} />
            )}
            <path stroke="#ffffffa8" d={`M${tx(m.x)} ${y0}V${y0 + h}`} />
            <circle cx={tx(m.x)} cy={ty(m.value)} r="5.2" stroke="#64e9cb" fill="#14293b" strokeWidth="2.45" />
          </g>
        </svg>
      </div>
      <div className="readings">
        {!time && <span className="total">Total</span>}
        {([0, 1] as const).map((i) => (
          <span
            key={i}
            className={i === (time ? 0 : route) ? "purple" : time ? "total" : "plain"}
            {...(!time && !near
              ? {
                  role: "button",
                  tabIndex: 0,
                  "aria-label": "Trace " + live.labels[i],
                  "aria-pressed": i === route,
                  onClick: () => follow(i),
                  onKeyDown: (e: React.KeyboardEvent) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      follow(i);
                    }
                  },
                }
              : {})}
          >
            {live.labels[i]}　{(i ? m.b : m.a).toFixed(1)}
          </span>
        ))}
        {!near && (
          <span className="target">
            Target　{m.limit} {unit}
          </span>
        )}
        <small>
          {xUnit} · {time ? "Time" : "Log " + (dense ? "· Peak envelope" : "frequency")}
        </small>
      </div>
    </section>
  );
}
