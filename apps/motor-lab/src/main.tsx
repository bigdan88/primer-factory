import { WiringGuide } from "./StepperGuide";
import type { Leads } from "./wiring";
import { useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import "@primer/kit";
import { Experiment, Dial, Options, Plot, usePlayhead, orange, aqua, blue } from "@primer/kit/src/Experiment";
import { excitation, fieldAngle, operatingPoint, powerLoad, motorDefaults, phases, type Settings } from "./model";
import {
  names,
  type Kind,
  acPoint,
  acPhase,
  acDefaults,
  stepPoint,
  stepPhase,
  pulseIndex,
  stepDefaults,
  brushedCycle,
} from "./machines";
import { Motor } from "./Motor";
import "./motor.css";

const colors = [orange, aqua, blue];
const rows = (n: number) => Array.from({ length: n }, (_, i) => i);
type Picker = { kind: Kind; choose: (kind: Kind) => void };
function MotorMenu({ kind, choose }: Picker) {
  return (
    <div className="motor-menu" role="group" aria-label="Motor type">
      {names.map((item) => (
        <button key={item} aria-pressed={item === kind} onClick={() => choose(item)}>
          {item}
        </button>
      ))}
    </div>
  );
}
function phaseLines(labels: string[], fn: (pos: number) => number[], count = 360) {
  const samples = rows(count + 1).map((i) => fn(i / count));
  return labels.map((name, i) => ({ name, color: colors[i], samples: samples.map((row) => row[i]) }));
}
function Field({ on, set }: { on: boolean; set: (on: boolean) => void }) {
  return (
    <Options name="Field arrows" value={on ? "Show" : "Hide"} items={["Show", "Hide"]} set={(v) => set(v === "Show")} />
  );
}

function DC(props: Picker) {
  const { kind } = props;
  const brush = kind === "Brushed DC";
  const [s, set] = useState(motorDefaults),
    [field, setField] = useState(true);
  const update = (patch: Partial<Settings>) => set({ ...s, ...patch });
  const m = operatingPoint(s);
  const play = usePlayhead(m.rpm / 60 / 180);
  const pairs = brush ? 1 : s.poles / 2,
    electrical = play.pos * pairs;
  const currents = useMemo(
    () =>
      brush
        ? phaseLines(["Bus", "Coil"], (x) => brushedCycle(x, m.current))
        : phaseLines(phases, (x) => excitation(x, s.drive, m.current)),
    [m.current, s.drive, brush],
  );
  const speed = useMemo(
    () => [{ name: "Load", color: aqua, samples: rows(201).map((i) => m.stall * (1 - i / 200)) }],
    [m.stall],
  );
  const stall = m.rpm < 0.01;
  const loadTest = {
    title: stall ? "Restore running load" : "Stall the shaft",
    run: () =>
      update(
        stall
          ? { load: Math.min(motorDefaults.load, powerLoad(s)), duty: s.duty || 80 }
          : { load: Math.ceil(m.stall * 100) / 100 },
      ),
  };
  const values = brush ? brushedCycle(play.pos, m.current) : excitation(electrical, s.drive, m.current);
  const caption = (brush ? "Shaft " : "θₑ ") + Math.floor((electrical % 1) * 360 + 1e-8) + "°";
  return (
    <Experiment
      slug="motor-lab"
      title="Motor Lab"
      demo={loadTest}
      subtitle={brush ? "Brushed DC · Split ring" : "BLDC · Three phases"}
      reset={() => {
        set(motorDefaults);
        setField(true);
        play.seek(0);
      }}
      play={play}
      disabled={stall}
      stageTitle={<MotorMenu {...props} />}
      status={stall ? (m.voltage === 0 ? "Drive off" : "Stalled") : "Slow motion · 1/180×"}
      step={brush ? 1 / 8 : 1 / (3 * s.poles)}
      stepLabel={brush ? "Step 45°" : "Step 60°ₑ"}
      time={caption + " · " + ((m.rpm * pairs) / 60).toFixed(1) + " Hz"}
      stage={
        <Motor
          kind={kind}
          poles={brush ? 2 : s.poles}
          turn={play.pos}
          values={values}
          caption={caption}
          field={!brush && field && m.current ? (fieldAngle(values) * 180) / Math.PI : undefined}
        />
      }
      readings={[
        ["Speed", Math.round(m.rpm) + " rpm"],
        [
          brush ? "Bus current" : "Torque",
          brush ? m.current.toFixed(2) + " A" : (m.torque * 1000).toFixed(0) + " mN·m",
        ],
        ["Back EMF", m.emf.toFixed(2) + " V"],
        ["Shaft output", m.shaft.toFixed(1) + " W"],
      ]}
      settings={
        <>
          {!brush && (
            <Options
              name="Commutation"
              value={s.drive}
              items={["Six-step", "Sine"]}
              set={(drive) => update({ drive })}
            />
          )}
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
          {brush ? (
            <div className="motor-explainer">
              <strong>Mechanical commutation</strong>
              <p>
                The dark brushes stay fixed as the copper ring turns. Each half turn swaps the contacts. Current
                reverses in the marked coil while the bus keeps supplying current in the same direction.
              </p>
            </div>
          ) : (
            <>
              <Options name="Rotor poles" value={s.poles} items={[2, 4]} set={(poles) => update({ poles })} />
              <Field on={field} set={setField} />
            </>
          )}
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
          <p>
            {brush
              ? "Step across 90° to see the coil reverse. Then stall the shaft and check bus current."
              : "Increase load until the shaft stalls. Watch the back EMF collapse and the winding current rise."}
          </p>
          <div className="xp-trials">
            <button onClick={loadTest.run}>{stall ? "Resume" : "Find stall"}</button>
            <button
              disabled={!m.voltage}
              title="Set load near half of stall torque to maximize modeled shaft power"
              onClick={() => update({ load: powerLoad(s) })}
            >
              Max shaft power
            </button>
          </div>
        </>
      }
      graphs={
        <>
          <Plot
            title={brush ? "Bus vs. coil" : "Phase currents"}
            lines={currents}
            xUnit="°"
            yUnit="A"
            end={360}
            cursor={electrical % 1}
            select={(v) => play.scrub((Math.min(pairs - 1, Math.floor(electrical)) + v) / pairs)}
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
          {brush ? (
            <p>
              Drag the current plot through one mechanical revolution. The two-segment commutator shows a single winding
              with ideal instantaneous reversal. The speed curve uses averaged torque and omits brush drop, wear and
              dead spots.
            </p>
          ) : (
            <p>
              Drag the phase plot through one electrical revolution. Yellow arrows mark field axes. Coil signs show
              winding polarity. Four poles double electrical frequency at the same shaft speed compared with two poles.
              Both drive modes share motor constants and total squared phase current.
            </p>
          )}
          <p>
            Click the torque curve to change load. Steady state uses V = I R + K ω and K I = load + b ω. K is 0.045 in
            SI units, R is 1.2 Ω and viscous drag b is 0.00014 N·m·s/rad. The speed curve shows useful torque after
            drag.
          </p>
          <p>Inertia, drive losses and torque ripple are omitted. Rotation is slowed 180 times.</p>
        </>
      }
    />
  );
}
function ACDrive(props: Picker) {
  const { kind } = props,
    sync = kind === "AC synchronous";
  const [s, set] = useState(acDefaults),
    [field, setField] = useState(true);
  const m = useMemo(() => acPoint(s, sync), [s, sync]);
  const play = usePlayhead(m.fieldRPM / 60 / 120);
  const pairs = s.poles / 2;
  const electrical = play.pos * pairs;
  const values = acPhase(electrical, s.amps);
  const turn = m.overloaded ? 0 : sync ? play.pos - m.angle / (2 * Math.PI * pairs) : (play.turns * (1 - m.slip)) % 1;
  const currents = useMemo(() => phaseLines(phases, (x) => acPhase(x, s.amps)), [s.amps]);
  const torque = useMemo(
    () => [{ name: "Torque", color: aqua, samples: rows(301).map((j) => m.torqueAt(j / 300)) }],
    [m],
  );
  const metric = sync ? ((m.angle * 180) / Math.PI).toFixed(1) + "°" : (100 * m.slip).toFixed(1) + "%";
  const caption = sync ? "Load angle " : "Slip ";
  const overload = sync ? "Out of lock" : "Overloaded";
  const status = m.overloaded ? overload : sync ? "Locked · 1/120×" : "Slip " + metric;
  const change = (p: Partial<typeof acDefaults>) => {
    set({ ...s, ...p });
    play.seek(0);
  };
  return (
    <Experiment
      slug="motor-lab"
      title="Motor Lab"
      demo={{
        title: s.load >= m.peak * 0.85 ? "Lighten load" : sync ? "Lose synchronism" : "Increase slip",
        run: () => change({ load: s.load >= m.peak * 0.85 ? 0.2 : Math.round(m.peak * (sync ? 1.1 : 0.95) * 20) / 20 }),
      }}
      subtitle={sync ? "AC synchronous · PM rotor" : "AC induction · Cage rotor"}
      reset={() => {
        set(acDefaults);
        setField(true);
        play.seek(0);
      }}
      play={play}
      stageTitle={<MotorMenu {...props} />}
      status={status}
      step={1 / (6 * pairs)}
      stepLabel="Step 60°ₑ"
      time={Math.floor((electrical % 1) * 360 + 1e-8) + "°ₑ · " + s.frequency + " Hz"}
      stage={
        <Motor
          kind={kind}
          poles={s.poles}
          turn={turn}
          values={values}
          field={field ? electrical * 360 : undefined}
          caption={m.overloaded ? overload : caption + metric}
        />
      }
      readings={[
        ["Field speed", m.fieldRPM + " rpm"],
        ["Shaft speed", m.overloaded ? "—" : Math.round(m.rpm) + " rpm"],
        [sync ? "Load angle" : "Slip", m.overloaded ? "—" : metric],
        ["Shaft output", m.overloaded ? "—" : m.watts.toFixed(1) + " W"],
      ]}
      settings={
        <>
          <Dial
            name="Supply frequency"
            min={20}
            max={80}
            unit="Hz"
            value={s.frequency}
            set={(frequency) => change({ frequency })}
          />
          <Options name="Stator poles" value={s.poles} items={[2, 4]} set={(poles) => change({ poles })} />
          <Dial
            name="Phase current"
            min={1}
            max={4}
            step={0.1}
            unit="A RMS"
            value={s.amps}
            set={(amps) => change({ amps })}
          />
          <Dial
            name="Load torque"
            min={0}
            max={8}
            step={0.05}
            unit="N·m"
            value={s.load}
            set={(load) => change({ load })}
          />
          <Field on={field} set={setField} />
          <p className="xp-detail">
            {sync ? "Pull-out" : "Breakdown"} torque is {m.peak.toFixed(2)} N·m.{" "}
            {m.overloaded
              ? "No steady running point. Only the field is animated."
              : sync
                ? "The rotor keeps pace with the field. Heavier loads increase the angle between them."
                : "The white rotor mark falls behind the yellow field. The rotor frequency is " +
                  (s.frequency * m.slip).toFixed(2) +
                  " Hz."}
          </p>
        </>
      }
      attempt={
        <>
          <p>
            {sync
              ? "Raise the load beyond pull-out torque, then reduce it to see the locked state again."
              : "Raise the load near peak torque. Compare shaft speed with the rotating field."}
          </p>
          <button
            onClick={() =>
              change({ load: s.load >= m.peak * 0.85 ? 0.2 : Math.round(m.peak * (sync ? 1.1 : 0.95) * 20) / 20 })
            }
          >
            {s.load >= m.peak * 0.85 ? "Lighten load" : sync ? "Lose synchronism" : "Increase slip"}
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
            select={(v) => play.scrub((Math.min(pairs - 1, Math.floor(electrical)) + v) / pairs)}
          />
          <Plot
            title={sync ? "Torque vs. angle" : "Torque vs. speed"}
            point
            lines={torque}
            xUnit={sync ? "°" : "rpm"}
            yUnit="N·m"
            end={sync ? 90 : m.fieldRPM}
            cursor={sync ? (m.angle * 2) / Math.PI : 1 - m.slip}
            select={(x) => change({ load: Math.floor(m.torqueAt(x) * 20 + 1e-8) / 20 })}
          />
        </>
      }
      help={
        <>
          <p>
            A balanced three-phase drive creates a rotating field. Field speed is 120 × frequency / pole count in rpm.
            The diagram slows motion 120 times. Drag the phase plot to set electrical angle.
          </p>
          {sync ? (
            <p>
              An ideal permanent-magnet rotor runs in synchronism. Torque follows 0.9 × RMS current × sin(load angle) in
              N·m. The curve covers the stable range up to 90 electrical degrees.
            </p>
          ) : (
            <p>
              Slip is the fractional speed difference between the field and rotor. For illustration, torque is 2 × peak
              × u / (1 + u²), where u is slip divided by 0.22. Peak torque is 4 N·m at 3 A and scales with current
              squared. Clicking either side of the curve sets a load. The cursor returns to the stable high-speed
              branch.
            </p>
          )}
          <p>
            These are illustrative torque curves under current control. Peak torque is held independent of frequency.
            Startup, losses and post-overload motion are omitted. Beyond peak torque the rotor is parked and the curve
            cursor marks the limit. Lowering the load restores steady operation in the model.
          </p>
        </>
      }
    />
  );
}
function StepDrive(props: Picker) {
  const [leads, setLeads] = useState<Leads>(4);

  const { kind } = props,
    hybrid = kind === "Hybrid stepper";
  const defaults = hybrid ? { ...stepDefaults, pulses: 200, load: 0.2 } : stepDefaults;
  const [s, set] = useState(defaults);
  const m = useMemo(() => stepPoint(s, hybrid), [s, hybrid]);
  const period = s.division * 4;
  const scale = Math.max(1, Math.ceil(s.pulses / 12));
  const play = usePlayhead(s.pulses / m.steps / scale, true, false);
  const i = pulseIndex(play.pos, m.steps);
  const change = (p: Partial<typeof stepDefaults>) => {
    set({ ...s, ...p });
    play.seek(0);
  };
  const currents = useMemo(
    () => phaseLines(["A", "B"], (x) => stepPhase(pulseIndex(x, period), s), period * 24),
    [period, s],
  );
  const torque = useMemo(() => [{ name: "Limit", color: aqua, samples: rows(201).map((j) => m.limitAt(j * 6)) }], [m]);
  const [goal, target] = useState("90");
  const valid = goal.trim().length > 0 && Number.isFinite(+goal) && +goal >= 0 && +goal <= 360;
  const commands = valid ? Math.round((+goal * m.steps) / 360) : 0;
  const phase = i % period;
  const caption = "Pulse " + i + " / " + m.steps;
  return (
    <Experiment
      slug="motor-lab"
      title="Motor Lab"
      demo={{
        title: s.division === 8 ? "Restore full steps" : "Try eighth steps",
        run: () => change({ division: s.division === 8 ? 1 : 8 }),
      }}
      subtitle={hybrid ? "Hybrid stepper · 1.8°" : "PM stepper · 7.5°"}
      reset={() => {
        target("90");
        setLeads(4);
        set(defaults);
        play.scrub(0);
      }}
      play={play}
      resolution={m.steps}
      disablePlay={s.pulses === 0}
      stageTitle={<MotorMenu {...props} />}
      status={m.missed ? "Missed steps" : s.pulses === 0 ? "Holding" : "Tracking · 1/" + scale + "×"}
      step={1 / m.steps}
      stepTo={i >= m.steps ? 1 / m.steps : (i + 1) / m.steps}
      stepLabel="One pulse"
      time={caption}
      stage={
        <Motor
          kind={kind}
          leads={leads}
          turn={m.missed ? 0 : (m.sign * i) / m.steps}
          scale={{ phase: i === m.steps ? period : phase, division: s.division, reverse: s.reverse }}
          values={stepPhase(i, s)}
          caption={"Target " + (m.sign * i * m.angle).toFixed(3).replace(/0+$/, "").replace(/\.$/, "") + "°"}
        />
      }
      readings={[
        ["Step angle", +m.angle.toFixed(5) + "°"],
        ["Pulses / rev", String(m.steps)],
        ["Shaft speed", m.missed ? "—" : +m.rpm.toFixed(2) + " rpm"],
        ["Torque limit", m.limit.toFixed(3) + " N·m"],
      ]}
      settings={
        <>
          <WiringGuide n={leads} set={setLeads} pause={() => play.scrub(play.pos)} />
          <p className="step-note">
            {leads === 4
              ? "Each pulse shifts the magnetic field. The rotor follows. Two H-bridges can reverse the current in coils A and B independently."
              : "The fifth lead, COM, joins both center taps. To flip a pole, the driver switches which half of a coil carries current."}
          </p>
          <details className="xp-design">
            <summary>Move to an angle</summary>
            <div>
              <label>
                Angle °
                <input
                  type="number"
                  min="0"
                  max="360"
                  step="any"
                  value={goal}
                  onChange={(e) => target(e.target.value)}
                />
              </label>
              <button disabled={!valid} onClick={() => play.scrub(commands / m.steps)}>
                Send pulses
              </button>
            </div>
            <p>
              {valid
                ? commands +
                  " pulses from zero · " +
                  +(m.sign * commands * m.angle).toFixed(4) +
                  "° commanded" +
                  (m.missed
                    ? " · load exceeds available torque"
                    : s.pulses
                      ? " · " + +(commands / s.pulses).toPrecision(3) + " s at this rate"
                      : " · manual advance")
                : "Choose an angle between 0° and 360°."}
            </p>
          </details>
          <Options
            name="Microsteps per full step"
            value={s.division}
            items={[1, 2, 4, 8]}
            set={(division) => change({ division })}
          />
          <Dial
            name="Pulse rate"
            min={0}
            max={hybrid ? 4000 : 960}
            step={10}
            unit="Hz"
            value={s.pulses}
            set={(pulses) => change({ pulses })}
          />
          <Dial
            name="Peak current"
            min={0.2}
            max={2}
            step={0.1}
            unit="A"
            value={s.amps}
            set={(amps) => change({ amps })}
          />
          <Dial
            name="Load torque"
            min={0}
            max={hybrid ? 1.2 : 0.4}
            step={0.01}
            unit="N·m"
            value={s.load}
            set={(load) => change({ load })}
          />
          <Options
            name="Direction"
            value={s.reverse ? "Reverse" : "Forward"}
            items={["Forward", "Reverse"]}
            set={(v) => change({ reverse: v === "Reverse" })}
          />
          <p className="xp-detail">
            {m.missed
              ? "Command exceeds the torque limit. The windings keep stepping while the rotor is parked."
              : "Holding torque is " +
                m.hold.toFixed(2) +
                " N·m. One electrical cycle advances the shaft by " +
                m.angle * period +
                "°."}
          </p>
        </>
      }
      attempt={
        <>
          <p>
            {s.division === 1
              ? "Press One pulse four times. Follow the highlighted coil and watch the white shaft mark. Switch direction to reverse the order."
              : `Press One pulse ${s.division} times to travel one full step. See how the driver shares current between the two phases along the way.`}
          </p>
          <button onClick={() => change({ division: s.division === 8 ? 1 : 8 })}>
            {s.division === 8 ? "Restore full steps" : "Try ⅛ steps"}
          </button>
        </>
      }
      graphs={
        <>
          <Plot
            title={leads === 5 ? "Equivalent phase currents" : "Winding currents"}
            lines={currents}
            xUnit="pulses"
            labels={rows(5).map((j) => String(j * s.division) + (j === 4 ? " pulses" : ""))}
            yUnit="A"
            end={period}
            cursor={phase / period}
            select={(v) => play.scrub((Math.min(m.steps - period, i - phase) + Math.round(v * period)) / m.steps)}
          />
          <Plot
            title="Available torque"
            point
            lines={torque}
            xUnit="rpm"
            yUnit="N·m"
            end={1200}
            cursor={m.speed / 1200}
          />
        </>
      }
      help={
        <>
          <p>
            {hybrid
              ? "This hybrid rotor uses 50 teeth per stack. The two stacks are offset by half a tooth pitch. Four full steps advance one tooth pitch, giving 200 steps per revolution."
              : "This permanent-magnet example has 12 pole pairs. Each electrical cycle contains four full steps, giving 48 steps per revolution."}{" "}
            The drawing compresses the winding layout into a single view. The white mark tracks shaft angle.
          </p>
          <p>
            The four-wire version uses two independent coils. In the five-wire example current enters COM, and the
            highlighted half of each winding sets the magnetic polarity. The negative sign on the plot means opposite
            field direction. Microsteps assume ideal current regulation, including the half windings in the five-wire
            example. A simple on/off driver cannot reproduce arbitrary current levels. Both drawings use the same torque
            envelope to isolate the wiring change.
          </p>
          <p>
            One pulse advances one commanded increment. Microstepping divides a full step using sine and cosine winding
            currents. The plot shows one electrical cycle. The playhead spans one commanded revolution. Animation is
            limited to 12 pulses per second. At zero rate use One pulse for manual steps.
          </p>
          <p>
            The torque envelope is illustrative. Holding torque scales with peak current, falling to 71% at{" "}
            {hybrid ? 280 : 180} rpm. The cursor tracks commanded speed. Above the limit the model flags lost tracking
            and omits rotor dynamics. It assumes perfect positioning below the limit and ignores inertia and resonance.
          </p>
        </>
      }
    />
  );
}
function App() {
  const [kind, choose] = useState<Kind>(location.hash === "#stepper" ? "Hybrid stepper" : "BLDC");
  const Lab = kind.startsWith("AC") ? ACDrive : kind.endsWith("stepper") ? StepDrive : DC;
  return <Lab key={kind} kind={kind} choose={choose} />;
}
createRoot(document.getElementById("root")!).render(<App />);
