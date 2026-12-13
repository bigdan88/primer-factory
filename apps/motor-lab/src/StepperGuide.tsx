import { useRef, useState } from "react";
import { orange, aqua } from "@primer/kit/src/Experiment";
import { pathFor, pins, resistance, terminals, type Leads } from "./wiring";

const color = ["#db6a32", "#118b83"];
const coil = "a8 10 0 0 1 16 0".repeat(3);
function Arrow({ x, y, right, fill }: { x: number; y: number; right: boolean; fill: string }) {
  return (
    <path
      transform={`translate(${x} ${y}) scale(${right ? 1 : -1} 1)`}
      d="M-7-6 L5 0 L-7 6Z"
      fill={fill}
      stroke="none"
    />
  );
}
export function Windings({ n, values, caption }: { n: Leads; values: number[]; caption: string }) {
  const uni = n === 5;
  return (
    <g fontSize={14} stroke="none" fill="var(--ink)">
      <text x={21} y={36} fontSize={19} fontWeight={760}>
        {n} wires · {uni ? "Unipolar" : "Bipolar"}
      </text>
      <text x={21} y={57} fontSize={13} fill="var(--ink-2)">
        {uni ? "Select a half winding" : "Reverse the full winding"}
      </text>
      {uni && (
        <g>
          <path d="M123 108V220 M62 164H123" stroke="var(--ink)" strokeWidth={2.8} fill="none" />
          <circle cx={62} cy={164} r={5} fill="#eeb64b" stroke="#243c50" />
          <text x={15} y={169} fontWeight={750}>
            COM
          </text>
          <Arrow x={96} y={164} right fill="var(--ink)" />
        </g>
      )}
      {["A", "B"].map((p, j) => {
        const v = values[j],
          on = Math.abs(v) > 1e-9,
          line = color[j];
        return (
          <g key={p} transform={`translate(0 ${108 + j * 112})`}>
            {[true, false].map((left) => {
              const active = on && (!uni || (left ? v > 0 : v < 0)),
                x = left ? 46 : 123;
              return (
                <g key={String(left)}>
                  <path
                    d={`M${x} 0h14${coil}h15`}
                    strokeWidth={active ? 4 : 2.8}
                    fill="none"
                    stroke={active ? line : "#8a9faa"}
                  />
                  <circle
                    cx={left ? 46 : 200}
                    r={5.5}
                    fill={active ? line : "var(--card)"}
                    stroke="var(--ink)"
                    strokeWidth={1.7}
                  />
                  <text x={left ? 25 : 222} y={5} textAnchor="middle" fontWeight={720}>
                    {p}
                    {left ? 1 : 2}
                  </text>
                  {active && <Arrow x={left ? 83 : 162} y={-25} right={uni ? !left : v > 0} fill={line} />}
                </g>
              );
            })}
            {uni && <circle cx={123} r={4.5} fill="var(--ink)" />}
            <g transform="translate(139 13)">
              <rect width={93} height={25} rx={7} fill="#23384a" />
              <text x={46.5} y={18} textAnchor="middle" fill={on ? (j ? aqua : orange) : "#c4d0da"} fontWeight={700}>
                {on ? (v > 0 ? "+" : "") + v.toFixed(2) + " A" : "Off"}
              </text>
            </g>
          </g>
        );
      })}
      <text x={21} y={290} fontSize={14} fontWeight={700}>
        {caption}
      </text>
      <text x={21} y={314} fill="var(--ink-2)" fontSize={13}>
        {uni ? "Common lead supplies" : "Two independent pairs"}
      </text>
      <text x={21} y={334} fontSize={14} fontWeight={700}>
        {uni ? terminals(n, values)[4].toFixed(2) + " A" : "A1 / A2   ·   B1 / B2"}
      </text>
    </g>
  );
}
export function Sequence({
  n,
  values,
  reverse,
  division,
}: {
  n: Leads;
  values: number[];
  reverse: boolean;
  division: number;
}) {
  return (
    <g transform="translate(627 46)" stroke="none" fill="var(--ink)">
      <text fontSize={18} fontWeight={740}>
        Current path
      </text>
      {["A", "B"].map((letter, i) => (
        <g key={letter} transform={`translate(0 ${16 + i * 42})`}>
          <rect width={210} height={35} rx={9} fill={Math.abs(values[i]) > 1e-9 ? "#223a4f" : "var(--line)"} />
          <circle cx={18} cy={17} r={6} fill={i ? aqua : orange} />
          <text
            x={35}
            y={23}
            fontWeight={680}
            fill={Math.abs(values[i]) > 1e-9 ? "white" : "var(--ink-2)"}
            fontSize={15}
          >
            {letter} · {pathFor(n, letter, values[i])}
          </text>
        </g>
      ))}
      <text y={132} fontSize={15} fontWeight={700}>
        {reverse ? "Reverse" : "Forward"} · {division === 1 ? "full step" : "1/" + division + " step"}
      </text>
      {(reverse ? [0, 3, 2, 1] : [0, 1, 2, 3]).map((i, slot) => {
        const label = ["A+", "B+", "A−", "B−"][i];
        const v = values[i % 2] * (i > 1 ? -1 : 1),
          active = v > 1e-9;
        return (
          <g key={label} transform={`translate(${slot * 53} 148)`}>
            <rect width={46} height={37} rx={9} fill={active ? (i % 2 ? aqua : orange) : "var(--line)"} />
            <text
              x={23}
              y={24}
              textAnchor="middle"
              fontSize={16}
              fill={active ? "#1a3044" : "var(--ink-2)"}
              fontWeight={730}
            >
              {label}
            </text>
          </g>
        );
      })}
    </g>
  );
}

