import { useRef, useState, useMemo } from "react";
import { netReport, netCSV, type Entry } from "./netReport";
import type { Pcb } from "./altium";
import "./net-explorer.css";

function Layers({ entry: r }: { entry: Entry }) {
  const colors = ["#e38c63", "#398e9e", "#b49ae1", "#62c49f"];
  return (
    <div className="np-layers">
      {[...r.layers].map(([name, length], i) => (
        <span
          key={name}
          title={name + " · " + length.toFixed(2) + " mm"}
          style={{ flex: length, background: colors[i % 4] }}
        />
      ))}
    </div>
  );
}
export function NetExplorer({
  board,
  index,
  focus,
  onNet,
  onPart,
}: {
  board: Pcb;
  index: number | null;
  focus: number | null;
  onNet: (i: number | null) => void;
  onPart: (i: number) => void;
}) {
  const list = useRef<HTMLDialogElement>(null);
  const [query, filter] = useState("");
  const [by, sort] = useState<"length" | "vias" | "pads" | "name">("length");
  const rows = useMemo(() => netReport(board), [board]);
  const row = index === null ? null : rows[index];
  const visible = useMemo(
    () =>
      rows
        .filter((r) => {
          const q = query.toLowerCase().trim();
          return !q || r.name.toLowerCase().includes(q) || [...r.parts].some((n) => n.toLowerCase() === q);
        })
        .sort((a, b) => (by === "name" ? a.name.localeCompare(b.name, undefined, { numeric: true }) : b[by] - a[by])),
    [rows, by, query],
  );
  const ends = useMemo(() => {
    if (!row) return [];
    const ids = [...new Set(board.pads.filter((p) => p.net === row.i && board.components[p.comp]).map((p) => p.comp))];
    return ids
      .map((i) => board.components[i])
      .sort((a, b) => a.designator.localeCompare(b.designator, undefined, { numeric: true }));
  }, [board, row]);
  const here = ends.findIndex((c) => c.index === focus);
  function visit(d: number) {
    const n = here < 0 ? (d === 1 ? 0 : ends.length - 1) : (here + d + ends.length) % ends.length;
    onPart(ends[n].index);
  }
  function save() {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["\ufeff" + netCSV(visible)], { type: "text/csv;charset=utf-8" }));
    a.download = "board-tracks.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  const notable = ["MIDI RX", "ADC_SCLK", "CODEC_MCLK"]
    .map((n) => rows.find((r) => r.name === n))
    .filter((v): v is Entry => !!v);
  const preview = notable.length
    ? notable
    : [...rows]
        .filter((r) => r.parts.size >= 2 && r.parts.size <= 16)
        .sort((a, b) => b.length - a.length)
        .slice(0, 3);
  return (
    <section className="panel np-panel">
      <div className="panel-head">
        <h3>Trace a net</h3>
        <button
          className="np-browse"
          onClick={() => {
            filter("");
            list.current?.showModal();
          }}
        >
          All {rows.length} →
        </button>
      </div>
      <div className="lab-body">
        <div className="np-chips">
          {preview.map((net) => (
            <button key={net.i} aria-pressed={net === row} onClick={() => onNet(net === row ? null : net.i)}>
              {net.name}
            </button>
          ))}
        </div>
        {row ? (
          <div className="np-selection">
            <div>
              <strong>{row.name}</strong>
              <button aria-label="Clear traced net" onClick={() => onNet(null)}>
                ×
              </button>
            </div>
            <div className="np-data">
              <span>{row.length.toFixed(1)} mm</span>
              <span>{row.vias} vias</span>
              <span>{row.pads} pads</span>
            </div>
            <Layers entry={row} />
            <small>{[...row.layers.keys()].join(" · ") || "No straight tracks"}</small>
            {!!ends.length && (
              <div className="np-visit">
                <button aria-label="Previous connected part" onClick={() => visit(-1)}>
                  ←
                </button>
                <button onClick={() => visit(1)}>
                  {here < 0
                    ? "Inspect " + ends.length + " parts"
                    : ends[here].designator + " · " + (here + 1) + " / " + ends.length}
                </button>
                <button aria-label="Next connected part" onClick={() => visit(1)}>
                  →
                </button>
              </div>
            )}
          </div>
        ) : (
          <p className="lab-hint">Highlight copper and find the connected pins on the schematic.</p>
        )}
      </div>
      <dialog
        className="network-list"
        ref={list}
        aria-label="Signal explorer"
        onClick={(e) => {
          if (e.target === list.current) list.current?.close();
        }}
      >
        <section>
          <div>
            <h2>Signal explorer</h2>
            <button aria-label="Close signal explorer" onClick={() => list.current?.close()}>
              ×
            </button>
          </div>
          <p>
            Choose a net to locate it. Length is the sum of straight track segments across all branches. Arcs and pours
            are excluded.
          </p>
          <div className="np-search">
            <input
              className="lab-search"
              type="search"
              placeholder="Net name or part, e.g. U2"
              aria-label="Filter signals"
              value={query}
              onChange={(e) => filter(e.target.value)}
            />
            <select aria-label="Sort signals" value={by} onChange={(e) => sort(e.target.value as typeof by)}>
              <option value="length">Longest tracks</option>
              <option value="vias">Most vias</option>
              <option value="pads">Most pads</option>
              <option value="name">Name A–Z</option>
            </select>
            <button disabled={!visible.length} onClick={save}>
              CSV ↓
            </button>
          </div>
          <div className="np-head">
            <span>{visible.length} nets</span>
            <span>Track length</span>
            <span>Vias</span>
            <span>Pads</span>
          </div>
          <div className="np-rows">
            {visible.map((r) => (
              <button
                key={r.i}
                aria-pressed={row === r}
                onClick={() => {
                  list.current?.close();
                  onNet(r.i);
                }}
              >
                <strong>{r.name || "Unnamed"}</strong>
                <span>{r.length.toFixed(1)} mm</span>
                <span>{r.vias}</span>
                <span>{r.pads}</span>
              </button>
            ))}
            {!visible.length && <p>No matching nets. Search for a signal or a complete designator.</p>}
          </div>
        </section>
      </dialog>
    </section>
  );
}
