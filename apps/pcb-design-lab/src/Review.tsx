import { NameIcon } from "../../circuit-lab/src/NetNames";
import { stack, layerNames, opposite, type Layer } from "./stack";
import { boardThickness } from "./outline";
import { useEffect, useRef, useMemo, useState } from "react";
import { mountBoard, type Viewpoint } from "../../circuit-lab/src/renderBoard";
import { caption, devices } from "../../circuit-lab/src/model";
import { visual, check, type Board, terminal, length, resistance, move, pinLabel, type Link } from "./board";
import { tasks, loop, originalLoop, outputRoute, drop, complete, routeOne, example } from "./routing";
import type { Props, Selection } from "./Editor";
import { Identification, Signal } from "./Navigator";

export function Assembly({ b, g, report, sel, select }: Props) {
  const el = useRef<HTMLDivElement>(null),
    api = useRef<ReturnType<typeof mountBoard>>();
  const [only, solo] = useState(-1);
  const [bare, hide] = useState(false),
    [flat, fallback] = useState(false);
  const board = useMemo(() => visual(b, g, report.missing), [b, g, report]);
  useEffect(() => {
    const instance = (api.current = mountBoard(el.current!, board, (id) => select({ id })));
    fallback(instance.fallback);
    return () => instance.dispose();
  }, [board, select]);
  useEffect(() => {
    api.current?.update({
      id: sel.id ?? "",
      net: sel.net ?? (sel.route === undefined ? -1 : (g.node.get(b.routes[sel.route]?.from) ?? -1)),
      copper: bare,
      isolate: bare && b.layers === 4 ? only : -1,
    });
  }, [sel, b, board, bare, only]);
  return (
    <div className="assembly">
      <div className="toolrow">
        {flat ? (
          "2D copper · WebGL 2 unavailable"
        ) : (
          <>
            <div className="toggle">
              <button aria-pressed={!bare} onClick={() => hide(false)}>
                Assembly
              </button>
              <button aria-pressed={bare} onClick={() => hide(true)}>
                Copper
              </button>
            </div>
            {bare && b.layers === 4 && (
              <select aria-label="Inspect copper layer" value={only} onChange={(e) => solo(+e.target.value)}>
                <option value={-1}>All copper</option>
                {stack(b).map((i) => (
                  <option key={i} value={i}>
                    {layerNames[i]}
                  </option>
                ))}
              </select>
            )}
            {(["Orbit", "Top", "Bottom"] as Viewpoint[]).map((k) => (
              <button key={k} onClick={() => api.current?.view(k)}>
                {k}
              </button>
            ))}
          </>
        )}
      </div>
      <div ref={el} className="webgl" />
      <div className="layers">
        {flat ? "Copper layers viewed from above." : "Drag to orbit · Scroll to zoom · Click a part to inspect"}
      </div>
    </div>
  );
}
export const focusFor = (b: Board): Selection =>
  b.task === tasks[1]
    ? { id: "C2" }
    : b.task === tasks[2]
      ? { route: check(b).issues[0]?.route }
      : b.task === tasks[3]
        ? { route: outputRoute(b) }
        : {};