export function WiringGuide({ n, set, pause }: { n: Leads; set: (n: Leads) => void; pause: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [probes, probe] = useState<number[]>([]),
    [history, save] = useState<string[]>([]),
    [solution, reveal] = useState(false);
  const [guess, answer] = useState<number | null>(null);
  const correct = pins[n].indexOf(n === 4 ? "A2" : "COM");
  function change(count: Leads) {
    answer(null);
    probe([]);
    save([]);
    reveal(false);
    set(count);
  }
  function tap(i: number) {
    const next = probes.length === 1 && probes[0] !== i ? [...probes, i] : [i];
    probe(next);
    if (next.length === 2) {
      const [a, b] = [...next].sort((a, b) => a - b),
        ohm = resistance(pins[n][a], pins[n][b], n);
      const result = a + 1 + " ↔ " + (b + 1) + "   " + (isFinite(ohm) ? ohm + " Ω" : "OL");
      save([result, ...history.filter((r) => r !== result)]);
    }
  }
  const choices = (
    <div className="lead-select">
      {([4, 5] as const).map((v) => (
        <button key={v} aria-pressed={v === n} onClick={() => change(v)}>
          {v} wires
        </button>
      ))}
    </div>
  );
  return (
    <>
      <div className="step-wiring">
        {choices}
        <button
          className="meter-button"
          onClick={() => {
            pause();
            ref.current?.showModal();
          }}
        >
          Ω Test leads
        </button>
      </div>
      <dialog
        ref={ref}
        className="meter-guide"
        aria-label="Winding lab"
        onClick={(e) => {
          if (e.target === ref.current) ref.current.close();
        }}
      >
        <div>
          <header>
            <h2>Find the winding connections</h2>
            <button onClick={() => ref.current?.close()} aria-label="Close winding lab">
              ✕
            </button>
          </header>
          {choices}
          <div className="meter-columns">
            <section>
              <h3>Virtual ohmmeter</h3>
              <p>
                The simulated motor is disconnected. Select two terminals to measure resistance. Choose another pair to
                compare.
              </p>
              <output aria-live="polite">
                {probes.length === 2 ? history[0] : probes.length ? "Choose a second pin" : "Connect two probes"}
              </output>
              <div className="meter-pins">
                {pins[n].map((pin, i) => (
                  <button
                    key={i}
                    aria-label={"Pin " + (i + 1)}
                    aria-pressed={probes.includes(i)}
                    onClick={() => tap(i)}
                  >
                    <i />
                    {i + 1}
                    {solution && <b>{pin}</b>}
                  </button>
                ))}
              </div>
              <div className="meter-question">
                <b>{n === 4 ? "Which pin shares a coil with pin 1?" : "Which pin is the common lead?"}</b>
                <div>
                  {pins[n].map((_, i) =>
                    n === 4 && i === 0 ? null : (
                      <button
                        key={i}
                        aria-pressed={guess === i}
                        aria-label={"Answer pin " + (i + 1)}
                        onClick={() => answer(i)}
                      >
                        {i + 1}
                      </button>
                    ),
                  )}
                </div>
                <span role="status">
                  {guess === null
                    ? "Measure a few pairs, then pick a pin."
                    : guess === correct
                      ? n === 4
                        ? "Correct. Pins 1 and 4 form coil A. Pins 2 and 3 form coil B."
                        : "Correct. Pin 3 reaches each end through just one half winding."
                      : n === 4
                        ? "Check pin 1 against that pin. OL means the two coils are isolated."
                        : "Compare that pin to every other pin. COM should always read 6 Ω."}
                </span>
              </div>
              <div className="meter-actions">
                <button onClick={() => reveal(!solution)}>{solution ? "Hide labels" : "Reveal pinout"}</button>
                <button onClick={() => change(n)}>Clear</button>
              </div>
              <div className="meter-log">
                {history.map((h) => (
                  <code key={h}>{h}</code>
                ))}
              </div>
            </section>
            <section>
              <h3>{n === 4 ? "Two isolated windings" : "One shared center tap"}</h3>
              {n === 4 ? (
                <>
                  <p>
                    Find two pairs that each read 12 Ω. Probing across the two windings gives OL (open circuit). That’s
                    how you can group the four leads into two coils.
                  </p>
                  <p>
                    Each H-bridge reverses current through one whole winding. A+ means A1 to A2. A− sends current back
                    through the same copper.
                  </p>
                </>
              ) : (
                <>
                  <p>
                    Find the lead that reads 6 Ω to every other pin. That’s COM. Any two outer ends read 12 Ω through
                    the shared connection.
                  </p>
                  <p>
                    The center taps join inside this example. Current enters COM and returns through the selected end.
                    A1 and A2 select opposite magnetic polarities. The same applies to B.
                  </p>
                  <p>
                    Resistance alone cannot identify the phase order. A bipolar driver expects independent coils, which
                    this five-wire example lacks.
                  </p>
                </>
              )}
              <p>
                In a STEP/DIR system the controller sends pulses and direction to a driver. The four or five motor leads
                carry winding current.
              </p>
              <p>
                These are example values and pin assignments. Check the motor’s diagram for the actual winding
                arrangement. The wire count does not determine the step angle.
              </p>
            </section>
          </div>
          <footer>
            <a href="https://www.ti.com/lit/an/slva767a/slva767a.pdf#page=3" target="_blank" rel="noreferrer">
              TI winding diagrams ↗
            </a>
            <a href="https://www.pololu.com/docs/0J88/all" target="_blank" rel="noreferrer">
              Pololu driver guide ↗
            </a>
          </footer>
        </div>
      </dialog>
    </>
  );
}
