import { NameIcon } from "../../circuit-lab/src/NetNames";
import { useMemo, useRef, useState, type RefObject } from "react";
import { caption, devices, pins, type Point, type Part } from "../../circuit-lab/src/model";
import { connectorBox, families, spec } from "../../circuit-lab/src/connectors";
import { SymbolBody } from "../../circuit-lab/src/Symbols";
import { obstacle, route } from "../../circuit-lab/src/routing";
import type { Result } from "../../circuit-lab/src/solver";
import { precision } from "../../circuit-lab/src/modelReport";
import type { Site } from "../../circuit-lab/src/lands";
import type { Props } from "./Editor";
import { download, netList, partsList } from "./files";

export type CrossProbe = (id?: string, pin?: string, edit?: boolean, keepView?: boolean) => void;
const partLabel = (s: Site) =>
  s.p.k === "connector"
    ? families[spec(s.p).type].name
    : (s.fit?.reference?.id ??
      (s.p.advanced?.enabled ? s.p.advanced.nickname : undefined) ??
      devices[s.p.k][0]);
function status(s: Site) {
  const state = s.fit?.status ?? "Generic";
  return (
    <span className="fit-state" data-state={state}>
      {state}
    </span>
  );
}

function CircuitMap({ b, g, sel, select }: Props) {
  const d = b.design;
  const { box, paths, terms } = useMemo(() => {
    const limits = [...d.parts, ...d.parts.filter((p) => p.k === "connector").flatMap(pins)];
    const left = Math.min(...limits.map((p) => p.x)) - 100,
      top = Math.min(...limits.map((p) => p.y)) - 104;
    const width = Math.max(...limits.map((p) => p.x)) + 100 - left,
      height = Math.max(...limits.map((p) => p.y)) + 120 - top;
    const boxes = d.parts.map(obstacle),
      used: [Point, Point][] = [];
    const terms = d.parts.flatMap(pins);
    const lookup = new Map(terms.map((t) => [t.key, t]));
    const paths = d.wires.map(([a, z]) => route(lookup.get(a)!, lookup.get(z)!, boxes, used));
    return { box: [left, top, width, height], paths, terms };
  }, [d]);
  const active =
    sel.route !== undefined && b.routes[sel.route] ? g.node.get(b.routes[sel.route].from) : sel.net;
  const selection = sel.id ? g.sites.find((s) => s.p.id === sel.id) : undefined;
  const hot = (n: number) => active === n || selection?.pads.some((t) => t.net === n);
  return (
    <svg className="trace-map" viewBox={box.join(" ")} role="group" aria-label="Interactive source schematic">
      {d.wires.map(([k], i) => {
        const n = g.node.get(k)!;
        return (
          <g
            key={i}
            className="map-target"
            role="button"
            tabIndex={0}
            aria-label={"Locate net " + g.names[n]}
            fill="none"
            onClick={() => select({ net: n })}
            onKeyDown={(e) => {
              if (e.key === "Enter") select({ net: n });
            }}
          >
            <title>{g.names[n]} · Show routed copper</title>
            <path stroke="transparent" strokeWidth="22" d={paths[i]} />
            <path
              d={paths[i]}
              strokeLinecap="round"
              strokeLinejoin="round"
              stroke={hot(n) ? "#ed9555" : "var(--good)"}
              strokeWidth={hot(n) ? 6 : 3.8}
            />
          </g>
        );
      })}
      {d.parts.map((p) => {
        const on =
          sel.id === p.id ||
          (active !== undefined &&
            terms.some((t) => t.key.startsWith(p.id + ".") && g.node.get(t.key) === active));
        const choose = () => select({ id: p.id });
        return (
          <g
            className="map-target"
            role="button"
            tabIndex={0}
            key={p.id}
            aria-label={"Locate " + p.id + " on PCB"}
            onClick={choose}
            onKeyDown={(e) => {
              if (e.key === "Enter") choose();
            }}
            transform={"translate(" + p.x + " " + p.y + ")"}
          >
            <title>{p.id + " · " + caption(p)}</title>
            <rect
              x="-54"
              y="-53"
              width="108"
              height="106"
              rx="20"
              fill={on ? "#f9b35736" : "transparent"}
              stroke={on ? "#e48c42" : "none"}
              strokeWidth="4"
            />
            <g transform={"rotate(" + p.rot * 90 + ")"}>
              <SymbolBody p={p} lit={false} />
            </g>
            <text
              x="0"
              y={p.k === "connector" ? connectorBox(p).y + 38 : 90}
              fontSize="31"
              textAnchor="middle"
              fontWeight="800"
              stroke="var(--card)"
              paintOrder="stroke"
              strokeWidth="10"
              fill="var(--ink)"
            >
              {p.id}
            </text>
          </g>
        );
      })}
      {terms.map((t) => (
        <circle
          key={t.key}
          r={hot(g.node.get(t.key)!) ? 7 : 5}
          cx={t.x}
          cy={t.y}
          fill={hot(g.node.get(t.key)!) ? "#fa9956" : "var(--good)"}
          pointerEvents="none"
        />
      ))}
    </svg>
  );
}

