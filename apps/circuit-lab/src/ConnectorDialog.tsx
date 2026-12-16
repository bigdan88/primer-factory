import { useMemo, useEffect, useState, useRef } from "react";
import { type Design, type Part, pins } from "./model";
import { fitted } from "./footprints";
import { network, netName } from "./network";
import { assigned, newConnector, patchConnector, pinPairs } from "./pinMap";
import { families, presets, count, spec, connectorLabel, type Connector, type Family } from "./connectors";
import { PartArt } from "./Symbols";
import "./connectors.css";

type Props = { d: Design; part?: Part; fresh?: boolean; close: () => void; apply: (next: Design) => void };
export function ConnectorDialog({ d, part, fresh, close, apply }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  const p = part ?? newConnector(d);
  const [s, set] = useState(spec(p)),
    [err, error] = useState(""),
    [selected, focus] = useState(0);
  const f = families[s.type],
    size = count(s);
  const others = d.parts.filter((o) => o.id !== p.id);
  const headers = others.filter((o) => o.k === "connector");
  const [source, choose] = useState(headers[0]?.id);
  const paired = headers.find((o) => o.id === source);
  const indexes = Array.from({ length: size }, (_, i) => i);
  const links = Array.from({ length: 40 }, (_, i) => assigned(d, p.id + "." + i));
  const [targets, connect] = useState<string[]>(() => links.map((row) => (row.length ? "keep" : "")));
  const [labels, rename] = useState(() => links.map((_, i) => d.nodeLabels?.[p.id + "." + i] ?? ""));
  const { node, labels: names } = useMemo(() => network(d), [d]);
  const options = others.map((o) => (
    <optgroup key={o.id} label={o.id}>
      {pins(o).map((t, i) => (
        <option key={t.key} value={t.key}>
          {o.id} · {o.k === "connector" ? "Pin " + (i + 1) : t.name}　/　{netName(names, node.get(t.key)!)}
        </option>
      ))}
    </optgroup>
  ));
  const endpoint = (key: string) => {
    const [id, i] = key.split(".");
    const part = d.parts.find((p) => p.id === id);
    if (part && part.k !== "connector") {
      const pad = fitted(part).pattern.lands.find((l) => l.terminal === Number(i));
      if (pad) return id + "." + pad.number + " (" + pad.function + ")";
    }
    return id + "." + (Number(i) + 1);
  };
  function update(value: Partial<Connector>) {
    set({ ...s, ...value });
    focus(0);
    confirm(false);
    error("");
  }
  function map(mode: Parameters<typeof pinPairs>[2]) {
    if (!paired) return;
    const mapped = pinPairs(paired, size, mode);
    connect(targets.map((t, i) => mapped[i] ?? t));
    error("");
  }
  const removed = links.slice(size).filter((a, i) => a.length || labels[size + i]).length;
  const connected = indexes.filter((i) => targets[i]).length;
  const [accept, confirm] = useState(false);
  function submit() {
    try {
      apply(patchConnector(d, p, s, targets, labels));
    } catch (e) {
      error((e as Error).message);
    }
  }
  return (
    <dialog className="port-dialog" ref={ref} aria-label="Connector setup" onCancel={close}>
      <header>
        <div>
          <small>
            {fresh ? "NEW CONNECTOR BOARD" : part ? "EDIT CONNECTOR" : "ADD CONNECTOR"}　 /　 {p.id}
          </small>
          <h2>{f.name}</h2>
        </div>
        <button aria-label="Close connector setup" onClick={close}>
          ×
        </button>
      </header>
      <div className="port-scroll">
        <div className="port-types">
          {(Object.keys(families) as Family[]).map((t) => (
            <button
              key={t}
              aria-pressed={s.type === t}
              onClick={() => {
                const a = families[t];
                update({
                  type: t,
                  columns: Math.min(s.columns, a.max),
                  rows: a.rows.includes(s.rows) ? s.rows : presets[t].rows,
                  pitch: a.pitches.includes(s.pitch) ? s.pitch : presets[t].pitch,
                });
              }}
            >
              <PartArt kind="connector" family={t} />
              {families[t].name}
            </button>
          ))}
        </div>
        <div className="port-body">
          <div className="port-left">
            <div className="port-preview">
              <section>
                <b>{p.id}</b> {connectorLabel(s)}
              </section>
              <svg
                viewBox={[-16, -18, s.columns * 24 + 32, s.rows * 24 + 36].join(" ")}
                role="img"
                aria-label="Pin numbering from above"
              >
                <rect
                  x="-5"
                  y="-5"
                  width={s.columns * 24 + 10}
                  height={s.rows * 24 + 10}
                  rx="6"
                  fill={s.type === "terminal" ? "#247c72" : "#233e55"}
                  stroke="#7698ab"
                />
                <path d="M6 -14h12l-6 7Z" fill="#ffc467" />
                {indexes.map((i) => (
                  <g
                    key={i}
                    transform={
                      "translate(" + (12 + 24 * Math.floor(i / s.rows)) + " " + (12 + 24 * (i % s.rows)) + ")"
                    }
                    onClick={() => {
                      focus(i);
                      ref.current?.querySelector<HTMLSelectElement>('[data-pin-select="' + i + '"]')?.focus();
                    }}
                    style={{ cursor: "pointer" }}
                  >
                    <rect
                      x="-10"
                      y="-10"
                      width="20"
                      height="20"
                      rx={i ? 9 : 3}
                      fill={selected === i ? "#ffbf60" : targets[i] ? "#66e2c2" : "#102436"}
                      stroke={i ? "#a0bbb9" : "#ffd176"}
                    />
                    <text
                      y="4"
                      fontSize="11"
                      fill={targets[i] || selected === i ? "#0a2534" : "#d0e4e5"}
                      fontWeight="800"
                      textAnchor="middle"
                    >
                      {i + 1}
                    </text>
                  </g>
                ))}
              </svg>
              <section>Top view　·　▲ Pin 1</section>
            </div>
            <div className="port-dims">
              <label>
                Rows
                <select
                  aria-label="Rows"
                  value={s.rows}
                  disabled={f.rows.length === 1}
                  onChange={(e) => update({ rows: +e.target.value as 1 | 2 })}
                >
                  {f.rows.map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
              <label>
                Columns
                <select
                  aria-label="Columns"
                  value={s.columns}
                  onChange={(e) => update({ columns: +e.target.value })}
                >
                  {Array.from({ length: f.max - 1 }, (_, i) => (
                    <option key={i}>{i + 2}</option>
                  ))}
                </select>
              </label>
              <label>
                Pitch
                <select
                  aria-label="Pitch"
                  value={s.pitch}
                  disabled={f.pitches.length === 1}
                  onChange={(e) => update({ pitch: +e.target.value })}
                >
                  {f.pitches.map((v) => (
                    <option key={v} value={v}>
                      {v} mm
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <p>
              {f.detail} {s.rows === 2 ? "Numbering follows odd and even pairs. " : ""}Each pin is an
              independent through-hole contact.
            </p>
            {paired && (
              <div className="port-quick">
                <label>
                  Match pins from
                  <select aria-label="Match pins from" value={source} onChange={(e) => choose(e.target.value)}>
                    {headers.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.id} · {families[spec(o).type].name} {connectorLabel(spec(o))}
                      </option>
                    ))}
                  </select>
                </label>
                <div>
                  {(["straight", "reverse", "odd", "even"] as const).map((v, i) => (
                    <button key={v} onClick={() => map(v)}>
                      {["1 to 1", "Reverse", "Odd", "Even"][i]}
                    </button>
                  ))}
                </div>
                <p>Replaces the pin map. Extra contacts stay open.</p>
              </div>
            )}
          </div>
          <div className="port-right">
            <div>
              <strong>Pin map</strong>
              <span>
                {connected} / {size} assigned
              </span>
              <button onClick={() => connect(targets.map(() => ""))}>Clear</button>
            </div>
            <div className="port-table">
              <div className="port-row">
                <b>Pin</b>
                <b>Connect to</b>
                <b>Net label</b>
              </div>
              {indexes.map((i) => (
                <div className="port-row" key={i} data-focus={selected === i} onFocus={() => focus(i)}>
                  <b>{i + 1}</b>
                  <select
                    aria-label={"Connect pin " + (i + 1)}
                    data-pin-select={i}
                    value={targets[i]}
                    onChange={(e) => connect(targets.map((v, j) => (i === j ? e.target.value : v)))}
                  >
                    <option value="">Open</option>
                    {!!links[i].length && (
                      <option value="keep">Keep · {links[i].map(endpoint).join(", ")}</option>
                    )}
                    {options}
                  </select>
                  <input
                    aria-label={"Label pin " + (i + 1)}
                    value={labels[i]}
                    maxLength={64}
                    placeholder={
                      targets[i] === "keep"
                        ? netName(names, node.get(p.id + "." + i)!)
                        : targets[i]
                          ? netName(names, node.get(targets[i])!)
                          : "Optional"
                    }
                    onChange={(e) => rename(labels.map((v, j) => (j === i ? e.target.value : v)))}
                  />
                </div>
              ))}
            </div>
            <p>Labels name a net. To join pins, choose a terminal or draw a wire on the schematic.</p>
          </div>
        </div>
      </div>
      {removed > 0 && (
        <label className="port-warning">
          <input type="checkbox" checked={accept} onChange={(e) => confirm(e.target.checked)} /> Remove{" "}
          {removed} wired or named contacts beyond pin {size}
        </label>
      )}
      {err && <p role="alert">{err}</p>}
      <footer>
        <span>
          {fresh
            ? "Starts a separate layout"
            : part
              ? "Updates the selected part"
              : "Adds to the schematic and pin list"}
        </span>
        <button onClick={close}>Cancel</button>
        <button className="cta" disabled={removed > 0 && !accept} onClick={submit}>
          {part ? "Apply connector" : fresh ? "Start board" : "Add connector"}
        </button>
      </footer>
    </dialog>
  );
}
