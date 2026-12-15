import { useState, useRef, useEffect, type RefObject } from "react";
import { DEMOS } from "./demos";
import { Artwork } from "../../../packages/kit/src/Artwork";
import { labStorage, showOrigin, showTarget } from "../../../packages/kit/src/presentation";
import "./present.css";
import { cues } from "./guide";

const episodes: Record<string, [string, string, string?]> = {
  "circuit-lab": [
    "Can a single capacitor smooth the output?",
    "Compare the valleys on the held and live traces. The capacitor feeds the same load between charging pulses.",
  ],
  "pcb-design-lab": [
    "How much does moving one part matter?",
    "Follow the highlighted loop through the input capacitor, switch and diode. Compare its area before and after moving C2.",
  ],
  "emi-emc-lab": [
    "Which noise path survives the filter?",
    "Look at the tallest remaining peak. The input filter reduces differential ripple. The choke addresses the common-mode path.",
  ],
  "dishwasher-lab": [
    "What happens when the machine cannot fill?",
    "Compare the command at the inlet valve with the measured flow. Watch which parts of the cycle the controller prevents.",
  ],
  "motor-lab": [
    "What happens when the shaft stalls?",
    "Compare speed, phase current and shaft power. The torque–speed graph shows where the load meets the motor curve.",
  ],
  "battery-lab": [
    "Can one weak group limit the whole pack?",
    "Look for the first group to empty. Compare usable energy and runtime with the original pack.",
  ],
  "power-electronics-lab": [
    "What changes at light load?",
    "Follow the inductor current down to zero. The converter now spends part of the cycle with no inductor current.",
  ],
  "board-lab": [
    "Where does a signal go on the real board?",
    "Track the selected connection across copper layers and its schematic sheet. Switch views to keep the same selection in context.",
  ],
  "device-lab": [
    "What is inside this enclosure?",
    "Separate the mechanical assembly, then inspect the stack from another angle. Select a component to isolate its shape.",
  ],
  "fixture-lab": [
    "How do test points become a fixture?",
    "Follow the numbered contacts from the layout to the physical probe stack. Check probe spacing and clearance before export.",
  ],
  "test-station": [
    "Can the bench catch a faulty board?",
    "Compare a passing sample with a simulated failure. Locate the first failed measurement and compare it with the allowed window.",
  ],
  "learn-power-supplies": [
    "What does the next stage add?",
    "Follow the newly installed parts. Compare the rectified input and the voltage held between the peaks.",
    "rectify",
  ],
  "learn-arduino": [
    "How does a digital output change brightness?",
    "Follow the LED and the pulse train together. The duty cycle controls how much of each period is on.",
    "fade",
  ],
  "learn-git": [
    "How do two lines of work come together?",
    "Watch both histories feed the merge commit. Follow the branch labels as the commands run.",
    "merge",
  ],
};
type Route = { title: string; summary: string; slugs: string[] };
const routes: Route[] = [
  {
    title: "Design review",
    summary: "Start at the scope, refine a PCB and diagnose a failure in a finished product.",
    slugs: ["circuit-lab", "pcb-design-lab", "emi-emc-lab", "dishwasher-lab", "test-station"],
  },
  {
    title: "Power & motion",
    summary: "Build a supply, follow the energy and bring an appliance to life.",
    slugs: ["learn-power-supplies", "power-electronics-lab", "battery-lab", "motor-lab", "dishwasher-lab"],
  },
  {
    title: "From CAD to test",
    summary: "Take apart a device, inspect a board and see how production checks work.",
    slugs: ["device-lab", "board-lab", "fixture-lab", "test-station"],
  },
  {
    title: "Code & circuits",
    summary: "Merge a change, drive an LED and look at the electrical response.",
    slugs: ["learn-git", "learn-arduino", "circuit-lab"],
  },
];
const all = [...new Set(routes.flatMap((t) => t.slugs))];
const byId = new Map(DEMOS.map((d) => [d.slug, d]));
const titleFor = (slugs: string[]) =>
  routes.find((t) => t.slugs.join() === slugs.join())?.title ??
  (slugs.join() === all.join() ? "All demos" : "My presentation");