export function LayoutNavigator({
  locate,
  undo,
  openBill,
  ...props
}: Props & {
  locate: (id: string) => void;
  undo?: () => void;
  openBill: () => void;
}) {
  const { b, g, report, select, sel } = props;
  const [tab, view] = useState("Parts"),
    [filter, search] = useState("");
  const large = useRef<HTMLDialogElement>(null);
  const matches = (s: string) => s.toLowerCase().includes(filter.trim().toLowerCase());
  const items = g.sites.filter((s) =>
    matches([s.p.id, partLabel(s), s.fit?.pattern.code, devices[s.p.k][0], caption(s.p)].join(" ")),
  );
  const nets = g.nets
    .map((keys, i) => ({ i, keys, open: report.missing.filter((m) => m.net === i).length }))
    .filter((n) => matches(g.names[n.i] + " " + n.keys.join(" ")));
  const active =
    sel.route !== undefined && b.routes[sel.route] ? g.node.get(b.routes[sel.route].from) : sel.net;
  return (
    <>
      {undo && (
        <section className="panel applied">
          <strong>✓ PCB updated</strong>
          <button onClick={undo}>Undo update</button>
        </section>
      )}
      <section className="panel link-source">
        <div className="between">
          <h2>Schematic</h2>
          <button
            className="expand-map"
            aria-label="Expand schematic"
            onClick={() => large.current?.showModal()}
          >
            <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.6">
              <path d="M1 6V1h5m4 0h5v5m0 4v5h-5m-4 0H1v-5" />
            </svg>
          </button>
        </div>
        <CircuitMap {...props} />
        <p>Select a symbol or wire to find it on the board.</p>
        <dialog ref={large} aria-label="Schematic navigator" className="large-map">
          <div className="between">
            <h2>{b.design.name}</h2>
            <button onClick={() => large.current?.close()}>Close</button>
          </div>
          <CircuitMap
            {...props}
            select={(s) => {
              select(s);
              large.current?.close();
            }}
          />
          <p>Select any part or net to locate it in the layout.</p>
        </dialog>
      </section>
      <section className="panel board-navigator">
        <div className="toggle">
          {["Parts", "Nets"].map((t, i) => (
            <button
              key={t}
              aria-pressed={tab === t}
              onClick={() => {
                view(t);
                search("");
              }}
            >
              {t} <span>{i ? g.nets.length : g.sites.length}</span>
            </button>
          ))}
        </div>
        <label className="find-part">
          <svg viewBox="0 0 18 18" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.6">
            <circle cx="7" cy="7" r="5" />
            <path d="m11 11 5 5" />
          </svg>
          <input
            type="search"
            placeholder={tab === "Parts" ? "Reference, MPN or package" : "Net or pin"}
            value={filter}
            aria-label="Find parts or nets"
            onChange={(e) => search(e.target.value)}
          />
        </label>
        {tab === "Parts" ? (
          <div className="assembly-list">
            {!items.length && <p>No matching parts.</p>}
            {items.map((s) => {
              const id = s.p.id;
              return (
                <button
                  key={id}
                  title={"Select " + id + " · Double-click to zoom"}
                  aria-pressed={sel.id === id}
                  data-related={active !== undefined && s.pads.some((q) => q.net === active)}
                  onClick={() => select({ id })}
                  onDoubleClick={() => locate(id)}
                >
                  <b>{id}</b>
                  <span>
                    {partLabel(s)}
                    <small>
                      {s.p.k === "connector"
                        ? caption(s.p)
                        : caption(s.p) + " · " + (s.fit?.pattern.code ?? "Generic")}
                    </small>
                  </span>
                  <i title={s.fit?.status} data-status={s.fit?.status} />
                </button>
              );
            })}
            <button className="open-bill" onClick={openBill}>
              Bill of materials ↗
            </button>
          </div>
        ) : (
          <div className="netlist">
            <button className="list-names" onClick={() => props.nameNets()}>
              <NameIcon />
              Net names
            </button>
            {!nets.length && <p>No matching nets.</p>}
            {nets.map(({ i, keys, open }) => (
              <button key={i} aria-pressed={active === i} onClick={() => select({ net: i })}>
                <i className={open ? "open" : ""} />
                <b>{g.names[i]}</b>
                <span>{open ? open + " open" : keys.length + " pads"}</span>
              </button>
            ))}
          </div>
        )}
      </section>
    </>
  );
}

