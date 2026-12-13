import { useMemo, useEffect, useRef, useState } from "react";
import { label, Scope, type Params, type Lesson, type PrimerStageProps } from "@primer/kit";
import { ChargerDiagram } from "./ChargerDiagram";
import { createViewer, type Angle } from "./viewer";
import { sweep } from "./charger";
import { crowbar, fusePulse } from "./tradeoffs";
import { assembly, buildSteps, isDC, stepIndex } from "./assembly";
import { layout } from "./layout";

const tags: Record<string, string> = {
  inlet: "AC in",
  meter: "Test load",
  reservoir: "C4 · Output",
  fuse: "F1 · Fuse",
  rectify: "Bridge",
  smooth: "C1 · Bulk",
  frequency: "PWM",
  gan: "Q1 · Switch",
  flyback: "T1 · Flyback",
  "y-cap": "CY · Y cap",
  regulate: "Feedback",
  diode: "D5 · Rectifier",
  snubber: "RC snubber",
  pi: "π filter",
  scr: "SCR · Crowbar",
  out: "USB out",
};
const dcTags: Record<string, string> = {
  inlet: "DC in",
  smooth: "Input cap",
  switch: "Q1 · Switch",
  inductor: "Inductor",
  diode: "Diode",
  capacitor: "Output cap",
  out: "DC out",
  load: "Load",
};
function partNames(id: string, p: Params, params: Params) {
  const setup = assembly(id, p, params);
  const legend: Record<string, string> = setup.dc
    ? dcTags
    : {
        ...tags,
        rectify: setup.half ? "D1 · Half-wave" : "BR1 · Bridge",
        meter: setup.bridge ? "Test load" : "AC probes",
        gan: setup.gan ? "Q1 · GaN" : "Q1 · Si",
      };
  return Object.fromEntries(layout(setup).parts.map((part) => [part.group, legend[part.group]]));
}
export function stageLabels(lesson: Lesson, params: Params, groups: Record<string, Params>) {
  return Object.values(partNames(lesson.id, groups.charger, params)).map((name) => label([0, 0, 0], name));
}

