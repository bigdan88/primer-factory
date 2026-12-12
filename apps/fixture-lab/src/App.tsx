import { useEffect, useMemo, useRef, useState } from "react";
import { readPcbDoc, L, type Pcb, type Pt } from "../../board-lab/src/altium";
import {
  buildFixture, detect, bestSide, reachable, probeOf, designatorOf, PROBES, DEFAULTS,
  type Settings, type Side, type Key, type Plate,
} from "./fixture";
import { plateDxf, plateSvg, probeCsv, fixtureJson, download, plateLayers } from "./export";
import { Drawing, Label, pathOf } from "./Drawing";
import { Stack3D } from "./Stack3D";

type View = "board" | "plates" | "3d";
const SAMPLE = `${import.meta.env.BASE_URL}samples/ElkPi.PcbDoc`;
const r1 = (n: number) => (Math.round(n * 10) / 10).toString();
const stem = (name: string) => name.replace(/\.[^.]+$/, "");

export function FixtureLab() {
  const [pcb, setPcb] = useState<Pcb | null>(null);
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [s, setS] = useState<Settings>(DEFAULTS);
  const [keys, setKeys] = useState<Key[]>([]);
  const [view, setView] = useState<View>("board");
  const [plateKey, setPlateKey] = useState<Plate["key"]>("probe");
  const [pick, setPick] = useState<Key | null>(null);
  const [explode, setExplode] = useState(true);

  const open = (bytes: Uint8Array, file: string) => {
    setError("");
    try {
      const p = readPcbDoc(bytes, file);
      const side = bestSide(p);
      setPcb(p); setName(file);
      setS((o) => ({ ...o, side }));
      setKeys(detect(p, side));
      setPick(null);
    } catch (e) { setError(String((e as Error).message ?? e)); }
  };
  const openSample = async () => {
    setBusy("Opening the Elk Pi…");
    try {
      const r = await fetch(SAMPLE);
      if (!r.ok) throw new Error(`Sample not found (${r.status})`);
      open(new Uint8Array(await r.arrayBuffer()), "ElkPi.PcbDoc");
    } catch (e) { setError(String((e as Error).message ?? e)); }
    setBusy("");
  };
  const openFile = async (f: File | undefined) => {
    if (!f) return;
    setBusy(`Reading ${f.name}…`);
    open(new Uint8Array(await f.arrayBuffer()), f.name);
    setBusy("");
  };
  useEffect(() => { openSample(); }, []);

  const fx = useMemo(() => (pcb ? buildFixture(pcb, keys, s) : null), [pcb, keys, s]);
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => setS((o) => ({ ...o, [k]: v }));
  const setSide = (side: Side) => { if (!pcb) return; setS((o) => ({ ...o, side })); setKeys(detect(pcb, side)); setPick(null); };
  const toggle = (k: Key) => { setKeys((ks) => (ks.includes(k) ? ks.filter((x) => x !== k) : [...ks, k])); setPick(k); };
  const keySet = useMemo(() => new Set(keys), [keys]);
  const marked = useMemo(() => (pcb ? new Set(detect(pcb, s.side)) : new Set<Key>()), [pcb, s.side]);
  const picked = keys.filter((k) => !marked.has(k)).length;
  const dropped = [...marked].filter((k) => !keySet.has(k)).length;
  const probeIssues = useMemo(() => {
    const m = new Map<Key, "error" | "warn">();
    fx?.checks.forEach((c) => { if (c.key && c.level !== "ok" && m.get(c.key) !== "error") m.set(c.key, c.level); });
    return m;
  }, [fx]);

  /* 3D */
  const host = useRef<HTMLDivElement>(null);
  const stack = useRef<Stack3D | null>(null);
  useEffect(() => {
    if (view !== "3d" || !host.current) return;
    stack.current = new Stack3D(host.current);
    return () => { stack.current?.dispose(); stack.current = null; };
  }, [view]);
  useEffect(() => { if (fx && stack.current) { stack.current.set(fx, s, name + s.side); stack.current.highlight(pick); } }, [fx, view]);
  useEffect(() => { stack.current?.setExplode(explode ? 1 : 0); }, [explode, view]);
  useEffect(() => { stack.current?.highlight(pick); }, [pick]);

  const plate = fx?.plates.find((p) => p.key === plateKey) ?? fx?.plates[0];
  const base = stem(name || "board");
  const probeType = PROBES.find((p) => p.id === s.probe)!;

  return (
    <div className="lab-body-grid">
      <div className="lab-stage fx-stage">
        <nav className="seg fx-views" aria-label="View">
          {([["board", "Board"], ["plates", "Plates"], ["3d", "3D stack"]] as [View, string][]).map(([k, label]) => (
            <button key={k} className={view === k ? "on" : ""} onClick={() => setView(k)}>{label}</button>
          ))}
        </nav>
        {pcb && fx && view === "board" && <BoardDrawing pcb={pcb} side={s.side} keys={keySet} marked={marked} pick={pick} issues={probeIssues} tooling={fx.tooling.map((t) => t.at)} onToggle={toggle} onClear={() => setPick(null)} />}
        {fx && plate && view === "plates" && (
          <>
            <div className="chips fx-plate-chips">
              {fx.plates.map((p) => <button key={p.key} className={p.key === plate.key ? "on" : ""} onClick={() => setPlateKey(p.key)}>{p.name} · {p.thickness} mm</button>)}
            </div>
            <PlateDrawing plate={plate} size={fx.size} board={fx.board} pick={fx.probes.find((p) => p.key === pick)?.f} />
          </>
        )}
        {view === "3d" && (
          <>
            <div ref={host} className="lab-canvas" />
            <div className="lab-tools">
              <button title="Angled view" onClick={() => stack.current?.view(false)}>⌂</button>
              <button title="Straight down" onClick={() => stack.current?.view(true)}>▢</button>
              <button title={explode ? "Close the fixture" : "Lift the board and lid"} onClick={() => setExplode(!explode)}>{explode ? "⇊" : "⇈"}</button>
            </div>
          </>
        )}
        {view === "board" && <p className="fx-hint">Probing the <b>{s.side}</b>{s.side === "top" ? " (board face down, so the plates are mirrored)" : " (board face up)"}. Click a pad or via to add or remove a probe.</p>}
        {busy && <div className="lab-status"><span>{busy}</span><i className="indeterminate" /></div>}
        {error && <div className="lab-error">{error}</div>}
      </div>

      <aside className="lab-side">
        <section className="panel">
          <div className="panel-head"><h3>Board</h3>
            <label className="lab-open small">Open .PcbDoc<input type="file" accept=".PcbDoc,.pcbdoc" onChange={(e) => openFile(e.target.files?.[0])} /></label>
          </div>
          <div className="lab-file" title={name}>{name || "—"}{name === "ElkPi.PcbDoc" && " · sample (Elk Audio, CC BY-SA 4.0)"}</div>
          <div className="lab-body">
            <div className="seg fx-two">
              {(["bottom", "top"] as Side[]).map((k) => <button key={k} className={s.side === k ? "on" : ""} onClick={() => setSide(k)}>Probe the {k}</button>)}
            </div>
            {pcb && <p className="fx-note">{marked.size} test point{marked.size === 1 ? "" : "s"} reachable from the {s.side} (testpoint flag or TP part){picked ? `, ${picked} picked by hand` : ""}{dropped ? `, ${dropped} left out` : ""}. Files stay in your browser.</p>}
          </div>
        </section>

        {fx && (
          <section className="panel">
            <div className="panel-head"><h3>Probes · {fx.probes.length}</h3>{pcb && <button className="lab-clear" onClick={() => setKeys(detect(pcb, s.side))}>reset</button>}</div>
            <div className="lab-body">
              <ul className="fx-probes">
                {fx.probes.map((p, i) => (
                  <li key={p.key} className={`${pick === p.key ? "on" : ""} ${probeIssues.get(p.key) ?? ""}`} onClick={() => setPick(pick === p.key ? null : p.key)}>
                    <span className="ch">{i + 1}</span>
                    <b>{p.label}</b>
                    <em>{p.net || "no net"}</em>
                    <small>{r1(p.pad)} mm</small>
                    <button title="Remove this probe" onClick={(e) => { e.stopPropagation(); toggle(p.key); }}>×</button>
                  </li>
                ))}
              </ul>
              {!fx.probes.length && <p className="fx-note">No probes yet. Click pads on the board.</p>}
            </div>
          </section>
        )}

        {fx && (
          <section className="panel">
            <div className="panel-head"><h3>Checks</h3></div>
            <div className="lab-body">
              <ul className="fx-checks">
                {fx.checks.map((c, i) => <li key={i} className={c.level} onClick={() => c.key && setPick(c.key)}>{c.text}</li>)}
              </ul>
            </div>
          </section>
        )}

        <section className="panel">
          <div className="panel-head"><h3>Fixture</h3><button className="lab-clear" onClick={() => setS({ ...DEFAULTS, side: s.side })}>defaults</button></div>
          <div className="lab-body">
            <label className="fx-field wide"><span>Probes</span>
              <select value={s.probe} onChange={(e) => { const t = PROBES.find((p) => p.id === e.target.value)!; setS((o) => ({ ...o, probe: t.id, hole: t.hole, pitch: t.pitch })); }}>
                {PROBES.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </label>
            <p className="fx-note">{probeType.note}. Drill a test hole in scrap first.</p>
            <div className="fx-fields">
              <Num label="Receptacle hole" v={s.hole} on={(v) => set("hole", v)} step={0.01} />
              <Num label="Min. pitch" v={s.pitch} on={(v) => set("pitch", v)} step={0.01} />
              <Num label="Tip height, free" v={s.tipFree} on={(v) => set("tipFree", v)} />
              <Num label="Compression" v={s.compress} on={(v) => set("compress", v)} />
              <Num label="Probe plate" v={s.probeT} on={(v) => set("probeT", v)} />
              <Num label="Lid" v={s.lidT} on={(v) => set("lidT", v)} />
              <Num label="Nest" v={s.nestT} on={(v) => set("nestT", v)} />
              <Num label="Margin" v={s.margin} on={(v) => set("margin", v)} />
              <Num label="Finger length" v={s.finger} on={(v) => set("finger", v)} />
              <Num label="Finger Ø" v={s.fingerD} on={(v) => set("fingerD", v)} />
              <Num label="Corner holes" v={s.cornerD} on={(v) => set("cornerD", v)} step={0.1} />
              <Num label="Clearance" v={s.clearance} on={(v) => set("clearance", v)} step={0.05} />
              <Num label="End mill radius" v={s.toolR} on={(v) => set("toolR", v)} step={0.1} />
            </div>
            <div className="lab-toggles">
              {([["nest", "Nest plate around the board"], ["tooling", "Tooling pins in mounting holes"], ["labels", "Engrave probe names"]] as [keyof Settings, string][]).map(([k, label]) => (
                <button key={k} className="switch-row" onClick={() => set(k, !s[k] as never)}><span>{label}</span><span className={`switch ${s[k] ? "on" : ""}`}><i /></span></button>
              ))}
            </div>
          </div>
        </section>

        {fx && (
          <section className="panel">
            <div className="panel-head"><h3>Build</h3></div>
            <dl className="lab-stats">
              {fx.plates.map((p) => <div key={p.key}><dt>{p.name}</dt><dd>{r1(fx.size[0])} × {r1(fx.size[1])} × {p.thickness} mm acrylic</dd></div>)}
              <div><dt>Probes</dt><dd>{fx.probes.length} × {probeType.id === "custom" ? "custom" : probeType.name} + receptacles</dd></div>
              {fx.standoffs.map((o) => <div key={o.label}><dt title={o.label}>{o.label}</dt><dd>{r1(o.length)} mm{o.label.startsWith("Push") ? ` × ${fx.fingers.length}` : o.label.startsWith("Tooling") ? " × 2" : " × 4"}</dd></div>)}
              <div><dt>Board sits</dt><dd>{r1(fx.z.boardBottom - s.probeT)} mm above the probe plate</dd></div>
            </dl>
          </section>
        )}

        {fx && (
          <section className="panel">
            <div className="panel-head"><h3>Export</h3></div>
            <div className="lab-body">
              {fx.plates.map((p) => {
                const { drills, pockets } = plateLayers(p);
                return (
                  <div key={p.key} className="fx-export">
                    <span><b>{p.name}</b><em>{drills.length} drill size{drills.length === 1 ? "" : "s"}{pockets.length ? `, ${p.pockets.length} pockets` : ""}{p.cutouts.length ? `, ${p.cutouts.length} cut-out${p.cutouts.length === 1 ? "" : "s"}` : ""}</em></span>
                    <button className="lab-open small" onClick={() => download(`${base}-${p.key}.dxf`, plateDxf(p), "application/dxf")}>DXF</button>
                    <button className="lab-open small" onClick={() => download(`${base}-${p.key}.svg`, plateSvg(p, fx.size), "image/svg+xml")}>SVG</button>
                  </div>
                );
              })}
              <div className="fx-export">
                <span><b>Probe map</b><em>which probe is which net, for wiring</em></span>
                <button className="lab-open small" onClick={() => download(`${base}-probes.csv`, probeCsv(fx), "text/csv")}>CSV</button>
                <button className="lab-open small" onClick={() => download(`${base}-fixture.json`, fixtureJson(fx, s, name), "application/json")}>JSON</button>
              </div>
              <p className="fx-note">DXF layers: CUT_OUTLINE, CUT_THROUGH, POCKET_&lt;depth&gt;MM, DRILL_&lt;Ø&gt;, ENGRAVE. Millimetres, origin at the plate's lower-left corner, seen from above.</p>
            </div>
          </section>
        )}
      </aside>
    </div>
  );
}

function Num({ label, v, on, step = 0.5 }: { label: string; v: number; on: (v: number) => void; step?: number }) {
  return (
    <label className="fx-field"><span>{label}</span>
      <input type="number" value={v} step={step} min={0} onChange={(e) => { const n = parseFloat(e.target.value); if (isFinite(n) && n >= 0) on(n); }} /><i>mm</i>
    </label>
  );
}

/* ---------- the board, from above, with what a probe can reach ---------- */

function BoardDrawing({ pcb, side, keys, marked, pick, issues, tooling, onToggle, onClear }: {
  pcb: Pcb; side: Side; keys: Set<Key>; marked: Set<Key>; pick: Key | null; issues: Map<Key, string>; tooling: Pt[];
  onToggle: (k: Key) => void; onClear: () => void;
}) {
  const layer = side === "top" ? L.TOP : L.BOTTOM;
  const reach = useMemo(() => reachable(pcb, side), [pcb, side]);
  const copper = useMemo(() => {
    // tracks on the probed side, one path per width
    const byW = new Map<string, string[]>();
    for (const t of pcb.tracks) if (t.layer === layer) {
      const w = t.w.toFixed(2);
      (byW.get(w) ?? byW.set(w, []).get(w)!).push(`M${t.a[0].toFixed(2)} ${t.a[1].toFixed(2)}L${t.b[0].toFixed(2)} ${t.b[1].toFixed(2)}`);
    }
    return [...byW].map(([w, d]) => <path key={w} d={d.join("")} strokeWidth={w} className="fx-track" />);
  }, [pcb, layer]);
  const parts = useMemo(() => {
    const out: JSX.Element[] = [];
    const boxes = new Map<number, [number, number, number, number]>();
    for (const p of pcb.pads) {
      if (p.comp === 0xffff || pcb.components[p.comp]?.bottom !== (side === "bottom")) continue;
      const r = Math.max(p.size[0], p.size[1]) / 2;
      const b = boxes.get(p.comp) ?? [Infinity, Infinity, -Infinity, -Infinity];
      boxes.set(p.comp, [Math.min(b[0], p.at[0] - r), Math.min(b[1], p.at[1] - r), Math.max(b[2], p.at[0] + r), Math.max(b[3], p.at[1] + r)]);
    }
    boxes.forEach((b, c) => out.push(<rect key={c} x={b[0] - 0.3} y={b[1] - 0.3} width={b[2] - b[0] + 0.6} height={b[3] - b[1] + 0.6} className="fx-part"><title>{designatorOf(pcb, c)}</title></rect>));
    return out;
  }, [pcb, side]);

  const pad = (i: number) => {
    const p = pcb.pads[i];
    const k = `p${i}`;
    const on = keys.has(k);
    const cls = `fx-pad ${on ? "on" : ""} ${marked.has(k) ? "tp" : ""} ${pick === k ? "pick" : ""} ${issues.get(k) ?? ""}`;
    const title = probeOf(pcb, k);
    const round = p.shape === 1 && Math.abs(p.size[0] - p.size[1]) < 1e-3;
    return (
      <g key={k} className={cls} onClick={() => onToggle(k)}>
        {round
          ? <circle cx={p.at[0]} cy={p.at[1]} r={p.size[0] / 2} />
          : <rect x={-p.size[0] / 2} y={-p.size[1] / 2} width={p.size[0]} height={p.size[1]} rx={p.shape === 1 ? Math.min(...p.size) / 2 : 0} transform={`translate(${p.at[0]} ${p.at[1]}) rotate(${p.rot})`} />}
        <title>{title?.label} · {title?.net || "no net"}</title>
      </g>
    );
  };
  const labels = [...keys].map((k) => { const p = probeOf(pcb, k); return p && <Label key={k} at={[p.at[0] + 1.2, p.at[1] + 1.2]} size={1.8} className={`fx-plabel ${pick === k ? "pick" : ""}`}>{p.label}</Label>; });

  return (
    <Drawing min={pcb.bounds.min} max={pcb.bounds.max} fitKey={pcb.name} onBackground={onClear}>
      <path d={pathOf(pcb.outline)} className="fx-board" />
      {copper}
      {parts}
      {reach.pads.map(pad)}
      {reach.vias.map((i) => {
        const v = pcb.vias[i], k = `v${i}`;
        return <circle key={k} cx={v.at[0]} cy={v.at[1]} r={Math.max(v.d / 2, 0.25)} className={`fx-via ${keys.has(k) ? "on" : ""} ${pick === k ? "pick" : ""}`} onClick={() => onToggle(k)}><title>via · {pcb.nets[v.net] ?? ""}</title></circle>;
      })}
      {tooling.map((t, i) => <g key={i} className="fx-tool"><circle cx={t[0]} cy={t[1]} r={2} /><path d={`M${t[0] - 3} ${t[1]}h6M${t[0]} ${t[1] - 3}v6`} /></g>)}
      {labels}
    </Drawing>
  );
}

/* ---------- one plate, as it will be cut ---------- */

function PlateDrawing({ plate, size, board, pick }: { plate: Plate; size: Pt; board: Pt[]; pick?: Pt }) {
  return (
    <Drawing min={[0, 0]} max={size} fitKey={plate.key + size.join()}>
      <path d={pathOf(plate.outline)} className="fx-acrylic" />
      <path d={pathOf(board)} className="fx-ghost" />
      {plate.pockets.map((q, i) => <path key={i} d={pathOf(q.poly)} className="fx-pocket"><title>{q.label}: pocket {q.depth} mm deep</title></path>)}
      {plate.cutouts.map((q, i) => <path key={i} d={pathOf(q.poly)} className="fx-cutout"><title>{q.label}: cut through</title></path>)}
      {plate.holes.map((h, i) => <circle key={i} cx={h.at[0]} cy={h.at[1]} r={h.d / 2} className={`fx-hole ${h.kind}`}><title>{h.label ? `${h.label} · ` : ""}Ø{h.d} mm</title></circle>)}
      {plate.texts.map((t, i) => <Label key={i} at={t.at} size={t.h} className="fx-engrave">{t.text}</Label>)}
      {pick && <circle cx={pick[0]} cy={pick[1]} r={3} className="fx-pickring" />}
      <Label at={[size[0] / 2, -5]} anchor="middle" size={3.2} className="fx-dim">{r1(size[0])} × {r1(size[1])} mm · {plate.thickness} mm thick · seen from above</Label>
      <path d={`M0 -2v-2M${size[0]} -2v-2M0 -3H${size[0]}`} className="fx-dimline" />
    </Drawing>
  );
}
