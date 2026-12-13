import {GalleryMark, ThemeButton, prefersDark} from "./Gallery";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { HUB_URL, inSuite } from "./hub";
import { CodePanel } from "./CodePanel";
import { Icon, type AnyIcon } from "./Icon";
import type { Label, V3 } from "./iso";
import { IsoStage, IsoView } from "./IsoView";
import { Scope } from "./Scope";
import type { Input, Lesson, Params, Primer, SceneArgs, SimResult, Tab } from "./types";

const initialParams = (l: Lesson) =>
  Object.fromEntries((l.params ?? []).map((p) => [p.key, p.initial])) as Params;

function useStored<T>(key: string, init: T) {
  const [v, setV] = useState<T>(() => {
    try {
      const s = localStorage.getItem(key);
      return s ? { ...init, ...(JSON.parse(s) as T) } : init;
    } catch {
      return init;
    }
  });
  useEffect(() => localStorage.setItem(key, JSON.stringify(v)), [key, v]);
  return [v, setV] as const;
}

interface Settings {
  labels: boolean;
  grid: boolean;
  turntable: boolean;
  reduceMotion: boolean;
  dark: boolean;
  /** the live scope over the stage (undefined: shown) */
  scope?: boolean;
}

const prefersReduced = () => typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;

type Fly = null | "lessons" | "components" | "glossary" | "settings";

