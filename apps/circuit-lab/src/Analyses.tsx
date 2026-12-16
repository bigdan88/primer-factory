import { useMemo, useState } from "react";
import { type Fault, library, pins, devices, caption } from "./model";
import { bode, crossings, nonlinear } from "./frequency";
import { network, voltageSource } from "./network";
import { simulate } from "./solver";
import { thermalDefaults, temperatures, metric, healthy } from "./studies";
import { Panel, Chart, Pick, Num, Stats, patch, partOptions, fmt, hz, csv, type ToolProps } from "./Instruments";

export function Frequency(props: ToolProps) {
  const { d, r, load } = props;
  const sources = d.parts.filter((p) => voltageSource(p) && !p.fault),
    output = d.parts.find((p) => p.id === d.output) ?? d.parts.at(-1)!;
  const probe = d.probes?.output,
    isProbe = probe?.kind === "V" || probe?.kind === "ΔV";
  const net = network(d);
  const terms = d.parts.flatMap((p) =>
    pins(p).map(
      (t) =>
        [
          t.key,
          p.id +
            " · " +
            t.name +
            (net.labels[net.node.get(t.key)!] ? " (" + net.labels[net.node.get(t.key)!] + ")" : ""),
        ] as [string, string],
    ),
  );
  const [source, drive] = useState((sources.find((p) => p.id === d.input) ?? sources[0])?.id ?? "");
  const [plus, pos] = useState(isProbe ? probe.a : pins(output).at(output.k === "bridge" ? 2 : 0)!.key);
  const [minus, neg] = useState(
    isProbe ? (probe.b ?? r.reference) : pins(output).at(output.k === "bridge" ? 3 : 1)!.key,
  );
  const [{ start, stop, points }, range] = useState(d.sweep ?? { start: 1, stop: 100000, points: 301 });
  const [cursor, move] = useState(Math.floor(points / 2)),
    [bias, setBias] = useState<number>();
  const amps = r.traces[source]?.amps ?? [],
    sample = bias ?? amps.reduce((a, x, i) => (Math.abs(x) > Math.abs(amps[a]) ? i : a), 0);
  const [data, error] = useMemo(() => {
    try {
      if (!amps.length && source) throw Error("Resolve the time-domain simulation warning first.");
      return [bode(d, r, source, [plus, minus], start, stop, points, sample), ""] as const;
    } catch (e) {
      return [[], (e as Error).message] as const;
    }
  }, [d, r, source, plus, minus, start, stop, points, sample]);
  const peak = Math.max(...data.map((p) => p.db)),
    edges = crossings([...data], peak - 3.0103),
    at = Math.min(cursor, data.length - 1);
  const axis = { index: at, setIndex: move, xLabel: (i: number) => hz(data[i].hz) };
  return (
    <Panel
      title="Frequency sweep"
      description="Sweep one input. Gain is the output voltage divided by the measured input. Phase shows how far the output leads or lags."
      r={r}
      rail={
        <>
          <Pick
            label="Drive source"
            value={source}
            options={sources.map((p) => p.id)}
            set={(v) => {
              drive(v);
              setBias(undefined);
            }}
          />
          <div className="pair">
            <Pick label="Output +" value={plus} options={terms} set={pos} />
            <Pick label="Output −" value={minus} options={terms} set={neg} />
          </div>
          <div className="pair">
            <Num label="Start · Hz" min={0.01} max={1e9} v={start} set={(start) => range({ start, stop, points })} />
            <Num label="Stop · Hz" min={0.01} max={1e9} v={stop} set={(stop) => range({ start, stop, points })} />
          </div>
          <Num
            label="Logarithmic points"
            min={2}
            max={1200}
            integer
            v={points}
            set={(points) => range({ start, stop, points })}
          />
          <button
            disabled={!!error || (d.sweep?.points === points && d.sweep?.start === start && d.sweep?.stop === stop)}
            onClick={() => props.change({ ...d, sweep: { start, stop, points } })}
          >
            {d.sweep?.points === points && d.sweep?.start === start && d.sweep?.stop === stop
              ? "Range saved to circuit"
              : "Save range to circuit"}
          </button>
          {d.parts.some(nonlinear) && !!amps.length && (
            <>
              <label>
                Bias snapshot · {fmt(1000 * sample * r.dt)} ms
                <input
                  type="range"
                  aria-label="Bias snapshot"
                  min={0}
                  max={amps.length - 1}
                  value={sample}
                  onChange={(e) => setBias(+e.target.value)}
                />
              </label>
              <p>
                Small signal only. The sweep uses the local slopes of transistors and amplifiers and freezes diode and
                switch states. Move the slider to see how conduction changes the response.
              </p>
            </>
          )}
          <button onClick={() => load(library.find((o) => o.name === "RC low-pass filter")!)}>
            Try an RC low-pass
          </button>
        </>
      }
    >
      {error ? (
        <p className="warn">{error}</p>
      ) : (
        <>
          <Stats
            items={[
              ["Frequency", hz(data[at].hz)],
              ["Gain", fmt(data[at].db) + " dB"],
              ["Phase", fmt(data[at].phase) + "°"],
              ["Voltage ratio", fmt(data[at].ratio) + "×"],
            ]}
          />
          <div className="screen">
            <Chart
              {...axis}
              unit="dB"
              lines={[{ label: "Magnitude", values: data.map((p) => p.db) }]}
              level={peak - 3.0103}
            />
            <Chart
              {...axis}
              unit="°"
              lines={[{ label: "Phase", values: data.map((p) => p.phase), color: "#ffb076" }]}
            />
          </div>
          <div className="box summary">
            <div className="rack">
              <h3>Half-power points</h3>
              <button
                onClick={() =>
                  csv("bode", [
                    ["Hz", "gain_dB", "phase_deg", "ratio"],
                    ...data.map((p) => [p.hz, p.db, p.phase, p.ratio]),
                  ])
                }
              >
                Export CSV
              </button>
            </div>
            <p>
              The dashed line is 3.01 dB below the sweep peak of {fmt(peak)} dB.{" "}
              {edges.length ? "Crossings at " + edges.map(hz).join(", ") + "." : "No crossing in this range."}
            </p>
          </div>
        </>
      )}
    </Panel>
  );
}

