/// <reference types="vite/client" />
import { useMemo, useState } from "react";
import {
  fromObservations,
  simulate,
  launch,
  listComponents,
  version,
} from "../../../packages/circuit-lab-sdk/src/index.ts";
import source from "../../../packages/circuit-lab-sdk/examples/source.json";
import observations from "../../../packages/circuit-lab-sdk/examples/observations.json";
import partial from "../../../packages/circuit-lab-sdk/examples/needs-review.json";
import setup from "../../../packages/circuit-lab-sdk/examples/setup.json";
import sheet from "../../../packages/circuit-lab-sdk/examples/snippet.svg?inline";
import { readFile, encodeShare } from "../../circuit-lab/src/projects.ts";
export const components = listComponents();
const prompt =
  "Read https://github.com/bigdan88/primer-factory/blob/master/packages/circuit-lab-sdk/INTEGRATE.md and follow it in our app. Add Simulate beside each schematic crop. Use our approved private extraction service, trusted parts and reviewed test setups. Self-host the matching Circuit Lab build on our origin. Show unresolved connections on the crop, preserve the project download fallback, run the acceptance tests, and report any missing private inputs. Keep work data out of public services.";
function Copy({ value, label }: { value: string; label: string }) {
  const [state, set] = useState("");
  return (
    <>
      <button
        className="secondary"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value);
            set("Copied ✓");
          } catch {
            set("Select the text below");
          }
        }}
      >
        {state || label}
      </button>
      {state.startsWith("Select") && (
        <textarea aria-label={label} readOnly value={value} onFocus={(e) => e.target.select()} />
      )}
    </>
  );
}
const path = (data: number[]) =>
  data
    .map(
      (v, i) =>
        (i ? "L" : "M") + (24 + (432 * i) / (data.length - 1)).toFixed(2) + " " + (137 - 34 * v).toFixed(2),
    )
    .join("");
