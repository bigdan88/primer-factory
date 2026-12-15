import { useDemoReading, useDemoAction } from "./presentation";
import { changeLabel, overlayData, traceCSV, type Capture, type PlotState, type Line } from "./comparison";
export type { Line } from "./comparison";
import {
  useContext,
  createContext,
  useLayoutEffect,
  useRef,
  useState,
  useEffect,
  useMemo,
  type ReactNode,
} from "react";
import { GalleryMark, ThemeButton, useGalleryTheme } from "./Gallery";
import { Icon } from "./Icon";
import { HUB_URL } from "./hub";
import "./experiment.css";

export const orange = "#ff9667",
  aqua = "#61e4c6",
  blue = "#93b4ff";
export function usePlayhead(rate: number, loop = true, auto = true) {
  const [playing, setPlaying] = useState(() => auto && !matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [pos, setPos] = useState(0);
  const at = useRef(0);
  const laps = useRef(0);
  function seek(t: number, wrap = 0) {
    laps.current = wrap;
    at.current = Math.min(1, Math.max(0, t));
    setPos(at.current);
  }
  function scrub(t: number, wrap = laps.current) {
    setPlaying(false);
    seek(t, wrap);
  }
  useEffect(() => {
    if (!playing || rate <= 0) return;
    let frame = 0,
      then = performance.now();
    function tick(now: number) {
      if (now - then >= 32) {
        const next = at.current + Math.min(0.08, (now - then) / 1000) * rate;
        then = now;
        if (!loop && next >= 1) {
          scrub(1);
          return;
        }
        seek(next % 1, laps.current + Math.floor(next));
      }
      frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [rate, loop, playing]);
  return {
    pos,
    playing: playing && rate > 0,
    turns: laps.current + pos,
    seek,
    scrub,
    toggle: () => {
      if (at.current >= 1) seek(0, laps.current + 1);
      setPlaying(!playing);
    },
  };
}
type Playhead = ReturnType<typeof usePlayhead>;
const Compare = createContext<{ held?: Capture; plots: Map<string, PlotState> } | null>(null);
type BenchProps = {
  demo: { title: string; run: () => void };
  slug: string;
  title: string;
  subtitle: string;
  reset: () => void;
  settings: ReactNode;
  stage: ReactNode;
  stageTitle: ReactNode;
  resolution?: number;
  readings: [string, string][];
  status: string;
  graphs: ReactNode;
  help: ReactNode;
  attempt: ReactNode;
  play: Playhead;
  step: number;
  stepLabel: string;
  time: string;
  stepTo?: number;
  disabled?: boolean;
  disablePlay?: boolean;
};
export function Experiment(p: BenchProps) {
  const [dark, setDark] = useGalleryTheme();
  const help = useRef<HTMLDialogElement>(null);
  const { play } = p;
  const plots = useRef(new Map<string, PlotState>()).current;
  const [reference, store] = useState<Capture>();
  const held = reference?.subtitle === p.subtitle ? reference : undefined;
  function snapshot(): Capture {
    return { readings: p.readings, plots: new Map(plots), subtitle: p.subtitle, time: p.time };
  }
  function remember() {
    if (!held) store(snapshot());
  }
  const primary =
    p.readings.find(([key]) => ["Total time", "Speed", "Output", "Shaft speed"].includes(key)) ?? p.readings[0];
  const previous = held?.readings.find(([key]) => key === primary[0])?.[1];
  useDemoReading(primary[0], (previous ? previous + " → " : "") + primary[1]);
  useDemoAction(p.demo.title, () => {
    remember();
    p.demo.run();
  });
  function download() {
    const url = URL.createObjectURL(
      new Blob(["\ufeff" + traceCSV(snapshot(), held)], { type: "text/csv;charset=utf-8" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = p.slug + (held ? "-comparison" : "-readings") + ".csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
  const [zoom, setZoom] = useState(false);
  const diagram = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = diagram.current;
    if (el) el.scrollLeft = zoom ? (el.scrollWidth - el.clientWidth) / 2 : 0;
  }, [zoom]);
  return (
    <main className="experiment circuit" data-demo={p.slug}>
      <header className="lab-head">
        <GalleryMark slug={p.slug} />
        <div>
          <h1>{p.title}</h1>
          <p>{p.subtitle}</p>
        </div>
        <div className="xp-actions">
          <button
            className="xp-compare"
            title={held ? "Clear reference" : "Hold readings and traces for comparison"}
            aria-label={held ? "Clear reference" : "Hold reference"}
            aria-pressed={!!held}
            onClick={() => (held ? store(undefined) : remember())}
          >
            <Icon name={held ? "close" : "copy"} size={17} />
            <span>{held ? "Clear reference" : "Hold reference"}</span>
          </button>
          <button title="Export readings and waveforms" aria-label="Export readings and waveforms" onClick={download}>
            <Icon name="list" size={17} />
            <span>CSV ↓</span>
          </button>
          <button
            onClick={() => {
              p.reset();
              store(undefined);
            }}
            title="Reset"
          >
            <Icon name="loop" />
            <span>Reset</span>
          </button>
          <button title="Model notes" onClick={() => help.current?.showModal()}>
            <Icon name="book" />
            <span>Model notes</span>
          </button>
          <a className="hub-link" href={HUB_URL}>
            All demos
          </a>
          <ThemeButton dark={dark} change={setDark} />
        </div>
      </header>
      <div className="xp-layout">
        <section className="xp-view xp-box">
          <div className="xp-title">
            {typeof p.stageTitle === "string" ? <h2>{p.stageTitle}</h2> : p.stageTitle}
            <span className="xp-status">{p.status}</span>
          </div>
          <div className="xp-canvas">
            <div ref={diagram} className="xp-paper" data-zoom={zoom}>
              {p.stage}
            </div>
            <button className="xp-zoom" aria-pressed={zoom} aria-label="Enlarge diagram" onClick={() => setZoom(!zoom)}>
              <Icon name={zoom ? "close" : "expand"} size={16} />
              {zoom ? "Fit" : "Zoom"}
            </button>
          </div>
          <div className="xp-transport">
            <button className="xp-primary" onClick={play.toggle} disabled={p.disabled || p.disablePlay}>
              <Icon name={play.playing ? "pause" : "play"} size={16} />
              {play.playing ? "Pause" : "Play"}
            </button>
            <button
              className="xp-step"
              onClick={() => {
                if (p.stepTo !== undefined) play.scrub(p.stepTo);
                else {
                  const next = play.turns + p.step;
                  play.scrub(next % 1, Math.floor(next));
                }
              }}
              disabled={p.disabled}
              title={p.stepLabel}
            >
              {p.stepLabel}
              <Icon name="chevron" size={14} />
            </button>
            <input
              aria-label="Playhead"
              type="range"
              min="0"
              max={p.resolution ?? 1000}
              step="1"
              value={Math.round(play.pos * (p.resolution ?? 1000))}
              onChange={(e) => play.scrub(+e.target.value / (p.resolution ?? 1000))}
            />
            <output>{p.time}</output>
          </div>
          <div className="xp-meters" data-held={!!held}>
            {p.readings.map(([key, val]) => (
              <div key={key}>
                <small>{key}</small>
                <b>{val}</b>
                {held && <Reference label={key} val={val} held={held} />}
              </div>
            ))}
          </div>
        </section>
        <aside className="xp-box xp-side">
          <div className="xp-title">
            <h2>Controls</h2>
            <Icon name="knob" size={21} />
          </div>
          <div className="xp-settings">
            {p.settings}
            <div
              className="xp-try"
              onClickCapture={(e) => {
                if ((e.target as Element).closest("button")) remember();
              }}
            >
              <small>
                <Icon name="bulb" size={16} />
                Try this
              </small>
              {p.attempt}
            </div>
          </div>
        </aside>
        <section className="xp-plots">
          <Compare.Provider value={{ plots, held }}>{p.graphs}</Compare.Provider>
        </section>
      </div>
      <dialog
        ref={help}
        aria-label="Model notes"
        onClick={(e) => {
          if (e.target === help.current) help.current.close();
        }}
      >
        <div>
          <button onClick={() => help.current?.close()} title="Close notes">
            <Icon name="close" />
          </button>
          <h2>{p.title} · Model notes</h2>
          {p.help}
          <p>
            Hold a reference, then change a control. The dotted curves and held readings preserve the first run. Each
            chart shares one horizontal scale across both runs. The CSV includes both sets of samples.
          </p>
          <p>Use these simplified simulations for teaching. They omit device ratings and protection behavior.</p>
        </div>
      </dialog>
    </main>
  );
}

export function Dial({
  name,
  value,
  min,
  max,
  step = 1,
  unit = "",
  set,
}: {
  name: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  set: (n: number) => void;
}) {
  return (
    <label className="xp-control">
      <span>
        {name}
        <output>
          {value} {unit}
        </output>
      </span>
      <input
        aria-label={name}
        aria-valuetext={value + " " + unit}
        type="range"
        value={value}
        min={min}
        max={max}
        step={step}
        onChange={(e) => set(+e.currentTarget.value)}
      />
    </label>
  );
}
export function Options<T extends string | number>({
  name,
  value,
  items,
  set,
}: {
  name: string;
  value: T;
  items: readonly T[];
  set: (v: T) => void;
}) {
  return (
    <div className="xp-options" role="group" aria-label={name}>
      <span>{name}</span>
      <div>
        {items.map((item) => (
          <button key={item} aria-pressed={value === item} onClick={() => set(item)}>
            {item}
          </button>
        ))}
      </div>
    </div>
  );
}

function Reference({ label, val, held }: { label: string; val: string; held: Capture }) {
  const before = held.readings.find(([name]) => name === label)?.[1];
  if (!before) return <span className="xp-before">No match</span>;
  const diff = changeLabel(before, val);
  return (
    <span className="xp-before" title={"Held at " + held.time}>
      Held {before} {diff && <em>{diff}</em>}
    </span>
  );
}
const short = (v: number) => String(+v.toPrecision(3));
export function Plot({
  title,
  lines,
  xUnit,
  yUnit,
  end,
  cursor,
  select,
  zero = false,
  point = false,
  labels,
  range,
}: {
  title: string;
  lines: Line[];
  xUnit: string;
  yUnit: string;
  end: number;
  cursor: number;
  select?: (v: number) => void;
  zero?: boolean;
  point?: boolean;
  labels?: string[];
  range?: [number, number];
}) {
  const ref = useContext(Compare);
  const plots = ref?.plots;
  useLayoutEffect(() => {
    plots?.set(title, { lines, xUnit, yUnit, end, cursor });
    return () => {
      plots?.delete(title);
    };
  }, [title, lines, xUnit, yUnit, end, cursor, plots]);
  const held = ref?.held?.plots.get(title);
  const ghost = useMemo(() => overlayData(held, xUnit, yUnit, end), [held, xUnit, yUnit, end]);
  const axisEnd = Math.max(end, ghost?.end ?? 0);
  const liveWidth = axisEnd ? end / axisEnd : 1;
  const priorWidth = axisEnd && ghost ? ghost.end / axisEnd : 1;
  const [hover, setHover] = useState<number>();
  const pct = hover ?? Math.max(0, Math.min(1, cursor));
  const { paths, ticks, top, span } = useMemo(() => {
    const all = [...lines, ...(ghost?.lines ?? [])];
    const data = all.flatMap((l) => l.samples);
    if (zero) data.push(0);
    let top = Math.max(...data),
      bottom = Math.min(...data);
    if (range) [bottom, top] = range;
    if (top - bottom < 1e-8) {
      top += 0.5;
      bottom -= 0.5;
    }
    const span = top - bottom;
    return {
      top,
      span,
      ticks: [top, (top + bottom) / 2, bottom],
      paths: all.map((line, index) =>
        line.samples
          .map(
            (y, i) =>
              (i ? "L" : "M") +
              ((i / (line.samples.length - 1)) * 600 * (index < lines.length ? liveWidth : priorWidth)).toFixed(2) +
              " " +
              (6 + (108 * (top - y)) / span).toFixed(2),
          )
          .join(""),
      ),
    };
  }, [lines, zero, range, ghost, liveWidth, priorWidth]);
  const value = (line: Line) => line.samples[Math.round(pct * (line.samples.length - 1))];
  const read = (e: React.PointerEvent<HTMLDivElement>) => {
    const b = e.currentTarget.getBoundingClientRect();
    return Math.max(0, Math.min(1, (e.clientX - b.left) / (b.width * liveWidth)));
  };
  return (
    <div className="xp-graph">
      <div className="xp-graph-head">
        <h3>
          {title}
          {ghost && <small className="xp-held-key">Held</small>}
        </h3>
        <div>
          {lines.map((l) => (
            <span style={{ color: l.color }} key={l.name}>
              {l.name}{" "}
              <b>
                {short(value(l))} {yUnit}
              </b>
            </span>
          ))}
        </div>
      </div>
      <div
        className="xp-plot"
        style={{ cursor: select ? "crosshair" : "default" }}
        onPointerLeave={() => setHover(undefined)}
        onPointerDown={(e) => {
          if (select) {
            e.currentTarget.setPointerCapture(e.pointerId);
            select(read(e));
          }
        }}
        onPointerMove={(e) => {
          const v = read(e);
          setHover(v);
          if (e.buttons && select) select(v);
        }}
      >
        <svg viewBox="0 0 600 120" preserveAspectRatio="none" role="img" aria-label={title + " in " + yUnit}>
          {Array.from({ length: 13 }, (_, i) => (
            <path key={i} d={`M${i * 50} 0v120`} stroke={i % 3 ? "#27394e" : "#3b4d61"} />
          ))}
          {[6, 33, 60, 87, 114].map((y) => (
            <path key={y} d={`M0 ${y}h600`} stroke={y === 60 ? "#4e6479" : "#32465c"} />
          ))}
          {paths.map((d, i) => (
            <path
              key={i}
              d={d}
              fill="none"
              opacity={i < lines.length ? 1 : 0.78}
              strokeWidth={i < lines.length ? 2.2 : 1.8}
              strokeLinejoin="round"
              stroke={lines[i]?.color ?? ghost!.lines[i - lines.length].color}
              strokeDasharray={i >= lines.length ? "2 4" : lines[i].dash ? "6 4" : undefined}
              vectorEffect="non-scaling-stroke"
            />
          ))}
        </svg>
        {ticks.map((v, i) => (
          <span className="xp-y" key={i} style={{ top: 5 + i * 45 + "%" }}>
            {short(v)}
          </span>
        ))}
        {(
          (axisEnd === end ? labels : undefined) ??
          Array.from({ length: 5 }, (_, i) => short((i * axisEnd) / 4) + " " + xUnit)
        ).map((v, i, a) => (
          <span key={i} className="xp-x" style={{ left: (i * 100) / (a.length - 1) + "%" }}>
            {v}
          </span>
        ))}
        {point &&
          ghost &&
          ghost.lines.map((l) => (
            <i
              key={l.name}
              className="xp-reference-dot"
              style={{
                left: Math.min(1, Math.max(0, ghost.cursor)) * priorWidth * 100 + "%",
                top:
                  5 +
                  (90 *
                    (top - l.samples[Math.round(Math.min(1, Math.max(0, ghost.cursor)) * (l.samples.length - 1))])) /
                    span +
                  "%",
              }}
            />
          ))}
        <div className="xp-cursor" style={{ left: pct * liveWidth * 100 + "%" }}>
          {lines.map((line) => (
            <i key={line.name} style={{ top: 5 + (90 * (top - value(line))) / span + "%", background: line.color }} />
          ))}
        </div>
        {hover !== undefined && (
          <b className="xp-hover" style={{ left: Math.max(0.1, Math.min(0.9, pct * liveWidth)) * 100 + "%" }}>
            {short(pct * end)} {xUnit}
          </b>
        )}
        {point && hover !== undefined && <div className="xp-cursor" style={{ left: cursor * liveWidth * 100 + "%" }} />}
      </div>
    </div>
  );
}
