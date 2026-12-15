import { useEffect, useRef, useState } from "react";
import { GalleryMark, Icon, useDemoReading, useDemoAction, useGalleryTheme, ThemeButton } from "@primer/kit";
import { defaultSequence, readFixture, reportCsv, type Result, type Run, type Step } from "./model";
import { SimBench } from "./bench";
import { limitsOf, runSequence } from "./runner";
import sample from "../public/samples/elkpi-fixture.json?raw";
import "./review.css";

// The preview always constructs its own simulated instruments. It has no
// project, port, bridge, operator or history settings and never stores runs.
const fixture = readFixture(sample);
const sequence = defaultSequence(fixture);
const options = [
  {
    fault: "none",
    label: "Reference board",
    title: "Run reference board",
    note: "Follow the current, voltage rails and firmware responses through one complete sequence.",
  },
  {
    fault: "rail",
    label: "Low 1V8 rail",
    title: "Test a low rail",
    note: "The supply current passes. Watch the reading at TP6 and the minimum allowed voltage.",
  },
  {
    fault: "current",
    label: "Excess current",
    title: "Test excess current",
    note: "The supply reaches its current limit. See why the voltage checks are skipped.",
  },
  {
    fault: "uart",
    label: "No boot reply",
    title: "Test missing reply",
    note: "All rail checks pass. The station still needs a READY message from the board.",
  },
] as const;
type Scenario = (typeof options)[number];
const bad = (r: Result) => r.status === "fail" || r.status === "error";
const number = (i: number) => String(i).padStart(2, "0");
const band = (s: Step) =>
  s.kind === "measure" ? limitsOf(s, "V") : s.kind === "current" ? limitsOf(s, "A") : s.expect || "";
const between = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));
const label = (s: Step) =>
  s.kind === "measure" && s.probe ? s.probe + " · " + s.name.replace(" (record)", "") : s.name;
function dial(s: Step, r?: Result, prior?: Result) {
  const lo = s.min,
    hi = s.max;
  if (hi === undefined || lo === undefined || hi <= lo) return;
  const unit = s.kind === "current" ? "A" : "V";
  const width = hi - lo;
  const scale = (x: number) => between(((x - lo) / width) * 0.44 + 0.28, 0.02, 0.98);
  function pos(x: number, rad = 86) {
    const angle = Math.PI * (1 + x);
    return [140 + rad * Math.cos(angle), 108 + rad * Math.sin(angle)];
  }
  function arc(a: number, b: number) {
    return "M" + pos(a).join(" ") + " A86 86 0 0 1 " + pos(b).join(" ");
  }
  const v = r?.num;
  return (
    <svg
      className="trial-gauge"
      viewBox="0 0 280 139"
      aria-label={"Acceptable range " + lo + " to " + hi + " " + unit}
      role="img"
    >
      <path d={arc(0, 1)} fill="none" stroke="#2a4861" strokeWidth="9" strokeLinecap="round" />
      <path d={arc(0.28, 0.72)} fill="none" stroke="#65e2c5" strokeWidth="9" />
      {Array.from({ length: 51 }, (_, i) => (
        <path
          key={i}
          d={"M" + pos(i / 50, 95).join(" ") + " L" + pos(i / 50, i % 5 ? 98 : 102).join(" ")}
          stroke={i % 5 ? "#67859f" : "#b5d6df"}
          strokeWidth=".95"
        />
      ))}
      {prior?.num !== undefined && (
        <circle
          cx={pos(scale(prior.num))[0]}
          cy={pos(scale(prior.num))[1]}
          r="3.7"
          fill="#122b40"
          stroke="white"
          strokeWidth="1.6"
        />
      )}
      {v !== undefined && (
        <g
          style={{
            transformOrigin: "140px 108px",
            transform: "rotate(" + 180 * scale(v) + "deg)",
            transition: "transform .45s",
          }}
        >
          <path d="M43 108L140 104V112Z" fill={bad(r!) ? "#ff976e" : "#ffda97"} />
          <circle cx={140} cy={108} r="6" fill="#d8eeee" />
        </g>
      )}
      <text textAnchor="middle" x="57" y="128">
        Min {lo} {unit}
      </text>
      <text textAnchor="middle" x="223" y="128">
        Max {hi} {unit}
      </text>
    </svg>
  );
}
function describe(s: Step, r?: Result) {
  if (!r) return "Choose a board condition and run the sequence. Select any completed step to inspect it.";
  if (r.num !== undefined && r.lo !== undefined && r.hi !== undefined) {
    if (bad(r)) {
      const low = r.num < r.lo,
        delta = Math.abs(r.num - (low ? r.lo : r.hi));
      return (
        +delta.toFixed(4) +
        " " +
        r.unit +
        (low ? " below the lower limit." : " above the upper limit.") +
        " The sequence stops here. Later steps are skipped."
      );
    }
    return (
      "Within the test window. The closest limit is " +
      Math.min(r.num - r.lo, r.hi - r.num).toFixed(3) +
      " " +
      r.unit +
      " away."
    );
  }
  if (bad(r))
    return (
      (r.note || "The board did not send the expected response").replace(/[. ]+$/, "") +
      ". The remaining tests are skipped."
    );
  if (s.kind === "measure" && !r.limits)
    return "This channel records a voltage for review. It has no pass or fail limits.";
  if (s.kind === "uart") return "Received the response expected by the firmware check.";
  return r.note || "This step completed on the simulated bench.";
}

