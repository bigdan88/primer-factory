import { useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import "@primer/kit";
import { Experiment, Dial, Options, Plot, usePlayhead, aqua, orange } from "@primer/kit/src/Experiment";
import { types, count, converter, matchOutput, textbook, converterDefaults, type Converter } from "./model";

const ink = "#1a2b40",
  paper = "#fff5dd",
  hot = "#ed622e",
  cool = "#12877c";
type Device = "Switch" | "Inductor" | "Diode";
function Body({ kind, on, sat }: { kind: Device; on: boolean; sat: boolean }) {
  return (
    <g fill="none" stroke={ink} strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
      <rect
        x="-60"
        y="-32"
        width="120"
        height="64"
        rx="12"
        strokeWidth="1.5"
        fill={kind === "Inductor" ? (sat ? "#ffbc94" : "#ffe2b6") : kind === "Diode" ? "#c5eade" : "#d8dafa"}
      />
      {kind === "Inductor" ? (
        <>
          <path d="M-60 0H-42M42 0h18" />
          {[-32, -11, 10, 31].map((x) => (
            <g key={x}>
              <path d={`M${x - 10} 0a10.5 17 0 0 1 21 0`} strokeWidth="8" />
              <path d={`M${x - 10} 0a10.5 17 0 0 1 21 0`} stroke="#eb8548" strokeWidth="4" />
            </g>
          ))}
          <path d="M-37 10H37m-74 6h74" strokeWidth="2.2" />
        </>
      ) : kind === "Switch" ? (
        <>
          <path d="M-60 0h34M26 0h34" />
          <path d={on ? "M-26 0H26" : "M-26 0L21-22"} strokeWidth="5" />
          <circle cx="-26" r="5" fill={hot} />
          <circle cx="26" r="5" fill={on ? hot : paper} />
          <path d="M-21 20h10v-9H2v9h12v-9h10" strokeWidth="2" />
        </>
      ) : (
        <path d="M-60 0H-19M19 0H60M-19-21V21L19 0Z M19-22v44" fill="#52bda6" />
      )}
    </g>
  );
}
function Stage({
  s,
  on,
  free,
  amps,
  voltage,
  position,
}: {
  s: Converter;
  on: boolean;
  free: boolean;
  amps: number;
  voltage: number;
  position: number;
}) {
  const buck = s.type === "Buck",
    boost = s.type === "Boost",
    invert = s.type === "Inverting";
  const left: Device = boost ? "Inductor" : "Switch",
    right: Device = buck ? "Inductor" : "Diode",
    center: Device = buck ? "Diode" : boost ? "Switch" : "Inductor";
  const text = (kind: Device) =>
    kind === "Inductor"
      ? amps > s.knee
        ? "Saturated"
        : s.L + " µH"
      : kind === "Diode"
        ? free
          ? "Conducting"
          : "Blocking"
        : on
          ? "Closed"
          : "Open";
  const state = on ? "On" : free ? "Off" : "Idle";
  const active = on ? hot : cool;
  const path = on
    ? buck
      ? "M90 290V108H790V290H90"
      : "M90 290V108H360V290H90"
    : free
      ? buck
        ? "M360 290V108H790V290H360"
        : boost
          ? "M90 290V108H790V290H90"
          : "M790 108H360V290H790V108"
      : "";
  const outputPath = invert ? "M625 290H790V108H625V290" : "M625 108H790V290H625V108";
  return (
    <svg
      viewBox="0 0 880 378"
      role="img"
      aria-label={s.type + " switching stage. " + state + " interval."}
      fill="none"
      stroke="var(--ink)"
      strokeWidth="3.2"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      <path d="M90 290V108H790V290H90M360 108V290M625 108V290" />
      {[path, (!buck && on) || (!on && !free) ? outputPath : ""].map(
        (d, i) =>
          d && (
            <g key={i}>
              <path d={d} stroke={i ? cool : active} strokeWidth="6" />
              <path d={d} stroke={paper} strokeWidth="2" strokeDasharray="6 16" strokeDashoffset={-position * 132} />
            </g>
          ),
      )}
      <g fontSize="16" textAnchor="middle" fill="var(--ink)" fontWeight="700">
        <g transform="translate(90 199)">
          <circle r="33" stroke={ink} fill={paper} />
          <path d="M-8-12H8M0-20V-4M-8 13H8" stroke={ink} />
          <text y="-118">DC in</text>
          <text y="127">{s.vin} V</text>
        </g>
        {[left, right].map((kind, i) => (
          <g key={kind} transform={`translate(${i ? 492 : 225} 108)`}>
            <g transform={i && invert ? "rotate(180)" : ""}>
              <Body kind={kind} on={on} sat={amps > s.knee} />
            </g>
            <text y="-49">{kind}</text>
            <text y="57" fontSize="15" fontWeight="500">
              {text(kind)}
            </text>
          </g>
        ))}
        <g transform="translate(360 199)">
          <g transform={buck ? "rotate(-90)" : "rotate(90)"}>
            <Body kind={center} on={on} sat={amps > s.knee} />
          </g>
          <text y="127">{center}</text>
          <text y="148" fontSize="15" fontWeight="500">
            {text(center)}
          </text>
        </g>
        <g transform="translate(625 199)">
          <rect x="-26" y="-35" width="52" height="70" rx="8" fill="#c3e4f1" stroke={ink} strokeWidth="1.5" />
          <path d="M0-35V-7M0 7V35M-17-7H17M-17 7H17" stroke={ink} strokeWidth="4" />
          <text y="-118">Filter</text>
          <text y="127">{s.C} µF</text>
        </g>
        <g transform="translate(790 199)">
          <rect x="-25" y="-55" width="50" height="110" rx="9" fill="#fff1c4" stroke={ink} strokeWidth="1.5" />
          <path d="M0-55v17l-13 6 26 13-26 13 26 13-26 13 26 13-13 6v16" stroke={ink} />
          <text y="-118">Load</text>
          <text y="127">{s.load} Ω</text>
        </g>
        {[360, 625].map((x) => (
          <g key={x}>
            <circle cx={x} cy="108" r="5" />
            <circle cx={x} cy="290" r="5" />
          </g>
        ))}
        <text x="692" y="43" fontSize="23" fill="var(--wire)">
          {voltage.toFixed(2)} V
        </text>
        <path d="M685 54V100" strokeWidth="1.2" stroke="var(--ink-2)" strokeDasharray="4 4" />
        <text x="203" y="247" fontSize="19" fill="var(--wire)">
          {amps.toFixed(2)} A
        </text>
        <text x="203" y="268" fontSize="12" fill="var(--ink-2)">
          INDUCTOR
        </text>
      </g>
    </svg>
  );
}

function App() {
  const [s, set] = useState(converterDefaults);
  const [goal, target] = useState("5");
  const [fit, result] = useState<ReturnType<typeof matchOutput>>();
  const valid = Number.isFinite(+goal) && +goal > 0;
  const update = (p: Partial<Converter>) => {
    set({ ...s, ...p });
    result(undefined);
  };
  function tune() {
    if (!valid) return;
    const next = matchOutput(s, +goal);
    result(next);
    set({ ...s, duty: next.duty });
  }
  const m = useMemo(() => converter(s), [s]);
  const play = usePlayhead(0.3);
  const pos = play.pos;
  const sample = Math.floor(pos * count + 1e-8);
  const on = pos < s.duty / 100,
    free = !on && m.amps[sample] > 1e-6;
  const idle = m.amps.findIndex((v, i) => i > (count * s.duty) / 100 && v <= 1e-6) / count;
  const next = on ? s.duty / 100 : free && idle > 0 && idle < 1 ? idle : 0;
  const lines = useMemo(
    () => [
      [{ name: "L", color: orange, samples: m.amps }],
      [{ name: "ΔV", color: aqua, samples: m.volts.map((v) => (v - m.voltage) * (m.pp < 1 ? 1000 : 1)) }],
    ],
    [m],
  );
  const status = on ? "Store energy" : free ? "Release energy" : "Zero current";
  const rough = m.pp > Math.abs(m.voltage) * 0.1;
  const [view, setView] = useState("Waveforms");
  const light = s.load === 60;
  const trial = {
    title: light ? "Restore 8 Ω load" : "Try 60 Ω load",
    run: () => {
      update({ load: light ? 8 : 60 });
      setView("Waveforms");
      play.scrub(0.85);
    },
  };
  return (
    <Experiment
      demo={trial}
      slug="power-electronics-lab"
      title="Power Electronics Lab"
      subtitle="Switching converters · DC to DC"
      reset={() => {
        set(converterDefaults);
        result(undefined);
        target("5");
        play.seek(0);
        setView("Waveforms");
      }}
      play={play}
      step={0}
      stepTo={next}
      stepLabel="Next state"
      time={(pos * m.period * 1e6).toFixed(2) + " µs"}
      stageTitle={s.type + (s.type === "Inverting" ? " buck–boost" : " converter")}
      status={(m.valley === 0 ? "DCM" : "CCM") + " · " + status}
      stage={<Stage s={s} on={on} free={free} amps={m.amps[sample]} voltage={m.volts[sample]} position={pos} />}
      readings={[
        ["Output", m.voltage.toFixed(2) + " V"],
        ["Peak current", m.peak.toFixed(2) + " A"],
        ["Ripple", m.pp < 1 ? (m.pp * 1000).toFixed(1) + " mV" : m.pp.toFixed(2) + " V"],
        ["Efficiency", m.efficiency.toFixed(1) + "%"],
      ]}
      settings={
        <>
          <Options
            name="Topology"
            items={types}
            value={s.type}
            set={(type) => {
              update({ type });
              play.seek(0);
            }}
          />
          <Dial name="Input voltage" min={5} max={30} unit="V" value={s.vin} set={(vin) => update({ vin })} />
          <details className="xp-design">
            <summary>Find duty for a target voltage</summary>
            <div>
              <label>
                Target |V|
                <input
                  type="number"
                  value={goal}
                  min="0.01"
                  step="any"
                  onChange={(e) => {
                    target(e.target.value);
                    result(undefined);
                  }}
                />
              </label>
              <button disabled={!valid} onClick={tune}>
                Find duty
              </button>
            </div>
            <p role="status">
              {!valid ? (
                "Enter a positive output magnitude."
              ) : fit ? (
                <>
                  {+goal < fit.low || +goal > fit.high ? "Outside this duty range. " : ""}Closest setting · {fit.duty}%
                  gives {fit.voltage.toFixed(2)} V. Error {+fit.error.toPrecision(3)} V.
                </>
              ) : (
                "Compare all 66 duty settings at the current load."
              )}
            </p>
          </details>
          <Dial name="Duty cycle" min={10} max={75} unit="%" value={s.duty} set={(duty) => update({ duty })} />
          <Dial
            name="Switching frequency"
            min={20}
            max={200}
            step={5}
            unit="kHz"
            value={s.freq}
            set={(freq) => update({ freq })}
          />
          <Dial name="Inductance" min={10} max={250} unit="µH" value={s.L} set={(L) => update({ L })} />
          <Dial
            name="Saturation knee"
            min={0.5}
            max={12}
            step={0.5}
            unit="A"
            value={s.knee}
            set={(knee) => update({ knee })}
          />
          <Dial name="Capacitance" min={22} max={470} unit="µF" value={s.C} set={(C) => update({ C })} />
          <Dial name="Load resistance" min={4} max={80} unit="Ω" value={s.load} set={(load) => update({ load })} />
          <Options name="Analysis" items={["Waveforms", "Losses"]} value={view} set={setView} />
          <div className="xp-try-container" hidden={!rough && m.peak < s.knee}>
            <p className="xp-detail">
              {rough ? "High ripple. Voltage estimates are approximate. " : ""}
              {m.peak >= s.knee ? "The core crosses its saturation knee." : ""}
            </p>
          </div>
        </>
      }
      attempt={
        <>
          <p>
            Ideal CCM gives {textbook(s).toFixed(2)} V. Raise the load resistance to see whether current reaches zero
            before the next pulse.
          </p>
          {idle > 0 && idle < 1 && (
            <strong className="xp-find">Zero current for {+((1 - idle) * 100).toFixed(1)}% of the period</strong>
          )}
          <div className="xp-trials">
            <button onClick={trial.run}>{trial.title}</button>
            <button
              onClick={() => {
                set({ ...converterDefaults, L: 22, load: 60 });
                result(undefined);
                setView("Waveforms");
                play.scrub(0.85);
              }}
            >
              Show DCM
            </button>
          </div>
        </>
      }
      graphs={
        <>
          <Plot
            title="Inductor current"
            lines={lines[0]}
            xUnit="µs"
            yUnit="A"
            end={m.period * 1e6}
            cursor={play.pos}
            select={play.scrub}
            zero
          />
          {view === "Waveforms" ? (
            <Plot
              title="Output ripple"
              lines={lines[1]}
              xUnit="µs"
              yUnit={m.pp < 1 ? "mV" : "V"}
              end={m.period * 1e6}
              cursor={play.pos}
              select={play.scrub}
            />
          ) : (
            <div className="xp-graph">
              <h3>Loss breakdown · {m.loss.toFixed(2)} W</h3>
              {(
                [
                  ["Winding", m.copper],
                  ["Switch", m.conduction],
                  ["Diode", m.rectifier],
                  ["Switching", m.switching],
                ] as [string, number][]
              ).map(([name, w]) => (
                <div
                  key={name}
                  style={{
                    display: "grid",
                    gridTemplateColumns: "80px 1fr 75px",
                    alignItems: "center",
                    gap: 8,
                    fontFamily: "var(--technical)",
                    fontSize: 12,
                  }}
                >
                  <span>{name}</span>
                  <div style={{ height: 9, borderRadius: 5, background: "#33475c" }}>
                    <div style={{ width: (w * 100) / m.loss + "%", height: 9, borderRadius: 5, background: aqua }} />
                  </div>
                  <span style={{ textAlign: "right" }}>{w.toFixed(3)} W</span>
                </div>
              ))}
            </div>
          )}
        </>
      }
      help={
        <>
          <p>
            One period is stretched to 3.33 seconds. Follow the orange switch path and teal discharge paths. Dashes
            indicate current direction. The inverting stage reverses output polarity. Select Next state or scrub a plot
            to pause.
          </p>
          <p>
            CCM keeps current flowing throughout the period. In DCM the inductor reaches zero and the capacitor alone
            feeds the load. The solver enforces periodic inductor current and charge balance with a constant mean output
            voltage. The ripple plot shows voltage relative to the cycle average, calculated by integrating capacitor
            current. High ripple makes this approximation less accurate.
          </p>
          <p>
            The winding is 65 mΩ, switch 35 mΩ, diode drop 0.42 V. Above the knee, incremental inductance falls to 30%.
            Estimated losses include conduction, two 20 ns transitions and 50 nJ per gate cycle. No control loop, ESR,
            startup, thermal limits or magnetic hysteresis.
          </p>
        </>
      }
    />
  );
}
createRoot(document.getElementById("root")!).render(<App />);