function voltage(values: number[]) {
  const low = Math.min(...values),
    hi = Math.max(...values);
  return hi - low < 1e-5 ? precision(hi, "V") : precision(low, "V") + " – " + precision(hi, "V");
}
export function Signal({ r, part, pin }: { r?: Result; part?: Part; pin?: string }) {
  const t = part ? r?.traces[part.id] : pin ? r?.terminals[pin] : undefined;
  if (!t || !r || r.warnings.length || !t.volts.length || !t.volts.every(Number.isFinite)) return null;
  const samples = t.volts,
    lo = Math.min(...samples),
    hi = Math.max(...samples);
  const line = samples
    .map((v, i) =>
      [
        ((i * 186) / Math.max(1, samples.length - 1)).toFixed(2),
        hi - lo < 1e-6 ? 18 : (32 - (28 * (v - lo)) / (hi - lo)).toFixed(2),
      ].join(","),
    )
    .join(" ");
  return (
    <div
      className="layout-signal"
      title={
        pin
          ? "Voltage relative to the schematic reference"
          : "Voltage and peak current from the simulator. Copper losses are excluded."
      }
    >
      <div>
        <small>CIRCUIT LAB</small>
        <b>{voltage(samples)}</b>
      </div>
      <svg viewBox="0 0 186 36" preserveAspectRatio="none" role="img" aria-label="Simulated voltage waveform">
        <path d="M0 18H186 M46 0V36 M93 0V36 M139 0V36" stroke="#4a6175" strokeWidth=".45" />
        <polyline
          points={line}
          fill="none"
          strokeWidth="1.6"
          stroke="#60e6ce"
          vectorEffect="non-scaling-stroke"
          strokeLinejoin="round"
        />
      </svg>
      <div>
        <span>{pin ? "Net to reference" : "Across " + part?.id}</span>
        <span>
          {pin
            ? precision(r.dt * (samples.length - 1), "s")
            : precision(Math.max(...t.amps.map(Math.abs)), "A") + " peak"}
        </span>
      </div>
    </div>
  );
}

