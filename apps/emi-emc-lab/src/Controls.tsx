import { type Settings, type Scan, type Mode, fmt, nearDelta, challenges, solved } from "./model";
import type { Fixture } from "./fixture";

type Props = { s: Settings; set: (p: Partial<Settings>) => void; fx: Fixture; live: Scan };
export function Choice({
  items,
  index,
  on,
  label,
}: {
  items: string[];
  index: number;
  on: (i: number) => void;
  label: string;
}) {
  return (
    <div className="choices" role="group" aria-label={label}>
      {items.map((text, i) => (
        <button key={text} aria-pressed={index === i} onClick={() => on(i)}>
          {text}
        </button>
      ))}
    </div>
  );
}
const settings = {
  clock: ["Switching frequency", "kHz", 150, 900, 10],
  edge: ["Rise time", "ns", 1, 60, 1],
  duty: ["Duty cycle", "%", 15, 85, 1],
  amps: ["Load current", "A", 0.5, 5, 0.1],
  coupling: ["Stray capacitance", "pF", 5, 140, 1],
  cable: ["Cable length", "m", 0.3, 2.5, 0.1],
  height: ["Probe height", "mm", 1, 20, 1],
  level: ["Test level", "kV", 1, 8, 0.5],
} as const;
const fixes = {
  inputFilter: ["LC input filter", "Reduces differential ripple between the two wires."],
  choke: ["Common-mode choke", "Impedes noise flowing the same way on both leads."],
  yPair: ["Y capacitor pair", "Gives common-mode current a local chassis return."],
  snub: ["RC snubber", "Damps the switch-node resonance near 58 MHz."],
  ferrite: ["Cable ferrite", "Adds loss to common-mode current on the cable."],
  screen: ["PCB shield", "Attenuates the board path. The cable remains exposed."],
  clamp: ["TVS clamp", "Diverts part of the pulse away from the logic pin."],
  close: ["Clamp at connector", "Shortens the unprotected path and lowers overshoot."],
  rc: ["RC pin filter", "Slows short disturbances and delays the wanted signal."],
} as const;
type Fix = keyof typeof fixes;
type Field = keyof typeof settings;
const fields: Record<Mode, Field[]> = {
  Conducted: ["clock", "edge", "coupling", "amps", "duty"],
  Radiated: ["edge", "cable", "clock", "coupling", "amps", "duty"],
  "Near field": ["height", "clock", "edge", "amps", "duty"],
  Immunity: ["level"],
};
const choices: Record<Mode, Fix[]> = {
  Conducted: ["inputFilter", "choke", "yPair"],
  Radiated: ["snub", "ferrite", "screen"],
  "Near field": ["snub"],
  Immunity: ["clamp", "close", "rc"],
};
export function Controls({
  live,
  s,
  set,
  fx,
  showMap,
  toggleMap,
}: Props & { showMap: boolean; toggleMap: () => void }) {
  const { mode } = live,
    near = mode === "Near field",
    time = mode === "Immunity";
  function slider(k: Field) {
    const [label, unit, min, max, step] = settings[k];
    return (
      <label className="slider" key={k}>
        <span>
          {label}
          <b>
            {s[k]} {unit}
          </b>
        </span>
        <input
          aria-label={label}
          type="range"
          min={min}
          max={max}
          value={s[k]}
          step={step}
          style={{
            background: `linear-gradient(to right,var(--accent) ${(100 * (s[k] - min)) / (max - min)}%,var(--line-2) 0)`,
          }}
          onChange={(e) => set({ [k]: +e.target.value })}
        />
      </label>
    );
  }
  return (
    <>
      {near && (
        <section className="card settings">
          <div className="row">
            <h2>Scan the board</h2>
            <button className="minor" aria-pressed={showMap} onClick={toggleMap}>
              Heat map
            </button>
          </div>
          {slider("height")}
          <p>Drag the probe or use the arrow keys. Jump to a known site to compare readings.</p>
          <div className="jump">
            {["Loop center", "S1 pin", "Inductor"].map((k, i) => (
              <button key={i} onClick={() => set({ point: fx.sites[i] })}>
                {k}
              </button>
            ))}
          </div>
        </section>
      )}
      {(!near || s.probe === "E") && (
        <section className="card adjustments">
          <div className="row">
            <h2>{time ? "Input protection" : "Try a fix"}</h2>
            <button className="minor" onClick={() => set(Object.fromEntries(choices[mode].map((k) => [k, false])))}>
              Clear
            </button>
          </div>
          {choices[mode].map((k) => (
            <button
              key={k}
              className="fix"
              role="switch"
              aria-checked={s[k]}
              aria-label={fixes[k][0]}
              disabled={k === "close" && !s.clamp}
              onClick={() => set(k === "clamp" && s.clamp ? { clamp: false, close: false } : { [k]: !s[k] })}
            >
              <span>
                <b>{fixes[k][0]}</b>
                <small>{fixes[k][1]}</small>
              </span>
              <i />
            </button>
          ))}
          {mode === "Radiated" && (s.choke || s.yPair) && (
            <p>
              The cable path also includes{" "}
              {s.choke && s.yPair ? "the choke and Y capacitors" : s.choke ? "the choke" : "the Y capacitors"} from
              Conducted. Switch there to adjust them.
            </p>
          )}
        </section>
      )}
      <section className="card settings">
        <h2>{time ? "Transient source" : "Switching source"}</h2>
        {fields[mode].filter((k) => k !== "height").map(slider)}
        <p>
          {time
            ? "The kV setting controls an illustrative coupled pulse. The chart shows the disturbance in volts."
            : "Slower edges reduce high-frequency content but can increase switching loss."}
        </p>
      </section>
    </>
  );
}
export function Prompt({
  s,
  fx,
  live,
  index,
  tip,
  hint,
  start,
  restore,
}: { index: number; tip: boolean; hint: () => void; start: (i: number) => void; restore: () => void } & Omit<
  Props,
  "set"
>) {
  const { mode, peak, unit } = live;
  const c = challenges[index],
    near = mode === "Near field",
    time = mode === "Immunity",
    ok = solved(index, s, fx, live),
    margin = peak.limit - peak.value;
  const required = time && c?.mode === mode ? (c.start?.stress ?? "ESD") : null;
  const match = c && c.mode === mode;
  const target = near ? nearDelta(s, fx) : Math.abs(margin);
  const generic = {
    Conducted:
      "Compare differential and common-mode noise at the line receiver. Choose Hold trace before changing a filter.",
    Radiated:
      "Compare the PCB loop with emissions from the cable. Try changing the cable length and see which peak moves.",
    "Near field": "Drag a probe across the board to compare local pickup. Switch between electric and magnetic fields.",
    Immunity: "Inject a simulated event and compare the two sides of the protection network.",
  };
  const message = ok
    ? index === 0
      ? "The whole band meets the target. Check which noise path now sets the peak."
      : index === 1
        ? "The common-mode path is quieter. The differential filter alone left a separate path to chassis."
        : index === 2
          ? "Both paths meet the target. Hold this result and remove one fix to see which peak returns."
          : index === 3
            ? "You found the loop. Switch to the E probe and compare the field around S1."
            : "The pin stays within its disturbance budget. Compare it with the connector trace."
    : match
      ? c.goal
      : generic[mode];
  return (
    <section className={"card prompt" + (ok ? " won" : "")}>
      <div className="row">
        <span className="eyebrow">
          {ok ? "✓ Challenge complete" : match ? "Challenge 0" + (index + 1) + " / 06" : "Explore freely"}
        </span>
        {match && !ok && (
          <button className="minor" onClick={hint}>
            {tip ? "Hide hint" : "Hint"}
          </button>
        )}
      </div>
      <h2>{match ? c.title : mode + " test"}</h2>
      <p>{message}</p>
      {!near && !time && (
        <p>
          <b>
            {live.labels[peak.a >= peak.b ? 0 : 1]}
            {mode === "Conducted" ? " mode" : ""}
          </b>{" "}
          dominates at {fmt(peak.x)} MHz.
        </p>
      )}
      {required && s.stress !== required && <p className="emphasis">Select {required} to complete this challenge.</p>}
      {match && tip && !ok && <p className="clue">{c.tip}</p>}
      <div className={"margin" + ((near ? target <= 1 : margin >= 0) ? " good" : "")}>
        <span>
          {near ? "Probe peak" : time ? "Pin peak" : "Band peak"}
          <strong>
            {peak.value.toFixed(time ? 2 : 1)} {unit}
          </strong>
        </span>
        <span>
          {near ? "Below hot spot" : margin < 0 ? "Over target" : "Under target"}
          <strong>
            {fmt(+target.toFixed(3))} {time ? "V" : "dB"}
          </strong>
        </span>
      </div>
      {ok && (
        <button className="primary" onClick={() => start(index === 5 ? -1 : index + 1)}>
          {index === 5 ? "Explore freely" : "Next challenge →"}
        </button>
      )}
      {c && !match && <button onClick={restore}>Return to {c.mode.toLowerCase()} challenge</button>}
    </section>
  );
}