export function Faults(props: ToolProps) {
  const { d, r, change, select, cycles, startup, go } = props;
  const [target, watch] = useState(d.output || d.parts.at(-1)!.id),
    [index, move] = useState(Math.floor(r.steps * 0.25));
  const normal = useMemo(() => simulate(healthy(d), cycles, startup), [d, cycles, startup]);
  const a = normal.traces[target],
    b = r.traces[target],
    active = d.parts.filter((p) => p.fault);
  const axis = { index, setIndex: move, xLabel: (i: number) => fmt(1000 * i * r.dt) + " ms" };
  return (
    <Panel
      title="Failure simulation"
      description="Change one or more parts. Faults stay active throughout the lab until you clear them."
      r={r}
      rail={
        <>
          <Pick label="Monitor across" value={target} set={watch} options={partOptions(d)} />
          <div className="rack">
            <b>{active.length} active</b>
            <button disabled={!active.length} onClick={() => change(healthy(d))}>
              Clear faults
            </button>
          </div>
          {d.parts.map((p) => (
            <div className="fault-setting" key={p.id}>
              <b>
                {p.id} · {devices[p.k][0]}
              </b>
              <div className="row">
                {([undefined, "open", "short"] as (Fault | undefined)[]).map((f) => (
                  <button
                    key={f ?? "ok"}
                    aria-label={p.id + " " + (f ?? "healthy")}
                    aria-pressed={p.fault === f}
                    onClick={() => {
                      select(p.id);
                      patch(props, p.id, { fault: f });
                    }}
                  >
                    {f === "open" ? "Open" : f === "short" ? "Short" : "Healthy"}
                  </button>
                ))}
              </div>
            </div>
          ))}
          <p>
            Open models 1 GΩ and short models 1 mΩ. A full-wave bridge rectifier shorts across DC. Transistors short C–E
            or D–S and amplifiers short OUT to V−. A failed source loses its drive. No automatic damage propagation.
          </p>
        </>
      }
    >
      {a && b ? (
        <>
          <Stats
            items={[
              ["Healthy RMS", fmt(metric(a, "RMS voltage")) + " V"],
              ["Present RMS", fmt(metric(b, "RMS voltage")) + " V"],
              ["Δ ripple", fmt(metric(b, "Ripple p-p") - metric(a, "Ripple p-p")) + " V"],
              ["Δ peak current", fmt(metric(b, "Peak current") - metric(a, "Peak current")) + " A"],
            ]}
          />
          <div className="screen">
            {(["volts", "amps"] as const).map((key, i) => (
              <Chart
                {...axis}
                key={key}
                unit={i ? "A" : "V"}
                lines={[
                  { label: target + " · present", values: b[key] },
                  { label: "Healthy", values: a[key], dash: true },
                ]}
              />
            ))}
          </div>
          <div className="box summary">
            <div className="rack">
              <h3>
                {active.length
                  ? active.map((p) => p.id + " " + p.fault).join(" · ")
                  : "Try opening a smoothing capacitor"}
              </h3>
              <button
                onClick={() =>
                  csv("faults-" + target, [
                    ["scope_seconds", "healthy_V", "present_V", "healthy_A", "present_A"],
                    ...b.volts.map((v, i) => [i * r.dt, a.volts[i], v, a.amps[i], b.amps[i]]),
                  ])
                }
              >
                Export CSV
              </button>
            </div>
            <p>
              {active.length
                ? "Dashed traces show this same circuit with every part restored."
                : "Watch the load voltage between peaks. Which component supplies current when the rectifier stops conducting?"}
            </p>
            <button onClick={() => go("Thermal")}>Inspect heating →</button>
          </div>
        </>
      ) : (
        <p className="warn">
          No comparison available. {normal.warnings.join(" ")} Check the return paths or change the fault.
        </p>
      )}
    </Panel>
  );
}

