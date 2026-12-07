import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CodePanel } from "./CodePanel";
import { Icon } from "./Icon";
import { IsoStage, IsoView } from "./IsoView";
import type { Input, Lesson, Params, Primer, SceneArgs, SimResult, Tab } from "./types";

const initialParams = (l: Lesson) =>
  Object.fromEntries((l.params ?? []).map((p) => [p.key, p.initial])) as Params;

function useStored<T>(key: string, init: T) {
  const [v, setV] = useState<T>(() => {
    try {
      const s = localStorage.getItem(key);
      return s ? (JSON.parse(s) as T) : init;
    } catch {
      return init;
    }
  });
  useEffect(() => localStorage.setItem(key, JSON.stringify(v)), [key, v]);
  return [v, setV] as const;
}

export function PrimerApp({ primer }: { primer: Primer }) {
  const lessons = primer.lessons;
  const indexFromHash = () => Math.max(0, lessons.findIndex((l) => `#${l.id}` === location.hash));
  const [idx, setIdx] = useState(indexFromHash);
  const lesson = lessons[idx];

  const [theme, setTheme] = useStored<"light" | "dark">(`${primer.id}:theme`, "light");
  const [done, setDone] = useStored<string[]>(`${primer.id}:done`, []);
  const [paramsBy, setParamsBy] = useState<Record<string, Params>>({});
  const params = paramsBy[lesson.id] ?? initialParams(lesson);
  const [input, setInputState] = useState<Input>({});
  const [running, setRunning] = useState(false);
  const [t, setT] = useState(0);
  const [tab, setTab] = useState(0);
  const [drawer, setDrawer] = useState<null | "lessons" | "glossary">(null);
  const [rail, setRail] = useState(false);
  const [loading, setLoading] = useState(0);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  // "drawing the lessons" splash — a beat per lesson, then reveal
  useEffect(() => {
    if (loading >= lessons.length) return;
    const id = setTimeout(() => setLoading((n) => n + 1), 70);
    return () => clearTimeout(id);
  }, [loading, lessons.length]);

  useEffect(() => {
    const onHash = () => setIdx(indexFromHash());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  });

  useEffect(() => {
    document.title = idx === 0 ? `${primer.title}` : `${lesson.title} · ${primer.title}`;
    setRunning(false);
    setT(0);
    setInputState({});
    setTab(0);
  }, [idx]); // eslint-disable-line react-hooks/exhaustive-deps

  // simulation clock
  const raf = useRef(0);
  useEffect(() => {
    if (!running) return;
    const start = performance.now() - t;
    const tick = (now: number) => {
      setT(now - start);
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
  }, [running]); // eslint-disable-line react-hooks/exhaustive-deps

  const go = (i: number) => {
    const n = (i + lessons.length) % lessons.length;
    history.replaceState(null, "", `#${lessons[n].id}`);
    setIdx(n);
    setDrawer(null);
  };

  const setParam = useCallback((k: string, v: number | string) => {
    setParamsBy((all) => ({ ...all, [lesson.id]: { ...(all[lesson.id] ?? initialParams(lesson)), [k]: v } }));
  }, [lesson]);

  const cycle = useCallback((k: string) => {
    const def = lesson.params?.find((p) => p.key === k);
    if (!def?.options) return;
    const i = def.options.indexOf(params[k]);
    setParam(k, def.options[(i + 1) % def.options.length]);
  }, [lesson, params, setParam]);

  const setInput = useCallback((k: string, v: number | boolean) => setInputState((s) => ({ ...s, [k]: v })), []);

  const sim: SimResult = useMemo(
    () => lesson.simulate?.({ params, input, t, running }) ?? {},
    [lesson, params, input, t, running],
  );
  const args: SceneArgs = { params, input, t, running, sim, setInput, setParam, cycle };
  const scene = lesson.scene(args);

  const run = () => {
    if (!running) {
      setT(0);
      if (!done.includes(lesson.id)) setDone([...done, lesson.id]);
    }
    setRunning((r) => !r);
  };

  const tabs: Tab[] = [
    { label: "Overview", content: <Overview lesson={lesson} args={args} /> },
    ...(lesson.tabs ?? []),
    ...(primer.tabs ?? []),
  ];
  const current = tabs[Math.min(tab, tabs.length - 1)];

  const now = useClock();

  if (loading < lessons.length) {
    return (
      <div className="loader">
        <div className="loader-logo">{primer.logo}</div>
        <div className="loader-title">{primer.title}</div>
        <div className="bar"><i style={{ width: `${(loading / lessons.length) * 100}%` }} /></div>
        <div className="loader-sub">Drawing the lessons · {loading} / {lessons.length}</div>
      </div>
    );
  }

  return (
    <div className={`app ${rail ? "rail-open" : ""}`}>
      <Traces />
      <nav className="rail">
        <button className="rail-toggle" onClick={() => setRail((r) => !r)} title="Menu"><Icon name={rail ? "chevronL" : "chevron"} size={16} /></button>
        <div className="rail-items">
          <RailBtn icon="home" label="Start" onClick={() => go(0)} active={idx === 0 && !drawer} />
          <RailBtn icon="book" label="Lessons" onClick={() => setDrawer(drawer === "lessons" ? null : "lessons")} active={drawer === "lessons"} />
          {primer.glossary && <RailBtn icon="list" label="Glossary" onClick={() => setDrawer(drawer === "glossary" ? null : "glossary")} active={drawer === "glossary"} />}
          <RailBtn icon="play" label={running ? "Stop" : "Run"} onClick={run} active={running} />
          <RailBtn icon={theme === "light" ? "moon" : "sun"} label={theme === "light" ? "Dark" : "Light"} onClick={() => setTheme(theme === "light" ? "dark" : "light")} />
        </div>
        {primer.credit && (
          <a className="credit" href={primer.credit.href} target="_blank" rel="noreferrer">
            <span>Designed by</span>
            <b>{primer.credit.label}</b>
          </a>
        )}
      </nav>

      <header className="top">
        <div className="brand" onClick={() => go(0)}>
          <div className="brand-logo">{primer.logo}</div>
          <div>
            <h1>{primer.title}</h1>
            <div className="tagline">{(primer.tagline ?? ["Explore", "Understand", "Build"]).join(" · ")}</div>
          </div>
        </div>
        <div className="top-right">
          <div className="progress-card" onClick={() => setDrawer("lessons")}>
            <Icon name="book" size={22} />
            <div>
              <div className="pc-label">{primer.track}</div>
              <div className="pc-row">
                <div className="bar"><i style={{ width: `${(done.length / lessons.length) * 100}%` }} /></div>
                <b>{done.length}/{lessons.length}</b>
              </div>
            </div>
          </div>
          <div className="clock">
            <div>{now.toLocaleDateString("en-US", { month: "short", day: "2-digit", year: "numeric" }).toUpperCase()}</div>
            <div>{now.toLocaleTimeString("en-GB")}</div>
          </div>
        </div>
      </header>

      <main className="stage-wrap">
        <IsoStage scene={scene} resetKey={lesson.id} />
      </main>

      <aside className="side">
        <section className="panel info-panel">
          <div className="tabs" role="tablist">
            {tabs.map((tb, i) => (
              <button key={tb.label} role="tab" className={i === tab ? "on" : ""} onClick={() => setTab(i)}>{tb.label}</button>
            ))}
          </div>
          <div className="tab-body corner">
            {typeof current.content === "function" ? current.content(args) : current.content}
          </div>
        </section>
        <CodePanel code={lesson.code} params={params} defs={lesson.params} cycle={cycle} running={running} onRun={run} sim={sim} lang={lesson.codeLang} />
      </aside>

      <footer className="lessons">
        <h4>Lessons</h4>
        <LessonStrip lessons={lessons} idx={idx} done={done} go={go} />
      </footer>

      {drawer && (
        <div className="drawer" onClick={() => setDrawer(null)}>
          <div className="drawer-body panel" onClick={(e) => e.stopPropagation()}>
            <div className="panel-head">
              <h3>{drawer === "lessons" ? `${primer.track} · ${lessons.length} lessons` : "Glossary"}</h3>
              <button className="icon-btn" onClick={() => setDrawer(null)}><Icon name="close" size={14} /></button>
            </div>
            {drawer === "lessons" ? (
              <ol className="lesson-list">
                {lessons.map((l, i) => (
                  <li key={l.id} className={i === idx ? "on" : ""} onClick={() => go(i)}>
                    <span className="num">{String(i + 1).padStart(2, "0")}</span>
                    <span className="t">{l.title}</span>
                    {done.includes(l.id) && <span className="ok"><Icon name="check" size={14} /></span>}
                  </li>
                ))}
              </ol>
            ) : (
              <dl className="glossary">
                {primer.glossary!.map((g) => (
                  <div key={g.term}><dt>{g.term}</dt><dd>{g.def}</dd></div>
                ))}
              </dl>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function Overview({ lesson, args }: { lesson: Lesson; args: SceneArgs }) {
  const controls = lesson.params?.filter((p) => p.control) ?? [];
  return (
    <div className="overview">
      <h2>{lesson.title}</h2>
      <p>{lesson.summary}</p>
      {lesson.bullets && (
        <ul className="bullets">
          {lesson.bullets.map((b, i) => (
            <li key={i}><span className="bicon"><Icon name={b.icon} size={16} /></span><span>{b.text}</span></li>
          ))}
        </ul>
      )}
      {controls.length > 0 && (
        <div className="controls">
          {controls.map((c) => (
            <label key={c.key} className="control">
              <span>{c.label}</span>
              {c.range ? (
                <>
                  <input type="range" min={c.range.min} max={c.range.max} step={c.range.step ?? 1} value={Number(args.params[c.key])}
                    onChange={(e) => args.setParam(c.key, Number(e.target.value))} />
                  <b>{c.format ? c.format(args.params[c.key]) : args.params[c.key]}</b>
                </>
              ) : (
                <div className="seg">
                  {c.options!.map((o) => (
                    <button key={String(o)} className={o === args.params[c.key] ? "on" : ""} onClick={() => args.setParam(c.key, o)}>{c.format ? c.format(o) : o}</button>
                  ))}
                </div>
              )}
            </label>
          ))}
        </div>
      )}
      {lesson.widget?.(args)}
    </div>
  );
}

function LessonStrip({ lessons, idx, done, go }: { lessons: Lesson[]; idx: number; done: string[]; go: (i: number) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.children[idx]?.scrollIntoView({ behavior: "smooth", inline: "nearest", block: "nearest" });
  }, [idx]);
  const scroll = (d: number) => ref.current?.scrollBy({ left: d * 360, behavior: "smooth" });
  return (
    <div className="strip-wrap">
      <button className="strip-arrow left" onClick={() => scroll(-1)}><Icon name="chevronL" size={14} /></button>
      <div className="strip" ref={ref}>
        {lessons.map((l, i) => (
          <button key={l.id} className={`lesson-card ${i === idx ? "on" : ""}`} onClick={() => go(i)}>
            <div className="thumb"><IsoView scene={l.thumb} showLabels={false} padding={6} /></div>
            <div className="lc-title"><span>{i + 1}.</span> {l.title}</div>
            {done.includes(l.id) ? <span className="lc-ok"><Icon name="check" size={12} /></span> : <Icon name="chevron" size={14} />}
          </button>
        ))}
      </div>
      <button className="strip-arrow right" onClick={() => scroll(1)}><Icon name="chevron" size={14} /></button>
    </div>
  );
}

function RailBtn({ icon, label, onClick, active }: { icon: Parameters<typeof Icon>[0]["name"]; label: string; onClick: () => void; active?: boolean }) {
  return (
    <button className={`rail-btn ${active ? "on" : ""}`} onClick={onClick} title={label}>
      <Icon name={icon} size={18} />
      <span className="rail-label">{label}</span>
    </button>
  );
}

function useClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);
  return now;
}

/** Decorative PCB traces in the page corners. */
function Traces() {
  const trace = "M0 40 H60 L80 20 H140 M0 70 H40 L70 100 H160 M20 0 V30 L40 50 V120";
  return (
    <svg className="traces" viewBox="0 0 200 140" aria-hidden>
      <path d={trace} fill="none" stroke="currentColor" strokeWidth="1.2" />
      {[[140, 20], [160, 100], [40, 120], [60, 40]].map(([x, y], i) => (
        <rect key={i} x={x - 3} y={y - 3} width="6" height="6" fill="none" stroke="currentColor" strokeWidth="1.2" />
      ))}
      {Array.from({ length: 12 }, (_, i) => (
        <rect key={`s${i}`} x={110 + (i % 4) * 8} y={50 + Math.floor(i / 4) * 8} width="5" height="5" fill="currentColor" opacity={((i * 7) % 5) / 6} />
      ))}
    </svg>
  );
}