export function PrimerApp({ primer }: { primer: Primer }) {
  const lessons = primer.lessons;
  const indexFromHash = () => Math.max(0, lessons.findIndex((l) => `#${l.id}` === location.hash));
  const [idx, setIdx] = useState(indexFromHash);
  const lesson = lessons[idx];

  const [settings, setSettings] = useStored<Settings>(`${primer.id}:settings`, {
    labels: true, grid: true, turntable: false, reduceMotion: prefersReduced(), dark: prefersDark(),
  });
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => {
    if (k === "dark") localStorage.setItem("hub-theme", v ? "dark" : "light");
    setSettings((s) => ({ ...s, [k]: v }));
  };
  // the theme used to live on its own key
  useEffect(() => {
    if (localStorage.getItem("hub-theme")) set("dark", prefersDark());
    const old = localStorage.getItem(`${primer.id}:theme`);
    if (old) { set("dark", JSON.parse(old) === "dark"); localStorage.removeItem(`${primer.id}:theme`); }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const [done, setDone] = useState<string[]>(() => {
    try { return JSON.parse(localStorage.getItem(`${primer.id}:done`) ?? "[]"); } catch { return []; }
  });
  useEffect(() => localStorage.setItem(`${primer.id}:done`, JSON.stringify(done)), [primer.id, done]);
  const [justDone, setJustDone] = useState<string | null>(null);

  const [paramsBy, setParamsBy] = useState<Record<string, Params>>(primer.groups ?? {});
  const group = lesson.paramGroup ?? lesson.id;
  const defaults = useMemo(() => initialParams(lesson), [lesson]);
  const params = useMemo(() => ({...defaults,...paramsBy[group]}),[defaults,paramsBy,group]);
  const [input, setInputState] = useState<Input>({});
  const [running, setRunning] = useState(false);
  const [t, setT] = useState(0);
  const [tab, setTab] = useState(0);
  const [fly, setFly] = useState<Fly>(null);
  const [flyTop, setFlyTop] = useState(80);
  const [rail, setRail] = useState(false);
  const [loading, setLoading] = useState(0);
  const [focus, setFocus] = useState<{ at: V3; n: number; text: string } | null>(null);
  const [hot, setHot] = useState<string | undefined>();

  useEffect(() => {
    document.documentElement.dataset.theme = settings.dark ? "dark" : "light";
    document.documentElement.classList.toggle("reduce-motion", settings.reduceMotion);
  }, [settings.dark, settings.reduceMotion]);

  // "drawing the lessons" splash: a beat per lesson, then reveal
  useEffect(() => {
    if (loading >= lessons.length) return;
    const id = setTimeout(() => setLoading((n) => n + 1), 60);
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
    setFocus(null);
    setHot(undefined);
  }, [idx]); // eslint-disable-line react-hooks/exhaustive-deps

  // a focused component stays highlighted for a moment
  useEffect(() => {
    if (!hot) return;
    const id = setTimeout(() => setHot(undefined), 3200);
    return () => clearTimeout(id);
  }, [hot, focus?.n]);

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

  // keep the scene clear of the scope drawn over the stage
  const scopeRef = useRef<HTMLDivElement>(null);
  const [reserve, setReserve] = useState<[number, number] | undefined>();
  const hasScope = !!lesson.scope && settings.scope !== false;
  useEffect(() => {
    const el = scopeRef.current;
    if (!hasScope || !el) { setReserve(undefined); return; }
    const ro = new ResizeObserver(() => setReserve([el.offsetWidth + 16, el.offsetHeight + 16]));
    ro.observe(el);
    return () => ro.disconnect();
  }, [hasScope, lesson.id]);

  const go = (i: number) => {
    const n = (i + lessons.length) % lessons.length;
    history.replaceState(null, "", `#${lessons[n].id}`);
    setIdx(n);
  };

  const setParam = useCallback((k: string, v: number | string) => {
    setParamsBy((all) => ({ ...all, [group]: { ...all[group], [k]: v } }));
  }, [group]);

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
  const Stage = primer.stage;
  const scene = Stage ? undefined : lesson.scene(args);
  const stageComponents = useMemo(
    () => primer.stageLabels?.(lesson, params, paramsBy),
    [primer, lesson, params, paramsBy],
  );
  const components = stageComponents ?? scene?.prims.filter((p): p is Label => p.type === "label") ?? [];
  const defaultStage = () => <IsoStage scene={scene ?? lesson.scene(args)} resetKey={lesson.id} labels={settings.labels} onLabels={(v) => set("labels", v)}
    grid={settings.grid ? primer.grid ?? 10 : 0} motion={!settings.reduceMotion} turntable={settings.turntable}
    focus={focus} hot={hot} reserve={reserve} />;

  const run = () => {
    if (!running) {
      setT(0);
      if (!done.includes(lesson.id)) { setDone([...done, lesson.id]); setJustDone(lesson.id); }
    }
    setRunning((r) => !r);
  };
  const runRef = useRef(run);
  runRef.current = run;

  // presenter keys: clickers send PageUp / PageDown
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof Element && e.target.closest("input, textarea, select, [contenteditable]")) return;
      if (e.key === "Escape") setFly(null);
      else if (e.key === "PageDown" || e.key === "]") { go(idx + 1); e.preventDefault(); }
      else if (e.key === "PageUp" || e.key === "[") { go(idx - 1); e.preventDefault(); }
      else if (e.key.toLowerCase() === "r" && !e.ctrlKey && !e.metaKey) runRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const openFly = (which: Fly) => (e: React.MouseEvent) => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    setFlyTop(Math.max(10, Math.min(r.top - 8, window.innerHeight - 420)));
    setFly((f) => (f === which ? null : which));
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
    <div className="app" data-demo={primer.id}>
      <nav className={`rail ${rail ? "open" : ""}`} aria-label="Main">
        <button className="rail-toggle" onClick={() => setRail((r) => !r)} title={rail ? "Collapse menu" : "Expand menu"}>
          <Icon name={rail ? "chevronL" : "chevron"} size={16} />
        </button>
        <div className="rail-items">
          <RailBtn icon="home" label="Home" onClick={() => { go(0); setFly(null); }} active={idx === 0 && !fly} />
          <RailBtn icon="book" label="Lessons" onClick={openFly("lessons")} active={fly === "lessons"} />
          <RailBtn icon="chip" label="Components" onClick={openFly("components")} active={fly === "components"} badge={components.length || undefined} />
          <RailBtn icon={running ? "pause" : "play"} label={running ? "Stop" : "Run"} onClick={run} active={running} />
          {primer.glossary && <RailBtn icon="list" label="Glossary" onClick={openFly("glossary")} active={fly === "glossary"} />}
          <RailBtn icon="gear" label="Settings" onClick={openFly("settings")} active={fly === "settings"} />
        </div>
        {primer.credit && (
          <a className="credit" href={primer.credit.href} target="_blank" rel="noreferrer">
            <span>Designed by</span>
            <b>{primer.credit.label}</b>
          </a>
        )}
      </nav>
      {(fly || rail) && <div className="scrim" onClick={() => { setFly(null); setRail(false); }} />}
      {fly && (
        <div className={`flyout panel ${rail ? "wide" : ""}`} style={{ top: flyTop }} key={fly}>
          {fly === "lessons" && (
            <FlyPanel title={primer.track} meta={`${done.length} / ${lessons.length} done`}>
              <ol className="fly-list">
                {lessons.map((l, i) => (
                  <li key={l.id}>
                    <button className={i === idx ? "on" : ""} onClick={() => { go(i); setFly(null); }}>
                      <span className="fl-thumb"><IsoView scene={l.thumb} showLabels={false} padding={6} /></span>
                      <span className="fl-text"><b>{i + 1}. {l.title}</b></span>
                      {done.includes(l.id) && <span className="ok"><Icon name="check" size={13} /></span>}
                    </button>
                  </li>
                ))}
              </ol>
            </FlyPanel>
          )}
          {fly === "components" && (
            <FlyPanel title="Components" meta={`${components.length} in view`}>
              {components.length === 0 && <p className="fly-empty">Nothing labelled in this lesson.</p>}
              <ul className="fly-list">
                {components.map((c, i) => (
                  <li key={`${c.text}${i}`}>
                    <button className={hot === c.text ? "on" : ""} onClick={() => {
                      if(primer.stage)setFly(null);
                      setFocus((f) => ({ at: c.at, n: (f?.n ?? 0) + 1, text: c.text }));
                      setHot(c.text);
                      if (!settings.labels) set("labels", true);
                    }}>
                      <span className="fl-icon"><Icon name="target" size={15} /></span>
                      <span className="fl-text"><b>{c.text}</b>{c.detail && <small>{c.detail.replace(/\n/g, " ")}</small>}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </FlyPanel>
          )}
          {fly === "glossary" && primer.glossary && (
            <FlyPanel title="Glossary" meta={`${primer.glossary.length} terms`}>
              <dl className="glossary">
                {primer.glossary.map((g) => (
                  <div key={g.term}><dt>{g.term}</dt><dd>{g.def}</dd></div>
                ))}
              </dl>
            </FlyPanel>
          )}
          {fly === "settings" && (
            <FlyPanel title="Settings">
              <div className="fly-list">
                <Switch label="Callout labels" sub="Tags and pointers around the 3D view" on={settings.labels} set={(v) => set("labels", v)} />
                <Switch label="Floor grid" sub="The faint grid under the scene" on={settings.grid} set={(v) => set("grid", v)} />
                <Switch label="Turntable" sub="Turn 45° every few seconds when idle" on={settings.turntable} set={(v) => set("turntable", v)} />
                <Switch label="Live scope" sub="Waveforms at the test points, over the scene" on={settings.scope !== false} set={(v) => set("scope", v)} />
                <Switch label="Reduce motion" sub="Instant changes instead of animations" on={settings.reduceMotion} set={(v) => set("reduceMotion", v)} />
                <Switch label="Dark mode" sub="Ink-blue paper for dim rooms" on={settings.dark} set={(v) => set("dark", v)} />
              </div>
              <div className="keys">
                <div><kbd>PgDn</kbd><kbd>PgUp</kbd> next / previous lesson</div>
                <div><kbd>R</kbd> run or stop</div>
                <div><kbd>Q</kbd><kbd>E</kbd> rotate · <kbd>0</kbd> reset view</div>
              </div>
              <button className="btn-ghost danger" onClick={() => { if (confirm("Clear your progress for every lesson?")) setDone([]); }}>Reset progress</button>
            </FlyPanel>
          )}
        </div>
      )}

      <header className="top">
        <div className="brand" onClick={() => go(0)}>
          <GalleryMark slug={primer.id} fallback={primer.logo} />
          <div>
            <h1>{primer.title}</h1>
            <div className="tagline">{(primer.tagline ?? ["Explore", "Understand", "Build"]).join(" · ")}</div>
          </div>
        </div>
        <div className="top-right">
          {HUB_URL && (
            <a className="hub-link" href={HUB_URL} title="Every demo in one place">
              <Icon name="home" size={18} /><span>All demos</span>
            </a>
          )}
          <div className="progress-card" onClick={openFly("lessons")}>
            <Icon name="book" size={22} />
            <div>
              <div className="pc-label">{primer.track}</div>
              <div className="pc-row">
                <div className="bar"><i style={{ width: `${(done.length / lessons.length) * 100}%` }} /></div>
                <b>{done.length}/{lessons.length}</b>
              </div>
            </div>
          </div>
          <ThemeButton dark={settings.dark} change={v=>set("dark",v)} />
          <div className="clock">
            <div>{now.toLocaleDateString("en-US", { month: "short", day: "2-digit", year: "numeric" }).toUpperCase()}</div>
            <div>{now.toLocaleTimeString("en-GB")}</div>
          </div>
        </div>
      </header>

      <main className="stage-wrap">
        {Stage ? <Stage {...args} lesson={lesson} groups={paramsBy} settings={settings} focus={focus}
          go={(id)=>{const i=lessons.findIndex(l=>l.id===id);if(i!==-1)go(i)}}
          run={run} toggleScope={()=>set("scope",settings.scope===false)}
          toggleLabels={()=>set("labels",!settings.labels)} fallback={defaultStage}/> : defaultStage()}
        {!Stage && lesson.scope && (
          <div ref={scopeRef} className={`stage-scope ${settings.scope === false ? "closed" : ""}`}>
            <button className="stage-scope-toggle" title={settings.scope === false ? "Show the scope" : "Hide the scope"} onClick={() => set("scope", settings.scope === false)}>
              {settings.scope === false ? "Scope ▸" : "▾"}
            </button>
            {settings.scope !== false && <Scope {...lesson.scope(args)} />}
          </div>
        )}
      </main>

      <aside className="side">
        <section className="panel info-panel">
          <div className="tabs" role="tablist">
            {tabs.map((tb, i) => (
              <button key={tb.label} role="tab" aria-selected={i===tab} className={i === tab ? "on" : ""} onClick={() => setTab(i)}>{tb.label}</button>
            ))}
          </div>
          <div className="tab-body corner" key={`${lesson.id}:${tab}`}>
            {typeof current.content === "function" ? current.content(args) : current.content}
            {inSuite && primer.id === "learn-power-supplies" && tab === 0 && ["rectify","smooth","buck","boost","pi"].includes(lesson.id) && (
              <a className="hub-link experiment" href={`../circuit-lab/index.html#${lesson.id}`}>
                <Icon name="wave" /> Try a related circuit →
              </a>
            )}
          </div>
        </section>
        <CodePanel key={lesson.id} code={lesson.code} params={params} defs={lesson.params} cycle={cycle} running={running} onRun={run} sim={sim} lang={lesson.codeLang} />
      </aside>

      <footer className="lessons">
        <h4>Lessons <span>{String(idx + 1).padStart(2,"0")} / {String(lessons.length).padStart(2,"0")}</span></h4>
        <LessonStrip lessons={lessons} idx={idx} done={done} go={go} justDone={justDone} />
      </footer>
    </div>
  );
}

function FlyPanel({ title, meta, children }: { title: string; meta?: string; children: ReactNode }) {
  return (
    <>
      <div className="fly-head"><h3>{title}</h3>{meta && <span>{meta}</span>}</div>
      <div className="fly-body">{children}</div>
    </>
  );
}

function Switch({ label, sub, on, set }: { label: string; sub: string; on: boolean; set: (v: boolean) => void }) {
  return (
    <button className="switch-row" role="switch" aria-checked={on} onClick={() => set(!on)}>
      <span className="fl-text"><b>{label}</b><small>{sub}</small></span>
      <span className={`switch ${on ? "on" : ""}`}><i /></span>
    </button>
  );
}

function Overview({ lesson, args }: { lesson: Lesson; args: SceneArgs }) {
  const controls = lesson.params?.filter((p) => p.control && (!p.visible || p.visible(args.params))) ?? [];
  return (
    <div className="overview">
      <h2>{lesson.title}</h2>
      <p>{lesson.summary}</p>
      {lesson.bullets && (
        <ul className="bullets">
          {lesson.bullets.map((b, i) => (
            <li key={i} style={{ animationDelay: `${120 + i * 70}ms` }}><span className="bicon"><Icon name={b.icon} size={16} /></span><span>{b.text}</span></li>
          ))}
        </ul>
      )}
      {controls.length > 0 && (
        <div className="controls">
          {controls.map((c) => (
            <div key={c.key} role="group" aria-label={c.label} className="control">
              <span>{c.label}</span>
              {c.range ? (
                <>
                  <input type="range" aria-label={c.label} min={c.range.min} max={c.range.max} step={c.range.step ?? 1} value={Number(args.params[c.key])}
                    onChange={(e) => args.setParam(c.key, Number(e.target.value))} />
                  <b>{(c.display ?? c.format)?.(args.params[c.key]) ?? args.params[c.key]}</b>
                </>
              ) : (
                <div className="seg">
                  {c.options!.map((o) => (
                    <button key={String(o)} aria-pressed={o === args.params[c.key]} className={o === args.params[c.key] ? "on" : ""} onClick={() => args.setParam(c.key, o)}>{(c.display ?? c.format)?.(o) ?? o}</button>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
      {lesson.widget?.(args)}
    </div>
  );
}

function LessonStrip({ lessons, idx, done, go, justDone }: { lessons: Lesson[]; idx: number; done: string[]; go: (i: number) => void; justDone: string | null }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const strip = ref.current;
    const card = strip?.children[idx] as HTMLElement | undefined;
    if (!strip || !card) return;
    // scroll the strip only, never the page
    const l = card.offsetLeft - strip.offsetLeft, r = l + card.offsetWidth;
    if (l < strip.scrollLeft) strip.scrollTo({ left: l - 40, behavior: "smooth" });
    else if (r > strip.scrollLeft + strip.clientWidth) strip.scrollTo({ left: r - strip.clientWidth + 40, behavior: "smooth" });
  }, [idx]);
  const scroll = (d: number) => ref.current?.scrollBy({ left: d * 360, behavior: "smooth" });
  return (
    <div className="strip-wrap">
      <button className="strip-arrow left" onClick={() => scroll(-1)}><Icon name="chevronL" size={14} /></button>
      <div className="strip" ref={ref}>
        {lessons.map((l, i) => (
          <button key={l.id} className={`lesson-card ${i === idx ? "on" : ""} ${justDone === l.id ? "just-done" : ""}`} onClick={() => go(i)}>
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

function RailBtn({ icon, label, onClick, active, badge }: { icon: AnyIcon; label: string; onClick: (e: React.MouseEvent) => void; active?: boolean; badge?: number }) {
  return (
    <button className={`rail-btn ${active ? "on" : ""}`} onClick={onClick} title={label}>
      <span className="rail-ico"><Icon name={icon} size={19} />{badge !== undefined && <i className="rail-badge">{badge}</i>}</span>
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
