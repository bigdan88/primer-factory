import { useEffect, useMemo, useRef, useState } from "react";
import { type Design, terminalNames } from "./model";
import { network, netName, nameNets } from "./network";
import { altiumNames, exportNames } from "./cadNames";
import { fitted } from "./footprints";
import "./netNames.css";

export function NameIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      width="16"
      height="16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinejoin="round"
    >
      <path d="M2.7 3h7.5l7.1 7.2-7.1 7.1-7.5-7.5Z" />
      <circle cx="6.8" cy="7" r="1.2" />
    </svg>
  );
}
type Props = {
  d: Design;
  pin?: string;
  legacy?: boolean;
  close: () => void;
  apply: (next: Design, key: string) => void;
};

export function NetNames({ d, pin, legacy, close, apply }: Props) {
  const modal = useRef<HTMLDialogElement>(null);
  const [search, find] = useState(""),
    [edits, set] = useState(() => new Map<string, string>()),
    [err, error] = useState("");
  const { rows, selected } = useMemo(() => {
    const { nets, node, labels } = network(d);
    const selected = pin ? node.get(pin) : undefined;
    const ends = new Map<string, string>();
    for (const p of d.parts) {
      const lands = legacy ? [] : fitted(p).pattern.lands;
      terminalNames(p).forEach((fn, i) => {
        const n = lands
          .filter((l) => l.terminal === i)
          .map((l) => l.number)
          .join("/");
        ends.set(p.id + "." + i, p.id + "." + (n || i + 1) + (p.k === "connector" ? "" : " " + fn));
      });
    }
    const rows = nets.map((keys, i) => {
      const key = keys.find((k) => d.nodeLabels?.[k]) ?? (i === selected ? pin : undefined) ?? keys[0];
      const pins = keys.map((k) => ends.get(k)).join("  ·  ");
      const name = netName(labels, i);
      return {
        i,
        key,
        pins,
        name,
        old: labels[i],
        fallback: netName([], i),
        open: keys.length === 1,
        search: [name, pins].join(" ").toLowerCase(),
      };
    });
    const order = new Map([...ends.keys()].map((k, i) => [k, i]));
    rows.sort((a, b) => order.get(nets[a.i][0])! - order.get(nets[b.i][0])!);
    return { rows, selected };
  }, [d, pin, legacy]);
  useEffect(() => {
    modal.current?.showModal();
    const box = modal.current?.querySelector<HTMLInputElement>("[data-net-field]");
    box?.focus();
    box?.select();
  }, []);
  const names: string[] = [];
  for (const r of rows) names[r.i] = (edits.get(r.key) ?? r.old).trim() || r.fallback;
  const cad = exportNames(names),
    ad = altiumNames(names);
  const mapped = rows.filter((r) => names[r.i] !== cad[r.i] || names[r.i] !== ad[r.i]);
  const visible = rows.filter((r) => r.search.includes(search.toLowerCase().trim()));
  const first = visible.find((r) => r.i === selected);
  const list = first ? [first, ...visible.filter((r) => r !== first)] : visible;
  function update(r: (typeof rows)[number], name: string) {
    const next = new Map(edits);
    if (name === r.old) next.delete(r.key);
    else next.set(r.key, name);
    set(next);
    error("");
  }
  function submit() {
    try {
      const updates = new Map(
        [...edits].filter(([key, name]) => rows.find((r) => r.key === key)?.old !== name.trim()),
      );
      if (!updates.size) {
        close();
        return;
      }
      const next = nameNets(d, updates);
      apply(next, pin ?? updates.keys().next().value!);
    } catch (e) {
      error((e as Error).message);
    }
  }
  return (
    <dialog
      className="net-names"
      aria-label="Net names"
      ref={modal}
      onCancel={close}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <header>
        <div>
          <small>SCHEMATIC　/　{rows.length} NETS</small>
          <h2>Net names</h2>
        </div>
        <button aria-label="Close net names" onClick={close}>
          ×
        </button>
      </header>
      <section className="name-intro">
        <p>
          One name applies to every pin on the net. Matching names leave separate nets electrically isolated.
        </p>
        <input
          type="search"
          aria-label="Find a net"
          placeholder="Find by name, part or pin…"
          value={search}
          onChange={(e) => find(e.target.value)}
        />
      </section>
      <div className="name-table">
        <div className="name-row name-head">
          <b>Connected pins</b>
          <b>Net name</b>
        </div>
        {list.map((r) => {
          const name = edits.get(r.key) ?? r.old;
          const converted = names[r.i] !== cad[r.i] || names[r.i] !== ad[r.i];
          return (
            <div className="name-row" key={r.key} data-selected={r.i === selected}>
              <div title={r.pins}>
                <small>
                  {r.name}
                  {r.i === 0 ? "　·　Reference" : ""}
                  {r.open ? "　·　Open" : ""}
                </small>
                <span>{r.pins}</span>
              </div>
              <div>
                <div className="name-input">
                  <input
                    data-net-field=""
                    aria-label={"Net name for " + r.name}
                    autoComplete="off"
                    spellCheck={false}
                    maxLength={64}
                    placeholder={r.fallback}
                    value={name}
                    onChange={(e) => update(r, e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                        e.preventDefault();
                        submit();
                      }
                    }}
                  />
                  <button
                    title="Restore automatic name"
                    aria-label={"Clear name for " + r.name}
                    disabled={!name}
                    onClick={() => update(r, "")}
                  >
                    ×
                  </button>
                </div>
                {converted && (
                  <small className="name-cad">
                    {cad[r.i] !== names[r.i] ? "KiCad → " + cad[r.i] + "　" : ""}
                    {ad[r.i] !== names[r.i] ? "Altium → " + ad[r.i] : ""}
                  </small>
                )}
              </div>
            </div>
          );
        })}
        {!visible.length && <p>No matching pins or nets.</p>}
      </div>
      {err && <p role="alert">{err}</p>}
      <footer>
        <span>
          {mapped.length
            ? "Check the CAD names shown below affected fields."
            : "Clear a field to restore its automatic name."}
        </span>
        <button onClick={close}>Cancel</button>
        <button className="cta" disabled={!edits.size} onClick={submit}>
          Apply names
        </button>
      </footer>
    </dialog>
  );
}