export function Thermal(props: ToolProps) {
  const { d, r, selected, select, ambient, seconds, climate, elapsed, go } = props;
  const p = d.parts.find((o) => o.id === selected) ?? d.parts[0],
    params = thermalDefaults(p);
  const list = temperatures(d, r, ambient, seconds),
    t = list.find((a) => a.id === p.id);
  const [index, move] = useState(200);
  const times = Array.from({ length: 201 }, (_, i) => (seconds * i) / 200);
  const shown = t ? [t, ...list.filter((a) => a !== t).slice(0, 3)] : [];
  return (
    <Panel
      title="Thermal model"
      description="Explore warm-up under a repeating load. Change a package or its cooling and follow its temperature over time."
      r={r}
      rail={
        <>
          <div className="pair">
            <Num label="Ambient · °C" v={ambient} min={-80} max={250} set={climate} />
            <Num label="Time · s" v={seconds} min={0.1} max={86400} set={elapsed} />
          </div>
          <Pick label="Package" value={p.id} set={select} options={partOptions(d)} />
          <div key={p.id} className="pair">
            <Num
              label="θ · °C/W"
              min={0.01}
              max={1e5}
              v={params.theta}
              set={(theta) => patch(props, p.id, { theta })}
            />
            <Num
              label="Capacity · J/K"
              min={0.001}
              max={1e5}
              v={params.capacity}
              set={(heatCapacity) => patch(props, p.id, { heatCapacity })}
            />
            <Num
              label="Limit · °C"
              min={-100}
              max={1e4}
              v={params.limit}
              set={(tempLimit) => patch(props, p.id, { tempLimit })}
            />
            {["l", "c"].includes(p.k) && (
              <Num
                label={p.advanced?.enabled ? (p.k === "c" ? "ESR · Ω" : "Winding DCR · Ω") : "Loss R · Ω"}
                min={0}
                max={1e4}
                v={params.lossR}
                set={(lossR) => patch(props, p.id, { lossR })}
              />
            )}
          </div>
          <button
            onClick={() =>
              patch(props, p.id, { theta: undefined, heatCapacity: undefined, tempLimit: undefined, lossR: undefined })
            }
          >
            Restore package defaults
          </button>
          <p>
            Each part heats independently with τ = θ × capacity. Average losses use the scope window. Basic storage
            models estimate I²R from Loss R. Basic voltage sources use 0.05 Ω.
          </p>
          <p>
            {p.advanced?.enabled
              ? "Additional parameters are on. Electrical losses include the configured resistances. ESR and DCR edits here also change the circuit."
              : "Loss R affects only this estimate. Enable Additional parameters on the schematic to simulate electrical losses."}{" "}
            Temperature predictions do not feed back into the circuit.
          </p>
          <button className="run" onClick={() => go("3D PCB")}>
            Show board temperatures
          </button>
        </>
      }
    >
      {t && (
        <>
          <Stats
            items={[
              [t.id + " dissipation", fmt(t.loss) + " W"],
              ["After " + seconds + " s", fmt(t.now) + " °C"],
              ["Steady state", fmt(t.steady) + " °C"],
              ["Reaches limit", isFinite(t.timeToLimit) ? fmt(t.timeToLimit) + " s" : "Never"],
            ]}
          />
          <div className="screen">
            <Chart
              unit="°C"
              lines={shown.map((o) => ({ label: o.id, values: times.map(o.at) }))}
              xLabel={(i) => fmt(times[i]) + " s"}
              index={index}
              setIndex={move}
              level={t.limit}
            />
            <p>
              Dashed line · {p.id} limit of {t.limit} °C　 /　 Time constant {fmt(t.tau)} s
            </p>
          </div>
          <div className="box summary">
            <div className="rack">
              <h3>Hottest first</h3>
              <button
                onClick={() =>
                  csv("temperatures", [
                    ["elapsed_s", ...list.map((a) => a.id + "_C")],
                    ...times.map((s) => [s, ...list.map((a) => a.at(s))]),
                  ])
                }
              >
                Export CSV
              </button>
            </div>
            {list.map((a) => (
              <button key={a.id} className="rank" aria-pressed={a === t} onClick={() => select(a.id)}>
                <b>{a.id}</b>
                <span>{fmt(a.loss)} W</span>
                <i>
                  <em
                    style={{
                      width:
                        Math.min(100, (100 * Math.max(0, a.now - ambient)) / Math.max(0.001, a.limit - ambient)) + "%",
                      background: a.now >= a.limit ? "#fc745d" : undefined,
                    }}
                  />
                </i>
                <b>{fmt(a.now)} °C</b>
                <span>{a.now >= a.limit ? "Over limit" : a.steady > a.limit ? "Rising to limit" : "Below limit"}</span>
              </button>
            ))}
          </div>
        </>
      )}
    </Panel>
  );
}
