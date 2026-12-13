import { useState, useMemo, useEffect, useRef } from "react";
import { devices, caption } from "./model";
import {
  metricNames,
  metric,
  tolerance,
  distributionOf,
  type Metric,
  type Batch,
  type Distribution,
  type Progress,
} from "./studies";
import { Panel, Num, Stats, Pick, fmt, partOptions, csv, patch, type ToolProps } from "./Instruments";
import MonteWorker from "./monte.worker?worker&inline";

export function Monte(props: ToolProps) {
  const { d, r, cycles, startup, go, change } = props;
  const [target, watch] = useState(d.output || d.parts.at(-1)!.id),
    [measure, setMeasure] = useState<Metric>("RMS voltage");
  const [count, setCount] = useState(100),
    [seed, setSeed] = useState(42),
    [distribution, setDist] = useState<Distribution>("Uniform");
  const nominal = r.traces[target] ? metric(r.traces[target], measure) : NaN,
    unit = metricNames[measure],
    window = Math.abs(nominal) * 0.05 || 0.01;
  const [spec, setSpec] = useState<{ lo: number; hi: number }>();
  const { lo, hi } = spec ?? { lo: +(nominal - window).toPrecision(6), hi: +(nominal + window).toPrecision(6) };
  const [error, report] = useState(""),
    [running, busy] = useState(false),
    [draw, inspect] = useState<number>();
  const [progress, update] = useState<Progress>({ trials: [], done: 0, excluded: 0 });
  const worker = useRef<Worker>();
  const batch: Batch = useMemo(
    () => ({ design: d, target, metric: measure, count, seed, distribution, cycles, startup }),
    [d, target, measure, count, seed, distribution, cycles, startup],
  );
  const stop = () => {
    worker.current?.terminate();
    worker.current = undefined;
    busy(false);
  };
  useEffect(() => {
    stop();
    update({ trials: [], done: 0, excluded: 0 });
    report("");
    inspect(undefined);
    return () => worker.current?.terminate();
  }, [batch]);
  function start() {
    stop();
    busy(true);
    inspect(undefined);
    update({ trials: [], done: 0, excluded: 0 });
    report("");
    const fail = () => {
      report("Could not run the simulation worker in this browser.");
      stop();
    };
    try {
      const w = (worker.current = new MonteWorker());
      w.onerror = fail;
      w.onmessage = ({ data }: MessageEvent<Progress>) => {
        if (w !== worker.current) return;
        update((prev) => ({ ...data, trials: prev.trials.concat(data.trials) }));
        if (data.done >= count) stop();
      };
      w.postMessage(batch);
    } catch {
      fail();
    }
  }
  const { trials, done, excluded } = progress;
  const stats = trials.length ? distributionOf(trials, lo, hi) : null;
  const bins = Array.from({ length: Math.max(8, Math.min(36, Math.ceil(Math.sqrt(trials.length)))) }, () => ({
    pass: 0,
    fail: 0,
    index: 0,
  }));
  const width = stats ? (stats.high - stats.low) / bins.length : 0;
  for (const t of trials) {
    const bin =
      bins[width ? Math.min(bins.length - 1, Math.floor((t.value - stats!.low) / width)) : Math.floor(bins.length / 2)];
    bin[t.value >= lo && t.value <= hi ? "pass" : "fail"]++;
    bin.index = t.index;
  }
  const peak = Math.max(...bins.map((b) => b.pass + b.fail));
  const chosen = trials.find((t) => t.index === draw) ?? stats?.ordered[0];
  const varied = d.parts.filter((p) => tolerance(p) && p.v);
  return (
    <Panel
      title="Monte Carlo"
      r={r}
      description="Vary component values independently. See how many simulated builds meet your output limits."
      rail={
        <>
          <Pick
            label="Measure across"
            options={partOptions(d)}
            value={target}
            set={(v) => {
              watch(v);
              setSpec(undefined);
            }}
          />
          <Pick
            label="Measurement"
            options={Object.keys(metricNames)}
            value={measure}
            set={(v) => {
              setMeasure(v as Metric);
              setSpec(undefined);
            }}
          />
          <div className="pair">
            <Num label="Runs" min={2} max={2000} integer v={count} set={setCount} />
            <Num label="Seed" min={0} max={2147483647} integer v={seed} set={setSeed} />
          </div>
          <Pick
            label="Distribution"
            options={["Uniform", ["Normal", "Normal · truncated at ±3σ"]]}
            value={distribution}
            set={(x) => setDist(x as Distribution)}
          />
          {isFinite(nominal) && (
            <div className="pair">
              <Num label={"Min · " + unit} v={lo} set={(lo) => setSpec({ lo, hi })} />
              <Num label={"Max · " + unit} v={hi} set={(hi) => setSpec({ lo, hi })} />
            </div>
          )}
          {lo > hi && <p className="warn">Minimum exceeds maximum.</p>}
          <button
            className="run"
            disabled={!running && (!isFinite(nominal) || !varied.length || lo > hi)}
            onClick={running ? stop : start}
          >
            {running ? "Stop · " + done + " / " + count : "Run simulation"}
          </button>
          <h3>Part tolerances</h3>
          <p>
            Changes to the circuit or run settings clear earlier results. Adjust pass limits at any time. Draws are
            capped at each model’s value limits.
          </p>
          <div className="pair">
            {d.parts
              .filter((p) => p.k !== "sw" && !p.fault)
              .map((p) => (
                <Num
                  key={p.id}
                  label={p.id + " ± %"}
                  v={tolerance(p)}
                  min={0}
                  max={99}
                  set={(tolerance) => patch(props, p.id, { tolerance })}
                />
              ))}
          </div>
        </>
      }
    >
      {error && <p className="warn">{error}</p>}
      <Stats
        items={[
          ["Nominal", fmt(nominal) + " " + unit],
          ["Sample mean", stats ? fmt(stats.avg) + " " + unit : "—"],
          ["Std. deviation", stats ? fmt(stats.dev) + " " + unit : "—"],
          ["Within limits", stats && lo <= hi ? fmt((100 * stats.good) / trials.length) + "%" : "—"],
        ]}
      />
      <div className="screen histogram">
        <div className="legend">
          <b>
            {target} · {measure} ({unit})
          </b>
          <span>
            {done} / {count} runs
          </span>
        </div>
        <progress max={count} value={done} />
        {stats ? (
          <>
            <div className="bars">
              {bins.map((b, i) => {
                const label =
                  fmt(stats.low + i * width) +
                  " to " +
                  fmt(stats.low + (i + 1) * width) +
                  " " +
                  unit +
                  " · " +
                  b.pass +
                  " pass · " +
                  b.fail +
                  " outside";
                return (
                  <button
                    key={i}
                    aria-label={label}
                    title={label}
                    disabled={!(b.pass + b.fail)}
                    onClick={() => inspect(b.index)}
                  >
                    <i style={{ height: (100 * b.fail) / peak + "%" }} />
                    <i style={{ height: (100 * b.pass) / peak + "%" }} />
                  </button>
                );
              })}
            </div>
            <div className="rack">
              <span>{fmt(stats.low, 6)}</span>
              <span>
                {stats.good} within · {trials.length - stats.good} outside
              </span>
              <span>{fmt(stats.high, 6)}</span>
            </div>
            <p>
              5th to 95th percentile　{fmt(stats.percentile(0.05), 6)} – {fmt(stats.percentile(0.95), 6)} {unit}　 /　
              Select a bar to inspect one build.
            </p>
          </>
        ) : (
          <div className="pending">
            <h2>
              {running
                ? "Simulating…"
                : done
                  ? "No valid runs"
                  : varied.length
                    ? "Ready for " + count + " builds"
                    : "Choose a tolerance"}
            </h2>
            <p>
              {varied.length
                ? varied.map((p) => p.id + " ±" + tolerance(p) + "%").join("　·　")
                : "Set a nonzero tolerance on at least one working part."}
            </p>
          </div>
        )}
      </div>
      {excluded > 0 && (
        <p className="warn">{excluded} runs failed or did not converge. Statistics use only completed, valid runs.</p>
      )}
      {stats && chosen && (
        <div className="box summary">
          <div className="rack">
            <h3>
              Build #{chosen.index + 1} · {fmt(chosen.value, 7)} {unit}
            </h3>
            <button
              onClick={() =>
                csv("monte-carlo", [
                  ["run", measure + " (" + unit + ")", ...d.parts.map((p) => p.id + " (" + devices[p.k][2] + ")")],
                  ...trials.map((t) => [t.index + 1, t.value, ...t.values]),
                ])
              }
            >
              Export CSV
            </button>
          </div>
          <div className="row">
            <button onClick={() => inspect(stats.ordered[0].index)}>Lowest</button>
            <button onClick={() => inspect(stats.ordered.at(-1)!.index)}>Highest</button>
            <button
              className="run"
              disabled={running}
              onClick={() => {
                change({ ...d, parts: d.parts.map((p, i) => ({ ...p, v: chosen.values[i] })) });
                go("Schematic");
              }}
            >
              Apply this build →
            </button>
          </div>
          <p>
            Sorted by strength of correlation with the output. A negative coefficient means larger part values tend to
            lower the result.
          </p>
          {stats.impact
            .filter(({ i }) => tolerance(d.parts[i]))
            .map(({ i, r }) => (
              <div className="rack record" key={i}>
                <b>
                  {d.parts[i].id}　{caption({ ...d.parts[i], v: chosen.values[i] })}
                </b>
                <span>r = {fmt(r, 3)}</span>
              </div>
            ))}
        </div>
      )}
    </Panel>
  );
}
