import { useRef, useState, useMemo } from "react";
import { layout, type Footprint } from "./layout";
import type { Setup } from "./assembly";
import { compareParts } from "./changes";
import "./parts.css";

const kinds: Record<Footprint["kind"], string> = {
  terminal: "Connector",
  probe: "Test point",
  fuse: "Fuse",
  bridge: "Full-wave bridge rectifier",
  diode: "Diode",
  can: "Capacitor",
  resistor: "Resistor",
  ceramic: "Capacitor",
  load: "Dummy load",
  controller: "Controller",
  switch: "Power switch",
  transformer: "Transformer",
  optical: "Optocoupler",
  sensor: "Monitor",
  choke: "Inductor",
  coupled: "Common-mode choke",
  disc: "Y capacitor",
  scr: "Thyristor",
  usb: "USB output",
};

export function inventory(setup: Setup, before?: Setup) {
  const { parts, tracks } = layout(setup);
  const delta = before ? compareParts(before, setup) : undefined;
  function changed({ ref }: Footprint) {
    if (!delta) return "";
    if (delta.added.some((p) => p.ref === ref)) return "Added";
    if (delta.moved.some((p) => p.ref === ref)) return "Moved";
    if (delta.modified.some((p) => p.ref === ref)) return "Updated";
    return "";
  }
  return parts
    .map((p) => {
      const nets = [
        ...new Set(tracks.filter((t) => [t.a, t.b].some((key) => key.startsWith(p.ref + "."))).map((t) => t.net)),
      ];
      return { ...p, description: kinds[p.kind], change: changed(p), nets };
    })
    .sort((a, b) => Number(!!b.change) - Number(!!a.change));
}

export function PartsList({
  setup,
  before,
  select,
  title,
}: {
  setup: Setup;
  before?: Setup;
  select: (id: string) => void;
  title: string;
}) {
  const panel = useRef<HTMLDialogElement>(null);
  const [query, search] = useState("");
  const rows = useMemo(() => inventory(setup, before), [setup, before]);
  const matches = rows.filter((r) =>
    [r.ref, r.description, r.value, r.change, ...r.nets].join(" ").toLowerCase().includes(query.trim().toLowerCase()),
  );
  function save() {
    const fields = [
      ["Reference", "Type", "Marking", "Pin count", "Nets", "Change"],
      ...rows.map((r) => [r.ref, r.description, r.value, String(r.pins.length), r.nets.join(" / "), r.change]),
    ];
    const csv = fields.map((row) => row.map((v) => '"' + String(v).replaceAll('"', '""') + '"').join(",")).join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" }));
    a.download = title.toLowerCase().replace(/[^a-z0-9]+/g, "-") + "-parts.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 3000);
  }
  return (
    <>
      <button
        className="ps-inventory"
        aria-label="Installed parts"
        onClick={() => {
          search("");
          panel.current?.showModal();
        }}
      >
        Parts <span>· {rows.length}</span>
      </button>
      <dialog
        ref={panel}
        className="ps-list"
        aria-label="Installed parts"
        onClick={(e) => {
          if (e.target === panel.current) panel.current?.close();
        }}
      >
        <section>
          <div>
            <small>{title}</small>
            <button onClick={() => panel.current?.close()} aria-label="Close parts">
              ×
            </button>
          </div>
          <h2>Installed parts</h2>
          <p>Choose a part to locate its circuit block. Changes are relative to the preceding build stage.</p>
          <div>
            <input
              type="search"
              aria-label="Filter installed parts"
              placeholder="Reference, part type or net…"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
            <button className="export" onClick={save}>
              Export CSV ↓
            </button>
          </div>
          <div className="ps-list-scroll">
            {matches.map((r) => (
              <button
                className="installed-part"
                key={r.ref}
                onClick={() => {
                  panel.current?.close();
                  select(r.group);
                }}
              >
                <strong>{r.ref}</strong>
                <span>
                  <b>
                    {r.description}
                    {r.value && r.value !== r.ref ? " · " + r.value : ""}
                  </b>
                  <small>
                    {r.pins.length} pins　{r.nets.join(" · ")}
                  </small>
                </span>
                {r.change && <em>{r.change}</em>}
                <i>↗</i>
              </button>
            ))}
            {!matches.length && <p>No matching components on this board.</p>}
          </div>
          <p>
            {matches.length} of {rows.length} parts · Teaching model only
          </p>
        </section>
      </dialog>
    </>
  );
}