function download(runs: Run[]) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob(["\ufeff" + reportCsv(runs)], { type: "text/csv;charset=utf-8" }));
  a.download = "simulated-board-tests.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}
export function BenchDemo({ close }: { close?: () => void }) {
  const [dark, theme] = useGalleryTheme();
  const [selected, choose] = useState<Scenario>(options[0]);
  const [records, save] = useState<Run[]>([]);
  const [step, inspect] = useState(sequence.steps.findIndex((s) => s.probe === "TP6"));
  const [readings, display] = useState<Result[]>([]);
  const [running, busy] = useState(false);
  const [active, advance] = useState(-1);
  const [message, notify] = useState("");
  const [last, finish] = useState<Run>();
  const abort = useRef<AbortController>();
  const viewport = useRef<HTMLDivElement>(null);
  const serial = "SIM-" + String(records.length + 1).padStart(4, "0");
  const passed = records.filter((r) => r.pass);
  const recent = passed.filter((r) => r !== last).at(-1);
  const firstFailure = last?.results.findIndex(bad) ?? -1;
  const suggestion = last?.pass ? options[1] : last ? options[0] : selected;
  useEffect(
    () => () => {
      abort.current?.abort();
      abort.current = undefined;
    },
    [],
  );
  useEffect(() => {
    const list = viewport.current;
    if (!list) return;
    const row = list.children[running ? active : step] as HTMLElement | undefined;
    if (!row) return;
    const a = row.getBoundingClientRect(),
      b = list.getBoundingClientRect();
    if (a.bottom > b.bottom || a.top < b.top) list.scrollTop += a.top - b.top - list.offsetHeight * 0.38;
  }, [active, running, step]);

  async function test(choice: Scenario) {
    if (abort.current) return;
    const controller = new AbortController();
    abort.current = controller;
    choose(choice);
    finish(undefined);
    display([]);
    busy(true);
    advance(0);
    notify("");
    const sampleBench = new SimBench(fixture, choice.fault, () => {});
    try {
      const run = await runSequence(
        sequence,
        sampleBench,
        serial,
        {
          log: () => {},
          prompt: async () => false,
          step: (i, r) => {
            if (controller.signal.aborted) return;
            if (!r) advance(i);
            else {
              display((rows) => [...rows, r]);
              if (bad(r) || (r.num !== undefined && r.lo !== undefined)) inspect(i);
            }
          },
        },
        controller.signal,
      );
      if (controller.signal.aborted) return;
      const report = { ...run, board: fixture.board, sim: true, lot: choice.label, sequence: sequence.name };
      const failed = report.results.findIndex(bad);
      inspect(failed < 0 ? sequence.steps.findIndex((s) => s.probe === "TP6") : failed);
      finish(report);
      save((prev) => [...prev, report]);
    } catch (e) {
      if (!controller.signal.aborted) notify(e instanceof Error ? e.message : "Run interrupted.");
    } finally {
      if (abort.current === controller) {
        if (controller.signal.aborted) notify("Sample stopped. This run is excluded from the session.");
        busy(false);
        abort.current = undefined;
      }
    }
  }
  const failedReading = last?.results[firstFailure];
  useDemoReading(
    "Simulated board tests",
    last
      ? passed.length +
          "/" +
          records.length +
          " passed" +
          (failedReading
            ? " · " +
              (sequence.steps[firstFailure]?.probe ?? sequence.steps[firstFailure]?.name ?? "Fault") +
              " " +
              (failedReading.value || "failed")
            : " · " + readings.length + " steps")
      : "",
  );
  useDemoAction(running ? "" : suggestion.title, () => void test(suggestion));
  function setScenario(choice: Scenario) {
    if (running) return;
    choose(choice);
    finish(undefined);
    display([]);
    notify("");
    inspect(
      sequence.steps.findIndex((s) =>
        choice.fault === "current"
          ? s.kind === "current"
          : choice.fault === "uart"
            ? s.kind === "uart"
            : s.probe === "TP6",
      ),
    );
  }
  const detail = sequence.steps[step],
    value = readings[step],
    before = recent?.results[step];
  const meter = dial(detail, value, before);
  const state = running ? "running" : !last ? "ready" : last.pass ? "pass" : "fail";
  const runLabel = running ? "Testing" : !last ? "Ready" : last.pass ? "Pass" : "Fail";
  return (
    <main className="bench-demo" data-demo="test-station" data-state={state}>
      <header>
        <GalleryMark slug="test-station" />
        <div>
          <h1>Test Station</h1>
          <p>Elk Pi · End-of-line test</p>
        </div>
        <span className="bench-sim">
          <i />
          Simulated bench
        </span>
        <button disabled={!records.length} onClick={() => download(records)}>
          CSV ↓
        </button>
        {close && (
          <button onClick={close} aria-label="Close sample run">
            Close ×
          </button>
        )}
        {!close && <ThemeButton dark={dark} change={theme} />}
      </header>
      <section className="trial-bar">
        <div className="verdict" role="status">
          <i />
          {runLabel}
        </div>
        <div className="trial-now">
          <strong>
            {running
              ? sequence.steps[active]?.name
              : last
                ? last.pass
                  ? "All checks completed"
                  : "Stopped at " + label(sequence.steps[firstFailure] ?? detail)
                : selected.label}
          </strong>
          <span>
            {last?.serial ?? serial}　/　{readings.length} of {sequence.steps.length} steps{" "}
            {last ? "　/　" + last.seconds.toFixed(2) + " s" : ""}
          </span>
          <div>
            <i style={{ width: (100 * readings.length) / sequence.steps.length + "%" }} />
          </div>
        </div>
        <div className="trial-stats">
          <b>{records.length}</b>
          <span>Tested</span>
        </div>
        <div className="trial-stats">
          <b>{passed.length}</b>
          <span>Passed</span>
        </div>
        <div className="trial-stats">
          <b>{records.length ? Math.round((100 * passed.length) / records.length) + "%" : "—"}</b>
          <span>Yield</span>
        </div>
        <button className="trial-start" onClick={() => (running ? abort.current?.abort() : void test(selected))}>
          <Icon name={running ? "pause" : "play"} size={16} />
          {running ? "Stop run" : last ? "Test again" : "Run sample"}
        </button>
      </section>
      <div className="trial-grid">
        <section className="trial-sequence">
          <div className="trial-title">
            <h2>Test sequence</h2>
            <span>10 probes · fixture A</span>
          </div>
          <div className="trial-labels">
            <span>#</span>
            <span>Test step</span>
            <span>Reading</span>
            <span>Limits / expected</span>
            <span>Result</span>
          </div>
          <div className="trial-list" ref={viewport}>
            {sequence.steps.map((s, i) => {
              const r = readings.at(i);
              const status = r?.status ?? (running && active === i ? "now" : last ? "skip" : "waiting");
              return (
                <button
                  key={s.id}
                  title={s.name}
                  data-result={status}
                  aria-pressed={step === i}
                  onClick={() => inspect(i)}
                >
                  <span>{number(i + 1)}</span>
                  <b>{label(s)}</b>
                  <span>{r?.value || "—"}</span>
                  <span>{band(s) || "—"}</span>
                  <em>{status === "info" ? "Done" : status === "waiting" ? "·" : status === "now" ? "Run" : status}</em>
                </button>
              );
            })}
          </div>
        </section>
        <aside>
          <section className="trial-meter" data-alert={!!value && bad(value)}>
            <div className="meter-title">
              <span>
                Step {number(step + 1)}　/　{detail.probe || detail.kind}
              </span>
              <i />
              {value?.status ?? "pending"}
            </div>
            <h2>{label(detail)}</h2>
            {meter ?? (
              <div className="trial-terminal">
                <Icon name="terminal" size={38} />
                {detail.expect ? "Expect " + detail.expect : "Sequence detail"}
              </div>
            )}
            <strong>
              {value?.value ?? (value && bad(value) ? "No reply" : last ? "Skipped" : band(detail) || "—")}
            </strong>
            <small>
              {before
                ? "Reference　" + (before.value || "—")
                : detail.probe
                  ? "Fixture channel　" +
                    detail.probe +
                    " / " +
                    fixture.probes.find((q) => q.name === detail.probe)?.net
                  : detail.kind === "uart"
                    ? "Firmware response"
                    : "Simulated measurement"}
            </small>
            <p>{message || describe(detail, value)}</p>
          </section>
          <section className="trial-options">
            <div className="trial-title">
              <h2>Board condition</h2>
              <span>Session only</span>
            </div>
            <div>
              {options.map((o) => (
                <button key={o.fault} disabled={running} aria-pressed={selected === o} onClick={() => setScenario(o)}>
                  {o.label}
                </button>
              ))}
            </div>
            <p>{selected.note}</p>
          </section>
        </aside>
      </div>
    </main>
  );
}
