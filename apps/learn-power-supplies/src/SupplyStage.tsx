import { useEffect, useRef, useState } from "react";
import { label, Scope, type Lesson, type PrimerStageProps } from "@primer/kit";
import { ChargerDiagram } from "./ChargerDiagram";
import { createViewer, type Angle } from "./viewer";
import { sweep } from "./charger";
import { crowbar, fusePulse } from "./tradeoffs";
import type { Setup } from "./board3d";

const blocks: Record<string, string> = {
  meet: "Supply",
  fuse: "Fuse",
  snubber: "Snubber",
  pi: "π filter",
  "y-cap": "Y cap",
  scr: "Thyristor",
  frequency: "PWM",
  gan: "GaN",
};
const tags: Record<string, string> = {
  inlet: "AC in",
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
const isDC = (id: string) => id === "buck" || id === "boost";
export function stageLabels(lesson: Lesson) {
  return Object.values(isDC(lesson.id) ? dcTags : tags).map((name) => label([0, 0, 0], name));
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
    names = dc ? dcTags : tags;
  const setup: Setup = {
    bulk: id === "smooth" ? +params.c : 22,
    turns: id === "flyback" ? +params.n : 16,
    dc: dc ? id : "",
    fuse: p.protection === "Fitted",
    snubber: +p.cap > 0,
    pi: p.filter === "C–L–C",
    cy: +p.cy > 0,
    scr: p.scr === "Fitted",
    gan: p.device === "GaN",
    half: params.mode === "half-wave",
    loop: params.loop !== "open" && id !== "flyback",
  };
  const fitted: Record<string, boolean> = {
    fuse: setup.fuse,
    snubber: setup.snubber,
    pi: setup.pi,
    "y-cap": setup.cy,
    scr: setup.scr,
    gan: setup.gan,
  };
  const setupKey = JSON.stringify(setup);
  const [inspect, setInspect] = useState<string>();
  useEffect(() => {
    setInspect(Object.keys(names).find((k) => names[k] === focus?.text));
  }, [focus, names]);
  const highlight = inspect ?? (dc ? "inductor" : id === "meet" ? "" : id);
  const defaults =
    highlight === "y-cap" || highlight === "snubber"
      ? ["fuse", "smooth", "pi", "out"]
      : dc
        ? ["inlet", "switch", "inductor", "load"]
        : ["fuse", "smooth", "flyback", "pi", "out"];
  const ids = [...new Set([highlight, ...defaults].filter(Boolean))];
  const [failed, setFailed] = useState(false),
    [view, setView] = useState<Angle | null>("Orbit"),
    [cursor, setCursor] = useState<number>();
  const [map, setMap] = useState(false);
  const schematic = !dc && (map || failed);
  const host = useRef<HTMLDivElement>(null),
    engine = useRef<ReturnType<typeof createViewer>>();
  function select(part: string) {
    const actions: Record<string, string> = dc
      ? { inlet: "vin", smooth: "vin", switch: "d", inductor: "l", diode: "d", capacitor: "r", out: "r", load: "r" }
      : { rectify: "mode", smooth: "c", flyback: "n", regulate: "loop", gan: "device" };
    if (dc || part === id) {
      if (actions[part]) props.cycle(actions[part]);
      setInspect(part);
    } else go(({ inlet: "rectify", diode: "snubber", out: "scr" } as Record<string, string>)[part] ?? part);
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
  }, [id, highlight, settings.labels, schematic, focus, cut, clamp, running]);
  useEffect(() => {
    setInspect(undefined);
    setCursor(undefined);
  }, [id]);
  useEffect(() => {
    engine.current?.reveal(inspect ?? id);
  }, [inspect, id]);
  const spec = lesson.scope?.(props);
  const active = settings.scope !== false;
  const details: Record<string, string> = {
    rectify: String(params.mains),
    smooth: params.c + " µF · " + params.w + " W",
    flyback: params.n + ":1 · " + params.vin + " V bus",
    regulate: params.vset + " V target",
  };
  const title: Record<string, string> = {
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
        : (details[id] ?? p.device + " · " + p.khz + " kHz");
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
      <div className={"ps-board" + (settings.grid ? " ps-grid" : "")} ref={host}>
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
              settings.labels &&
              ids.map((k) => (
                <button
                  key={k}
                  data-id={k}
                  className={"ps-tag" + (highlight === k ? " selected" : "")}
                  onClick={() => select(k)}
                >
                  {names[k]}
                  {fitted[k] === false && k !== "gan" ? " · off" : ""}
                </button>
              ))}
          </>
        )}
        {schematic && (
          <ChargerDiagram
            setup={setup}
            params={{
              ...p,
              ...params,
              line: id === "rectify" ? String(params.mains).slice(0, 5) : id === "smooth" ? "230 V" : p.line,
            }}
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
            <span>{running ? "Dots show energy flow" : "Drag to orbit · Shift + drag to pan"}</span>
          </>
        )}
        {schematic && <span>Functional schematic · select a component</span>}
        {!dc && !failed && (
          <button className="ps-map-switch" aria-pressed={map} onClick={() => setMap((v) => !v)}>
            {map ? "3D board" : "Schematic"}
          </button>
        )}
        <button aria-pressed={settings.labels} onClick={props.toggleLabels}>
          Labels
        </button>
        <button aria-pressed={active} onClick={props.toggleScope}>
          Scope
        </button>
      </div>
      <nav className="ps-blocks" aria-label="Explore this charger">
        {Object.entries(blocks).map(([k, t]) => (
          <button
            key={k}
            onClick={() => go(k)}
            aria-pressed={id === k}
            title={fitted[k] === undefined ? t : t + (fitted[k] ? " fitted" : " off")}
          >
            {fitted[k] !== undefined && <i className={fitted[k] ? "fitted" : ""} />}
            {t}
          </button>
        ))}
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
