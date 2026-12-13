import { inSuite } from "@primer/kit";
import { encodeShare } from "./projects";
import { useMemo, useState, useRef, useEffect } from "react";
import { layout } from "./pcb";
import { mountBoard, type Viewpoint } from "./renderBoard";
import { Panel, Stats, Pick, fmt, partOptions, csv, type ToolProps } from "./Instruments";
import { devices, caption, pinNames } from "./model";
import { temperatures, tolerance } from "./studies";

export function Board({ d, r, select, selected, ambient, seconds, go, showHeat }: ToolProps & { showHeat: boolean }) {
  const el = useRef<HTMLDivElement>(null),
    viewer = useRef<ReturnType<typeof mountBoard>>();
  const board = useMemo(() => layout(d), [d]);
  const [fallback, flat] = useState(false),
    [mode, show] = useState(showHeat ? "Heat" : "Assembly"),
    [net, trace] = useState(-1);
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
              temps.map((t) => [t.id, Math.min(1, Math.max(0, (t.now - ambient) / Math.max(0.01, t.limit - ambient)))]),
            )
          : undefined,
      copper: mode === "Copper",
    });
  }, [p.id, net, mode, temps, ambient, board]);
  return (
    <Panel
      title="Board preview"
      description="Generated from the schematic with generic through-hole packages. Sources appear as connectors."
      rail={
        <>
          {inSuite && (
            <button className="run" onClick={() => location.assign("../pcb-design-lab/index.html" + encodeShare(d))}>
              Open in PCB Design Lab →
            </button>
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
              Pin {pinNames(p.k)[i]}　→　{pad.net ? "Net " + pad.net : "Reference"}
            </button>
          ))}
          {net >= 0 && (
            <>
              <p>
                {board.nets[net]
                  .map((k) => {
                    const [id, i] = k.split(".");
                    return id + "." + pinNames(d.parts.find((p) => p.id === id)!.k)[+i];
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
          <button
            onClick={() =>
              csv("parts", [
                ["reference", "type", "value", "unit", "tolerance_pct", "pins"],
                ...d.parts.map((p) => [
                  p.id,
                  devices[p.k][0],
                  p.v,
                  devices[p.k][2],
                  tolerance(p),
                  pinNames(p.k).length,
                ]),
              ])
            }
          >
            Download BOM
          </button>
          <p>
            Concept layout only. Traces join at plated pads. Footprints, spacing and current capacity are illustrative.
            No fabrication checks.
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
          ["Routed links", board.tracks.length],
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