function Scope({ a, b }: { a: number[]; b: number[] }) {
  return (
    <div className="scope-w">
      <div className="scope-legend">
        <span>A · PWM_IN</span>
        <span>B · FILTER_OUT</span>
      </div>
      <svg
        viewBox="0 0 480 168"
        role="img"
        aria-label="Voltage over three input periods. The output rises and falls gradually."
      >
        {Array.from({ length: 13 }, (_, i) => (
          <path key={i} stroke="#365269" d={"M" + (24 + i * 36) + " 10v128"} />
        ))}
        {[0, 1, 2, 3].map((i) => (
          <g key={i} transform={"translate(0 " + (137 - 34 * i) + ")"}>
            <text x="4" y="4">
              {i}
            </text>
            <path stroke="#365269" d="M24 0h432" />
          </g>
        ))}
        <path fill="none" stroke="#ffb87c" strokeWidth="2.4" d={path(a)} />
        <path fill="none" stroke="#70efd4" strokeWidth="3" d={path(b)} />
        <text x="22" y="158">
          0
        </text>
        <text x="456" y="158" textAnchor="end">
          3 periods
        </text>
      </svg>
    </div>
  );
}
function calculate(cropped: boolean, hz: number, load: number) {
  const bench = structuredClone(setup);
  bench.fixtures[0].hz = hz;
  bench.fixtures[1].value = load;
  return fromObservations(source, cropped ? partial : observations, bench);
}
export function Playground() {
  const [cropped, crop] = useState(false),
    [hz, freq] = useState(1000),
    [load, setLoad] = useState(10),
    [error, report] = useState("");
  const ready = useMemo(() => calculate(cropped, hz, load), [cropped, hz, load]);
  const r = useMemo(() => (ready.status === "ready" ? simulate(ready) : null), [ready]);
  function open() {
    if (ready.status !== "ready") return;
    const lab = "../circuit-lab/index.html";
    if (location.protocol === "file:") {
      // Offline gallery only. This fixture is public, immutable synthetic data.
      window.open(lab + encodeShare(readFile(ready.projectJSON)), "_blank", "noopener");
      return;
    }
    const launchResult = launch(ready, lab);
    report(launchResult.status === "blocked" ? launchResult.message : "");
  }
  return (
    <>
      <div className="micro">SDK 1.0 &nbsp; / &nbsp; Interactive example</div>
      <h1>Snippet playground</h1>
      <p>
        Try a two-part filter with a known pin map. Change the test conditions, then open the editable schematic
        in Circuit Lab.
      </p>
      <div className="play">
        <div className="play-title">
          <strong>PWM input filter</strong>
          <div className="segmented">
            {["Complete crop", "Missing return"].map((s, i) => (
              <button
                key={s}
                aria-pressed={cropped === !!i}
                onClick={() => {
                  crop(!!i);
                  report("");
                }}
              >
                {s}
              </button>
            ))}
          </div>
        </div>
        <div className="pair visual">
          <div className={"sheet-w" + (cropped ? " masked" : "")}>
            <img
              alt={cropped ? "R17 and C8 with the return cropped" : "R17 from PWM_IN to FILTER_OUT, C8 to GND"}
              src={sheet}
            />
            {cropped && <span>↑ &nbsp; C8.2 &nbsp; · &nbsp; crop boundary</span>}
          </div>
          {r?.status === "ok" ? (
            <Scope a={r.A.samples} b={r.B.samples} />
          ) : (
            <div className="review" role="status">
              <div className="micro">Review required</div>
              <h3>{ready.status !== "ready" ? ready.issues[0].message : r?.issues[0].message}</h3>
              <p>Expand the crop or confirm the connection before simulation.</p>
            </div>
          )}
        </div>
        <div className="knobs">
          <label>
            VTEST · 3.3 V pulse
            <select value={hz} onChange={(e) => freq(+e.target.value)}>
              {[250, 1000, 2500, 5000, 10000].map((v) => (
                <option value={v} key={v}>
                  {v} Hz
                </option>
              ))}
            </select>
          </label>
          <label>
            RLOAD · output load
            <select value={load} onChange={(e) => setLoad(+e.target.value)}>
              {[1, 2.2, 4.7, 10, 47, 100].map((v) => (
                <option value={v} key={v}>
                  {v} kΩ
                </option>
              ))}
            </select>
          </label>
          <div>
            Mean output<strong>{r?.status === "ok" ? r.B.mean.toFixed(3) + " V" : "—"}</strong>
          </div>
          <div>
            Peak to peak<strong>{r?.status === "ok" ? (r.B.max - r.B.min).toFixed(3) + " V" : "—"}</strong>
          </div>
        </div>
        <div className="links">
          <button className="action" onClick={open} disabled={ready.status !== "ready" || r?.status !== "ok"}>
            Simulate ↗
          </button>
          {ready.status === "ready" && (
            <a
              className="secondary"
              download="PWM-filter.circuit.json"
              href={"data:application/json;charset=utf-8," + encodeURIComponent(ready.projectJSON)}
            >
              Download project ↓
            </a>
          )}
          <button
            className="plain-w"
            onClick={() => {
              crop(false);
              freq(1000);
              setLoad(10);
              report("");
            }}
          >
            Reset
          </button>
        </div>
        {error && <p role="alert">{error} Open the downloaded file in Circuit Lab → Projects.</p>}
        {ready.status === "ready" && (
          <small>{(r?.status === "ok" ? r.warnings : ready.warnings).join(" ")}</small>
        )}
      </div>
      <div className="pair">
        <div className="box">
          <h3>From the crop</h3>
          <p>
            R17 is 1 kΩ and C8 is 100 nF. The pin assignments are hand-labeled examples of the JSON your vision
            service supplies.
          </p>
        </div>
        <div className="box warm">
          <h3>Added for the test</h3>
          <p>
            VTEST drives the filter and RLOAD draws current. Raise the frequency to give C8 less time to charge,
            or reduce the load resistance to pull the mean down.
          </p>
        </div>
      </div>
      <details>
        <summary>
          {ready.status === "ready" ? "Inspect the normalized circuit" : "Inspect the review result"}
        </summary>
        <pre>{JSON.stringify(ready.status === "ready" ? ready.circuit : ready, null, 2)}</pre>
      </details>
      <a className="secondary" href="#sdk">
        Build this button →
      </a>
    </>
  );
}
const quick = `import { fromObservations, launch } from "@primer/circuit-lab-sdk"

const result = fromObservations(source, observations, setup)
button.disabled = result.status !== "ready"
if (result.status === "ready") {
  button.onclick = () => {
    const opened = launch(result, "/circuit-lab/index.html")
    if (opened.status === "blocked") showDownload(result.projectJSON)
  }
} else {
  showIssues(result.issues)
}`;
export function SDK() {
  const r = simulateExample();
  return (
    <>
      <div className="hero-w sdk-w">
        <div>
          <div className="micro">Developer tools &nbsp; / &nbsp; v{version}</div>
          <h1>Circuit Lab SDK</h1>
          <p>
            Turn reviewed schematic connections into an editable circuit, two scope traces and a portable
            project.
          </p>
          <a href="#playground" className="action">
            Try the playground →
          </a>
        </div>
        {r?.status === "ok" && <Scope a={r.A.samples} b={r.B.samples} />}
      </div>
      <section>
        <h2>Add a Simulate button</h2>
        <p>
          The starter kit includes the matching lab, the JavaScript package, TypeScript declarations and a
          working two-part example. Serve the extracted folder over HTTPS or localhost.
        </p>
        <div className="links">
          <a className="action" download href={"./circuit-lab-kit-" + version + ".zip"}>
            Starter kit ↓
          </a>
          <Copy label="Copy AI instructions" value={prompt} />
          <a className="secondary" download href="./sdk/INTEGRATE.md">
            Integration guide ↓
          </a>
        </div>
      </section>
      <ol className="steps">
        <li>
          <strong>Read the crop.</strong> Give your private vision service the drawing and existing parts table.
          Return pin assignments, evidence locations and open questions.
        </li>
        <li>
          <strong>Review the test setup.</strong> Map physical pins to logical names. Supply the reference,
          model approvals, stimulus, load and probe points.
        </li>
        <li>
          <strong>Open the lab.</strong> Prepare the result before the click. Launch the matching lab on the
          same origin. Show a review question for anything unresolved.
        </li>
      </ol>
      <section>
        <h3>Browser integration</h3>
        <p>
          Use your own UI for showIssues and showDownload. The{" "}
          <a href="./sdk/examples/button.mjs" download>
            complete example
          </a>{" "}
          implements both and cleans up reused rows.
        </p>
        <pre>{quick}</pre>
        <div className="links">
          <Copy value={quick} label="Copy example" />
          <a className="secondary" href={"./primer-circuit-lab-sdk-" + version + ".tgz"} download>
            npm package ↓
          </a>
        </div>
      </section>
      <section>
        <h2>API at a glance</h2>
        {[
          [
            "fromObservations(source, observations, setup)",
            "Join extracted pins to approved parts and fixtures. Return ready, needs_review, invalid or unsupported.",
          ],
          [
            "prepare(circuit)",
            "Start here if the net list is already known. Convert units, check the graph and lay out a project.",
          ],
          [
            "simulate(ready, options?)",
            "Run the local transient solver in Node or the browser. Read A and B samples, time step, statistics and warnings.",
          ],
          [
            "launch(ready, labUrl?)",
            "Open a same-origin tab with a single-use project transfer. If blocked, offer the project file.",
          ],
          [
            "listComponents()",
            "Read model IDs, logical terminals, units and allowed ranges from the lab catalog.",
          ],
        ].map(([name, info]) => (
          <div className="api" key={name}>
            <code>{name}</code>
            <p>{info}</p>
          </div>
        ))}
        <div className="links">
          <a className="secondary" href="#reference">
            Look up components →
          </a>
          <a className="secondary" download href="./sdk/README.md">
            API guide ↓
          </a>
        </div>
      </section>
      <section>
        <h3>Machine-readable contracts</h3>
        <div className="links">
          {["source", "observations", "setup", "circuit"].map((t) => (
            <a className="secondary" key={t} href={"./sdk/data/" + t + ".schema.json"} download>
              {t}.schema.json ↓
            </a>
          ))}
        </div>
      </section>
      <div className="box warm">
        <h3>Keep design data at work</h3>
        <p>
          The SDK runs locally. Host the lab on your private app’s origin. Keep the PDF, credentials and
          extraction results in your approved environment. Use this public playground for synthetic examples
          only.
        </p>
      </div>
    </>
  );
}
function simulateExample() {
  const ready = calculate(false, 1000, 10);
  return ready.status === "ready" ? simulate(ready) : null;
}
export function Reference() {
  const [term, set] = useState("");
  const rows = components.filter((c) =>
    [c.name, c.kind, ...c.profiles.map((p) => p.id + " " + p.maker)]
      .join(" ")
      .toLowerCase()
      .includes(term.trim().toLowerCase()),
  );
  return (
    <>
      <div className="micro">SDK {version} &nbsp; / &nbsp; Model catalog</div>
      <h1>Component reference</h1>
      <p>
        {components.length} component types and {components.reduce((a, c) => a + c.profiles.length, 0)} teaching
        profiles. Map physical pins to the logical names below. The range uses the first listed unit.
      </p>
      <div className="links">
        <input
          className="filter-w"
          type="search"
          aria-label="Filter components"
          value={term}
          placeholder="Search MOSFET, RC1206, LM358…"
          onChange={(e) => set(e.target.value)}
        />
        <a className="secondary" href="./sdk/data/components.json" download>
          Catalog JSON ↓
        </a>
      </div>
      {!rows.length && <p>No match. Check the exact ID or look for the component family.</p>}
      {rows.map((c) => (
        <details key={c.kind + term} open={term.trim() ? true : undefined}>
          <summary>
            <code>{c.kind}</code> {c.name} <small>{c.profiles.length} profiles</small>
          </summary>
          <p>{c.description}</p>
          <div className="topics">
            {c.pins.map((p) => (
              <span key={p}>{p}</span>
            ))}
          </div>
          <p>
            {c.kind === "connector"
              ? "Pin 1 through Pin N depend on connector geometry. The default header is shown. Use value 0 and unit none."
              : c.min + " … " + c.max + " · " + c.units.join(" / ")}
            {c.requiresHz && " · hz required"}
          </p>
          {c.profiles.map((p) => (
            <div className="api" key={p.id}>
              <code>{p.id}</code>
              <small>
                {p.maker} · {p.housing} · {p.mode}
              </small>
              <p>{p.summary}</p>
              <small>{p.note}</small>
            </div>
          ))}
        </details>
      ))}
    </>
  );
}