export function Guide({
  placement,
  b,
  g,
  report,
  select,
  commit,
  show3d,
  editing,
}: { placement: { label: string; run: () => void }; show3d: (x: boolean) => void; editing: boolean } & Props) {
  const index = tasks.indexOf(b.task),
    area = index === 1 ? loop(g)?.area : undefined;
  const loss = drop(b);
  const cross = b.routes.some((r) => r.legs.length > 1 && [r.from, r.to].includes("R1.0"));
  const goal =
    index === 1 ? area !== undefined && area <= 325 : index === 3 ? loss <= 20 : index === 4 ? cross : true;
  const solved = !report.issues.length && !report.missing.length && goal;
  const link = report.missing[0],
    route = outputRoute(b),
    issue = report.issues[0];
  const intro = [
    "Connect the load to VOUT. L1 and C1 already share this net. The yellow line points to the nearest open pair.",
    "Switching redirects current between S1 and D1. Move C2 closer to shrink the shaded loop to 325 mm² or less, then reconnect the pins.",
    "The output touches ground on the blue layer. Select the faulty trace, then change its layer or erase and reroute it.",
    "Keep the L1–C1 drop at or below 20 mV with 2 A. Widen the trace and watch the resistance change.",
    "Start at R1.1. Choose Via, then click the target ring between the load and C1. Finish at C1.1 on the opposite layer.",
    "Arrange the footprints and connect every dashed line. Route signals on either face. Use a via to change sides mid-route.",
  ][index];
  const result = [
    "The load now shares VOUT with C1. Change to 3D and follow the connection on the board.",
    "A smaller switching loop can reduce radiated noise. The shaded area estimates the loop from pad positions. Copper routing also matters.",
    "The two nets are separated. Where copper crosses on opposite faces, the board material insulates them. A via would connect the layers.",
    "A wider trace gives this path more copper cross section. With the same current, its voltage drop and heating decrease.",
    "The new plated hole joins top and bottom copper. Hide one layer at a time to see where each piece ends.",
    "Every required pad is connected and the layout passes the checks below. Inspect both faces in 3D.",
  ][index];
  return (
    <section className={"lesson panel" + (solved ? " success" : "")}>
      <div className="eyebrow">
        {solved ? "✓ Layout complete" : index === 5 ? "Practice" : "Challenge 0" + (index + 1) + " / 05"}
      </div>
      <h2>{b.task}</h2>
      <p>{solved ? result : intro}</p>
      {area !== undefined && (
        <div className="area-meter">
          <strong>{area} mm² · target ≤325</strong>
          <div>
            <i style={{ width: Math.min(area / originalLoop.area, 1) * 100 + "%" }} />
            <b style={{ left: (325 / originalLoop.area) * 100 + "%" }} />
          </div>
          <small>
            {area === originalLoop.area
              ? "Original placement"
              : Math.round(100 * Math.abs(1 - area / originalLoop.area)) +
                "% " +
                (area < originalLoop.area ? "smaller" : "larger") +
                " than " +
                originalLoop.area +
                " mm²"}
          </small>
          <button
            onClick={placement.run}
            title="Move the input capacitor and auto-route open nets. Undo restores your layout."
          >
            {placement.label} & reroute
          </button>
        </div>
      )}
      {index === 4 && !solved && !cross && report.missing.length === 0 && (
        <p>Erase the VOUT trace at R1.1 and include a via on the new route.</p>
      )}
      {index === 3 && <strong>{isFinite(loss) ? loss.toFixed(1) + " mV" : "Open path"} · target ≤20</strong>}
      {!solved && issue && (
        <button
          className="cta"
          onClick={() => {
            show3d(false);
            select({ route: issue.route, id: issue.part });
          }}
        >
          Locate issue →
        </button>
      )}
      {!solved && !issue && index === 3 && !goal && route < 0 && (
        <p>Make a direct connection from L1.2 to C1.1 to measure its drop.</p>
      )}
      {!solved && !issue && index === 3 && !goal && route >= 0 && (
        <button
          className="cta"
          onClick={() => {
            show3d(false);
            select({ route });
          }}
        >
          Select output trace
        </button>
      )}
      {!solved && !issue && index === 1 && !goal && (
        <button
          className="cta"
          onClick={() => {
            show3d(false);
            select({ id: "C2" });
          }}
        >
          Locate C2
        </button>
      )}
      {!solved && !issue && goal && link && index !== 4 && (
        <>
          <button
            className="pairHint"
            onClick={() => {
              select({ net: link.net });
              show3d(false);
            }}
          >
            {terminal(link.from.key, g)} → {terminal(link.to.key, g)}　·　{g.names[link.net]}
          </button>
          <p>Click one pad, then the other. Click empty space along the way to add a bend.</p>
        </>
      )}
      {solved && (
        <>
          <button className="cta" onClick={() => show3d(editing)}>
            {editing ? "Inspect in 3D" : "Return to layout"} →
          </button>
          {index < 4 && (
            <button
              onClick={() => {
                const next = example(tasks[index + 1]);
                commit(next, focusFor(next));
                show3d(false);
              }}
            >
              Next challenge →
            </button>
          )}
        </>
      )}
    </section>
  );
}

export function Nets({ b, g, report, select, sel, nameNets }: Props) {
  const active = sel.net ?? (sel.route !== undefined ? g.node.get(b.routes[sel.route]?.from) : undefined);
  return (
    <section className="panel">
      <div className="between">
        <h2>Nets</h2>
        <span className="tag">{g.nets.length}</span>
      </div>
      <button className="list-names" onClick={() => nameNets()}>
        <NameIcon />
        Net names
      </button>
      <p>Select a net to highlight its pads and copper.</p>
      <div className="netlist">
        {g.nets.map((net, i) => {
          const n = report.missing.filter((m) => m.net === i).length;
          return (
            <button key={i} aria-pressed={i === active} onClick={() => select(i === active ? {} : { net: i })}>
              <i className={n ? "open" : ""} />
              <b>{g.names[i]}</b>
              <span>{n ? n + " open" : net.length === 1 ? "1 pad" : net.length + " pads"}</span>
            </button>
          );
        })}
      </div>
      <div className="key">
        <span>
          <i className="complete" />
          Connected
        </span>
        <span>
          <i className="open" />
          Open
        </span>
      </div>
    </section>
  );
}

