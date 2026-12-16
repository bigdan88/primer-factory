import { useMemo, useState } from "react";
import type { Design } from "./model";
import { network, netName } from "./network";
import { check, terminal, base, type Board } from "../../pcb-design-lab/src/board";
import { colors, layerNames, stack } from "../../pcb-design-lab/src/stack";
import { download, netList } from "../../pcb-design-lab/src/files";

// Contact-only assemblies have no excitation. Show their actual connectivity
// until the user adds a circuit that can be measured with the scope.
export function PinMapView({
  d,
  board,
  highlight,
  spot,
}: {
  d: Design;
  board?: Board;
  highlight?: string;
  spot: (key?: string) => void;
}) {
  const [filter, show] = useState("All");
  const data = useMemo(() => {
    const { node, nets, labels } = network(d);
    const open = new Set(board ? check(board).missing.map((l) => node.get(l.from.key)) : []);
    const layers = nets.map(() => new Set<number>());
    if (board)
      for (const r of board.routes) {
        const net = node.get(r.from);
        if (net !== undefined) for (const l of r.legs) layers[net].add(l.layer);
      }
    const rows = nets.map((keys, index) => {
      const name = netName(labels, index);
      const contacts = keys.map((k) => terminal(k));
      const state = keys.length === 1 ? "Open" : !board ? "Mapped" : open.has(index) ? "Unrouted" : "Routed";
      const copper = board ? stack(board).filter((i) => layers[index].has(i)) : [];
      return { index, name, contacts, key: keys[0], state, copper };
    });
    // Electrical reference is index zero and may be pin 2. List contacts
    // in physical order regardless of which net is used for simulation.
    const order = new Map(d.parts.map((p, i) => [p.id, i]));
    const sortKey = (key: string) => {
      const [id, pin] = key.split(".");
      return 100 * order.get(id)! + Number(pin);
    };
    rows.sort((a, b) => sortKey(a.key) - sortKey(b.key));
    return { rows, node };
  }, [board, d]);
  const active = highlight ? data.node.get(highlight) : undefined;
  const rows = data.rows.filter((r) => filter === "All" || filter === r.state);
  const unassigned = data.rows.filter((r) => r.state === "Open").length;
  return (
    <section className="scope-box contact-list" aria-label="Connector pin map">
      <header>
        <h2>Pin map</h2>
        <span>
          {data.rows.length - unassigned} connected nets · {unassigned} open pins
        </span>
        <select aria-label="Filter pin map" value={filter} onChange={(e) => show(e.target.value)}>
          <option value="All">All contacts</option>
          <option value="Open">Open pins</option>
          {board && <option value="Unrouted">Unrouted nets</option>}
        </select>
        <button onClick={() => download(netList(board ?? base(d)), "pin-map.csv", "text/csv")}>
          Pin map CSV ↓
        </button>
      </header>
      <div className="contact-grid">
        {rows.map(({ name, index, key, contacts, state, copper }) => {
          const title = [name, contacts.join(" ↔ "), state, ...copper.map((l) => layerNames[l])].join(" · ");
          return (
            <button
              key={key}
              title={title}
              data-state={state}
              aria-pressed={index === active}
              onClick={() => spot(index === active ? undefined : key)}
            >
              <b>{name}</b>
              <span>{contacts.join(" ↔ ")}</span>
              <small>
                {copper.map((l) => (
                  <i key={l} style={{ background: colors[l] }} aria-label={layerNames[l]} />
                ))}
                {state}
              </small>
            </button>
          );
        })}
        {!rows.length && (
          <p>{filter === "Open" ? "Every pin has a connection." : "No open routes in this view."}</p>
        )}
      </div>
      <footer>
        Choose a net to highlight the matching contacts on the schematic.
        {board ? " Color marks show the copper layers." : " Add a source to simulate voltages."}
      </footer>
    </section>
  );
}
