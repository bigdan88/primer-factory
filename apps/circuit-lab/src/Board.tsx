import { useMemo, useState, useRef, useEffect } from "react";
import { base, type Board as Layout } from "../../pcb-design-lab/src/board";
import { layout } from "./pcb";
import { propose } from "../../pcb-design-lab/src/changes";
import { complete } from "../../pcb-design-lab/src/routing";
import { download, partsList } from "../../pcb-design-lab/src/files";
import { mountBoard, type Viewpoint } from "./renderBoard";
import { Panel, Stats, Pick, fmt, partOptions, type ToolProps } from "./Instruments";
import { devices, caption, terminalNames } from "./model";
import { temperatures } from "./studies";
import { network, netName } from "./network";

export function Board({
  d,
  r,
  select,
  selected,
  ambient,
  seconds,
  go,
  showHeat,
  actual,
  pending,
  start,
}: ToolProps & { showHeat: boolean; actual?: Layout; pending: boolean; start: () => void }) {
  const el = useRef<HTMLDivElement>(null),
    viewer = useRef<ReturnType<typeof mountBoard>>();
  const source = useMemo(() => {
    if (!actual) return complete(base(d));
    if (!pending) return { ...actual, design: d };
    try {
      return propose(actual, d).next;
    } catch {
      return base(d);
    }
  }, [d, actual, pending]);
  const board = useMemo(() => layout(d, source), [source, d]);
  const [fallback, flat] = useState(false),
    [mode, show] = useState(showHeat ? "Heat" : "Assembly"),
    [net, trace] = useState(-1);
  const labels = useMemo(() => network(d).labels, [d]);
  const site = board.sites.find((s) => s.p.id === selected) ?? board.sites[0],
    p = site.p;
  const temps = useMemo(() => temperatures(d, r, ambient, seconds), [d, r, ambient, seconds]),
    current = temps.find((t) => t.id === p.id);
  useEffect(() => {
    const instance = (viewer.current = mountBoard(el.current!, board, select));
    flat(instance.fallback);
    return () => instance.dispose();
  }, [board, select]);
  useEffect(() => {
    viewer.current?.update({
      id: p.id,
      net,
      heat:
        mode === "Heat"
          ? new Map(
              temps.map((t) => [
                t.id,
                Math.min(1, Math.max(0, (t.now - ambient) / Math.max(0.01, t.limit - ambient))),
              ]),
            )
          : undefined,
      copper: mode === "Copper",
    });
  }, [p.id, net, mode, temps, ambient, board]);
  return (
    <Panel
      title={actual ? "PCB Design Lab" : "Board preview"}
      description={
        pending
          ? "Preview of your pending schematic changes. Review before applying."
          : actual
            ? "Your saved placement, copper and vias."
            : "Preview with suggested routing. Design PCB starts with these parts and open connections."
      }
      rail={
        <>
          <button className="run" onClick={start}>
            {pending ? "Update PCB" : actual ? "Open PCB" : "Design PCB"} →
          </button>
          {site.fit && (
            <p>
              {site.fit.reference?.id ?? site.fit.status} · {site.fit.pattern.code} · {site.fit.mount}
            </p>
          )}
          <Pick label="Locate part" value={p.id} options={partOptions(d)} set={select} />
          <div className="rack">
            <b>{caption(p)}</b>
            <b>{current ? fmt(current.now) + " °C" : ""}</b>
          </div>
          {site.pads.map((pad, i) => (
            <button
              key={i}
              aria-pressed={net === pad.net}
              onClick={() => {
                trace(net === pad.net ? -1 : pad.net);
                show("Copper");
              }}
            >
              Pad {pad.number ?? i + 1} · {pad.function ?? terminalNames(p)[i]}　→　{netName(labels, pad.net)}
            </button>
          ))}
          {net >= 0 && board.nets[net] && (
            <>
              <p>
                {board.nets[net]
                  .map((k) => {
                    const [id, i] = k.split(".");
                    return id + "." + terminalNames(d.parts.find((p) => p.id === id)!)[+i.split(":")[0]];
                  })
                  .join("　•　")}
              </p>
              <button onClick={() => trace(-1)}>Clear highlight</button>
            </>
          )}
          <button
            onClick={() => {
              select(p.id);
              go("Schematic");
            }}
          >
            Edit on schematic →
          </button>
          <button onClick={() => download(partsList(source), "board-parts.csv", "text/csv")}>
            Download BOM
          </button>
          <p>
            Teaching footprints. Plated holes connect both faces. Surface pads connect only to top copper. No
            fabrication checks.
          </p>
          {!!board.missed.length && (
            <p className="warn">
              Unrouted in red · {board.missed.map((m) => m.from.key + " → " + m.to.key).join(", ")}
            </p>
          )}
        </>
      }
    >
      <Stats
        items={[
          ["Components", board.sites.length],
          ["Nets", board.nets.length],
          ["Traces", source.routes.length],
          ["Unrouted", board.missed.length],
        ]}
      />
      <div className="screen viewer">
        {!fallback && (
          <div className="rack">
            <div className="row">
              {["Assembly", "Copper", "Heat"].map((k) => (
                <button key={k} aria-pressed={mode === k} onClick={() => show(k)}>
                  {k}
                </button>
              ))}
            </div>
            <div className="row">
              {(["Orbit", "Top", "Bottom"] as Viewpoint[]).map((k) => (
                <button key={k} onClick={() => viewer.current?.view(k)}>
                  {k}
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="board-canvas" ref={el} />
        <div className="rack">
          <span>
            {fallback
              ? "2D routing · WebGL 2 unavailable"
              : mode === "Copper"
                ? "Solid · near layer　 /　 Dashed · far layer"
                : mode === "Heat"
                  ? temps.length
                    ? "Orange shows rise toward package limit at " + seconds + " s"
                    : "Temperature unavailable"
                  : "Drag to orbit　 /　 Scroll to zoom　 /　 Select a part"}
          </span>
          <b>
            {p.id} · {devices[p.k][0]}
          </b>
        </div>
      </div>
    </Panel>
  );
}