export function SupplyStage(props: PrimerStageProps) {
  const {
      lesson,
      settings,
      groups: { charger: p },
      params,
      focus,
      running,
      go,
    } = props,
    id = lesson.id;
  const dc = isDC(id),
    index = stepIndex(id),
    next = buildSteps[index + 1];
  const names = useMemo(() => partNames(id, p, params), [id, p, params]);
  const [copper, setCopper] = useState(false);
  const setup = assembly(id, p, params);
  const setupKey = JSON.stringify({ ...setup, copper });
  const [inspect, setInspect] = useState<string>();
  useEffect(() => {
    setInspect(Object.keys(names).find((k) => names[k] === focus?.text));
  }, [focus, names]);
  const primary: Record<string, string> = { input: "inlet", switch: "gan", meet: "" };
  const highlight = inspect ?? (dc ? "inductor" : (primary[id] ?? id));
  const defaults = dc
    ? ["inlet", "switch", "inductor", "load"]
    : !setup.transformer
      ? ["inlet", "fuse", "rectify", "smooth", "frequency", "meter"]
      : !setup.usb
        ? ["smooth", "diode", "reservoir", "meter"]
        : ["fuse", "smooth", "flyback", "pi", "out"];
  const ids = [
    ...new Set(
      [highlight, ...defaults].filter(
        (key) => key in names && !(key === "flyback" && (highlight === "y-cap" || highlight === "snubber")),
      ),
    ),
  ];
  const [failed, setFailed] = useState(false),
    [view, setView] = useState<Angle | null>("Orbit"),
    [cursor, setCursor] = useState<number>();
  const [map, setMap] = useState(false);
  const schematic = !dc && (map || failed);
  const host = useRef<HTMLDivElement>(null),
    engine = useRef<ReturnType<typeof createViewer>>();
  function select(part: string) {
    if (dc) {
      const action: Record<string, string> = {
        inlet: "vin",
        smooth: "vin",
        inductor: "l",
        capacitor: "r",
        out: "r",
        load: "r",
      };
      if (action[part]) props.cycle(action[part]);
      else props.setParam("d", +params.d >= 0.8 ? 0.1 : +(+params.d + 0.05).toFixed(2));
      setInspect(part);
      return;
    }
    const target: Record<string, string> = {
      inlet: "input",
      meter: id,
      diode: "flyback",
      reservoir: "flyback",
      out: "regulate",
      gan: setup.usb ? "gan" : "switch",
      frequency: setup.usb ? "frequency" : "switch",
    };
    const destination = target[part] ?? part;
    if (destination !== id) {
      go(destination);
      return;
    }
    const actions: Record<string, string> = {
      inlet: "line",
      rectify: "mode",
      smooth: "bulk",
      flyback: "n",
      regulate: "loop",
      gan: "device",
      meter: id === "smooth" ? "w" : "flyLoad",
      pi: "filter",
      snubber: "cap",
      "y-cap": "cy",
      scr: "scr",
      fuse: "protection",
    };
    if (actions[part]) props.cycle(actions[part]);
    setInspect(part);
  }
  const pos = cursor ?? (running ? (props.t / sweep) % 1 : id === "fuse" ? 0.95 : id === "scr" ? 0.6 : 0.27);
  const fuse = fusePulse(+p.amps, +p.width, +p.limit, setup.fuse);
  const cut = id === "fuse" && fuse.open && pos * 100 >= fuse.time;
  const clamp = id === "scr" && crowbar(setup.scr, p.fault === "Overvoltage", +p.trip).latched(pos);
  const state = { props, select, cut, clamp, schematic };
  const ref = useRef(state);
  ref.current = state;
  useEffect(() => {
    const viewer = createViewer(host.current!, () => ref.current, setView);
    if (!viewer) {
      setFailed(true);
      return;
    }
    engine.current = viewer;
    return () => {
      viewer.dispose();
      engine.current = undefined;
    };
  }, []);
  useEffect(() => {
    engine.current?.build(JSON.parse(setupKey));
  }, [setupKey]);
  useEffect(() => {
    engine.current?.refresh();
  }, [id, highlight, settings.labels, schematic, copper, focus, cut, clamp, running]);
  useEffect(() => {
    setInspect(undefined);
    setCursor(undefined);
  }, [id]);
  useEffect(() => {
    if (!copper) engine.current?.reveal(inspect ?? id);
  }, [inspect, id, copper]);
  const spec = lesson.scope?.(props);
  const active = settings.scope !== false;
  const details: Record<string, string> = {
    input: String(p.line),
    fuse: String(p.line),
    switch: "100 kHz",
    rectify: String(p.line),
    smooth: params.bulk + " µF · " + params.w + " W",
    flyback: params.n + ":1 · " + (p.line === "120 V" ? 170 : 325) + " V bus",
    regulate: params.vset + " V target",
  };
  const title: Record<string, string> = {
    input: "AC inlet",
    fuse: "Input protection",
    switch: "PWM switch",
    buck: "Buck converter",
    boost: "Boost converter",
    flyback: "Open-loop flyback",
    rectify: "AC input stage",
    smooth: "DC bus",
    regulate: "Feedback test",
  };
  const subtitle = dc
    ? "DC test board"
    : cut
      ? "Fuse open"
      : clamp
        ? "SCR latched"
        : (details[id] ?? (setup.gan ? "GaN" : "Silicon") + " · " + p.khz + " kHz");
  return (
    <div className="ps-stage">
      <div className="ps-bar">
        <div className="ps-board-title">
          <i />
          {title[id] ?? "5 V flyback"}
          <small>{subtitle}</small>
        </div>
        {!failed && !schematic && (
          <div className="ps-views">
            {(Object.keys({ Orbit: 0, Front: 0, Top: 0 }) as Angle[]).map((v) => (
              <button key={v} aria-pressed={view === v} onClick={() => engine.current?.preset(v)}>
                {v}
              </button>
            ))}
          </div>
        )}
        <button className="ps-run" onClick={props.run}>
          {running ? "■ Stop" : "▶ Run"}
        </button>
      </div>
      <div
        className={"ps-board" + (settings.grid ? " ps-grid" : "")}
        data-parts={Object.keys(names).join(" ")}
        ref={host}
      >
        {failed ? (
          dc ? (
            props.fallback()
          ) : null
        ) : (
          <>
            <canvas
              hidden={schematic}
              tabIndex={0}
              aria-label="3D converter board. Drag to orbit, shift-drag to pan, scroll to zoom. Press 0 to reset."
            />
            {!schematic &&
              !copper &&
              settings.labels &&
              ids.map((k) => (
                <button
                  key={k}
                  data-id={k}
                  className={"ps-tag" + (highlight === k ? " selected" : "")}
                  onClick={() => select(k)}
                >
                  {names[k]}
                </button>
              ))}
          </>
        )}
        {schematic && (
          <ChargerDiagram
            setup={setup}
            params={{ ...p, ...params }}
            highlight={highlight}
            select={select}
            labels={settings.labels}
            cut={cut}
            clamp={clamp}
          />
        )}
      </div>
      <div className="ps-tools">
        {!failed && !schematic && (
          <>
            <div className="ps-zoom">
              <button aria-label="Zoom out" onClick={() => engine.current?.magnify(0.85)}>
                −
              </button>
              <button onClick={() => engine.current?.preset("Orbit")}>Fit</button>
              <button aria-label="Zoom in" onClick={() => engine.current?.magnify(1.18)}>
                +
              </button>
            </div>
            <span>
              {running
                ? "Dots show energy flow"
                : copper
                  ? "Top in gold · underside in blue"
                  : "Drag to orbit · Scroll to zoom"}
            </span>
          </>
        )}
        {schematic && <span>Functional schematic · select a component</span>}
        {!failed && !schematic && (
          <button
            className="ps-copper"
            title="Inspect connections · gold top traces, blue underside"
            aria-pressed={copper}
            onClick={() => {
              setCopper(!copper);
              if (!copper) engine.current?.preset("Top");
            }}
          >
            {copper ? "Parts" : "Copper"}
          </button>
        )}
        {!dc && !failed && (
          <button className="ps-map-switch" aria-pressed={map} onClick={() => setMap((v) => !v)}>
            {map ? "3D board" : "Schematic"}
          </button>
        )}
        {(!copper || schematic) && (
          <button aria-pressed={settings.labels} onClick={props.toggleLabels}>
            Labels
          </button>
        )}
        <button aria-pressed={active} onClick={props.toggleScope}>
          Scope
        </button>
      </div>
      <nav className="ps-build" aria-label="Build the charger">
        {dc ? (
          <>
            <span>DC comparison</span>
            <button aria-pressed={id === "buck"} onClick={() => go("buck")}>
              Buck
            </button>
            <button aria-pressed={id === "boost"} onClick={() => go("boost")}>
              Boost
            </button>
            <button className="ps-next" onClick={() => go("meet")}>
              Full supply →
            </button>
          </>
        ) : (
          <>
            <button
              className="ps-back"
              aria-label="Previous build step"
              disabled={index === 0}
              onClick={() => go(buildSteps[index - 1][0])}
            >
              ← <span>Back</span>
            </button>
            <label className="ps-progress">
              <b>
                <em>
                  {index + 1} / {buildSteps.length}
                </em>
                {buildSteps[index][1]} <span>⌄</span>
              </b>
              <span className="ps-track">
                {buildSteps.map(([key], i) => (
                  <i key={key} className={i <= index ? "filled" : ""} />
                ))}
              </span>
              <select aria-label="Build step" value={id} onChange={(e) => go(e.target.value)}>
                {buildSteps.map(([key, t], i) => (
                  <option key={key} value={key}>
                    {i + 1}. {t}
                  </option>
                ))}
              </select>
            </label>
            {index < buildSteps.length - 2 && (
              <button className="ps-review" onClick={() => go("meet")}>
                Full supply
              </button>
            )}
            <button className="ps-next" onClick={() => go(next?.[0] ?? "input")}>
              {next?.[2] ?? "Start over"} →
            </button>
          </>
        )}
      </nav>
      {active && spec && (
        <div
          className={"ps-wave" + (!running || cursor !== undefined ? " still" : "")}
          onPointerLeave={() => setCursor(undefined)}
          onPointerMove={(e) => {
            const r = e.currentTarget.querySelector("svg")?.getBoundingClientRect();
            if (r) setCursor(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)));
          }}
        >
          <Scope
            {...spec}
            lane={spec.traces.length > 3 ? 23 : 29}
            cursor={cursor ?? spec.cursor ?? pos}
            sweep={running && cursor === undefined}
          />
        </div>
      )}
    </div>
  );
}