const parseList = (ids: unknown) =>
  Array.isArray(ids) ? [...new Set(ids.filter((x): x is string => typeof x === "string" && byId.has(x)))] : [];
const saved = "primer:presentation-v1";
export function getPicks() {
  try {
    return parseList(JSON.parse(labStorage.getItem(saved) ?? "[]"));
  } catch {
    return [];
  }
}
export function savePicks(ids: string[]) {
  try {
    labStorage.setItem(saved, JSON.stringify(ids));
  } catch {
    /* still available in this tab */
  }
}

export function readShow() {
  const [key, list, index, play] = location.hash.slice(1).split("/");
  if (key !== "show" || !list || list.length > 600) return null;
  const slugs = parseList(list.split(","));
  if (!slugs.length) return null;
  return {
    slugs,
    auto: play === "play",
    index: Math.max(0, Math.min(slugs.length - 1, Math.trunc(Number(index) || 0))),
  };
}
export type Show = NonNullable<ReturnType<typeof readShow>>;
export function showHash({ slugs, index, auto }: Show) {
  return "#show/" + slugs.join(",") + "/" + index + (auto ? "/play" : "");
}
const paths = {
  left: "M15 5l-7 7 7 7",
  right: "M9 5l7 7-7 7",
  close: "M5 5l14 14M19 5L5 19",
  play: "M7 4l13 8-13 8z",
  restart: "M3 11a9 9 0 1 1 2 7M3 4v7h7",
  expand: "M4 10V4h6m4 0h6v6m0 4v6h-6M4 14v6h6",
  shrink: "M10 4v6H4m10-6v6h6M4 14h6v6m4 0v-6h6",
  menu: "M9 6h12M9 12h12M9 18h12M3 6h1M3 12h1M3 18h1",
  note: "M9 18h6M10 21h4M8 15a7 7 0 1 1 8 0l-1 3H9z",
  add: "M12 5v14M5 12h14",
  check: "M4 12l5 5L20 6",
  copy: "M9 9h12v12H9zM4 15H3V3h12v1",
};
export function Glyph({ name }: { name: keyof typeof paths }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden
      width="18"
      height="18"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      fill={name === "play" ? "currentColor" : "none"}
    >
      <path d={paths[name]} />
    </svg>
  );
}
const num = (n: number) => String(n).padStart(2, "0");
function MiniArt({ id }: { id: string }) {
  return (
    <span className="miniArt" data-demo={id}>
      <Artwork slug={id} fallback={null} />
    </span>
  );
}
export function Picker({
  modal,
  start,
  picks,
  update,
}: {
  modal: RefObject<HTMLDialogElement>;
  start: (s: string[], auto?: boolean) => void;
  picks: string[];
  update: (s: string[]) => void;
}) {
  const [edit, change] = useState(false);
  function move(i: number, dir: number) {
    const fresh = [...picks];
    fresh.splice(i + dir, 0, ...fresh.splice(i, 1));
    update(fresh);
  }
  return (
    <dialog
      className="tour-picker"
      aria-label="Choose a presentation"
      ref={modal}
      onClose={() => change(false)}
      onClick={(e) => {
        if (e.target === modal.current) modal.current?.close();
      }}
    >
      <div className="picker-body">
        <div className="show-label">
          <span>Live presentations</span>
          <button aria-label="Close presentations" onClick={() => modal.current?.close()}>
            <Glyph name="close" />
          </button>
        </div>
        <h2>{edit ? "Build your own tour" : "What would you like to show?"}</h2>
        <p>
          {edit
            ? "Choose demos in the order you want to present them. Your selection stays in this browser."
            : "Each stop opens a working demo with a suggested action. Use Page Down and Page Up to move between stops."}
        </p>
        {edit ? (
          <div className="tour-custom">
            {picks.map((id, i) => (
              <div key={id}>
                <b>{num(i + 1)}</b>
                <span>{byId.get(id)!.title}</span>
                <button aria-label={"Move " + byId.get(id)!.title + " up"} disabled={!i} onClick={() => move(i, -1)}>
                  ↑
                </button>
                <button
                  aria-label={"Move " + byId.get(id)!.title + " down"}
                  disabled={i === picks.length - 1}
                  onClick={() => move(i, 1)}
                >
                  ↓
                </button>
                <button
                  aria-label={"Remove " + byId.get(id)!.title}
                  onClick={() => update(picks.filter((x) => x !== id))}
                >
                  <Glyph name="close" />
                </button>
              </div>
            ))}
            <section>
              {DEMOS.filter((d) => !picks.includes(d.slug)).map((d) => (
                <button key={d.slug} onClick={() => update([...picks, d.slug])}>
                  <Glyph name="add" />
                  {d.title}
                </button>
              ))}
            </section>
          </div>
        ) : (
          <div className="routes">
            {routes.map((route) => (
              <button className="route" key={route.title} onClick={() => start(route.slugs)}>
                <MiniArt id={route.slugs[0]} />
                <b>{route.title}</b>
                <span>{route.summary}</span>
                <small>
                  {route.slugs.length} stops <Glyph name="right" />
                </small>
              </button>
            ))}
          </div>
        )}
        <div className="picker-actions">
          {!edit && (
            <button className="tour-btn run-show" onClick={() => start(routes[0].slugs, true)}>
              <Glyph name="play" />
              Play design review
            </button>
          )}
          <button onClick={() => change(!edit)}>
            {edit ? "← Tours" : picks.length ? "Edit my tour" : "Build my own"}
          </button>
          {!edit && <button onClick={() => start(all)}>All {all.length} demos</button>}
          {(edit || picks.length > 0) && (
            <button className="tour-btn" disabled={!picks.length} onClick={() => start(picks)}>
              Start my tour · {picks.length}
              <Glyph name="play" />
            </button>
          )}
        </div>
      </div>
    </dialog>
  );
}

