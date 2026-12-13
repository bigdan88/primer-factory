import { useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import "@primer/kit";
import { Experiment, Dial, Options, Plot, usePlayhead, orange, aqua, blue } from "@primer/kit/src/Experiment";
import { excitation, fieldAngle, operatingPoint, motorDefaults, phases, type Settings } from "./model";

const ink = "#19293e",
  ivory = "#fff6df",
  colors = [orange, aqua, blue];
const rows = (n: number) => Array.from({ length: n }, (_, i) => i);
function Motor({ s, turn, current, showField }: { s: Settings; turn: number; current: number; showField: boolean }) {
  const pairs = s.poles / 2,
    elec = (turn * pairs) % 1;
  const values = excitation(elec, s.drive, current);
  const angle = (fieldAngle(values) * 180) / Math.PI;
  const sectors = s.poles;
  const span = 360 / sectors;
  const toothWidth = pairs === 1 ? 50 : 31;
  return (
    <svg
      viewBox="0 0 860 380"
      role="img"
      aria-label="Radial cutaway of a permanent-magnet motor, with signed phase currents"
      fill="none"
      stroke={ink}
      strokeLinejoin="round"
      strokeLinecap="round"
      strokeWidth="2"
    >
      <g transform="translate(28 91)">
        <text fill="var(--ink)" fontSize="14" fontWeight="700" letterSpacing="1.4">
          PHASE CURRENT
        </text>
        {phases.map((name, i) => (
          <g key={name} transform={`translate(0 ${20 + i * 52})`}>
            <path d={`M142 18 H165 Q178 18 197 ${35 - i * 18} L242 18`} strokeWidth="7" />
            <path d={`M142 18 H165 Q178 18 197 ${35 - i * 18} L242 18`} stroke={colors[i]} strokeWidth="3.6" />
            <rect width="150" height="39" rx="7" fill={ink} />
            <rect x="6" y="6" width="27" height="27" rx="4" fill={colors[i]} stroke="none" />
            <text x="19.5" y="25" textAnchor="middle" fill={ink} fontWeight="800" fontSize="17">
              {name}
            </text>
            <text
              x="136"
              y="25"
              fill={values[i] === 0 ? "#a7b6cc" : colors[i]}
              textAnchor="end"
              fontWeight="600"
              fontSize="17"
            >
              {values[i] === 0 ? "Idle" : (values[i] > 0 ? "+" : "") + values[i].toFixed(2) + " A"}
            </text>
          </g>
        ))}
        <text y="201" fill="var(--ink-2)" fontSize="14">
          θₑ {Math.floor(elec * 360 + 1e-8)}°
        </text>
      </g>
      <g transform="translate(425 188)">
        <circle r="179" stroke="var(--ink-2)" strokeWidth=".9" strokeDasharray="5 6" opacity=".5" />
        <circle cy="7" r="166" fill={ink} opacity=".16" />
        <circle r="166" fill="#4e7c84" strokeWidth="3" />
        <circle r="159" fill="#9dd6ca" />
        <circle r="151" fill="#617884" />
        {rows(12).map((i) => (
          <g key={i} transform={`rotate(${i * 30 + 15})`}>
            <circle cy="-155" r="5" fill="#f6ead2" strokeWidth="1.4" />
            <path d="M-2-157l4 4" strokeWidth="1.4" />
          </g>
        ))}
        <circle r="143" fill="#354959" />
        <circle r="111" fill="#e6e4cf" />
        {rows(6 * pairs).map((i) => {
          const j = (i * 2) % 3,
            amp = values[j] * (i % 2 ? -1 : 1);
          return (
            <g key={i} transform={`rotate(${(i * 60) / pairs})`}>
              <path
                d={`M98 -${toothWidth * 0.56}h10v${toothWidth * 0.24}h37v${toothWidth * 0.64}h-37v${toothWidth * 0.24}H98Z`}
                fill="#a5b3b3"
              />
              {rows(5).map((k) => (
                <g key={k}>
                  <rect
                    x={109 + 6.4 * k}
                    y={-toothWidth / 2}
                    rx="3"
                    width="7.2"
                    height={toothWidth}
                    fill={Math.abs(amp) > 0.01 ? "#f58c50" : "#aa7359"}
                    strokeWidth="1.3"
                  />
                  <path
                    d={`M${112 + 6.4 * k} ${4 - toothWidth / 2}v${toothWidth * 0.19}`}
                    stroke="#ffcf8e"
                    strokeWidth="2"
                  />
                </g>
              ))}
              <g transform={`translate(125 0) rotate(${(-i * 60) / pairs})`}>
                <circle r="11" fill={amp === 0 ? "#d5dbd9" : colors[j]} strokeWidth="1.7" />
                <text y="4" fill={ink} textAnchor="middle" fontSize="11" fontWeight="800">
                  {phases[j]}
                  {Math.abs(amp) < 0.01 ? "" : amp > 0 ? "+" : "−"}
                </text>
              </g>
            </g>
          );
        })}
        <circle r="95" fill="#d2eae0" />
        <circle r="88" fill="#2e4256" strokeWidth="3" />
        <g transform={`rotate(${turn * 360})`}>
          {rows(sectors).map((i) => (
            <g key={i} transform={`rotate(${span * i - span / 2})`}>
              <path
                d={`M0 0L84 0A84 84 0 0 1 ${84 * Math.cos((span * Math.PI) / 180)} ${84 * Math.sin((span * Math.PI) / 180)}Z`}
                fill={i % 2 ? "#56b4c7" : "#ff7143"}
                strokeWidth="3"
              />
              <g transform={`rotate(${span / 2}) translate(59 0) rotate(${-turn * 360 - span * i})`}>
                <text textAnchor="middle" y="7" fill={ink} fontSize="21" fontWeight="800">
                  {i % 2 ? "S" : "N"}
                </text>
              </g>
            </g>
          ))}
          <circle r="38" fill="#d4ded6" strokeWidth="3" />
          <circle r="28" fill="#8296a4" />
          <circle r="20" fill="#f2eddb" />
          <path d="M12-4h9v8h-9Z" fill="#3b5063" />
        </g>
        {showField &&
          current > 0 &&
          rows(pairs).map((i) => (
            <g key={i} transform={`rotate(${(angle + 360 * i) / pairs})`}>
              <path d="M31 0H94" strokeWidth="6" stroke={ink} />
              <path d="M31 0H96" stroke="#ffe35a" strokeWidth="3" />
              <path d="M96 0L80-7V7Z" fill="#ffe35a" />
            </g>
          ))}
      </g>
      <g fill="var(--ink)" fontSize="15">
        {[
          [548, 140, 69, "Stator", "Fixed copper coils"],
          [499, 221, 190, "Rotor", s.poles + " magnetic poles"],
          [565, 270, 310, "Housing", "Stationary shell"],
        ].map(([x, y, level, label, desc]) => (
          <g key={label}>
            <path d={`M${x} ${y} L640 ${level}h18`} fill="none" stroke="var(--ink-2)" strokeWidth="1.5" />
            <circle cx={x} cy={y} r="4" fill="#ff8248" strokeWidth="1.4" />
            <text x="670" y={+level + 4} fontWeight="700">
              {label}
            </text>
            <text x="670" y={+level + 24} fontSize="13" fill="var(--ink-2)">
              {desc}
            </text>
          </g>
        ))}
      </g>
    </svg>
  );
}

function App() {
  const [s, set] = useState(motorDefaults),
    [field, setField] = useState(true);
  const update = (patch: Partial<Settings>) => set({ ...s, ...patch });
  const m = operatingPoint(s);
  const play = usePlayhead(m.rpm / 60 / 180);
  const electrical = (play.pos * s.poles) / 2;
  const currents = useMemo(
    () =>
      phases.map((name, i) => ({
        name,
        color: colors[i],
        samples: rows(361).map((j) => excitation(j / 360, s.drive, m.current)[i]),
      })),
    [m.current, s.drive],
  );
  const speed = useMemo(
    () => [{ name: "Load", color: aqua, samples: rows(201).map((i) => m.stall * (1 - i / 200)) }],
    [m.stall],
  );
  const stall = m.rpm < 0.01;
  return (
    <Experiment
      slug="motor-lab"
      title="Motor Lab"
      subtitle="Permanent magnet · Three phases"
      reset={() => {
        set(motorDefaults);
        setField(true);
        play.seek(0);
      }}
      play={play}
      disabled={stall}
      stageTitle="Motor cutaway"
      status={stall ? (m.voltage === 0 ? "Drive off" : "Stalled") : "Slow motion · 1/180×"}
      step={1 / (3 * s.poles)}
      stepLabel="Step 60°ₑ"
      time={Math.floor((electrical % 1) * 360 + 1e-8) + "°ₑ · " + m.hz.toFixed(1) + " Hz"}
      stage={<Motor s={s} turn={play.pos} current={m.current} showField={field} />}
      readings={[
        ["Speed", Math.round(m.rpm) + " rpm"],
        ["Torque", (m.torque * 1000).toFixed(0) + " mN·m"],
        ["Back EMF", m.emf.toFixed(2) + " V"],
        ["Shaft output", m.shaft.toFixed(1) + " W"],
      ]}
      settings={
        <>
          <Options name="Commutation" value={s.drive} items={["Six-step", "Sine"]} set={(drive) => update({ drive })} />
          <Dial name="Bus voltage" min={6} max={36} value={s.voltage} unit="V" set={(voltage) => update({ voltage })} />
          <Dial name="PWM duty" min={0} max={100} value={s.duty} unit="%" set={(duty) => update({ duty })} />
          <Dial
            name="Load torque"
            min={0}
            max={1.4}
            step={0.01}
            unit="N·m"
            value={s.load}
            set={(load) => update({ load })}
          />
          <Options name="Rotor poles" value={s.poles} items={[2, 4]} set={(poles) => update({ poles })} />
          <Options
            name="Field arrows"
            value={field ? "Show" : "Hide"}
            items={["Show", "Hide"]}
            set={(v) => setField(v === "Show")}
          />
          <p className="xp-detail">
            {stall
              ? "The available torque cannot overcome the load."
              : "Stall torque is " + m.stall.toFixed(2) + " N·m."}{" "}
            Winding loss is {m.copper.toFixed(1)} W. Shaft efficiency is {m.efficiency.toFixed(0)}%.
          </p>
        </>
      }
      attempt={
        <>
          <p>Increase load until the shaft stalls. Watch the back EMF collapse and the winding current rise.</p>
          <button onClick={() => update({ load: stall ? 0 : Math.ceil(m.stall * 100) / 100, duty: s.duty || 80 })}>
            {stall ? "Remove load" : "Find stall"}
          </button>
        </>
      }
      graphs={
        <>
          <Plot
            title="Phase currents"
            lines={currents}
            xUnit="°"
            yUnit="A"
            end={360}
            cursor={electrical % 1}
            select={(v) =>
              play.scrub(((Math.floor(electrical % 1 === 0 && play.pos === 1 ? 0 : electrical) + v) * 2) / s.poles)
            }
          />
          <Plot
            title="Torque vs. speed"
            point
            lines={speed}
            xUnit="rpm"
            yUnit="N·m"
            end={Math.round(m.noLoad)}
            cursor={m.noLoad ? m.rpm / m.noLoad : 0}
            select={(v) => update({ load: +(m.stall * (1 - v)).toFixed(2) })}
          />
        </>
      }
      help={
        <>
          <p>
            Drag the phase plot to inspect one electrical revolution. Click the torque curve to change load. The yellow
            arrows mark positive field axes. Coil signs show winding polarity. Switching from two to four poles doubles
            electrical frequency at the same shaft speed.
          </p>
          <p>
            Steady state uses V = I R + K ω and K I = load + b ω. K is 0.045 in SI units, R is 1.2 Ω and viscous drag b
            is 0.00014 N·m·s/rad. The speed curve shows useful torque after drag.
          </p>
          <p>
            Both drives use the same average motor constants and equal total squared phase current. The arrows
            illustrate commutation. The model omits magnetic field strength. Inertia, drive losses and torque ripple are
            omitted. Phase rotation is slowed 180 times.
          </p>
        </>
      }
    />
  );
}
createRoot(document.getElementById("root")!).render(<App />);
