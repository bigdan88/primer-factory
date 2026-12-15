import { useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import "@primer/kit";
import { Experiment, Dial, Options, Plot, usePlayhead, aqua, orange, blue } from "@primer/kit/src/Experiment";
import { cycle, packDefaults, type Pack, type Group, sampleCount } from "./model";
const ink = "#1e3044";
const row = (n: number) => Array.from({ length: n }, (_, i) => i);
function Cell({ level }: { level: number }) {
  const h = level * 1.12,
    fill = level < 20 ? "#ef7043" : level < 45 ? "#f5b447" : "#38bb9b";
  return (
    <g stroke={ink} strokeWidth="2" strokeLinejoin="round">
      <path d="M-34 0v128a34 14 0 0 0 68 0V0Z" fill="#8499a7" />
      <path d="M-34 5v117a34 14 0 0 0 68 0V5Z" fill="#fff6e0" />
      <path d={`M-34 ${122 - h}v${h}a34 14 0 0 0 68 0v${-h}q-34 26-68 0Z`} fill={fill} />
      <path d="M16 11v122q13-3 16-10V6Z" fill={ink} stroke="none" opacity=".2" />
      <path d="M-24 15v107" stroke="#fff" strokeWidth="5" opacity=".5" />
      <path d="M-8 24v10M-13 29h10M-12 121h10" fill="none" strokeWidth="2.6" />
      <ellipse rx="34" ry="14" fill="#bac9d1" />
      <ellipse rx="26" ry="10" fill="#344253" />
      <path d="M-14-5V0a14 6 0 0 0 28 0v-5" fill="#9cacba" />
      <ellipse cy="-5" rx="14" ry="6" fill="#e6eced" />
    </g>
  );
}
function Bank({
  s,
  index,
  setIndex,
  frame,
}: {
  s: Pack;
  index: number;
  setIndex: (i: number) => void;
  frame: ReturnType<typeof cycle>["samples"][number];
}) {
  const n = s.series,
    p = s.parallel;
  const left = 328 - (n - 1) * 42 - (p - 1) * 22,
    base = 60 + (4 - p) * 18;
  const x = (i: number, j: number) => left + i * 84 + j * 44,
    y = (j: number) => base + (p - 1 - j) * 38;
  return (
    <svg viewBox="0 0 900 400" role="group" aria-label="Battery pack. Select a series group to edit its cells.">
      <path
        d={`M${x(0, 0) - 50} ${y(0) + 151}h${n * 84 + 16}l${(p - 1) * 44 + 50} ${-p * 38}h${-n * 84 - 16}Z`}
        fill={ink}
        opacity=".14"
      />
      {row(p)
        .reverse()
        .map((j) =>
          row(n).map((i) => (
            <g
              key={i + "-" + j}
              transform={`translate(${x(i, j)} ${y(j)})`}
              onClick={() => setIndex(i)}
              style={{ cursor: "pointer" }}
            >
              <Cell level={frame.soc[i]} />
              {j === 0 && (
                <g>
                  <rect
                    x="-26"
                    y="52"
                    width="52"
                    height="33"
                    rx="6"
                    fill={index === i ? ink : "#fff5df"}
                    stroke={ink}
                    strokeWidth="1.8"
                  />
                  <text y="74" textAnchor="middle" fontWeight="700" fontSize="16" fill={index === i ? "white" : ink}>
                    {Math.round(frame.soc[i])}%
                  </text>
                </g>
              )}
            </g>
          )),
        )}
      {row(n).map((i) => (
        <g key={i}>
          {p > 1 && (
            <g pointerEvents="none">
              <path
                d={`M${x(i, 0)} ${y(0) - 6} L${x(i, p - 1)} ${y(p - 1) - 6}`}
                stroke={ink}
                strokeWidth="15"
                strokeLinecap="round"
              />
              <path
                d={`M${x(i, 0)} ${y(0) - 6} L${x(i, p - 1)} ${y(p - 1) - 6}`}
                stroke={i === index ? "#fc8653" : "#e4bb80"}
                strokeWidth="11"
                strokeLinecap="round"
              />
              {row(p).map((j) => (
                <circle key={j} cx={x(i, j)} cy={y(j) - 6} r="3.5" fill={ink} />
              ))}
            </g>
          )}
          <g
            transform={`translate(${x(i, 0)} ${y(0) + 178})`}
            role="button"
            aria-pressed={i === index}
            aria-label={"Group " + (i + 1)}
            tabIndex={0}
            onClick={() => setIndex(i)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                setIndex(i);
              }
            }}
          >
            <rect
              x="-33"
              y="-16"
              rx="7"
              width="66"
              height="32"
              fill={index === i ? "var(--ink)" : "var(--card)"}
              stroke="var(--ink)"
              strokeWidth="1.5"
            />
            <text
              textAnchor="middle"
              y="5"
              fontWeight="700"
              fontSize="16"
              fill={index === i ? "var(--card)" : "var(--ink)"}
            >
              G{i + 1}
            </text>
            <text textAnchor="middle" y="38" fill="var(--ink)" fontSize="15">
              {frame.volts[i].toFixed(2)} V
            </text>
          </g>
        </g>
      ))}
      <g transform="translate(680 51)">
        <text fill="var(--ink)" fontSize="16" fontWeight="700">
          GROUP CHARGE
        </text>
        {frame.soc.map((soc, i) => (
          <g
            key={i}
            transform={`translate(0 ${32 + i * 37})`}
            onClick={() => setIndex(i)}
            style={{ cursor: "pointer" }}
          >
            <rect x="-10" y="-17" width="215" height="34" rx="6" fill={i === index ? "var(--card)" : "transparent"} />
            <text fill="var(--ink)" fontSize="15" y="6" fontWeight="700">
              G{i + 1}
            </text>
            <rect x="33" y="-6" width="100" height="12" rx="4" fill="var(--line)" />
            <rect x="33" y="-6" width={soc} height="12" rx="4" fill={i === index ? "#f5723c" : "#139e90"} />
            <text fill="var(--ink)" fontSize="15" x="193" y="6" textAnchor="end">
              {soc.toFixed(1)}%
            </text>
          </g>
        ))}
        <text y="275" fontSize="14" fill="var(--ink-2)">
          {n * p} {n * p === 1 ? "cell" : "cells"} · {s.amps.toFixed(1)} A
        </text>
        <text y="299" fontSize="14" fill="var(--ink-2)">
          {(s.amps / p).toFixed(2)} A per cell
        </text>
      </g>
    </svg>
  );
}
function App() {
  const [s, set] = useState(packDefaults),
    [index, choose] = useState(1);
  const model = useMemo(() => cycle(s), [s]);
  const play = usePlayhead(model.hours ? 1 / 36 : 0, false, false);
  const f = model.samples[Math.round(sampleCount * play.pos)],
    group = s.groups[index];
  const update = (p: Partial<Pack>) => {
    set({ ...s, ...p });
    play.seek(0);
  };
  function tune(p: Partial<Group>) {
    update({ groups: s.groups.map((g, i) => (i === index ? { ...g, ...p } : g)) });
  }
  const lines = useMemo(
    () => [
      {
        name: "Pack",
        color: aqua,
        samples: model.samples.map((t) => t.voltage),
      },
    ],
    [model],
  );
  const charge = useMemo(
    () => [
      { name: "G" + (index + 1), color: orange, samples: model.samples.map((t) => t.soc[index]) },
      {
        name: "Mean",
        color: blue,
        dash: true,
        samples: model.samples.map((t) => t.soc.reduce((x, y) => x + y, 0) / s.series),
      },
    ],
    [model, index, s.series],
  );
  const balancedTime = useMemo(() => cycle({ ...s, balance: true }).hours, [s]);
  const weak = group.soc === 50 && group.health === 75 && !s.charging;
  const trial = {
    title: !weak ? "Weaken G" + (index + 1) : !s.balance ? "Balance the pack" : "Restore the pack",
    run: () => {
      if (!weak) {
        update({
          balance: false,
          charging: false,
          groups: s.groups.map((g, i) => (i === index ? { soc: 50, health: 75 } : g)),
        });
        play.scrub(1);
      } else if (!s.balance) {
        update({ balance: true });
        play.scrub(1);
      } else {
        set(packDefaults);
        choose(1);
        play.scrub(0);
      }
    },
  };
  const matched = model.samples.at(-1)!.soc.filter((x) => Math.abs(x - (s.charging ? 100 : 0)) < 0.001).length;
  const endAt =
    s.series === 1
      ? "G1"
      : matched === s.series
        ? "All groups"
        : matched > 1
          ? matched + " groups"
          : "G" + (model.limiting + 1);
  return (
    <Experiment
      slug="battery-lab"
      demo={trial}
      title="Battery Lab"
      subtitle="Pack design · Charge & discharge"
      reset={() => {
        set(packDefaults);
        choose(1);
        play.scrub(0);
      }}
      play={play}
      step={0.1}
      stepTo={Math.min(1, +(play.pos + 0.1).toFixed(5))}
      stepLabel="+10%"
      time={Math.round(f.t * 60) + " / " + Math.round(model.hours * 60) + " min"}
      disabled={!model.hours}
      stageTitle={s.series + "S" + s.parallel + "P pack"}
      status={
        play.pos === 1 || !model.hours
          ? endAt + " · " + (s.charging ? "full" : "empty")
          : s.balance
            ? "Balanced start"
            : "Select a group"
      }
      stage={<Bank s={s} frame={f} index={index} setIndex={choose} />}
      readings={[
        ["Terminal voltage", f.voltage.toFixed(2) + " V"],
        [s.charging ? "Power in" : "Power out", f.power.toFixed(1) + " W"],
        ["Cycle energy", model.wattHours.toFixed(1) + " Wh"],
        ["Total time", Math.round(model.hours * 60) + " min"],
      ]}
      settings={
        <>
          <Options
            name="Series groups"
            value={s.series}
            items={[1, 2, 3, 4, 5, 6]}
            set={(series) => {
              choose(Math.min(series - 1, index));
              update({ series });
            }}
          />
          <Options
            name="Cells in parallel"
            value={s.parallel}
            items={[1, 2, 3, 4]}
            set={(parallel) => update({ parallel })}
          />
          <Options
            name="Cycle"
            items={["Discharge", "Charge"]}
            value={s.charging ? "Charge" : "Discharge"}
            set={(v) => update({ charging: v === "Charge" })}
          />
          <Dial
            name="Pack current"
            unit="A"
            value={s.amps}
            min={0.5}
            max={8}
            step={0.5}
            set={(amps) => update({ amps })}
          />
          <Dial
            name={`G${index + 1} initial charge`}
            unit="%"
            value={group.soc}
            min={0}
            max={100}
            set={(soc) => tune({ soc })}
          />
          <Dial
            name={`G${index + 1} health`}
            unit="%"
            value={group.health}
            min={50}
            max={100}
            set={(health) => tune({ health })}
          />
          <Options
            name="Before the cycle"
            items={["As set", "Balance"]}
            value={s.balance ? "Balance" : "As set"}
            set={(v) => update({ balance: v === "Balance" })}
          />
          <p className="xp-detail">
            {endAt} {endAt.startsWith("G") ? "reaches" : "reach"} {s.charging ? "100%" : "0%"} first. G{index + 1} holds{" "}
            {model.caps[index].toFixed(2)} Ah when full. Pack heating is {model.heat.toFixed(2)} W.
            {!s.balance && Math.abs(balancedTime - model.hours) > 1 / 120 && (
              <strong className="xp-find">
                Balanced start · {Math.round(balancedTime * 60)} min ({balancedTime > model.hours ? "+" : ""}
                {Math.round((balancedTime - model.hours) * 60)} min)
              </strong>
            )}
          </p>
        </>
      }
      attempt={
        <>
          <p>
            {!weak
              ? "Compare a healthy pack with one group at 50% charge and 75% health."
              : !s.balance
                ? "This group ends the run early. Try redistributing the stored charge."
                : "Balancing recovers some runtime. The weakened group still has less capacity."}
          </p>
          <div className="xp-trials">
            <button onClick={trial.run}>{trial.title}</button>
            <button
              onClick={() => {
                choose(model.limiting);
                play.scrub(play.pos === 1 ? 0 : 1);
              }}
            >
              {play.pos === 1 ? "Back to start" : "Find cutoff"}
            </button>
          </div>
        </>
      }
      graphs={
        <>
          <Plot
            title="Pack voltage"
            lines={lines}
            xUnit="min"
            yUnit="V"
            end={model.hours * 60}
            cursor={play.pos}
            select={play.scrub}
          />
          <Plot
            title="State of charge"
            lines={charge}
            xUnit="min"
            yUnit="%"
            range={[0, 100]}
            end={model.hours * 60}
            cursor={play.pos}
            select={play.scrub}
          />
        </>
      }
      help={
        <>
          <p>
            Click any cell to edit its parallel group. Colored sleeves show remaining charge. The top strips link
            parallel cells. Series connections are implicit. Clock time is compressed to 36 seconds for a full
            simulation.
          </p>
          <p>
            Each example cell has 3 Ah when new and an illustrative voltage curve. A group’s capacity is multiplied by
            its parallel count and health. Aging also raises its resistance. Pack voltage sums the group voltages with
            an I R correction. The graph ends when the first group is empty or full.
          </p>
          <p>
            Balance redistributes charge before the cycle with no losses. It keeps total ampere-hours and cannot reverse
            aging. The cycle uses constant current, without a charger taper, thermal feedback, or a BMS. Changing
            settings restarts the calculation.
          </p>
        </>
      }
    />
  );
}
createRoot(document.getElementById("root")!).render(<App />);