export function Identification({ site, back, locate }: { site: Site; back?: CrossProbe; locate?: () => void }) {
  const { fit, p } = site;
  if (!fit) return null;
  const { pattern: f, reference: ref } = fit;
  return (
    <div className="ident">
      <div className="between">
        {status(site)}
        {ref && (
          <a target="_blank" rel="noopener noreferrer" href={ref.source}>
            Datasheet ↗
          </a>
        )}
      </div>
      {ref && <strong>{ref.id}</strong>}
      <span>
        {ref ? ref.maker + " · " : ""}
        {f.code}
      </span>
      <small>
        {fit.mount} · {f.width} × {f.depth} × {f.height} mm body
      </small>
      {fit.message && <p>{fit.message}</p>}
      {f.note && f.note !== fit.message && <p>{f.note}</p>}
      <div className="inline">
        {back && (
          <button className="pcb-link" onClick={() => back(p.id)}>
            Show on schematic
          </button>
        )}
        {locate && (
          <button aria-label={"Zoom to " + p.id} onClick={locate}>
            Zoom
          </button>
        )}
        {back && p.k !== "connector" && (
          <button onClick={() => back(p.id, undefined, true)}>
            {p.advanced?.enabled ? "Edit model" : "Choose part"} →
          </button>
        )}
      </div>
    </div>
  );
}
export function Bill({ b, g, modal, select }: Props & { modal: RefObject<HTMLDialogElement> }) {
  const [query, search] = useState(""),
    [review, filter] = useState(false);
  const groups = new Map<string, Site[]>();
  const selected = g.sites.filter((s) => s.fit?.mpn).length;
  for (const s of g.sites) {
    const { p, fit: f } = s;
    if (review && f?.mpn) continue;
    const name = [partLabel(s), p.id, caption(p), f?.reference?.maker, f?.pattern.code, f?.status]
      .join(" ")
      .toLowerCase();
    if (!name.includes(query.toLowerCase().trim())) continue;
    const key = JSON.stringify([p.k, caption(p), p.advanced, f?.pattern.code]);
    groups.set(key, [...(groups.get(key) ?? []), s]);
  }
  return (
    <dialog
      ref={modal}
      className="pcb-bill"
      aria-label="Bill of materials"
      onClose={() => {
        search("");
        filter(false);
      }}
    >
      <div className="between">
        <div>
          <small>PCB DESIGN LAB　/　{b.design.name}</small>
          <h2>Bill of materials</h2>
        </div>
        <button aria-label="Close BOM" onClick={() => modal.current?.close()}>
          ×
        </button>
      </div>
      <p>
        {g.sites.length} positions · {selected} selected part numbers · {g.sites.length - selected} to review.
        Select a reference to locate it on the board.
      </p>
      <div className="inline">
        <label className="find-part">
          <input
            placeholder="Search parts, makers or footprints"
            type="search"
            value={query}
            aria-label="Search bill of materials"
            onChange={(e) => search(e.target.value)}
          />
        </label>
        <button aria-pressed={review} onClick={() => filter(!review)}>
          Needs review · {g.sites.length - selected}
        </button>
      </div>
      <div className="bill-scroll">
        <table>
          <thead>
            <tr>
              {["Qty", "Reference", "Device / value", "Part or reference", "Footprint", "Status"].map((t) => (
                <th key={t}>{t}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Array.from(groups.values()).map((sites) => {
              const s = sites[0],
                { fit, p } = s;
              return (
                <tr key={p.id}>
                  <td>{sites.length}</td>
                  <td>
                    {sites.map(({ p }) => (
                      <button
                        key={p.id}
                        onClick={() => {
                          select({ id: p.id });
                          modal.current?.close();
                        }}
                      >
                        {p.id}
                      </button>
                    ))}
                  </td>
                  <td>
                    {devices[p.k][0]}
                    <small>{caption(p)}</small>
                  </td>
                  <td>
                    {fit?.reference ? (
                      <>
                        <a href={fit.reference.source} target="_blank" rel="noopener noreferrer">
                          {fit.reference.id} ↗
                        </a>
                        <small>{fit.reference.maker}</small>
                      </>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td>
                    {fit?.pattern.code ?? "Generic"}
                    <small>{fit?.mount ?? "Through-hole"}</small>
                  </td>
                  <td title={fit?.message}>{status(s)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {!groups.size && <p>No matching parts.</p>}
      </div>
      <p>
        Only unedited, selected components populate the manufacturer part number column in the CSV. External
        devices and equivalent circuits use connector footprints. Verify pad geometry before fabrication.
      </p>
      <div className="inline">
        <button className="cta" onClick={() => download(partsList(b), "board-parts.csv", "text/csv")}>
          Export parts CSV ↓
        </button>
        <button onClick={() => download(netList(b), "pin-map.csv", "text/csv")}>Pin map CSV ↓</button>
      </div>
    </dialog>
  );
}