export function Inspect({
  b,
  g,
  sel,
  select,
  commit,
  report,
  hint,
  editing,
  configureConnector,
  nameNets,
  outline,
  back,
  result,
  locate,
  position,
  plot,
}: Props & {
  editing: boolean;
  configureConnector: (id: string) => void;
  outline: () => void;
  locate?: (id: string) => void;
}) {
  const i = sel.route ?? -1,
    r = b.routes[i],
    s = g.sites.find((s) => s.p.id === sel.id),
    p = s?.p,
    n = sel.net;
  const [current, amp] = useState(2);
  const idx = b.design.parts.findIndex((o) => o.id === p?.id),
    where = b.positions[idx];
  const update = (data: Partial<typeof r>) =>
    commit({ ...b, routes: b.routes.map((t) => (t === r ? { ...t, ...data } : t)) }, sel);
  const res = r ? resistance(length(r), r.width, b.foil) : 0;
  const inspectNet = (pin: string) => (
    <>
      <button className="rename-signal" onClick={() => nameNets(pin)}>
        <NameIcon />
        Rename net
      </button>
      <Signal r={result} pin={pin} />
      {plot && (
        <button
          className="probe-scope"
          onClick={() => plot(pin)}
          title="Measure this net relative to the schematic reference on Circuit Lab channel B"
        >
          <svg viewBox="0 0 22 18" width="18" height="15" stroke="currentColor" strokeWidth="1.7" fill="none">
            <path d="M1 9h5l3-7 4 14 3-7h5" strokeLinejoin="round" />
          </svg>
          Plot voltage on B
        </button>
      )}
    </>
  );
  return (
    <section className="panel inspect">
      <div className="between">
        <h2>{r ? "Trace" : p ? "Component" : n !== undefined ? "Net details" : "Board setup"}</h2>
        {(p || r || n !== undefined) && (
          <button aria-label="Board setup" title="Board setup" onClick={() => select({})}>
            ×
          </button>
        )}
      </div>
      {r ? (
        <>
          <div className="readout">
            {g.names[g.node.get(r.from)!]}　{terminal(r.from, g)} → {terminal(r.to, g)}
          </div>
          {back && (
            <button className="pcb-link" onClick={() => back(undefined, r.from.split(":")[0])}>
              Show net on schematic →
            </button>
          )}
          {inspectNet(r.from.split(":")[0])}
          <div className="between">
            <span>{length(r).toFixed(2)} mm</span>
            <span>
              {r.legs.length - 1} {r.legs.length === 2 ? "via" : "vias"}
            </span>
          </div>
          <label className="between">
            Width <b>{r.width.toFixed(2)} mm</b>
            <input
              aria-label="Trace width"
              type="range"
              min=".15"
              step=".05"
              max="3"
              value={r.width}
              onChange={(e) => update({ width: +e.target.value })}
            />
          </label>
          <label className="between">
            Test current <b>{current.toFixed(1)} A</b>
            <input
              aria-label="Test current"
              type="range"
              min=".1"
              step=".1"
              max="5"
              value={current}
              onChange={(e) => amp(+e.target.value)}
            />
          </label>
          <div className="meter">
            <span>
              Resistance<b>{(res * 1e3).toFixed(2)} mΩ</b>
            </span>
            <span>
              Drop<b>{(current * res * 1e3).toFixed(2)} mV</b>
            </span>
            <span>
              DC loss<b>{(current ** 2 * res * 1e3).toFixed(2)} mW</b>
            </span>
          </div>
          {b.layers === 4 &&
            r.legs.map((leg, i) => (
              <label key={i} className="leg-level">
                {" "}
                {r.legs.length === 1 ? "Trace layer" : "Segment " + (i + 1)}
                <select
                  aria-label={"Trace layer " + (i + 1)}
                  value={leg.layer}
                  onChange={(e) =>
                    update({
                      legs: r.legs.map((l, j) => (j === i ? { ...l, layer: +e.target.value as Layer } : l)),
                    })
                  }
                >
                  {stack(b).map((l) => (
                    <option
                      key={l}
                      value={l}
                      disabled={
                        l === r.legs[i - 1]?.layer ||
                        l === r.legs[i + 1]?.layer ||
                        (l !== 0 &&
                          ((i === 0 && g.byKey.get(r.from)?.drill === 0) ||
                            (i === r.legs.length - 1 && g.byKey.get(r.to)?.drill === 0)))
                      }
                    >
                      {layerNames[l]}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          <p>At 20 °C with {b.foil} µm copper. Excludes via barrels, contacts and parallel paths.</p>
          <div className="inline">
            <button
              disabled={g.byKey.get(r.from)?.drill === 0 || g.byKey.get(r.to)?.drill === 0}
              title={
                g.byKey.get(r.from)?.drill === 0 || g.byKey.get(r.to)?.drill === 0
                  ? "Surface pads require top copper. Use a via to continue on the bottom."
                  : "Move this trace to the opposite face"
              }
              onClick={() => update({ legs: r.legs.map((l) => ({ ...l, layer: opposite(l.layer) })) })}
            >
              Swap layer
            </button>
            <button
              className="danger"
              onClick={() => commit({ ...b, routes: b.routes.filter((q) => q !== r) }, {})}
            >
              Erase trace
            </button>
          </div>
        </>
      ) : p && s ? (
        <>
          <div className="readout">
            {p.id} · {devices[p.k][0]}
          </div>
          <div className="between">
            <b>{caption(p)}</b>
            <span>
              {s.x}, {s.y} mm
            </span>
          </div>
          <Identification site={s} back={back} locate={locate ? () => locate(p.id) : undefined} />
          {p.k === "connector" && (
            <button className="cta" onClick={() => configureConnector(p.id)}>
              Configure pins →
            </button>
          )}
          {s.fit && editing && (
            <div className="pos-fields">
              {(["x", "y"] as const).map((axis) => (
                <label key={axis}>
                  {axis.toUpperCase()}
                  <input
                    key={p.id + where[axis]}
                    aria-label={p.id + " " + axis.toUpperCase() + " position (mm)"}
                    defaultValue={where[axis]}
                    type="number"
                    step=".1"
                    min="0"
                    max={axis === "x" ? b.width : b.height}
                    disabled={!!where.locked}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") e.currentTarget.blur();
                    }}
                    onBlur={(e) => {
                      const n = e.currentTarget.valueAsNumber;
                      if (Number.isFinite(n)) position(move(b, p.id, { ...where, [axis]: n }, 0.01), p.id);
                      e.currentTarget.value = String(where[axis]);
                    }}
                  />
                </label>
              ))}
              <button
                title="Rotate 90° (R)"
                disabled={!!where.locked}
                aria-label="Rotate 90°"
                onClick={() => position(move(b, p.id, { ...where, rot: (where.rot + 1) % 4 }, 0.01), p.id)}
              >
                ↻ {where.rot * 90}°
              </button>
              <button
                aria-label={where.locked ? "Unlock placement" : "Lock placement"}
                title={where.locked ? "Unlock placement" : "Lock placement"}
                aria-pressed={!!where.locked}
                onClick={() =>
                  commit(
                    {
                      ...b,
                      positions: b.positions.map((q, i) =>
                        i === idx
                          ? where.locked
                            ? { x: q.x, y: q.y, rot: q.rot }
                            : { ...q, locked: true }
                          : q,
                      ),
                    },
                    sel,
                  )
                }
              >
                <svg
                  width="15"
                  height="16"
                  viewBox="0 0 16 17"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                >
                  <rect x="2.5" y="7" width="11" height="8.4" rx="2" />
                  <path
                    d={where.locked ? "M5 7V4a3 3 0 0 1 6 0v3M8 10.2v1.8" : "M5 7V4a3 3 0 0 1 6 0M8 10.2v1.8"}
                  />
                </svg>
              </button>
            </div>
          )}
          {s.fit && p.k !== "connector" && <Signal r={result} part={p} />}
          {s.fit && <b className="pin-label">Physical pads</b>}
          {s.pads.map((q) => (
            <button className="padLink" key={q.key} onClick={() => select({ net: q.net })}>
              {q.number ? (
                <>
                  <b>{q.number}</b>
                  <span>{q.function}</span>
                  <em>{g.names[q.net]}</em>
                </>
              ) : (
                pinLabel(q.key, b.design) + " → " + g.names[q.net]
              )}
            </button>
          ))}
          {s.spares?.map((q) => (
            <span className="spare-pin" key={q.key}>
              Pad {q.number} · {q.function} · Unused
            </span>
          ))}
          {editing && !s.fit && (
            <>
              <button
                onClick={() => commit(move(b, p.id, { x: s.x, y: s.y, rot: (p.rot + 1) % 4 }), { id: p.id })}
              >
                ↻ Rotate 90°
              </button>
              <p>
                Moving or rotating a part removes its attached traces. The dashed lines keep track of the
                original connections.
              </p>
            </>
          )}
        </>
      ) : n !== undefined && g.nets[n] ? (
        <>
          <div className="readout">
            {g.names[n]} · {g.nets[n].length} pads
          </div>
          {back && (
            <button className="pcb-link" onClick={() => back(undefined, g.nets[n][0])}>
              Show net on schematic →
            </button>
          )}
          {inspectNet(g.nets[n][0])}
          <div className="inline">
            {g.nets[n].map((k) => (
              <button key={k} onClick={() => select({ id: k.split(".")[0] })}>
                {terminal(k, g)}
              </button>
            ))}
          </div>
          {b.routes.map(
            (t, j) =>
              g.node.get(t.from) === n && (
                <button key={j} onClick={() => select({ route: j })}>
                  {terminal(t.from, g)} → {terminal(t.to, g)} · {length(t).toFixed(1)} mm
                </button>
              ),
          )}
          <button
            disabled={!report.missing.some((m) => m.net === n)}
            onClick={() => {
              const next = complete(b, 0.8, n);
              if (next === b) hint("No clear route found. Move the parts or try a via.");
              else commit(next, sel);
            }}
          >
            Route this net
          </button>
        </>
      ) : (
        <>
          <div className="between size">
            <strong>
              {b.width} × {b.height} mm
            </strong>
            <span>
              {b.layers ?? 2} layers · {boardThickness(b)} mm
            </span>
          </div>
          <label className="between">
            Copper{" "}
            <select
              aria-label="Copper thickness"
              value={b.foil}
              onChange={(e) => commit({ ...b, foil: +e.target.value }, {})}
            >
              {[18, 35, 70].map((v) => (
                <option key={v} value={v}>
                  {v} µm
                </option>
              ))}
            </select>
          </label>
          <label className="between">
            Clearance <b>{b.gap.toFixed(2)} mm</b>
            <input
              type="range"
              aria-label="Clearance"
              min=".1"
              max="2"
              step=".05"
              value={b.gap}
              onChange={(e) => commit({ ...b, gap: +e.target.value }, {})}
            />
          </label>
          <button onClick={outline}>Edit shape &amp; size →</button>
          <p>Choose a trace to measure voltage drop or a part to inspect its pins.</p>
        </>
      )}
    </section>
  );
}
export function Checks({ b, g, report, select, commit, hint }: Props) {
  function solve(link: Link) {
    const r = routeOne(b, g, link, 0.8);
    if (r) commit({ ...b, routes: [...b.routes, r] }, { route: b.routes.length });
    else hint("No clear path. Try a manual route or move a part.");
  }
  return (
    <section className="panel checks">
      <div className="between">
        <h2>Design checks</h2>
        <span className={"tag" + (report.issues.length ? " red" : "")}>{report.issues.length} issues</span>
      </div>
      {report.issues.map((v, i) => (
        <button className="problem" key={i} onClick={() => select({ id: v.part, route: v.route })}>
          <b>{v.title}</b>
          <span>{v.detail}</span>
        </button>
      ))}
      {!report.issues.length && <p className="ok">✓ Spacing, board edges and package fit pass.</p>}
      {report.missing.map((m, i) => (
        <div className="between linkRow" key={i}>
          <button onClick={() => select({ net: m.net })}>
            {terminal(m.from.key, g)} → {terminal(m.to.key, g)}
          </button>
          <button onClick={() => solve(m)}>Route</button>
        </div>
      ))}
      {!report.missing.length && <p className="ok">✓ All required pads connected.</p>}
      {g.nets.some((n) => n.length === 1) && (
        <p className="fine">
          Single pads with no required connection ·{" "}
          {g.nets
            .filter((n) => n.length === 1)
            .map((n) => terminal(n[0], g))
            .join(", ")}
        </p>
      )}
      <p className="fine">Teaching checks only. Packages and dimensions are illustrative.</p>
    </section>
  );
}