type Measurement = { metric: string; value: string };
type Ledger = Record<string, Measurement>;
function Results({
  slugs,
  records,
  finished,
  revisit,
  replay,
  resume,
  exit,
}: {
  replay: () => void;
  slugs: string[];
  records: Ledger;
  finished: boolean;
  revisit: (n: number) => void;
  resume: () => void;
  exit: () => void;
}) {
  const back = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    back.current?.focus({ preventScroll: true });
  }, []);
  const readings = slugs.filter((s) => records[s]).length;
  return (
    <main className="review-page">
      <div className="review-banner">
        <b>
          <i /> Primers
        </b>
        <span>Session notes</span>
        <button onClick={resume}>{finished ? "Last demo" : "Resume tour"}</button>
        <button ref={back} onClick={exit}>
          Back to gallery <Glyph name="right" />
        </button>
      </div>
      <div className="review-sheet">
        <div className="review-intro">
          <div>
            <small>Engineering demo　/　{num(slugs.length)} stops</small>
            <h1>{titleFor(slugs)}</h1>
            <p>
              {readings
                ? "Recorded in this session. Select a demo to try it again."
                : "Select a demo to begin. Readings will appear here as you go."}
            </p>
          </div>
          <div className="review-print">
            <button onClick={replay}>
              <Glyph name="restart" />
              Replay tour
            </button>
            <button className="tour-btn" onClick={() => window.print()}>
              Print / save PDF
            </button>
          </div>
        </div>
        <ol>
          {slugs.map((id, i) => {
            const d = byId.get(id)!,
              r = records[id];
            const [question, note] = episodes[id] ?? [d.title, d.summary];
            return (
              <li key={id}>
                <button onClick={() => revisit(i)} aria-label={"Revisit " + d.title}>
                  <MiniArt id={id} />
                  <span className="review-copy">
                    <small>
                      {num(i + 1)}　/　{d.title}
                    </small>
                    <b>{question}</b>
                    <span>{note}</span>
                  </span>
                  <span className={"review-outcome" + (!r ? " empty-result" : "")}>
                    <small>{r?.metric ?? "No reading yet"}</small>
                    <strong>{r?.value ?? "Open demo"}</strong>
                  </span>
                  <Glyph name="right" />
                </button>
              </li>
            );
          })}
        </ol>
        <p className="review-caveat">
          Readings come from teaching models and sample files. These examples illustrate separate engineering decisions.
          They do not certify hardware performance.
        </p>
      </div>
    </main>
  );
}
export function Presentation({ show, move, exit }: { show: Show; move: (n: number) => void; exit: () => void }) {
  const { slugs, index } = show;
  const id = slugs[index],
    demo = byId.get(id)!;
  const [question, note, hash] = episodes[id] ?? [demo.title, demo.summary];
  const ledger = useRef<Ledger>({});
  const [summary, review] = useState<"finish" | "review" | null>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const slide = useRef<HTMLDivElement>(null);
  const menu = useRef<HTMLDialogElement>(null);
  const [pending, busy] = useState(true),
    [slow, delayed] = useState(false);
  const [action, offer] = useState("");
  const [automatic, autoplay] = useState(show.auto);
  const [beat, advance] = useState(0);
  const [reading, display] = useState<Measurement>();
  const lines = cues[id] ?? [note];
  const [inactive, suspend] = useState(document.hidden);
  const delay = beat === 0 ? 5000 : beat === lines.length - 1 ? 6200 : 5200;
  const pause = () => autoplay(false);
  function guide() {
    if (automatic) {
      pause();
      return;
    }
    notes(false);
    if (changed.current) reset();
    autoplay(true);
  }
  const changed = useRef(false);
  const [attempt, restart] = useState(0);
  const [help, notes] = useState(false);
  const [full, fullscreen] = useState(!!document.fullscreenElement);
  const [scale, resize] = useState(1);
  const [copied, copy] = useState("");
  const [theme] = useState(
    () =>
      document.documentElement.dataset.theme ??
      labStorage.getItem("hub-theme") ??
      (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"),
  );
  const src =
    (import.meta.env.PROD ? "./" : "./dist/") + id + "/index.html?present=1&theme=" + theme + (hash ? "#" + hash : "");
  function send(kind: string) {
    frame.current?.contentWindow?.postMessage({ channel: "primer-show", kind, label: action }, showTarget());
  }
  const last = index === slugs.length - 1;
  function go(n: number) {
    if (n < 0 || n === index) return;
    if (n >= slugs.length) {
      pause();
      review("finish");
      return;
    }
    advance(0);
    display(undefined);
    changed.current = false;
    delete ledger.current[slugs[n]];
    busy(true);
    offer("");
    move(n);
  }
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (menu.current?.open || e.ctrlKey || e.metaKey || e.altKey) return;
      if (summary) {
        if (e.key === "Escape") review(null);
        return;
      }
      if (automatic && e.key === "Escape") {
        pause();
        return;
      }
      if (e.key === "Escape") {
        if (help) notes(false);
        else if (!document.fullscreenElement) exit();
        return;
      }
      if (e.key === "PageDown" || e.key === "ArrowRight") {
        e.preventDefault();
        go(index + 1);
      }
      if (e.key === "PageUp" || e.key === "ArrowLeft") {
        e.preventDefault();
        go(index - 1);
      }
    };
    const onMessage = (e: MessageEvent) => {
      if (
        !frame.current ||
        e.source !== frame.current.contentWindow ||
        !showOrigin(e.origin) ||
        e.data?.channel !== "primer-show"
      )
        return;
      if (summary) return;
      if (e.data.kind === "pause") {
        changed.current = true;
        pause();
      }
      if (e.data.kind === "reading" && typeof e.data.metric === "string" && typeof e.data.value === "string") {
        ledger.current[id] = { metric: e.data.metric.slice(0, 60), value: e.data.value.slice(0, 100) };
        display(ledger.current[id]);
      }
      if (e.data.kind === "ready" && typeof e.data.label === "string") {
        offer(e.data.label);
        busy(false);
      }
      if (e.data.kind === "next") go(index + 1);
      if (e.data.kind === "previous") go(index - 1);
    };
    window.addEventListener("message", onMessage);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("message", onMessage);
      window.removeEventListener("keydown", onKey);
    };
  }, [index, exit, help, summary, id, automatic]);
  useEffect(() => {
    const visibility = () => suspend(document.hidden);
    document.addEventListener("visibilitychange", visibility);
    return () => document.removeEventListener("visibilitychange", visibility);
  }, []);
  useEffect(() => {
    if (!automatic || pending || !action || inactive || summary) return;
    const timer = window.setTimeout(() => {
      if (beat >= lines.length - 1) go(index + 1);
      else {
        send("run");
        advance((n) => n + 1);
      }
    }, delay);
    return () => window.clearTimeout(timer);
  }, [automatic, pending, action, beat, index, delay, lines.length, inactive, summary]);
  useEffect(() => {
    const timer = setTimeout(() => delayed(true), 11000);
    return () => {
      clearTimeout(timer);
      delayed(false);
    };
  }, [index, attempt]);
  useEffect(() => {
    if (summary) return;
    send("check");
    const ob = new ResizeObserver(([e]) => {
      const { width, height } = e.contentRect;
      // Projectors often have 720 pixels of vertical space. Fit the entire
      // desktop workspace within it and let compact touch layouts scroll.
      resize(width >= 960 ? Math.min(1, Math.max(0.72, Math.min(height / 770, width / 1160))) : 1);
    });
    ob.observe(slide.current!);
    const onFull = () => fullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onFull);
    return () => {
      ob.disconnect();
      document.removeEventListener("fullscreenchange", onFull);
    };
  }, [summary]);
  async function link() {
    try {
      await navigator.clipboard.writeText(location.href);
      copy("Link copied");
    } catch {
      copy("Copy the address bar");
    }
    setTimeout(() => copy(""), 2200);
  }
  const reset = () => {
    delete ledger.current[id];
    changed.current = false;
    advance(0);
    display(undefined);
    offer("");
    busy(true);
    restart((k) => k + 1);
  };
  function revisit(n: number) {
    delete ledger.current[slugs[n]];
    review(null);
    if (n === index) reset();
    else go(n);
  }
  return (
    <>
      {summary && (
        <Results
          slugs={slugs}
          records={ledger.current}
          finished={summary === "finish"}
          exit={exit}
          revisit={revisit}
          resume={() => review(null)}
          replay={() => {
            ledger.current = {};
            revisit(0);
          }}
        />
      )}
      <main className="show-shell" aria-hidden={!!summary}>
        <div className="show-bar">
          <button
            className="show-index"
            title="Jump to another stop"
            aria-label="Presentation stops"
            onClick={() => {
              pause();
              menu.current?.showModal();
            }}
          >
            <Glyph name="menu" />
            <span>
              {num(index + 1)} / {num(slugs.length)}
            </span>
          </button>
          <div className="show-title">
            <small>
              {titleFor(slugs)}　/　{demo.title}
            </small>
            <b>{question}</b>
          </div>
          <button
            className="show-action"
            disabled={!action || pending}
            onClick={() => {
              pause();
              changed.current = true;
              send("run");
            }}
          >
            <Glyph name="play" />
            {action || (pending ? "Loading…" : "In progress…")}
          </button>
          <button
            className="auto-guide"
            aria-label={automatic ? "Pause guided playback" : "Start guided playback"}
            title={automatic ? "Pause guided playback" : "Play this tour automatically from this stop"}
            aria-pressed={automatic}
            onClick={guide}
          >
            {automatic ? (
              <>
                <span>Ⅱ</span> Pause
              </>
            ) : (
              <>
                <Glyph name="play" />
                {beat > 0 && !changed.current ? "Resume" : "Auto"}
              </>
            )}
          </button>
          <button
            title="Talking point"
            aria-label="Talking point"
            aria-pressed={help}
            onClick={() => {
              pause();
              notes(!help);
            }}
          >
            <Glyph name="note" />
          </button>
          <button className="wide-tool" title="Restart this demo" aria-label="Restart this demo" onClick={reset}>
            {" "}
            <Glyph name="restart" />
          </button>
          {document.fullscreenEnabled && (
            <button
              className="wide-tool"
              title={full ? "Leave full screen" : "Full screen"}
              aria-label={full ? "Leave full screen" : "Full screen"}
              onClick={() =>
                void (full ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() =>
                  notes(true),
                )
              }
            >
              <Glyph name={full ? "shrink" : "expand"} />
            </button>
          )}
          <div className="show-nav">
            <button title="Previous stop" aria-label="Previous stop" disabled={!index} onClick={() => go(index - 1)}>
              <Glyph name="left" />
            </button>
            <button
              title={last ? "Finish tour" : "Next stop"}
              aria-label={last ? "Finish tour" : "Next stop"}
              onClick={() => go(index + 1)}
            >
              {last ? "Finish" : "Next"}
              {!last && <Glyph name="right" />}
            </button>
          </div>
          <button title="Exit presentation" aria-label="Exit presentation" onClick={exit}>
            <Glyph name="close" />
          </button>
        </div>
        <div className="show-progress">
          <i style={{ width: ((index + 1) * 100) / slugs.length + "%" }} />
        </div>
        {automatic && (
          <div className="show-narration" aria-live="polite">
            <div className="show-caption">
              <b>{beat === 0 ? "Watch" : beat === lines.length - 1 ? "Result" : "Observe"}</b>
              <span>
                {!pending && !action && id === "test-station"
                  ? beat === 1
                    ? "Running the reference board through all 17 steps…"
                    : "Testing the second board. Watch the reading at TP6…"
                  : lines[beat]}
              </span>
            </div>
            {reading && (
              <strong>
                <small>{reading.metric}</small>
                {reading.value}
              </strong>
            )}
            {!pending && action && !inactive && (
              <i key={id + beat + action} style={{ animationDuration: delay + "ms" }} />
            )}
          </div>
        )}
        {help && !automatic && (
          <div className="show-note">
            <Glyph name="note" />
            <span>{note}</span>
            <button aria-label="Hide talking point" onClick={() => notes(false)}>
              <Glyph name="close" />
            </button>
          </div>
        )}
        <div className="show-slide" ref={slide}>
          <iframe
            ref={frame}
            key={id + attempt}
            title={demo.title}
            src={src}
            style={{ width: 100 / scale + "%", height: 100 / scale + "%", transform: "scale(" + scale + ")" }}
            onLoad={() => send("check")}
          />
          {pending && (
            <div className="show-loading" role="status">
              <MiniArt id={id} />
              <b>{demo.title}</b>
              {slow ? (
                <>
                  <span>This stop is taking longer to load.</span>
                  <button onClick={reset}>Try again</button>
                </>
              ) : (
                <i />
              )}
            </div>
          )}
        </div>
        <dialog
          className="tour-picker stops"
          ref={menu}
          aria-label="Presentation stops"
          onClick={(e) => {
            if (e.target === menu.current) menu.current?.close();
          }}
        >
          <div className="picker-body">
            <div className="show-label">
              {titleFor(slugs)}
              <button onClick={() => menu.current?.close()} aria-label="Close stops">
                <Glyph name="close" />
              </button>
            </div>
            {slugs.map((s, i) => (
              <button
                key={s}
                className="stop"
                aria-current={i === index ? "step" : undefined}
                onClick={() => {
                  menu.current?.close();
                  go(i);
                }}
              >
                <b>{num(i + 1)}</b>
                <span>{byId.get(s)!.title}</span>
                <Glyph name="right" />
              </button>
            ))}
            <div className="picker-actions">
              <button
                className="play-compact"
                onClick={() => {
                  menu.current?.close();
                  guide();
                }}
              >
                Play tour
              </button>
              <button
                onClick={() => {
                  menu.current?.close();
                  review("review");
                }}
              >
                Session notes
              </button>
              <button
                onClick={() => {
                  menu.current?.close();
                  reset();
                }}
              >
                Restart stop
              </button>
              {location.protocol !== "file:" && (
                <button onClick={link}>
                  <Glyph name="copy" />
                  {copied || "Copy tour link"}
                </button>
              )}
            </div>
          </div>
        </dialog>
      </main>
    </>
  );
}
